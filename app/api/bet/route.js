/**
 * Serwerowy zapis rundy + aktualizacja salda.
 * Frontend wysyła: { game, bet, payout, meta? }
 * payout = ile wraca na konto (0 = przegrana, bet*mult = wygrana)
 * Serwer: balance -= bet, potem balance += payout (w jednej transakcji).
 */
const { getPool } = require('../../../lib/db');
const { getSession } = require('../../../lib/auth');
const { json, err } = require('../../../lib/api');

export async function POST(req) {
  try {
    const session = await getSession();
    if (!session?.sub) return err('Brak sesji', 401);

    const body = await req.json();
    const game = String(body.game || '').slice(0, 40);
    const bet = Number(body.bet);
    const payout = Number(body.payout);
    const meta = body.meta || null;

    if (!game) return err('Brak game');
    if (!(bet >= 0) || Number.isNaN(bet)) return err('Zła stawka');
    if (!(payout >= 0) || Number.isNaN(payout)) return err('Zły payout');
    // limity anty-abuse (dostosuj)
    if (bet > 100000) return err('Stawka za wysoka');
    if (payout > bet * 10000) return err('Payout odrzucony');

    const pool = getPool();
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      const u = await c.query(
        'SELECT id, balance, banned FROM users WHERE id = $1 FOR UPDATE',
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

      const newBal = bal - bet + payout;
      await c.query('UPDATE users SET balance = $1, last_seen_at = NOW() WHERE id = $2', [
        newBal,
        session.sub,
      ]);
      await c.query(
        `INSERT INTO rounds (user_id, game, bet, payout, meta)
         VALUES ($1, $2, $3, $4, $5)`,
        [session.sub, game, bet, payout, meta ? JSON.stringify(meta) : null]
      );
      await c.query('COMMIT');
      return json({ balance: newBal, bet, payout, game });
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
