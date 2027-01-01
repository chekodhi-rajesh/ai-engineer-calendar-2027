(() => {
  "use strict";

  const STORAGE_KEY = "ai_engineer_calendar_2027_progress_v1";
  const THEME_KEY = "ai_engineer_calendar_2027_theme";
  const ACTIVE_DAY_KEY = "ai_engineer_calendar_2027_active_day";
  const PAGES = ["dashboard", "calendar", "mindmap", "learn", "watch", "practice", "research", "revision", "progress"];

  const PAGE_TITLES = {
    dashboard: "Dashboard",
    calendar: "Calendar",
    mindmap: "Mind Map",
    learn: "Learn",
    watch: "Watch",
    practice: "Practice",
    research: "Research",
    revision: "Revision",
    progress: "Progress",
  };

  const MONTH_CHAPTERS = {
    1: "Intro & LLM Basics",
    2: "LLMs & Prompting",
    3: "Context Engineering",
    4: "Models & SDKs",
    5: "Embeddings & Vectors",
    6: "RAG Systems",
    7: "AI Agents",
    8: "MCP Protocol",
    9: "Safety & Ethics",
    10: "Eval & Observability",
    11: "Multimodal AI",
    12: "Dev Tools & Capstone",
  };

  const state = {
    data: null,
    progress: { version: 1, days: {}, lastCompletedDayId: null, updatedAt: null },
    page: "dashboard",
    activeDayId: "day-001",
    practiceStep: 0,
    calMode: "list", // "list" | "grid" | "mindmap"
    calMonth: "1",   // "1".."12" or "all"
    calSearch: "",
    calModule: "all",
    calStatus: "all",
    mmMonth: 1,
    mmWeek: 0,
    timer: { mod: null, remainingSec: 0, running: false, intervalId: null },
  };

  const els = {};

  function qs(id) { return document.getElementById(id); }

  function escapeHtml(val) {
    return String(val == null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeUrl(url) {
    if (!url) return "#";
    try {
      const u = new URL(url);
      if (u.protocol === "https:" || u.protocol === "http:") return u.href;
    } catch (_) {}
    return "#";
  }

  function showToast(msg) {
    if (!els.toast) return;
    els.toast.textContent = msg;
    els.toast.hidden = false;
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => { els.toast.hidden = true; }, 2600);
  }

  function formatDate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
      weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
    });
  }

  /* ---------- Theme ---------- */
  function loadTheme() {
    let t = "dark";
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === "light" || saved === "dark") t = saved;
    } catch (_) {}
    applyTheme(t);
  }

  function applyTheme(t) {
    document.documentElement.setAttribute("data-theme", t);
    if (els.themeIcon) els.themeIcon.textContent = t === "dark" ? "☀" : "☾";
    if (els.themeLabel) els.themeLabel.textContent = t === "dark" ? "Light mode" : "Dark mode";
  }

  function toggleTheme() {
    const cur = document.documentElement.getAttribute("data-theme") || "dark";
    const next = cur === "dark" ? "light" : "dark";
    applyTheme(next);
    try { localStorage.setItem(THEME_KEY, next); } catch (_) {}
  }

  /* ---------- Persistence (100% backward-compatible) ---------- */
  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p === "object" && p.days && typeof p.days === "object") {
          state.progress = {
            version: 1,
            days: p.days,
            lastCompletedDayId: p.lastCompletedDayId || null,
            updatedAt: p.updatedAt || null,
          };
        }
      }
      const savedDay = localStorage.getItem(ACTIVE_DAY_KEY);
      if (savedDay) state.activeDayId = savedDay;
    } catch (e) {
      console.warn("Could not read localStorage progress:", e);
    }
  }

  function saveProgress() {
    state.progress.updatedAt = new Date().toISOString();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress));
    } catch (e) {
      console.warn("Could not save progress:", e);
    }
  }

  function getDP(dayId) {
    const ex = state.progress.days[dayId];
    if (ex) {
      return {
        learn: Boolean(ex.learn),
        watch: Boolean(ex.watch),
        practice: Boolean(ex.practice),
        research: Boolean(ex.research),
        revision: Boolean(ex.revision),
        completed: Boolean(ex.completed),
        selfCheck: typeof ex.selfCheck === "string" ? ex.selfCheck : "",
        attempted: ex.attempted && typeof ex.attempted === "object" ? ex.attempted : {},
        practiceDone: Array.isArray(ex.practiceDone) ? ex.practiceDone : [],
        scratch: ex.scratch && typeof ex.scratch === "object" ? ex.scratch : {},
        notes: typeof ex.notes === "string" ? ex.notes : "",
      };
    }
    return {
      learn: false, watch: false, practice: false, research: false, revision: false,
      completed: false, selfCheck: "", attempted: {}, practiceDone: [], scratch: {}, notes: "",
    };
  }

  function toggleFullDay(dayId, val) {
    const dp = getDP(dayId);
    dp.learn = val;
    dp.watch = val;
    dp.practice = val;
    dp.research = val;
    dp.revision = val;
    dp.completed = val;
    if (val) {
      dp.attempted = { ...dp.attempted, learn: true, watch: true, practice: true, research: true, revision: true };
      state.progress.lastCompletedDayId = dayId;
    }
    state.progress.days[dayId] = dp;
    saveProgress();
    renderChrome();
    renderCurrentPage();
    showToast(val ? `Day ${getDayById(dayId).day_number} marked complete!` : `Day ${getDayById(dayId).day_number} unmarked.`);
  }

  function setScratch(dayId, stepId, text) {
    const dp = getDP(dayId);
    dp.scratch[stepId] = text;
    dp.attempted.practice = true;
    state.progress.days[dayId] = dp;
    saveProgress();
  }

  /* ---------- Interactive Study Timer ---------- */
  function fmtTimer(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }

  function stopTimerInterval() {
    if (state.timer.intervalId) {
      clearInterval(state.timer.intervalId);
      state.timer.intervalId = null;
    }
    state.timer.running = false;
  }

  function syncTimerForModule(modKey, minutes) {
    if (state.timer.mod !== modKey) {
      stopTimerInterval();
      state.timer.mod = modKey;
      state.timer.remainingSec = minutes * 60;
    }
  }

  function updateTimerDisplay() {
    const dEl = qs("timerDisplay");
    const btn = qs("timerToggleBtn");
    if (dEl) dEl.textContent = fmtTimer(state.timer.remainingSec);
    if (btn) btn.textContent = state.timer.running ? "Pause" : "Start Timer";
  }

  function toggleTimer(modKey, minutes) {
    syncTimerForModule(modKey, minutes);
    if (state.timer.running) {
      stopTimerInterval();
      updateTimerDisplay();
      return;
    }
    if (state.timer.remainingSec <= 0) state.timer.remainingSec = minutes * 60;
    state.timer.running = true;
    state.timer.intervalId = setInterval(() => {
      state.timer.remainingSec -= 1;
      if (state.timer.remainingSec <= 0) {
        state.timer.remainingSec = 0;
        stopTimerInterval();
        showToast(`${PAGE_TITLES[modKey] || "Module"} timer finished!`);
      }
      updateTimerDisplay();
    }, 1000);
    updateTimerDisplay();
  }

  function resetTimer(modKey, minutes) {
    stopTimerInterval();
    state.timer.mod = modKey;
    state.timer.remainingSec = minutes * 60;
    updateTimerDisplay();
  }

  function renderTimerWidget(modKey, minutes) {
    syncTimerForModule(modKey, minutes);
    return `
      <div class="timer-widget" aria-label="${PAGE_TITLES[modKey]} session timer">
        <span class="timer-val" id="timerDisplay">${fmtTimer(state.timer.remainingSec)}</span>
        <button type="button" class="btn btn-sm ${state.timer.running ? "btn-primary" : ""}" id="timerToggleBtn" data-timer-toggle="${modKey}" data-timer-min="${minutes}">${state.timer.running ? "Pause" : "Start Timer"}</button>
        <button type="button" class="btn btn-sm btn-ghost" data-timer-reset="${modKey}" data-timer-min="${minutes}" title="Reset timer">Reset</button>
      </div>
    `;
  }

  function copyText(text, label) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast(`${label} copied!`),
        () => fallbackCopy(text, label)
      );
    } else {
      fallbackCopy(text, label);
    }
  }

  function fallbackCopy(text, label) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); showToast(`${label} copied!`); } catch (_) { showToast("Copy failed."); }
    ta.remove();
  }

  function updateModule(dayId, key, val) {
    const dp = getDP(dayId);
    const wasDone = dp.completed;
    dp[key] = val;
    if (val) dp.attempted[key] = true;
    dp.completed = dp.learn && dp.watch && dp.practice && dp.research && dp.revision;
    state.progress.days[dayId] = dp;
    if (dp.completed) {
      state.progress.lastCompletedDayId = dayId;
      if (!wasDone) showToast(`Day ${getDayById(dayId).day_number} completed!`);
    } else {
      showToast(val ? `${PAGE_TITLES[key]} marked complete.` : `${PAGE_TITLES[key]} unchecked.`);
    }
    saveProgress();
    renderChrome();
    renderCurrentPage();
  }

  function togglePracticeStepDone(dayId, stepId) {
    const dp = getDP(dayId);
    const set = new Set(dp.practiceDone);
    if (set.has(stepId)) set.delete(stepId); else set.add(stepId);
    dp.practiceDone = Array.from(set);
    dp.attempted.practice = true;
    if (dp.practiceDone.length === 3) {
      dp.practice = true;
      dp.completed = dp.learn && dp.watch && dp.practice && dp.research && dp.revision;
      if (dp.completed) state.progress.lastCompletedDayId = dayId;
    }
    state.progress.days[dayId] = dp;
    saveProgress();
    renderChrome();
    renderCurrentPage();
  }

  function setSelfCheck(dayId, val) {
    const dp = getDP(dayId);
    dp.selfCheck = val;
    dp.attempted.revision = true;
    state.progress.days[dayId] = dp;
    saveProgress();
    renderCurrentPage();
    showToast("Self-assessment saved.");
  }

  function setNotes(dayId, text) {
    const dp = getDP(dayId);
    dp.notes = text;
    state.progress.days[dayId] = dp;
    saveProgress();
  }

  function setActiveDay(dayId) {
    const d = getDayById(dayId);
    if (!d) return;
    state.activeDayId = d.day_id;
    state.calMonth = String(d.month_index);
    state.mmMonth = d.month_index;
    state.practiceStep = 0;
    try { localStorage.setItem(ACTIVE_DAY_KEY, d.day_id); } catch (_) {}
  }

  function getDayById(id) {
    return state.data.days.find((d) => d.day_id === id) || state.data.days[0];
  }

  function getNextIncompleteDay() {
    const days = state.data.days;
    if (state.progress.lastCompletedDayId) {
      const idx = days.findIndex((d) => d.day_id === state.progress.lastCompletedDayId);
      if (idx >= 0) {
        for (let i = idx + 1; i < days.length; i++) {
          if (!getDP(days[i].day_id).completed) return days[i];
        }
      }
    }
    return days.find((d) => !getDP(d.day_id).completed) || days[0];
  }

  function computeStats() {
    const days = state.data.days;
    let done = 0, learn = 0, watch = 0, practice = 0, research = 0, revision = 0;
    const perMonth = {};
    for (let i = 1; i <= 12; i++) perMonth[i] = { total: 0, done: 0 };

    let curStreak = 0, bestStreak = 0;
    for (const d of days) {
      const dp = getDP(d.day_id);
      perMonth[d.month_index].total += 1;
      if (dp.completed) {
        done += 1;
        perMonth[d.month_index].done += 1;
        curStreak += 1;
        if (curStreak > bestStreak) bestStreak = curStreak;
      } else {
        curStreak = 0;
      }
      if (dp.learn) learn += 1;
      if (dp.watch) watch += 1;
      if (dp.practice) practice += 1;
      if (dp.research) research += 1;
      if (dp.revision) revision += 1;
    }
    return { total: days.length, done, learn, watch, practice, research, revision, streak: bestStreak, perMonth };
  }

  /* ---------- Data Loader ---------- */
  async function loadCurriculum() {
    if (window.AI_CALENDAR_DATA && Array.isArray(window.AI_CALENDAR_DATA.days) && window.AI_CALENDAR_DATA.days.length > 0) {
      return window.AI_CALENDAR_DATA;
    }
    const url = "data/curriculum-2027.json?v=2027.4";
    const resp = await fetch(url, { cache: "no-cache" });
    if (!resp.ok) throw new Error(`HTTP ${resp.status} loading ${url}`);
    const json = await resp.json();
    if (!json || !Array.isArray(json.days) || json.days.length === 0) {
      throw new Error(`Dataset ${url} contains no learning days.`);
    }
    return json;
  }

  /* ---------- Navigation ---------- */
  function navigate(page, opts = {}) {
    if (!PAGES.includes(page)) page = "dashboard";
    if (opts.dayId) setActiveDay(opts.dayId);
    state.page = page;
    closeDrawer();
    try {
      if (location.hash !== `#${page}`) history.replaceState(null, "", `#${page}`);
    } catch (_) {}
    renderChrome();
    renderCurrentPage();
    window.scrollTo({ top: 0 });
  }

  function openDrawer() {
    els.sidebar.classList.add("is-open");
    els.drawerBackdrop.hidden = false;
  }
  function closeDrawer() {
    els.sidebar.classList.remove("is-open");
    els.drawerBackdrop.hidden = true;
  }

  function renderChrome() {
    const day = getDayById(state.activeDayId);
    const dp = getDP(day.day_id);

    els.topbarCrumb.textContent = PAGE_TITLES[state.page] || "Dashboard";
    els.topbarDayPill.textContent = `Day ${String(day.day_number).padStart(3, "0")}`;
    els.sidebarActiveTitle.textContent = `D${day.day_number} · ${day.topic}`;
    els.prevDayTopBtn.disabled = day.day_number <= 1;
    els.nextDayTopBtn.disabled = day.day_number >= state.data.days.length;

    const tb = day.time_budget || { learn_min: 30, watch_min: 20, practice_min: 50, research_min: 10, revision_min: 10 };
    const metaMap = {
      learn: [els.navMetaLearn, dp.learn, `${tb.learn_min}m`],
      watch: [els.navMetaWatch, dp.watch, `${tb.watch_min}m`],
      practice: [els.navMetaPractice, dp.practice, `${tb.practice_min}m`],
      research: [els.navMetaResearch, dp.research, `${tb.research_min}m`],
      revision: [els.navMetaRevision, dp.revision, `${tb.revision_min}m`],
    };
    for (const [el, done, label] of Object.values(metaMap)) {
      if (!el) continue;
      el.textContent = done ? "✓" : label;
      el.classList.toggle("is-done", done);
    }

    document.querySelectorAll(".nav-item").forEach((b) => {
      b.classList.toggle("is-active", b.getAttribute("data-page") === state.page);
    });
    document.querySelectorAll(".mbn-item").forEach((b) => {
      b.classList.toggle("is-active", b.getAttribute("data-page") === state.page);
    });
  }

  /* ---------- Page Renderers ---------- */
  function renderDashboard() {
    const day = getDayById(state.activeDayId);
    const dp = getDP(day.day_id);
    const stats = computeStats();
    const tb = day.time_budget || { total_min: 120, learn_min: 30, watch_min: 20, practice_min: 50, research_min: 10, revision_min: 10 };
    const modsDone = [dp.learn, dp.watch, dp.practice, dp.research, dp.revision].filter(Boolean).length;
    const nextIdx = day.day_number < state.data.days.length ? day.day_number : day.day_number - 1;
    const nextDay = state.data.days[nextIdx];
    const firstIncompleteMod = ["learn", "watch", "practice", "research", "revision"].find((k) => !dp[k]) || "learn";
    const vid = (day.youtube_resources || [])[0];

    const mods = [
      { key: "learn", title: "Learn", min: tb.learn_min, done: dp.learn },
      { key: "watch", title: "Watch", min: tb.watch_min, done: dp.watch },
      { key: "practice", title: "Practice", min: tb.practice_min, done: dp.practice },
      { key: "research", title: "Research", min: tb.research_min, done: dp.research },
      { key: "revision", title: "Revision", min: tb.revision_min, done: dp.revision },
    ];

    return `
      <div class="page-container">
        <section class="dash-hero">
          <div class="dash-meta-row">
            <span class="badge badge-primary">Day ${day.day_number} of 300</span>
            <span class="badge">${escapeHtml(formatDate(day.date))}</span>
            <span class="badge">${escapeHtml(day.module)}</span>
            ${vid && vid.language === "Telugu" ? `<span class="badge badge-telugu">Telugu Video</span>` : ""}
          </div>
          <h1 class="page-title">${escapeHtml(day.topic)}</h1>
          <p class="page-subtitle">A calm 2-hour beginner session — open one module at a time and learn at your own pace.</p>
          <div class="dash-actions">
            <button type="button" class="btn btn-primary btn-lg" data-go="${firstIncompleteMod}">
              ${modsDone === 0 ? "Start Learning" : modsDone < 5 ? `Continue to ${PAGE_TITLES[firstIncompleteMod]}` : "Review Lesson"} →
            </button>
            <button type="button" class="btn ${dp.completed ? "btn-success" : ""} btn-lg" data-toggle-day="${day.day_id}">
              ${dp.completed ? "✓ Day Complete" : "Mark Day Complete"}
            </button>
            <button type="button" class="btn btn-ghost btn-lg" data-go="mindmap">Mind Map</button>
          </div>
        </section>

        <section class="dash-stats-grid" aria-label="Daily summary">
          <div class="metric-card">
            <span class="metric-label">Daily Target</span>
            <span class="metric-value">${tb.total_min / 60} Hours</span>
            <span class="metric-sub">${tb.total_min} focused minutes</span>
          </div>
          <div class="metric-card">
            <span class="metric-label">Today's Progress</span>
            <span class="metric-value">${modsDone} / 5</span>
            <span class="metric-sub">${dp.completed ? "Lesson complete!" : `${5 - modsDone} modules remaining`}</span>
          </div>
          <div class="metric-card">
            <span class="metric-label">Learning Streak</span>
            <span class="metric-value">🔥 ${stats.streak} ${stats.streak === 1 ? "day" : "days"}</span>
            <span class="metric-sub">${stats.done} / 300 days complete</span>
          </div>
        </section>

        <section class="plan-card" aria-label="Today's 120-minute time allocation">
          <div class="plan-head">
            <h2 class="section-title">Today's Time Plan</h2>
            <span class="badge">Exactly ${tb.total_min} minutes</span>
          </div>
          <div class="plan-bar" aria-hidden="true">
            <i class="pb-learn" style="flex:${tb.learn_min}"></i>
            <i class="pb-watch" style="flex:${tb.watch_min}"></i>
            <i class="pb-practice" style="flex:${tb.practice_min}"></i>
            <i class="pb-research" style="flex:${tb.research_min}"></i>
            <i class="pb-revision" style="flex:${tb.revision_min}"></i>
          </div>
          <div class="module-jump-grid">
            ${mods
              .map(
                (m) => `
              <div class="mod-jump-wrap${m.done ? " is-done" : ""}">
                <button type="button" class="mod-jump-check" data-quick-mod="${m.key}" title="Toggle ${m.title} completion" aria-label="Toggle ${m.title} completion">${m.done ? "✓" : "○"}</button>
                <button type="button" class="mod-jump" data-go="${m.key}">
                  <span class="mod-jump-top">
                    <span>${m.title}</span>
                    <span class="mod-jump-min">${m.min}m</span>
                  </span>
                  <span class="mod-jump-state">${m.done ? "Completed" : "Open module →"}</span>
                </button>
              </div>`
              )
              .join("")}
          </div>
        </section>

        ${
          nextDay && nextDay.day_id !== day.day_id
            ? `
        <section class="next-card">
          <div>
            <div class="next-card-label">Next Lesson · Day ${nextDay.day_number} · ${escapeHtml(formatDate(nextDay.date))}</div>
            <div class="next-card-title">${escapeHtml(nextDay.topic)}</div>
          </div>
          <button type="button" class="btn" data-open-day="${nextDay.day_id}" data-open-page="dashboard">Preview Next →</button>
        </section>`
            : ""
        }
      </div>
    `;
  }

  function renderLearn() {
    const day = getDayById(state.activeDayId);
    const dp = getDP(day.day_id);
    const tl = day.tutor_learn || {};
    const tb = day.time_budget || { learn_min: 30 };

    return `
      <div class="page-container-read">
        <header class="page-header">
          <div class="page-kicker">
            <span class="badge badge-learn">Learn · ${tb.learn_min} min</span>
            <span class="badge">Day ${day.day_number}</span>
            <span>${escapeHtml(day.module)}</span>
          </div>
          <h1 class="page-title">${escapeHtml(day.topic)}</h1>
          <p class="page-subtitle">${escapeHtml(day.pace_note || "Beginner-friendly walkthrough. Take your time reading.")}</p>
          ${renderTimerWidget("learn", tb.learn_min)}
        </header>

        <section class="read-section">
          <h2>What you will be able to do</h2>
          <ul class="clean-list">
            ${(day.objectives || []).map((o) => `<li>${escapeHtml(o)}</li>`).join("")}
          </ul>
        </section>

        <section class="read-section">
          <h2>What is it?</h2>
          <p>${escapeHtml(tl.what_is_it || day.summary)}</p>
        </section>

        <section class="read-section">
          <h2>Why do we need it?</h2>
          <p>${escapeHtml(tl.why_we_need_it || "")}</p>
        </section>

        <section class="read-section">
          <h2>How does it work?</h2>
          <p>${escapeHtml(tl.how_it_works || "")}</p>
        </section>

        ${
          tl.analogy
            ? `<div class="callout callout-analogy"><strong>Simple Real-World Analogy:</strong> ${escapeHtml(tl.analogy)}</div>`
            : ""
        }

        ${
          (tl.key_terms || []).length
            ? `
        <section class="read-section">
          <h2>Important Terms in Simple English</h2>
          <div class="terms-grid">
            ${tl.key_terms.map((t) => `<div class="term-row"><strong>${escapeHtml(t.term)}:</strong> ${escapeHtml(t.meaning)}</div>`).join("")}
          </div>
        </section>`
            : ""
        }

        ${
          tl.diagram
            ? `
        <section class="read-section">
          <h2>How It Flows</h2>
          <pre class="diagram-box">${escapeHtml(tl.diagram)}</pre>
        </section>`
            : ""
        }

        ${
          tl.simple_example
            ? `
        <section class="read-section">
          <div class="sec-head-row">
            <h2>One Small Example</h2>
            <button type="button" class="btn btn-sm btn-ghost" data-copy-src="learnSnippet">Copy Code</button>
          </div>
          <p class="support-text" style="margin-bottom:8px;">${escapeHtml(tl.simple_example.label)}</p>
          <pre class="code-box"><code id="learnSnippet">${escapeHtml(tl.simple_example.snippet)}</code></pre>
          <p class="support-text">${escapeHtml(tl.simple_example.explanation)}</p>
        </section>`
            : ""
        }

        ${
          (tl.key_takeaways || []).length
            ? `
        <section class="read-section">
          <h2>Key Points to Remember</h2>
          <ul class="clean-list">
            ${tl.key_takeaways.map((k) => `<li>${escapeHtml(k)}</li>`).join("")}
          </ul>
        </section>`
            : ""
        }

        ${
          tl.primary_doc
            ? `
        <section class="read-section">
          <h2>One Free Learning Resource</h2>
          <div class="resource-row-card">
            <div>
              <span class="rrc-title">${escapeHtml(tl.primary_doc.title)}</span>
              <span class="rrc-meta">${escapeHtml(tl.primary_doc.provider)} · ${escapeHtml(tl.primary_doc.access_status)}</span>
            </div>
            <a class="btn btn-sm" href="${safeUrl(tl.primary_doc.url)}" target="_blank" rel="noopener noreferrer">Open Resource ↗</a>
          </div>
        </section>`
            : ""
        }

        <div class="module-footer-bar">
          <button type="button" class="btn ${dp.learn ? "btn-success" : ""}" data-toggle-mod="learn">
            ${dp.learn ? "✓ Learn Completed" : `Mark Learn Complete (${tb.learn_min}m)`}
          </button>
          <button type="button" class="btn btn-primary" data-go="watch">Continue to Watch →</button>
        </div>
      </div>
    `;
  }

  function renderWatch() {
    const day = getDayById(state.activeDayId);
    const dp = getDP(day.day_id);
    const tb = day.time_budget || { watch_min: 20 };
    const v = (day.youtube_resources || [])[0];
    if (!v) {
      return `<div class="page-container-mid"><div class="state-box"><h3>No video assigned</h3><p>Continue to Practice for today's lesson.</p></div></div>`;
    }
    const isTelugu = String(v.language || "").toLowerCase() === "telugu";
    const vidId = v.video_id ? encodeURIComponent(v.video_id) : "";
    const thumb = vidId ? `https://i.ytimg.com/vi/${vidId}/hqdefault.jpg` : "";
    const isAndroid = /Android/i.test((typeof navigator !== "undefined" && navigator.userAgent) || "");
    const braveIntentUrl = vidId
      ? `intent://www.youtube.com/watch?v=${vidId}#Intent;scheme=https;package=com.brave.browser;S.browser_fallback_url=${encodeURIComponent(safeUrl(v.url))};end`
      : safeUrl(v.url);

    return `
      <div class="page-container-mid">
        <header class="page-header">
          <div class="page-kicker">
            <span class="badge badge-watch">Watch · ${tb.watch_min} min</span>
            <span class="badge">Day ${day.day_number}</span>
          </div>
          <h1 class="page-title">${escapeHtml(day.topic)}</h1>
          <p class="page-subtitle">${isTelugu ? "Telugu tutorial matched to today's topic." : "Clear English tutorial (recommended when a suitable Telugu video isn't available)."}</p>
          ${renderTimerWidget("watch", tb.watch_min)}
        </header>

        <article class="video-showcase">
          <div class="video-stage-wrap" id="videoStageWrap">
            ${
              thumb
                ? `<button type="button" class="video-stage video-stage-btn" data-play-embed="${vidId}" data-play-title="${escapeHtml(v.title)}" aria-label="Play ${escapeHtml(v.title)} here">
                     <img src="${thumb}" alt="${escapeHtml(v.title)} thumbnail" onerror="this.style.opacity='0.15'" />
                     <span class="video-play-circle" aria-hidden="true">▶</span>
                     ${v.duration ? `<span class="video-dur-badge">${escapeHtml(v.duration)}</span>` : ""}
                   </button>`
                : ""
            }
          </div>
          <div class="video-info">
            <div class="video-meta-badges">
              <span class="badge ${isTelugu ? "badge-telugu" : "badge-english"}">${isTelugu ? "Telugu" : "English"}</span>
              ${v.recommended_window ? `<span class="badge">${escapeHtml(v.recommended_window)}</span>` : ""}
              <span class="badge badge-practice">Free</span>
            </div>
            <h2>${escapeHtml(v.title)}</h2>
            <div class="video-channel">Channel: <strong>${escapeHtml(v.channel)}</strong>${v.duration ? ` · Duration: <strong>${escapeHtml(v.duration)}</strong>` : ""}</div>
            <div class="watch-actions-row">
              ${
                vidId
                  ? `<button type="button" class="btn btn-primary btn-lg" data-play-embed="${vidId}" data-play-title="${escapeHtml(v.title)}">▶ Play Here</button>`
                  : ""
              }
              ${
                isAndroid && vidId
                  ? `<a class="btn btn-brave btn-lg" href="${braveIntentUrl}">Open in Brave ↗</a>`
                  : `<button type="button" class="btn btn-brave btn-lg" data-copy-url="${safeUrl(v.url)}">Copy Link for Brave</button>`
              }
              <a class="btn btn-ghost btn-lg" href="${safeUrl(v.url)}" target="_blank" rel="noopener noreferrer">YouTube ↗</a>
            </div>
            <div class="brave-tip">
              <strong>Ad-free tip:</strong> Open this calendar inside <a href="https://brave.com/" target="_blank" rel="noopener noreferrer">Brave Browser</a> (desktop or mobile) — Brave Shields blocks YouTube ads automatically, including inside <em>Play Here</em>.
              <span class="brave-tip-sub">(Regular browsers like Chrome don't allow websites to auto-launch Brave on desktop, so use <em>Copy Link for Brave</em> or switch your browser to Brave.)</span>
            </div>
          </div>
        </article>

        <div class="module-footer-bar">
          <button type="button" class="btn ${dp.watch ? "btn-success" : ""}" data-toggle-mod="watch">
            ${dp.watch ? "✓ Watch Completed" : `Mark Watch Complete (${tb.watch_min}m)`}
          </button>
          <button type="button" class="btn btn-primary" data-go="practice">Continue to Practice →</button>
        </div>
      </div>
    `;
  }

  function renderPractice() {
    const day = getDayById(state.activeDayId);
    const dp = getDP(day.day_id);
    const tb = day.time_budget || { practice_min: 50 };
    const tasks = day.practice_tasks || [];
    const idx = Math.min(state.practiceStep, Math.max(0, tasks.length - 1));
    const task = tasks[idx];
    const diffs = ["Easy", "Beginner Coding", "Practical Build"];
    const stepDone = task && dp.practiceDone.includes(task.id);

    return `
      <div class="page-container-mid">
        <header class="page-header">
          <div class="page-kicker">
            <span class="badge badge-practice">Practice · ${tb.practice_min} min</span>
            <span class="badge">Day ${day.day_number}</span>
          </div>
          <h1 class="page-title">${escapeHtml(day.topic)}</h1>
          <p class="page-subtitle">Work through one short exercise at a time. Try first before revealing the solution.</p>
          ${renderTimerWidget("practice", tb.practice_min)}
        </header>

        <div class="step-tabs" role="tablist" aria-label="Practice steps">
          ${tasks
            .map((t, i) => {
              const d = dp.practiceDone.includes(t.id);
              return `
            <button type="button" class="step-tab${i === idx ? " is-active" : ""}" data-practice-step="${i}" role="tab" aria-selected="${i === idx}">
              <strong>${d ? "✓ " : ""}Step ${i + 1}: ${escapeHtml(diffs[i] || t.type)}</strong>
              <span>${t.duration_min || 15} minutes</span>
            </button>`;
            })
            .join("")}
        </div>

        ${
          task
            ? `
        <article class="practice-card">
          <div class="dash-meta-row">
            <span class="badge badge-practice">${escapeHtml(diffs[idx] || task.type)}</span>
            <span class="badge">${task.duration_min || 15} min</span>
          </div>
          <h2>${escapeHtml(task.title)}</h2>

          <div class="practice-field">
            <div class="practice-field-label">What to do</div>
            <p>${escapeHtml(task.what_to_do || task.details || "")}</p>
          </div>

          ${
            task.why
              ? `<div class="practice-field"><div class="practice-field-label">Why this matters</div><p>${escapeHtml(task.why)}</p></div>`
              : ""
          }

          ${
            task.expected_output
              ? `<div class="practice-field"><div class="practice-field-label">Expected output</div><p>${escapeHtml(task.expected_output)}</p></div>`
              : ""
          }

          ${
            task.hint
              ? `<details class="disclosure"><summary>Show Hint</summary><p>${escapeHtml(task.hint)}</p></details>`
              : ""
          }

          ${
            task.solution
              ? `<details class="disclosure"><summary>Reveal Solution (try first!)</summary><div class="sol-toolbar"><button type="button" class="btn btn-sm btn-ghost" data-copy-src="practiceSol">Copy Solution</button></div><pre id="practiceSol">${escapeHtml(task.solution)}</pre></details>`
              : ""
          }

          <div class="practice-scratch">
            <label for="practiceScratchArea" class="practice-field-label">Your Answer / Code Notes (auto-saved)</label>
            <textarea id="practiceScratchArea" data-scratch-step="${task.id}" placeholder="Draft your answer, code experiment, or observations here…">${escapeHtml(dp.scratch[task.id] || "")}</textarea>
          </div>

          <div style="margin-top:24px;display:flex;gap:12px;flex-wrap:wrap;">
            <button type="button" class="btn ${stepDone ? "btn-success" : ""}" data-step-done="${task.id}">
              ${stepDone ? "✓ Exercise Done" : `Mark Step ${idx + 1} Done`}
            </button>
            ${
              idx < tasks.length - 1
                ? `<button type="button" class="btn" data-practice-step="${idx + 1}">Next Exercise →</button>`
                : ""
            }
          </div>
        </article>`
            : ""
        }

        <div class="module-footer-bar">
          <button type="button" class="btn ${dp.practice ? "btn-success" : ""}" data-toggle-mod="practice">
            ${dp.practice ? "✓ Practice Completed" : `Mark Practice Complete (${tb.practice_min}m)`}
          </button>
          <button type="button" class="btn btn-primary" data-go="research">Continue to Research →</button>
        </div>
      </div>
    `;
  }

  function renderResearch() {
    const day = getDayById(state.activeDayId);
    const dp = getDP(day.day_id);
    const tb = day.time_budget || { research_min: 10 };
    const tr = day.tutor_research;
    const article = (tr && tr.article) || (day.research_resources || [])[0];

    return `
      <div class="page-container-read">
        <header class="page-header">
          <div class="page-kicker">
            <span class="badge badge-research">Research · ${tb.research_min} min</span>
            <span class="badge">Day ${day.day_number}</span>
          </div>
          <h1 class="page-title">${escapeHtml(day.topic)}</h1>
          <p class="page-subtitle">Just one short read and two thinking questions — no long papers today.</p>
          ${renderTimerWidget("research", tb.research_min)}
        </header>

        ${
          article
            ? `
        <section class="read-section">
          <h2>Recommended Read</h2>
          <div class="resource-row-card">
            <div>
              <span class="rrc-title">${escapeHtml(article.title)}</span>
              <span class="rrc-meta">${escapeHtml(article.provider)} · ${escapeHtml(article.access_status)}</span>
            </div>
            <a class="btn btn-primary btn-sm" href="${safeUrl(article.url)}" target="_blank" rel="noopener noreferrer">Read Article ↗</a>
          </div>
        </section>`
            : ""
        }

        ${
          tr && tr.real_world_app
            ? `
        <section class="read-section">
          <h2>Real-World Application</h2>
          <div class="card">
            <p class="body-text" style="margin:0;">${escapeHtml(tr.real_world_app)}</p>
          </div>
        </section>`
            : ""
        }

        ${
          tr && (tr.questions || []).length
            ? `
        <section class="read-section">
          <h2>Two Questions to Think About</h2>
          <ul class="clean-list">
            ${tr.questions.map((q) => `<li>${escapeHtml(q)}</li>`).join("")}
          </ul>
        </section>`
            : ""
        }

        <div class="module-footer-bar">
          <button type="button" class="btn ${dp.research ? "btn-success" : ""}" data-toggle-mod="research">
            ${dp.research ? "✓ Research Completed" : `Mark Research Complete (${tb.research_min}m)`}
          </button>
          <button type="button" class="btn btn-primary" data-go="revision">Continue to Revision →</button>
        </div>
      </div>
    `;
  }

  function renderRevision() {
    const day = getDayById(state.activeDayId);
    const dp = getDP(day.day_id);
    const tb = day.time_budget || { revision_min: 10 };
    const tv = day.tutor_revision;
    const nextDay = day.day_number < state.data.days.length ? state.data.days[day.day_number] : null;

    return `
      <div class="page-container-read">
        <header class="page-header">
          <div class="page-kicker">
            <span class="badge badge-revision">Revision · ${tb.revision_min} min</span>
            <span class="badge">Day ${day.day_number}</span>
          </div>
          <h1 class="page-title">${escapeHtml(day.topic)}</h1>
          <p class="page-subtitle">Quick recall check to lock in today's concept.</p>
          ${renderTimerWidget("revision", tb.revision_min)}
        </header>

        ${
          tv && (tv.questions || []).length
            ? `
        <section class="read-section">
          <h2>Quick Recall Quiz</h2>
          <div class="quiz-list">
            ${tv.questions
              .map(
                (qa, i) => `
              <details class="quiz-card">
                <summary><span>Q${i + 1}.</span> ${escapeHtml(qa.q)}</summary>
                <p>${escapeHtml(qa.a)}</p>
              </details>`
              )
              .join("")}
          </div>
        </section>`
            : ""
        }

        ${
          tv && tv.golden_rule
            ? `<div class="callout callout-golden"><strong>Important Point to Remember:</strong> ${escapeHtml(tv.golden_rule)}</div>`
            : ""
        }

        <section class="self-check-card">
          <h2 class="sub-title">Self-Assessment</h2>
          <p class="support-text" style="margin:6px 0 0;">${escapeHtml((tv && tv.self_check_prompt) || "How confident do you feel about today's topic?")}</p>
          <div class="self-check-btns">
            <button type="button" class="sc-btn${dp.selfCheck === "not_yet" ? " is-low" : ""}" data-self="not_yet">Not yet</button>
            <button type="button" class="sc-btn${dp.selfCheck === "mostly" ? " is-mid" : ""}" data-self="mostly">Mostly got it</button>
            <button type="button" class="sc-btn${dp.selfCheck === "confident" ? " is-hi" : ""}" data-self="confident">Confident!</button>
          </div>
        </section>

        <section class="card notes-card">
          <h2 class="sub-title">Personal Notes</h2>
          <textarea id="dayNotesArea" placeholder="Write down key takeaways or questions to revisit later (auto-saved locally)…">${escapeHtml(dp.notes)}</textarea>
        </section>

        <div class="module-footer-bar">
          <button type="button" class="btn ${dp.revision ? "btn-success" : ""}" data-toggle-mod="revision">
            ${dp.revision ? "✓ Revision Completed" : `Mark Revision Complete (${tb.revision_min}m)`}
          </button>
          ${
            nextDay
              ? `<button type="button" class="btn btn-primary" data-open-day="${nextDay.day_id}" data-open-page="dashboard">Go to Day ${nextDay.day_number} →</button>`
              : `<button type="button" class="btn btn-primary" data-go="progress">View Progress →</button>`
          }
        </div>
      </div>
    `;
  }

  function shortTopic(t) {
    return String(t || "").replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
  }

  function buildMindMapMarkup() {
    const sched = state.data.metadata.monthly_schedule || [];
    const mIdx = state.mmMonth;
    const daysInMonth = new Date(Date.UTC(2027, mIdx, 0)).getUTCDate();
    const monthDays = state.data.days.filter((d) => d.month_index === mIdx);
    const shortMon = monthDays[0] ? monthDays[0].month.slice(0, 3) : "";
    const hb = state.data.metadata.holiday_break;

    const weeks = [];
    for (let start = 1; start <= daysInMonth; start += 7) {
      const end = Math.min(start + 6, daysInMonth);
      const sIso = `2027-${String(mIdx).padStart(2, "0")}-${String(start).padStart(2, "0")}`;
      const eIso = `2027-${String(mIdx).padStart(2, "0")}-${String(end).padStart(2, "0")}`;
      const lessons = monthDays.filter((d) => {
        const dn = Number(d.date.slice(8, 10));
        return dn >= start && dn <= end;
      });
      const overlaps = hb && sIso <= hb.end && eIso >= hb.start;
      weeks.push({
        index: weeks.length,
        label: `Week ${weeks.length + 1}`,
        range: `${shortMon} ${start}–${end}`,
        lessons,
        overlaps,
        isFullBreak: overlaps && lessons.length === 0,
      });
    }
    if (state.mmWeek >= weeks.length) state.mmWeek = 0;
    const activeWeek = weeks[state.mmWeek];
    const activeMeta = sched.find((x) => x.month_index === mIdx);

    return `
      <div class="mm-panel">
        <div class="mm-crumb">2027 › <strong>${escapeHtml(activeMeta.month)} · ${escapeHtml(MONTH_CHAPTERS[mIdx])}</strong> › ${escapeHtml(activeWeek.label)} (${escapeHtml(activeWeek.range)})</div>
        <div class="mm-canvas" id="mmCanvas">
          <svg class="mm-svg" id="mmSvg" aria-hidden="true"></svg>

          <div class="mm-tier mm-tier-root">
            <div class="mm-root-pill">
              <strong>AI Engineer 2027</strong>
              <span>12 Chapters · 300 Days</span>
            </div>
          </div>

          <div class="mm-tier mm-tier-months">
            ${sched
              .map((m) => {
                const mDays = state.data.days.filter((d) => d.month_index === m.month_index);
                const done = mDays.filter((d) => getDP(d.day_id).completed).length;
                const active = m.month_index === mIdx;
                return `
                  <button type="button" class="mm-node mm-month-btn${active ? " is-active" : ""}${m.month_index === 1 ? " is-break" : ""}" data-mm-month="${m.month_index}">
                    <span class="mm-top-line"><strong>${escapeHtml(m.month.slice(0, 3))}</strong><small>${done}/${m.learning_days}</small></span>
                    <span class="mm-ch-lbl">${escapeHtml(MONTH_CHAPTERS[m.month_index])}</span>
                  </button>`;
              })
              .join("")}
          </div>

          <div class="mm-tier mm-tier-weeks">
            ${weeks
              .map((w) => {
                const done = w.lessons.filter((d) => getDP(d.day_id).completed).length;
                const active = w.index === state.mmWeek;
                return `
                  <button type="button" class="mm-node mm-week-btn${active ? " is-active" : ""}${w.isFullBreak ? " is-break" : ""}" data-mm-week="${w.index}">
                    <strong>${escapeHtml(w.label)}${w.isFullBreak ? " · Break" : ""}</strong>
                    <span>${escapeHtml(w.range)}${w.isFullBreak ? "" : ` · ${done}/${w.lessons.length}d`}</span>
                  </button>`;
              })
              .join("")}
          </div>

          <div class="mm-tier mm-tier-days">
            ${
              activeWeek.lessons.length === 0
                ? `<div class="mm-break-badge">Holiday Break · Jan 8–18</div>`
                : activeWeek.lessons
                    .map((d) => {
                      const done = getDP(d.day_id).completed;
                      const sel = d.day_id === state.activeDayId;
                      return `
                        <button type="button" class="mm-node mm-day-node${done ? " is-done" : ""}${sel ? " is-selected" : ""}" data-open-day="${d.day_id}" data-open-page="learn">
                          <span class="mm-day-pill">D${d.day_number}</span>
                          <span class="mm-day-name">${escapeHtml(shortTopic(d.topic))}</span>
                        </button>`;
                    })
                    .join("")
            }
          </div>
        </div>
      </div>
    `;
  }

  function drawMindMapLines() {
    const canvas = qs("mmCanvas");
    const svg = qs("mmSvg");
    if (!canvas || !svg) return;
    const c = canvas.getBoundingClientRect();
    if (!c.width || !c.height) return;
    svg.setAttribute("viewBox", `0 0 ${c.width} ${c.height}`);
    svg.setAttribute("width", String(c.width));
    svg.setAttribute("height", String(c.height));

    const out = [];
    const connect = (from, to, cls) => {
      if (!from || !to) return;
      const a = from.getBoundingClientRect();
      const b = to.getBoundingClientRect();
      const x1 = a.left + a.width / 2 - c.left;
      const y1 = a.bottom - c.top;
      const x2 = b.left + b.width / 2 - c.left;
      const y2 = b.top - c.top;
      const my = (y1 + y2) / 2;
      out.push(`<path class="mm-curve ${cls}" d="M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${x1.toFixed(1)} ${my.toFixed(1)}, ${x2.toFixed(1)} ${my.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}" />`);
    };

    const root = canvas.querySelector(".mm-root-pill");
    const actM = canvas.querySelector(".mm-month-btn.is-active");
    const actW = canvas.querySelector(".mm-week-btn.is-active");
    canvas.querySelectorAll(".mm-month-btn").forEach((el) => connect(root, el, el.classList.contains("is-active") ? "is-act" : ""));
    canvas.querySelectorAll(".mm-week-btn").forEach((el) => connect(actM, el, el.classList.contains("is-active") ? "is-act-w" : ""));
    canvas.querySelectorAll(".mm-day-node").forEach((el) => connect(actW, el, el.classList.contains("is-done") ? "is-done" : "is-day"));
    svg.innerHTML = out.join("");
  }

  function renderMindMapPage() {
    return `
      <div class="page-container">
        <header class="page-header">
          <h1 class="page-title">Curriculum Mind Map</h1>
          <p class="page-subtitle">Pick a month chapter → pick a week → click any day topic to start learning.</p>
        </header>
        ${buildMindMapMarkup()}
      </div>
    `;
  }
  function renderCalendar() {
    const sched = state.data.metadata.monthly_schedule || [];
    const modules = [...new Set(state.data.days.map((d) => d.module))];
    const q = state.calSearch.trim().toLowerCase();

    const filtered = state.data.days.filter((d) => {
      if (state.calMonth !== "all" && String(d.month_index) !== state.calMonth) return false;
      if (state.calModule !== "all" && d.module !== state.calModule) return false;
      if (state.calStatus !== "all") {
        const dp = getDP(d.day_id);
        const st = dp.completed ? "completed" : dp.learn || dp.watch || dp.practice || dp.research || dp.revision ? "in_progress" : "incomplete";
        if (st !== state.calStatus) return false;
      }
      if (q) {
        const hay = `${d.day_number} ${d.topic} ${d.module} ${d.date}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    let bodyHtml = "";
    if (state.calMode === "mindmap") {
      bodyHtml = buildMindMapMarkup();
    } else if (state.calMode === "grid") {
      const months = state.calMonth === "all" ? Array.from({ length: 12 }, (_, i) => i + 1) : [Number(state.calMonth)];
      const byDate = new Map(filtered.map((d) => [d.date, d]));
      const hb = state.data.metadata.holiday_break;
      const wds = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

      bodyHtml = months
        .map((mIdx) => {
          const meta = sched.find((x) => x.month_index === mIdx);
          const total = new Date(Date.UTC(2027, mIdx, 0)).getUTCDate();
          const first = new Date(Date.UTC(2027, mIdx - 1, 1)).getUTCDay();
          let cells = wds.map((w) => `<div class="cal-weekday">${w}</div>`).join("");
          for (let i = 0; i < first; i++) cells += `<div class="cal-cell is-empty"></div>`;
          for (let dayNum = 1; dayNum <= total; dayNum++) {
            const iso = `2027-${String(mIdx).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
            if (hb && iso >= hb.start && iso <= hb.end) {
              cells += `<div class="cal-cell is-holiday"><div class="cal-date">${dayNum}</div><span class="cal-holiday-lbl">Break</span></div>`;
            } else if (byDate.has(iso)) {
              const lesson = byDate.get(iso);
              const done = getDP(lesson.day_id).completed;
              const sel = lesson.day_id === state.activeDayId;
              cells += `<button type="button" class="cal-cell is-lesson${done ? " is-done" : ""}${sel ? " is-selected" : ""}" data-open-day="${lesson.day_id}" data-open-page="learn">
                          <div class="cal-date"><span>${dayNum}</span><span>D${lesson.day_number}</span></div>
                          <span class="cal-topic">${escapeHtml(lesson.topic)}</span>
                        </button>`;
            } else {
              cells += `<div class="cal-cell is-rest"><div class="cal-date">${dayNum}</div></div>`;
            }
          }
          return `<div style="margin-bottom:28px;"><h2 class="section-title" style="margin-bottom:12px;">${escapeHtml(meta.month)} 2027</h2><div class="cal-grid">${cells}</div></div>`;
        })
        .join("");
    } else {
      bodyHtml = filtered.length
        ? `<div class="lesson-list">
             ${filtered
               .map((d) => {
                 const dp = getDP(d.day_id);
                 const sel = d.day_id === state.activeDayId;
                 return `
                 <div class="lesson-row${dp.completed ? " is-done" : ""}${sel ? " is-selected" : ""}">
                   <button type="button" class="lr-check-btn${dp.completed ? " is-checked" : ""}" data-toggle-day="${d.day_id}" title="${dp.completed ? "Unmark" : "Mark"} Day ${d.day_number} complete" aria-label="${dp.completed ? "Unmark" : "Mark"} Day ${d.day_number} complete">${dp.completed ? "✓" : ""}</button>
                   <button type="button" class="lr-main-btn" data-open-day="${d.day_id}" data-open-page="learn">
                     <div class="lr-left">
                       <span class="lr-day">Day ${String(d.day_number).padStart(3, "0")}</span>
                       <div style="min-width:0;">
                         <div class="lr-title">${escapeHtml(d.topic)}</div>
                         <div class="lr-meta">${escapeHtml(formatDate(d.date))} · ${escapeHtml(d.module)}</div>
                       </div>
                     </div>
                     <div class="lr-dots" aria-label="Module progress">
                       <span class="lr-dot${dp.learn ? " on-l" : ""}" title="Learn"></span>
                       <span class="lr-dot${dp.watch ? " on-w" : ""}" title="Watch"></span>
                       <span class="lr-dot${dp.practice ? " on-p" : ""}" title="Practice"></span>
                       <span class="lr-dot${dp.research ? " on-r" : ""}" title="Research"></span>
                       <span class="lr-dot${dp.revision ? " on-v" : ""}" title="Revision"></span>
                     </div>
                   </button>
                 </div>`;
               })
               .join("")}
           </div>`
        : `<div class="state-box"><h3>No matching lessons</h3><p>Try clearing your search or switching month filters.</p><button type="button" class="btn btn-primary" data-clear-cal="1">Show All Days</button></div>`;
    }

    return `
      <div class="page-container">
        <header class="page-header">
          <h1 class="page-title">2027 Learning Calendar</h1>
          <p class="page-subtitle">300 lessons across 12 months · Holiday break preserved Jan 8–18, 2027</p>
        </header>

        <div class="cal-toolbar">
          <input id="calSearchInput" class="cal-search" type="search" autocomplete="off" value="${escapeHtml(state.calSearch)}" placeholder="Search any topic or day…" />
          <select id="calModuleSelect" class="cal-select" autocomplete="off">
            <option value="all"${state.calModule === "all" ? " selected" : ""}>All Chapters</option>
            ${modules.map((m) => `<option value="${escapeHtml(m)}"${state.calModule === m ? " selected" : ""}>${escapeHtml(m)}</option>`).join("")}
          </select>
          <select id="calStatusSelect" class="cal-select" autocomplete="off">
            <option value="all"${state.calStatus === "all" ? " selected" : ""}>All Status</option>
            <option value="incomplete"${state.calStatus === "incomplete" ? " selected" : ""}>Not Started</option>
            <option value="in_progress"${state.calStatus === "in_progress" ? " selected" : ""}>In Progress</option>
            <option value="completed"${state.calStatus === "completed" ? " selected" : ""}>Completed</option>
          </select>
          <div class="view-pills" role="group" aria-label="Calendar view">
            <button type="button" class="view-pill${state.calMode === "list" ? " is-active" : ""}" data-cal-mode="list">List</button>
            <button type="button" class="view-pill${state.calMode === "grid" ? " is-active" : ""}" data-cal-mode="grid">Grid</button>
            <button type="button" class="view-pill${state.calMode === "mindmap" ? " is-active" : ""}" data-cal-mode="mindmap">Mind Map</button>
          </div>
        </div>

        ${
          state.calMode !== "mindmap"
            ? `<div class="month-tabs">
                 ${sched
                   .map((m) => `<button type="button" class="month-tab${state.calMonth === String(m.month_index) ? " is-active" : ""}" data-cal-month="${m.month_index}">${escapeHtml(m.month.slice(0, 3))} (${m.learning_days})</button>`)
                   .join("")}
                 <button type="button" class="month-tab${state.calMonth === "all" ? " is-active" : ""}" data-cal-month="all">All Year</button>
               </div>`
            : ""
        }

        ${bodyHtml}
      </div>
    `;
  }

  function renderProgress() {
    const s = computeStats();
    const pct = s.total ? Math.round((s.done / s.total) * 100) : 0;
    const circ = 2 * Math.PI * 52;
    const offset = circ - (pct / 100) * circ;
    const sched = state.data.metadata.monthly_schedule || [];

    const modBars = [
      ["Learn (30m/day)", s.learn, "var(--learn)"],
      ["Watch (20m/day)", s.watch, "var(--watch)"],
      ["Practice (50m/day)", s.practice, "var(--practice)"],
      ["Research (10m/day)", s.research, "var(--research)"],
      ["Revision (10m/day)", s.revision, "var(--revision)"],
    ];

    return `
      <div class="page-container">
        <header class="page-header">
          <h1 class="page-title">Your Progress</h1>
          <p class="page-subtitle">Consistent 2-hour days add up fast. Every completed lesson is saved automatically in your browser.</p>
        </header>

        <section class="prog-hero">
          <div class="ring-wrap">
            <svg class="ring-svg" viewBox="0 0 128 128" width="128" height="128">
              <circle class="ring-bg" cx="64" cy="64" r="52" />
              <circle class="ring-fg" cx="64" cy="64" r="52" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}" />
            </svg>
            <span class="ring-val">${pct}%</span>
          </div>
          <div>
            <h2 class="section-title">${s.done} of ${s.total} days completed</h2>
            <p class="page-subtitle">Best streak: <strong>🔥 ${s.streak} ${s.streak === 1 ? "day" : "days"}</strong> · Total study target: 600 hours (300 × 2h)</p>
          </div>
        </section>

        <section class="card" style="margin-bottom:24px;">
          <h2 class="section-title" style="margin-bottom:18px;">By Learning Module</h2>
          ${modBars
            .map(([lbl, cnt, col]) => `
              <div class="bar-row">
                <div class="bar-row-head"><span>${lbl}</span><span>${cnt} / 300</span></div>
                <div class="bar-track"><div class="bar-fill" style="width:${Math.round((cnt / 300) * 100)}%;background:${col};"></div></div>
              </div>`)
            .join("")}
        </section>

        <h2 class="section-title" style="margin-bottom:14px;">By Month</h2>
        <div class="months-prog-grid">
          ${sched
            .map((m) => {
              const ms = s.perMonth[m.month_index];
              const mp = ms.total ? Math.round((ms.done / ms.total) * 100) : 0;
              return `
                <button type="button" class="mp-card" data-jump-month="${m.month_index}">
                  <div class="mp-top"><span>${escapeHtml(m.month)}</span><span>${ms.done}/${ms.total}</span></div>
                  <div class="bar-track"><div class="bar-fill" style="width:${mp}%;"></div></div>
                  <span class="mp-sub">${escapeHtml(MONTH_CHAPTERS[m.month_index])}</span>
                </button>`;
            })
            .join("")}
        </div>

        <section class="backup-bar">
          <div>
            <h3 class="sub-title">Backup &amp; Restore</h3>
            <p class="support-text" style="margin:4px 0 0;">Export your progress anytime as a JSON file.</p>
          </div>
          <div class="backup-actions">
            <button type="button" class="btn" id="exportBtn">Export JSON</button>
            <button type="button" class="btn" id="importBtn">Import JSON</button>
            <button type="button" class="btn btn-ghost" style="color:var(--watch);" id="resetBtn">Reset Progress</button>
          </div>
        </section>
      </div>
    `;
  }

  function renderCurrentPage() {
    if (!state.data) return;
    let html = "";
    switch (state.page) {
      case "calendar": html = renderCalendar(); break;
      case "mindmap": html = renderMindMapPage(); break;
      case "learn": html = renderLearn(); break;
      case "watch": html = renderWatch(); break;
      case "practice": html = renderPractice(); break;
      case "research": html = renderResearch(); break;
      case "revision": html = renderRevision(); break;
      case "progress": html = renderProgress(); break;
      default: html = renderDashboard();
    }
    els.pageViewport.innerHTML = html;
    if (state.page === "mindmap" || (state.page === "calendar" && state.calMode === "mindmap")) {
      requestAnimationFrame(drawMindMapLines);
    }
  }

  function showLoadError(err) {
    console.error("Curriculum load error:", err);
    els.pageViewport.innerHTML = `
      <div class="page-container-read">
        <div class="state-box" role="alert">
          <h3>Could not load curriculum data</h3>
          <p>${escapeHtml(err && err.message ? err.message : String(err))}</p>
          <p class="support-text">Expected files: <code>data/curriculum-2027.json</code> and <code>data/curriculum-data.js</code>.</p>
          <button type="button" class="btn btn-primary" onclick="location.reload()">Retry</button>
        </div>
      </div>`;
  }

  /* ---------- Backup Export / Import ---------- */
  function exportProgress() {
    const payload = { app: "ai-engineer-calendar-2027", exportedAt: new Date().toISOString(), progress: state.progress };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ai-engineer-calendar-2027-progress.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("Progress exported as JSON.");
  }

  function importProgress(file) {
    const r = new FileReader();
    r.onload = () => {
      try {
        const parsed = JSON.parse(String(r.result || "{}"));
        const incoming = parsed.progress || parsed;
        if (!incoming || !incoming.days || typeof incoming.days !== "object") throw new Error("Invalid file format.");
        state.progress = { version: 1, days: incoming.days, lastCompletedDayId: incoming.lastCompletedDayId || null, updatedAt: new Date().toISOString() };
        saveProgress();
        renderChrome();
        renderCurrentPage();
        showToast("Progress imported.");
      } catch (e) {
        showToast(`Import failed: ${e.message}`);
      }
    };
    r.readAsText(file);
  }

  /* ---------- Events ---------- */
  function bindEvents() {
    els.themeToggle.addEventListener("click", toggleTheme);
    els.menuBtn.addEventListener("click", openDrawer);
    els.sidebarCloseBtn.addEventListener("click", closeDrawer);
    els.drawerBackdrop.addEventListener("click", closeDrawer);

    els.sideNav.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-page]");
      if (btn) navigate(btn.getAttribute("data-page"));
    });
    els.mobileBottomNav.addEventListener("click", (e) => {
      if (e.target.closest("#mobileMoreBtn")) { openDrawer(); return; }
      const btn = e.target.closest("[data-page]");
      if (btn) navigate(btn.getAttribute("data-page"));
    });

    els.topbarDayPill.addEventListener("click", () => {
      const d = getDayById(state.activeDayId);
      els.jumpDayInput.value = String(d.day_number);
      els.jumpModal.hidden = false;
      setTimeout(() => { els.jumpDayInput.focus(); els.jumpDayInput.select(); }, 30);
    });
    els.jumpCancelBtn.addEventListener("click", () => { els.jumpModal.hidden = true; });
    els.jumpDayForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const num = parseInt(els.jumpDayInput.value, 10);
      if (num >= 1 && num <= state.data.days.length) {
        const target = state.data.days[num - 1];
        setActiveDay(target.day_id);
        els.jumpModal.hidden = true;
        renderChrome();
        renderCurrentPage();
        showToast(`Opened Day ${num}`);
      } else {
        showToast("Enter a day between 1 and 300.");
      }
    });

    els.prevDayTopBtn.addEventListener("click", () => {
      const d = getDayById(state.activeDayId);
      if (d.day_number > 1) {
        setActiveDay(state.data.days[d.day_number - 2].day_id);
        renderChrome();
        renderCurrentPage();
      }
    });
    els.nextDayTopBtn.addEventListener("click", () => {
      const d = getDayById(state.activeDayId);
      if (d.day_number < state.data.days.length) {
        setActiveDay(state.data.days[d.day_number].day_id);
        renderChrome();
        renderCurrentPage();
      }
    });
    els.resumeTopBtn.addEventListener("click", () => {
      const next = getNextIncompleteDay();
      setActiveDay(next.day_id);
      navigate("dashboard");
      showToast(`Resumed Day ${next.day_number}`);
    });

    // Delegated page interactions
    els.pageViewport.addEventListener("click", (e) => {
      const go = e.target.closest("[data-go]");
      if (go) { navigate(go.getAttribute("data-go")); return; }

      const openDay = e.target.closest("[data-open-day]");
      if (openDay) {
        navigate(openDay.getAttribute("data-open-page") || "learn", { dayId: openDay.getAttribute("data-open-day") });
        return;
      }

      const quickMod = e.target.closest("[data-quick-mod]");
      if (quickMod) {
        const key = quickMod.getAttribute("data-quick-mod");
        updateModule(state.activeDayId, key, !getDP(state.activeDayId)[key]);
        return;
      }

      const toggleDayBtn = e.target.closest("[data-toggle-day]");
      if (toggleDayBtn) {
        const did = toggleDayBtn.getAttribute("data-toggle-day");
        toggleFullDay(did, !getDP(did).completed);
        return;
      }

      const timerToggle = e.target.closest("[data-timer-toggle]");
      if (timerToggle) {
        toggleTimer(timerToggle.getAttribute("data-timer-toggle"), Number(timerToggle.getAttribute("data-timer-min")));
        return;
      }

      const timerReset = e.target.closest("[data-timer-reset]");
      if (timerReset) {
        resetTimer(timerReset.getAttribute("data-timer-reset"), Number(timerReset.getAttribute("data-timer-min")));
        return;
      }

      const copyBtn = e.target.closest("[data-copy-src]");
      if (copyBtn) {
        const srcEl = qs(copyBtn.getAttribute("data-copy-src"));
        if (srcEl) copyText(srcEl.textContent || "", "Code");
        return;
      }

      const copyUrlBtn = e.target.closest("[data-copy-url]");
      if (copyUrlBtn) {
        copyText(copyUrlBtn.getAttribute("data-copy-url") || "", "Brave YouTube link");
        return;
      }

      const playBtn = e.target.closest("[data-play-embed]");
      if (playBtn) {
        const vidId = playBtn.getAttribute("data-play-embed");
        const title = playBtn.getAttribute("data-play-title") || "YouTube tutorial";
        const wrap = qs("videoStageWrap");
        if (wrap && vidId) {
          wrap.innerHTML = `<iframe class="video-embed-frame" src="https://www.youtube-nocookie.com/embed/${vidId}?autoplay=1&rel=0&modestbranding=1" title="${escapeHtml(title)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`;
          showToast("Playing inline (privacy-enhanced player).");
        }
        return;
      }

      const modBtn = e.target.closest("[data-toggle-mod]");
      if (modBtn) {
        const key = modBtn.getAttribute("data-toggle-mod");
        const cur = getDP(state.activeDayId)[key];
        updateModule(state.activeDayId, key, !cur);
        return;
      }

      const stepTab = e.target.closest("[data-practice-step]");
      if (stepTab) {
        state.practiceStep = Number(stepTab.getAttribute("data-practice-step"));
        renderCurrentPage();
        return;
      }

      const stepDone = e.target.closest("[data-step-done]");
      if (stepDone) {
        togglePracticeStepDone(state.activeDayId, stepDone.getAttribute("data-step-done"));
        return;
      }

      const selfBtn = e.target.closest("[data-self]");
      if (selfBtn) {
        setSelfCheck(state.activeDayId, selfBtn.getAttribute("data-self"));
        return;
      }

      const cmBtn = e.target.closest("[data-cal-mode]");
      if (cmBtn) {
        state.calMode = cmBtn.getAttribute("data-cal-mode");
        renderCurrentPage();
        return;
      }

      const mBtn = e.target.closest("[data-cal-month]");
      if (mBtn) {
        state.calMonth = mBtn.getAttribute("data-cal-month");
        if (state.calMonth !== "all") {
          const mn = Number(state.calMonth);
          if (state.calModule !== "all" && !state.data.days.some((d) => d.month_index === mn && d.module === state.calModule)) {
            state.calModule = "all";
          }
        }
        renderCurrentPage();
        return;
      }

      const mmM = e.target.closest("[data-mm-month]");
      if (mmM) { state.mmMonth = Number(mmM.getAttribute("data-mm-month")); state.mmWeek = 0; renderCurrentPage(); return; }

      const mmW = e.target.closest("[data-mm-week]");
      if (mmW) { state.mmWeek = Number(mmW.getAttribute("data-mm-week")); renderCurrentPage(); return; }

      const jumpM = e.target.closest("[data-jump-month]");
      if (jumpM) {
        state.calMonth = jumpM.getAttribute("data-jump-month");
        state.calMode = "list";
        navigate("calendar");
        return;
      }

      if (e.target.closest("[data-clear-cal]")) {
        state.calSearch = ""; state.calModule = "all"; state.calStatus = "all"; state.calMonth = "all";
        renderCurrentPage();
        return;
      }

      if (e.target.closest("#exportBtn")) { exportProgress(); return; }
      if (e.target.closest("#importBtn")) { els.importProgressInput.click(); return; }
      if (e.target.closest("#resetBtn")) { els.confirmModal.hidden = false; return; }
    });

    // Calendar search/filter & Revision notes
    let notesTimer = null;
    els.pageViewport.addEventListener("input", (e) => {
      if (e.target.id === "calSearchInput") {
        const pos = e.target.selectionStart;
        state.calSearch = e.target.value;
        renderCurrentPage();
        const inp = qs("calSearchInput");
        if (inp) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch (_) {} }
        return;
      }
      if (e.target.id === "dayNotesArea") {
        clearTimeout(notesTimer);
        notesTimer = setTimeout(() => setNotes(state.activeDayId, e.target.value), 250);
        return;
      }
      if (e.target.id === "practiceScratchArea") {
        const stepId = e.target.getAttribute("data-scratch-step");
        clearTimeout(notesTimer);
        notesTimer = setTimeout(() => setScratch(state.activeDayId, stepId, e.target.value), 250);
      }
    });

    els.pageViewport.addEventListener("change", (e) => {
      if (e.target.id === "calModuleSelect") {
        state.calModule = e.target.value;
        if (state.calModule !== "all" && state.calMonth !== "all") {
          const mn = Number(state.calMonth);
          if (!state.data.days.some((d) => d.month_index === mn && d.module === state.calModule)) {
            state.calMonth = "all";
          }
        }
        renderCurrentPage();
      } else if (e.target.id === "calStatusSelect") {
        state.calStatus = e.target.value;
        renderCurrentPage();
      }
    });

    els.importProgressInput.addEventListener("change", (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) importProgress(f);
      e.target.value = "";
    });

    els.confirmCancelBtn.addEventListener("click", () => { els.confirmModal.hidden = true; });
    els.confirmOkBtn.addEventListener("click", () => {
      state.progress = { version: 1, days: {}, lastCompletedDayId: null, updatedAt: new Date().toISOString() };
      saveProgress();
      els.confirmModal.hidden = true;
      renderChrome();
      renderCurrentPage();
      showToast("Progress cleared.");
    });

    window.addEventListener("hashchange", () => {
      const h = location.hash.replace("#", "").toLowerCase();
      if (PAGES.includes(h) && h !== state.page) {
        state.page = h;
        renderChrome();
        renderCurrentPage();
      }
    });

    let rz;
    window.addEventListener("resize", () => {
      clearTimeout(rz);
      rz = setTimeout(drawMindMapLines, 80);
    });

    // Global keyboard shortcuts
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeDrawer();
        if (els.confirmModal) els.confirmModal.hidden = true;
        if (els.jumpModal) els.jumpModal.hidden = true;
        return;
      }
      const tag = (document.activeElement && document.activeElement.tagName) || "";
      if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
      if (e.key === "ArrowLeft") {
        const d = getDayById(state.activeDayId);
        if (d.day_number > 1) { setActiveDay(state.data.days[d.day_number - 2].day_id); renderChrome(); renderCurrentPage(); }
      } else if (e.key === "ArrowRight") {
        const d = getDayById(state.activeDayId);
        if (d.day_number < state.data.days.length) { setActiveDay(state.data.days[d.day_number].day_id); renderChrome(); renderCurrentPage(); }
      } else if (state.page === "practice" && ["1", "2", "3"].includes(e.key)) {
        state.practiceStep = Number(e.key) - 1;
        renderCurrentPage();
      }
    });
  }

  async function init() {
    [
      "sidebar", "sidebarCloseBtn", "sidebarActiveTitle", "sideNav",
      "navMetaLearn", "navMetaWatch", "navMetaPractice", "navMetaResearch", "navMetaRevision",
      "themeToggle", "themeIcon", "themeLabel", "drawerBackdrop",
      "menuBtn", "topbarCrumb", "prevDayTopBtn", "topbarDayPill", "nextDayTopBtn", "resumeTopBtn",
      "pageViewport", "mobileBottomNav", "confirmModal", "confirmCancelBtn", "confirmOkBtn",
      "jumpModal", "jumpDayForm", "jumpDayInput", "jumpCancelBtn",
      "importProgressInput", "toast",
    ].forEach((id) => { els[id] = qs(id); });

    loadTheme();
    loadProgress();

    try {
      state.data = await loadCurriculum();
    } catch (err) {
      showLoadError(err);
      return;
    }

    if (!state.data.days.some((d) => d.day_id === state.activeDayId)) {
      state.activeDayId = state.data.days[0].day_id;
    }
    const curDay = getDayById(state.activeDayId);
    state.calMonth = String(curDay.month_index);
    state.mmMonth = curDay.month_index;

    const hashPage = location.hash.replace("#", "").toLowerCase();
    if (PAGES.includes(hashPage)) state.page = hashPage;

    bindEvents();
    renderChrome();
    renderCurrentPage();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
