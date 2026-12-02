/*
 * Google sign-in: checking the ID token the game gets from Google Identity Services (js/account.js) before the relay
 * trusts who it names. No client secret is involved: the token is a JWT signed by Google (RS256), and anyone can check
 * it against Google's public keys (https://www.googleapis.com/oauth2/v3/certs, kept in memory for as long as Google's
 * Cache-Control says, and fetched again when a token names a key that isn't there: Google rotates them).
 *
 * Checked: the signature (RS256, a key Google publishes), iss (accounts.google.com), aud (the game's OAuth Client ID),
 * exp (not past, a minute's leeway), iat and nbf (not in the future, five minutes' leeway), and a sub (Google's account
 * id, which never changes for an account). Not required: email_verified (the relay never reads the email).
 *
 * GOOGLE_CLIENT_ID and GOOGLE_CERTS_URL (Worker variables, normally unset) stand in for the Client ID and Google's key
 * address: a fork with its own OAuth client, and the local end-to-end test (tools/account-e2e.js), which plays Google.
 */

/** The game's OAuth Client ID (public: it is in the game's page too). A fork sets its own as GOOGLE_CLIENT_ID. */
export const GOOGLE_CLIENT_ID = '108641087540-22v6g1t3jd0dd30dkpdtj3a5sem12if4.apps.googleusercontent.com';
export const GOOGLE_CERTS = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];
const SKEW = 60e3, FUTURE = 300e3;

let certs = { keys: null, until: 0, url: '' };
/** Forget the cached keys (tests). */
export function forgetGoogleKeys() { certs = { keys: null, until: 0, url: '' }; }

function b64url(s) {
  const t = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(t + '='.repeat((4 - (t.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const part = (s) => JSON.parse(new TextDecoder().decode(b64url(s)));

async function googleKeys(fetchImpl, force, url) {
  if (!force && certs.keys && certs.url === url && Date.now() < certs.until) return certs.keys;
  const r = await fetchImpl(url);
  if (!r.ok) throw new Error('certs ' + r.status);
  const o = await r.json();
  const age = /max-age=(\d+)/.exec(r.headers.get('cache-control') || '');
  certs = { url, keys: Array.isArray(o.keys) ? o.keys : [], until: Date.now() + Math.min(age ? +age[1] * 1e3 : 3600e3, 86400e3) };
  return certs.keys;
}

/**
 * Check a Google ID token. Returns { ok: true, sub, name } (name: the first name, or '' if Google gave none), or
 * { ok: false, why } with why one of 'token' (not a JWT, or a claim is wrong), 'sig' (the signature doesn't check),
 * 'expired', 'aud', 'iss', 'keys' (Google's keys couldn't be fetched).
 */
export async function verifyGoogleToken(token, { clientId = GOOGLE_CLIENT_ID, certsUrl = GOOGLE_CERTS, fetchImpl = fetch, now = Date.now() } = {}) {
  const bits = String(token || '').split('.');
  if (bits.length !== 3 || bits.some((b) => !/^[A-Za-z0-9_-]+$/.test(b)) || token.length > 8192) return { ok: false, why: 'token' };
  let head, body;
  try { head = part(bits[0]); body = part(bits[1]); } catch (e) { return { ok: false, why: 'token' }; }
  if (!head || head.alg !== 'RS256' || typeof head.kid !== 'string' || !body || typeof body !== 'object') return { ok: false, why: 'token' };
  if (!ISSUERS.includes(body.iss)) return { ok: false, why: 'iss' };
  const aud = Array.isArray(body.aud) ? body.aud : [body.aud];
  if (!aud.includes(clientId)) return { ok: false, why: 'aud' };
  if (!(typeof body.exp === 'number' && body.exp * 1e3 + SKEW > now)) return { ok: false, why: 'expired' };
  if (typeof body.iat === 'number' && body.iat * 1e3 > now + FUTURE) return { ok: false, why: 'token' };
  if (typeof body.nbf === 'number' && body.nbf * 1e3 > now + FUTURE) return { ok: false, why: 'token' };
  if (typeof body.sub !== 'string' || !/^[0-9A-Za-z_-]{1,64}$/.test(body.sub)) return { ok: false, why: 'token' };

  let jwk;
  try {
    jwk = (await googleKeys(fetchImpl, false, certsUrl)).find((k) => k.kid === head.kid);
    if (!jwk) jwk = (await googleKeys(fetchImpl, true, certsUrl)).find((k) => k.kid === head.kid);
  } catch (e) { return { ok: false, why: 'keys' }; }
  if (!jwk || jwk.kty !== 'RSA') return { ok: false, why: 'sig' };
  let good = false;
  try {
    const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    good = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64url(bits[2]), new TextEncoder().encode(bits[0] + '.' + bits[1]));
  } catch (e) { good = false; }
  if (!good) return { ok: false, why: 'sig' };
  const first = String(body.given_name || String(body.name || '').split(/\s+/)[0] || '').replace(/[<>"&\u0000-\u001f]/g, '').trim().slice(0, 24);
  return { ok: true, sub: body.sub, name: first };
}
