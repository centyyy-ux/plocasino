const { query } = require('../../../../lib/db');
const { getSession } = require('../../../../lib/auth');
const { json, err } = require('../../../../lib/api');
const { isAdminRole, isStaffOrAdmin, normalizeRank } = require('../../../../lib/ranks');

export async function POST(req) {
  try {
    const session = await getSession();
    if (!session?.sub) return err('Brak sesji', 401);

    const meRes = await query('SELECT id, role, banned FROM users WHERE id = $1', [session.sub]);
    if (meRes.rowCount === 0) return err('Użytkownik nie istnieje', 401);
    const me = meRes.rows[0];
    if (me.banned) return err('Konto zbanowane', 403);
    if (!isStaffOrAdmin(me.role) && !isStaffOrAdmin(normalizeRank(me.role))) return err('Brak uprawnień administratora', 403);

    const body = await req.json().catch(() => ({}));
    const username = String(body.username || '').trim();
    const nextBalance = Number(body.balance);

    if (!username) return err('Brak nazwy użytkownika', 400);
    if (!Number.isFinite(nextBalance) || nextBalance < 0) {
      return err('Nieprawidłowe saldo', 400);
    }

    const updated = await query(
      `UPDATE users
       SET balance = $1
       WHERE username = $2
       RETURNING id, username, balance, role, banned, ban_reason`,
      [nextBalance, username]
    );

    if (updated.rowCount === 0) return err('Nie znaleziono użytkownika', 404);

    const u = updated.rows[0];
    return json({
      user: {
        ...u,
        balance: Number(u.balance),
      },
    });
  } catch (e) {
    console.error(e);
    return err('Błąd serwera', 500);
  }
}
