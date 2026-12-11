import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGas } from './helpers.mjs';

test('doGet serves Index with title and anti-framing default', () => {
  const { gas, calls, template } = loadGas({ props: { APP_ENV: 'dev', OAUTH_CLIENT_ID: 'cid.apps.googleusercontent.com' } });
  gas.doGet();
  assert.deepEqual(calls.files, ['Index']);
  assert.equal(calls.title, 'eSurvey Puyuh ITU');
  assert.equal(calls.xframe, 'DEFAULT');
  assert.equal(template.env, 'dev');
  assert.equal(template.clientId, 'cid.apps.googleusercontent.com');
});

test('include_ refuses names outside the allowlist', () => {
  const { gas } = loadGas();
  assert.equal(gas.include_('Styles'), '<!-- partial -->');
  assert.equal(gas.include_('Logo'), '<!-- partial -->');
  for (const bad of ['Code', 'Index', 'Config', '../x', '', null, 'styles', 'logo']) {
    assert.throws(() => gas.include_(bad), /Include not allowed/);
  }
});

test('config fails closed for missing or unknown APP_ENV', () => {
  for (const v of [null, '', 'PROD', 'production', 'dev ', '<script>']) {
    const cfg = loadGas({ props: { APP_ENV: v } }).gas.getAppConfig_();
    assert.equal(cfg.env, 'unconfigured');
    assert.equal(cfg.isProd, false);
    assert.equal(cfg.configured, false);
  }
  for (const v of ['dev', 'staging', 'prod']) {
    const cfg = loadGas({ props: { APP_ENV: v } }).gas.getAppConfig_();
    assert.equal(cfg.env, v);
    assert.equal(cfg.isProd, v === 'prod');
  }
});

test('getHealth exposes only non-sensitive fields', () => {
  const res = loadGas({ props: { APP_ENV: 'staging' } }).gas.getHealth();
  assert.deepEqual(Object.keys(res).sort(), ['env', 'ok', 'serverTime', 'version']);
  assert.equal(res.ok, true);
  assert.equal(res.env, 'staging');
  assert.ok(!Number.isNaN(Date.parse(res.serverTime)));
});

test('only intended functions are publicly callable via google.script.run', () => {
  // Apps Script hides functions whose names end with "_" from the client.
  const { gas } = loadGas();
  const publicFns = Object.keys(gas).filter((k) => typeof gas[k] === 'function' && !k.endsWith('_'));
  assert.deepEqual(publicFns.sort(), ['doGet', 'getHealth', 'getLoginNonce', 'getSession', 'setupSpreadsheet', 'signIn', 'signOut']);
});
