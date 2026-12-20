/* SkillProof 3D Scroll + Pointer-Orbit Engine (Landing Hero + Login Screen)
 * 100% offline, zero external libraries (no Three.js CDN needed):
 * - Real CSS transform-style: preserve-3d multi-layer shield sculpture
 * - Orbiting 3D rings, extruded Z-depth glass slabs & floating depth chips
 * - Live perspective-projected 3D particle field on <canvas>
 * - Smooth requestAnimationFrame + lerp driven by idle float, scroll & mouse
 * - Drag on either 3D stage to spin the shield further
 * - Automatically paused on inactive modes and flattened in 2G Mode.
 */

(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function jumpToLabView(viewName) {
    const view = viewName || "assess";
    if (window.SkillProofPortal && typeof window.SkillProofPortal.openLabView === "function") {
      window.SkillProofPortal.openLabView(view);
      return;
    }
    const labBtn = $("navLabBtn");
    if (labBtn) labBtn.click();
    setTimeout(() => {
      if (window.SkillProofApp && typeof window.SkillProofApp.switchView === "function") {
        window.SkillProofApp.switchView(view);
      }
    }, 30);
  }

  function createParticles(count, spread) {
    const pts = [];
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.6;
      const radius = spread.minR + Math.random() * spread.spanR;
      pts.push({
        baseAngle: angle,
        radius,
        y: (Math.random() - 0.5) * spread.spanY,
        zBias: (Math.random() - 0.5) * 160,
        size: 1.6 + Math.random() * 2.6,
        speed: 0.18 + Math.random() * 0.24,
        hue: i % 3 === 0 ? spread.c1 : i % 3 === 1 ? spread.c2 : spread.c3,
      });
    }
    return pts;
  }

  function mount3DScene(cfg) {
    const track = $(cfg.trackId);
    const stage = $(cfg.stageId);
    const rig = $(cfg.rigId);
    if (!track || !rig) return;

    const sheen = $(cfg.sheenId);
    const shadow = $(cfg.shadowId);
    const ringOuter = $(cfg.ringOuterId);
    const ringInner = $(cfg.ringInnerId);
    const grid = cfg.gridId ? $(cfg.gridId) : null;
    const copy = cfg.copyId ? $(cfg.copyId) : null;
    const cue = cfg.cueId ? $(cfg.cueId) : null;
    const pillars = cfg.pillarsId ? $(cfg.pillarsId) : null;
    const canvas = $(cfg.canvasId);
    const ctx = canvas ? canvas.getContext("2d") : null;
    const particles = createParticles(cfg.particleCount || 40, cfg.spread);
    const prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const state = {
      targetScroll: 0,
      curScroll: 0,
      targetMx: 0,
      targetMy: 0,
      curMx: 0,
      curMy: 0,
      dragYaw: 0,
      dragPitch: 0,
      dragging: false,
      lastX: 0,
      lastY: 0,
      t0: performance.now(),
      rafId: null,
      cw: 0,
      ch: 0,
    };

    function isFxDisabled() {
      return (
        document.body.getAttribute("data-low-data") === "true" ||
        document.body.dataset.mode !== cfg.activeMode
      );
    }

    function resizeCanvas() {
      if (!canvas || !stage) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      state.cw = stage.clientWidth;
      state.ch = stage.clientHeight;
      canvas.width = Math.max(1, Math.floor(state.cw * dpr));
      canvas.height = Math.max(1, Math.floor(state.ch * dpr));
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function resetTransforms() {
      rig.style.transform = "";
      if (sheen) { sheen.style.transform = ""; sheen.style.opacity = ""; }
      if (shadow) { shadow.style.transform = ""; shadow.style.opacity = ""; }
      if (ringOuter) ringOuter.style.transform = "";
      if (ringInner) ringInner.style.transform = "";
      if (grid) grid.style.transform = "";
      if (copy) { copy.style.transform = ""; copy.style.opacity = ""; }
      if (cue) cue.style.opacity = "";
      if (pillars) { pillars.style.transform = ""; pillars.style.opacity = ""; }
      if (ctx) ctx.clearRect(0, 0, state.cw, state.ch);
    }

    function computeScrollProgress() {
      const rect = track.getBoundingClientRect();
      const scrollable = Math.max(1, track.offsetHeight - window.innerHeight * 0.72);
      return clamp(-rect.top / scrollable, 0, 1);
    }

    function drawParticles(timeSec, yawRad, pitchRad, p) {
      if (!ctx || !state.cw || !state.ch) return;
      ctx.clearRect(0, 0, state.cw, state.ch);
      const isNarrow = state.cw < 900;
      const cx = cfg.centerFn ? cfg.centerFn(state.cw, state.ch, isNarrow)[0] : state.cw * 0.5;
      const cy = cfg.centerFn ? cfg.centerFn(state.cw, state.ch, isNarrow)[1] : state.ch * 0.5;
      const focal = 680;
      const cosY = Math.cos(yawRad * 0.55);
      const sinY = Math.sin(yawRad * 0.55);
      const cosX = Math.cos(pitchRad * 0.45);
      const sinX = Math.sin(pitchRad * 0.45);

      for (const pt of particles) {
        const a = pt.baseAngle + timeSec * pt.speed + p * 2.2;
        const x0 = Math.cos(a) * pt.radius;
        const y0 = pt.y + Math.sin(timeSec * 0.9 + pt.baseAngle) * 14;
        const z0 = Math.sin(a) * pt.radius * 0.72 + pt.zBias;

        const x1 = x0 * cosY - z0 * sinY;
        const z1 = x0 * sinY + z0 * cosY;
        const y2 = y0 * cosX - z1 * sinX;
        const z2 = y0 * sinX + z1 * cosX;

        const scale = focal / (focal + z2 + 220);
        if (scale <= 0.1) continue;
        const sx = cx + x1 * scale;
        const sy = cy + y2 * scale;
        const r = Math.max(0.8, pt.size * scale);
        const alpha = clamp(0.2 + (1 - (z2 + 220) / 520) * 0.48, 0.1, 0.72);

        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fillStyle = `${pt.hue}${alpha.toFixed(2)})`;
        ctx.fill();
      }
    }

    function loop(now) {
      if (isFxDisabled()) {
        resetTransforms();
        state.rafId = null;
        return;
      }

      const t = (now - state.t0) * 0.001;
      // Keep canvas dimensions synced even after switching from a hidden mode
      if (canvas && stage && (stage.clientWidth !== state.cw || stage.clientHeight !== state.ch)) {
        resizeCanvas();
      }
      state.curScroll = lerp(state.curScroll, state.targetScroll, 0.085);
      state.curMx = lerp(state.curMx, state.targetMx, 0.09);
      state.curMy = lerp(state.curMy, state.targetMy, 0.09);
      if (!state.dragging) {
        state.dragYaw = lerp(state.dragYaw, 0, 0.03);
        state.dragPitch = lerp(state.dragPitch, 0, 0.03);
      }

      const p = state.curScroll;
      const mx = state.curMx;
      const my = state.curMy;

      const motionScale = prefersReduced ? 0 : 1;
      const floatY = Math.sin(t * 1.45) * (cfg.floatAmp || 10) * motionScale;
      const idleYaw = Math.sin(t * 0.72) * 5.8 * motionScale;
      const idlePitch = Math.cos(t * 0.88) * 2.8 * motionScale;

      const rotY = -14 + p * (cfg.scrollYaw || 36) + mx * 20 + idleYaw + state.dragYaw;
      const rotX = 6 - p * (cfg.scrollPitch || 14) - my * 15 + idlePitch + state.dragPitch;
      const rotZ = Math.sin(t * 0.55) * 1.4 - p * 3.0;
      const scale = 0.96 + p * (cfg.scrollScale || 0.2);
      const tz = p * 52;

      rig.style.transform =
        `translate3d(0px, ${(floatY - p * 16).toFixed(2)}px, ${tz.toFixed(1)}px) ` +
        `rotateY(${rotY.toFixed(2)}deg) rotateX(${rotX.toFixed(2)}deg) rotateZ(${rotZ.toFixed(2)}deg) ` +
        `scale(${scale.toFixed(4)})`;

      if (ringOuter) {
        ringOuter.style.transform =
          `translate(-50%, -50%) translateZ(-34px) rotateX(${(70 + my * 8).toFixed(1)}deg) ` +
          `rotateY(${(-14 + p * 40).toFixed(1)}deg) rotateZ(${(t * 18 + p * 140).toFixed(1)}deg)`;
      }
      if (ringInner) {
        ringInner.style.transform =
          `translate(-50%, -50%) translateZ(26px) rotateX(${(74 - mx * 6).toFixed(1)}deg) ` +
          `rotateY(${(28 - p * 35).toFixed(1)}deg) rotateZ(${(-t * 26 - p * 180).toFixed(1)}deg)`;
      }
      if (shadow) {
        const shScale = 0.92 + Math.sin(t * 1.45) * -0.05 + p * 0.14;
        const shX = mx * 14 + rotY * 0.45;
        shadow.style.transform = `translate3d(${shX.toFixed(1)}px, 0, 0) scale(${shScale.toFixed(3)})`;
        shadow.style.opacity = clamp(0.44 - Math.sin(t * 1.45) * 0.08 + p * 0.1, 0.25, 0.65).toFixed(2);
      }
      if (grid) {
        grid.style.transform =
          `perspective(900px) rotateX(${(68 - my * 3).toFixed(1)}deg) translateY(${(p * 46).toFixed(1)}px)`;
      }
      if (sheen) {
        const sx = -45 + Math.sin(t * 1.1) * 35 + p * 40 + mx * 28;
        sheen.style.transform = `translate3d(${sx.toFixed(1)}%, 0, 12px)`;
        sheen.style.opacity = clamp(0.28 + Math.abs(mx) * 0.2 + Math.sin(p * Math.PI) * 0.18, 0.18, 0.62).toFixed(2);
      }
      if (copy) {
        const copyY = -p * 24;
        const copyOpacity = p > 0.78 ? clamp(1 - (p - 0.78) * 1.8, 0.55, 1) : 1;
        copy.style.transform = `translate3d(0, ${copyY.toFixed(2)}px, 0)`;
        copy.style.opacity = copyOpacity.toFixed(3);
      }
      if (cue) {
        cue.style.opacity = clamp(1 - p * 4.5, 0, 1).toFixed(3);
      }
      if (pillars) {
        const reveal = clamp((p - 0.18) / 0.52, 0, 1);
        pillars.style.transform = `translate3d(0, ${((1 - reveal) * 28).toFixed(1)}px, 0)`;
        pillars.style.opacity = (0.35 + reveal * 0.65).toFixed(3);
      }

      drawParticles(t, (rotY * Math.PI) / 180, (rotX * Math.PI) / 180, p);
      state.rafId = window.requestAnimationFrame(loop);
    }

    function startLoop() {
      if (isFxDisabled()) {
        resetTransforms();
        return;
      }
      if (!state.rafId) {
        resizeCanvas();
        state.rafId = window.requestAnimationFrame(loop);
      }
    }

    function stopLoop() {
      if (state.rafId) {
        window.cancelAnimationFrame(state.rafId);
        state.rafId = null;
      }
      resetTransforms();
    }

    window.addEventListener("scroll", () => {
      if (isFxDisabled()) return;
      state.targetScroll = computeScrollProgress();
    }, { passive: true });

    window.addEventListener("resize", () => {
      if (!isFxDisabled()) resizeCanvas();
    }, { passive: true });

    window.addEventListener("pointermove", (e) => {
      if (isFxDisabled()) return;
      if (state.dragging) {
        state.dragYaw = clamp(state.dragYaw + (e.clientX - state.lastX) * 0.38, -38, 38);
        state.dragPitch = clamp(state.dragPitch - (e.clientY - state.lastY) * 0.26, -24, 24);
        state.lastX = e.clientX;
        state.lastY = e.clientY;
      } else if (e.pointerType !== "touch") {
        state.targetMx = clamp((e.clientX / Math.max(1, window.innerWidth)) * 2 - 1, -1, 1);
        state.targetMy = clamp((e.clientY / Math.max(1, window.innerHeight)) * 2 - 1, -1, 1);
      }
    }, { passive: true });

    if (stage) {
      stage.addEventListener("pointerdown", (e) => {
        if (e.pointerType === "touch" || isFxDisabled() || e.target.closest("button, a, input, select, textarea, form")) return;
        state.dragging = true;
        state.lastX = e.clientX;
        state.lastY = e.clientY;
        stage.classList.add("is-dragging");
      });
    }
    window.addEventListener("pointerup", () => {
      state.dragging = false;
      if (stage) stage.classList.remove("is-dragging");
    });

    const observer = new MutationObserver(() => {
      if (isFxDisabled()) stopLoop();
      else {
        state.targetScroll = computeScrollProgress();
        startLoop();
      }
    });
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ["data-low-data", "data-mode"],
    });

    state.targetScroll = computeScrollProgress();
    startLoop();
  }

  function initAll3D() {
    const enterBtn = $("heroEnterAppBtn");
    const skipBtn = $("heroSkipToAppBtn");
    const backTopBtn = $("authBackTopBtn");
    if (enterBtn) enterBtn.onclick = () => jumpToLabView("assess");
    if (skipBtn) skipBtn.onclick = () => jumpToLabView("assess");
    if (backTopBtn) backTopBtn.onclick = () => window.scrollTo({ top: 0, behavior: "smooth" });

    document.querySelectorAll("[data-hero-view]").forEach((btn) => {
      btn.addEventListener("click", () => jumpToLabView(btn.dataset.heroView));
    });

    // Landing 3D Hero Stage
    mount3DScene({
      activeMode: "landing",
      trackId: "hero3dTrack",
      stageId: "hero3dStage",
      rigId: "hero3dRig",
      sheenId: "hero3dSheen",
      shadowId: "hero3dFloorShadow",
      ringOuterId: "hero3dRingOuter",
      ringInnerId: "hero3dRingInner",
      gridId: "hero3dGrid",
      copyId: "hero3dCopy",
      cueId: "hero3dCue",
      canvasId: "hero3dParticles",
      particleCount: 42,
      spread: { minR: 140, spanR: 210, spanY: 320, c1: "rgba(13, 148, 136,", c2: "rgba(56, 189, 248,", c3: "rgba(100, 116, 139," },
      centerFn: (cw, ch, isNarrow) => [isNarrow ? cw * 0.5 : cw * 0.72, isNarrow ? ch * 0.64 : ch * 0.49],
    });

    // Login Screen 3D Scroll Shield Stage
    mount3DScene({
      activeMode: "auth",
      trackId: "authScrollTrack",
      stageId: "auth3dStage",
      rigId: "auth3dRig",
      sheenId: "auth3dSheen",
      shadowId: "auth3dFloorShadow",
      ringOuterId: "auth3dRingOuter",
      ringInnerId: "auth3dRingInner",
      cueId: "authScrollHint",
      pillarsId: "authScrollPillars",
      canvasId: "auth3dParticles",
      particleCount: 30,
      floatAmp: 8,
      scrollYaw: 42,
      scrollPitch: 18,
      scrollScale: 0.14,
      spread: { minR: 95, spanR: 135, spanY: 220, c1: "rgba(94, 234, 212,", c2: "rgba(125, 211, 252,", c3: "rgba(226, 232, 240," },
      centerFn: (cw, ch) => [cw * 0.5, ch * 0.52],
    });
  }

  document.addEventListener("DOMContentLoaded", initAll3D);
})();
