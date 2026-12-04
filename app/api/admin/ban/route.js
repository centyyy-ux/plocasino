const { query } = require('../../../../lib/db');
const { getSession } = require('../../../../lib/auth');
const { json, err } = require('../../../../lib/api');

async function requireAdmin() {
  const session = await getSession();
  if (!session?.sub) return { error: err('Brak sesji', 401) };
  const res = await query('SELECT id, role, banned FROM users WHERE id = $1', [session.sub]);
  if (res.rowCount === 0 || res.rows[0].banned || res.rows[0].role !== 'admin') {
    return { error: err('Brak uprawnień', 403) };
  }
  return { adminId: res.rows[0].id };
}

export async function POST(req) {
  try {
    const gate = await requireAdmin();
    if (gate.error) return gate.error;

    const body = await req.json();
    const userId = body.userId;
    const banned = Boolean(body.banned);
    const reason = body.reason ? String(body.reason).slice(0, 500) : null;
    if (!userId) return err('Podaj userId');

    const res = await query(
      `UPDATE users SET banned = $1, ban_reason = $2
       WHERE id = $3
       RETURNING id, username, banned, ban_reason`,
      [banned, banned ? reason : null, userId]
    );
    if (res.rowCount === 0) return err('Użytkownik nie istnieje', 404);

    await query(
      `INSERT INTO admin_actions (admin_id, action, target_id, meta)
       VALUES ($1, $2, $3, $4)`,
      [
        gate.adminId,
        banned ? 'ban' : 'unban',
        userId,
        JSON.stringify({ reason }),
      ]
    );

    return json({ user: res.rows[0] });
  } catch (e) {
    console.error(e);
    return err('Błąd serwera', 500);
  }
}
