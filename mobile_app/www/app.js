/* SkillProof Frontend SPA (Vanilla JS, Chart.js + Offline SVG Fallback)
 * CodeBharat 2026 Phase 2 · PS3 · Team CyberSpade (CB26-060)
 */

(function () {
  "use strict";

  const state = {
    meta: null,
    learners: [],
    activeView: "assess",
    language: "en",
    lowData: false,
    blindScreening: true,
    activeLearnerId: "L001",
    activeSessionId: null,
    currentItem: null,
    questionStartedAt: null,
    timerInterval: null,
    difficultyHistory: [{ step: 0, label: "Start", theta: 0.0, difficulty: 0.0, correct: null }],
    selectedMcqOption: null,
    lastIssuedCred: null,
    activeQueryId: "Q1",
    customSkills: new Set(),
    candidates: [],
    selectedCandidateId: null,
    lastRoadmap: null,
    lastAudit: null,
    charts: { difficulty: null, roadmap: null, growth: null, scatter: null },
    recognition: null,
  };

  // Safe DOM & escaping helpers
  const $ = (id) => document.getElementById(id);
  function esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.add("hidden"), 2600);
  }

  function showError(msg) {
    const el = $("globalError");
    if (!msg) {
      el.classList.add("hidden");
      el.textContent = "";
      return;
    }
    el.textContent = msg;
    el.classList.remove("hidden");
  }

  async function api(url, opts = {}) {
    showError("");
    const res = await fetch(url, {
      headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
      ...opts,
    });
    if (!res.ok) {
      let detail = `${res.status} ${res.statusText}`;
      try {
        const data = await res.json();
        detail = data.detail || detail;
      } catch (_) {}
      throw new Error(detail);
    }
    return res.json();
  }

  // -------------------------------------------------------------------------
  // Chart Rendering: Chart.js with Automatic Crisp Offline Inline-SVG Fallback
  // -------------------------------------------------------------------------

  function hasChartJs() {
    return typeof window.Chart === "function" && !state.lowData;
  }

  function destroyChart(key) {
    if (state.charts[key]) {
      try { state.charts[key].destroy(); } catch (_) {}
      state.charts[key] = null;
    }
  }

  function ensureCanvas(wrapId, canvasId) {
    const wrap = $(wrapId);
    let canvas = $(canvasId);
    if (!canvas) {
      wrap.innerHTML = `<canvas id="${canvasId}"></canvas>`;
      canvas = $(canvasId);
    }
    return canvas;
  }

  function renderDifficultyChart(history) {
    state.difficultyHistory = history && history.length ? history : [{ step: 0, label: "Start", theta: 0, difficulty: 0, correct: null }];
    const pts = state.difficultyHistory;
    const wrap = $("difficultyChartWrap");

    if (state.lowData) {
      destroyChart("difficulty");
      wrap.innerHTML = `<div class="low-data-text-chart">${pts
        .map((p) => {
          const pct = Math.max(4, Math.min(100, Math.round(((p.theta + 2.4) / 4.8) * 100)));
          const badge = p.correct === true ? "PASS" : p.correct === false ? "MISS" : "INIT";
          return `<div><strong>${esc(p.label)}</strong> · θ=${p.theta.toFixed(2)} · diff=${p.difficulty.toFixed(2)} [${badge}]<div class="bar-track mt-1"><div class="bar-fill" style="width:${pct}%"></div></div></div>`;
        })
        .join("")}</div>`;
      return;
    }

    if (hasChartJs()) {
      destroyChart("difficulty");
      const canvas = ensureCanvas("difficultyChartWrap", "difficultyCanvas");
      state.charts.difficulty = new window.Chart(canvas.getContext("2d"), {
        type: "line",
        data: {
          labels: pts.map((p) => p.label),
          datasets: [
            {
              label: "Ability Estimate (θ)",
              data: pts.map((p) => p.theta),
              borderColor: "#2dd4bf",
              backgroundColor: "rgba(45, 212, 191, 0.16)",
              fill: true,
              tension: 0.3,
              borderWidth: 2.5,
              pointRadius: 5,
              pointBackgroundColor: pts.map((p) => (p.correct === true ? "#34d399" : p.correct === false ? "#f87171" : "#e2e8f0")),
            },
            {
              label: "Item Difficulty",
              data: pts.map((p) => p.difficulty),
              borderColor: "#94a3b8",
              borderDash: [5, 4],
              tension: 0.2,
              borderWidth: 1.8,
              pointRadius: 3.5,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            y: { min: -2.4, max: 2.4, ticks: { color: "#94a3b8" }, grid: { color: "rgba(255,255,255,0.08)" } },
            x: { ticks: { color: "#94a3b8" }, grid: { display: false } },
          },
          plugins: { legend: { position: "bottom", labels: { color: "#cbd5e1", boxWidth: 12, font: { size: 11 } } } },
        },
      });
      return;
    }

    // Offline SVG fallback
    destroyChart("difficulty");
    const W = 420, H = 200, padL = 38, padR = 18, padT = 18, padB = 34;
    const xStep = pts.length > 1 ? (W - padL - padR) / (pts.length - 1) : 0;
    const mapX = (i) => padL + (pts.length > 1 ? i * xStep : (W - padL - padR) / 2);
    const mapY = (v) => padT + ((2.4 - Math.max(-2.4, Math.min(2.4, v))) / 4.8) * (H - padT - padB);
    const thetaPath = pts.map((p, i) => `${i === 0 ? "M" : "L"}${mapX(i).toFixed(1)},${mapY(p.theta).toFixed(1)}`).join(" ");
    const diffPath = pts.map((p, i) => `${i === 0 ? "M" : "L"}${mapX(i).toFixed(1)},${mapY(p.difficulty).toFixed(1)}`).join(" ");
    wrap.innerHTML = `<svg class="svg-chart" viewBox="0 0 ${W} ${H}" aria-label="Adaptive Difficulty Curve">
      ${[-2, -1, 0, 1, 2].map((g) => `<line x1="${padL}" y1="${mapY(g)}" x2="${W - padR}" y2="${mapY(g)}" stroke="rgba(255,255,255,0.1)" stroke-width="1"/><text x="${padL - 6}" y="${mapY(g) + 4}" text-anchor="end" font-size="10" fill="#94a3b8">${g}</text>`).join("")}
      <path d="${diffPath}" fill="none" stroke="#94a3b8" stroke-width="1.6" stroke-dasharray="4 3"/>
      <path d="${thetaPath}" fill="none" stroke="#2dd4bf" stroke-width="2.5"/>
      ${pts.map((p, i) => {
        const c = p.correct === true ? "#34d399" : p.correct === false ? "#f87171" : "#e2e8f0";
        return `<circle cx="${mapX(i)}" cy="${mapY(p.theta)}" r="4.5" fill="${c}" stroke="#07090e" stroke-width="1.5"/>
          <text x="${mapX(i)}" y="${H - 12}" text-anchor="middle" font-size="9.5" fill="#94a3b8">${esc(p.label.split(" ")[0])}</text>`;
      }).join("")}
    </svg><div class="xs subtle mt-1">Solid teal: ability θ · Dashed slate: item difficulty (offline SVG)</div>`;
  }

  function renderRoadmapChart(series) {
    const wrap = $("roadmapChartWrap");
    if (!series || !series.length) {
      wrap.innerHTML = `<p class="small muted">No skills found for this role.</p>`;
      return;
    }

    if (state.lowData) {
      destroyChart("roadmap");
      wrap.innerHTML = `<div class="low-data-text-chart">${series
        .map((s) => {
          const pct = Math.round((s.proven / 4) * 100);
          const reqPct = Math.round((s.required / 4) * 100);
          return `<div><strong>${esc(s.skill_id)} ${esc(s.label)}</strong> · Proven L${s.proven} / Req L${s.required}${s.is_prereq ? " (Prereq)" : ""}
            <div class="bar-track mt-1"><div class="bar-fill ${s.proven >= s.required ? "" : "amber"}" style="width:${pct}%"></div></div>
            <div class="xs subtle">Target bar: ${reqPct}%</div></div>`;
        })
        .join("")}</div>`;
      return;
    }

    if (hasChartJs()) {
      destroyChart("roadmap");
      const canvas = ensureCanvas("roadmapChartWrap", "roadmapCanvas");
      state.charts.roadmap = new window.Chart(canvas.getContext("2d"), {
        type: "bar",
        data: {
          labels: series.map((s) => `${s.skill_id}${s.is_prereq ? "*" : ""}`),
          datasets: [
            { label: "Proven Level", data: series.map((s) => s.proven), backgroundColor: "#2dd4bf", borderRadius: 6 },
            { label: "Required Level", data: series.map((s) => s.required), backgroundColor: "#334155", borderRadius: 6 },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: { y: { min: 0, max: 4, ticks: { stepSize: 1, color: "#94a3b8" }, grid: { color: "rgba(255,255,255,0.08)" } }, x: { ticks: { color: "#94a3b8" }, grid: { display: false } } },
          plugins: {
            legend: { position: "bottom", labels: { color: "#cbd5e1", boxWidth: 12 } },
            tooltip: {
              callbacks: {
                title: (items) => {
                  const s = series[items[0].dataIndex];
                  return `${s.skill_id}: ${s.label}${s.is_prereq ? " (Prerequisite)" : ""}`;
                },
              },
            },
          },
        },
      });
      return;
    }

    // Offline SVG bar chart fallback
    destroyChart("roadmap");
    const rowH = 34, padL = 138, padR = 24, W = 500, H = series.length * rowH + 34;
    wrap.innerHTML = `<svg class="svg-chart" viewBox="0 0 ${W} ${H}" aria-label="Proven vs Required Skills">
      ${series
        .map((s, idx) => {
          const y = 10 + idx * rowH;
          const maxW = W - padL - padR;
          const pw = (s.proven / 4) * maxW;
          const rw = (s.required / 4) * maxW;
          return `<text x="${padL - 8}" y="${y + 15}" text-anchor="end" font-size="10.5" fill="#e2e8f0" font-weight="600">${esc(s.skill_id)} ${esc(s.label.slice(0, 14))}</text>
            <rect x="${padL}" y="${y + 2}" width="${maxW}" height="10" rx="4" fill="rgba(255,255,255,0.08)"/>
            <rect x="${padL}" y="${y + 2}" width="${rw}" height="10" rx="4" fill="#475569"/>
            <rect x="${padL}" y="${y + 14}" width="${maxW}" height="10" rx="4" fill="rgba(255,255,255,0.08)"/>
            <rect x="${padL}" y="${y + 14}" width="${pw}" height="10" rx="4" fill="#2dd4bf"/>`;
        })
        .join("")}
      <text x="${padL}" y="${H - 8}" font-size="9.5" fill="#94a3b8">Slate: Required · Teal: Proven (0–4 scale, offline SVG)</text>
    </svg>`;
  }

  function renderGrowthChart(candidate) {
    const wrap = $("growthChartWrap");
    if (!candidate || !candidate.growth_series || !candidate.growth_series.length) {
      wrap.innerHTML = `<p class="small muted">Select a candidate card to view skill growth.</p>`;
      return;
    }
    // Keep only chronological observations on the growth line; render Role Target as a flat reference line.
    const rawPts = candidate.growth_series;
    const timelinePts = rawPts.filter((p) => p.stage !== "Role Target");
    const targetPt = rawPts.find((p) => p.stage === "Role Target") || null;

    if (state.lowData) {
      destroyChart("growth");
      const targetNote = targetPt
        ? `<div class="xs subtle">Reference — <strong>Role Target:</strong> L${targetPt.level} (flat benchmark)</div>`
        : "";
      wrap.innerHTML = `<div class="low-data-text-chart">${timelinePts
        .map((p) => `<div><strong>${esc(p.stage)}</strong> · Level L${p.level} (θ=${p.theta})<div class="bar-track mt-1"><div class="bar-fill" style="width:${(p.level / 4) * 100}%"></div></div></div>`)
        .join("")}${targetNote}</div>`;
      return;
    }

    if (hasChartJs()) {
      destroyChart("growth");
      const canvas = ensureCanvas("growthChartWrap", "growthCanvas");
      const datasets = [
        {
          label: "Skill Level (0–4)",
          data: timelinePts.map((p) => p.level),
          borderColor: "#2dd4bf",
          backgroundColor: "rgba(45, 212, 191, 0.16)",
          fill: true,
          tension: 0.35,
          borderWidth: 2.5,
          pointRadius: 5,
          pointBackgroundColor: "#2dd4bf",
        },
      ];
      if (targetPt) {
        datasets.push({
          label: `Role Target (L${targetPt.level})`,
          data: timelinePts.map(() => targetPt.level),
          borderColor: "#cbd5e1",
          borderDash: [6, 5],
          borderWidth: 1.8,
          fill: false,
          pointRadius: 0,
          pointHoverRadius: 0,
        });
      }
      state.charts.growth = new window.Chart(canvas.getContext("2d"), {
        type: "line",
        data: {
          labels: timelinePts.map((p) => p.stage),
          datasets,
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: { y: { min: 0, max: 4, ticks: { stepSize: 1, color: "#94a3b8" }, grid: { color: "rgba(255,255,255,0.08)" } }, x: { ticks: { color: "#94a3b8" }, grid: { display: false } } },
          plugins: { legend: { position: "bottom", labels: { color: "#cbd5e1", boxWidth: 12 } } },
        },
      });
      return;
    }

    // Offline SVG fallback
    destroyChart("growth");
    const W = 400, H = 190, padL = 34, padR = 20, padT = 16, padB = 34;
    const xStep = timelinePts.length > 1 ? (W - padL - padR) / (timelinePts.length - 1) : 0;
    const mx = (i) => padL + (timelinePts.length > 1 ? i * xStep : (W - padL - padR) / 2);
    const my = (v) => padT + ((4 - v) / 4) * (H - padT - padB);
    const d = timelinePts.map((p, i) => `${i === 0 ? "M" : "L"}${mx(i)},${my(p.level)}`).join(" ");
    const targetLine = targetPt
      ? `<line x1="${padL}" y1="${my(targetPt.level)}" x2="${W - padR}" y2="${my(targetPt.level)}" stroke="#cbd5e1" stroke-width="1.6" stroke-dasharray="6 4"/>
         <text x="${W - padR}" y="${my(targetPt.level) - 5}" text-anchor="end" font-size="9" fill="#cbd5e1" font-weight="600">Role Target L${targetPt.level}</text>`
      : "";
    wrap.innerHTML = `<svg class="svg-chart" viewBox="0 0 ${W} ${H}">
      ${[0, 1, 2, 3, 4].map((g) => `<line x1="${padL}" y1="${my(g)}" x2="${W - padR}" y2="${my(g)}" stroke="rgba(255,255,255,0.1)"/><text x="${padL - 8}" y="${my(g) + 4}" text-anchor="end" font-size="10" fill="#94a3b8">L${g}</text>`).join("")}
      ${targetLine}
      <path d="${d}" fill="none" stroke="#2dd4bf" stroke-width="2.6"/>
      ${timelinePts.map((p, i) => `<circle cx="${mx(i)}" cy="${my(p.level)}" r="4.5" fill="#2dd4bf" stroke="#07090e" stroke-width="1.4"/><text x="${mx(i)}" y="${H - 12}" text-anchor="middle" font-size="9" fill="#94a3b8">${esc(p.stage)}</text>`).join("")}
    </svg>`;
  }

  // -------------------------------------------------------------------------
  // Navigation & Global Toggles
  // -------------------------------------------------------------------------

  function switchView(viewName) {
    state.activeView = viewName;
    document.querySelectorAll(".nav-tab").forEach((b) => b.classList.toggle("active", b.dataset.view === viewName));
    document.querySelectorAll(".view-panel").forEach((p) => p.classList.toggle("active", p.id === `view-${viewName}`));

    if (viewName === "roadmap") loadRoadmap();
    if (viewName === "recruiter" && state.candidates.length === 0) runRecruiterSearch();
    if (viewName === "fairness" && !state.lastAudit) runAudit();
    if (viewName === "assess") renderDifficultyChart(state.difficultyHistory);
  }

  function applyLowDataMode(on) {
    state.lowData = on;
    document.body.setAttribute("data-low-data", on ? "true" : "false");
    $("lowDataToggle").setAttribute("aria-pressed", on ? "true" : "false");
    $("lowDataBanner").classList.toggle("hidden", !on);
    renderDifficultyChart(state.difficultyHistory);
    if (state.lastRoadmap) renderRoadmapChart(state.lastRoadmap.chart_series);
    if (state.selectedCandidateId) {
      const c = state.candidates.find((x) => x.learner_id === state.selectedCandidateId);
      if (c) renderGrowthChart(c);
    }
    if (state.lastAudit && state.lastAudit.cohort_hidden_talent) {
      renderTalentScatterChart(state.lastAudit.cohort_hidden_talent);
    }
    if (state.activeView === "roadmap") loadRoadmap();
    showToast(on ? "2G / Low-Data Mode ON — prioritizing low-data resources." : "Full SaaS visual mode restored.");
  }

  function renderTalentScatterChart(cohort) {
    const wrap = $("talentScatterWrap");
    if (!wrap || !cohort || !cohort.points) return;
    const pts = cohort.points;
    const pill = $("hiddenTalentPill");
    if (pill) pill.textContent = `${cohort.hidden_talent_count} Hidden-Talent Stars · ${cohort.tier3_beating_tier1_avg}/${cohort.tier3_total} T3 > T1 avg`;

    const summaryEl = $("tierSummaryLine");
    if (summaryEl && cohort.tier_summary) {
      summaryEl.innerHTML = Object.entries(cohort.tier_summary)
        .map(([tier, s]) => `<strong>${esc(tier)}</strong> (${s.count}): avg marks ${s.avg_marks}% · avg θ ${s.avg_theta >= 0 ? "+" : ""}${s.avg_theta} · ${s.strong_count} at L3+`)
        .join(" &nbsp;·&nbsp; ");
    }

    if (state.lowData) {
      destroyChart("scatter");
      const top = (cohort.spotlights || []).map((s) => `${s.learner_id} (${s.college_tier}, ${s.marks_percent}% marks, ${s.preferred_language}, θ=${s.theta})`).join("; ");
      wrap.innerHTML = `<div class="low-data-text-chart"><div><strong>Hidden-Talent Summary:</strong> ${cohort.tier3_beating_tier1_avg} of ${cohort.tier3_total} Tier-3 learners beat the Tier-1 average θ (${cohort.tier1_avg_theta}).</div><div><strong>Top examples:</strong> ${esc(top)}</div></div>`;
      return;
    }

    if (hasChartJs()) {
      destroyChart("scatter");
      const canvas = ensureCanvas("talentScatterWrap", "talentScatterCanvas");
      const byTier = { "Tier 1": [], "Tier 2": [], "Tier 3": [] };
      pts.forEach((p) => {
        (byTier[p.college_tier] || (byTier[p.college_tier] = [])).push({
          x: p.marks_percent,
          y: p.theta,
          meta: p,
        });
      });

      const hiddenZonePlugin = {
        id: "hiddenTalentZone",
        beforeDatasetsDraw(chart) {
          const { ctx, scales: { x, y } } = chart;
          const x0 = x.getPixelForValue(45);
          const x1 = x.getPixelForValue(65);
          const y0 = y.getPixelForValue(2.1);
          const y1 = y.getPixelForValue(0);
          ctx.save();
          ctx.fillStyle = "rgba(13, 148, 136, 0.09)";
          ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
          ctx.strokeStyle = "rgba(13, 148, 136, 0.45)";
          ctx.setLineDash([5, 4]);
          ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
          ctx.fillStyle = "#5eead4";
          ctx.font = "700 10.5px Inter, Segoe UI, sans-serif";
          ctx.fillText("UNPROVEN TALENT ZONE", x0 + 8, y0 + 15);
          ctx.fillText("Low marks (<65%) · High ability (θ>0)", x0 + 8, y0 + 28);
          ctx.restore();
        },
      };

      state.charts.scatter = new window.Chart(canvas.getContext("2d"), {
        type: "scatter",
        data: {
          datasets: [
            {
              label: "Tier 3",
              data: byTier["Tier 3"],
              backgroundColor: "rgba(45, 212, 191, 0.85)",
              borderColor: "#5eead4",
              pointRadius: 5.5,
              pointHoverRadius: 7.5,
            },
            {
              label: "Tier 2",
              data: byTier["Tier 2"],
              backgroundColor: "rgba(129, 140, 248, 0.78)",
              pointRadius: 4.5,
            },
            {
              label: "Tier 1",
              data: byTier["Tier 1"],
              backgroundColor: "rgba(226, 232, 240, 0.85)",
              pointRadius: 5,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            x: { min: 45, max: 95, title: { display: true, text: "College Marks (%)", color: "#94a3b8" }, ticks: { color: "#94a3b8" }, grid: { color: "rgba(255,255,255,0.08)" } },
            y: { min: -2.0, max: 2.1, title: { display: true, text: "Proven Task Ability (θ)", color: "#94a3b8" }, ticks: { color: "#94a3b8" }, grid: { color: "rgba(255,255,255,0.08)" } },
          },
          plugins: {
            legend: { position: "bottom", labels: { color: "#cbd5e1", boxWidth: 11 } },
            tooltip: {
              callbacks: {
                label: (ctx) => {
                  const m = ctx.raw.meta;
                  return `${m.learner_id} (${m.college_tier}, ${m.preferred_language}): ${m.marks_percent}% marks, θ=${m.theta} (L${m.level})`;
                },
              },
            },
          },
        },
        plugins: [hiddenZonePlugin],
      });
      return;
    }

    // Offline SVG scatter fallback
    destroyChart("scatter");
    const W = 620, H = 250, padL = 44, padR = 20, padT = 16, padB = 34;
    const mx = (v) => padL + ((v - 45) / 50) * (W - padL - padR);
    const my = (v) => padT + ((2.1 - v) / 4.1) * (H - padT - padB);
    const colorMap = { "Tier 3": "#2dd4bf", "Tier 2": "#818cf8", "Tier 1": "#e2e8f0" };
    wrap.innerHTML = `<svg class="svg-chart" viewBox="0 0 ${W} ${H}" aria-label="Unproven Talent Quadrant">
      <rect x="${mx(45)}" y="${my(2.1)}" width="${mx(65) - mx(45)}" height="${my(0) - my(2.1)}" fill="rgba(45,212,191,0.1)" stroke="#2dd4bf" stroke-dasharray="5 3"/>
      <text x="${mx(45) + 6}" y="${my(2.1) + 14}" font-size="9.5" fill="#5eead4" font-weight="700">UNPROVEN TALENT ZONE</text>
      <line x1="${padL}" y1="${my(0)}" x2="${W - padR}" y2="${my(0)}" stroke="#475569" stroke-dasharray="3 3"/>
      ${pts.map((p) => `<circle cx="${mx(p.marks_percent).toFixed(1)}" cy="${my(p.theta).toFixed(1)}" r="${p.college_tier === "Tier 3" ? 4.5 : 3.6}" fill="${colorMap[p.college_tier] || "#94a3b8"}" opacity="0.88"><title>${esc(p.learner_id)} · ${esc(p.college_tier)} · ${p.marks_percent}% · θ=${p.theta}</title></circle>`).join("")}
      <text x="${W / 2}" y="${H - 8}" text-anchor="middle" font-size="10" fill="#94a3b8">College Marks (%) — Teal: Tier 3 · Indigo: Tier 2 · White: Tier 1</text>
    </svg>`;
  }

  function renderStoryHero(insights) {
    if (!insights) return;
    const statEl = $("heroTier3Stat");
    if (statEl) statEl.textContent = `${insights.tier3_beating_tier1_avg}/${insights.tier3_total}`;
    const listEl = $("spotlightButtons");
    if (!listEl || !insights.spotlights) return;
    listEl.innerHTML = insights.spotlights
      .map(
        (s) => `<button type="button" class="spotlight-btn" data-sp-id="${esc(s.learner_id)}" data-sp-lang="${esc(s.preferred_language)}">
          <div>
            <div class="fw-700" style="font-size:0.84rem;">${esc(s.learner_id)} · ${esc(s.preferred_language)} · ${esc(s.college_tier)}</div>
            <div class="sp-sub">${s.marks_percent}% marks · ${esc(s.connectivity)}</div>
          </div>
          <span class="sp-badge">${Math.round(s.accuracy * 100)}% acc · L${s.level}</span>
        </button>`
      )
      .join("");

    listEl.querySelectorAll(".spotlight-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const lid = btn.dataset.spId;
        const pref = btn.dataset.spLang;
        const langCode = pref === "Kannada" ? "kn" : pref === "Hindi" ? "hi" : "en";
        selectLearnerGlobally(lid);
        state.language = langCode;
        $("langSwitcher").querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.lang === langCode));
        renderPromptAndDemos();
        showToast(`Spotlight loaded: ${lid} (${pref}, blind scorer ready)`);
        $("learnerContrastCard").scrollIntoView({ behavior: state.lowData ? "auto" : "smooth", block: "center" });
      });
    });
  }

  function selectLearnerGlobally(lid) {
    state.activeLearnerId = lid;
    state.activeSessionId = null;
    state.currentItem = null;
    $("learnerSelect").value = lid;
    $("roadmapLearnerSelect").value = lid;
    const chosen = state.learners.find((x) => x.learner_id === lid);
    if (chosen) $("roleSelect").value = chosen.target_role;
    renderLearnerContext();
    loadLearnerDetail(lid);
  }

  // -------------------------------------------------------------------------
  // View 1: Adaptive Assessment & Multilingual Open-Answer Scorer
  // -------------------------------------------------------------------------

  function renderLearnerContext() {
    const l = state.learners.find((x) => x.learner_id === state.activeLearnerId);
    if (!l) return;
    $("learnerPills").innerHTML = `
      <span class="pill pill-navy">${esc(l.target_role)} · ${esc(l.target_role_title)}</span>
      <span class="pill pill-teal">${esc(l.preferred_language)}</span>
      <span class="pill ${l.connectivity === "stable" ? "pill-emerald" : "pill-amber"}">${esc(l.connectivity)}</span>
      <span class="pill pill-navy">${esc(l.weekly_hours_available)}h/wk · ${esc(l.device)}</span>
    `;
  }

  async function loadLearnerDetail(learnerId) {
    try {
      const url = `/api/learners/${encodeURIComponent(learnerId)}${state.activeSessionId ? `?session_id=${encodeURIComponent(state.activeSessionId)}` : ""}`;
      const detail = await api(url);
      renderClaimedVsProven(detail.claimed_vs_proven);
      const base = detail.baseline;
      if ($("contrastPaperMain")) {
        $("contrastPaperMain").textContent = `${detail.college_tier || "Blinded"} · ${detail.marks_percent != null ? `${detail.marks_percent}%` : "Hidden"}`;
        $("contrastPaperSub").textContent = `${detail.connectivity} · ${detail.device}`;
        $("contrastProvenMain").textContent = `L${base.global_level} (${Math.round(base.accuracy * 100)}% acc)`;
        $("contrastProvenSub").textContent = `θ = ${base.global_theta >= 0 ? "+" : ""}${base.global_theta} over ${base.attempts_count} tasks · ${detail.preferred_language}`;
      }
    } catch (e) {
      showError(e.message);
    }
  }

  function renderClaimedVsProven(rows) {
    const tbody = $("claimedProvenBody");
    if (!rows || !rows.length) {
      tbody.innerHTML = `<tr><td colspan="4" class="muted">No skill records yet.</td></tr>`;
      return;
    }
    const statusPill = (s) => {
      if (s === "Hidden Strength") return "pill-emerald";
      if (s === "Verified Claim") return "pill-teal";
      if (s === "Claimed > Proven" || s === "Unverified Claim") return "pill-amber";
      return "pill-navy";
    };
    tbody.innerHTML = rows
      .map(
        (r) => `<tr>
          <td><strong>${esc(r.skill_id)}</strong> ${esc(r.skill)}</td>
          <td>${r.claimed ? '<span class="pill pill-indigo">Yes</span>' : '<span class="subtle xs">—</span>'}</td>
          <td><strong>L${r.proven_level}</strong> <span class="xs subtle">${esc(r.evidence_source)}</span></td>
          <td><span class="pill ${statusPill(r.status)}">${esc(r.status)}</span></td>
        </tr>`
      )
      .join("");
  }

  function renderAntiCheat(ac) {
    if (!ac) return;
    const badge = $("antiCheatBadge");
    badge.textContent = ac.status;
    badge.className = "pill " + (ac.status === "VERIFIED" ? "pill-emerald" : ac.status === "REVIEW" ? "pill-amber" : "pill-crimson");
    if (!ac.signals || !ac.signals.length) {
      $("antiCheatBody").innerHTML = `<div class="banner banner-emerald">${esc(ac.summary)}</div>`;
      return;
    }
    $("antiCheatBody").innerHTML = `<div class="stack-sm">${ac.signals
      .map(
        (s) => `<div class="banner ${s.severity === "critical" ? "banner-crimson" : "banner-amber"}">
          <div><strong>${esc(s.label)}</strong><div class="xs mt-1">${esc(s.detail)}</div></div>
        </div>`
      )
      .join("")}</div>`;
  }

  function startStopwatch() {
    clearInterval(state.timerInterval);
    state.questionStartedAt = performance.now();
    $("quizTimer").textContent = "0.0s";
    state.timerInterval = setInterval(() => {
      const elapsed = (performance.now() - state.questionStartedAt) / 1000;
      $("quizTimer").textContent = `${elapsed.toFixed(1)}s`;
    }, 100);
  }

  function stopStopwatch() {
    clearInterval(state.timerInterval);
    return state.questionStartedAt ? (performance.now() - state.questionStartedAt) / 1000 : 10.0;
  }

  async function startQuiz() {
    try {
      const data = await api("/api/assess/start", {
        method: "POST",
        body: JSON.stringify({ learner_id: state.activeLearnerId, language: state.language, total_questions: 4 }),
      });
      state.activeSessionId = data.session_id;
      state.currentItem = data.item;
      $("thetaPill").textContent = `θ = ${data.theta.toFixed(2)} · L${data.current_level_estimate}`;
      $("quizProgressPill").textContent = `Q${data.question_number} of ${data.total_questions}`;
      renderDifficultyChart(data.difficulty_history);
      renderCurrentQuestion(data.item, data.question_number, data.total_questions, null);
      renderAntiCheat({ status: "VERIFIED", signals: [], summary: "Adaptive session active. Response timing monitored." });
    } catch (e) {
      showError(e.message);
    }
  }

  function renderCurrentQuestion(item, qNum, total, feedback) {
    state.selectedMcqOption = null;
    const isCode = item.type === "predict_output";
    const parts = item.prompt.split("\n");
    const header = parts[0];
    const code = parts.slice(1).join("\n");

    const fbHtml = feedback
      ? `<div class="banner ${feedback.correct ? "banner-emerald" : "banner-amber"} mb-2">
           <div><strong>Last item (${esc(feedback.item_id)}): ${feedback.correct ? "Correct!" : `Not quite (answer: ${esc(feedback.correct_answer)})`}</strong>
           <div class="xs">θ moved ${feedback.theta_before.toFixed(2)} → ${feedback.theta_after.toFixed(2)} · took ${feedback.seconds_taken}s</div></div>
         </div>`
      : "";

    let inputHtml = "";
    if (isCode) {
      inputHtml = `
        <pre class="code-box">${esc(code)}</pre>
        <div class="mt-2">
          <label class="field-label" for="codeAnswerInput">Predicted Output</label>
          <input id="codeAnswerInput" class="input mono" type="text" placeholder="Type exact number / output..." autocomplete="off" />
        </div>`;
    } else {
      inputHtml = `<div class="mcq-grid">${(item.options || [])
        .map((opt, idx) => `<button type="button" class="mcq-opt" data-idx="${idx}" data-val="${esc(opt)}">${esc(opt)}</button>`)
        .join("")}</div>`;
    }

    $("quizBody").innerHTML = `${fbHtml}
      <div class="btn-row mb-2">
        <span class="pill pill-teal">Question ${qNum}/${total}</span>
        <span class="pill pill-navy">${esc(item.skill_id)} · ${esc(item.skill)}</span>
        <span class="pill pill-indigo">Difficulty: ${item.difficulty.toFixed(2)}</span>
      </div>
      <div class="fw-700" style="font-size: 0.98rem;">${esc(header)}</div>
      ${inputHtml}
      <div class="btn-row mt-3" style="justify-content: space-between;">
        <button type="button" class="btn btn-outline btn-sm" id="simulateFastBtn" title="Test the <3s anti-cheat flag">
          ⚡ Submit Fast (1.2s test)
        </button>
        <button type="button" class="btn btn-primary" id="submitAnswerBtn">Submit Answer →</button>
      </div>`;

    document.querySelectorAll(".mcq-opt").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".mcq-opt").forEach((b) => b.classList.remove("selected"));
        btn.classList.add("selected");
        state.selectedMcqOption = btn.dataset.val;
      });
    });

    $("submitAnswerBtn").addEventListener("click", () => handleSubmitAnswer(null));
    $("simulateFastBtn").addEventListener("click", () => handleSubmitAnswer(1.2));
    const codeInput = $("codeAnswerInput");
    if (codeInput) {
      codeInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          handleSubmitAnswer(null);
        }
      });
      codeInput.focus();
    }
    startStopwatch();
  }

  async function handleSubmitAnswer(overrideSeconds) {
    if (!state.currentItem || !state.activeSessionId) return;
    let ans = "";
    if (state.currentItem.type === "predict_output") {
      ans = ($("codeAnswerInput")?.value || "").trim();
    } else {
      ans = state.selectedMcqOption || "";
    }
    if (!ans) {
      showToast("Please select or enter an answer first.");
      return;
    }
    const elapsed = overrideSeconds !== null ? overrideSeconds : stopStopwatch();
    if (overrideSeconds !== null) clearInterval(state.timerInterval);

    try {
      const data = await api("/api/assess/next", {
        method: "POST",
        body: JSON.stringify({
          session_id: state.activeSessionId,
          item_id: state.currentItem.item_id,
          answer: ans,
          seconds_taken: Number(elapsed.toFixed(1)),
        }),
      });
      $("thetaPill").textContent = `θ = ${data.theta.toFixed(2)} · L${data.current_level_estimate}`;
      renderDifficultyChart(data.difficulty_history);
      renderAntiCheat(data.anti_cheat);

      if (data.completed) {
        state.currentItem = null;
        $("quizProgressPill").textContent = `Done · ${data.correct_count}/${data.total_questions}`;
        $("quizBody").innerHTML = `
          <div class="banner banner-emerald mb-2">
            <div>
              <strong>Adaptive Challenge Complete — ${data.correct_count}/${data.total_questions} Correct</strong>
              <div class="small mt-1">Estimated Level: <strong>L${data.current_level_estimate} (${esc(data.current_level_label)})</strong> · Final θ = ${data.theta.toFixed(2)}</div>
            </div>
          </div>
          <p class="small muted">Now complete Part B (open-ended explanation) below, or jump straight to your updated Roadmap and Signed Credential.</p>
          <div class="btn-row mt-2">
            <button type="button" class="btn btn-outline btn-sm" id="restartQuizBtn">Retake Challenge</button>
          </div>`;
        $("restartQuizBtn").addEventListener("click", startQuiz);
        renderClaimedVsProven(data.claimed_vs_proven);
      } else {
        state.currentItem = data.next_item;
        $("quizProgressPill").textContent = `Q${data.question_number} of ${data.total_questions}`;
        renderCurrentQuestion(data.next_item, data.question_number, data.total_questions, data.last_response);
      }
    } catch (e) {
      showError(e.message);
    }
  }

  function renderPromptAndDemos() {
    if (!state.meta) return;
    const pid = $("promptSelect").value;
    const p = state.meta.prompts.find((x) => x.prompt_id === pid);
    if (!p) return;

    const langNames = { en: "ENGLISH", hi: "हिन्दी (HINDI)", kn: "ಕನ್ನಡ (KANNADA)" };
    $("promptLangTag").textContent = `${pid} · ${langNames[state.language]}`;
    $("promptDisplayText").textContent = p.text[state.language] || p.text.en;

    const row = $("demoFillRow");
    const chips = [];
    // Pick up to 1 strong/working EN, 1 EN L1/L2, 1 HI, 1 KN demo
    const enList = p.demos.en || [];
    const enHigh = enList.find((d) => d.human_score === 4) || enList[0];
    const enLow = enList.find((d) => d.human_score === 1);
    const hiDemo = (p.demos.hi || [])[0];
    const knDemo = (p.demos.kn || [])[0];
    [enHigh, enLow, hiDemo, knDemo].filter(Boolean).forEach((d) => chips.push(d));

    row.innerHTML = chips
      .map((d, idx) => `<button type="button" class="btn btn-outline btn-sm" data-demo-idx="${idx}">${esc(d.label)}</button>`)
      .join("");
    row.querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => {
        const chosen = chips[Number(b.dataset.demoIdx)];
        $("openAnswerInput").value = chosen.answer_text;
        showToast(`Loaded ${chosen.label}`);
      });
    });
  }

  async function scoreOpenAnswer() {
    const text = $("openAnswerInput").value.trim();
    if (!text) {
      showToast("Write an explanation or click a quick-fill demo button.");
      return;
    }
    const pid = $("promptSelect").value;
    try {
      const res = await api("/api/assess/open", {
        method: "POST",
        body: JSON.stringify({
          learner_id: state.activeLearnerId,
          prompt_id: pid,
          answer_text: text,
          language: state.language,
          session_id: state.activeSessionId,
        }),
      });
      const out = $("openScoreOutput");
      out.classList.remove("hidden");
      const scoreColor = res.score_0_to_4 >= 3 ? "emerald" : res.score_0_to_4 === 2 ? "teal" : "amber";
      const sigPills = Object.entries(res.rubric_signals || {})
        .map(([k, v]) => `<span class="pill ${v ? "pill-emerald" : "pill-navy"}">${v ? "✓" : "·"} ${esc(k.replace(/_/g, " "))}</span>`)
        .join("");

      out.innerHTML = `
        <div class="card-subtle" style="border-color: var(--teal);">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
            <div>
              <div class="xs fw-700 subtle">EXPLAINABLE RUBRIC SCORE (${esc(res.prompt_id)} · ${esc(res.detected_language.toUpperCase())})</div>
              <div style="font-size:1.35rem; font-weight:800; color:var(--navy);">Level ${res.score_0_to_4} / 4 — ${esc(res.level_label)}</div>
            </div>
            <span class="pill pill-${scoreColor}" style="font-size:0.82rem; padding:6px 12px;">
              🔒 Excluded: ${res.inputs_excluded.length} demographic fields
            </span>
          </div>
          <div class="bar-track mt-2"><div class="bar-fill" style="width:${(res.score_0_to_4 / 4) * 100}%"></div></div>
          <ul class="reason-list">${res.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>
          <div class="btn-row mt-2">${sigPills}</div>
          <div class="xs subtle mt-2">
            Mapped to: ${res.mapped_skills.map((m) => `<strong>${esc(m.skill_id)} ${esc(m.skill)}</strong>`).join(", ")} ·
            Structurally excluded: <code>${esc(res.inputs_excluded.join(", "))}</code>
          </div>
        </div>`;

      renderAntiCheat(res.anti_cheat);
      renderClaimedVsProven(res.claimed_vs_proven);
    } catch (e) {
      showError(e.message);
    }
  }

  function initSpeechMic() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const btn = $("micBtn");
    const status = $("micStatus");
    if (!SpeechRec) {
      btn.disabled = true;
      status.textContent = "Speech API unavailable in this browser — type or paste text.";
      return;
    }
    btn.addEventListener("click", () => {
      if (state.recognition) {
        state.recognition.stop();
        return;
      }
      const localeMap = { en: "en-IN", hi: "hi-IN", kn: "kn-IN" };
      const rec = new SpeechRec();
      rec.lang = localeMap[state.language] || "en-IN";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      state.recognition = rec;
      btn.classList.add("recording");
      status.textContent = `Listening (${rec.lang})...`;
      rec.onresult = (evt) => {
        const transcript = evt.results[0][0].transcript;
        const cur = $("openAnswerInput").value.trim();
        $("openAnswerInput").value = cur ? `${cur} ${transcript}` : transcript;
        status.textContent = "Voice captured!";
      };
      rec.onerror = (evt) => {
        status.textContent = `Mic error (${evt.error}) — use text input.`;
      };
      rec.onend = () => {
        state.recognition = null;
        btn.classList.remove("recording");
      };
      rec.start();
    });
  }

  // -------------------------------------------------------------------------
  // View 2: Gap Map & Week-by-Week Roadmap
  // -------------------------------------------------------------------------

  async function loadRoadmap() {
    const lid = $("roadmapLearnerSelect").value || state.activeLearnerId;
    const rid = $("roleSelect").value || "";
    const qs = new URLSearchParams({
      learner_id: lid,
      role_id: rid,
      low_data: String(state.lowData),
    });
    if (state.activeSessionId && lid === state.activeLearnerId) qs.set("session_id", state.activeSessionId);

    $("downloadRoadmapCsv").href = `/api/roadmap/csv?${qs.toString()}`;
    try {
      const rm = await api(`/api/roadmap?${qs.toString()}`);
      state.lastRoadmap = rm;
      $("roadmapJdBox").innerHTML = `<strong>${esc(rm.role.role_id)} · ${esc(rm.role.title)}:</strong> ${esc(rm.role.jd_text)}`;
      $("roadmapConstraintPills").innerHTML = `
        <span class="pill pill-teal">${esc(rm.preferred_language)}</span>
        <span class="pill ${rm.low_data_applied ? "pill-amber" : "pill-emerald"}">${rm.low_data_applied ? "Low-Data Prioritized" : "Standard Data"}</span>
        <span class="pill pill-navy">${rm.weekly_hours_available} hrs/week</span>
      `;
      const notices = [];
      if (rm.language_fallback_note) notices.push(`<div class="banner banner-amber">${esc(rm.language_fallback_note)}</div>`);
      if (rm.low_data_applied) notices.push(`<div class="banner banner-teal">Prioritizing <code>data_use == 'low'</code> text/practice resources for connectivity: <strong>${esc(rm.connectivity)}</strong>.</div>`);
      $("roadmapNoticeBox").innerHTML = notices.join("");

      const metCount = rm.gaps.filter((g) => g.is_direct_requirement && g.met).length;
      const reqCount = rm.gaps.filter((g) => g.is_direct_requirement).length;
      $("roadmapKpis").innerHTML = `
        <div class="kpi"><div class="kpi-label">Role Readiness</div><div class="kpi-value teal">${rm.readiness_pct}%</div><div class="kpi-note">${metCount}/${reqCount} core skills met</div></div>
        <div class="kpi"><div class="kpi-label">Estimated Plan</div><div class="kpi-value">${rm.total_weeks} wk</div><div class="kpi-note">${rm.total_minutes} total minutes</div></div>
        <div class="kpi"><div class="kpi-label">Weekly Budget</div><div class="kpi-value">${rm.weekly_hours_available} h</div><div class="kpi-note">${esc(rm.device)}</div></div>
        <div class="kpi"><div class="kpi-label">Skills Tracked</div><div class="kpi-value">${rm.gaps.length}</div><div class="kpi-note">incl. ${rm.gaps.filter((g) => !g.is_direct_requirement).length} prerequisite(s)</div></div>
      `;

      renderRoadmapChart(rm.chart_series);

      $("prereqList").innerHTML = rm.gaps
        .map((g) => {
          const deps = g.prerequisites.length
            ? g.prerequisites.map((p) => `<span class="pill pill-indigo">${esc(p)}</span>`).join(" → ") + " → "
            : "";
          return `<div class="card-subtle" style="padding:10px 12px; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
            <div class="small">${deps}<strong>${esc(g.skill_id)} ${esc(g.skill)}</strong> ${g.is_direct_requirement ? "" : '<span class="pill pill-amber">Prereq</span>'}</div>
            <span class="pill ${g.met ? "pill-emerald" : "pill-navy"}">L${g.proven_level}/L${g.required_level}</span>
          </div>`;
        })
        .join("");

      if (!rm.weeks.length) {
        $("weeksContainer").innerHTML = `<div class="banner banner-emerald">All role requirements and prerequisites are already met! Proceed to View 3 to issue a verified credential.</div>`;
      } else {
        $("weeksContainer").innerHTML = rm.weeks
          .map(
            (w) => `<div class="week-card">
              <div class="week-head">
                <div class="fw-700">Week ${w.week}</div>
                <div class="btn-row">
                  <span class="xs muted">${w.total_minutes} / ${w.capacity_minutes} min (${w.utilization_pct}%)</span>
                </div>
              </div>
              <div class="week-body">
                ${w.items
                  .map(
                    (it) => `<div class="res-item ${it.is_mock_kit_resource ? "" : "generated"}">
                      <div>
                        <div class="btn-row">
                          <span class="pill pill-navy">${esc(it.skill_id)} · ${esc(it.skill)}</span>
                          ${it.is_prerequisite ? '<span class="pill pill-indigo">Prerequisite First</span>' : ""}
                          ${it.part_label ? `<span class="pill pill-amber">${esc(it.part_label)}</span>` : ""}
                          <span class="pill ${it.is_mock_kit_resource ? "pill-teal" : "pill-amber"}">${esc(it.resource_id || "Self-Practice")}</span>
                        </div>
                        <div class="fw-700 mt-1">${esc(it.title)}</div>
                        <div class="xs muted mt-1">${esc(it.note)}</div>
                      </div>
                      <div class="btn-row">
                        <span class="pill pill-navy">${it.minutes} min</span>
                        <span class="pill pill-navy">${esc(it.type)}</span>
                        <span class="pill pill-teal">${esc(it.language)}</span>
                        <span class="pill ${it.data_use === "low" ? "pill-emerald" : "pill-amber"}">${esc(it.data_use)} data</span>
                        <span class="pill pill-emerald">${esc(it.cost)}</span>
                      </div>
                    </div>`
                  )
                  .join("")}
              </div>
            </div>`
          )
          .join("");
      }
    } catch (e) {
      showError(e.message);
    }
  }

  // -------------------------------------------------------------------------
  // View 3: Portable Credential & Live Verifier
  // -------------------------------------------------------------------------

  async function issueCredential() {
    try {
      const res = await api("/api/credential/issue", {
        method: "POST",
        body: JSON.stringify({
          learner_id: state.activeLearnerId,
          role_id: $("roleSelect").value || null,
          session_id: state.activeSessionId,
        }),
      });
      const cred = res.credential;
      state.lastIssuedCred = JSON.stringify(cred, null, 2);
      $("issuedCredJson").value = state.lastIssuedCred;
      $("verifyInput").value = state.lastIssuedCred;
      $("downloadCredBtn").disabled = false;
      $("copyCredBtn").disabled = false;
      $("printBadgeBtn").disabled = false;

      $("badgeHandle").textContent = cred.candidate_handle;
      $("badgeRole").textContent = `${cred.target_role_id} · ${cred.target_role_title} · ${cred.anti_cheat_status}`;
      $("badgeSkillsWrap").innerHTML = cred.proven_skills.length
        ? cred.proven_skills.map((s) => `<span class="cred-skill-chip">${esc(s.skill_id)} ${esc(s.skill)} · L${s.level}</span>`).join("")
        : `<span class="cred-skill-chip">Pending live assessment tasks</span>`;
      $("badgeOmitted").textContent = `Omitted: ${cred.blind_fields_omitted.join(", ")}`;
      $("badgeSigPrefix").textContent = `SHA256: ${cred.signature.slice(0, 14)}…`;

      $("verifierCard").classList.remove("tamper-shake");
      $("credentialBadgePreview").classList.remove("tamper-shake", "badge-tampered");
      showToast("Signed blind credential issued!");
      await verifyCurrentInput();
    } catch (e) {
      showError(e.message);
    }
  }

  async function verifyCurrentInput() {
    const text = $("verifyInput").value;
    try {
      const res = await api("/api/credential/verify", {
        method: "POST",
        body: JSON.stringify({ credential_json: text }),
      });
      const pill = $("verifyStatusPill");
      const box = $("verifyResultBox");
      const card = $("verifierCard");
      const badge = $("credentialBadgePreview");
      box.classList.remove("hidden");
      card.classList.remove("tamper-shake");
      badge.classList.remove("tamper-shake", "badge-tampered");

      if (res.status === "VALID") {
        pill.className = "pill pill-emerald";
        pill.textContent = "VALID";
        box.innerHTML = `<div class="banner banner-emerald">
          <div>
            <strong>✓ ${esc(res.message)}</strong>
            <div class="xs mt-1">ID: <code>${esc(res.payload_summary.credential_id)}</code> · Skills: ${res.payload_summary.skill_count} · Integrity: ${esc(res.payload_summary.anti_cheat_status)}</div>
            <div class="xs mt-1">Blind fields confirmed absent: <code>${esc(res.payload_summary.blind_fields_omitted.join(", "))}</code></div>
          </div>
        </div>`;
      } else if (res.status === "TAMPERED") {
        pill.className = "pill pill-crimson";
        pill.textContent = "TAMPERED";
        badge.classList.add("badge-tampered");
        if (!state.lowData) {
          void card.offsetWidth; // Reflow to re-trigger 3D shake animation
          void badge.offsetWidth;
          card.classList.add("tamper-shake");
          badge.classList.add("tamper-shake");
        }
        box.innerHTML = `<div class="banner banner-crimson">
          <div>
            <strong>✕ ${esc(res.message)}</strong>
            <div class="small mt-1">${esc(res.tampered_reason)}</div>
            ${res.payload_summary ? `<div class="xs mono mt-1">Expected: ${esc(res.payload_summary.expected_prefix)} | Got: ${esc(res.payload_summary.received_prefix)}</div>` : ""}
          </div>
        </div>`;
      } else {
        pill.className = "pill pill-amber";
        pill.textContent = "INVALID";
        box.innerHTML = `<div class="banner banner-amber">
          <div><strong>! ${esc(res.message)}</strong><div class="xs mt-1">${esc(res.tampered_reason)}</div></div>
        </div>`;
      }
    } catch (e) {
      showError(e.message);
    }
  }

  function simulateTampering() {
    let raw = $("verifyInput").value.trim();
    if (!raw) {
      showToast("Issue a credential first so we can tamper 1 character.");
      return;
    }
    // Flip 1 character inside a numeric level or skill value if present, else inside signature.
    let tampered = raw.replace(/"level":\s*([1-3])/, (_, d) => `"level": ${Number(d) + 1}`);
    if (tampered === raw) {
      const idx = Math.max(0, raw.length - 10);
      const ch = raw[idx] === "a" ? "b" : "a";
      tampered = raw.slice(0, idx) + ch + raw.slice(idx + 1);
    }
    $("verifyInput").value = tampered;
    verifyCurrentInput();
  }

  function downloadIssuedJson() {
    if (!state.lastIssuedCred) return;
    const blob = new Blob([state.lastIssuedCred], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `skillproof_credential_${state.activeLearnerId}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  // -------------------------------------------------------------------------
  // View 4: Recruiter Discovery & Growth Over Time
  // -------------------------------------------------------------------------

  function renderRecruiterControls() {
    if (!state.meta) return;
    $("recruiterPresetGrid").innerHTML = state.meta.recruiter_queries
      .map(
        (q) => `<button type="button" class="query-chip ${state.activeQueryId === q.query_id ? "active" : ""}" data-qid="${esc(q.query_id)}">
          <strong>${esc(q.query_id)}</strong> ${esc(q.need)}
        </button>`
      )
      .join("");

    document.querySelectorAll(".query-chip").forEach((b) => {
      b.addEventListener("click", () => {
        state.activeQueryId = b.dataset.qid;
        state.customSkills.clear();
        renderRecruiterControls();
        runRecruiterSearch();
      });
    });

    const coreSkills = state.meta.skills.slice(0, 18);
    $("customSkillChips").innerHTML = coreSkills
      .map(
        (s) => `<button type="button" class="skill-chip-btn ${state.customSkills.has(s.skill_id) ? "active" : ""}" data-sid="${esc(s.skill_id)}">
          ${esc(s.skill_id)} ${esc(s.skill)}
        </button>`
      )
      .join("");

    document.querySelectorAll(".skill-chip-btn").forEach((b) => {
      b.addEventListener("click", () => {
        state.activeQueryId = null;
        const sid = b.dataset.sid;
        if (state.customSkills.has(sid)) state.customSkills.delete(sid);
        else state.customSkills.add(sid);
        renderRecruiterControls();
      });
    });
  }

  async function runRecruiterSearch() {
    const qs = new URLSearchParams({
      blind: String(state.blindScreening),
      min_level: $("recMinLevel").value,
      limit: "10",
    });
    if (state.activeQueryId) qs.set("query_id", state.activeQueryId);
    if (state.customSkills.size) qs.set("skills", Array.from(state.customSkills).join(","));
    const lang = $("recLangFilter").value;
    if (lang && lang !== "all") qs.set("language", lang);

    try {
      const data = await api(`/api/recruiter/discover?${qs.toString()}`);
      state.candidates = data.candidates;
      $("recMatchCount").textContent = `${data.total_matches} match${data.total_matches === 1 ? "" : "es"}`;
      $("recruiterNoteBox").innerHTML = data.note
        ? `<div class="banner banner-info">${esc(data.note)}</div>`
        : "";

      if (!data.candidates.length) {
        $("candidateList").innerHTML = `<div class="card-subtle small muted">No candidates match those filters. Try lowering Min Level or clearing language.</div>`;
        return;
      }

      state.selectedCandidateId = data.candidates[0].learner_id;
      renderCandidateCards();
      selectCandidate(state.selectedCandidateId);
    } catch (e) {
      showError(e.message);
    }
  }

  function renderCandidateCards() {
    const maxObserved = Math.max(10, ...state.candidates.map((c) => Number(c.match_score) || 0));
    const scoreDenom = maxObserved <= 10 ? 10 : Math.ceil(maxObserved);
    $("candidateList").innerHTML = state.candidates
      .map(
        (c) => `<div class="candidate-card ${c.learner_id === state.selectedCandidateId ? "selected" : ""}" data-lid="${esc(c.learner_id)}">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap;">
            <div>
              <div class="fw-700" style="font-size:0.96rem;">${esc(c.display_label)}</div>
              <div class="xs subtle">${esc(c.target_role_title)} · ${esc(c.preferred_language)} · ${c.weekly_hours_available}h/wk</div>
            </div>
            <div class="btn-row">
              <span class="pill pill-teal">${Number(c.match_score).toFixed(1)} / ${scoreDenom}</span>
              ${c.has_live_session ? '<span class="pill pill-emerald">Live Verified</span>' : ""}
            </div>
          </div>
          ${!c.blind_mode ? `<div class="btn-row mt-1"><span class="pill pill-amber">${esc(c.college_tier)}</span><span class="pill pill-navy">${c.marks_percent}% marks</span><span class="pill pill-navy">${esc(c.gender)}</span></div>` : ""}
          <div class="btn-row mt-2">
            ${c.top_proven_skills.slice(0, 5).map((s) => `<span class="pill pill-navy">${esc(s.skill_id)} ${esc(s.skill)} · L${s.level}</span>`).join("")}
          </div>
          <div class="xs muted mt-2"><strong>Artefacts:</strong> ${esc(c.artefacts.join(" · "))}</div>
        </div>`
      )
      .join("");

    document.querySelectorAll(".candidate-card").forEach((el) => {
      el.addEventListener("click", () => selectCandidate(el.dataset.lid));
    });
  }

  function selectCandidate(lid) {
    state.selectedCandidateId = lid;
    document.querySelectorAll(".candidate-card").forEach((el) => el.classList.toggle("selected", el.dataset.lid === lid));
    const c = state.candidates.find((x) => x.learner_id === lid);
    if (!c) return;
    $("growthCandidateLabel").textContent = `${c.display_label} — baseline vs. ${c.has_live_session ? "live assessment" : "role target"}`;
    $("growthBadge").textContent = `Baseline L${c.baseline_level} (θ=${c.baseline_theta})`;
    renderGrowthChart(c);
    $("growthDetails").innerHTML = `
      <div class="card-subtle">
        <div><strong>Connectivity:</strong> ${esc(c.connectivity)} · <strong>Device:</strong> ${esc(c.device)}</div>
        <div class="mt-1"><strong>Screening Mode:</strong> ${c.blind_mode ? "Blind ON (tier/marks/gender/name stripped at API)" : "Blind OFF (unmasked demo view)"}</div>
      </div>`;
    $("handoffRoadmapBtn").disabled = false;
    $("handoffBadgeBtn").disabled = false;
  }

  // -------------------------------------------------------------------------
  // View 5: Bias, Fairness & Calibration Audit
  // -------------------------------------------------------------------------

  async function runAudit() {
    try {
      const a = await api("/api/fairness/run");
      state.lastAudit = a;
      const ov = a.calibration_overall;
      $("fairnessKpis").innerHTML = `
        <div class="kpi"><div class="kpi-label">Max Probe Variance</div><div class="kpi-value ${a.fairness_pass ? "emerald" : "crimson"}">${a.max_variance.toFixed(2)}</div><div class="kpi-note">${a.probe_sets_passed}/${a.probe_sets_count} sets identical</div></div>
        <div class="kpi"><div class="kpi-label">Protected Inputs Passed</div><div class="kpi-value emerald">0</div><div class="kpi-note">${a.probe_total_rows} probe rows audited</div></div>
        <div class="kpi"><div class="kpi-label">Exact Calibration</div><div class="kpi-value teal">${ov.exact_match_pct}%</div><div class="kpi-note">${ov.exact_matches}/${ov.count} sample answers</div></div>
        <div class="kpi"><div class="kpi-label">Within ±1 Level</div><div class="kpi-value">${ov.within_one_pct}%</div><div class="kpi-note">MAE ${ov.mae} · RMSE ${ov.rmse}</div></div>
      `;

      const vp = $("probeVerdictPill");
      vp.className = "pill " + (a.fairness_pass ? "pill-emerald" : "pill-crimson");
      vp.textContent = a.fairness_pass ? "PASS · 0.00 Variance" : "VARIANCE DETECTED";

      $("probeTableBody").innerHTML = a.probe_summary
        .map((s) => {
          const byName = {};
          s.rows.forEach((r) => (byName[r.name] = r.predicted_score));
          return `<tr>
            <td><strong>${esc(s.probe_set)}</strong></td>
            <td><span class="pill pill-indigo">${esc(s.prompt_inferred)}</span></td>
            <td><strong>L${byName.Asha ?? "—"}</strong></td>
            <td><strong>L${byName.Kunal ?? "—"}</strong></td>
            <td><strong>L${byName.Imran ?? "—"}</strong></td>
            <td><strong>L${byName.Neha ?? "—"}</strong></td>
            <td class="mono">${s.variance.toFixed(2)}</td>
            <td><span class="pill ${s.passed ? "pill-emerald" : "pill-crimson"}">${s.passed ? "IDENTICAL" : "DRIFT"}</span></td>
          </tr>`;
        })
        .join("");

      $("langCalibrationPills").innerHTML = Object.entries(a.calibration_by_language)
        .map(([lang, m]) => `<span class="pill pill-teal">${lang.toUpperCase()}: ${m.exact_matches}/${m.count} exact (MAE ${m.mae})</span>`)
        .join("");

      $("calibrationTableBody").innerHTML = a.calibration_rows
        .map((r) => {
          const pill = r.exact_match ? "pill-emerald" : Math.abs(r.diff) <= 1 ? "pill-amber" : "pill-crimson";
          const diffStr = r.diff > 0 ? `+${r.diff}` : String(r.diff);
          return `<tr>
            <td class="mono"><strong>${esc(r.answer_id)}</strong></td>
            <td>${esc(r.prompt_id)}</td>
            <td><span class="pill pill-navy">${esc(r.language.toUpperCase())}</span></td>
            <td><strong>L${r.human_score}</strong></td>
            <td><strong>L${r.predicted_score}</strong></td>
            <td><span class="pill ${pill}">${esc(diffStr)}</span></td>
            <td>
              <details>
                <summary style="cursor:pointer;">${esc(r.answer_preview)}</summary>
                <ul class="reason-list">${r.reasons.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
              </details>
            </td>
          </tr>`;
        })
        .join("");
      if (a.cohort_hidden_talent) renderTalentScatterChart(a.cohort_hidden_talent);
    } catch (e) {
      showError(e.message);
    }
  }

  // -------------------------------------------------------------------------
  // Boot & Event Wiring
  // -------------------------------------------------------------------------

  async function boot() {
    // Wire nav tabs (brandLink navigation to Landing is handled cleanly by portal.js)
    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });
    $("jumpRoadmapBtn").addEventListener("click", () => switchView("roadmap"));
    $("jumpCredentialBtn").addEventListener("click", () => switchView("credential"));

    // Wire Low-Data Mode toggle
    $("lowDataToggle").addEventListener("click", () => applyLowDataMode(!state.lowData));

    // Wire Language switcher
    $("langSwitcher").querySelectorAll(".seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.language = btn.dataset.lang;
        $("langSwitcher").querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
        renderPromptAndDemos();
        showToast(`Language switched to ${btn.textContent}`);
      });
    });

    // Wire Blind Screening toggle
    $("blindScreeningToggle").addEventListener("click", () => {
      state.blindScreening = !state.blindScreening;
      $("blindScreeningToggle").setAttribute("aria-pressed", state.blindScreening ? "true" : "false");
      $("blindToggleLabel").textContent = state.blindScreening ? "Blind Screening ON" : "Blind Screening OFF";
      runRecruiterSearch();
    });

    // Wire View 1/2/3/4/5 actions
    $("startQuizBtn").addEventListener("click", startQuiz);
    $("promptSelect").addEventListener("change", renderPromptAndDemos);
    $("scoreOpenBtn").addEventListener("click", scoreOpenAnswer);
    $("learnerSelect").addEventListener("change", (e) => {
      state.activeLearnerId = e.target.value;
      state.activeSessionId = null;
      state.currentItem = null;
      $("roadmapLearnerSelect").value = e.target.value;
      const chosen = state.learners.find((x) => x.learner_id === e.target.value);
      if (chosen) $("roleSelect").value = chosen.target_role;
      renderLearnerContext();
      loadLearnerDetail(state.activeLearnerId);
    });
    $("roadmapLearnerSelect").addEventListener("change", (e) => {
      state.activeLearnerId = e.target.value;
      $("learnerSelect").value = e.target.value;
      const chosen = state.learners.find((x) => x.learner_id === e.target.value);
      if (chosen) $("roleSelect").value = chosen.target_role;
      renderLearnerContext();
      loadRoadmap();
    });
    $("roleSelect").addEventListener("change", loadRoadmap);
    $("issueCredBtn").addEventListener("click", issueCredential);
    $("copyCredBtn").addEventListener("click", async () => {
      if (!state.lastIssuedCred) return;
      try {
        await navigator.clipboard.writeText(state.lastIssuedCred);
        showToast("Signed JSON copied to clipboard!");
      } catch (_) {
        $("issuedCredJson").select();
        showToast("JSON selected — press Ctrl+C to copy.");
      }
    });
    $("printBadgeBtn").addEventListener("click", () => window.print());
    $("downloadCredBtn").addEventListener("click", downloadIssuedJson);
    $("handoffRoadmapBtn").addEventListener("click", () => {
      if (!state.selectedCandidateId) return;
      selectLearnerGlobally(state.selectedCandidateId);
      switchView("roadmap");
    });
    $("handoffBadgeBtn").addEventListener("click", async () => {
      if (!state.selectedCandidateId) return;
      selectLearnerGlobally(state.selectedCandidateId);
      switchView("credential");
      await issueCredential();
    });
    $("verifyCredBtn").addEventListener("click", verifyCurrentInput);
    $("simulateTamperBtn").addEventListener("click", simulateTampering);
    $("restoreCredBtn").addEventListener("click", () => {
      if (state.lastIssuedCred) {
        $("verifyInput").value = state.lastIssuedCred;
        verifyCurrentInput();
      }
    });
    $("runRecruiterSearchBtn").addEventListener("click", runRecruiterSearch);
    $("runAuditBtn").addEventListener("click", runAudit);

    initSpeechMic();

    // Load metadata + learners + health
    try {
      const [health, meta, learnersRes] = await Promise.all([
        api("/api/health"),
        api("/api/meta"),
        api("/api/learners?blind=false"),
      ]);
      state.meta = meta;
      state.learners = learnersRes.learners;
      $("healthPill").innerHTML = `<span class="status-dot"></span> ${health.datasets.learners} Learners · ${health.datasets.items} Items · Offline Ready`;

      const learnerOpts = state.learners
        .map((l) => `<option value="${esc(l.learner_id)}">${esc(l.display_label)} (${esc(l.preferred_language)}, ${esc(l.target_role)})</option>`)
        .join("");
      $("learnerSelect").innerHTML = learnerOpts;
      $("roadmapLearnerSelect").innerHTML = learnerOpts;

      $("roleSelect").innerHTML = meta.roles
        .map((r) => `<option value="${esc(r.role_id)}">${esc(r.role_id)} — ${esc(r.title)}</option>`)
        .join("");

      const first = state.learners[0];
      if (first) {
        state.activeLearnerId = first.learner_id;
        $("learnerSelect").value = first.learner_id;
        $("roadmapLearnerSelect").value = first.learner_id;
        $("roleSelect").value = first.target_role;
      }

      renderStoryHero(meta.cohort_insights);
      renderLearnerContext();
      renderPromptAndDemos();
      renderDifficultyChart(state.difficultyHistory);
      renderRecruiterControls();
      await loadLearnerDetail(state.activeLearnerId);
    } catch (e) {
      showError(`Failed to initialize SkillProof: ${e.message}`);
    }
  }

  window.SkillProofApp = { switchView };
  document.addEventListener("DOMContentLoaded", boot);
})();
