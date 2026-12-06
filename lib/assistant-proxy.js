// Aiva on smartplayapps.com: this site holds no model key. The browser talks to this site's own
// /api/site-assistant*, and these functions forward server-to-server to the one assistant endpoint on
// smartplayai.com with SITE_ASSISTANT_SECRET, plus the visitor's hashed address (so limits are per visitor).
// The site is always forced to 'smartplayapps' here. The honesty-test switch is forwarded only when the caller
// itself presents the secret.
const crypto = require('crypto');
const crypto_eq = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const BASE = () => (process.env.SITE_ASSISTANT_URL || 'https://smartplayai.com').replace(/\/$/, '');
const MAX_BODY = 16384;

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error('too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const visitorOf = (req) => crypto.createHash('sha256').update(`smartplayapps:${String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown'}`).digest('hex').slice(0, 64);

function send(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

/** Forward one request. method GET (config) or POST (chat, contact). */
async function forward(req, res, path, method, fallback) {
  const secret = process.env.SITE_ASSISTANT_SECRET || '';
  if (secret.length < 32) {
    console.error('[assistant-proxy] server_config_missing: SITE_ASSISTANT_SECRET');
    return send(res, 503, fallback);
  }
  if (req.method !== method) { res.setHeader('Allow', method); return send(res, 405, { error: 'Method not allowed' }); }
  let body;
  if (method === 'POST') {
    try {
      const d = JSON.parse(await readBody(req));
      if (!d || typeof d !== 'object') throw new Error('bad');
      body = JSON.stringify({ ...d, site: 'smartplayapps' });
    } catch {
      return send(res, 400, { error: 'bad request' });
    }
  }
  const headers = { 'Content-Type': 'application/json', 'x-site-assistant-secret': secret, 'x-visitor': visitorOf(req) };
  const caller = String(req.headers['x-site-assistant-secret'] || '');
  if (req.headers['x-honesty-test'] === '1' && crypto_eq(caller, secret)) headers['x-honesty-test'] = '1';
  try {
    const r = await fetch(BASE() + path, { method, headers, body });
    const text = await r.text();
    res.statusCode = r.status;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    return res.end(text);
  } catch (e) {
    console.error('[assistant-proxy]', e && e.message);
    return send(res, 502, fallback);
  }
}

module.exports = { forward, visitorOf, MAX_BODY };
