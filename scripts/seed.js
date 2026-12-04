/**
 * Tworzy konto admina z .env ADMIN_USER / ADMIN_PASS
 * node scripts/seed.js
 */
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

function loadEnv() {
  for (const f of ['.env.local', '.env']) {
    const p = path.join(process.cwd(), f);
    if (!fs.existsSync(p)) continue;
    fs.readFileSync(p, 'utf8').split('\n').forEach((line) => {
      const m = line.match(/^([^#=]+)=(.*)$/);
      if (m && !process.env[m[1].trim()]) {
        process.env[m[1].trim()] = m[2].trim().replace(/^["']|["']$/g, '');
      }
    });
  }
}

async function main() {
  loadEnv();
  const url = process.env.DATABASE_URL;
  const user = process.env.ADMIN_USER || 'admin';
  const pass = process.env.ADMIN_PASS || 'admin123!';
  if (!url) {
    console.error('Brak DATABASE_URL');
    process.exit(1);
  }
  const pool = new Pool({
    connectionString: url,
    ssl: url.includes('localhost') ? false : { rejectUnauthorized: false },
  });
  const hash = await bcrypt.hash(pass, 10);
  const r = await pool.query(
    `INSERT INTO users (username, username_lc, password_hash, balance, role)
     VALUES ($1, $2, $3, 0, 'admin')
     ON CONFLICT (username_lc) DO UPDATE
       SET password_hash = EXCLUDED.password_hash, role = 'admin'
     RETURNING id, username, role`,
    [user, user.toLowerCase(), hash]
  );
  console.log('Admin:', r.rows[0]);
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
