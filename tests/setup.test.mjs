import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGas } from './helpers.mjs';

test('setupSpreadsheet creates a private sheet with all handover tabs and provisional questions', () => {
  const { gas, props, sheets } = loadGas({ props: { APP_ENV: 'dev' } });
  const res = gas.setupSpreadsheet();
  assert.equal(res.created, true);
  const ss = sheets.get(props.SHEET_ID);
  assert.equal(ss.tz, 'Asia/Kuala_Lumpur');
  const names = ss.sheets.map((s) => s.name);
  for (const t of ['USERS', 'ADMIN_USERS', 'FARMS', 'RESPONSES', 'FIELD_VISITS', 'DRAFTS', 'QUESTIONS',
    'SETTINGS', 'AUDIT_LOG', 'ANALYTICS', 'DATA_DICTIONARY', 'CAGE_DIMENSIONS']) assert.ok(names.includes(t), t);
  assert.ok(!names.includes('Sheet1'));
  const q = ss.getSheetByName('QUESTIONS').rows;
  assert.equal(q.length, 1 + 36);
  assert.ok(q.slice(1).every((r) => r[10] === 'PROVISIONAL - NOT APPROVED'));
  const resp = ss.getSheetByName('RESPONSES').rows[0];
  assert.ok(resp.includes('response_id') && resp.includes('idempotency_key') && resp.includes('D01__num') && resp.includes('A01__status'));
  assert.ok(!resp.includes('B04'), 'repeatable field goes to child table');
});

test('setupSpreadsheet is idempotent and never overwrites existing data', () => {
  const { gas, props, sheets } = loadGas({ props: { APP_ENV: 'dev' } });
  gas.setupSpreadsheet();
  const ss = sheets.get(props.SHEET_ID);
  ss.getSheetByName('FARMS').rows.push(['synthetic-farm']);
  const res = gas.setupSpreadsheet();
  assert.equal(res.created, false);
  assert.deepEqual([...res.tabsAdded], []);
  assert.equal(ss.getSheetByName('FARMS').rows.length, 2);
  assert.equal(sheets.size, 1);
});

test('setupSpreadsheet refuses non-owner callers and production', () => {
  assert.throws(() => loadGas({ props: { APP_ENV: 'dev' }, activeUser: '' }).gas.setupSpreadsheet(), /Owner only/);
  assert.throws(() => loadGas({ props: { APP_ENV: 'dev' }, activeUser: 'someone@gmail.com' }).gas.setupSpreadsheet(), /Owner only/);
  assert.throws(() => loadGas({ props: { APP_ENV: 'prod' } }).gas.setupSpreadsheet(), /release approval/);
});
