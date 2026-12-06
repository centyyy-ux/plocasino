// app/api/admin/ban/route.js
export const dynamic = 'force-dynamic';

const { query } = require('../../../../lib/db');
const { getSession } = require('../../../../lib/auth');
const { json, err } = require('../../../../lib/api');
const { isStaffOrAdmin, normalizeRank } = require('../../../../lib/ranks');

async function requireStaff() {
  const session = await getSession();
  if (!session?.sub) return { error: err('Brak sesji', 401) };
  const res = await query('SELECT id, role, banned FROM users WHERE id = $1', [session.sub]);
  if (res.rowCount === 0 || res.rows[0].banned || !isStaffOrAdmin(res.rows[0].role)) {
    return { error: err('Brak uprawnień', 403) };
  }
  return { adminId: res.rows[0].id };
}

export async function POST(req) {
  try {
    const gate = await requireStaff();
    if (gate.error) return gate.error;

    const body = await req.json().catch(() => ({}));
    const username = String(body.username || body.nick || '').trim();
    const banned = body.banned === undefined ? true : Boolean(body.banned);
    const reason = body.reason != null ? String(body.reason).slice(0, 240) : null;

    if (!username) return err('Podaj nick', 400);

    const target = await query(
      `SELECT id, username, banned FROM users
       WHERE username = $1 OR username_lc = $2
       LIMIT 1`,
      [username, username.toLowerCase()]
    );
    if (target.rowCount === 0) return err('Użytkownik nie istnieje', 404);
    const t = target.rows[0];

    await query(
      `UPDATE users SET banned = $1, ban_reason = $2 WHERE id = $3`,
      [banned, banned ? reason : null, t.id]
    );

    try {
      await query(
        `INSERT INTO admin_actions (admin_id, action, target_id, meta)
         VALUES ($1, $2, $3, $4)`,
        [gate.adminId, banned ? 'ban' : 'unban', t.id, JSON.stringify({ reason })]
      );
    } catch (_) {}

    return json({
      ok: true,
      user: { id: t.id, username: t.username, banned, ban_reason: banned ? reason : null },
    });
  } catch (e) {
    console.error(e);
    return err('Błąd serwera', 500);
  }
}
