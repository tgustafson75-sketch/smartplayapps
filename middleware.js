// Runs on Vercel before static files are served.
// 1. /private-media/* (the source folder for private files) is never served directly.
// 2. /media/private and everything under it needs a valid signed cookie, or it goes to /media/access.
// 3. A page address typed or autocorrected with capitals (/Veterans) goes to its lowercase page (/veterans).
// 4. SmartPlay AI ecosystem split flags (Vercel env, only the exact string "true" is on; missing = off):
//    SMARTPLAYAI_LIVE=true  -> /learn 301s to https://smartplayai.com/learn (false: /learn serves as today).
//    CASE_STUDY_PUBLIC=true -> /command-center serves (false: the 404 page, status 404).
// 5. Any *.vercel.app host gets X-Robots-Tag: noindex on what this middleware answers (vercel.json sets the
//    same header for every other path on those hosts).
// The cookie check here mirrors lib/media-auth.js (HMAC-SHA256 over "media-access:<exp>").

export const config = {
  // '/:page(...)' = any path with a capital letter and no dot (pages only; files like the .pdf deck keep their case)
  matcher: ['/:page([^.]*[A-Z][^.]*)', '/', '/investors', '/contact', '/robots.txt', '/sitemap.xml', '/private-media/:path*', '/media/private', '/media/private/:path*', '/learn', '/learn.html', '/command-center', '/command-center.html'],
};

export const SMARTPLAYAI_LEARN = 'https://smartplayai.com/learn';
export const NOINDEX = 'noindex, nofollow';

/** Only the exact string "true" (any case, trimmed) turns a flag on; missing or anything else is off. */
export const flagOn = (v) => String(v == null ? '' : v).trim().toLowerCase() === 'true';

export function readFlags(env = (typeof process !== 'undefined' && process.env) || {}) {
  return { smartplayaiLive: flagOn(env.SMARTPLAYAI_LIVE), caseStudyPublic: flagOn(env.CASE_STUDY_PUBLIC) };
}

/** True for preview and project hosts (*.vercel.app), which must never be indexed. */
export const isVercelAppHost = (hostname) => /(^|\.)vercel\.app$/i.test(String(hostname || ''));


export const SMASHLAB_HOST = /^(www\.)?playsmashlab\.com$/;
// What playsmashlab.com serves at each of its public paths.
export const SMASHLAB_PAGES = {
  '/': '/smashlab',
  '/investors': '/smashlab-investors',
  '/contact': '/smashlab-contact',
  '/robots.txt': '/smashlab-robots.txt',
  '/sitemap.xml': '/smashlab-sitemap.xml',
};

// Pages are all lowercase files, but a phone often capitalizes the first letter of a typed link.
// Returns the lowercase address to send it to, or null when the path is already fine or is a file.
export function lowercaseRedirect(pathname) {
  if (!/[A-Z]/.test(pathname) || pathname.includes('.')) return null;
  return pathname.toLowerCase();
}

const enc = new TextEncoder();

function hex(buf) {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function readCookie(header, name) {
  for (const part of (header || '').split(';')) {
    const i = part.indexOf('=');
    if (i > -1 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return '';
}

async function validCookie(header, secret) {
  if (!secret) return false;
  const token = readCookie(header, 'sp_media');
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const exp = Number(parts[0]);
  if (!Number.isInteger(exp) || exp * 1000 <= Date.now()) return false;
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = hex(await crypto.subtle.sign('HMAC', key, enc.encode('media-access:' + exp)));
  // Compare hex strings in constant time.
  if (sig.length !== parts[1].length) return false;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ parts[1].charCodeAt(i);
  return diff === 0;
}

// The site's 404 page with a 404 status. Falls back to plain text if the page can't be fetched.
async function notFound(request, extra) {
  const headers = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...extra };
  try {
    const r = await fetch(new URL('/404', request.url).toString());
    // /404 is 404.html; Vercel may answer it with 200 or 404, either way it's the page.
    if (r.ok || r.status === 404) {
      const page = await r.text();
      if (/<html[\s>]/i.test(page)) return new Response(page, { status: 404, headers });
    }
  } catch (e) { /* fall through */ }
  return new Response('Not found', { status: 404, headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8' } });
}

export default async function middleware(request) {
  const url = new URL(request.url);
  const robots = isVercelAppHost(url.hostname) ? { 'X-Robots-Tag': NOINDEX } : {};
  // Continue to the page; on *.vercel.app hosts, with the noindex header added.
  const pass = () => (robots['X-Robots-Tag'] ? new Response(null, { headers: { 'x-middleware-next': '1', ...robots } }) : undefined);

  const lower = lowercaseRedirect(url.pathname);
  if (lower) {
    return new Response(null, { status: 308, headers: { ...robots, Location: new URL(lower + url.search, request.url).toString() } });
  }

  // Ecosystem split (never on playsmashlab.com, which has its own pages and routing).
  if (!SMASHLAB_HOST.test(url.hostname)) {
    const flags = readFlags(); // read per request, so a test (or a redeploy) can change them
    const p = url.pathname.replace(/\.html$/, '');
    if (p === '/learn') {
      if (flags.smartplayaiLive) return new Response(null, { status: 301, headers: { ...robots, Location: SMARTPLAYAI_LEARN } });
      return pass();
    }
    if (p === '/command-center') {
      if (!flags.caseStudyPublic) return notFound(request, robots);
      return new Response(null, { headers: { 'x-middleware-next': '1', 'X-Robots-Tag': NOINDEX } });
    }
  }

  // playsmashlab.com shares this deployment and has its own pages at these paths.
  // (Static files are served before vercel.json rewrites, so this has to happen here.)
  if (url.pathname in SMASHLAB_PAGES) {
    if (SMASHLAB_HOST.test(url.hostname)) {
      return new Response(null, { headers: { ...robots, 'x-middleware-rewrite': new URL(SMASHLAB_PAGES[url.pathname], request.url).toString() } });
    }
    return pass();
  }
  const noStore = { 'Cache-Control': 'no-store' };

  if (url.pathname.startsWith('/private-media')) {
    return new Response('Not found', { status: 404, headers: { ...noStore, ...robots } });
  }

  if (url.pathname === '/media/private' || url.pathname.startsWith('/media/private/')) {
    const ok = await validCookie(request.headers.get('cookie'), process.env.MEDIA_COOKIE_SECRET);
    if (ok) return pass(); // continue to the rewrite that serves the private section

    return new Response(null, {
      status: 302,
      headers: { ...noStore, ...robots, Location: new URL('/media/access', request.url).toString() },
    });
  }

  return pass();
}
