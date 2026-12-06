// app/api/config/route.js
// Global event config — widoczne dla WSZYSTKICH graczy
const { query } = require('../../../lib/db');
const { getSession } = require('../../../lib/auth');
const { json, err } = require('../../../lib/api');
const { isAdminRole, normalizeRank } = require('../../../lib/ranks');

const DEFAULTS = {
  winMultiplier: 0.75,
  luckyBoost: false,
  maintenance: false,
  eventTitle: null,
};

async function ensureTable() {
  await query(`
    CREATE TABLE IF NOT EXISTS site_config (
      key TEXT PRIMARY KEY,
      value JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

async function readConfig() {
  await ensureTable();
  const res = await query(
    `SELECT value FROM site_config WHERE key = 'global' LIMIT 1`
  );
  if (res.rowCount === 0) return { ...DEFAULTS };
  const v = res.rows[0].value || {};
  return {
    winMultiplier: Number(v.winMultiplier) > 0 ? Number(v.winMultiplier) : 0.85,
    luckyBoost: !!v.luckyBoost,
    maintenance: !!v.maintenance,
    eventTitle: v.eventTitle || null,
  };
}

async function writeConfig(next) {
  await ensureTable();
  await query(
    `INSERT INTO site_config (key, value, updated_at)
     VALUES ('global', $1::jsonb, NOW())
     ON CONFLICT (key) DO UPDATE
       SET value = EXCLUDED.value,
           updated_at = NOW()`,
    [JSON.stringify(next)]
  );
}

async function requireAdmin() {
  const session = await getSession();
  if (!session?.sub) return { error: err('Brak sesji', 401) };
  const res = await query('SELECT id, role, banned FROM users WHERE id = $1', [session.sub]);
  if (res.rowCount === 0 || res.rows[0].banned || !isAdminRole(normalizeRank(res.rows[0].role))) {
    return { error: err('Brak uprawnień', 403) };
  }
  return { adminId: res.rows[0].id };
}

/** Public — każdy gracz pobiera aktualny event */
export async function GET() {
  try {
    const cfg = await readConfig();
    return json(cfg);
  } catch (e) {
    console.error(e);
    return err('Błąd serwera', 500);
  }
}
/** Admin — ustawia mnożnik / lucky / maintenance */
export async function POST(req) {
  try {
    const gate = await requireAdmin();
    if (gate.error) return gate.error;

    const body = await req.json().catch(() => ({}));
    const cur = await readConfig();

    const next = {
      winMultiplier:
        body.winMultiplier != null && Number(body.winMultiplier) > 0
          ? Number(body.winMultiplier)
          : cur.winMultiplier,
      luckyBoost:
        body.luckyBoost != null ? Boolean(body.luckyBoost) : cur.luckyBoost,
      maintenance:
        body.maintenance != null ? Boolean(body.maintenance) : cur.maintenance,
      eventTitle:
        body.eventTitle !== undefined
          ? (body.eventTitle ? String(body.eventTitle).slice(0, 120) : null)
          : cur.eventTitle,
    };

    await writeConfig(next);

    try {
      await query(
        `INSERT INTO admin_actions (admin_id, action, target_id, meta)
         VALUES ($1, $2, NULL, $3)`,
        [gate.adminId, 'set_config', JSON.stringify(next)]
      );
    } catch (_) {
      /* tabela opcjonalna */
    }

    return json(next);
  } catch (e) {
    console.error(e);
    return err('Błąd serwera', 500);
  }
}
