'use client';

import { useEffect, useState } from 'react';

export default function AdminPage() {
  const [users, setUsers] = useState([]);
  const [error, setError] = useState('');
  const [me, setMe] = useState(null);

  async function load() {
    setError('');
    const meRes = await fetch('/api/me');
    if (!meRes.ok) {
      setError('Zaloguj się na konto admina');
      setMe(null);
      return;
    }
    const meData = await meRes.json();
    setMe(meData.user);
    if (meData.user.role !== 'admin') {
      setError('Brak roli admin');
      return;
    }
    const res = await fetch('/api/admin/users');
    if (!res.ok) {
      setError('Nie udało się pobrać listy');
      return;
    }
    const data = await res.json();
    setUsers(data.users || []);
  }

  useEffect(() => {
    load();
  }, []);

  async function setBalance(userId, balance) {
    const res = await fetch('/api/admin/balance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, balance: Number(balance) }),
    });
    if (!res.ok) {
      const e = await res.json();
      alert(e.error || 'Błąd');
      return;
    }
    load();
  }

  async function ban(userId, banned, reason) {
    const res = await fetch('/api/admin/ban', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, banned, reason }),
    });
    if (!res.ok) {
      const e = await res.json();
      alert(e.error || 'Błąd');
      return;
    }
    load();
  }

  return (
    <main style={{ maxWidth: 1000, margin: '24px auto', padding: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1>Admin</h1>
        <a href="/casino.html" style={{ color: '#a78bfa' }}>← kasyno</a>
      </div>
      {me && (
        <p style={{ color: '#8b8b93', fontSize: 14 }}>
          Zalogowany: <strong style={{ color: '#e8e8ea' }}>{me.username}</strong> ({me.role})
        </p>
      )}
      {error && <p style={{ color: '#ef4444' }}>{error}</p>}
      <button
        onClick={load}
        style={{ marginBottom: 16, padding: '8px 14px', background: '#7c3aed', color: '#fff', border: 0, borderRadius: 8, cursor: 'pointer' }}
      >
        Odśwież
      </button>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
        <thead>
          <tr style={{ textAlign: 'left', borderBottom: '1px solid #2a2a2e' }}>
            <th style={{ padding: 8 }}>Nick</th>
            <th>Saldo</th>
            <th>Rola</th>
            <th>Ban</th>
            <th>Ostatnio</th>
            <th>Akcje</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id} style={{ borderBottom: '1px solid #1a1a1d' }}>
              <td style={{ padding: 8 }}>{u.username}</td>
              <td>{Number(u.balance).toFixed(2)} zł</td>
              <td>{u.role}</td>
              <td>{u.banned ? `TAK (${u.ban_reason || '—'})` : 'nie'}</td>
              <td>{u.last_seen_at ? new Date(u.last_seen_at).toLocaleString('pl-PL') : '—'}</td>
              <td style={{ padding: 8 }}>
                <button
                  style={smallBtn}
                  onClick={() => {
                    const v = prompt('Nowe saldo', String(u.balance));
                    if (v != null) setBalance(u.id, v);
                  }}
                >
                  Saldo
                </button>{' '}
                {!u.banned ? (
                  <button
                    style={smallBtn}
                    onClick={() => {
                      const r = prompt('Powód bana', 'abuse');
                      ban(u.id, true, r || 'ban');
                    }}
                  >
                    Ban
                  </button>
                ) : (
                  <button style={smallBtn} onClick={() => ban(u.id, false, null)}>
                    Unban
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}

const smallBtn = {
  padding: '4px 8px',
  fontSize: 12,
  background: '#1a1a1d',
  color: '#e8e8ea',
  border: '1px solid #2a2a2e',
  borderRadius: 6,
  cursor: 'pointer',
};
