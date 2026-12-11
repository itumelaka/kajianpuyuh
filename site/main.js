(function () {
  'use strict';
  // Rolling numbers: animate from 0 to the real value shown in the HTML.
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { return; }
  var nums = document.querySelectorAll('[data-roll]');
  Array.prototype.forEach.call(nums, function (el) {
    var target = parseInt(el.getAttribute('data-roll'), 10);
    if (!isFinite(target) || target < 0) { return; }
    var start = null;
    el.textContent = '0';
    function step(ts) {
      if (start === null) { start = ts; }
      var t = Math.min((ts - start) / 700, 1);
      el.textContent = String(Math.round((1 - Math.pow(1 - t, 3)) * target));
      if (t < 1) { window.requestAnimationFrame(step); }
    }
    window.requestAnimationFrame(step);
  });
})();

// PWA: register the app-shell service worker (static files only).
(function () {
  'use strict';
  if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
})();
