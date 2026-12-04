const { query } = require('../../../../lib/db');
const { getSession } = require('../../../../lib/auth');
const { json, err } = require('../../../../lib/api');

export async function POST(req) {
  const client = (await require('../../../../lib/db').getPool()).connect
    ? null
    : null;

  try {
    const session = await getSession();
    if (!session?.sub) return err('Brak sesji', 401);

    const body = await req.json();
    const code = String(body.code || '').trim().toUpperCase();
    if (!code) return err('Wpisz kod');

    // transakcja
    const { getPool } = require('../../../../lib/db');
    const pool = getPool();
    const c = await pool.connect();
    try {
      await c.query('BEGIN');

      const u = await c.query(
        'SELECT id, banned, balance FROM users WHERE id = $1 FOR UPDATE',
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

      const promo = await c.query(
        'SELECT code, amount, active, max_uses, used_count FROM promo_codes WHERE code = $1 FOR UPDATE',
        [code]
      );
      if (promo.rowCount === 0) {
        await c.query('ROLLBACK');
        return err('Nieprawidłowy kod');
      }
      const p = promo.rows[0];
      if (!p.active) {
        await c.query('ROLLBACK');
        return err('Kod nieaktywny');
      }
      if (p.max_uses != null && p.used_count >= p.max_uses) {
        await c.query('ROLLBACK');
        return err('Kod wyczerpany');
      }

      const already = await c.query(
        'SELECT 1 FROM promo_redemptions WHERE user_id = $1 AND code = $2',
        [session.sub, code]
      );
      if (already.rowCount > 0) {
        await c.query('ROLLBACK');
        return err('Ten kod już był użyty na tym koncie');
      }

      await c.query(
        'INSERT INTO promo_redemptions (user_id, code) VALUES ($1, $2)',
        [session.sub, code]
      );
      await c.query(
        'UPDATE promo_codes SET used_count = used_count + 1 WHERE code = $1',
        [code]
      );
      const updated = await c.query(
        'UPDATE users SET balance = balance + $1 WHERE id = $2 RETURNING balance',
        [p.amount, session.sub]
      );

      await c.query('COMMIT');
      return json({
        amount: Number(p.amount),
        balance: Number(updated.rows[0].balance),
        code,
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

export async function GET() {
  try {
    const session = await getSession();
    if (!session?.sub) return err('Brak sesji', 401);
    const res = await query(
      `SELECT c.code, c.amount, c.active,
              EXISTS(
                SELECT 1 FROM promo_redemptions r
                WHERE r.user_id = $1 AND r.code = c.code
              ) AS used
       FROM promo_codes c
       WHERE c.active = TRUE
       ORDER BY c.amount DESC`,
      [session.sub]
    );
    return json({
      codes: res.rows.map((r) => ({
        code: r.code,
        amount: Number(r.amount),
        used: r.used,
      })),
    });
  } catch (e) {
    console.error(e);
    return err('Błąd serwera', 500);
  }
}
