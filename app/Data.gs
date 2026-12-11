/**
 * eSurvey Puyuh ITU — private storage layer (M03, M05, M10).
 *
 * All reads and writes go through these private helpers. The browser never
 * touches the spreadsheet. Rows are addressed by header name, never by
 * position, and every cell written from user input is neutralised against
 * spreadsheet formula injection.
 */

var DATA_TZ_ = 'Asia/Kuala_Lumpur';

function db_() {
  var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) { throw new Error('NOT_CONFIGURED'); }
  var ss = SpreadsheetApp.openById(id);
  if (!ss) { throw new Error('NOT_CONFIGURED'); }
  return ss;
}

function sheet_(name) {
  var sh = db_().getSheetByName(name);
  if (!sh) { throw new Error('NOT_CONFIGURED'); }
  return sh;
}

/** Reads a tab into objects keyed by header; _row is the 1-based sheet row. */
function readTable_(name) {
  var sh = sheet_(name);
  var values = sh.getDataRange().getValues();
  var headers = values.length ? values[0].map(String) : [];
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    var o = { _row: i + 1 };
    for (var c = 0; c < headers.length; c++) { o[headers[c]] = values[i][c]; }
    rows.push(o);
  }
  return { sheet: sh, headers: headers, rows: rows };
}

function toRowValues_(headers, obj) {
  return headers.map(function (h) {
    return Object.prototype.hasOwnProperty.call(obj, h) ? safeCell_(obj[h]) : '';
  });
}

function appendObject_(name, obj) {
  var t = readTable_(name);
  t.sheet.appendRow(toRowValues_(t.headers, obj));
}

function updateObject_(table, row, changes) {
  var merged = {};
  table.headers.forEach(function (h) { merged[h] = row[h]; });
  Object.keys(changes).forEach(function (k) { merged[k] = changes[k]; });
  table.sheet.getRange(row._row, 1, 1, table.headers.length).setValues([toRowValues_(table.headers, merged)]);
}

/**
 * Neutralises spreadsheet formula injection (OWASP CSV/formula injection):
 * text starting with = + - @ or a control character is stored as literal
 * text by prefixing an apostrophe, which Sheets does not show or return.
 */
function safeCell_(v) {
  if (v === null || v === undefined) { return ''; }
  if (typeof v === 'number' || typeof v === 'boolean') { return v; }
  if (isDate_(v)) { return v.toISOString(); }
  var s = String(v);
  return /^[=+\-@\t\r\n]/.test(s) ? "'" + s : s;
}

function isoNow_() { return new Date().toISOString(); }

/** Sheets may turn stored ISO text into Date objects; normalise on read. */
function ts_(v) { return isDate_(v) ? v.toISOString() : String(v === undefined || v === null ? '' : v); }

function dateOnly_(v) {
  if (isDate_(v)) { return Utilities.formatDate(v, DATA_TZ_, 'yyyy-MM-dd'); }
  return String(v === undefined || v === null ? '' : v);
}

function newId_(prefix) { return prefix + '-' + Utilities.getUuid(); }

// ------------------------------------------------------------------ M03 users

/**
 * Records the login and enforces identity binding: an elevated role is only
 * granted to the Google account (sub) first recorded for that email. A
 * different account presenting the same email is downgraded to respondent.
 * If storage is not configured, elevated roles are denied (fail closed).
 */
function recordUserLogin_(uid, claims, role) {
  var configured = !!PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!configured) { return 'respondent'; }
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var t = readTable_('USERS');
    var now = isoNow_();
    var mine = t.rows.filter(function (r) { return r.user_id === uid; })[0];
    var sameEmailOther = t.rows.filter(function (r) {
      return String(r.email).toLowerCase() === claims.email && r.google_sub !== claims.sub;
    })[0];
    var effective = role;
    if (role !== 'respondent' && sameEmailOther) {
      effective = 'respondent';
      audit_({ uid: uid, role: 'respondent' }, 'ROLE_BINDING_MISMATCH', uid, 'DENIED');
    }
    if (mine && mine.status === 'DISABLED') { throw new Error('DISABLED'); }
    if (mine) {
      updateObject_(t, mine, { email: claims.email, display_name: claims.name, role: effective, last_login_at: now });
    } else {
      appendObject_('USERS', {
        user_id: uid, google_sub: claims.sub, email: claims.email, display_name: claims.name,
        status: 'ACTIVE', role: effective, created_at: now, last_login_at: now
      });
    }
    audit_({ uid: uid, role: effective }, 'SIGN_IN', uid, 'OK');
    return effective;
  } finally {
    lock.releaseLock();
  }
}

// ------------------------------------------------------------------ M10 audit

/** Appends an audit event. Never records tokens, answers or free text. */
function audit_(actor, action, recordId, result) {
  try {
    appendObject_('AUDIT_LOG', {
      event_id: newId_('E'), timestamp: isoNow_(), actor_user_id: actor ? actor.uid : '',
      actor_role: actor ? actor.role : '', action: action, record_id: recordId || '',
      result: result, correlation_id: Utilities.getUuid()
    });
  } catch (e) {
    // Audit failure must not leak details; callers that require audit check separately.
  }
}

// ------------------------------------------------------------- abuse control

/** Fixed-window rate limit per key. Throws RATE_LIMITED when exceeded. */
function rateLimit_(key, max, windowSec) {
  var cache = CacheService.getScriptCache();
  var bucket = Math.floor(Date.now() / 1000 / windowSec);
  var k = 'rl:' + key + ':' + bucket;
  var n = Number(cache.get(k) || '0') + 1;
  cache.put(k, String(n), windowSec + 5);
  if (n > max) { throw new Error('RATE_LIMITED'); }
}

function collectionOpen_() {
  return PropertiesService.getScriptProperties().getProperty('COLLECTION_OPEN') === 'true';
}

function isDate_(v) { return Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v.getTime()); }
