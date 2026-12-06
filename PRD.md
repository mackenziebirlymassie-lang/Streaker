# Product Requirements Document (PRD)
**Project Name:** Habit & Focus Heatmap Visualizer (Streaker V1)  
**Version:** 1.0  
**Architecture:** Zero-Dependency Client-Side Web Application (`index.html`, `style.css`, `app.js`)

---

## 1. Executive Summary
Streaker V1 is a local-first, single-page habit streak and time-block tracker inspired by GitHub's contribution graph. Users log daily habits and focused work hours, immediately updating a high-contrast, interactive 365-day SVG heatmap. Designed for zero-latency execution, it runs entirely in the browser with `localStorage` persistence and supports portable `.json` and `.xlsx` backups without requiring user accounts or a backend server.

### Core Objectives
- **Instant Visual Feedback:** Render a responsive 52-to-53-week SVG contribution matrix that dynamically scales color intensity based on daily logged minutes or habit completion ratios.
- **Frictionless Daily Logging:** Enable one-click habit toggles and quick time-block logging in under 5 seconds.
- **Data Sovereignty:** Keep 100% of user logs offline in `localStorage` with clean schema validation and spreadsheet/JSON export.

---

## 2. Target User & Scope
- **Primary User:** Students, developers, and independent builders tracking study blocks, coding sessions, and daily routines.
- **In Scope (v1.0):** Custom habit definitions, daily focus timer/manual time-block entry, interactive yearly SVG heatmap with hover tooltips and date filtering, streak calculation (current & longest), keyboard shortcuts, and `.json`/`.xlsx` import/export.
- **Out of Scope (v1.0):** Cloud sync, multi-user social leaderboards, mobile push notifications.

---

## 3. Functional Requirements

### 3.1 Habit & Time-Block Management
- **FR-01 Custom Habits:** Users can create, edit, archive, and reorder habits (maximum 10 active habits) with a label, target daily minutes (optional), and category tag.
- **FR-02 Daily Check-In & Time Logging:** Users can log progress for any date via:
  - Binary toggle (Done / Not Done) for simple habits.
  - Time-block input (e.g., `+15m`, `+30m`, `+60m`, or custom minutes) or a built-in Pomodoro/stopwatch timer that auto-commits to the active date upon completion.
- **FR-03 Intensity Scoring Engine:** Each day receives a normalized intensity level (Level 0 to Level 4) calculated using a hybrid ratio `max(totalMinutes / dailyMinuteGoal, completedHabits / activeHabits)` so both timed and binary habits contribute fairly:
  - **Level 0:** 0 activity
  - **Level 1:** 1–24% of daily target (or 1–29 mins)
  - **Level 2:** 25–49% of daily target (or 30–59 mins)
  - **Level 3:** 50–79% of daily target (or 60–119 mins)
  - **Level 4:** 80–100%+ of daily target (or 120+ mins)

### 3.2 Interactive Yearly SVG Heatmap
- **FR-04 Matrix Rendering:** Dynamically generate a 7-row (Mon–Sun or Sun–Sat toggle) by 53-column SVG grid for the selected calendar year or rolling 365-day window.
- **FR-05 Hover & Click Inspection:**
  - Hovering over any cell displays a floating tooltip with exact date, total focus minutes, completed habits, and intensity level.
  - Clicking a cell locks the Day Inspector Panel, allowing users to edit logs or add reflection notes for that specific past date.
- **FR-06 Habit Filter Mode:** Switching from "All Activity" to a specific habit dynamically recalculates and re-renders the entire SVG heatmap exclusively for that habit.

### 3.3 Analytics & Streak Engine
- **FR-07 Streak Metrics:** Compute and display (any day with Intensity Level ≥ 1 counts as an active day):
  - **Current Streak:** Consecutive active days ending today (or yesterday if today is still in progress).
  - **Longest Streak:** Historical maximum consecutive active days in the dataset.
  - **Total Active Days & Total Focus Hours:** Aggregated yearly totals.
- **FR-08 Rest-Day / Freeze Toggle:** Allow users to mark scheduled rest days (e.g., Sundays or holidays). Rest days preserve an active streak without breaking it, and do not increment the streak count unless activity is logged.

### 3.4 Portability & Backup
- **FR-09 JSON Export & Import:** One-click export of the complete state object (`streaker_backup_YYYY-MM-DD.json`) and schema-validated file import with merge or overwrite options.
- **FR-10 Spreadsheet Export (`.csv` / `.xlsx`):** Generate a clean tabular log (`Date`, `Total_Minutes`, `Habits_Completed`, `Intensity_Level`, `Notes`). Base App ships with native `.csv` export; Phase 2 adds `.xlsx` via a locally bundled SheetJS (`xlsx.full.min.js`).

---

## 4. Data Model (`localStorage`)
**Key:** `streaker_v1_state`

```json
{
  "settings": {
    "theme": "brutalist-dark",
    "weekStart": "Monday",
    "dailyMinuteGoal": 120,
    "restDays": [0]
  },
  "habits": [
    {
      "id": "hab_01",
      "name": "Deep Coding",
      "targetMinutes": 90,
      "archived": false
    },
    {
      "id": "hab_02",
      "name": "Algorithm Practice",
      "targetMinutes": 30,
      "archived": false
    }
  ],
  "logs": {
    "2026-12-05": {
      "minutesByHabit": {
        "hab_01": 105,
        "hab_02": 30
      },
      "completedHabitIds": ["hab_01", "hab_02"],
      "note": "Completed SVG grid rendering and tooltip positioning."
    }
  }
}
```

---

## 5. UI/UX & Design Specifications
- **Visual Direction:** High-contrast Swiss-Japanese brutalist dark interface with crisp 1px grid borders, tabular numerals, and zero decorative bloat.
- **Typography:** `JetBrains Mono` (loaded asynchronously with system monospace fallback so offline/initial render is never blocked) for dates, streak counters, timer readouts, and axis labels; clean system sans-serif fallback for notes.
- **Color Palette:**
  - **Background Canvas:** `#000000` (Void Black)
  - **Surface Cards:** `#11100F` (Matte Obsidian)
  - **Primary Text / Borders:** `#CDC4BA` (Warm Titanium Bone)
  - **Heatmap Ramp (Cinnabar Scale):**
    - Level 0: `#1A1918`
    - Level 1: `#4A2518`
    - Level 2: `#7A3921`
    - Level 3: `#A84B2A`
    - Level 4: `#CE5E32` (Cinnabar Orange)
- **Layout Structure:**
  - **Top Bar:** Brand title, year selector (2025 / 2026 / Rolling 365), habit filter dropdown, and Export/Import triggers.
  - **KPI Strip:** 4-column metric bar (Current Streak, Longest Streak, Total Focus Hours, Active Days).
  - **Hero Heatmap Card:** Full-width responsive SVG matrix with month headers, day-of-week labels, and interactive legend (`Less [0][1][2][3][4] More`).
  - **Split Workspace Below Grid:**
    - **Left (60%):** Quick Logger & Active Focus Timer for the selected date.
    - **Right (40%):** Day Inspector & Notes for the clicked heatmap cell.

---

## 6. Non-Functional Requirements & Edge Cases
- **NFR-01 Performance:** Full 365-cell SVG DOM generation and streak recalculation must execute in less than 30ms.
- **NFR-02 Leap Years & Timezones:** Generate dates strictly using local ISO date strings (`YYYY-MM-DD`) rather than UTC offsets to prevent off-by-one day shifts around midnight.
- **NFR-03 Empty & Corrupted State Recovery:** If `localStorage` is empty, initialize cleanly with sample onboarding habits. If imported JSON fails structural validation, reject the import and alert the user without overwriting existing data.
- **NFR-04 Keyboard Accessibility:** Support Arrow keys to navigate cells across the SVG heatmap and `Enter` / `Space` to open the selected day in the inspector.

---

## 7. Implementation Phases
- **Phase 1 — Base App (MVP):**
  - `localStorage` (`streaker_v1_state`) with schema validation and sample onboarding data.
  - Local-timezone `YYYY-MM-DD` date utilities.
  - 52–53 week SVG heatmap (Year / Rolling 365, Mon–Sun / Sun–Sat) + hover tooltip.
  - KPI Strip (Current Streak, Longest Streak, Total Focus Hours, Active Days).
  - Quick Logger (habit toggles + `+15m/+30m/+60m`/custom) and Day Inspector (click cell to edit past logs & notes).
  - Habit filter dropdown + `.json` export/import + native `.csv` export.
- **Phase 2 — Enhancements:**
  - Built-in Pomodoro/stopwatch timer.
  - Habit creation/editing/archiving/reordering modal.
  - Keyboard arrow-key navigation across SVG cells (`NFR-04`).
  - `.xlsx` export via locally bundled `xlsx.full.min.js`.
