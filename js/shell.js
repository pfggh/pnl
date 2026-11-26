/*
 * Panel shell. panel.html on the public site is blank: the panel's page and scripts are handed out by
 * the pnl_ui edge function, only to the signed-in admin login. Edit the panel in app/ (not published,
 * see _config.yml) and deploy it with ~/Projects/ui_gate/deploy.sh pnl.
 *
 * Steps: no session -> sign-in page. Otherwise fetch {body, scripts} with the session token, put the
 * body in the page, run the scripts in order (as blob: URLs, allowed by the page's CSP), then fire
 * DOMContentLoaded again, because the panel scripts start from that event.
 */
(function () {
  "use strict";
  if (window.__FRAMED__) return;

  var FN = window.SUPABASE_URL + "/functions/v1/pnl_ui";

  function toLogin() { window.location.replace("index.html"); }

  function fail(msg) {
    var overlay = document.getElementById("launch-overlay");
    if (overlay) overlay.remove();
    var box = document.createElement("div");
    box.style.cssText = "min-height:100vh;display:flex;flex-direction:column;gap:14px;align-items:center;justify-content:center;font:500 15px system-ui,sans-serif;color:#cbd5e1;background:#0a0f1d;text-align:center;padding:24px";
    box.textContent = msg;
    var retry = document.createElement("button");
    retry.textContent = "Try again";
    retry.style.cssText = "padding:10px 18px;border-radius:10px;border:0;background:#6366f1;color:#fff;font:600 15px system-ui,sans-serif;cursor:pointer";
    retry.onclick = function () { window.location.reload(); };
    box.appendChild(retry);
    document.body.appendChild(box);
  }

  function runInOrder(scripts) {
    return scripts.reduce(function (chain, s) {
      return chain.then(function () {
        return new Promise(function (resolve, reject) {
          var url = URL.createObjectURL(new Blob([s.code + "\n//# sourceURL=" + s.name], { type: "text/javascript" }));
          var el = document.createElement("script");
          el.src = url;
          el.onload = function () { URL.revokeObjectURL(url); resolve(); };
          el.onerror = function () { reject(new Error("script failed: " + s.name)); };
          document.body.appendChild(el);
        });
      });
    }, Promise.resolve());
  }

  async function start() {
    var res, data;
    try {
      res = await window.supabaseClient.auth.getSession();
    } catch (e) {
      return toLogin();
    }
    var session = res && res.data && res.data.session;
    if (!session) return toLogin();

    var r;
    try {
      r = await fetch(FN, { headers: { Authorization: "Bearer " + session.access_token, apikey: window.SUPABASE_ANON_KEY } });
    } catch (e) {
      return fail("Could not load. Check the connection.");
    }
    if (r.status === 401 || r.status === 403) {
      try { await window.supabaseClient.auth.signOut(); } catch (e) { /* ignore */ }
      return toLogin();
    }
    if (!r.ok) return fail("Could not load (" + r.status + ").");
    try { data = await r.json(); } catch (e) { return fail("Could not load."); }

    // the launch overlay is part of the panel body too; swap the shell's for it
    document.body.innerHTML = data.body;
    try {
      await runInOrder(data.scripts);
    } catch (e) {
      return fail("Could not load the panel. " + e.message);
    }
    document.dispatchEvent(new Event("DOMContentLoaded", { bubbles: true }));
  }

  start();
})();
