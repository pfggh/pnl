window.Accounts = (() => {
  // Element references
  const spinnerAccs = document.getElementById("spinner-accs");
  const messageBoxAccs = document.getElementById("message-box-accs");
  const addAccForm = document.getElementById("add-acc-form");
  const addAccBtn = document.getElementById("add-acc-btn");
  const accEmail = document.getElementById("acc-email");
  const accPass = document.getElementById("acc-pass");
  const accountsViewSelector = document.getElementById("accounts-view-selector");
  const accountsIssuesTitle = document.getElementById("accounts-issues-title");
  const accountsIssuesTable = document.getElementById("accounts-issues-table");
  const accountsIssuesTableHead = accountsIssuesTable.querySelector("thead");
  const accountsIssuesTableBody = accountsIssuesTable.querySelector("tbody");
  const accService = document.getElementById("acc-service");
  const link1El = document.getElementById("link1");
  const link2El = document.getElementById("link2");
  const link3El = document.getElementById("link3");
  const link4El = document.getElementById("link4");
  const link5El = document.getElementById("link5");
  const anghamiLinksDiv = document.getElementById("anghami-links");
  const gpt2faWrap = document.getElementById("gpt-2fa-wrap");
  const acc2fa = document.getElementById("acc-2fa");
  const linkInputs = anghamiLinksDiv.querySelectorAll("input");

  const accTableSearch = document.getElementById("acc-table-search");
  const cancelModal = document.getElementById("cancel-modal");
  const modalContent = document.getElementById("modal-content");

  const bindHoldToSkip = (button, onConfirm) => {
    let t = null;
    let elapsed = 0;
    const total = 1200; // 1.2s hold
    const stepMs = 50;

    let progress = button.querySelector(".hold-progress");
    if (!progress) {
      progress = document.createElement("span");
      progress.className = "hold-progress";
      button.appendChild(progress);
    }

    const start = (e) => {
      if (e) e.preventDefault();
      if (t) return;
      button.classList.add("holding");
      t = setInterval(() => {
        elapsed += stepMs;
        const pct = Math.min(100, (elapsed / total) * 100);
        progress.style.width = pct + "%";
        if (elapsed >= total) {
          clearInterval(t);
          t = null;
          progress.style.width = "0%";
          button.classList.remove("holding");
          elapsed = 0;
          onConfirm();
        }
      }, stepMs);
    };

    const stop = () => {
      if (t) {
        clearInterval(t);
        t = null;
      }
      progress.style.width = "0%";
      button.classList.remove("holding");
      elapsed = 0;
    };

    button.addEventListener("mousedown", start);
    button.addEventListener("mouseup", stop);
    button.addEventListener("mouseleave", stop);
    button.addEventListener("touchstart", start, { passive: false });
    button.addEventListener("touchend", stop);
    button.addEventListener("touchcancel", stop);
  };

  // ChatGPT account status (gpt_accs.status). Only exactly "active" is sold / used for replacements /
  // counted as stock; any other text (hidden, banned, review, a note...) takes the account out of use.
  // Its customers keep their links; staff move them with Replace when they write in.
  // Written only through save_gpt_token { action: "set_status", email, status }.
  const STATUS_PRESETS = [
    { status: "active", label: "Active", icon: "fa-solid fa-circle-check" },
    { status: "hidden", label: "Hidden", icon: "fa-solid fa-eye-slash" },
    { status: "banned", label: "Banned", icon: "fa-solid fa-ban" }
  ];
  const MAX_STATUS_LEN = 60;

  // Older fetchpendingpayment responses (before gpt_accs.status) only carried the hidden flags.
  const accStatusOf = (row) => {
    const s = row && typeof row.status === "string" ? row.status.trim() : "";
    if (s) return s;
    return row && (row.hidden === true || row.token_skipped === true || row.tag === "hidden") ? "hidden" : "active";
  };

  const setAccountStatus = async (email, rawStatus, buttonElement = null) => {
    const cleanEmail = (email || "").trim().toLowerCase();
    let status = String(rawStatus || "").trim().slice(0, MAX_STATUS_LEN);
    if (status.toLowerCase() === "active") status = "active"; // only the exact lowercase word counts
    if (!cleanEmail || !status) return;

    clearMessageAccs();
    showSpinnerAccs(true);
    try {
      const token = await getAuthToken();
      const res = await fetch(`${window.SUPABASE_URL}/functions/v1/save_gpt_token`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({ action: "set_status", email: cleanEmail, status })
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || j.error) throw new Error(j.error || `Could not set status (HTTP ${res.status})`);

      showMessageAccs(
        status === "active"
          ? `Account ${cleanEmail} is active again (back in stock).`
          : `Account ${cleanEmail} set to "${status}": out of stock. Its customers keep their links.`,
        "success"
      );

      const tr = buttonElement ? buttonElement.closest("tr") : null;
      if (!tr) {
        fetchAccountsOrIssues(accountsViewSelector?.value || "custom_domain_accounts");
        return;
      }
      const inHiddenView = (accountsViewSelector?.value || "") === "hidden_accounts";
      const stillBelongs = inHiddenView ? status !== "active" : status === "active";
      if (stillBelongs) {
        renderStatusControls(tr, cleanEmail, status); // e.g. hidden -> banned inside the non-active view
        return;
      }
      // Row leaves this view: smooth slide/fade
      tr.style.transition = "all 0.25s ease";
      tr.style.opacity = "0";
      tr.style.transform = "translateX(20px)";
      setTimeout(() => {
        tr.remove();
        if (accountsIssuesTableBody && accountsIssuesTableBody.querySelectorAll("tr").length === 0) {
          accountsIssuesTableBody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding:40px; color:var(--text-muted); font-size:0.92rem;"><i class="fa-solid fa-inbox" style="font-size:1.8rem; display:block; margin-bottom:10px; opacity:0.5;"></i>No accounts in this view.</td></tr>`;
        }
      }, 250);
    } catch (err) {
      console.error("setAccountStatus error:", err);
      showMessageAccs(`Error setting status: ${err.message}`, "error");
    } finally {
      showSpinnerAccs(false);
    }
  };

  const statusBadgeHtml = (status) => {
    const isActive = status === "active";
    return `<span class="acc-status-badge${isActive ? "" : " inactive"}" title="${isActive ? "In stock: sold and used for replacements" : "Not active: never sold or used for replacements"}">${escapeHtml(status)}</span>`;
  };

  // Status badge in the Account cell + quick buttons in the Actions cell. Preset buttons are
  // hold-to-confirm (like the old Hold to Skip); Custom asks for the text.
  const renderStatusControls = (tr, email, status) => {
    tr.dataset.status = status;
    const badgeSlot = tr.querySelector(".acc-status-slot");
    if (badgeSlot) badgeSlot.innerHTML = statusBadgeHtml(status);

    const cell = tr.querySelector(".acc-status-actions");
    if (!cell) return;
    const safeEm = escapeHtml(email);
    cell.innerHTML = STATUS_PRESETS.map(p => {
      const current = p.status === status;
      return `<button type="button" class="btn-table-action btn-hold-skip acc-status-btn acc-status-${p.status}${current ? " current" : ""}" data-email="${safeEm}" data-status="${p.status}" ${current ? "disabled" : ""} title="${current ? `Already ${p.status}` : `Hold to set status: ${p.status}`}">
          <i class="${p.icon}"></i> ${p.label}
        </button>`;
    }).join("") + `<button type="button" class="btn-table-action acc-status-custom" data-email="${safeEm}" title="Set any other status text (anything except active takes the account out of stock)">
          <i class="fa-solid fa-pen"></i> Custom
        </button>`;

    cell.querySelectorAll(".acc-status-btn:not([disabled])").forEach(btn => {
      bindHoldToSkip(btn, () => setAccountStatus(btn.dataset.email, btn.dataset.status, btn));
    });
  };

  // Track accounts where the user clicked to reveal 2FA:
  // Map of rowId -> { secret, cellId, codeSpanId, ringProgressId, ringTextId, btnCopyId, lastPeriod }
  const activeRevealed2FA = new Map();
  let totpTickerInterval = null;

  const filterAccountsTable = () => {
    if (!accTableSearch) return;
    const query = accTableSearch.value.toLowerCase().trim();
    const rows = accountsIssuesTableBody.querySelectorAll("tr");
    rows.forEach(tr => {
      const cells = Array.from(tr.querySelectorAll("td"));
      if (cells.length === 1 && cells[0].getAttribute("colspan")) {
        return;
      }
      const text = cells.map(td => td.textContent.toLowerCase()).join(" ");
      const match = text.includes(query);
      tr.style.display = match ? "" : "none";
    });
  };

  if (accTableSearch) {
    accTableSearch.addEventListener("input", filterAccountsTable);
  }

  const showSpinnerAccs = (show = true) => {
    if (spinnerAccs) spinnerAccs.style.display = show ? "block" : "none";
  };
  const showMessageAccs = (text, type = "success") => {
    if (messageBoxAccs) {
      messageBoxAccs.textContent = text;
      messageBoxAccs.className = "message-box " + type;
      messageBoxAccs.style.display = "block";
    }
  };
  const clearMessageAccs = () => {
    if (messageBoxAccs) {
      messageBoxAccs.textContent = "";
      messageBoxAccs.className = "message-box";
      messageBoxAccs.style.display = "none";
    }
  };

  const escapeHtml = (str) => {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  };

  const getAuthToken = async () => {
    try {
      if (window.supabaseClient?.auth) {
        const { data: { session } } = await window.supabaseClient.auth.getSession();
        if (session?.access_token) {
          window.authToken = session.access_token;
          return session.access_token;
        }
      }
      return window.authToken;
    } catch {
      return window.authToken;
    }
  };

  // =========================================================================
  // STANDARD RFC 6238 TOTP ENGINE (Using native Web Crypto API)
  // Exact match to standard Google Authenticator / OpenAI 2FA specification
  // =========================================================================

  function base32ToBytes(base32) {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    let bits = 0;
    let value = 0;
    const bytes = [];
    for (let i = 0; i < base32.length; i++) {
      const idx = alphabet.indexOf(base32[i].toUpperCase());
      if (idx === -1) continue;
      value = (value << 5) | idx;
      bits += 5;
      if (bits >= 8) {
        bytes.push((value >>> (bits - 8)) & 255);
        bits -= 8;
      }
    }
    return new Uint8Array(bytes);
  }

  async function generateTOTP(secret, offsetSeconds = 0) {
    try {
      if (!secret) return "—";
      const base32 = secret.replace(/\s/g, "").toUpperCase();
      const keyBytes = base32ToBytes(base32);
      if (keyBytes.length === 0) return "—";

      const epoch = Math.floor(Date.now() / 1000) + offsetSeconds;
      const time = Math.floor(epoch / 30);

      // RFC 4226: 8-byte big-endian counter in slot 4
      const timeBuffer = new ArrayBuffer(8);
      const view = new DataView(timeBuffer);
      view.setUint32(4, time, false); // explicit big-endian

      const cryptoKey = await window.crypto.subtle.importKey(
        "raw",
        keyBytes,
        { name: "HMAC", hash: { name: "SHA-1" } },
        false,
        ["sign"]
      );

      const signature = await window.crypto.subtle.sign("HMAC", cryptoKey, timeBuffer);
      const hmac = new Uint8Array(signature);
      const offset = hmac[hmac.length - 1] & 0xf;
      const binary =
        ((hmac[offset] & 0x7f) << 24) |
        ((hmac[offset + 1] & 0xff) << 16) |
        ((hmac[offset + 2] & 0xff) << 8) |
        (hmac[offset + 3] & 0xff);

      return (binary % 1000000).toString().padStart(6, "0");
    } catch (err) {
      console.error("Error generating TOTP:", err);
      return "Error";
    }
  }

  // Ring circumference for r=11: 2 * Math.PI * 11 ≈ 69.115
  const CIRCUMFERENCE = 69.115;

  // Real-time ticker: ONLY runs for rows currently revealed by clicking!
  function startTotpTicker() {
    if (totpTickerInterval) return;

    totpTickerInterval = setInterval(async () => {
      if (activeRevealed2FA.size === 0) {
        clearInterval(totpTickerInterval);
        totpTickerInterval = null;
        return;
      }

      const epoch = Math.floor(Date.now() / 1000);
      const secsLeft = 30 - (epoch % 30);
      const period = Math.floor(epoch / 30);
      const offset = CIRCUMFERENCE * (1 - (secsLeft / 30));

      // Global header countdown
      const globalCountSpans = document.querySelectorAll(".totp-countdown-global");
      globalCountSpans.forEach(span => {
        span.textContent = `${secsLeft}s`;
        span.style.color = secsLeft <= 5 ? "#ef4444" : "#10b981";
      });

      for (const [rowId, item] of activeRevealed2FA.entries()) {
        const ringProg = document.getElementById(item.ringProgressId);
        const ringTxt = document.getElementById(item.ringTextId);
        const codeEl = document.getElementById(item.codeSpanId);
        const copyBtn = document.getElementById(item.btnCopyId);

        // If row is no longer in DOM, remove it
        if (!codeEl) {
          activeRevealed2FA.delete(rowId);
          continue;
        }

        if (ringProg) {
          ringProg.style.strokeDashoffset = offset;
          if (secsLeft <= 5) {
            ringProg.className.baseVal = "totp-ring-progress danger";
          } else if (secsLeft <= 10) {
            ringProg.className.baseVal = "totp-ring-progress warning";
          } else {
            ringProg.className.baseVal = "totp-ring-progress";
          }
        }

        if (ringTxt) {
          ringTxt.textContent = `${secsLeft}`;
          ringTxt.className = secsLeft <= 5 ? "totp-ring-text danger" : "totp-ring-text";
        }

        // Period changed -> re-calculate fresh code
        if (item.lastPeriod !== period) {
          item.lastPeriod = period;
          const freshCode = await generateTOTP(item.secret);
          if (codeEl) {
            codeEl.textContent = freshCode;
            codeEl.dataset.copy = freshCode;
          }
          if (copyBtn) copyBtn.dataset.code = freshCode;
        }
      }
    }, 1000);
  }

  // Handle user clicking "Get Code" on an account
  async function revealAndCopy2FA(rowId, secret, btnEl) {
    if (!secret) return;

    btnEl.disabled = true;
    btnEl.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Calculating...`;

    try {
      const epoch = Math.floor(Date.now() / 1000);
      const secsLeft = 30 - (epoch % 30);
      const period = Math.floor(epoch / 30);
      const code = await generateTOTP(secret);

      // Auto-copy directly to user clipboard immediately
      if (code && code !== "—") {
        await navigator.clipboard.writeText(code);
        showMessageAccs(`Copied code ${code} to clipboard!`, "success");
      }

      const cell = btnEl.closest(".td-totp-cell");
      if (!cell) return;

      const codeSpanId = `code-${rowId}`;
      const ringProgressId = `ring-prog-${rowId}`;
      const ringTextId = `ring-txt-${rowId}`;
      const btnCopyId = `btn-copy-${rowId}`;

      const offset = CIRCUMFERENCE * (1 - (secsLeft / 30));

      cell.innerHTML = `
        <div class="totp-chip">
          <!-- Animated SVG Ring Timer -->
          <div class="totp-ring-box" title="Validity countdown">
            <svg class="totp-ring-svg" viewBox="0 0 28 28">
              <circle class="totp-ring-bg" cx="14" cy="14" r="11"></circle>
              <circle id="${ringProgressId}" class="totp-ring-progress ${secsLeft <= 5 ? 'danger' : (secsLeft <= 10 ? 'warning' : '')}" cx="14" cy="14" r="11" stroke-dasharray="69.115" style="stroke-dashoffset: ${offset};"></circle>
            </svg>
            <span id="${ringTextId}" class="totp-ring-text ${secsLeft <= 5 ? 'danger' : ''}">${secsLeft}</span>
          </div>

          <!-- Calculated Code (Clickable) -->
          <span id="${codeSpanId}" class="totp-code-display" title="Click to copy code" data-copy="${code}">
            ${code}
          </span>

          <!-- Copy Icon Button -->
          <button id="${btnCopyId}" class="btn-copy-chip copy-totp-icon-btn just-copied" data-row-id="${rowId}" data-secret="${secret}" data-code="${code}" title="Copy Code">
            <i class="fa-solid fa-check"></i>
          </button>
        </div>
      `;

      // Revert button icon from checkmark to copy icon after 1.8s
      setTimeout(() => {
        const cBtn = document.getElementById(btnCopyId);
        if (cBtn) {
          cBtn.classList.remove("just-copied");
          cBtn.innerHTML = `<i class="fa-regular fa-copy"></i>`;
        }
      }, 1800);

      // Register into active map so it updates time left & flips when 30s elapsed
      activeRevealed2FA.set(rowId, {
        secret,
        codeSpanId,
        ringProgressId,
        ringTextId,
        btnCopyId,
        lastPeriod: period
      });

      startTotpTicker();

    } catch (e) {
      console.error("Failed to calculate 2FA:", e);
      btnEl.disabled = false;
      btnEl.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> Error`;
    }
  }

  // 2FA secret for a new ChatGPT account: base32 (spaces ignored) or an otpauth:// URI.
  // Returns "" when empty, null when it does not look like a TOTP secret.
  function normalize2faKey(raw) {
    let v = String(raw || "").trim();
    if (!v) return "";
    if (/^otpauth:\/\//i.test(v)) {
      try {
        v = new URL(v).searchParams.get("secret") || "";
      } catch {
        return null;
      }
    }
    v = v.replace(/[\s-]/g, "").toUpperCase().replace(/=+$/, "");
    return /^[A-Z2-7]{16,}$/.test(v) ? v : null;
  }

  function toggleAnghamiLinks() {
    if (gpt2faWrap) {
      const isGpt = accService && accService.value === "chatGPT";
      gpt2faWrap.style.display = isGpt ? "block" : "none";
      if (!isGpt && acc2fa) acc2fa.value = "";
    }
    if (accService && anghamiLinksDiv) {
      if (accService.value === "Anghami") {
        anghamiLinksDiv.style.display = "block";
      } else {
        anghamiLinksDiv.style.display = "none";
        linkInputs.forEach(input => input.value = "");
      }
    }
  }

  if (accService) {
    accService.addEventListener("change", toggleAnghamiLinks);
  }

  // Mark issue as fixed
  const markAsFixed = async (id) => {
    clearMessageAccs();
    showSpinnerAccs(true);
    try {
      const token = await getAuthToken();
      const response = await fetch(window.SUPABASE_URL + "/functions/v1/markasfixed", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({ id })
      });
      const json = await response.json();
      if (json.error) throw new Error(json.error);
      if (json.success) {
        showMessageAccs(`Issue #${id} marked as fixed!`, "success");
        const view = accountsViewSelector.value;
        const btn = accountsIssuesTableBody.querySelector(`button.mark-fixed-btn[data-id="${id}"]`);
        if (btn) {
          if (view === "fetchunfixed") {
            btn.closest("tr")?.remove();
          } else if (view === "fetchissues") {
            const tr = btn.closest("tr");
            if (tr && tr.cells && tr.cells.length >= 5) {
              tr.cells[2].textContent = "Yes";
              tr.cells[4].innerHTML = "";
            }
          }
        }
      }
    } catch (err) {
      console.error("Error marking issue as fixed:", err);
      showMessageAccs("Error marking issue as fixed.", "error");
    } finally {
      showSpinnerAccs(false);
    }
  };

  // Delete an account (when used=0)
  const deleteAcc = async (email) => {
    clearMessageAccs();
    showSpinnerAccs(true);
    try {
      const token = await getAuthToken();
      const response = await fetch(window.SUPABASE_URL + "/functions/v1/delete_acc", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({ email })
      });
      const json = await response.json();
      if (json.error) throw new Error(json.error);
      if (json.success) {
        showMessageAccs(`Account ${email} deleted!`, "success");
        const btn = accountsIssuesTableBody.querySelector(`button.delete-acc-btn[data-email="${email}"]`);
        if (btn) btn.closest("tr")?.remove();
      }
    } catch (err) {
      console.error("Error deleting account:", err);
      showMessageAccs("Error deleting account.", "error");
    } finally {
      showSpinnerAccs(false);
    }
  };

  // =========================================================================
  // ANGHAMI TOKENS (missing SSS): family owner accounts under 11 months old with no valid SSS cookie.
  // Read and written only through the anghami_tokens edge function; token values are never returned.
  // =========================================================================
  const SSS_RE = /^ns[0-9]{6,12}_[A-Za-z0-9]{32}$/;
  const SSS_FORMAT_HINT = "Expected ns + 6-12 digits + _ + 32 letters/digits";
  let anghamiTokensCount = 0;

  // Same cleanup as the anghami_tokens edge function: strip whitespace / quotes / ";" at both ends,
  // a leading "sss=" (any case, spaces around "="), then the edges again.
  const SSS_EDGES = /^[\s"';]+|[\s"';]+$/g;
  const normalizeSss = (raw) =>
    String(raw || "").replace(SSS_EDGES, "").replace(/^sss\s*=\s*/i, "").replace(SSS_EDGES, "");

  const anghamiTokensEmptyRow = () =>
    `<tr><td colspan="7" style="text-align:center; padding:40px; color:var(--text-muted); font-size:0.92rem;"><i class="fa-solid fa-circle-check" style="font-size:1.8rem; display:block; margin-bottom:10px; opacity:0.5;"></i>Every Anghami account under 11 months has a valid SSS.</td></tr>`;

  const renderAnghamiTokensTitle = (cutoffMonths = 11) => {
    accountsIssuesTitle.innerHTML = `<span>Anghami Tokens</span><span class="sss-count-pill" id="sss-missing-count">${anghamiTokensCount}</span><span style="font-size:0.82rem; font-weight:normal; color:var(--text-muted); margin-left:12px;">Accounts added in the last ${escapeHtml(cutoffMonths)} months with no valid SSS. Paste the owner's sss cookie and press Add (or Enter).</span>`;
  };

  const fmtShortDate = (v) => {
    if (!v) return "—";
    const d = new Date(v);
    if (isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  };

  // Live hint + button state for one row's SSS input.
  const updateSssInputState = (input) => {
    const tr = input.closest("tr");
    if (!tr) return;
    const btn = tr.querySelector(".sss-add-btn");
    const hint = tr.querySelector(".sss-hint");
    const raw = input.value;
    const val = normalizeSss(raw);
    const ok = SSS_RE.test(val);
    if (btn && !btn.dataset.busy) btn.disabled = !ok;
    input.classList.toggle("sss-valid", ok);
    input.classList.toggle("sss-invalid", !ok && raw.trim() !== "");
    if (!hint) return;
    if (!raw.trim()) {
      hint.className = "sss-hint";
      hint.textContent = "";
    } else if (ok) {
      hint.className = "sss-hint ok";
      hint.textContent = `Format OK · user id ${val.slice(2, val.indexOf("_"))}`;
    } else {
      hint.className = "sss-hint bad";
      hint.textContent = `Not a valid SSS. ${SSS_FORMAT_HINT}.`;
    }
  };

  const submitSss = async (tr) => {
    if (!tr) return;
    const input = tr.querySelector(".sss-input");
    const btn = tr.querySelector(".sss-add-btn");
    const hint = tr.querySelector(".sss-hint");
    const email = tr.dataset.email || "";
    const sss = normalizeSss(input ? input.value : "");
    if (!email || !SSS_RE.test(sss) || (btn && btn.dataset.busy)) return;

    clearMessageAccs();
    const oldBtnHtml = btn ? btn.innerHTML : "";
    if (btn) {
      btn.dataset.busy = "1";
      btn.disabled = true;
      btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Saving...`;
    }
    if (input) input.disabled = true;

    try {
      const token = await getAuthToken();
      const res = await fetch(`${window.SUPABASE_URL}/functions/v1/anghami_tokens`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({ action: "set", email, sss })
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || j.ok !== true) {
        let msg = j.error || `Could not save the SSS (HTTP ${res.status})`;
        if (j.code === "owner_taken" && j.other_email) msg += ` (already saved for ${j.other_email})`;
        throw new Error(msg);
      }

      showMessageAccs(
        `SSS ${j.replaced ? "replaced" : "saved"} for ${j.email || email}${j.owner_id ? ` (user id ${j.owner_id})` : ""}.`,
        "success"
      );
      if (input) input.value = "";

      // Row leaves this view: same slide/fade as the status rows
      tr.style.transition = "all 0.25s ease";
      tr.style.opacity = "0";
      tr.style.transform = "translateX(20px)";
      setTimeout(() => {
        tr.remove();
        anghamiTokensCount = Math.max(0, anghamiTokensCount - 1);
        const pill = document.getElementById("sss-missing-count");
        if (pill) pill.textContent = String(anghamiTokensCount);
        if (accountsIssuesTableBody && accountsIssuesTableBody.querySelectorAll("tr").length === 0) {
          accountsIssuesTableBody.innerHTML = anghamiTokensEmptyRow();
        }
      }, 250);
    } catch (err) {
      console.error("submitSss error:", err.message);
      if (hint) {
        hint.className = "sss-hint bad";
        hint.textContent = err.message;
      }
      if (btn) {
        delete btn.dataset.busy;
        btn.innerHTML = oldBtnHtml;
        btn.disabled = !SSS_RE.test(normalizeSss(input ? input.value : ""));
      }
      if (input) {
        input.disabled = false;
        input.focus();
      }
    }
  };

  const renderAnghamiTokens = (json) => {
    const rows = Array.isArray(json.accounts) ? json.accounts : [];
    anghamiTokensCount = rows.length;
    renderAnghamiTokensTitle(json.cutoff_months ?? 11);

    accountsIssuesTable.classList.add("accounts-table");
    accountsIssuesTableHead.innerHTML = `
      <tr>
        <th style="width: 21%;">Email <button class="sort-btn" data-column="0">↕️</button></th>
        <th style="width: 11%;">Password</th>
        <th style="width: 11%;">Mail pass</th>
        <th style="width: 10%;">Added</th>
        <th style="width: 10%;">Customers</th>
        <th style="width: 9%;">Status</th>
        <th style="width: 28%;">SSS</th>
      </tr>`;

    if (rows.length === 0) {
      accountsIssuesTableBody.innerHTML = anghamiTokensEmptyRow();
      return;
    }

    rows.forEach((row) => {
      const em = String(row.email || "").trim();
      const safeEm = escapeHtml(em);
      const safePass = escapeHtml(row.pass ?? "");
      const safeMailPass = escapeHtml(row.hotmail_pass ?? "");
      const days = Number.isFinite(Number(row.days_left)) ? Number(row.days_left) : null;
      const daysCls = days === null ? "" : (days <= 30 ? " danger" : (days <= 60 ? " warning" : ""));
      const subs = Number(row.active_subs) || 0;
      const links = Number(row.links) || 0;
      const free = Number(row.free_links) || 0;
      const isInvalid = row.reason === "invalid";
      const statusTitle = isInvalid
        ? `Token marked invalid${row.invalid_at ? " on " + fmtShortDate(row.invalid_at) : ""}${row.invalid_note ? ": " + row.invalid_note : ""}`
        : "No SSS stored for this account";

      const passCell = (safe, label) => safe
        ? `<div class="acc-pass-pill" title="Click to copy ${label}" data-copy="${safe}">
             <span class="acc-pass-code">${safe}</span>
             <i class="fa-regular fa-copy acc-pass-icon"></i>
           </div>`
        : `<span style="color:#64748b;">—</span>`;

      const tr = document.createElement("tr");
      tr.className = "sss-row";
      tr.dataset.email = em;
      tr.innerHTML = `
        <td data-label="Email">
          <div class="acc-identity">
            <div class="acc-avatar"><i class="fa-solid fa-music"></i></div>
            <div class="acc-details">
              <span class="acc-email-text" title="Click to copy email" data-copy="${safeEm}">
                ${safeEm} <i class="fa-regular fa-copy" style="font-size:0.72rem; opacity:0.6;"></i>
              </span>
            </div>
          </div>
        </td>
        <td data-label="Password">${passCell(safePass, "password")}</td>
        <td data-label="Mail pass">${passCell(safeMailPass, "mail password")}</td>
        <td data-label="Added">
          <div class="sss-added">
            <span style="white-space:nowrap;">${escapeHtml(fmtShortDate(row.datetime_added))}</span>
            <span class="sss-days${daysCls}">${days === null ? "—" : `${escapeHtml(days)} days left`}</span>
          </div>
        </td>
        <td data-label="Customers">
          <div class="sss-added">
            <span style="white-space:nowrap;"><strong>${subs}</strong> active</span>
            <span class="sss-days" style="white-space:nowrap;">${links} links · ${free} free</span>
          </div>
        </td>
        <td data-label="Status">
          <div class="sss-added">
            <span class="acc-status-badge${isInvalid ? " inactive" : " sss-missing"}" title="${escapeHtml(statusTitle)}" style="margin-left:0;">${isInvalid ? "invalid" : "missing"}</span>
            ${isInvalid && row.invalid_note ? `<span class="sss-days sss-note">${escapeHtml(row.invalid_note)}</span>` : ""}
          </div>
        </td>
        <td data-label="SSS">
          <div class="sss-cell">
            <div class="sss-entry">
              <input type="text" class="sss-input" placeholder="ns…_… (sss cookie)" autocomplete="off" spellcheck="false" aria-label="SSS for ${safeEm}" />
              <button type="button" class="btn-table-action btn-success sss-add-btn" disabled title="Save this SSS for ${safeEm}">
                <i class="fa-solid fa-key"></i> Add SSS
              </button>
            </div>
            <div class="sss-hint"></div>
          </div>
        </td>`;
      accountsIssuesTableBody.appendChild(tr);
    });
  };

  const fetchAccountsOrIssues = async (action) => {
    clearMessageAccs();
    showSpinnerAccs(true);
    if (totpTickerInterval) {
      clearInterval(totpTickerInterval);
      totpTickerInterval = null;
    }
    activeRevealed2FA.clear();

    accountsIssuesTableHead.innerHTML = "";
    accountsIssuesTableBody.innerHTML = "";

    try {
      const token = await getAuthToken();

      if (action === "anghami_tokens") {
        accountsIssuesTitle.textContent = "Anghami Tokens";
        const response = await fetch(window.SUPABASE_URL + "/functions/v1/anghami_tokens", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          },
          body: JSON.stringify({ action: "list" })
        });
        const json = await response.json().catch(() => ({}));
        if (!response.ok || json.error) throw new Error(json.error || `HTTP ${response.status}`);
        // The user may have switched views while this was loading
        if ((accountsViewSelector?.value || "") !== "anghami_tokens") return;
        renderAnghamiTokens(json);

      } else if (action === "custom_domain_accounts" || action === "hidden_accounts") {
        const isHiddenView = action === "hidden_accounts";
        accountsIssuesTitle.innerHTML = isHiddenView
          ? `<span>Non-active Accounts</span><span style="font-size:0.82rem; font-weight:normal; color:var(--text-muted); margin-left:12px;">Status is not <strong>active</strong> (hidden, banned, review...): never sold or used for replacements. Customers keep their links. Hold Active to put one back in stock.</span>`
          : `<span>Custom Domain Accounts</span><span style="font-size:0.82rem; font-weight:normal; color:var(--text-muted); margin-left:12px;">Click to calculate & copy verification code (<strong class="totp-countdown-global" style="color:#10b981;">30s</strong> cycle)</span>`;

        // gpt_accs via fetchpendingpayment (the server already splits active / non-active by status)
        const response = await fetch(window.SUPABASE_URL + "/functions/v1/fetchpendingpayment", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          },
          body: JSON.stringify({ action })
        });
        const json = await response.json();
        if (json.error) throw new Error(json.error);
        const accs = json.accounts || [];

        const normalProviders = new Set([
          "gmail.com",
          "googlemail.com",
          "hotmail.com",
          "outlook.com",
          "live.com",
          "icloud.com",
          "yahoo.com",
          "aol.com",
          "msn.com"
        ]);

        const customDomainAccounts = (accs || []).filter(item => {
          const em = (item.email || "").trim().toLowerCase();
          if (!em.includes("@")) return false;
          const domain = em.split("@").pop().trim();
          if (!domain || normalProviders.has(domain)) return false;

          const isInactive = accStatusOf(item) !== "active";
          return isHiddenView ? isInactive : !isInactive;
        });

        // Sort by status (non-active view), then domain, then email
        customDomainAccounts.sort((a, b) => {
          if (isHiddenView) {
            const sA = accStatusOf(a), sB = accStatusOf(b);
            if (sA !== sB) return sA.localeCompare(sB);
          }
          const dA = (a.email || "").split("@").pop();
          const dB = (b.email || "").split("@").pop();
          if (dA !== dB) return dA.localeCompare(dB);
          return (a.email || "").localeCompare(b.email || "");
        });

        accountsIssuesTable.classList.add("accounts-table");
        accountsIssuesTableHead.innerHTML = `
          <tr>
            <th style="width: 28%;">Account <button class="sort-btn" data-column="0">↕️</button></th>
            <th style="width: 18%;">Password <button class="sort-btn" data-column="1">↕️</button></th>
            <th style="width: 22%;">Verification Code (2FA) <button class="sort-btn" data-column="2">↕️</button></th>
            <th style="width: 32%; text-align: right;">Status</th>
          </tr>`;

        if (customDomainAccounts.length === 0) {
          const tr = document.createElement("tr");
          tr.innerHTML = `<td colspan="4" style="text-align:center; padding:40px; color:var(--text-muted); font-size:0.92rem;"><i class="fa-solid fa-inbox" style="font-size:1.8rem; display:block; margin-bottom:10px; opacity:0.5;"></i>${isHiddenView ? "No non-active accounts." : "No custom domain accounts found."}</td>`;
          accountsIssuesTableBody.appendChild(tr);
        } else {
          customDomainAccounts.forEach((row, idx) => {
            const em = (row.email || "").trim();
            const domain = em.includes("@") ? em.split("@")[1].toLowerCase() : "";
            const pass = row.password ?? row.pass ?? "";
            const status = accStatusOf(row);
            const key = (row.two_factor_key || "").trim();
            const rowId = `acc-totp-${row.id || idx}`;

            let codeCellHtml = "";
            if (key) {
              codeCellHtml = `
                <button class="btn-get-code btn-calc-2fa" data-row-id="${rowId}" data-secret="${key}">
                  <i class="fa-solid fa-shield-halved"></i> Get Code
                </button>
              `;
            } else {
              codeCellHtml = `<span style="color:#64748b; font-size:0.78rem; font-style:italic;">No 2FA secret</span>`;
            }

            const safeEm = escapeHtml(em);
            const safeDomain = escapeHtml(domain);
            const safePass = escapeHtml(pass);

            const tr = document.createElement("tr");
            tr.innerHTML = `
              <td data-label="Account">
                <div class="acc-identity">
                  <div class="acc-avatar">
                    <i class="fa-solid fa-server"></i>
                  </div>
                  <div class="acc-details">
                    <span class="acc-email-text" title="Click to copy email" data-copy="${safeEm}">
                      ${safeEm} <i class="fa-regular fa-copy" style="font-size:0.72rem; opacity:0.6;"></i>
                    </span>
                    <span class="acc-domain-tag">@${safeDomain} <span class="acc-status-slot"></span></span>
                  </div>
                </div>
              </td>
              <td data-label="Password">
                <div class="acc-pass-pill" title="Click to copy password" data-copy="${safePass}">
                  <span class="acc-pass-code">${safePass || "—"}</span>
                  <i class="fa-regular fa-copy acc-pass-icon"></i>
                </div>
              </td>
              <td data-label="Verification Code" class="td-totp-cell">
                ${codeCellHtml}
              </td>
              <td data-label="Status" style="text-align: right; white-space: nowrap;">
                <div class="acc-status-actions" style="display:inline-flex; align-items:center; gap:6px; justify-content:flex-end; flex-wrap:wrap;"></div>
              </td>
            `;
            accountsIssuesTableBody.appendChild(tr);
            renderStatusControls(tr, em, status);
          });
        }

      } else {
        const response = await fetch(window.SUPABASE_URL + "/functions/v1/fetchpendingpayment", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          },
          body: JSON.stringify({ action })
        });
        const json = await response.json();
        if (json.error) throw new Error(json.error);

        if (action === "accs") {
          accountsIssuesTitle.textContent = "All Netflix Accounts";
          const accs = json.accs || [];
          accountsIssuesTableHead.innerHTML = `
              <tr>
                <th>Email <button class="sort-btn" data-column="0">↕️</button></th>
                <th>Password <button class="sort-btn" data-column="1">↕️</button></th>
                <th>Uses <button class="sort-btn" data-column="2">↕️</button></th>
              </tr>`;
          if (accs.length === 0) {
            const tr = document.createElement("tr");
            tr.innerHTML = `<td colspan="3" style="text-align:center;">No accounts found.</td>`;
            accountsIssuesTableBody.appendChild(tr);
          } else {
            accs.forEach((row) => {
              const tr = document.createElement("tr");
              tr.innerHTML = `
                  <td data-label="Email"><span class="truncate-text" title="Click to copy" onclick="navigator.clipboard.writeText('${row.email || ''}'); showMessageAccs('Copied email!', 'success')">${row.email}</span></td>
                  <td data-label="Password"><span class="truncate-text" title="Click to copy" onclick="navigator.clipboard.writeText('${row.pass || ''}'); showMessageAccs('Copied password!', 'success')">${row.pass || ""}</span></td>
                  <td data-label="Uses">${row.uses ?? 0}</td>`;
              accountsIssuesTableBody.appendChild(tr);
            });
          }
        } else if (action === "fetchissues" || action === "fetchunfixed") {
          const isAll = action === "fetchissues";
          accountsIssuesTitle.textContent = isAll ? "All Issues" : "Unsolved Issues";
          const dataKey = isAll ? "issues" : "unfixed";
          const issues = json[dataKey] || [];
          accountsIssuesTableHead.innerHTML = `
              <tr>
                <th>ID <button class="sort-btn" data-column="0">↕️</button></th>
                <th>Acc Email <button class="sort-btn" data-column="1">↕️</button></th>
                <th>Solved? <button class="sort-btn" data-column="2">↕️</button></th>
                <th>Used <button class="sort-btn" data-column="3">↕️</button></th>
                <th>Action</th>
              </tr>`;
          if (issues.length === 0) {
            const tr = document.createElement("tr");
            tr.innerHTML = `<td colspan="5" style="text-align:center;">No issues found.</td>`;
            accountsIssuesTableBody.appendChild(tr);
          } else {
            issues.forEach((row) => {
              const solvedText = row.solved ? "Yes" : "No";
              let actionBtnHtml = "";
              if (row.used === 1) {
                actionBtnHtml = `<button class="btn-table-action btn-success mark-fixed-btn" data-id="${row.id}"><i class="fa-solid fa-check"></i> Mark as Fixed</button>`;
              } else {
                actionBtnHtml = `<button class="btn-table-action btn-delete delete-acc-btn" data-email="${row.accemail}"><i class="fa-solid fa-trash"></i> Delete Account</button>`;
              }
              const tr = document.createElement("tr");
              tr.innerHTML = `
                  <td data-label="ID">${row.id}</td>
                  <td data-label="Acc Email"><span class="truncate-text" title="Click to copy" onclick="navigator.clipboard.writeText('${row.accemail || ''}'); showMessageAccs('Copied email!', 'success')">${row.accemail}</span></td>
                  <td data-label="Solved?">${solvedText}</td>
                  <td data-label="Used">${row.used}</td>
                  <td data-label="Action">${actionBtnHtml}</td>`;
              accountsIssuesTableBody.appendChild(tr);
            });
          }
        }
      }

      filterAccountsTable();
    } catch (err) {
      console.error("Error fetching data:", err);
      showMessageAccs("Error fetching data.", "error");
    } finally {
      showSpinnerAccs(false);
    }
  };

  const init = () => {
    toggleAnghamiLinks(); // the browser may restore the service select on reload
    if (addAccForm) {
      addAccForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        clearMessageAccs();
        showSpinnerAccs(true);
        addAccBtn.disabled = true;

        const emailValue = accEmail.value.trim();
        const passValue = accPass.value.trim();
        const serviceValue = accService.value;

        const links = [link1El, link2El, link3El, link4El, link5El].map(el => el ? el.value.trim() : "");

        if (serviceValue === "Anghami" && links.some(link => !link)) {
          showMessageAccs("All five Anghami links are required.", "error");
          showSpinnerAccs(false);
          addAccBtn.disabled = false;
          return;
        }

        let url, payload;
        if (serviceValue === "Anghami") {
          url = "/functions/v1/addanghamiacc";
          payload = { email: emailValue, pass: passValue, link1: links[0], link2: links[1], link3: links[2], link4: links[3], link5: links[4] };
        } else if (serviceValue === "chatGPT") {
          const key = normalize2faKey(acc2fa ? acc2fa.value : "");
          if (key === null) {
            showMessageAccs("The 2FA secret does not look like a TOTP key (base32 letters A-Z and 2-7, or an otpauth:// link).", "error");
            showSpinnerAccs(false);
            addAccBtn.disabled = false;
            return;
          }
          url = "/functions/v1/addgptacc";
          payload = { email: emailValue, pass: passValue };
          if (key) payload.two_factor_key = key;
        } else {
          url = "/functions/v1/addnfacc";
          payload = { email: emailValue, pass: passValue };
        }

        try {
          const token = await getAuthToken();
          const response = await fetch(window.SUPABASE_URL + url, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${token}`
            },
            body: JSON.stringify(payload)
          });

          const raw = await response.text();
          let data = {};
          try { data = raw ? JSON.parse(raw) : {}; } catch { data = { error: raw }; }
          if (!response.ok || data.error) throw new Error(data.error || raw || `HTTP ${response.status}`);

          // addgptacc never overwrites an existing account (uses/pass/status stay): say so instead of "added"
          const dups = Array.isArray(data.duplicates) ? data.duplicates : (Array.isArray(data.skipped) ? data.skipped : []);
          if (serviceValue === "chatGPT" && dups.length) {
            showMessageAccs(`Already exists, not changed: ${dups.map(d => (typeof d === "string" ? d : d?.email || "")).filter(Boolean).join(", ") || emailValue}`, "error");
          } else {
            showMessageAccs("Account added successfully!", "success");
          }
          addAccForm.reset();
          toggleAnghamiLinks();
          fetchAccountsOrIssues(accountsViewSelector.value);
        } catch (err) {
          showMessageAccs(`Error: ${err.message}`, "error");
        } finally {
          showSpinnerAccs(false);
          addAccBtn.disabled = false;
        }
      });
    }

    if (accountsViewSelector) {
      accountsViewSelector.addEventListener("change", (e) => {
        fetchAccountsOrIssues(accountsViewSelector.value);
      });
    }

    if (accountsIssuesTableBody) {
      accountsIssuesTableBody.addEventListener("click", async (e) => {
        // 1. Delegated generic copy handler (email, pass, code text)
        const copyTarget = e.target.closest("[data-copy]");
        if (copyTarget && !copyTarget.closest("button")) {
          const val = copyTarget.dataset.copy;
          if (val) {
            await navigator.clipboard.writeText(val);
            showMessageAccs("Copied to clipboard!", "success");
            return;
          }
        }

        // 2. Button clicks
        const btn = e.target.closest("button");
        if (!btn) return;

        // Anghami Tokens view: save the pasted SSS
        if (btn.classList.contains("sss-add-btn")) {
          await submitSss(btn.closest("tr"));
          return;
        }

        // User clicks "Get Code" on an account row
        if (btn.classList.contains("btn-calc-2fa")) {
          const rowId = btn.dataset.rowId;
          const secret = btn.dataset.secret;
          await revealAndCopy2FA(rowId, secret, btn);
          return;
        }

        // User clicks the copy icon inside an already revealed chip
        if (btn.classList.contains("copy-totp-icon-btn")) {
          const rowId = btn.dataset.rowId;
          const secret = btn.dataset.secret;
          let code = btn.dataset.code;

          if (!code || code === "—") {
            code = await generateTOTP(secret);
          }

          if (code && code !== "—") {
            await navigator.clipboard.writeText(code);
            showMessageAccs(`Copied verification code ${code}!`, "success");

            btn.classList.add("just-copied");
            btn.innerHTML = `<i class="fa-solid fa-check"></i>`;

            setTimeout(() => {
              btn.classList.remove("just-copied");
              btn.innerHTML = `<i class="fa-regular fa-copy"></i>`;
            }, 1800);
          }
          return;
        }

        // Free-text status (anything except "active" takes the account out of stock)
        if (btn.classList.contains("acc-status-custom")) {
          const email = btn.dataset.email;
          const current = btn.closest("tr")?.dataset.status || "";
          const typed = prompt(
            `Status for ${email}\n\nOnly "active" is sold and used for replacements. Anything else (e.g. review, banned, "2FA lost") takes it out of stock; its customers keep their links.`,
            current
          );
          if (typed === null) return;
          const next = typed.trim();
          if (!next) return showMessageAccs("Status cannot be empty.", "error");
          if (next === current) return;
          await setAccountStatus(email, next, btn);
          return;
        }

        if (btn.classList.contains("mark-fixed-btn")) {
          const id = btn.dataset.id;
          const oldText = btn.textContent;
          try {
            btn.disabled = true;
            btn.textContent = "Wait...";
            await markAsFixed(id);
          } finally {
            btn.disabled = false;
            btn.textContent = oldText;
          }
        } else if (btn.classList.contains("delete-acc-btn")) {
          const email = btn.dataset.email;
          if (!confirm(`Are you sure you want to delete account ${email}?`)) return;
          const oldText = btn.textContent;
          try {
            btn.disabled = true;
            btn.textContent = "Wait...";
            await deleteAcc(email);
          } finally {
            btn.disabled = false;
            btn.textContent = oldText;
          }
        }
      });
    }

    if (accountsIssuesTableBody) {
      // Anghami Tokens view: live SSS format check, Enter submits
      accountsIssuesTableBody.addEventListener("input", (e) => {
        if (e.target.classList?.contains("sss-input")) updateSssInputState(e.target);
      });
      accountsIssuesTableBody.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" || !e.target.classList?.contains("sss-input")) return;
        e.preventDefault();
        submitSss(e.target.closest("tr"));
      });
    }

    if (accountsViewSelector) {
      fetchAccountsOrIssues(accountsViewSelector.value);
    }
  };

  return {
    showSpinnerAccs,
    showMessageAccs,
    clearMessageAccs,
    fetchAccountsOrIssues,
    markAsFixed,
    deleteAcc,
    init
  };
})();

document.addEventListener("DOMContentLoaded", () => {
  window.Accounts.init();
});
