(function () {
  'use strict';

  var cfg = window.ESURVEY_CONFIG || {};
  // Session ID is kept in memory only: never in browser storage, cookies or URLs.
  var sessionId = null;
  var me = null;
  var survey = null;

  var ERRORS = {
    UNAUTHENTICATED: 'Sesi tamat. Sila log masuk semula.',
    FORBIDDEN: 'Anda tidak mempunyai akses untuk tindakan ini.',
    VALIDATION: 'Sila semak jawapan anda.',
    CONFLICT: 'Draf ini telah dikemas kini di tempat lain. Sila buka semula draf.',
    RATE_LIMITED: 'Terlalu banyak cubaan. Sila tunggu sebentar.',
    NOT_FOUND: 'Rekod tidak dijumpai.',
    CONSENT_REQUIRED: 'Persetujuan diperlukan sebelum menghantar.',
    DUPLICATE_FARM: 'Ladang dengan nama dan pemilik yang sama sudah wujud.',
    NOT_CONFIGURED: 'Sistem belum dikonfigurasi sepenuhnya.'
  };

  function byId(id) { return document.getElementById(id); }

  /** Safe element builder: text only, never HTML. */
  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) { return; }
      if (k === 'text') { n.textContent = v; } else if (k === 'onclick') { n.addEventListener('click', v); } else if (k === 'oninput') { n.addEventListener('input', v); } else if (k === 'onchange') { n.addEventListener('change', v); } else { n.setAttribute(k, v === true ? '' : String(v)); }
    });
    (children || []).forEach(function (c) { if (c) { n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); } });
    return n;
  }

  function uuid() {
    if (window.crypto && crypto.randomUUID) { return crypto.randomUUID(); }
    var b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = Array.prototype.map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }

  function rawApi(action, params) {
    var body = { action: action };
    Object.keys(params || {}).forEach(function (k) { body[k] = params[k]; });
    return fetch(cfg.apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // simple request, no preflight
      body: JSON.stringify(body),
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'follow'
    }).then(function (r) {
      if (!r.ok) { throw new Error('HTTP'); }
      return r.json();
    });
  }

  /** Authenticated call with loading state; resolves data or rejects {code}. */
  function call(action, params, busyText) {
    var p = params || {};
    p.sessionId = sessionId;
    busy(busyText || 'Memproses…');
    return rawApi(action, p).then(function (res) {
      busy(null);
      if (res && res.ok) { return res.data; }
      var code = (res && res.code) || 'SERVER_ERROR';
      if (code === 'UNAUTHENTICATED') { showSignedOut(ERRORS.UNAUTHENTICATED); }
      throw res || { code: code };
    }, function () {
      busy(null);
      throw { code: 'NETWORK' };
    });
  }

  function errText(e) {
    if (!e) { return 'Ralat tidak dijangka.'; }
    if (e.code === 'NETWORK') { return 'Sambungan gagal. Sila cuba lagi.'; }
    var t = ERRORS[e.code] || 'Ralat pelayan. Sila cuba lagi.';
    if (e.code === 'VALIDATION' && e.field && survey) {
      var f = survey.fields.filter(function (x) { return x.id === e.field; })[0];
      if (f) { t += ' (' + f.id + ': ' + f.label + ')'; }
    }
    return t;
  }

  function busy(text) {
    byId('appLoader').hidden = !text;
    byId('appStatus').textContent = text || '';
  }

  function say(text, isError) {
    byId('appStatus').textContent = text || '';
    byId('appStatus').parentNode.setAttribute('data-state', isError ? 'error' : 'ok');
  }

  function setView(title, nodes) {
    byId('appTitle').textContent = title;
    var v = byId('view');
    v.textContent = '';
    nodes.forEach(function (n) { if (n) { v.appendChild(n); } });
    byId('appTitle').focus && byId('appTitle').setAttribute('tabindex', '-1');
    byId('app').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function roll(node, target) {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { node.textContent = String(target); return; }
    var start = null;
    function step(ts) {
      if (start === null) { start = ts; }
      var t = Math.min((ts - start) / 700, 1);
      node.textContent = String(Math.round((1 - Math.pow(1 - t, 3)) * target));
      if (t < 1) { window.requestAnimationFrame(step); }
    }
    window.requestAnimationFrame(step);
  }

  function isAdmin() { return me && (me.role === 'admin' || me.role === 'owner'); }

  // ------------------------------------------------------------------- auth

  function setAuth(state, text) {
    byId('authText').textContent = text;
    byId('authText').parentNode.setAttribute('data-state', state);
    byId('authLoader').hidden = state !== 'loading';
  }

  function showUser(user) {
    me = user;
    byId('gsiButton').hidden = true;
    byId('userBox').hidden = false;
    byId('userName').textContent = user.name || 'Pengguna';
    byId('userEmail').textContent = user.email;
    var roleLabel = { owner: 'Pemilik', admin: 'Pentadbir', respondent: 'Responden' };
    byId('userRole').textContent = roleLabel[user.role] || 'Responden';
    setAuth('ok', 'Anda telah log masuk.');
    byId('app').hidden = false;
    call('survey', {}, 'Memuatkan borang…').then(function (s) {
      survey = s;
      byId('testBanner').hidden = !!s.collectionOpen;
      showHome();
    }).catch(function (e) { say(errText(e), true); });
  }

  function showSignedOut(message) {
    sessionId = null;
    me = null;
    survey = null;
    byId('app').hidden = true;
    byId('view').textContent = '';
    byId('userBox').hidden = true;
    byId('gsiButton').hidden = false;
    setAuth('idle', message || 'Sila log masuk dengan akaun Google.');
    prepareGoogleButton();
  }

  function onCredential(response) {
    setAuth('loading', 'Mengesahkan akaun…');
    rawApi('signIn', { idToken: response && response.credential })
      .then(function (res) {
        if (res && res.ok && res.data && res.data.sessionId) {
          sessionId = res.data.sessionId;
          showUser(res.data.user);
        } else {
          showSignedOut('Log masuk gagal. Sila cuba lagi.');
        }
      })
      .catch(function () { showSignedOut('Log masuk gagal. Sila cuba lagi.'); });
  }

  /** Each attempt uses a fresh one-time nonce issued by the server. */
  function prepareGoogleButton() {
    rawApi('nonce')
      .then(function (res) {
        if (!res || !res.ok) { throw new Error('nonce'); }
        google.accounts.id.initialize({
          client_id: cfg.clientId,
          nonce: res.data.nonce,
          callback: onCredential,
          auto_select: false,
          cancel_on_tap_outside: true,
          ux_mode: 'popup'
        });
        var box = byId('gsiButton');
        box.textContent = '';
        google.accounts.id.renderButton(box, { theme: 'filled_blue', size: 'large', text: 'signin_with', shape: 'pill', locale: 'ms' });
      })
      .catch(function () { setAuth('error', 'Log masuk tidak tersedia buat masa ini. Sila cuba sebentar lagi.'); });
  }

  function signOutNow() {
    var id = sessionId;
    sessionId = null;
    if (window.google && google.accounts && google.accounts.id) { google.accounts.id.disableAutoSelect(); }
    setAuth('loading', 'Log keluar…');
    rawApi('signOut', { sessionId: id })
      .then(function () { showSignedOut('Anda telah log keluar.'); })
      .catch(function () { showSignedOut('Anda telah log keluar.'); });
  }

  // ------------------------------------------------------------------- home

  function showHome() {
    say('');
    var items = [
      el('button', { type: 'button', class: 'btn', text: 'Isi borang baharu', onclick: function () { startForm('SELF'); } }),
      el('button', { type: 'button', class: 'btn btn-secondary', text: 'Draf saya', onclick: showDrafts }),
      el('button', { type: 'button', class: 'btn btn-secondary', text: 'Rekod saya', onclick: showMine })
    ];
    if (isAdmin()) {
      items.push(el('button', { type: 'button', class: 'btn', text: 'Lawatan ladang (dibantu pegawai)', onclick: function () { startForm('ASSISTED'); } }));
      items.push(el('button', { type: 'button', class: 'btn btn-secondary', text: 'Papan pemuka', onclick: showDashboard }));
    }
    if (me.role === 'owner') {
      items.push(el('button', { type: 'button', class: 'btn btn-ghost', text: 'Log audit', onclick: function () { showAudit(0); } }));
    }
    setView('Menu', [
      el('p', { text: 'Pilih tindakan. Borang mengandungi ' + survey.sections.length + ' bahagian (A–F) dan ' + survey.fields.length + ' soalan.' }),
      el('div', { class: 'menu' }, items)
    ]);
  }

  function backBtn() { return el('button', { type: 'button', class: 'btn btn-ghost', text: '← Menu', onclick: showHome }); }

  // ------------------------------------------------------------------- form

  var form = null; // { method, answers, meta, draftId, revision, step, idem }

  function startForm(method, draft) {
    form = {
      method: method,
      answers: draft ? draft.answers || {} : {},
      meta: draft ? draft.meta || {} : {},
      draftId: draft ? draft.draftId : null,
      revision: draft ? draft.revision : null,
      step: 0,
      idem: uuid(),
      consent: false,
      responseId: draft && draft.responseId,
      reason: ''
    };
    renderStep();
  }

  function steps() {
    var s = form.method === 'EDIT' ? [] : ['consent'];
    if (form.method === 'ASSISTED') { s.push('visit'); }
    survey.sections.forEach(function (x) { s.push('sec:' + x.id); });
    s.push('review');
    return s;
  }

  function progressBar() {
    var answered = Object.keys(form.answers).filter(function (k) { return form.answers[k].status; }).length;
    var pct = Math.round(answered / survey.fields.length * 100);
    return el('div', {}, [
      el('div', { class: 'progress', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': pct, 'aria-label': 'Kemajuan jawapan' }, [el('span', { style: null })]),
      el('p', { class: 'meta', text: answered + ' / ' + survey.fields.length + ' soalan dijawab (' + pct + '%)' })
    ]);
  }

  function setProgressWidth(root) {
    var bar = root.querySelector('.progress span');
    var pct = root.querySelector('.progress').getAttribute('aria-valuenow');
    if (bar) { bar.style.width = pct + '%'; }
  }

  function navButtons(canNext) {
    var all = steps();
    return el('div', { class: 'row' }, [
      form.step > 0 ? el('button', { type: 'button', class: 'btn btn-ghost', text: '← Kembali', onclick: function () { go(-1); } }) : null,
      form.step < all.length - 1 && canNext !== false ? el('button', { type: 'button', class: 'btn', text: 'Seterusnya →', onclick: function () { go(1); } }) : null,
      all[form.step] !== 'consent' && form.method !== 'EDIT' ? el('button', { type: 'button', class: 'btn btn-secondary', text: 'Simpan draf', onclick: function () { saveDraft(true); } }) : null,
      el('button', { type: 'button', class: 'btn btn-ghost', text: 'Keluar', onclick: showHome })
    ]);
  }

  function go(delta) {
    var cur = steps()[form.step];
    if (cur === 'visit' && delta > 0) {
      var m = form.meta;
      if (!m.farmId && (!m.farmName || !m.ownerName)) { say('Pilih ladang sedia ada atau isi nama ladang dan pemilik.', true); return; }
      if (!m.respondentName || !m.visitDate) { say('Isi nama responden dan tarikh lawatan.', true); return; }
    }
    form.step = Math.max(0, Math.min(steps().length - 1, form.step + delta));
    if (cur.indexOf('sec:') === 0 && delta > 0 && form.method !== 'EDIT') { saveDraft(false); }
    renderStep();
  }

  function renderStep() {
    say('');
    var s = steps()[form.step];
    var label = form.method === 'ASSISTED' ? 'Lawatan ladang' : form.method === 'EDIT' ? 'Pembetulan rekod' : 'Borang kajian';
    if (s === 'consent') { return renderConsent(label); }
    if (s === 'visit') { return renderVisit(label); }
    if (s === 'review') { return renderReview(label); }
    var secId = s.slice(4);
    var sec = survey.sections.filter(function (x) { return x.id === secId; })[0];
    var nodes = [progressBar(), el('h3', { text: 'Bahagian ' + sec.id + ': ' + sec.title })];
    survey.fields.filter(function (f) { return f.section === secId; }).forEach(function (f) { nodes.push(fieldNode(f)); });
    nodes.push(navButtons());
    setView(label + ' · ' + (form.step + 1) + '/' + steps().length, nodes);
    setProgressWidth(byId('view'));
  }

  function renderConsent(label) {
    var box = el('input', { type: 'checkbox', id: 'consentBox' });
    box.checked = form.consent;
    box.addEventListener('change', function () { form.consent = box.checked; });
    var who = form.method === 'ASSISTED' ? 'Responden telah dimaklumkan dan bersetuju untuk menyertai kajian ini.' : 'Saya telah membaca notis di atas dan bersetuju untuk menyertai kajian ini.';
    setView(label + ' · Notis dan persetujuan', [
      el('div', { class: 'consent' }, survey.consent.text.map(function (t) { return el('p', { text: t }); })),
      el('div', { class: 'field' }, [el('label', { for: 'consentBox' }, [box, ' ' + who])]),
      el('div', { class: 'row' }, [
        el('button', { type: 'button', class: 'btn', text: 'Mula →', onclick: function () {
          if (!form.consent) { say('Sila tandakan persetujuan untuk meneruskan.', true); return; }
          go(1);
        } }),
        el('button', { type: 'button', class: 'btn btn-ghost', text: 'Batal', onclick: showHome })
      ])
    ]);
  }

  function textInput(id, value, onChange, type, attrs) {
    var a = { type: type || 'text', id: id, autocomplete: 'off' };
    Object.keys(attrs || {}).forEach(function (k) { a[k] = attrs[k]; });
    var i = el('input', a);
    i.value = value || '';
    i.addEventListener('input', function () { onChange(i.value); });
    return i;
  }

  function renderVisit(label) {
    var m = form.meta;
    var results = el('ul', { class: 'list' });
    var chosen = el('p', { class: 'meta', text: m.farmId ? 'Ladang dipilih: ' + (m.farmName || m.farmId) : 'Tiada ladang sedia ada dipilih (ladang baharu akan didaftarkan).' });
    var search = textInput('farmSearch', '', function () {}, 'search', { placeholder: 'Cari nama ladang atau pemilik (min. 2 huruf)' });
    var searchBtn = el('button', { type: 'button', class: 'btn btn-secondary', text: 'Cari', onclick: function () {
      call('adminSearchFarms', { q: search.value }, 'Mencari…').then(function (list) {
        results.textContent = '';
        if (!list.length) { results.appendChild(el('li', { text: 'Tiada padanan.' })); }
        list.forEach(function (f) {
          results.appendChild(el('li', {}, [
            el('span', { text: f.farmName + ' — ' + f.ownerName }),
            el('button', { type: 'button', class: 'btn btn-ghost', text: 'Pilih', onclick: function () {
              m.farmId = f.farmId; m.farmName = f.farmName; delete m.ownerName; delete m.address; renderStep();
            } })
          ]));
        });
      }).catch(function (e) { say(errText(e), true); });
    } });
    var newFarm = m.farmId ? el('div', {}, [el('button', { type: 'button', class: 'btn btn-ghost', text: 'Daftar ladang baharu sebaliknya', onclick: function () { delete m.farmId; m.farmName = ''; renderStep(); } })]) :
      el('div', {}, [
        el('div', { class: 'field' }, [el('label', { for: 'farmName', text: 'Nama ladang (baharu)' }), textInput('farmName', m.farmName, function (v) { m.farmName = v; }, 'text', { maxlength: 200 })]),
        el('div', { class: 'field' }, [el('label', { for: 'ownerName', text: 'Nama pemilik ladang' }), textInput('ownerName', m.ownerName, function (v) { m.ownerName = v; }, 'text', { maxlength: 200 })]),
        el('div', { class: 'field' }, [el('label', { for: 'farmAddr', text: 'Alamat ladang' }), textInput('farmAddr', m.address, function (v) { m.address = v; }, 'text', { maxlength: 1500 })])
      ]);
    if (!m.visitDate) { m.visitDate = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10); }
    setView(label + ' · Maklumat lawatan', [
      el('div', { class: 'field' }, [el('label', { for: 'farmSearch', text: 'Cari ladang sedia ada' }), el('div', { class: 'row' }, [search, searchBtn]), results, chosen]),
      newFarm,
      el('div', { class: 'field' }, [el('label', { for: 'respName', text: 'Nama responden (orang yang ditemu bual)' }), textInput('respName', m.respondentName, function (v) { m.respondentName = v; }, 'text', { maxlength: 200 })]),
      el('div', { class: 'field' }, [el('label', { for: 'visitDate', text: 'Tarikh lawatan' }), textInput('visitDate', m.visitDate, function (v) { m.visitDate = v; }, 'date')]),
      el('div', { class: 'field' }, [el('label', { for: 'visitNotes', text: 'Catatan pegawai (pilihan)' }), textInput('visitNotes', m.notes, function (v) { m.notes = v; }, 'text', { maxlength: 1500 })]),
      navButtons()
    ]);
  }

  function fieldNode(f) {
    var a = form.answers[f.id] || { status: '' };
    var wrap = el('div', { class: 'field' });
    var inputId = 'q_' + f.id;
    wrap.appendChild(el('label', { for: inputId }, [f.id + '. ' + (f.labelMs || f.label) + ' ', f.unit && !f.units ? el('span', { class: 'unit', text: '(' + f.unit + ')' }) : null,
      f.labelEn ? el('span', { class: 'label-en', text: f.labelEn }) : null]));

    function setAnswer(patch) {
      var cur = form.answers[f.id] || { status: '' };
      Object.keys(patch).forEach(function (k) { cur[k] = patch[k]; });
      form.answers[f.id] = cur;
    }

    if (f.type === 'repeatable') {
      var rowsBox = el('div', {});
      var rows = (a.rows || []).slice();
      var redraw = function () {
        rowsBox.textContent = '';
        rows.forEach(function (r, i) {
          var mk = function (key, ph, type) {
            var inp = el('input', { type: type, placeholder: ph, 'aria-label': ph + ' ' + (i + 1), min: type === 'number' ? 0 : null, step: 'any' });
            inp.value = r[key] || '';
            inp.addEventListener('input', function () { r[key] = inp.value; setAnswer({ status: 'ANSWERED', rows: rows }); });
            return inp;
          };
          rowsBox.appendChild(el('div', { class: 'cage-row' }, [mk('type', 'Jenis sangkar', 'text'), mk('length', 'Panjang cm', 'number'), mk('width', 'Lebar cm', 'number'), mk('height', 'Tinggi cm', 'number'),
            el('button', { type: 'button', class: 'btn btn-ghost', text: 'Buang', onclick: function () { rows.splice(i, 1); setAnswer({ status: rows.length ? 'ANSWERED' : '', rows: rows }); redraw(); } })]));
        });
        if (rows.length < 10) {
          rowsBox.appendChild(el('button', { type: 'button', class: 'btn btn-secondary', text: '+ Tambah jenis sangkar', onclick: function () { rows.push({ type: '', length: '', width: '', height: '' }); setAnswer({ status: 'ANSWERED', rows: rows }); redraw(); } }));
        }
      };
      redraw();
      wrap.appendChild(rowsBox);
    } else {
      var input;
      if (f.type === 'paragraph') {
        input = el('textarea', { id: inputId, maxlength: 1500, rows: 3 });
      } else if (f.type === 'number') {
        input = el('input', { id: inputId, type: 'text', inputmode: 'decimal', pattern: '[0-9]+([.][0-9]+)?', maxlength: 12 });
      } else {
        input = el('input', { id: inputId, type: 'text', maxlength: 200 });
      }
      input.value = a.value || '';
      input.addEventListener('input', function () {
        var v = input.value;
        setAnswer(v.trim() ? { status: 'ANSWERED', value: v } : { status: '', value: '' });
        syncRadios();
      });
      wrap.appendChild(input);
      if (f.units) {
        var sel = el('select', { 'aria-label': 'Unit untuk ' + f.id }, f.units.map(function (u) { return el('option', { value: u, text: u }); }));
        sel.value = a.unit || f.units[0];
        setAnswerUnit();
        sel.addEventListener('change', setAnswerUnit);
        wrap.appendChild(sel);
      }
    }
    function setAnswerUnit() { if (sel) { var c = form.answers[f.id] || { status: '' }; c.unit = sel.value; form.answers[f.id] = c; } }

    var radios = [];
    var choices = el('div', { class: 'choices', role: 'group', 'aria-label': 'Status jawapan ' + f.id }, [['NA', 'Tidak berkaitan'], ['DECLINED', 'Tidak mahu jawab']].map(function (c) {
      var r = el('input', { type: 'checkbox', value: c[0] });
      r.checked = a.status === c[0];
      r.addEventListener('change', function () {
        radios.forEach(function (o) { if (o !== r) { o.checked = false; } });
        if (r.checked) { form.answers[f.id] = { status: c[0] }; if (input) { input.value = ''; } } else { form.answers[f.id] = { status: '' }; }
      });
      radios.push(r);
      return el('label', {}, [r, c[1]]);
    }));
    function syncRadios() { radios.forEach(function (o) { o.checked = false; }); }
    wrap.appendChild(choices);
    return wrap;
  }

  /** Sends only well-formed answers; blank answers are left out. */
  function cleanAnswers() {
    var out = {};
    Object.keys(form.answers).forEach(function (id) {
      var a = form.answers[id];
      if (!a || !a.status) { return; }
      if (a.status !== 'ANSWERED') { out[id] = { status: a.status }; return; }
      if (a.rows) {
        var rows = a.rows.filter(function (r) { return (r.type || '').trim() || r.length || r.width || r.height; })
          .map(function (r) { return { type: (r.type || '').trim(), length: String(r.length || ''), width: String(r.width || ''), height: String(r.height || '') }; });
        if (rows.length) { out[id] = { status: 'ANSWERED', rows: rows }; }
        return;
      }
      var v = String(a.value || '').trim();
      if (!v) { return; }
      out[id] = a.unit ? { status: 'ANSWERED', value: v, unit: a.unit } : { status: 'ANSWERED', value: v };
    });
    return out;
  }

  function cleanMeta() {
    var m = form.meta, out = {};
    ['farmId', 'farmName', 'ownerName', 'address', 'respondentName', 'visitDate', 'notes'].forEach(function (k) {
      if (m[k] && String(m[k]).trim()) { out[k] = String(m[k]).trim(); }
    });
    if (m.confirmNewFarm) { out.confirmNewFarm = true; }
    return out;
  }

  function saveDraft(explicit) {
    var p = { method: form.method, answers: cleanAnswers(), meta: form.method === 'ASSISTED' ? cleanMeta() : {} };
    if (form.draftId) { p.draftId = form.draftId; p.revision = form.revision; }
    return call('saveDraft', p, 'Menyimpan draf…').then(function (d) {
      form.draftId = d.draftId;
      form.revision = d.revision;
      say(explicit ? 'Draf disimpan.' : 'Draf disimpan secara automatik.');
    }).catch(function (e) { say(errText(e), true); });
  }

  function renderReview(label) {
    var ans = cleanAnswers();
    var dl = el('dl', { class: 'review' });
    if (form.method === 'ASSISTED') {
      dl.appendChild(el('dt', { text: 'Ladang' }));
      dl.appendChild(el('dd', { text: form.meta.farmName || '-' }));
      dl.appendChild(el('dt', { text: 'Responden / tarikh lawatan' }));
      dl.appendChild(el('dd', { text: (form.meta.respondentName || '-') + ' · ' + (form.meta.visitDate || '-') }));
    }
    survey.fields.forEach(function (f) {
      var a = ans[f.id];
      var txt = !a ? '—' : a.status === 'NA' ? 'Tidak berkaitan' : a.status === 'DECLINED' ? 'Tidak mahu jawab' :
        a.rows ? a.rows.map(function (r) { return r.type + ' ' + r.length + '×' + r.width + '×' + r.height + ' cm'; }).join('; ') :
        a.value + (a.unit ? ' ' + a.unit : (f.unit ? ' ' + f.unit : ''));
      dl.appendChild(el('dt', { text: f.id + '. ' + f.label }));
      dl.appendChild(el('dd', { text: txt }));
    });
    var submitBtn = el('button', { type: 'button', class: 'btn', text: form.method === 'EDIT' ? 'Simpan pembetulan' : 'Hantar', onclick: function () { submit(submitBtn); } });
    var reasonBox = form.method === 'EDIT' ? el('div', { class: 'field' }, [el('label', { for: 'reason', text: 'Sebab pembetulan (wajib)' }),
      textInput('reason', form.reason, function (v) { form.reason = v; }, 'text', { maxlength: 200 })]) : null;
    setView(label + ' · Semakan', [progressBar(), el('p', { text: 'Semak jawapan sebelum menghantar.' }), dl, reasonBox,
      el('div', { class: 'row' }, [el('button', { type: 'button', class: 'btn btn-ghost', text: '← Kembali', onclick: function () { go(-1); } }), submitBtn,
        el('button', { type: 'button', class: 'btn btn-secondary', text: 'Simpan draf', onclick: function () { saveDraft(true); } })])]);
    setProgressWidth(byId('view'));
  }

  function submit(btn) {
    btn.disabled = true;
    var params = { answers: cleanAnswers(), consent: form.consent === true, consentVersion: survey.consent.version, idempotencyKey: form.idem };
    if (form.draftId) { params.draftId = form.draftId; }
    var action = 'submit';
    if (form.method === 'ASSISTED') { action = 'adminSubmitAssisted'; params.meta = cleanMeta(); }
    if (form.method === 'EDIT') {
      action = 'adminUpdate';
      params = { answers: cleanAnswers(), responseId: form.responseId, revision: form.revision, reason: (form.reason || '').trim() };
      if (!params.reason) { btn.disabled = false; say('Sila isi sebab pembetulan.', true); return; }
    }
    call(action, params, 'Menghantar…').then(function (r) {
      if (form.method === 'EDIT') { var rid = form.responseId; form = null; say('Pembetulan disimpan.'); viewRecord(rid); return; }
      form = null;
      setView('Berjaya dihantar', [
        el('p', { text: 'Terima kasih. Rekod telah disimpan.' }),
        el('p', {}, ['ID rujukan: ', el('strong', { text: r.responseId })]),
        r.status === 'TEST' ? el('p', { class: 'test-banner', text: 'Rekod ini ditanda UJIAN kerana pengumpulan data ditutup sementara.' }) : null,
        backBtn()
      ]);
    }).catch(function (e) {
      btn.disabled = false;
      if (e.code === 'DUPLICATE_FARM') {
        say(errText(e), true);
        var steps0 = steps();
        form.step = steps0.indexOf('visit');
        renderStep();
        byId('view').insertBefore(el('div', { class: 'test-banner' }, [
          el('p', { text: 'Ladang dengan nama dan pemilik ini sudah wujud. Gunakan "Cari" untuk memilihnya, atau sahkan ini ladang berbeza.' }),
          el('button', { type: 'button', class: 'btn btn-ghost', text: 'Ini ladang berbeza, teruskan', onclick: function () { form.meta.confirmNewFarm = true; form.step = steps().length - 1; renderStep(); } })
        ]), byId('view').firstChild);
        return;
      }
      say(errText(e), true);
    });
  }

  // ----------------------------------------------------------- drafts, mine

  function showDrafts() {
    call('listDrafts', {}, 'Memuatkan draf…').then(function (list) {
      var ul = el('ul', { class: 'list' });
      if (!list.length) { ul.appendChild(el('li', { text: 'Tiada draf.' })); }
      list.forEach(function (d) {
        ul.appendChild(el('li', {}, [
          el('span', {}, [el('strong', { text: d.label || '(tanpa nama)' }), ' ', el('span', { class: 'tag ' + (d.method === 'ASSISTED' ? 'tag-blue' : ''), text: d.method === 'ASSISTED' ? 'Dibantu' : 'Sendiri' }),
            el('br'), el('span', { class: 'meta', text: 'Dikemas kini ' + fmt(d.updatedAt) })]),
          el('span', { class: 'row' }, [
            el('button', { type: 'button', class: 'btn btn-secondary', text: 'Sambung', onclick: function () {
              call('getDraft', { draftId: d.draftId }, 'Membuka draf…').then(function (full) {
                if (full.method === 'ASSISTED' && !isAdmin()) { return; }
                startForm(full.method, full);
              }).catch(function (e) { say(errText(e), true); });
            } }),
            el('button', { type: 'button', class: 'btn btn-ghost', text: 'Padam', onclick: function () {
              call('deleteDraft', { draftId: d.draftId }, 'Memadam…').then(showDrafts).catch(function (e) { say(errText(e), true); });
            } })
          ])
        ]));
      });
      setView('Draf saya', [ul, backBtn()]);
    }).catch(function (e) { say(errText(e), true); });
  }

  function showMine() {
    call('myResponses', {}, 'Memuatkan rekod…').then(function (list) {
      var ul = el('ul', { class: 'list' });
      if (!list.length) { ul.appendChild(el('li', { text: 'Tiada rekod lagi.' })); }
      list.forEach(function (r) {
        ul.appendChild(el('li', {}, [
          el('span', {}, [el('strong', { text: r.respondentName || '-' }), el('br'), el('span', { class: 'meta', text: fmt(r.submittedAt) + ' · ' + r.responseId })]),
          statusTag(r.status, r.method)
        ]));
      });
      setView('Rekod saya', [ul, backBtn()]);
    }).catch(function (e) { say(errText(e), true); });
  }

  function statusTag(status, method) {
    return el('span', {}, [
      el('span', { class: 'tag ' + (method === 'ASSISTED' ? 'tag-blue' : ''), text: method === 'ASSISTED' ? 'Dibantu' : 'Sendiri' }), ' ',
      el('span', { class: 'tag ' + (status === 'TEST' ? '' : 'tag-red'), text: status === 'TEST' ? 'UJIAN' : 'Dihantar' })
    ]);
  }

  function fmt(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) { return String(iso || ''); }
    try { return d.toLocaleString('ms-MY', { timeZone: 'Asia/Kuala_Lumpur', dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return d.toISOString(); }
  }

  // ------------------------------------------------------- admin dashboard

  function showDashboard() {
    call('adminStats', {}, 'Memuatkan papan pemuka…').then(function (s) {
      var cards = [['Jumlah rekod', s.responses], ['Dihantar (sebenar)', s.submitted], ['Ujian', s.test], ['Isi sendiri', s.self], ['Dibantu pegawai', s.assisted], ['Ladang', s.farms], ['Lawatan', s.visits], ['Draf aktif', s.activeDrafts]];
      var nums = [];
      var stats = el('div', { class: 'stats' }, cards.map(function (c) {
        var n = el('span', { class: 'stat-num', text: '0' });
        nums.push([n, c[1]]);
        return el('div', { class: 'stat' }, [n, el('span', { class: 'stat-label', text: c[0] })]);
      }));
      var listBox = el('div', {});
      setView('Papan pemuka', [stats,
        el('div', { class: 'row' }, [
          el('button', { type: 'button', class: 'btn', text: 'Muat turun CSV (dihantar)', onclick: function () { exportCsv(false); } }),
          el('button', { type: 'button', class: 'btn btn-secondary', text: 'Muat turun CSV (termasuk ujian)', onclick: function () { exportCsv(true); } }),
          el('button', { type: 'button', class: 'btn', text: 'Statistik, carta & laporan PDF', onclick: function () { showReport(!s.collectionOpen); } })
        ]),
        el('h3', { text: 'Rekod terkini' }), listBox, backBtn()]);
      nums.forEach(function (p) { roll(p[0], p[1]); });
      loadList(listBox, 0);
    }).catch(function (e) { say(errText(e), true); });
  }

  function loadList(box, page) {
    call('adminList', { page: page }, 'Memuatkan rekod…').then(function (res) {
      box.textContent = '';
      var ul = el('ul', { class: 'list' });
      if (!res.items.length) { ul.appendChild(el('li', { text: 'Tiada rekod.' })); }
      res.items.forEach(function (r) {
        ul.appendChild(el('li', {}, [
          el('span', {}, [el('strong', { text: r.farmName || '-' }), ' · ', r.respondentName || '-', el('br'), el('span', { class: 'meta', text: fmt(r.submittedAt) })]),
          el('span', { class: 'row' }, [statusTag(r.status, r.method), el('button', { type: 'button', class: 'btn btn-ghost', text: 'Lihat', onclick: function () { viewRecord(r.responseId); } })])
        ]));
      });
      box.appendChild(ul);
      var pages = Math.ceil(res.total / res.pageSize);
      if (pages > 1) {
        box.appendChild(el('div', { class: 'row' }, [
          page > 0 ? el('button', { type: 'button', class: 'btn btn-ghost', text: '← Sebelum', onclick: function () { loadList(box, page - 1); } }) : null,
          el('span', { text: 'Halaman ' + (page + 1) + ' / ' + pages }),
          page < pages - 1 ? el('button', { type: 'button', class: 'btn btn-ghost', text: 'Seterus →', onclick: function () { loadList(box, page + 1); } }) : null
        ]));
      }
    }).catch(function (e) { say(errText(e), true); });
  }

  function viewRecord(id) {
    call('adminGet', { responseId: id }, 'Memuatkan rekod…').then(function (r) {
      var dl = el('dl', { class: 'review' });
      [['ID', r.responseId], ['Status', r.status === 'TEST' ? 'UJIAN' : 'Dihantar'], ['Kaedah', r.method === 'ASSISTED' ? 'Dibantu pegawai' : 'Isi sendiri'],
        ['Responden', r.respondentName], ['Tarikh hantar', fmt(r.submittedAt)], ['Tarikh lawatan', r.visitDate || '-'], ['Versi borang', r.formVersion], ['Catatan pegawai', r.officerNotes || '-']]
        .forEach(function (p) { dl.appendChild(el('dt', { text: p[0] })); dl.appendChild(el('dd', { text: p[1] })); });
      survey.fields.forEach(function (f) {
        var a = r.answers[f.id];
        var txt = !a ? '—' : a.status === 'NA' ? 'Tidak berkaitan' : a.status === 'DECLINED' ? 'Tidak mahu jawab' :
          a.rows ? a.rows.map(function (c) { return c.type + ' ' + c.length + '×' + c.width + '×' + c.height + ' cm'; }).join('; ') : a.value + (a.unit ? ' ' + a.unit : '');
        dl.appendChild(el('dt', { text: f.id + '. ' + f.label }));
        dl.appendChild(el('dd', { text: txt }));
      });
      setView('Rekod', [dl, el('div', { class: 'row' }, [
        el('button', { type: 'button', class: 'btn btn-secondary', text: 'Betulkan rekod', onclick: function () {
          startForm('EDIT', { answers: JSON.parse(JSON.stringify(r.answers)), responseId: r.responseId, revision: r.revision });
          form.consent = true;
        } }),
        el('button', { type: 'button', class: 'btn btn-ghost', text: '← Papan pemuka', onclick: showDashboard })])]);
    }).catch(function (e) { say(errText(e), true); });
  }

  function exportCsv(includeTest) {
    call('adminExport', { includeTest: includeTest }, 'Menyediakan CSV…').then(function (res) {
      var blob = new Blob(['﻿' + res.csv], { type: 'text/csv;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = el('a', { href: url, download: res.filename });
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
      say(res.rows + ' rekod dieksport.');
    }).catch(function (e) { say(errText(e), true); });
  }

  // ------------------------------------------------- M09 statistics & report

  var SVGNS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs, children) {
    var n = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, String(attrs[k])); });
    (children || []).forEach(function (c) { if (c) { n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); } });
    return n;
  }

  /** Horizontal bar chart; text via textContent only. */
  function hbar(items, title) {
    var max = Math.max.apply(null, items.map(function (i) { return i.value; }).concat([1]));
    var rowH = 30, labelW = 190, w = 640, h = items.length * rowH + 10;
    var colors = ['#123B78', '#C82032', '#F8C542'];
    var g = items.map(function (it, i) {
      var bw = Math.max(2, (w - labelW - 60) * it.value / max);
      return svg('g', {}, [
        svg('text', { x: labelW - 8, y: i * rowH + 20, 'text-anchor': 'end', 'font-size': 13, fill: '#0B1F3F' }, [String(it.label).slice(0, 28)]),
        svg('rect', { x: labelW, y: i * rowH + 6, width: bw, height: 20, rx: 4, fill: colors[i % 3] }),
        svg('text', { x: labelW + bw + 6, y: i * rowH + 21, 'font-size': 13, 'font-weight': 700, fill: '#0B1F3F' }, [String(it.value)])
      ]);
    });
    return el('figure', { class: 'chart' }, [el('figcaption', { text: title }),
      svg('svg', { viewBox: '0 0 ' + w + ' ' + h, width: '100%', role: 'img', 'aria-label': title }, g)]);
  }

  /** Vertical bars per day. */
  function vbar(items, title) {
    var max = Math.max.apply(null, items.map(function (i) { return i.value; }).concat([1]));
    var w = 640, h = 220, pad = 30, n = Math.max(items.length, 1), bw = Math.min(40, (w - pad * 2) / n - 4);
    var g = [svg('line', { x1: pad, y1: h - pad, x2: w - 10, y2: h - pad, stroke: '#9aa8c0' })];
    items.forEach(function (it, i) {
      var bh = (h - pad * 2) * it.value / max, x = pad + i * ((w - pad * 2) / n) + 2;
      g.push(svg('rect', { x: x, y: h - pad - bh, width: bw, height: bh, rx: 3, fill: i % 2 ? '#C82032' : '#123B78' }));
      g.push(svg('text', { x: x + bw / 2, y: h - pad - bh - 4, 'text-anchor': 'middle', 'font-size': 11, fill: '#0B1F3F' }, [String(it.value)]));
      if (n <= 14 || i % Math.ceil(n / 14) === 0) {
        g.push(svg('text', { x: x + bw / 2, y: h - 10, 'text-anchor': 'middle', 'font-size': 10, fill: '#0B1F3F' }, [it.label.slice(5)]));
      }
    });
    return el('figure', { class: 'chart' }, [el('figcaption', { text: title }),
      svg('svg', { viewBox: '0 0 ' + w + ' ' + h, width: '100%', role: 'img', 'aria-label': title }, g)]);
  }

  function fieldLabel(id) {
    var f = survey.fields.filter(function (x) { return x.id === id; })[0];
    return f ? id + '. ' + (f.labelMs || f.label) : id;
  }

  function showReport(includeTest) {
    call('adminAnalytics', { includeTest: includeTest }, 'Mengira statistik…').then(function (a) {
      var toggle = el('input', { type: 'checkbox', id: 'incTest' });
      toggle.checked = a.includeTest;
      toggle.addEventListener('change', function () { showReport(toggle.checked); });
      var nums = [];
      var cards = el('div', { class: 'stats' }, [['Jumlah rekod', a.total], ['Isi sendiri', a.byMethod.SELF], ['Dibantu pegawai', a.byMethod.ASSISTED]].map(function (c) {
        var n = el('span', { class: 'stat-num', text: String(c[1]) });
        nums.push([n, c[1]]);
        return el('div', { class: 'stat' }, [n, el('span', { class: 'stat-label', text: c[0] })]);
      }));
      var numTable = el('table', { class: 'audit stats-table' }, [
        el('thead', {}, [el('tr', {}, ['Soalan', 'Unit', 'n', 'Purata', 'Median', 'SP', 'Min', 'Maks', 'T/B', 'Enggan'].map(function (h) { return el('th', { text: h }); }))]),
        el('tbody', {}, a.numeric.map(function (x) {
          return el('tr', {}, [fieldLabel(x.id), x.unit, x.n, x.n ? x.mean : '—', x.n ? x.median : '—', x.n ? x.sd : '—', x.n ? x.min : '—', x.n ? x.max : '—', x.na, x.declined]
            .map(function (v) { return el('td', { text: String(v) }); }));
        }))
      ]);
      var cats = a.categorical.filter(function (c) { return c.top.length; }).map(function (c) {
        return hbar(c.top.map(function (t) { return { label: t.value, value: t.count }; }), fieldLabel(c.id) + ' (n=' + c.n + ')');
      });
      var report = el('div', { class: 'report', id: 'report' }, [
        el('div', { class: 'report-head' }, [
          el('img', { src: 'assets/images/logo-dvs.png', alt: 'Logo JPV', width: 56, height: 56 }),
          el('div', {}, [el('h3', { text: 'Laporan Statistik eSurvey Puyuh ITU' }),
            el('p', { class: 'meta', text: 'Dijana ' + fmt(a.generatedAt) + ' · Versi borang ' + a.formVersion + (a.includeTest ? ' · TERMASUK rekod ujian' : '') })])
        ]),
        cards,
        a.total ? hbar([{ label: 'Isi sendiri', value: a.byMethod.SELF }, { label: 'Dibantu pegawai', value: a.byMethod.ASSISTED }], 'Kaedah pengumpulan') : el('p', { text: 'Tiada rekod untuk dilaporkan.' }),
        a.byDay.length ? vbar(a.byDay.map(function (d) { return { label: d.day, value: d.count }; }), 'Hantaran mengikut hari') : null,
        el('h4', { text: 'Ringkasan soalan nombor' }), el('div', { class: 'table-wrap' }, [numTable]),
        cats.length ? el('h4', { text: 'Jawapan teks paling kerap' }) : null
      ].concat(cats));
      setView('Statistik & laporan', [
        el('div', { class: 'row no-print' }, [
          el('label', { for: 'incTest' }, [toggle, ' Termasuk rekod ujian']),
          el('button', { type: 'button', class: 'btn', text: 'Cetak / Simpan PDF', onclick: function () { window.print(); } }),
          el('button', { type: 'button', class: 'btn btn-ghost', text: '← Papan pemuka', onclick: showDashboard })
        ]),
        report
      ]);
      nums.forEach(function (p) { roll(p[0], p[1]); });
    }).catch(function (e) { say(errText(e), true); });
  }

  function showAudit(page) {
    call('ownerAudit', { page: page }, 'Memuatkan log audit…').then(function (res) {
      var table = el('table', { class: 'audit' }, [
        el('thead', {}, [el('tr', {}, ['Masa', 'Peranan', 'Tindakan', 'Rekod', 'Keputusan'].map(function (h) { return el('th', { text: h }); }))]),
        el('tbody', {}, res.items.map(function (x) {
          return el('tr', {}, [fmt(x.time), x.role, x.action, x.record, x.result].map(function (v) { return el('td', { text: v }); }));
        }))
      ]);
      var pages = Math.ceil(res.total / res.pageSize);
      setView('Log audit', [table, el('div', { class: 'row' }, [
        page > 0 ? el('button', { type: 'button', class: 'btn btn-ghost', text: '← Sebelum', onclick: function () { showAudit(page - 1); } }) : null,
        el('span', { text: 'Halaman ' + (page + 1) + ' / ' + Math.max(1, pages) }),
        page < pages - 1 ? el('button', { type: 'button', class: 'btn btn-ghost', text: 'Seterus →', onclick: function () { showAudit(page + 1); } }) : null
      ]), backBtn()]);
    }).catch(function (e) { say(errText(e), true); });
  }

  // ------------------------------------------------------------------- init

  function init() {
    if (!cfg.apiUrl || !cfg.clientId) { setAuth('error', 'Log masuk belum dikonfigurasi.'); return; }
    byId('signOutBtn').addEventListener('click', signOutNow);
    var waited = 0;
    (function waitForGis() {
      if (window.google && google.accounts && google.accounts.id) { showSignedOut(); return; }
      waited += 200;
      if (waited > 10000) { setAuth('error', 'Perkhidmatan Google tidak dapat dimuatkan.'); return; }
      window.setTimeout(waitForGis, 200);
    })();
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', init); } else { init(); }
})();
