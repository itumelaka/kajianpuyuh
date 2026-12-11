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

const portal = read('site/portal.html');

test('portal CSP allows only Google Sign-In and the Apps Script API', () => {
  const csp = portal.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval|\*/);
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /script-src 'self' https:\/\/accounts\.google\.com\/gsi\/client;/);
  assert.match(csp, /connect-src https:\/\/script\.google\.com https:\/\/script\.googleusercontent\.com https:\/\/accounts\.google\.com\/gsi\/;/);
  assert.match(csp, /form-action 'none'/);
  assert.match(portal, /name="referrer" content="strict-origin-when-cross-origin"/);
});

test('portal loads only its own scripts plus Google Identity Services, and has no forms', () => {
  const srcs = [...portal.matchAll(/<script[^>]*src="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(srcs, ['config.js', 'main.js', 'portal.js', 'https://accounts.google.com/gsi/client']);
  assert.doesNotMatch(portal, /<form|<input|<textarea|\sstyle=|<style|<script>(?!<\/script>)/i);
  assert.doesNotMatch(portal, /<[^>]+\son[a-z]+\s*=/i);
});

test('portal script keeps session in memory, omits credentials and uses safe DOM APIs', () => {
  const js = read('site/portal.js');
  assert.doesNotMatch(js, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\s*\(|new Function/);
  assert.doesNotMatch(js, /localStorage|sessionStorage|document\.cookie|location\.hash|location\.search/);
  assert.match(js, /credentials: 'omit'/);
  assert.match(js, /'Content-Type': 'text\/plain;charset=utf-8'/);
});

test('committed config holds no deployment values', () => {
  assert.equal(read('site/config.js').trim().split('\n').pop(), "window.ESURVEY_CONFIG = { apiUrl: '', clientId: '' };");
});

test('pages workflow validates injected config values', () => {
  const wf = read('.github/workflows/pages.yml');
  assert.match(wf, /vars\.ESURVEY_API_URL/);
  assert.match(wf, /bad API_URL/);
  assert.match(wf, /bad CLIENT_ID/);
});
