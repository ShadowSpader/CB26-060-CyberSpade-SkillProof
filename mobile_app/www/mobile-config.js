/* SkillProof Native Mobile Shell, Backend Config & Offline Fallback Layer
 * Loaded BEFORE app.js and portal.js in mobile_app/www/index.html.
 *
 * Responsibilities:
 *  1. Store and normalize configurable FastAPI Backend URL in localStorage.
 *     Default: http://10.0.2.2:8000 (Android emulator -> host localhost:8000).
 *     Real phone on Wi-Fi/hotspot: http://<laptop-ip>:8000
 *  2. Rewrite relative /api/* fetch() requests and /api/* anchor hrefs to the configured backend.
 *  3. Provide calm offline fallback card + compact topbar connection pill + Settings bottom sheet.
 *  4. Orchestrate native mobile shell: launch splash fade-out, Material 3 bottom nav,
 *     mode-synced app bar subtitle, Capacitor 8 SystemBars styling, pull-to-refresh,
 *     and Android hardware back-button handling.
 */

(function () {
  "use strict";

  const STORAGE_KEY = "skillproof_backend_url";
  const ENGINE_MODE_KEY = "skillproof_engine_mode"; // "local" (default) | "remote"
  const CACHE_SUMMARY_KEY = "skillproof_cached_public_summary";
  const DEFAULT_BACKEND_URL = "http://10.0.2.2:8000";
  const REQUEST_TIMEOUT_MS = 8000;
  const HEALTH_TIMEOUT_MS = 4500;
  const SPLASH_MAX_WAIT_MS = 1800;

  const nativeFetch = window.fetch.bind(window);

  function normalizeBackendUrl(raw) {
    let url = String(raw || "").trim();
    if (!url) return DEFAULT_BACKEND_URL;
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) {
      url = "http://" + url;
    }
    url = url.replace(/\/+$/, "");
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error("Backend URL must start with http:// or https://");
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, "");
  }

  function loadStoredUrl() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return normalizeBackendUrl(saved);
    } catch (_) {}
    return DEFAULT_BACKEND_URL;
  }

  function loadStoredEngineMode() {
    try {
      const m = localStorage.getItem(ENGINE_MODE_KEY);
      if (m === "remote" || m === "local") return m;
    } catch (_) {}
    return "local";
  }

  const mState = {
    engineMode: loadStoredEngineMode(),
    backendUrl: loadStoredUrl(),
    status: "checking", // "online" | "offline" | "checking"
    lastError: "",
    lastCheckedAt: null,
    lastHealth: null,
    bannerDismissed: false,
    modalOpen: false,
    splashDismissed: false,
    activeMode: "landing",
    signedInRole: null,
    lastActiveLabView: null,
  };

  function isApiPath(input) {
    if (typeof input !== "string") return false;
    return input === "/api" || input.startsWith("/api/") || input.startsWith("/api?");
  }

  function apiUrl(path) {
    if (!path) return mState.backendUrl;
    if (/^https?:\/\//i.test(path)) return path;
    const normalizedPath = path.startsWith("/") ? path : "/" + path;
    return mState.backendUrl + normalizedPath;
  }

  function shortHost(url) {
    try {
      return new URL(url).host;
    } catch (_) {
      return url;
    }
  }

  function escapeText(v) {
    return String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function readCachedSummary() {
    try {
      const raw = localStorage.getItem(CACHE_SUMMARY_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (_) {
      return null;
    }
  }

  function saveCachedSummary(data) {
    try {
      localStorage.setItem(CACHE_SUMMARY_KEY, JSON.stringify({ data, cachedAt: new Date().toISOString() }));
    } catch (_) {}
  }

  function applyCachedSummaryIfEmpty() {
    const cached = readCachedSummary();
    if (!cached || !cached.data) return;
    const s = cached.data;
    const lpLearners = document.getElementById("lpLearners");
    const lpOpps = document.getElementById("lpOpps");
    const lpHidden = document.getElementById("lpHidden");
    if (lpLearners && (!lpLearners.textContent || lpLearners.textContent === "120+")) {
      lpLearners.textContent = s.total_learners;
    }
    if (lpOpps && s.active_opportunities != null) {
      lpOpps.textContent = s.active_opportunities;
    }
    if (lpHidden && s.tier3_beating_tier1_avg != null && s.tier3_total != null) {
      lpHidden.textContent = `${s.tier3_beating_tier1_avg}/${s.tier3_total}`;
    }
  }

  function configureCapacitorSystemBars() {
    try {
      const cap = window.Capacitor;
      const sb = cap && cap.Plugins && cap.Plugins.SystemBars;
      if (!sb || typeof sb.setStyle !== "function") return;
      // Both status bar (#07090E) and bottom nav bar (#0B0F17) are Obsidian dark -> white system icons
      sb.setStyle({ bar: "StatusBar", style: "DARK" });
      sb.setStyle({ bar: "NavigationBar", style: "DARK" });
    } catch (_) {}
  }

  function dismissSplash(statusText) {
    if (mState.splashDismissed) return;
    mState.splashDismissed = true;
    const splash = document.getElementById("mobileLaunchSplash");
    const msg = document.getElementById("mobileSplashStatus");
    if (msg && statusText) msg.textContent = statusText;
    if (!splash) return;
    splash.classList.add("is-leaving");
    setTimeout(() => {
      splash.classList.add("hidden");
    }, 300);
  }

  function suppressDuplicateOfflineError() {
    const errEl = document.getElementById("globalError");
    if (!errEl || mState.status !== "offline") return;
    // Guard against re-entrant MutationObserver infinite loop on class attribute!
    if (errEl.classList.contains("hidden")) return;
    const txt = errEl.textContent || "";
    if (/Failed to initialize SkillProof|Cannot reach SkillProof server|Offline:/i.test(txt)) {
      errEl.classList.add("hidden");
    }
  }

  function renderStatusUI() {
    const banner = document.getElementById("mobileOfflineBanner");
    const bannerText = document.getElementById("mobileOfflineMsg");
    const bannerUrl = document.getElementById("mobileOfflineUrl");
    const btn = document.getElementById("mobileBackendBtn");
    const btnLabel = document.getElementById("mobileBackendBtnLabel");
    const connPill = document.getElementById("mobileConnPill");
    const connPillText = document.getElementById("mobileConnPillText");
    const settingsBadge = document.getElementById("mobileSettingsBadge");
    const healthPill = document.getElementById("healthPill");
    const host = shortHost(mState.backendUrl);

    if (btn) {
      btn.classList.toggle("is-online", mState.status === "online");
      btn.classList.toggle("is-offline", mState.status === "offline");
      btn.title = `Backend URL: ${mState.backendUrl}`;
    }
    if (btnLabel) {
      btnLabel.textContent = mState.status === "offline" ? `Offline · ${host}` : `Server: ${host}`;
    }

    if (connPill) {
      connPill.classList.toggle("is-online", mState.status === "online");
      connPill.classList.toggle("is-offline", mState.status === "offline");
      connPill.title = mState.engineMode === "local" ? "Running 100% locally on this device" : `Backend: ${mState.backendUrl}`;
    }
    if (connPillText) {
      connPillText.textContent = mState.engineMode === "local"
        ? "Local"
        : mState.status === "online" ? "Live" : mState.status === "offline" ? "Offline" : "Connecting";
    }
    if (settingsBadge) {
      settingsBadge.classList.toggle("hidden", mState.engineMode === "local" || mState.status !== "offline");
    }

    // Sync Engine Mode switcher UI inside Settings sheet
    const localBtn = document.getElementById("mobileEngineLocalBtn");
    const remoteBtn = document.getElementById("mobileEngineRemoteBtn");
    const localPanel = document.getElementById("mobileLocalEnginePanel");
    const remotePanel = document.getElementById("mobileRemoteEnginePanel");
    if (localBtn) localBtn.classList.toggle("active", mState.engineMode === "local");
    if (remoteBtn) remoteBtn.classList.toggle("active", mState.engineMode === "remote");
    if (localPanel) localPanel.classList.toggle("hidden", mState.engineMode !== "local");
    if (remotePanel) remotePanel.classList.toggle("hidden", mState.engineMode !== "remote");

    if (healthPill) {
      if (mState.status === "offline") {
        healthPill.className = "pill pill-offline";
        healthPill.innerHTML = `<span class="status-dot"></span> Offline Fallback · Unreachable`;
        healthPill.title = `Cannot reach ${mState.backendUrl}${mState.lastError ? " (" + mState.lastError + ")" : ""}`;
      } else if (mState.status === "checking") {
        healthPill.className = "pill pill-checking";
        healthPill.innerHTML = `<span class="status-dot"></span> Connecting to ${escapeText(host)}…`;
      } else if (mState.lastHealth && mState.lastHealth.datasets) {
        healthPill.className = "pill pill-emerald";
        const d = mState.lastHealth.datasets;
        healthPill.innerHTML = `<span class="status-dot"></span> ${d.learners} Learners · ${d.items} Items · Connected`;
        healthPill.title = `Connected to ${mState.backendUrl}`;
      }
    }

    if (banner) {
      const show = mState.engineMode === "remote" && mState.status === "offline" && !mState.bannerDismissed;
      banner.classList.toggle("hidden", !show);
      banner.classList.toggle("is-checking", mState.status === "checking");
    }
    if (bannerUrl) {
      bannerUrl.textContent = mState.backendUrl;
    }
    if (bannerText) {
      const hasCache = Boolean(readCachedSummary());
      const deviceOff = typeof navigator !== "undefined" && navigator.onLine === false;
      const reason = deviceOff
        ? "No active network connection on this device."
        : mState.lastError
          ? mState.lastError
          : "FastAPI backend did not respond.";
      bannerText.innerHTML =
        `<strong>Server Unreachable</strong> · <span class="mobile-offline-url">${escapeText(mState.backendUrl)}</span><br />` +
        `<span class="mobile-offline-sub">${escapeText(reason)}${hasCache ? " · Showing cached summary stats." : " · Tap Server Setup to point to your laptop IP."}</span>`;
    }

    syncShellChrome();
    suppressDuplicateOfflineError();
  }

  function setStatus(nextStatus, errMsg) {
    mState.status = nextStatus;
    mState.lastCheckedAt = new Date();
    if (nextStatus === "offline") {
      mState.lastError = errMsg || "Server unreachable";
      applyCachedSummaryIfEmpty();
      dismissSplash("Offline mode ready");
    } else if (nextStatus === "online") {
      mState.lastError = "";
      mState.bannerDismissed = false;
      dismissSplash("Connected");
    }
    renderStatusUI();
  }

  function fetchWithTimeout(url, opts, timeoutMs) {
    const options = opts ? Object.assign({}, opts) : {};
    if (options.signal || typeof AbortController === "undefined") {
      return nativeFetch(url, options);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    options.signal = controller.signal;
    return nativeFetch(url, options).finally(() => clearTimeout(timer));
  }

  // Patch window.fetch so relative /api/* calls go to the configured Backend URL.
  window.fetch = async function patchedFetch(input, init) {
    let target = input;
    let isBackendApi = false;
    let rawApiPath = "";

    if (typeof input === "string" && isApiPath(input)) {
      rawApiPath = input;
      target = apiUrl(input);
      isBackendApi = true;
    } else if (input && typeof input === "object" && typeof input.url === "string") {
      try {
        const u = new URL(input.url, window.location.href);
        if (u.origin === window.location.origin && isApiPath(u.pathname)) {
          rawApiPath = u.pathname + u.search;
          target = new Request(apiUrl(rawApiPath), input);
          isBackendApi = true;
        }
      } catch (_) {}
    }

    if (!isBackendApi) {
      return nativeFetch(input, init);
    }

    // Standalone On-Device Mode: handle all /api/* locally with zero laptop or internet!
    if (mState.engineMode === "local" && window.SkillProofLocalEngine) {
      const res = await window.SkillProofLocalEngine.handleRequest(rawApiPath, init);
      if (res.ok && rawApiPath.startsWith("/api/health")) {
        try { mState.lastHealth = await res.clone().json(); } catch (_) {}
      }
      if (mState.status !== "online") {
        setStatus("online");
      }
      return res;
    }

    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setStatus("offline", "Device is offline");
      throw new Error(`Offline: cannot reach ${mState.backendUrl}`);
    }

    try {
      const timeout = rawApiPath.startsWith("/api/health") ? HEALTH_TIMEOUT_MS : REQUEST_TIMEOUT_MS;
      const res = await fetchWithTimeout(target, init, timeout);
      if (res.ok) {
        if (rawApiPath.startsWith("/api/health")) {
          try {
            mState.lastHealth = await res.clone().json();
          } catch (_) {}
        }
        if (rawApiPath.startsWith("/api/public/summary")) {
          try {
            const summary = await res.clone().json();
            saveCachedSummary(summary);
          } catch (_) {}
        }
        if (mState.status !== "online") {
          setStatus("online");
        }
      }
      return res;
    } catch (err) {
      const msg = err && err.name === "AbortError"
        ? "Request timed out"
        : (err && err.message) || "Network error";
      setStatus("offline", msg);
      throw new Error(`Cannot reach SkillProof server at ${mState.backendUrl} (${msg}). Tap Settings to configure.`);
    }
  };

  function rewriteApiAnchors(root) {
    const scope = root && root.querySelectorAll ? root : document;
    scope.querySelectorAll('a[href^="/api/"], a[data-api-path]').forEach((a) => {
      const origPath = a.getAttribute("data-api-path") || a.getAttribute("href");
      if (origPath && isApiPath(origPath)) {
        a.setAttribute("data-api-path", origPath);
        a.setAttribute("href", apiUrl(origPath));
      }
    });
  }

  async function checkHealth(overrideUrl) {
    if (mState.engineMode === "local" && overrideUrl === undefined && window.SkillProofLocalEngine) {
      try {
        const res = await window.SkillProofLocalEngine.handleRequest("/api/health", { method: "GET" });
        const data = await res.json();
        mState.lastHealth = data;
        setStatus("online");
        return { ok: true, data };
      } catch (err) {
        return { ok: false, error: err.message };
      }
    }
    let targetBase = mState.backendUrl;
    if (overrideUrl !== undefined) {
      targetBase = normalizeBackendUrl(overrideUrl);
    }
    const statusBox = document.getElementById("mobileConnStatus");
    if (statusBox) {
      statusBox.className = "mobile-conn-status";
      statusBox.textContent = `Testing ${targetBase}/api/health …`;
    }

    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      const err = "Device has no active network connection.";
      if (overrideUrl === undefined) setStatus("offline", err);
      if (statusBox) {
        statusBox.className = "mobile-conn-status is-err";
        statusBox.textContent = `Offline: ${err}`;
      }
      return { ok: false, error: err };
    }

    try {
      const res = await fetchWithTimeout(`${targetBase}/api/health`, { method: "GET" }, HEALTH_TIMEOUT_MS);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }
      const data = await res.json();
      if (overrideUrl === undefined || targetBase === mState.backendUrl) {
        mState.lastHealth = data;
        setStatus("online");
      }
      const countInfo = data && data.datasets
        ? ` (${data.datasets.learners} learners · ${data.datasets.items} items)`
        : "";
      if (statusBox) {
        statusBox.className = "mobile-conn-status is-ok";
        statusBox.textContent = `Connected to ${targetBase}${countInfo}`;
      }
      return { ok: true, data };
    } catch (err) {
      const msg = err && err.name === "AbortError"
        ? "Timed out after 4.5s"
        : (err && err.message) || "Connection refused";
      if (overrideUrl === undefined || targetBase === mState.backendUrl) {
        setStatus("offline", msg);
      }
      if (statusBox) {
        statusBox.className = "mobile-conn-status is-err";
        statusBox.textContent = `Unreachable (${msg}). Verify server host/port & Wi-Fi.`;
      }
      return { ok: false, error: msg };
    }
  }

  function setBackendUrl(rawUrl) {
    const normalized = normalizeBackendUrl(rawUrl);
    mState.backendUrl = normalized;
    mState.lastHealth = null;
    mState.bannerDismissed = false;
    try {
      localStorage.setItem(STORAGE_KEY, normalized);
    } catch (_) {}
    rewriteApiAnchors(document);
    renderStatusUI();
    return normalized;
  }

  function detectActiveMode() {
    const modes = ["landing", "lab", "auth", "student", "employer"];
    for (const mode of modes) {
      const el = document.getElementById(`mode-${mode}`);
      if (el && !el.classList.contains("hidden")) {
        return mode;
      }
    }
    return "landing";
  }

  function syncShellChrome() {
    const mode = detectActiveMode();
    mState.activeMode = mode;

    // Detect signed-in user state from portal.js DOM
    const userBar = document.getElementById("headerUserBar");
    const badgeEl = document.getElementById("headerUserBadge");
    const isSignedIn = Boolean(userBar && !userBar.classList.contains("hidden"));
    const badgeText = (badgeEl && badgeEl.textContent) || "";
    const role = isSignedIn
      ? badgeText.startsWith("EMPLOYER") ? "employer" : "student"
      : null;
    mState.signedInRole = role;

    // Update app bar subtitle cleanly
    const subEl = document.getElementById("mobileAppBarSub");
    if (subEl) {
      const labels = {
        landing: mState.engineMode === "local"
          ? "On-Device Mode · No Laptop Needed"
          : mState.status === "online" ? `Connected · ${shortHost(mState.backendUrl)}` : "Verified Ability · CB26-060",
        lab: "5-Module Verification Lab",
        auth: "Sign In / Register",
        student: "Student Portal",
        employer: "Employer Portal",
      };
      subEl.textContent = labels[mode] || "SkillProof";
    }

    // Update Bottom Navigation active state & role-aware labels
    const themeMeta = typeof document.querySelector === "function" ? document.querySelector('meta[name="theme-color"]') : null;
    if (themeMeta && themeMeta.getAttribute("content") !== "#07090E") {
      themeMeta.setAttribute("content", "#07090E");
    }

    // Track modal state so floating Ask-AI FAB hides cleanly behind overlays
    const candModal = document.getElementById("candidateModal");
    const anyOverlayOpen = mState.modalOpen || Boolean(candModal && !candModal.classList.contains("hidden"));
    if (document.body && document.body.classList && typeof document.body.classList.toggle === "function") {
      document.body.classList.toggle("sp-modal-open", anyOverlayOpen);
    }

    // Auto-scroll active 5-Module Lab pill into view only when active view changes
    if (mode === "lab") {
      const activeLabTab = typeof document.querySelector === "function" ? document.querySelector("#labNavWrap .nav-tab.active") : null;
      const activeView = activeLabTab ? (activeLabTab.getAttribute("data-view") || "") : "";
      if (activeLabTab && activeView && activeView !== mState.lastActiveLabView) {
        mState.lastActiveLabView = activeView;
        if (typeof activeLabTab.scrollIntoView === "function") {
          try {
            activeLabTab.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
          } catch (_) {}
        }
      }
    } else {
      mState.lastActiveLabView = null;
    }

    const stuLabel = document.getElementById("mbnavStudentLabel");
    const empLabel = document.getElementById("mbnavEmployerLabel");
    if (stuLabel) stuLabel.textContent = role === "student" ? "My Portal" : "Student";
    if (empLabel) empLabel.textContent = role === "employer" ? "My Portal" : "Employer";

    document.querySelectorAll("[data-mbnav]").forEach((btn) => {
      const target = btn.getAttribute("data-mbnav");
      let active = false;
      if (target === "settings") active = mState.modalOpen;
      else if (target === "landing") active = !mState.modalOpen && mode === "landing";
      else if (target === "lab") active = !mState.modalOpen && mode === "lab";
      else if (target === "student") active = !mState.modalOpen && (mode === "student" || (mode === "auth" && isAuthRole("student")));
      else if (target === "employer") active = !mState.modalOpen && (mode === "employer" || (mode === "auth" && isAuthRole("employer")));
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-current", active ? "page" : "false");
    });

    // Update Account card inside Settings Sheet
    const acctSection = document.getElementById("mobileAccountSection");
    const acctAvatar = document.getElementById("mobileAccountAvatar");
    const acctName = document.getElementById("mobileAccountName");
    const acctRole = document.getElementById("mobileAccountRole");
    if (acctSection) {
      acctSection.classList.toggle("hidden", !isSignedIn);
      if (isSignedIn) {
        const cleanName = badgeText.replace(/^(STUDENT|EMPLOYER)\s*·\s*/i, "").trim() || "SkillProof User";
        if (acctName) acctName.textContent = cleanName;
        if (acctRole) acctRole.textContent = role === "employer" ? "Employer Account" : "Student Account";
        if (acctAvatar) acctAvatar.textContent = cleanName.charAt(0).toUpperCase();
      }
    }
  }

  function isAuthRole(role) {
    const btn = document.getElementById(role === "employer" ? "authRoleEmployerBtn" : "authRoleStudentBtn");
    return Boolean(btn && btn.classList.contains("active"));
  }

  function openSettings(focusInput) {
    const modal = document.getElementById("mobileBackendModal");
    const input = document.getElementById("mobileBackendInput");
    const statusBox = document.getElementById("mobileConnStatus");
    if (!modal || !input) return;
    input.value = mState.backendUrl;
    if (statusBox) {
      if (mState.status === "online") {
        statusBox.className = "mobile-conn-status is-ok";
        statusBox.textContent = `Connected to ${mState.backendUrl}`;
      } else if (mState.status === "offline") {
        statusBox.className = "mobile-conn-status is-err";
        statusBox.textContent = `Unreachable: ${mState.lastError || "no response"}`;
      } else {
        statusBox.className = "mobile-conn-status";
        statusBox.textContent = `Current URL: ${mState.backendUrl}`;
      }
    }
    mState.modalOpen = true;
    modal.classList.remove("hidden");
    syncShellChrome();
    if (focusInput) {
      setTimeout(() => {
        try { input.focus(); } catch (_) {}
      }, 120);
    }
  }

  function closeSettings() {
    const modal = document.getElementById("mobileBackendModal");
    if (modal) modal.classList.add("hidden");
    mState.modalOpen = false;
    syncShellChrome();
  }

  function handleBackButton() {
    // 1. Close Settings Bottom Sheet if open
    if (mState.modalOpen) {
      closeSettings();
      return true;
    }
    // 2. Close Ask-AI Drawer if open
    const aiDrawer = document.getElementById("askAiDrawer");
    if (aiDrawer && !aiDrawer.classList.contains("hidden")) {
      const aiClose = document.getElementById("askAiCloseBtn");
      if (aiClose) aiClose.click();
      else aiDrawer.classList.add("hidden");
      return true;
    }
    // 3. Close Candidate detail modal if open
    const candModal = document.getElementById("candidateModal");
    if (candModal && !candModal.classList.contains("hidden")) {
      candModal.classList.add("hidden");
      return true;
    }
    // 3. Return from Lab or Auth screen to Home
    const mode = detectActiveMode();
    if (mode === "lab" || mode === "auth") {
      const homeBtn = document.getElementById("navLandingBtn");
      if (homeBtn) {
        homeBtn.click();
        return true;
      }
    }
    // 4. Inside Student/Employer portals, jump back to Home before exiting
    if (mode === "student" || mode === "employer") {
      const homeBtn = document.getElementById("navLandingBtn");
      if (homeBtn) {
        homeBtn.click();
        return true;
      }
    }
    return false;
  }

  function notifyToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(notifyToast._t);
    notifyToast._t = setTimeout(() => el.classList.add("hidden"), 2600);
  }

  function setupPullToRefresh() {
    const pill = document.getElementById("mobilePtrPill");
    const label = document.getElementById("mobilePtrLabel");
    if (!pill || !label) return;

    let startX = 0;
    let startY = 0;
    let pulling = false;
    let dist = 0;
    const TRIGGER = 82;

    const BLOCK_SELECTOR = ".nav-wrap, .sidebar-nav, .table-wrap, .portal-tabs, .hero3d-stage, .ask-ai-drawer, .modal-backdrop, .mobile-modal-backdrop, input, textarea, select, button";

    window.addEventListener("touchstart", (e) => {
      if (mState.modalOpen || window.scrollY > 2) return;
      if (e.target && e.target.closest && e.target.closest(BLOCK_SELECTOR)) return;
      if (e.touches && e.touches.length === 1) {
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        pulling = true;
        dist = 0;
      }
    }, { passive: true });

    window.addEventListener("touchmove", (e) => {
      if (!pulling || !e.touches || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;
      // Only engage on strictly downward vertical pulls
      if (dy <= 0 || Math.abs(dx) * 1.4 > dy) {
        if (dist === 0) pulling = false;
        return;
      }
      dist = dy;
      if (dist > 22 && window.scrollY <= 0) {
        const clamped = Math.min(82, dist * 0.56);
        pill.classList.add("is-visible");
        pill.classList.remove("is-refreshing");
        pill.style.transform = `translate(-50%, ${clamped - 28}px)`;
        label.textContent = dist >= TRIGGER ? "Release to refresh" : "Pull to refresh";
      }
    }, { passive: true });

    window.addEventListener("touchend", async () => {
      if (!pulling) return;
      pulling = false;
      if (dist >= TRIGGER && window.scrollY <= 0) {
        pill.classList.add("is-visible", "is-refreshing");
        pill.style.transform = "translate(-50%, 8px)";
        label.textContent = "Checking server…";
        const result = await checkHealth();
        if (result.ok) {
          label.textContent = "Refreshing…";
          setTimeout(() => window.location.reload(), 260);
        } else {
          label.textContent = "Server unreachable";
          setTimeout(() => {
            pill.classList.remove("is-visible", "is-refreshing");
            pill.style.transform = "translate(-50%, -64px)";
          }, 900);
        }
      } else {
        pill.classList.remove("is-visible", "is-refreshing");
        pill.style.transform = "translate(-50%, -64px)";
      }
      dist = 0;
    }, { passive: true });
  }

  function observePortalChanges() {
    if (typeof MutationObserver === "undefined") return;
    const obs = new MutationObserver(() => syncShellChrome());
    ["landing", "lab", "auth", "student", "employer"].forEach((mode) => {
      const el = document.getElementById(`mode-${mode}`);
      if (el) obs.observe(el, { attributes: true, attributeFilter: ["class"] });
    });
    const userBar = document.getElementById("headerUserBar");
    if (userBar) obs.observe(userBar, { attributes: true, attributeFilter: ["class"] });
    const stuRoleBtn = document.getElementById("authRoleStudentBtn");
    if (stuRoleBtn) obs.observe(stuRoleBtn, { attributes: true, attributeFilter: ["class"] });
    const candModal = document.getElementById("candidateModal");
    if (candModal) obs.observe(candModal, { attributes: true, attributeFilter: ["class"] });

    // Auto-scroll active lab tab into view whenever a tab is clicked
    document.querySelectorAll("#labNavWrap .nav-tab").forEach((tab) => {
      tab.addEventListener("click", () => setTimeout(syncShellChrome, 40));
    });

    // Watch #globalError to suppress redundant raw initialization message while offline banner is active
    const errEl = document.getElementById("globalError");
    if (errEl) {
      const errObs = new MutationObserver(() => suppressDuplicateOfflineError());
      errObs.observe(errEl, { attributes: true, childList: true, characterData: true, subtree: true });
    }
  }

  function bindBottomNav() {
    const clickEl = (id) => {
      const el = document.getElementById(id);
      if (el) el.click();
    };

    const scrollTopInstant = () => {
      try {
        window.scrollTo({ top: 0, behavior: "instant" });
      } catch (_) {
        window.scrollTo(0, 0);
      }
    };

    document.querySelectorAll("[data-mbnav]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.getAttribute("data-mbnav");
        if (target === "settings") {
          openSettings(false);
          return;
        }
        closeSettings();
        if (target === "landing") {
          clickEl("navLandingBtn");
        } else if (target === "lab") {
          clickEl("navLabBtn");
        } else if (target === "student") {
          if (mState.signedInRole === "student") clickEl("navDashboardBtn");
          else if (mState.signedInRole === "employer") {
            notifyToast("Signed in as Employer. Sign out in Settings to switch.");
            openSettings(false);
          } else {
            clickEl("navStudentLoginBtn");
          }
        } else if (target === "employer") {
          if (mState.signedInRole === "employer") clickEl("navDashboardBtn");
          else if (mState.signedInRole === "student") {
            notifyToast("Signed in as Student. Sign out in Settings to switch.");
            openSettings(false);
          } else {
            clickEl("navEmployerLoginBtn");
          }
        }
        scrollTopInstant();
        setTimeout(() => {
          scrollTopInstant();
          syncShellChrome();
        }, 60);
      });
    });
  }

  function bindUI() {
    configureCapacitorSystemBars();

    const openBtn = document.getElementById("mobileBackendBtn");
    const connPill = document.getElementById("mobileConnPill");
    const appBarSettingsBtn = document.getElementById("mobileAppBarSettingsBtn");
    const modal = document.getElementById("mobileBackendModal");
    const closeBtn = document.getElementById("mobileBackendCloseBtn");
    const form = document.getElementById("mobileBackendForm");
    const input = document.getElementById("mobileBackendInput");
    const testBtn = document.getElementById("mobileBackendTestBtn");
    const resetBtn = document.getElementById("mobileBackendResetBtn");
    const retryBtn = document.getElementById("mobileOfflineRetryBtn");
    const cfgBtn = document.getElementById("mobileOfflineConfigBtn");
    const dismissBtn = document.getElementById("mobileOfflineDismissBtn");
    const reloadBtn = document.getElementById("mobileReloadAppBtn");
    const clearCacheBtn = document.getElementById("mobileClearCacheBtn");
    const resetLocalDbBtn = document.getElementById("mobileResetLocalDbBtn");
    const engineLocalBtn = document.getElementById("mobileEngineLocalBtn");
    const engineRemoteBtn = document.getElementById("mobileEngineRemoteBtn");
    const sheetDashBtn = document.getElementById("mobileSheetOpenPortalBtn");
    const sheetLogoutBtn = document.getElementById("mobileSheetLogoutBtn");

    if (engineLocalBtn) {
      engineLocalBtn.addEventListener("click", () => {
        if (mState.engineMode === "local") return;
        mState.engineMode = "local";
        try { localStorage.setItem(ENGINE_MODE_KEY, "local"); } catch (_) {}
        notifyToast("Switched to On-Device Local Mode — reloading…");
        setTimeout(() => window.location.reload(), 250);
      });
    }
    if (engineRemoteBtn) {
      engineRemoteBtn.addEventListener("click", () => {
        mState.engineMode = "remote";
        try { localStorage.setItem(ENGINE_MODE_KEY, "remote"); } catch (_) {}
        renderStatusUI();
        checkHealth();
      });
    }
    if (resetLocalDbBtn) {
      resetLocalDbBtn.addEventListener("click", () => {
        if (window.SkillProofLocalEngine) window.SkillProofLocalEngine.resetLocalDb();
        notifyToast("Local data reset — reloading…");
        setTimeout(() => window.location.reload(), 250);
      });
    }

    if (openBtn) openBtn.addEventListener("click", () => openSettings(true));
    if (connPill) connPill.addEventListener("click", () => openSettings(true));
    if (appBarSettingsBtn) appBarSettingsBtn.addEventListener("click", () => openSettings(false));
    if (cfgBtn) cfgBtn.addEventListener("click", () => openSettings(true));
    if (closeBtn) closeBtn.addEventListener("click", closeSettings);
    if (modal) {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) closeSettings();
      });
    }
    if (dismissBtn) {
      dismissBtn.addEventListener("click", () => {
        mState.bannerDismissed = true;
        renderStatusUI();
      });
    }
    if (retryBtn) {
      retryBtn.addEventListener("click", async () => {
        mState.bannerDismissed = false;
        setStatus("checking");
        const result = await checkHealth();
        if (result.ok) {
          notifyToast("Connected! Loading live data…");
          setTimeout(() => window.location.reload(), 280);
        } else {
          notifyToast("Server still unreachable.");
        }
      });
    }
    if (reloadBtn) {
      reloadBtn.addEventListener("click", () => window.location.reload());
    }
    if (clearCacheBtn) {
      clearCacheBtn.addEventListener("click", () => {
        try {
          localStorage.removeItem(CACHE_SUMMARY_KEY);
        } catch (_) {}
        notifyToast("Offline summary cache cleared.");
      });
    }
    if (sheetDashBtn) {
      sheetDashBtn.addEventListener("click", () => {
        closeSettings();
        const el = document.getElementById("navDashboardBtn");
        if (el) el.click();
      });
    }
    if (sheetLogoutBtn) {
      sheetLogoutBtn.addEventListener("click", () => {
        closeSettings();
        const el = document.getElementById("navLogoutBtn");
        if (el) el.click();
      });
    }

    document.querySelectorAll("[data-backend-preset]").forEach((chip) => {
      chip.addEventListener("click", () => {
        if (input) {
          input.value = chip.getAttribute("data-backend-preset") || DEFAULT_BACKEND_URL;
          input.focus();
        }
      });
    });

    if (testBtn) {
      testBtn.addEventListener("click", async () => {
        try {
          await checkHealth(input ? input.value : mState.backendUrl);
        } catch (err) {
          const statusBox = document.getElementById("mobileConnStatus");
          if (statusBox) {
            statusBox.className = "mobile-conn-status is-err";
            statusBox.textContent = err.message;
          }
        }
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        if (input) input.value = DEFAULT_BACKEND_URL;
        const statusBox = document.getElementById("mobileConnStatus");
        if (statusBox) {
          statusBox.className = "mobile-conn-status";
          statusBox.textContent = `Reset input to emulator default: ${DEFAULT_BACKEND_URL}`;
        }
      });
    }

    if (form) {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
          mState.engineMode = "remote";
          try { localStorage.setItem(ENGINE_MODE_KEY, "remote"); } catch (_) {}
          const saved = setBackendUrl(input ? input.value : DEFAULT_BACKEND_URL);
          const result = await checkHealth(saved);
          if (result.ok) {
            notifyToast(`Connected to ${shortHost(saved)} — reloading…`);
            closeSettings();
            setTimeout(() => window.location.reload(), 250);
          } else {
            notifyToast("URL saved (server currently unreachable).");
          }
        } catch (err) {
          const statusBox = document.getElementById("mobileConnStatus");
          if (statusBox) {
            statusBox.className = "mobile-conn-status is-err";
            statusBox.textContent = err.message;
          }
        }
      });
    }

    // Intercept clicks on any dynamically updated /api/* download links
    document.addEventListener(
      "click",
      async (e) => {
        const a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
        if (!a) return;
        const rawPath = a.getAttribute("data-api-path") || a.getAttribute("href") || "";
        if (!isApiPath(rawPath)) return;
        if (mState.engineMode === "local" && window.SkillProofLocalEngine) {
          e.preventDefault();
          try {
            const res = await window.SkillProofLocalEngine.handleRequest(rawPath, { method: "GET" });
            const text = await res.text();
            const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
            const blobUrl = URL.createObjectURL(blob);
            const tmp = document.createElement("a");
            tmp.href = blobUrl;
            tmp.download = rawPath.includes("fairness") ? "skillproof_fairness_audit.csv" : "skillproof_roadmap.csv";
            document.body.appendChild(tmp);
            tmp.click();
            tmp.remove();
            setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
            notifyToast("CSV exported locally!");
          } catch (err) {
            notifyToast("Export failed: " + err.message);
          }
          return;
        }
        a.setAttribute("data-api-path", rawPath);
        a.setAttribute("href", apiUrl(rawPath));
      },
      true
    );

    window.addEventListener("online", () => {
      if (mState.engineMode === "local") return;
      mState.bannerDismissed = false;
      checkHealth();
    });
    window.addEventListener("offline", () => {
      if (mState.engineMode === "local") return;
      mState.bannerDismissed = false;
      setStatus("offline", "Device went offline");
    });

    bindBottomNav();
    observePortalChanges();
    setupPullToRefresh();
    rewriteApiAnchors(document);
    renderStatusUI();

    // Ensure splash always dismisses smoothly within SPLASH_MAX_WAIT_MS
    setTimeout(() => {
      dismissSplash(mState.status === "online" ? "Ready" : "Starting offline view");
    }, SPLASH_MAX_WAIT_MS);

    // In local on-device mode, mark online immediately with zero network wait; in remote mode wait for app.js boot
    if (mState.engineMode === "local") {
      setTimeout(() => checkHealth(), 80);
    } else {
      setTimeout(() => {
        if (mState.status === "checking") checkHealth();
      }, 1200);
    }
  }

  window.SkillProofMobile = {
    DEFAULT_BACKEND_URL,
    getBaseUrl: () => mState.backendUrl,
    setBaseUrl: setBackendUrl,
    apiUrl,
    checkHealth,
    openSettings,
    closeSettings,
    handleBackButton,
    getStatus: () => mState.status,
    getEngineMode: () => mState.engineMode,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindUI);
  } else {
    bindUI();
  }
})();
