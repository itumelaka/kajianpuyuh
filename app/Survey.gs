/**
 * eSurvey Puyuh ITU — survey instrument and validation (M04).
 *
 * The instrument comes from PROVISIONAL_FIELDS_ (Setup.gs). Wording, units,
 * required status and the consent notice are PROVISIONAL and must be approved
 * by the research lead before real data collection (COLLECTION_OPEN).
 */

var SECTIONS_ = [
  ['A', 'Profil penternak dan ladang / Farmer and farm profile'],
  ['B', 'Sistem perumahan dan sangkar / Housing and cage system'],
  ['C', 'Pemakanan / Feeding'],
  ['D', 'Prestasi pengeluaran / Production performance'],
  ['E', 'Pemasaran / Marketing'],
  ['F', 'Ciri baka yang diingini / Desired breed traits']
];

/** Malay translation of the PROVISIONAL English labels (translation only, not approved wording). */
var LABELS_MS_ = {
  A01: 'Nama pemilik', A02: 'Nama ladang', A03: 'Alamat ladang', A04: 'Pengkhususan penternakan', A05: 'Baka',
  A06: 'Pengalaman menternak', A07: 'Populasi semasa',
  B01: 'Sistem perumahan', B02: 'Keluasan kawasan perumahan', B03: 'Jenis/reka bentuk sangkar',
  B04: 'Dimensi sangkar mengikut jenis', B05: 'Bilangan burung bagi setiap sangkar',
  C01: 'Jenis/jenama makanan', C02: 'Makanan lain/suplemen', C03: 'Kuantiti makanan harian', C04: 'Kaedah pemberian makanan',
  D01: 'Purata berat hidup', D02: 'Purata berat diproses, jika berkaitan', D03: 'Umur pemasaran', D04: 'Kekangan pengeluaran',
  E01: 'Saiz/berat paling banyak diminta', E02: 'Kaedah jualan dan pembungkusan', E02a: 'Bilangan burung setiap pek, jika berkaitan',
  E02b: 'Berat bersih pek, jika berkaitan', E03: 'Harga jualan dan asasnya', E04: 'Pasaran/saluran', E05: 'Kategori pembeli tetap',
  E06: 'Pengaturan pemprosesan', E07: 'Kekangan pemasaran',
  F01: 'Saiz yang diingini', F02: 'Berat hidup yang diingini', F03: 'Berat karkas yang diingini',
  F04: 'Umur yang diingini untuk mencapai berat sasaran', F05: 'Ciri baka yang diingini', F06: 'Sebab ciri yang diingini',
  F07: 'Penambahbaikan/sokongan industri'
};

var CONSENT_VERSION_ = '0.1-draft';

/** DRAFT notice: purpose, voluntary participation, data use, access, contact. */
var CONSENT_TEXT_ = [
  'DRAF — belum diluluskan oleh pegawai penyelidik.',
  'Tujuan: kajian ini oleh Institut Teknologi Unggas (ITU), Jabatan Perkhidmatan Veterinar, mengumpul maklumat industri puyuh untuk tujuan penyelidikan.',
  'Penyertaan adalah sukarela. Anda boleh tidak menjawab mana-mana soalan atau berhenti pada bila-bila masa.',
  'Maklumat hanya digunakan untuk penyelidikan dan dilaporkan secara agregat. Akses kepada rekod individu terhad kepada pegawai yang diberi kuasa.',
  'Pertanyaan: hubungi pegawai penyelidik ITU melalui saluran rasmi jabatan.'
];

var TEXT_MAX_ = 200;
var PARAGRAPH_MAX_ = 1500;
var NUMBER_MAX_ = 10000000;
var CAGE_ROWS_MAX_ = 10;
var ANSWER_STATUSES_ = ['ANSWERED', 'NA', 'DECLINED', ''];
/** Unit choices where the provisional instrument allows more than one. */
var UNIT_CHOICES_ = { A06: ['tahun', 'bulan'] };

function fieldIndex_() {
  var idx = {};
  PROVISIONAL_FIELDS_.forEach(function (f, i) {
    idx[f[0]] = { id: f[0], section: f[1], label: f[2], type: f[3], unit: f[4], order: i + 1 };
  });
  return idx;
}

/** Signed-in users only. Returns the instrument; no personal data. */
function getSurveyDefinition_(sessionId) {
  requireSession_(sessionId);
  return {
    formVersion: FORM_VERSION_,
    approvalStatus: 'PROVISIONAL - NOT APPROVED',
    collectionOpen: collectionOpen_(),
    consent: { version: CONSENT_VERSION_, text: CONSENT_TEXT_ },
    sections: SECTIONS_.map(function (s) { return { id: s[0], title: s[1] }; }),
    fields: PROVISIONAL_FIELDS_.map(function (f) {
      return { id: f[0], section: f[1], label: (LABELS_MS_[f[0]] || f[2]) + ' / ' + f[2], labelMs: LABELS_MS_[f[0]] || '', labelEn: f[2], type: f[3], unit: f[4], units: UNIT_CHOICES_[f[0]] || null };
    })
  };
}

function apiError_(code, field) {
  var e = new Error(code);
  e.apiCode = code;
  if (field) { e.field = field; }
  return e;
}

/**
 * Validates an answers object against the instrument. Unknown fields, wrong
 * types, oversize text and out-of-range numbers are rejected (never coerced).
 * Returns a normalised copy containing only known fields.
 */
function validateAnswers_(answers) {
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) { throw apiError_('VALIDATION'); }
  var idx = fieldIndex_();
  var out = {};
  Object.keys(answers).forEach(function (id) {
    if (!Object.prototype.hasOwnProperty.call(idx, id)) { throw apiError_('VALIDATION', 'unknown'); }
    var def = idx[id];
    var a = answers[id];
    if (!a || typeof a !== 'object' || Array.isArray(a)) { throw apiError_('VALIDATION', id); }
    var status = a.status === undefined ? '' : a.status;
    if (ANSWER_STATUSES_.indexOf(status) === -1) { throw apiError_('VALIDATION', id); }
    var norm = { status: status };
    if (status !== 'ANSWERED') { out[id] = norm; return; }

    if (def.type === 'repeatable') {
      if (!Array.isArray(a.rows) || a.rows.length > CAGE_ROWS_MAX_) { throw apiError_('VALIDATION', id); }
      norm.rows = a.rows.map(function (r) {
        if (!r || typeof r !== 'object') { throw apiError_('VALIDATION', id); }
        return {
          type: checkText_(r.type, TEXT_MAX_, id, true),
          length: checkNumber_(r.length, id, true),
          width: checkNumber_(r.width, id, true),
          height: checkNumber_(r.height, id, true)
        };
      });
    } else if (def.type === 'number') {
      norm.value = String(checkNumber_(a.value, id, false));
      var choices = UNIT_CHOICES_[id];
      if (choices) {
        if (choices.indexOf(a.unit) === -1) { throw apiError_('VALIDATION', id); }
        norm.unit = a.unit;
      } else {
        norm.unit = def.unit;
      }
    } else {
      norm.value = checkText_(a.value, def.type === 'paragraph' ? PARAGRAPH_MAX_ : TEXT_MAX_, id, false);
    }
    out[id] = norm;
  });
  return out;
}

function checkText_(v, max, id, optional) {
  if (optional && (v === undefined || v === null || v === '')) { return ''; }
  if (typeof v !== 'string') { throw apiError_('VALIDATION', id); }
  var s = v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (!s || s.length > max) { throw apiError_('VALIDATION', id); }
  return s;
}

function checkNumber_(v, id, optional) {
  if (optional && (v === undefined || v === null || v === '')) { return ''; }
  var s = typeof v === 'number' ? String(v) : v;
  if (typeof s !== 'string' || !/^\d{1,8}(\.\d{1,3})?$/.test(s.trim())) { throw apiError_('VALIDATION', id); }
  var n = Number(s.trim());
  if (!isFinite(n) || n < 0 || n > NUMBER_MAX_) { throw apiError_('VALIDATION', id); }
  return n;
}
