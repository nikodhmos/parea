// Talking to the server: a few plain requests, and one live connection per group.

export async function call(path, body) {
  try {
    const res = await fetch(path, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return await res.json();
  } catch { return { error: 'offlineErr' }; }
}

export class Live {
  constructor(seat, on) {
    this.seat = seat;
    this.on = on;
    this.link = 'off';
    this.queue = [];
    this.wait = 800;
    this.open();
  }

  open() {
    if (this.dead || this.ws) return;
    clearTimeout(this.retry);
    this.set('connecting');
    const base = location.origin.replace(/^http/, 'ws');
    const ws = new WebSocket(`${base}/api/live?g=${this.seat.gid}`, ['parea', `${this.seat.mid}.${this.seat.token}`]);
    this.ws = ws;
    this.slow = setTimeout(() => ws.readyState === 0 && this.drop(ws), 12000);
    ws.onmessage = (e) => {
      this.heard = Date.now();
      if (e.data === 'pong') return;
      const d = JSON.parse(e.data);
      if (d.t === 'state') {
        this.wait = 800;
        this.set('on');
        this.on(d);
        for (const m of this.queue.splice(0)) this.send(m);
        return;
      }
      this.on(d);
    };
    ws.onclose = (e) => {
      if (e.code === 4001 || e.code === 4002) { this.close(); this.on({ t: 'out' }); return; }
      this.drop(ws);
    };
  }

  drop(ws) {
    if (this.ws !== ws) return;
    clearTimeout(this.slow);
    ws.onmessage = ws.onclose = null;
    try { ws.close(); } catch { /* already closed */ }
    this.ws = null;
    if (this.dead) return;
    this.set('off');
    this.retry = setTimeout(() => this.open(), this.wait * (0.7 + Math.random() * 0.6));
    this.wait = Math.min(this.wait * 2, 30000);
  }

  set(link) {
    if (this.link === link) return;
    this.link = link;
    this.on({ t: 'link' });
  }

  /** Things people did wait for the connection; positions don't, the next one is better. */
  send(m) {
    if (!this.now(m) && !['loc', 'seen', 'look', 'fix', 'route', 'short', 'got', 'reach', 'drill'].includes(m.t)) this.queue.push(m);
  }

  /** Only if there is a connection. For what the app itself keeps and repeats until it is confirmed. */
  now(m) {
    if (this.link !== 'on' || this.ws?.readyState !== 1) return false;
    this.ws.send(JSON.stringify(m));
    return true;
  }

  /** Something important is waiting: don't sit out the pause between two tries. */
  hurry() {
    this.wait = 800;
    if (!this.dead && !this.ws) this.open(); else if (this.link === 'on') this.check(true);
  }

  /** Called every 25 s and whenever the app comes back to the screen. */
  check(now) {
    if (this.dead) return;
    if (!this.ws) return now && this.open();
    if (this.link !== 'on') return;
    if (this.asked && this.asked > this.heard && Date.now() - this.asked > 8000) return this.drop(this.ws);
    this.asked = Date.now();
    this.ws.send('ping');
    if (now) setTimeout(() => this.ws && this.heard < this.asked && this.drop(this.ws), 4000);
  }

  close() {
    this.dead = true;
    clearTimeout(this.retry);
    clearTimeout(this.slow);
    this.ws?.close();
    this.ws = null;
  }
}
