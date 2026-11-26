// Clickjacking guard: GitHub Pages cannot send X-Frame-Options / frame-ancestors headers,
// so refuse to run when the page is embedded in a frame on another site.
window.__FRAMED__ = false;
try {
  if (window.top !== window.self) {
    window.__FRAMED__ = true;
    document.documentElement.style.display = "none";
    try { window.top.location = window.self.location.href; } catch (e) {}
  }
} catch (e) {
  window.__FRAMED__ = true;
}

window.SUPABASE_URL = "https://kfgswynickhywzhneltu.supabase.co";
window.SUPABASE_ANON_KEY = "sb_publishable_ldEJk9Wd7TNeTEW5m3-N8g_NsrcXUXc";

// Send the device header on edge-function calls. Every edge function must allow `x-pnl-device`
// in its CORS preflight (the _shared/call_log.ts wrapper does), otherwise the browser blocks the
// call. Set to false to stop sending it.
window.PNL_DEVICE_HEADER = true;

/*
 * Panel device identity. All staff share one login, so each browser keeps:
 *   pnl_device_id   random id, created once (crypto.randomUUID)
 *   pnl_device_name typed once per device at login, editable
 *   pnl_staff_name  typed at every login (prefilled), switchable from the panel chip
 * and every call to ${SUPABASE_URL}/functions/v1/* carries
 *   x-pnl-device: id=<id>; name=<encodeURIComponent(name)>; user=<encodeURIComponent(staff)>
 * (pure ASCII). Other URLs (PostgREST, auth, storage, realtime) are never touched.
 */
(function () {
  var KEY_ID = "pnl_device_id";
  var KEY_NAME = "pnl_device_name";
  var KEY_STAFF = "pnl_staff_name";
  var DEVICE_HEADER = "x-pnl-device";
  var ID_RE = /^[A-Za-z0-9-]{8,64}$/;
  var MAX_ENCODED = 240; // per name, after encodeURIComponent (server reads at most 600 chars)
  var mem = {};

  function lsGet(k) {
    try {
      var v = window.localStorage.getItem(k);
      if (v !== null) return v;
    } catch (e) {}
    return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null;
  }
  function lsSet(k, v) {
    mem[k] = v;
    try { window.localStorage.setItem(k, v); } catch (e) {}
  }

  function newId() {
    try {
      if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    } catch (e) {}
    var b = new Uint8Array(16);
    try { window.crypto.getRandomValues(b); } catch (e) {
      for (var i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
    }
    var h = Array.prototype.map.call(b, function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
    return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
  }

  function enc(s) {
    try { return encodeURIComponent(s); } catch (e) { return ""; }
  }

  // Collapse whitespace / control chars, drop lone surrogates, cap the encoded length.
  function cleanName(v) {
    var s = String(v == null ? "" : v)
      .replace(/[\u0000-\u001f\u007f-\u009f]/g, " ")
      .replace(/[\ud800-\udbff](?![\udc00-\udfff])|(^|[^\ud800-\udbff])[\udc00-\udfff]/g, "$1")
      .replace(/\s+/g, " ")
      .trim();
    var cps = Array.from(s).slice(0, 40);
    while (cps.length && enc(cps.join("")).length > MAX_ENCODED) cps.pop();
    return cps.join("").trim();
  }

  function id() {
    var v = lsGet(KEY_ID);
    if (!v || !ID_RE.test(v)) {
      v = newId();
      lsSet(KEY_ID, v);
    }
    return v;
  }

  var PnlDevice = {
    header: DEVICE_HEADER,
    id: id,
    name: function () { return cleanName(lsGet(KEY_NAME)); },
    staff: function () { return cleanName(lsGet(KEY_STAFF)); },
    setName: function (v) { var c = cleanName(v); lsSet(KEY_NAME, c); return c; },
    setStaff: function (v) { var c = cleanName(v); lsSet(KEY_STAFF, c); return c; },
    cleanName: cleanName,
    needsSetup: function () { return !PnlDevice.name() || !PnlDevice.staff(); },
    headerValue: function () {
      var parts = ["id=" + id()];
      var n = PnlDevice.name();
      var u = PnlDevice.staff();
      if (n) parts.push("name=" + enc(n));
      if (u) parts.push("user=" + enc(u));
      return parts.join("; ");
    }
  };
  window.PnlDevice = PnlDevice;
  id(); // create the id on first load

  // ---- fetch wrapper: add the header to edge-function calls only ----
  var origFetch = window.fetch;
  if (typeof origFetch !== "function" || origFetch.__pnlWrapped) return;
  var fnOrigin = "";
  try { fnOrigin = new URL(window.SUPABASE_URL).origin; } catch (e) {}

  function urlOf(input) {
    if (typeof input === "string") return input;
    if (typeof URL !== "undefined" && input instanceof URL) return input.href;
    if (input && typeof input.url === "string") return input.url; // Request
    return input == null ? "" : String(input);
  }

  function isEdgeFunctionUrl(raw) {
    if (!fnOrigin || !raw) return false;
    try {
      var u = new URL(raw, window.location.href); // resolves "..", case, default port
      return u.origin === fnOrigin && u.pathname.indexOf("/functions/v1/") === 0;
    } catch (e) {
      return false;
    }
  }

  var wrapped = function (input, init) {
    try {
      if (window.PNL_DEVICE_HEADER !== false && isEdgeFunctionUrl(urlOf(input))) {
        var isReq = typeof Request !== "undefined" && input instanceof Request;
        // init.headers replaces a Request's headers (fetch semantics), so start from whichever wins.
        var src = init && init.headers !== undefined ? init.headers : (isReq ? input.headers : undefined);
        var h = new Headers(src || undefined); // copies plain objects, [k,v] arrays and Headers instances
        if (!h.has(DEVICE_HEADER)) {
          h.set(DEVICE_HEADER, PnlDevice.headerValue());
          init = Object.assign({}, init || {}, { headers: h });
        }
      }
    } catch (e) {
      // never break a request because of the device header
    }
    return init === undefined ? origFetch.call(window, input) : origFetch.call(window, input, init);
  };
  wrapped.__pnlWrapped = true;
  window.fetch = wrapped;
})();

// Created after the fetch wrapper, so supabase-js (which captures fetch here) also goes through it.
if (!window.__FRAMED__ && window.supabase && window.supabase.createClient) {
  window.supabaseClient = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
}
