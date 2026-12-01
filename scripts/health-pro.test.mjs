// The server health check names missing Pro checkout settings on production (never values), and leaves previews alone.
// Run: node scripts/health-pro.test.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { healthProblems } = createRequire(import.meta.url)('../lib/selfheal.js');

const base = { SUPABASE_URL: 'x', SUPABASE_SECRET_KEY: 'x', MEDIA_ACCESS_CODE: 'x', MEDIA_COOKIE_SECRET: 'x', SENTRY_DSN: 'x' };
const pro = { PRO_LINK_DEFENDER: 'https://buy.stripe.com/x', PRO_PORTAL_URL: 'https://billing.stripe.com/x', STRIPE_WEBHOOK_SECRET: 'secret-value', PRO_LIVEMODE: '1' };
let failed = 0;
const check = (name, fn) => { try { fn(); console.log('  ✓', name); } catch (e) { failed++; console.log('  ✗', name, e.message); } };

check('production with everything set: no problems', () => assert.deepEqual(healthProblems({ ...base, ...pro, VERCEL_ENV: 'production' }), []));
check('production missing each Pro setting: named', () => {
  for (const k of ['PRO_LINK_DEFENDER', 'PRO_PORTAL_URL', 'STRIPE_WEBHOOK_SECRET']) {
    const env = { ...base, ...pro, VERCEL_ENV: 'production' }; delete env[k];
    assert.ok(healthProblems(env).some((p) => p.startsWith(`${k} missing`)), k);
  }
});
check('production without PRO_LIVEMODE=1: named', () => {
  assert.ok(healthProblems({ ...base, ...pro, PRO_LIVEMODE: '0', VERCEL_ENV: 'production' }).some((p) => p.startsWith('PRO_LIVEMODE not 1')));
});
check('never a value in a problem', () => {
  const out = healthProblems({ ...base, ...pro, PRO_PORTAL_URL: '', VERCEL_ENV: 'production' }).join(' ');
  for (const v of Object.values(pro)) assert.ok(!out.includes(v), v);
});
check('preview: Pro settings not required', () => assert.deepEqual(healthProblems({ ...base, VERCEL_ENV: 'preview' }), []));
if (failed) process.exit(1);
