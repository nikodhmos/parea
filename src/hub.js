import { DurableObject } from 'cloudflare:workers';
import { makeKeys } from './push.js';
import { MIN, HOUR, randomCode, randomKey } from './util.js';

/** One per app: hands out group ids and holds the key that signs push alerts. */
export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS groups (id TEXT PRIMARY KEY, at INTEGER)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS codes (code TEXT PRIMARY KEY, invite TEXT, until INTEGER)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS misses (who TEXT, at INTEGER)');
  }

  keys() {
    return (this.keyring ??= (async () => {
      const row = this.sql.exec("SELECT v FROM meta WHERE k = 'keys'").toArray()[0];
      if (row) return JSON.parse(row.v);
      const keys = await makeKeys();
      this.sql.exec("INSERT INTO meta (k, v) VALUES ('keys', ?)", JSON.stringify(keys));
      return keys;
    })());
  }

  async open(max) {
    const keys = await this.keys();
    const { n } = this.sql.exec('SELECT COUNT(*) AS n FROM groups').one();
    if (n >= max) return { error: 'crowded' };
    for (;;) {
      const gid = randomCode(6);
      if (this.sql.exec('SELECT id FROM groups WHERE id = ?', gid).toArray().length) continue;
      this.sql.exec('INSERT INTO groups (id, at) VALUES (?, ?)', gid, Date.now());
      return { gid, keys };
    }
  }

  // ───────── four digits instead of a long code ─────────
  // Only 10,000 exist, so each works for ten minutes and guessing locks quickly.

  short(invite) {
    const now = Date.now();
    this.sql.exec('DELETE FROM codes WHERE until < ?', now);
    const old = this.sql.exec('SELECT code, until FROM codes WHERE invite = ? AND until > ?', invite, now + 2 * MIN).toArray()[0];
    if (old) return old;
    for (let i = 0; i < 300; i++) {
      const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, '0');
      if (this.sql.exec('SELECT code FROM codes WHERE code = ?', code).toArray().length) continue;
      const until = now + 10 * MIN;
      this.sql.exec('INSERT INTO codes (code, invite, until) VALUES (?, ?, ?)', code, invite, until);
      return { code, until };
    }
    return { error: 'crowded' };
  }

  redeem(code, who) {
    const now = Date.now();
    this.sql.exec('DELETE FROM misses WHERE at < ?', now - HOUR);
    const { n, mine } = this.sql.exec('SELECT COUNT(*) AS n, COALESCE(SUM(who = ?), 0) AS mine FROM misses', who).one();
    if (n >= 40 || mine >= 8) return { error: 'locked' };
    const row = this.sql.exec('SELECT invite FROM codes WHERE code = ? AND until > ?', code, now).toArray()[0];
    if (row) return { invite: row.invite };
    this.sql.exec('INSERT INTO misses (who, at) VALUES (?, ?)', who, now);
    return { error: 'badcode' };
  }

  // ───────── the owner of this copy of the app ─────────
  // Whoever started its first group. The key proves it in their other groups.

  crown(gid) {
    if (this.sql.exec("SELECT v FROM meta WHERE k = 'owner'").toArray().length) return false;
    const first = this.sql.exec('SELECT id FROM groups ORDER BY at LIMIT 1').toArray()[0];
    if (first?.id !== gid) return false;
    this.sql.exec("INSERT INTO meta (k, v) VALUES ('owner', ?)", randomKey(24));
    return true;
  }

  ownerKey() { return this.sql.exec("SELECT v FROM meta WHERE k = 'owner'").toArray()[0]?.v || null; }

  drop(gid) {
    this.sql.exec('DELETE FROM groups WHERE id = ?', gid);
  }
}
