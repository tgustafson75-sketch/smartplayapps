// /api/contact keeps saving to site_requests as before, and also copies each request into public.site_leads
// (source 'form', site 'smartplayapps'). A site_leads failure must never fail the form.
// Run: node --test scripts/contact-leads.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { Readable } from 'node:stream';

const require = createRequire(import.meta.url);
process.env.SUPABASE_URL = 'https://db.example.test';
process.env.SUPABASE_SECRET_KEY = 'test-key';
delete process.env.POSTMARK_SERVER_TOKEN;
const handler = require('../api/contact.js');

// Fake Supabase: rate slot always free; site_requests answers `requestsStatus`; site_leads answers `leadsStatus`
// (or throws when it is 'throw'). Records every insert body by table.
function fakeSupabase({ requestsStatus = 201, leadsStatus = 201 } = {}) {
  const calls = { site_requests: [], site_leads: [] };
  globalThis.fetch = async (u, init) => {
    const url = String(u);
    if (url.endsWith('/rest/v1/rpc/take_rate_slot')) return new Response('true', { status: 200 });
    for (const t of ['site_requests', 'site_leads']) {
      if (url.endsWith(`/rest/v1/${t}`)) {
        calls[t].push(JSON.parse(init.body));
        const st = t === 'site_leads' ? leadsStatus : requestsStatus;
        if (st === 'throw') throw new Error('network down');
        return new Response(null, { status: st });
      }
    }
    throw new Error('unexpected fetch ' + url);
  };
  return calls;
}

function post(body, headers = {}) {
  const req = Readable.from([Buffer.from(JSON.stringify(body))]);
  req.method = 'POST';
  req.headers = { 'x-forwarded-for': '203.0.113.9', referer: 'https://www.smartplayapps.com/services/websites?x=1', ...headers };
  return new Promise((resolve) => {
    const res = { statusCode: 0, h: {}, setHeader(k, v) { this.h[k] = v; }, end(b) { resolve({ status: res.statusCode, body: JSON.parse(b) }); } };
    handler(req, res);
  });
}

async function quietly(fn) {
  const errs = [];
  const orig = console.error;
  console.error = (...a) => errs.push(a.join(' '));
  try { return { out: await fn(), errs }; } finally { console.error = orig; }
}

const form = { topic: 'Build with us', name: 'Pat Example', email: 'pat@example.com', message: 'A booking app', service: 'Custom app' };

test('a form request is saved to site_requests and copied to site_leads', async () => {
  const calls = fakeSupabase();
  const { out } = await quietly(() => post(form));
  assert.equal(out.status, 200);
  assert.equal(calls.site_requests.length, 1);
  assert.equal(calls.site_requests[0].topic, 'Build with us');
  assert.equal(calls.site_leads.length, 1);
  const lead = calls.site_leads[0];
  assert.equal(lead.source, 'form');
  assert.equal(lead.site, 'smartplayapps');
  assert.equal(lead.name, 'Pat Example');
  assert.equal(lead.email, 'pat@example.com');
  assert.match(lead.message, /Service: Custom app/);
  assert.equal(lead.page, '/services/websites', 'referer path only, no query or host');
  assert.match(lead.ip_hash, /^[a-f0-9]{64}$/);
  assert.equal(lead.ip_hash, calls.site_requests[0].ip_hash);
  for (const k of Object.keys(lead)) assert.ok(['source', 'site', 'name', 'email', 'message', 'page', 'ip_hash'].includes(k), `unexpected column ${k}`);
});

test('a site_leads error status does not fail the form, and is logged', async () => {
  const calls = fakeSupabase({ leadsStatus: 500 });
  const { out, errs } = await quietly(() => post(form));
  assert.equal(out.status, 200);
  assert.equal(calls.site_requests.length, 1);
  assert.ok(errs.some((e) => e.includes('site_leads')), 'failure logged');
});

test('a site_leads network error does not fail the form, and is logged', async () => {
  fakeSupabase({ leadsStatus: 'throw' });
  const { out, errs } = await quietly(() => post(form));
  assert.equal(out.status, 200);
  assert.ok(errs.some((e) => e.includes('site_leads')));
});

test('no lead is written when site_requests fails (the form reports the failure as before)', async () => {
  const calls = fakeSupabase({ requestsStatus: 500 });
  const { out } = await quietly(() => post(form));
  assert.equal(out.status, 503);
  assert.equal(calls.site_leads.length, 0);
});

test('missing referer stores page as null', async () => {
  const calls = fakeSupabase();
  await quietly(() => post(form, { referer: '' }));
  assert.equal(calls.site_leads[0].page, null);
});
