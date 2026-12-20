# SkillProof Mobile App (Capacitor Android Wrapper)

Standalone Android wrapper for **SkillProof** (CodeBharat 2026 PS3 · Team CyberSpade `CB26-060`).

- **App Name:** `SkillProof`
- **App ID:** `com.cyberspade.skillproof`
- **Capacitor:** `@capacitor/core`, `@capacitor/cli`, `@capacitor/android` (`8.7.1`)

## Structure

- `www/` — Mobile-first frontend assets synced from `../static/` plus:
  - `mobile-config.js` — Configurable Backend URL (`localStorage`), `/api/*` request rewriting, CSV link rewriting, cached read-only summary fallback, and offline fallback banner.
  - `mobile-config.css` — Safe-area inset support, mobile touch targets, Backend URL settings modal, and offline fallback banner styles.
- `scripts/sync-www.mjs` — Copies `../static/` into `www/` and injects the mobile configuration layer into `www/index.html` without touching `../static/`.
- `android/` — Generated Capacitor Android project (`usesCleartextTraffic="true"` enabled so HTTP LAN/emulator servers work).
- `../.github/workflows/build-android-apk.yml` — Cloud build workflow producing a downloadable `SkillProof-debug-apk` artifact on every push to `mobile_app/`.

## Connecting to the FastAPI Backend

Start the backend listening on all interfaces (not just `127.0.0.1`):

```bash
uvicorn main:app --host 0.0.0.0 --port 8000
```

Tap **Server: ...** in the app header (or **Backend URL** on the offline banner) to configure:

- **Android Emulator:** `http://10.0.2.2:8000` (default)
- **Real Android phone (same Wi-Fi / hotspot):** `http://<laptop-ip>:8000`
- **USB cable (`adb reverse tcp:8000 tcp:8000`):** `http://127.0.0.1:8000`

## Updating Assets from `../static/`

```bash
cd mobile_app
npm install
npm run cap:sync
```

> Note: Commit `mobile_app/www/` and `mobile_app/package-lock.json`. GitHub Actions runs `npm ci && npx cap sync android` and does **not** overwrite manual edits in `mobile_app/www/`.

## Downloading the Debug APK

Push changes under `mobile_app/` to GitHub (or run the **Build SkillProof Android Debug APK** workflow manually from the **Actions** tab), then download the `SkillProof-debug-apk` artifact (`app-debug.apk`) and install it on any Android phone (allow "Install unknown apps" when prompted).
