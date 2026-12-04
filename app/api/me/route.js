export const dynamic = 'force-dynamic';

const { query } = require('../../../lib/db');
const { getSession } = require('../../../lib/auth');
const { json, err } = require('../../../lib/api');

export async function GET() {
  try {
    const session = await getSession();
    if (!session?.sub) return err('Brak sesji', 401);

    const res = await query(
      `SELECT id, username, balance, role, banned, ban_reason, created_at, last_seen_at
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
        redeemed: redeemed.rows,
      },
    });
  } catch (e) {
    console.error(e);
    return err('Błąd serwera', 500);
  }
}
