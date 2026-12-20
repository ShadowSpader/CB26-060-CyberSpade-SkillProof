/* SkillProof Mobile Wrapper Configuration & Offline Fallback Layer
 * Loaded BEFORE app.js and portal.js in mobile_app/www/index.html.
 *
 * Responsibilities:
 *  1. Store and normalize configurable FastAPI Backend URL in localStorage.
 *     Default: http://10.0.2.2:8000 (Android emulator -> host localhost:8000).
 *     Real phone on Wi-Fi/hotspot: http://<laptop-ip>:8000
 *  2. Rewrite relative /api/* fetch() requests and /api/* anchor hrefs to the configured backend.
 *  3. Provide an offline fallback indicator banner + header status pill + retry flow.
 *  4. Cache read-only /api/public/summary and /api/meta snapshots for offline reference UI
 *     (never spoofs /api/health or mutating/auth endpoints).
 */

(function () {
  "use strict";

  const STORAGE_KEY = "skillproof_backend_url";
  const CACHE_SUMMARY_KEY = "skillproof_cached_public_summary";
  const DEFAULT_BACKEND_URL = "http://10.0.2.2:8000";
  const REQUEST_TIMEOUT_MS = 8000;
  const HEALTH_TIMEOUT_MS = 4500;

  const nativeFetch = window.fetch.bind(window);

  function normalizeBackendUrl(raw) {
    let url = String(raw || "").trim();
    if (!url) return DEFAULT_BACKEND_URL;
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) {
      url = "http://" + url;
    }
    url = url.replace(/\/+$/, "");
    // Validate syntax via URL constructor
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

  const mState = {
    backendUrl: loadStoredUrl(),
    status: "checking", // "online" | "offline" | "checking"
    lastError: "",
    lastCheckedAt: null,
    lastHealth: null,
    bannerDismissed: false,
    modalOpen: false,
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

  function renderStatusUI() {
    const banner = document.getElementById("mobileOfflineBanner");
    const bannerText = document.getElementById("mobileOfflineMsg");
    const bannerUrl = document.getElementById("mobileOfflineUrl");
    const btn = document.getElementById("mobileBackendBtn");
    const btnLabel = document.getElementById("mobileBackendBtnLabel");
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
      const show = mState.status === "offline" && !mState.bannerDismissed;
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
        ? "Your device appears to have no network connection."
        : mState.lastError
          ? `Details: ${mState.lastError}.`
          : "The FastAPI backend did not respond.";
      bannerText.innerHTML =
        `<strong>Offline Fallback Active:</strong> Cannot reach <span class="mobile-offline-url">${escapeText(mState.backendUrl)}</span>. ` +
        `${escapeText(reason)} ` +
        (hasCache ? "Showing cached public summary stats where available." : "Start the server with <code>uvicorn main:app --host 0.0.0.0 --port 8000</code> and verify your Backend URL.");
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

  function setStatus(nextStatus, errMsg) {
    mState.status = nextStatus;
    mState.lastCheckedAt = new Date();
    if (nextStatus === "offline") {
      mState.lastError = errMsg || "Server unreachable";
      applyCachedSummaryIfEmpty();
    } else if (nextStatus === "online") {
      mState.lastError = "";
      mState.bannerDismissed = false;
    }
    renderStatusUI();
  }

  function fetchWithTimeout(url, opts, timeoutMs) {
    const options = opts ? Object.assign({}, opts) : {};
    if (options.signal) {
      return nativeFetch(url, options);
    }
    if (typeof AbortController === "undefined") {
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
      throw new Error(`Cannot reach SkillProof server at ${mState.backendUrl} (${msg}). Tap "Backend URL" to configure.`);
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
        statusBox.textContent = `Unreachable (${msg}). Check server host/port & Wi-Fi.`;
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

  function openSettings() {
    const modal = document.getElementById("mobileBackendModal");
    const input = document.getElementById("mobileBackendInput");
    const statusBox = document.getElementById("mobileConnStatus");
    if (!modal || !input) return;
    input.value = mState.backendUrl;
    if (statusBox) {
      if (mState.status === "online") {
        statusBox.className = "mobile-conn-status is-ok";
        statusBox.textContent = `Currently connected to ${mState.backendUrl}`;
      } else if (mState.status === "offline") {
        statusBox.className = "mobile-conn-status is-err";
        statusBox.textContent = `Currently unreachable: ${mState.lastError || "no response"}`;
      } else {
        statusBox.className = "mobile-conn-status";
        statusBox.textContent = `Current URL: ${mState.backendUrl}`;
      }
    }
    mState.modalOpen = true;
    modal.classList.remove("hidden");
    setTimeout(() => {
      try { input.focus(); } catch (_) {}
    }, 60);
  }

  function closeSettings() {
    const modal = document.getElementById("mobileBackendModal");
    if (modal) modal.classList.add("hidden");
    mState.modalOpen = false;
  }

  function notifyToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(notifyToast._t);
    notifyToast._t = setTimeout(() => el.classList.add("hidden"), 2600);
  }

  function bindUI() {
    const openBtn = document.getElementById("mobileBackendBtn");
    const modal = document.getElementById("mobileBackendModal");
    const closeBtn = document.getElementById("mobileBackendCloseBtn");
    const form = document.getElementById("mobileBackendForm");
    const input = document.getElementById("mobileBackendInput");
    const testBtn = document.getElementById("mobileBackendTestBtn");
    const resetBtn = document.getElementById("mobileBackendResetBtn");
    const retryBtn = document.getElementById("mobileOfflineRetryBtn");
    const cfgBtn = document.getElementById("mobileOfflineConfigBtn");
    const dismissBtn = document.getElementById("mobileOfflineDismissBtn");

    if (openBtn) openBtn.addEventListener("click", openSettings);
    if (cfgBtn) cfgBtn.addEventListener("click", openSettings);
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
          notifyToast("Connected! Reloading live data…");
          setTimeout(() => window.location.reload(), 300);
        } else {
          notifyToast("Server still unreachable.");
        }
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
          const saved = setBackendUrl(input ? input.value : DEFAULT_BACKEND_URL);
          const result = await checkHealth(saved);
          if (result.ok) {
            notifyToast(`Saved ${saved} — reloading…`);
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
      (e) => {
        const a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
        if (!a) return;
        const href = a.getAttribute("href") || "";
        if (isApiPath(href)) {
          a.setAttribute("data-api-path", href);
          a.setAttribute("href", apiUrl(href));
        }
      },
      true
    );

    window.addEventListener("online", () => {
      mState.bannerDismissed = false;
      checkHealth();
    });
    window.addEventListener("offline", () => {
      mState.bannerDismissed = false;
      setStatus("offline", "Device went offline");
    });

    rewriteApiAnchors(document);
    renderStatusUI();
    // Run initial non-blocking health probe after boot
    setTimeout(() => {
      if (mState.status === "checking") checkHealth();
    }, 350);
  }

  window.SkillProofMobile = {
    DEFAULT_BACKEND_URL,
    getBaseUrl: () => mState.backendUrl,
    setBaseUrl: setBackendUrl,
    apiUrl,
    checkHealth,
    openSettings,
    closeSettings,
    getStatus: () => mState.status,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindUI);
  } else {
    bindUI();
  }
})();
