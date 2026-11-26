/*
 * Devices & Activity: edge-function call log by device / staff (edge function `call_log`),
 * plus the header device chip and the "who is using this device" prompt.
 *
 * Every string from the server (names, UA, err, action, fn, ip...) can be attacker-controlled,
 * so this file never builds HTML from data: all content goes in through textContent / attributes.
 */
(() => {
  const dev = window.PnlDevice;

  // ---------------------------------------------------------------- DOM helpers
  // el("td", {className, title, dataset:{...}, onclick}, child | string | number | null, ...)
  const el = (tag, props, ...children) => {
    const n = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === "className") n.className = v;
        else if (k === "dataset") Object.assign(n.dataset, v);
        else if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2), v);
        else if (k === "hidden" || k === "disabled" || k === "checked" || k === "required") n[k] = !!v;
        else n.setAttribute(k, String(v));
      }
    }
    for (const c of children) {
      if (c === undefined || c === null || c === false) continue;
      n.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return n;
  };
  const icon = (cls) => el("i", { className: cls, "aria-hidden": "true" });
  const td = (label, ...children) => el("td", { "data-label": label }, ...children);
  const tdn = (label, ...children) => el("td", { "data-label": label, className: "act-nowrap" }, ...children); // short values
  const ipSpan = (ip, title) => el("span", { className: "act-mono act-ip", title: title || str(ip) || null }, str(ip) || "—");
  const str = (v) => (v === null || v === undefined ? "" : String(v));
  const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

  // ---------------------------------------------------------------- formatting
  const fmtTime = (ts) => {
    const d = new Date(ts);
    if (!ts || Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString("en-US", {
      month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true,
    });
  };
  const relTime = (ts) => {
    const t = new Date(ts).getTime();
    if (!ts || Number.isNaN(t)) return "—";
    const s = Math.max(0, Math.round((Date.now() - t) / 1000));
    if (s < 45) return "just now";
    if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
    if (s < 86400) return `${Math.round(s / 3600)} h ago`;
    return `${Math.round(s / 86400)} d ago`;
  };
  // Relative text with the full 12-hour time on hover.
  const timeCell = (label, ts) => tdn(label, el("span", { title: ts ? fmtTime(ts) : null }, relTime(ts)));

  const shortUa = (ua) => {
    const u = str(ua);
    if (!u) return "—";
    const m = (re) => { const r = u.match(re); return r ? r[1] : null; };
    let br = null;
    let v;
    if ((v = m(/Edg(?:A|iOS)?\/(\d+)/))) br = `Edge ${v}`;
    else if ((v = m(/OPR\/(\d+)/))) br = `Opera ${v}`;
    else if ((v = m(/SamsungBrowser\/(\d+)/))) br = `Samsung ${v}`;
    else if ((v = m(/(?:Firefox|FxiOS)\/(\d+)/))) br = `Firefox ${v}`;
    else if ((v = m(/(?:Chrome|CriOS)\/(\d+)/))) br = `Chrome ${v}`;
    else if (/Safari\//.test(u) && (v = m(/Version\/(\d+)/))) br = `Safari ${v}`;
    let os = null;
    if (/iPhone/.test(u)) os = "iPhone";
    else if (/iPad/.test(u)) os = "iPad";
    else if ((v = m(/Android (\d+)/))) os = `Android ${v}`;
    else if (/Windows NT/.test(u)) os = "Windows";
    else if (/CrOS/.test(u)) os = "ChromeOS";
    else if (/Mac OS X|Macintosh/.test(u)) os = "macOS";
    else if (/Linux/.test(u)) os = "Linux";
    if (br || os) return [br, os].filter(Boolean).join(" · ");
    return u.split(/[\s;(]/)[0].slice(0, 40) || "—"; // scripts: "Deno/1.x", "python-requests/2.x", "curl/8"
  };
  const uaCell = (label, ua) => td(label, el("span", { title: str(ua) || null }, shortUa(ua)));

  const shortId = (id) => (str(id).length > 8 ? `${str(id).slice(0, 8)}…` : str(id) || "—");
  const statusClass = (s) => {
    const n = num(s);
    if (n >= 500) return "act-st act-st-5xx";
    if (n >= 400) return "act-st act-st-4xx";
    if (n >= 300) return "act-st act-st-3xx";
    if (n >= 200) return "act-st act-st-2xx";
    return "act-st act-st-0";
  };
  const errCount = (n) => el("span", { className: num(n) > 0 ? "act-err-count" : "act-zero" }, num(n));

  // ---------------------------------------------------------------- modal (identity + device edit)
  // fields: [{key, label, value, placeholder, maxlength, required, multiline}]
  // onSubmit(values) may throw; its message is shown. Returns a close() function.
  const formModal = ({ title, subtitle, fields, submitText, required, onSubmit }) => {
    const overlay = el("div", { className: "pnl-modal-overlay", role: "dialog", "aria-modal": "true" });
    const box = el("form", { className: "pnl-modal", novalidate: "novalidate" });
    const err = el("div", { className: "pnl-modal-error" });
    const inputs = {};
    box.append(el("h3", { className: "pnl-modal-title" }, title));
    if (subtitle) box.append(el("p", { className: "pnl-modal-sub" }, subtitle));
    for (const f of fields) {
      const id = `pnl-f-${f.key}`;
      const input = f.multiline
        ? el("textarea", { id, rows: 3, maxlength: f.maxlength || 300, placeholder: f.placeholder || "" })
        : el("input", { id, type: "text", maxlength: f.maxlength || 40, placeholder: f.placeholder || "", autocomplete: "off" });
      input.value = str(f.value);
      inputs[f.key] = input;
      box.append(el("label", { className: "pnl-modal-label", for: id }, f.label), input);
    }
    const close = () => {
      overlay.remove();
      document.removeEventListener("keydown", onKey);
    };
    const onKey = (e) => { if (e.key === "Escape" && !required) close(); };
    const submit = el("button", { type: "submit", className: "pill-btn pnl-modal-primary" }, icon("fa-solid fa-check"), submitText || "Save");
    const actions = el("div", { className: "pnl-modal-actions" });
    if (!required) actions.append(el("button", { type: "button", className: "pill-btn", onclick: close }, "Cancel"));
    actions.append(submit);
    box.append(err, actions);
    box.addEventListener("submit", async (e) => {
      e.preventDefault();
      err.textContent = "";
      const values = {};
      for (const f of fields) {
        values[f.key] = inputs[f.key].value;
        if (f.required && !values[f.key].trim()) {
          err.textContent = `${f.label} is required.`;
          inputs[f.key].focus();
          return;
        }
      }
      submit.disabled = true;
      try {
        await onSubmit(values);
        close();
      } catch (ex) {
        err.textContent = (ex && ex.message) || "Could not save.";
        submit.disabled = false;
      }
    });
    overlay.addEventListener("click", (e) => { if (e.target === overlay && !required) close(); });
    document.addEventListener("keydown", onKey);
    overlay.append(box);
    document.body.append(overlay);
    const first = fields.find((f) => !str(f.value)) || fields[0];
    setTimeout(() => inputs[first.key]?.focus(), 30);
    return close;
  };

  // ---------------------------------------------------------------- device chip + identity prompt
  const renderChip = () => {
    const t = document.getElementById("device-chip-text");
    const chip = document.getElementById("device-chip");
    if (!t || !dev) return;
    const name = dev.name() || "Unnamed device";
    const staff = dev.staff() || "no name";
    t.textContent = `${name} · ${staff}`;
    if (chip) chip.title = `This device: ${name}\nUsing it: ${staff}\nDevice id: ${dev.id()}\nClick to switch user.`;
  };

  const openIdentity = (required) => {
    if (!dev) return;
    formModal({
      title: required ? "Who is using this device?" : "Switch user",
      subtitle: required
        ? "Your name goes with every action you take in the panel."
        : `Current: ${dev.staff() || "no name"} on ${dev.name() || "this device"}.`,
      required,
      submitText: required ? "Continue" : "Switch",
      fields: [
        { key: "staff", label: "Your name", value: required ? dev.staff() : "", placeholder: dev.staff() || "Your name", maxlength: 40, required: true },
        { key: "device", label: "Device name", value: dev.name(), placeholder: "e.g. Front desk PC", maxlength: 40, required: true },
      ],
      onSubmit: (v) => {
        const s = dev.cleanName(v.staff);
        const d = dev.cleanName(v.device);
        if (!s) throw new Error("Your name is required.");
        if (!d) throw new Error("Device name is required.");
        dev.setStaff(s);
        dev.setName(d);
        renderChip();
      },
    });
  };

  // ---------------------------------------------------------------- API
  const api = async (body) => {
    const { data } = await window.supabaseClient.auth.getSession();
    const token = data?.session?.access_token || window.authToken;
    if (!token) throw new Error("Not logged in");
    const res = await fetch(`${window.SUPABASE_URL}/functions/v1/call_log`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || j.ok !== true) throw new Error(j.error || `call_log failed (HTTP ${res.status})`);
    return j;
  };

  // ---------------------------------------------------------------- section state
  const PAGE = 100;
  const state = {
    days: 7,
    overview: null,
    f: { device_id: "", staff: "", fn: "", session_id: "", errors_only: false, panel_only: true },
    nextBefore: null,
    listSeq: 0,
    ovSeq: 0,
  };
  const $ = (id) => document.getElementById(id);

  const showMsg = (text, type = "error") => {
    const box = $("act-message");
    if (!box) return;
    box.textContent = text;
    box.className = `message-box ${type}`;
    box.style.display = text ? "block" : "none";
  };

  const emptyRow = (tbody, cols, text) => {
    tbody.replaceChildren(el("tr", { className: "act-empty" }, el("td", { colspan: cols }, text)));
  };

  const filterBtn = (text, onclick, title) =>
    el("button", { type: "button", className: "btn-table-action btn-update", onclick, title: title || null }, icon("fa-solid fa-filter"), text);

  const focusCalls = (patch) => {
    state.f = { ...state.f, device_id: "", staff: "", fn: "", session_id: "", ...patch };
    syncFilterInputs();
    loadCalls(true);
    $("act-calls-title")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // ---------------------------------------------------------------- overview rendering
  const renderDevices = (rows) => {
    const tb = $("act-devices");
    $("act-devices-count").textContent = rows.length ? String(rows.length) : "";
    if (!rows.length) return emptyRow(tb, 9, "No devices yet. Devices appear after their first edge-function call.");
    const me = dev ? dev.id() : "";
    tb.replaceChildren(...rows.map((d) => {
      const name = str(d.name) || "Unnamed";
      const nameCell = td("Device",
        el("div", { className: "act-name" },
          el("span", { className: "act-strong" }, name),
          d.device_id === me ? el("span", { className: "act-badge act-badge-me" }, "this device") : null),
        d.label && d.reported_name && d.reported_name !== d.label
          ? el("div", { className: "act-sub" }, `calls itself “${str(d.reported_name)}”`) : null,
        d.note ? el("div", { className: "act-sub act-note" }, str(d.note)) : null,
        el("div", { className: "act-sub act-mono", title: str(d.device_id) }, shortId(d.device_id)));
      const staffCell = td("Staff",
        el("span", null, str(d.staff) || "—"),
        d.staff_override && d.reported_staff && d.reported_staff !== d.staff_override
          ? el("div", { className: "act-sub" }, `typed “${str(d.reported_staff)}”`) : null,
        num(d.staff_names) > 1 ? el("div", { className: "act-sub" }, `${num(d.staff_names)} names used`) : null);
      return el("tr", null,
        nameCell,
        staffCell,
        timeCell("Last seen", d.last_seen),
        td("Last IP", ipSpan(d.last_ip),
          num(d.ips) > 1 ? el("div", { className: "act-sub" }, `${num(d.ips)} IPs`) : null),
        uaCell("Browser / OS", d.last_ua),
        tdn("Calls", num(d.calls)),
        tdn("Errors", errCount(d.errors)),
        tdn("Sessions", num(d.sessions)),
        td("Actions", el("div", { className: "button-group act-actions" },
          filterBtn("Calls", () => focusCalls({ device_id: str(d.device_id) }), "Show this device's calls"),
          el("button", {
            type: "button", className: "btn-table-action",
            onclick: () => editDevice(d),
          }, icon("fa-solid fa-pen"), "Edit"))));
    }));
  };

  const renderStaff = (rows) => {
    const tb = $("act-staff");
    if (!rows.length) return emptyRow(tb, 6, "No staff activity in this period.");
    tb.replaceChildren(...rows.map((s) => {
      const name = str(s.staff);
      const clickable = name && name !== "(no name)";
      return el("tr", null,
        td("Staff", el("span", { className: "act-strong" }, name || "—")),
        tdn("Calls", num(s.calls)),
        tdn("Errors", errCount(s.errors)),
        tdn("Devices", num(s.devices)),
        timeCell("Last seen", s.last_seen),
        td("Actions", clickable ? filterBtn("Calls", () => focusCalls({ staff: name })) : "—"));
    }));
  };

  const renderFunctions = (rows) => {
    const tb = $("act-functions");
    if (!rows.length) return emptyRow(tb, 5, "No calls in the last 24 hours.");
    tb.replaceChildren(...rows.map((f) => el("tr", {
      className: "act-click", title: "Show this function's calls",
      onclick: () => focusCalls({ fn: str(f.fn) }),
    },
    td("Function", el("span", { className: "act-strong act-mono" }, str(f.fn))),
    tdn("Calls", num(f.calls)),
    tdn("Errors", errCount(f.errors)),
    tdn("Avg ms", f.avg_ms === null || f.avg_ms === undefined ? "—" : num(f.avg_ms)),
    timeCell("Last call", f.last_call))));
  };

  const renderNoDevice = (rows) => {
    const tb = $("act-nodev");
    $("act-nodev-count").textContent = rows.length ? String(rows.length) : "";
    if (!rows.length) return emptyRow(tb, 9, "None in this period: every logged-in call came with a device id.");
    tb.replaceChildren(...rows.map((s) => {
      const fns = Array.isArray(s.fns) ? s.fns.map(str) : [];
      return el("tr", null,
        td("Session", el("span", { className: "act-mono", title: str(s.session_id) }, shortId(s.session_id))),
        timeCell("Last seen", s.last_seen),
        timeCell("First seen", s.first_seen),
        tdn("Calls", num(s.calls)),
        tdn("Errors", errCount(s.errors)),
        td("IP", ipSpan(s.ip)),
        uaCell("Browser / OS", s.ua),
        td("Functions", el("span", { className: "act-trunc", title: fns.join(", ") }, fns.join(", ") || "—")),
        td("Actions", el("div", { className: "button-group act-actions" },
          filterBtn("Calls", () => focusCalls({ session_id: str(s.session_id) }), "Show this session's calls"))));
    }));
  };

  // Filter dropdowns are filled from the overview; a current value missing from it is kept.
  const fillSelect = (sel, allText, items, current) => {
    if (!sel) return;
    const opts = [el("option", { value: "" }, allText)];
    const seen = new Set();
    for (const it of items) {
      if (!it.value || seen.has(it.value)) continue;
      seen.add(it.value);
      opts.push(el("option", { value: it.value }, it.text));
    }
    if (current && !seen.has(current)) opts.push(el("option", { value: current }, current));
    sel.replaceChildren(...opts);
    sel.value = current || "";
  };

  const syncFilterInputs = () => {
    const o = state.overview || { devices: [], staff: [], functions: [] };
    fillSelect($("act-f-device"), "All devices",
      o.devices.map((d) => ({ value: str(d.device_id), text: `${str(d.name) || "Unnamed"}${d.staff ? ` · ${str(d.staff)}` : ""}` })),
      state.f.device_id);
    fillSelect($("act-f-staff"), "All staff",
      o.staff.filter((s) => s.staff && s.staff !== "(no name)").map((s) => ({ value: str(s.staff), text: str(s.staff) })),
      state.f.staff);
    fillSelect($("act-f-fn"), "All functions",
      o.functions.map((f) => ({ value: str(f.fn), text: str(f.fn) })).sort((a, b) => a.text.localeCompare(b.text)),
      state.f.fn);
    $("act-f-errors").checked = state.f.errors_only;
    $("act-f-panel").checked = state.f.panel_only;
    const chip = $("act-f-session");
    if (state.f.session_id) {
      chip.replaceChildren(
        el("span", null, `Session ${shortId(state.f.session_id)}`),
        el("button", {
          type: "button", className: "act-chip-x", "aria-label": "Remove session filter",
          onclick: () => { state.f.session_id = ""; syncFilterInputs(); loadCalls(true); },
        }, "×"));
      chip.title = state.f.session_id;
      chip.hidden = false;
    } else {
      chip.replaceChildren();
      chip.hidden = true;
    }
  };

  const loadOverview = async () => {
    const seq = ++state.ovSeq;
    for (const [id, cols] of [["act-devices", 9], ["act-staff", 6], ["act-functions", 5], ["act-nodev", 9]]) {
      const tb = $(id);
      if (tb && !tb.children.length) emptyRow(tb, cols, "Loading…");
    }
    try {
      const j = await api({ action: "overview", days: state.days, fn_hours: 24 });
      if (seq !== state.ovSeq) return;
      const o = j.overview || {};
      state.overview = {
        devices: Array.isArray(o.devices) ? o.devices : [],
        staff: Array.isArray(o.staff) ? o.staff : [],
        sessions_without_device: Array.isArray(o.sessions_without_device) ? o.sessions_without_device : [],
        functions: Array.isArray(o.functions) ? o.functions : [],
      };
      renderDevices(state.overview.devices);
      renderStaff(state.overview.staff);
      renderFunctions(state.overview.functions);
      renderNoDevice(state.overview.sessions_without_device);
      syncFilterInputs();
    } catch (e) {
      if (seq !== state.ovSeq) return;
      showMsg(`Could not load the overview: ${e.message}`);
      for (const [id, cols] of [["act-devices", 9], ["act-staff", 6], ["act-functions", 5], ["act-nodev", 9]]) {
        const tb = $(id);
        if (tb) emptyRow(tb, cols, "—");
      }
    }
  };

  // ---------------------------------------------------------------- call list
  const callRow = (c) => {
    const status = c.status === null || c.status === undefined ? "—" : num(c.status);
    const sessionBits = !c.device_id && c.session_id
      ? el("div", { className: "act-sub act-mono", title: str(c.session_id) }, `session ${shortId(c.session_id)}`) : null;
    return el("tr", { className: num(c.status) >= 400 ? "act-row-err" : null },
      tdn("Time", el("span", { title: str(c.ts) }, fmtTime(c.ts))),
      td("Function", el("span", { className: "act-strong act-mono" }, str(c.fn))),
      td("Action", str(c.action) || (c.method && c.method !== "POST" ? str(c.method) : "—")),
      tdn("Status", el("span", { className: statusClass(c.status) }, status)),
      tdn("ms", c.ms === null || c.ms === undefined ? "—" : num(c.ms)),
      td("Device",
        c.device_id
          ? el("button", {
            type: "button", className: "act-link", title: str(c.device_id),
            onclick: () => focusCalls({ device_id: str(c.device_id) }),
          }, str(c.device_name) || shortId(c.device_id))
          : el("span", { className: "act-muted", title: str(c.key_kind) || null }, c.role ? str(c.role) : "—"),
        sessionBits),
      td("Staff",
        c.staff
          ? el("button", { type: "button", className: "act-link", onclick: () => focusCalls({ staff: str(c.staff) }) }, str(c.staff))
          : "—"),
      td("IP", ipSpan(c.ip, [str(c.ip), str(c.ua)].filter(Boolean).join("\n"))),
      td("Error", c.err ? el("span", { className: "act-trunc act-err", title: str(c.err) }, str(c.err)) : ""));
  };

  const loadCalls = async (reset) => {
    const seq = ++state.listSeq;
    const tb = $("act-calls");
    const more = $("act-more");
    if (reset) {
      state.nextBefore = null;
      emptyRow(tb, 9, "Loading…");
      more.hidden = true;
    } else {
      more.disabled = true;
    }
    const body = { action: "list", limit: PAGE, errors_only: state.f.errors_only, panel_only: state.f.panel_only };
    for (const k of ["device_id", "staff", "fn", "session_id"]) if (state.f[k]) body[k] = state.f[k];
    if (!reset && state.nextBefore) body.before_id = state.nextBefore;
    try {
      const j = await api(body);
      if (seq !== state.listSeq) return;
      const rows = Array.isArray(j.calls) ? j.calls : [];
      if (reset) {
        if (!rows.length) emptyRow(tb, 9, "No calls match these filters.");
        else tb.replaceChildren(...rows.map(callRow));
      } else {
        tb.append(...rows.map(callRow));
      }
      state.nextBefore = j.next_before_id || null;
      more.hidden = !state.nextBefore;
    } catch (e) {
      if (seq !== state.listSeq) return;
      if (reset) emptyRow(tb, 9, "—");
      showMsg(`Could not load calls: ${e.message}`);
    } finally {
      if (seq === state.listSeq) more.disabled = false;
    }
  };

  // ---------------------------------------------------------------- device edit (owner)
  const editDevice = (d) => {
    formModal({
      title: "Edit device",
      subtitle: `Device ${shortId(d.device_id)}${d.reported_name ? ` · calls itself “${str(d.reported_name)}”` : ""}. Empty = use what the device reports.`,
      submitText: "Save",
      fields: [
        { key: "label", label: "Device name", value: str(d.label), placeholder: str(d.reported_name) || "e.g. Front desk PC", maxlength: 60 },
        { key: "staff", label: "Staff using it", value: str(d.staff_override), placeholder: str(d.reported_staff) || "Staff name", maxlength: 60 },
        { key: "note", label: "Note", value: str(d.note), placeholder: "Optional", maxlength: 300, multiline: true },
      ],
      onSubmit: async (v) => {
        await api({ action: "set_device", device_id: str(d.device_id), label: v.label.trim(), staff: v.staff.trim(), note: v.note.trim() });
        showMsg("Device saved.", "success");
        await loadOverview();
      },
    });
  };

  // ---------------------------------------------------------------- wiring
  let wired = false;
  const wire = () => {
    if (wired) return;
    wired = true;
    $("act-refresh")?.addEventListener("click", () => refresh());
    $("act-days")?.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-days]");
      if (!b) return;
      const days = Number(b.dataset.days);
      if (![1, 7, 30].includes(days) || days === state.days) return;
      state.days = days;
      document.querySelectorAll("#act-days button").forEach((x) => x.classList.toggle("active", x === b));
      loadOverview();
    });
    const onFilter = () => {
      state.f.device_id = $("act-f-device").value;
      state.f.staff = $("act-f-staff").value;
      state.f.fn = $("act-f-fn").value;
      state.f.errors_only = $("act-f-errors").checked;
      state.f.panel_only = $("act-f-panel").checked;
      loadCalls(true);
    };
    for (const id of ["act-f-device", "act-f-staff", "act-f-fn", "act-f-errors", "act-f-panel"]) {
      $(id)?.addEventListener("change", onFilter);
    }
    $("act-f-clear")?.addEventListener("click", () => {
      state.f = { device_id: "", staff: "", fn: "", session_id: "", errors_only: false, panel_only: true };
      syncFilterInputs();
      loadCalls(true);
    });
    $("act-more")?.addEventListener("click", () => loadCalls(false));
  };

  const refresh = () => {
    showMsg("");
    loadOverview();
    loadCalls(true);
  };

  window.Activity = {
    open: () => {
      wire();
      refresh();
    },
    refresh,
  };

  // ---------------------------------------------------------------- on load
  document.addEventListener("DOMContentLoaded", () => {
    renderChip();
    $("device-chip")?.addEventListener("click", () => openIdentity(false));
    if (dev && dev.needsSetup()) openIdentity(true);
  });
})();
