import { Group } from './group.js';
import { Hub } from './hub.js';
import { parse } from './util.js';

export { Group, Hub };

const CODE = /^[2-9A-HJKMNP-TV-Z]{12}$/;
const GID = /^[2-9A-HJKMNP-TV-Z]{6}$/;
const STATUS = { badcode: 404, badticket: 404, full: 409, crowded: 409, locked: 429 };

const json = (o, status = o.error ? STATUS[o.error] || 400 : 200) =>
  new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

const group = (env, gid) => env.GROUPS.get(env.GROUPS.idFromName(gid));

const clean = (code) => String(code || '').toUpperCase().replace(/[^0-9A-Z]/g, '');

async function read(req) {
  if (+req.headers.get('Content-Length') > 65536) return null;
  const text = await req.text();
  return text.length <= 65536 ? parse(text) : null;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), path = url.pathname, post = req.method === 'POST';

    // Phones report here with the screen locked: /ot/<group>/<private key>
    if (path.startsWith('/ot/')) {
      const [, , gid, key] = path.split('/');
      const line = req.headers.get('Upgrade') === 'websocket';
      if (!(post || line) || !GID.test(gid || '') || !/^[\w-]{24}$/.test(key || '')) return json({ error: 'nothing' }, 404);
      if (line) return group(env, gid).fetch(req);
      const body = await read(req);
      return (await group(env, gid).track(key, body)) ? json([]) : json({ error: 'nothing' }, 404);
    }

    // iPhones keep Home Screen apps apart from Safari, so there the app's
    // start address carries a one-time ticket that signs the person in again.
    if (path.startsWith('/m/')) {
      const ticket = path.slice(3).replace(/\.webmanifest$/, '');
      const base = await (await env.ASSETS.fetch(new URL('/app.webmanifest', url))).json();
      if (/^[\w-]{30}$/.test(ticket)) base.start_url = `/#t=${ticket}`;
      return new Response(JSON.stringify(base), { headers: { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'no-store' } });
    }

    if (!path.startsWith('/api/')) return new Response('Not found', { status: 404 });

    // The app only talks to its own server.
    const from = req.headers.get('Origin');
    if (from && from !== url.origin) return json({ error: 'origin' }, 403);

    if (path === '/api/live') {
      if (req.headers.get('Upgrade') !== 'websocket') return json({ error: 'upgrade' }, 426);
      const gid = url.searchParams.get('g') || '';
      return GID.test(gid) ? group(env, gid).fetch(req) : json({ error: 'nothing' }, 404);
    }

    if (path.startsWith('/api/invite/') && req.method === 'GET') {
      const code = clean(path.slice(12));
      return CODE.test(code) ? json(await group(env, code.slice(0, 6)).peek(code.slice(6))) : json({ error: 'badcode' });
    }

    if (post && req.headers.get('Content-Type')?.startsWith('application/json')) {
      const d = await read(req);
      if (!d || typeof d !== 'object') return json({ error: 'body' });

      if (path === '/api/groups') {
        const hub = env.HUB.get(env.HUB.idFromName('hub'));
        const slot = await hub.open(+env.MAX_GROUPS || 20);
        return json(slot.error ? slot : await group(env, slot.gid).create(slot.gid, slot.keys, url.origin, d, d.group));
      }
      if (path === '/api/join') {
        const code = clean(d.code);
        return CODE.test(code) ? json(await group(env, code.slice(0, 6)).join(code.slice(6), d)) : json({ error: 'badcode' });
      }
      if (path === '/api/claim') {
        const t = String(d.ticket || '');
        return GID.test(t.slice(0, 6)) && t.length === 30 ? json(await group(env, t.slice(0, 6)).claim(t.slice(6))) : json({ error: 'badticket' });
      }
    }
    return json({ error: 'nothing' }, 404);
  },
};
