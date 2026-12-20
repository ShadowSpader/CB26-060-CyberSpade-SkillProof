#!/usr/bin/env node
/**
 * Syncs lightweight frontend assets from ../static/ into ./www/ and applies
 * minimal mobile-wrapper adaptations to ./www/index.html without modifying ../static/.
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

const vendorSrc = path.join(repoStatic, "vendor");
const vendorDst = path.join(wwwDir, "vendor");
if (fs.existsSync(vendorSrc)) {
  fs.cpSync(vendorSrc, vendorDst, { recursive: true, force: true });
  console.log("Synced vendor/");
}

// Transform index.html for relative asset loading + Backend URL & Offline Fallback UI
const htmlSrc = path.join(repoStatic, "index.html");
let html = fs.readFileSync(htmlSrc, "utf8");

// 1. Add viewport-fit=cover for Android edge-to-edge / cutout safe areas
html = html.replace(
  '<meta name="viewport" content="width=device-width, initial-scale=1.0" />',
  '<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />'
);

// 2. Rewrite absolute /static/ asset URLs to relative ./ paths for Capacitor WebView
html = html.replaceAll('href="/static/', 'href="./');
html = html.replaceAll('src="/static/', 'src="./');

// 3. Inject mobile-config.css right after styles.css
html = html.replace(
  '<link rel="stylesheet" href="./styles.css" />',
  '<link rel="stylesheet" href="./styles.css" />\n  <link rel="stylesheet" href="./mobile-config.css" />'
);

// 4. Inject mobile-config.js BEFORE app.js and portal.js so /api/* fetch rewriting is active early
html = html.replace(
  '<script defer src="./app.js"></script>',
  '<script defer src="./mobile-config.js"></script>\n  <script defer src="./app.js"></script>'
);

// 5. Inject Offline Fallback Banner right after opening <body> tag
const offlineBanner = `
  <div id="mobileOfflineBanner" class="mobile-offline-banner hidden" role="status" aria-live="polite">
    <div class="mobile-offline-inner">
      <div class="mobile-offline-text">
        <span class="mobile-offline-dot" aria-hidden="true"></span>
        <div id="mobileOfflineMsg">
          <strong>Offline Fallback Active:</strong> Cannot reach <span id="mobileOfflineUrl" class="mobile-offline-url">http://10.0.2.2:8000</span>.
        </div>
      </div>
      <div class="mobile-offline-actions">
        <button type="button" class="btn btn-outline btn-sm" id="mobileOfflineRetryBtn">Retry</button>
        <button type="button" class="btn btn-navy btn-sm" id="mobileOfflineConfigBtn">Backend URL</button>
        <button type="button" class="btn btn-outline btn-sm" id="mobileOfflineDismissBtn" aria-label="Dismiss offline banner">Dismiss</button>
      </div>
    </div>
  </div>`;

html = html.replace(
  '<body data-low-data="false">',
  `<body data-low-data="false">${offlineBanner}`
);

// 6. Add compact Backend URL button next to the health pill in the topbar controls
const backendBtn = `
        <button type="button" class="mobile-backend-btn" id="mobileBackendBtn" title="Configure SkillProof FastAPI backend URL">
          <span class="mb-dot" aria-hidden="true"></span>
          <span id="mobileBackendBtnLabel">Server: 10.0.2.2:8000</span>
        </button>`;

html = html.replace(
  '<div class="btn-row" id="headerNavActions">',
  `${backendBtn}\n        <div class="btn-row" id="headerNavActions">`
);

// 7. Tag the fairness audit CSV link so mobile-config.js cleanly rewrites it to <backendUrl>/api/...
html = html.replace(
  'href="/api/fairness/csv?section=all"',
  'id="downloadAuditCsv" data-api-path="/api/fairness/csv?section=all" href="/api/fairness/csv?section=all"'
);

// 8. Inject Backend URL Settings Modal before </body>
const backendModal = `
  <div id="mobileBackendModal" class="mobile-modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="mobileBackendModalTitle">
    <div class="mobile-modal-card">
      <div class="mobile-modal-head">
        <div>
          <h2 id="mobileBackendModalTitle" class="mobile-modal-title">Backend URL Settings</h2>
          <p class="xs subtle" style="margin:2px 0 0;">Point SkillProof to your running FastAPI server.</p>
        </div>
        <button type="button" class="btn btn-outline btn-sm" id="mobileBackendCloseBtn" aria-label="Close backend settings">Close</button>
      </div>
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
          <button type="button" class="mobile-preset-chip" data-backend-preset="http://127.0.0.1:8000">USB adb reverse (127.0.0.1:8000)</button>
        </div>
        <div id="mobileConnStatus" class="mobile-conn-status">Current URL: http://10.0.2.2:8000</div>
        <div class="btn-row mt-2">
          <button type="submit" class="btn btn-primary btn-sm">Save &amp; Connect</button>
          <button type="button" class="btn btn-outline btn-sm" id="mobileBackendTestBtn">Test Connection</button>
          <button type="button" class="btn btn-outline btn-sm" id="mobileBackendResetBtn">Reset Default</button>
        </div>
      </form>
      <div class="mobile-help-note">
        <strong>Real Android phone on Wi-Fi / Hotspot:</strong><br />
        1. Run FastAPI on your laptop with <code>uvicorn main:app --host 0.0.0.0 --port 8000</code><br />
        2. Find your laptop LAN IP (e.g. <code>ipconfig</code> on Windows → IPv4 Address)<br />
        3. Enter <code>http://&lt;laptop-ip&gt;:8000</code> above and tap <strong>Save &amp; Connect</strong>.
      </div>
    </div>
  </div>`;

html = html.replace(
  '<div id="toast" class="toast hidden" role="status"></div>',
  `${backendModal}\n  <div id="toast" class="toast hidden" role="status"></div>`
);

// Sanity checks so silent template drift is caught immediately
const requiredMarkers = [
  'href="./styles.css"',
  'href="./mobile-config.css"',
  'src="./mobile-config.js"',
  'id="mobileOfflineBanner"',
  'id="mobileBackendBtn"',
  'id="mobileBackendModal"',
];
for (const marker of requiredMarkers) {
  if (!html.includes(marker)) {
    console.error(`Expected mobile wrapper marker missing after transform: ${marker}`);
    process.exit(1);
  }
}

fs.writeFileSync(path.join(wwwDir, "index.html"), html, "utf8");
console.log("Synced and patched index.html -> www/index.html");
