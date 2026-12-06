// app/api/auth/register/route.js
const { query } = require('../../../../lib/db');
const { hashPassword, signToken, setSessionCookie } = require('../../../../lib/auth');
const { json, err } = require('../../../../lib/api');

export async function POST(req) {
  try {
    const body = await req.json();
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    const email = body.email ? String(body.email).trim() : null;

    if (username.length < 3) return err('Nick min. 3 znaki');
    if (password.length < 4) return err('Hasło min. 4 znaki');

    const usernameLc = username.toLowerCase();
    const existing = await query('SELECT id FROM users WHERE username_lc = $1', [usernameLc]);
    if (existing.rowCount > 0) return err('Konto już istnieje', 409);

    const passwordHash = await hashPassword(password);
    // password_plain column may not exist on all deploys — try with, fallback without
    let res;
    try {
      res = await query(
        `INSERT INTO users (username, username_lc, password_hash, password_plain, email, balance, role)
         VALUES ($1, $2, $3, $4, $5, 0, 'user')
         RETURNING id, username, balance, role, banned`,
        [username, usernameLc, passwordHash, password, email]
      );
    } catch (e) {
      res = await query(
        `INSERT INTO users (username, username_lc, password_hash, email, balance, role)
         VALUES ($1, $2, $3, $4, 0, 'user')
         RETURNING id, username, balance, role, banned`,
        [username, usernameLc, passwordHash, email]
      );
    }
    const user = res.rows[0];
    const token = await signToken({
      sub: user.id,
      username: user.username,
      role: 'user',
    });
    setSessionCookie(token);

    return json({
      user: {
        id: user.id,
        username: user.username,
        balance: Number(user.balance),
        role: 'user',
        rank: 'user',
      },
    });
  } catch (e) {
    console.error(e);
    return err('Błąd serwera', 500);
  }
}
