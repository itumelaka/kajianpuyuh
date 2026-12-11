import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGas } from './helpers.mjs';

const call = (gas, body) => {
  const out = gas.doPost(body === undefined ? undefined : { postData: { contents: body } });
  assert.equal(out.mime, 'application/json');
  return JSON.parse(out.text);
};

test('health and nonce actions work', () => {
  const { gas } = loadGas({ props: { APP_ENV: 'dev' } });
  const h = call(gas, JSON.stringify({ action: 'health' }));
  assert.equal(h.ok, true);
  assert.equal(h.data.env, 'dev');
  const n = call(gas, JSON.stringify({ action: 'nonce' }));
  assert.match(n.data.nonce, /^[0-9a-f]{32}$/);
});

test('rejects malformed, oversized and unknown requests without detail', () => {
  const { gas } = loadGas();
  const bad = [
    undefined, '', 'not json', '[]', 'null', '42', JSON.stringify({}), JSON.stringify({ action: 1 }),
    JSON.stringify({ action: 'setupSpreadsheet' }), JSON.stringify({ action: 'requireSession_' }),
    JSON.stringify({ action: 'constructor' }), JSON.stringify({ action: '__proto__' }),
    JSON.stringify({ action: 'toString' }), JSON.stringify({ action: 'hasOwnProperty' }),
    JSON.stringify({ action: 'health', pad: 'x'.repeat(70000) }),
  ];
  for (const b of bad) assert.deepEqual(call(gas, b), { ok: false, code: 'BAD_REQUEST' }, String(b).slice(0, 40));
});

test('sign-in failures and unauthenticated session calls reveal nothing', () => {
  const { gas } = loadGas({ props: { OAUTH_CLIENT_ID: 'x.apps.googleusercontent.com' } });
  assert.deepEqual(call(gas, JSON.stringify({ action: 'signIn', idToken: 'a.b.c' })), { ok: false, code: 'AUTH_FAILED' });
  assert.deepEqual(call(gas, JSON.stringify({ action: 'session', sessionId: 'f'.repeat(64) })), { ok: true, data: { signedIn: false } });
});

test('internal errors are masked', () => {
  const { gas } = loadGas();
  gas.CacheService.getScriptCache = () => { throw new Error('secret internal detail'); };
  const res = call(gas, JSON.stringify({ action: 'nonce' }));
  assert.deepEqual(res, { ok: false, code: 'SERVER_ERROR' });
});
