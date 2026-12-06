// Site flags, browser half (SmartPlay AI ecosystem split). Loaded with `defer` on every smartplayapps page.
// Static HTML can't read Vercel env, so the page asks /api/flags (no-store) and only then changes the DOM:
//   smartplayaiLive  -> every <template data-spai-live> renders (in place, or at the top of <body> when it
//                       has data-spai-top), every [data-spai-hide-when-live] element is removed, and every
//                       [data-spai-href="/path"] link points to that path on smartplayai.com.
//   caseStudyPublic  -> every <template data-case-study> renders.
//   textIntake       -> every <template data-text-intake> renders.
// Flags off (or /api/flags unreachable) = the page exactly as served: nothing here runs.
(function () {
  var SPAI = 'https://smartplayai.com';

  function reveal(selector) {
    document.querySelectorAll(selector).forEach(function (t) {
      if (!t.content) return;
      var frag = t.content.cloneNode(true);
      if (t.hasAttribute('data-spai-top') && document.body) document.body.insertBefore(frag, document.body.firstChild);
      else if (t.parentNode) t.parentNode.insertBefore(frag, t);
      if (t.parentNode) t.parentNode.removeChild(t);
    });
  }

  function apply(f) {
    if (!f || typeof f !== 'object') return;
    if (f.smartplayaiLive === true) {
      reveal('template[data-spai-live]');
      document.querySelectorAll('[data-spai-hide-when-live]').forEach(function (el) { el.parentNode && el.parentNode.removeChild(el); });
      document.querySelectorAll('a[data-spai-href]').forEach(function (a) {
        var p = a.getAttribute('data-spai-href') || '/';
        if (p.charAt(0) === '/') a.setAttribute('href', SPAI + p);
      });
      document.documentElement.setAttribute('data-spai-live', '');
    }
    if (f.caseStudyPublic === true) reveal('template[data-case-study]');
    if (f.textIntake === true) reveal('template[data-text-intake]');
  }

  window.__spaiApplyFlags = apply; // used by the page tests; harmless otherwise

  function run() {
    try {
      fetch('/api/flags', { cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(apply, function () { /* flags unreachable: keep the page as served */ });
    } catch (e) { /* old browser: keep the page as served */ }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();
