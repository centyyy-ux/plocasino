// app/api/admin/logs/route.js
const { query } = require('../../../../lib/db');
const { getSession } = require('../../../../lib/auth');
const { json, err } = require('../../../../lib/api');
const { isAdminRole, isStaffOrAdmin, normalizeRank } = require('../../../../lib/ranks');

export async function GET() {
  try {
    const session = await getSession();
    if (!session?.sub) return err('Brak sesji', 401);

    const meRes = await query('SELECT id, role, banned FROM users WHERE id = $1', [session.sub]);
    if (meRes.rowCount === 0) return err('Użytkownik nie istnieje', 401);
    const me = meRes.rows[0];
    if (me.banned) return err('Konto zbanowane', 403);
    if (!isStaffOrAdmin(normalizeRank(me.role))) return err('Brak uprawnień administratora', 403);

    const res = await query(`
      SELECT a.id, a.action, a.target_id, a.meta, a.created_at,
             u.username AS admin_username,
             t.username AS target_username
      FROM admin_actions a
      LEFT JOIN users u ON u.id = a.admin_id
      LEFT JOIN users t ON t.id = a.target_id
      ORDER BY a.created_at DESC
      LIMIT 100
    `);

    return json({
      logs: res.rows.map((r) => ({
        id: r.id,
        action: r.action,
        admin: r.admin_username,
        target: r.target_username,
        meta: r.meta,
        created_at: r.created_at,
      })),
    });
  } catch (e) {
    console.error(e);
    return err('Błąd serwera', 500);
  }
}
