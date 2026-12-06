// app/api/me/route.js
export const dynamic = 'force-dynamic';

const { query } = require('../../../lib/db');
const { getSession } = require('../../../lib/auth');
const { json, err } = require('../../../lib/api');

const RANK_DEFS = {
  user:        { id: 'user',        label: 'Gracz',     mult: 1.0,  cashback: 0,    daily: 0 },
  bronze:      { id: 'bronze',      label: 'Brąz',      mult: 1.02, cashback: 0.01, daily: 25 },
  silver:      { id: 'silver',      label: 'Srebro',    mult: 1.04, cashback: 0.02, daily: 50 },
  gold:        { id: 'gold',        label: 'Złoto',     mult: 1.07, cashback: 0.03, daily: 100 },
  platinum:    { id: 'platinum',    label: 'Platyna',   mult: 1.1,  cashback: 0.04, daily: 200 },
  diamond:     { id: 'diamond',     label: 'Diament',   mult: 1.14, cashback: 0.05, daily: 350 },
  elite:       { id: 'elite',       label: 'Elite',     mult: 1.18, cashback: 0.06, daily: 500 },
  vip:         { id: 'vip',         label: 'VIP',       mult: 1.22, cashback: 0.07, daily: 750 },
  legend:      { id: 'legend',      label: 'Legenda',   mult: 1.28, cashback: 0.08, daily: 1000 },
  mythic:      { id: 'mythic',      label: 'Mityczny',  mult: 1.35, cashback: 0.1,  daily: 1500 },
  titan:       { id: 'titan',       label: 'Tytan',     mult: 1.42, cashback: 0.12, daily: 2500 },
  nexus:       { id: 'nexus',       label: 'Nexus',     mult: 1.5,  cashback: 0.15, daily: 5000 },
  moderator:   { id: 'moderator',   label: 'Moderator', mult: 1.1,  cashback: 0.05, daily: 300 },
  admin:       { id: 'admin',       label: 'Admin',     mult: 1.0,  cashback: 0,    daily: 0 },
  owner:       { id: 'owner',       label: 'Owner',     mult: 1.0,  cashback: 0,    daily: 0 },
};
function normalizeRank(r) {
  r = String(r || 'user').trim().toLowerCase();
  if (r === 'mod') r = 'moderator';
  if (r === 'player' || r === 'gracz' || !r) r = 'user';
  return RANK_DEFS[r] ? r : 'user';
}
function getRankDef(r) {
  return RANK_DEFS[normalizeRank(r)] || RANK_DEFS.user;
}

export async function GET() {
  try {
    const session = await getSession();
    if (!session?.sub) return err('Brak sesji', 401);

    const res = await query(
      `SELECT id, username, balance, role, banned, ban_reason, created_at, last_seen_at, rank_daily_at
       FROM users WHERE id = $1`,
      [session.sub]
    );
    if (res.rowCount === 0) return err('Użytkownik nie istnieje', 401);
    const u = res.rows[0];
    if (u.banned) return err('Konto zbanowane', 403);

    try {
      await query('UPDATE users SET last_seen_at = NOW() WHERE id = $1', [u.id]);
    } catch (_) {}

    let redeemed = { rows: [] };
    try {
      redeemed = await query(
        'SELECT code, redeemed_at FROM promo_redemptions WHERE user_id = $1 ORDER BY redeemed_at DESC',
        [u.id]
      );
    } catch (_) {}

    const rankId = normalizeRank(u.role);
    const rank = getRankDef(rankId);

    return json({
      user: {
        id: u.id,
        username: u.username,
        balance: Number(u.balance),
        role: rankId,
        rank: rankId,
        rankMeta: rank,
        rankDailyAt: u.rank_daily_at || null,
        redeemed: redeemed.rows || [],
      },
    });
  } catch (e) {
    // fallback bez rank_daily_at kolumny
    try {
      const session = await getSession();
      if (!session?.sub) return err('Brak sesji', 401);
      const res = await query(
        `SELECT id, username, balance, role, banned, ban_reason, created_at, last_seen_at
         FROM users WHERE id = $1`,
        [session.sub]
      );
      if (res.rowCount === 0) return err('Użytkownik nie istnieje', 401);
      const u = res.rows[0];
      if (u.banned) return err('Konto zbanowane', 403);
      const rankId = normalizeRank(u.role);
      return json({
        user: {
          id: u.id,
          username: u.username,
          balance: Number(u.balance),
          role: rankId,
          rank: rankId,
          rankMeta: getRankDef(rankId),
          redeemed: [],
        },
      });
    } catch (e2) {
      console.error(e, e2);
      return err('Błąd serwera: ' + String(e.message || e).slice(0, 160), 500);
    }
  }
}

export async function POST(req) {
  try {
    const session = await getSession();
    if (!session?.sub) return err('Brak sesji', 401);

    const body = await req.json().catch(() => ({}));
    if (body.action !== 'daily') return err('Nieznana akcja');

    // upewnij się że kolumna istnieje
    try {
      await query('ALTER TABLE users ADD COLUMN IF NOT EXISTS rank_daily_at DATE');
    } catch (_) {}

    const poolRes = await query(
      `SELECT id, balance, role, banned, rank_daily_at FROM users WHERE id = $1`,
      [session.sub]
    );
    if (poolRes.rowCount === 0) return err('Brak konta', 401);
    const u = poolRes.rows[0];
    if (u.banned) return err('Konto zbanowane', 403);

    const rank = getRankDef(u.role);
    if (!rank.daily || rank.daily <= 0) return err('Ta ranga nie ma daily', 400);

    const today = new Date().toISOString().slice(0, 10);
    const last = u.rank_daily_at
      ? new Date(u.rank_daily_at).toISOString().slice(0, 10)
      : null;
    if (last === today) return err('Daily już odebrane dziś', 400);

    const newBal = Number(u.balance) + Number(rank.daily);
    await query(
      `UPDATE users SET balance = $1, rank_daily_at = $2::date, last_seen_at = NOW() WHERE id = $3`,
      [newBal, today, u.id]
    );

    return json({
      ok: true,
      balance: newBal,
      daily: rank.daily,
      rank: rank.id,
      rankMeta: rank,
    });
  } catch (e) {
    console.error(e);
    return err('Błąd serwera: ' + String(e && e.message || e).slice(0, 160), 500);
  }
}
