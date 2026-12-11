import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read, trackedFiles } from './helpers.mjs';

const FORBIDDEN_TRACKED = [
  /(^|\/)\.env(\.|$)(?!example)/,
  /(^|\/)\.clasp(rc)?(\.[^/]+)?\.json$/,
  /(^|\/)(credentials|client_secret|service-account|token)[^/]*\.json$/i,
  /\.(pem|key|p12)$/i,
  /\.(csv|tsv|xlsx?|ods|log)$/i,
  /MASTER_HANDOVER(?!\.md$)/,         // only the public-safe docs/MASTER_HANDOVER.md is allowed
  /ITU_KAJIAN_PUYUH_MASTER_HANDOVER/, // private original must never be tracked
  /(^|\/)(private|data|exports|security-findings)\//,
];

test('no forbidden files are tracked in git', () => {
  const bad = trackedFiles().filter((f) => FORBIDDEN_TRACKED.some((re) => re.test(f)));
  assert.deepEqual(bad, []);
});

test('.gitignore covers secrets, local clasp config, data exports and private docs', () => {
  const gi = read('.gitignore');
  for (const p of ['.env', '.clasp.json', '.clasprc.json', 'credentials*.json', 'client_secret*.json',
    '*.csv', '*.xlsx', 'exports/', 'data/', 'private/', 'ITU_KAJIAN_PUYUH_MASTER_HANDOVER*.md', '*.log']) {
    assert.ok(gi.split('\n').includes(p), `missing .gitignore entry: ${p}`);
  }
});

test('README stays brief', () => {
  assert.ok(read('README.md').split('\n').length <= 40);
});

test('clasp example holds placeholders only', () => {
  const cfg = JSON.parse(read('config/clasp.example.json'));
  assert.match(cfg.scriptId, /^REPLACE_WITH_/);
  assert.equal(cfg.rootDir, 'app');
});

test('CI workflow is least-privilege and pins actions by commit SHA', () => {
  const wf = read('.github/workflows/security-ci.yml');
  assert.match(wf, /permissions:\s*\n\s*contents: read/);
  const uses = [...wf.matchAll(/uses:\s*(\S+)/g)].map((m) => m[1]);
  assert.ok(uses.length > 0);
  for (const u of uses) assert.match(u, /@[0-9a-f]{40}$/, `unpinned action: ${u}`);
  assert.match(wf, /sha256sum -c/, 'gitleaks download must be checksum-verified');
});
