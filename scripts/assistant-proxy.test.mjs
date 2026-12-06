// smartplayapps.com's Aiva proxy: forwards to smartplayai.com server-to-server, forces site=smartplayapps, sends the
// shared secret and a hashed visitor, passes the honesty-test switch only for a caller holding the secret, fails
// closed without its secret, and this repo never holds a model key. Run: node --test scripts/assistant-proxy.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const SECRET = 'a'.repeat(64);
const { forward } = require('../lib/assistant-proxy.js');

function run(path, method, body, headers = {}, upstream = () => new Response('{"reply":"ok"}', { status: 200 })) {
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init }); return upstream(); };
  return new Promise((resolve) => {
    const chunks = body ? [Buffer.from(JSON.stringify(body))] : [];
    const req = { method, headers: { 'x-forwarded-for': '203.0.113.9', ...headers }, on(ev, fn) { if (ev === 'data') chunks.forEach(fn); if (ev === 'end') setTimeout(fn, 0); }, destroy() {} };
    const res = { statusCode: 0, h: {}, setHeader(k, v) { this.h[k] = v; }, end(t) { globalThis.fetch = realFetch; resolve({ status: this.statusCode, body: t, calls }); } };
    forward(req, res, path, method, { fallback: true });
  });
}

test('chat is forwarded with the secret, a hashed visitor and site forced to smartplayapps', async () => {
  process.env.SITE_ASSISTANT_SECRET = SECRET;
  const out = await run('/api/site-assistant', 'POST', { site: 'smartplayai', messages: [{ role: 'user', content: 'hi' }] });
  assert.equal(out.status, 200);
  assert.equal(out.calls[0].url, 'https://smartplayai.com/api/site-assistant');
  const h = out.calls[0].init.headers;
  assert.equal(h['x-site-assistant-secret'], SECRET);
  assert.match(h['x-visitor'], /^[0-9a-f]{64}$/);
  assert.ok(!JSON.stringify(h).includes('203.0.113.9'), 'raw address never forwarded');
  assert.equal(JSON.parse(out.calls[0].init.body).site, 'smartplayapps');
  assert.equal(h['x-honesty-test'], undefined);
});

test('the honesty-test switch passes only for a caller holding the secret', async () => {
  process.env.SITE_ASSISTANT_SECRET = SECRET;
  const anon = await run('/api/site-assistant', 'POST', { messages: [] }, { 'x-honesty-test': '1' });
  assert.equal(anon.calls[0].init.headers['x-honesty-test'], undefined);
  const wrong = await run('/api/site-assistant', 'POST', { messages: [] }, { 'x-honesty-test': '1', 'x-site-assistant-secret': 'b'.repeat(64) });
  assert.equal(wrong.calls[0].init.headers['x-honesty-test'], undefined);
  const ok = await run('/api/site-assistant', 'POST', { messages: [] }, { 'x-honesty-test': '1', 'x-site-assistant-secret': SECRET });
  assert.equal(ok.calls[0].init.headers['x-honesty-test'], '1');
});

test('no secret configured: nothing is forwarded (503 with the fallback)', async () => {
  delete process.env.SITE_ASSISTANT_SECRET;
  const out = await run('/api/site-assistant', 'POST', { messages: [] });
  assert.equal(out.status, 503);
  assert.equal(out.calls.length, 0);
});

test('this repo never holds a model key or calls a model provider', () => {
  const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? (['node_modules', '.git', 'private-media', 'downloads', 'img', 'video', 'media'].includes(f) ? [] : walk(p)) : [p]; });
  for (const f of walk(new URL('..', import.meta.url).pathname).filter((p) => /\.(js|mjs|json)$/.test(p) && !p.endsWith('assistant-proxy.test.mjs'))) {
    const t = readFileSync(f, 'utf8');
    assert.ok(!/ANTHROPIC_API_KEY|api\.anthropic\.com|ai-gateway\.vercel\.sh/.test(t), f);
  }
});
