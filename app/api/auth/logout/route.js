const { clearSessionCookie } = require('../../../../lib/auth');
const { json } = require('../../../../lib/api');

export async function POST() {
  clearSessionCookie();
  return json({ ok: true });
}
