import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
export const trackedFiles = () =>
  execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);

/** Load the .gs files into a sandbox with minimal Apps Script stubs. */
export function loadGas({ appEnv = null } = {}) {
  const calls = { title: null, xframe: null, meta: [], files: [] };
  const output = {
    setTitle(t) { calls.title = t; return output; },
    addMetaTag(n, c) { calls.meta.push([n, c]); return output; },
    setXFrameOptionsMode(m) { calls.xframe = m; return output; },
    getContent() { return '<!-- partial -->'; },
  };
  const template = { evaluate() { return output; } };
  const sandbox = {
    HtmlService: {
      XFrameOptionsMode: { DEFAULT: 'DEFAULT', ALLOWALL: 'ALLOWALL' },
      createTemplateFromFile(f) { calls.files.push(f); return template; },
      createHtmlOutputFromFile(f) { calls.files.push(f); return output; },
    },
    PropertiesService: {
      getScriptProperties() { return { getProperty: (k) => (k === 'APP_ENV' ? appEnv : null) }; },
    },
  };
  vm.createContext(sandbox);
  for (const f of ['app/Config.gs', 'app/Code.gs']) vm.runInContext(read(f), sandbox, { filename: f });
  return { gas: sandbox, calls, template };
}
