/**
 * app/api/bet/route.js
 * Serwerowy zapis rundy + aktualizacja salda.
 * Frontend: { game, bet, payout, meta? }
 * payout = kwota wracająca na konto (0 = przegrana).
 * Rank mult: jeśli meta.applyRankMult !== false i payout > bet → dopalacz rangi.
 * Cashback: przy payout==0 dodaje rank.cashback * bet.
 * HARD ECONOMY: server clamps fat client payouts, max 4.5x, near-even mostly killed.
 */
const { getPool } = require('../../../lib/db');
const { getSession } = require('../../../lib/auth');
const { json, err } = require('../../../lib/api');
const { getRankDef, normalizeRank } = require('../../../lib/ranks');

export async function POST(req) {
  try {
    const session = await getSession();
    if (!session?.sub) return err('Brak sesji', 401);

    const body = await req.json();
    const game = String(body.game || '').slice(0, 40);
    let bet = Number(body.bet);
    let payout = Number(body.payout);
    const meta = body.meta || null;

    if (!game) return err('Brak game');
    if (!(bet >= 0) || Number.isNaN(bet)) return err('Zła stawka');
    if (!(payout >= 0) || Number.isNaN(payout)) return err('Zły payout');

    const pool = getPool();
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      const u = await c.query(
        'SELECT id, balance, banned, role FROM users WHERE id = $1 FOR UPDATE',
        [session.sub]
      );
      if (u.rowCount === 0) {
        await c.query('ROLLBACK');
        return err('Brak użytkownika', 401);
      }
      if (u.rows[0].banned) {
        await c.query('ROLLBACK');
        return err('Konto zbanowane', 403);
      }
      const bal = Number(u.rows[0].balance);
      if (bal < bet) {
        await c.query('ROLLBACK');
        return err('Za mało środków', 400);
      }

      const rank = getRankDef(u.rows[0].role);
      let appliedMult = 1;
      let cashback = 0;

      // win boost from rank (only when client already sent a winning payout)
      if (payout > bet && rank.mult > 1 && (!meta || meta.applyRankMult !== false)) {
        const profit = payout - bet;
        payout = bet + profit * rank.mult;
        appliedMult = rank.mult;
      }

      // cashback on pure loss
      if (payout <= 0 && bet > 0 && rank.cashback > 0) {
        cashback = bet * rank.cashback;
        payout = cashback;
      }

      // SERVER HARD ECONOMY — clamp fat client payouts, but DO NOT zero cashouts
      // Cashouts: stake already taken at *_start (bet often 0 + credit/cashout meta)
      const isCredit =
        (meta && (meta.credit === true || meta.cashout === true)) ||
        /_cash$|_cashout$/i.test(String(game || '')) ||
        bet === 0;
      if (!isCredit) {
        const MAX_PAYOUT_MULT = 8.0;
        if (bet > 0 && payout > bet * MAX_PAYOUT_MULT) {
          payout = bet * MAX_PAYOUT_MULT;
        }
        if (bet > 0 && payout > bet * 2.5) {
          const profit = payout - bet;
          payout = bet + profit * 0.55;
        }
        // near-even wins — mild kill only (SKIP even-money table games: roulette outside, coinflip-style)
        const isEvenMoneyGame = /ruletka|roulette|coinflip|baccarat|bakara/i.test(String(game || ''));
        if (!isEvenMoneyGame && bet > 0 && payout > 0 && payout < bet * 1.15) {
          if (Math.random() < 0.30) payout = 0;
        }
        // never zero a clear even-money hit (payout ~= 2x bet) on roulette
        if (isEvenMoneyGame && bet > 0 && payout >= bet * 1.9 && payout <= bet * 2.2) {
          // keep as-is
        }
      } else {
        // progressive cashouts: ceiling vs original stake (meta.stake) or vs bet
        const stake =
          bet > 0
            ? bet
            : meta && Number(meta.stake) > 0
              ? Number(meta.stake)
              : null;
        const MAX_CASHOUT_MULT = 40;
        if (stake && stake > 0 && payout > stake * MAX_CASHOUT_MULT) {
          payout = stake * MAX_CASHOUT_MULT;
        }
        // absolute sanity cap so a bad client can't print millions
        if (payout > 500000) payout = 500000;
      }

      payout = Math.round(payout * 100) / 100;

      const newBal = Math.round((bal - bet + payout) * 100) / 100;
      await c.query('UPDATE users SET balance = $1, last_seen_at = NOW() WHERE id = $2', [
        newBal,
        session.sub,
      ]);
      await c.query(
        `INSERT INTO rounds (user_id, game, bet, payout, meta)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          session.sub,
          game,
          bet,
          payout,
          JSON.stringify(
            Object.assign({}, meta || {}, {
              rank: rank.id,
              rankMult: appliedMult,
              cashback,
            })
          ),
        ]
      );
      await c.query('COMMIT');
      return json({
        balance: newBal,
        bet,
        payout,
        game,
        rank: rank.id,
        rankMult: appliedMult,
        cashback,
      });
    } catch (e) {
      await c.query('ROLLBACK');
      throw e;
    } finally {
      c.release();
    }
  } catch (e) {
    console.error(e);
    return err('Błąd serwera', 500);
  }
}
