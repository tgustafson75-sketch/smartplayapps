// Unlisted pages guard: a page that tells crawlers "noindex" must not be advertised in a sitemap,
// and the pages we keep unlisted until launch must stay live and stay noindex.
//
// /command-center-privacy and /terms are live because Intuit's app listing links to them, but
// they are unlisted until the Command Center launches. To list them at launch: remove the robots
// meta from both pages, add both URLs back to sitemap.xml, and drop them from UNLISTED below.
// Run: node --test scripts/unlisted-pages.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const SKIP = new Set(['.git', 'node_modules', '.vercel', 'private-media']);
const UNLISTED = ['command-center-privacy', 'terms'];
const SITEMAPS = ['sitemap.xml', 'smashlab-sitemap.xml'];

function htmlFiles(dir = ROOT, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) htmlFiles(p, out);
    else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}

// Every robots meta tag's content, lowercased. Reads the tag, not the source text around it.
function robotsMetas(html) {
  const out = [];
  for (const tag of html.replace(/<!--[\s\S]*?-->/g, '').match(/<meta\b[^>]*>/gi) || []) {
    if (!/\sname\s*=\s*["']?robots["']?[\s>/]/i.test(tag)) continue;
    const c = tag.match(/\scontent\s*=\s*"([^"]*)"|\scontent\s*=\s*'([^']*)'/i);
    out.push((c ? (c[1] ?? c[2]) : '').toLowerCase());
  }
  return out;
}

// Paths a sitemap lists, as clean-URL paths without the leading slash ('' is the home page).
function sitemapPaths(file) {
  const xml = readFileSync(join(ROOT, file), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) =>
    new URL(m[1]).pathname.replace(/^\/+|\/+$/g, '').replace(/\.html$/, '').toLowerCase()
  );
}

const listed = new Map(SITEMAPS.map((f) => [f, sitemapPaths(f)]));

test('each sitemap can be read and lists pages', () => {
  for (const [f, paths] of listed) assert.ok(paths.length > 0, `${f} lists no URLs`);
});

for (const page of UNLISTED) {
  test(`/${page} is live but unlisted`, () => {
    const file = join(ROOT, `${page}.html`);
    assert.ok(existsSync(file), `${page}.html is gone: Intuit links to /${page}, it must stay live`);
    const metas = robotsMetas(readFileSync(file, 'utf8'));
    assert.equal(metas.length, 1, `${page}.html needs exactly one robots meta, found ${metas.length}`);
    assert.match(metas[0], /\bnoindex\b/, `${page}.html robots meta must say noindex`);
    assert.match(metas[0], /\bnofollow\b/, `${page}.html robots meta must say nofollow`);
    for (const [f, paths] of listed) assert.ok(!paths.includes(page), `${f} still lists /${page}`);
  });
}

test('no sitemap advertises a noindex page', () => {
  const bad = [];
  for (const p of htmlFiles()) {
    if (!robotsMetas(readFileSync(p, 'utf8')).some((c) => /\bnoindex\b/.test(c))) continue;
    const path = relative(ROOT, p).replace(/\.html$/, '').replace(/(^|\/)index$/, '').toLowerCase();
    for (const [f, paths] of listed) if (paths.includes(path)) bad.push(`${f} lists /${path}`);
  }
  assert.deepEqual(bad, []);
});

test('robots.txt does not block the unlisted pages (a blocked page cannot show its noindex)', () => {
  const robots = readFileSync(join(ROOT, 'robots.txt'), 'utf8');
  for (const page of UNLISTED) {
    assert.ok(!new RegExp(`^\\s*Disallow:\\s*/${page}\\b`, 'im').test(robots), `robots.txt disallows /${page}`);
  }
});
