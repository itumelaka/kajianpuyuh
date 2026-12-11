/**
 * eSurvey Puyuh ITU — web app entry point.
 *
 * M01: application shell. M02: Google Sign-In (see Auth.gs).
 * Survey storage arrives in M05 after its own security gate.
 */

var APP_VERSION = '0.2.0-m02';

/** Only these HTML partials may be included into the page. */
var INCLUDABLE_ = ['Styles', 'Scripts', 'Logo'];

function doGet() {
  var config = getAppConfig_();
  var template = HtmlService.createTemplateFromFile('Index');
  template.env = config.env;
  template.version = APP_VERSION;
  // OAuth client IDs are public identifiers, not secrets.
  template.clientId = PropertiesService.getScriptProperties().getProperty('OAUTH_CLIENT_ID') || '';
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
