/**
 * Bridge: podmienia localStorage auth/saldo na API.
 * Ładowany przed logiką kasyna w casino.html
 */
(function () {
  const API = '';

  window.ShuffleAPI = {
    async register(username, password, email) {
      const res = await fetch(API + '/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ username, password, email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Register failed');
      return data.user;
    },
    async login(username, password) {
      const res = await fetch(API + '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Login failed');
      return data.user;
    },
    async logout() {
      await fetch(API + '/api/auth/logout', { method: 'POST', credentials: 'include' });
    },
    async me() {
      const res = await fetch(API + '/api/me', { credentials: 'include' });
      if (res.status === 401) return null;
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'me failed');
      return data.user;
    },
    async redeem(code) {
      const res = await fetch(API + '/api/promo/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Kod odrzucony');
      return data;
    },
    async listPromo() {
      const res = await fetch(API + '/api/promo/redeem', { credentials: 'include' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Błąd listy kodów');
      return data.codes;
    },
    async settle(game, bet, payout, meta) {
      const res = await fetch(API + '/api/bet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ game, bet, payout, meta }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Bet failed');
      return data;
    },
    async listUsers() {
      const res = await fetch(API + '/api/admin/users', { credentials: 'include' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Błąd listy kont');
      return data.users || [];
    },
    async adminSetBalance(username, balance, reason) {
      const res = await fetch(API + '/api/admin/balance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ username, balance, reason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Błąd zmiany salda');
      // route returns { user: { balance, ... } } — normalize for CMD UI
      if (data && data.balance == null && data.user && data.user.balance != null) {
        data.balance = Number(data.user.balance);
      }
      return data;
    },
    async adminBan(username, banned, reason) {
      const res = await fetch(API + '/api/admin/ban', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ username, banned: !!banned, reason: reason || null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Błąd ban/unban');
      return data;
    },
    async adminSetRole(username, role) {
      const res = await fetch(API + '/api/admin/role', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ username, role: String(role || 'user').toLowerCase() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Błąd zmiany rangi');
      return data;
    },
    async adminCreatePromo(code, amount, maxUses) {
      const res = await fetch(API + '/api/admin/promo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          code,
          amount: Number(amount),
          max_uses: maxUses != null ? Number(maxUses) : null,
          active: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Błąd tworzenia kodu');
      return data;
    },
    async adminLogs() {
      const res = await fetch(API + '/api/admin/logs', { credentials: 'include' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Błąd logów');
      return data.logs || [];
    },

    /* ===== GLOBAL CONFIG (mnożnik / event / maintenance) ===== */
    async getConfig() {
      const res = await fetch(API + '/api/config', {
        credentials: 'include',
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Config failed');
      return data.config || data;
    },
    async adminSetConfig(cfg) {
      const res = await fetch(API + '/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(cfg || {}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Set config failed');
      return data.config || data;
    },
    async setConfig(cfg) {
      return this.adminSetConfig(cfg);
    },

    /* ===== GLOBAL CHAT ===== */
    async chatFetch(afterId) {
      const q = afterId ? ('?after=' + encodeURIComponent(String(afterId))) : '';
      const res = await fetch(API + '/api/chat' + q, {
        credentials: 'include',
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Chat fetch failed');
      return data;
    },
    async chatClear() {
      const res = await fetch(API + '/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action: 'clear' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Chat clear failed');
      return data;
    },
    async chatSend(text) {
      const res = await fetch(API + '/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ text: String(text || '').slice(0, 200) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Chat send failed');
      return data;
    },
  };
})();
