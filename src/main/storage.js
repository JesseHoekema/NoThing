import fs from "fs";
import path from "path";

const STORE_VERSION = 1;

function todayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function createDay(dateKey = todayKey()) {
  return {
    date: dateKey,
    seconds: 0,
    sessions: [],
    reasons: {
      desktop: 0,
      absent: 0,
    },
    longestSession: 0,
    achievements: [],
  };
}

function createStore() {
  return {
    version: STORE_VERSION,
    settings: {
      idleThresholdSeconds: 5,
      launchAtLogin: false,
    },
    days: {},
  };
}

export class NothingStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.data = createStore();
  }

  load() {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });

    if (!fs.existsSync(this.filePath)) {
      this.save();
      return this.data;
    }

    try {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, "utf8"));
      this.data = {
        ...createStore(),
        ...parsed,
        settings: {
          ...createStore().settings,
          ...(parsed.settings || {}),
        },
        days: parsed.days || {},
      };
    } catch {
      const backupPath = `${this.filePath}.broken-${Date.now()}`;
      fs.copyFileSync(this.filePath, backupPath);
      this.data = createStore();
      this.save();
    }

    return this.data;
  }

  save() {
    fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2));
  }

  getToday(date = new Date()) {
    const key = todayKey(date);
    if (!this.data.days[key]) {
      this.data.days[key] = createDay(key);
    }
    return this.data.days[key];
  }

  getHistory(limit = 14) {
    return Object.values(this.data.days)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, limit);
  }

  getAllDays() {
    return Object.values(this.data.days).sort((a, b) => b.date.localeCompare(a.date));
  }

  updateSettings(nextSettings) {
    this.data.settings = {
      ...this.data.settings,
      ...nextSettings,
    };
    this.save();
    return this.data.settings;
  }
}

export { todayKey };
