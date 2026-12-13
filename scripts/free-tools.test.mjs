// Free tools + the Veterans move (Tim, Dec 13 2026): /veterans is a permanent redirect to Veteran Resource Finder™,
// no "Sparks" wording anywhere, /free-tools lists the three tools with SEO, every page links it, the home has a band.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const VRF = 'https://veterans.smartplayai.com';
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); if (/node_modules|\.git|e2e/.test(p)) return []; return statSync(p).isDirectory() ? walk(p) : [p]; });
const FILES = walk(ROOT).filter((p) => /\.(html|js|mjs|json|xml|css|md|txt)$/.test(p) && !p.endsWith('free-tools.test.mjs'));
const PAGES = FILES.filter((p) => p.endsWith('.html') && !/smashlab/.test(p));
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

test('/veterans (and /veterans/, /veterans.html, anything under it) is a permanent redirect to Veteran Resource Finder™', () => {
  const v = JSON.parse(read('vercel.json'));
  for (const src of ['/veterans', '/veterans/', '/veterans.html', '/veterans/:path*']) {
    const r = v.redirects.find((x) => x.source === src);
    assert.ok(r, src);
    assert.equal(r.destination, VRF, src);
    assert.equal(r.permanent, true, `${src}: permanent = 308`);
  }
  assert.ok(!existsSync(join(ROOT, 'veterans.html')), 'the old page lives in git history only');
});

test('no "Sparks" wording and no /veterans link anywhere on the site', () => {
  for (const f of FILES) {
    const s = readFileSync(f, 'utf8');
    assert.ok(!/sparks/i.test(s), `${f}: Sparks`);
    assert.ok(!/href="\/veterans/.test(s), `${f}: /veterans link`);
  }
});

test('every link to the new site is labelled Veteran Resource Finder™', () => {
  for (const p of PAGES) {
    for (const m of readFileSync(p, 'utf8').matchAll(/<a\b[^>]*href="https:\/\/veterans\.smartplayai\.com"[^>]*>([\s\S]*?)<\/a>/g)) {
      
      assert.match(m[1], /Veteran Resource Finder™/, `${p}: ${m[0]}`);
    }
  }
});

test('/free-tools: three cards with name, one line and a button to the live site; SEO; no Caddie', () => {
  const h = read('free-tools.html');
  const main = h.match(/<main>[\s\S]*<\/main>/)[0];
  for (const [name, url] of [['Career Coach AI™', 'https://careercoach.smartplayai.com'], ['Veteran Resource Finder™', VRF], ['College Aid Finder™', 'https://collegeaid.smartplayai.com']]) {
    assert.ok(main.includes(`<h2>${name}</h2>`), name);
    assert.ok(main.includes(`href="${url}"`), url);
  }
  assert.equal((main.match(/class="ft-card"/g) || []).length, 3);
  assert.ok(!/Caddie/.test(h), 'no Caddie promotion on /free-tools');
  assert.match(h, /<title>Free [^<]+ \| SmartPlay AI<\/title>/);
  assert.match(h, /<meta name="description" content="[^"]{60,}">/);
  assert.match(h, /<link rel="canonical" href="https:\/\/www\.smartplayapps\.com\/free-tools">/);
  assert.ok(!/noindex/.test(h));
  const ld = JSON.parse(h.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const apps = ld['@graph'].filter((n) => n['@type'] === 'WebApplication');
  assert.equal(apps.length, 3);
  for (const a of apps) { assert.equal(a.isAccessibleForFree, true, a.name); assert.equal(a.offers.price, '0', a.name); }
  assert.ok(ld['@graph'].some((n) => n['@type'] === 'Organization' && n['@id'] === 'https://www.smartplayapps.com/#org' && n.name === 'SmartPlay AI LLC'), 'the SmartPlay AI LLC Organization (seo-check)');
  for (const f of ['career-coach-ai', 'veteran-resource-finder', 'college-aid-finder']) assert.ok(existsSync(join(ROOT, 'img/free-tools', f + '.png')), f);
  assert.match(read('sitemap.xml'), /<loc>https:\/\/www\.smartplayapps\.com\/free-tools<\/loc>/);
});

test('every page footer links Free tools and smartplayai.com; the home has the Free tools band (no Caddie in it)', () => {
  for (const p of PAGES) assert.match(readFileSync(p, 'utf8'), /<p class="spai-free"><a href="\/free-tools">Free tools<\/a> · <a href="https:\/\/smartplayai\.com">smartplayai\.com<\/a><\/p>/, p);
  const band = read('index.html').match(/<section class="spai-band spai-free-band"[\s\S]*?<\/section>/);
  assert.ok(band, 'home band');
  assert.ok(band[0].includes('href="/free-tools"') && band[0].includes('https://smartplayai.com') && !/Caddie/.test(band[0]));
});
