// app/api/me/route.js
export const dynamic = 'force-dynamic';

const { query } = require('../../../lib/db');
const { getSession } = require('../../../lib/auth');
const { json, err } = require('../../../lib/api');
const { getRankDef, normalizeRank } = require('../../../lib/ranks');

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

    await query('UPDATE users SET last_seen_at = NOW() WHERE id = $1', [u.id]);

    const redeemed = await query(
      'SELECT code, redeemed_at FROM promo_redemptions WHERE user_id = $1 ORDER BY redeemed_at DESC',
      [u.id]
    );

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
        rankDailyAt: u.rank_daily_at,
        redeemed: redeemed.rows,
      },
    });
  } catch (e) {
    console.error(e);
    return err('Błąd serwera', 500);
  }
}

/** POST { action: 'daily' } — odbierz daily rank bonus (1x / dzień, DB) */
export async function POST(req) {
  try {
    const session = await getSession();
    if (!session?.sub) return err('Brak sesji', 401);

    const body = await req.json().catch(() => ({}));
    if (body.action !== 'daily') return err('Nieznana akcja');

    const poolRes = await query(
      `SELECT id, balance, role, banned, rank_daily_at FROM users WHERE id = $1 FOR UPDATE`,
      [session.sub]
    ).catch(async () => {
      // fallback if FOR UPDATE outside txn — plain select
      return query(
        `SELECT id, balance, role, banned, rank_daily_at FROM users WHERE id = $1`,
        [session.sub]
      );
    });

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
    return err('Błąd serwera', 500);
  }
}
