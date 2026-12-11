(function () {
  'use strict';

  var cfg = window.ESURVEY_CONFIG || {};
  // Session ID is kept in memory only: never in browser storage, cookies or URLs.
  var sessionId = null;

  function byId(id) { return document.getElementById(id); }

  function api(action, params) {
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

  function setAuth(state, text) {
    byId('authText').textContent = text;
    byId('authText').parentNode.setAttribute('data-state', state);
    byId('authLoader').hidden = state !== 'loading';
  }

  function showUser(user) {
    byId('gsiButton').hidden = true;
    byId('userBox').hidden = false;
    byId('userName').textContent = user.name || 'Pengguna';
    byId('userEmail').textContent = user.email;
    var roleLabel = { owner: 'Pemilik', admin: 'Pentadbir', respondent: 'Responden' };
    byId('userRole').textContent = roleLabel[user.role] || 'Responden';
    setAuth('ok', 'Anda telah log masuk.');
  }

  function showSignedOut(message) {
    sessionId = null;
    byId('userBox').hidden = true;
    byId('gsiButton').hidden = false;
    setAuth('idle', message || 'Sila log masuk dengan akaun Google.');
    prepareGoogleButton();
  }

  function onCredential(response) {
    setAuth('loading', 'Mengesahkan akaun…');
    api('signIn', { idToken: response && response.credential })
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
    api('nonce')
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
    api('signOut', { sessionId: id })
      .then(function () { showSignedOut('Anda telah log keluar.'); })
      .catch(function () { showSignedOut('Anda telah log keluar.'); });
  }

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
