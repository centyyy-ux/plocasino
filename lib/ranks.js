/** Shared rank ladder — server source of truth */
const RANK_DEFS = {
  user:        { id: 'user',        label: 'Gracz',     mult: 1.0,  cashback: 0,    daily: 0,    staff: false },
  bronze:      { id: 'bronze',      label: 'Brąz',      mult: 1.02, cashback: 0.01, daily: 25,   staff: false },
  silver:      { id: 'silver',      label: 'Srebro',    mult: 1.04, cashback: 0.02, daily: 50,   staff: false },
  gold:        { id: 'gold',        label: 'Złoto',     mult: 1.07, cashback: 0.03, daily: 100,  staff: false },
  platinum:    { id: 'platinum',    label: 'Platyna',   mult: 1.1,  cashback: 0.04, daily: 200,  staff: false },
  diamond:     { id: 'diamond',     label: 'Diament',   mult: 1.14, cashback: 0.05, daily: 350,  staff: false },
  elite:       { id: 'elite',       label: 'Elite',     mult: 1.18, cashback: 0.06, daily: 500,  staff: false },
  vip:         { id: 'vip',         label: 'VIP',       mult: 1.22, cashback: 0.07, daily: 750,  staff: false },
  legend:      { id: 'legend',      label: 'Legenda',   mult: 1.28, cashback: 0.08, daily: 1000, staff: false },
  mythic:      { id: 'mythic',      label: 'Mityczny',  mult: 1.35, cashback: 0.1,  daily: 1500, staff: false },
  titan:       { id: 'titan',       label: 'Tytan',     mult: 1.42, cashback: 0.12, daily: 2500, staff: false },
  nexus:       { id: 'nexus',       label: 'Nexus',     mult: 1.5,  cashback: 0.15, daily: 5000, staff: false },
  moderator:   { id: 'moderator',   label: 'Moderator', mult: 1.1,  cashback: 0.05, daily: 300,  staff: true },
  admin:       { id: 'admin',       label: 'Admin',     mult: 1.0,  cashback: 0,    daily: 0,    staff: true },
  owner:       { id: 'owner',       label: 'Owner',     mult: 1.0,  cashback: 0,    daily: 0,    staff: true },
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

function isAdminRole(r) {
  const id = normalizeRank(r);
  return id === 'admin' || id === 'owner';
}

function isStaffRole(r) {
  return !!getRankDef(r).staff;
}

module.exports = { RANK_DEFS, normalizeRank, getRankDef, isAdminRole, isStaffRole };
