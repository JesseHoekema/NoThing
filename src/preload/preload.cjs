const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("nothing", {
  getState: () => ipcRenderer.invoke("state:get"),
  updateSettings: (settings) => ipcRenderer.invoke("settings:update", settings),
  togglePause: () => ipcRenderer.invoke("tracking:pause-toggle"),
  hideWindow: () => ipcRenderer.invoke("window:hide"),
  onStateUpdate: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("state:update", listener);
    return () => ipcRenderer.removeListener("state:update", listener);
  },
});
