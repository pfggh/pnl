// Login token for edge-function calls. The JWT expires after ~1 hour; getSession() hands back a
// refreshed one when it is (about to be) expired, so ask for it on every call instead of reusing the
// token read at page load (that caused "Forbidden" on sales after the panel had been open an hour).
window.pnlToken = async () => {
  try {
    const { data: { session } } = await window.supabaseClient.auth.getSession();
    if (session?.access_token) {
      window.authToken = session.access_token;
      return session.access_token;
    }
  } catch (e) {
    console.warn("getSession failed", e);
  }
  return window.authToken;
};
// Keep window.authToken current too (background refreshes, sign-in in another tab).
try {
  window.supabaseClient?.auth?.onAuthStateChange((_event, s) => {
    if (s?.access_token) window.authToken = s.access_token;
  });
} catch (e) { /* never block the panel */ }

document.addEventListener("DOMContentLoaded", async () => {
  // Ensure a valid session (if not, redirect to login)
  const { data: { session } } = await window.supabaseClient.auth.getSession();
  window.authToken = session?.access_token;
  if (!window.authToken) {
    window.location.href = "index.html";
    return;
  }

  window.miscUnlocked = false;

  // Navigation elements
  const subscriptionsLink = document.getElementById("subscriptions-link");
  const accountsLink = document.getElementById("accounts-link");
  const logoutButton = document.getElementById("logout");
  const teamsLink = document.getElementById("teams-link"); // New
  const miscLink = document.getElementById("misc-link"); // New
  const messagingStatsLink = document.getElementById("messaging-stats-link");
  const activityLink = document.getElementById("activity-link");

  // Helper to switch visible page
  const showPage = (pageId) => {
    // Pages
    document.querySelectorAll(".page").forEach(p => p.classList.remove("active"));
    document.getElementById(pageId).classList.add("active");

    // Sidebar Links
    document.querySelectorAll(".sidebar nav ul li a").forEach(a => a.classList.remove("active"));
    if (pageId === "subscriptions-page") subscriptionsLink?.classList.add("active");
    if (pageId === "accounts-page") accountsLink?.classList.add("active");
    if (pageId === "teams-page") teamsLink?.classList.add("active");
    if (pageId === "messaging-stats-page") messagingStatsLink?.classList.add("active");
    if (pageId === "misc-page") miscLink?.classList.add("active");
    if (pageId === "activity-page") activityLink?.classList.add("active");

    if (pageId !== "messaging-stats-page" && window.MessagingStats?.stopLivePolling) {
      window.MessagingStats.stopLivePolling();
    } else if (pageId === "messaging-stats-page" && window.MessagingStats?.startLivePolling) {
      window.MessagingStats.startLivePolling();
    }

    window.scrollTo(0, 0);
  };

  // Sidebar link events
  subscriptionsLink.addEventListener("click", (e) => {
    e.preventDefault();
    showPage("subscriptions-page");
  });

  accountsLink.addEventListener("click", (e) => {
    e.preventDefault();
    showPage("accounts-page");
    const currentAction = document.getElementById("accounts-view-selector").value;
    window.Accounts.fetchAccountsOrIssues(currentAction);
  });

  // Logout button event
  if (logoutButton) {
    logoutButton.addEventListener("click", async () => {
      window.Subscriptions.clearMessage();
      await window.supabaseClient.auth.signOut();
      window.location.href = "/";
    });
  }

  if (teamsLink) {
    teamsLink.addEventListener("click", (e) => {
      e.preventDefault();
      showPage("teams-page");
      // Initialize/Refresh teams data when tab is clicked
      if (window.Teams) window.Teams.init();
    });
  }

  if (messagingStatsLink) {
    messagingStatsLink.addEventListener("click", (e) => {
      e.preventDefault();
      showPage("messaging-stats-page");
      if (window.MessagingStats) {
        window.MessagingStats.init();
        requestAnimationFrame(() => {
          window.MessagingStats.resizeCharts();
        });
      }
    });
  }

  if (activityLink) {
    activityLink.addEventListener("click", (e) => {
      e.preventDefault();
      showPage("activity-page");
      // Loads only when opened (and on Refresh); no background polling.
      if (window.Activity) window.Activity.open();
    });
  }

  if (miscLink) {
    miscLink.addEventListener("click", (e) => {
      e.preventDefault();
      if (window.miscUnlocked) {
        showPage("misc-page");
        // Initialize misc module when tab is clicked
        if (window.Misc) window.Misc.init();
      } else {
        const pinTemplate = document.getElementById("misc-pin-modal-template");
        if (pinTemplate && cancelModal && modalContent) {
          modalContent.innerHTML = pinTemplate.innerHTML;

          // Inject close button
          if (!modalContent.querySelector("#modal-close-btn")) {
            const closeBtn = document.createElement("button");
            closeBtn.id = "modal-close-btn";
            closeBtn.className = "modal-x-btn";
            closeBtn.innerHTML = "&times;";
            closeBtn.setAttribute("aria-label", "Close");
            closeBtn.onclick = (event) => {
              event.preventDefault();
              cancelModal.style.display = "none";
            };
            modalContent.appendChild(closeBtn);
          }

          cancelModal.style.display = "flex";
          cancelModal.onclick = (event) => {
            if (event.target === cancelModal) cancelModal.style.display = "none";
          };

          const pinInput = modalContent.querySelector(".misc-pin-input");
          const errorMsg = modalContent.querySelector(".pin-error-msg");
          const cancelBtn = modalContent.querySelector(".pin-cancel-btn");
          const submitBtn = modalContent.querySelector(".pin-submit-btn");

          if (pinInput) {
            setTimeout(() => pinInput.focus(), 50);
          }

          const verifyPin = () => {
            if (pinInput && pinInput.value === "123") {
              window.miscUnlocked = true;
              cancelModal.style.display = "none";
              showPage("misc-page");
              if (window.Misc) window.Misc.init();
            } else {
              if (errorMsg) errorMsg.style.display = "block";
              if (pinInput) {
                pinInput.value = "";
                pinInput.focus();
              }
            }
          };

          if (cancelBtn) {
            cancelBtn.onclick = () => {
              cancelModal.style.display = "none";
            };
          }

          if (submitBtn) {
            submitBtn.onclick = verifyPin;
          }

          if (pinInput) {
            pinInput.onkeydown = (event) => {
              if (event.key === "Enter") {
                verifyPin();
              }
            };
          }
        }
      }
    });
  }

  // Initial state
  if (subscriptionsLink) subscriptionsLink.classList.add("active");

  // Initialize page modules
  // window.Subscriptions.init(); // Handled by subscriptions.js listener
  // window.Accounts.init(); // Handled by accounts.js listener

  // Initial data load - REMOVED to prevent auto-loading "pendingpayments"
  // await window.Subscriptions.fetchSubscriptionsData("pendingpayments");

  // Sorting logic (Event delegation fix)
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.sort-btn');
    if (!btn) return;

    const table = btn.closest('table');
    const tbody = table.querySelector('tbody');
    const column = parseInt(btn.getAttribute('data-column'), 10);
    const asc = btn.asc = !btn.asc;

    const getCellValue = (tr, idx) => {
      const cell = tr.children[idx];
      return cell ? (cell.innerText || cell.textContent) : '';
    };

    const comparer = (idx, asc) => (a, b) => ((v1, v2) =>
      v1 !== '' && v2 !== '' && !isNaN(v1) && !isNaN(v2)
        ? v1 - v2
        : v1.toString().localeCompare(v2)
    )(getCellValue(asc ? a : b, idx), getCellValue(asc ? b : a, idx));

    Array.from(tbody.querySelectorAll('tr'))
      .sort(comparer(column, asc))
      .forEach(tr => tbody.appendChild(tr));

    table.querySelectorAll('.sort-btn').forEach(b => b.textContent = '↕️');
    btn.textContent = asc ? '🔼' : '🔽';
  });
  // ... (inside the document.DOMContentLoaded script context of panel.html)

  // Reuse the global modal elements and currentPayId as defined for cancellation:
  let currentPayId = null;
  const cancelModal = document.getElementById("cancel-modal");
  const modalContent = document.getElementById("modal-content");

  // Function to open the extend modal for a given pay ID
  window.openExtendModal = function (payId) {
    currentPayId = payId;
    showExtendPrompt();
    cancelModal.style.display = "flex";  // display the modal overlay
  };

  function showExtendPrompt() {
    // Set modal inner HTML to prompt for extension duration
    modalContent.innerHTML = `
      <p style="font-weight:bold;text-align:center">Select extension duration</p>
      <select id="extend-months" style="display:block;margin:20px auto;">
        <option value="1">1 month</option>
        <option value="3">3 months</option>
        <option value="6">6 months</option>
        <option value="12">12 months</option>
      </select>
      <div style="display:flex;justify-content:center;gap:12px;margin-top:20px">
        <button id="extend-cancel-btn">Cancel</button>
        <button id="extend-confirm-btn" class="pill-btn" style="background:var(--primary)"><i class="fa-solid fa-calendar-plus" style="color:#fff"></i> Extend</button>
      </div>
    `;
    // Attach button handlers
    document.getElementById("extend-cancel-btn").onclick = () => {
      cancelModal.style.display = "none";
    };
    document.getElementById("extend-confirm-btn").onclick = confirmExtend;
  }

  async function confirmExtend() {
    const monthsSelect = document.getElementById("extend-months");
    const monthsValue = monthsSelect ? parseInt(monthsSelect.value, 10) : NaN;
    if (!monthsValue || ![1, 3, 6, 12].includes(monthsValue)) {
      alert("Please select a valid duration.");
      return;
    }
    // Confirm action (optional prompt)
    if (!confirm(`Confirm extend by ${monthsValue} month(s)?`)) return;

    // Call the extendnf Edge Function
    try {
      const supabaseUrl = window.SUPABASE_URL;
      const jwt = (await supabaseClient.auth.getSession()).data.session.access_token;
      const headers = { "Content-Type": "application/json", "Authorization": `Bearer ${jwt}` };
      const response = await fetch(`${supabaseUrl}/functions/v1/extendnf`, {
        method: "POST",
        headers,
        body: JSON.stringify({ id: currentPayId, months: monthsValue })
      });
      const result = await response.json();
      if (!response.ok || result.error) {
        throw new Error(result.error || "Extension failed.");
      }
      // Success – update modal content with confirmation message
      modalContent.innerHTML = `
        <p style="color:#16a34a;font-weight:bold;text-align:center;">
          Subscription extended by ${monthsValue} month(s) successfully!
        </p>
        <div style="display:flex;justify-content:center;margin-top:16px">
          <button id="extend-close" class="pill-btn" style="background:var(--primary)"><i class="fa-solid fa-check" style="color:#fff"></i> Done</button>
        </div>
      `;
      document.getElementById("extend-close").onclick = () => {
        cancelModal.style.display = "none";
      };
      // Update/remove row locally
      const viewSelector = document.getElementById("view-selector");
      const view = viewSelector ? viewSelector.value : "";
      const subscriptionTable = document.getElementById("subscription-table")?.querySelector("tbody");
      if (subscriptionTable) {
        const rowToRemove = subscriptionTable.querySelector(`[data-id="${currentPayId}"]`);
        if (rowToRemove) {
          if (view === "pendingrenewals" || view === "pendingpayments") {
            rowToRemove.closest("tr")?.remove();
          } else if (view === "subscriptions") {
            const tr = rowToRemove.closest("tr");
            if (tr && tr.cells && tr.cells.length >= 4) {
              const oldDuration = parseInt(tr.cells[2].textContent, 10) || 0;
              tr.cells[2].textContent = monthsValue === 0 ? "Lifetime" : (oldDuration + monthsValue);
              
              const oldExpiryText = tr.cells[3].textContent;
              let baseDate = new Date();
              if (oldExpiryText) {
                const parsedDate = new Date(oldExpiryText);
                if (!isNaN(parsedDate.getTime())) {
                  baseDate = parsedDate;
                }
              }
              if (monthsValue === 0) {
                tr.cells[3].textContent = "Lifetime";
              } else {
                baseDate.setMonth(baseDate.getMonth() + monthsValue);
                const y = baseDate.getFullYear();
                const m = String(baseDate.getMonth() + 1).padStart(2, '0');
                const dVal = String(baseDate.getDate()).padStart(2, '0');
                const hr = String(baseDate.getHours()).padStart(2, '0');
                const min = String(baseDate.getMinutes()).padStart(2, '0');
                tr.cells[3].textContent = `${y}-${m}-${dVal} ${hr}:${min}`;
              }
            }
          }
        }
      }
    } catch (err) {
      console.error("Error extending subscription:", err);
      cancelModal.style.display = "none";
    }
  }

});
