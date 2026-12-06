const { query } = require('../../../../lib/db');
const { getSession } = require('../../../../lib/auth');
const { json, err } = require('../../../../lib/api');
const { isAdminRole, isStaffOrAdmin, normalizeRank } = require('../../../../lib/ranks');

async function requireAdmin() {
  const session = await getSession();
  if (!session?.sub) return { error: err('Brak sesji', 401) };
  const res = await query('SELECT id, role, banned FROM users WHERE id = $1', [session.sub]);
  if (res.rowCount === 0 || res.rows[0].banned || !isStaffOrAdmin(normalizeRank(res.rows[0].role))) {
    return { error: err('Brak uprawnień', 403) };
  }
  return { adminId: res.rows[0].id };
}

export async function POST(req) {
  try {
    const gate = await requireAdmin();
    if (gate.error) return gate.error;

    const body = await req.json();
    const banned = Boolean(body.banned);
    const reason = body.reason ? String(body.reason).slice(0, 500) : null;

    let userId = body.userId || null;
    const username = body.username ? String(body.username).trim() : null;

    if (!userId && username) {
      const found = await query(
        'SELECT id FROM users WHERE username_lc = $1',
        [username.toLowerCase()]
      );
      if (found.rowCount === 0) return err('Użytkownik nie istnieje', 404);
      userId = found.rows[0].id;
    }
    if (!userId) return err('Podaj userId lub username');

    if (userId === gate.adminId && banned) {
      return err('Nie możesz zbanować własnego konta', 400);
    }

    const res = await query(
      `UPDATE users SET banned = $1, ban_reason = $2
       WHERE id = $3
       RETURNING id, username, banned, ban_reason, role, balance`,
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
        JSON.stringify({ reason, username: res.rows[0].username }),
      ]
    );

    const u = res.rows[0];
    return json({
      user: {
        id: u.id,
        username: u.username,
        banned: u.banned,
        ban_reason: u.ban_reason,
        role: u.role,
        balance: Number(u.balance),
      },
    });
  } catch (e) {
    console.error(e);
    return err('Błąd serwera', 500);
  }
}
