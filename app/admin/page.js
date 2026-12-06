'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';

const RANKS = [
  'user', 'bronze', 'silver', 'gold', 'platinum', 'diamond',
  'elite', 'vip', 'legend', 'mythic', 'titan', 'nexus',
  'moderator', 'admin', 'owner',
];

function isStaff(role) {
  const r = String(role || '').toLowerCase();
  return r === 'moderator' || r === 'admin' || r === 'owner' || r === 'superadmin';
}

export default function AdminPage() {
  const [me, setMe] = useState(null);
  const [users, setUsers] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const meRes = await fetch('/api/me', { credentials: 'include', cache: 'no-store' });
      const meData = await meRes.json().catch(() => ({}));
      if (!meRes.ok) {
        setError(meData.error || 'Brak sesji');
        setMe(null);
        setUsers([]);
        return;
      }
      const user = meData.user || meData;
      setMe(user);

      if (!isStaff(user.role || user.rank)) {
        setError('Brak roli admin (role=' + (user.role || user.rank || '?') + ')');
        setUsers([]);
        return;
      }

      const res = await fetch('/api/admin/users', { credentials: 'include', cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Nie udało się pobrać listy');
        setUsers([]);
        return;
      }
      setUsers(Array.isArray(data.users) ? data.users : []);
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function setRole(username, role) {
    setBusy(username + ':role');
    setError('');
    try {
      const res = await fetch('/api/admin/role', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, role }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Błąd nadania rangi');
      await load();
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setBusy('');
    }
  }

  async function setBan(username, banned) {
    setBusy(username + ':ban');
    setError('');
    try {
      const res = await fetch('/api/admin/ban', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, banned, reason: banned ? 'ban' : null }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Błąd bana');
      await load();
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setBusy('');
    }
  }

  const styles = {
    page: { minHeight: '100vh', background: '#0a0a0f', color: '#e2e8f0', padding: '40px 20px', fontFamily: 'system-ui,sans-serif' },
    wrap: { maxWidth: 1100, margin: '0 auto' },
    head: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
    title: { fontSize: 28, fontWeight: 800, margin: 0 },
    link: { color: '#a78bfa', textDecoration: 'none' },
    muted: { color: '#94a3b8', marginBottom: 12 },
    err: { color: '#f87171', marginBottom: 16, fontWeight: 600 },
    btn: { background: '#7c3aed', color: '#fff', border: 0, borderRadius: 10, padding: '10px 16px', fontWeight: 700, cursor: 'pointer' },
    table: { width: '100%', borderCollapse: 'collapse', marginTop: 16 },
    th: { textAlign: 'left', padding: '10px 8px', borderBottom: '1px solid #272736', color: '#94a3b8', fontSize: 13 },
    td: { padding: '10px 8px', borderBottom: '1px solid #1f1f2a', fontSize: 14 },
    select: { background: '#14141d', color: '#fff', border: '1px solid #333', borderRadius: 8, padding: '6px 8px' },
    ban: { background: '#dc2626', color: '#fff', border: 0, borderRadius: 8, padding: '6px 10px', cursor: 'pointer', fontWeight: 700 },
    unban: { background: '#16a34a', color: '#fff', border: 0, borderRadius: 8, padding: '6px 10px', cursor: 'pointer', fontWeight: 700 },
  };

  return (
    <div style={styles.page}>
      <div style={styles.wrap}>
        <div style={styles.head}>
          <h1 style={styles.title}>Admin</h1>
          <Link href="/" style={styles.link}>← kasyno</Link>
        </div>

        <p style={styles.muted}>
          Zalogowany:{' '}
          <b>{me ? me.username : '—'}</b>
          {me ? ` (${me.role || me.rank || '?'})` : ''}
        </p>

        {error ? <p style={styles.err}>{error}</p> : null}

        <button type="button" style={styles.btn} onClick={load} disabled={loading}>
          {loading ? 'Ładowanie…' : 'Odśwież'}
        </button>

        <table style={styles.table}>
          <thead>
            <tr>
              <th style={styles.th}>Nick</th>
              <th style={styles.th}>Saldo</th>
              <th style={styles.th}>Rola</th>
              <th style={styles.th}>Ban</th>
              <th style={styles.th}>Ostatnio</th>
              <th style={styles.th}>Akcje</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id || u.username}>
                <td style={styles.td}>{u.username}</td>
                <td style={styles.td}>{Number(u.balance || 0).toFixed(2)} zł</td>
                <td style={styles.td}>
                  <select
                    style={styles.select}
                    value={normalizeSelect(u.role)}
                    disabled={busy === u.username + ':role'}
                    onChange={(e) => setRole(u.username, e.target.value)}
                  >
                    {RANKS.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </td>
                <td style={styles.td}>{u.banned ? 'TAK' : 'nie'}</td>
                <td style={styles.td}>
                  {u.last_seen_at ? new Date(u.last_seen_at).toLocaleString('pl-PL') : '—'}
                </td>
                <td style={styles.td}>
                  {u.banned ? (
                    <button type="button" style={styles.unban} disabled={!!busy} onClick={() => setBan(u.username, false)}>
                      Odbanuj
                    </button>
                  ) : (
                    <button type="button" style={styles.ban} disabled={!!busy} onClick={() => setBan(u.username, true)}>
                      Ban
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function normalizeSelect(r) {
  r = String(r || 'user').toLowerCase();
  if (RANKS.includes(r)) return r;
  return 'user';
}
