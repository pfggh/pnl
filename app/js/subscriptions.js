window.Subscriptions = (() => {
  // Read an edge-function reply that may be JSON or plain text (addgpt answers "no accounts available",
  // the admin check answers "Forbidden"): never crash with "Unexpected token", show the server's words.
  const readReply = async (resp) => {
    let raw = "";
    try { raw = await resp.text(); } catch (_) {}
    const fallback = resp.ok ? {} : { error: `HTTP Error ${resp.status}` };
    if (!raw || !raw.trim()) return fallback;
    try {
      const v = JSON.parse(raw);
      if (v && typeof v === "object") return v;
      return { error: String(v) };
    } catch (_) {
      return { error: raw.trim().slice(0, 300) };
    }
  };
  window.pnlReadReply = readReply; // shared with team.js (fix_shared / fix_private)
  // Element references
  const spinner = document.getElementById("spinner");
  const serviceSelector = document.getElementById("service");
  const usernameInput = document.getElementById("username");
  // Canva: required customer email field
  const subEmailInput = document.getElementById("sub-email");

  const messageBox = document.getElementById("message-box");
  const adminForm = document.getElementById("admin-form");
  const submitBtn = document.getElementById("submit-btn");
  const viewSelector = document.getElementById("view-selector");
  const subscriptionTable = document
    .getElementById("subscription-table")
    .querySelector("tbody");

  const subscriptionTableHead = document
    .getElementById("subscription-table")
    .querySelector("thead");
  const subscriptionTableTitle = document.getElementById(
    "subscription-table-title"
  );
  const triggerRenewalsBtn = document.getElementById("trigger-renewals-btn");
  const triggerMsgBtn = document.getElementById("trigger-msg");
  const cancelModal = document.getElementById("cancel-modal");
  const modalContent = document.getElementById("modal-content");
  // --- Additions for replacement flow ---
  const replaceEmailInput = document.getElementById("replace-email");
  const replaceBtn = document.getElementById("replace-btn");
  // ---------------------------------------

  const subTableSearch = document.getElementById("sub-table-search");

  const formatCompactDate = (dateStr) => {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hr = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${y}-${m}-${day} ${hr}:${min}`;
  };

  const filterSubscriptionsTable = () => {
    if (!subTableSearch) return;
    const query = subTableSearch.value.toLowerCase().trim();
    const rows = subscriptionTable.querySelectorAll("tr");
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

  if (subTableSearch) {
    subTableSearch.addEventListener("input", filterSubscriptionsTable);
  }

  const subEmailLabel = subEmailInput?.closest("label") || subEmailInput;

  function toggleSubEmailVisibility() {
    const svc = serviceSelector.value.toLowerCase();
    if (svc === "canva") {
      // show the email field
      subEmailLabel.style.display = "";
      subEmailInput.required = true;
    } else if (svc === "gpt private") {
      // Show email field for GPT Private as well
      subEmailLabel.style.display = "";
      subEmailInput.required = true;
      subEmailInput.placeholder = "Customer Email";
    } else {
      // hide the email field and clear its value
      subEmailLabel.style.display = "none";
      subEmailInput.required = false;
      if (svc !== "canva") subEmailInput.placeholder = "email(canva)"; // Reset placeholder when hidden/not used
      subEmailInput.value = "";
    }

    const formAnghamiStock = document.getElementById("form-anghami-stock");
    if (formAnghamiStock) {
      if (svc === "anghami") {
        formAnghamiStock.style.display = "block";
      } else {
        formAnghamiStock.style.display = "none";
      }
    }
  }

  // run once on page load (to hide unless already Canva/Anghami)
  toggleSubEmailVisibility();

  // Handle clicking on form Anghami stock chips to quickly set duration
  document.querySelectorAll(".form-stock-chip").forEach(btn => {
    btn.addEventListener("click", () => {
      const months = btn.getAttribute("data-months");
      const durationInput = document.getElementById("duration");
      if (durationInput && months) {
        durationInput.value = months;
        durationInput.focus();
      }
    });
  });

  // run every time the service dropdown changes
  serviceSelector.addEventListener("change", toggleSubEmailVisibility);

  // --- Modal helpers: Inserted as per instruction ---
  function openModalNode(html) {
    modalContent.innerHTML = "";
    modalContent.innerHTML = html;
    if (typeof injectCloseButton === "function") injectCloseButton();
    cancelModal.style.display = "flex";
    cancelModal.onclick = (e) => {
      if (e.target === cancelModal) cancelModal.style.display = "none";
    };
  }

  function openConfirmHoldModal({ title, body, seconds = 3, onConfirm }) {
    openModalNode(`
      <h3 style="margin:0 0 8px">${title}</h3>
      <p style="margin:0 0 12px">${body || ""}</p>
      <div class="hold-wrap">
        <div class="hold-track"><div class="hold-fill" id="hold-fill"></div></div>
        <div class="hold-actions">
          <button class="hold-cta" id="hold-btn" type="button">Hold to Confirm</button>
          <button type="button" id="hold-cancel">Cancel</button>
        </div>
        <div class="hold-hint" id="hold-hint">Hold ${seconds}s to confirm</div>
      </div>
    `);

    const btn = document.getElementById("hold-btn");
    const fill = document.getElementById("hold-fill");
    const hint = document.getElementById("hold-hint");
    const cancel = document.getElementById("hold-cancel");

    const stepMs = 80;
    const total = seconds * 1000;
    let t = null,
      elapsed = 0;

    const start = () => {
      if (t) return;
      t = setInterval(() => {
        elapsed += stepMs;
        const pct = Math.min(100, Math.round((elapsed / total) * 100));
        fill.style.width = pct + "%";
        hint.textContent = `Holding… ${pct}%`;
        if (elapsed >= total) {
          clearInterval(t);
          t = null;
          cancelModal.style.display = "none";
          onConfirm && onConfirm();
        }
      }, stepMs);
    };
    const stop = () => {
      if (t) {
        clearInterval(t);
        t = null;
      }
      elapsed = 0;
      fill.style.width = "0%";
      hint.textContent = `Hold ${seconds}s to confirm`;
    };

    btn.addEventListener("mousedown", start);
    btn.addEventListener("mouseup", stop);
    btn.addEventListener("mouseleave", stop);
    btn.addEventListener("touchstart", (e) => {
      e.preventDefault();
      start();
    }, { passive: false });
    btn.addEventListener("touchend", stop);
    btn.addEventListener("keydown", (e) => {
      if (e.code === "Space" || e.code === "Enter") start();
    });
    btn.addEventListener("keyup", (e) => {
      if (e.code === "Space" || e.code === "Enter") stop();
    });

    cancel.onclick = () => {
      cancelModal.style.display = "none";
    };
  }

  // GPT cancel endpoint
  const FN_CANCEL_GPT = `${window.SUPABASE_URL}/functions/v1/cancelgpt`;

  // GPT cancel modal state
  let currentGptPayId = null;
  let gpt2faInterval = null;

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
      const base32 = secret.replace(/\s/g, "");
      const keyBytes = base32ToBytes(base32);
      if (keyBytes.length === 0) return "";
      
      const epoch = Math.floor(Date.now() / 1000) + offsetSeconds;
      const time = Math.floor(epoch / 30);
      
      const timeBuffer = new ArrayBuffer(8);
      const view = new DataView(timeBuffer);
      view.setUint32(4, time);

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

  function closeModal() {
    if (gpt2faInterval) {
      clearInterval(gpt2faInterval);
      gpt2faInterval = null;
    }
    cancelModal.style.display = "none";
  }

  // --- End modal helpers ---

  // ——— GPT Cancel Modal Helpers ———
  function openGptCancelModal(payId) {
    if (gpt2faInterval) {
      clearInterval(gpt2faInterval);
      gpt2faInterval = null;
    }
    currentGptPayId = payId;
    modalContent.innerHTML = "";
    loadGptCancelDetails();
    cancelModal.style.display = "flex";
  }

  async function loadGptCancelDetails() {
    try {
      showSpinner(true);
      modalContent.innerHTML = `<p>Loading...</p>`;

      const { data: { session } } = await window.supabaseClient.auth.getSession();
      const jwt = session?.access_token;

      const res = await fetch(FN_CANCEL_GPT, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${jwt}` },
        body: JSON.stringify({ action: "getdetails", pay_id: currentGptPayId })
      });
      const detail = await res.json();
      if (!res.ok || detail.error) throw new Error(detail.error || "Failed to load details.");

      const has2fa = !!detail.two_factor_key;
      let twofaHtml = "";
      if (has2fa) {
        twofaHtml = `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:20px;">
            <span style="font-size:0.9rem"><strong>2FA Code:</strong> <span id="gpt-2fa-code" style="font-weight:bold;color:var(--primary);font-size:1.1rem">Generating...</span> <span id="gpt-2fa-timer" style="font-size:0.8rem;color:#666"></span></span>
            <button id="copy-2fa-code-btn" class="copy-btn" data-value=""><i class="fa-regular fa-copy"></i> Copy Code</button>
          </div>
        `;
      }

      const activeSubsCount = Array.isArray(detail.active_subs)
        ? detail.active_subs.length
        : (Number(detail.active_subs) || 0);
      const activeSubsHtml = `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:20px;">
            <span style="font-size:0.9rem"><strong>Active subs on account:</strong> ${activeSubsCount}</span>
          </div>
        `;

      // Build modal UI
      modalContent.innerHTML = `
        <div style="padding-top:40px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;">
            <span style="font-size:0.9rem"><strong>Email:</strong> ${detail.email}</span>
            <button class="copy-btn" data-value="${detail.email}"><i class="fa-regular fa-copy"></i> Copy</button>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:20px;">
            <span style="font-size:0.9rem"><strong>Password:</strong> ${detail.password}</span>
            <button class="copy-btn" data-value="${detail.password}"><i class="fa-regular fa-copy"></i> Copy</button>
          </div>
          ${activeSubsHtml}
          ${twofaHtml}

          <div style="display:flex;gap:12px;justify-content:center;margin-top:24px">
            <button id="gpt-cancel-confirm" class="pill-btn" style="background:var(--primary)"><i class="fa-solid fa-trash-can" style="color:#fff"></i> Cancel Subscription</button>
            <button id="close-modal-btn" class="pill-btn">Close</button>
          </div>
        </div>
      `;
      injectCloseButton();

      if (has2fa) {
        const codeSpan = document.getElementById("gpt-2fa-code");
        const timerSpan = document.getElementById("gpt-2fa-timer");
        const copyCodeBtn = document.getElementById("copy-2fa-code-btn");

        const update2FA = async () => {
          const code = await generateTOTP(detail.two_factor_key);
          const epoch = Math.floor(Date.now() / 1000);
          const secsLeft = 30 - (epoch % 30);
          if (codeSpan) codeSpan.textContent = code;
          if (timerSpan) timerSpan.textContent = `(${secsLeft}s left)`;
          if (copyCodeBtn) copyCodeBtn.dataset.value = code;
        };

        await update2FA();
        gpt2faInterval = setInterval(update2FA, 1000);
      }

      // Bind modal actions with a single handler (avoid multiplying listeners)
      modalContent.onclick = async (e) => {
        const t = e.target;
        const btn = t.classList.contains("copy-btn") ? t : t.closest(".copy-btn");
        if (t.id === "close-modal-btn") {
          closeModal();
        } else if (btn) {
          const v = btn.dataset.value;
          if (v !== undefined && v !== null) {
            try {
              await navigator.clipboard.writeText(v);
              showMessage("Copied to clipboard.", "success");
            } catch {
              showMessage("Copy failed.", "error");
            }
          }
        } else if (t.id === "gpt-cancel-confirm") {
          await confirmGptCancel(currentGptPayId);
        }
      };
    } catch (err) {
      console.error(err);
      modalContent.innerHTML = `
        <p style="color:#b91c1c;text-align:center;">${err.message || "Failed to load."}</p>
        <div style="display:flex;justify-content:center;margin-top:16px">
          <button id="close-modal-btn" class="btn-primary">Close</button>
        </div>
      `;
      modalContent.onclick = (e) => e.target.id === "close-modal-btn" && closeModal();
    } finally {
      showSpinner(false);
    }
  }

  async function confirmGptCancel(pay_id) {
    try {
      showSpinner(true);
      const { data: { session } } = await window.supabaseClient.auth.getSession();
      const jwt = session?.access_token;

      const res = await fetch(FN_CANCEL_GPT, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${jwt}` },
        body: JSON.stringify({ action: "cancel", pay_id })
      });
      const j = await res.json();
      if (!res.ok || j.error) throw new Error(j.error || "Failed to cancel.");

      modalContent.innerHTML = `
        <p style="color:#16a34a;font-weight:bold;text-align:center;">
          Done! Deleted ${j.deletedSubs} subscription(s) for <strong>${j.accemail}</strong>.<br/>
          WhatsApp: sent ${j.messages.sent}, skipped ${j.messages.skipped}${j.messages.failed ? `, failed ${j.messages.failed}` : ""}.<br/>
          Reopened ${j.reactivated_subs ?? 0} active sub link(s) (24h).
        </p>
        <div style="display:flex;justify-content:center;margin-top:16px">
          <button id="close-modal-btn" class="btn-primary">Close</button>
        </div>
      `;

      // Remove the row(s) for this account from the table instantly
      if (j.accemail) {
        const cleanAccEmail = j.accemail.trim().toLowerCase();
        const matchingRows = subscriptionTable.querySelectorAll(`tr[data-accemail="${cleanAccEmail}"]`);
        matchingRows.forEach(tr => tr.remove());
      }
      const rowToRemove = subscriptionTable.querySelector(`[data-id="${pay_id}"]`);
      if (rowToRemove) rowToRemove.closest("tr")?.remove();

      // If no rows left, show empty message
      const remainingRows = subscriptionTable.querySelectorAll("tr");
      if (!remainingRows || remainingRows.length === 0) {
        subscriptionTable.innerHTML = `<tr><td colspan="8" style="text-align:center;">No unpaid GPT renewals.</td></tr>`;
      }

      // Refresh KPIs in background
      fetchDashboardKpis();

      // Allow closing
      modalContent.onclick = (e) => e.target.id === "close-modal-btn" && closeModal();
    } catch (err) {
      console.error(err);
      showMessage(`Error: ${err.message}`, "error");
    } finally {
      showSpinner(false);
    }
  }

  // Flag the account so it never appears in the Unpaid GPT Renewals table again
  async function hideGptAcc(pay_id) {
    try {
      showSpinner(true);
      const { data: { session } } = await window.supabaseClient.auth.getSession();
      const jwt = session?.access_token;

      const res = await fetch(FN_CANCEL_GPT, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${jwt}` },
        body: JSON.stringify({ action: "hide", pay_id })
      });
      const j = await res.json();
      if (!res.ok || j.error) throw new Error(j.error || "Failed to hide account.");

      if (j.accemail) {
        const cleanAccEmail = j.accemail.trim().toLowerCase();
        subscriptionTable.querySelectorAll(`tr[data-accemail="${cleanAccEmail}"]`).forEach(tr => tr.remove());
      }
      subscriptionTable.querySelector(`[data-id="${pay_id}"]`)?.closest("tr")?.remove();

      if (subscriptionTable.querySelectorAll("tr").length === 0) {
        subscriptionTable.innerHTML = `<tr><td colspan="8" style="text-align:center;">No unpaid GPT renewals.</td></tr>`;
      }
      showMessage(`Hidden ${j.accemail || "account"} from GPT cancels.`, "success");
    } catch (err) {
      console.error(err);
      showMessage(`Error: ${err.message}`, "error");
    } finally {
      showSpinner(false);
    }
  }

  // --- Anghami Cancel Modal Helpers ---
  const FN_CANCEL_ANGHAMI = `${window.SUPABASE_URL}/functions/v1/cancelanghami`;
  let currentAnghamiPayId = null;
  function openAnghamiCancelModal(payId) {
    currentAnghamiPayId = payId;
    loadAnghamiCancelDetails();
    cancelModal.style.display = "flex";
  }
  async function loadAnghamiCancelDetails() {
    try {
      showSpinner(true);
      modalContent.innerHTML = `<p>Loading...</p>`;
      const { data: { session } } = await window.supabaseClient.auth.getSession();
      const jwt = session?.access_token;
      const res = await fetch(FN_CANCEL_ANGHAMI, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${jwt}` },
        body: JSON.stringify({ action: "getdetails", pay_id: currentAnghamiPayId })
      });
      const detail = await res.json();
      if (!res.ok || detail.error) throw new Error(detail.error || "Failed to load details.");
      modalContent.innerHTML = `
        <div style="padding-top:40px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;">
            <span style="font-size:0.9rem"><strong>Email:</strong> ${detail.email}</span>
            <button class="copy-btn" data-value="${detail.email}"><i class="fa-regular fa-copy"></i> Copy</button>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;">
            <span style="font-size:0.9rem"><strong>Password:</strong> ${detail.password}</span>
            <button class="copy-btn" data-value="${detail.password}"><i class="fa-regular fa-copy"></i> Copy</button>
          </div>
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:20px;">
            <span style="font-size:0.9rem"><strong>Username:</strong></span>
            <span style="background:rgba(255,255,255,0.05);padding:8px 12px;border-radius:10px;font-family:monospace;word-break:break-all;font-size:1.2rem;color:var(--primary);border:1px solid var(--border);">${detail.username}</span>
          </div>
          <p class="warning-text" style="font-size:0.85rem;margin-bottom:15px;color:var(--text-muted)">Remove user, and add the new blank invite below.</p>
          <input id="anghami-new-invite" placeholder="Paste new invite link here..." style="width:100%;margin-bottom:20px;" />
          <div style="display:flex;justify-content:center;gap:12px;">
            <button id="anghami-confirm" class="pill-btn" style="background:var(--primary)"><i class="fa-solid fa-check" style="color:#fff"></i> Update & Delete</button>
            <button id="anghami-modal-skip" class="pill-btn btn-hold-skip" style="margin:0;"><i class="fa-solid fa-forward"></i> Hold to Skip</button>
          </div>
        </div>
      `;
      injectCloseButton();
      document.getElementById("anghami-confirm").onclick = async () => {
        const newInvite = document.getElementById("anghami-new-invite").value.trim();
        if (!newInvite) return alert("Please enter the new invite link.");
        if (!confirm("Confirm update invite & delete subscription?")) return;
        await confirmAnghamiUpdateDelete(currentAnghamiPayId, newInvite);
      };

      const modalSkipBtn = document.getElementById("anghami-modal-skip");
      if (modalSkipBtn) {
        bindHoldToSkip(modalSkipBtn, () => {
          skipAnghamiSubscription(currentAnghamiPayId);
        });
      }
    } catch (e) {
      console.error(e);
      showMessage(`Error: ${e.message}`, "error");
      cancelModal.style.display = "none";
    } finally {
      showSpinner(false);
    }
  }
  async function confirmAnghamiUpdateDelete(pay_id, new_invite) {
    try {
      showSpinner(true);
      const { data: { session } } = await window.supabaseClient.auth.getSession();
      const jwt = session?.access_token;
      const res = await fetch(FN_CANCEL_ANGHAMI, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${jwt}` },
        body: JSON.stringify({ action: "update_invite_and_delete", pay_id, new_invite })
      });
      const j = await res.json();
      if (!res.ok || j.error) throw new Error(j.error || "Failed to update/delete.");
      modalContent.innerHTML = `
        <p style="color:#16a34a;font-weight:bold;text-align:center;">
          Invite updated & subscription deleted.
        </p>
        <div style="display:flex;justify-content:center;margin-top:12px">
          <button id="anghami-close" class="btn-primary">Close</button>
        </div>`;
      injectCloseButton();
      document.getElementById("anghami-close").onclick = () => {
        cancelModal.style.display = "none";
        // Remove the row from the table instantly
        const rowToRemove = subscriptionTable.querySelector(`[data-id="${pay_id}"]`);
        if (rowToRemove) rowToRemove.closest("tr")?.remove();
        fetchDashboardKpis();
      };
    } catch (e) {
      console.error(e);
      showMessage(`Error: ${e.message}`, "error");
      cancelModal.style.display = "none";
    } finally {
      showSpinner(false);
    }
  }

  const bindHoldToSkip = (button, onConfirm) => {
    let t = null;
    let elapsed = 0;
    const total = 1500; // 1.5 seconds hold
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

  async function skipAnghamiSubscription(pay_id, triggerElement = null) {
    try {
      showSpinner(true);
      const { data: { session } } = await window.supabaseClient.auth.getSession();
      const jwt = session?.access_token;
      const res = await fetch(FN_CANCEL_ANGHAMI, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${jwt}` },
        body: JSON.stringify({ action: "skip", pay_id })
      });
      const j = await res.json();
      if (!res.ok || j.error) throw new Error(j.error || "Failed to skip subscription.");
      
      showMessage("Subscription skipped successfully.", "success");
      cancelModal.style.display = "none";
      
      // Remove the row from the table instantly
      if (triggerElement) {
        triggerElement.closest("tr")?.remove();
      } else {
        const rowToRemove = subscriptionTable.querySelector(`[data-id="${pay_id}"]`);
        if (rowToRemove) rowToRemove.closest("tr")?.remove();
      }
      
      fetchDashboardKpis();
    } catch (e) {
      console.error(e);
      showMessage(`Error: ${e.message}`, "error");
    } finally {
      showSpinner(false);
    }
  }
  // --- End Anghami Cancel Modal Helpers ---

  // --- Expired Private Subs Helpers ---
  const formatDateForInput = (dateStr) => {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return "";
    const pad = (num) => String(num).padStart(2, '0');
    const year = d.getFullYear();
    const month = pad(d.getMonth() + 1);
    const day = pad(d.getDate());
    const hours = pad(d.getHours());
    const minutes = pad(d.getMinutes());
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  };

  const openUpdatePrivateModal = (row) => {
    const formattedDate = formatDateForInput(row.ts);
    modalContent.innerHTML = `
      <div style="padding-top: 20px;">
        <h3 style="margin-bottom: 20px; color: #fff; font-weight: 800; display: flex; align-items: center; gap: 10px;">
          <i class="fa-solid fa-pen-to-square" style="color: var(--primary)"></i> Update Private Subscription
        </h3>
        <form id="update-private-form" style="display: flex; flex-direction: column; gap: 16px;">
          <div style="display: flex; flex-direction: column; gap: 6px;">
            <label style="font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-muted); font-weight: 700;">Customer Email</label>
            <input type="text" id="update-p-email" value="${row.customer_email ?? ''}" disabled style="background: rgba(15, 23, 42, 0.4); opacity: 0.7; cursor: not-allowed;" />
          </div>
          <div style="display: flex; flex-direction: column; gap: 6px;">
            <label style="font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-muted); font-weight: 700;">Phone</label>
            <input type="text" value="${row.phone ?? ''}" disabled style="background: rgba(15, 23, 42, 0.4); opacity: 0.7; cursor: not-allowed;" />
          </div>
          <div style="display: flex; flex-direction: column; gap: 6px;">
            <label style="font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-muted); font-weight: 700;">Team ID</label>
            <input type="text" value="${row.team_id ?? ''}" disabled style="background: rgba(15, 23, 42, 0.4); opacity: 0.7; cursor: not-allowed;" />
          </div>
          <div style="display: flex; flex-direction: column; gap: 6px;">
            <label style="font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-muted); font-weight: 700;">Start Date</label>
            <input type="datetime-local" id="update-p-date" value="${formattedDate}" required style="border-color: rgba(99, 102, 241, 0.4);" />
          </div>
          <div style="display: flex; flex-direction: column; gap: 6px;">
            <label style="font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-muted); font-weight: 700;">Duration (Months)</label>
            <select id="update-p-duration" required style="border-color: rgba(99, 102, 241, 0.4);">
              <option value="1" ${row.duration === 1 ? 'selected' : ''}>1 Month</option>
              <option value="3" ${row.duration === 3 ? 'selected' : ''}>3 Months</option>
              <option value="6" ${row.duration === 6 ? 'selected' : ''}>6 Months</option>
              <option value="12" ${row.duration === 12 ? 'selected' : ''}>12 Months</option>
            </select>
          </div>
          <div style="display: flex; justify-content: flex-end; gap: 12px; margin-top: 15px;">
            <button type="button" id="update-p-cancel" class="pill-btn" style="padding: 10px 20px;">Cancel</button>
            <button type="submit" id="update-p-submit" class="pill-btn" style="background: var(--primary); padding: 10px 20px; border-color: var(--primary); color: #fff;">
              <i class="fa-solid fa-save" style="color:#fff"></i> Save Changes
            </button>
          </div>
        </form>
      </div>
    `;
    injectCloseButton();
    cancelModal.style.display = "flex";

    document.getElementById("update-p-cancel").onclick = () => {
      cancelModal.style.display = "none";
    };

    document.getElementById("update-private-form").onsubmit = async (e) => {
      e.preventDefault();
      const email = document.getElementById("update-p-email").value;
      const duration = parseInt(document.getElementById("update-p-duration").value, 10);
      const dateVal = document.getElementById("update-p-date").value;
      if (!dateVal) return alert("Please select a valid start date.");
      const date = new Date(dateVal).toISOString();

      try {
        showSpinner(true);
        const { data: { session } } = await window.supabaseClient.auth.getSession();
        const token = session?.access_token;
        if (!token) throw new Error("Not authenticated.");

        const res = await fetch(`${window.SUPABASE_URL}/functions/v1/cancel_private`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            action: "update",
            customer_email: email,
            duration,
            date
          })
        });

        const result = await res.json();
        if (!res.ok || !result.success) throw new Error(result.error || result.message || "Failed to update subscription.");

        showMessage("Subscription updated successfully.", "success");
        cancelModal.style.display = "none";
        
        // Update the row locally in the table
        const deleteBtn = subscriptionTable.querySelector(`button.delete-private-btn[data-email="${email}"]`);
        if (deleteBtn) {
          const tr = deleteBtn.closest("tr");
          if (tr) {
            const startDate = new Date(date);
            const expiryDate = new Date(startDate);
            expiryDate.setMonth(startDate.getMonth() + duration);
            
            const cells = tr.cells;
            if (cells && cells.length >= 7) {
              cells[4].textContent = formatCompactDate(startDate);
              cells[5].textContent = formatCompactDate(expiryDate);
              cells[6].textContent = "yes";
              cells[6].setAttribute("style", "color:#10b981; font-weight:bold;");
            }

            const updateBtnInRow = tr.querySelector(".update-private-btn");
            if (updateBtnInRow) {
              const index = Number(updateBtnInRow.dataset.index);
              if (window.expiredPrivateSubsData && window.expiredPrivateSubsData[index]) {
                window.expiredPrivateSubsData[index].ts = date;
                window.expiredPrivateSubsData[index].expiry = expiryDate.toISOString();
                window.expiredPrivateSubsData[index].duration = duration;
                window.expiredPrivateSubsData[index].confirmed_date = "yes";
              }
            }
          }
        }
        
        fetchDashboardKpis();
      } catch (err) {
        console.error(err);
        alert("Error updating subscription: " + err.message);
      } finally {
        showSpinner(false);
      }
    };
  };

  const deletePrivateSub = (email, id) => {
    if (!email) {
      alert("Missing customer email for this subscription.");
      return;
    }
    buildConfirmModal(
      "Confirm Deletion",
      `Are you sure you want to delete the private subscription for <strong>${email}</strong>? This will notify them via WhatsApp and delete all their records from the database.`,
      async () => {
        try {
          showSpinner(true);
          const { data: { session } } = await window.supabaseClient.auth.getSession();
          const token = session?.access_token;
          if (!token) throw new Error("Not authenticated.");

          const res = await fetch(`${window.SUPABASE_URL}/functions/v1/cancel_private`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({
              action: "remove",
              customer_email: email
            })
          });

          const result = await res.json();
          if (!res.ok || !result.success) throw new Error(result.error || result.message || "Failed to remove subscription.");

          const sentStatus = result.notification?.sent ? "Notified via WhatsApp" : "WhatsApp failed";
          showMessage(`Subscription deleted successfully. ${sentStatus} (${result.notification?.phone ?? ''}).`, "success");
          
          // Remove row locally
          const rowToRemove = subscriptionTable.querySelector(`button.delete-private-btn[data-id="${id}"]`);
          if (rowToRemove) {
            rowToRemove.closest("tr")?.remove();
          } else {
            const altRow = subscriptionTable.querySelector(`button.delete-private-btn[data-email="${email}"]`);
            altRow?.closest("tr")?.remove();
          }
          fetchDashboardKpis();
        } catch (err) {
          console.error(err);
          showMessage("Error removing subscription: " + err.message, "error");
        } finally {
          showSpinner(false);
        }
      }
    );
  };
  // --- End Anghami Cancel Modal Helpers ---

  function openModalWith(nodeHtmlOrNode) {
    modalContent.innerHTML = "";
    if (typeof nodeHtmlOrNode === "string") {
      modalContent.innerHTML = nodeHtmlOrNode;
    } else {
      modalContent.appendChild(nodeHtmlOrNode);
    }
    cancelModal.style.display = "flex";
    cancelModal.onclick = (e) => {
      if (e.target === cancelModal) cancelModal.style.display = "none";
    };
  }

  function buildConfirmModal(title, body, onConfirm) {
    const html = `
      <h3 style="margin:0 0 8px 0">${title}</h3>
      <p style="margin:0 0 12px 0">${body}</p>
      <div style="display:flex;justify-content:flex-end;gap:10px">
        <button id="cfm-cancel">Cancel</button>
        <button id="cfm-ok" class="btn-primary">Confirm</button>
      </div>`;
    openModalWith(html);
    const cancelBtn = document.getElementById("cfm-cancel");
    const okBtn = document.getElementById("cfm-ok");
    cancelBtn.onclick = () => { cancelModal.style.display = "none"; };
    okBtn.onclick = async () => { cancelModal.style.display = "none"; await onConfirm(); };
  }

  const kpiEls = {
    anghami: document.getElementById("kpi-anghami"),
    chatgpt: document.getElementById("kpi-chatgpt"),
    orders: document.getElementById("kpi-orders"),
    anghamiStock1m: document.getElementById("anghami-stock-1m"),
    anghamiStock3m: document.getElementById("anghami-stock-3m"),
    anghamiStock6m: document.getElementById("anghami-stock-6m"),
    anghamiStock1y: document.getElementById("anghami-stock-1y"),
    formStock1m: document.getElementById("form-stock-1m"),
    formStock3m: document.getElementById("form-stock-3m"),
    formStock6m: document.getElementById("form-stock-6m"),
    formStock1y: document.getElementById("form-stock-1y"),
  };
  async function fetchDashboardKpis() {
    try {
      const { data: { session } } = await window.supabaseClient.auth.getSession();
      const token = session?.access_token;
      if (!token) return;

      const res = await fetch(`${window.SUPABASE_URL}/functions/v1/dashboard`, {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
      });
      const j = await res.json();
      if (!res.ok || j.error) throw new Error(j.error || "dashboard error");

      kpiEls.anghami.textContent = j.anghami_spots ?? 0;
      kpiEls.chatgpt.textContent = j.chatgpt_spots ?? 0;
      kpiEls.orders.textContent = j.orders_24h ?? 0;

      if (j.anghami_stock) {
        const s1 = j.anghami_stock["1m"] ?? 0;
        const s3 = j.anghami_stock["3m"] ?? 0;
        const s6 = j.anghami_stock["6m"] ?? 0;
        const sy = j.anghami_stock["1y"] ?? 0;

        // KPI badges: exclusive buckets (each invite counted once)
        const b = j.anghami_stock_buckets || {};
        if (kpiEls.anghamiStock1m) kpiEls.anghamiStock1m.textContent = b["1_2m"] ?? s1;
        if (kpiEls.anghamiStock3m) kpiEls.anghamiStock3m.textContent = b["3_5m"] ?? s3;
        if (kpiEls.anghamiStock6m) kpiEls.anghamiStock6m.textContent = b["6_11m"] ?? s6;
        if (kpiEls.anghamiStock1y) kpiEls.anghamiStock1y.textContent = b["1y"] ?? sy;

        if (kpiEls.formStock1m) kpiEls.formStock1m.textContent = s1;
        if (kpiEls.formStock3m) kpiEls.formStock3m.textContent = s3;
        if (kpiEls.formStock6m) kpiEls.formStock6m.textContent = s6;
        if (kpiEls.formStock1y) kpiEls.formStock1y.textContent = sy;
      }
    } catch (e) {
      console.error("KPI error:", e);
    }
  }

  let currentPayId = null;

  document.addEventListener("DOMContentLoaded", async () => {
    const { data: { session } } = await window.supabaseClient.auth.getSession();
    if (!session) {
      window.location.href = "/index.html";
    }
    window.authToken = session?.access_token;
    fetchDashboardKpis();
  });

  document.addEventListener("DOMContentLoaded", () => {
    const searchInput = document.getElementById("reactivate-phone");
    const searchBtn = document.getElementById("reactivate-search-btn");
    const subSelect = document.getElementById("reactivate-sub-select");
    const reactBtn = document.getElementById("reactivate-btn");
    const reactMsg = document.getElementById("reactivate-msg");

    const statusList = document.getElementById("reactivate-status-list");

    const escHtml = (v) => String(v ?? "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#039;");
    // replace_gpt search rows carry account_status (gpt_accs.status). Only exactly "active" is in use;
    // anything else = the customer should be moved to an active account. "" = active or unknown.
    const badAccountStatus = (s) => {
      const st = String(s?.account_status ?? "").trim();
      return st && st !== "active" ? st : "";
    };
    const isExpiredSub = (s) => s?.is_active === false || !!s?.is_expired;

    const fallbackCopy = (text) => {
      const textArea = document.createElement("textarea");
      textArea.value = text;
      textArea.style.position = "fixed";
      textArea.style.left = "-999999px";
      textArea.style.top = "-999999px";
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      try {
        document.execCommand('copy');
        showMessage("Copied message to clipboard!", "success");
      } catch (err) {
        console.error('Fallback copy failed', err);
        showMessage("Failed to copy message", "error");
      }
      textArea.remove();
    };

    const hideStatusList = () => {
      if (!statusList) return;
      statusList.style.display = "none";
      statusList.innerHTML = "";
    };

    // Red "account <status>" rows with a one-click Replace for the subs on a non-active account
    const renderStatusList = () => {
      if (!statusList) return;
      const rows = lastSubList.map((s, idx) => ({ s, idx, bad: badAccountStatus(s) })).filter(r => r.bad);
      if (!rows.length) return hideStatusList();
      statusList.innerHTML = rows.map(({ s, idx, bad }) => {
        const exp = s.expiry ? formatCompactDate(s.expiry) : "No expiry";
        const subId = s.sub_id || s.id;
        const expired = isExpiredSub(s);
        return `
          <div class="gpt-acct-alert">
            <span class="acc-status-badge inactive" title="This account is not active: it is never sold or used for replacements">account ${escHtml(bad)}</span>
            <span class="gpt-acct-alert-text">${subId ? `#${escHtml(subId)} — ` : ""}${escHtml(s.accemail)} (Exp: ${escHtml(exp)})</span>
            ${expired
              ? `<span style="color:#f59e0b; font-size:0.78rem;">Expired: renew first</span>`
              : `<button type="button" class="pill-btn gpt-quick-replace-btn" data-idx="${idx}" title="Move this customer to an active account (asks first). The portal link stays the same."><i class="fa-solid fa-rotate"></i> Replace</button>`}
          </div>`;
      }).join("");
      statusList.style.display = "block";
      statusList.querySelectorAll(".gpt-quick-replace-btn").forEach(btn => {
        btn.onclick = () => {
          const sub = lastSubList[Number(btn.dataset.idx)];
          if (!sub) return;
          const subId = sub.sub_id || sub.id;
          const bad = badAccountStatus(sub);
          if (!confirm(`Replace ChatGPT #${subId} (${sub.accemail})?\n\nIts account is "${bad}". The customer is moved to a fresh active account. Their portal link stays the same.\n\nThis cannot be undone.`)) return;
          subSelect.value = String(btn.dataset.idx);
          runReplace(sub, btn);
        };
      });
    };

    // Calls replace_gpt for one sub and shows the (unchanged) portal link + the message to send
    const runReplace = async (sub, triggerBtn) => {
      const sub_id = sub && (sub.sub_id || sub.id);
      if (!sub_id) {
        reactMsg.innerHTML = `<span style="color:#ef4444;">Something is wrong with this result. Search by the customer's phone number again.</span>`;
        return;
      }

      const buttons = [reactBtn, ...(statusList ? statusList.querySelectorAll(".gpt-quick-replace-btn") : [])];
      const oldTrigger = triggerBtn.innerHTML;
      buttons.forEach(b => { b.disabled = true; });
      triggerBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin" style="color:#fff"></i> Replacing...`;
      reactMsg.innerHTML = "";

      try {
        const res = await fetch(`${window.SUPABASE_URL}/functions/v1/replace_gpt`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${await window.pnlToken()}`
          },
          body: JSON.stringify({ sub_id })
        });

        if (!res.ok) {
          // 404 / 409 = no active account with a free seat (or nothing fresh for this customer): JSON with the reason
          const errorText = await res.text();
          let parsedError = errorText;
          try {
            const errObj = JSON.parse(errorText);
            if (errObj && (errObj.error || errObj.message)) parsedError = errObj.error || errObj.message;
          } catch (_) {}
          throw new Error(parsedError || `HTTP Error ${res.status}`);
        }

        const result = await readReply(res);
        if (result.error) throw new Error(result.error);

        subSelect.style.display = "none";
        reactBtn.style.display = "none";
        hideStatusList();

        const searchContainer = document.getElementById("gpt-search-container");
        if (searchContainer) searchContainer.style.display = "none";
        const subTitle = document.getElementById("gpt-replace-sub-title");
        if (subTitle) subTitle.style.display = "none";

        const link = result.link || "";
        const textToCopy = result.message || link || "";
        reactMsg.innerHTML = `
          <div style="margin-top: 10px; text-align: left; font-size: 0.82rem; color: var(--text-muted);">
            #${escHtml(sub_id)} moved to an active account. Portal link (unchanged):
            <div style="margin-top: 4px; font-family: monospace; color: #f8fafc; word-break: break-all;">${escHtml(link) || "—"}</div>
          </div>
          <div style="margin-top: 10px; background: rgba(15, 23, 42, 0.6); padding: 15px; border-radius: 12px; border: 1px solid var(--border); text-align: left; white-space: pre-wrap; font-family: monospace; font-size: 0.9rem; color: #f8fafc; margin-bottom: 15px;">${escHtml(result.message || "")}</div>
          <div style="margin-top: 10px;">
            <button id="copy-replace-link-btn" class="copy-btn" style="width: 100%; justify-content: center; font-weight: 700; gap: 8px; padding: 12px 18px; border-radius: 12px; background: var(--primary); color: #fff; border: none; cursor: pointer;">
              <i class="fa-regular fa-copy" style="pointer-events: none;"></i> Copy Message
            </button>
          </div>
        `;

        const copyBtn = document.getElementById("copy-replace-link-btn");
        if (copyBtn) {
          copyBtn.onclick = (e) => {
            if (e) e.stopPropagation();
            if (navigator.clipboard && window.isSecureContext) {
              navigator.clipboard.writeText(textToCopy).then(() => {
                showMessage("Copied message to clipboard!", "success");
              }).catch(() => {
                fallbackCopy(textToCopy);
              });
            } else {
              fallbackCopy(textToCopy);
            }
          };
        }
      } catch (err) {
        console.error(err);
        reactMsg.innerHTML = `<span style="color:#ef4444;">Error: ${escHtml(err.message)}</span>`;
      } finally {
        buttons.forEach(b => { b.disabled = false; });
        triggerBtn.innerHTML = oldTrigger;
      }
    };

    let lastSubList = [];
    if (searchBtn && searchInput && subSelect && reactBtn && reactMsg) {
      searchBtn.onclick = async () => {
        subSelect.style.display = "none";
        reactBtn.style.display = "none";
        hideStatusList();
        reactMsg.innerHTML = "";
        const phone = searchInput.value.trim().replace(/\s+/g, "");
        if (!phone) {
          reactMsg.innerHTML = `<span style="color:#ef4444;">Enter a phone number</span>`;
          return;
        }

        searchBtn.disabled = true;
        const oldText = searchBtn.innerHTML;
        searchBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin" style="color:#fff"></i>`;

        try {
          const res = await fetch(`${window.SUPABASE_URL}/functions/v1/replace_gpt`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${await window.pnlToken()}`
            },
            body: JSON.stringify({ phone })
          });

          const data = await readReply(res);
          if (!res.ok || data.error) throw new Error(data.error || data.message || `HTTP Error ${res.status}`);
          lastSubList = Array.isArray(data.matches) ? data.matches : [];

          if (!lastSubList.length) {
            reactMsg.innerHTML = `<span style="color:#f59e0b;">No active subscriptions found</span>`;
            return;
          }

          subSelect.innerHTML = lastSubList.map((s, idx) => {
            const exp = s.expiry ? formatCompactDate(s.expiry) : "No expiry";
            const expiredTag = isExpiredSub(s) ? " [EXPIRED – renew first]" : "";
            const bad = badAccountStatus(s);
            const badTag = bad ? ` [ACCOUNT ${bad.toUpperCase()}]` : "";
            const subIdPrefix = (s.sub_id || s.id) ? `#${s.sub_id || s.id} — ` : "";
            return `<option value="${idx}">${escHtml(`${subIdPrefix}${s.accemail} (Exp: ${exp})${badTag}${expiredTag}`)}</option>`;
          }).join("");
          // Preselect the first live sub that sits on a non-active account
          const firstBad = lastSubList.findIndex(s => badAccountStatus(s) && !isExpiredSub(s));
          if (firstBad >= 0) subSelect.value = String(firstBad);

          renderStatusList();
          subSelect.style.display = "inline-block";
          reactBtn.style.display = "inline-block";
        } catch (err) {
          console.error(err);
          reactMsg.innerHTML = `<span style="color:#ef4444;">Error: ${escHtml(err.message)}</span>`;
        } finally {
          searchBtn.disabled = false;
          searchBtn.innerHTML = oldText;
        }
      };

      reactBtn.onclick = () => {
        const selectedIdx = subSelect.value;
        if (selectedIdx === "" || !lastSubList[selectedIdx]) return;
        runReplace(lastSubList[selectedIdx], reactBtn);
      };
    }
  });

  document.addEventListener("DOMContentLoaded", () => {
    const searchInput = document.getElementById("reactivate-link-input");
    const searchBtn = document.getElementById("reactivate-link-search-btn");
    const selectContainer = document.getElementById("reactivate-link-select-container");
    const selectLabel = document.getElementById("reactivate-link-select-label");
    const subSelect = document.getElementById("reactivate-link-sub-select");
    const reactBtn = document.getElementById("reactivate-link-btn");
    const reactMsg = document.getElementById("reactivate-link-msg");

    let lastMatchList = [];
    let currentSearchType = ""; // "phone" or "link"

    // Helper: Safely resolve authentication token
    const getAuthToken = async () => {
      try {
        const { data: { session } } = await window.supabaseClient.auth.getSession();
        return session?.access_token || window.authToken;
      } catch {
        return window.authToken;
      }
    };

    if (searchBtn && searchInput && subSelect && reactBtn && reactMsg) {
      // 1. Search button handler
      searchBtn.onclick = async () => {
        if (selectContainer) selectContainer.style.display = "none";
        subSelect.style.display = "none";
        reactBtn.style.display = "none";
        reactMsg.innerHTML = "";

        const rawVal = searchInput.value.trim();
        if (!rawVal) {
          reactMsg.innerHTML = `<span style="color:#ef4444;">Enter a phone number or link</span>`;
          return;
        }

        searchBtn.disabled = true;
        const oldText = searchBtn.innerHTML;
        searchBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin" style="color:#fff"></i>`;

        // Recognize UUID, full link, or normalize phone number
        let payload = {};
        const isUuidPattern = /[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/i.test(rawVal);
        if (rawVal.includes("http") || rawVal.includes("?id=") || isUuidPattern) {
          payload = { link: rawVal };
        } else {
          const cleanPhone = rawVal.replace(/\D/g, "");
          payload = { phone: cleanPhone || rawVal };
        }

        try {
          const token = await getAuthToken();
          const res = await fetch(`${window.SUPABASE_URL}/functions/v1/reactivate_link`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${token}`
            },
            body: JSON.stringify(payload)
          });

          if (!res.ok) {
            const errBody = await res.json().catch(() => ({}));
            throw new Error(errBody.error || `HTTP Error ${res.status}`);
          }
          const data = await readReply(res);
          if (data.error) throw new Error(data.error);

          lastMatchList = Array.isArray(data.matches) ? data.matches : [];
          currentSearchType = data.type || "";

          if (!lastMatchList.length) {
            reactMsg.innerHTML = `<span style="color:#f59e0b;">No customer found. Check the phone number (e.g. 96170123456) and try again.</span>`;
            return;
          }

          // Build select options with full contextual details
          subSelect.innerHTML = lastMatchList.map((m, idx) => {
            const expiredTag = (m.is_active === false || m.is_expired) ? " [EXPIRED – renew first]" : "";
            if (currentSearchType === "phone") {
              const subIdPrefix = m.sub_id ? `#${m.sub_id} — ` : "";
              const exp = m.expiry ? formatCompactDate(m.expiry) : "No expiry";
              const legacyTag = (!m.secret_id || m.is_legacy) ? " [Legacy]" : "";
              return `<option value="${idx}">${subIdPrefix}${m.accemail || m.email || "Subscription"} (Exp: ${exp})${expiredTag}${legacyTag}</option>`;
            } else {
              const subIdPrefix = m.sub_id ? `#${m.sub_id} — ` : "";
              const added = m.last_link ? formatCompactDate(m.last_link) : "N/A";
              const exp = m.expiry ? ` | Exp: ${formatCompactDate(m.expiry)}` : "";
              return `<option value="${idx}">${subIdPrefix}Email: ${m.email || m.accemail}${exp} (Last Link: ${added})${expiredTag}</option>`;
            }
          }).join("");

          if (selectLabel) {
            if (lastMatchList.length > 1) {
              selectLabel.textContent = `Found ${lastMatchList.length} subscriptions. Select one to reactivate:`;
            } else {
              selectLabel.textContent = "Matching Subscription:";
            }
          }

          if (selectContainer) selectContainer.style.display = "block";
          subSelect.style.display = "inline-block";
          reactBtn.style.display = "flex";
        } catch (err) {
          console.error(err);
          const errText = String(err.message || "");
          const masterLinkHint = /master link/i.test(errText)
            ? `<br/><span style="color:#f59e0b;">Account master links are retired: search by phone instead.</span>`
            : "";
          reactMsg.innerHTML = `<span style="color:#ef4444;">Error: ${errText}</span>${masterLinkHint}`;
        } finally {
          searchBtn.disabled = false;
          searchBtn.innerHTML = oldText;
        }
      };

      // Allow Enter key to trigger search
      searchInput.onkeydown = (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          searchBtn.click();
        }
      };

      // 2. Reactivate Action Dispatcher
      const executeReactivation = async () => {
        const selectedIdx = subSelect.value;
        if (selectedIdx === "" || !lastMatchList[selectedIdx]) return;
        const currentItem = lastMatchList[selectedIdx];

        let basePayload = {};
        if (currentSearchType === "phone") {
          const sub_id = currentItem.sub_id || currentItem.id;
          if (!sub_id) {
            reactMsg.innerHTML = `<span style="color:#ef4444;">Something is wrong with this result. Search by the customer's phone number again.</span>`;
            return;
          }
          basePayload = { sub_id };
        } else {
          const secret_id = currentItem.secret_id;
          if (!secret_id) {
            reactMsg.innerHTML = `<span style="color:#ef4444;">Something is wrong with this result. Search by the customer's phone number again.</span>`;
            return;
          }
          basePayload = { secret_id };
        }

        reactMsg.innerHTML = "";
        reactBtn.disabled = true;
        const oldBtnText = reactBtn.innerHTML;
        reactBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin" style="color:#fff"></i> Reactivating...`;

        try {
          const token = await getAuthToken();
          const res = await fetch(`${window.SUPABASE_URL}/functions/v1/reactivate_link`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${token}`
            },
            body: JSON.stringify(basePayload)
          });

          const result = await res.json().catch(() => ({}));

          if (!res.ok) {
            throw new Error(result.error || `HTTP Error ${res.status}`);
          }
          if (result.error) throw new Error(result.error);

          // Success: hide interaction controls
          if (selectContainer) selectContainer.style.display = "none";
          subSelect.style.display = "none";
          reactBtn.style.display = "none";

          const searchContainer = document.getElementById("link-search-container");
          if (searchContainer) searchContainer.style.display = "none";
          const subTitle = document.getElementById("link-reactivate-sub-title");
          if (subTitle) subTitle.style.display = "none";

          const linkUrl = result.link || (result.secret_id ? `https://teshrij.xyz/?id=${result.secret_id}` : "");
          const linkCopySection = linkUrl ? `
            <div style="margin-top:12px; padding-top:10px; border-top:1px solid rgba(16, 185, 129, 0.3); display:flex; justify-content:space-between; align-items:center;">
              <span style="font-size:0.8rem; color:#6ee7b7; word-break:break-all;">Link: <code style="background:rgba(0,0,0,0.3); padding:2px 6px; border-radius:4px;">${linkUrl}</code></span>
              <button class="copy-btn" data-value="${linkUrl}" style="padding:4px 8px; font-size:0.75rem; white-space:nowrap; margin-left:8px;"><i class="fa-regular fa-copy"></i> Copy Link</button>
            </div>
          ` : "";

          reactMsg.innerHTML = `
            <div style="margin-top: 10px; background: rgba(16, 185, 129, 0.1); padding: 16px; border-radius: 12px; border: 1px solid #10b981; text-align: left; font-size: 0.95rem; color: #10b981; margin-bottom: 15px;">
              <div style="display:flex; align-items:center; gap:8px; font-weight:700;">
                <i class="fa-solid fa-circle-check"></i> ${result.message || "Successfully reactivated!"}
              </div>
              ${linkCopySection}
            </div>
            <div style="display:flex;justify-content:center;margin-top:16px">
              <button id="close-reactivate-link-btn" class="btn-primary" style="background:#10b981; border-color:#10b981; padding:10px 24px; border-radius:12px; cursor:pointer;">Close</button>
            </div>
          `;

          const closeBtn = document.getElementById("close-reactivate-link-btn");
          if (closeBtn) {
            closeBtn.onclick = () => {
              cancelModal.style.display = "none";
            };
          }

        } catch (err) {
          console.error(err);
          reactMsg.innerHTML = `<span style="color:#ef4444;">Error: ${err.message}</span>`;
        } finally {
          reactBtn.disabled = false;
          reactBtn.innerHTML = oldBtnText;
        }
      };

      // 3. Listener binding
      reactBtn.onclick = () => executeReactivation();
    }
  });

  const showSpinner = (show = true) => {
    if (show) {
      spinner.classList.add("active");
    } else {
      spinner.classList.remove("active");
    }
  };
  const showMessage = (text, type = "success") => {
    messageBox.textContent = text;
    messageBox.className = "message-box " + type;
    messageBox.style.display = "block";
  };
  const clearMessage = () => {
    const box = document.getElementById("count-badge-area");
    if (box) box.innerHTML = "";
    messageBox.textContent = "";
    messageBox.className = "message-box";
    messageBox.style.display = "none";
  };
  const showCountBadge = (text, icon = "fa-solid fa-circle-check") => {
    const area = document.getElementById("count-badge-area");
    if (area) {
      area.innerHTML = `<div class="count-badge"><i class="${icon}"></i> ${text}</div>`;
    }
  };
  const injectCloseButton = () => {
    if (!modalContent.querySelector("#modal-close-btn")) {
      const closeBtn = document.createElement("button");
      closeBtn.id = "modal-close-btn";
      closeBtn.className = "modal-x-btn";
      closeBtn.innerHTML = "&times;";
      closeBtn.setAttribute("aria-label", "Close");
      closeBtn.onclick = (e) => {
        e.preventDefault();
        cancelModal.style.display = "none";
      };
      modalContent.appendChild(closeBtn);
    }
  };


  function buildReplaceModalList(items) {
    const rows = items.map((it, idx) => {
      const msg = `Hello! your new login details are:
email: ${it.email}
password: ${it.password}
user: ${it.user}`;
      const dataMsg = msg.replace(/"/g, '&quot;').replace(/\n/g, '&#10;');
      return `
        <div class="replace-row">
          <div class="replace-col">
            <strong>${it.phone}</strong>
          </div>
          <div class="replace-actions">
            <button class="copy-phone" data-phone="${it.phone}">Copy phone</button>
            <button class="copy-msg" data-msg="${dataMsg}">Copy message</button>
          </div>
        </div>
      `;
    }).join("");
    return `
      <h3 style="margin-top:0;text-align:center">Replacement Results</h3>
      <p style="text-align:center;margin:0 0 12px 0">Click to copy the phone or the message for each customer.</p>
      <div class="replace-list">${rows || '<em>No rows returned.</em>'}</div>
      <div style="display:flex;justify-content:center;margin-top:16px">
        <button id="close-modal-btn" class="btn-primary">Close</button>
      </div>
    `;
  }

  const fetchSubscriptionsData = async (view = "pendingpayments") => {
    if (!view) {
      showSpinner(false);
      return;
    }
    showSpinner(true);
    clearMessage();
    try {
      let data;
      if (view === "expiredprivatesubs") {
        const resp = await fetch(
          window.SUPABASE_URL + "/functions/v1/cancel_private",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${await window.pnlToken()}`,
            },
            body: JSON.stringify({ action: "show" }),
          }
        );
        data = await resp.json();
        if (!resp.ok || !data.success) throw new Error(data.error || "Failed to fetch expired private subscriptions.");
      } else {
        const resp = await fetch(
          window.SUPABASE_URL + "/functions/v1/fetchpendingpayment",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${await window.pnlToken()}`,
            },
            body: JSON.stringify({ action: view }),
          }
        );
        data = await resp.json();
        if (data.error) throw new Error(data.error);
      }

      // Show the table and title
      subscriptionTableTitle.style.display = "block";
      document.getElementById("subscription-table-container").style.display = "block";

      subscriptionTable.innerHTML = "";
      subscriptionTableHead.innerHTML = "";

      if (view === "pendingpayments") {
        subscriptionTableTitle.textContent = "Pending Payments";
        subscriptionTableHead.innerHTML = `
          <tr>
            <th>Phone <button class="sort-btn" data-column="0">↕️</button></th>
            <th>Email <button class="sort-btn" data-column="1">↕️</button></th>
            <th>Amount <button class="sort-btn" data-column="2">↕️</button></th>
            <th>Subscription <button class="sort-btn" data-column="3">↕️</button></th>
            <th>Timestamp <button class="sort-btn" data-column="4">↕️</button></th>
            <th>Action</th>
          </tr>`;
        const pending = data.pendingPayments || [];
        showCountBadge(`Pending: ${pending.length} rows`, "fa-solid fa-clock");
        if (!pending.length) {
          subscriptionTable.innerHTML = `<tr><td colspan="6" style="text-align:center;">No pending payments found.</td></tr>`;
        } else {
          pending.forEach((row) => {
            const tr = document.createElement("tr");
            const ts = row.timestamp ? formatCompactDate(row.timestamp) : "";
            tr.innerHTML = `
              <td data-label="Phone"><span class="truncate-text" title="Click to copy" onclick="navigator.clipboard.writeText('${row.phone}'); showMessage('Copied phone number!', 'success')">${row.phone}</span></td>
              <td data-label="Email"><span class="truncate-text" title="Click to copy" onclick="navigator.clipboard.writeText('${row.accemail}'); showMessage('Copied email!', 'success')">${row.accemail}</span></td>
              <td data-label="Amount">${row.amount}</td>
              <td data-label="Subscription">${row.sub}</td>
              <td data-label="Timestamp">${ts}</td>
              <td data-label="Action"><button class="btn-table-action btn-success mark-paid-btn" data-id="${row.id}"><i class="fa-solid fa-check"></i> Mark as Paid</button></td>`;
            subscriptionTable.appendChild(tr);
          });
        }
      } else if (view === "pendingrenewals") {
        subscriptionTableTitle.textContent = "Unpaid Netflix Renewals";
        subscriptionTableHead.innerHTML = `
          <tr>
            <th>ID <button class="sort-btn" data-column="0">↕️</button></th>
            <th>Timestamp <button class="sort-btn" data-column="1">↕️</button></th>
            <th>Phone <button class="sort-btn" data-column="2">↕️</button></th>
            <th>Duration<button class="sort-btn" data-column="3">↕️</button></th>
            <th>Email <button class="sort-btn" data-column="4">↕️</button></th>
            <th>Paid</th>
            <th>Actions</th>
          </tr>`;
        const pendingRenewals = data.pendingRenewals || [];
        showCountBadge(`Unpaid NF: ${pendingRenewals.length} rows`, "fa-solid fa-layer-group");
        if (!pendingRenewals.length) {
          subscriptionTable.innerHTML = `<tr><td colspan="7" style="text-align:center;">No unpaid renewals found.</td></tr>`;
        } else {
          pendingRenewals.forEach((row) => {
            const tr = document.createElement("tr");
            const ts = row.timestamp ? formatCompactDate(row.timestamp) : "";
            tr.innerHTML = `
              <td data-label="ID">${row.id ?? ""}</td>
              <td data-label="Timestamp">${ts}</td>
              <td data-label="Phone"><span class="truncate-text" title="Click to copy" onclick="navigator.clipboard.writeText('${row.phone || ''}'); showMessage('Copied phone number!', 'success')">${row.phone ?? ""}</span></td>
              <td data-label="Duration">${row.duration ?? ""}</td>
              <td data-label="Email"><span class="truncate-text" title="Click to copy" onclick="navigator.clipboard.writeText('${row.accemail || ''}'); showMessage('Copied email!', 'success')">${row.accemail ?? ""}</span></td>
              <td data-label="Paid">${row.paid}</td>
              <td data-label="Actions">
                <div class="button-group" style="display:flex; gap:8px;">
                  <button class="btn-table-action btn-delete cancel-sub-btn" data-id="${row.id}"><i class="fa-solid fa-xmark"></i> Cancel</button>
                  <button class="btn-table-action btn-update placeholder2-btn" data-id="${row.id}"><i class="fa-solid fa-calendar-plus"></i> Renew</button>
                </div>
              </td>`;
            subscriptionTable.appendChild(tr);
          });
        }
      } else if (view === "unpaidanghami" || view === "anghami_SKIPPED") {
        subscriptionTableTitle.textContent = view === "unpaidanghami" ? "Unpaid Anghami Renewals" : "Skipped Anghami Renewals";
        subscriptionTableHead.innerHTML = `
          <tr>
            <th>ID <button class="sort-btn" data-column="0">↕️</button></th>
            <th>Timestamp <button class="sort-btn" data-column="1">↕️</button></th>
            <th>Phone <button class="sort-btn" data-column="2">↕️</button></th>
            <th>Duration <button class="sort-btn" data-column="3">↕️</button></th>
            <th>Email <button class="sort-btn" data-column="4">↕️</button></th>
            <th>Paid</th>
            <th>Actions</th>
          </tr>`;
        const rows = data.unpaidAnghamis || [];
        showCountBadge(view === "unpaidanghami" ? `Unpaid Ang: ${rows.length} rows` : `Skipped Ang: ${rows.length} rows`, "fa-solid fa-music");
        subscriptionTable.innerHTML = "";
        if (!rows.length) {
          subscriptionTable.innerHTML = `<tr><td colspan="7" style="text-align:center;">No ${view === "unpaidanghami" ? "unpaid" : "skipped"} Anghami renewals.</td></tr>`;
        } else {
          rows.forEach(row => {
            const ts = row.timestamp ? formatCompactDate(row.timestamp) : "";
            subscriptionTable.insertAdjacentHTML("beforeend", `
              <tr>
                <td data-label="ID">${row.id ?? ""}</td>
                <td data-label="Timestamp">${ts}</td>
                <td data-label="Phone"><span class="truncate-text" title="Click to copy" onclick="navigator.clipboard.writeText('${row.phone || ''}'); showMessage('Copied phone number!', 'success')">${row.phone ?? ""}</span></td>
                <td data-label="Duration">${row.duration ?? ""}</td>
                <td data-label="Email"><span class="truncate-text" title="Click to copy" onclick="navigator.clipboard.writeText('${row.accemail || ''}'); showMessage('Copied email!', 'success')">${row.accemail ?? ""}</span></td>
                <td data-label="Paid">${row.paid ?? ""}</td>
                <td data-label="Actions">
                  <div style="display:flex; gap:8px;">
                    <button class="btn-table-action btn-delete cancel-anghami-btn" data-id="${row.id}"><i class="fa-solid fa-xmark"></i> Cancel</button>
                    ${view === "unpaidanghami" ? `
                    <button class="btn-table-action btn-hold-skip skip-anghami-btn" data-id="${row.id}"><i class="fa-solid fa-forward"></i> Hold to Skip</button>
                    ` : ''}
                  </div>
                </td>
              </tr>
            `);
          });
          if (view === "unpaidanghami") {
            subscriptionTable.querySelectorAll(".skip-anghami-btn").forEach(btn => {
              bindHoldToSkip(btn, () => {
                const payId = Number(btn.dataset.id);
                skipAnghamiSubscription(payId, btn);
              });
            });
          }
        }
      } else if (view === "anghami_filtered") {
        subscriptionTableTitle.textContent = "Anghami Filtered (Username & Link Email)";
        subscriptionTableHead.innerHTML = `
          <tr>
            <th>Sub ID <button class="sort-btn" data-column="0">↕️</button></th>
            <th>Phone <button class="sort-btn" data-column="1">↕️</button></th>
            <th>Username <button class="sort-btn" data-column="2">↕️</button></th>
            <th>Link Email <button class="sort-btn" data-column="3">↕️</button></th>
            <th>Duration <button class="sort-btn" data-column="4">↕️</button></th>
            <th>Expiry <button class="sort-btn" data-column="5">↕️</button></th>
            <th>Actions</th>
          </tr>`;
        const rows = data.filteredAnghami || [];
        const nowMs = Date.now();
        const isActive = (r) => r.expiry && new Date(r.expiry).getTime() > nowMs;
        const activeCount = rows.filter(isActive).length;
        showCountBadge(`Filtered Anghami: ${rows.length} rows (${activeCount} active, ${rows.length - activeCount} expired)`, "fa-solid fa-music");
        subscriptionTable.innerHTML = "";
        if (!rows.length) {
          subscriptionTable.innerHTML = `<tr><td colspan="7" style="text-align:center;">No matching Anghami subscriptions found.</td></tr>`;
        } else {
          rows.forEach(row => {
            const exp = row.expiry ? formatCompactDate(row.expiry) : "";
            const rowClass = isActive(row) ? "ang-row-active" : "ang-row-expired";
            subscriptionTable.insertAdjacentHTML("beforeend", `
              <tr class="${rowClass}">
                <td data-label="Sub ID">${row.sub_id ?? ""}</td>
                <td data-label="Phone"><span class="truncate-text" title="Click to copy" onclick="navigator.clipboard.writeText('${row.phone || ''}'); showMessage('Copied phone number!', 'success')">${row.phone ?? ""}</span></td>
                <td data-label="Username"><span id="username-val-${row.sub_id}">${row.username ?? ""}</span></td>
                <td data-label="Link Email"><span class="truncate-text" title="Click to copy" onclick="navigator.clipboard.writeText('${row.accemail || ''}'); showMessage('Copied email!', 'success')">${row.accemail ?? ""}</span></td>
                <td data-label="Duration">${row.duration ?? ""}</td>
                <td data-label="Expiry">${exp}</td>
                <td data-label="Actions">
                  <button class="btn-table-action btn-update update-anghami-username-btn" data-sub-id="${row.sub_id}" data-username="${row.username ?? ""}"><i class="fa-solid fa-pen-to-square"></i> Update Username</button>
                </td>
              </tr>
            `);
          });

          subscriptionTable.querySelectorAll(".update-anghami-username-btn").forEach(btn => {
            btn.addEventListener("click", async () => {
              const subId = btn.dataset.subId;
              const currentUsername = btn.dataset.username;
              const newUsername = prompt("Enter new username for subscription ID " + subId + ":", currentUsername);
              if (newUsername === null) return;
              const trimmed = newUsername.trim();
              if (!trimmed) {
                showMessage("Username cannot be empty", "error");
                return;
              }
              showSpinner(true);
              try {
                const res = await fetch(`${window.SUPABASE_URL}/functions/v1/update_anghami_username`, {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${await window.pnlToken()}`,
                  },
                  body: JSON.stringify({ sub_id: Number(subId), username: trimmed }),
                });
                const resData = await readReply(res);
                if (!res.ok || resData.error) {
                  throw new Error(resData.error || "Failed to update username");
                }
                showMessage("Username updated successfully!", "success");
                btn.dataset.username = trimmed;
                const span = document.getElementById(`username-val-${subId}`);
                if (span) span.textContent = trimmed;
              } catch (err) {
                showMessage(err.message || "Failed to update username", "error");
              } finally {
                showSpinner(false);
              }
            });
          });
        }
      } else if (view === "unpaidgpt") {
        subscriptionTableTitle.textContent = "Unpaid GPT Renewals";
        subscriptionTableHead.innerHTML = `
          <tr>
            <th>ID <button class="sort-btn" data-column="0">↕️</button></th>
            <th>Timestamp <button class="sort-btn" data-column="1">↕️</button></th>
            <th>Phone <button class="sort-btn" data-column="2">↕️</button></th>
            <th>Duration <button class="sort-btn" data-column="3">↕️</button></th>
            <th>Email <button class="sort-btn" data-column="4">↕️</button></th>
            <th>Expireds <button class="sort-btn" data-column="5">↕️</button></th>
            <th>Paid</th>
            <th>Actions</th>
          </tr>`;
        const EXCLUDED_DOMAINS = new Set([
          "gmail.com",
          "googlemail.com",
          "hotmail.com",
          "hotmail.co.uk",
          "hotmail.fr",
          "hotmail.es",
          "outlook.com",
          "outlook.sa",
          "live.com",
          "msn.com",
          "yahoo.com",
          "yahoo.co.uk",
          "yahoo.fr",
          "ymail.com",
          "icloud.com",
          "me.com",
          "mac.com",
          "aol.com",
          "proton.me",
          "protonmail.com",
          "zoho.com",
          "gmx.com",
          "gmx.net",
          "mail.com",
        ]);
        const rows = (data.unpaidGpts || []).filter(row => {
          const email = String(row.accemail || "").trim().toLowerCase();
          const parts = email.split("@");
          const domain = parts.length > 1 ? parts.pop() : "";
          return domain && !EXCLUDED_DOMAINS.has(domain);
        });
        showCountBadge(`Unpaid GPT: ${rows.length} rows`, "fa-solid fa-robot");
        subscriptionTable.innerHTML = "";
        if (!rows.length) {
          subscriptionTable.innerHTML = `<tr><td colspan="8" style="text-align:center;">No unpaid GPT renewals.</td></tr>`;
        } else {
          rows.forEach(row => {
            const ts = row.timestamp ? formatCompactDate(row.timestamp) : "";
            const emailAttr = (row.accemail || "").trim().toLowerCase();
            subscriptionTable.insertAdjacentHTML("beforeend", `
              <tr data-accemail="${emailAttr}">
                <td data-label="ID">${row.id ?? ""}</td>
                <td data-label="Timestamp">${ts}</td>
                <td data-label="Phone"><span class="truncate-text" title="Click to copy" onclick="navigator.clipboard.writeText('${row.phone || ''}'); showMessage('Copied phone number!', 'success')">${row.phone ?? ""}</span></td>
                <td data-label="Duration">${row.duration ?? ""}</td>
                <td data-label="Email"><span class="truncate-text" title="Click to copy" onclick="navigator.clipboard.writeText('${row.accemail || ''}'); showMessage('Copied email!', 'success')">${row.accemail ?? ""}</span></td>
                <td data-label="Expireds">${row.expireds ?? 0}</td>
                <td data-label="Paid">${row.paid ?? ""}</td>
                <td data-label="Actions"><button class="btn-table-action btn-delete gpt-cancel-btn" data-id="${row.id}"><i class="fa-solid fa-xmark"></i> Cancel</button> <button class="btn-table-action gpt-hide-btn" data-id="${row.id}" data-email="${emailAttr}"><i class="fa-solid fa-eye-slash"></i> Hide Acc</button></td>
              </tr>
            `);
          });
        }
      } else if (view === "expiredprivatesubs") {
        subscriptionTableTitle.textContent = "Expired Private Subscriptions";
        subscriptionTableHead.innerHTML = `
          <tr>
            <th>ID <button class="sort-btn" data-column="0">↕️</button></th>
            <th>Email <button class="sort-btn" data-column="1">↕️</button></th>
            <th>Phone <button class="sort-btn" data-column="2">↕️</button></th>
            <th>Team ID <button class="sort-btn" data-column="3">↕️</button></th>
            <th>Start Date <button class="sort-btn" data-column="4">↕️</button></th>
            <th>Expiry <button class="sort-btn" data-column="5">↕️</button></th>
            <th>Confirmed <button class="sort-btn" data-column="6">↕️</button></th>
            <th>Actions</th>
          </tr>`;
        const rows = data.data || [];
        showCountBadge(`Expired Private: ${rows.length} rows`, "fa-solid fa-user-xmark");
        subscriptionTable.innerHTML = "";
        if (!rows.length) {
          subscriptionTable.innerHTML = `<tr><td colspan="8" style="text-align:center;">No expired private subscriptions found.</td></tr>`;
        } else {
          window.expiredPrivateSubsData = rows;
          rows.forEach((row, idx) => {
            const startDate = row.ts ? formatCompactDate(row.ts) : "";
            const expiryDate = row.expiry ? formatCompactDate(row.expiry) : "";
            let confirmedClass = "";
            if (row.confirmed_date === "yes") confirmedClass = "style='color:#10b981; font-weight:bold;'";
            else if (row.confirmed_date === "no") confirmedClass = "style='color:#f59e0b; font-weight:bold;'";
            else if (row.confirmed_date === "wrong") confirmedClass = "style='color:#ef4444; font-weight:bold;'";
            subscriptionTable.insertAdjacentHTML("beforeend", `
              <tr>
                <td data-label="ID">${row.id ?? ""}</td>
                <td data-label="Email"><span class="truncate-text" title="Click to copy" onclick="navigator.clipboard.writeText('${row.customer_email || ''}'); showMessage('Copied email!', 'success')">${row.customer_email ?? ""}</span></td>
                <td data-label="Phone"><span class="truncate-text" title="Click to copy" onclick="navigator.clipboard.writeText('${row.phone || ''}'); showMessage('Copied phone number!', 'success')">${row.phone ?? ""}</span></td>
                <td data-label="Team ID"><code class="code-pill" title="Click to copy" onclick="navigator.clipboard.writeText('${row.team_id || ''}'); showMessage('Copied Team ID!', 'success')">${row.team_id ?? ""}</code></td>
                <td data-label="Start Date">${startDate}</td>
                <td data-label="Expiry">${expiryDate}</td>
                <td data-label="Confirmed" ${confirmedClass}>${row.confirmed_date ?? ""}</td>
                <td data-label="Actions">
                  <div class="button-group" style="display:flex; gap:8px;">
                    <button class="btn-table-action btn-update update-private-btn" data-index="${idx}"><i class="fa-solid fa-pen-to-square"></i> Update</button>
                    <button class="btn-table-action btn-delete delete-private-btn" data-email="${row.customer_email}" data-id="${row.id}"><i class="fa-solid fa-trash"></i> Delete</button>
                  </div>
                </td>
              </tr>
            `);
          });
        }
      } else {
        subscriptionTableTitle.textContent = "All Subscriptions";
        subscriptionTableHead.innerHTML = `
          <tr>
            <th>Phone</th>
            <th>Acc Email</th>
            <th>Duration</th>
            <th>Expiry</th>
          </tr>`;
        const subs = data.subscriptions || [];
        showCountBadge(`Total: ${subs.length} rows`, "fa-solid fa-database");
        if (!subs.length) {
          subscriptionTable.innerHTML = `<tr><td colspan="4" style="text-align:center;">No subscriptions found.</td></tr>`;
        } else {
          subs.forEach((row) => {
            const expiry = row.expiry ? formatCompactDate(row.expiry) : "";
            const tr = document.createElement("tr");
            tr.innerHTML = `
              <td data-label="Phone"><span class="truncate-text" title="Click to copy" onclick="navigator.clipboard.writeText('${row.phone || ''}'); showMessage('Copied phone number!', 'success')">${row.phone ?? ""}</span></td>
              <td data-label="Acc Email"><span class="truncate-text" title="Click to copy" onclick="navigator.clipboard.writeText('${row.accemail || ''}'); showMessage('Copied email!', 'success')">${row.accemail ?? ""}</span></td>
              <td data-label="Duration">${row.duration}</td>
              <td data-label="Expiry">${expiry}</td>`;
            subscriptionTable.appendChild(tr);
          });
        }
      }
      filterSubscriptionsTable();
    } catch (err) {
      console.error("Error fetching data:", err);
      showMessage("Error fetching data.", "error");
    } finally {
      showSpinner(false);
    }
  };
  // Initial Load: Do NOT fetch "pendingpayment" automatically.
  // The user must select it from the dropdown (which now defaults to empty).
  // viewSelector.value = "pendingpayments";
  // fetchSubscriptionsData("pendingpayments");

  // Just fetch KPIs
  fetchDashboardKpis();

  // Force reset selector to empty on load so it matches the "nothing loaded" state
  if (viewSelector) viewSelector.value = "";

  viewSelector.addEventListener("change", e =>
    fetchSubscriptionsData(e.target.value)
  );

  const markAsPaid = async (id) => {
    showSpinner(true);
    clearMessage();
    try {
      const resp = await fetch(
        window.SUPABASE_URL + "/functions/v1/markaspaid",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${await window.pnlToken()}`,
          },
          body: JSON.stringify({ id }),
        }
      );
      const { error } = await readReply(resp);
      if (!resp.ok || error) throw new Error(error || `HTTP Error ${resp.status}`);
      showMessage(`Payment ${id} marked paid.`, "success");
      
      // Remove row locally
      const rowToRemove = subscriptionTable.querySelector(`button.mark-paid-btn[data-id="${id}"]`);
      if (rowToRemove) {
        rowToRemove.closest("tr")?.remove();
      } else {
        const altRow = subscriptionTable.querySelector(`[data-id="${id}"]`);
        altRow?.closest("tr")?.remove();
      }
      
      fetchDashboardKpis();
    } catch (err) {
      console.error(err);
      showMessage("Error marking as paid.", "error");
    } finally {
      showSpinner(false);
    }
  };


  const placeholderAction1 = (id) => alert(`Placeholder 1 for ${id}`);
  window.placeholderAction2 = (id) => openExtendModal(id);

  const openCancelModal = (payId) => {
    modalContent.innerHTML = "";
    currentPayId = payId;
    loadCancelDetails();
    cancelModal.style.display = "flex";
  };

  // ---- REWRITE: updateDurationOptions() and related serviceSelector change event for Canva ----
  function updateDurationOptions() {
    const durationSelect = document.getElementById("duration");
    if (!durationSelect) return;
    durationSelect.innerHTML = "";
    const svc = serviceSelector.value.toLowerCase();
    if (svc === "anghami") {
      [1, 3, 6, 12].forEach(m =>
        durationSelect.appendChild(new Option(`${m} months`, `${m} `))
      );
    } else if (svc === "canva") {
      [1, 3, 6, 0].forEach(m => {
        if (m === 0) {
          durationSelect.appendChild(new Option(`Lifetime`, "0"));
        } else {
          durationSelect.appendChild(new Option(`${m} month${m > 1 ? "s" : ""} `, `${m} `));
        }
      });
    } else if (svc === "chatgpt") {
      [1, 3, 6, 12].forEach(m =>
        durationSelect.appendChild(new Option(`${m} months`, `${m} `))
      );
    } else if (svc === "gpt private") {
      [1, 3, 6, 12].forEach(m =>
        durationSelect.appendChild(new Option(`${m} months`, `${m} `))
      );
    } else {
      [1, 3, 6, 12].forEach(m =>
        durationSelect.appendChild(new Option(`${m} month${m > 1 ? "s" : ""} `, `${m} `))
      );
    }
  }

  serviceSelector.addEventListener("change", () => {
    const svc = serviceSelector.value.toLowerCase();
    if (svc === "anghami") {
      usernameInput.style.display = "block";
    } else {
      usernameInput.style.display = "none";
      usernameInput.value = "";
    }
    updateDurationOptions();

    // CapCut (1 month), Adobe keys (1 month), private ChatGPT accounts (1 month) and Gemini Plus (6 months) are
    // fixed-length products: lock the duration field
    const FIXED_MONTHS = { capcut: "1", adobe: "1", gemini: "6", "gpt solo": "1" };
    // Spotify starts at 12 months but staff can change it
    const DEFAULT_MONTHS = { spotify: "12" };
    const durationInput = document.getElementById("duration");
    if (durationInput) {
      if (FIXED_MONTHS[svc]) {
        durationInput.value = FIXED_MONTHS[svc];
        durationInput.readOnly = true;
        delete durationInput.dataset.prefilled;
      } else {
        // Clear a value the form filled in itself, so it never carries over to another product
        if (durationInput.readOnly || durationInput.dataset.prefilled) durationInput.value = "";
        durationInput.readOnly = false;
        delete durationInput.dataset.prefilled;
        if (DEFAULT_MONTHS[svc]) {
          durationInput.value = DEFAULT_MONTHS[svc];
          durationInput.dataset.prefilled = "1";
        }
      }
    }
  });
  // Clicking a prefilled duration selects it, so typing replaces it
  document.getElementById("duration")?.addEventListener("focus", (e) => {
    if (e.target.dataset.prefilled && !e.target.readOnly) e.target.select();
  });
  // form.reset() changes the service select without firing "change"; resync dependent fields after it
  adminForm.addEventListener("reset", () =>
    setTimeout(() => serviceSelector.dispatchEvent(new Event("change")))
  );

  document.addEventListener("DOMContentLoaded", () => {
    serviceSelector.dispatchEvent(new Event("change"));
  });
  // ---- END REWRITE ----

  const loadCancelDetails = async () => {
    let detail = null;
    try {
      const jwt = (await window.supabaseClient.auth.getSession()).data
        .session?.access_token;
      const headers = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${jwt}`,
      };
      const detailRes = await fetch(
        `${window.SUPABASE_URL}/functions/v1/canceluser`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({ action: "getdetails", pay_id: currentPayId }),
        }
      );
      detail = await readReply(detailRes);
      if (!detailRes.ok || detail.error) {
        // e.g. the server refuses a payment that is not a Netflix one: say so, offer no password change
        const p = document.createElement("p");
        p.style.cssText = "color:#ef4444;font-weight:bold;text-align:center";
        p.textContent = detail.error || `Could not load the details (HTTP ${detailRes.status})`;
        modalContent.innerHTML = "";
        modalContent.appendChild(p);
        injectCloseButton();
        return;
      }
      if (!detail || typeof detail !== "object") detail = {};
      detail.accemail = detail.accemail || "";
      detail.password = detail.password || "";
      detail.user = detail.user || "";
      modalContent.innerHTML = `
        <p><strong>Email:</strong> ${detail.accemail}
          <button class="copy-btn" data-value="${detail.accemail}"><i class="fa-regular fa-copy"></i> Copy</button></p>
        <p><strong>Password:</strong> ${detail.password}
           <button class="copy-btn" data-value="${detail.password}"><i class="fa-regular fa-copy"></i> Copy</button></p>
        <p><strong>User:</strong> ${detail.user}</p>
        <p class="warning-text">
          Delete the profile, recreate it, and kick out the user's devices.
        </p>
        <input id="new-pass" placeholder="New password" />
        <button id="change-pass" class="btn-primary">Change Password</button>`;
      injectCloseButton();

      document.getElementById("change-pass").onclick = async () => {
        const newPass = document.getElementById("new-pass").value.trim();
        if (!newPass || !confirm("Confirm password change & deletion?")) return;
        const deleteRes = await fetch(
          `${window.SUPABASE_URL}/functions/v1/canceluser`,
          {
            method: "POST",
            headers,
            body: JSON.stringify({
              action: "delete_user_and_update_password",
              pay_id: currentPayId,
              new_pass: newPass,
            }),
          }
        );
        const { success, otherNumbers, error } = await deleteRes.json();
        if (!success) throw new Error(error || "Failed to delete & update");
        let numbersHTML = "";
        if (Array.isArray(otherNumbers) && otherNumbers.length) {
          numbersHTML = `
            <p style="margin-top:12px;font-weight:bold">Other numbers:</p>
            <ul>
        ${otherNumbers
              .map(({ phone, expiry }) => {
                const expired = new Date(expiry) <= new Date();
                return `
                    <li>
                      ${phone || ""}${expired ? ' <span style="color:red">(expired)</span>' : ""}
                      <button class="copy-btn" data-value="${phone || ""}"><i class="fa-regular fa-copy"></i> Copy</button>
                    </li>`;
              })
              .join("")}
      </ul>`;
        }
        modalContent.innerHTML = `
          <p style="color:#16a34a;font-weight:bold;text-align:center">
            Password changed successfully!
          </p>
          <textarea id="copy-msg" style="opacity:0">
Hello! Your new login details are:
email: ${detail.accemail}
password: ${newPass}
          </textarea>
          <button id="copy-message-btn">Copy message</button>
          ${numbersHTML}
  <div style="display:flex;justify-content:center;margin-top:16px">
    <button id="close-modal-btn" class="btn-primary">Close</button>
  </div>`;
        injectCloseButton();
      };
    } catch (err) {
      console.error("Error in cancel flow:", err);
      showMessage(`Error: ${err.message}`, "error");
    }
  };

  const openExtendModal = (payId) => {
    currentPayId = payId;
    let service = "Netflix";
    const row = Array.from(subscriptionTable.querySelectorAll("tr")).find(tr => {
      return tr.querySelector(`[data-id="${payId}"]`);
    });
    if (row) {
      const subCell = row.cells && row.cells[3];
      if (subCell) {
        if (/anghami/i.test(subCell.textContent)) {
          service = "Anghami";
        } else if (/canva/i.test(subCell.textContent)) {
          service = "Canva";
        }
      }
    }
    let optionsHtml = "";
    if (service.toLowerCase() === "canva") {
      optionsHtml = `
        <option value="1">1 month</option>
        <option value="3">3 months</option>
        <option value="6">6 months</option>
        <option value="0">Lifetime</option>
      `;
    } else {
      optionsHtml = `
        <option value="1">1 month</option>
        <option value="3">3 months</option>
        <option value="6">6 months</option>
        <option value="12">12 months</option>
      `;
    }
    modalContent.innerHTML = `
      <p style="font-weight:bold;text-align:center">Select extension duration</p>
      <select id="extend-months" style="display:block;margin:20px auto">
        ${optionsHtml}
      </select>
      <div style="display:flex;justify-content:center;gap:12px;margin-top:20px">
        <button id="extend-cancel-btn">Cancel</button>
        <button id="extend-confirm-btn" class="btn-primary">Extend</button>
      </div>`;
    injectCloseButton();
    document.getElementById("extend-cancel-btn").onclick = () => {
      if (confirm("Close this modal?")) cancelModal.style.display = "none";
    };
    document.getElementById("extend-confirm-btn").onclick = confirmExtend;
    cancelModal.style.display = "flex";
  };

  const confirmExtend = async () => {
    const value = document.getElementById("extend-months").value;
    // Lifetime = 0 (special)
    const months = parseInt(value, 10);
    const allowed = Array.from(document.getElementById("extend-months").options).map(opt => parseInt(opt.value, 10));
    if (!allowed.includes(months)) return alert("Select a valid duration.");
    // tailor confirmation for "Lifetime"
    let confirmMsg = months === 0 ? "Confirm extend to lifetime?" : `Confirm extend by ${months} month(s)?`;
    if (!confirm(confirmMsg)) return;
    try {
      const jwt = (await window.supabaseClient.auth.getSession()).data.session
        .access_token;
      const res = await fetch(
        `${window.SUPABASE_URL}/functions/v1/extendnf`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${jwt}`,
          },
          body: JSON.stringify({ id: currentPayId, months }),
        }
      );
      const result = await res.json();
      if (!res.ok || result.error) throw new Error(result.error || "Failed");
      modalContent.innerHTML = `
        <p style="color:#16a34a;font-weight:bold;text-align:center">
          Subscription extended${months === 0 ? " to Lifetime!" : ` by ${months} month(s)!`}
        </p>
    <div style="display:flex;justify-content:center;margin-top:16px">
      <button onclick="cancelModal.style.display='none'" class="btn-primary">
        Close
      </button>
    </div>`;
      injectCloseButton();
      // Update/remove row locally
      const view = viewSelector.value;
      const rowToRemove = subscriptionTable.querySelector(`[data-id="${currentPayId}"]`);
      if (rowToRemove) {
        if (view === "pendingrenewals" || view === "pendingpayments") {
          rowToRemove.closest("tr")?.remove();
        } else if (view === "subscriptions") {
          const tr = rowToRemove.closest("tr");
          if (tr && tr.cells && tr.cells.length >= 4) {
            const oldDuration = parseInt(tr.cells[2].textContent, 10) || 0;
            tr.cells[2].textContent = months === 0 ? "Lifetime" : (oldDuration + months);
            
            const oldExpiryText = tr.cells[3].textContent;
            let baseDate = new Date();
            if (oldExpiryText) {
              const parsedDate = new Date(oldExpiryText);
              if (!isNaN(parsedDate.getTime())) {
                baseDate = parsedDate;
              }
            }
            if (months === 0) {
              tr.cells[3].textContent = "Lifetime";
            } else {
              baseDate.setMonth(baseDate.getMonth() + months);
              tr.cells[3].textContent = formatCompactDate(baseDate);
            }
          }
        }
      }
      fetchDashboardKpis();
    } catch (err) {
      console.error("Error extending subscription:", err);
      showMessage(`Error: ${err.message}`, "error");
      cancelModal.style.display = "none";
    }
  };

  function sanitizeInput(str) {
    if (typeof str !== "string") return "";
    return str.replace(/[<>"'`\\]/g, "").trim();
  }
  function sanitizePhone(str) {
    if (typeof str !== "string") return "";
    return str.replace(/\s+/g, "");
  }

  // Purchase attempts keep one id per product + phone until the server gives a definite answer (max 2 hours)
  const purchaseKey = (svc, phone) => `purchase_req:${svc}:${phone}`;
  function purchaseRequestId(svc, phone) {
    try {
      const saved = JSON.parse(localStorage.getItem(purchaseKey(svc, phone)) || "null");
      if (saved && Date.now() - saved.at < 2 * 3600 * 1000) return saved.id;
    } catch (_) { /* start a new one */ }
    const id = crypto.randomUUID();
    try { localStorage.setItem(purchaseKey(svc, phone), JSON.stringify({ id, at: Date.now() })); } catch (_) { /* private mode */ }
    return id;
  }
  function clearPurchaseRequestId(svc, phone) {
    try { localStorage.removeItem(purchaseKey(svc, phone)); } catch (_) { /* private mode */ }
  }

  // ---- Payment check before adding a subscription (edge fn pay_check) ----
  // Resolves true = go on adding, false = staff cancelled. Never adds silently when the check can't run.
  const PAY_HOLD_SECONDS = 3;
  const escHtml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const payTime = (iso) => {
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d)) return "";
    const today = new Date().toDateString() === d.toDateString();
    const t = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    return today ? t : `${d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })} ${t}`;
  };
  const payAmount = (p) => (p && p.amount != null ? `$${Number(p.amount)}` : "a payment");

  function paymentWarningText(r) {
    if (!r) return "The payment check did not answer, so the payment could not be confirmed.";
    const at = payTime(r.mark && r.mark.msg_ts);
    const lastWhish = r.whish_last_call ? ` (the Whish phone last reported at ${payTime(r.whish_last_call)})` : "";
    switch (r.reason) {
      case "used":
        return `The last confirmed payment (${payAmount(r.used)} at ${payTime(r.used && r.used.msg_ts)}) was already used for ${escHtml(r.used && r.used.used_by && r.used.used_by.product) || "a subscription"} at ${payTime(r.used && r.used.used_by && r.used.used_by.at)}. No new payment since.`;
      case "not_found":
        return `The customer sent a Whish notice or screenshot at ${at}, but that transfer was not found in Whish${lastWhish}.`;
      case "offline":
        return `The customer sent a Whish notice at ${at}, but the Whish phone is offline so it could not be confirmed${lastWhish}.`;
      case "checking":
      case "reading":
        return `A payment from ${at} is still being checked. Wait a few seconds and press Submit again.`;
      case "claimed":
        return `The transfer this customer forwarded at ${at} was already forwarded by another chat (${escHtml(r.mark && r.mark.s && r.mark.s.other) || "another number"}).`;
      case "old":
        return `The payment screenshot sent at ${at} is an old receipt${r.mark && r.mark.s && r.mark.s.date ? ` (dated ${escHtml(r.mark.s.date)})` : ""}.`;
      case "wrong_number":
        return `The payment screenshot sent at ${at} shows money sent to another number${r.mark && r.mark.s && r.mark.s.receiver ? ` (${escHtml(r.mark.s.receiver)})` : ""}, not to Teshrij.`;
      case "ambiguous":
        return `The payment sent at ${at} matches more than one transfer, so it could not be confirmed.`;
      case "bad_phone":
        return "This phone number could not be checked.";
      default:
        return "There is no confirmed Whish payment in this chat in the last 24 hours.";
    }
  }

  async function paymentGate({ phone, service, duration }) {
    let r = null;
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 10000);
      const resp = await fetch(window.SUPABASE_URL + "/functions/v1/pay_check", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${await window.pnlToken()}` },
        body: JSON.stringify({ phone, service, duration: Number.isFinite(duration) ? duration : null }),
        signal: ctl.signal,
      });
      clearTimeout(timer);
      const data = await resp.json().catch(() => null);
      if (resp.ok && data && (data.verdict === "ok" || data.verdict === "warn")) r = data;
    } catch (_) { /* treated as "could not check" below */ }
    if (r && r.verdict === "ok") return true;

    return new Promise((resolve) => {
      let done = false;
      const finish = (v) => {
        if (done) return;
        done = true;
        clearInterval(watch);
        cancelModal.style.display = "none";
        resolve(v);
      };
      openModalNode(`
        <div id="pay-warn" style="max-width:440px">
          <h3 style="margin:0 0 8px;color:#f59e0b">⚠️ No confirmed payment</h3>
          <p style="margin:0 0 10px">${paymentWarningText(r)}</p>
          <p style="margin:0 0 14px;font-weight:600">Ask the customer for a screenshot of the payment before adding.</p>
          <p style="margin:0 0 12px;font-size:0.85rem;opacity:0.8">Free fix or replacement for a customer who already paid? Hold to add anyway.</p>
          <div class="hold-wrap">
            <div class="hold-track"><div class="hold-fill" id="pay-hold-fill"></div></div>
            <div class="hold-actions">
              <button class="hold-cta" id="pay-hold-btn" type="button">Hold to add anyway</button>
              <button type="button" id="pay-hold-cancel">Cancel</button>
            </div>
            <div class="hold-hint" id="pay-hold-hint">Hold ${PAY_HOLD_SECONDS}s to ignore the warning</div>
          </div>
        </div>
      `);
      // Any other way of closing the modal (X button, outside click) = cancel
      cancelModal.onclick = (e) => { if (e.target === cancelModal) finish(false); };
      const watch = setInterval(() => {
        if (cancelModal.style.display === "none" || !document.getElementById("pay-warn")) finish(false);
      }, 300);

      const btn = document.getElementById("pay-hold-btn");
      const fill = document.getElementById("pay-hold-fill");
      const hint = document.getElementById("pay-hold-hint");
      document.getElementById("pay-hold-cancel").onclick = () => finish(false);

      const stepMs = 80, total = PAY_HOLD_SECONDS * 1000;
      let t = null, elapsed = 0;
      const start = () => {
        if (t || done) return;
        t = setInterval(() => {
          elapsed += stepMs;
          const pct = Math.min(100, Math.round((elapsed / total) * 100));
          fill.style.width = pct + "%";
          hint.textContent = `Holding… ${pct}%`;
          if (elapsed >= total) {
            clearInterval(t);
            t = null;
            if (r && r.check_id) {
              window.pnlToken().then((tok) => fetch(window.SUPABASE_URL + "/functions/v1/pay_check", {
                method: "POST",
                headers: { "Content-Type": "application/json", "Authorization": `Bearer ${tok}` },
                body: JSON.stringify({ override: r.check_id }),
              })).catch(() => { /* the sale goes on; the log just misses this hold */ });
            }
            finish(true);
          }
        }, stepMs);
      };
      const stop = () => {
        if (t) { clearInterval(t); t = null; }
        if (done) return;
        elapsed = 0;
        fill.style.width = "0%";
        hint.textContent = `Hold ${PAY_HOLD_SECONDS}s to ignore the warning`;
      };
      btn.addEventListener("mousedown", start);
      btn.addEventListener("mouseup", stop);
      btn.addEventListener("mouseleave", stop);
      btn.addEventListener("touchstart", (e) => { e.preventDefault(); start(); }, { passive: false });
      btn.addEventListener("touchend", stop);
      btn.addEventListener("touchcancel", stop);
      btn.addEventListener("keydown", (e) => { if ((e.code === "Space" || e.code === "Enter") && !e.repeat) start(); });
      btn.addEventListener("keyup", (e) => { if (e.code === "Space" || e.code === "Enter") stop(); });
    });
  }

  const init = () => {
    viewSelector.addEventListener("change", (e) =>
      fetchSubscriptionsData(e.target.value)
    );
    adminForm.addEventListener("submit", async (e) => {
      e.preventDefault();

      clearMessage();
      showSpinner(true);
      submitBtn.disabled = true;

      let phone = sanitizeInput(document.getElementById("phone").value);
      phone = sanitizePhone(phone);
      const duration = parseInt(sanitizeInput(document.getElementById("duration").value), 10);
      const paid = true;
      const service = serviceSelector.value;
      const username = sanitizeInput(usernameInput.value);

      const svc = serviceSelector.value.toLowerCase();

      if (svc === "anghami" && !username) {
        showMessage("Username is required for Anghami.", "error");
        showSpinner(false);
        submitBtn.disabled = false;
        return;
      }
      if (svc === "gemini" && duration !== 6) {
        showMessage("Gemini Plus is sold for 6 months only.", "error");
        showSpinner(false);
        submitBtn.disabled = false;
        return;
      }
      if (svc === "adobe" && duration !== 1) {
        showMessage("Adobe keys are 1 month only.", "error");
        showSpinner(false);
        submitBtn.disabled = false;
        return;
      }
      if (svc === "gpt solo" && duration !== 1) {
        showMessage("Private ChatGPT accounts are 1 month only.", "error");
        showSpinner(false);
        submitBtn.disabled = false;
        return;
      }
      const subEmail = sanitizeInput(document.getElementById("sub-email")?.value || "");
      // Canva OR GPT Private: require customer email
      if ((svc === "canva" || svc === "gpt private") && !subEmail) {
        showMessage("Customer email is required.", "error");
        showSpinner(false);
        submitBtn.disabled = false;
        return;
      }

      // Payment check: no confirmed Whish payment in this chat -> warn, and only a 3 s hold adds anyway
      if (!(await paymentGate({ phone, service, duration }))) {
        showMessage("Not added. Ask the customer for a screenshot of the payment.", "error");
        showSpinner(false);
        submitBtn.disabled = false;
        return;
      }

      let endpoint, body = { phone, duration, paid };
      if (svc === "anghami") {
        endpoint = "/functions/v1/addanghami";
        body.username = usernameInput.value.trim();
      } else if (svc === "chatgpt") {
        endpoint = "/functions/v1/addgpt";
      } else if (svc === "canva") {
        endpoint = "/functions/v1/addcanva";
        body.sub_email = subEmail; // required for Canva
      } else if (svc === "spotify") {
        endpoint = "/functions/v1/addspotify";
      } else if (svc === "adobe") {
        endpoint = "/functions/v1/addadobe";
      } else if (svc === "gemini") {
        endpoint = "/functions/v1/addgemini";
        // Same id on any resubmit of this attempt, so the server never buys twice for one click
        body.request_id = purchaseRequestId(svc, phone);
      } else if (svc === "capcut") {
        endpoint = "/functions/v1/addcapcut";
        // Same id on any resubmit of this attempt, so the server never buys twice for one click
        body.request_id = purchaseRequestId(svc, phone);
      } else if (svc === "gpt solo") {
        // Private ChatGPT Plus account: bought from the supplier, delivered as the customer's own portal link
        endpoint = "/functions/v1/addgptsolo";
        // Same id on any resubmit of this attempt, so the server never buys twice for one click
        body.request_id = purchaseRequestId(svc, phone);
      } else if (svc === "gpt private") {
        endpoint = "/functions/v1/addprivate";
        body.email = subEmail;
      } else {
        endpoint = "/functions/v1/addnf";
      }

      try {
        let resp = await fetch(window.SUPABASE_URL + endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${await window.pnlToken()}`
          },
          body: JSON.stringify(body),
        });
        let data = await readReply(resp);
        // A definite answer ends this attempt; an unclear one keeps its id so a retry can't buy twice
        if ((svc === "gemini" || svc === "capcut" || svc === "gpt solo") && (resp.ok || data.code === "NOT_AVAILABLE" || resp.status === 400)) {
          clearPurchaseRequestId(svc, phone);
        }

        // Handle specific "can_extend" case for addprivate (GPT Private)
        if (svc === "gpt private" && resp.status === 400 && data.can_extend === true) {
          if (confirm(data.error + "\n\nWould you like to migrate them to a new team to renew?")) {
            // Retry with extend: true
            resp = await fetch(window.SUPABASE_URL + endpoint, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${await window.pnlToken()}`
              },
              body: JSON.stringify({ ...body, extend: true }),
            });
            data = await readReply(resp);
          } else {
            // User cancelled retry
            showSpinner(false);
            submitBtn.disabled = false;
            return;
          }
        }

        // CapCut: account was bought but saving failed — still surface it so it isn't lost
        if (svc === "capcut" && data.error && data.credentials) {
          showMessage(`Error: ${data.error}`, "error");
          const btn = document.createElement("button");
          btn.textContent = "Copy Purchased Account";
          btn.onclick = async () => {
            await navigator.clipboard.writeText(data.credentials);
            showMessage("Copied!", "success");
          };
          messageBox.appendChild(btn);
          return;
        }

        // Gemini: link was bought but saving failed — still surface it so it isn't lost
        if (svc === "gemini" && data.error && data.link) {
          showMessage(`Error: ${data.error}`, "error");
          const btn = document.createElement("button");
          btn.textContent = "Copy Purchased Link";
          btn.onclick = async () => {
            await navigator.clipboard.writeText(data.link);
            showMessage("Copied!", "success");
          };
          messageBox.appendChild(btn);
          return;
        }

        // Adobe: key was taken but the sale was not saved — still surface it so it isn't lost
        if (svc === "adobe" && data.error && data.key) {
          showMessage(`Error: ${data.error}`, "error");
          const btn = document.createElement("button");
          btn.textContent = "Copy Adobe Key";
          btn.onclick = async () => {
            await navigator.clipboard.writeText(`*Adobe Key*: ${data.key}`);
            showMessage("Copied!", "success");
          };
          messageBox.appendChild(btn);
          return;
        }

        if (!resp.ok || data.error) throw new Error(data.error || "Unknown error occurred");

        if (svc === "anghami") {
          const expiryDate = new Date();
          expiryDate.setMonth(expiryDate.getMonth() + duration);
          const formattedExpiry = expiryDate.toLocaleDateString('en-GB', {
            weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
          });

          showMessage("", "success");
          fetchDashboardKpis();
          const btn = document.createElement("button");
          btn.textContent = "Copy Anghami Info";
          btn.onclick = async () => {
            await navigator.clipboard.writeText(
              `*link*: ${data.link}\n*expiry*: ${formattedExpiry}`
            );
            showMessage("Copied!", "success");
          };
          messageBox.appendChild(btn);
        } else if (svc === "chatgpt" || svc === "gpt solo") {
          // "gpt solo" (private account) answers like a shared sale: the customer's own link + expiry
          showMessage(data.warning ? `Warning: ${data.warning}` : "", data.warning ? "error" : "success");
          fetchDashboardKpis();
          let expiryString;
          if (data.expiry) {
            const expiryDate = new Date(data.expiry);
            if (!isNaN(expiryDate.getTime())) {
              expiryString = expiryDate.toLocaleDateString('en-GB', {
                weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
              });
            } else {
              expiryString = data.expiry;
            }
          } else {
            const expiryDate = new Date();
            expiryDate.setMonth(expiryDate.getMonth() + duration);
            expiryString = expiryDate.toLocaleDateString('en-GB', {
              weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
            });
          }
          const btn = document.createElement("button");
          btn.className = "copy-btn";
          btn.style.marginTop = "10px";
          btn.style.display = "inline-flex";
          btn.innerHTML = `<i class="fa-regular fa-copy"></i> Copy ChatGPT Info`;
          btn.onclick = async () => {
            await navigator.clipboard.writeText(
              `*link*: ${data.link || ""}\n*expiry*: ${expiryString}`
            );
            showMessage("Copied ChatGPT info!", "success");
          };
          messageBox.appendChild(btn);
        } else if (svc === "canva") {
          showMessage("", "success");
          fetchDashboardKpis();

          let expiryString = "";
          if (data.expiry) {
            if (
              typeof data.expiry === "string" &&
              data.expiry.trim().toLowerCase() === "lifetime"
            ) {
              expiryString = "Lifetime";
            } else {
              const expiryDate = new Date(data.expiry);
              if (!isNaN(expiryDate.getTime())) {
                expiryString = expiryDate.toLocaleDateString('en-GB', {
                  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
                });
              } else {
                expiryString = data.expiry;
              }
            }
          } else {
            const expiryDate = new Date();
            expiryDate.setMonth(expiryDate.getMonth() + duration);
            expiryString = expiryDate.toLocaleDateString('en-GB', {
              weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
            });
          }

          const btn = document.createElement("button");
          btn.textContent = "Copy Canva Info";
          btn.onclick = async () => {
            await navigator.clipboard.writeText(
              `*link*: ${data.link || ""}\n*expiry*: ${expiryString}`
            );
            showMessage("Copied!", "success");
          };
          messageBox.appendChild(btn);

          const subEmailInput = document.getElementById("sub-email");
          if (subEmailInput) subEmailInput.value = "";

        } else if (svc === "gemini") {
          showMessage(data.warning ? `Warning: ${data.warning}` : "", data.warning ? "error" : "success");
          fetchDashboardKpis();
          const expiryString = new Date(data.expiry).toLocaleDateString('en-GB', {
            weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
          });
          const btn = document.createElement("button");
          btn.textContent = "Copy Gemini Info";
          btn.onclick = async () => {
            await navigator.clipboard.writeText(
              `*link*: ${data.link}\n*expiry*: ${expiryString}`
            );
            showMessage("Copied!", "success");
          };
          messageBox.appendChild(btn);
        } else if (svc === "capcut") {
          showMessage(data.warning ? `Warning: ${data.warning}` : "", data.warning ? "error" : "success");
          fetchDashboardKpis();
          const expiryString = new Date(data.expiry).toLocaleDateString('en-GB', {
            weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
          });
          const accountText = data.email && data.password
            ? `*e-mail*: ${data.email}\n*password*: ${data.password}`
            : `*account*: ${data.credentials}`;
          const btn = document.createElement("button");
          btn.textContent = "Copy CapCut Info";
          btn.onclick = async () => {
            await navigator.clipboard.writeText(`${accountText}\n*expiry*: ${expiryString}`);
            showMessage("Copied!", "success");
          };
          messageBox.appendChild(btn);
        } else if (svc === "spotify") {
          showMessage("", "success");
          fetchDashboardKpis();
          const expiryString = new Date(data.expiry).toLocaleDateString('en-GB', {
            weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
          });
          const btn = document.createElement("button");
          btn.textContent = "Copy Spotify Info";
          btn.onclick = async () => {
            // Since 2026-12-12 the customer gets a link (login + email codes), not the raw password
            await navigator.clipboard.writeText(
              data.link
                ? `*Spotify login*: ${data.link}\n*expiry*: ${expiryString}`
                : `*e-mail*: ${data.email}\n*password*: ${data.password}\n*expiry*: ${expiryString}`
            );
            showMessage("Copied!", "success");
          };
          messageBox.appendChild(btn);
        } else if (svc === "adobe") {
          showMessage(data.left != null ? `${data.left} Adobe keys left` : "", "success");
          fetchDashboardKpis();
          const btn = document.createElement("button");
          btn.textContent = "Copy Adobe Key";
          btn.onclick = async () => {
            await navigator.clipboard.writeText(`*Adobe Key*: ${data.key}`);
            showMessage("Copied!", "success");
          };
          messageBox.appendChild(btn);
        } else if (svc === "gpt private") {
          showMessage("Private Invite Sent!", "success");
          fetchDashboardKpis();
          messageBox.innerHTML += `
             <div style="margin-top:10px; padding:10px; background:white; border-left:4px solid green; color:#333;">
               <strong>Success!</strong><br/>
               User: ${body.email}<br/>
               Assigned Team: ${data.team_id}<br/>
               Expiry: ${new Date(data.expiry).toLocaleDateString()}
             </div>
          `;
          adminForm.reset();
        } else {
          showMessage("", "success");
          fetchDashboardKpis();
          const expiryDate = new Date();
          expiryDate.setMonth(expiryDate.getMonth() + duration);
          const formattedExpiry = expiryDate.toLocaleDateString('en-GB', {
            weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
          });
          const btn = document.createElement("button");
          btn.textContent = "Copy Netflix Info";
          btn.onclick = async () => {
            await navigator.clipboard.writeText(
              `*e-mail*: ${data.email}\n*password*: ${data.password}\n*user*: ${data.uses}\n*expiry*: ${formattedExpiry}`
            );
            showMessage("Copied!", "success");
          };
          messageBox.appendChild(btn);
        }
        adminForm.reset();
      } catch (err) {
        showMessage(`Error: ${err.message}`, "error");
      } finally {
        showSpinner(false);
        submitBtn.disabled = false;
      }
    });

    const openReactivateBtn = document.getElementById("open-reactivate-modal");
    const reactivateTpl = document.getElementById("reactivate-modal-template");
    if (openReactivateBtn && reactivateTpl) {
      openReactivateBtn.addEventListener("click", () => {
        // Reset the template state before displaying it
        const phoneInput = document.getElementById("reactivate-phone");
        if (phoneInput) phoneInput.value = "";
        const subSelect = document.getElementById("reactivate-sub-select");
        if (subSelect) {
          subSelect.style.display = "none";
          subSelect.innerHTML = "";
        }
        const reactBtn = document.getElementById("reactivate-btn");
        if (reactBtn) reactBtn.style.display = "none";
        const statusList = document.getElementById("reactivate-status-list");
        if (statusList) {
          statusList.style.display = "none";
          statusList.innerHTML = "";
        }
        const reactMsg = document.getElementById("reactivate-msg");
        if (reactMsg) reactMsg.innerHTML = "";
        const searchContainer = document.getElementById("gpt-search-container");
        if (searchContainer) searchContainer.style.display = "flex";
        const subTitle = document.getElementById("gpt-replace-sub-title");
        if (subTitle) subTitle.style.display = "block";

        reactivateTpl.style.display = "block";
        openModalWith(reactivateTpl);
      });
    }

    const openReactivateLinkBtn = document.getElementById("open-reactivate-link-modal");
    const reactivateLinkTpl = document.getElementById("reactivate-link-modal-template");
    if (openReactivateLinkBtn && reactivateLinkTpl) {
      openReactivateLinkBtn.addEventListener("click", () => {
        const linkInput = document.getElementById("reactivate-link-input");
        if (linkInput) linkInput.value = "";
        const selectContainer = document.getElementById("reactivate-link-select-container");
        if (selectContainer) selectContainer.style.display = "none";
        const subSelect = document.getElementById("reactivate-link-sub-select");
        if (subSelect) {
          subSelect.style.display = "none";
          subSelect.innerHTML = "";
        }
        const reactBtn = document.getElementById("reactivate-link-btn");
        if (reactBtn) {
          reactBtn.style.display = "none";
          reactBtn.disabled = false;
          reactBtn.innerHTML = `<i class="fa-solid fa-bolt" style="color:#fff"></i> Reactivate`;
        }
        const reactMsg = document.getElementById("reactivate-link-msg");
        if (reactMsg) reactMsg.innerHTML = "";
        const searchContainer = document.getElementById("link-search-container");
        if (searchContainer) searchContainer.style.display = "flex";
        const subTitle = document.getElementById("link-reactivate-sub-title");
        if (subTitle) subTitle.style.display = "block";

        reactivateLinkTpl.style.display = "block";
        openModalWith(reactivateLinkTpl);
      });
    }

    const openReplaceBtn = document.getElementById("open-replace-modal");
    const replaceTpl = document.getElementById("replace-modal-template");
    if (openReplaceBtn && replaceTpl) {
      openReplaceBtn.addEventListener("click", () => {
        replaceTpl.style.display = "block";
        openModalWith(replaceTpl);
      });
    }

    // --- replace_gpt_teshrijxyz Modal Flow ---
    const openGptXyzBtn = document.getElementById("open-gpt-xyz-modal");
    const gptXyzTpl = document.getElementById("replace-gpt-teshrijxyz-modal-template");
    let currentMatchedSecretId = null;

    if (openGptXyzBtn && gptXyzTpl) {
      openGptXyzBtn.addEventListener("click", () => {
        // Reset state
        const searchInput = document.getElementById("gpt-xyz-search-input");
        if (searchInput) searchInput.value = "";
        const resultsDiv = document.getElementById("gpt-xyz-results");
        if (resultsDiv) {
          resultsDiv.style.display = "none";
          resultsDiv.innerHTML = "";
        }
        const confirmBtn = document.getElementById("gpt-xyz-confirm-btn");
        if (confirmBtn) confirmBtn.style.display = "none";
        const msgDiv = document.getElementById("gpt-xyz-msg");
        if (msgDiv) msgDiv.innerHTML = "";
        currentMatchedSecretId = null;

        gptXyzTpl.style.display = "block";
        openModalWith(gptXyzTpl);
      });
    }

    const gptXyzSearchBtn = document.getElementById("gpt-xyz-search-btn");
    const gptXyzSearchInput = document.getElementById("gpt-xyz-search-input");
    const gptXyzResultsDiv = document.getElementById("gpt-xyz-results");
    const gptXyzConfirmBtn = document.getElementById("gpt-xyz-confirm-btn");
    const gptXyzMsgDiv = document.getElementById("gpt-xyz-msg");

    if (gptXyzSearchBtn && gptXyzSearchInput && gptXyzResultsDiv && gptXyzConfirmBtn && gptXyzMsgDiv) {
      gptXyzSearchBtn.onclick = async () => {
        gptXyzResultsDiv.style.display = "none";
        gptXyzResultsDiv.innerHTML = "";
        gptXyzConfirmBtn.style.display = "none";
        gptXyzMsgDiv.innerHTML = "";
        currentMatchedSecretId = null;

        const val = gptXyzSearchInput.value.trim();
        if (!val) {
          gptXyzMsgDiv.innerHTML = `<span style="color:#ef4444;">Please enter an email or link.</span>`;
          return;
        }

        gptXyzSearchBtn.disabled = true;
        const oldText = gptXyzSearchBtn.innerHTML;
        gptXyzSearchBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin" style="color:#fff"></i>`;

        try {
          const { data: { session } } = await window.supabaseClient.auth.getSession();
          const token = session?.access_token;
          if (!token) throw new Error("Not authenticated.");

          const res = await fetch(`${window.SUPABASE_URL}/functions/v1/replace_gpt_teshrijxyz`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${token}`
            },
            body: JSON.stringify({ query: val, action: "search" })
          });

          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.error || `HTTP Error ${res.status}`);
          }

          const data = await res.json();
          const matches = data.matches || [];

          if (matches.length === 0) {
            gptXyzMsgDiv.innerHTML = `<span style="color:#f59e0b;">No matching accounts found.</span>`;
            return;
          }

          const match = matches[0];
          currentMatchedSecretId = match.secret_id;

          let twoFaHtml = "";
          if (match.two_factor_key) {
            twoFaHtml = `
              <div style="margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--border);">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                  <span style="color:var(--text-muted); font-size:0.8rem;">Current 2FA Code:</span>
                  <div style="display:flex; gap:8px; align-items:center;">
                    <strong style="color:#a855f7; font-size:1.1rem; font-family:monospace; letter-spacing:1px;">${match.current_code}</strong>
                    <button class="copy-btn" data-value="${match.current_code}" style="padding:2px 6px; font-size:0.7rem;"><i class="fa-regular fa-copy"></i></button>
                  </div>
                </div>
                <div style="display:flex; justify-content:space-between; align-items:center;">
                  <span style="color:var(--text-muted); font-size:0.8rem;">Next 2FA Code:</span>
                  <div style="display:flex; gap:8px; align-items:center;">
                    <strong style="color:var(--text-muted); font-size:1rem; font-family:monospace; letter-spacing:1px;">${match.next_code}</strong>
                    <button class="copy-btn" data-value="${match.next_code}" style="padding:2px 6px; font-size:0.7rem;"><i class="fa-regular fa-copy"></i></button>
                  </div>
                </div>
              </div>
            `;
          } else {
            twoFaHtml = `<div style="margin-top: 10px; color:var(--text-muted); font-size:0.8rem; text-align:center;">No 2FA Key configured.</div>`;
          }

          gptXyzResultsDiv.innerHTML = `
            <div style="display:flex; flex-direction:column; gap:8px;">
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <span style="color:var(--text-muted); font-size:0.8rem;">Email:</span>
                <div style="display:flex; gap:8px; align-items:center;">
                  <span style="font-weight:600; color:#fff; word-break:break-all;">${match.email}</span>
                  <button class="copy-btn" data-value="${match.email}" style="padding:2px 6px; font-size:0.7rem;"><i class="fa-regular fa-copy"></i></button>
                </div>
              </div>
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <span style="color:var(--text-muted); font-size:0.8rem;">Password:</span>
                <div style="display:flex; gap:8px; align-items:center;">
                  <span style="font-weight:600; color:#fff;">${match.password || ""}</span>
                  <button class="copy-btn" data-value="${match.password || ""}" style="padding:2px 6px; font-size:0.7rem;"><i class="fa-regular fa-copy"></i></button>
                </div>
              </div>
              ${twoFaHtml}
            </div>
          `;

          gptXyzResultsDiv.style.display = "block";
          gptXyzConfirmBtn.style.display = "flex";
        } catch (err) {
          console.error(err);
          gptXyzMsgDiv.innerHTML = `<span style="color:#ef4444;">Error: ${err.message}</span>`;
        } finally {
          gptXyzSearchBtn.disabled = false;
          gptXyzSearchBtn.innerHTML = oldText;
        }
      };

      bindHoldToSkip(gptXyzConfirmBtn, async () => {
        if (!currentMatchedSecretId) return;

        gptXyzConfirmBtn.disabled = true;
        const oldBtnText = gptXyzConfirmBtn.innerHTML;
        gptXyzConfirmBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin" style="color:#fff"></i> Replacing...`;
        gptXyzMsgDiv.innerHTML = "";

        try {
          const { data: { session } } = await window.supabaseClient.auth.getSession();
          const token = session?.access_token;
          if (!token) throw new Error("Not authenticated.");

          const res = await fetch(`${window.SUPABASE_URL}/functions/v1/replace_gpt_teshrijxyz`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${token}`
            },
            body: JSON.stringify({ secret_id: currentMatchedSecretId, action: "confirm" })
          });

          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.error || `HTTP Error ${res.status}`);
          }

          const result = await res.json();
          if (result.error) throw new Error(result.error);

          gptXyzConfirmBtn.style.display = "none";
          gptXyzResultsDiv.style.display = "none";
          gptXyzMsgDiv.innerHTML = `
            <div style="margin-top: 10px; background: rgba(168, 85, 247, 0.1); padding: 15px; border-radius: 12px; border: 1px solid #a855f7; text-align: left; font-size: 0.95rem; color: #d8b4fe; margin-bottom: 15px; white-space: pre-line;">
              <i class="fa-solid fa-circle-check"></i> ${result.message || "Successfully replaced!"}
            </div>
            <div style="display:flex;justify-content:center;margin-top:16px">
              <button id="close-gpt-xyz-success-btn" class="pill-btn" style="background:#a855f7; border-color:#a855f7; color:#fff; justify-content:center; width:100%;">Close</button>
            </div>
          `;

          const closeBtn = document.getElementById("close-gpt-xyz-success-btn");
          if (closeBtn) {
            closeBtn.onclick = () => {
              cancelModal.style.display = "none";
            };
          }
          fetchDashboardKpis();
        } catch (err) {
          console.error(err);
          gptXyzMsgDiv.innerHTML = `<span style="color:#ef4444;">Error: ${err.message}</span>`;
        } finally {
          gptXyzConfirmBtn.disabled = false;
          gptXyzConfirmBtn.innerHTML = oldBtnText;
        }
      });
    }

    // --- Trigger functions with robust handling ---
    async function doGenericTrigger(btnId, limitId, endpoint, title, successPrefix) {
      const btn = document.getElementById(btnId);
      if (!btn) return;
      const oldText = btn.textContent;

      clearMessage();
      showSpinner(true);
      btn.disabled = true;
      btn.textContent = "Processing...";

      try {
        const { data: { session } } = await window.supabaseClient.auth.getSession();
        const token = session?.access_token;

        let body = {};
        if (limitId) {
          const limitEl = document.getElementById(limitId);
          body.limit = limitEl ? (Number(limitEl.value) || 500) : 500;
          body.dry_run = false;
        }

        const resp = await fetch(`${window.SUPABASE_URL}${endpoint}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify(body)
        });
        const data = await readReply(resp);
        if (!resp.ok || data.error) throw new Error(data.error || "Error");

        if (data.message) {
          showMessage(data.message, "success");
        } else if (successPrefix) {
          const inserted = data.inserted ?? 0;
          const skipped = data.skipped_existing ?? 0;
          showCountBadge(`${successPrefix}: ${inserted} processed`, "fa-solid fa-bolt-lightning");
          showMessage(`${successPrefix} — inserted: ${inserted}, skipped: ${skipped}`, "success");
        } else {
          showMessage(`Success: ${data.message || "Action completed"}`, "success");
        }

        fetchSubscriptionsData(viewSelector.value);
        fetchDashboardKpis();
      } catch (e) {
        console.error(e);
        showMessage(`Error: ${e.message}`, "error");
      } finally {
        showSpinner(false);
        btn.disabled = false;
        btn.textContent = oldText;
      }
    }

    // Bind Anghami Renew button
    const angBtn = document.getElementById("trigger-anghami-renewals-btn");
    if (angBtn) {
      angBtn.onclick = () => openConfirmHoldModal({
        title: "Create Anghami Pending Renewals",
        body: "This will create unpaid renewal entries for expired Anghami subscriptions.",
        seconds: 3,
        onConfirm: () => doGenericTrigger("trigger-anghami-renewals-btn", "anghami-limit", "/functions/v1/addrenew_anghami", null, "Anghami renewals")
      });
    }

    // Bind Netflix Renew button
    const renewBtn = document.getElementById("trigger-renewals-btn");
    if (renewBtn) {
      renewBtn.onclick = () => openConfirmHoldModal({
        title: "Trigger Renewal Payments",
        body: "This will trigger renewal payments for eligible customers.",
        seconds: 3,
        onConfirm: () => doGenericTrigger("trigger-renewals-btn", null, "/functions/v1/addrenew")
      });
    }

    // Bind GPT Renewals button
    const gptRenewBtn = document.getElementById("trigger-gpt-renewals-btn");
    if (gptRenewBtn) {
      gptRenewBtn.onclick = () => openConfirmHoldModal({
        title: "Add GPT Renewals",
        body: "This will add unpaid renewal payments for eligible GPT subscriptions.",
        seconds: 3,
        onConfirm: () => doGenericTrigger("trigger-gpt-renewals-btn", "gpt-limit", "/functions/v1/addrenew_gpt", null, "GPT renewals")
      });
    }

    // Bind Message trigger button
    const msgBtn = document.getElementById("trigger-msg");
    if (msgBtn) {
      msgBtn.onclick = () => openConfirmHoldModal({
        title: "Trigger Message",
        body: "This will send messages to customers (capped at 200 total, equal share across campaigns).",
        seconds: 3,
        onConfirm: () => doGenericTrigger("trigger-msg", null, "/functions/v1/auto_msg", "Trigger Message", "Campaigns")
      });
    }

    // Bind Ingest Backup file button
    const uploadBackupBtn = document.getElementById("upload-backup-btn");
    const backupFileInput = document.getElementById("backup-file-input");
    if (uploadBackupBtn && backupFileInput) {
      uploadBackupBtn.onclick = () => {
        backupFileInput.value = "";
        backupFileInput.click();
      };

      backupFileInput.onchange = async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;

        openConfirmHoldModal({
          title: "Ingest BSB Backup",
          body: `Upload and ingest "${file.name}" (${(file.size / 1024 / 1024).toFixed(2)} MB) into bsb_messages? Messages will be safely deduplicated by chat_id.`,
          seconds: 2,
          onConfirm: async () => {
            const oldText = uploadBackupBtn.innerHTML;
            try {
              uploadBackupBtn.disabled = true;
              uploadBackupBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Ingesting...`;
              showSpinner(true);
              showMessage(`Ingesting ${file.name}... Please wait.`, "info");

              const session = await window.supabaseClient.auth.getSession();
              const token = session.data?.session?.access_token || window.SUPABASE_ANON_KEY;

              const formData = new FormData();
              formData.append("file", file);

              const resp = await fetch(`${window.SUPABASE_URL}/functions/v1/ingest_backup`, {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${token}`
                },
                body: formData
              });

              const data = await resp.json();
              if (!resp.ok || data.error) {
                throw new Error(data.error || "Failed to ingest backup file");
              }

              showMessage(data.message || `Ingestion complete! ${data.inserted || 0} inserted, ${data.updated || 0} updated.`, "success");
              showCountBadge(`${data.inserted || 0} new msgs`, "fa-solid fa-file-circle-check");
            } catch (err) {
              console.error("[ingest_backup error]", err);
              showMessage(`Error: ${err.message}`, "error");
            } finally {
              showSpinner(false);
              uploadBackupBtn.disabled = false;
              uploadBackupBtn.innerHTML = oldText;
              backupFileInput.value = "";
            }
          }
        });
      };
    }

    // Bind Cancel Private button
    const cancelPrivateBtn = document.getElementById("cancel-private-btn");
    if (cancelPrivateBtn) {
      cancelPrivateBtn.onclick = () => openConfirmHoldModal({
        title: "Cancel Private Subscription",
        body: "This will call the cancelprivate function.",
        seconds: 3,
        onConfirm: () => doGenericTrigger("cancel-private-btn", null, "/functions/v1/cancelprivate")
      });
    }

    subscriptionTable.addEventListener("click", (e) => {
      const targetBtn = e.target.closest("button");
      if (!targetBtn) return;

      if (targetBtn.classList.contains("mark-paid-btn")) {
        markAsPaid(targetBtn.dataset.id);
      } else if (targetBtn.classList.contains("cancel-sub-btn")) {
        openCancelModal(targetBtn.dataset.id);
      } else if (targetBtn.classList.contains("placeholder2-btn")) {
        placeholderAction2(targetBtn.dataset.id);
      } else if (targetBtn.classList.contains("cancel-anghami-btn")) {
        const payId = Number(targetBtn.dataset.id);
        if (!payId) return showMessage("Missing pay id", "error");
        openAnghamiCancelModal(payId);
      } else if (targetBtn.classList.contains("gpt-cancel-btn")) {
        const payId = Number(targetBtn.dataset.id);
        if (!payId) return showMessage("Missing pay id", "error");
        openGptCancelModal(payId);
      } else if (targetBtn.classList.contains("gpt-hide-btn")) {
        const payId = Number(targetBtn.dataset.id);
        if (!payId) return showMessage("Missing pay id", "error");
        buildConfirmModal(
          "Hide account",
          `Hide <strong>${targetBtn.dataset.email || "this account"}</strong> from GPT cancels? It will never appear in this table again. Nothing is cancelled or deleted.`,
          () => hideGptAcc(payId)
        );
      } else if (targetBtn.classList.contains("update-private-btn")) {
        const index = Number(targetBtn.dataset.index);
        const row = window.expiredPrivateSubsData && window.expiredPrivateSubsData[index];
        if (row) openUpdatePrivateModal(row);
      } else if (targetBtn.classList.contains("delete-private-btn")) {
        const email = targetBtn.dataset.email;
        const id = targetBtn.dataset.id;
        deletePrivateSub(email, id);
      }
    });

    if (replaceBtn && replaceEmailInput) {
      replaceBtn.onclick = async () => {
        const oldText = replaceBtn.textContent;
        try {
          const accemail = replaceEmailInput.value.trim();
          if (!accemail) return showMessage("Enter an account email to replace.", "error");

          clearMessage();
          showSpinner(true);
          replaceBtn.disabled = true;
          replaceBtn.textContent = "Processing...";

          const { data: { session } } = await window.supabaseClient.auth.getSession();
          const token = session?.access_token;
          if (!token) throw new Error("Not authenticated.");

          const res = await fetch(`${window.SUPABASE_URL}/functions/v1/replacenf`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
            body: JSON.stringify({ accemail })
          });

          const data = await readReply(res);
          if (!res.ok || data.error) throw new Error(data.error || "Replacement failed.");

          const rows = Array.isArray(data) ? data : (data.replacements || []);
          modalContent.innerHTML = buildReplaceModalList(rows);
          injectCloseButton();
          cancelModal.style.display = "flex";
        } catch (err) {
          console.error(err);
          showMessage(`Error: ${err.message}`, "error");
        } finally {
          showSpinner(false);
          replaceBtn.disabled = false;
          replaceBtn.textContent = oldText;
        }
      };
    }

    modalContent.addEventListener("click", async (e) => {
      const btn = e.target.classList.contains("copy-btn") ? e.target : e.target.closest(".copy-btn");
      if (btn) {
        const val = btn.dataset.value;
        if (val !== undefined && val !== null) {
          navigator.clipboard.writeText(val);
          showMessage("Copied!", "success");
        }
      }
      if (e.target.id === "copy-message-btn") {
        const msgText = document.getElementById("copy-msg")?.value;
        if (msgText) {
          navigator.clipboard.writeText(msgText);
          showMessage("Message copied!", "success");
        }
      }
      if (e.target.id === "close-modal-btn") {
        cancelModal.style.display = "none";
      }
      if (e.target.classList.contains("copy-phone")) {
        const v = e.target.getAttribute("data-phone");
        if (v) {
          await navigator.clipboard.writeText(v);
          showMessage("Phone copied.", "success");
        }
      }
      if (e.target.classList.contains("copy-msg")) {
        const v = e.target.getAttribute("data-msg");
        if (v) {
          const msg = v.replace(/&#10;/g, '\n').replace(/&quot;/g, '"');
          await navigator.clipboard.writeText(msg);
          showMessage("Message copied.", "success");
        }
      }
    });
  };

  return {
    init,
    fetchSubscriptionsData,
  };
})();

document.addEventListener("DOMContentLoaded", () => {
  window.Subscriptions.init();
});
