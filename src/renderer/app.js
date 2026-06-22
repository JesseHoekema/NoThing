const ACHIEVEMENTS = [
  { id: "minute", seconds: 60, label: "1 minute tracked" },
  { id: "five-minutes", seconds: 300, label: "5 minutes tracked" },
  { id: "fifteen-minutes", seconds: 900, label: "15 minutes tracked" },
  { id: "hour", seconds: 3600, label: "1 hour tracked" },
];

const STREAK_THRESHOLD_SECONDS = 600;

const elements = {
  timer: document.querySelector("#timer"),
  statusDot: document.querySelector("#status-dot"),
  statusText: document.querySelector("#status-text"),
  diagnostic: document.querySelector("#diagnostic"),
  longestSession: document.querySelector("#longest-session"),
  bestDay: document.querySelector("#best-day"),
  desktopShare: document.querySelector("#desktop-share"),
  absentShare: document.querySelector("#absent-share"),
  reason: document.querySelector("#reason"),
  idle: document.querySelector("#idle"),
  historyChart: document.querySelector("#history-chart"),
  tabButtons: document.querySelectorAll(".tab-button"),
  historyTab: document.querySelector("#history-tab"),
  streaksTab: document.querySelector("#streaks-tab"),
  currentStreak: document.querySelector("#current-streak"),
  bestStreak: document.querySelector("#best-streak"),
  streakToday: document.querySelector("#streak-today"),
  streakNote: document.querySelector("#streak-note"),
  streakDays: document.querySelector("#streak-days"),
  achievements: document.querySelector("#achievements"),
  sessions: document.querySelector("#sessions"),
  idleThreshold: document.querySelector("#idle-threshold"),
  idleThresholdLabel: document.querySelector("#idle-threshold-label"),
  launchLogin: document.querySelector("#launch-login"),
  pauseButton: document.querySelector("#pause-button"),
  closeButton: document.querySelector("#close-button"),
};

function formatDuration(totalSeconds = 0) {
  const seconds = Math.max(0, Number(totalSeconds) || 0);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }

  if (minutes > 0) {
    return `${minutes}m ${remainingSeconds}s`;
  }

  return `${remainingSeconds}s`;
}

function formatTime(isoString) {
  if (!isoString) {
    return "Now";
  }

  return new Intl.DateTimeFormat([], {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(isoString));
}

function percent(part, total) {
  if (!total) {
    return "0%";
  }

  return `${Math.round((part / total) * 100)}%`;
}

function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function pluralizeDays(count) {
  return `${count} ${count === 1 ? "day" : "days"}`;
}

function renderHistory(history = []) {
  const ordered = [...history].reverse();
  const maxSeconds = Math.max(60, ...ordered.map((day) => day.seconds || 0));

  elements.historyChart.innerHTML = ordered
    .map((day) => {
      const height = Math.max(4, Math.round(((day.seconds || 0) / maxSeconds) * 132));
      const label = new Intl.DateTimeFormat([], { weekday: "short" }).format(
        new Date(`${day.date}T12:00:00`),
      );

      return `
        <div class="bar-wrap" title="${day.date}: ${formatDuration(day.seconds)}">
          <div class="bar" style="height: ${height}px"></div>
          <div class="bar-label">${label}</div>
        </div>
      `;
    })
    .join("");
}

function calculateStreaks(history = []) {
  const daysByDate = new Map(history.map((day) => [day.date, day]));
  const qualifyingDates = [...daysByDate.values()]
    .filter((day) => (day.seconds || 0) >= STREAK_THRESHOLD_SECONDS)
    .map((day) => day.date)
    .sort();
  const qualifyingSet = new Set(qualifyingDates);
  const todayKey = getLocalDateKey();

  let currentStreak = 0;
  let cursor = new Date(`${todayKey}T12:00:00`);
  while (qualifyingSet.has(getLocalDateKey(cursor))) {
    currentStreak += 1;
    cursor = addDays(cursor, -1);
  }

  let bestStreak = 0;
  let runningStreak = 0;
  let previousDate = null;

  for (const dateKey of qualifyingDates) {
    const currentDate = new Date(`${dateKey}T12:00:00`);
    const expectedPrevious = previousDate ? getLocalDateKey(addDays(previousDate, 1)) : null;
    runningStreak = dateKey === expectedPrevious ? runningStreak + 1 : 1;
    bestStreak = Math.max(bestStreak, runningStreak);
    previousDate = currentDate;
  }

  return {
    currentStreak,
    bestStreak,
    todayQualified: qualifyingSet.has(todayKey),
    todaySeconds: daysByDate.get(todayKey)?.seconds || 0,
    qualifyingDates,
    daysByDate,
  };
}

function renderStreaks(history = []) {
  const streaks = calculateStreaks(history);
  const remainingToday = Math.max(0, STREAK_THRESHOLD_SECONDS - streaks.todaySeconds);
  const recentDates = [...streaks.qualifyingDates].slice(-8).reverse();

  elements.currentStreak.textContent = pluralizeDays(streaks.currentStreak);
  elements.bestStreak.textContent = pluralizeDays(streaks.bestStreak);
  elements.streakToday.textContent = streaks.todayQualified ? "Reached" : "Not reached";
  elements.streakNote.textContent = streaks.todayQualified
    ? "Today counts toward your streak."
    : `${formatDuration(remainingToday)} more needed today.`;

  if (recentDates.length === 0) {
    elements.streakDays.innerHTML = `
      <div class="streak-day">
        <strong>No streak days yet</strong>
        <span>Track at least 10 minutes in a day to start one.</span>
      </div>
    `;
    return;
  }

  elements.streakDays.innerHTML = recentDates
    .map((dateKey) => {
      const day = streaks.daysByDate.get(dateKey);
      const label = new Intl.DateTimeFormat([], {
        month: "short",
        day: "numeric",
      }).format(new Date(`${dateKey}T12:00:00`));

      return `
        <div class="streak-day">
          <strong>${label}</strong>
          <span>${formatDuration(day.seconds)}</span>
        </div>
      `;
    })
    .join("");
}

function renderAchievements(today) {
  const unlocked = new Set((today.achievements || []).map((item) => item.id));

  elements.achievements.innerHTML = ACHIEVEMENTS.map((achievement) => {
    const isUnlocked = unlocked.has(achievement.id);
    return `
      <div class="achievement ${isUnlocked ? "" : "locked"}">
        <div>
          <strong>${achievement.label}</strong>
          <span>${formatDuration(achievement.seconds)} of idle time</span>
        </div>
        <span>${isUnlocked ? "Unlocked" : "Locked"}</span>
      </div>
    `;
  }).join("");
}

function renderSessions(sessions = []) {
  const latest = [...sessions].slice(-6).reverse();

  if (latest.length === 0) {
    elements.sessions.innerHTML = `
      <div class="session-row">
        <div>
          <strong>No sessions yet today</strong>
          <span>Idle or desktop time will appear here.</span>
        </div>
      </div>
    `;
    return;
  }

  elements.sessions.innerHTML = latest
    .map((session) => {
      const reason = session.reason === "desktop" ? "Desktop time" : "Away time";
      return `
        <div class="session-row">
          <div>
            <strong>${reason}</strong>
            <span>${formatTime(session.start)} - ${formatTime(session.end)}</span>
          </div>
          <span>${formatDuration(session.seconds)}</span>
          <span>${session.end ? "Closed" : "Live"}</span>
        </div>
      `;
    })
    .join("");
}

function renderState(state) {
  const today = state.today || {
    seconds: 0,
    sessions: [],
    reasons: { desktop: 0, absent: 0 },
    achievements: [],
  };
  const reasons = today.reasons || { desktop: 0, absent: 0 };

  elements.timer.textContent = state.timeString || "00:00";
  elements.statusDot.classList.toggle("active", Boolean(state.isDoingNothing));
  elements.statusText.textContent = state.isPaused
    ? "Tracking paused"
    : state.isDoingNothing
      ? "Tracking idle time"
      : "Active";
  elements.diagnostic.textContent = state.isPaused
    ? "Tracking is currently paused."
    : state.diagnostic || "Tracking starts when you are idle or on the desktop.";
  elements.longestSession.textContent = formatDuration(today.longestSession);
  elements.bestDay.textContent = formatDuration(state.bestDay?.seconds || 0);
  elements.desktopShare.textContent = percent(reasons.desktop, today.seconds);
  elements.absentShare.textContent = percent(reasons.absent, today.seconds);
  elements.reason.textContent =
    state.reason === "desktop"
      ? "Desktop"
      : state.reason === "absent"
        ? "Away"
        : "Active";
  elements.idle.textContent = formatDuration(state.idleSeconds);
  elements.idleThreshold.value = state.settings?.idleThresholdSeconds || 5;
  elements.idleThresholdLabel.textContent = `${state.settings?.idleThresholdSeconds || 5}s`;
  elements.launchLogin.checked = Boolean(state.settings?.launchAtLogin);
  elements.pauseButton.textContent = state.isPaused ? "Resume" : "Pause";

  renderHistory(state.history || []);
  renderStreaks(state.streakHistory || state.history || []);
  renderAchievements(today);
  renderSessions(today.sessions || []);
}

elements.tabButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const selectedTab = button.dataset.tab;
    elements.tabButtons.forEach((tabButton) => {
      tabButton.classList.toggle("active", tabButton === button);
    });
    elements.historyTab.classList.toggle("active", selectedTab === "history");
    elements.streaksTab.classList.toggle("active", selectedTab === "streaks");
  });
});

let settingsTimer = null;

elements.idleThreshold.addEventListener("input", () => {
  elements.idleThresholdLabel.textContent = `${elements.idleThreshold.value}s`;
  clearTimeout(settingsTimer);
  settingsTimer = setTimeout(() => {
    window.nothing.updateSettings({
      idleThresholdSeconds: Number(elements.idleThreshold.value),
    });
  }, 180);
});

elements.launchLogin.addEventListener("change", () => {
  window.nothing.updateSettings({
    launchAtLogin: elements.launchLogin.checked,
  });
});

elements.pauseButton.addEventListener("click", () => {
  window.nothing.togglePause();
});

elements.closeButton.addEventListener("click", () => {
  window.nothing.hideWindow();
});

window.nothing.getState().then(renderState);
window.nothing.onStateUpdate(renderState);
