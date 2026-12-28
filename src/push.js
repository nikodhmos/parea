// Web Push: message encryption (RFC 8291) and sender identification (RFC 8292).

const enc = new TextEncoder();

export const b64u = (buf) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export const unb64u = (s) =>
  Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

const join = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};

export async function makeKeys() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  return {
    pub: b64u(await crypto.subtle.exportKey('raw', pair.publicKey)),
    priv: await crypto.subtle.exportKey('jwk', pair.privateKey),
  };
}

// The phone makers' own delivery services. Anything else is refused, so the
// server can't be used to send requests to arbitrary addresses.
const SERVICES = [
  /^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /^jmt17\.google\.com$/,
  /\.push\.apple\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/,
];

export function validSub(sub, extraHost) {
  try {
    const u = new URL(sub.endpoint);
    const known = u.protocol === 'https:' && SERVICES.some((re) => re.test(u.hostname));
    if (!known && !(extraHost && u.host === extraHost)) return null;
    if (sub.endpoint.length > 1000) return null;
    const p256dh = String(sub.keys.p256dh), auth = String(sub.keys.auth);
    if (unb64u(p256dh).length !== 65 || unb64u(auth).length !== 16) return null;
    return { endpoint: sub.endpoint, keys: { p256dh, auth } };
  } catch { return null; }
}

const hkdf = async (salt, ikm, info, len) => {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, len * 8));
};

export async function encrypt(sub, bytes) {
  const theirs = unb64u(sub.keys.p256dh), auth = unb64u(sub.keys.auth);
  const theirKey = await crypto.subtle.importKey('raw', theirs, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const ours = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: theirKey }, pair.privateKey, 256));
  const ikm = await hkdf(auth, shared, join(enc.encode('WebPush: info\0'), theirs, ours), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, join(bytes, new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, ours.length]), ours, body);
}

const tokens = new Map(); // one signed token per delivery service, reused for hours

async function identify(keys, origin, contact) {
  const id = origin + keys.pub, hit = tokens.get(id);
  if (hit && hit.exp > Date.now() / 1000 + 600) return hit.token;
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const body = [{ typ: 'JWT', alg: 'ES256' }, { aud: origin, exp, sub: contact }]
    .map((o) => b64u(enc.encode(JSON.stringify(o)))).join('.');
  const key = await crypto.subtle.importKey('jwk', keys.priv, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(body));
  const token = `${body}.${b64u(sig)}`;
  tokens.set(id, { token, exp });
  return token;
}

/**
 * Wakes an Android phone up through Google, which has a line to it that never
 * sleeps. The app there has asked for an address with this group's own key, as a
 * browser does, so nobody needs an account with Google. There are no words in
 * it: whoever passes it on learns nothing. The phone asks us what it is about.
 */
export async function wake(token, { keys, contact, ttl = 120, urgent = true }) {
  const service = 'https://fcm.googleapis.com', id = await identify(keys, service, contact);
  const res = await fetch(`${service}/fcm/send/${token}`, { method: 'POST', headers: { Authorization: `vapid t=${id}, k=${keys.pub}`, TTL: String(ttl), Urgency: urgent ? 'high' : 'normal' } });
  await res.body?.cancel();
  return res.status;
}

/** Returns the delivery service's HTTP status; 404 or 410 means the phone is gone. */
export async function sendPush(sub, message, { keys, contact, ttl = 3600, urgent = false, topic }) {
  const token = await identify(keys, new URL(sub.endpoint).origin, contact);
  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      Authorization: `vapid t=${token}, k=${keys.pub}`,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(ttl),
      Urgency: urgent ? 'high' : 'normal',
      ...(topic && { Topic: topic.slice(0, 32) }),                         // takes the place of an undelivered one on the same topic
    },
    body: await encrypt(sub, enc.encode(JSON.stringify(message))),
  });
  await res.body?.cancel();
  return res.status;
}
