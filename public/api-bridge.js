/**
 * Bridge: podmienia localStorage auth/saldo na API.
 * Ładowany przed logiką kasyna w casino.html
 */
(function () {
  const API = '';

  async function tryFetchJson(paths, options) {
    let lastErr = null;
    for (const p of paths) {
      try {
        const res = await fetch(API + p, Object.assign({ credentials: 'include' }, options));
        const data = await res.json().catch(() => ({}));
        if (res.ok) return data;
        if (res.status !== 404) {
          lastErr = new Error(data.error || `HTTP ${res.status}`);
        }
      } catch (e) {
        lastErr = e;
      }
    }
    if (lastErr) throw lastErr;
    throw new Error('Brak działającego endpointu API');
  }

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
    /** bet = stawka, payout = ile wraca na konto (0 przegrana) */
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
      const data = await tryFetchJson(['/api/admin/users', '/api/users']);
      if (Array.isArray(data)) return data;
      return data.users || [];
    },
    async adminSetBalance(username, balance, reason) {
      return tryFetchJson(['/api/admin/balance', '/api/users/balance'], {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, balance, reason }),
      });
    },
    async adminSetUser(payload) {
      return tryFetchJson(['/api/admin/user', '/api/users/role'], {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    },
  };
})();
