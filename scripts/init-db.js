/**
 * node scripts/init-db.js
 * Wymaga DATABASE_URL w env lub .env.local
 */
const fs = require('fs');
const path = require('path');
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
  if (!url) {
    console.error('Brak DATABASE_URL');
    process.exit(1);
  }
  const sql = fs.readFileSync(path.join(__dirname, '../sql/schema.sql'), 'utf8');
  const pool = new Pool({
    connectionString: url,
    ssl: url.includes('localhost') ? false : { rejectUnauthorized: false },
  });
  await pool.query(sql);
  console.log('Schema OK');
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
