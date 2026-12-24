import { DurableObject } from 'cloudflare:workers';
import { makeKeys } from './push.js';
import { randomCode } from './util.js';

/** One per app: hands out group ids and holds the key that signs push alerts. */
export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS groups (id TEXT PRIMARY KEY, at INTEGER)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)');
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

  drop(gid) {
    this.sql.exec('DELETE FROM groups WHERE id = ?', gid);
  }
}
