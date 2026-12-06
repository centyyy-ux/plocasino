// app/api/admin/role/route.js
export const dynamic = 'force-dynamic';

const { query } = require('../../../../lib/db');
const { getSession } = require('../../../../lib/auth');
const { json, err } = require('../../../../lib/api');
const { normalizeRank, getRankDef, isAdminRole } = require('../../../../lib/ranks');

export async function POST(req) {
  try {
    const session = await getSession();
    if (!session?.sub) return err('Brak sesji', 401);

    const meRes = await query(
      'SELECT id, role, banned FROM users WHERE id = $1',
      [session.sub]
    );
    if (meRes.rowCount === 0) return err('Brak konta', 401);
    const me = meRes.rows[0];
    if (me.banned) return err('Konto zbanowane', 403);
    if (!isAdminRole(me.role)) return err('Brak uprawnień administratora', 403);

    const body = await req.json().catch(() => ({}));
    const nick = String(body.username || body.nick || '').trim();
    const rankRaw = body.role || body.rank || '';
    if (!nick) return err('Podaj nick');
    const rank = normalizeRank(rankRaw);
    if (!getRankDef(rank)) return err('Nieznana ranga');

    const target = await query(
      `SELECT id, username, role FROM users WHERE username_lc = $1`,
      [nick.toLowerCase()]
    );
    if (target.rowCount === 0) return err('Użytkownik nie istnieje', 404);
    const t = target.rows[0];

    await query('UPDATE users SET role = $1 WHERE id = $2', [rank, t.id]);
    await query(
      `INSERT INTO admin_actions (admin_id, action, target_id, meta)
       VALUES ($1, 'set_rank', $2, $3)`,
      [me.id, t.id, JSON.stringify({ from: t.role, to: rank, nick: t.username })]
    );

    const def = getRankDef(rank);
    return json({
      ok: true,
      user: { id: t.id, username: t.username, role: rank, rank },
      rank: def,
    });
  } catch (e) {
    console.error(e);
    return err('Błąd serwera', 500);
  }
}
