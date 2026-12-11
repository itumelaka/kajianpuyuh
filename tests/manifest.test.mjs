import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read } from './helpers.mjs';

const m = JSON.parse(read('app/appsscript.json'));

test('manifest uses V8 and Malaysian time zone', () => {
  assert.equal(m.runtimeVersion, 'V8');
  assert.equal(m.timeZone, 'Asia/Kuala_Lumpur');
});

test('web app is not open to the public before approval (M01)', () => {
  assert.equal(m.webapp.access, 'MYSELF');
  assert.notEqual(m.webapp.access, 'ANYONE_ANONYMOUS');
  assert.equal(m.webapp.executeAs, 'USER_DEPLOYING');
});

test('no OAuth scopes requested beyond the M01 allowlist', () => {
  const allowed = new Set([]); // M01 needs no data scopes.
  for (const s of m.oauthScopes || []) assert.ok(allowed.has(s), `unexpected scope: ${s}`);
});

test('no libraries or advanced services in M01', () => {
  assert.equal(m.dependencies, undefined);
});
