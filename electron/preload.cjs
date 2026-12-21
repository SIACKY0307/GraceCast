const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("sanctuary", {
  minimize() { ipcRenderer.send("window:minimize"); },
  toggleMaximize() { ipcRenderer.send("window:toggle-maximize"); },
  close() { ipcRenderer.send("window:close"); },
  onMaximized(callback) {
    const listener = (_event, maximized) => callback(maximized);
    ipcRenderer.on("window:maximized", listener);
    return () => ipcRenderer.removeListener("window:maximized", listener);
  },
  readStorage(name) { return ipcRenderer.invoke("storage:read", name); },
  writeStorage(name, data) { return ipcRenderer.invoke("storage:write", name, data); },
  importMedia() { return ipcRenderer.invoke("media:import"); },
  deleteMedia(filename) { return ipcRenderer.invoke("media:delete", filename); },
  listDisplays() { return ipcRenderer.invoke("displays:list"); },
  setDisplay(id) { return ipcRenderer.invoke("output:setDisplay", id); },
  openOutput() { return ipcRenderer.invoke("output:open"); },
  closeOutput() { return ipcRenderer.invoke("output:close"); },
  setPresentation(state) { ipcRenderer.send("presentation:set", state); },
  getPresentation() { return ipcRenderer.invoke("presentation:get"); },
  onPresentation(callback) {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on("presentation:state", listener);
    return () => ipcRenderer.removeListener("presentation:state", listener);
  },
  saveServiceFile(service) { return ipcRenderer.invoke("dialog:saveService", service); },
  openServiceFile() { return ipcRenderer.invoke("dialog:openService"); },
  loadBible(version) { return ipcRenderer.invoke("bible:load", version); },
  importBibleFile() { return ipcRenderer.invoke("bible:importFile"); },
  openExternal(url) { return ipcRenderer.invoke("shell:openExternal", url); },
});
