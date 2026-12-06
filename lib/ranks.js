/** Shared rank ladder — server source of truth */
const RANK_DEFS = {
  user:        { id: 'user',        label: 'Gracz',     mult: 1.0,  cashback: 0,    daily: 0,    staff: false },
  bronze:      { id: 'bronze',      label: 'Brąz',      mult: 1.01, cashback: 0.005,daily: 10,   staff: false },
  silver:      { id: 'silver',      label: 'Srebro',    mult: 1.02, cashback: 0.008,daily: 20,   staff: false },
  gold:        { id: 'gold',        label: 'Złoto',     mult: 1.03, cashback: 0.01, daily: 40,   staff: false },
  platinum:    { id: 'platinum',    label: 'Platyna',   mult: 1.04, cashback: 0.012,daily: 70,   staff: false },
  diamond:     { id: 'diamond',     label: 'Diament',   mult: 1.05, cashback: 0.015,daily: 100,  staff: false },
  elite:       { id: 'elite',       label: 'Elite',     mult: 1.06, cashback: 0.018,daily: 140,  staff: false },
  vip:         { id: 'vip',         label: 'VIP',       mult: 1.07, cashback: 0.02, daily: 180,  staff: false },
  legend:      { id: 'legend',      label: 'Legenda',   mult: 1.08, cashback: 0.022,daily: 220,  staff: false },
  mythic:      { id: 'mythic',      label: 'Mityczny',  mult: 1.09, cashback: 0.025,daily: 280,  staff: false },
  titan:       { id: 'titan',       label: 'Tytan',     mult: 1.10, cashback: 0.028,daily: 350,  staff: false },
  nexus:       { id: 'nexus',       label: 'Nexus',     mult: 1.12, cashback: 0.03, daily: 500,  staff: false },
  moderator:   { id: 'moderator',   label: 'Moderator', mult: 1.05, cashback: 0.015,daily: 100,  staff: true },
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

function isStaffOrAdmin(r) {
  const id = normalizeRank(r);
  return id === 'moderator' || id === 'admin' || id === 'owner';
}

module.exports = { RANK_DEFS, normalizeRank, getRankDef, isAdminRole, isStaffRole, isStaffOrAdmin };
