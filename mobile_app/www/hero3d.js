/* SkillProof TRUE 3D Scroll + Pointer-Orbit Hero Engine
 * 100% offline, zero external libraries (no Three.js CDN needed):
 * - Real CSS transform-style: preserve-3d multi-layer shield sculpture
 * - Orbiting 3D rings, extruded Z-depth glass layers & floating depth chips
 * - Live perspective-projected 3D particle field on <canvas>
 * - Smooth requestAnimationFrame + lerp driven by idle float, scroll & mouse
 * - Drag anywhere on the stage to spin the 3D shield further!
 * - Fully flattened in 2G / Low-Data Mode & prefers-reduced-motion.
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

  function createParticles(count) {
    const pts = [];
    for (let i = 0; i < count; i++) {
      // Spherical-ish orbital cloud around the shield center
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.6;
      const radius = 140 + Math.random() * 210;
      pts.push({
        baseAngle: angle,
        radius,
        y: (Math.random() - 0.5) * 320,
        zBias: (Math.random() - 0.5) * 180,
        size: 1.8 + Math.random() * 3.0,
        speed: 0.18 + Math.random() * 0.25,
        hue: i % 3 === 0 ? "rgba(13, 148, 136," : i % 3 === 1 ? "rgba(56, 189, 248," : "rgba(100, 116, 139,",
      });
    }
    return pts;
  }

  function initHero3D() {
    const track = $("hero3dTrack");
    const stage = $("hero3dStage");
    const rig = $("hero3dRig");
    const sheen = $("hero3dSheen");
    const shadow = $("hero3dFloorShadow");
    const ringOuter = $("hero3dRingOuter");
    const ringInner = $("hero3dRingInner");
    const grid = $("hero3dGrid");
    const copy = $("hero3dCopy");
    const cue = $("hero3dCue");
    const canvas = $("hero3dParticles");
    const enterBtn = $("heroEnterAppBtn");
    const skipBtn = $("heroSkipToAppBtn");

    if (enterBtn) enterBtn.onclick = () => jumpToLabView("assess");
    if (skipBtn) skipBtn.onclick = () => jumpToLabView("assess");

    document.querySelectorAll("[data-hero-view]").forEach((btn) => {
      btn.addEventListener("click", () => jumpToLabView(btn.dataset.heroView));
    });

    if (!track || !rig) return;

    const ctx = canvas ? canvas.getContext("2d") : null;
    const particles = createParticles(window.innerWidth < 768 ? 16 : 42);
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
        document.body.dataset.mode !== "landing" ||
        prefersReduced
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
      if (ctx) ctx.clearRect(0, 0, state.cw, state.ch);
    }

    function computeScrollProgress() {
      const rect = track.getBoundingClientRect();
      const scrollable = Math.max(1, track.offsetHeight - window.innerHeight);
      return clamp(-rect.top / scrollable, 0, 1);
    }

    function drawParticles(timeSec, yawRad, pitchRad, p) {
      if (!ctx || !state.cw || !state.ch) return;
      ctx.clearRect(0, 0, state.cw, state.ch);
      const isNarrow = state.cw < 900;
      const cx = isNarrow ? state.cw * 0.5 : state.cw * 0.72;
      const cy = isNarrow ? state.ch * 0.64 : state.ch * 0.49;
      const focal = 680;
      const cosY = Math.cos(yawRad * 0.55);
      const sinY = Math.sin(yawRad * 0.55);
      const cosX = Math.cos(pitchRad * 0.45);
      const sinX = Math.sin(pitchRad * 0.45);

      for (const pt of particles) {
        const a = pt.baseAngle + timeSec * pt.speed + p * 2.2;
        const x0 = Math.cos(a) * pt.radius;
        const y0 = pt.y + Math.sin(timeSec * 0.9 + pt.baseAngle) * 18;
        const z0 = Math.sin(a) * pt.radius * 0.72 + pt.zBias;

        // Rotate by camera yaw & pitch
        const x1 = x0 * cosY - z0 * sinY;
        const z1 = x0 * sinY + z0 * cosY;
        const y2 = y0 * cosX - z1 * sinX;
        const z2 = y0 * sinX + z1 * cosX;

        const scale = focal / (focal + z2 + 220);
        if (scale <= 0.1) continue;
        const sx = cx + x1 * scale;
        const sy = cy + y2 * scale;
        const r = Math.max(0.8, pt.size * scale);
        const alpha = clamp(0.18 + (1 - (z2 + 220) / 520) * 0.48, 0.1, 0.68);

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

      // Idle living float + dramatic scroll orbit + interactive pointer/drag tilt
      const floatY = Math.sin(t * 1.45) * 10;
      const idleYaw = Math.sin(t * 0.72) * 5.5;
      const idlePitch = Math.cos(t * 0.88) * 2.8;

      const rotY = -14 + p * 36 + mx * 20 + idleYaw + state.dragYaw;
      const rotX = 6 - p * 14 - my * 15 + idlePitch + state.dragPitch;
      const rotZ = Math.sin(t * 0.55) * 1.4 - p * 3.0;
      const scale = 0.96 + p * 0.2;
      const tz = p * 55;

      rig.style.transform =
        `translate3d(0px, ${(floatY - p * 18).toFixed(2)}px, ${tz.toFixed(1)}px) ` +
        `rotateY(${rotY.toFixed(2)}deg) rotateX(${rotX.toFixed(2)}deg) rotateZ(${rotZ.toFixed(2)}deg) ` +
        `scale(${scale.toFixed(4)})`;

      // Counter-rotating true 3D orbital rings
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

      // Grounded dynamic floor contact shadow reacts to shield height & tilt
      if (shadow) {
        const shScale = 0.92 + Math.sin(t * 1.45) * -0.05 + p * 0.14;
        const shX = mx * 16 + rotY * 0.5;
        shadow.style.transform = `translate3d(${shX.toFixed(1)}px, 0, 0) scale(${shScale.toFixed(3)})`;
        shadow.style.opacity = clamp(0.45 - Math.sin(t * 1.45) * 0.08 + p * 0.1, 0.25, 0.65).toFixed(2);
      }

      // Perspective 3D horizon grid rolls softly beneath the floating sculpture
      if (grid) {
        grid.style.transform =
          `perspective(900px) rotateX(${(68 - my * 3).toFixed(1)}deg) translateY(${(p * 46).toFixed(1)}px)`;
      }

      // Diagonal glass light-sweep reacting to angle + scroll
      if (sheen) {
        const sx = -120 + ((t * 26) % 240) * 0.45 + p * 90 + mx * 45;
        sheen.style.transform = `translate3d(${sx.toFixed(1)}%, 0, 2px) skewX(-22deg)`;
        sheen.style.opacity = clamp(0.26 + Math.abs(mx) * 0.22 + Math.sin(p * Math.PI) * 0.2, 0.18, 0.62).toFixed(2);
      }

      // Subtle parallax on left-side hero text & 4 glass mini cards
      if (copy) {
        const copyY = -p * 24;
        const copyOpacity = p > 0.78 ? clamp(1 - (p - 0.78) * 1.8, 0.55, 1) : 1;
        copy.style.transform = `translate3d(0, ${copyY.toFixed(2)}px, 0)`;
        copy.style.opacity = copyOpacity.toFixed(3);
      }
      if (cue) {
        cue.style.opacity = clamp(1 - p * 4.5, 0, 1).toFixed(3);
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

    window.addEventListener("resize", resizeCanvas, { passive: true });

    window.addEventListener("pointermove", (e) => {
      if (isFxDisabled()) return;
      if (state.dragging) {
        state.dragYaw = clamp(state.dragYaw + (e.clientX - state.lastX) * 0.35, -36, 36);
        state.dragPitch = clamp(state.dragPitch - (e.clientY - state.lastY) * 0.25, -24, 24);
        state.lastX = e.clientX;
        state.lastY = e.clientY;
      } else if (e.pointerType !== "touch") {
        state.targetMx = clamp((e.clientX / Math.max(1, window.innerWidth)) * 2 - 1, -1, 1);
        state.targetMy = clamp((e.clientY / Math.max(1, window.innerHeight)) * 2 - 1, -1, 1);
      }
    }, { passive: true });

    if (stage) {
      stage.addEventListener("pointerdown", (e) => {
        if (e.pointerType === "touch" || isFxDisabled() || e.target.closest("button, a, input, select")) return;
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

  document.addEventListener("DOMContentLoaded", initHero3D);
})();
