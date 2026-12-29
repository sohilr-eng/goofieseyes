/* goofieseyes — behaviour for the pages made by scripts/build-pages.js:
 * one film with a sound button, short silent loops, and the album viewer. */
(function () {
  'use strict';

  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    Boolean(navigator.connection && navigator.connection.saveData);

  /* ---------- silent loops: loaded when seen, paused when not ---------- */
  function loops() {
    var clips = [].slice.call(document.querySelectorAll('video[data-gx-clip]'));
    if (still || !clips.length || !('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var v = entry.target;
        if (!entry.isIntersecting) { v.pause(); return; }
        if (!v.src) {
          v.addEventListener('playing', function () { v.classList.add('is-on'); }, { once: true });
          v.src = v.dataset.gxClip;
        }
        v.play().catch(function () { /* the still stands in */ });
      });
    }, { threshold: 0.2 });
    clips.forEach(function (v) { io.observe(v); });
  }

  /* ---------- the film ---------- */
  function film() {
    var frame = document.querySelector('[data-gx-film]');
    if (!frame) return;
    var video = frame.querySelector('video');
    var sound = frame.querySelector('.gf-film-sound');
    var stoppedByUs = false;

    function start() {
      if (!video.src) {
        video.src = window.matchMedia('(max-width: 860px)').matches ? frame.dataset.sd : frame.dataset.hd;
      }
      return video.play().then(function () { frame.dataset.playing = 'true'; }).catch(function () {
        frame.dataset.playing = 'false';
      });
    }
    function setSound(on) {
      video.muted = !on;
      video.loop = !on;
      video.controls = on;
      sound.setAttribute('aria-pressed', on ? 'true' : 'false');
      sound.querySelector('[data-sound-label]').textContent = on ? 'Turn sound off' : 'Turn sound on';
    }

    frame.querySelector('.gf-film-cover').addEventListener('click', start);
    if (sound) {
      sound.addEventListener('click', function () {
        var on = video.muted;
        setSound(on);
        /* Sound on means they want to watch it: take it from the top. */
        if (on && video.src) video.currentTime = 0;
        if (video.paused) start();
      });
    }
    if (still || !('IntersectionObserver' in window)) return;
    new IntersectionObserver(function (entries) {
      if (entries[entries.length - 1].isIntersecting) {
        if (!video.src || stoppedByUs) { stoppedByUs = false; start(); }
      } else if (!video.paused) {
        stoppedByUs = true;
        video.pause();
      }
    }, { threshold: 0.2 }).observe(frame);
  }

  /* ---------- the album viewer ---------- */
  function album() {
    var grid = document.getElementById('photo-grid');
    var box = document.getElementById('lightbox');
    if (!grid || !box) return;
    var photos = [].slice.call(grid.querySelectorAll('.gf-photo img'));
    var img = document.getElementById('lb-img');
    var count = document.getElementById('lb-count');
    var index = 0;
    var last = null;

    function show() {
      img.src = photos[index].getAttribute('src');
      img.alt = photos[index].alt;
      count.textContent = (index + 1) + ' / ' + photos.length;
    }
    function step(by) { index = (index + by + photos.length) % photos.length; show(); }
    function close() {
      box.classList.remove('is-open');
      document.body.style.overflow = '';
      if (last) last.focus();
    }

    grid.addEventListener('click', function (e) {
      var button = e.target.closest('.gf-photo');
      if (!button) return;
      last = button;
      index = Number(button.dataset.index);
      show();
      box.classList.add('is-open');
      document.body.style.overflow = 'hidden';
      document.getElementById('lb-close').focus();
    });
    document.getElementById('lb-close').addEventListener('click', close);
    document.getElementById('lb-prev').addEventListener('click', function () { step(-1); });
    document.getElementById('lb-next').addEventListener('click', function () { step(1); });
    box.addEventListener('click', function (e) { if (e.target === box) close(); });
    document.addEventListener('keydown', function (e) {
      if (!box.classList.contains('is-open')) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') step(-1);
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'Tab') {               /* keep focus inside the viewer */
        var b = [].slice.call(box.querySelectorAll('button'));
        var at = b.indexOf(document.activeElement);
        e.preventDefault();
        b[(at + (e.shiftKey ? -1 : 1) + b.length) % b.length].focus();
      }
    });
  }

  loops();
  film();
  album();
})();
