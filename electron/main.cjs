const { app, BrowserWindow, ipcMain, Menu, screen, dialog, protocol, net, shell } = require("electron");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { pathToFileURL } = require("url");

protocol.registerSchemesAsPrivileged([
  { scheme: "media", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
]);

app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
app.setPath("userData", path.join(app.getPath("appData"), "sanctuary-present"));

const isDev = !app.isPackaged;
const windowIcon = path.join(__dirname, isDev ? "../public/gracecast-logo.png" : "../dist/gracecast-logo.png");
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();

let operator = null;
let output = null;
let liveState = null;
let outputDisplayId = null;

const STORAGE = new Set(["songs", "presentations", "media", "themes", "services", "settings"]);

function dataDir() {
  return path.join(app.getPath("userData"), "data");
}
function mediaDir() {
  return path.join(app.getPath("userData"), "media");
}
function storagePath(name) {
  if (!STORAGE.has(name)) return null;
  return path.join(dataDir(), `${name}.json`);
}

function readThemeColor() {
  try {
    const settings = JSON.parse(fs.readFileSync(path.join(dataDir(), "settings.json"), "utf8"));
    return settings.themeMode === "light" ? "#e7edf4" : "#0e1014";
  } catch {
    return "#0e1014";
  }
}

function loadUrl(win, page) {
  if (isDev) win.loadURL(page === "output" ? "http://localhost:5173/output.html" : "http://localhost:5173");
  else win.loadFile(path.join(__dirname, "../dist", page === "output" ? "output.html" : "index.html"));
}

function sendLive(target) {
  if (target && !target.isDestroyed()) target.webContents.send("presentation:state", liveState);
}

let placeToken = 0;

function outputTarget() {
  const displays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  const operatorDisplay = operator && !operator.isDestroyed() ? screen.getDisplayMatching(operator.getBounds()) : primary;
  const chosen = displays.find((display) => display.id === outputDisplayId);
  const external = displays.find((display) => display.id !== operatorDisplay.id);
  const target = chosen || external || primary;
  const sameScreen = displays.length === 1 || target.id === operatorDisplay.id;
  return { target, sameScreen };
}

function placeWindowed(bounds) {
  output.setFullScreen(false);
  output.setAlwaysOnTop(false);
  output.setBounds({
    x: bounds.x + Math.max(40, bounds.width - 1000),
    y: bounds.y + 48,
    width: Math.min(960, bounds.width - 80),
    height: Math.min(540, bounds.height - 120),
  });
}

// Windows leaves a black fullscreen surface if a window enters fullscreen on a
// second monitor before it has been shown there. Show a normal window on that
// display first, then expand it to cover the screen.
function revealOutput() {
  if (!output || output.isDestroyed()) return;
  const { target, sameScreen } = outputTarget();
  const token = ++placeToken;
  output.setFullScreen(false);
  if (sameScreen) {
    placeWindowed(target.bounds);
  } else {
    const bounds = target.bounds;
    output.setAlwaysOnTop(true, "screen-saver");
    output.setBounds({
      x: bounds.x + 32,
      y: bounds.y + 32,
      width: Math.min(960, Math.max(320, bounds.width - 64)),
      height: Math.min(540, Math.max(180, bounds.height - 64)),
    });
  }
  const expand = () => {
    if (!output || output.isDestroyed() || token !== placeToken) return;
    if (!sameScreen) output.setBounds(target.bounds);
    sendLive(output);
    if (operator && !operator.isDestroyed()) operator.focus();
  };
  if (output.isVisible()) {
    setTimeout(expand, 80);
    return;
  }
  output.once("show", () => setTimeout(expand, 80));
  output.showInactive();
}

function createOperator() {
  operator = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1180,
    minHeight: 760,
    show: true,
    frame: false,
    backgroundColor: readThemeColor(),
    autoHideMenuBar: true,
    title: "GraceCast",
    icon: windowIcon,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  const sendMax = () => {
    if (!operator.isDestroyed()) operator.webContents.send("window:maximized", operator.isMaximized());
  };
  operator.on("maximize", sendMax);
  operator.on("unmaximize", sendMax);
  loadUrl(operator, "operator");
  operator.on("close", () => { destroyOutput(); });
  operator.on("closed", () => { operator = null; });
}

function destroyOutput() {
  if (!output || output.isDestroyed()) {
    output = null;
    return;
  }
  const win = output;
  output = null;
  win.destroy();
}

function ensureOutput() {
  if (output && !output.isDestroyed()) {
    revealOutput();
    return output;
  }
  output = new BrowserWindow({
    width: 960,
    height: 540,
    show: false,
    frame: false,
    skipTaskbar: true,
    backgroundColor: "#000000",
    autoHideMenuBar: true,
    title: "GraceCast Output",
    icon: windowIcon,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  output.on("closed", () => { output = null; });
  output.webContents.on("did-finish-load", () => revealOutput());
  loadUrl(output, "output");
  return output;
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  protocol.handle("media", (request) => {
    const url = new URL(request.url);
    const filename = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
    if (!filename || filename.includes("..") || filename.includes("/") || filename.includes("\\")) {
      return new Response("bad path", { status: 400 });
    }
    const file = path.join(mediaDir(), filename);
    return net.fetch(pathToFileURL(file).href);
  });

  ipcMain.on("window:minimize", () => operator?.minimize());
  ipcMain.on("window:toggle-maximize", () => {
    if (!operator) return;
    if (operator.isMaximized()) operator.unmaximize();
    else operator.maximize();
  });
  ipcMain.on("window:close", () => {
    destroyOutput();
    if (operator && !operator.isDestroyed()) operator.close();
    else app.quit();
  });

  ipcMain.handle("storage:read", (_event, name) => {
    const file = storagePath(name);
    if (!file || !fs.existsSync(file)) return null;
    return JSON.parse(fs.readFileSync(file, "utf8"));
  });
  ipcMain.handle("storage:write", (_event, name, data) => {
    const file = storagePath(name);
    if (!file) return false;
    fs.mkdirSync(dataDir(), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data));
    return true;
  });
  ipcMain.handle("displays:list", () => {
    const primary = screen.getPrimaryDisplay().id;
    return screen.getAllDisplays().map((display) => ({
      id: display.id,
      label: display.label || "Display",
      width: display.size.width,
      height: display.size.height,
      primary: display.id === primary,
    }));
  });
  ipcMain.handle("output:open", () => {
    ensureOutput();
    return true;
  });
  ipcMain.handle("output:close", () => {
    if (output && !output.isDestroyed()) {
      output.setAlwaysOnTop(false);
      output.hide();
    }
    return true;
  });
  ipcMain.handle("output:setDisplay", (_event, id) => {
    outputDisplayId = Number(id);
    if (output && !output.isDestroyed() && output.isVisible()) revealOutput();
    return true;
  });
  ipcMain.on("presentation:set", (_event, state) => {
    liveState = state;
    sendLive(output);
  });
  ipcMain.handle("presentation:get", () => liveState);
  ipcMain.handle("media:import", async () => {
    const result = await dialog.showOpenDialog(operator, {
      properties: ["openFile"],
      filters: [{ name: "Media", extensions: ["png", "jpg", "jpeg", "webp", "gif", "mp4", "webm", "mov"] }],
    });
    if (result.canceled || !result.filePaths[0]) return null;
    const source = result.filePaths[0];
    const ext = path.extname(source).toLowerCase();
    const id = crypto.randomUUID();
    const filename = `${id}${ext}`;
    fs.mkdirSync(mediaDir(), { recursive: true });
    fs.copyFileSync(source, path.join(mediaDir(), filename));
    const kind = [".mp4", ".webm", ".mov"].includes(ext) ? "video" : "image";
    return { id, name: path.basename(source), kind, filename };
  });
  ipcMain.handle("media:delete", (_event, filename) => {
    if (!filename || filename.includes("..") || /[\\/]/.test(filename)) return false;
    const file = path.join(mediaDir(), filename);
    if (fs.existsSync(file)) fs.unlinkSync(file);
    return true;
  });
  ipcMain.handle("dialog:saveService", async (_event, service) => {
    const safeName = String(service?.name || "schedule").replace(/[<>:"/\\|?*]/g, " ").trim() || "schedule";
    const result = await dialog.showSaveDialog(operator, {
      title: "Save schedule",
      defaultPath: safeName.toLowerCase().endsWith(".gc") ? safeName : `${safeName}.gc`,
      filters: [{ name: "GraceCast schedule", extensions: ["gc"] }],
    });
    if (result.canceled || !result.filePath) return null;
    const filePath = result.filePath.toLowerCase().endsWith(".gc") ? result.filePath : `${result.filePath}.gc`;
    fs.writeFileSync(filePath, JSON.stringify(service, null, 2));
    return filePath;
  });
  ipcMain.handle("dialog:openService", async () => {
    const result = await dialog.showOpenDialog(operator, {
      title: "Open schedule",
      properties: ["openFile"],
      filters: [
        { name: "GraceCast schedule", extensions: ["gc"] },
        { name: "Older schedules", extensions: ["json"] },
      ],
    });
    if (result.canceled || !result.filePaths[0]) return null;
    return JSON.parse(fs.readFileSync(result.filePaths[0], "utf8"));
  });
  ipcMain.handle("bible:load", (_event, version = "kjv") => {
    const id = version === "asv" ? "asv" : "kjv";
    const dev = path.join(__dirname, `../public/bible/${id}.json`);
    const built = path.join(__dirname, `../dist/bible/${id}.json`);
    const file = !app.isPackaged && fs.existsSync(dev) ? dev : built;
    return JSON.parse(fs.readFileSync(file, "utf8"));
  });
  ipcMain.handle("shell:openExternal", async (_event, url) => {
    if (typeof url !== "string") return false;
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      return false;
    }
    if (parsed.protocol !== "https:" || parsed.hostname !== "github.com") return false;
    if (parsed.pathname !== "/SyntaxV3X0/GraceCast/issues/new" && parsed.pathname !== "/SyntaxV3X0/GraceCast/issues") return false;
    await shell.openExternal(parsed.toString());
    return true;
  });

  ipcMain.handle("bible:importFile", async () => {
    const result = await dialog.showOpenDialog(operator, {
      title: "Import scripture",
      properties: ["openFile"],
      filters: [
        { name: "Bible files", extensions: ["json", "fsb", "xml", "xmm", "xms", "osis"] },
        { name: "All files", extensions: ["*"] },
      ],
    });
    if (result.canceled || !result.filePaths[0]) return null;
    const filePath = result.filePaths[0];
    const buffer = fs.readFileSync(filePath);
    const utf8 = buffer.toString("utf8");
    const text = utf8.includes("\uFFFD") ? buffer.toString("latin1") : utf8.replace(/^\uFEFF/, "");
    return { name: path.basename(filePath), text };
  });

  createOperator();
});

app.on("second-instance", () => {
  if (!operator) return;
  if (operator.isMinimized()) operator.restore();
  operator.focus();
});

app.on("before-quit", () => {
  destroyOutput();
});

app.on("window-all-closed", () => {
  app.quit();
});
