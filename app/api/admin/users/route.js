const { query } = require('../../../../lib/db');
const { getSession } = require('../../../../lib/auth');
const { json, err } = require('../../../../lib/api');

async function requireAdmin() {
  const session = await getSession();
  if (!session?.sub) return { error: err('Brak sesji', 401) };
  const res = await query('SELECT id, role, banned FROM users WHERE id = $1', [session.sub]);
  if (res.rowCount === 0) return { error: err('Brak użytkownika', 401) };
  const u = res.rows[0];
  if (u.banned) return { error: err('Zbanowany', 403) };
  if (u.role !== 'admin') return { error: err('Brak uprawnień', 403) };
  return { adminId: u.id };
}

export async function GET() {
  try {
    const gate = await requireAdmin();
    if (gate.error) return gate.error;

    const res = await query(
      `SELECT id, username, email, balance, role, banned, ban_reason,
              last_seen_at, created_at
       FROM users
       ORDER BY created_at DESC
       LIMIT 500`
    );
    return json({
      users: res.rows.map((u) => ({
        ...u,
        balance: Number(u.balance),
      })),
    });
  } catch (e) {
    console.error(e);
    return err('Błąd serwera', 500);
  }
}
