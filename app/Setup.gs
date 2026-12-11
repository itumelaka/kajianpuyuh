/**
 * eSurvey Puyuh ITU — private spreadsheet setup (dev/staging).
 *
 * Run setupSpreadsheet() from the Apps Script editor as the project owner.
 * It creates a private spreadsheet in the owner's Drive (or repairs an
 * existing one), adds any missing tabs and header rows, and stores the
 * spreadsheet ID in Script Properties (SHEET_ID). It never deletes or
 * overwrites existing data. Synthetic/test data only until research approval.
 */

var FORM_VERSION_ = '0.1-provisional';

/** Provisional field inventory from the master handover. NOT approved wording. */
var PROVISIONAL_FIELDS_ = [
  ['A01', 'A', 'Owner name', 'text', ''], ['A02', 'A', 'Farm name', 'text', ''],
  ['A03', 'A', 'Farm address', 'paragraph', ''], ['A04', 'A', 'Farming specialisation', 'text', ''],
  ['A05', 'A', 'Breed', 'text', ''], ['A06', 'A', 'Farming experience', 'number', 'years/months'],
  ['A07', 'A', 'Current population', 'number', 'birds'],
  ['B01', 'B', 'Housing system', 'paragraph', ''], ['B02', 'B', 'Housing area', 'number', 'm2'],
  ['B03', 'B', 'Cage type/design', 'paragraph', ''], ['B04', 'B', 'Cage dimensions by type', 'repeatable', 'cm'],
  ['B05', 'B', 'Birds per cage', 'number', 'birds'],
  ['C01', 'C', 'Feed type/brand', 'text', ''], ['C02', 'C', 'Other feed/supplements', 'paragraph', ''],
  ['C03', 'C', 'Daily feed quantity', 'number', 'g/bird/day'], ['C04', 'C', 'Feeding method', 'paragraph', ''],
  ['D01', 'D', 'Average live weight', 'number', 'g/bird'], ['D02', 'D', 'Average processed weight, if applicable', 'number', 'g/bird'],
  ['D03', 'D', 'Marketing age', 'number', 'days'], ['D04', 'D', 'Production constraints', 'paragraph', ''],
  ['E01', 'E', 'Most requested size/weight', 'number', 'g/bird'], ['E02', 'E', 'Sales and packaging method', 'text', ''],
  ['E02a', 'E', 'Birds per pack, if applicable', 'number', 'birds'], ['E02b', 'E', 'Net pack weight, if applicable', 'number', 'g'],
  ['E03', 'E', 'Sale price and basis', 'number', 'RM/unit'], ['E04', 'E', 'Market/channel', 'paragraph', ''],
  ['E05', 'E', 'Regular buyer category', 'text', ''], ['E06', 'E', 'Processing arrangement', 'paragraph', ''],
  ['E07', 'E', 'Marketing constraints', 'paragraph', ''],
  ['F01', 'F', 'Desired size', 'paragraph', ''], ['F02', 'F', 'Desired live weight', 'number', 'g/bird'],
  ['F03', 'F', 'Desired carcass weight', 'number', 'g/bird'], ['F04', 'F', 'Desired age at target weight', 'number', 'days'],
  ['F05', 'F', 'Desired breed traits', 'paragraph', ''], ['F06', 'F', 'Reasons for desired traits', 'paragraph', ''],
  ['F07', 'F', 'Industry improvements/support', 'paragraph', '']
];

function responseHeaders_() {
  var meta = ['response_id', 'farm_id', 'respondent_name', 'respondent_email', 'submitted_by', 'submitted_by_role',
    'collection_method', 'visit_date', 'created_at', 'updated_at', 'submitted_at', 'status', 'consent_status',
    'consent_version', 'consent_time', 'form_version', 'officer_notes', 'revision', 'idempotency_key'];
  var fields = [];
  PROVISIONAL_FIELDS_.forEach(function (f) {
    if (f[3] === 'repeatable') { return; } // stored in child table
    fields.push(f[0], f[0] + '__status');
    if (f[3] === 'number') { fields.push(f[0] + '__num', f[0] + '__unit'); }
  });
  return meta.concat(fields);
}

function sheetSchema_() {
  return {
    USERS: ['user_id', 'google_sub', 'email', 'display_name', 'status', 'role', 'created_at', 'last_login_at'],
    ADMIN_USERS: ['assignment_id', 'email', 'role', 'status', 'approved_by', 'approved_at', 'notes'],
    FARMS: ['farm_id', 'farm_name', 'owner_name', 'address', 'linked_user_id', 'link_status', 'created_by', 'created_at', 'updated_at'],
    RESPONSES: responseHeaders_(),
    CAGE_DIMENSIONS: ['child_id', 'response_id', 'cage_type', 'length_cm', 'width_cm', 'height_cm', 'raw_text', 'status'],
    FIELD_VISITS: ['visit_id', 'farm_id', 'officer_user_id', 'visit_date', 'response_id', 'notes', 'created_at'],
    DRAFTS: ['draft_id', 'owner_user_id', 'farm_id', 'form_version', 'payload_json', 'revision', 'created_at', 'updated_at', 'expires_at'],
    QUESTIONS: ['form_version', 'field_id', 'section', 'order', 'label_en', 'label_ms', 'type', 'unit', 'required', 'applicability', 'approval_status'],
    SETTINGS: ['key', 'value', 'updated_at'],
    AUDIT_LOG: ['event_id', 'timestamp', 'actor_user_id', 'actor_role', 'action', 'record_id', 'result', 'correlation_id'],
    ANALYTICS: ['metric', 'value', 'valid_n', 'filters', 'form_version', 'updated_at'],
    DATA_DICTIONARY: ['field_id', 'label', 'type', 'unit', 'definition', 'missing_rules', 'sensitivity']
  };
}

/** Owner-only, run from the editor. Idempotent; never deletes data. */
function setupSpreadsheet() {
  var active = Session.getActiveUser().getEmail();
  if (!active || active !== Session.getEffectiveUser().getEmail()) {
    throw new Error('Owner only');
  }
  var props = PropertiesService.getScriptProperties();
  var env = getAppConfig_().env;
  if (env === 'prod') { throw new Error('Production setup requires release approval'); }

  var ss = null;
  var id = props.getProperty('SHEET_ID');
  if (id) { ss = SpreadsheetApp.openById(id); }
  var created = false;
  if (!ss) {
    ss = SpreadsheetApp.create('eSurvey Puyuh ITU — DATA (' + env + ')');
    ss.setSpreadsheetTimeZone('Asia/Kuala_Lumpur');
    props.setProperty('SHEET_ID', ss.getId());
    created = true;
  }

  var schema = sheetSchema_();
  var added = [];
  Object.keys(schema).forEach(function (name) {
    var sh = ss.getSheetByName(name);
    if (!sh) { sh = ss.insertSheet(name); added.push(name); }
    if (sh.getLastRow() === 0) {
      var headers = schema[name];
      sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
  });
  var blank = ss.getSheetByName('Sheet1') || ss.getSheetByName('Helaian1');
  if (blank && blank.getLastRow() === 0 && ss.getSheets().length > 1) { ss.deleteSheet(blank); }

  seedQuestions_(ss.getSheetByName('QUESTIONS'));
  seedSettings_(ss.getSheetByName('SETTINGS'), env);

  return { created: created, tabsAdded: added, env: env };
}

function seedQuestions_(sh) {
  if (sh.getLastRow() > 1) { return; }
  var rows = PROVISIONAL_FIELDS_.map(function (f, i) {
    return [FORM_VERSION_, f[0], f[1], i + 1, f[2], '', f[3], f[4], 'PENDING', 'PENDING', 'PROVISIONAL - NOT APPROVED'];
  });
  sh.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
}

function seedSettings_(sh, env) {
  if (sh.getLastRow() > 1) { return; }
  var now = new Date().toISOString();
  sh.getRange(2, 1, 4, 3).setValues([
    ['environment', env, now],
    ['active_form_version', FORM_VERSION_, now],
    ['data_policy', 'SYNTHETIC TEST DATA ONLY until research approval', now],
    ['schema_version', '1', now]
  ]);
}
