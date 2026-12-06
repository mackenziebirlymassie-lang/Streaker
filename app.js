(() => {
  const STORAGE_KEY = "streaker_v1_state";
  const MAX_ACTIVE_HABITS = 10;
  const LEVEL_COLORS = ["#1b1f25", "#1e3e52", "#2e6f95", "#78cbeb", "#d4f1ff"];
  const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function toLocalISODate(date) {
    const y = date.getFullYear();
    const m = pad2(date.getMonth() + 1);
    const d = pad2(date.getDate());
    return `${y}-${m}-${d}`;
  }

  function addDays(date, delta) {
    const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + delta);
    return next;
  }

  function createDefaultState() {
    const today = new Date();
    const yesterday = toLocalISODate(addDays(today, -1));
    const twoDaysAgo = toLocalISODate(addDays(today, -2));
    const todayIso = toLocalISODate(today);

    return {
      settings: {
        theme: "obsidian-ice",
        weekStart: "Monday",
        dailyMinuteGoal: 120,
        restDays: [0]
      },
      habits: [
        { id: "hab_01", name: "Deep Coding", targetMinutes: 90, archived: false },
        { id: "hab_02", name: "Algorithm Practice", targetMinutes: 30, archived: false },
        { id: "hab_03", name: "System Design Reading", targetMinutes: 0, archived: false }
      ],
      logs: {
        [twoDaysAgo]: {
          minutesByHabit: { hab_01: 60, hab_02: 30 },
          completedHabitIds: ["hab_01", "hab_02"],
          note: "Set up project architecture and core state."
        },
        [yesterday]: {
          minutesByHabit: { hab_01: 105, hab_02: 30 },
          completedHabitIds: ["hab_01", "hab_02", "hab_03"],
          note: "Completed SVG grid rendering and tooltip positioning."
        },
        [todayIso]: {
          minutesByHabit: { hab_01: 45 },
          completedHabitIds: [],
          note: ""
        }
      }
    };
  }

  function isPlainObject(v) {
    return Boolean(v) && typeof v === "object" && !Array.isArray(v);
  }

  function isValidState(candidate) {
    return (
      isPlainObject(candidate) &&
      isPlainObject(candidate.settings) &&
      Array.isArray(candidate.habits) &&
      isPlainObject(candidate.logs)
    );
  }

  function normalizeState(candidate) {
    const s = candidate.settings;
    const goalNum = Number(s.dailyMinuteGoal);
    const rawRest = Array.isArray(s.restDays) ? s.restDays : [0];
    const restDays = [];
    rawRest.forEach((d) => {
      const n = Number(d);
      if (Number.isInteger(n) && n >= 0 && n <= 6 && restDays.indexOf(n) === -1) {
        restDays.push(n);
      }
    });

    const seenIds = Object.create(null);
    const habits = [];
    candidate.habits.forEach((h) => {
      if (!isPlainObject(h)) return;
      const id = typeof h.id === "string" ? h.id.trim() : "";
      const name = typeof h.name === "string" ? h.name.trim() : "";
      if (!id || !name || seenIds[id]) return;
      seenIds[id] = true;
      const targetNum = Number(h.targetMinutes);
      habits.push({
        id,
        name,
        targetMinutes: Number.isFinite(targetNum) && targetNum >= 0 ? targetNum : 0,
        archived: Boolean(h.archived)
      });
    });

    const logs = {};
    Object.keys(candidate.logs).forEach((iso) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
      const rawLog = candidate.logs[iso];
      if (!isPlainObject(rawLog)) return;
      const minutesByHabit = {};
      if (isPlainObject(rawLog.minutesByHabit)) {
        Object.keys(rawLog.minutesByHabit).forEach((hid) => {
          const m = Number(rawLog.minutesByHabit[hid]);
          if (Number.isFinite(m) && m >= 0) minutesByHabit[hid] = m;
        });
      }
      const completedHabitIds = Array.isArray(rawLog.completedHabitIds)
        ? rawLog.completedHabitIds.filter((id) => typeof id === "string" && id.trim().length > 0)
        : [];
      logs[iso] = {
        minutesByHabit,
        completedHabitIds,
        note: typeof rawLog.note === "string" ? rawLog.note : ""
      };
    });

    return {
      settings: {
        theme: typeof s.theme === "string" && s.theme ? s.theme : "warm-daylight",
        weekStart: s.weekStart === "Sunday" ? "Sunday" : "Monday",
        dailyMinuteGoal: Number.isFinite(goalNum) && goalNum > 0 ? goalNum : 120,
        restDays
      },
      habits,
      logs
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      return isValidState(parsed) ? normalizeState(parsed) : createDefaultState();
    } catch (err) {
      return createDefaultState();
    }
  }

  let state = loadState();
  let selectedDate = toLocalISODate(new Date());
  let activeTimeframe = "rolling";
  let activeHabitFilter = "all";
  let noteSaveTimer = null;
  let lastInspectorDate = null;

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.error("Failed to save Streaker state:", err);
    }
  }

  function getActiveHabits() {
    return state.habits.filter((h) => !h.archived);
  }

  function getDayMetrics(isoDate, habitFilter = "all") {
    const log = state.logs[isoDate];
    if (!log) {
      return { totalMinutes: 0, completedCount: 0, totalHabits: getActiveHabits().length, level: 0, note: "" };
    }

    const activeHabits = getActiveHabits();
    if (habitFilter !== "all") {
      const habit = activeHabits.find((h) => h.id === habitFilter);
      const mins = (log.minutesByHabit && log.minutesByHabit[habitFilter]) || 0;
      const done = Array.isArray(log.completedHabitIds) && log.completedHabitIds.includes(habitFilter);
      const target = habit && habit.targetMinutes > 0 ? habit.targetMinutes : 30;
      const ratio = done ? 1 : mins / target;
      return {
        totalMinutes: mins,
        completedCount: done ? 1 : 0,
        totalHabits: 1,
        level: ratioToLevel(ratio),
        note: log.note || ""
      };
    }

    const minutesMap = log.minutesByHabit || {};
    const totalMinutes = Object.keys(minutesMap).reduce((sum, key) => sum + (Number(minutesMap[key]) || 0), 0);
    const activeMap = Object.create(null);
    activeHabits.forEach((h) => {
      activeMap[h.id] = true;
    });
    const seenDone = Object.create(null);
    let completedCount = 0;
    if (Array.isArray(log.completedHabitIds)) {
      log.completedHabitIds.forEach((id) => {
        if (activeMap[id] && !seenDone[id]) {
          seenDone[id] = true;
          completedCount++;
        }
      });
    }
    const goal = Math.max(1, Number(state.settings.dailyMinuteGoal) || 120);
    const habitCount = Math.max(1, activeHabits.length);
    const ratio = Math.max(totalMinutes / goal, completedCount / habitCount);

    return {
      totalMinutes,
      completedCount,
      totalHabits: activeHabits.length,
      level: ratioToLevel(ratio),
      note: log.note || ""
    };
  }

  function ratioToLevel(ratio) {
    if (ratio <= 0) return 0;
    if (ratio < 0.25) return 1;
    if (ratio < 0.5) return 2;
    if (ratio < 0.8) return 3;
    return 4;
  }

  function isRestDay(date) {
    const restDays = Array.isArray(state.settings.restDays) ? state.settings.restDays : [];
    return restDays.includes(date.getDay());
  }

  function computeStreaks(habitFilter = "all") {
    const today = new Date();
    const todayIso = toLocalISODate(today);

    // Current streak: walk backwards from today (or yesterday if today has 0 activity)
    let currentStreak = 0;
    let cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (getDayMetrics(todayIso, habitFilter).level === 0 && !isRestDay(cursor)) {
      cursor = addDays(cursor, -1);
    }

    for (let i = 0; i < 730; i++) {
      const iso = toLocalISODate(cursor);
      const metrics = getDayMetrics(iso, habitFilter);
      if (metrics.level >= 1) {
        currentStreak++;
      } else if (isRestDay(cursor)) {
        // Rest day preserves streak without incrementing
      } else {
        break;
      }
      cursor = addDays(cursor, -1);
    }

    // Longest streak & yearly totals across visible range
    const dates = getVisibleDateRange();
    let longestStreak = 0;
    let running = 0;
    let activeDays = 0;
    let totalMinutes = 0;

    for (const d of dates) {
      const iso = toLocalISODate(d);
      const metrics = getDayMetrics(iso, habitFilter);
      totalMinutes += metrics.totalMinutes;
      if (metrics.level >= 1) {
        activeDays++;
        running++;
        if (running > longestStreak) longestStreak = running;
      } else if (!isRestDay(d)) {
        running = 0;
      }
    }

    return {
      currentStreak,
      longestStreak: activeTimeframe === "rolling" ? Math.max(longestStreak, currentStreak) : longestStreak,
      totalHours: (totalMinutes / 60).toFixed(1),
      activeDays
    };
  }

  function getVisibleDateRange() {
    const today = new Date();
    let start;
    let end;

    if (activeTimeframe === "rolling") {
      end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      start = addDays(end, -364);
    } else {
      const year = Number(activeTimeframe);
      start = new Date(year, 0, 1);
      end = new Date(year, 11, 31);
    }

    const dates = [];
    let cur = new Date(start.getTime());
    while (cur <= end) {
      dates.push(new Date(cur.getTime()));
      cur = addDays(cur, 1);
    }
    return dates;
  }

  function renderHeatmap() {
    const svg = document.getElementById("heatmapSvg");
    const dates = getVisibleDateRange();
    const weekStartMonday = state.settings.weekStart === "Monday";

    const cellSize = 12;
    const gap = 3;
    const step = cellSize + gap;
    const leftPad = 30;
    const topPad = 20;

    const firstDay = dates[0];
    const startOffset = weekStartMonday ? (firstDay.getDay() + 6) % 7 : firstDay.getDay();
    const totalCells = startOffset + dates.length;
    const numWeeks = Math.ceil(totalCells / 7);

    const width = leftPad + numWeeks * step + 8;
    const height = topPad + 7 * step + 8;
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);

    const parts = [];
    const dayLabels = weekStartMonday ? ["Mon", "", "Wed", "", "Fri", "", "Sun"] : ["Sun", "", "Tue", "", "Thu", "", "Sat"];
    dayLabels.forEach((label, row) => {
      if (label) {
        parts.push(`<text x="0" y="${topPad + row * step + 10}" class="heatmap-label">${label}</text>`);
      }
    });

    let lastMonth = -1;
    dates.forEach((date, idx) => {
      const gridIndex = startOffset + idx;
      const col = Math.floor(gridIndex / 7);
      const row = gridIndex % 7;
      const x = leftPad + col * step;
      const y = topPad + row * step;
      const iso = toLocalISODate(date);
      const metrics = getDayMetrics(iso, activeHabitFilter);
      const fill = LEVEL_COLORS[metrics.level];
      const selectedClass = iso === selectedDate ? " is-selected" : "";

      if (date.getMonth() !== lastMonth && row === 0) {
        lastMonth = date.getMonth();
        parts.push(`<text x="${x}" y="12" class="heatmap-label">${MONTH_NAMES[lastMonth]}</text>`);
      }

      parts.push(
        `<rect class="heatmap-cell${selectedClass}" data-date="${iso}" x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="3" fill="${fill}" tabindex="0" aria-label="${iso}: ${metrics.totalMinutes} minutes, Level ${metrics.level}"></rect>`
      );
    });

    svg.innerHTML = parts.join("");
    document.getElementById("heatmapRangeLabel").textContent =
      activeTimeframe === "rolling" ? "Rolling 365-day contribution view" : `Calendar Year ${activeTimeframe}`;
  }

  function renderKPIs() {
    const kpis = computeStreaks(activeHabitFilter);
    document.getElementById("kpiCurrentStreak").textContent = kpis.currentStreak;
    document.getElementById("kpiLongestStreak").textContent = kpis.longestStreak;
    document.getElementById("kpiTotalHours").textContent = kpis.totalHours;
    document.getElementById("kpiActiveDays").textContent = kpis.activeDays;
  }

  function renderYearSelect() {
    const select = document.getElementById("yearSelect");
    const currentYear = new Date().getFullYear();
    const yearSet = Object.create(null);
    yearSet[String(currentYear)] = true;
    yearSet[String(currentYear - 1)] = true;

    Object.keys(state.logs).forEach((iso) => {
      if (/^\d{4}-/.test(iso)) yearSet[iso.slice(0, 4)] = true;
    });

    const years = Object.keys(yearSet).sort((a, b) => Number(b) - Number(a));
    select.innerHTML = `<option value="rolling">Rolling 365</option>`;
    years.forEach((yr) => {
      const opt = document.createElement("option");
      opt.value = yr;
      opt.textContent = yr;
      select.appendChild(opt);
    });

    if (activeTimeframe !== "rolling" && !yearSet[activeTimeframe]) {
      activeTimeframe = "rolling";
    }
    select.value = activeTimeframe;
  }

  function renderHabitFilter() {
    const select = document.getElementById("habitFilter");
    const active = getActiveHabits();
    if (activeHabitFilter !== "all" && !active.some((h) => h.id === activeHabitFilter)) {
      activeHabitFilter = "all";
    }
    const prev = activeHabitFilter;
    select.innerHTML = `<option value="all">All Activity</option>`;
    active.forEach((h) => {
      const opt = document.createElement("option");
      opt.value = h.id;
      opt.textContent = h.name;
      select.appendChild(opt);
    });
    select.value = prev;
  }

  function generateHabitId() {
    let id;
    do {
      id = "hab_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
    } while (state.habits.some((h) => h.id === id));
    return id;
  }

  function showManagerStatus(msg) {
    const el = document.getElementById("habitManagerStatus");
    if (!el) return;
    el.textContent = msg || "";
    el.hidden = !msg;
  }

  function renderHabitManager() {
    const list = document.getElementById("manageHabitList");
    if (!list) return;
    list.innerHTML = "";
    const ordered = state.habits.filter((h) => !h.archived).concat(state.habits.filter((h) => h.archived));
    ordered.forEach((h) => {
      const safeId = escapeHtml(h.id);
      const row = document.createElement("form");
      row.className = `manage-habit-row${h.archived ? " is-archived" : ""}`;
      row.dataset.id = h.id;
      row.innerHTML = `
        <input class="field-input" data-role="edit-name" type="text" maxlength="40" value="${escapeHtml(h.name)}" aria-label="Habit name" required>
        <input class="field-input field-input-num mono" data-role="edit-target" type="number" min="0" max="600" value="${h.targetMinutes || 0}" aria-label="Target minutes">
        <div class="manage-habit-actions">
          <button class="time-chip" type="submit">Save</button>
          <button class="time-chip" type="button" data-action="toggle-archive" data-id="${safeId}">${h.archived ? "Restore" : "Archive"}</button>
        </div>
      `;
      list.appendChild(row);
    });
  }

  function ensureDayLog(iso) {
    const existing = state.logs[iso];
    if (!isPlainObject(existing)) {
      state.logs[iso] = { minutesByHabit: {}, completedHabitIds: [], note: "" };
      return state.logs[iso];
    }
    if (!isPlainObject(existing.minutesByHabit)) existing.minutesByHabit = {};
    if (!Array.isArray(existing.completedHabitIds)) existing.completedHabitIds = [];
    if (typeof existing.note !== "string") existing.note = "";
    return existing;
  }

  function renderLogger() {
    const todayIso = toLocalISODate(new Date());
    document.getElementById("loggerDateLabel").textContent =
      selectedDate === todayIso ? `Today (${selectedDate})` : selectedDate;

    const list = document.getElementById("habitList");
    const log = state.logs[selectedDate] || { minutesByHabit: {}, completedHabitIds: [] };
    list.innerHTML = "";

    const active = getActiveHabits();
    if (active.length === 0) {
      list.innerHTML = `<p class="empty-state">No active habits. Open Manage above to add or restore one.</p>`;
      return;
    }

    active.forEach((habit) => {
      const mins = (log.minutesByHabit && log.minutesByHabit[habit.id]) || 0;
      const isDone = Array.isArray(log.completedHabitIds) && log.completedHabitIds.includes(habit.id);

      const iconSvg = isDone
        ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm4.3 7.8l-5 5a1 1 0 0 1-1.4 0l-2.2-2.2a1 1 0 1 1 1.4-1.4l1.5 1.5 4.3-4.3a1 1 0 0 1 1.4 1.4z"></path></svg>`
        : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle></svg>`;

      const safeId = escapeHtml(habit.id);
      const item = document.createElement("div");
      item.className = `habit-item${isDone ? " is-done" : ""}`;
      item.innerHTML = `
        <div class="habit-top">
          <div class="habit-lead">
            <div class="habit-icon-tile">${iconSvg}</div>
            <div class="habit-info">
              <span class="habit-name">${escapeHtml(habit.name)}</span>
              <span class="habit-meta mono">${mins}m logged${habit.targetMinutes ? ` / ${habit.targetMinutes}m target` : ""}</span>
            </div>
          </div>
          <button class="habit-toggle-btn" type="button" data-action="toggle" data-id="${safeId}">
            ${isDone ? "Done" : "Mark Done"}
          </button>
        </div>
        <div class="habit-actions">
          <button class="time-chip" type="button" data-action="add-min" data-id="${safeId}" data-min="15">+15m</button>
          <button class="time-chip" type="button" data-action="add-min" data-id="${safeId}" data-min="30">+30m</button>
          <button class="time-chip" type="button" data-action="add-min" data-id="${safeId}" data-min="60">+60m</button>
          ${mins > 0 ? `<button class="time-chip" type="button" data-action="add-min" data-id="${safeId}" data-min="-15">-15m</button><button class="time-chip" type="button" data-action="clear-min" data-id="${safeId}">Clear</button>` : ""}
          <form class="custom-min-form" data-id="${safeId}">
            <input class="custom-min-input" type="number" min="1" max="600" placeholder="min" aria-label="Custom minutes for ${escapeHtml(habit.name)}">
            <button class="time-chip" type="submit">Add</button>
          </form>
        </div>
      `;
      list.appendChild(item);
    });
  }

  function commitNote(statusText) {
    const input = document.getElementById("dayNoteInput");
    const val = input.value.trim();
    if (!state.logs[selectedDate] && !val) {
      document.getElementById("noteSavedStatus").textContent = statusText;
      return;
    }
    ensureDayLog(selectedDate).note = val;
    saveState();
    document.getElementById("noteSavedStatus").textContent = statusText;
  }

  function flushPendingNote() {
    if (noteSaveTimer) {
      clearTimeout(noteSaveTimer);
      noteSaveTimer = null;
      commitNote("Auto-saved");
    }
  }

  function renderInspector() {
    const metrics = getDayMetrics(selectedDate, "all");
    document.getElementById("inspectorDateTitle").textContent = selectedDate;
    const badgeEl = document.getElementById("inspectorLevelBadge");
    badgeEl.textContent = `Level ${metrics.level}`;
    if (badgeEl.classList) {
      badgeEl.classList.toggle("is-high", metrics.level >= 3);
    }
    document.getElementById("inspectorMinutes").textContent = `${metrics.totalMinutes}m`;
    document.getElementById("inspectorHabitsDone").textContent = `${metrics.completedCount} / ${metrics.totalHabits}`;
    document.getElementById("dayNoteInput").value = metrics.note;

    if (lastInspectorDate !== selectedDate) {
      document.getElementById("noteSavedStatus").textContent = metrics.note ? "Saved locally" : "Auto-saves locally";
      lastInspectorDate = selectedDate;
    }

    const restEnabled = Array.isArray(state.settings.restDays) && state.settings.restDays.includes(0);
    const restBtn = document.getElementById("restDayToggleBtn");
    restBtn.textContent = restEnabled ? "Enabled" : "Disabled";
    restBtn.setAttribute("aria-pressed", String(restEnabled));
  }

  function renderAll() {
    flushPendingNote();
    document.getElementById("weekStartLabel").textContent =
      state.settings.weekStart === "Monday" ? "Mon–Sun" : "Sun–Sat";
    renderYearSelect();
    renderHabitFilter();
    renderHabitManager();
    renderKPIs();
    renderHeatmap();
    renderLogger();
    renderInspector();
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  // Event Listeners
  document.getElementById("yearSelect").addEventListener("change", (e) => {
    activeTimeframe = e.target.value;
    renderAll();
  });

  document.getElementById("habitFilter").addEventListener("change", (e) => {
    activeHabitFilter = e.target.value;
    renderKPIs();
    renderHeatmap();
  });

  document.getElementById("weekStartBtn").addEventListener("click", () => {
    state.settings.weekStart = state.settings.weekStart === "Monday" ? "Sunday" : "Monday";
    saveState();
    renderAll();
  });

  document.getElementById("jumpTodayBtn").addEventListener("click", () => {
    flushPendingNote();
    selectedDate = toLocalISODate(new Date());
    renderAll();
  });

  document.getElementById("restDayToggleBtn").addEventListener("click", () => {
    const restDays = Array.isArray(state.settings.restDays) ? state.settings.restDays : [];
    const hasSunday = restDays.indexOf(0) !== -1;
    state.settings.restDays = hasSunday ? [] : [0];
    saveState();
    renderAll();
  });

  document.getElementById("dayNoteInput").addEventListener("input", () => {
    if (noteSaveTimer) clearTimeout(noteSaveTimer);
    document.getElementById("noteSavedStatus").textContent = "Saving...";
    noteSaveTimer = setTimeout(() => {
      noteSaveTimer = null;
      commitNote("Auto-saved");
    }, 400);
  });

  document.getElementById("dayNoteInput").addEventListener("blur", () => {
    flushPendingNote();
  });

  document.getElementById("saveNoteBtn").addEventListener("click", () => {
    if (noteSaveTimer) {
      clearTimeout(noteSaveTimer);
      noteSaveTimer = null;
    }
    commitNote("Saved just now");
  });

  document.getElementById("habitList").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    flushPendingNote();
    const action = btn.dataset.action;
    const habitId = btn.dataset.id;
    const log = ensureDayLog(selectedDate);

    if (action === "toggle") {
      const idx = log.completedHabitIds.indexOf(habitId);
      if (idx >= 0) {
        log.completedHabitIds.splice(idx, 1);
      } else {
        log.completedHabitIds.push(habitId);
      }
      saveState();
      renderAll();
    } else if (action === "add-min") {
      const mins = Number(btn.dataset.min) || 0;
      const next = Math.max(0, (log.minutesByHabit[habitId] || 0) + mins);
      if (next === 0) {
        delete log.minutesByHabit[habitId];
      } else {
        log.minutesByHabit[habitId] = next;
      }
      saveState();
      renderAll();
    } else if (action === "clear-min") {
      delete log.minutesByHabit[habitId];
      saveState();
      renderAll();
    }
  });

  document.getElementById("habitList").addEventListener("submit", (e) => {
    const form = e.target.closest(".custom-min-form");
    if (!form) return;
    e.preventDefault();
    const input = form.querySelector(".custom-min-input");
    const mins = Number(input.value);
    if (!mins || mins <= 0) return;
    const habitId = form.dataset.id;
    const log = ensureDayLog(selectedDate);
    log.minutesByHabit[habitId] = (log.minutesByHabit[habitId] || 0) + mins;
    saveState();
    renderAll();
  });

  // Heatmap Tooltip & Selection
  const svgEl = document.getElementById("heatmapSvg");
  const tooltip = document.getElementById("heatmapTooltip");

  svgEl.addEventListener("mouseover", (e) => {
    const cell = e.target.closest(".heatmap-cell");
    if (!cell) return;
    const iso = cell.dataset.date;
    const m = getDayMetrics(iso, activeHabitFilter);
    document.getElementById("tooltipDate").textContent = iso;
    document.getElementById("tooltipDetails").textContent = `${m.totalMinutes}m • ${m.completedCount}/${m.totalHabits} habits • Level ${m.level}`;
    tooltip.hidden = false;
  });

  svgEl.addEventListener("mousemove", (e) => {
    if (tooltip.hidden) return;
    const w = tooltip.offsetWidth || 180;
    const h = tooltip.offsetHeight || 48;
    const left = Math.max(8, Math.min(e.clientX + 12, window.innerWidth - w - 8));
    const top = Math.max(8, Math.min(e.clientY + 12, window.innerHeight - h - 8));
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
  });

  svgEl.addEventListener("mouseleave", () => {
    tooltip.hidden = true;
  });

  svgEl.addEventListener("touchstart", () => {
    tooltip.hidden = true;
  }, { passive: true });

  svgEl.addEventListener("click", (e) => {
    const cell = e.target.closest(".heatmap-cell");
    if (!cell) return;
    flushPendingNote();
    selectedDate = cell.dataset.date;
    renderAll();
  });

  svgEl.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const cell = e.target.closest(".heatmap-cell");
    if (!cell) return;
    e.preventDefault();
    flushPendingNote();
    selectedDate = cell.dataset.date;
    renderAll();
  });

  function downloadTextFile(filename, mimeType, content) {
    if (window.AndroidBridge && typeof window.AndroidBridge.saveFile === "function") {
      window.AndroidBridge.saveFile(filename, mimeType, content);
      return;
    }
    try {
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      const a = document.createElement("a");
      a.href = `data:${mimeType};charset=utf-8,${encodeURIComponent(content)}`;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  }

  // Exports & Imports
  document.getElementById("exportJsonBtn").addEventListener("click", () => {
    downloadTextFile(
      `streaker_backup_${toLocalISODate(new Date())}.json`,
      "application/json",
      JSON.stringify(state, null, 2)
    );
  });

  document.getElementById("exportCsvBtn").addEventListener("click", () => {
    const rows = [["Date", "Total_Minutes", "Habits_Completed", "Intensity_Level", "Notes"]];
    Object.keys(state.logs)
      .sort()
      .forEach((iso) => {
        const m = getDayMetrics(iso, "all");
        let rawNote = m.note || "";
        if (/^[=+\-@\t\r]/.test(rawNote)) rawNote = "'" + rawNote;
        const safeNote = `"${rawNote.replace(/"/g, '""')}"`;
        rows.push([iso, m.totalMinutes, m.completedCount, m.level, safeNote]);
      });
    const csv = rows.map((r) => r.join(",")).join("\n");
    downloadTextFile(
      `streaker_export_${toLocalISODate(new Date())}.csv`,
      "text/csv;charset=utf-8;",
      csv
    );
  });

  const importLabel = document.querySelector('label[for="importJsonInput"]');
  if (importLabel) {
    importLabel.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        document.getElementById("importJsonInput").click();
      }
    });
  }

  document.getElementById("importJsonInput").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!isValidState(parsed)) {
          alert("Invalid Streaker backup JSON structure. Import aborted.");
          return;
        }
        state = normalizeState(parsed);
        saveState();
        renderAll();
      } catch (err) {
        alert("Could not parse JSON file. Import aborted.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  });

  function initAndroidUpdater() {
    const bridge = window.AndroidUpdater;
    if (!bridge) return;

    const verPill = document.getElementById("appVersionPill");
    const updBanner = document.getElementById("updateBanner");
    const updMsg = document.getElementById("updateMsg");
    const updBtn = document.getElementById("updateActionBtn");
    const updClose = document.getElementById("updateDismissBtn");

    let pendingUrl = "";
    let needsPerm = false;
    let awaitingInstallRetry = false;
    const curVer = typeof bridge.getAppVersion === "function" ? bridge.getAppVersion() : "1.0.0";

    verPill.textContent = "v" + curVer;
    verPill.hidden = false;

    window.__onUpdateStatus = function (d) {
      if (!d) return;
      if (d.state === "available") {
        pendingUrl = d.url || "";
        needsPerm = false;
        awaitingInstallRetry = false;
        updMsg.textContent = "Update v" + d.latest + " ready";
        updBtn.textContent = "Install";
        updBtn.disabled = false;
        updBanner.hidden = false;
        verPill.textContent = "v" + curVer;
      } else if (d.state === "downloading") {
        updMsg.textContent = "Downloading " + (d.progress || 0) + "%";
        updBtn.disabled = true;
      } else if (d.state === "ready") {
        updMsg.textContent = "Opening installer...";
        updBtn.disabled = false;
      } else if (d.state === "permission") {
        needsPerm = true;
        awaitingInstallRetry = true;
        updMsg.textContent = "Allow app installs, then tap Retry";
        updBtn.textContent = "Settings";
        updBtn.disabled = false;
        updBanner.hidden = false;
      } else if (d.state === "uptodate") {
        verPill.textContent = !d.silent ? "Latest" : "v" + curVer;
        if (!d.silent) {
          window.setTimeout(function () {
            verPill.textContent = "v" + curVer;
          }, 2000);
        }
      } else if (d.state === "busy") {
        verPill.textContent = "v" + curVer;
      } else if (d.state === "error") {
        verPill.textContent = "v" + curVer;
        updMsg.textContent = d.message || "Update check failed";
        updBtn.textContent = pendingUrl ? "Retry" : "Check Again";
        updBtn.disabled = false;
        updBanner.hidden = false;
      }
    };

    verPill.addEventListener("click", function () {
      verPill.textContent = "...";
      bridge.checkForUpdate(false);
    });

    updBtn.addEventListener("click", function () {
      if (needsPerm) {
        bridge.openInstallSettings();
        needsPerm = false;
        updBtn.textContent = "Retry";
      } else if (updBtn.textContent === "Retry") {
        if (awaitingInstallRetry) {
          awaitingInstallRetry = false;
          bridge.retryInstall();
        } else if (pendingUrl) {
          bridge.downloadAndInstall(pendingUrl);
        }
      } else if (updBtn.textContent === "Check Again") {
        updBtn.disabled = true;
        bridge.checkForUpdate(false);
      } else if (pendingUrl) {
        bridge.downloadAndInstall(pendingUrl);
      }
    });

    updClose.addEventListener("click", function () {
      updBanner.hidden = true;
    });

    window.setTimeout(function () {
      bridge.checkForUpdate(true);
    }, 1500);
  }

  const menuToggleBtn = document.getElementById("menuToggleBtn");
  const topbarControls = document.getElementById("topbarControls");
  if (menuToggleBtn && topbarControls) {
    menuToggleBtn.addEventListener("click", () => {
      const open = topbarControls.classList.toggle("is-open");
      menuToggleBtn.setAttribute("aria-expanded", String(open));
    });
  }

  const manageHabitsBtn = document.getElementById("manageHabitsBtn");
  const habitManagerEl = document.getElementById("habitManager");
  if (manageHabitsBtn && habitManagerEl) {
    manageHabitsBtn.addEventListener("click", () => {
      const nextHidden = !habitManagerEl.hidden;
      habitManagerEl.hidden = nextHidden;
      manageHabitsBtn.setAttribute("aria-expanded", String(!nextHidden));
      if (nextHidden) showManagerStatus("");
    });
  }

  const addHabitForm = document.getElementById("addHabitForm");
  if (addHabitForm) {
    addHabitForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const nameInput = document.getElementById("newHabitName");
      const targetInput = document.getElementById("newHabitTarget");
      const name = nameInput ? nameInput.value.trim() : "";
      if (!name) return;
      if (getActiveHabits().length >= MAX_ACTIVE_HABITS) {
        showManagerStatus("Max 10 active habits reached");
        return;
      }
      const rawTarget = Number(targetInput ? targetInput.value : 0);
      const targetMinutes = Number.isFinite(rawTarget) && rawTarget > 0 ? Math.min(600, Math.round(rawTarget)) : 0;
      state.habits.push({
        id: generateHabitId(),
        name,
        targetMinutes,
        archived: false
      });
      if (nameInput) nameInput.value = "";
      if (targetInput) targetInput.value = "";
      saveState();
      renderAll();
      showManagerStatus("Habit added");
    });
  }

  const manageHabitListEl = document.getElementById("manageHabitList");
  if (manageHabitListEl) {
    manageHabitListEl.addEventListener("submit", (e) => {
      const form = e.target.closest(".manage-habit-row");
      if (!form) return;
      e.preventDefault();
      const habit = state.habits.find((h) => h.id === form.dataset.id);
      if (!habit) return;
      const nameEl = form.querySelector('[data-role="edit-name"]');
      const targetEl = form.querySelector('[data-role="edit-target"]');
      const nextName = nameEl ? nameEl.value.trim() : "";
      if (!nextName) return;
      const rawTarget = Number(targetEl ? targetEl.value : 0);
      habit.name = nextName;
      habit.targetMinutes = Number.isFinite(rawTarget) && rawTarget > 0 ? Math.min(600, Math.round(rawTarget)) : 0;
      saveState();
      renderAll();
      showManagerStatus("Habit updated");
    });

    manageHabitListEl.addEventListener("click", (e) => {
      const btn = e.target.closest('button[data-action="toggle-archive"]');
      if (!btn) return;
      const habit = state.habits.find((h) => h.id === btn.dataset.id);
      if (!habit) return;
      if (habit.archived && getActiveHabits().length >= MAX_ACTIVE_HABITS) {
        showManagerStatus("Max 10 active habits reached");
        return;
      }
      habit.archived = !habit.archived;
      if (habit.archived && activeHabitFilter === habit.id) {
        activeHabitFilter = "all";
      }
      saveState();
      renderAll();
      showManagerStatus(habit.archived ? "Habit archived" : "Habit restored");
    });
  }

  // Initial Render
  renderAll();
  initAndroidUpdater();
  const heatmapScroll = document.querySelector(".heatmap-scroll");
  if (heatmapScroll) {
    heatmapScroll.scrollLeft = heatmapScroll.scrollWidth;
  }
})();
