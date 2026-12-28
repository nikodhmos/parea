// Real sockets in front of the pretend Cloudflare, so that a real browser and the
// real Android code can talk to it. The line can be cut and mended.
import http from 'node:http';
import crypto from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { clock } from './cloud.mjs';

const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.apk': 'application/vnd.android.package-archive' };
function file(dir, req, res, other) {
  const url = req.url.split('?')[0], path = join(dir, decodeURIComponent(url).replace(/\/$/, '/index.html').replace(/^\/live$/, '/live.html'));   // as Cloudflare does
  if (!path.startsWith(dir) || !existsSync(path)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPE[extname(path)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  return res.end(other?.[url] ? other[url](readFileSync(path, 'utf8')) : readFileSync(path));
}

/** `sent` is everything that came in, `signs` the signs of life; `up = false` is a tunnel. With `files` it also serves the web app, and `other` {'/path': (text) => text} is another version of it. */
export async function network(cloud, files) {
  const net = { up: true, sent: [], signs: [], socks: new Set() };
  const server = http.createServer((req, res) => {
    let text = '';
    req.on('data', (d) => { text += d; }).on('end', async () => {
      if (!net.up) return req.socket.destroy();
      if (files && req.method === 'GET' && !/^\/(api|ot|m)\//.test(req.url)) return file(files, req, res, net.other);
      const body = text ? JSON.parse(text) : undefined;
      net.sent.push({ at: clock(), url: req.url, body });
      const r = await cloud.fetch(req.url, { method: req.method, body, headers: { 'X-Sent': req.headers['x-sent'] || '' } });
      await cloud.settle();
      res.writeHead(r.status, { 'Content-Type': 'application/json', ...(r.headers?.get('X-Line') && { 'X-Line': r.headers.get('X-Line') }) });
      return res.end(JSON.stringify(r.body));
    });
  });
  server.on('upgrade', async (req, sock) => {
    net.socks.add(sock);
    sock.on('close', () => net.socks.delete(sock)).on('error', () => {});
    if (!net.up) return sock.destroy();
    const r = await cloud.fetch(req.url, { headers: { Upgrade: 'websocket', 'X-Parea': req.headers['x-parea'] || '', ...(req.headers['sec-websocket-protocol'] && { 'Sec-WebSocket-Protocol': req.headers['sec-websocket-protocol'] }) } });
    if (!r.ws) return sock.end(`HTTP/1.1 ${r.status} No\r\n\r\n`);
    sock.end_ = r.ws;
    sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\n${req.headers['sec-websocket-protocol'] ? 'Sec-WebSocket-Protocol: parea\r\n' : ''}\r\n`);
    const frame = (op, body) => !sock.hole && sock.write(Buffer.concat([body.length < 126 ? Buffer.from([0x80 | op, body.length]) : body.length < 65536 ? Buffer.from([0x80 | op, 126, body.length >> 8, body.length & 255]) : Buffer.from([0x80 | op, 127, 0, 0, 0, 0, body.length >>> 24, (body.length >> 16) & 255, (body.length >> 8) & 255, body.length & 255]), body]));
    const hear = (text) => frame(1, Buffer.from(text));
    for (const m of r.ws.heard.splice(0)) hear(m);
    r.ws.onmessage = hear;
    let rest = Buffer.alloc(0), turn = Promise.resolve();
    sock.on('data', (d) => { if (!sock.hole) turn = turn.then(() => take(d)); }).on('close', () => { turn.then(() => r.ws.close(1006)); });
    const take = async (d) => {
      rest = Buffer.concat([rest, d]);
      while (rest.length > 13 || (rest.length > 5 && (rest[1] & 127) < 126)) {
        const op = rest[0] & 15, long = (rest[1] & 127) === 126, huge = (rest[1] & 127) === 127, size = huge ? Number(rest.readBigUInt64BE(2)) : long ? rest.readUInt16BE(2) : rest[1] & 127, head = huge ? 10 : long ? 4 : 2, all = head + 4 + size;
        if (rest.length < all) return;
        const mask = rest.subarray(head, head + 4), body = Buffer.from(rest.subarray(head + 4, all).map((b, i) => b ^ mask[i & 3]));
        rest = rest.subarray(all);
        if (op === 8) return sock.end();
        if (op !== 1) continue;
        const text = body.toString();
        if (text === 'ping' || /"alive"/.test(text)) net.signs.push(clock()); else net.sent.push({ at: clock(), line: true, body: JSON.parse(text) });
        const before = r.ws.heard.length;
        await r.ws.send(text);
        if (text === 'ping' && r.ws.heard.length > before) hear(r.ws.heard.pop());
        await cloud.settle();
      }
    };
    const poll = setInterval(() => { if (r.ws.closed) { clearInterval(poll); frame(8, Buffer.from([r.ws.closed >> 8, r.ws.closed & 255])); sock.end(); } else if (sock.destroyed) clearInterval(poll); }, 2);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  net.base = `http://127.0.0.1:${server.address().port}`;
  net.cut = () => { net.up = false; for (const s of net.socks) s.destroy(); };
  net.mend = () => { net.up = true; };
  /** The open connections go nowhere from now on, and neither side is told. New ones work. */
  net.swallow = () => { for (const s of net.socks) s.hole = true; };
  /** The same, but the server has noticed. */
  net.lose = () => { for (const s of net.socks) { s.hole = true; s.end_?.close(1006); } };
  net.close = () => { net.cut(); server.close(); server.closeAllConnections?.(); };
  return net;
}

