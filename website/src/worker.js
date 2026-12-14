// The icecore.app site. Static pages come from ../public; this worker answers only:
//   GET  /api/site            creators and the trailer, for the public pages
//   GET  /api/version         the newest launcher version, read from the update feed
//   GET  /img/<id>            a creator's picture
//   GET  /download-file       the installer
//   PUT  /api/admin/site      save creators and the trailer      (admin)
//   POST /api/admin/image     upload a picture, returns its id   (admin)
// The admin key is the ADMIN_TOKEN secret. Data lives in the SITE KV namespace.

const UPDATES = 'https://icecore-community.icecore-launcher.workers.dev';
const MAX_IMAGE = 600 * 1024;
const IMAGE_TYPES = ['image/webp', 'image/jpeg', 'image/png'];

const json = (body, status = 200, extra = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra } });

async function same(a, b) {
  // Compare hashes so the time taken does not depend on where the strings differ.
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(a)), crypto.subtle.digest('SHA-256', enc.encode(b))]);
  const u = new Uint8Array(x), v = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < u.length; i++) diff |= u[i] ^ v[i];
  return diff === 0 && a.length > 0;
}

async function isAdmin(request, env) {
  const header = request.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  return Boolean(env.ADMIN_TOKEN) && (await same(token, env.ADMIN_TOKEN));
}

const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

function cleanLink(value) {
  const raw = text(value, 300);
  if (!raw) return '';
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
  } catch { return ''; }
}

function youtubeId(value) {
  const raw = text(value, 300);
  if (/^[\w-]{11}$/.test(raw)) return raw;
  try {
    const url = new URL(raw);
    const host = url.hostname.replace(/^www\.|^m\./, '');
    if (host === 'youtu.be') return url.pathname.slice(1, 12);
    if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      if (url.searchParams.get('v')) return url.searchParams.get('v').slice(0, 11);
      const part = url.pathname.match(/\/(embed|shorts|live)\/([\w-]{11})/);
      if (part) return part[2];
    }
  } catch { /* not a link */ }
  return '';
}

function cleanSite(input) {
  const creators = Array.isArray(input?.creators) ? input.creators.slice(0, 60) : [];
  return {
    trailer: youtubeId(input?.trailer),
    creators: creators
      .map((c) => ({
        id: text(c?.id, 40) || crypto.randomUUID(),
        name: text(c?.name, 40),
        role: text(c?.role, 60),
        quote: text(c?.quote, 400),
        link: cleanLink(c?.link),
        image: /^[\w-]{8,64}$/.test(c?.image || '') ? c.image : '',
        followers: text(c?.followers, 20),
      }))
      .filter((c) => c.name),
  };
}

async function readSite(env) {
  return (await env.SITE.get('site', 'json')) || { trailer: '', creators: [] };
}

let versionCache = { at: 0, value: null };
async function latestVersion() {
  if (Date.now() - versionCache.at < 5 * 60_000 && versionCache.value) return versionCache.value;
  try {
    const res = await fetch(`${UPDATES}/updates/latest.yml`, { cf: { cacheTtl: 300 } });
    const body = await res.text();
    const version = body.match(/^version:\s*([\w.-]+)/m)?.[1] || null;
    const date = body.match(/^releaseDate:\s*'?([^'\n]+)/m)?.[1] || null;
    versionCache = { at: Date.now(), value: { version, date } };
  } catch { /* keep the old value */ }
  return versionCache.value || { version: null, date: null };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method;

    if (url.hostname === 'www.icecore.app') {
      url.hostname = 'icecore.app';
      return Response.redirect(url.href, 301);
    }

    if (pathname === '/download-file') return Response.redirect(`${UPDATES}/download`, 302);
    // Short clip links (icecore.app/c/Ab3kP9xQ): the page and its oEmbed come from the Community server.
    if (/^\/c\/[a-zA-Z2-9]{8}(\/oembed\.json)?$/.test(pathname) && method === 'GET') {
      const answer = await fetch(UPDATES + pathname, { headers: { 'X-Forwarded-Host': new URL(request.url).host, 'User-Agent': request.headers.get('User-Agent') || '' } });
      return new Response(answer.body, { status: answer.status, headers: answer.headers });
    }

    // The site was in Polish for a day; old links still work.
    const OLD = { '/pobierz': '/download', '/funkcje': '/features', '/wyspa': '/island', '/tworcy': '/creators', '/wspolpraca': '/work-with-us' };
    if (OLD[pathname]) return Response.redirect(url.origin + OLD[pathname], 301);

    if (pathname === '/api/site' && method === 'GET') {
      return json(await readSite(env), 200, { 'cache-control': 'public, max-age=30' });
    }

    if (pathname === '/api/version' && method === 'GET') {
      return json(await latestVersion(), 200, { 'cache-control': 'public, max-age=300' });
    }

    if (pathname.startsWith('/img/') && method === 'GET') {
      const id = pathname.slice(5);
      if (!/^[\w-]{8,64}$/.test(id)) return new Response('Not found', { status: 404 });
      const { value, metadata } = await env.SITE.getWithMetadata(`img:${id}`, 'arrayBuffer');
      if (!value) return new Response('Not found', { status: 404 });
      return new Response(value, { headers: { 'content-type': metadata?.type || 'image/webp', 'cache-control': 'public, max-age=31536000, immutable' } });
    }

    if (pathname.startsWith('/api/admin/')) {
      if (!(await isAdmin(request, env))) return json({ error: 'Wrong admin key.' }, 401);

      if (pathname === '/api/admin/check' && method === 'GET') return json({ ok: true });

      if (pathname === '/api/admin/site' && method === 'PUT') {
        let body;
        try { body = await request.json(); } catch { return json({ error: 'Bad data.' }, 400); }
        const site = cleanSite(body);
        // Pictures no longer used by anyone are removed.
        const before = await readSite(env);
        const kept = new Set(site.creators.map((c) => c.image).filter(Boolean));
        await Promise.all(before.creators.filter((c) => c.image && !kept.has(c.image)).map((c) => env.SITE.delete(`img:${c.image}`)));
        await env.SITE.put('site', JSON.stringify(site));
        return json(site);
      }

      if (pathname === '/api/admin/image' && method === 'POST') {
        const type = (request.headers.get('content-type') || '').split(';')[0];
        if (!IMAGE_TYPES.includes(type)) return json({ error: 'Use a WebP, JPEG or PNG picture.' }, 415);
        const data = await request.arrayBuffer();
        if (data.byteLength === 0 || data.byteLength > MAX_IMAGE) return json({ error: 'The picture is too big.' }, 413);
        const id = crypto.randomUUID();
        await env.SITE.put(`img:${id}`, data, { metadata: { type } });
        return json({ id });
      }

      return json({ error: 'Not found.' }, 404);
    }

    return env.ASSETS.fetch(request);
  },
};
