// app/api/admin/promo/route.js
export const dynamic = 'force-dynamic';

const { query } = require('../../../../lib/db');
const { getSession } = require('../../../../lib/auth');
const { json, err } = require('../../../../lib/api');
const { isStaffOrAdmin } = require('../../../../lib/ranks');

async function requireStaff() {
  const session = await getSession();
  if (!session?.sub) return { error: err('Brak sesji', 401) };
  const res = await query('SELECT id, role, banned FROM users WHERE id = $1', [session.sub]);
  if (res.rowCount === 0 || res.rows[0].banned || !isStaffOrAdmin(res.rows[0].role)) {
    return { error: err('Brak uprawnień', 403) };
  }
  return { adminId: res.rows[0].id };
}

export async function GET() {
  try {
    const gate = await requireStaff();
    if (gate.error) return gate.error;

    const res = await query(
      `SELECT code, amount, active, max_uses, used_count, created_at
       FROM promo_codes ORDER BY created_at DESC`
    );
    return json({
      codes: res.rows.map((r) => ({
        code: r.code,
        amount: Number(r.amount),
        active: r.active,
        max_uses: r.max_uses,
        used_count: r.used_count,
        created_at: r.created_at,
      })),
    });
  } catch (e) {
    console.error(e);
    return err('Błąd serwera', 500);
  }
}

export async function POST(req) {
  try {
    const gate = await requireStaff();
    if (gate.error) return gate.error;

    const body = await req.json().catch(() => ({}));
    const code = String(body.code || '').trim().toUpperCase();
    const amount = Number(body.amount);
    const active = body.active === undefined ? true : Boolean(body.active);
    const maxUses = body.max_uses != null ? Number(body.max_uses) : null;

    if (!code || code.length < 2) return err('Podaj kod (min. 2 znaki)');
    if (!Number.isFinite(amount) || amount <= 0) return err('Nieprawidłowa kwota');

    const res = await query(
      `INSERT INTO promo_codes (code, amount, active, max_uses)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (code) DO UPDATE
         SET amount = EXCLUDED.amount,
             active = EXCLUDED.active,
             max_uses = COALESCE(EXCLUDED.max_uses, promo_codes.max_uses)
       RETURNING code, amount, active, max_uses, used_count`,
      [code, amount, active, Number.isFinite(maxUses) ? maxUses : null]
    );

    try {
      await query(
        `INSERT INTO admin_actions (admin_id, action, target_id, meta)
         VALUES ($1, $2, NULL, $3)`,
        [gate.adminId, 'promo_upsert', JSON.stringify({ code, amount, active, max_uses: maxUses })]
      );
    } catch (_) {}

    const r = res.rows[0];
    return json({
      code: {
        code: r.code,
        amount: Number(r.amount),
        active: r.active,
        max_uses: r.max_uses,
        used_count: r.used_count,
      },
    });
  } catch (e) {
    console.error(e);
    return err('Błąd serwera', 500);
  }
}
