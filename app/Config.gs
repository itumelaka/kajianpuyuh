/**
 * eSurvey Puyuh ITU — environment configuration (M01).
 *
 * Each environment (dev, staging, prod) is a SEPARATE Apps Script project
 * bound to its own private resources. The environment name is read from the
 * Script Property APP_ENV. Script IDs, spreadsheet IDs and any other private
 * values live only in Script Properties or local, git-ignored files.
 */

var ALLOWED_ENVS_ = ['dev', 'staging', 'prod'];

/**
 * Returns the non-secret runtime configuration. Fails closed: a missing or
 * unknown APP_ENV is reported as 'unconfigured' and never treated as prod.
 * Private (trailing underscore) so it cannot be called via google.script.run.
 */
function getAppConfig_() {
  var raw = PropertiesService.getScriptProperties().getProperty('APP_ENV');
  var env = ALLOWED_ENVS_.indexOf(raw) === -1 ? 'unconfigured' : raw;
  return {
    env: env,
    isProd: env === 'prod',
    configured: env !== 'unconfigured'
  };
}
