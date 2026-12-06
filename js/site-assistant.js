/* Aiva site assistant widget — one shared file for smartplayai.com and smartplayapps.com (2026-12-06).
 * Chat, config and contact always go to this page's own server (/api/site-assistant*): on smartplayapps.com that
 * server forwards to smartplayai.com with a shared secret, so the model key lives only on smartplayai.
 * Source of truth: smartplay-build-engine public/site-assistant/widget.js. smartplayapps keeps a byte-identical
 * copy at js/site-assistant.js (scripts/site-assistant-sync.mjs --check fails on drift).
 * Shows nothing unless the server says the chat is on (ASSISTANT_ENABLED + key). Text only: no uploads, no audio.
 * <script src=".../site-assistant.js" data-site="smartplayapps|smartplayai" data-api="https://host or empty"
 *         data-build-yourself="https://smartplayai.com (only when SMARTPLAYAI_LIVE)"></script>
 */
(function () {
  "use strict";
  var me = document.currentScript;
  if (!me || window.__aivaWidget) return;
  window.__aivaWidget = true;
  var SITE = me.getAttribute("data-site") === "smartplayai" ? "smartplayai" : "smartplayapps";
  var API = (me.getAttribute("data-api") || "").replace(/\/$/, "");
  // Aiva's picture and face rig are served by smartplayai.com.
  var ASSETS = (me.getAttribute("data-assets") || (SITE === "smartplayapps" ? "https://smartplayai.com" : "")).replace(/\/$/, "");
  var BUILD_YOURSELF = me.getAttribute("data-build-yourself") || "";
  var MAX = 600;
  var cfg = null;
  var history = [];
  var panel, log, input, sendBtn, face, rig = null, busy = false, lastFocus = null;

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    for (var k in attrs || {}) {
      if (attrs[k] == null) continue;
      if (k === "text") n.textContent = attrs[k];
      else if (k === "class") n.className = attrs[k];
      else n.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }

  function css() {
    var s = el("style");
    s.textContent =
      ".aiva-panel{position:fixed;z-index:2147483000;right:16px;bottom:16px;width:min(380px,calc(100vw - 32px));height:min(560px,calc(100vh - 32px));display:flex;flex-direction:column;background:#FAFAFC;color:#0A0F1F;border:1px solid #D1D5DB;border-radius:18px;box-shadow:0 12px 40px rgba(10,15,31,.25);font:16px/1.45 Inter,system-ui,sans-serif}" +
      ".aiva-panel[hidden]{display:none}" +
      ".aiva-head{display:flex;align-items:center;gap:10px;padding:10px 12px;background:#1A1F4D;color:#fff;border-radius:18px 18px 0 0}" +
      ".aiva-face{width:48px;height:48px;border-radius:50%;overflow:hidden;background:#0A0F1F;flex:none;position:relative}" +
      ".aiva-face img,.aiva-face canvas{width:100%;height:100%;object-fit:cover;display:block}" +
      ".aiva-title{font-weight:600;font-family:Sora,Inter,system-ui,sans-serif;font-size:15px}.aiva-sub{font-size:12px;color:#D1D5DB}" +
      ".aiva-x{margin-left:auto;background:none;border:0;color:#fff;font-size:24px;min-width:44px;min-height:44px;cursor:pointer}" +
      ".aiva-log{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:8px}" +
      ".aiva-msg{max-width:88%;padding:8px 12px;border-radius:14px;white-space:pre-wrap;word-wrap:break-word}" +
      ".aiva-me{align-self:flex-end;background:#2563FF;color:#fff}.aiva-ai{align-self:flex-start;background:#fff;border:1px solid #D1D5DB}" +
      ".aiva-src{display:block;margin-top:6px;font-size:13px;color:#1D4ED8;text-decoration:underline}" +
      ".aiva-row{display:flex;gap:8px;padding:10px;border-top:1px solid #D1D5DB}" +
      ".aiva-in{flex:1;min-height:44px;border:1px solid #D1D5DB;border-radius:12px;padding:8px 10px;font:inherit}" +
      ".aiva-btn{min-height:44px;border:0;border-radius:12px;background:#2563FF;color:#fff;font-weight:600;padding:0 14px;cursor:pointer}" +
      ".aiva-alt{background:#fff;color:#1A1F4D;border:1px solid #8B5CF6}" +
      ".aiva-chips{display:flex;flex-wrap:wrap;gap:6px;padding:0 12px 8px}" +
      ".aiva-form{display:grid;gap:8px}.aiva-form label{font-size:14px;font-weight:600}.aiva-form select{min-height:44px;border:1px solid #D1D5DB;border-radius:10px;font:inherit;padding:0 8px;width:100%}" +
      "@media (prefers-reduced-motion:reduce){.aiva-panel *{transition:none!important;animation:none!important}}";
    document.head.appendChild(s);
  }

  // ---------- Aiva's face: today's still image, or her Rive rig when aiva_rive_enabled ----------
  function buildFace() {
    face = el("div", { class: "aiva-face", "aria-hidden": "true" });
    var img = el("img", { src: ASSETS + "/aiva/frame-1-192.webp", alt: "" });
    face.appendChild(img);
    if (cfg && cfg.rive) loadRig(img);
    return face;
  }
  function loadRig(img) {
    var s = document.createElement("script");
    s.src = ASSETS + "/rive/rive.js";
    s.onload = function () {
      try {
        var R = window.rive;
        R.RuntimeLoader.setWasmUrl(ASSETS + "/rive/rive.wasm");
        var c = el("canvas", { width: "192", height: "192" });
        var r = new R.Rive({
          src: ASSETS + "/aiva/aiva.riv", canvas: c, stateMachines: "Face", autoplay: true, autoBind: true, enableRiveAssetCDN: false,
          layout: new R.Layout({ fit: R.Fit.Cover, alignment: R.Alignment.TopCenter }),
          onLoad: function () {
            var vm = r.viewModelInstance;
            if (!vm) return;
            face.replaceChild(c, img);
            rig = { r: r, vm: vm };
            idle();
            window.__aivaRig = { loaded: true, inputs: countInputs(vm) };
          },
          onLoadError: function () { window.__aivaRig = { loaded: false }; } // keep the still image
        });
      } catch (e) { window.__aivaRig = { loaded: false }; }
    };
    s.onerror = function () { window.__aivaRig = { loaded: false }; };
    document.head.appendChild(s);
  }
  function countInputs(vm) {
    var names = ["mouthOpen","mouthRound","mouthWide","lipPress","lipFV","smile","bigSmile","browRaise","concern","focus","surprise","gazeX","gazeY","headTurn","headPitch","headTilt"];
    var n = 0; names.forEach(function (k) { if (vm.number(k)) n++; });
    if (vm.boolean("talking")) n++;
    if (vm.trigger("blink")) n++;
    return n;
  }
  function setNum(k, v) { if (rig) { var p = rig.vm.number(k); if (p) p.value = v; } }
  // Idle: the rig's own blinks run while not talking; a small gaze drift keeps her alive.
  var idleTimer = null;
  function idle() {
    if (!rig) return;
    clearInterval(idleTimer);
    idleTimer = setInterval(function () {
      if (busy) return;
      setNum("gazeX", (Math.random() - 0.5) * 0.6);
      setNum("gazeY", (Math.random() - 0.5) * 0.3);
    }, 2600);
  }
  function talking(on) {
    if (!rig) return;
    var t = rig.vm.boolean("talking");
    if (t) t.value = on;
    if (!on) { setNum("mouthOpen", 0); setNum("mouthWide", 0); setNum("mouthRound", 0); }
    if (window.__aivaRig) window.__aivaRig.talking = on;
  }
  // While a text answer streams in: syllable-paced mouth from the letters being revealed.
  function mouthFor(ch) {
    if (!rig) return;
    if (/[aeiAEI]/.test(ch)) { setNum("mouthOpen", 0.55); setNum("mouthWide", 0.4); setNum("mouthRound", 0); }
    else if (/[ouwOUW]/.test(ch)) { setNum("mouthOpen", 0.4); setNum("mouthRound", 0.6); setNum("mouthWide", 0); }
    else if (/[mbpMBP]/.test(ch)) { setNum("mouthOpen", 0); setNum("lipPress", 0.6); }
    else if (/[fvFV]/.test(ch)) { setNum("mouthOpen", 0.1); setNum("lipFV", 0.6); }
    else if (/\s|[.,!?]/.test(ch)) { setNum("mouthOpen", 0.05); setNum("lipPress", 0); setNum("lipFV", 0); }
    else { setNum("mouthOpen", 0.25); setNum("lipPress", 0); setNum("lipFV", 0); }
  }

  // ---------- Panel ----------
  function build() {
    css();
    var close = el("button", { class: "aiva-x", type: "button", "aria-label": "Close chat", text: "×" });
    close.onclick = hide;
    var head = el("div", { class: "aiva-head" }, [
      buildFace(),
      el("div", {}, [el("div", { class: "aiva-title", id: "aiva-title", text: "Aiva™" }), el("div", { class: "aiva-sub", text: "SmartPlay's AI assistant" })]),
      close,
    ]);
    log = el("div", { class: "aiva-log", role: "log", "aria-live": "polite" });
    input = el("input", { class: "aiva-in", type: "text", maxlength: String(MAX), "aria-label": "Your message", placeholder: "Ask about this site", autocomplete: "off" });
    sendBtn = el("button", { class: "aiva-btn", type: "button", text: "Send" });
    var form = el("form", { class: "aiva-row" }, [input, sendBtn]);
    form.onsubmit = function (e) { e.preventDefault(); send(); };
    sendBtn.onclick = function (e) { e.preventDefault(); send(); };
    var chips = el("div", { class: "aiva-chips" });
    var leave = el("button", { class: "aiva-btn aiva-alt", type: "button", text: "Leave your details" });
    leave.onclick = detailsForm;
    chips.appendChild(leave);
    chips.appendChild(el("a", { class: "aiva-btn aiva-alt", href: (cfg && cfg.booking) || "https://www.smartplayapps.com/book", text: SITE === "smartplayapps" ? "Book a free call" : "Want it built for you?", style: "display:inline-flex;align-items:center;text-decoration:none" }));
    if (SITE === "smartplayapps" && BUILD_YOURSELF)
      chips.appendChild(el("a", { class: "aiva-btn aiva-alt", href: BUILD_YOURSELF, text: "Build it yourself", style: "display:inline-flex;align-items:center;text-decoration:none" }));
    panel = el("div", { class: "aiva-panel", role: "dialog", "aria-modal": "false", "aria-labelledby": "aiva-title", hidden: "" }, [head, log, chips, form]);
    panel.addEventListener("keydown", function (e) { if (e.key === "Escape") hide(); });
    document.body.appendChild(panel);
    say(SITE === "smartplayapps"
      ? "Hi, I'm Aiva, SmartPlay's AI assistant. Ask me about our services, apps, Defender Pro or the veterans program, or leave your details and we'll reach out."
      : "Hi, I'm Aiva, SmartPlay's AI assistant. Ask me about the creators, the five steps, Learn or the veterans program.", [], true);
  }
  function show() {
    lastFocus = document.activeElement;
    if (!panel) build();
    panel.hidden = false;
    input.focus();
  }
  function hide() {
    if (!panel) return;
    panel.hidden = true;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function bubble(cls, text) {
    var b = el("div", { class: "aiva-msg " + cls });
    b.textContent = text;
    log.appendChild(b);
    log.scrollTop = log.scrollHeight;
    return b;
  }
  // Reveal the answer at reading pace; Aiva's rig is "talking" while it does.
  function say(text, sources, instant, next) {
    var b = bubble("aiva-ai", "");
    var done = function () {
      (next || []).forEach(function (n) {
        if (!n || !n.url) return;
        var a = el("a", { class: "aiva-btn", href: n.url, text: n.label, style: "display:inline-flex;align-items:center;text-decoration:none;margin:8px 8px 0 0" });
        if (/^https?:/.test(n.url) && n.url.indexOf(location.host) < 0) { a.target = "_blank"; a.rel = "noopener"; }
        b.appendChild(a);
      });
      (sources || []).forEach(function (s) {
        if (!s || !s.url) return;
        var a = el("a", { class: "aiva-src", href: s.url, text: "Source: " + (s.title || s.url) });
        if (/^https?:/.test(s.url) && s.url.indexOf(location.host) < 0) { a.target = "_blank"; a.rel = "noopener"; }
        b.appendChild(a);
      });
      talking(false);
      log.scrollTop = log.scrollHeight;
    };
    if (instant || matchMedia("(prefers-reduced-motion: reduce)").matches) { b.textContent = text; return done(); }
    var i = 0;
    talking(true);
    var t = setInterval(function () {
      i = Math.min(text.length, i + 2);
      b.textContent = text.slice(0, i);
      mouthFor(text.charAt(i - 1));
      log.scrollTop = log.scrollHeight;
      if (i >= text.length) { clearInterval(t); done(); }
    }, 45);
  }

  function post(path, body) {
    return fetch(API + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }); });
  }

  function send() {
    var q = (input.value || "").trim().slice(0, MAX);
    if (!q || busy) return;
    input.value = "";
    bubble("aiva-me", q);
    history.push({ role: "user", content: q });
    busy = true;
    sendBtn.disabled = true;
    post("/api/site-assistant", { site: SITE, messages: history, page: location.pathname })
      .then(function (d) {
        var text = d.reply || d.error || "Something went wrong. Please call (951) 230-8286.";
        history.push({ role: "assistant", content: text });
        say(text, d.sources || [], false, d.next || []);
        if (d.kind === "cap") detailsForm(); // today's or this month's limit is reached: the contact form instead
      })
      .catch(function () { say("I can't reach our server right now. Please call (951) 230-8286.", []); })
      .then(function () { busy = false; sendBtn.disabled = false; });
  }

  // ---------- Leave your details: one email to this site's inbox (nothing stored) ----------
  function detailsForm() {
    var b = bubble("aiva-ai", "Leave your details and a person from our team will reach out.");
    var f = el("form", { class: "aiva-form" });
    var fields = [["name", "Your name", "text", "120"], ["contact", "Email or phone", "text", "200"], ["message", "What can we help with?", "text", "1000"]];
    fields.forEach(function (x) {
      var id = "aiva-d-" + x[0];
      f.appendChild(el("label", { for: id, text: x[1] }));
      f.appendChild(el("input", { id: id, class: "aiva-in", name: x[0], type: x[2], maxlength: x[3], required: x[0] === "contact" ? "" : null }));
    });
    // Honeypot: hidden from people and screen readers; bots fill it.
    var hp = el("input", { name: "website", tabindex: "-1", autocomplete: "off", "aria-hidden": "true", style: "position:absolute;left:-9999px;width:1px;height:1px" });
    f.appendChild(hp);
    f.appendChild(el("button", { class: "aiva-btn", type: "submit", text: "Send" }));
    f.onsubmit = function (e) {
      e.preventDefault();
      var body = { site: SITE, name: f.elements.name.value, contact: f.elements.contact.value, message: f.elements.message.value, website: hp.value, page: location.href };
      post("/api/site-assistant/contact", body).then(function (d) {
        bubble("aiva-ai", (d && d.message) || "That did not send. Please call (951) 230-8286.");
      });
      f.remove();
    };
    b.appendChild(f);
  }

  // ---------- Start: only when the server says the chat is on ----------
  fetch(API + "/api/site-assistant/config?site=" + SITE, { cache: "no-store" })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (c) {
      cfg = c;
      if (c && c.capped) {
        // The site's daily or monthly chat limit is reached: no chat button; the contact form takes its place.
        document.querySelectorAll("[data-aiva-open]").forEach(function (btn) {
          var a = el("a", { href: SITE === "smartplayai" ? "/contact" : "/contact", class: btn.className, text: "Send us a message", "data-aiva-fallback": "" });
          btn.parentNode && btn.parentNode.replaceChild(a, btn);
        });
        return;
      }
      if (!c || !c.enabled) return; // off: the "Chat with Aiva" buttons never show
      // smartplayapps.com: "Build it yourself" appears only when that site's SMARTPLAYAI_LIVE flag is on.
      if (SITE === "smartplayapps" && !BUILD_YOURSELF)
        fetch("/api/flags", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; })
          .then(function (f) { if (f && f.smartplayaiLive === true) BUILD_YOURSELF = "https://smartplayai.com"; }).catch(function () {});
      document.querySelectorAll("[data-aiva-open]").forEach(function (btn) {
        btn.hidden = false;
        btn.addEventListener("click", show);
      });
    })
    .catch(function () {});
})();
