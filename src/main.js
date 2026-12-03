// Boinky - main process
// One transparent, click-through, always-on-top overlay holds the robot.
//   Windows: overlay = work area (robot walks on the taskbar)
//   macOS:   overlay = whole display incl. menu bar (robot can live in the notch "island")
// Plus: a triple-tap panel (notes / reminders / focus / settings) and pinned sticky-note windows.

const {
  app, BrowserWindow, screen, ipcMain, Tray, Menu, nativeImage, powerMonitor,
  systemPreferences, shell, Notification, desktopCapturer, session,
} = require('electron');
const path = require('path');
const fs = require('fs');

const isMac = process.platform === 'darwin';
const isWin = process.platform === 'win32';

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required'); // sound effects
if (isWin) app.setAppUserModelId('app.techyzncode.boinky'); // needed for Windows notifications

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  boot();
}

function boot() {
  const PRELOAD = path.join(__dirname, 'preload.js');
  const userData = app.getPath('userData');

  // ---------------------------------------------------------------- settings
  const SETTINGS_FILE = path.join(userData, 'settings.json');
  const DEFAULTS = {
    home: isMac ? 'island' : 'ground', // 'island' | 'ground'
    size: 'medium',                   // small | medium | large
    quiet: false,                     // hide speech bubbles
    hidden: false,
    launchAtLogin: true,
    firstRun: true,
    sound: true,                      // sound effects
    voice: true,                      // robot babble when talking
    volume: 0.55,
    musicDance: false,                // Windows: listen to system audio and dance
    accent: 'orange',                 // antenna colour
  };
  let settings = { ...DEFAULTS };
  try { settings = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')) }; } catch {}
  const saveSettings = () => writeJson(SETTINGS_FILE, settings);

  // ---------------------------------------------------------------- notes & reminders
  const DATA_FILE = path.join(userData, 'data.json');
  let data = { notes: [], reminders: [] };
  try { data = { ...data, ...JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) }; } catch {}
  let dataTimer = null;
  const saveData = () => { clearTimeout(dataTimer); dataTimer = setTimeout(() => writeJson(DATA_FILE, data), 300); };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function writeJson(file, obj) {
    try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(obj, null, 2)); } catch {}
  }

  let focus = null; // { kind: 'focus' | 'break', endsAt, total }

  let win = null;      // the robot overlay
  let panel = null;    // triple-tap panel
  let tray = null;
  let hookOn = false;
  const stickies = new Map();

  const send = (ch, payload) => { if (win && !win.isDestroyed()) win.webContents.send(ch, payload); };
  const broadcast = (ch, payload) => { for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(ch, payload); };
  const state = () => ({ notes: data.notes, reminders: data.reminders, settings, focus, platform: process.platform, hook: hookOn });
  const pushData = () => broadcast('data', state());

  // ---------------------------------------------------------------- geometry
  function geometry() {
    const d = screen.getPrimaryDisplay();
    if (isMac) {
      const b = d.bounds, wa = d.workArea;
      const menuH = wa.y - b.y;
      return { rect: { x: b.x, y: b.y, width: b.width, height: b.height }, floor: wa.y + wa.height - b.y, menuH, hasNotch: menuH >= 30 };
    }
    const wa = d.workArea;
    return { rect: { ...wa }, floor: wa.height, menuH: 0, hasNotch: false };
  }

  function pushGeometry() {
    if (!win) return;
    const g = geometry();
    win.setBounds(g.rect);
    send('geometry', { width: g.rect.width, height: g.rect.height, ox: g.rect.x, oy: g.rect.y, floor: g.floor, menuH: g.menuH, hasNotch: g.hasNotch, platform: process.platform, hook: hookOn });
  }

  // ---------------------------------------------------------------- robot overlay
  function createWindow() {
    const g = geometry();
    win = new BrowserWindow({
      ...g.rect,
      transparent: true,
      backgroundColor: '#00000000',
      frame: false,
      hasShadow: false,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      focusable: isMac, // Windows: clicking Boinky never steals focus from your typing
      enableLargerThanScreen: true,
      show: false,
      type: isMac ? 'panel' : undefined,
      roundedCorners: false,
      webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
    });
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    win.setIgnoreMouseEvents(true, { forward: true });
    win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
    win.once('ready-to-show', () => { win.setBounds(g.rect); if (!settings.hidden) win.showInactive(); });
    win.webContents.on('did-finish-load', () => {
      pushGeometry();
      send('settings', settings);
      send('focus', { active: focus });
      if (settings.firstRun) {
        send('cmd', 'hello');
        settings.firstRun = false;
        saveSettings();
      }
    });
    setInterval(() => {
      if (win && !win.isDestroyed() && win.isVisible()) { win.setAlwaysOnTop(true, 'screen-saver'); if (!isMac) win.moveTop(); }
    }, 4000);
  }

  // Windows: let the robot hear system audio (loopback) for "dance to music". Only the volume
  // level is analysed inside the app; nothing is recorded or sent anywhere.
  function setupMusicCapture() {
    if (!isWin) return;
    session.defaultSession.setDisplayMediaRequestHandler((_req, cb) => {
      desktopCapturer.getSources({ types: ['screen'] })
        .then((s) => cb({ video: s[0], audio: 'loopback' }))
        .catch(() => cb({}));
    });
  }

  // ---------------------------------------------------------------- panel (triple tap)
  function openPanel(pt, tab) {
    const W = 380, H = 560;
    if (!panel || panel.isDestroyed()) {
      panel = new BrowserWindow({
        width: W, height: H, frame: false, transparent: true, backgroundColor: '#00000000', resizable: false,
        skipTaskbar: true, alwaysOnTop: true, show: false, fullscreenable: false, maximizable: false,
        minimizable: false, hasShadow: false, roundedCorners: false,
        webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false },
      });
      panel.setAlwaysOnTop(true, 'pop-up-menu');
      panel.loadFile(path.join(__dirname, 'panel', 'panel.html'));
      panel.on('blur', () => { if (panel && !panel.isDestroyed() && !panel.webContents.isDevToolsOpened()) panel.hide(); });
    }
    const p = pt || screen.getCursorScreenPoint();
    const wa = screen.getDisplayNearestPoint(p).workArea;
    let x = Math.round(p.x - W / 2);
    let y = Math.round(p.y - H - 10);
    if (y < wa.y + 8) y = Math.round(p.y + 30); // robot is up in the island -> open below
    x = Math.max(wa.x + 8, Math.min(wa.x + wa.width - W - 8, x));
    y = Math.max(wa.y + 8, Math.min(wa.y + wa.height - H - 8, y));
    panel.setPosition(x, y);
    const show = () => {
      if (isMac) app.focus({ steal: true });
      panel.show();
      panel.focus();
      panel.webContents.send('panel:shown', { tab, state: state() });
    };
    if (panel.webContents.isLoading()) panel.webContents.once('did-finish-load', show); else show();
  }

  // ---------------------------------------------------------------- sticky notes on the desktop
  function syncStickies() {
    data.notes.forEach((n, i) => { if (n.pinned && !stickies.has(n.id)) createSticky(n, i); });
    for (const [id, w] of stickies) {
      const n = data.notes.find((x) => x.id === id);
      if (!n || !n.pinned) { if (!w.isDestroyed()) w.close(); stickies.delete(id); }
      else if (!w.isDestroyed()) w.setAlwaysOnTop(!!n.onTop, 'floating');
    }
  }

  function createSticky(n, i) {
    const wa = screen.getPrimaryDisplay().workArea;
    const b = n.bounds || { x: wa.x + wa.width - 270 - (i % 5) * 30, y: wa.y + 40 + (i % 5) * 30, width: 240, height: 220 };
    const w = new BrowserWindow({
      ...b, minWidth: 170, minHeight: 130, frame: false, transparent: true, backgroundColor: '#00000000',
      resizable: true, skipTaskbar: true, alwaysOnTop: !!n.onTop, show: false, hasShadow: false,
      fullscreenable: false, maximizable: false, minimizable: false, roundedCorners: false,
      webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false },
    });
    w.loadFile(path.join(__dirname, 'sticky', 'sticky.html'), { query: { id: n.id } });
    w.once('ready-to-show', () => w.showInactive());
    let t = null;
    const saveBounds = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        const nn = data.notes.find((x) => x.id === n.id);
        if (nn && !w.isDestroyed()) { nn.bounds = w.getBounds(); saveData(); }
      }, 400);
    };
    w.on('moved', saveBounds);
    w.on('resized', saveBounds);
    w.on('closed', () => stickies.delete(n.id));
    stickies.set(n.id, w);
  }

  // ---------------------------------------------------------------- reminders + focus timer
  function notify(title, body) {
    try { if (Notification.isSupported()) new Notification({ title, body, silent: true }).show(); } catch {}
  }

  setInterval(() => {
    const t = Date.now();
    let changed = false;
    for (const r of data.reminders) {
      if (!r.done && r.due <= t) {
        send('reminder', { id: r.id, text: r.text });
        notify('⏰ Boinky reminder', r.text);
        if (r.repeat === 'daily') { while (r.due <= t) r.due += 86400000; } else { r.done = true; r.doneAt = t; }
        changed = true;
      }
    }
    const before = data.reminders.length;
    data.reminders = data.reminders.filter((r) => !r.done || t - (r.doneAt || 0) < 86400000);
    if (data.reminders.length !== before) changed = true;
    if (focus && t >= focus.endsAt) {
      const kind = focus.kind;
      focus = null;
      broadcast('focus', { active: null, done: kind });
      notify(kind === 'focus' ? '🎯 Focus session done!' : '☕ Break is over', kind === 'focus' ? 'Nice work. Take a short break.' : 'Back to it!');
      changed = true;
    }
    if (changed) { saveData(); pushData(); }
  }, 1000);

  // ---------------------------------------------------------------- keyboard sync
  // Only "a key was pressed" (and whether it was Enter) is sent to the robot. Never which key.
  function startHook() {
    if (hookOn) return true;
    if (isMac && !systemPreferences.isTrustedAccessibilityClient(false)) return false;
    try {
      const { uIOhook, UiohookKey: K } = require('uiohook-napi');
      const ignore = new Set([K.Shift, K.ShiftRight, K.Ctrl, K.CtrlRight, K.Alt, K.AltRight, K.Meta, K.MetaRight, K.CapsLock, K.Escape].filter((v) => v !== undefined));
      uIOhook.on('keydown', (e) => {
        if (ignore.has(e.keycode)) return;
        if (e.ctrlKey || e.metaKey) return;
        if (panel && !panel.isDestroyed() && panel.isFocused()) return; // typing in Boinky's own panel
        for (const w of stickies.values()) if (!w.isDestroyed() && w.isFocused()) return;
        send('key', { enter: e.keycode === K.Enter || e.keycode === K.NumpadEnter });
      });
      uIOhook.start();
      hookOn = true;
      app.on('will-quit', () => { try { uIOhook.stop(); } catch {} });
      pushGeometry();
      return true;
    } catch (err) {
      console.error('keyboard hook failed', err);
      return false;
    }
  }

  function ensureKeyboard() {
    if (startHook() || !isMac) return;
    systemPreferences.isTrustedAccessibilityClient(true); // macOS permission prompt
    const t = setInterval(() => { if (startHook()) { clearInterval(t); send('cmd', 'synced'); buildMenu(); } }, 3000);
  }

  // ---------------------------------------------------------------- settings / tray
  function setSetting(k, v) {
    if (!(k in DEFAULTS)) return;
    settings[k] = v;
    saveSettings();
    send('settings', settings);
    pushData();
    buildMenu();
    if (k === 'launchAtLogin') applyLogin();
    if (k === 'hidden') { if (v) win.hide(); else win.showInactive(); }
  }

  function applyLogin() {
    if (!app.isPackaged) return;
    app.setLoginItemSettings({ openAtLogin: !!settings.launchAtLogin, openAsHidden: true });
  }

  function menuTemplate() {
    return [
      { label: `Boinky ${app.getVersion()}`, enabled: false },
      { type: 'separator' },
      { label: 'Notes, reminders & focus…', click: () => openPanel(null, 'notes') },
      { label: 'Say hi', click: () => send('cmd', 'poke') },
      { label: 'Dance!', click: () => send('cmd', 'dance') },
      { label: 'Nap time', click: () => send('cmd', 'sleep') },
      { type: 'separator' },
      { label: 'Sounds', type: 'checkbox', checked: settings.sound, click: (i) => setSetting('sound', i.checked) },
      ...(isWin ? [{ label: 'Dance to music 🎧', type: 'checkbox', checked: settings.musicDance, click: (i) => setSetting('musicDance', i.checked) }] : []),
      {
        label: 'Home', submenu: [
          { label: isMac ? 'Top island (notch)' : 'Top island', type: 'radio', checked: settings.home === 'island', click: () => setSetting('home', 'island') },
          { label: isMac ? 'Above the Dock' : 'On the taskbar', type: 'radio', checked: settings.home === 'ground', click: () => setSetting('home', 'ground') },
        ],
      },
      {
        label: 'Size', submenu: ['small', 'medium', 'large'].map((s) => ({
          label: s[0].toUpperCase() + s.slice(1), type: 'radio', checked: settings.size === s, click: () => setSetting('size', s),
        })),
      },
      { label: 'Quiet mode (no speech bubbles)', type: 'checkbox', checked: settings.quiet, click: (i) => setSetting('quiet', i.checked) },
      { label: settings.hidden ? 'Show Boinky' : 'Hide Boinky', click: () => setSetting('hidden', !settings.hidden) },
      { type: 'separator' },
      ...(isMac && !hookOn ? [{ label: 'Enable typing sync (Accessibility)…', click: () => shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility') }] : []),
      { label: 'Start at login', type: 'checkbox', checked: settings.launchAtLogin, enabled: app.isPackaged, click: (i) => setSetting('launchAtLogin', i.checked) },
      { label: 'Quit Boinky', click: () => app.quit() },
    ];
  }

  function buildMenu() { if (tray) tray.setContextMenu(Menu.buildFromTemplate(menuTemplate())); }

  function createTray() {
    let img = nativeImage.createFromPath(path.join(__dirname, 'assets', 'tray.png'));
    if (!img.isEmpty()) img = img.resize({ width: isMac ? 18 : 16, height: isMac ? 18 : 16, quality: 'best' });
    tray = new Tray(img);
    tray.setToolTip('Boinky');
    if (!isMac) tray.on('click', () => tray.popUpContextMenu());
    buildMenu();
  }

  // ---------------------------------------------------------------- ipc
  ipcMain.on('set-ignore', (_e, ignore) => { if (win && !win.isDestroyed()) win.setIgnoreMouseEvents(!!ignore, { forward: true }); });
  ipcMain.on('show-menu', () => Menu.buildFromTemplate(menuTemplate()).popup({ window: win }));
  ipcMain.on('panel:open', (_e, pt) => openPanel(pt && { x: Math.round(pt.x), y: Math.round(pt.y) }, pt && pt.tab));
  ipcMain.on('panel:close', () => { if (panel && !panel.isDestroyed()) panel.hide(); });

  ipcMain.handle('data:get', () => state());

  ipcMain.handle('notes:save', (_e, note) => {
    let n = note.id && data.notes.find((x) => x.id === note.id);
    if (n) Object.assign(n, note, { updated: Date.now() });
    else { n = { id: uid(), text: '', color: 'yellow', pinned: false, onTop: false, created: Date.now(), updated: Date.now(), ...note }; data.notes.unshift(n); }
    saveData();
    syncStickies();
    pushData();
    return n;
  });
  ipcMain.handle('notes:delete', (_e, id) => {
    data.notes = data.notes.filter((x) => x.id !== id);
    saveData(); syncStickies(); pushData();
  });
  ipcMain.handle('rem:add', (_e, r) => {
    const rem = { id: uid(), text: String(r.text || "Time's up!").slice(0, 200), due: Number(r.due), repeat: r.repeat === 'daily' ? 'daily' : 'none', done: false, created: Date.now() };
    data.reminders.push(rem);
    saveData(); pushData();
    send('cmd', 'reminder-set');
    return rem;
  });
  ipcMain.handle('rem:delete', (_e, id) => { data.reminders = data.reminders.filter((x) => x.id !== id); saveData(); pushData(); });
  ipcMain.handle('settings:set', (_e, k, v) => setSetting(k, v));
  ipcMain.handle('focus:start', (_e, { minutes, kind }) => {
    focus = { kind: kind === 'break' ? 'break' : 'focus', endsAt: Date.now() + minutes * 60000, total: minutes * 60000 };
    broadcast('focus', { active: focus });
    pushData();
  });
  ipcMain.handle('focus:stop', () => { focus = null; broadcast('focus', { active: null, stopped: true }); pushData(); });

  // ---------------------------------------------------------------- lifecycle
  app.on('second-instance', () => { if (settings.hidden) setSetting('hidden', false); send('cmd', 'poke'); });
  app.on('window-all-closed', (e) => e.preventDefault?.());

  app.whenReady().then(() => {
    if (isMac && app.dock) app.dock.hide();
    setupMusicCapture();
    createWindow();
    createTray();
    syncStickies();
    ensureKeyboard();
    applyLogin();

    let last = '';
    setInterval(() => {
      if (!win || win.isDestroyed()) return;
      const p = screen.getCursorScreenPoint();
      const b = win.getBounds();
      const key = p.x + ',' + p.y;
      if (key !== last) { last = key; send('cursor', { x: p.x - b.x, y: p.y - b.y }); }
    }, 33);
    setInterval(() => send('activity', { idle: powerMonitor.getSystemIdleTime() }), 1000);

    for (const ev of ['display-metrics-changed', 'display-added', 'display-removed']) screen.on(ev, () => setTimeout(pushGeometry, 300));
    powerMonitor.on('resume', () => setTimeout(pushGeometry, 1000));
  });
}
