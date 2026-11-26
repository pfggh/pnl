(function () {
  "use strict";
  if (window.__FRAMED__) return;

  var FN = window.SUPABASE_URL + "/functions/v1/app_view";

  function toLogin() { window.location.replace("index.html"); }

  function button(label, onClick) {
    var b = document.createElement("button");
    b.textContent = label;
    b.style.cssText = "padding:10px 18px;border-radius:10px;border:0;background:#6366f1;color:#fff;font:600 15px system-ui,sans-serif;cursor:pointer";
    b.onclick = onClick;
    return b;
  }

  // Never signs anyone out by itself: a failed check (network, a short auth outage) only offers
  // "Try again", plus "Sign in again" when the login was refused.
  function fail(msg, offerSignIn) {
    document.body.innerHTML = "";
    var box = document.createElement("div");
    box.style.cssText = "min-height:100vh;display:flex;flex-direction:column;gap:14px;align-items:center;justify-content:center;font:500 15px system-ui,sans-serif;color:#cbd5e1;background:#0a0f1d;text-align:center;padding:24px";
    var text = document.createElement("p");
    text.textContent = msg;
    box.appendChild(text);
    box.appendChild(button("Try again", function () { window.location.reload(); }));
    if (offerSignIn) {
      box.appendChild(button("Sign in again", async function () {
        try { await window.supabaseClient.auth.signOut({ scope: "local" }); } catch (e) { /* ignore */ }
        toLogin();
      }));
    }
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
    if (r.status === 401 || r.status === 403) return fail("Your sign-in was not accepted.", true);
    if (!r.ok) return fail("Could not load (" + r.status + ").");
    try { data = await r.json(); } catch (e) { return fail("Could not load."); }

    if (data.css) {
      var style = document.createElement("style");
      style.textContent = data.css;
      var base = document.getElementById("base-css");
      if (base && base.parentNode) base.parentNode.insertBefore(style, base.nextSibling);
      else document.head.appendChild(style);
    }
    document.body.innerHTML = data.body;
    try {
      await runInOrder(data.scripts);
    } catch (e) {
      return fail("Could not load. " + e.message);
    }
    document.dispatchEvent(new Event("DOMContentLoaded", { bubbles: true }));
  }

  start();
})();
