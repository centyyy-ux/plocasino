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
    const balance = Number(body.balance);
    if (!userId || Number.isNaN(balance) || balance < 0) {
      return err('Podaj userId i balance >= 0');
    }

    const res = await query(
      'UPDATE users SET balance = $1 WHERE id = $2 RETURNING id, username, balance',
      [balance, userId]
    );
    if (res.rowCount === 0) return err('Użytkownik nie istnieje', 404);

    await query(
      `INSERT INTO admin_actions (admin_id, action, target_id, meta)
       VALUES ($1, 'set_balance', $2, $3)`,
      [gate.adminId, userId, JSON.stringify({ balance })]
    );

    return json({
      user: {
        id: res.rows[0].id,
        username: res.rows[0].username,
        balance: Number(res.rows[0].balance),
      },
    });
  } catch (e) {
    console.error(e);
    return err('Błąd serwera', 500);
  }
}
