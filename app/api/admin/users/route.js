// app/api/admin/users/route.js
export const dynamic = 'force-dynamic';

const { query } = require('../../../../lib/db');
const { getSession } = require('../../../../lib/auth');
const { json, err } = require('../../../../lib/api');

function isAdminRole(r) {
  const id = String(r || '').toLowerCase();
  return id === 'admin' || id === 'owner';
}
function normalizeRank(r) {
  r = String(r || 'user').trim().toLowerCase();
  if (r === 'mod') r = 'moderator';
  if (r === 'player' || r === 'gracz' || !r) r = 'user';
  return r;
}

export async function GET() {
  try {
    const session = await getSession();
    if (!session?.sub) return err('Brak sesji', 401);

    const meRes = await query('SELECT id, role, banned FROM users WHERE id = $1', [session.sub]);
    if (meRes.rowCount === 0) return err('Użytkownik nie istnieje', 401);
    const me = meRes.rows[0];
    if (me.banned) return err('Konto zbanowane', 403);
    if (!isAdminRole(me.role)) {
      return err('Brak uprawnień administratora (role=' + String(me.role) + ')', 403);
    }

    let usersRes;
    try {
      usersRes = await query(`
        SELECT id, username, balance, role, banned, ban_reason, created_at, last_seen_at, rank_daily_at
        FROM users
        ORDER BY username ASC
      `);
    } catch (_) {
      usersRes = await query(`
        SELECT id, username, balance, role, banned, ban_reason, created_at, last_seen_at
        FROM users
        ORDER BY username ASC
      `);
    }

    return json({
      users: usersRes.rows.map((u) => ({
        ...u,
        role: normalizeRank(u.role),
        rank: normalizeRank(u.role),
        balance: Number(u.balance),
      })),
      me: { id: me.id, role: normalizeRank(me.role) },
    });
  } catch (e) {
    console.error(e);
    return err('Błąd serwera: ' + String(e && e.message || e).slice(0, 160), 500);
  }
}
