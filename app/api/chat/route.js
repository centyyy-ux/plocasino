// app/api/chat/route.js
// Global chat — widoczny dla wszystkich graczy
const { query } = require('../../../lib/db');
const { getSession } = require('../../../lib/auth');
const { json, err } = require('../../../lib/api');

function noStore(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      Pragma: 'no-cache',
    },
  });
}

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
  await query(`
    CREATE TABLE IF NOT EXISTS chat_meta (
      key TEXT PRIMARY KEY,
      value JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

async function getWipeId() {
  const res = await query(
    `SELECT value FROM chat_meta WHERE key = 'wipe' LIMIT 1`
  );
  if (res.rowCount === 0) return 0;
  const v = res.rows[0].value || {};
  return Number(v.id) || 0;
}

async function bumpWipeId() {
  const cur = await getWipeId();
  const next = cur + 1;
  await query(
    `INSERT INTO chat_meta (key, value, updated_at)
     VALUES ('wipe', $1::jsonb, NOW())
     ON CONFLICT (key) DO UPDATE
       SET value = EXCLUDED.value,
           updated_at = NOW()`,
    [JSON.stringify({ id: next })]
  );
  return next;
}

async function requireAdmin() {
  const session = await getSession();
  if (!session?.sub) return { error: err('Brak sesji', 401) };
  const res = await query('SELECT id, role, banned FROM users WHERE id = $1', [session.sub]);
  if (res.rowCount === 0 || res.rows[0].banned || res.rows[0].role !== 'admin') {
    return { error: err('Brak uprawnień', 403) };
  }
  return { adminId: res.rows[0].id };
}

/** Public GET — lista wiadomości (opcjonalnie ?after=id) */
export async function GET(req) {
  try {
    await ensureTable();
    const url = new URL(req.url);
    const after = Number(url.searchParams.get('after') || 0) || 0;
    const limit = Math.min(80, Math.max(1, Number(url.searchParams.get('limit') || 50) || 50));
    const wipeId = await getWipeId();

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

    return noStore({ messages, online, wipeId });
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

    // admin clear — kasuje czat u wszystkich
    if (body && body.action === 'clear') {
      if (user.role !== 'admin') return err('Brak uprawnień', 403);
      await query('DELETE FROM chat_messages');
      const wipeId = await bumpWipeId();
      return noStore({ ok: true, cleared: true, wipeId });
    }

    const text = String(body.text || body.message || '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 200);
    if (!text) return err('Pusta wiadomość', 400);
    if (text.startsWith('/')) return err('Komendy tylko lokalnie', 400);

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
    return noStore({ message, ok: true });
  } catch (e) {
    console.error(e);
    return err('Błąd serwera', 500);
  }
}
