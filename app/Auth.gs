/**
 * eSurvey Puyuh ITU — M02 Google Sign-In.
 *
 * The browser obtains a Google ID token with Google Identity Services and
 * sends it here. The server verifies it itself (RS256 signature against
 * Google's published keys, issuer, audience, expiry, issue time, verified
 * email and a one-time nonce) and only then creates a short-lived server-side
 * session. The browser keeps the session ID in memory only.
 *
 * Private configuration (Script Properties, never in Git):
 *   OAUTH_CLIENT_ID  Google OAuth web client ID (audience)
 *   ROLE_ALLOWLIST   JSON {"owner":["a@x"],"admin":["b@y"]}; everyone else is a respondent
 */

var GOOGLE_ISSUERS_ = ['https://accounts.google.com', 'accounts.google.com'];
var GOOGLE_JWKS_URL_ = 'https://www.googleapis.com/oauth2/v3/certs';
var CLOCK_SKEW_SEC_ = 300;
var NONCE_TTL_SEC_ = 600;
var SESSION_TTL_SEC_ = 6 * 60 * 60; // CacheService maximum
var MAX_TOKEN_LENGTH_ = 4096;
var ROLES_ = ['respondent', 'admin', 'owner'];
// SHA-256 DigestInfo prefix (RFC 8017, section 9.2).
var SHA256_DIGEST_INFO_HEX_ = '3031300d060960864801650304020105000420';

// ---------------------------------------------------------------- public API

/** Issues a one-time nonce that must appear inside the ID token. */
function getLoginNonce() {
  var nonce = randomId_();
  CacheService.getScriptCache().put('nonce:' + nonce, '1', NONCE_TTL_SEC_);
  return { nonce: nonce };
}

/** Verifies a Google ID token and starts a session. */
function signIn(idToken) {
  try {
    var claims = verifyIdToken_(idToken, nowSec_());
    var role = resolveRole_(claims);
    var uid = userIdForSub_(claims.sub);
    // M03: bind elevated roles to the Google account (sub) first seen for that email.
    role = recordUserLogin_(uid, claims, role);
    var sessionId = randomId_() + randomId_();
    var user = { uid: uid, sub: claims.sub, email: claims.email, name: claims.name || '', role: role };
    CacheService.getScriptCache().put('sess:' + sessionId, JSON.stringify(user), SESSION_TTL_SEC_);
    return { ok: true, sessionId: sessionId, user: publicUser_(user) };
  } catch (e) {
    // Never return token contents or internal reasons to the browser.
    return { ok: false, code: 'AUTH_FAILED' };
  }
}

/** Returns the signed-in user for a session, or signedIn:false. */
function getSession(sessionId) {
  var user = loadSession_(sessionId);
  return user ? { signedIn: true, user: publicUser_(user) } : { signedIn: false };
}

/** Ends a session on the server. */
function signOut(sessionId) {
  if (isSessionIdShape_(sessionId)) {
    CacheService.getScriptCache().remove('sess:' + sessionId);
  }
  return { ok: true };
}

// ------------------------------------------------------- guards for modules

/**
 * Deny-by-default guard for every protected operation. Role and actor come
 * from the server-side session only, never from the client.
 */
function requireSession_(sessionId, allowedRoles) {
  var user = loadSession_(sessionId);
  if (!user) { throw new Error('UNAUTHENTICATED'); }
  if (allowedRoles && allowedRoles.indexOf(user.role) === -1) { throw new Error('FORBIDDEN'); }
  return user;
}

// ------------------------------------------------------------- verification

function verifyIdToken_(token, now) {
  var clientId = PropertiesService.getScriptProperties().getProperty('OAUTH_CLIENT_ID');
  if (!clientId) { throw new Error('NOT_CONFIGURED'); }
  if (typeof token !== 'string' || token.length > MAX_TOKEN_LENGTH_) { throw new Error('BAD_TOKEN'); }
  var parts = token.split('.');
  if (parts.length !== 3 || !parts.every(function (p) { return /^[A-Za-z0-9_-]+$/.test(p); })) {
    throw new Error('BAD_TOKEN');
  }
  var header = JSON.parse(b64urlToString_(parts[0]));
  var payload = JSON.parse(b64urlToString_(parts[1]));
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') { throw new Error('BAD_ALG'); }

  var key = findGoogleKey_(header.kid);
  if (!key || key.kty !== 'RSA') { throw new Error('UNKNOWN_KEY'); }
  if (!rsaVerifySha256_(parts[0] + '.' + parts[1], b64urlToBytes_(parts[2]), key.n, key.e)) {
    throw new Error('BAD_SIGNATURE');
  }

  if (GOOGLE_ISSUERS_.indexOf(payload.iss) === -1) { throw new Error('BAD_ISS'); }
  if (payload.aud !== clientId) { throw new Error('BAD_AUD'); }
  if (payload.azp !== undefined && payload.azp !== clientId) { throw new Error('BAD_AZP'); }
  if (typeof payload.exp !== 'number' || payload.exp + CLOCK_SKEW_SEC_ < now) { throw new Error('EXPIRED'); }
  if (typeof payload.iat !== 'number' || payload.iat - CLOCK_SKEW_SEC_ > now) { throw new Error('BAD_IAT'); }
  if (typeof payload.sub !== 'string' || !payload.sub) { throw new Error('BAD_SUB'); }
  if (payload.email_verified !== true || typeof payload.email !== 'string') { throw new Error('EMAIL_UNVERIFIED'); }
  consumeNonce_(payload.nonce);

  return {
    sub: payload.sub,
    email: payload.email.toLowerCase(),
    name: typeof payload.name === 'string' ? payload.name.slice(0, 200) : '',
    hd: typeof payload.hd === 'string' ? payload.hd : null
  };
}

function consumeNonce_(nonce) {
  if (typeof nonce !== 'string' || !/^[0-9a-f]{32}$/.test(nonce)) { throw new Error('BAD_NONCE'); }
  var cache = CacheService.getScriptCache();
  var lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    if (cache.get('nonce:' + nonce) !== '1') { throw new Error('NONCE_REPLAY'); }
    cache.remove('nonce:' + nonce);
  } finally {
    lock.releaseLock();
  }
}

/**
 * Admin/owner roles need an identity whose email Google itself vouches for:
 * a Gmail address or a Google Workspace account (hd claim). Everyone else
 * who signs in is a respondent.
 */
function resolveRole_(claims) {
  var raw = PropertiesService.getScriptProperties().getProperty('ROLE_ALLOWLIST');
  var list = {};
  try { list = raw ? JSON.parse(raw) : {}; } catch (e) { list = {}; }
  var googleOwned = /@gmail\.com$/.test(claims.email) || !!claims.hd;
  function has(role) {
    return Array.isArray(list[role]) && list[role].some(function (x) {
      return typeof x === 'string' && x.toLowerCase() === claims.email;
    });
  }
  if (googleOwned && has('owner')) { return 'owner'; }
  if (googleOwned && has('admin')) { return 'admin'; }
  return 'respondent';
}

function findGoogleKey_(kid) {
  var keys = getGoogleKeys_(false);
  var key = keys.filter(function (k) { return k.kid === kid; })[0];
  if (!key) {
    keys = getGoogleKeys_(true); // keys rotate: refresh once
    key = keys.filter(function (k) { return k.kid === kid; })[0];
  }
  return key || null;
}

function getGoogleKeys_(forceRefresh) {
  var cache = CacheService.getScriptCache();
  var cached = forceRefresh ? null : cache.get('google_jwks');
  if (cached) { return JSON.parse(cached).keys; }
  var res = UrlFetchApp.fetch(GOOGLE_JWKS_URL_, { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) { throw new Error('JWKS_UNAVAILABLE'); }
  var body = res.getContentText();
  var jwks = JSON.parse(body);
  if (!jwks || !Array.isArray(jwks.keys)) { throw new Error('JWKS_INVALID'); }
  var headers = res.getHeaders();
  var cc = String(headers['Cache-Control'] || headers['cache-control'] || '');
  var m = cc.match(/max-age=(\d+)/);
  var ttl = Math.min(m ? parseInt(m[1], 10) : 3600, 21600);
  if (ttl > 60) { cache.put('google_jwks', body, ttl); }
  return jwks.keys;
}

// ------------------------------------------------------------ RSA (RS256)

function rsaVerifySha256_(signingInput, sigBytes, nB64, eB64) {
  var nBytes = b64urlToBytes_(nB64);
  var n = bytesToBigInt_(nBytes);
  var e = bytesToBigInt_(b64urlToBytes_(eB64));
  var k = unsignedLength_(nBytes);
  // RFC 8017 8.2.2: signature is exactly k octets; leading zero octets are part of it.
  if (sigBytes.length !== k) { return false; }
  var s = bytesToBigInt_(sigBytes);
  if (s >= n) { return false; }
  var em = modPow_(s, e, n).toString(16);
  while (em.length < k * 2) { em = '0' + em; }
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, signingInput, Utilities.Charset.UTF_8);
  var tHex = SHA256_DIGEST_INFO_HEX_ + bytesToHex_(digest);
  var psLen = k - 3 - tHex.length / 2;
  if (psLen < 8) { return false; }
  var expected = '0001' + new Array(psLen + 1).join('ff') + '00' + tHex;
  return constantTimeEqual_(em, expected);
}

function modPow_(base, exp, mod) {
  var result = BigInt(1);
  var b = base % mod;
  var e = exp;
  var zero = BigInt(0), one = BigInt(1), two = BigInt(2);
  while (e > zero) {
    if (e % two === one) { result = (result * b) % mod; }
    e = e / two;
    b = (b * b) % mod;
  }
  return result;
}

// ------------------------------------------------------------------ helpers

function loadSession_(sessionId) {
  if (!isSessionIdShape_(sessionId)) { return null; }
  var raw = CacheService.getScriptCache().get('sess:' + sessionId);
  if (!raw) { return null; }
  var user = JSON.parse(raw);
  if (typeof user.uid !== 'string' || !/^U[0-9a-f]{32}$/.test(user.uid)) { return null; }
  return ROLES_.indexOf(user.role) === -1 ? null : user;
}

function isSessionIdShape_(id) { return typeof id === 'string' && /^[0-9a-f]{64}$/.test(id); }

function publicUser_(user) { return { email: user.email, name: user.name, role: user.role }; }

/** 128 random bits as 32 hex chars (from a v4 UUID's random source). */
function randomId_() { return Utilities.getUuid().replace(/-/g, ''); }

/** Stable, non-reversible internal user ID derived from the Google subject. */
function userIdForSub_(sub) {
  var d = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'esurvey-user:' + sub, Utilities.Charset.UTF_8);
  return 'U' + bytesToHex_(d).slice(0, 32);
}

function nowSec_() { return Math.floor(Date.now() / 1000); }

function b64urlToBytes_(s) {
  var padded = s + '===='.slice((s.length % 4) || 4);
  return Utilities.base64DecodeWebSafe(padded);
}

function b64urlToString_(s) {
  return Utilities.newBlob(b64urlToBytes_(s)).getDataAsString('UTF-8');
}

function bytesToHex_(bytes) {
  var out = '';
  for (var i = 0; i < bytes.length; i++) {
    var v = (bytes[i] + 256) % 256;
    out += (v < 16 ? '0' : '') + v.toString(16);
  }
  return out;
}

function bytesToBigInt_(bytes) {
  var hex = bytesToHex_(bytes);
  return BigInt('0x' + (hex || '0'));
}

function unsignedLength_(bytes) {
  var i = 0;
  while (i < bytes.length - 1 && ((bytes[i] + 256) % 256) === 0) { i++; }
  return bytes.length - i;
}

function constantTimeEqual_(a, b) {
  if (a.length !== b.length) { return false; }
  var diff = 0;
  for (var i = 0; i < a.length; i++) { diff |= a.charCodeAt(i) ^ b.charCodeAt(i); }
  return diff === 0;
}
