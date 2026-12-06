// /api/contact keeps saving to site_requests as before, and emails each request to tim@smartplayapps.com through
// the shared site contact sender (one email per submission). A failed email never fails the form.
// Run: node --test scripts/contact-email.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
process.env.SUPABASE_URL = 'https://db.example';
process.env.SUPABASE_SECRET_KEY = 'k';
process.env.SITE_CONTACT_SECRET = 's'.repeat(64);
const rate = require('../lib/rate-slot.js');
rate.takeSlot = async () => true; // the real limiter is tested in its own file
const contact = require('../api/contact.js');

function call(body, fetchImpl) {
  const realFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init }); return fetchImpl(String(url), init); };
  return new Promise((resolve) => {
    const chunks = [Buffer.from(JSON.stringify(body))];
    const req = { method: 'POST', headers: { 'x-forwarded-for': '203.0.113.5', referer: 'https://www.smartplayapps.com/contact' }, on(ev, fn) { if (ev === 'data') chunks.forEach(fn); if (ev === 'end') setTimeout(fn, 0); } , destroy() {} };
    const res = { statusCode: 0, setHeader() {}, end(b) { globalThis.fetch = realFetch; resolve({ status: this.statusCode, body: JSON.parse(b), calls }); } };
    contact(req, res);
  });
}
const ok = () => new Response('', { status: 201 });

test('a request is saved to site_requests and emailed once to the smartplayapps inbox', async () => {
  const out = await call({ topic: 'Build with us', name: 'Sam', email: 'sam@example.com', message: 'An app' }, ok);
  assert.equal(out.status, 200);
  assert.ok(out.calls.some((c) => c.url.endsWith('/rest/v1/site_requests')));
  assert.ok(!out.calls.some((c) => c.url.includes('site_leads')), 'no site_leads write');
  const mail = out.calls.filter((c) => c.url === 'https://build.smartplayapps.com/api/site-contact');
  assert.equal(mail.length, 1, 'one email per submission');
  assert.equal(mail[0].init.headers['x-site-contact-secret'], 's'.repeat(64));
  const m = JSON.parse(mail[0].init.body);
  assert.equal(m.site, 'smartplayapps');
  assert.equal(m.contact, 'sam@example.com');
  assert.equal(m.page, 'https://www.smartplayapps.com/contact');
  assert.match(m.message, /Topic: Build with us[\s\S]*An app/);
});

test('a failed email does not fail the form', async () => {
  const out = await call({ topic: 'Other', name: 'Jo', email: 'jo@example.com' }, (u) => (u.includes('site-contact') ? new Response('', { status: 502 }) : ok()));
  assert.equal(out.status, 200);
});

test('the honeypot sends nothing', async () => {
  const out = await call({ topic: 'Other', name: 'Bot', email: 'b@example.com', website: 'http://spam' }, ok);
  assert.equal(out.status, 200);
  assert.equal(out.calls.length, 0);
});
