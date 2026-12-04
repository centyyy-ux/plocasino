export default function Home() {
  return (
    <main style={{ maxWidth: 720, margin: '40px auto', padding: 24 }}>
      <h1 style={{ fontSize: 28, marginBottom: 8 }}>SHUFFLE</h1>
      <p style={{ color: '#8b8b93', marginBottom: 24 }}>
        Backend API + Postgres. Kasyno UI → <code>/casino.html</code>
      </p>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <a href="/casino.html" style={btn}>Otwórz kasyno</a>
        <a href="/admin" style={{ ...btn, background: '#1a1a1d', border: '1px solid #2a2a2e' }}>
          Panel admina
        </a>
      </div>
      <ul style={{ marginTop: 32, color: '#8b8b93', lineHeight: 1.7, fontSize: 14 }}>
        <li>POST /api/auth/register · login · logout</li>
        <li>GET /api/me</li>
        <li>POST /api/promo/redeem · GET /api/promo/redeem</li>
        <li>POST /api/bet</li>
        <li>GET /api/admin/users · POST /api/admin/balance · POST /api/admin/ban</li>
      </ul>
    </main>
  );
}

const btn = {
  display: 'inline-block',
  padding: '12px 18px',
  background: '#7c3aed',
  color: '#fff',
  borderRadius: 8,
  textDecoration: 'none',
  fontWeight: 600,
};
