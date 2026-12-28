import { Group } from './group.js';
import { Hub } from './hub.js';
import { parse, sha } from './util.js';

export { Group, Hub };

const CODE = /^[2-9A-HJKMNP-TV-Z]{12}([2-9A-HJKMNP-TV-Z]{4})?$/;       // the group, and its secret: 6 letters at first, 10 since version 2.2
const GID = /^[2-9A-HJKMNP-TV-Z]{6}$/;
const STATUS = { badcode: 404, badticket: 404, full: 409, crowded: 409, locked: 429, members_only: 403, over: 404 };

const json = (o, status = o.error ? STATUS[o.error] || 400 : 200, more) =>
  new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...more } });

const group = (env, gid) => env.GROUPS.get(env.GROUPS.idFromName(gid));

const hub = (env) => env.HUB.get(env.HUB.idFromName('hub'));

const clean = (code) => String(code || '').toUpperCase().replace(/[^0-9A-Z]/g, '');

/** Whoever asks, as a number that says nothing about them. A home with IPv6 has billions of addresses, so there the network counts. */
const caller = async (req) => {
  const ip = req.headers.get('CF-Connecting-IP') || '';
  return (await sha(`ip:${ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip}`)).slice(0, 12);
};

/** A small JSON body. Stops reading at 64 KB, whatever the sender claims. */
async function read(req) {
  const max = 65536, words = new TextDecoder();
  if (!req.body || +req.headers.get('Content-Length') > max) return null;
  let text = '', size = 0;
  for await (const part of req.body) {
    if ((size += part.byteLength) > max) return null;
    text += words.decode(part, { stream: true });
  }
  return parse(text + words.decode());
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
      const r = await group(env, gid).track(key, body, +req.headers.get('X-Sent'));
      return r ? json(r.answer, 200, r.cut && { 'X-Line': '0' }) : json({ error: 'nothing' }, 404);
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

    // Four digits, good for ten minutes, stand for the long invite code.
    if (/^\/api\/code\/\d{4}$/.test(path) && req.method === 'GET') {
      const who = await caller(req), r = await hub(env).redeem(path.slice(-4), who);
      return json(r.error ? r : { code: r.invite, ...(await group(env, r.invite.slice(0, 6)).peek(r.invite.slice(6), who)) });
    }

    if (path.startsWith('/api/invite/') && req.method === 'GET') {
      const code = clean(path.slice(12));
      return CODE.test(code) ? json(await group(env, code.slice(0, 6)).peek(code.slice(6), await caller(req))) : json({ error: 'badcode' });
    }

    // May somebody who is in no group begin one? Only as long as none is in use here.
    if (path === '/api/groups' && req.method === 'GET') return json({ open: await hub(env).empty() });

    if (post && req.headers.get('Content-Type')?.startsWith('application/json')) {
      const d = await read(req);
      if (!d || typeof d !== 'object') return json({ error: 'body' });

      if (path === '/api/groups') {
        const { gid, mid, token } = d.seat || {}, known = GID.test(gid || '') && await group(env, gid).vouch(String(mid), String(token));
        if (!known && !(await hub(env).empty())) return json({ error: 'members_only' });
        const slot = await hub(env).open(+env.MAX_GROUPS || 20);
        return json(slot.error ? slot : await group(env, slot.gid).create(slot.gid, slot.keys, url.origin, d, d.group));
      }
      if (path === '/api/join') {
        const code = clean(d.code);
        return CODE.test(code) ? json(await group(env, code.slice(0, 6)).join(code.slice(6), d, await caller(req))) : json({ error: 'badcode' });
      }
      if (path === '/api/got') return json(GID.test(d.g || '') ? await group(env, d.g).receipt(d) : { error: 'nothing' });   // an alert was shown
      if (path === '/api/see') {                                         // a link for somebody outside the group
        const k = String(d.key || '');
        return GID.test(k.slice(0, 6)) && /^[\w-]{30}$/.test(k) ? json(await group(env, k.slice(0, 6)).glimpse(k.slice(6))) : json({ error: 'over' });
      }
      if (path === '/api/claim') {
        const t = String(d.ticket || '');
        return GID.test(t.slice(0, 6)) && t.length === 30 ? json(await group(env, t.slice(0, 6)).claim(t.slice(6), d.look === true, await caller(req))) : json({ error: 'badticket' });
      }
    }
    return json({ error: 'nothing' }, 404);
  },
};
