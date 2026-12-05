// lib/ranks.js

export const VIP_RANKS = {
  none: {
    key: 'none',
    label: 'Brak rangi',
    badge: '',
    lossCashback: 0,
    winBoost: 0,
    description: 'Standardowy gracz bez dodatkowych bonusów.',
  },
  starter_vip: {
    key: 'starter_vip',
    label: 'Starter VIP',
    badge: 'STARTER VIP',
    lossCashback: 0.01,
    winBoost: 0,
    description: '1% zwrotu z przegranych zakładów.',
  },
  bronze_vip: {
    key: 'bronze_vip',
    label: 'Bronze VIP',
    badge: 'BRONZE',
    lossCashback: 0.02,
    winBoost: 0.02,
    description: '2% zwrotu przegranych + 2% bonusu do wygranych.',
  },
  silver_vip: {
    key: 'silver_vip',
    label: 'Silver VIP',
    badge: 'SILVER',
    lossCashback: 0.035,
    winBoost: 0.03,
    description: '3.5% zwrotu przegranych + 3% bonusu do wygranych.',
  },
  gold_vip: {
    key: 'gold_vip',
    label: 'Gold VIP',
    badge: 'GOLD',
    lossCashback: 0.05,
    winBoost: 0.05,
    description: '5% zwrotu przegranych + 5% bonusu do wygranych + wyróżnienie.',
  },
  platinum_vip: {
    key: 'platinum_vip',
    label: 'Platinum VIP',
    badge: 'PLATINUM',
    lossCashback: 0.07,
    winBoost: 0.08,
    description: '7% zwrotu przegranych + 8% bonusu do wygranych.',
  },
  diamond_vip: {
    key: 'diamond_vip',
    label: 'Diamond VIP',
    badge: 'DIAMOND',
    lossCashback: 0.10,
    winBoost: 0.12,
    description: '10% zwrotu przegranych + 12% bonusu do wygranych.',
  },
  high_roller: {
    key: 'high_roller',
    label: 'High Roller',
    badge: 'HIGH ROLLER',
    lossCashback: 0.08,
    winBoost: 0.10,
    description: 'Dla dużych stawek: 8% zwrotu przegranych + 10% do wygranych.',
  },
  og_legend: {
    key: 'og_legend',
    label: 'OG Legend',
    badge: 'OG LEGEND',
    lossCashback: 0.06,
    winBoost: 0.07,
    description: 'Ranga uznaniowa od admina: 6% zwrotu przegranych + 7% do wygranych.',
  },
  tester: {
    key: 'tester',
    label: 'Beta Tester',
    badge: 'TESTER',
    lossCashback: 0.05,
    winBoost: 0.05,
    description: 'Dla testerów: 5% zwrotu przegranych + 5% do wygranych.',
  },
  sponsor: {
    key: 'sponsor',
    label: 'Sponsor',
    badge: 'SPONSOR',
    lossCashback: 0.10,
    winBoost: 0.10,
    description: 'Wspierający projekt: 10% zwrotu przegranych + 10% do wygranych.',
  },
  royal_vip: {
    key: 'royal_vip',
    label: 'Royal VIP',
    badge: 'ROYAL VIP',
    lossCashback: 0.15,
    winBoost: 0.15,
    description: 'Najwyższa ranga od admina: 15% zwrotu przegranych + 15% do wygranych.',
  },
};

export function getVipRank(rankKey) {
  return VIP_RANKS[rankKey] || VIP_RANKS.none;
}

/**
 * Liczy realną wypłatę/zwrot na serwerze:
 * - przy wygranej (basePayout > 0): basePayout * (1 + winBoost)
 * - przy przegranej (basePayout === 0): bet * lossCashback
 */
export function calculateRankAdjustedOutcome({ bet, basePayout, vipRank }) {
  const rank = getVipRank(vipRank);
  const safeBet = Math.max(0, Number(bet) || 0);
  const safeBasePayout = Math.max(0, Number(basePayout) || 0);

  if (safeBasePayout > 0) {
    const finalPayout = Number((safeBasePayout * (1 + rank.winBoost)).toFixed(2));
    return { finalPayout, cashback: 0, rank };
  }

  const cashback = Number((safeBet * rank.lossCashback).toFixed(2));
  return { finalPayout: cashback, cashback, rank };
}

class SoundManager {
  constructor() {
    this.muted =
      typeof localStorage !== 'undefined' && localStorage.getItem('sound_muted') === 'true';
    this.ctx = null;
  }

  _ensureCtx() {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('sound_muted', String(this.muted));
    }
    if (!this.muted) this.play('click');
    return this.muted;
  }

  play(type = 'click') {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'win') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.08);
      osc.frequency.setValueAtTime(783.99, now + 0.16);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.start(now);
      osc.stop(now + 0.32);
    } else if (type === 'lose') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.22);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.22);
    } else if (type === 'rankup') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(554.37, now + 0.09);
      osc.frequency.setValueAtTime(659.25, now + 0.18);
      osc.frequency.setValueAtTime(880, now + 0.27);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      osc.start(now);
      osc.stop(now + 0.42);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.05);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.start(now);
      osc.stop(now + 0.05);
    }
  }
}

export const sound = new SoundManager();

export function toggleFavoriteGame(currentFavorites = [], gameKey) {
  const list = Array.isArray(currentFavorites) ? currentFavorites : [];
  return list.includes(gameKey) ? list.filter((k) => k !== gameKey) : [...list, gameKey];
}

export async function handleAdminCmd(rawInput, actor, actions) {
  if (!actor || actor.role !== 'admin') {
    return 'Błąd: brak uprawnień administratora.';
  }
  const parts = String(rawInput || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  const cmd = parts[0].toLowerCase();

  if (cmd === 'ranks') {
    return Object.values(VIP_RANKS)
      .map((r) => `${r.key} -> ${r.label} | ${r.description}`)
      .join('\n');
  }

  if (cmd === 'userinfo') {
    const q = parts[1];
    if (!q) return 'Użycie: userinfo <nick_lub_id>';
    const u = await actions.findUser(q);
    if (!u) return `Nie znaleziono gracza: ${q}`;
    const rank = getVipRank(u.vip_rank);
    const favCount = Array.isArray(u.favorite_games) ? u.favorite_games.length : 0;
    return [
      `=== PODGLĄD GRACZA: ${u.username} ===`,
      `ID: ${u.id}`,
      `Saldo: ${Number(u.balance ?? 0).toFixed(2)}`,
      `Rola: ${u.role || 'user'}`,
      `Ranga VIP: ${rank.label} (${rank.key})`,
      `Ban: ${u.banned ? `TAK (${u.ban_reason || 'brak powodu'})` : 'NIE'}`,
      `Ulubione gry: ${favCount}`,
      `Ostatnio widziany: ${u.last_seen_at || '-'}`,
      `Utworzony: ${u.created_at || '-'}`,
    ].join('\n');
  }

  if (cmd === 'setrank') {
    const [, q, rankKey] = parts;
    if (!q || !rankKey) return 'Użycie: setrank <nick_lub_id> <ranga>';
    if (!VIP_RANKS[rankKey]) {
      return `Nieznana ranga "${rankKey}". Wpisz "ranks", aby zobaczyć listę.`;
    }
    const u = await actions.findUser(q);
    if (!u) return `Nie znaleziono gracza: ${q}`;
    await actions.setUserRank(u.id, rankKey);
    sound.play('rankup');
    return `Nadano rangę "${VIP_RANKS[rankKey].label}" (${rankKey}) graczowi ${u.username}.`;
  }

  if (cmd === 'removerank') {
    const q = parts[1];
    if (!q) return 'Użycie: removerank <nick_lub_id>';
    const u = await actions.findUser(q);
    if (!u) return `Nie znaleziono gracza: ${q}`;
    await actions.setUserRank(u.id, 'none');
    return `Zdjęto rangę graczowi ${u.username} (ustawiono: none).`;
  }

  if (cmd === 'top') {
    const mode = parts[1] === 'wins' ? 'wins' : 'balance';
    const rows = await actions.getLeaderboard(mode);
    if (!rows.length) return 'Brak danych do rankingu.';
    return rows
      .map((r) => `#${r.pos} ${r.username} [${r.vipRank.badge || 'USER'}] — ${r.valueLabel}`)
      .join('\n');
  }

  return `Nieznana komenda "${cmd}". Dostępne: userinfo, setrank, removerank, ranks, top.`;
}
