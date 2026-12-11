/**
 * eSurvey Puyuh ITU — drafts, submissions, field visits, dashboard, export
 * (M05–M09). Actor, role and timestamps always come from the server session.
 * Until COLLECTION_OPEN is set by the owner (after research approval), every
 * submission is stored with status TEST.
 */

var DRAFT_TTL_DAYS_ = 30;
var DRAFT_PAYLOAD_MAX_ = 45000; // below the 50,000-character cell limit
var PAGE_SIZE_ = 25;
var ELEVATED_ = ['admin', 'owner'];

// -------------------------------------------------------------------- drafts

/** Creates or updates one of the caller's own drafts (optimistic revision check). */
function saveDraft_(sessionId, req) {
  var user = requireSession_(sessionId);
  rateLimit_('draft:' + user.uid, 60, 600);
  var method = req.method === 'ASSISTED' ? 'ASSISTED' : 'SELF';
  if (method === 'ASSISTED' && ELEVATED_.indexOf(user.role) === -1) { throw apiError_('FORBIDDEN'); }
  var payload = {
    method: method,
    answers: validateAnswers_(req.answers || {}),
    meta: method === 'ASSISTED' ? validateVisitMeta_(req.meta || {}, true) : {}
  };
  var json = JSON.stringify(payload);
  if (json.length > DRAFT_PAYLOAD_MAX_) { throw apiError_('VALIDATION', 'size'); }

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var t = readTable_('DRAFTS');
    var now = isoNow_();
    var expires = new Date(Date.now() + DRAFT_TTL_DAYS_ * 864e5).toISOString();
    if (req.draftId) {
      var d = findOwnDraft_(t, user, req.draftId);
      if (Number(d.revision) !== Number(req.revision)) { throw apiError_('CONFLICT'); }
      var rev = Number(d.revision) + 1;
      updateObject_(t, d, { payload_json: json, revision: rev, updated_at: now, expires_at: expires });
      return { draftId: d.draft_id, revision: rev, savedAt: now };
    }
    var id = newId_('D');
    appendObject_('DRAFTS', {
      draft_id: id, owner_user_id: user.uid, farm_id: '', form_version: FORM_VERSION_,
      payload_json: json, revision: 1, created_at: now, updated_at: now, expires_at: expires
    });
    return { draftId: id, revision: 1, savedAt: now };
  } finally {
    lock.releaseLock();
  }
}

function listOwnDrafts_(sessionId) {
  var user = requireSession_(sessionId);
  var now = isoNow_();
  return readTable_('DRAFTS').rows.filter(function (r) {
    return r.owner_user_id === user.uid && ts_(r.expires_at) > now && r.form_version !== 'DELETED';
  }).map(function (r) {
    var p = JSON.parse(r.payload_json);
    return { draftId: r.draft_id, revision: Number(r.revision), updatedAt: ts_(r.updated_at), method: p.method,
      label: p.method === 'ASSISTED' ? (p.meta.farmName || '') : ((p.answers.A02 && p.answers.A02.value) || '') };
  });
}

function getOwnDraft_(sessionId, draftId) {
  var user = requireSession_(sessionId);
  var d = findOwnDraft_(readTable_('DRAFTS'), user, draftId);
  var p = JSON.parse(d.payload_json);
  return { draftId: d.draft_id, revision: Number(d.revision), method: p.method, answers: p.answers, meta: p.meta };
}

function deleteOwnDraft_(sessionId, draftId) {
  var user = requireSession_(sessionId);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var t = readTable_('DRAFTS');
    var d = findOwnDraft_(t, user, draftId);
    updateObject_(t, d, { payload_json: '{}', form_version: 'DELETED', updated_at: isoNow_() });
    return { deleted: true };
  } finally {
    lock.releaseLock();
  }
}

/** Ownership check: a draft that is not the caller's is reported as NOT_FOUND. */
function findOwnDraft_(t, user, draftId) {
  if (typeof draftId !== 'string' || !/^D-[0-9a-f-]{36}$/.test(draftId)) { throw apiError_('NOT_FOUND'); }
  var d = t.rows.filter(function (r) { return r.draft_id === draftId; })[0];
  if (!d || d.owner_user_id !== user.uid || d.form_version === 'DELETED' || ts_(d.expires_at) <= isoNow_()) {
    throw apiError_('NOT_FOUND');
  }
  return d;
}

// --------------------------------------------------------------- submission

/** Respondent self-submission (any signed-in user). */
function submitResponse_(sessionId, req) {
  var user = requireSession_(sessionId);
  rateLimit_('submit:' + user.uid, 10, 600);
  requireConsent_(req);
  var answers = validateAnswers_(req.answers);
  var key = checkIdemKey_(req.idempotencyKey);
  return withLock_(function () {
    var existing = findByIdem_(user, key);
    if (existing) { return existing; }
    var now = isoNow_();
    var farmId = newId_('F');
    appendObject_('FARMS', {
      farm_id: farmId, farm_name: textOf_(answers.A02), owner_name: textOf_(answers.A01), address: textOf_(answers.A03),
      linked_user_id: user.uid, link_status: 'SELF', created_by: user.uid, created_at: now, updated_at: now
    });
    var res = writeResponse_(user, answers, {
      farm_id: farmId, respondent_name: textOf_(answers.A01) || user.name, respondent_email: user.email,
      collection_method: 'SELF', visit_date: '', consent_version: req.consentVersion
    }, key, now);
    closeDraft_(user, req.draftId);
    return res;
  });
}

/** Officer-assisted submission during a farm visit (admin/owner only). */
function adminSubmitAssisted_(sessionId, req) {
  var user = requireSession_(sessionId, ELEVATED_);
  rateLimit_('submit:' + user.uid, 30, 600);
  requireConsent_(req);
  var answers = validateAnswers_(req.answers);
  var meta = validateVisitMeta_(req.meta, false);
  var key = checkIdemKey_(req.idempotencyKey);
  return withLock_(function () {
    var existing = findByIdem_(user, key);
    if (existing) { return existing; }
    var now = isoNow_();
    var farms = readTable_('FARMS');
    var farmId = meta.farmId;
    if (farmId) {
      if (!farms.rows.some(function (r) { return r.farm_id === farmId; })) { throw apiError_('NOT_FOUND'); }
    } else {
      var dup = farms.rows.filter(function (r) {
        return norm_(r.farm_name) === norm_(meta.farmName) && norm_(r.owner_name) === norm_(meta.ownerName);
      })[0];
      if (dup && !meta.confirmNewFarm) { var e = apiError_('DUPLICATE_FARM'); e.farmId = dup.farm_id; throw e; }
      farmId = newId_('F');
      appendObject_('FARMS', {
        farm_id: farmId, farm_name: meta.farmName, owner_name: meta.ownerName, address: meta.address,
        linked_user_id: '', link_status: 'UNLINKED', created_by: user.uid, created_at: now, updated_at: now
      });
    }
    var res = writeResponse_(user, answers, {
      farm_id: farmId, respondent_name: meta.respondentName, respondent_email: '',
      collection_method: 'ASSISTED', visit_date: meta.visitDate, consent_version: req.consentVersion,
      officer_notes: meta.notes
    }, key, now);
    appendObject_('FIELD_VISITS', {
      visit_id: newId_('V'), farm_id: farmId, officer_user_id: user.uid, visit_date: meta.visitDate,
      response_id: res.responseId, notes: meta.notes, created_at: now
    });
    closeDraft_(user, req.draftId);
    return res;
  });
}

function writeResponse_(user, answers, meta, key, now) {
  var id = newId_('R');
  var status = collectionOpen_() ? 'SUBMITTED' : 'TEST';
  var row = {
    response_id: id, farm_id: meta.farm_id, respondent_name: meta.respondent_name,
    respondent_email: meta.respondent_email, submitted_by: user.uid, submitted_by_role: user.role,
    collection_method: meta.collection_method, visit_date: meta.visit_date, created_at: now, updated_at: now,
    submitted_at: now, status: status, consent_status: 'GIVEN', consent_version: meta.consent_version,
    consent_time: now, form_version: FORM_VERSION_, officer_notes: meta.officer_notes || '', revision: 1,
    idempotency_key: key
  };
  var idx = fieldIndex_();
  Object.keys(answers).forEach(function (fid) {
    var a = answers[fid];
    row[fid + '__status'] = a.status;
    if (idx[fid].type === 'repeatable') { return; }
    if (a.status !== 'ANSWERED') { return; }
    row[fid] = a.value;
    if (idx[fid].type === 'number') { row[fid + '__num'] = Number(a.value); row[fid + '__unit'] = a.unit; }
  });
  appendObject_('RESPONSES', row);
  if (answers.B04 && answers.B04.rows) {
    answers.B04.rows.forEach(function (r) {
      appendObject_('CAGE_DIMENSIONS', {
        child_id: newId_('C'), response_id: id, cage_type: r.type, length_cm: r.length, width_cm: r.width,
        height_cm: r.height, raw_text: '', status: 'ANSWERED'
      });
    });
  }
  audit_(user, 'SUBMIT_' + meta.collection_method, id, status);
  return { responseId: id, status: status, submittedAt: now };
}

function requireConsent_(req) {
  if (req.consent !== true || req.consentVersion !== CONSENT_VERSION_) { throw apiError_('CONSENT_REQUIRED'); }
}

function checkIdemKey_(k) {
  if (typeof k !== 'string' || !/^[0-9a-f-]{36}$/.test(k)) { throw apiError_('VALIDATION', 'idempotencyKey'); }
  return k;
}

function findByIdem_(user, key) {
  var r = readTable_('RESPONSES').rows.filter(function (x) {
    return x.submitted_by === user.uid && x.idempotency_key === key;
  })[0];
  return r ? { responseId: r.response_id, status: r.status, submittedAt: ts_(r.submitted_at), duplicate: true } : null;
}

function closeDraft_(user, draftId) {
  if (!draftId) { return; }
  try {
    var t = readTable_('DRAFTS');
    var d = findOwnDraft_(t, user, draftId);
    updateObject_(t, d, { payload_json: '{}', form_version: 'DELETED', updated_at: isoNow_() });
  } catch (e) { /* draft already gone: submission still succeeded */ }
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function validateVisitMeta_(m, partial) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) { throw apiError_('VALIDATION', 'meta'); }
  var out = {};
  var opt = function (v, max, name) { return partial ? (v ? checkText_(v, max, name, true) : '') : checkText_(v, max, name, false); };
  if (m.farmId) {
    if (typeof m.farmId !== 'string' || !/^F-[0-9a-f-]{36}$/.test(m.farmId)) { throw apiError_('VALIDATION', 'farmId'); }
    out.farmId = m.farmId;
    out.farmName = m.farmName ? checkText_(m.farmName, TEXT_MAX_, 'farmName', true) : '';
  } else {
    out.farmName = opt(m.farmName, TEXT_MAX_, 'farmName');
    out.ownerName = opt(m.ownerName, TEXT_MAX_, 'ownerName');
    out.address = m.address ? checkText_(m.address, PARAGRAPH_MAX_, 'address', true) : '';
  }
  out.respondentName = opt(m.respondentName, TEXT_MAX_, 'respondentName');
  if (m.visitDate || !partial) {
    if (typeof m.visitDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(m.visitDate) || isNaN(Date.parse(m.visitDate))) {
      throw apiError_('VALIDATION', 'visitDate');
    }
    if (Date.parse(m.visitDate) > Date.now() + 864e5) { throw apiError_('VALIDATION', 'visitDate'); }
    out.visitDate = m.visitDate;
  }
  out.notes = m.notes ? checkText_(m.notes, PARAGRAPH_MAX_, 'notes', true) : '';
  out.confirmNewFarm = m.confirmNewFarm === true;
  return out;
}

function textOf_(a) { return a && a.status === 'ANSWERED' && typeof a.value === 'string' ? a.value : ''; }
function norm_(s) { return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim(); }

// ---------------------------------------------------------------- own records

function listOwnResponses_(sessionId) {
  var user = requireSession_(sessionId);
  return readTable_('RESPONSES').rows.filter(function (r) { return r.submitted_by === user.uid; })
    .map(function (r) {
      return { responseId: r.response_id, submittedAt: ts_(r.submitted_at), status: r.status,
        method: r.collection_method, respondentName: String(r.respondent_name) };
    }).reverse();
}

// ------------------------------------------------------- admin (M06, M08, M09)

function adminSearchFarms_(sessionId, q) {
  var user = requireSession_(sessionId, ELEVATED_);
  rateLimit_('search:' + user.uid, 60, 60);
  var term = norm_(typeof q === 'string' ? q.slice(0, 100) : '');
  if (term.length < 2) { return []; }
  return readTable_('FARMS').rows.filter(function (r) {
    return norm_(r.farm_name).indexOf(term) !== -1 || norm_(r.owner_name).indexOf(term) !== -1;
  }).slice(0, 20).map(function (r) {
    return { farmId: r.farm_id, farmName: String(r.farm_name), ownerName: String(r.owner_name) };
  });
}

function adminStats_(sessionId) {
  requireSession_(sessionId, ELEVATED_);
  var rs = readTable_('RESPONSES').rows;
  var count = function (f) { return rs.filter(f).length; };
  var now = isoNow_();
  return {
    responses: rs.length,
    submitted: count(function (r) { return r.status === 'SUBMITTED'; }),
    test: count(function (r) { return r.status === 'TEST'; }),
    self: count(function (r) { return r.collection_method === 'SELF'; }),
    assisted: count(function (r) { return r.collection_method === 'ASSISTED'; }),
    farms: readTable_('FARMS').rows.length,
    visits: readTable_('FIELD_VISITS').rows.length,
    activeDrafts: readTable_('DRAFTS').rows.filter(function (r) { return r.form_version !== 'DELETED' && ts_(r.expires_at) > now; }).length,
    collectionOpen: collectionOpen_()
  };
}

function adminListResponses_(sessionId, page) {
  requireSession_(sessionId, ELEVATED_);
  var p = Math.max(0, Math.min(10000, Math.floor(Number(page) || 0)));
  var farms = {};
  readTable_('FARMS').rows.forEach(function (f) { farms[f.farm_id] = String(f.farm_name); });
  var rs = readTable_('RESPONSES').rows.slice().reverse();
  return {
    page: p, total: rs.length, pageSize: PAGE_SIZE_,
    items: rs.slice(p * PAGE_SIZE_, (p + 1) * PAGE_SIZE_).map(function (r) {
      return { responseId: r.response_id, submittedAt: ts_(r.submitted_at), status: r.status,
        method: r.collection_method, farmName: farms[r.farm_id] || '', respondentName: String(r.respondent_name) };
    })
  };
}

function adminGetResponse_(sessionId, responseId) {
  var user = requireSession_(sessionId, ELEVATED_);
  if (typeof responseId !== 'string' || !/^R-[0-9a-f-]{36}$/.test(responseId)) { throw apiError_('NOT_FOUND'); }
  var r = readTable_('RESPONSES').rows.filter(function (x) { return x.response_id === responseId; })[0];
  if (!r) { throw apiError_('NOT_FOUND'); }
  var answers = {};
  PROVISIONAL_FIELDS_.forEach(function (f) {
    var st = r[f[0] + '__status'];
    if (!st) { return; }
    answers[f[0]] = { status: String(st), value: r[f[0]] === undefined ? '' : String(r[f[0]]), unit: String(r[f[0] + '__unit'] || '') };
  });
  var cages = readTable_('CAGE_DIMENSIONS').rows.filter(function (c) { return c.response_id === responseId && c.status !== 'REPLACED'; })
    .map(function (c) { return { type: String(c.cage_type), length: c.length_cm, width: c.width_cm, height: c.height_cm }; });
  if (cages.length) { answers.B04 = { status: 'ANSWERED', rows: cages }; }
  audit_(user, 'VIEW_RESPONSE', responseId, 'OK');
  return {
    responseId: r.response_id, status: r.status, method: r.collection_method, submittedAt: ts_(r.submitted_at),
    respondentName: String(r.respondent_name), visitDate: dateOnly_(r.visit_date), formVersion: String(r.form_version),
    officerNotes: String(r.officer_notes || ''), revision: Number(r.revision) || 1, answers: answers
  };
}

/** CSV export of responses. Every cell is formula-neutralised and quoted. */
function adminExport_(sessionId, includeTest) {
  var user = requireSession_(sessionId, ELEVATED_);
  rateLimit_('export:' + user.uid, 10, 3600);
  var t = readTable_('RESPONSES');
  var rows = t.rows.filter(function (r) { return includeTest === true || r.status === 'SUBMITTED'; });
  var lines = [t.headers.map(csvCell_).join(',')];
  rows.forEach(function (r) { lines.push(t.headers.map(function (h) { return csvCell_(r[h]); }).join(',')); });
  audit_(user, includeTest === true ? 'EXPORT_ALL' : 'EXPORT_SUBMITTED', '', 'OK:' + rows.length);
  return { filename: 'esurvey-puyuh-' + isoNow_().slice(0, 10) + '.csv', rows: rows.length, csv: lines.join('\r\n') };
}

function csvCell_(v) {
  var s = v === null || v === undefined ? '' : (isDate_(v) ? v.toISOString() : String(v));
  if (/^[=+\-@\t\r]/.test(s)) { s = "'" + s; }
  return '"' + s.replace(/"/g, '""') + '"';
}

/** Owner only: recent audit events (no answers or tokens are ever logged). */
function ownerAudit_(sessionId, page) {
  requireSession_(sessionId, ['owner']);
  var p = Math.max(0, Math.min(10000, Math.floor(Number(page) || 0)));
  var rows = readTable_('AUDIT_LOG').rows.slice().reverse();
  return {
    page: p, total: rows.length, pageSize: 50,
    items: rows.slice(p * 50, (p + 1) * 50).map(function (r) {
      return { time: ts_(r.timestamp), actor: String(r.actor_user_id), role: String(r.actor_role),
        action: String(r.action), record: String(r.record_id), result: String(r.result) };
    })
  };
}

// ----------------------------------------------------------- M09 analytics

/**
 * Aggregate statistics only (no individual identities): counts by method,
 * status and day, numeric summaries per number field and the most frequent
 * values of short text fields. TEST records are excluded unless asked for.
 */
function adminAnalytics_(sessionId, includeTest) {
  var user = requireSession_(sessionId, ELEVATED_);
  rateLimit_('analytics:' + user.uid, 30, 600);
  var rows = readTable_('RESPONSES').rows.filter(function (r) { return includeTest === true || r.status === 'SUBMITTED'; });
  var byDay = {}, byMethod = { SELF: 0, ASSISTED: 0 };
  rows.forEach(function (r) {
    var d = ts_(r.submitted_at);
    var day = d ? Utilities.formatDate(new Date(d), DATA_TZ_, 'yyyy-MM-dd') : '';
    if (day) { byDay[day] = (byDay[day] || 0) + 1; }
    if (byMethod.hasOwnProperty(r.collection_method)) { byMethod[r.collection_method]++; }
  });
  var numeric = [], categorical = [];
  PROVISIONAL_FIELDS_.forEach(function (f) {
    var id = f[0];
    var answered = rows.filter(function (r) { return r[id + '__status'] === 'ANSWERED'; });
    var na = rows.filter(function (r) { return r[id + '__status'] === 'NA'; }).length;
    var declined = rows.filter(function (r) { return r[id + '__status'] === 'DECLINED'; }).length;
    if (f[3] === 'number') {
      var groups = {};
      answered.forEach(function (r) {
        var n = Number(r[id + '__num']);
        if (!isFinite(n)) { return; }
        var u = String(r[id + '__unit'] || f[4]);
        (groups[u] = groups[u] || []).push(n);
      });
      Object.keys(groups).forEach(function (u) {
        numeric.push(summarise_(id, u, groups[u], na, declined));
      });
      if (!Object.keys(groups).length) { numeric.push(summarise_(id, f[4], [], na, declined)); }
    } else if (f[3] === 'text') {
      var counts = {};
      answered.forEach(function (r) {
        var k = norm_(r[id]);
        if (k) { counts[k] = (counts[k] || 0) + 1; }
      });
      var top = Object.keys(counts).map(function (k) { return { value: k, count: counts[k] }; })
        .sort(function (a, b) { return b.count - a.count; }).slice(0, 10);
      categorical.push({ id: id, n: answered.length, na: na, declined: declined, top: top });
    }
  });
  audit_(user, 'ANALYTICS', '', 'OK:' + rows.length);
  return {
    generatedAt: isoNow_(), includeTest: includeTest === true, total: rows.length, byMethod: byMethod,
    byDay: Object.keys(byDay).sort().map(function (d) { return { day: d, count: byDay[d] }; }),
    numeric: numeric, categorical: categorical, formVersion: FORM_VERSION_
  };
}

function summarise_(id, unit, xs, na, declined) {
  var s = xs.slice().sort(function (a, b) { return a - b; });
  var n = s.length;
  var r3 = function (v) { return Math.round(v * 1000) / 1000; };
  if (!n) { return { id: id, unit: unit, n: 0, na: na, declined: declined }; }
  var sum = s.reduce(function (a, b) { return a + b; }, 0);
  var mean = sum / n;
  var med = n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
  var sd = n > 1 ? Math.sqrt(s.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / (n - 1)) : 0;
  return { id: id, unit: unit, n: n, na: na, declined: declined, mean: r3(mean), median: r3(med), sd: r3(sd), min: s[0], max: s[n - 1] };
}

// --------------------------------------------------------- audited corrections

/**
 * Admin correction of a submitted record. The previous answers are kept in
 * the REVISIONS tab; the record's revision must match (no lost updates).
 */
function adminUpdateResponse_(sessionId, req) {
  var user = requireSession_(sessionId, ELEVATED_);
  rateLimit_('update:' + user.uid, 30, 600);
  var answers = validateAnswers_(req.answers);
  if (typeof req.responseId !== 'string' || !/^R-[0-9a-f-]{36}$/.test(req.responseId)) { throw apiError_('NOT_FOUND'); }
  var reason = checkText_(req.reason, TEXT_MAX_, 'reason', false);
  return withLock_(function () {
    var t = readTable_('RESPONSES');
    var row = t.rows.filter(function (r) { return r.response_id === req.responseId; })[0];
    if (!row) { throw apiError_('NOT_FOUND'); }
    if (Number(row.revision) !== Number(req.revision)) { throw apiError_('CONFLICT'); }
    var now = isoNow_();
    var prev = {};
    var changes = { updated_at: now, revision: Number(row.revision) + 1 };
    var idx = fieldIndex_();
    PROVISIONAL_FIELDS_.forEach(function (f) {
      var id = f[0];
      if (idx[id].type === 'repeatable') { return; }
      [id, id + '__status', id + '__num', id + '__unit'].forEach(function (c) {
        if (t.headers.indexOf(c) !== -1) { prev[c] = isDate_(row[c]) ? ts_(row[c]) : row[c]; changes[c] = ''; }
      });
      var a = answers[id];
      if (!a) { return; }
      changes[id + '__status'] = a.status;
      if (a.status !== 'ANSWERED') { return; }
      changes[id] = a.value;
      if (idx[id].type === 'number') { changes[id + '__num'] = Number(a.value); changes[id + '__unit'] = a.unit; }
    });
    updateObject_(t, row, changes);
    if (answers.B04) {
      var cages = readTable_('CAGE_DIMENSIONS');
      cages.rows.filter(function (c) { return c.response_id === row.response_id && c.status !== 'REPLACED'; })
        .forEach(function (c) { updateObject_(cages, c, { status: 'REPLACED' }); });
      (answers.B04.rows || []).forEach(function (r) {
        appendObject_('CAGE_DIMENSIONS', { child_id: newId_('C'), response_id: row.response_id, cage_type: r.type,
          length_cm: r.length, width_cm: r.width, height_cm: r.height, raw_text: '', status: 'ANSWERED' });
      });
    }
    revisionsSheet_().appendRow([newId_('H'), row.response_id, Number(row.revision), now, user.uid, safeCell_(reason), safeCell_(JSON.stringify(prev))]);
    audit_(user, 'CORRECT_RESPONSE', row.response_id, 'OK:rev' + changes.revision);
    return { responseId: row.response_id, revision: changes.revision, updatedAt: now };
  });
}

function revisionsSheet_() {
  var ss = db_();
  var sh = ss.getSheetByName('REVISIONS');
  if (!sh) {
    sh = ss.insertSheet('REVISIONS');
    sh.getRange(1, 1, 1, 7).setValues([['revision_id', 'response_id', 'previous_revision', 'changed_at', 'changed_by', 'reason', 'previous_values_json']]);
    sh.setFrozenRows(1);
  }
  return sh;
}
