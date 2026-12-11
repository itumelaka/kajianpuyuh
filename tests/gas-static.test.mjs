import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read } from './helpers.mjs';

const GS = ['app/Code.gs', 'app/Config.gs', 'app/Auth.gs', 'app/Setup.gs', 'app/Data.gs', 'app/Survey.gs', 'app/Responses.gs'];
const HTML = ['app/Index.html', 'app/Styles.html', 'app/Scripts.html', 'app/Logo.html'];
const ALLOWED_SERVICES = new Set(['HtmlService', 'PropertiesService', 'CacheService', 'LockService', 'UrlFetchApp', 'SpreadsheetApp', 'ContentService']);
const KNOWN_SERVICES = /\b([A-Z][A-Za-z]*(App|Service))\b/g;

test('UrlFetchApp is used only for Google signing keys', () => {
  for (const f of GS) {
    const src = read(f);
    const fetches = [...src.matchAll(/UrlFetchApp\.fetch\(([^,)]+)/g)].map((x) => x[1].trim());
    for (const target of fetches) assert.equal(target, 'GOOGLE_JWKS_URL_', `${f} fetches ${target}`);
  }
  assert.match(read('app/Auth.gs'), /GOOGLE_JWKS_URL_ = 'https:\/\/www\.googleapis\.com\/oauth2\/v3\/certs'/);
});

test('server code uses only allowlisted Apps Script services', () => {
  for (const f of GS) {
    const used = new Set([...read(f).matchAll(KNOWN_SERVICES)].map((x) => x[1]));
    for (const s of used) assert.ok(ALLOWED_SERVICES.has(s), `${f} uses ${s}`);
  }
});

test('server code does not log or eval', () => {
  for (const f of GS) {
    const src = read(f);
    assert.doesNotMatch(src, /\b(Logger\.log|console\.(log|info|warn|error))\b/, f);
    assert.doesNotMatch(src, /\beval\s*\(|new Function\s*\(/, f);
  }
});

test('client code avoids unsafe DOM sinks and inline handlers', () => {
  for (const f of HTML) {
    const src = read(f);
    assert.doesNotMatch(src, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/, f);
    assert.doesNotMatch(src, /\beval\s*\(|new Function\s*\(|setTimeout\s*\(\s*['"]/, f);
    assert.doesNotMatch(src, /<[^>]+\son[a-z]+\s*=/i, `${f}: inline event handler`);
    const srcs = [...src.matchAll(/<script[^>]+src="([^"]+)"/gi)].map((x) => x[1]);
    assert.deepEqual(srcs, [], `${f}: external scripts not allowed in the GAS page`);
    assert.doesNotMatch(src, /localStorage|sessionStorage/, `${f}: browser storage`);
  }
});

test('unescaped scriptlets are used only for allowlisted includes', () => {
  const unescaped = [...read('app/Index.html').matchAll(/<\?!=\s*([\s\S]*?)\?>/g)].map((x) => x[1].trim());
  for (const u of unescaped) assert.match(u, /^include_\('(Styles|Scripts|Logo)'\);?$/);
});

test('reduced-motion is supported', () => {
  assert.match(read('app/Styles.html'), /prefers-reduced-motion:\s*reduce/);
  assert.match(read('app/Scripts.html'), /prefers-reduced-motion: reduce/);
});

test('embedded app logo matches the repository asset and is image-only', async () => {
  const { readFileSync } = await import('node:fs');
  const html = read('app/Logo.html').trim();
  const m = html.match(/^<img class="brand-logo" src="data:image\/png;base64,([A-Za-z0-9+/=]+)" alt="[^"<>]+" width="64" height="64">$/);
  assert.ok(m, 'Logo.html must be a single <img> with a PNG data URI');
  const asset = readFileSync(new URL('../assets/images/logo-dvs.png', import.meta.url));
  assert.ok(Buffer.from(m[1], 'base64').equals(asset), 'Logo.html is out of sync with assets/images/logo-dvs.png');
});
