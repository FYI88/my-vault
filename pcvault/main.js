'use strict';

const { app, BrowserWindow, dialog, ipcMain, shell, protocol, net, clipboard } = require('electron');
const { createHash } = require('crypto');
const { writeManifestAtomic } = require('./vault-header');
const { createVaultStore } = require('./vault-store');
const { freeSpace, findLeftovers, isSameFile, hasPendingJournal } = require('./vault-safety');
const vaultStore = createVaultStore();
const backupStore = createVaultStore(); // a backup being checked, never the open vault
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { pathToFileURL } = require('url');

// Serve the renderer over a privileged 'app://' scheme so window.crypto.subtle
// (WebCrypto) is available — file:// is NOT a secure context in Electron.
const SCHEME = 'app';
protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { secure: true, standard: true, supportFetchAPI: true, corsEnabled: true } },
]);

// Full CSP. frame-ancestors only works as a response header (ignored in a meta
// tag), so the app:// handler below delivers this header; the index.html meta
// carries the rest for the dev-server/browser harness.
const CSP_HEADER = "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'; img-src 'self' blob:; media-src 'self' blob:; style-src 'self'; script-src 'self'; worker-src 'self'; font-src 'self'; connect-src 'self'";

function mimeFor(p) {
  const ext = path.extname(p).toLowerCase();
  if (ext === '.html') return 'text/html';
  if (ext === '.css') return 'text/css';
  if (ext === '.js' || ext === '.mjs') return 'text/javascript';
  if (ext === '.png') return 'image/png';
  if (ext === '.svg') return 'image/svg+xml';
  if (ext === '.woff2') return 'font/woff2';
  if (ext === '.json') return 'application/json';
  return 'application/octet-stream';
}

let win = null;

// Saves edit the vault in place, so two running copies must never share it.
const isPrimary = app.requestSingleInstanceLock();
if (!isPrimary) app.quit();
app.on('second-instance', () => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
});

// App icon (dev only — the packaged EXE embeds build/icon.ico via win.icon, so
// build/ is not shipped; guard keeps a missing file from breaking dev runs).
const APP_ICON = path.join(__dirname, 'build', 'icon.ico');

function createWindow() {
  win = new BrowserWindow({
    width: 1080,
    height: 760,
    minWidth: 420,
    minHeight: 600,
    icon: fs.existsSync(APP_ICON) ? APP_ICON : undefined,
    backgroundColor: '#fafafa', // --bg (mono default) — no flash of a different tone behind the page
    title: 'My Vault',
    autoHideMenuBar: true,
    // Frameless: the page draws its own thin titlebar (macOS-style traffic lights
    // + the app header in one strip — .titlebar in styles.css), so the window
    // chrome belongs to the keepsake design instead of floating OS buttons on a
    // band. Controls go through the win:* IPC below; the strip is the drag region
    // and double-click maximizes. (Tradeoff: no Win11 snap-layout flyout.)
    frame: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false, // Chromium can fetch dictionaries online; this app never may
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  win.loadURL(`${SCHEME}://bundle/index.html`);

  if (process.env.PCVAULT_DEBUG) {
    // Electron 30+ passes a structured event; keep both shapes for safety.
    win.webContents.on('console-message', (event, ...legacy) => {
      if (event && event.message !== undefined && !legacy.length) {
        console.log(`[renderer:${event.level}] ${event.message} (${event.sourceId}:${event.lineNumber})`);
      } else {
        console.log(`[renderer:${legacy[0]}] ${legacy[1]} (${legacy[3]}:${legacy[2]})`);
      }
    });
    win.webContents.on('did-fail-load', (_e, code, desc) => {
      console.log(`[main] did-fail-load ${code} ${desc}`);
    });
    win.webContents.on('render-process-gone', (_e, details) => {
      console.log(`[main] render-process-gone ${details.reason}`);
    });
  }

  // Closing mid-save would undo that save at the next open, so let it finish.
  win.on('close', (event) => {
    if (!vaultStore.busy) return;
    event.preventDefault();
    vaultStore.exclusive(() => {}).then(() => { if (win) win.close(); });
  });
  win.on('closed', () => { win = null; });
  // No popups, no embedded untrusted pages — web links open in the OS browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) { try { shell.openExternal(url); } catch (e) { /* best-effort */ } }
    return { action: 'deny' };
  });

  // Push window state to the renderer so the traffic lights can react:
  // the green dot swaps to the restore glyph while maximized, and all three
  // dots desaturate while the window is unfocused (macOS-style).
  win.on('maximize', () => win.webContents.send('win:maximized', true));
  win.on('unmaximize', () => win.webContents.send('win:maximized', false));
  win.on('focus', () => win.webContents.send('win:focused', true));
  win.on('blur', () => win.webContents.send('win:focused', false));
}

app.whenReady().then(() => {
  if (!isPrimary) return;
  loadVaultPath(); // restore the vault path the user picked in a previous run
  loadBgPath();    // restore the custom lock-screen background copy

  // Serve files from src/ under app://bundle/<file>
  protocol.handle(SCHEME, async (request) => {
    const url = new URL(request.url);
    const rel = url.pathname.replace(/^\/+/, '');
    const filePath = path.normalize(path.join(__dirname, 'src', rel));
    const srcRoot = path.join(__dirname, 'src');
    // Guard: never serve outside src/ — path-boundary check, not a string prefix,
    // so a sibling directory named e.g. 'src-evil' can never pass (SEC-003).
    if (filePath !== srcRoot && !filePath.startsWith(srcRoot + path.sep)) {
      return new Response('forbidden', { status: 403 });
    }
    const mime = mimeFor(filePath);
    if (mime === 'text/html') {
      // Deliver the full CSP (incl. frame-ancestors) as a real response header
      const body = await net.fetch(pathToFileURL(filePath).toString());
      const html = await body.arrayBuffer();
      return new Response(html, {
        status: 200,
        headers: {
          'content-type': 'text/html',
          'Content-Security-Policy': CSP_HEADER,
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }
    return net.fetch(pathToFileURL(filePath).toString(), {
      headers: { 'content-type': mime },
    });
  });

  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  app.quit();
});

// Own the expiry in main so lock, renderer shutdown and quit cannot cancel it.
// Retain a digest, not another plaintext password. Never clear a newer copy.
let copiedSecretHash = null;
let copiedSecretTimer = null;
let copiedSecretRetries = 0;
const clipboardHash = (text) => createHash('sha256').update(text).digest('hex');
function clearCopiedSecret() {
  clearTimeout(copiedSecretTimer);
  copiedSecretTimer = null;
  if (!copiedSecretHash) return;
  try {
    if (clipboardHash(clipboard.readText()) === copiedSecretHash) clipboard.clear();
    // Some clipboard providers fail without throwing. Verify before forgetting
    // ownership; a temporarily busy OS clipboard must not disable expiration.
    if (clipboardHash(clipboard.readText()) === copiedSecretHash) throw new Error('clipboard clear did not take effect');
    copiedSecretHash = null;
    copiedSecretRetries = 0;
  } catch (e) {
    if (copiedSecretRetries++ < 60) copiedSecretTimer = setTimeout(clearCopiedSecret, 1000);
    // Keep the digest after retry exhaustion so lock/quit can try again.
  }
}
ipcMain.handle('clip:copySecret', (_e, text) => {
  if (typeof text !== 'string') throw new Error('invalid clipboard text');
  clearTimeout(copiedSecretTimer);
  clipboard.writeText(text);
  copiedSecretHash = clipboardHash(clipboard.readText());
  copiedSecretRetries = 0;
  copiedSecretTimer = setTimeout(clearCopiedSecret, 30000);
  return true;
});
ipcMain.handle('clip:clearSecret', () => { clearCopiedSecret(); return true; });
app.on('before-quit', clearCopiedSecret);

// ---- window controls (frameless titlebar) ----------------------------------
ipcMain.on('win:minimize', () => { if (win) win.minimize(); });
ipcMain.on('win:toggleMaximize', () => {
  if (!win) return;
  if (win.isMaximized()) win.unmaximize();
  else win.maximize();
});
ipcMain.on('win:close', () => { if (win) win.close(); });
// Initial state, requested by the renderer on boot (events above only fire on change).
ipcMain.handle('win:getState', () => ({
  maximized: !!win && win.isMaximized(),
  focused: !!win && win.isFocused(),
}));

// Screenshot shield (Settings → Privacy). Content protection blinds capture
// tools (Snipping, PrintScreen, Game Bar, OBS display) — the display itself is
// unaffected, and it cannot stop cameras, HDMI splitters, or kernel scrapers.
ipcMain.handle('shield:set', (_e, on) => {
  if (win) win.setContentProtection(!!on);
  return true;
});

// ---- Vault file IPC ---------------------------------------------------------
// Trusted-path model: every path the renderer can hand us must have been minted
// by one of our own dialogs (or derived from the folder it picked). The renderer
// is treated as compromised, so these checks are the only thing between it and
// the filesystem.

const SETTINGS_FILE = () => path.join(app.getPath('userData'), 'settings.json');
let vaultPath = null;     // the one vault file main will read/write
let lastCopyDst = null;   // backup destination from the last saveCopyAs dialog
let lastExportDst = null; // export destination from the last saveFileAs dialog
let allowedImportPaths = new Set(); // picked via vault:pickFiles, consumed on read
let confirmedDeletePaths = new Set(); // confirmed via dialog, single-use — burned by deleteOriginals

// Paths may use either separator style; normalize before comparing.
function samePath(a, b) {
  return !!a && !!b && path.normalize(a) === path.normalize(b);
}

function loadVaultPath() {
  try {
    const s = JSON.parse(fs.readFileSync(SETTINGS_FILE(), 'utf8'));
    if (typeof s.vaultPath === 'string' && s.vaultPath) vaultPath = s.vaultPath;
  } catch (e) { /* first run — no settings yet */ }
}
function saveSettings() {
  try {
    let previous = {};
    try { previous = JSON.parse(fs.readFileSync(SETTINGS_FILE(), 'utf8')); } catch { /* first run */ }
    fs.writeFileSync(SETTINGS_FILE(), JSON.stringify({ ...previous, vaultPath, bgFile: bgFilePath }));
  } catch (e) { /* best-effort — never fatal */ }
}

// The remembered vault path lives only here (main's userData settings.json) —
// the renderer keeps no copy of it (SEC-004). These two handlers move no
// renderer-supplied path: they return and clear main's own remembered state.
ipcMain.handle('vault:getLastPath', () => vaultPath);
ipcMain.handle('vault:forgetPath', () => {
  vaultPath = null;
  saveSettings();
  return true;
});

// Pick a folder (create-time location). The vault file lives inside it.
ipcMain.handle('vault:pickFolder', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Choose where your vault file lives',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (r.canceled || !r.filePaths.length) return null;
  vaultPath = path.join(r.filePaths[0], 'myvault.cvault');
  saveSettings();
  return r.filePaths[0];
});

// Pick an existing vault file to open.
ipcMain.handle('vault:pickVaultFile', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Open your vault file',
    properties: ['openFile'],
    filters: [{ name: 'My Vault file', extensions: ['cvault'] }],
  });
  if (r.canceled || !r.filePaths.length) return null;
  vaultPath = r.filePaths[0];
  saveSettings();
  return r.filePaths[0];
});

// Pick files to import. Returns real disk paths — the sandboxed renderer
// never sees them (its File objects carry no path), and the delete-originals
// offer needs them, so picking happens here.
ipcMain.handle('vault:pickFiles', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Add files to your vault',
    properties: ['openFile', 'multiSelections'],
  });
  if (r.canceled || !r.filePaths.length) return [];
  for (const p of r.filePaths) allowedImportPaths.add(path.normalize(p));
  return r.filePaths;
});

// Save-as copy (backup) target.
ipcMain.handle('vault:saveCopyAs', async (_e, suggestedName) => {
  const r = await dialog.showSaveDialog(win, {
    title: 'Back up your vault',
    defaultPath: suggestedName || 'my-vault-backup.cvault',
    filters: [{ name: 'My Vault file', extensions: ['cvault'] }],
  });
  if (r.canceled || !r.filePath) return null;
  lastCopyDst = r.filePath;
  return r.filePath;
});

// Save-as dialog for exporting a decrypted copy of an item (photos/videos/docs).
ipcMain.handle('vault:saveFileAs', async (_e, suggestedName) => {
  const r = await dialog.showSaveDialog(win, {
    title: 'Export a copy',
    defaultPath: suggestedName || 'export.bin',
  });
  if (r.canceled || !r.filePath) return null;
  lastExportDst = r.filePath;
  return r.filePath;
});

// Everything below rejects any path that did not come from a dialog above. A
// compromised renderer can only reach files the user explicitly chose.

// Write an exported plaintext copy (explicit user action only).
ipcMain.handle('vault:writeFile', async (_e, filePath, bytes) => {
  if (filePath !== lastExportDst) throw new Error('forbidden path');
  await fsp.writeFile(filePath, Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
  return true;
});

// Read a whole file as bytes.
ipcMain.handle('vault:openIndexed', async (_e, filePath) => {
  if (!samePath(filePath, vaultPath)) throw new Error('forbidden path');
  return vaultStore.open(filePath);
});
ipcMain.handle('vault:readRecordChunk', async (_e, token, id, offset, length) => {
  if (!samePath(vaultStore.path(token), vaultPath)) throw new Error('forbidden path');
  return vaultStore.read(token, id, offset, length);
});
ipcMain.handle('vault:saveIndexed', async (_e, token, manifest, records) => {
  if (!samePath(vaultStore.path(token), vaultPath)) throw new Error('forbidden path');
  return vaultStore.save(token, manifest, records);
});
ipcMain.handle('vault:importFileSize', async (_e, filePath) => {
  if (!allowedImportPaths.has(path.normalize(filePath))) throw new Error('forbidden path');
  const stat = await fsp.stat(filePath);
  if (!stat.isFile()) throw new Error('not a file');
  return stat.size;
});
ipcMain.handle('vault:readFile', async (_e, filePath) => {
  const norm = path.normalize(filePath);
  if (samePath(filePath, vaultPath) || allowedImportPaths.has(norm)) {
    const fh = await fsp.open(filePath, 'r');
    try {
      const stat = await fh.stat();
      if (!stat.isFile()) throw new Error('not a file');
      if (stat.size > 2 ** 31 - 1) throw new Error('VAULT_TOO_LARGE: file exceeds the current 2 GiB reader limit');
      return await fh.readFile();
    } finally {
      await fh.close();
    }
  }
  throw new Error('forbidden path');
});

// Atomic write: temp file in the same dir + rename, so a crash mid-write never
// leaves a truncated vault file. If the rename fails (vault locked by another
// process, antivirus, disk full) the temp file is unlinked so no orphaned copy
// of the vault lingers next to it (SEC-008).
ipcMain.handle('vault:writeFileAtomic', async (_e, filePath, bytes) => {
  if (!samePath(filePath, vaultPath)) throw new Error('forbidden path');
  const tmp = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  const buf = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  await fsp.writeFile(tmp, buf);
  try {
    await fsp.rename(tmp, filePath);
  } catch (err) {
    try { await fsp.unlink(tmp); } catch (e) { /* best-effort cleanup */ }
    throw err;
  }
  return true;
});

// Copy file (backup). Returns true or throws.
ipcMain.handle('vault:copyFile', async (_e, src, dst) => {
  if (!samePath(src, vaultPath) || dst !== lastCopyDst) throw new Error('forbidden path');
  await vaultStore.exclusive(async () => {
    await fsp.copyFile(src, dst);
    // A leftover journal at the destination belonged to the file just replaced.
    await fsp.rm(`${dst}-journal`, { force: true });
  });
  return true;
});

// ---- backup check, disk space, leftovers (all read-only) ----
ipcMain.handle('backup:pick', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Choose a backup to check',
    properties: ['openFile'],
    filters: [{ name: 'My Vault file', extensions: ['cvault'] }],
  });
  if (r.canceled || !r.filePaths.length) return null;
  const file = r.filePaths[0];
  if (await isSameFile(file, vaultPath)) return { error: 'active' };
  try {
    if (await hasPendingJournal(file)) return { error: 'journal' };
    return { name: path.basename(file), ...(await backupStore.open(file)) };
  } catch (e) {
    return { error: 'invalid' };
  }
});
// The token only ever names the file picked in the dialog above.
ipcMain.handle('backup:readChunk', (_e, token, id, offset, length) => backupStore.read(token, id, offset, length));

ipcMain.handle('vault:space', async () => {
  try { return vaultPath ? await freeSpace(vaultPath) : null; } catch (e) { return null; }
});
// Between saves only: a save in progress owns a temporary copy of its own.
const leftovers = () => vaultStore.exclusive(() => (vaultPath ? findLeftovers(vaultPath) : []));
ipcMain.handle('vault:leftovers', leftovers);
ipcMain.handle('vault:revealLeftover', async (_e, name) => {
  if (!(await leftovers()).some((f) => f.name === name)) throw new Error('forbidden path');
  shell.showItemInFolder(path.join(path.dirname(vaultPath), name));
});
ipcMain.handle('app:version', () => app.getVersion());

ipcMain.handle('vault:reveal', (_e, filePath) => {
  if (!samePath(filePath, vaultPath)) return;
  shell.showItemInFolder(filePath);
});

// Validate that a chosen vault location is a real folder (create flow only).
ipcMain.handle('vault:isDir', async (_e, p) => {
  if (!samePath(p, vaultPath && path.dirname(vaultPath))) return false;
  try {
    return (await fsp.stat(p)).isDirectory();
  } catch {
    return false;
  }
});

ipcMain.handle('vault:exists', async (_e, p) => {
  if (!samePath(p, vaultPath)) return false;
  try {
    await fsp.access(p);
    return true;
  } catch {
    return false;
  }
});

// ---- custom lock-screen background (image or video) ----
// The chosen file is copied into userData/background/ so it survives even if
// the original is moved or deleted. Only its copied path is ever used, and
// only the bytes of that copy are ever returned to the renderer.
const BG_DIR = () => path.join(app.getPath('userData'), 'background');
let bgFilePath = null; // copied background file inside BG_DIR

function loadBgPath() {
  try {
    const s = JSON.parse(fs.readFileSync(SETTINGS_FILE(), 'utf8'));
    if (typeof s.bgFile === 'string' && s.bgFile) bgFilePath = s.bgFile;
  } catch (e) { /* first run — no settings yet */ }
}

// Pick an image or video to use as the lock-screen background. Copies it into
// userData/background so the vault stays self-contained; returns the kind
// ('image' | 'video') or null if canceled.
ipcMain.handle('vault:pickBackground', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Choose a lock-screen background',
    properties: ['openFile'],
    filters: [
      { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'svg'] },
      { name: 'Videos', extensions: ['mp4', 'webm', 'mov', 'mkv', 'avi'] },
    ],
  });
  if (r.canceled || !r.filePaths.length) return null;
  const src = r.filePaths[0];
  const ext = path.extname(src).toLowerCase();
  const IMG_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg']);
  const kind = IMG_EXT.has(ext) ? 'image' : 'video';
  try {
    await fsp.mkdir(BG_DIR(), { recursive: true });
    const dst = path.join(BG_DIR(), `bg${ext}`);
    await fsp.copyFile(src, dst);
    bgFilePath = dst;
    saveSettings();
    return kind;
  } catch (e) {
    return null;
  }
});

// Remove the custom background (fall back to the animated ones).
ipcMain.handle('vault:clearBackground', () => {
  bgFilePath = null;
  saveSettings();
  return true;
});

// Bytes of the copied background file + its kind, for the renderer to render
// as a blob URL. null if none is set or the copy is missing.
ipcMain.handle('vault:getBackground', async () => {
  if (!bgFilePath) return null;
  try {
    const buf = await fsp.readFile(bgFilePath);
    const ext = path.extname(bgFilePath).toLowerCase();
    const IMG_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg']);
    return {
      kind: IMG_EXT.has(ext) ? 'image' : 'video',
      bytes: new Uint8Array(buf),
      name: path.basename(bgFilePath),
    };
  } catch (e) {
    return null;
  }
});

// ---- delete originals after verified import (Settings → Originals) ----
// The renderer offers this only after a decrypt-from-disk check passes, and
// only for files imported this session. Deletion is permanent (no recycle
// bin). Honest label everywhere: reduces traces, does not defeat recovery.
ipcMain.handle('vault:confirmDeleteOriginals', async (_e, files) => {
  const list = [...new Set((files || []).filter((p) => typeof p === 'string' && p))];
  if (!list.length) return { confirmed: false };
  const shown = list.slice(0, 20).map((p) => `• ${p}`).join('\n');
  const more = list.length > 20 ? `\n… and ${list.length - 20} more` : '';
  const r = await dialog.showMessageBox(win, {
    type: 'question',
    buttons: ['Delete originals', 'Keep'],
    defaultId: 1,
    cancelId: 1,
    message: `Delete ${list.length} original file(s) from this disk?`,
    detail: `${shown}${more}\n\nThe vault already holds verified copies. Deletion is permanent (no recycle bin). It frees space and reduces traces, but does not defeat recovery tools on SSDs.`,
  });
  const confirmed = r.response === 0;
  // Remember exactly what was confirmed — delete honors only this list, once.
  confirmedDeletePaths = new Set(confirmed ? list.map((p) => path.normalize(p)) : []);
  for (const p of confirmedDeletePaths) allowedImportPaths.delete(p);
  return { confirmed };
});

ipcMain.handle('vault:deleteOriginals', async (_e, paths) => {
  // Honor only the confirmed set (single-use); anything else is refused even
  // if the renderer asks — the confirm dialog is the authorization, not the call.
  const asked = new Set((paths || []).filter((p) => typeof p === 'string' && p).map((p) => path.normalize(p)));
  const list = [...confirmedDeletePaths].filter((p) => asked.has(p));
  confirmedDeletePaths = new Set();
  const results = [];
  let vaultResolved = null;
  try { if (vaultPath) vaultResolved = path.resolve(vaultPath); } catch (e) { /* compare fails open below */ }
  for (const p of list) {
    try {
      if (vaultResolved && path.resolve(p) === vaultResolved) {
        results.push({ path: p, ok: false, reason: 'vault file — refused' });
        continue;
      }
      await fsp.unlink(p);
      results.push({ path: p, ok: true });
    } catch (err) {
      results.push({ path: p, ok: false, reason: err && err.code === 'ENOENT' ? 'already gone' : 'delete failed' });
    }
  }
  const okN = results.filter((r) => r.ok).length;
  const kept = results.filter((r) => !r.ok);
  const lines = kept.slice(0, 10).map((r) => `• kept: ${r.path} (${r.reason})`).join('\n');
  await dialog.showMessageBox(win, {
    type: kept.length ? 'warning' : 'info',
    buttons: ['OK'],
    message: `${okN} deleted, ${kept.length} kept`,
    detail: lines || 'All originals deleted from this disk.',
  });
  return results;
});

ipcMain.handle('vault:writeManifestAtomic', async (_e, filePath, manifest) => {
  if (!samePath(filePath, vaultPath)) throw new Error('forbidden path');
  await writeManifestAtomic(filePath, manifest);
  return true;
});
