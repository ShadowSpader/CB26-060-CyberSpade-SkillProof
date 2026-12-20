/* SkillProof Complete Student & Employer Portals Controller
 * Shares SQLite backend via /api/auth/*, /api/student/*, /api/employer/*, /api/assess/*.
 */

(function () {
  "use strict";

  const TOKEN_KEY = "skillproof_auth_token";
  const $ = (id) => document.getElementById(id);

  function esc(v) {
    return String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function toast(msg) {
    const el = $("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add("hidden"), 2800);
  }

  const pState = {
    mode: "landing",
    authRole: "student",
    authTab: "login",
    token: localStorage.getItem(TOKEN_KEY) || null,
    user: null,
    stuTab: "profile",
    empTab: "overview",
    empBlind: true,
    stuDash: null,
    stuQuizSessionId: null,
    stuCurrentItem: null,
    stuSelectedOpt: null,
    stuQuizStartAt: null,
    stuLang: "en",
    meta: null,
    empCompareIds: new Set(),
    stuGrowthChart: null,
    cmChart: null,
  };

  async function api(url, opts = {}) {
    const headers = { "Content-Type": "application/json", ...(opts.headers || {}) };
    if (pState.token) headers.Authorization = `Bearer ${pState.token}`;
    const res = await fetch(url, { ...opts, headers });
    let data = null;
    try {
      data = await res.json();
    } catch (_) {}
    if (!res.ok) {
      throw new Error((data && data.detail) || `${res.status} ${res.statusText}`);
    }
    return data;
  }

  function setAuthMsg(msg, kind = "crimson") {
    const el = $("authMsg");
    if (!msg) {
      el.classList.add("hidden");
      return;
    }
    el.className = `banner banner-${kind} mb-2 small`;
    el.textContent = msg;
    el.classList.remove("hidden");
  }

  function statusPillClass(status) {
    if (status === "Selected" || status === "Verified") return "pill-emerald";
    if (status === "Shortlisted" || status === "Interview stage") return "pill-teal";
    if (status === "Under review" || status === "Preliminary Evidence") return "pill-indigo";
    if (status === "Not selected") return "pill-crimson";
    return "pill-amber";
  }

  function setMode(mode) {
    // Gate all platform features behind login first.
    if (mode !== "auth" && !pState.user) {
      toast("Please log in first to unlock SkillProof features.");
      openAuth(pState.authRole || "student", "login");
      return;
    }
    pState.mode = mode;
    document.body.dataset.mode = mode;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute("content", "#F8FAFC");
    document.querySelectorAll(".portal-mode").forEach((el) => {
      el.classList.toggle("hidden", el.id !== `mode-${mode}`);
    });
    const isLab = mode === "lab";
    $("labNavWrap").classList.toggle("hidden", !isLab || !pState.user);
    window.scrollTo({ top: 0, behavior: "auto" });

    if (mode === "student" && pState.user?.role === "student") loadStudentDashboard();
    if (mode === "employer" && pState.user?.role === "employer") loadEmployerOverview();
    if (mode === "landing") loadPublicSummary();
  }

  function updateHeaderAuth() {
    const loggedIn = Boolean(pState.user);
    const role = loggedIn ? pState.user.role : "none";
    document.body.dataset.auth = loggedIn ? "true" : "false";
    document.body.dataset.role = role;
    $("headerNavActions").classList.toggle("hidden", loggedIn);
    $("headerUserBar").classList.toggle("hidden", !loggedIn);
    const aiFab = $("askAiFab");
    const aiDrawer = $("askAiDrawer");
    if (aiFab) aiFab.classList.toggle("hidden", !loggedIn);
    if (!loggedIn && aiDrawer) aiDrawer.classList.add("hidden");
    if (!loggedIn) {
      $("labNavWrap").classList.add("hidden");
    }
    if (loggedIn) {
      const isEmp = role === "employer";
      $("headerUserBadge").textContent = `${isEmp ? "EMPLOYER" : "STUDENT"} · ${pState.user.full_name}`;
      $("navDashboardBtn").textContent = isEmp ? "Employer Portal" : "Student Portal";
      if ($("navUserHomeBtn")) $("navUserHomeBtn").classList.toggle("hidden", isEmp);
      if ($("navUserLabBtn")) $("navUserLabBtn").textContent = isEmp ? "Verify & Fairness" : "5-Module Lab";
    }
  }

  function openAuth(role, tab = "login") {
    pState.authRole = role;
    pState.authTab = tab;
    setAuthMsg("");
    $("authRolePill").textContent = role === "student" ? "STUDENT PORTAL" : "EMPLOYER PORTAL";
    $("authRolePill").className = `pill ${role === "student" ? "pill-teal" : "pill-navy"}`;
    $("authTitle").textContent = role === "student" ? "Student Login & Registration" : "Employer Login & Registration";
    $("authRoleStudentBtn").classList.toggle("active", role === "student");
    $("authRoleEmployerBtn").classList.toggle("active", role === "employer");

    $("authTabLogin").classList.toggle("active", tab === "login");
    $("authTabRegister").classList.toggle("active", tab === "register");
    $("authTabForgot").classList.toggle("active", tab === "forgot");

    $("loginForm").classList.toggle("hidden", tab !== "login");
    $("studentRegForm").classList.toggle("hidden", !(tab === "register" && role === "student"));
    $("employerRegForm").classList.toggle("hidden", !(tab === "register" && role === "employer"));
    $("forgotForm").classList.toggle("hidden", tab !== "forgot");
    $("fpResetFields").classList.add("hidden");

    const demoRow = $("demoAccountRow");
    if (role === "student") {
      demoRow.innerHTML = `
        <button type="button" class="btn btn-outline btn-sm" id="fillStuDemo1">L089 (Kannada, T3)</button>
        <button type="button" class="btn btn-outline btn-sm" id="fillStuDemo2">L019 (Hindi, T3)</button>
      `;
      $("fillStuDemo1").onclick = () => { $("loginEmail").value = "l089@skillproof.demo"; $("loginPassword").value = "Student@123"; };
      $("fillStuDemo2").onclick = () => { $("loginEmail").value = "l019@skillproof.demo"; $("loginPassword").value = "Student@123"; };
    } else {
      demoRow.innerHTML = `
        <button type="button" class="btn btn-outline btn-sm" id="fillEmpDemo1">CyberSpade Tech</button>
        <button type="button" class="btn btn-outline btn-sm" id="fillEmpDemo2">Kaveri Data Labs</button>
      `;
      $("fillEmpDemo1").onclick = () => { $("loginEmail").value = "recruiter@cyberspade.demo"; $("loginPassword").value = "Employer@123"; };
      $("fillEmpDemo2").onclick = () => { $("loginEmail").value = "talent@kaveridata.demo"; $("loginPassword").value = "Employer@123"; };
    }
    setMode("auth");
  }

  function finishLogin(token, user) {
    pState.token = token;
    pState.user = user;
    localStorage.setItem(TOKEN_KEY, token);
    updateHeaderAuth();
    toast(`Welcome, ${user.full_name}!`);
    if (user.role === "employer") setMode("employer");
    else setMode("student");
  }

  async function doLogout() {
    try {
      if (pState.token) await api("/api/auth/logout", { method: "POST" });
    } catch (_) {}
    pState.token = null;
    pState.user = null;
    pState.stuDash = null;
    pState.stuQuizSessionId = null;
    pState.stuCurrentItem = null;
    pState.empCompareIds.clear();
    localStorage.removeItem(TOKEN_KEY);
    updateHeaderAuth();
    toast("Signed out.");
    openAuth("student", "login");
  }

  // -------------------------------------------------------------------------
  // Landing Page
  // -------------------------------------------------------------------------

  async function loadPublicSummary() {
    try {
      const s = await api("/api/public/summary");
      $("lpLearners").textContent = s.total_learners;
      $("lpOpps").textContent = s.active_opportunities;
      $("lpHidden").textContent = `${s.tier3_beating_tier1_avg}/${s.tier3_total}`;
      $("landingSpotlightList").innerHTML = (s.spotlights || [])
        .map(
          (sp) => `<div class="lp-spot-row">
            <div>
              <div class="fw-700 small" style="color:var(--navy);">${esc(sp.learner_id)} · ${esc(sp.preferred_language)} · ${esc(sp.college_tier)}</div>
              <div class="xs subtle">${sp.marks_percent}% marks · ${esc(sp.connectivity)}</div>
            </div>
            <span class="pill pill-teal">${Math.round(sp.accuracy * 100)}% acc</span>
          </div>`
        )
        .join("");
    } catch (_) {}
  }

  // -------------------------------------------------------------------------
  // Student Dashboard (7 Sections)
  // -------------------------------------------------------------------------

  function switchStudentTab(tab) {
    pState.stuTab = tab;
    document.querySelectorAll("[data-stu-tab]").forEach((b) => b.classList.toggle("active", b.dataset.stuTab === tab));
    document.querySelectorAll(".stu-panel").forEach((p) => p.classList.toggle("hidden", p.id !== `stu-tab-${tab}`));
    if (tab === "opps") loadStudentOpportunities();
    if (tab === "growth" && pState.stuDash) renderStudentGrowthChart(pState.stuDash.profile);
  }

  async function loadStudentDashboard() {
    try {
      const data = await api("/api/student/dashboard");
      pState.stuDash = data;
      const p = data.profile;
      $("stuWelcomeTitle").textContent = `Welcome, ${p.full_name || p.learner_id}`;
      $("stuWelcomeSub").textContent = `${p.degree_branch || "Student"} · ${p.college_name || ""} · Target: ${p.target_role_title}`;
      $("stuLearnerIdPill").textContent = `ID: ${p.learner_id}`;

      // Populate Role Dropdown once
      if (pState.meta && !$("spRole").options.length) {
        $("spRole").innerHTML = pState.meta.roles
          .map((r) => `<option value="${esc(r.role_id)}">${esc(r.role_id)} - ${esc(r.title)}</option>`)
          .join("");
      }

      // A. Profile form
      $("spFullName").value = p.full_name || "";
      $("spCollege").value = p.college_name || "";
      $("spBranch").value = p.degree_branch || "";
      $("spYear").value = p.year_of_study || "";
      $("spLang").value = p.preferred_language || "English";
      $("spConn").value = p.connectivity || "stable";
      $("spHours").value = p.weekly_hours_available || 8;
      $("spRole").value = p.target_role || "J01";
      $("spGithub").value = p.github_url || "";
      $("spPortfolio").value = p.portfolio_url || "";
      $("spBio").value = p.bio || "";
      $("spCerts").value = (p.certifications || []).join("\n");
      $("spAchievements").value = (p.achievements || []).join("\n");
      $("spProjects").value = (p.projects || [])
        .map((pr) => [pr.title, pr.description || "", pr.url || ""].join(" | "))
        .join("\n");
      $("spSelfSkills").value = (p.self_reported_skills || []).map((s) => s.skill_id).join(", ");

      // B. My Skills
      const skRows = p.skills_combined || [];
      $("stuSkillsBody").innerHTML = skRows.length
        ? skRows
            .map(
              (s) => `<tr>
                <td><strong>${esc(s.skill_id)}</strong> ${esc(s.skill)}</td>
                <td>${s.self_reported_level != null ? `L${s.self_reported_level}` : '<span class="subtle">-</span>'}</td>
                <td><strong>L${s.verified_level}</strong> <span class="xs muted">${esc(s.verified_label)}</span></td>
                <td><span class="pill pill-navy">${esc(s.evidence_source)}</span></td>
                <td class="xs muted">${esc(s.evidence_submitted || "-")}</td>
                <td><span class="pill ${statusPillClass(s.verification_status)}">${esc(s.verification_status)}</span></td>
              </tr>`
            )
            .join("")
        : `<tr><td colspan="6" class="muted">No skills yet. Add self-reported skills in Profile or take an assessment to verify!</td></tr>`;

      // C. Assessment History + Prompt
      const hist = p.assessment_history || [];
      $("stuHistoryCount").textContent = `${hist.length} record${hist.length === 1 ? "" : "s"}`;
      $("stuHistoryList").innerHTML = hist.length
        ? hist
            .map(
              (h) => `<div class="card-subtle">
                <div style="display:flex;justify-content:space-between;gap:6px;">
                  <strong>${h.kind === "adaptive_quiz" ? "Adaptive Quiz" : `Open Prompt ${esc(h.prompt_id || "")}`}</strong>
                  <span class="pill ${h.level >= 3 ? "pill-emerald" : "pill-teal"}">L${h.level} ${esc(h.level_label)}</span>
                </div>
                <div class="xs muted mt-1">${esc(h.language.toUpperCase())} · Integrity: ${esc(h.anti_cheat_status)} · ${esc(h.created_at.slice(0, 16).replace("T", " "))}</div>
                ${h.reasons?.length ? `<div class="xs mt-1">${esc(h.reasons[0])}</div>` : ""}
              </div>`
            )
            .join("")
        : `<div class="small muted">Complete your first quiz or explanation to start building verified proof.</div>`;
      renderStudentPromptAndDemos();

      // D. Growth + Roadmap + Milestones
      const rm = data.roadmap;
      const doneSet = new Set(data.completed_milestones || []);
      $("stuGrowthKpis").innerHTML = `
        <div class="kpi"><div class="kpi-label">Verified Skills</div><div class="kpi-value teal">${(p.verified_skills || []).length}</div><div class="kpi-note">backed by observed tasks</div></div>
        <div class="kpi"><div class="kpi-label">Role Readiness</div><div class="kpi-value">${rm.readiness_pct}%</div><div class="kpi-note">${esc(rm.role.title)}</div></div>
        <div class="kpi"><div class="kpi-label">Assessments Taken</div><div class="kpi-value">${hist.length}</div><div class="kpi-note">saved persistently</div></div>
        <div class="kpi"><div class="kpi-label">Milestones Done</div><div class="kpi-value emerald">${doneSet.size}</div><div class="kpi-note">roadmap checkoffs</div></div>
      `;
      $("stuMilestonePill").textContent = `${doneSet.size} completed`;
      $("stuGapList").innerHTML = (rm.gaps || [])
        .map(
          (g) => `<div class="card-subtle" style="padding:9px 11px;display:flex;justify-content:space-between;align-items:center;">
            <span class="small"><strong>${esc(g.skill_id)}</strong> ${esc(g.skill)}</span>
            <span class="pill ${g.met ? "pill-emerald" : "pill-amber"}">L${g.proven_level}/L${g.required_level}</span>
          </div>`
        )
        .join("");
      $("stuRoadmapWeeks").innerHTML = (rm.weeks || []).length
        ? rm.weeks
            .map(
              (w) => `<div class="week-card">
                <div class="week-head"><strong>Week ${w.week}</strong><span class="xs muted">${w.total_minutes}/${w.capacity_minutes} min</span></div>
                <div class="week-body">
                  ${w.items
                    .map((it) => {
                      const key = `W${w.week}:${it.skill_id}:${it.resource_id || "GEN"}`;
                      const checked = doneSet.has(key);
                      return `<label class="milestone-row ${checked ? "done" : ""}" style="cursor:pointer;">
                        <input type="checkbox" class="ms-check" data-ms-key="${esc(key)}" ${checked ? "checked" : ""} />
                        <div class="small">
                          <strong>${esc(it.skill_id)} ${esc(it.skill)}</strong> - ${esc(it.title)}
                          <div class="xs muted">${it.minutes} min · ${esc(it.language)} · ${esc(it.data_use)} data · free</div>
                        </div>
                      </label>`;
                    })
                    .join("")}
                </div>
              </div>`
            )
            .join("")
        : `<div class="banner banner-emerald">All role skills met! Ready to apply and issue your blind credential.</div>`;

      document.querySelectorAll(".ms-check").forEach((cb) => {
        cb.addEventListener("change", async () => {
          try {
            const res = await api("/api/student/milestones/toggle", {
              method: "POST",
              body: JSON.stringify({ milestone_key: cb.dataset.msKey, completed: cb.checked }),
            });
            cb.closest(".milestone-row").classList.toggle("done", cb.checked);
            $("stuMilestonePill").textContent = `${res.completed_milestones.length} completed`;
          } catch (e) {
            toast(e.message);
          }
        });
      });

      if (pState.stuTab === "growth") renderStudentGrowthChart(p);

      // F. Applications
      const apps = data.applications || [];
      $("stuAppsBody").innerHTML = apps.length
        ? apps
            .map(
              (a) => `<tr>
                <td><strong>${esc(a.title)}</strong></td>
                <td>${esc(a.company_name)}</td>
                <td class="xs muted">${esc((a.applied_at || "").slice(0, 10))}</td>
                <td class="xs muted">${esc((a.updated_at || "").slice(0, 16).replace("T", " "))}</td>
                <td><span class="pill ${statusPillClass(a.status)}">${esc(a.status)}</span></td>
              </tr>`
            )
            .join("")
        : `<tr><td colspan="5" class="muted">No applications yet. Visit <strong>E. Opportunities</strong> to apply!</td></tr>`;

      // G. Feedback
      const fbs = data.feedback || [];
      $("stuFeedbackList").innerHTML = fbs.length
        ? fbs
            .map(
              (f) => `<div class="card-subtle">
                <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;">
                  <strong>${esc(f.company_name || "Employer")}</strong>
                  <div class="btn-row">
                    ${f.rating ? `<span class="pill pill-teal">${f.rating}/5</span>` : ""}
                    <span class="pill ${statusPillClass(f.status_context)}">${esc(f.status_context || "Feedback")}</span>
                  </div>
                </div>
                <p class="small mt-1" style="margin-bottom:4px;">${esc(f.message)}</p>
                <div class="xs subtle">${esc((f.created_at || "").slice(0, 16).replace("T", " "))}</div>
              </div>`
            )
            .join("")
        : `<div class="small muted">No employer feedback yet. Apply to roles to receive evaluations here.</div>`;
    } catch (e) {
      toast(`Dashboard error: ${e.message}`);
    }
  }

  function renderGrowthLineInto(wrapId, series, targetLvl, chartKey) {
    const wrap = $(wrapId);
    if (!wrap) return;
    const pts = series || [];
    if (!pts.length) {
      wrap.innerHTML = `<p class="small muted">No assessment history yet.</p>`;
      return;
    }
    const lowData = document.body.getAttribute("data-low-data") === "true";
    if (pState[chartKey]) {
      try { pState[chartKey].destroy(); } catch (_) {}
      pState[chartKey] = null;
    }
    if (lowData || typeof window.Chart !== "function") {
      wrap.innerHTML = `<div class="low-data-text-chart">${pts
        .map((p) => `<div><strong>${esc(p.stage)}</strong> · L${p.level} (θ=${p.theta})<div class="bar-track mt-1"><div class="bar-fill" style="width:${(p.level / 4) * 100}%"></div></div></div>`)
        .join("")}${targetLvl != null ? `<div class="xs subtle">Flat Role Target benchmark: L${targetLvl}</div>` : ""}</div>`;
      return;
    }
    wrap.innerHTML = `<canvas id="${wrapId}_cv"></canvas>`;
    const datasets = [
      {
        label: "Skill Level (0–4)",
        data: pts.map((p) => p.level),
        borderColor: "#2dd4bf",
        backgroundColor: "rgba(45, 212, 191, 0.16)",
        fill: true,
        tension: 0.35,
        borderWidth: 2.5,
        pointRadius: 5,
        pointBackgroundColor: "#2dd4bf",
      },
    ];
    if (targetLvl != null) {
      datasets.push({
        label: `Role Target (L${targetLvl})`,
        data: pts.map(() => targetLvl),
        borderColor: "#cbd5e1",
        borderDash: [6, 5],
        pointRadius: 0,
        borderWidth: 1.8,
      });
    }
    pState[chartKey] = new window.Chart($(`${wrapId}_cv`).getContext("2d"), {
      type: "line",
      data: { labels: pts.map((p) => p.stage), datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: { y: { min: 0, max: 4, ticks: { stepSize: 1, color: "#94a3b8" }, grid: { color: "rgba(255,255,255,0.08)" } }, x: { ticks: { color: "#94a3b8" }, grid: { display: false } } },
        plugins: { legend: { position: "bottom", labels: { color: "#cbd5e1", boxWidth: 11 } } },
      },
    });
  }

  function renderStudentGrowthChart(profile) {
    renderGrowthLineInto("stuGrowthChartWrap", profile.growth_series, profile.role_target_level, "stuGrowthChart");
  }

  function renderStudentPromptAndDemos() {
    if (!pState.meta) return;
    const pid = $("stuPromptSelect").value;
    const p = pState.meta.prompts.find((x) => x.prompt_id === pid);
    if (!p) return;
    $("stuPromptText").textContent = p.text[pState.stuLang] || p.text.en;
    const enHigh = (p.demos.en || []).find((d) => d.human_score === 4) || (p.demos.en || [])[0];
    const hiD = (p.demos.hi || [])[0];
    const knD = (p.demos.kn || [])[0];
    const chips = [enHigh, hiD, knD].filter(Boolean);
    $("stuDemoFillRow").innerHTML = chips
      .map((d, i) => `<button type="button" class="btn btn-outline btn-sm" data-sd-idx="${i}">${esc(d.label)}</button>`)
      .join("");
    $("stuDemoFillRow").querySelectorAll("button").forEach((b) => {
      b.onclick = () => { $("stuOpenAnswerInput").value = chips[Number(b.dataset.sdIdx)].answer_text; };
    });
  }

  async function startStudentQuiz() {
    try {
      const data = await api("/api/assess/start", {
        method: "POST",
        body: JSON.stringify({ learner_id: pState.user.learner_id, language: pState.stuLang, total_questions: 4 }),
      });
      pState.stuQuizSessionId = data.session_id;
      pState.stuCurrentItem = data.item;
      renderStudentQuizItem(data.item, data.question_number, data.total_questions, null);
    } catch (e) {
      toast(e.message);
    }
  }

  function renderStudentQuizItem(item, qNum, total, fb) {
    pState.stuSelectedOpt = null;
    pState.stuQuizStartAt = performance.now();
    const parts = item.prompt.split("\n");
    const isCode = item.type === "predict_output";
    const inputHtml = isCode
      ? `<pre class="code-box">${esc(parts.slice(1).join("\n"))}</pre><input id="stuCodeAns" class="input mono mt-2" placeholder="Predicted output..." />`
      : `<div class="mcq-grid">${(item.options || [])
          .map((o) => `<button type="button" class="mcq-opt stu-mcq" data-val="${esc(o)}">${esc(o)}</button>`)
          .join("")}</div>`;
    $("stuQuizArea").innerHTML = `
      ${fb ? `<div class="banner ${fb.correct ? "banner-emerald" : "banner-amber"} mb-2 small"><strong>Last: ${fb.correct ? "Correct" : `Answer: ${esc(fb.correct_answer)}`}</strong> (θ ${fb.theta_before} → ${fb.theta_after})</div>` : ""}
      <div class="btn-row mb-2"><span class="pill pill-teal">Q${qNum}/${total}</span><span class="pill pill-navy">${esc(item.skill_id)} ${esc(item.skill)}</span><span class="pill pill-indigo">diff ${item.difficulty}</span></div>
      <div class="fw-700">${esc(parts[0])}</div>
      ${inputHtml}
      <div class="btn-row mt-2" style="justify-content:flex-end;">
        <button type="button" class="btn btn-primary" id="stuNextAnsBtn">Submit Answer →</button>
      </div>`;
    document.querySelectorAll(".stu-mcq").forEach((b) => {
      b.onclick = () => {
        document.querySelectorAll(".stu-mcq").forEach((x) => x.classList.remove("selected"));
        b.classList.add("selected");
        pState.stuSelectedOpt = b.dataset.val;
      };
    });
    const stuCodeEl = $("stuCodeAns");
    if (stuCodeEl) {
      stuCodeEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          $("stuNextAnsBtn").click();
        }
      });
      stuCodeEl.focus();
    }
    $("stuNextAnsBtn").onclick = async () => {
      const ans = isCode ? ($("stuCodeAns").value || "").trim() : pState.stuSelectedOpt || "";
      if (!ans) return toast("Select or enter an answer.");
      const sec = Math.max(0.5, (performance.now() - pState.stuQuizStartAt) / 1000);
      try {
        const res = await api("/api/assess/next", {
          method: "POST",
          body: JSON.stringify({
            session_id: pState.stuQuizSessionId,
            item_id: item.item_id,
            answer: ans,
            seconds_taken: Number(sec.toFixed(1)),
          }),
        });
        if (res.completed) {
          $("stuQuizArea").innerHTML = `<div class="banner banner-emerald"><strong>Completed ${res.correct_count}/${res.total_questions}!</strong> Verified Level <strong>L${res.current_level_estimate} (${esc(res.current_level_label)})</strong> saved to your Skills &amp; Employer profile.</div><button type="button" class="btn btn-outline btn-sm mt-2" id="stuRetakeBtn">Take Another Quiz</button>`;
          $("stuRetakeBtn").onclick = startStudentQuiz;
          await loadStudentDashboard();
        } else {
          pState.stuCurrentItem = res.next_item;
          renderStudentQuizItem(res.next_item, res.question_number, res.total_questions, res.last_response);
        }
      } catch (e) {
        toast(e.message);
      }
    };
  }

  async function loadStudentOpportunities() {
    try {
      const data = await api("/api/student/opportunities");
      const list = data.opportunities || [];
      $("stuOppsList").innerHTML = list.length
        ? list
            .map(
              (o) => `<div class="card-subtle stack-sm">
                <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;">
                  <div><div class="fw-700">${esc(o.title)}</div><div class="xs muted">${esc(o.company_name)} · ${o.openings} openings · Due ${esc(o.deadline)}</div></div>
                  <span class="pill pill-teal">${o.match_pct}% match</span>
                </div>
                <p class="small muted" style="margin:0;">${esc(o.description)}</p>
                <div class="btn-row">${o.required_skills.map((rs) => `<span class="pill ${rs.met ? "pill-emerald" : "pill-navy"}">${esc(rs.skill_id)} L${rs.min_level} (you: L${rs.your_verified_level})</span>`).join("")}</div>
                <div class="xs subtle"><strong>Eligibility:</strong> ${esc(o.eligibility)}</div>
                <div class="btn-row mt-1" style="justify-content:flex-end;">
                  ${o.applied
                    ? `<span class="pill ${statusPillClass(o.application_status)}">✓ ${esc(o.application_status)}</span>`
                    : `<button type="button" class="btn btn-primary btn-sm stu-apply-btn" data-oid="${esc(o.opportunity_id)}">Apply Now</button>`}
                </div>
              </div>`
            )
            .join("")
        : `<div class="small muted">No active opportunities posted yet.</div>`;

      document.querySelectorAll(".stu-apply-btn").forEach((b) => {
        b.onclick = async () => {
          try {
            const res = await api("/api/student/apply", {
              method: "POST",
              body: JSON.stringify({ opportunity_id: b.dataset.oid, cover_note: "Applied via SkillProof verified profile." }),
            });
            toast(res.message);
            await loadStudentOpportunities();
            await loadStudentDashboard();
          } catch (e) {
            toast(e.message);
          }
        };
      });
    } catch (e) {
      toast(e.message);
    }
  }

  // -------------------------------------------------------------------------
  // Employer Dashboard (5 Sections + Candidate Modal)
  // -------------------------------------------------------------------------

  function switchEmployerTab(tab) {
    pState.empTab = tab;
    document.querySelectorAll("[data-emp-tab]").forEach((b) => b.classList.toggle("active", b.dataset.empTab === tab));
    document.querySelectorAll(".emp-panel").forEach((p) => p.classList.toggle("hidden", p.id !== `emp-tab-${tab}`));
    if (tab === "overview") loadEmployerOverview();
    if (tab === "create-opp") loadEmployerOpps();
    if (tab === "discover") loadEmployerStudents();
    if (tab === "shortlist") loadEmployerShortlist();
    if (tab === "apps") loadEmployerApps();
  }

  async function loadEmployerOverview() {
    try {
      const data = await api("/api/employer/overview");
      const emp = data.employer;
      const k = data.kpis;
      $("empWelcomeTitle").textContent = `${emp.company_name || "Recruiter"} Dashboard`;
      $("empWelcomeSub").textContent = `${emp.full_name} · ${emp.designation || "Recruiter"} · ${emp.location || ""}`;
      $("epName").value = emp.full_name || "";
      $("epCompany").value = emp.company_name || "";
      $("epDesignation").value = emp.designation || "";
      $("epLocation").value = emp.location || "";
      $("epWebsite").value = emp.company_website || "";

      $("empOverviewKpis").innerHTML = `
        <div class="kpi"><div class="kpi-label">Available Learners</div><div class="kpi-value">${k.total_learners}</div></div>
        <div class="kpi"><div class="kpi-label">Active Opportunities</div><div class="kpi-value teal">${k.active_opportunities}</div></div>
        <div class="kpi"><div class="kpi-label">Applications Received</div><div class="kpi-value">${k.applications_received}</div></div>
        <div class="kpi"><div class="kpi-label">Shortlisted</div><div class="kpi-value emerald">${k.shortlisted_candidates}</div></div>
        <div class="kpi"><div class="kpi-label">Pending Evaluations</div><div class="kpi-value">${k.pending_evaluations}</div></div>
      `;
      const rec = data.recent_applications || [];
      $("empRecentAppsBody").innerHTML = rec.length
        ? rec
            .map(
              (a) => `<tr>
                <td><strong>${pState.empBlind ? `Candidate ${esc(a.learner_id)}` : `${esc(a.student_name)} (${esc(a.learner_id)})`}</strong></td>
                <td>${esc(a.opp_title)}</td>
                <td class="xs muted">${esc((a.applied_at || "").slice(0, 10))}</td>
                <td><span class="pill ${statusPillClass(a.status)}">${esc(a.status)}</span></td>
                <td><button type="button" class="btn btn-outline btn-sm emp-view-cand" data-lid="${esc(a.learner_id)}">View Profile</button></td>
              </tr>`
            )
            .join("")
        : `<tr><td colspan="5" class="muted">No applications received yet.</td></tr>`;
      bindViewCandidateButtons();
    } catch (e) {
      toast(e.message);
    }
  }

  async function loadEmployerOpps() {
    try {
      const data = await api("/api/employer/opportunities");
      const list = data.opportunities || [];
      $("empOppsList").innerHTML = list.length
        ? list
            .map(
              (o) => `<div class="card-subtle stack-sm">
                <div style="display:flex;justify-content:space-between;gap:8px;">
                  <div><strong>${esc(o.title)}</strong><div class="xs muted">${o.openings} openings · Due ${esc(o.deadline)} · ${o.application_count} apps</div></div>
                  <span class="pill ${o.status === "active" ? "pill-emerald" : "pill-navy"}">${esc(o.status)}</span>
                </div>
                <div class="small muted">${esc(o.description)}</div>
                <div class="btn-row">${o.required_skills.map((r) => `<span class="pill pill-teal">${esc(r.skill_id)} L${r.min_level}</span>`).join("")}</div>
                <div class="btn-row" style="justify-content:flex-end;">
                  <button type="button" class="btn btn-outline btn-sm opp-toggle-btn" data-oid="${esc(o.opportunity_id)}" data-next="${o.status === "active" ? "closed" : "active"}">${o.status === "active" ? "Close Role" : "Reopen Role"}</button>
                </div>
              </div>`
            )
            .join("")
        : `<div class="small muted">Create your first skill-first opportunity above.</div>`;

      document.querySelectorAll(".opp-toggle-btn").forEach((b) => {
        b.onclick = async () => {
          try {
            await api(`/api/employer/opportunities/${b.dataset.oid}`, { method: "PATCH", body: JSON.stringify({ status: b.dataset.next }) });
            toast(`Opportunity marked ${b.dataset.next}.`);
            loadEmployerOpps();
          } catch (e) {
            toast(e.message);
          }
        };
      });
    } catch (e) {
      toast(e.message);
    }
  }

  async function loadEmployerStudents() {
    const qs = new URLSearchParams({
      search: $("edSearch").value.trim(),
      skills: $("edSkills").value.trim(),
      min_level: $("edMinLevel").value,
      has_projects: String($("edHasProjects").checked),
      language: $("edLang").value,
      blind: String(pState.empBlind),
      limit: "40",
    });
    try {
      const data = await api(`/api/employer/students?${qs.toString()}`);
      $("empDiscoverCount").textContent = `${data.total} student${data.total === 1 ? "" : "s"}`;
      $("empStudentGrid").innerHTML = (data.students || []).length
        ? data.students
            .map(
              (s) => `<div class="card-subtle stack-sm">
                <div style="display:flex;justify-content:space-between;gap:8px;">
                  <div>
                    <div class="fw-700">${esc(s.display_label)} ${s.is_registered ? '<span class="pill pill-indigo">Registered</span>' : ""}</div>
                    <div class="xs muted">${esc(s.target_role_title)} · ${esc(s.preferred_language)} · ${s.assessment_count} live assessment(s)</div>
                  </div>
                  <span class="pill pill-teal">${s.project_count} project(s)</span>
                </div>
                ${!s.blind_mode ? `<div class="btn-row"><span class="pill pill-amber">${esc(s.college_name || s.college_tier)}</span>${s.marks_percent != null ? `<span class="pill pill-navy">${s.marks_percent}%</span>` : ""}</div>` : ""}
                <div class="btn-row">${s.top_verified_skills.slice(0, 4).map((v) => `<span class="pill pill-navy">${esc(v.skill_id)} ${esc(v.skill)} L${v.level}</span>`).join("") || '<span class="xs subtle">No verified skills yet</span>'}</div>
                <div class="btn-row" style="justify-content:flex-end;">
                  <button type="button" class="btn btn-outline btn-sm emp-view-cand" data-lid="${esc(s.learner_id)}">View Profile</button>
                  <button type="button" class="btn ${s.is_shortlisted ? "btn-outline" : "btn-primary"} btn-sm emp-shl-btn" data-lid="${esc(s.learner_id)}" ${s.is_shortlisted ? "disabled" : ""}>${s.is_shortlisted ? "✓ Shortlisted" : "+ Shortlist"}</button>
                </div>
              </div>`
            )
            .join("")
        : `<div class="small muted">No students match those filters.</div>`;
      bindViewCandidateButtons();
      document.querySelectorAll(".emp-shl-btn").forEach((b) => {
        b.onclick = async () => {
          try {
            await api("/api/employer/shortlist", { method: "POST", body: JSON.stringify({ learner_id: b.dataset.lid, stage: "Shortlisted" }) });
            toast(`Shortlisted ${b.dataset.lid}!`);
            loadEmployerStudents();
          } catch (e) {
            toast(e.message);
          }
        };
      });
    } catch (e) {
      toast(e.message);
    }
  }

  function bindViewCandidateButtons() {
    document.querySelectorAll(".emp-view-cand").forEach((b) => {
      b.onclick = () => openCandidateModal(b.dataset.lid);
    });
  }

  async function openCandidateModal(learnerId) {
    try {
      const data = await api(`/api/employer/students/${encodeURIComponent(learnerId)}?blind=${pState.empBlind}`);
      const c = data.candidate;
      $("cmBlindPill").textContent = c.blind_mode ? "Blind Screening ON (College & Marks Hidden)" : "Blind Screening OFF";
      $("cmTitle").textContent = c.display_label;
      $("cmSub").textContent = `${c.target_role_title} · ${c.preferred_language} · ${c.connectivity}` + (!c.blind_mode && c.college_name ? ` · ${c.college_name}` : "");

      const skillsHtml = (c.skills_combined || [])
        .map((s) => `<tr><td><strong>${esc(s.skill_id)}</strong> ${esc(s.skill)}</td><td>${s.self_reported_level != null ? `L${s.self_reported_level}` : "-"}</td><td><strong>L${s.verified_level}</strong> (${esc(s.evidence_source)})</td><td><span class="pill ${statusPillClass(s.verification_status)}">${esc(s.verification_status)}</span></td></tr>`)
        .join("");
      const projsHtml = (c.projects || []).map((p) => `<li><strong>${esc(p.title)}</strong>${p.description ? ` - ${esc(p.description)}` : ""}${p.url ? ` (<a href="${esc(p.url)}" target="_blank" rel="noopener">link</a>)` : ""}</li>`).join("");

      $("cmBody").innerHTML = `
        <div class="grid grid-2">
          <div class="card-subtle">
            <div class="xs fw-700 subtle">LINKS &amp; EVIDENCE</div>
            <div class="small mt-1">GitHub: ${c.github_url ? `<a href="${esc(c.github_url)}" target="_blank" rel="noopener">${esc(c.github_url)}</a>` : "Not added"}</div>
            <div class="small">Portfolio: ${c.portfolio_url ? `<a href="${esc(c.portfolio_url)}" target="_blank" rel="noopener">${esc(c.portfolio_url)}</a>` : "Not added"}</div>
            <div class="small mt-1"><strong>Certifications:</strong> ${esc((c.certifications || []).join(", ") || "None listed")}</div>
            <div class="small"><strong>Achievements:</strong> ${esc((c.achievements || []).join(", ") || "None listed")}</div>
          </div>
          <div class="card-subtle">
            <div class="xs fw-700 subtle">SKILL GROWTH CURVE</div>
            <div class="chart-box" id="cmGrowthWrap" style="height:175px;"></div>
          </div>
        </div>
        <div class="card-subtle">
          <div class="xs fw-700 subtle">PROJECTS &amp; ARTEFACTS</div>
          ${projsHtml ? `<ul class="reason-list">${projsHtml}</ul>` : `<div class="small muted mt-1">No projects submitted yet.</div>`}
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Skill</th><th>Self-Reported</th><th>Verified</th><th>Status</th></tr></thead>
            <tbody>${skillsHtml || '<tr><td colspan="4" class="muted">No skills recorded.</td></tr>'}</tbody>
          </table>
        </div>
        <div class="card-subtle">
          <div class="xs fw-700 subtle mb-2">RECRUITER ACTIONS (READ-ONLY ON SKILL RECORDS)</div>
          <div class="grid grid-2" style="align-items:end;">
            <div>
              <label class="field-label" for="cmFbMsg">Send Evaluation Feedback</label>
              <input id="cmFbMsg" class="input" placeholder="Share constructive feedback with the candidate..." />
            </div>
            <div class="btn-row">
              <button type="button" class="btn btn-outline btn-sm" id="cmSendFbBtn">Send Feedback</button>
              <button type="button" class="btn btn-primary btn-sm" id="cmShortlistBtn" ${c.shortlist_entry ? "disabled" : ""}>${c.shortlist_entry ? `✓ ${esc(c.shortlist_entry.stage)}` : "+ Add to Shortlist"}</button>
            </div>
          </div>
        </div>`;

      $("candidateModal").classList.remove("hidden");
      renderGrowthLineInto("cmGrowthWrap", c.growth_series, c.role_target_level, "cmChart");

      $("cmShortlistBtn").onclick = async () => {
        try {
          await api("/api/employer/shortlist", { method: "POST", body: JSON.stringify({ learner_id: c.learner_id, stage: "Shortlisted" }) });
          toast(`Shortlisted ${c.learner_id}!`);
          $("cmShortlistBtn").disabled = true;
          $("cmShortlistBtn").textContent = "✓ Shortlisted";
        } catch (e) {
          toast(e.message);
        }
      };
      $("cmSendFbBtn").onclick = async () => {
        const msg = $("cmFbMsg").value.trim();
        if (!msg) return toast("Enter feedback message first.");
        try {
          await api("/api/employer/feedback", {
            method: "POST",
            body: JSON.stringify({ learner_id: c.learner_id, message: msg, status_context: c.shortlist_entry?.stage || "Evaluation" }),
          });
          $("cmFbMsg").value = "";
          toast("Feedback delivered to student!");
        } catch (e) {
          toast(e.message);
        }
      };
    } catch (e) {
      toast(e.message);
    }
  }

  async function loadEmployerShortlist() {
    try {
      const data = await api(`/api/employer/shortlist?blind=${pState.empBlind}`);
      const list = data.shortlist || [];
      pState.empCompareIds.clear();
      $("empCompareBtn").textContent = "Compare Selected (0)";
      $("empCompareBtn").disabled = true;

      $("empShortlistBody").innerHTML = list.length
        ? list
            .map(
              (s) => `<tr>
                <td><input type="checkbox" class="cmp-cb" data-lid="${esc(s.learner_id)}" /></td>
                <td><strong>${esc(s.display_label)}</strong></td>
                <td class="xs">${esc(s.opportunity_title)}</td>
                <td>${s.relevant_skills.slice(0, 3).map((r) => `<span class="pill pill-navy">${esc(r.skill_id)} L${r.level}</span>`).join(" ")}</td>
                <td class="xs fw-700">${esc(s.assessment_score)}</td>
                <td><span class="pill pill-teal">${esc(s.evidence_status)}</span></td>
                <td class="xs muted">${esc((s.application_date || "").slice(0, 10))}</td>
                <td><span class="pill ${statusPillClass(s.stage)}">${esc(s.stage)}</span></td>
                <td class="btn-row">
                  <button type="button" class="btn btn-outline btn-sm emp-view-cand" data-lid="${esc(s.learner_id)}">View</button>
                  <button type="button" class="btn btn-danger btn-sm emp-rm-shl" data-sid="${esc(s.shortlist_id)}">Remove</button>
                </td>
              </tr>`
            )
            .join("")
        : `<tr><td colspan="9" class="muted">No shortlisted candidates yet. Add students from <strong>C. Discover Students</strong>!</td></tr>`;

      bindViewCandidateButtons();
      document.querySelectorAll(".cmp-cb").forEach((cb) => {
        cb.onchange = () => {
          if (cb.checked) pState.empCompareIds.add(cb.dataset.lid);
          else pState.empCompareIds.delete(cb.dataset.lid);
          const n = pState.empCompareIds.size;
          $("empCompareBtn").textContent = `Compare Selected (${n})`;
          $("empCompareBtn").disabled = n < 2 || n > 4;
        };
      });
      document.querySelectorAll(".emp-rm-shl").forEach((b) => {
        b.onclick = async () => {
          try {
            await api(`/api/employer/shortlist/${b.dataset.sid}`, { method: "DELETE" });
            toast("Removed from shortlist.");
            loadEmployerShortlist();
          } catch (e) {
            toast(e.message);
          }
        };
      });
    } catch (e) {
      toast(e.message);
    }
  }

  async function runCompare() {
    const ids = Array.from(pState.empCompareIds);
    try {
      const data = await api(`/api/employer/compare?blind=${pState.empBlind}`, {
        method: "POST",
        body: JSON.stringify({ learner_ids: ids }),
      });
      const cands = data.candidates;
      const head = `<tr><th>Metric / Skill</th>${cands.map((c) => `<th>${esc(c.display_label)}</th>`).join("")}</tr>`;
      const baseRows = `
        <tr><td><strong>Baseline Level</strong></td>${cands.map((c) => `<td>L${c.baseline_level} (θ=${c.baseline_theta})</td>`).join("")}</tr>
        <tr><td><strong>Projects Submitted</strong></td>${cands.map((c) => `<td>${(c.projects || []).length}</td>`).join("")}</tr>
        <tr><td><strong>Assessments Taken</strong></td>${cands.map((c) => `<td>${(c.assessment_history || []).length}</td>`).join("")}</tr>
        <tr><td><strong>Preferred Language</strong></td>${cands.map((c) => `<td>${esc(c.preferred_language)}</td>`).join("")}</tr>
      `;
      const skRows = (data.skills_matrix || [])
        .slice(0, 12)
        .map(
          (sk) => `<tr><td>${esc(sk.skill_id)} ${esc(sk.skill)}</td>${cands
            .map((c) => {
              const found = (c.verified_skills || []).find((v) => v.skill_id === sk.skill_id);
              return `<td>${found ? `<span class="pill pill-teal">L${found.level}</span>` : '<span class="subtle">-</span>'}</td>`;
            })
            .join("")}</tr>`
        )
        .join("");
      $("empCompareWrap").innerHTML = `<table class="data-table"><thead>${head}</thead><tbody>${baseRows}${skRows}</tbody></table>`;
      $("empCompareCard").classList.remove("hidden");
    } catch (e) {
      toast(e.message);
    }
  }

  async function loadEmployerApps() {
    try {
      const data = await api(`/api/employer/applications?blind=${pState.empBlind}`);
      const statuses = data.statuses || [];
      const apps = data.applications || [];
      $("empAppsBody").innerHTML = apps.length
        ? apps
            .map(
              (a) => `<tr>
                <td><button type="button" class="btn btn-outline btn-sm emp-view-cand" data-lid="${esc(a.learner_id)}">${esc(a.display_label)}</button></td>
                <td class="small"><strong>${esc(a.opp_title)}</strong></td>
                <td class="xs muted">${esc(a.cover_note || "-")}</td>
                <td class="xs muted">${esc((a.applied_at || "").slice(0, 10))}</td>
                <td>
                  <select class="select app-status-sel" data-aid="${esc(a.application_id)}" style="min-width:140px;">
                    ${statuses.map((st) => `<option value="${esc(st)}" ${st === a.status ? "selected" : ""}>${esc(st)}</option>`).join("")}
                  </select>
                </td>
                <td>
                  <div class="btn-row">
                    <input class="input app-fb-input" data-aid="${esc(a.application_id)}" placeholder="Optional feedback..." style="min-width:160px;padding:6px 9px;" />
                    <button type="button" class="btn btn-primary btn-sm app-save-btn" data-aid="${esc(a.application_id)}">Save</button>
                  </div>
                </td>
              </tr>`
            )
            .join("")
        : `<tr><td colspan="6" class="muted">No incoming applications yet.</td></tr>`;

      bindViewCandidateButtons();
      document.querySelectorAll(".app-save-btn").forEach((b) => {
        b.onclick = async () => {
          const aid = b.dataset.aid;
          const st = document.querySelector(`.app-status-sel[data-aid="${aid}"]`).value;
          const fb = document.querySelector(`.app-fb-input[data-aid="${aid}"]`).value.trim();
          try {
            await api(`/api/employer/applications/${aid}/status`, {
              method: "PATCH",
              body: JSON.stringify({ status: st, feedback_message: fb || null }),
            });
            toast(`Updated status to "${st}". Student portal synced!`);
            loadEmployerApps();
          } catch (e) {
            toast(e.message);
          }
        };
      });
    } catch (e) {
      toast(e.message);
    }
  }

  // -------------------------------------------------------------------------
  // Boot & Wiring
  // -------------------------------------------------------------------------

  async function initPortal() {
    // Load metadata for dropdowns/prompts
    try {
      pState.meta = await api("/api/meta");
    } catch (_) {}

    // Header navigation
    $("brandLink").onclick = (e) => {
      e.preventDefault();
      if (!pState.user) openAuth(pState.authRole || "student", "login");
      else if (pState.user.role === "employer") setMode("employer");
      else setMode("landing");
    };
    $("navLandingBtn").onclick = () => setMode("landing");
    $("navLabBtn").onclick = () => setMode("lab");
    if ($("navUserHomeBtn")) $("navUserHomeBtn").onclick = () => setMode("landing");
    if ($("navUserLabBtn")) {
      $("navUserLabBtn").onclick = () => {
        const startView = pState.user?.role === "employer" ? "credential" : "assess";
        setMode("lab");
        if (window.SkillProofApp && typeof window.SkillProofApp.switchView === "function") {
          window.SkillProofApp.switchView(startView);
        }
      };
    }
    $("navStudentLoginBtn").onclick = () => openAuth("student", "login");
    $("navEmployerLoginBtn").onclick = () => openAuth("employer", "login");
    $("navDashboardBtn").onclick = () => setMode(pState.user?.role === "employer" ? "employer" : "student");
    $("navLogoutBtn").onclick = doLogout;

    // Landing page buttons
    $("landingGetStartedBtn").onclick = () => openAuth("student", "register");
    $("landingStudentLoginBtn").onclick = () => openAuth("student", "login");
    $("landingEmployerLoginBtn").onclick = () => openAuth("employer", "login");
    $("landingOpenLabBtn").onclick = () => setMode("lab");
    $("benefitStudentRegBtn").onclick = () => openAuth("student", "register");
    $("benefitStudentLogBtn").onclick = () => openAuth("student", "login");
    $("benefitEmployerRegBtn").onclick = () => openAuth("employer", "register");
    $("benefitEmployerLogBtn").onclick = () => openAuth("employer", "login");

    // Auth role/tab switches
    $("authRoleStudentBtn").onclick = () => openAuth("student", pState.authTab);
    $("authRoleEmployerBtn").onclick = () => openAuth("employer", pState.authTab);
    $("authTabLogin").onclick = () => openAuth(pState.authRole, "login");
    $("authTabRegister").onclick = () => openAuth(pState.authRole, "register");
    $("authTabForgot").onclick = () => openAuth(pState.authRole, "forgot");

    // Login form
    $("loginForm").onsubmit = async (e) => {
      e.preventDefault();
      setAuthMsg("");
      try {
        const res = await api("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({
            email: $("loginEmail").value.trim(),
            password: $("loginPassword").value,
            expected_role: pState.authRole,
          }),
        });
        finishLogin(res.token, res.user);
      } catch (err) {
        setAuthMsg(err.message);
      }
    };

    // Student Registration
    $("studentRegForm").onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await api("/api/auth/student/register", {
          method: "POST",
          body: JSON.stringify({
            full_name: $("srName").value.trim(),
            email: $("srEmail").value.trim(),
            password: $("srPassword").value,
            college_name: $("srCollege").value.trim(),
            degree_branch: $("srBranch").value.trim(),
            year_of_study: $("srYear").value,
            preferred_language: $("srLang").value,
            connectivity: $("srConn").value,
            target_role: $("srRole").value,
          }),
        });
        finishLogin(res.token, res.user);
      } catch (err) {
        setAuthMsg(err.message);
      }
    };

    // Employer Registration
    $("employerRegForm").onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await api("/api/auth/employer/register", {
          method: "POST",
          body: JSON.stringify({
            recruiter_name: $("erName").value.trim(),
            email: $("erEmail").value.trim(),
            company_name: $("erCompany").value.trim(),
            designation: $("erDesignation").value.trim(),
            password: $("erPassword").value,
            location: $("erLocation").value.trim(),
          }),
        });
        finishLogin(res.token, res.user);
      } catch (err) {
        setAuthMsg(err.message);
      }
    };

    // Forgot & Reset password
    $("forgotForm").onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await api("/api/auth/forgot-password", {
          method: "POST",
          body: JSON.stringify({ email: $("fpEmail").value.trim() }),
        });
        setAuthMsg(`${res.message}${res.demo_reset_code ? ` Code: ${res.demo_reset_code}` : ""}`, "amber");
        if (res.demo_reset_code) $("fpResetFields").classList.remove("hidden");
      } catch (err) {
        setAuthMsg(err.message);
      }
    };
    $("fpConfirmBtn").onclick = async () => {
      try {
        const res = await api("/api/auth/reset-password", {
          method: "POST",
          body: JSON.stringify({
            email: $("fpEmail").value.trim(),
            code: $("fpCode").value.trim(),
            new_password: $("fpNewPass").value,
          }),
        });
        setAuthMsg(res.message, "emerald");
      } catch (err) {
        setAuthMsg(err.message);
      }
    };

    // Student portal tabs & forms
    document.querySelectorAll("[data-stu-tab]").forEach((b) => {
      b.onclick = () => switchStudentTab(b.dataset.stuTab);
    });
    $("stuOpenLabBtn").onclick = () => setMode("lab");
    $("stuQuickAssessBtn").onclick = () => switchStudentTab("assess");
    $("stuVerifySkillsBtn").onclick = () => switchStudentTab("assess");
    $("stuStartQuizBtn").onclick = startStudentQuiz;
    $("stuPromptSelect").onchange = renderStudentPromptAndDemos;
    $("stuLangSwitcher").querySelectorAll(".seg-btn").forEach((b) => {
      b.onclick = () => {
        pState.stuLang = b.dataset.slang;
        $("stuLangSwitcher").querySelectorAll(".seg-btn").forEach((x) => x.classList.toggle("active", x === b));
        renderStudentPromptAndDemos();
      };
    });
    $("stuSubmitOpenBtn").onclick = async () => {
      const txt = $("stuOpenAnswerInput").value.trim();
      if (!txt) return toast("Write or fill an explanation first.");
      try {
        const res = await api("/api/assess/open", {
          method: "POST",
          body: JSON.stringify({
            learner_id: pState.user.learner_id,
            prompt_id: $("stuPromptSelect").value,
            answer_text: txt,
            language: pState.stuLang,
            session_id: pState.stuQuizSessionId,
          }),
        });
        $("stuOpenResultBox").classList.remove("hidden");
        $("stuOpenResultBox").innerHTML = `<div class="banner banner-emerald small"><div><strong>Saved! Level ${res.score_0_to_4}/4 (${esc(res.level_label)})</strong><ul class="reason-list">${res.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}</ul></div></div>`;
        await loadStudentDashboard();
      } catch (e) {
        toast(e.message);
      }
    };
    $("stuIssueCredBtn").onclick = async () => {
      try {
        const res = await api("/api/credential/issue", {
          method: "POST",
          body: JSON.stringify({ learner_id: pState.user.learner_id, session_id: pState.stuQuizSessionId }),
        });
        const blob = new Blob([JSON.stringify(res.credential, null, 2)], { type: "application/json" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `skillproof_credential_${pState.user.learner_id}.json`;
        a.click();
        URL.revokeObjectURL(a.href);
        toast("Signed Blind Credential downloaded!");
      } catch (e) {
        toast(e.message);
      }
    };
    $("stuProfileForm").onsubmit = async (e) => {
      e.preventDefault();
      const projects = $("spProjects").value
        .split("\n")
        .map((ln) => ln.trim())
        .filter(Boolean)
        .map((ln) => {
          const [title = "", description = "", url = ""] = ln.split("|").map((x) => x.trim());
          return { title, description, url };
        });
      const selfSkills = $("spSelfSkills").value
        .split(",")
        .map((x) => x.trim().toUpperCase())
        .filter(Boolean)
        .map((sid) => ({ skill_id: sid, self_level: 2, evidence_text: "Self-reported on profile" }));
      try {
        await api("/api/student/profile", {
          method: "PUT",
          body: JSON.stringify({
            full_name: $("spFullName").value.trim(),
            college_name: $("spCollege").value.trim(),
            degree_branch: $("spBranch").value.trim(),
            year_of_study: $("spYear").value.trim(),
            preferred_language: $("spLang").value,
            connectivity: $("spConn").value,
            weekly_hours_available: Number($("spHours").value || 8),
            target_role: $("spRole").value,
            github_url: $("spGithub").value.trim(),
            portfolio_url: $("spPortfolio").value.trim(),
            bio: $("spBio").value.trim(),
            certifications: $("spCerts").value.split("\n").map((x) => x.trim()).filter(Boolean),
            achievements: $("spAchievements").value.split("\n").map((x) => x.trim()).filter(Boolean),
            projects,
            self_reported_skills: selfSkills,
          }),
        });
        toast("Profile saved!");
        await loadStudentDashboard();
      } catch (err) {
        toast(err.message);
      }
    };

    // Employer portal tabs & actions
    document.querySelectorAll("[data-emp-tab]").forEach((b) => {
      b.onclick = () => switchEmployerTab(b.dataset.empTab);
    });
    $("empQuickDiscoverBtn").onclick = () => switchEmployerTab("discover");
    // Blind screening is permanently enforced across the employer portal.
    $("edSearchBtn").onclick = loadEmployerStudents;
    $("edSearch").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        loadEmployerStudents();
      }
    });
    $("empCompareBtn").onclick = runCompare;
    $("empCloseCompareBtn").onclick = () => $("empCompareCard").classList.add("hidden");
    $("cmCloseBtn").onclick = () => $("candidateModal").classList.add("hidden");
    $("candidateModal").onclick = (e) => { if (e.target === $("candidateModal")) $("candidateModal").classList.add("hidden"); };

    $("empCreateOppForm").onsubmit = async (e) => {
      e.preventDefault();
      const reqSkills = $("eoSkills").value
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean)
        .map((tok) => {
          const [id, lvl] = tok.split(":");
          return { skill_id: (id || "").trim().toUpperCase(), min_level: Number(lvl || 2) };
        });
      try {
        await api("/api/employer/opportunities", {
          method: "POST",
          body: JSON.stringify({
            title: $("eoTitle").value.trim(),
            description: $("eoDesc").value.trim(),
            required_skills: reqSkills,
            preferred_projects: $("eoProjects").value.trim(),
            eligibility: $("eoEligibility").value.trim(),
            openings: Number($("eoOpenings").value || 1),
            deadline: $("eoDeadline").value,
          }),
        });
        toast("Opportunity published!");
        $("empCreateOppForm").reset();
        loadEmployerOpps();
      } catch (err) {
        toast(err.message);
      }
    };

    $("empProfileForm").onsubmit = async (e) => {
      e.preventDefault();
      try {
        await api("/api/employer/profile", {
          method: "PUT",
          body: JSON.stringify({
            full_name: $("epName").value.trim(),
            company_name: $("epCompany").value.trim(),
            designation: $("epDesignation").value.trim(),
            location: $("epLocation").value.trim(),
            company_website: $("epWebsite").value.trim(),
          }),
        });
        toast("Employer profile updated!");
        loadEmployerOverview();
      } catch (err) {
        toast(err.message);
      }
    };

    // Always start on the Login screen on page load so features unlock after sign-in.
    if (pState.token) {
      try { await api("/api/auth/logout", { method: "POST" }); } catch (_) {}
      pState.token = null;
      pState.user = null;
      localStorage.removeItem(TOKEN_KEY);
    }
    updateHeaderAuth();
    openAuth("student", "login");
  }

  window.SkillProofPortal = {
    setMode,
    isAuthenticated: () => Boolean(pState.user),
    openLabView: (viewName) => {
      if (!pState.user) {
        toast("Please log in first to unlock SkillProof features.");
        openAuth(pState.authRole || "student", "login");
        return;
      }
      let targetView = viewName || (pState.user.role === "employer" ? "credential" : "assess");
      if (pState.user.role === "employer" && (targetView === "assess" || targetView === "roadmap")) {
        toast("Assessment & Roadmap views are for student accounts.");
        targetView = "credential";
      }
      setMode("lab");
      if (window.SkillProofApp && typeof window.SkillProofApp.switchView === "function") {
        window.SkillProofApp.switchView(targetView);
      }
    },
  };
  document.addEventListener("DOMContentLoaded", initPortal);
})();
