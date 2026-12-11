import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read } from './helpers.mjs';

const html = read('site/index.html');

test('landing page sets a strict CSP and no-referrer', () => {
  const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/);
  assert.ok(csp);
  for (const d of ["default-src 'none'", "script-src 'self'", "style-src 'self'", "form-action 'none'", "base-uri 'none'"]) {
    assert.ok(csp[1].includes(d), `CSP missing ${d}`);
  }
  assert.doesNotMatch(csp[1], /unsafe-inline|unsafe-eval|\*/);
  assert.match(html, /name="referrer" content="no-referrer"/);
});

test('landing page collects no data and loads nothing external', () => {
  assert.doesNotMatch(html, /<form|<input|<textarea|<iframe/i);
  assert.doesNotMatch(html, /<script(?![^>]*src="main\.js")[^>]*>/i, 'only main.js may be loaded');
  assert.doesNotMatch(html, /\sstyle=|<style/i, 'no inline styles');
  assert.doesNotMatch(html, /<[^>]+\son[a-z]+\s*=/i, 'no inline handlers');
  assert.doesNotMatch(html, /(src|href)="(https?:)?\/\//i, 'no external resources');
  assert.doesNotMatch(html, /script\.google\.com|docs\.google\.com|@gmail\.com/i, 'no private app links or emails');
});

test('landing script uses no unsafe sinks', () => {
  const js = read('site/main.js');
  assert.doesNotMatch(js, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\s*\(|new Function/);
});

test('pages workflow publishes only site/ and public assets, with pinned actions', () => {
  const wf = read('.github/workflows/pages.yml');
  for (const u of [...wf.matchAll(/uses:\s*(\S+)/g)].map((m) => m[1])) assert.match(u, /@[0-9a-f]{40}$/);
  assert.match(wf, /^permissions:\s*\n\s*contents: read/m);
  assert.match(wf, /path: _site/);
  assert.doesNotMatch(wf, /cp -r \.|cp -R \.|path: \.\s*$/m, 'must not publish the whole repo');
});
