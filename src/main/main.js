import electron from "electron";
import path from "path";
import { fileURLToPath } from "url";
import { NothingStore } from "./storage.js";
import { NothingTracker } from "./tracker.js";
import { formatShort } from "./format.js";

const { app, Tray, Menu, BrowserWindow, ipcMain, nativeImage, shell } = electron;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "../..");

let tray = null;
let mainWindow = null;
let store = null;
let tracker = null;
let isPaused = false;

function createTray() {
  const iconPath = path.join(rootDir, "icon-template.png");
  const image = nativeImage.createFromPath(iconPath);
  if (!image.isEmpty()) {
    image.setTemplateImage(true);
  }

  tray = new Tray(image.isEmpty() ? nativeImage.createEmpty() : image);
  tray.setToolTip("NoThing");
  tray.setTitle(" ○ 00:00");
  tray.on("click", () => tray.popUpContextMenu());
  updateTrayMenu();
}

function updateTray(snapshot = tracker?.getSnapshot()) {
  if (!tray || !snapshot) {
    return;
  }

  const statusMark = snapshot.isDoingNothing ? "○" : "●";
  tray.setTitle(` ${statusMark} ${snapshot.timeString}`);
  updateTrayMenu(snapshot);
}

function updateTrayMenu(snapshot = tracker?.getSnapshot()) {
  if (!tray) {
    return;
  }

  const todaySeconds = snapshot?.today?.seconds || 0;
  const stateLabel = snapshot?.isDoingNothing
    ? "Tracking idle time"
    : "Active";

  tray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: "Open NoThing",
        click: openMainWindow,
      },
      {
        label: `${stateLabel} - ${formatShort(todaySeconds)} today`,
        enabled: false,
      },
      { type: "separator" },
      {
        label: isPaused ? "Resume Tracking" : "Pause Tracking",
        click: () => {
          isPaused = !isPaused;
          if (isPaused) {
            tracker.stop();
          } else {
            tracker.start();
          }
          updateTrayMenu();
          broadcast();
        },
      },
      {
        label: "Reset Today's Time",
        click: () => {
          const day = store.getToday();
          day.seconds = 0;
          day.sessions = [];
          day.reasons = { desktop: 0, absent: 0 };
          day.longestSession = 0;
          day.achievements = [];
          tracker.closeSession();
          store.save();
          broadcast();
        },
      },
      { type: "separator" },
      {
        label: "Reveal Data File",
        click: () => shell.showItemInFolder(store.filePath),
      },
      {
        label: "Quit NoThing",
        role: "quit",
      },
    ]),
  );
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 980,
    height: 720,
    minWidth: 780,
    minHeight: 560,
    show: false,
    title: "NoThing",
    backgroundColor: "#09090b",
    titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "default",
    trafficLightPosition: { x: 16, y: 16 },
    webPreferences: {
      preload: path.join(rootDir, "src/preload/preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile(path.join(rootDir, "src/renderer/index.html"));

  mainWindow.on("close", (event) => {
    if (!app.isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
}

function openMainWindow() {
  if (!mainWindow) {
    createMainWindow();
  }

  mainWindow.show();
  mainWindow.focus();
  broadcast();
}

function broadcast(snapshot = tracker?.getSnapshot()) {
  if (!snapshot) {
    return;
  }

  const payload = {
    ...snapshot,
    isPaused,
  };

  updateTray(snapshot);
  BrowserWindow.getAllWindows().forEach((browserWindow) => {
    browserWindow.webContents.send("state:update", payload);
  });
}

function setLaunchAtLogin(enabled) {
  store.updateSettings({ launchAtLogin: enabled });
  app.setLoginItemSettings({
    openAtLogin: enabled,
    openAsHidden: true,
  });
  broadcast();
}

app.whenReady().then(() => {
  if (process.platform === "darwin") {
    app.dock.hide();
  }

  store = new NothingStore(path.join(app.getPath("userData"), "nothing-data.json"));
  store.load();

  createTray();
  createMainWindow();

  tracker = new NothingTracker({
    store,
    onTick: broadcast,
  });
  tracker.start();

  ipcMain.handle("state:get", () => ({
    ...tracker.getSnapshot(),
    isPaused,
  }));

  ipcMain.handle("settings:update", (_event, nextSettings) => {
    if (Object.hasOwn(nextSettings, "idleThresholdSeconds")) {
      const parsedIdle = Number(nextSettings.idleThresholdSeconds);
      const nextIdle = Number.isFinite(parsedIdle)
        ? Math.max(1, Math.min(120, parsedIdle))
        : store.data.settings.idleThresholdSeconds;
      store.updateSettings({ idleThresholdSeconds: nextIdle });
    }

    if (Object.hasOwn(nextSettings, "launchAtLogin")) {
      setLaunchAtLogin(Boolean(nextSettings.launchAtLogin));
    }

    broadcast();
    return store.data.settings;
  });

  ipcMain.handle("tracking:pause-toggle", () => {
    isPaused = !isPaused;
    if (isPaused) {
      tracker.stop();
    } else {
      tracker.start();
    }
    broadcast();
    return isPaused;
  });

  ipcMain.handle("window:hide", () => {
    mainWindow?.hide();
  });
});

app.on("before-quit", () => {
  app.isQuitting = true;
  tracker?.stop();
});
