/* visits.js: counts visits without cookies, through GoatCounter (https://www.goatcounter.com).
 *
 * <script src="/visits.js" data-counter="<site code>" defer></script>
 * Without a site code nothing is counted or sent. The same file serves sdl-map.discoverylabs.nl and discoverylabs.nl.
 *
 * Sent: the page, its title, the site a visitor came from, the width of the screen, and these actions:
 *   lab/<id>       a lab's card opened on the map        (event `sdl:lab`, map-legacy.html)
 *   stacks/<what>  an option or a tool newly opened on Stacks    (event `stacks:went`, scripts/stacks/page.js)
 *   file/<name>    a download
 *   out/<address>  a link to another site
 *   section/<id>   a section read for two seconds        (only with data-sections, on a one-page site)
 * Nothing is stored on the visitor's device. To leave your own visits out, open a page once with ?count=off
 * in each browser you use (?count=on undoes it); only that choice is kept, in that browser. */
(function () {
  'use strict';
  var tag = document.currentScript, code = tag && tag.dataset.counter;
  if (!code) return;

  var choice = new URLSearchParams(location.search).get('count'), off = false;
  try {
    if (choice === 'off') localStorage.setItem('visits-off', '1');
    if (choice === 'on') localStorage.removeItem('visits-off');
    off = !!localStorage.getItem('visits-off');
  } catch (e) { off = choice === 'off'; } // storage is blocked
  var local = /^(localhost|127\.|192\.168\.|10\.|\[::1\])/.test(location.hostname) || !/^https?:$/.test(location.protocol);
  if (off || local || window.parent !== window) return;

  var last = '';
  function send(path, title, event) {
    if (event && path === last) return; // one opening may be reported twice
    last = event ? path : '';
    var from = '';
    try { var r = new URL(document.referrer); if (r.host && r.host !== location.host) from = r.protocol + '//' + r.host + '/'; } catch (e) { /* none */ }
    var fields = { p: path.slice(0, 300), t: (title || '').trim().slice(0, 200), r: event ? '' : from, e: event ? 'true' : '', s: screen.width,
      b: navigator.webdriver ? 153 : '', rnd: Math.random().toString(36).slice(2, 8) };
    // Only the marks of a campaign are taken from the address (utm_source and the like).
    var marks = new URLSearchParams();
    if (!event) new URLSearchParams(location.search).forEach(function (v, k) { if (k.indexOf('utm_') === 0) marks.set(k, v); });
    if (marks.toString()) fields.q = '?' + marks;
    var query = new URLSearchParams();
    Object.keys(fields).forEach(function (k) { if (fields[k] !== '') query.set(k, fields[k]); });
    // Where GoatCounter cannot be reached, the visitor notices nothing.
    fetch('https://' + code + '.goatcounter.com/count?' + query, { mode: 'no-cors', credentials: 'omit', keepalive: true }).catch(function () {});
  }

  function clicked(e) {
    if (e.type === 'auxclick' && e.button !== 1) return;
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || typeof a.pathname !== 'string') return; // a link in an SVG has no such parts
    var name = a.getAttribute('download'), file = a.pathname.split('/').pop();
    if (name && /^(blob|data):$/.test(a.protocol)) send('file/map-picture.' + name.split('.').pop(), 'Picture of the map', true);
    else if (!/^https?:$/.test(a.protocol)) return;
    else if (a.host !== location.host) send('out/' + a.host + a.pathname.replace(/\/$/, ''), a.textContent, true);
    else if (name !== null || /\.(csv|txt|xlsx|zip|pdf)$/.test(file)) send('file/' + (name || file), name || file, true);
  }
  function listen(win) {
    win.document.addEventListener('click', clicked, true);
    win.document.addEventListener('auxclick', clicked, true);
    win.addEventListener('sdl:lab', function (e) { send('lab/' + e.detail.id, e.detail.name, true); });
  }

  listen(window);
  document.addEventListener('stacks:went', function (e) { send('stacks/' + e.detail.hash.replace(/^#/, ''), '', true); });

  // The map stands in a frame of its own.
  var frame = document.querySelector('iframe[src*="map-legacy"]');
  if (frame) {
    var heard = null, hear = function () {
      try {
        var win = frame.contentWindow;
        if (win.location.href === 'about:blank' || heard === win.document) return;
        heard = win.document;
        listen(win);
      } catch (e) { /* the frame shows another site */ }
    };
    frame.addEventListener('load', hear);
    if (frame.contentDocument && frame.contentDocument.readyState === 'complete') hear();
  }

  if ('sections' in tag.dataset && window.IntersectionObserver) {
    var waits = new Map();
    var sight = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var el = entry.target;
        clearTimeout(waits.get(el));
        if (entry.isIntersecting) waits.set(el, setTimeout(function () { sight.unobserve(el); send('section/' + el.id, '', true); }, 2000));
      });
    }, { rootMargin: '-50% 0px -50% 0px' }); // the section in the middle of the screen
    document.querySelectorAll('section[id]').forEach(function (s) { sight.observe(s); });
  }

  // A page opened in the background counts when it is first looked at.
  function page() { send(location.pathname, document.title, false); }
  if (document.visibilityState === 'visible') page();
  else document.addEventListener('visibilitychange', function seen() {
    if (document.visibilityState !== 'visible') return;
    document.removeEventListener('visibilitychange', seen);
    page();
  });
})();
