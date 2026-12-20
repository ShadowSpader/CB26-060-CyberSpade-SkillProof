#!/usr/bin/env node
/**
 * Syncs frontend assets from ../static/ into ./www/ and injects the Obsidian
 * native mobile app shell (launch splash, single-row top app bar, persistent
 * bottom nav, calm offline fallback card, and slide-up Settings bottom sheet)
 * into ./www/index.html without modifying ../static/.
 *
 * Preserves mobile-config.js and mobile-config.css inside ./www/.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const mobileRoot = path.resolve(__dirname, "..");
const repoStatic = path.resolve(mobileRoot, "..", "static");
const wwwDir = path.join(mobileRoot, "www");

if (!fs.existsSync(repoStatic)) {
  console.error(`Source static directory not found: ${repoStatic}`);
  process.exit(1);
}

fs.mkdirSync(wwwDir, { recursive: true });

const COPY_FILES = [
  "styles.css",
  "app.js",
  "portal.js",
  "i18n.js",
  "i18n_india.js",
  "ai_widget.js",
  "hero3d.js",
  "manifest.json",
];

for (const file of COPY_FILES) {
  const src = path.join(repoStatic, file);
  const dst = path.join(wwwDir, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dst);
    console.log(`Synced ${file}`);
  } else {
    console.warn(`Warning: missing ${src}`);
  }
}

for (const dir of ["vendor", "media"]) {
  const src = path.join(repoStatic, dir);
  const dst = path.join(wwwDir, dir);
  if (fs.existsSync(src)) {
    fs.cpSync(src, dst, { recursive: true, force: true });
    console.log(`Synced ${dir}/`);
  }
}

const htmlSrc = path.join(repoStatic, "index.html");
let html = fs.readFileSync(htmlSrc, "utf8");

// 1. Mobile viewport + Obsidian status bar theme-color
html = html.replace(
  /<meta name="viewport" content="[^"]*"\s*\/>/,
  '<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />'
);
html = html.replace(
  /<meta name="theme-color" content="[^"]*"\s*\/>/,
  '<meta name="theme-color" content="#07090E" />'
);

// 2. Rewrite absolute /static/ asset URLs to relative ./ paths for Capacitor WebView
html = html.replaceAll('href="/static/', 'href="./');
html = html.replaceAll('src="/static/', 'src="./');

// 3. Inject mobile-config.css right after styles.css
html = html.replace(
  '<link rel="stylesheet" href="./styles.css" />',
  '<link rel="stylesheet" href="./styles.css" />\n  <link rel="stylesheet" href="./mobile-config.css" />'
);

// 4. Inject local-engine.js + mobile-config.js BEFORE app.js, portal.js, ai_widget.js
//    so 100% standalone on-device mode intercepts /api/* before any boot call fires.
html = html.replace(
  '<script defer src="./app.js"></script>',
  '<script defer src="./local-engine.js"></script>\n  <script defer src="./mobile-config.js"></script>\n  <script defer src="./app.js"></script>'
);

// 5. Extract live #globalLangSwitcher and #lowDataToggle from topbar so they live cleanly
//    inside the Settings bottom sheet (zero duplicate IDs, full 22-language + 2G support).
const langBlockRe = /\s*<div id="globalLangSwitcher"[\s\S]*?<\/div>/;
const lowDataBlockRe = /\s*<button type="button" class="toggle-pill" id="lowDataToggle"[\s\S]*?<\/button>/;
const langMatch = html.match(langBlockRe);
const lowDataMatch = html.match(lowDataBlockRe);
if (!langMatch || !lowDataMatch) {
  console.error("Could not locate #globalLangSwitcher or #lowDataToggle in source index.html");
  process.exit(1);
}
const liveLangSwitcher = langMatch[0].trim();
const liveLowDataToggle = lowDataMatch[0].trim();
html = html.replace(langBlockRe, "");
html = html.replace(lowDataBlockRe, "");

// 6. Add dynamic context subtitle next to brand title in the single-row native app bar
if (html.includes('<div class="brand-sub">')) {
  html = html.replace(
    /<div class="brand-sub">[\s\S]*?<\/div>/,
    '<div class="mobile-brand-sub" id="mobileAppBarSub">Verified Ability · CB26-060</div>'
  );
} else {
  html = html.replace(
    '<div class="brand-title">SkillProof</div>',
    '<div class="mobile-brand-stack"><div class="brand-title">SkillProof</div><div class="mobile-brand-sub" id="mobileAppBarSub">Verified Ability · CB26-060</div></div>'
  );
}

// 7. Inject compact Live/Offline pill + Settings gear button into topbar right edge
const appBarActions = `
      <div class="mobile-appbar-actions">
        <button type="button" class="mobile-conn-pill" id="mobileConnPill" title="Server status & settings">
          <span class="mc-dot" aria-hidden="true"></span>
          <span class="mc-text" id="mobileConnPillText">Connecting</span>
        </button>
        <button type="button" class="mobile-appbar-iconbtn" id="mobileAppBarSettingsBtn" aria-label="Open Settings">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="3"/>
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
          </svg>
        </button>
      </div>`;

html = html.replace(
  '<div class="topbar-utils">',
  `${appBarActions}\n      <div class="topbar-utils">`
);

// 8. Inject branded Obsidian launch splash + pull-to-refresh pill right after opening <body>
const launchChrome = `
  <div id="mobileLaunchSplash" class="mobile-launch-splash" aria-hidden="true">
    <div class="mls-logo">
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 2l8 4v6c0 5-3.5 9.5-8 10-4.5-.5-8-5-8-10V6l8-4z"/>
        <path d="M9 12l2 2 4-4"/>
      </svg>
    </div>
    <div class="mls-title">SkillProof</div>
    <div class="mls-sub">Verified Ability · CyberSpade</div>
    <div class="mls-track"><div class="mls-bar"></div></div>
    <div class="mls-status" id="mobileSplashStatus">Connecting to SkillProof…</div>
  </div>
  <div id="mobilePtrPill" class="mobile-ptr-pill" aria-hidden="true">
    <span class="mobile-ptr-spinner"></span>
    <span id="mobilePtrLabel">Pull to refresh</span>
  </div>`;

html = html.replace(/<body[^>]*>/, (match) => `${match}${launchChrome}`);

// 9. Inject calm Obsidian Offline Fallback Card inside <main>
const offlineBanner = `
    <div id="mobileOfflineBanner" class="mobile-offline-banner hidden" role="status" aria-live="polite">
      <div class="mobile-offline-inner">
        <div class="mobile-offline-text">
          <span class="mobile-offline-dot" aria-hidden="true"></span>
          <div id="mobileOfflineMsg">
            <strong>Server Unreachable</strong> · <span id="mobileOfflineUrl" class="mobile-offline-url">http://10.0.2.2:8000</span>
          </div>
        </div>
        <div class="mobile-offline-actions">
          <button type="button" class="btn btn-primary btn-sm" id="mobileOfflineRetryBtn">Retry</button>
          <button type="button" class="btn btn-outline btn-sm" id="mobileOfflineConfigBtn">Server Setup</button>
          <button type="button" class="btn btn-ghost btn-sm" id="mobileOfflineDismissBtn" aria-label="Dismiss offline banner">Dismiss</button>
        </div>
      </div>
    </div>`;

html = html.replace(
  '<div id="langCoverageBanner"',
  `${offlineBanner}\n    <div id="langCoverageBanner"`
);

// 10. Tag fairness audit CSV link so mobile-config.js rewrites href to <backendUrl>/api/...
html = html.replace(
  'href="/api/fairness/csv?section=all"',
  'id="downloadAuditCsv" data-api-path="/api/fairness/csv?section=all" href="/api/fairness/csv?section=all"'
);

// 11. Inject Persistent Native Bottom Navigation Bar + Slide-Up Settings Bottom Sheet before </body>
const bottomNav = `
  <nav id="mobileBottomNav" class="mobile-bottom-nav" aria-label="App Navigation">
    <div class="mobile-bnav-inner">
      <button type="button" class="mobile-bnav-item active" data-mbnav="landing">
        <span class="mobile-bnav-iconwrap">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3 10.5L12 3l9 7.5"/>
            <path d="M5 9.8V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.8"/>
          </svg>
        </span>
        <span>Home</span>
      </button>
      <button type="button" class="mobile-bnav-item" data-mbnav="lab">
        <span class="mobile-bnav-iconwrap">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polygon points="12 2 2 7 12 12 22 7 12 2"/>
            <polyline points="2 17 12 22 22 17"/>
            <polyline points="2 12 12 17 22 12"/>
          </svg>
        </span>
        <span>Lab</span>
      </button>
      <button type="button" class="mobile-bnav-item" data-mbnav="student">
        <span class="mobile-bnav-iconwrap">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M22 10L12 5 2 10l10 5 10-5z"/>
            <path d="M6 12.5V17c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.5"/>
          </svg>
        </span>
        <span id="mbnavStudentLabel">Student</span>
      </button>
      <button type="button" class="mobile-bnav-item" data-mbnav="employer">
        <span class="mobile-bnav-iconwrap">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="2" y="7" width="20" height="14" rx="2" ry="2"/>
            <path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/>
          </svg>
        </span>
        <span id="mbnavEmployerLabel">Employer</span>
      </button>
      <button type="button" class="mobile-bnav-item" data-mbnav="settings">
        <span class="mobile-bnav-iconwrap">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <line x1="4" y1="21" x2="4" y2="14"/>
            <line x1="4" y1="10" x2="4" y2="3"/>
            <line x1="12" y1="21" x2="12" y2="12"/>
            <line x1="12" y1="8" x2="12" y2="3"/>
            <line x1="20" y1="21" x2="20" y2="16"/>
            <line x1="20" y1="12" x2="20" y2="3"/>
            <line x1="1" y1="14" x2="7" y2="14"/>
            <line x1="9" y1="8" x2="15" y2="8"/>
            <line x1="17" y1="16" x2="23" y2="16"/>
          </svg>
          <span id="mobileSettingsBadge" class="mobile-bnav-badge hidden" aria-hidden="true"></span>
        </span>
        <span>Settings</span>
      </button>
    </div>
  </nav>`;

const settingsSheet = `
  <div id="mobileBackendModal" class="mobile-modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="mobileBackendModalTitle">
    <div class="mobile-modal-card">
      <div class="mobile-sheet-handle" aria-hidden="true"></div>
      <div class="mobile-modal-head">
        <div>
          <h2 id="mobileBackendModalTitle" class="mobile-modal-title">Settings &amp; Server</h2>
          <p class="xs subtle" style="margin:2px 0 0;">Connection, language &amp; app preferences.</p>
        </div>
        <button type="button" class="btn btn-outline btn-sm" id="mobileBackendCloseBtn" aria-label="Close settings">Done</button>
      </div>

      <div id="mobileAccountSection" class="mobile-sheet-section hidden">
        <div class="mobile-sheet-label">Signed-In Account</div>
        <div class="mobile-account-card">
          <div style="display:flex; align-items:center; gap:10px; min-width:0;">
            <div class="mobile-account-avatar" id="mobileAccountAvatar">S</div>
            <div style="min-width:0;">
              <div class="fw-700 small" id="mobileAccountName" style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">—</div>
              <div class="xs subtle" id="mobileAccountRole">Account</div>
            </div>
          </div>
          <div class="btn-row" style="flex-shrink:0;">
            <button type="button" class="btn btn-primary btn-sm" id="mobileSheetOpenPortalBtn">Portal</button>
            <button type="button" class="btn btn-outline btn-sm" id="mobileSheetLogoutBtn">Sign Out</button>
          </div>
        </div>
      </div>

      <div class="mobile-sheet-section">
        <div class="mobile-sheet-label">Backend Engine Mode</div>
        <div class="mobile-mode-switch" role="group" aria-label="Engine Mode">
          <button type="button" class="mobile-mode-btn active" id="mobileEngineLocalBtn">On-Device (Local)</button>
          <button type="button" class="mobile-mode-btn" id="mobileEngineRemoteBtn">Remote Server</button>
        </div>
        <div id="mobileLocalEnginePanel">
          <div class="mobile-local-card">
            <strong>Standalone Mode Active</strong> — Running 100% locally on this phone with zero laptop, Wi-Fi, or internet needed (120 learners, 40 quiz items, 60 resources, real HMAC-SHA256 signing &amp; persistent local storage).
          </div>
          <div class="btn-row mt-2">
            <button type="button" class="btn btn-outline btn-sm" id="mobileResetLocalDbBtn">Reset Local Data</button>
          </div>
        </div>
        <div id="mobileRemoteEnginePanel" class="hidden">
          <form id="mobileBackendForm">
            <label class="field-label" for="mobileBackendInput">FastAPI Server URL</label>
            <input
              id="mobileBackendInput"
              class="input mono"
              type="text"
              inputmode="url"
              autocapitalize="none"
              autocorrect="off"
              spellcheck="false"
              placeholder="http://10.0.2.2:8000"
              required
            />
            <div class="mobile-preset-row">
              <button type="button" class="mobile-preset-chip" data-backend-preset="http://10.0.2.2:8000">Emulator (10.0.2.2:8000)</button>
              <button type="button" class="mobile-preset-chip" data-backend-preset="http://127.0.0.1:8000">USB adb (127.0.0.1:8000)</button>
            </div>
            <div id="mobileConnStatus" class="mobile-conn-status">Current URL: http://10.0.2.2:8000</div>
            <div class="btn-row mt-2">
              <button type="submit" class="btn btn-primary btn-sm">Save &amp; Connect</button>
              <button type="button" class="btn btn-outline btn-sm" id="mobileBackendTestBtn">Test</button>
              <button type="button" class="btn btn-outline btn-sm" id="mobileBackendResetBtn">Reset</button>
            </div>
          </form>
          <div class="mobile-help-note">
            Optional: connect to your laptop FastAPI server (<code>uvicorn main:app --host 0.0.0.0 --port 8000</code>) for live Gemini AI or shared SQLite sync.
          </div>
        </div>
      </div>

      <div class="mobile-sheet-section">
        <div class="mobile-sheet-label">Preferences</div>
        <div class="mobile-pref-row">
          <div>
            <div class="fw-700 small">App Language</div>
            <div class="xs subtle">English + 22 Indian languages</div>
          </div>
          ${liveLangSwitcher}
        </div>
        <div class="mobile-pref-row">
          <div>
            <div class="fw-700 small">2G / Low-Data Mode</div>
            <div class="xs subtle">Text-first layout, zero animations</div>
          </div>
          ${liveLowDataToggle}
        </div>
      </div>

      <div class="mobile-sheet-section">
        <div class="mobile-sheet-label">App Actions &amp; Info</div>
        <div class="btn-row mb-2">
          <button type="button" class="btn btn-outline btn-sm" id="mobileReloadAppBtn">Reload App</button>
          <button type="button" class="btn btn-outline btn-sm" id="mobileClearCacheBtn">Clear Cache</button>
        </div>
        <div class="mobile-about-line"><span>App</span><strong>SkillProof v2.0.0</strong></div>
        <div class="mobile-about-line"><span>Package</span><strong class="mono">com.cyberspade.skillproof</strong></div>
        <div class="mobile-about-line"><span>Team</span><strong>CyberSpade · CB26-060</strong></div>
      </div>
    </div>
  </div>`;

html = html.replace(
  '<div id="toast" class="toast hidden" role="status"></div>',
  `${bottomNav}\n${settingsSheet}\n  <div id="toast" class="toast hidden" role="status"></div>`
);

const requiredMarkers = [
  'href="./styles.css"',
  'href="./mobile-config.css"',
  'src="./local-engine.js"',
  'src="./mobile-config.js"',
  'id="mobileLaunchSplash"',
  'id="mobilePtrPill"',
  'id="mobileConnPill"',
  'id="mobileBottomNav"',
  'id="mobileOfflineBanner"',
  'id="mobileBackendModal"',
  'id="mobileEngineLocalBtn"',
  'id="globalLangSelect"',
  'id="lowDataToggle"',
];
for (const marker of requiredMarkers) {
  if (!html.includes(marker)) {
    console.error(`Expected mobile wrapper marker missing after transform: ${marker}`);
    process.exit(1);
  }
}

for (const id of ["globalLangSwitcher", "lowDataToggle"]) {
  const count = (html.match(new RegExp(`id="${id}"`, "g")) || []).length;
  if (count !== 1) {
    console.error(`Expected exactly 1 instance of #${id}, found ${count}`);
    process.exit(1);
  }
}

// Patch hero3d.js in www/ only so touch scrolling is never hijacked and mobile stays smooth
const hero3dDst = path.join(wwwDir, "hero3d.js");
if (fs.existsSync(hero3dDst)) {
  let heroJs = fs.readFileSync(hero3dDst, "utf8");
  heroJs = heroJs.replace(
    "const particles = createParticles(42);",
    "const particles = createParticles(window.innerWidth < 768 ? 16 : 42);"
  );
  heroJs = heroJs.replace(
    'if (isFxDisabled() || e.target.closest("button, a, input, select")) return;',
    'if (e.pointerType === "touch" || isFxDisabled() || e.target.closest("button, a, input, select")) return;'
  );
  fs.writeFileSync(hero3dDst, heroJs, "utf8");
}

fs.writeFileSync(path.join(wwwDir, "index.html"), html, "utf8");
console.log("Synced and patched index.html -> www/index.html (Obsidian native mobile shell)");
