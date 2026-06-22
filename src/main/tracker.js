import electron from "electron";
import activeWindow from "active-win";
import { formatClock } from "./format.js";

const { powerMonitor } = electron;

const ACHIEVEMENTS = [
  { id: "minute", seconds: 60, label: "1 minute tracked" },
  { id: "five-minutes", seconds: 300, label: "5 minutes tracked" },
  { id: "fifteen-minutes", seconds: 900, label: "15 minutes tracked" },
  { id: "hour", seconds: 3600, label: "1 hour tracked" },
];

function getStatusDetail({ reason, desktop }) {
  if (desktop.activeTitle === "Window detection unavailable") {
    return "Window detection is unavailable. Away time can still be tracked.";
  }

  if (reason === "desktop") {
    return "Counting because the desktop is active.";
  }

  if (reason === "absent") {
    return "Counting because there has been no keyboard or mouse activity.";
  }

  return "Not counting while you are actively using an app.";
}

function isDesktopLike(activeApp) {
  if (!activeApp) {
    return true;
  }

  const ownerName = activeApp.owner?.name || "";
  const title = (activeApp.title || "").trim();

  if (ownerName !== "Finder") {
    return false;
  }

  return title === "" || title === "Desktop";
}

async function detectDesktop() {
  try {
    const activeApp = await activeWindow();
    const ownerName = activeApp?.owner?.name || "";
    const title = activeApp?.title || "";

    return {
      isDesktop: isDesktopLike(activeApp),
      activeApp: ownerName || "Unknown",
      activeTitle: title || (ownerName === "Finder" ? "Desktop" : "Untitled"),
    };
  } catch {
    return {
      isDesktop: false,
      activeApp: "Unknown",
      activeTitle: "Window detection unavailable",
    };
  }
}

export class NothingTracker {
  constructor({ store, onTick }) {
    this.store = store;
    this.onTick = onTick;
    this.interval = null;
    this.activeSession = null;
    this.lastSnapshot = null;
    this.tickCount = 0;
  }

  start() {
    if (this.interval) {
      return;
    }

    this.tick();
    this.interval = setInterval(() => this.tick(), 1000);
  }

  stop() {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
    this.closeSession();
  }

  async tick() {
    this.tickCount += 1;

    const day = this.store.getToday();
    const idleSeconds = powerMonitor.getSystemIdleTime();
    const desktop = await detectDesktop();
    const idleThresholdSeconds = this.store.data.settings.idleThresholdSeconds;
    const isAbsent = idleSeconds >= idleThresholdSeconds;
    const isDoingNothing = desktop.isDesktop || isAbsent;
    const reason = desktop.isDesktop ? "desktop" : isAbsent ? "absent" : "productive";

    if (isDoingNothing) {
      day.seconds += 1;
      day.reasons[reason] = (day.reasons[reason] || 0) + 1;
      this.ensureSession(reason);
      this.activeSession.seconds += 1;
      this.activeSession.reason = reason;
      day.longestSession = Math.max(day.longestSession, this.activeSession.seconds);
      this.unlockAchievements(day);
    } else {
      this.closeSession();
    }

    this.store.save();

    this.lastSnapshot = this.createSnapshot({
      day,
      isDoingNothing,
      idleSeconds,
      reason,
      desktop,
    });

    this.onTick?.(this.lastSnapshot);
  }

  ensureSession(reason) {
    if (this.activeSession) {
      return;
    }

    const day = this.store.getToday();
    this.activeSession = {
      id: `${Date.now()}`,
      start: new Date().toISOString(),
      end: null,
      seconds: 0,
      reason,
    };
    day.sessions.push(this.activeSession);
  }

  closeSession() {
    if (!this.activeSession) {
      return;
    }

    this.activeSession.end = new Date().toISOString();
    this.activeSession = null;
    this.store.save();
  }

  unlockAchievements(day) {
    for (const achievement of ACHIEVEMENTS) {
      if (
        day.seconds >= achievement.seconds &&
        !day.achievements.some((item) => item.id === achievement.id)
      ) {
        day.achievements.push({
          ...achievement,
          unlockedAt: new Date().toISOString(),
        });
      }
    }
  }

  createSnapshot({ day, isDoingNothing, idleSeconds, reason, desktop }) {
    const history = this.store.getHistory(14);
    const bestDay = Object.values(this.store.data.days).reduce(
      (best, current) => (current.seconds > best.seconds ? current : best),
      { seconds: 0, date: null },
    );

    return {
      today: day,
      history,
      streakHistory: this.store.getAllDays(),
      settings: this.store.data.settings,
      isDoingNothing,
      reason,
      idleSeconds,
      activeApp: desktop.activeApp,
      activeTitle: desktop.activeTitle,
      timeString: formatClock(day.seconds),
      bestDay,
      diagnostic: getStatusDetail({ reason, desktop }),
    };
  }

  getSnapshot() {
    if (this.lastSnapshot) {
      return this.lastSnapshot;
    }

    const day = this.store.getToday();
    return this.createSnapshot({
      day,
      isDoingNothing: false,
      idleSeconds: 0,
      reason: "productive",
      desktop: {
        activeApp: "Unknown",
        activeTitle: "Waiting for signal",
      },
    });
  }
}
