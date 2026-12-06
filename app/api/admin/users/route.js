// app/api/admin/users/route.js
const { query } = require('../../../../lib/db');
const { getSession } = require('../../../../lib/auth');
const { json, err } = require('../../../../lib/api');
const { isAdminRole, getRankDef, normalizeRank } = require('../../../../lib/ranks');

export async function GET() {
  try {
    const session = await getSession();
    if (!session?.sub) return err('Brak sesji', 401);

    const meRes = await query('SELECT id, role, banned FROM users WHERE id = $1', [session.sub]);
    if (meRes.rowCount === 0) return err('Użytkownik nie istnieje', 401);
    const me = meRes.rows[0];
    if (me.banned) return err('Konto zbanowane', 403);
    if (!isAdminRole(me.role)) return err('Brak uprawnień administratora', 403);

    const usersRes = await query(`
      SELECT id, username, balance, role, banned, ban_reason, created_at, last_seen_at, rank_daily_at
      FROM users
      ORDER BY username ASC
    `);

    return json({
      users: usersRes.rows.map((u) => {
        const rankId = normalizeRank(u.role);
        return {
          ...u,
          role: rankId,
          rank: rankId,
          rankMeta: getRankDef(rankId),
          balance: Number(u.balance),
        };
      }),
    });
  } catch (e) {
    console.error(e);
    return err('Błąd serwera', 500);
  }
}
