/**
 * Serwerowy zapis rundy + aktualizacja salda z uwzględnieniem rangi VIP nadanej przez admina.
 * Frontend wysyła: { game, bet, payout, meta? }
 * payout = bazowy zwrot z gry (0 = przegrana, bet*mult = wygrana).
 */
const { getPool } = require('../../../lib/db');
const { getSession } = require('../../../lib/auth');
const { json, err } = require('../../../lib/api');
const { calculateRankAdjustedOutcome } = require('../../../lib/ranks');

export async function POST(req) {
  try {
    const session = await getSession();
    if (!session?.sub) return err('Brak sesji', 401);

    const body = await req.json();
    const game = String(body.game || '').slice(0, 40);
    const bet = Number(body.bet);
    const basePayout = Number(body.payout);
    const meta = body.meta || null;

    if (!game) return err('Brak game');
    if (!(bet >= 0) || Number.isNaN(bet)) return err('Zła stawka');
    if (!(basePayout >= 0) || Number.isNaN(basePayout)) return err('Zły payout');
    if (bet > 100000) return err('Stawka za wysoka');
    if (basePayout > bet * 10000) return err('Payout odrzucony');

    const pool = getPool();
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      const u = await c.query(
        'SELECT id, balance, banned, vip_rank FROM users WHERE id = $1 FOR UPDATE',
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

      const vipRank = u.rows[0].vip_rank || 'none';
      const outcome = calculateRankAdjustedOutcome({
        bet,
        basePayout,
        vipRank,
      });

      const finalPayout = outcome.finalPayout;
      const newBal = Number((bal - bet + finalPayout).toFixed(2));

      await c.query(
        'UPDATE users SET balance = $1, last_seen_at = NOW() WHERE id = $2',
        [newBal, session.sub]
      );

      await c.query(
        `INSERT INTO rounds (user_id, game, bet, payout, meta)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          session.sub,
          game,
          bet,
          finalPayout,
          JSON.stringify({
            ...(meta && typeof meta === 'object' ? meta : {}),
            vipRank,
            basePayout,
            cashback: outcome.cashback,
            winBoost: outcome.rank.winBoost,
          }),
        ]
      );

      await c.query('COMMIT');
      return json({
        balance: newBal,
        bet,
        basePayout,
        payout: finalPayout,
        cashback: outcome.cashback,
        vipRank,
        game,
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
```[cite: 36]

---

### 4. Podmiana: `app/api/me/route.js` (zwraca `vip_rank` i `favorite_games`)

```javascript
export const dynamic = 'force-dynamic';

const { query } = require('../../../lib/db');
const { getSession } = require('../../../lib/auth');
const { json, err } = require('../../../lib/api');

export async function GET() {
  try {
    const session = await getSession();
    if (!session?.sub) return err('Brak sesji', 401);

    const res = await query(
      `SELECT id, username, balance, role, vip_rank, favorite_games, banned, ban_reason, created_at, last_seen_at
       FROM users WHERE id = $1`,
      [session.sub]
    );
    if (res.rowCount === 0) return err('Użytkownik nie istnieje', 401);
    const u = res.rows[0];
    if (u.banned) return err('Konto zbanowane', 403);

    await query('UPDATE users SET last_seen_at = NOW() WHERE id = $1', [u.id]);

    const redeemed = await query(
      'SELECT code, redeemed_at FROM promo_redemptions WHERE user_id = $1 ORDER BY redeemed_at DESC',
      [u.id]
    );

    return json({
      user: {
        id: u.id,
        username: u.username,
        balance: Number(u.balance),
        role: u.role,
        vip_rank: u.vip_rank || 'none',
        favorite_games: Array.isArray(u.favorite_games) ? u.favorite_games : [],
        redeemed: redeemed.rows,
      },
    });
  } catch (e) {
    console.error(e);
    return err('Błąd serwera', 500);
  }
}
```[cite: 37]

---

### 5. Endpoint nadawania rangi przez admina: `app/api/admin/rank/route.js`

```javascript
const { query } = require('../../../../lib/db');
const { getSession } = require('../../../../lib/auth');
const { json, err } = require('../../../../lib/api');
const { VIP_RANKS } = require('../../../../lib/ranks');

export async function POST(req) {
  try {
    const session = await getSession();
    if (!session?.sub) return err('Brak sesji', 401);

    const adminRes = await query(
      'SELECT id, role, banned FROM users WHERE id = $1',
      [session.sub]
    );
    if (
      adminRes.rowCount === 0 ||
      adminRes.rows[0].banned ||
      adminRes.rows[0].role !== 'admin'
    ) {
      return err('Brak uprawnień', 403);
    }

    const body = await req.json().catch(() => ({}));
    const target = String(body.userId || body.username || '').trim();
    const rankKey = String(body.vip_rank || body.rank || 'none').trim();

    if (!target) return err('Brak userId lub username', 400);
    if (!VIP_RANKS[rankKey]) return err('Nieprawidłowa ranga VIP', 400);

    const updated = await query(
      `UPDATE users
       SET vip_rank = $1
       WHERE id::text = $2 OR LOWER(username) = LOWER($2)
       RETURNING id, username, role, vip_rank, balance`,
      [rankKey, target]
    );

    if (updated.rowCount === 0) return err('Nie znaleziono gracza', 404);

    try {
      await query(
        `INSERT INTO admin_actions (admin_id, action, target_id, meta)
         VALUES ($1, 'set_vip_rank', $2, $3::jsonb)`,
        [
          adminRes.rows[0].id,
          String(updated.rows[0].id),
          JSON.stringify({ username: updated.rows[0].username, vip_rank: rankKey }),
        ]
      );
    } catch (_) {}

    return json({ user: updated.rows[0] });
  } catch (e) {
    console.error(e);
    return err('Błąd serwera', 500);
  }
}
