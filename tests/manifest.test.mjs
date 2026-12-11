import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read } from './helpers.mjs';

const m = JSON.parse(read('app/appsscript.json'));

test('manifest uses V8 and Malaysian time zone', () => {
  assert.equal(m.runtimeVersion, 'V8');
  assert.equal(m.timeZone, 'Asia/Kuala_Lumpur');
});

test('web app is not open to the public before approval', () => {
  assert.equal(m.webapp.access, 'MYSELF');
  assert.notEqual(m.webapp.access, 'ANYONE_ANONYMOUS');
  assert.equal(m.webapp.executeAs, 'USER_DEPLOYING');
});

test('OAuth scopes are explicit and limited to the reviewed allowlist', () => {
  const allowed = new Set([
    'https://www.googleapis.com/auth/script.external_request', // fetch Google signing keys (M02)
    'https://www.googleapis.com/auth/spreadsheets',            // private datastore (owner execution only)
    'https://www.googleapis.com/auth/userinfo.email',          // owner check in setupSpreadsheet
  ]);
  assert.ok(Array.isArray(m.oauthScopes), 'scopes must be declared explicitly');
  for (const s of m.oauthScopes) assert.ok(allowed.has(s), `unexpected scope: ${s}`);
  assert.ok(!m.oauthScopes.some((s) => /auth\/drive(\b|$)|gmail|mail\.google/.test(s)), 'no Drive/Gmail scopes');
});

test('no libraries or advanced services in M01', () => {
  assert.equal(m.dependencies, undefined);
});
