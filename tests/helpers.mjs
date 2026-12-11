import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import vm from 'node:vm';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
export const trackedFiles = () =>
  execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);

export const GS_FILES = ['app/Config.gs', 'app/Code.gs', 'app/Auth.gs', 'app/Setup.gs'];

const toSigned = (buf) => Array.from(buf, (b) => (b > 127 ? b - 256 : b));
const toBuf = (bytes) => Buffer.from(bytes.map((b) => (b + 256) % 256));

/** In-memory fake spreadsheet, enough for Setup.gs. */
function fakeSpreadsheetApp(store) {
  function makeSheet(name) {
    const sh = {
      name, rows: [],
      getLastRow: () => sh.rows.length,
      getRange: (r, c, nr, nc) => ({
        setValues(v) { for (let i = 0; i < nr; i++) sh.rows[r - 1 + i] = v[i].slice(); return this; },
        setFontWeight() { return this; },
      }),
      setFrozenRows() {},
    };
    return sh;
  }
  function makeSs(id, name) {
    const ss = {
      id, name, tz: null, sheets: [makeSheet('Sheet1')],
      getId: () => id,
      setSpreadsheetTimeZone(t) { ss.tz = t; },
      getSheetByName: (n) => ss.sheets.find((s) => s.name === n) || null,
      insertSheet(n) { const s = makeSheet(n); ss.sheets.push(s); return s; },
      getSheets: () => ss.sheets,
      deleteSheet(s) { ss.sheets = ss.sheets.filter((x) => x !== s); },
    };
    store.set(id, ss);
    return ss;
  }
  return {
    create: (name) => makeSs('sheet-' + (store.size + 1), name),
    openById: (id) => store.get(id) || null,
  };
}

/** Load all .gs files into one sandbox with Apps Script stubs. */
export function loadGas({ props = {}, jwks = { keys: [] }, activeUser = 'owner@gmail.com', effectiveUser = 'owner@gmail.com' } = {}) {
  const calls = { title: null, xframe: null, meta: [], files: [], fetches: 0 };
  const output = {
    setTitle(t) { calls.title = t; return output; },
    addMetaTag(n, c) { calls.meta.push([n, c]); return output; },
    setXFrameOptionsMode(m) { calls.xframe = m; return output; },
    getContent() { return '<!-- partial -->'; },
  };
  const template = { evaluate() { return output; } };
  const cache = new Map();
  const propStore = { ...props };
  const sheets = new Map();
  const sandbox = {
    HtmlService: {
      XFrameOptionsMode: { DEFAULT: 'DEFAULT', ALLOWALL: 'ALLOWALL' },
      createTemplateFromFile(f) { calls.files.push(f); return template; },
      createHtmlOutputFromFile(f) { calls.files.push(f); return output; },
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (k in propStore ? propStore[k] : null),
        setProperty: (k, v) => { propStore[k] = v; },
      }),
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (cache.has(k) ? cache.get(k) : null),
        put: (k, v) => { cache.set(k, String(v)); },
        remove: (k) => { cache.delete(k); },
      }),
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    UrlFetchApp: {
      fetch() {
        calls.fetches++;
        return { getResponseCode: () => 200, getContentText: () => JSON.stringify(jwks), getHeaders: () => ({ 'Cache-Control': 'public, max-age=20000' }) };
      },
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' },
      Charset: { UTF_8: 'utf8' },
      base64DecodeWebSafe: (s) => toSigned(Buffer.from(s.replace(/=+$/, ''), 'base64url')),
      computeDigest: (alg, str) => toSigned(createHash(alg).update(str, 'utf8').digest()),
      newBlob: (bytes) => ({ getDataAsString: () => toBuf(bytes).toString('utf8') }),
      getUuid: () => randomUUID(),
    },
    Session: {
      getActiveUser: () => ({ getEmail: () => activeUser }),
      getEffectiveUser: () => ({ getEmail: () => effectiveUser }),
    },
    SpreadsheetApp: fakeSpreadsheetApp(sheets),
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (text) => ({ text, mime: null, setMimeType(m) { this.mime = m; return this; } }),
    },
  };
  vm.createContext(sandbox);
  for (const f of GS_FILES) vm.runInContext(read(f), sandbox, { filename: f });
  return { gas: sandbox, calls, template, cache, props: propStore, sheets };
}
