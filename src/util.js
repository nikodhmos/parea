import { b64u } from './push.js';

export const MIN = 6e4, HOUR = 36e5, DAY = 864e5;

// No I, L, O, U, 0 or 1, so a code can be read out loud.
const LETTERS = '23456789ABCDEFGHJKMNPQRSTVWXYZ';

export function randomCode(n) {
  let out = '';
  while (out.length < n) {
    for (const b of crypto.getRandomValues(new Uint8Array(n * 2))) {
      if (b < 240 && out.length < n) out += LETTERS[b % 30];
    }
  }
  return out;
}

export const randomKey = (bytes = 32) => b64u(crypto.getRandomValues(new Uint8Array(bytes)));

export const sha = async (s) => b64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));

/** One clean line of text: no control or direction-override characters. */
export const line = (v, max) =>
  [...String(v ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ').trim()].slice(0, max).join('');

export const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

export const parse = (s) => { try { return JSON.parse(s); } catch { return null; } };
