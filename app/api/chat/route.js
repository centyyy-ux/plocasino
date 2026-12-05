// app/api/chat/route.js
// Global chat — widoczny dla wszystkich graczy
const { query } = require('../../../lib/db');
const { getSession } = require('../../../lib/auth');
const { json, err } = require('../../../lib/api');

async function ensureTable() {
  await query(`
    CREATE TABLE IF NOT EXISTS chat_messages (
      id          BIGSERIAL PRIMARY KEY,
      user_id     UUID REFERENCES users(id) ON DELETE SET NULL,
      username    TEXT NOT NULL,
      role        TEXT NOT NULL DEFAULT 'user',
      text        TEXT NOT NULL,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS chat_messages_id_desc ON chat_messages (id DESC)
  `);
}

/** Public GET — lista wiadomości (opcjonalnie ?after=id) */
export async function GET(req) {
  try {
    await ensureTable();
    const url = new URL(req.url);
    const after = Number(url.searchParams.get('after') || 0) || 0;
    const limit = Math.min(80, Math.max(1, Number(url.searchParams.get('limit') || 50) || 50));

    let res;
    if (after > 0) {
      res = await query(
        `SELECT id, username, role, text, created_at
         FROM chat_messages
         WHERE id > $1
         ORDER BY id ASC
         LIMIT $2`,
        [after, limit]
      );
    } else {
      res = await query(
        `SELECT id, username, role, text, created_at
         FROM chat_messages
         ORDER BY id DESC
         LIMIT $1`,
        [limit]
      );
      // oldest → newest for client append
      res.rows.reverse();
    }

    const messages = res.rows.map((r) => ({
      id: Number(r.id),
      user: r.username,
      username: r.username,
      role: r.role || 'user',
      admin: r.role === 'admin',
      text: r.text,
      ts: r.created_at,
      created_at: r.created_at,
    }));

    // rough online: distinct authors in last 15 min
    let online = 0;
    try {
      const o = await query(
        `SELECT COUNT(DISTINCT username)::int AS n
         FROM chat_messages
         WHERE created_at > NOW() - INTERVAL '15 minutes'`
      );
      online = o.rows[0]?.n || 0;
    } catch (_) {
      online = 0;
    }

    return json({ messages, online });
  } catch (e) {
    console.error(e);
    return err('Błąd serwera', 500);
  }
}

/** Logged-in POST — nowa wiadomość */
export async function POST(req) {
  try {
    await ensureTable();
    const session = await getSession();
    if (!session?.sub) return err('Brak sesji', 401);

    const ures = await query(
      'SELECT id, username, role, banned FROM users WHERE id = $1',
      [session.sub]
    );
    if (ures.rowCount === 0) return err('Brak konta', 401);
    const user = ures.rows[0];
    if (user.banned) return err('Konto zbanowane', 403);

    const body = await req.json().catch(() => ({}));
    const text = String(body.text || body.message || '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 200);
    if (!text) return err('Pusta wiadomość', 400);

    const ins = await query(
      `INSERT INTO chat_messages (user_id, username, role, text)
       VALUES ($1, $2, $3, $4)
       RETURNING id, username, role, text, created_at`,
      [user.id, user.username, user.role === 'admin' ? 'admin' : 'user', text]
    );
    const r = ins.rows[0];
    const message = {
      id: Number(r.id),
      user: r.username,
      username: r.username,
      role: r.role,
      admin: r.role === 'admin',
      text: r.text,
      ts: r.created_at,
      created_at: r.created_at,
    };
    return json({ message, ok: true });
  } catch (e) {
    console.error(e);
    return err('Błąd serwera', 500);
  }
}
