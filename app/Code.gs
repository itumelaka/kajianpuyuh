/**
 * eSurvey Puyuh ITU — web app entry point.
 *
 * doGet: status page only (no data).
 * doPost: JSON API used by the portal on GitHub Pages. Every protected
 * operation is authorised from a server-side session created only after a
 * verified Google ID token (see Auth.gs). Survey storage arrives in M05.
 */

var APP_VERSION = '0.2.0-m02';

/** Only these HTML partials may be included into the page. */
var INCLUDABLE_ = ['Styles', 'Scripts', 'Logo'];

function doGet() {
  var config = getAppConfig_();
  var template = HtmlService.createTemplateFromFile('Index');
  template.env = config.env;
  template.version = APP_VERSION;
  return template.evaluate()
    .setTitle('eSurvey Puyuh ITU')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    // DEFAULT forbids framing by other sites (clickjacking protection).
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

/** Server-side include for template partials. Private; allowlisted names only. */
function include_(name) {
  if (INCLUDABLE_.indexOf(name) === -1) {
    throw new Error('Include not allowed');
  }
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

/**
 * Public health check used by the shell UI. Returns no personal or secret
 * data: only status, app version, environment label and server time.
 */
function getHealth() {
  var config = getAppConfig_();
  return {
    ok: true,
    version: APP_VERSION,
    env: config.env,
    serverTime: new Date().toISOString()
  };
}

// ------------------------------------------------------------------ JSON API

var MAX_BODY_BYTES_ = 8192;

/** Explicit allowlist: the client can reach nothing else. */
var API_ACTIONS_ = {
  health: function () { return getHealth(); },
  nonce: function () { return getLoginNonce(); },
  signIn: function (req) { return signIn(req.idToken); },
  session: function (req) { return getSession(req.sessionId); },
  signOut: function (req) { return signOut(req.sessionId); }
};

function doPost(e) {
  return jsonOut_(handleApi_(e));
}

function handleApi_(e) {
  var body = e && e.postData && typeof e.postData.contents === 'string' ? e.postData.contents : '';
  if (!body || body.length > MAX_BODY_BYTES_) { return { ok: false, code: 'BAD_REQUEST' }; }
  var req;
  try { req = JSON.parse(body); } catch (err) { return { ok: false, code: 'BAD_REQUEST' }; }
  if (!req || typeof req !== 'object' || Array.isArray(req) || typeof req.action !== 'string' ||
      !Object.prototype.hasOwnProperty.call(API_ACTIONS_, req.action)) {
    return { ok: false, code: 'BAD_REQUEST' };
  }
  try {
    var data = API_ACTIONS_[req.action](req);
    if (data && data.ok === false) { return data; }
    return { ok: true, data: data };
  } catch (err) {
    return { ok: false, code: 'SERVER_ERROR' }; // no stack traces to clients
  }
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
