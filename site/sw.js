/* eSurvey Puyuh ITU service worker: caches the public app shell only.
 * API calls (script.google.com) and Google Sign-In are never intercepted or
 * cached, so no personal data or session is ever stored by the worker. */
'use strict';
var CACHE = 'esurvey-shell-v1';
var SHELL = ['./', 'index.html', 'portal.html', 'style.css', 'main.js', 'portal.js', 'config.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'assets/images/logo-dvs.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  var url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) { return; } // pass through
  // Network first so updates arrive immediately; cached shell when offline.
  e.respondWith(fetch(req).then(function (res) {
    if (res && res.ok && res.type === 'basic') {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(req, copy); });
    }
    return res;
  }).catch(function () {
    return caches.match(req).then(function (hit) { return hit || caches.match('portal.html'); });
  }));
});
