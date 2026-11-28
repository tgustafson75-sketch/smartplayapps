#!/usr/bin/env node
// SEO gate for every SmartPlay site.
//
// Fetches every URL in each domain's sitemap.xml and checks, on the HTML a crawler gets
// before any JavaScript runs:
//   200 status · title 30-60 chars · meta description 120-170 chars · exactly one <h1>
//   canonical link · og:image · at least one JSON-LD block that parses · no <img> without
//   non-empty alt · at least 250 words of visible text · the SmartPlay AI LLC Organization
//   (@id https://www.smartplayapps.com/#org) in the JSON-LD · a title ending "| SmartPlay AI".
//
// Usage:
//   node scripts/seo-check.mjs                       # live domains
//   node scripts/seo-check.mjs --local www.smartplayapps.com=http://localhost:5001 ...
//       Fetches that domain's sitemap and pages from the local preview instead
//       (sitemap URLs are rewritten onto the local origin).
//   node scripts/seo-check.mjs --only smartplaygolf.com
//
// Skipped on purpose: playsmashlab.com and any smashlab page (separate brand, not ours to
// change here) and PDFs (the investor deck). Skips are printed, never silent.
// Exit code 1 when any checked page fails, or a sitemap can't be read.
//
// Live runs are sequential with a pause between requests: a tight loop from one IP once
// tripped Vercel's per-IP challenge. Don't put this in a loop against production.

export const DOMAINS = [
  'www.smartplayapps.com',
  'smartplaycaddie.com',
  'smartplaygolf.com',
  'smartbayai.com',
  'playsmashlab.com',
];

const MIN_WORDS = 250;
export const ORG_ID = 'https://www.smartplayapps.com/#org';
export const ORG_NAME = 'SmartPlay AI LLC';

// True when any node in the parsed JSON-LD is the SmartPlay AI LLC Organization.
export function hasOrg(o) {
  if (Array.isArray(o)) return o.some(hasOrg);
  if (!o || typeof o !== 'object') return false;
  const t = [].concat(o['@type'] || []);
  if (t.includes('Organization') && o['@id'] === ORG_ID && o.name === ORG_NAME) return true;
  return Object.values(o).some(hasOrg);
}

export function decode(s) {
  return s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&rsquo;|&lsquo;/g, "'")
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&mdash;|&ndash;/g, '-')
    .replace(/&middot;/g, '·')
    .replace(/&rarr;/g, '→')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&[a-z]+;/gi, ' ');
}

function attr(tag, name) {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  return m ? (m[2] ?? m[3] ?? m[4] ?? '') : null;
}

function metaContent(html, key, val) {
  for (const tag of html.match(/<meta\b[^>]*>/gi) || []) {
    if ((attr(tag, key) || '').toLowerCase() === val) return attr(tag, 'content');
  }
  return null;
}

export function visibleText(html) {
  let body = html;
  const b = html.search(/<body\b/i);
  if (b > -1) body = html.slice(b);
  else body = html.replace(/<head\b[\s\S]*?<\/head>/i, '');
  return decode(
    body
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style|template|svg|noscript)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

export function wordCount(text) {
  return (text.match(/[A-Za-z0-9][A-Za-z0-9'’.\-]*/g) || []).length;
}

// Returns { checks: {name: {ok, got}}, ok }
export function checkHtml(html, status = 200) {
  const checks = {};
  checks.status = { ok: status === 200, got: status };

  const t = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = t ? decode(t[1]).replace(/\s+/g, ' ').trim() : '';
  checks.title = { ok: title.length >= 30 && title.length <= 60, got: title.length };
  checks.brand = { ok: title.endsWith('| SmartPlay AI'), got: title.endsWith('| SmartPlay AI') ? 'ok' : 'none' };

  const desc = decode(metaContent(html, 'name', 'description') || '').trim();
  checks.description = { ok: desc.length >= 120 && desc.length <= 170, got: desc.length };

  const h1 = (html.match(/<h1\b/gi) || []).length;
  checks.h1 = { ok: h1 === 1, got: h1 };

  const canon = (html.match(/<link\b[^>]*>/gi) || []).find((l) => (attr(l, 'rel') || '').toLowerCase() === 'canonical');
  checks.canonical = { ok: !!(canon && attr(canon, 'href')), got: canon ? attr(canon, 'href') : '' };

  const og = metaContent(html, 'property', 'og:image');
  checks.ogImage = { ok: !!og, got: og ? 'yes' : 'no' };

  let ld = 0;
  let ldBad = 0;
  let org = false;
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      if (hasOrg(JSON.parse(m[1]))) org = true;
      ld++;
    } catch {
      ldBad++;
    }
  }
  checks.jsonLd = { ok: ld >= 1 && ldBad === 0, got: ldBad ? `${ld} ok/${ldBad} bad` : ld };
  checks.org = { ok: org, got: org ? 'ok' : 'none' };

  const imgs = html.match(/<img\b[^>]*>/gi) || [];
  const noAlt = imgs.filter((i) => !(attr(i, 'alt') || '').trim()).length;
  checks.imgAlt = { ok: noAlt === 0, got: noAlt };

  const words = wordCount(visibleText(html));
  checks.words = { ok: words >= MIN_WORDS, got: words };

  return { checks, ok: Object.values(checks).every((c) => c.ok) };
}

export function skipReason(url) {
  if (/playsmashlab\.com/i.test(url) || /smashlab/i.test(url)) return 'smashlab';
  if (/\.pdf($|\?)/i.test(url)) return 'pdf';
  return null;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url) {
  const r = await fetch(url, { redirect: 'follow', headers: { 'user-agent': 'SmartPlay-seo-check/1.0' } });
  return { status: r.status, text: await r.text() };
}

async function main() {
  const args = process.argv.slice(2);
  const local = {};
  const only = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--local') {
      while (args[i + 1] && !args[i + 1].startsWith('--')) {
        const [d, o] = args[++i].split('=');
        local[d] = o.replace(/\/$/, '');
      }
    } else if (args[i] === '--only') {
      while (args[i + 1] && !args[i + 1].startsWith('--')) only.push(args[++i]);
    }
  }
  const domains = only.length ? DOMAINS.filter((d) => only.includes(d)) : DOMAINS;
  const anyLocal = Object.keys(local).length > 0;
  const pause = anyLocal ? 0 : 400;

  const rows = [];
  let sitemapFail = false;
  for (const domain of domains) {
    if (anyLocal && !local[domain]) continue;
    const origin = local[domain] || `https://${domain}`;
    const prodOrigin = `https://${domain}`;
    let locs = [];
    try {
      const sm = await get(`${origin}/sitemap.xml`);
      if (sm.status !== 200) throw new Error(`HTTP ${sm.status}`);
      locs = [...sm.text.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
      if (!locs.length) throw new Error('no <loc> entries');
    } catch (e) {
      sitemapFail = true;
      rows.push({ url: `${origin}/sitemap.xml`, skip: null, error: `sitemap: ${e.message}` });
      continue;
    }
    for (const loc of locs) {
      const why = skipReason(loc);
      if (why) {
        rows.push({ url: loc, skip: why });
        continue;
      }
      const fetchUrl = local[domain] ? loc.replace(/^https?:\/\/[^/]+/, origin) : loc;
      try {
        await sleep(pause);
        const r = await get(fetchUrl);
        rows.push({ url: loc, ...checkHtml(r.text, r.status) });
      } catch (e) {
        rows.push({ url: loc, error: e.message });
      }
    }
    void prodOrigin;
  }

  const cols = ['status', 'title', 'brand', 'description', 'h1', 'canonical', 'ogImage', 'jsonLd', 'org', 'imgAlt', 'words'];
  const short = { status: 'HTTP', title: 'title', brand: 'brand', description: 'desc', h1: 'h1', canonical: 'canon', ogImage: 'ogimg', jsonLd: 'ld', org: 'org', imgAlt: 'noalt', words: 'words' };
  const w = Math.min(60, Math.max(...rows.map((r) => r.url.length), 10));
  const line = (cells) => cells.map((c, i) => (i === 0 ? String(c).padEnd(w) : String(c).padStart(7))).join(' ');
  console.log(line(['URL', ...cols.map((c) => short[c]), 'result']));
  let pass = 0;
  let fail = 0;
  let skip = 0;
  for (const r of rows) {
    const u = r.url.length > w ? '…' + r.url.slice(-(w - 1)) : r.url;
    if (r.skip) {
      skip++;
      console.log(line([u, ...cols.map(() => '-'), `SKIP(${r.skip})`]));
    } else if (r.error) {
      fail++;
      console.log(line([u, ...cols.map(() => '!'), 'FAIL']) + `  ${r.error}`);
    } else {
      r.ok ? pass++ : fail++;
      console.log(line([u, ...cols.map((c) => (r.checks[c].ok ? '' : '✗') + (c === 'canonical' || c === 'ogImage' ? (r.checks[c].ok ? 'ok' : 'none') : r.checks[c].got)), r.ok ? 'PASS' : 'FAIL']));
    }
  }
  const total = pass + fail;
  console.log(`\n${pass}/${total} pages pass (${total ? Math.round((pass / total) * 100) : 0}%), ${skip} skipped (smashlab/pdf).`);
  if (fail || sitemapFail || total === 0) process.exit(1);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
