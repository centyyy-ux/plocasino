// app/api/auth/login/route.js
const { query } = require('../../../../lib/db');
const { verifyPassword, signToken, setSessionCookie } = require('../../../../lib/auth');
const { json, err } = require('../../../../lib/api');
const { normalizeRank, getRankDef } = require('../../../../lib/ranks');

export async function POST(req) {
  try {
    const body = await req.json();
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    if (!username || !password) return err('Podaj nick i hasło');

    const res = await query(
      `SELECT id, username, password_hash, balance, role, banned, ban_reason
       FROM users WHERE username_lc = $1`,
      [username.toLowerCase()]
    );
    if (res.rowCount === 0) return err('Konto nie istnieje', 401);

    const user = res.rows[0];
    if (user.banned) {
      return err(user.ban_reason ? `Konto zbanowane: ${user.ban_reason}` : 'Konto zbanowane', 403);
    }

    const ok = await verifyPassword(password, user.password_hash);
    if (!ok) return err('Złe hasło', 401);

    await query('UPDATE users SET last_seen_at = NOW() WHERE id = $1', [user.id]);

    const rankId = normalizeRank(user.role);
    const token = await signToken({
      sub: user.id,
      username: user.username,
      role: rankId,
    });
    setSessionCookie(token);

    return json({
      user: {
        id: user.id,
        username: user.username,
        balance: Number(user.balance),
        role: rankId,
        rank: rankId,
        rankMeta: getRankDef(rankId),
      },
    });
  } catch (e) {
    console.error(e);
    return err('Błąd serwera', 500);
  }
}
