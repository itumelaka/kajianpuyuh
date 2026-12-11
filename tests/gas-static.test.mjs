import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read } from './helpers.mjs';

const GS = ['app/Code.gs', 'app/Config.gs'];
const HTML = ['app/Index.html', 'app/Styles.html', 'app/Scripts.html'];
const ALLOWED_SERVICES = new Set(['HtmlService', 'PropertiesService']);
const KNOWN_SERVICES = /\b([A-Z][A-Za-z]*(App|Service))\b/g;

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
    assert.doesNotMatch(src, /<script[^>]+src=/i, `${f}: external script`);
    assert.doesNotMatch(src, /localStorage|sessionStorage/, `${f}: browser storage`);
  }
});

test('unescaped scriptlets are used only for allowlisted includes', () => {
  const unescaped = [...read('app/Index.html').matchAll(/<\?!=\s*([\s\S]*?)\?>/g)].map((x) => x[1].trim());
  for (const u of unescaped) assert.match(u, /^include_\('(Styles|Scripts)'\);?$/);
});

test('reduced-motion is supported', () => {
  assert.match(read('app/Styles.html'), /prefers-reduced-motion:\s*reduce/);
  assert.match(read('app/Scripts.html'), /prefers-reduced-motion: reduce/);
});
