(function () {
  'use strict';
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var day = document.querySelector('.wd-day');
  var strip = document.querySelector('.wd-strip');
  var travel = 0, queued = false;

  /* Morning paper, late-afternoon gold, dusk, then the lights go down. */
  var LIGHT = [[0, 207, 198, 180], [0.45, 201, 146, 92], [0.75, 92, 62, 84], [1, 0, 0, 0]];
  function light(p) {
    var i = 1;
    while (i < LIGHT.length - 1 && p > LIGHT[i][0]) i++;
    var a = LIGHT[i - 1], b = LIGHT[i], t = (p - a[0]) / (b[0] - a[0]);
    return 'rgb(' + [1, 2, 3].map(function (k) { return Math.round(a[k] + (b[k] - a[k]) * t); }).join(',') + ')';
  }
  function draw() {
    queued = false;
    var p = travel ? Math.min(1, Math.max(0, -day.getBoundingClientRect().top / travel)) : 0;
    strip.style.transform = 'translate3d(' + (-p * travel).toFixed(1) + 'px,0,0)';
    day.style.setProperty('--wd-light', light(p));
  }
  function measure() {
    travel = Math.max(0, strip.scrollWidth - document.documentElement.clientWidth);
    day.style.setProperty('--wd-length', 'calc(100svh + ' + travel + 'px)');
    draw();
  }
  if (still) return;          /* the strip becomes a plain sideways scroller */
  measure();
  var width = innerWidth;
  addEventListener('resize', function () { if (innerWidth !== width || innerWidth > 800) { width = innerWidth; measure(); } });
  addEventListener('scroll', function () { if (!queued) { queued = true; requestAnimationFrame(draw); } }, { passive: true });

  /* Clips load and run only while they are on screen. */
  if (!('IntersectionObserver' in window) || (navigator.connection && navigator.connection.saveData)) return;
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      var v = e.target.querySelector('video');
      if (!e.isIntersecting) { v.pause(); return; }
      if (!v.src) { v.addEventListener('playing', function () { v.classList.add('is-on'); }, { once: true }); v.src = v.dataset.clip; }
      v.play().catch(function () {});
    });
  });
  document.querySelectorAll('.wd-gate, .wd-frame').forEach(function (f) { if (f.querySelector('video')) io.observe(f); });
})();
