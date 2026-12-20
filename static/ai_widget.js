/* SkillProof "Ask AI" Floating Assistant Widget (LangChain + Google Gemini)
 * Isolated module so app.js & portal.js stay untouched.
 * Renders safe escaped markdown-lite output (zero innerHTML injection risk).
 */

(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);

  function esc(v) {
    return String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderMarkdownLite(raw) {
    const safe = esc(raw);
    const lines = safe.split(/\r?\n/);
    const out = [];
    let inList = false;

    const inlineFmt = (line) =>
      line
        .replace(/`([^`]+)`/g, "<code>$1</code>")
        .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
        .replace(/\*([^*]+)\*/g, "<em>$1</em>");

    for (const ln of lines) {
      const t = ln.trim();
      if (!t) {
        if (inList) { out.push("</ul>"); inList = false; }
        continue;
      }
      if (/^[-*•]\s+/.test(t)) {
        if (!inList) { out.push('<ul class="ai-list">'); inList = true; }
        out.push(`<li>${inlineFmt(t.replace(/^[-*•]\s+/, ""))}</li>`);
      } else {
        if (inList) { out.push("</ul>"); inList = false; }
        out.push(`<p>${inlineFmt(t)}</p>`);
      }
    }
    if (inList) out.push("</ul>");
    return out.join("");
  }

  const aiState = {
    open: false,
    busy: false,
    statusLoaded: false,
    history: [],
    suggestions: [
      "How does blind screening work?",
      "How is my skill scored without bias?",
      "How does the weekly roadmap work?",
      "Explain HMAC-SHA256 credentials",
    ],
  };

  function getActiveLang() {
    const sel = $("globalLangSelect");
    return (sel && sel.value) || "en";
  }

  function getActiveMode() {
    return document.body.dataset.mode || "landing";
  }

  function updateStatusBadge(info) {
    const badge = $("askAiStatusBadge");
    if (!badge || !info) return;
    if (info.live_gemini) {
      badge.className = "ai-status-pill live";
      badge.textContent = `Gemini · ${info.model}`;
    } else {
      badge.className = "ai-status-pill offline";
      badge.textContent = "Offline Help · Add GEMINI_API_KEY";
    }
  }

  async function refreshStatus() {
    if (aiState.statusLoaded) return;
    try {
      const res = await fetch("/api/ai/status");
      if (!res.ok) return;
      const data = await res.json();
      aiState.statusLoaded = true;
      updateStatusBadge(data);
      if (Array.isArray(data.suggestions) && data.suggestions.length) {
        aiState.suggestions = data.suggestions;
        renderSuggestions();
      }
    } catch (_) {
      updateStatusBadge({ live_gemini: false });
    }
  }

  function renderSuggestions() {
    const row = $("askAiSuggestions");
    if (!row) return;
    row.innerHTML = aiState.suggestions
      .map((s) => `<button type="button" class="ai-chip">${esc(s)}</button>`)
      .join("");
    row.querySelectorAll(".ai-chip").forEach((btn, idx) => {
      btn.onclick = () => sendQuestion(aiState.suggestions[idx]);
    });
  }

  function appendMsg(role, content, notice) {
    const list = $("askAiMessages");
    if (!list) return;
    const div = document.createElement("div");
    div.className = `ai-msg ${role === "user" ? "ai-msg-user" : "ai-msg-bot"}`;
    if (role === "user") {
      div.textContent = content;
    } else {
      div.innerHTML = renderMarkdownLite(content) + (notice ? `<div class="ai-msg-notice">${esc(notice)}</div>` : "");
    }
    list.appendChild(div);
    list.scrollTop = list.scrollHeight;
    return div;
  }

  function toggleDrawer(force) {
    if (document.body.dataset.auth !== "true") return;
    const drawer = $("askAiDrawer");
    const fab = $("askAiFab");
    if (!drawer || !fab) return;
    aiState.open = typeof force === "boolean" ? force : !aiState.open;
    drawer.classList.toggle("hidden", !aiState.open);
    fab.setAttribute("aria-expanded", String(aiState.open));
    if (aiState.open) {
      refreshStatus();
      const input = $("askAiInput");
      if (input) setTimeout(() => input.focus(), 60);
    }
  }

  async function sendQuestion(text) {
    const clean = String(text || "").trim();
    if (!clean || aiState.busy) return;
    const input = $("askAiInput");
    const sendBtn = $("askAiSendBtn");
    if (input) input.value = "";

    appendMsg("user", clean);
    const thinkingEl = appendMsg("assistant", "Thinking...");
    if (thinkingEl) thinkingEl.classList.add("ai-thinking");
    aiState.busy = true;
    if (sendBtn) sendBtn.disabled = true;

    try {
      const res = await fetch("/api/ai/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: clean,
          language: getActiveLang(),
          mode: getActiveMode(),
          history: aiState.history.slice(-6),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `Error ${res.status}`);

      if (thinkingEl) thinkingEl.remove();
      appendMsg("assistant", data.reply, data.notice || null);
      updateStatusBadge(data);
      aiState.history.push({ role: "user", content: clean });
      aiState.history.push({ role: "assistant", content: data.reply });
      if (aiState.history.length > 12) aiState.history = aiState.history.slice(-12);
    } catch (err) {
      if (thinkingEl) thinkingEl.remove();
      appendMsg("assistant", "Could not reach `/api/ai/ask`. Please check that SkillProof is running.", err.message);
    } finally {
      aiState.busy = false;
      if (sendBtn) sendBtn.disabled = false;
      if (input) input.focus();
    }
  }

  function initAskAi() {
    const fab = $("askAiFab");
    const closeBtn = $("askAiCloseBtn");
    const form = $("askAiForm");
    if (!fab || !form) return;

    renderSuggestions();
    fab.onclick = () => toggleDrawer();
    if (closeBtn) closeBtn.onclick = () => toggleDrawer(false);
    form.onsubmit = (e) => {
      e.preventDefault();
      sendQuestion($("askAiInput").value);
    };
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && aiState.open) toggleDrawer(false);
    });
  }

  document.addEventListener("DOMContentLoaded", initAskAi);
})();
