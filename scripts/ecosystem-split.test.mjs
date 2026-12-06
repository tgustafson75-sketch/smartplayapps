// SmartPlay AI ecosystem split gate (smartplayapps.com half).
// Every smartplayapps page (every .html except the SmashLab host pages, which keep their own brand):
//   - footer carries the exact line "SmartPlay AI™ · Veteran Owned and Developed" beside the US flag
//   - the contact block (Aiva button, call, email, book, Messenger, "Your first consult is free.")
//   - the standard nav; Learn and Build with us marked to disappear when SMARTPLAYAI_LIVE is on
//   - /js/flags.js and the site assistant script
//   - ™ on the first visible mention of each brand, on every brand in alt text, on every logo wordmark
//   - smartplayai.com only inside <template> (so nothing links there while the flag is off)
//   - links to /command-center only inside <template data-case-study>
//   - no platform prices (the only price is Defender Pro's $4.99), no AI vendor names, no "best"
// And middleware.js flag logic: /learn redirect, /command-center 404/200, *.vercel.app noindex.
// Run: node --test scripts/ecosystem-split.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createRequire } from 'node:module';

const ROOT = new URL('..', import.meta.url).pathname;
const SKIP = new Set(['.git', 'node_modules', '.vercel', 'private-media']);

function htmlPages(dir = ROOT, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) htmlPages(p, out);
    else if (e.name.endsWith('.html') && !e.name.startsWith('smashlab')) out.push(p);
  }
  return out;
}
const PAGES = htmlPages().map((p) => ({ name: relative(ROOT, p), html: readFileSync(p, 'utf8') }));

const ENT = { amp: '&', nbsp: ' ', middot: '·', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', mdash: '—', ndash: '–', rarr: '→', larr: '←', trade: '™', hellip: '…', times: '×', quot: '"', apos: "'", lt: '<', gt: '>', copy: '©' };
const decode = (s) => s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
  if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
  return ENT[e.toLowerCase()] ?? m;
});

const withoutTemplates = (html) => html.replace(/<template\b[\s\S]*?<\/template>/gi, ' ');
// Text a visitor reads with every flag off: no head-only elements, scripts, styles, templates, titles, svg.
function visibleText(html) {
  const t = withoutTemplates(html)
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|title|svg|textarea)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<\/?(span|b|i|em|strong|sup|small)\b[^>]*>/gi, '') // inline tags don't break words
    .replace(/<[^>]+>/g, ' ');
  return decode(t).replace(/\s+/g, ' ');
}
// Text that would be read once flags turn on: visible text plus template contents.
const allCopy = (html) => visibleText(html.replace(/<\/?template\b[^>]*>/gi, ' '));
// alt text, and labels of anything drawn as an image.
function altTexts(html) {
  const out = [...html.matchAll(/\salt="([^"]*)"/g)].map((m) => decode(m[1]));
  for (const m of html.matchAll(/<[a-z]+\b[^>]*\srole="img"[^>]*>/gi)) {
    const l = m[0].match(/\saria-label="([^"]*)"/);
    if (l) out.push(decode(l[1]));
  }
  return out;
}
function footerOf(html) {
  const a = html.indexOf('<footer');
  return a < 0 ? '' : html.slice(a, html.indexOf('</footer>', a) + 9);
}

const BRAND_LINE = 'SmartPlay AI™ · Veteran Owned and Developed';
// [label, pattern]: the first match on a page must be followed by ™. "SmartPlay AI LLC" is the legal name.
const BRANDS = [
  ['SmartPlay AI', /SmartPlay AI(?!\w)(?! LLC)/],
  ['SmartPlay Caddie / Caddie', /\b(?:SmartPlay )?Caddie\b/],
  ['SmartBay AI', /SmartBay AI\b/],
  ['SmartPlay Golf', /SmartPlay Golf\b/],
  ['Defender / Defender Pro', /\bDefender(?: Pro)?\b/],
  ['Aiva', /\bAiva\b/],
  ['Command Center', /\bCommand Center\b/],
  ['SmashLab', /\bSmashLab\b/],
  ['Tech for real people.', /Tech for real people\.?/],
  ['Full Swing Ahead.', /Full Swing Ahead\.?/],
  ['Golf · Food · Friends · Fun', /Golf · Food · Friends · Fun/],
];
const TAGLINES = new Set(['Tech for real people.', 'Full Swing Ahead.']);
const VENDORS = /\b(OpenAI|ChatGPT|GPT|Claude|Anthropic|Gemini|Google AI|ElevenLabs|Midjourney|Grok|xAI)\b/;
// command-center-privacy.html is kept exactly as it is (task rule): its processor disclosure names the model
// provider, which a privacy policy must do. It is unlisted and noindex. Nothing else is exempt.
const VENDOR_EXEMPT = new Set(['command-center-privacy.html']);

test('finds the pages (a moved folder cannot turn this green by checking nothing)', () => {
  assert.ok(PAGES.length >= 30, `only ${PAGES.length} pages`);
  for (const must of ['index.html', 'store.html', 'company.html', 'veterans.html', 'contact.html', 'card.html', 'command-center.html', 'privacy.html', '404.html'])
    assert.ok(PAGES.some((p) => p.name === must), must);
});

test('footer: exact brand line beside the US flag', () => {
  const re = new RegExp(String.raw`<p class="spai-brand">\s*<svg[^>]*aria-label="United States flag"[\s\S]*?<\/svg>\s*` + BRAND_LINE + String.raw`\s*<\/p>`);
  for (const { name, html } of PAGES) {
    const f = footerOf(html);
    assert.ok(f, `${name}: no footer`);
    assert.match(f, re, `${name}: footer brand line`);
    assert.ok(visibleText(f).includes(BRAND_LINE), `${name}: brand line not visible`);
  }
});

test('contact block in every footer, and on /contact', () => {
  const block = (h, where) => {
    assert.match(h, /<button type="button" data-aiva-open hidden>Chat with Aiva™<\/button>/, where + ': Aiva button (hidden)');
    assert.match(h, /href="tel:\+19512308286"[^>]*>Call \(951\) 230-8286</, where + ': call');
    assert.match(h, /href="mailto:tim@smartplayapps\.com"[^>]*>Email tim@smartplayapps\.com</, where + ': email');
    assert.match(h, /href="\/book"[^>]*>Book a free call</, where + ': book');
    assert.match(h, /href="https:\/\/m\.me\/smartplayapps"[^>]*>Messenger</, where + ': Messenger');
    assert.ok(visibleText(h).includes('Your first consult is free.'), where + ': first consult free');
    assert.match(h, /<template data-text-intake>[\s\S]*?Text us[\s\S]*?<\/template>/, where + ': Text us stays behind TEXT_INTAKE_ENABLED');
    assert.ok(!/Text us/.test(visibleText(h)), where + ': Text us visible while the flag is off');
  };
  for (const { name, html } of PAGES) block(footerOf(html), name);
  const contact = PAGES.find((p) => p.name === 'contact.html').html;
  const main = contact.slice(contact.indexOf('<main'), contact.indexOf('</main>'));
  block(main, 'contact.html main');
});

test('every page loads flags.js and the site assistant', () => {
  for (const { name, html } of PAGES) {
    assert.ok(html.includes('<script defer src="/js/flags.js"></script>'), `${name}: flags.js`);
    assert.ok(html.includes('<script src="/js/site-assistant.js" defer data-site="smartplayapps"></script>'), `${name}: site assistant`);
    assert.ok(html.includes('<link rel="stylesheet" href="/spai.css">'), `${name}: spai.css`);
  }
});

test('nav: Products · Services · Store · Veterans · Media · Investors · Contact; Learn and Build hide when live', () => {
  for (const { name, html } of PAGES) {
    const nav = (html.match(/<nav class="[^"]*\bspai-nav\b[^"]*" aria-label="Main">[\s\S]*?<\/nav>/) || [''])[0];
    assert.ok(nav, `${name}: no standard nav`);
    const hrefs = [...nav.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    const order = ['/products', '/services', '/store', '/veterans', '/media', '/investors'];
    assert.deepEqual(hrefs.filter((h) => order.includes(h)), order, `${name}: nav order`);
    const contactInNav = hrefs.includes('/contact');
    const contactCta = /<a class="cta" href="\/contact">/.test(html);
    assert.ok(contactInNav || contactCta, `${name}: Contact`);
    assert.match(nav, /<a href="\/learn" data-spai-hide-when-live>/, `${name}: Learn marked`);
    assert.match(nav, /<a href="\/build" data-spai-hide-when-live>/, `${name}: Build with us marked`);
  }
});

test('smartplayai.com appears only inside <template> elements', () => {
  for (const { name, html } of PAGES) assert.ok(!/smartplayai\.com/i.test(withoutTemplates(html)), `${name}: smartplayai.com outside a template`);
});

test('every flag-gated template is one js/flags.js knows', () => {
  for (const { name, html } of PAGES) {
    for (const m of html.matchAll(/<template\b([^>]*)>/g)) assert.match(m[1], /data-(spai-live|case-study|text-intake)\b/, `${name}: unknown template ${m[0]}`);
  }
  const js = readFileSync(join(ROOT, 'js/flags.js'), 'utf8');
  for (const sel of ['template[data-spai-live]', 'template[data-case-study]', 'template[data-text-intake]', '[data-spai-hide-when-live]', 'data-spai-top', 'a[data-spai-href]']) assert.ok(js.includes(sel), sel);
});

test('/command-center is linked only from <template data-case-study>', () => {
  for (const { name, html } of PAGES) {
    const outside = html.replace(/<template data-case-study>[\s\S]*?<\/template>/g, ' ');
    assert.ok(!/href="\/command-center(\.html)?["?#]/.test(outside), `${name}: /command-center linked outside the case-study template`);
  }
  const cc = PAGES.find((p) => p.name === 'command-center.html').html;
  assert.match(cc, /<meta name="robots" content="noindex, nofollow">/);
  for (const label of ['Ready to use', 'Built, being tested', 'Built, waiting on you']) assert.ok(visibleText(cc).includes(label), label);
  assert.match(cc, /href="\/book"/, 'case study CTA: free call');
  const sitemap = readFileSync(join(ROOT, 'sitemap.xml'), 'utf8');
  assert.ok(!/command-center</.test(sitemap) && !/\/404</.test(sitemap), 'sitemap lists /command-center or /404');
});

test('™ on the first visible mention of each brand and tagline', () => {
  for (const { name, html } of PAGES) {
    const text = visibleText(html);
    for (const [label, re] of BRANDS) {
      const m = text.match(re);
      if (!m) continue;
      const end = m.index + m[0].length;
      const ok = TAGLINES.has(label) ? m[0].endsWith('.') && text[end] === '™' : text[end] === '™';
      assert.ok(ok, `${name}: first "${label}" without ™: …${text.slice(Math.max(0, m.index - 30), end + 20)}…`);
    }
  }
});

test('™ on every brand in alt text and image labels, and on every wordmark logo', () => {
  for (const { name, html } of PAGES) {
    for (const alt of altTexts(html)) {
      for (const [label, re] of BRANDS) {
        for (const m of alt.matchAll(new RegExp(re.source, 'g'))) {
          if (TAGLINES.has(label)) continue;
          assert.equal(alt[m.index + m[0].length], '™', `${name}: alt "${alt}" (${label})`);
        }
      }
    }
    for (const m of html.matchAll(/SMARTPLAY <b>AI<\/b>(.)/g)) assert.equal(m[1], '™', `${name}: wordmark without ™`);
  }
});

test('no ™ in <title> or URLs', () => {
  for (const { name, html } of PAGES) {
    const t = (html.match(/<title>([\s\S]*?)<\/title>/) || ['', ''])[1];
    assert.ok(!/™|&trade;/.test(t), `${name}: ™ in title`);
    for (const m of html.matchAll(/\s(?:href|src)="([^"]*)"/g)) assert.ok(!/™|%E2%84%A2/i.test(m[1]), `${name}: ™ in URL ${m[1]}`);
  }
});

// No platform or build prices. Allowed: Defender Pro's $4.99 everywhere, and each app's own published plan
// price on that app's page (and Caddie's on /investors). Any other dollar figure fails.
const APP_PLAN_PRICES = {
  'smartmanage.html': ['$3.99', '$39.99'],
  'smartpump.html': ['$0', '$3.99', '$29.99'],
  'studio.html': ['$6.99'],
  'investors.html': ['$9.99', '$79'],
};
test('no platform prices: only Defender Pro ($4.99) and each app page\'s own plan price', () => {
  for (const { name, html } of PAGES) {
    const allowed = new Set(['$4.99', ...(APP_PLAN_PRICES[name] || [])]);
    for (const m of allCopy(html).matchAll(/\$\s?\d[\d,]*(\.\d+)?/g)) assert.ok(allowed.has(m[0]), `${name}: price ${m[0]}`);
  }
});

test('no AI vendor names in public copy (text, alt text, title, description)', () => {
  for (const { name, html } of PAGES) {
    if (VENDOR_EXEMPT.has(name)) continue;
    const meta = [...html.matchAll(/<meta\s+(?:name|property)="(?:description|og:[a-z]+|twitter:[a-z]+)"\s+content="([^"]*)"/g)].map((m) => m[1]).join(' ');
    const title = (html.match(/<title>([\s\S]*?)<\/title>/) || ['', ''])[1];
    const copy = [allCopy(html), altTexts(html).join(' '), meta, title].join(' ');
    const m = copy.match(VENDORS);
    assert.ok(!m, `${name}: names "${m && m[0]}": …${m && copy.slice(Math.max(0, m.index - 40), m.index + 30)}…`);
  }
});

test('no "best" in public copy', () => {
  for (const { name, html } of PAGES) {
    const meta = [...html.matchAll(/<meta\s+(?:name|property)="(?:description|og:[a-z]+)"\s+content="([^"]*)"/g)].map((m) => m[1]).join(' ');
    const copy = [allCopy(html), altTexts(html).join(' '), meta].join(' ');
    const m = copy.match(/\bbest\b/i);
    assert.ok(!m, `${name}: "best": …${m && copy.slice(Math.max(0, m.index - 40), m.index + 30)}…`);
  }
});

test('no emoji in public copy (the flag is drawn in SVG)', () => {
  for (const { name, html } of PAGES) {
    const m = allCopy(html).match(/\p{Extended_Pictographic}/u);
    assert.ok(!m || ['™', '©', '®'].includes(m[0]), `${name}: emoji ${m && m[0]}`);
  }
});

test('home: hero copy, Defender Pro offer, flag-gated Build it yourself band, Organization JSON-LD', () => {
  const home = PAGES.find((p) => p.name === 'index.html').html;
  const t = visibleText(home);
  for (const s of ['Tech for real people.™', 'Want it built for you?', 'Yours forever. See it in 48 hours.', 'Book a free call', 'Defender Pro™', 'Free for 2 weeks, then $4.99/month']) assert.ok(t.includes(s), s);
  assert.ok(!/Intelligence\s*made\s*useful/i.test(t), 'old headline still on the page');
  const h1 = (home.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/) || ['', ''])[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  assert.equal(h1, 'Want it built for you?');
  assert.match(home, /<template data-spai-live>[\s\S]*?href="https:\/\/smartplayai\.com"[\s\S]*?Build it yourself[\s\S]*?<\/template>/);
  const ld = [...home.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  const org = ld.flatMap((x) => x['@graph'] || [x]).find((n) => n['@type'] === 'Organization');
  assert.ok(org, 'Organization JSON-LD');
  for (const u of ['linkedin.com/company/smartplayapps', 'youtube.com/@smartplayapps', 'facebook.com/smartplayapps']) assert.ok(org.sameAs.some((s) => s.toLowerCase().includes(u)), u);
});

test('store: Defender Pro offer at $4.99/month', () => {
  const t = visibleText(PAGES.find((p) => p.name === 'store.html').html);
  assert.ok(t.includes('Defender Pro™') || t.includes('Defender Pro'), 'Defender Pro');
  assert.ok(t.includes('Free for 2 weeks, then $4.99/month'));
});

test('company, veterans, card, privacy: flag-gated parts are wired', () => {
  const page = (n) => PAGES.find((p) => p.name === n).html;
  const company = page('company.html');
  assert.match(company, /<main[^>]*data-spai-hide-when-live/, 'company: full page hides when live');
  assert.match(company, /<template data-spai-live>[\s\S]*?Part of SmartPlay AI™[\s\S]*?https:\/\/smartplayai\.com\/about[\s\S]*?<\/template>/);
  const vets = page('veterans.html');
  const courseLinks = [...vets.matchAll(/<a\b[^>]*data-spai-href="\/learn"[^>]*>/g)];
  assert.ok(courseLinks.length >= 1, 'veterans: course links switch to smartplayai.com/learn when live');
  for (const m of courseLinks) assert.ok(!/smartplayai/.test(m[0].replace(/data-spai-href="[^"]*"/, '')), 'veterans: today\'s link stays while off');
  assert.match(page('card.html'), /<template data-spai-live>[\s\S]*?smartplayai\.com[\s\S]*?<\/template>/, 'card: smartplayai.com row');
  const priv = visibleText(page('privacy.html'));
  assert.ok(/Aiva™/.test(priv) && /not sold or shared/i.test(priv), 'privacy: Aiva chat section');
});

// ── middleware flag logic ──────────────────────────────────────────────────────────────────────
const { default: middleware, readFlags, isVercelAppHost } = await import('../middleware.js');
const require = createRequire(import.meta.url);
const flagsApi = require('../api/flags.js');

async function withEnv(env, fn) {
  const keys = ['SMARTPLAYAI_LIVE', 'CASE_STUDY_PUBLIC', 'TEXT_INTAKE_ENABLED'];
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  for (const k of keys) delete process.env[k];
  Object.assign(process.env, env);
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('<!doctype html><html lang="en"><title>Page not found | SmartPlay AI</title></html>', { status: 200 });
  try { return await fn(); } finally {
    globalThis.fetch = realFetch;
    for (const k of keys) (saved[k] === undefined ? delete process.env[k] : (process.env[k] = saved[k]));
  }
}
const mw = (u) => middleware(new Request(u));

test('flags: only the exact string "true" is on; missing is off', () => {
  assert.deepEqual(readFlags({}), { smartplayaiLive: false, caseStudyPublic: false });
  assert.deepEqual(readFlags({ SMARTPLAYAI_LIVE: 'false', CASE_STUDY_PUBLIC: '1' }), { smartplayaiLive: false, caseStudyPublic: false });
  assert.deepEqual(readFlags({ SMARTPLAYAI_LIVE: ' TRUE ', CASE_STUDY_PUBLIC: 'true' }), { smartplayaiLive: true, caseStudyPublic: true });
  assert.deepEqual(flagsApi.readFlags({}), { smartplayaiLive: false, caseStudyPublic: false, textIntake: false });
  assert.deepEqual(flagsApi.readFlags({ SMARTPLAYAI_LIVE: 'true', CASE_STUDY_PUBLIC: 'true', TEXT_INTAKE_ENABLED: 'true' }), { smartplayaiLive: true, caseStudyPublic: true, textIntake: true });
});

test('/api/flags answers JSON with no-store', async () => {
  await withEnv({ SMARTPLAYAI_LIVE: 'true' }, async () => {
    const out = await new Promise((resolve) => {
      const res = { statusCode: 0, h: {}, setHeader(k, v) { this.h[k.toLowerCase()] = v; }, end(b) { resolve({ status: this.statusCode, h: this.h, body: JSON.parse(b) }); } };
      flagsApi({ method: 'GET', headers: {} }, res);
    });
    assert.equal(out.status, 200);
    assert.equal(out.h['cache-control'], 'no-store');
    assert.deepEqual(out.body, { smartplayaiLive: true, caseStudyPublic: false, textIntake: false });
  });
});

test('flag off: /learn serves as today, /command-center is the 404 page', async () => {
  await withEnv({}, async () => {
    assert.equal(await mw('https://www.smartplayapps.com/learn'), undefined);
    const cc = await mw('https://www.smartplayapps.com/command-center');
    assert.equal(cc.status, 404);
    assert.match(await cc.text(), /Page not found/);
    assert.equal((await mw('https://www.smartplayapps.com/command-center.html')).status, 404);
  });
  await withEnv({ SMARTPLAYAI_LIVE: 'false', CASE_STUDY_PUBLIC: 'false' }, async () => {
    assert.equal(await mw('https://www.smartplayapps.com/learn'), undefined);
    assert.equal((await mw('https://www.smartplayapps.com/command-center')).status, 404);
  });
});

test('flag on: /learn 301s to smartplayai.com/learn, /command-center serves with noindex', async () => {
  await withEnv({ SMARTPLAYAI_LIVE: 'true', CASE_STUDY_PUBLIC: 'true' }, async () => {
    const r = await mw('https://www.smartplayapps.com/learn');
    assert.equal(r.status, 301);
    assert.equal(r.headers.get('location'), 'https://smartplayai.com/learn');
    const cc = await mw('https://www.smartplayapps.com/command-center');
    assert.equal(cc.status, 200);
    assert.equal(cc.headers.get('x-middleware-next'), '1');
    assert.equal(cc.headers.get('x-robots-tag'), 'noindex, nofollow');
  });
});

test('playsmashlab.com is untouched by the split flags', async () => {
  await withEnv({ SMARTPLAYAI_LIVE: 'true' }, async () => {
    assert.equal(await mw('https://playsmashlab.com/learn'), undefined);
  });
});

test('*.vercel.app hosts get noindex; production hosts do not', async () => {
  assert.ok(isVercelAppHost('smartplayapps-web-git-x.vercel.app'));
  assert.ok(!isVercelAppHost('www.smartplayapps.com'));
  assert.ok(!isVercelAppHost('vercel.app.example.com'));
  await withEnv({}, async () => {
    for (const p of ['/', '/learn', '/investors', '/command-center']) {
      const r = await mw('https://smartplayapps-web-abc.vercel.app' + p);
      assert.equal(r.headers.get('x-robots-tag'), 'noindex, nofollow', p);
    }
    const prod = await mw('https://www.smartplayapps.com/');
    assert.equal(prod, undefined);
  });
  await withEnv({ SMARTPLAYAI_LIVE: 'true' }, async () => {
    const r = await mw('https://smartplayapps-web-abc.vercel.app/learn');
    assert.equal(r.status, 301);
    assert.equal(r.headers.get('x-robots-tag'), 'noindex, nofollow');
  });
  const cfg = JSON.parse(readFileSync(join(ROOT, 'vercel.json'), 'utf8'));
  const rule = cfg.headers.find((h) => h.has && h.has.some((x) => x.type === 'host' && /vercel/.test(x.value)));
  assert.ok(rule && rule.source === '/(.*)' && rule.headers.some((x) => x.key === 'X-Robots-Tag' && /noindex/.test(x.value)), 'vercel.json noindex rule for every path on *.vercel.app');
  assert.ok(new RegExp('^' + rule.has[0].value + '$').test('smartplayapps-web-abc.vercel.app'));
  assert.ok(!new RegExp('^' + rule.has[0].value + '$').test('www.smartplayapps.com'));
});

test('middleware matcher routes /learn and /command-center', async () => {
  const { config } = await import('../middleware.js');
  for (const p of ['/learn', '/command-center', '/command-center.html']) assert.ok(config.matcher.includes(p), p);
});

test('the private media page (rendered by api/media-private.js) carries the same footer line and contact block', () => {
  const src = readFileSync(join(ROOT, 'api/media-private.js'), 'utf8');
  assert.ok(src.includes(BRAND_LINE) && src.includes('aria-label="United States flag"'), 'brand line');
  assert.ok(src.includes('<button type="button" data-aiva-open hidden>Chat with Aiva™</button>'), 'Aiva button');
  assert.ok(src.includes('/js/flags.js') && src.includes('/js/site-assistant.js'), 'scripts');
  assert.ok(!/smartplayai\.com/.test(src.replace(/<template\b[\s\S]*?<\/template>/g, '')), 'smartplayai.com outside a template');
});
