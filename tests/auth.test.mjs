import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createSign } from 'node:crypto';
import { loadGas } from './helpers.mjs';

const CLIENT_ID = 'test-client.apps.googleusercontent.com';
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' };
const JWKS = { keys: [jwk] };

const b64u = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
function makeToken(claims, { key = privateKey, kid = 'k1', alg = 'RS256' } = {}) {
  const input = b64u({ alg, kid, typ: 'JWT' }) + '.' + b64u(claims);
  const sig = createSign('RSA-SHA256').update(input).sign(key).toString('base64url');
  return input + '.' + sig;
}

function setup(extraProps = {}, withDb = true) {
  const env = loadGas({
    props: {
      OAUTH_CLIENT_ID: CLIENT_ID,
      ROLE_ALLOWLIST: JSON.stringify({ owner: ['boss@gmail.com'], admin: ['officer@gmail.com', 'outsider@example.org'] }),
      ...extraProps,
    },
    jwks: JWKS,
  });
  if (withDb) env.gas.setupSpreadsheet();
  const now = Math.floor(Date.now() / 1000);
  const claims = (nonce, over = {}) => ({
    iss: 'https://accounts.google.com', aud: CLIENT_ID, azp: CLIENT_ID, sub: '1234567890',
    email: 'farmer@gmail.com', email_verified: true, name: 'Farmer', iat: now - 10, exp: now + 3600, nonce, ...over,
  });
  return { ...env, claims };
}

test('valid Google ID token signs in as respondent and session works', () => {
  const { gas, claims } = setup();
  const { nonce } = gas.getLoginNonce();
  const res = gas.signIn(makeToken(claims(nonce)));
  assert.equal(res.ok, true);
  assert.match(res.sessionId, /^[0-9a-f]{64}$/);
  assert.deepEqual({ ...res.user }, { email: 'farmer@gmail.com', name: 'Farmer', role: 'respondent' });
  assert.equal(gas.getSession(res.sessionId).signedIn, true);
});

test('allowlisted Gmail accounts get owner/admin roles', () => {
  const { gas, claims } = setup();
  for (const [email, role] of [['boss@gmail.com', 'owner'], ['Officer@Gmail.com', 'admin']]) {
    const { nonce } = gas.getLoginNonce();
    assert.equal(gas.signIn(makeToken(claims(nonce, { email }))).user.role, role);
  }
});

test('admin role is not granted to non-Google-owned addresses without hd claim', () => {
  const { gas, claims } = setup();
  let { nonce } = gas.getLoginNonce();
  assert.equal(gas.signIn(makeToken(claims(nonce, { email: 'outsider@example.org' }))).user.role, 'respondent');
  ({ nonce } = gas.getLoginNonce());
  assert.equal(gas.signIn(makeToken(claims(nonce, { email: 'outsider@example.org', hd: 'example.org' }))).user.role, 'admin');
});

test('rejects forged, tampered and malformed tokens', () => {
  const { gas, claims } = setup();
  const cases = [
    (n) => makeToken(claims(n), { key: other.privateKey }),                  // wrong key
    (n) => { const t = makeToken(claims(n)).split('.'); t[1] = b64u(claims(n, { email: 'boss@gmail.com' })); return t.join('.'); }, // tampered payload
    (n) => makeToken(claims(n)).split('.').slice(0, 2).join('.') + '.',       // stripped signature
    (n) => b64u({ alg: 'none', kid: 'k1' }) + '.' + b64u(claims(n)) + '.x',  // alg none
    (n) => makeToken(claims(n), { alg: 'HS256' }),                            // alg confusion
    (n) => makeToken(claims(n), { kid: 'unknown' }),                          // unknown key
    () => 'not-a-token', () => '', () => null, () => 'a'.repeat(5000),
  ];
  for (const make of cases) {
    const { nonce } = gas.getLoginNonce();
    const res = gas.signIn(make(nonce));
    assert.deepEqual({ ...res }, { ok: false, code: 'AUTH_FAILED' });
  }
});

test('rejects wrong issuer, audience, azp, expired, future and unverified tokens', () => {
  const { gas, claims } = setup();
  const now = Math.floor(Date.now() / 1000);
  const bad = [
    { iss: 'https://evil.example.com' }, { aud: 'other-client' }, { azp: 'other-client' },
    { exp: now - 3600 }, { iat: now + 3600 }, { email_verified: false }, { email_verified: 'true' },
    { sub: '' }, { email: undefined },
  ];
  for (const over of bad) {
    const { nonce } = gas.getLoginNonce();
    assert.equal(gas.signIn(makeToken(claims(nonce, over))).ok, false, JSON.stringify(over));
  }
});

test('nonce is required, server-issued and single-use (replay blocked)', () => {
  const { gas, claims } = setup();
  assert.equal(gas.signIn(makeToken(claims(undefined))).ok, false);                    // missing
  assert.equal(gas.signIn(makeToken(claims('0'.repeat(32)))).ok, false);               // never issued
  const { nonce } = gas.getLoginNonce();
  const token = makeToken(claims(nonce));
  assert.equal(gas.signIn(token).ok, true);
  assert.equal(gas.signIn(token).ok, false);                                           // replay
});

test('fails closed when OAuth client ID is not configured', () => {
  const { gas, claims } = setup({ OAUTH_CLIENT_ID: null });
  const { nonce } = gas.getLoginNonce();
  assert.equal(gas.signIn(makeToken(claims(nonce))).ok, false);
});

test('sign-out revokes the session; bogus session IDs are rejected', () => {
  const { gas, claims } = setup();
  const { nonce } = gas.getLoginNonce();
  const { sessionId } = gas.signIn(makeToken(claims(nonce)));
  gas.signOut(sessionId);
  assert.equal(gas.getSession(sessionId).signedIn, false);
  for (const id of [null, '', 'x', 'g'.repeat(64), sessionId + 'a', { id: sessionId }]) {
    assert.equal(gas.getSession(id).signedIn, false);
    assert.doesNotThrow(() => gas.signOut(id));
  }
});

test('requireSession_ denies by default and enforces roles from the server session', () => {
  const { gas, claims } = setup();
  assert.throws(() => gas.requireSession_(null), /UNAUTHENTICATED/);
  const { nonce } = gas.getLoginNonce();
  const { sessionId } = gas.signIn(makeToken(claims(nonce)));
  assert.equal(gas.requireSession_(sessionId).role, 'respondent');
  assert.throws(() => gas.requireSession_(sessionId, ['admin', 'owner']), /FORBIDDEN/);
});

test('tampered session payload with unknown role is rejected', () => {
  const { gas, claims, cache } = setup();
  const { nonce } = gas.getLoginNonce();
  const { sessionId } = gas.signIn(makeToken(claims(nonce)));
  cache.set('sess:' + sessionId, JSON.stringify({ email: 'x@gmail.com', role: 'superuser' }));
  assert.equal(gas.getSession(sessionId).signedIn, false);
});

test('signing keys are cached between sign-ins', () => {
  const { gas, claims, calls } = setup();
  for (let i = 0; i < 3; i++) {
    const { nonce } = gas.getLoginNonce();
    gas.signIn(makeToken(claims(nonce)));
  }
  assert.equal(calls.fetches, 1);
});

test('accepts valid signatures that begin with a zero octet (RFC 8017)', () => {
  const { gas, claims } = setup();
  let tried = 0;
  for (let i = 0; i < 4000; i++) {
    const { nonce } = gas.getLoginNonce();
    const token = makeToken(claims(nonce, { name: 'F' + i }));
    if (Buffer.from(token.split('.')[2], 'base64url')[0] !== 0) { continue; }
    tried++;
    assert.equal(gas.signIn(token).ok, true);
    if (tried === 2) { break; }
  }
  assert.ok(tried > 0, 'no zero-leading signature generated');
});
