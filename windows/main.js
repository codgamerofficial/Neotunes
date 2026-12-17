const {
  app,
  BrowserWindow,
  Menu,
  Tray,
  globalShortcut,
  ipcMain,
  nativeImage,
  shell,
} = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');

const CLOUD_URL = 'https://neotunes.vercel.app';
const LOCAL_URL = 'http://localhost:3002';

const CONFIG_PATH = path.join(app.getPath('userData'), 'desktop-config.json');

function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    }
  } catch {
    // Ignore parse error
  }
  return {
    serverMode: 'auto', // 'auto' | 'cloud' | 'local'
    minimizeToTray: true,
    alwaysOnTop: false,
  };
}

function saveConfig(cfg) {
  try {
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), 'utf8');
  } catch {
    // Ignore write failure
  }
}

function getWindowsVersionInfo() {
  const parts = os.release().split('.').map((n) => parseInt(n, 10) || 0);
  const major = parts[0] || 0;
  const minor = parts[1] || 0;
  const build = parts[2] || 0;
  const isWin10OrNewer = major >= 10;
  const isWin11 = major >= 10 && build >= 22000;
  const isLegacyWin = major > 0 && (major < 10 || (major === 6 && minor >= 1));
  return { major, minor, build, isWin10OrNewer, isWin11, isLegacyWin };
}

function getChromiumMajor() {
  const raw = process.versions.chrome || '108.0.0.0';
  return parseInt(raw.split('.')[0], 10) || 108;
}

function checkLocalServerAlive(timeoutMs = 1100) {
  return new Promise((resolve) => {
    const req = http.get(LOCAL_URL, (res) => {
      res.resume();
      resolve(res.statusCode < 500);
    });
    req.setTimeout(timeoutMs, () => {
      req.destroy();
      resolve(false);
    });
    req.on('error', () => resolve(false));
  });
}

// Single-instance lock across all Windows builds
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

let config = loadConfig();
let mainWindow = null;
let splashWindow = null;
let stageWindow = null;
let tray = null;
let isQuitting = false;
let currentBaseUrl = CLOUD_URL;
let playbackState = {
  isPlaying: false,
  title: 'NeoTunes Studio',
  artist: 'Ready to Stream',
};

function loadAssetImage(name) {
  const fullPath = path.join(__dirname, 'assets', name);
  try {
    return nativeImage.createFromPath(fullPath);
  } catch {
    return nativeImage.createEmpty();
  }
}

function resolveAppIconPath() {
  const icoPath = path.join(__dirname, 'build', 'icon.ico');
  if (fs.existsSync(icoPath)) return icoPath;
  return path.join(__dirname, 'assets', 'tray-icon.png');
}

function sendMediaCommandToRenderer(cmd) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('main:media-command', cmd);
  }
}

function updateTaskbarThumbBar() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (typeof mainWindow.setThumbarButtons !== 'function') return;

  try {
    mainWindow.setThumbarButtons([
      {
        tooltip: 'Previous Track',
        icon: loadAssetImage('prev.png'),
        click: () => sendMediaCommandToRenderer('prev'),
      },
      {
        tooltip: playbackState.isPlaying ? 'Pause' : 'Play',
        icon: loadAssetImage(playbackState.isPlaying ? 'pause.png' : 'play.png'),
        click: () => sendMediaCommandToRenderer('play-pause'),
      },
      {
        tooltip: 'Next Track',
        icon: loadAssetImage('next.png'),
        click: () => sendMediaCommandToRenderer('next'),
      },
    ]);
  } catch {
    // Graceful skip on older shell environments
  }
}

function updateTrayMenu() {
  if (!tray) return;

  const trackLabel =
    playbackState.title && playbackState.title !== 'NeoTunes Studio'
      ? `${playbackState.isPlaying ? '▶' : '❚❚'} ${playbackState.title} — ${playbackState.artist}`
      : 'NeoTunes Desktop • Ready';

  let openAtLogin = false;
  try {
    openAtLogin = Boolean(app.getLoginItemSettings().openAtLogin);
  } catch {
    openAtLogin = false;
  }

  const menu = Menu.buildFromTemplate([
    { label: trackLabel.slice(0, 64), enabled: false },
    { type: 'separator' },
    {
      label: playbackState.isPlaying ? 'Pause' : 'Play',
      click: () => sendMediaCommandToRenderer('play-pause'),
    },
    { label: 'Next Track', click: () => sendMediaCommandToRenderer('next') },
    { label: 'Previous Track', click: () => sendMediaCommandToRenderer('prev') },
    { type: 'separator' },
    {
      label: 'Open 2nd-Screen Lyrics Stage (Ctrl+Shift+L)',
      click: () => openLyricsStageWindow(),
    },
    {
      label: 'Always on Top',
      type: 'checkbox',
      checked: Boolean(config.alwaysOnTop),
      click: (item) => {
        config.alwaysOnTop = item.checked;
        saveConfig(config);
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.setAlwaysOnTop(config.alwaysOnTop);
        }
      },
    },
    {
      label: 'Minimize to System Tray on Close',
      type: 'checkbox',
      checked: config.minimizeToTray !== false,
      click: (item) => {
        config.minimizeToTray = item.checked;
        saveConfig(config);
      },
    },
    {
      label: 'Start NeoTunes with Windows',
      type: 'checkbox',
      checked: openAtLogin,
      click: (item) => {
        try {
          app.setLoginItemSettings({ openAtLogin: item.checked });
        } catch {
          // Ignore if blocked by group policy
        }
      },
    },
    {
      label: 'Audio Server Source',
      submenu: [
        {
          label: 'Auto (Local if Running, else Cloud)',
          type: 'radio',
          checked: config.serverMode === 'auto',
          click: () => switchTargetServer('auto'),
        },
        {
          label: 'Cloud Studio (neotunes.vercel.app)',
          type: 'radio',
          checked: config.serverMode === 'cloud',
          click: () => switchTargetServer('cloud'),
        },
        {
          label: 'Local Dev Server (localhost:3002)',
          type: 'radio',
          checked: config.serverMode === 'local',
          click: () => switchTargetServer('local'),
        },
      ],
    },
    { type: 'separator' },
    {
      label: 'Show NeoTunes Window',
      click: () => {
        if (mainWindow) {
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    {
      label: 'Quit NeoTunes',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(menu);
  tray.setToolTip(trackLabel.slice(0, 127));
}

function buildAppMenu() {
  const template = [
    {
      label: 'NeoTunes',
      submenu: [
        { label: 'Home', accelerator: 'CmdOrCtrl+H', click: () => mainWindow?.loadURL(`${currentBaseUrl}/`) },
        { label: 'Search', accelerator: 'CmdOrCtrl+L', click: () => mainWindow?.loadURL(`${currentBaseUrl}/search`) },
        { label: '2nd-Screen Lyrics Stage', accelerator: 'CmdOrCtrl+Shift+L', click: () => openLyricsStageWindow() },
        { type: 'separator' },
        { label: 'Reload', accelerator: 'F5', click: () => mainWindow?.reload() },
        {
          label: 'Quit NeoTunes',
          accelerator: 'CmdOrCtrl+Q',
          click: () => {
            isQuitting = true;
            app.quit();
          },
        },
      ],
    },
    {
      label: 'Playback',
      submenu: [
        { label: 'Play / Pause', click: () => sendMediaCommandToRenderer('play-pause') },
        { label: 'Next Track', click: () => sendMediaCommandToRenderer('next') },
        { label: 'Previous Track', click: () => sendMediaCommandToRenderer('prev') },
        { label: 'Mute / Unmute', click: () => sendMediaCommandToRenderer('toggle-mute') },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'togglefullscreen' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { role: 'resetZoom' },
        { role: 'toggleDevTools' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function parseStartupIntent(argv) {
  const args = Array.isArray(argv) ? argv : [];
  let targetPath = '/';
  let openStage = args.includes('--lyrics-stage');

  if (args.includes('--search')) {
    targetPath = '/search';
  }
  const deepLink = args.find((a) => typeof a === 'string' && a.startsWith('neotunes://'));
  if (deepLink) {
    try {
      const cleaned = deepLink.replace(/^neotunes:\/\//i, '');
      if (cleaned.startsWith('lyrics/stage')) {
        openStage = true;
      } else if (cleaned) {
        targetPath = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
      }
    } catch {
      // Ignore malformed deep link
    }
  }
  return { targetPath, openStage };
}

function openLyricsStageWindow() {
  if (stageWindow && !stageWindow.isDestroyed()) {
    if (stageWindow.isMinimized()) stageWindow.restore();
    stageWindow.show();
    stageWindow.focus();
    return;
  }

  const winInfo = getWindowsVersionInfo();
  const stageOpts = {
    width: 1020,
    height: 660,
    minWidth: 480,
    minHeight: 360,
    title: 'NeoTunes — Kinetic Lyrics Stage',
    icon: resolveAppIconPath(),
    backgroundColor: '#05070b',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      additionalArguments: winInfo.isWin10OrNewer ? ['--neotunes-caption-overlay=1'] : [],
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  };

  if (winInfo.isWin10OrNewer) {
    stageOpts.titleBarStyle = 'hidden';
    stageOpts.titleBarOverlay = { color: '#00000000', symbolColor: '#f5f5f7', height: 34 };
  }

  stageWindow = new BrowserWindow(stageOpts);
  stageWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url).catch(() => {});
    }
    return { action: 'deny' };
  });
  stageWindow.webContents.on('did-finish-load', () => {
    if (stageWindow && !stageWindow.isDestroyed()) {
      injectCompatibilityStyles(stageWindow.webContents);
    }
  });
  stageWindow.webContents.on('did-navigate-in-page', () => {
    if (stageWindow && !stageWindow.isDestroyed()) {
      injectCompatibilityStyles(stageWindow.webContents);
    }
  });
  stageWindow.webContents.on('did-fail-load', (_event, errorCode, _desc, validatedUrl, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    if (validatedUrl && !validatedUrl.startsWith('file://') && stageWindow && !stageWindow.isDestroyed()) {
      stageWindow.loadFile(path.join(__dirname, 'offline.html'));
    }
  });
  stageWindow.loadURL(`${currentBaseUrl}/lyrics/stage`);
  stageWindow.on('closed', () => {
    stageWindow = null;
  });
}

async function resolveTargetUrl() {
  if (process.env.NEOTUNES_DESKTOP_URL) {
    return process.env.NEOTUNES_DESKTOP_URL.replace(/\/+$/, '');
  }
  if (config.serverMode === 'local') return LOCAL_URL;
  if (config.serverMode === 'cloud') return CLOUD_URL;
  const localAlive = await checkLocalServerAlive(1000);
  return localAlive ? LOCAL_URL : CLOUD_URL;
}

async function switchTargetServer(mode) {
  config.serverMode = mode;
  saveConfig(config);
  currentBaseUrl = await resolveTargetUrl();
  updateTrayMenu();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.loadURL(currentBaseUrl);
  }
}

function injectCompatibilityStyles(wc) {
  const winInfo = getWindowsVersionInfo();
  const chromeMajor = getChromiumMajor();

  // Add subtle drag strip on Win 10/11 hidden titlebar & enforce safe right caption inset without blocking buttons
  if (winInfo.isWin10OrNewer) {
    wc.executeJavaScript(`
      try {
        document.documentElement.setAttribute('data-desktop-overlay', 'true');
        document.documentElement.style.setProperty('--desktop-caption-right', '148px');
        document.documentElement.style.setProperty('--desktop-caption-top', '6px');
        document.documentElement.style.setProperty('--desktop-caption-height', '36px');
      } catch {}
    `).catch(() => {});

    wc.insertCSS(`
      :root {
        --desktop-caption-right: 148px !important;
        --desktop-caption-top: 6px !important;
        --desktop-caption-height: 36px !important;
      }
      body::before {
        content: "";
        position: fixed;
        top: 0;
        left: 0;
        right: 152px;
        height: 26px;
        -webkit-app-region: drag;
        z-index: 9998;
        pointer-events: none;
      }
      button, a, input, select, textarea, [role="button"], [role="slider"] {
        -webkit-app-region: no-drag;
      }
    `).catch(() => {});
  }

  // Fallback for Windows 7/8/8.1 Chromium 108 where CSS color-mix() is unsupported
  if (chromeMajor < 111) {
    wc.insertCSS(`
      ::-webkit-scrollbar { width: 6px; height: 6px; }
      ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.2); border-radius: 99px; }
      ::-webkit-scrollbar-track { background: transparent; }
    `).catch(() => {});
  }
}

async function createWindows(startupIntent = { targetPath: '/', openStage: false }) {
  const winInfo = getWindowsVersionInfo();
  const iconPath = resolveAppIconPath();

  splashWindow = new BrowserWindow({
    width: 420,
    height: 320,
    frame: false,
    resizable: false,
    transparent: false,
    backgroundColor: '#05070b',
    icon: iconPath,
    alwaysOnTop: true,
    center: true,
  });
  splashWindow.loadFile(path.join(__dirname, 'splash.html'));

  currentBaseUrl = await resolveTargetUrl();

  const mainOpts = {
    width: 1280,
    height: 820,
    minWidth: 380,
    minHeight: 600,
    show: false,
    title: "NeoTunes '27 — Lossless Music Studio",
    icon: iconPath,
    backgroundColor: '#05070b',
    alwaysOnTop: Boolean(config.alwaysOnTop),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      additionalArguments: winInfo.isWin10OrNewer ? ['--neotunes-caption-overlay=1'] : [],
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false, // Keep audio clock + lyrics smooth when minimized to tray
    },
  };

  if (winInfo.isWin10OrNewer) {
    mainOpts.titleBarStyle = 'hidden';
    mainOpts.titleBarOverlay = {
      color: '#00000000',
      symbolColor: '#f5f5f7',
      height: 34,
    };
  }

  mainWindow = new BrowserWindow(mainOpts);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.includes('/lyrics/stage')) {
      openLyricsStageWindow();
      return { action: 'deny' };
    }
    if (url.startsWith('http://') || url.startsWith('https://')) {
      if (url.startsWith(CLOUD_URL) || url.startsWith(LOCAL_URL)) {
        return { action: 'allow' };
      }
      shell.openExternal(url).catch(() => {});
      return { action: 'deny' };
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('did-finish-load', () => {
    injectCompatibilityStyles(mainWindow.webContents);
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.close();
      splashWindow = null;
    }
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible()) {
      mainWindow.show();
      updateTaskbarThumbBar();
    }
  });

  mainWindow.webContents.on('did-navigate-in-page', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      injectCompatibilityStyles(mainWindow.webContents);
    }
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, _desc, validatedUrl, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    if (validatedUrl && !validatedUrl.startsWith('file://')) {
      if (splashWindow && !splashWindow.isDestroyed()) {
        splashWindow.close();
        splashWindow = null;
      }
      mainWindow.loadFile(path.join(__dirname, 'offline.html'));
      mainWindow.show();
    }
  });

  mainWindow.on('close', (e) => {
    if (!isQuitting && config.minimizeToTray !== false) {
      e.preventDefault();
      mainWindow.hide();
      return;
    }
    if (stageWindow && !stageWindow.isDestroyed()) {
      stageWindow.close();
    }
  });

  const initialPath = startupIntent?.targetPath && startupIntent.targetPath !== '/' ? startupIntent.targetPath : '';
  mainWindow.loadURL(`${currentBaseUrl}${initialPath}`);
  if (startupIntent?.openStage) {
    openLyricsStageWindow();
  }

  // Fallback splash timeout if network takes long
  setTimeout(() => {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.close();
      splashWindow = null;
    }
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible()) {
      mainWindow.show();
      updateTaskbarThumbBar();
    }
  }, 7500);
}

function registerSystemTray() {
  tray = new Tray(loadAssetImage('tray-icon.png'));
  updateTrayMenu();
  tray.on('double-click', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function registerGlobalMediaKeys() {
  const keys = [
    ['MediaPlayPause', () => sendMediaCommandToRenderer('play-pause')],
    ['MediaNextTrack', () => sendMediaCommandToRenderer('next')],
    ['MediaPreviousTrack', () => sendMediaCommandToRenderer('prev')],
    ['CommandOrControl+Shift+L', () => openLyricsStageWindow()],
  ];
  for (const [acc, handler] of keys) {
    try {
      globalShortcut.register(acc, handler);
    } catch {
      // Ignore hotkey conflict with other media apps
    }
  }
}

function registerTaskbarJumpList() {
  if (typeof app.setUserTasks !== 'function') return;
  try {
    app.setUserTasks([
      {
        program: process.execPath,
        arguments: '--lyrics-stage',
        iconPath: resolveAppIconPath(),
        iconIndex: 0,
        title: 'Kinetic Lyrics Stage',
        description: 'Open 2nd-Screen Lyrics Display',
      },
      {
        program: process.execPath,
        arguments: '--search',
        iconPath: resolveAppIconPath(),
        iconIndex: 0,
        title: 'Search Music',
        description: 'Search songs, artists & playlists',
      },
    ]);
  } catch {
    // Graceful skip on legacy environments
  }
}

app.setAppUserModelId('com.neotunes.desktop');

// Use standard Chrome UA so Google OAuth & media providers never block embedded Electron webviews
try {
  if (app.userAgentFallback) {
    app.userAgentFallback = app.userAgentFallback
      .replace(/\s*Electron\/[^\s]+/gi, '')
      .replace(/\s*NeoTunesDesktop\/[^\s]+/gi, '');
  }
} catch {
  // Ignore
}

// Prevent Chromium throttling audio playback when minimized
try {
  app.commandLine.appendSwitch('disable-renderer-backgrounding');
  app.commandLine.appendSwitch('disable-background-timer-throttling');
  app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
} catch {
  // Ignore
}

if (!app.isDefaultProtocolClient('neotunes')) {
  try {
    app.setAsDefaultProtocolClient('neotunes');
  } catch {
    // Ignore
  }
}

app.on('second-instance', (_event, argv) => {
  const intent = parseStartupIntent(argv);
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
    if (intent.targetPath && intent.targetPath !== '/') {
      mainWindow.loadURL(`${currentBaseUrl}${intent.targetPath}`);
    }
  }
  if (intent.openStage) {
    openLyricsStageWindow();
  }
});

ipcMain.on('desktop:playback-state', (_event, payload) => {
  if (!payload || typeof payload !== 'object') return;
  playbackState = {
    isPlaying: Boolean(payload.isPlaying),
    title: payload.title ? String(payload.title) : 'NeoTunes Studio',
    artist: payload.artist ? String(payload.artist) : 'Ready to Stream',
  };
  if (mainWindow && !mainWindow.isDestroyed()) {
    const titleStr =
      payload.title && payload.artist
        ? `${payload.title} — ${payload.artist} • NeoTunes`
        : 'NeoTunes — Hi-Res Music Studio';
    mainWindow.setTitle(titleStr);
  }
  updateTaskbarThumbBar();
  updateTrayMenu();
});

ipcMain.on('desktop:media-command', (_event, cmd) => {
  if (typeof cmd === 'string' && cmd) {
    sendMediaCommandToRenderer(cmd);
  }
});

ipcMain.on('desktop:theme-changed', (_event, theme) => {
  if (!getWindowsVersionInfo().isWin10OrNewer) return;
  const symbolColor = theme === 'light' ? '#111827' : '#f5f5f7';
  try {
    mainWindow?.setTitleBarOverlay?.({ color: '#00000000', symbolColor, height: 34 });
    stageWindow?.setTitleBarOverlay?.({ color: '#00000000', symbolColor: '#f5f5f7', height: 34 });
  } catch {
    // Graceful skip if Electron 22 legacy environment lacks dynamic setTitleBarOverlay
  }
});

ipcMain.on('desktop:open-lyrics-stage', () => openLyricsStageWindow());

ipcMain.on('desktop:retry-connect', async () => {
  currentBaseUrl = await resolveTargetUrl();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.loadURL(currentBaseUrl);
  }
});

ipcMain.on('desktop:switch-server', (_event, mode) => {
  if (mode === 'cloud' || mode === 'local' || mode === 'auto') {
    switchTargetServer(mode);
  }
});

if (gotLock) {
  app.whenReady().then(async () => {
    buildAppMenu();
    await createWindows(parseStartupIntent(process.argv));
    registerSystemTray();
    registerGlobalMediaKeys();
    registerTaskbarJumpList();
  });
}

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('will-quit', () => {
  try {
    globalShortcut.unregisterAll();
  } catch {
    // Ignore
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && isQuitting) {
    app.quit();
  }
});
