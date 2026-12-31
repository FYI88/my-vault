// renderer.js — the vault UI. All crypto runs here (WebCrypto over the secure
// app:// scheme); the main process only moves bytes to/from disk. Zero network.
import {
  createVault, unlockWithPass, unlockWithSeed,
  changePass, rotateSeed,
  wrapItemKey, unwrapItemKey, encText, decText, encBytes, decBytes,
  tamperSample, vaultImportAESKey, vaultPassScore, bip39Generate,
  vaultWipeRaw, vaultRandId,
} from './vault-crypto.mjs';
import { serializeVault, parseVault } from './container.mjs';
import { createSaveWriter } from './save-writer.mjs';
import { createThumbnailQueue } from './thumbnail-queue.mjs';
import { readRecordBytes, checkIndexedIntegrity } from './record-access.mjs';
import { verifyRecordInWorker } from './integrity-client.mjs';
import {
  MAX_VAULT_BYTES, WARN_VAULT_BYTES, INDEXED_MAX_VAULT_BYTES, INDEXED_WARN_VAULT_BYTES,
  vaultByteLength, recordByteLength, importFits, importSpace,
} from './vault-limits.mjs';
import { createNotice } from './notice.mjs';
import { openBackupKey, checkBackupItems, describeBackup } from './backup-check.mjs';
import { initWormhole } from './wormhole.mjs';
import { ASCII_SCENES, configureAsciiMotion, initAscii, observePrint, refreshPrints } from './ascii.mjs';
import { initParticles } from './particles.mjs';
import { createPhantomGallery } from './phantom-gallery.mjs';
import { createPhotoGrid } from './photo-grid.mjs';
import { parseOtp, otpCode } from './otp.mjs';
import { createSky } from './sky.mjs';
import { createPhotoView, createPlayer, createPdfView } from './viewer.mjs';
import {
  emptyYear, parseYearJSON, serializeYear, todayKey, yearKey, calcStreak, sortedDayKeys,
  yearOf, searchYear, exportYearMarkdown, entryWordCount, growthStage, dateKey, journalTags, openTasks,
} from './journal.mjs';

const $ = (id) => document.getElementById(id);
const LS_IDLE = 'pcvault.idleMin';
const LS_BG = 'pcvault.bg';
const LS_ASCII_SCENE = 'pcvault.asciiScene';
const LS_CHROME = 'pcvault.chrome'; // 'mac' (default) or 'win' — titlebar controls style
const LS_THEME = 'pcvault.theme'; // 'mono' (default), 'dark' (mono inverted) or 'cream' — the whole-app look
const LS_FONT = 'pcvault.font'; // optional local font override; 'default' follows the theme
const LS_GALLERY = 'pcvault.galleryStyle'; // legacy machine-local fallback — the choice now rides in the vault file
const LS_ORIGINALS = 'pcvault.originals'; // 'keep' (default) or 'delete' — offer to delete originals after verified import
const LS_MOTION = 'pcvault.motion'; // 'system' (default) follows the OS, or 'full' / 'reduced'
const LS_SECGROUPS = 'pcvault.secGroups'; // JSON { look, protect, vault } — collapsed settings groups
const LS_LEFTOVERS = 'pcvault.leftovers'; // JSON list of leftover saves the user asked not to hear about again
const LS_SHIELD = 'pcvault.shield'; // 'on' blinds capture tools, anything else (default) leaves them working
const IDLE_OPTIONS = [0, 1, 5, 15];

// lucide-style inline icons (the phone app's `ic()` helper, reduced to what this UI uses)
const ICON_PATHS = {
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
  film: '<rect x="2" y="2" width="20" height="20" rx="2.18"/><line x1="7" y1="2" x2="7" y2="22"/><line x1="17" y1="2" x2="17" y2="22"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="2" y1="7" x2="7" y2="7"/><line x1="2" y1="17" x2="7" y2="17"/><line x1="17" y1="17" x2="22" y2="17"/><line x1="17" y1="7" x2="22" y2="7"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  file: '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/>',
  play: '<polygon points="6 3 20 12 6 21 6 3"/>',
  eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.59 9.59 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/>',
};
function ic(name, cls) {
  const inner = ICON_PATHS[name] || '';
  return '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';
}

const state = {
  path: null,        // the vault file on disk
  manifest: null,    // wrapped keys + cursor (ciphertext/wrapped only)
  dek: null,         // non-extractable CryptoKey — dropped on lock
  items: [],         // records; photo bytes are ciphertext, safe to hold
  unlocked: false,
  loading: false,
  storeToken: null,   // metadata-only Electron file session; no whole-file payload
  sessionId: 0,      // invalidates async plaintext work across lock/load/unlock
  urls: new Set(),     // object URLs to revoke on lock
  thumbCache: new Map(), // id → thumbnail object URL — re-render after a reorder stays instant
  nameCache: new Map(),  // id → decrypted file name (search index) — plaintext, wiped on lock
  namesReady: null,      // one in-flight decryption of every name, shared across calls
  searchQuery: '',       // lowercased live query
  pendingDek: null,   // held between "create" and "I've saved them"
  rotatePhrase: null,// rotation in progress — old words die only on save
  rotateStaged: null,// staged manifest — swaps live only on confirm
  idleTimer: null,
  galleryMode: false, // full-screen gallery view
  galleryStyle: null, // controller for the active gallery style (phantom/grid)
  galleryKind: null,  // name of the active gallery style
  galleryItems: [],   // the items handed to the active gallery controller
  journalTab: false,    // Journal tab active (vs Vault)
  journalCache: new Map(), // year → decrypted journal blob — plaintext, wiped on lock
  journalYear: null,    // the year the journal screen is showing
  secretsTab: false,    // Secrets tab active
  secretsCache: new Map(), // id → decrypted secret JSON — plaintext, wiped on lock
  secretsFilter: 'all', // a category, or 'issues'
  secretsQuery: '',     // lowercased live query
  lifeCache: null,      // { dob, expectancy } — plaintext, wiped on lock (never localStorage)
  lifeOpen: false,      // year-progress sub-page open inside Journal
  newIds: new Set(),    // ids added this session — rise in once, then the grid is settled
  pendingOriginals: [], // { id, path, name } imported this session — offered for deletion, wiped on lock
};
let currentItemId = null;
let currentItemKind = null; // 'photo' | 'video' | 'doc' — which view the overlay shows
let integrityAbort = null;
let toastTimer = null;
let editingSecretId = null; // null = new secret, else id of secret being edited

function sessionActive(id) { return state.unlocked && state.sessionId === id; }

// ---- item viewer: title bar, stage, toolbar. Nothing sits on top of the file. ----
let photoView = null;
let player = null;
let pdfView = null;
let viewerBusyTimer = 0;
let chromeTimer = 0;
let viewerReturnFocus = null;
let textSize = 14;
const CHROME_IDLE_MS = 2500; // stillness before the bars leave a fullscreen photo or video

function viewerOpen() { return !$('itemOverlay').classList.contains('hidden'); }

// The page behind the viewer must not take clicks, focus or keys.
function setViewerShown(on) {
  if (on && !viewerOpen()) viewerReturnFocus = document.activeElement;
  showOverlay('itemOverlay', on);
  document.querySelectorAll('.screen').forEach((screen) => { screen.inert = on; });
  if (on) return;
  if (viewerReturnFocus?.isConnected && viewerReturnFocus !== document.body) viewerReturnFocus.focus({ preventScroll: true });
  viewerReturnFocus = null;
}
// Which toolbar belongs to this file: 'photo', 'media', 'pdf', 'text' or none.
function setViewerTools(kind) {
  $('itemOverlay').dataset.tools = kind || '';
  setHidden('viewerTools', !kind);
  for (const name of ['photo', 'media', 'pdf', 'text']) setHidden(name + 'Tools', name !== kind);
}
function setChromeHidden(hidden) {
  $('itemOverlay').classList.toggle('chrome-hidden', hidden);
}
function pokeChrome() {
  clearTimeout(chromeTimer);
  setChromeHidden(false);
  if (!document.fullscreenElement) return;
  chromeTimer = setTimeout(() => {
    const kind = $('itemOverlay').dataset.tools;
    if (viewerOpen() && document.fullscreenElement && (kind === 'photo' || (kind === 'media' && !$('itemVideo').paused))) setChromeHidden(true);
  }, CHROME_IDLE_MS);
}
function resetViewerZoom() { photoView?.reset(); }
function viewerMessage(text) {
  clearTimeout(viewerBusyTimer);
  setHidden('viewerBusy', true);
  $('itemErr').textContent = text;
  setHidden('itemErr', !text);
}
function disarmDelete() {
  const btn = $('itemDeleteBtn');
  clearTimeout(deleteTimer);
  btn.dataset.arm = '';
  btn.classList.remove('armed');
  btn.textContent = 'Delete';
}
let deleteTimer = 0;
// Take the last file off the stage and out of memory.
function clearStage() {
  viewerMessage('');
  disarmDelete();
  setViewerTools('');
  resetViewerZoom();
  closePdf();
  const video = $('itemVideo');
  video.pause();
  video.removeAttribute('src');
  video.load();
  $('itemImg').removeAttribute('src');
  releaseViewerUrl();
  for (const id of ['itemVideo', 'itemImg', 'itemDocInfo', 'itemText', 'viewerPlay']) setHidden(id, true);
  for (const id of ['itemTextContent', 'itemTitle', 'itemDate', 'docName', 'docMeta']) $(id).textContent = '';
  $('itemTitle').title = $('docName').title = '';
}
function setTextSize(px) {
  textSize = Math.min(28, Math.max(10, px));
  $('itemTextContent').style.fontSize = textSize + 'px';
  $('textSizeLabel').textContent = textSize + ' px';
}
// + and - and 0 act on whatever is open.
function viewerZoomBy(way) {
  const kind = $('itemOverlay').dataset.tools;
  if (kind === 'photo') { if (way) photoView?.zoom(way > 0 ? 1.25 : 0.8); else photoView?.fit(); }
  if (kind === 'pdf') { if (way) pdfView?.zoom(way); else pdfView?.fit(); }
  if (kind === 'text') setTextSize(way ? textSize + way * 2 : 14);
}

function viewerNav(delta) {
  if (!state.unlocked || !currentItemId) return;
  const files = visibleFiles();
  const idx = files.findIndex((r) => r.id === currentItemId);
  if (idx === -1) return;
  const next = files[(idx + delta + files.length) % files.length];
  openItem(next.id, delta > 0 ? 'next' : 'prev');
}

function toggleFullscreen() {
  const el = $('itemOverlay');
  if (document.fullscreenElement) document.exitFullscreen();
  else if (el.requestFullscreen) el.requestFullscreen();
}

// ---- auth-screen particle background (welcome/create/locked/seed) ----
let notice = null; // the modal for import results, disk space and leftover saves
let sky = null; // stars behind the unlocked vault
let bgCtrl = null; // background controller — wormhole or particles, per settings
const AUTH_SCREENS = new Set(['welcome', 'create', 'locked', 'seed', 'settings']);

let pdfTask = null;       // pdf.js loading task (owns destroy())
let pdfjsReady = null;    // lazy import of pdf.js + its worker module

// ---- screens ----


let showSeq = 0;
async function show(name) {
  const seq = ++showSeq;
  const cur = document.querySelector('.screen.active');
  const next = $(`screen-${name}`);
  if (cur && cur !== next && !reducedMotion() && !document.body.classList.contains('unlocking')) {
    cur.classList.add('leaving');
    await sleep(160);
    cur.classList.remove('leaving');
    if (seq !== showSeq) return; // a newer show() won the race
  }
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active', 'leaving'));
  next.classList.add('active');
  document.body.classList.remove('unlocking');
  // ---- everything below is unchanged ----
  document.body.classList.toggle('head-settings', name === 'settings');
  document.body.classList.toggle('auth-screen', AUTH_SCREENS.has(name));
  if (bgCtrl) bgCtrl.setActive(AUTH_SCREENS.has(name));
  if (sky) sky.setActive(name === 'unlocked');
  // sidebar only visible on the unlocked screen
  const sidebar = $('actionSidebar');
  if (sidebar) sidebar.classList.toggle('hidden', name !== 'unlocked');
  // unlocked vault gets a transparent-then-glass titlebar on scroll
  document.body.classList.toggle('unlocked', name === 'unlocked');
  if (name !== 'unlocked') document.body.classList.remove('scrolled');
  // reset scroll so the unlocked content doesn't sit under the transparent titlebar
  if (name === 'unlocked') window.scrollTo(0, 0);
  // the tabs indicator measures layout — seat it instantly once the unlocked screen is visible
  if (name === 'unlocked') requestAnimationFrame(() => { setTabsSelected(); placeTabsIndicator(false); });
}
function showOverlay(id, visible) {
  $(id).classList.toggle('hidden', !visible);
}
let overlayClosing = false;
let viewerUrl = null;
function releaseViewerUrl() {
  if (!viewerUrl) return;
  URL.revokeObjectURL(viewerUrl);
  state.urls.delete(viewerUrl);
  viewerUrl = null;
}
function closeItemOverlay() {
  const ov = $('itemOverlay');
  if (ov.classList.contains('hidden') || overlayClosing) return;
  currentItemId = null; // invalidate pending viewer work before the exit animation
  viewerSeq++;
  const finish = () => {
    overlayClosing = false;
    ov.classList.remove('closing');
    setViewerShown(false);
    currentItemId = null;
    currentItemKind = null;
    clearStage();
    clearTimeout(chromeTimer);
    setChromeHidden(false);
  };
  if (document.fullscreenElement) document.exitFullscreen();
  if (reducedMotion()) return finish();
  overlayClosing = true;
  ov.classList.add('closing');
  setTimeout(finish, 170);
}

// ---- tiny helpers ----
function setErr(id, msg) { const el = $(id); if (el) el.textContent = msg || ''; }
function setOk(id, msg) { const el = $(id); if (el) el.textContent = msg || ''; }
function toast(msg) {
  const t = $('toast');
  clearTimeout(toastTimer);
  t.textContent = msg;
  t.classList.remove('bump');
  void t.offsetWidth;
  t.classList.add('show', 'bump');
  toastTimer = setTimeout(() => t.classList.remove('show'), 3500);
}
function setHidden(id, hidden) { $(id).classList.toggle('hidden', hidden); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function debounce(fn, ms) {
  let t = 0;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}
function reducedMotion() {
  // Manual setting wins; otherwise follow the OS. Covers the Fable motion
  // layer and the pre-Fable animations (shake, unlock beat) alike.
  try {
    const saved = localStorage.getItem(LS_MOTION);
    if (saved === 'reduced') return true;
    if (saved === 'full') return false;
  } catch {}
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
function motionChoice() {
  try {
    const saved = localStorage.getItem(LS_MOTION);
    if (saved === 'full' || saved === 'reduced') return saved;
  } catch {}
  return 'system';
}
function applyMotion() {
  let forced = false;
  try { forced = localStorage.getItem(LS_MOTION) === 'reduced'; } catch {}
  document.body.classList.toggle('reduce-motion', forced);
  refreshPrints();
}
function renderMotionPills() {
  const mode = motionChoice();
  document.querySelectorAll('#motionPills .vault-pill').forEach((p) => {
    const on = p.dataset.motion === mode;
    p.classList.toggle('on', on);
    p.setAttribute('aria-pressed', String(on));
  });
}

// Web Animations API on purpose: it never touches the CSS `animation` property,
// so it can't restart the screen's entrance stagger the way a class swap would.
function shake(el) {
  if (!el) return;
  el.classList.add('is-wrong');
  el.addEventListener('input', () => el.classList.remove('is-wrong'), { once: true });
  if (reducedMotion() || typeof el.animate !== 'function') return;
  el.animate(
    [{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' },
     { transform: 'translateX(-4px)' }, { transform: 'translateX(3px)' }, { transform: 'translateX(0)' }],
    { duration: 420, easing: 'cubic-bezier(.36,.07,.19,.97)' });
}
function setBusy(btn, on) { if (!btn) return; btn.classList.toggle('busy', on); btn.disabled = on; }

// the one beat between "key accepted" and "vault open" — the background blooms,
// the lock card lifts away; show() clears the class once the swap lands
async function unlockBeat() {
  if (reducedMotion()) return;
  document.body.classList.add('unlocking');
  await sleep(460);
}

// thumbnails fade in when decoded; cached ones (already decoded) appear instantly
function setCellMedia(media, url, kind, instant) {
  const badge = kind === 'video' ? `<div class="play-badge">${ic('play')}</div>` : '';
  media.innerHTML = `<img alt="">${badge}`;
  const img = media.firstElementChild;
  if (instant) img.classList.add('is-loaded');
  else img.addEventListener('load', () => img.classList.add('is-loaded'), { once: true });
  img.src = url;
  if (!instant && img.complete && img.naturalWidth) img.classList.add('is-loaded');
}
function refreshPathLines() {
  $('lockedPathLine').textContent = state.path || '';
  $('vaultPathLine').textContent = state.path || '';
  $('settingsPathLine').textContent = state.path || '';
}


// ---- action dispatcher (one seam: the action-bar buttons and the keyboard
//      shortcuts all call runAction; each action's behavior lives here once) ----
function openSettings() {
  refreshPathLines();
  renderIdlePills();
  renderOriginalsSwitch();
  renderThemePills();
  renderFontPills();
  renderBgPills();
  renderGroups();
  renderMotionPills();
  renderShieldSwitch();
  renderGalleryPills(); // gallery style now lives in the vault file — re-read on every open
  setErr('changeErr', ''); setOk('changeOk', '');
  setErr('rotateErr', '');
  show('settings');
}
function revealVaultFile() {
  if (!state.path) return;
  if (!window.vaultAPI || typeof window.vaultAPI.reveal !== 'function') {
    toast('show in folder is only available in the desktop app');
    return;
  }
  window.vaultAPI.reveal(state.path);
  toast(state.path);
}
const ACTIONS = {
  'add-files': () => { addFilesViaDialog(); },
  gallery: toggleGallery,
  settings: openSettings,
  lock: () => { lockSafely(); },
  reveal: revealVaultFile,
};
function runAction(name) {
  const fn = ACTIONS[name];
  if (fn) fn();
}

// ---- keyboard helpers (Esc back-stack, tab cycling, search focus) ----
function isSettingsOpen() {
  const s = $('screen-settings');
  return s && s.classList.contains('active');
}
function cycleTabs(dir) {
  // Ctrl+Tab cycles Vault -> Journal -> Secrets -> Vault (Settings via Ctrl+, only)
  const order = ['vault', 'journal', 'secrets'];
  let cur = 'vault';
  if (state.secretsTab) cur = 'secrets';
  else if (state.journalTab) cur = 'journal';
  let idx = order.indexOf(cur);
  idx = (idx + dir + order.length) % order.length;
  const next = order[idx];
  if (next === 'vault') showVaultTab();
  else if (next === 'journal') showJournalTab();
  else showSecretsTab();
}
function focusSearch() {
  if (state.secretsTab) {
    const i = $('secretsSearchInput');
    if (i) { i.focus(); i.select(); }
  } else if (state.journalTab) {
    const i = $('journalSearchInput');
    if (i) { i.focus(); i.select(); }
  } else {
    const i = $('searchInput');
    if (i) { i.focus(); i.select(); }
  }
}
function focusJournalEntry() {
  showJournalTab();
  if (state.lifeOpen) toggleYearProgress(false);
  openJournalDay(todayKey(), true);
}
function ensureHelpOverlay() {
  let el = $('shortcutsHelp');
  if (el) return el;
  el = document.createElement('dialog');
  el.setAttribute('aria-label', 'Keyboard shortcuts');
  el.id = 'shortcutsHelp';
  el.className = 'shortcuts-help hidden';
  el.innerHTML = `
    <canvas id="helpPrint" aria-hidden="true"></canvas>
    <div class="shortcuts-help-card">
      <div class="shortcuts-help-head"><h3>keyboard shortcuts</h3><button class="icon-btn" id="shortcutsHelpClose" aria-label="close" title="close (Esc)"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg></button></div>
      <div class="shortcuts-help-grid">
        <div><h4>navigation</h4>
          <p><kbd>Esc</kbd> back / close viewer / exit gallery / leave settings / back to Vault</p>
          <p><kbd>Backspace</kbd> back (when not typing)</p>
          <p><kbd>Ctrl</kbd>+<kbd>P</kbd> command palette — jump to a file or action</p>
          <p><kbd>Ctrl</kbd>+<kbd>Tab</kbd> / <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Tab</kbd> cycle Vault ↔ Journal ↔ Secrets</p>
          <p><kbd>Ctrl</kbd>+<kbd>1</kbd> Vault &nbsp; <kbd>Ctrl</kbd>+<kbd>2</kbd> Journal &nbsp; <kbd>Ctrl</kbd>+<kbd>3</kbd> Secrets</p>
          <p><kbd>Ctrl</kbd>+<kbd>K</kbd> or <kbd>Ctrl</kbd>+<kbd>F</kbd> focus search</p>
          <p><kbd>Ctrl</kbd>+<kbd>,</kbd> settings &nbsp; <kbd>Ctrl</kbd>+<kbd>L</kbd> lock</p>
          <p><kbd>g</kbd> toggle gallery &nbsp; <kbd>Ctrl</kbd>+<kbd>G</kbd> gallery</p>
        </div>
        <div><h4>vault & viewer</h4>
          <p><kbd>Ctrl</kbd>+<kbd>I</kbd> add files &nbsp; <kbd>←</kbd> / <kbd>→</kbd> prev / next</p>
          <p><kbd>f</kbd> fullscreen &nbsp; <kbd>+</kbd> / <kbd>-</kbd> / <kbd>0</kbd> zoom photo, PDF or text</p>
          <p><kbd>1</kbd> actual size &nbsp; <kbd>r</kbd> rotate (photo)</p>
          <p><kbd>Space</kbd> play / pause &nbsp; <kbd>Shift</kbd>+<kbd>←</kbd> / <kbd>→</kbd> skip 5 s &nbsp; <kbd>m</kbd> mute</p>
          <p><kbd>PageUp</kbd> / <kbd>PageDown</kbd> turn PDF pages</p>
          <p><kbd>Ctrl</kbd>+<kbd>E</kbd> export current &nbsp; <kbd>Delete</kbd> delete</p>
          <p><kbd>Esc</kbd> close viewer</p>
        </div>
        <div><h4>journal</h4>
          <p><kbd>Ctrl</kbd>+<kbd>N</kbd> new entry (today)</p>
          <p><kbd>Ctrl</kbd>+<kbd>S</kbd> / <kbd>Ctrl</kbd>+<kbd>Enter</kbd> save now (it also saves by itself)</p>
          <p><kbd>Ctrl</kbd>+<kbd>E</kbd> export year as markdown</p>
          <p><kbd>Alt</kbd>+<kbd>←</kbd> / <kbd>Alt</kbd>+<kbd>→</kbd> prev / next year</p>
          <p><kbd>Ctrl</kbd>+<kbd>PageUp</kbd> / <kbd>PageDown</kbd> prev / next year</p>
        </div>
        <div><h4>secrets</h4>
          <p><kbd>Ctrl</kbd>+<kbd>3</kbd> secrets &nbsp; <kbd>Ctrl</kbd>+<kbd>N</kbd> new secret</p>
          <p><kbd>Ctrl</kbd>+<kbd>S</kbd> / <kbd>Ctrl</kbd>+<kbd>Enter</kbd> save secret</p>
          <p><kbd>Enter</kbd> save (when in form)</p>
          <p>generator drafts a local random secret</p>
          <p>copied and shown values clear after 30s</p>
        </div>
        <div><h4>general</h4>
          <p><kbd>Ctrl</kbd>+<kbd>?</kbd> / <kbd>Ctrl</kbd>+<kbd>/</kbd> this help</p>
        </div>
      </div>
      <p class="vault-sub shortcuts-help-note">Shortcuts work when unlocked. Ctrl/Cmd both work on Mac.</p>
    </div>`;
  document.body.appendChild(el);
  observePrint($('helpPrint'), 3);
  el.addEventListener('cancel', (e) => { e.preventDefault(); hideHelp(); });
  el.addEventListener('close', () => { el.classList.add('hidden'); });
  el.addEventListener('click', (e) => { if (e.target === el) hideHelp(); });
  const close = el.querySelector('#shortcutsHelpClose');
  if (close) close.addEventListener('click', hideHelp);
  return el;
}
function showHelp() {
  const el = ensureHelpOverlay();
  el.classList.remove('hidden');
  if (!el.open) el.showModal();
}
function hideHelp() {
  const el = $('shortcutsHelp');
  if (!el) return;
  if (el.open) {
    try { el.close(); } catch {}
  }
  el.classList.add('hidden');
}
function isHelpOpen() {
  const el = $('shortcutsHelp');
  return !!el?.open;
}

// ---- vault file ----
const writeVault = createSaveWriter(
  async (path, snapshot) => {
    if (snapshot.token) return window.vaultAPI.saveIndexed(snapshot.token, snapshot.manifest, snapshot.records);
    if (snapshot.manifest) return window.vaultAPI.writeManifestAtomic(path, snapshot.manifest);
    await window.vaultAPI.writeFileAtomic(path, snapshot.bytes);
    // Creation uses the tiny empty-file path once, then adopts indexed I/O.
    if (window.vaultAPI.openIndexed) return window.vaultAPI.openIndexed(path);
  },
  () => toast("couldn't save the vault. changes are not saved; try again before closing."),
);
async function saveVault() {
  if (!state.path || !state.manifest) return;
  const path = state.path;
  const token = state.storeToken;
  if (token) {
    const items = state.items.slice();
    const manifest = JSON.parse(JSON.stringify(state.manifest));
    const records = items.map(({ photo, ...metadata }) => ({ metadata: JSON.parse(JSON.stringify(metadata)),
      ...(photo !== undefined ? { photo } : {}) }));
    const result = await writeVault(path, { token, manifest, records });
    if (state.path === path && state.storeToken === token) {
      // Queued snapshots hold their own references. Drop only the exact payload
      // that this save committed; unsaved replacement records remain intact.
      items.forEach((record, i) => { if (record.photo === records[i].photo) delete record.photo; });
    }
    return result;
  }
  // Capture both together: a queued save must never read another vault's state.
  const bytes = serializeVault(state.manifest, state.items);
  const result = await writeVault(path, { bytes });
  if (result?.token && state.path === path && !state.storeToken) state.storeToken = result.token;
  return result;
}

function saveManifest() {
  if (state.storeToken) return saveVault();
  // Older bridges retain the compatible full-save path.
  if (!window.vaultAPI.writeManifestAtomic) return saveVault();
  return writeVault(state.path, { manifest: JSON.parse(JSON.stringify(state.manifest)) });
}

async function recordBytes(rec, valid = () => true, forceDisk = false) {
  if (!state.storeToken || (!forceDisk && rec.photo !== undefined)) return rec.photo;
  const token = state.storeToken;
  const session = state.sessionId;
  return readRecordBytes(rec,
    (offset, length) => window.vaultAPI.readRecordChunk(token, rec.id, offset, length),
    () => session === state.sessionId && token === state.storeToken && valid());
}

function decryptRecord(itemKey, rec, valid = () => true) {
  return recordBytes(rec, valid).then((bytes) => {
    if (!valid()) throw new Error('vault session ended');
    return decBytes(itemKey, rec.photoIv, bytes);
  });
}

async function tryLoad(path, silent) {
  lock(); // discard the previous session before reading a different vault
  const session = state.sessionId;
  state.path = null;
  state.manifest = null;
  state.items = [];
  state.storeToken = null;
  state.loading = true;
  $('unlockBtn').disabled = true;
  $('unlockStatus').textContent = 'loading your vault…';
  try {
    let parsed;
    let byteLength;
    if (window.vaultAPI.openIndexed) {
      parsed = await window.vaultAPI.openIndexed(path);
      byteLength = parsed.byteLength;
    } else {
      const bytes = await window.vaultAPI.readFile(path);
      byteLength = bytes.byteLength;
      parsed = parseVault(bytes);
    }
    if (session !== state.sessionId) return false;
    if (!parsed) {
      if (!silent) toast('that file does not look like a vault');
      return false;
    }
    state.path = path;
    state.manifest = parsed.manifest;
    state.items = parsed.items;
    state.storeToken = parsed.token || null;
    if (byteLength >= (state.storeToken ? INDEXED_WARN_VAULT_BYTES : WARN_VAULT_BYTES)) toast('vault nearly full. keep a backup; large imports may be refused.');
    refreshPathLines();
    setHidden('tamperWarn', true);
    $('unlockPass').value = '';
    show('locked');
    resetIdle();
    return true;
  } catch (err) {
    if (session !== state.sessionId) return false;
    if (/VAULT_TOO_LARGE|ERR_FS_FILE_TOO_LARGE|greater than 2 GiB/.test(String(err))) {
      toast('this vault exceeds the current size limit. the file and its saved location have been kept.');
      return false;
    }
    if (silent) {
      await window.vaultAPI.forgetPath(); // stale bookmark — the file moved or died
    } else {
      toast("couldn't open that file");
    }
    return false;
  } finally {
    if (session === state.sessionId) {
      state.loading = false;
      $('unlockBtn').disabled = false;
      $('unlockStatus').textContent = '';
    }
  }
}

// ---- create ----
async function handleCreate(e) {
  e.preventDefault();
  if (!window.vaultAPI) return; // browser preview without the desktop bridge
  setErr('createErr', '');
  const pass = $('createPass').value;
  const pass2 = $('createPass2').value;
  if (vaultPassScore(pass) < 3) {
    setErr('createErr', 'that passphrase is too easy to guess. make it longer and mix in numbers or symbols.');
    return;
  }
  if (pass !== pass2) {
    setErr('createErr', "the two passphrases don't match");
    shake($('createPass2'));
    return;
  }
  const folder = await window.vaultAPI.pickFolder();
  if (!folder) return;
  const path = folder.replace(/[\\/]+$/, '') + '/myvault.cvault';
  if (await window.vaultAPI.exists(path)) {
    setErr('createErr', 'a vault already exists there. open it instead.');
    return;
  }
  setBusy($('createBtn'), true);
  try {
    const phrase = await bip39Generate();
    const { manifest, dekRaw } = await createVault(pass, phrase);
    const dek = await vaultImportAESKey(dekRaw);
    vaultWipeRaw(dekRaw); // raw DEK dies here — only the sealed key remains
    state.manifest = manifest;
    state.path = path;
    state.items = [];
    state.storeToken = null;
    state.pendingDek = dek;
    await saveVault(); // the empty encrypted vault file exists on disk
    refreshPathLines();
    showSeed(phrase, false);
  } catch (err) {
    setErr('createErr', "couldn't create the vault. " + err.message);
  } finally {
    setBusy($('createBtn'), false);
  }
}

// ---- seed screen (creation + rotation) ----
function showSeed(phrase, rotating) {
  const grid = $('seedGrid');
  grid.innerHTML = phrase.split(' ').map((w, i) =>
    `<div class="vault-seed-chip"><span class="vault-seed-n">${i + 1}</span>${w}</div>`).join('');
  $('seedDoneBtn').textContent = "I've saved them";
  if (rotating) {
    $('seedTitle').textContent = 'your new recovery words';
    setHidden('seedCopy', true);
    setHidden('seedWarn', false);
  } else {
    $('seedTitle').textContent = 'your recovery words';
    setHidden('seedCopy', false);
    setHidden('seedWarn', true);
  }
  show('seed');
}

async function handleSeedDone() {
  const session = state.sessionId;
  if (state.rotatePhrase) {
    if (state.rotateStaged) state.manifest = state.rotateStaged.manifest;
    state.rotateStaged = null;
    state.rotatePhrase = null;
    await saveVault(); // the old words stop working from this save onward
    toast('new recovery words saved. the old ones no longer work.');
    setOk('changeOk', '');
    show('settings');
    return;
  }
  if (state.pendingDek) {
    state.dek = state.pendingDek;
    state.pendingDek = null;
  }
  state.unlocked = true;
  await unlockBeat();
  if (!sessionActive(session)) return;
  renderGrid();
  show('unlocked');
  resetIdle();
}

// ---- unlock ----
async function enterWithDek(dek, session = state.sessionId, stage = async () => {}) {
  if (session !== state.sessionId) return;
  // First unlock: fold the machine-local gallery pick into the vault file so it
  // travels with the .cvault from now on.
  adoptGalleryStyleIntoFile();
  if (session !== state.sessionId) return;
  // Migrate any legacy localStorage life DOB into the encrypted record once.
  // Needs DEK first, so set a temp unlock flag for the encrypt path.
  state.dek = dek;
  let migratedLife = false;
  try { migratedLife = await adoptLifeFromLocalStorage(); } catch {}
  if (session !== state.sessionId) return;
  state.dek = null;
  await stage('checking vault integrity…');
  if (session !== state.sessionId) return;
  let r;
  if (state.storeToken && typeof Worker === 'function') {
    const controller = new AbortController();
    integrityAbort = controller;
    const token = state.storeToken;
    const valid = () => session === state.sessionId && token === state.storeToken;
    try {
      r = await checkIndexedIntegrity(state.manifest, dek, state.items, (rec) => recordBytes(rec), valid,
        (rec) => verifyRecordInWorker(dek, rec,
          (offset, length) => window.vaultAPI.readRecordChunk(token, rec.id, offset, length), valid, controller.signal));
    } finally { if (integrityAbort === controller) integrityAbort = null; }
  } else {
    r = state.storeToken
      ? await checkIndexedIntegrity(state.manifest, dek, state.items, (rec) => recordBytes(rec), () => session === state.sessionId)
      : await tamperSample(state.manifest, dek, state.items);
  }
  if (session !== state.sessionId) return;
  if (r.tampered) {
    setHidden('tamperWarn', false);
    $('unlockPass').value = '';
    show('locked');
    return;
  }
  state.manifest.tamperIdx = r.tamperIdx;
  setHidden('tamperWarn', true);
  $('unlockPass').value = '';
  // Persist the integrity cursor without copying gigabytes through the UI/IPC.
  // A legacy life migration adds a record, so it still requires a full save.
  await stage('saving vault state…');
  if (session !== state.sessionId) return;
  if (migratedLife) await saveVault();
  else await saveManifest();
  if (session !== state.sessionId) return;
  state.dek = dek;
  state.unlocked = true;
  await stage('opening your vault…');
  if (!sessionActive(session)) return;
  await unlockBeat();
  if (!sessionActive(session)) return;
  renderGrid();
  await show('unlocked');
  resetIdle();
  tellAboutLeftovers().catch(() => {}); // never in the way of opening the vault
}

// A save that never finished leaves its copy beside the vault. It may hold items
// the vault does not, so say so instead of letting it sit there unnoticed.
async function tellAboutLeftovers() {
  const session = state.sessionId;
  if (!notice || !window.vaultAPI?.leftovers) return;
  let muted = [];
  try { muted = JSON.parse(localStorage.getItem(LS_LEFTOVERS) || '[]'); } catch {}
  const found = (await window.vaultAPI.leftovers()).filter((f) => !muted.includes(f.name));
  if (!found.length || !sessionActive(session) || notice.open) return;
  const pick = await notice.show({
    title: 'a save never finished',
    lines: ['Vault found an unfinished copy next to your vault. it may hold items your vault is missing, so don\'t delete it until you\'ve checked that everything is here.'],
    groups: [{ label: found.length === 1 ? 'leftover file' : 'leftover files',
      rows: found.map((f) => ({ name: f.name, note: `${fmtSize(f.size)}, ${new Date(f.modified).toLocaleDateString()}` })) }],
    actions: [{ label: 'show in folder', value: 'reveal' }, { label: 'remind me next time', quiet: true },
      { label: 'don\'t tell me again', value: 'mute', quiet: true }],
  });
  if (pick === 'reveal') await window.vaultAPI.revealLeftover(found[0].name);
  if (pick === 'mute') localStorage.setItem(LS_LEFTOVERS, JSON.stringify([...muted, ...found.map((f) => f.name)].slice(-50)));
}

// ---- check a backup (Settings) ----
let backup = null; // { name, manifest, items, token } picked for a check
let backupAbort = null;
function resetBackupCheck() {
  backupAbort?.abort();
  backupAbort = null;
  backup = null;
  $('backupCheckPass').value = '';
  setOk('backupCheckOk', '');
  setErr('backupCheckErr', '');
  setBusy($('backupCheckBtn'), false);
  setHidden('backupCheckForm', true);
}
async function pickBackup() {
  const session = state.sessionId;
  resetBackupCheck();
  const picked = await window.vaultAPI.pickBackup();
  if (!picked || !sessionActive(session)) return;
  if (picked.error) {
    setErr('backupCheckErr', picked.error === 'active' ? 'that is the vault you have open. choose a backup copy.'
      : picked.error === 'journal' ? 'this copy was made in the middle of a save. open it once in Vault to repair it, then check it again.'
      : 'this file can\'t be opened. it is damaged, cut off or not a vault. make a new backup.');
    return;
  }
  backup = picked;
  $('backupCheckName').textContent = picked.name;
  setHidden('backupCheckForm', false);
  $('backupCheckPass').focus();
}
async function handleBackupCheck(e) {
  e.preventDefault();
  if (!backup || backupAbort) return;
  const { manifest, items, token } = backup;
  const run = new AbortController();
  backupAbort = run;
  const session = state.sessionId;
  const valid = () => backupAbort === run && sessionActive(session);
  setErr('backupCheckErr', '');
  setBusy($('backupCheckBtn'), true);
  setOk('backupCheckOk', 'checking the passphrase…');
  try {
    const raw = await openBackupKey(manifest, $('backupCheckPass').value, { unlockWithPass, unlockWithSeed });
    if (!valid()) { if (raw) vaultWipeRaw(raw); return; }
    if (!raw) {
      setOk('backupCheckOk', '');
      setErr('backupCheckErr', 'that doesn\'t open this backup. a copy made before you changed your passphrase still uses the old one.');
      $('backupCheckPass').select();
      return;
    }
    const dek = await vaultImportAESKey(raw);
    vaultWipeRaw(raw);
    const result = await checkBackupItems(items,
      (rec) => verifyRecordInWorker(dek, rec, (offset, length) => window.vaultAPI.readBackupChunk(token, rec.id, offset, length), valid, run.signal),
      valid, (done, total) => setOk('backupCheckOk', `checking item ${done + 1} of ${total}…`));
    if (!result) return;
    resetBackupCheck();
    (result.failed ? setErr : setOk)(result.failed ? 'backupCheckErr' : 'backupCheckOk', describeBackup(result));
  } catch {
    if (valid()) { setOk('backupCheckOk', ''); setErr('backupCheckErr', 'the check couldn\'t finish. try again.'); }
  } finally {
    if (backupAbort === run) { backupAbort = null; setBusy($('backupCheckBtn'), false); }
  }
}

let authBusy = false;
let authRequest = null;
function resetAuthStatus() {
  const request = authRequest;
  authRequest = null;
  authBusy = false;
  if ($('unlockStatus')) $('unlockStatus').textContent = '';
  if (request) {
    request.form.setAttribute('aria-busy', 'false');
    setBusy(request.btn, false);
    request.input.readOnly = false;
  }
}
function beginAuth(form, input, btn) {
  const request = { form, input, btn, session: state.sessionId };
  authRequest = request;
  authBusy = true;
  form.setAttribute('aria-busy', 'true');
  setBusy(btn, true);
  input.readOnly = true;
  return request;
}
function authCurrent(request) {
  return authRequest === request && request.session === state.sessionId;
}
async function authStage(request, text) {
  if (!authCurrent(request)) return;
  $('unlockStatus').textContent = text;
  // Yield for paint when visible, but never depend on animation frames: Windows
  // suspends them for minimized/occluded windows. The timer is a fallback only.
  await new Promise((resolve) => {
    let frame;
    let timer;
    const done = () => {
      clearTimeout(timer);
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
      resolve();
    };
    timer = setTimeout(done, 100);
    frame = requestAnimationFrame(() => { frame = requestAnimationFrame(done); });
  });
}
async function handleUnlock(e) {
  const session = state.sessionId;
  e.preventDefault();
  if (authBusy || state.loading || !state.manifest) return;
  setErr('unlockErr', '');
  const inp = $('unlockPass');
  const request = beginAuth($('unlockForm'), inp, $('unlockBtn'));
  try {
    await authStage(request, 'checking password…');
    if (!authCurrent(request)) return;
    const raw = await unlockWithPass(state.manifest, inp.value);
    if (!authCurrent(request)) { vaultWipeRaw(raw); return; }
    if (!raw) { setErr('unlockErr', 'Incorrect passphrase. Please try again.'); shake(inp); inp.select(); return; }
    const dek = await vaultImportAESKey(raw);
    vaultWipeRaw(raw);
    await enterWithDek(dek, session, (text) => authStage(request, text));
  } catch (err) {
    if (authCurrent(request)) {
      state.dek = null; state.unlocked = false;
      setErr('unlockErr', "couldn't open the vault. check disk space and file access, then try again.");
    }
  } finally {
    if (authCurrent(request)) resetAuthStatus();
  }
}

async function handleSeedRecovery(e) {
  const session = state.sessionId;
  e.preventDefault();
  if (authBusy || state.loading || !state.manifest) return;
  setErr('seedRecoveryErr', '');
  const inp = $('seedRecoveryInput');
  const btn = e.target.querySelector('button[type="submit"]');
  const request = beginAuth($('seedRecoveryForm'), inp, btn);
  try {
    await authStage(request, 'checking recovery words…');
    if (!authCurrent(request)) return;
    const raw = await unlockWithSeed(state.manifest, inp.value.trim());
    if (!authCurrent(request)) { vaultWipeRaw(raw); return; }
    if (!raw) { setErr('seedRecoveryErr', "those words don't unlock this vault"); shake(inp); return; }
    const dek = await vaultImportAESKey(raw);
    vaultWipeRaw(raw);
    inp.value = '';
    await enterWithDek(dek, session, (text) => authStage(request, text));
    if (authCurrent(request) && state.unlocked) {
      setHidden('seedRecoveryForm', true);
      setHidden('seedRecoveryLink', false);
    }
  } catch (err) {
    if (authCurrent(request)) {
      state.dek = null; state.unlocked = false;
      setErr('seedRecoveryErr', "couldn't open the vault. check disk space and file access, then try again.");
    }
  } finally {
    if (authCurrent(request)) resetAuthStatus();
  }
}

// ---- lock ----
function lock() {
  hideHelp();
  closePalette(false);
  notice?.close(); // it may be showing file names
  resetBackupCheck();
  setDropOverlay(false);
  dragDepth = 0;
  if (integrityAbort) { integrityAbort.abort(); integrityAbort = null; }
  resetAuthStatus();
  state.loading = false;
  $('unlockBtn').disabled = false;
  state.sessionId++;
  viewerSeq++;
  galleryHydrateSeq++;
  state.dek = null;
  state.unlocked = false;
  state.pendingDek = null;
  state.rotatePhrase = null;
  state.rotateStaged = null;
  currentItemId = null;
  currentItemKind = null;
  state.urls.forEach((u) => URL.revokeObjectURL(u));
  state.urls.clear();
  viewerUrl = null;
  state.thumbCache.clear();
  state.nameCache.clear();
  state.namesReady = null;
  clearSearch();
  $('fileType').value = '';
  $('fileSort').value = '';
  state.journalCache.clear(); // wipe the decrypted journal — no plaintext survives a lock
  state.journalYear = null;
  journalEditKey = null;
  state.journalTab = false;
  if ($('journalEntry')) $('journalEntry').value = '';
  journalDraft = null;
  clearTimeout(journalTimer);
  journalDamaged.clear();
  for (const id of ['journalDayLabel', 'journalDayMeta', 'journalWords', 'journalCalendar', 'journalTags', 'journalTaskList', 'journalPastList', 'journalAddedList', 'journalStreak', 'yearWeeksGrid',
    'secretsDetail', 'secretsFilterTabs', 'secretsEditorTitle']) {
    if ($(id)) $(id).textContent = '';
  }
  stopOtp();
  clearTimeout(secretRevealTimer);
  secretSelected = null;
  secretRevealed = secretDirty = false;
  showSecretEditor(false);
  if ($('secretsOtp')) $('secretsOtp').value = '';
  if ($('seedGrid')) $('seedGrid').textContent = '';
  for (const id of ['lsLived', 'lsLeft', 'lsTotal', 'lsTotalLabel', 'lsAge', 'lsPct', 'lsBday', 'lsEnds']) {
    if ($(id)) $(id).textContent = '';
  }
  // secrets — wipe plaintext like journal
  state.secretsCache.clear();
  state.secretsQuery = '';
  state.secretsFilter = 'all';
  state.secretsTab = false;
  editingSecretId = null;
  state.pendingOriginals = [];
  if ($('secretsSearchInput')) $('secretsSearchInput').value = '';
  if ($('secretsSearchRow')) $('secretsSearchRow').classList.remove('has-query');
  if ($('journalSearchInput')) $('journalSearchInput').value = '';
  if ($('journalSearchRow')) $('journalSearchRow').classList.remove('has-query');
  if ($('secretsLabel')) $('secretsLabel').value = '';
  if ($('secretsUsername')) $('secretsUsername').value = '';
  if ($('secretsSecret')) { $('secretsSecret').value = ''; $('secretsSecret').classList.add('masked'); }
  if ($('secretsUrl')) $('secretsUrl').value = '';
  if ($('secretsNotes')) $('secretsNotes').value = '';
  // scrub rendered plaintext too — list rows hold labels, notes, and closures
  const sList = $('secretsList');
  if (sList) sList.textContent = '';
  const jList = $('journalEntryList');
  if (jList) jList.textContent = '';
  if ($('seedRecoveryInput')) $('seedRecoveryInput').value = '';
  if (window.vaultAPI?.clearCopiedSecret) window.vaultAPI.clearCopiedSecret().catch(() => {});
  // life — wipe DOB plaintext, close sub-page, clear inputs (never localStorage)
  state.lifeCache = null;
  state.lifeOpen = false;
  if ($('lifeDobIntro')) $('lifeDobIntro').value = '';
  if ($('lifeDobInput')) $('lifeDobInput').value = '';
  if ($('lifeExpectancyInput')) $('lifeExpectancyInput').value = '90';
  const lw = $('lifeWeeksGrid');
  if (lw) { lw.textContent = ''; delete lw.dataset.key; }
  if ($('journalYearProgress')) setHidden('journalYearProgress', true);
  showVaultTab();
  $('grid').querySelectorAll('.vault-photo-cell').forEach((c) => c.remove());
  $('grid').classList.remove('settled'); state.newIds.clear();
  if ($('secretsList')) $('secretsList').classList.remove('settled');
  hideGalleryProgress();
  destroyGallery();
  state.galleryMode = false;
  if ($('galleryToggleBtn')) {
    $('galleryToggleBtn').classList.remove('on');
    $('galleryToggleBtn').setAttribute('aria-pressed', 'false');
  }
  setHidden('phantomGallery', true);
  if ($('galleryExitBtn')) setHidden('galleryExitBtn', true);
  viewerReturnFocus = null; // it may point at a decrypted tile
  setViewerShown(false);
  clearStage();
  clearTimeout(chromeTimer);
  setChromeHidden(false);
  if (document.fullscreenElement) document.exitFullscreen();
  $('unlockPass').value = '';
  if ($('changeCur')) $('changeCur').value = '';
  if ($('changeNew')) $('changeNew').value = '';
  if ($('changeNew2')) $('changeNew2').value = '';
  if ($('changeSeed')) $('changeSeed').value = '';
  if ($('rotatePass')) $('rotatePass').value = '';
  show('locked');
  resetIdle();
}

// ---- idle auto-lock ----
function idleMin() {
  const v = parseInt(localStorage.getItem(LS_IDLE) || '5', 10);
  return IDLE_OPTIONS.includes(v) ? v : 5;
}
function resetIdle() {
  clearTimeout(state.idleTimer);
  const min = idleMin();
  if (!min) return;
  state.idleTimer = setTimeout(() => {
    if (state.unlocked) {
      lockSafely();
      toast(`locked after ${min} min idle`);
    }
  }, min * 60000);
}

// ---- add files (photos get EXIF-stripped; videos + docs are stored as-is) ----
const EXT_MIME = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', jpe: 'image/jpeg', jfif: 'image/jpeg', pjpeg: 'image/jpeg', pjp: 'image/jpeg',
  png: 'image/png', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', svg: 'image/svg+xml',
  tif: 'image/tiff', tiff: 'image/tiff', avif: 'image/avif', heic: 'image/heic', heif: 'image/heif', ico: 'image/x-icon',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', m4v: 'video/mp4', avi: 'video/x-msvideo', mkv: 'video/x-matroska',
  ogv: 'video/ogg', '3gp': 'video/3gpp',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', m4a: 'audio/mp4', flac: 'audio/flac', opus: 'audio/opus',
  pdf: 'application/pdf', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json', html: 'text/html',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  zip: 'application/zip', gz: 'application/gzip', '7z': 'application/x-7z-compressed',
};
function mimeFromName(name) {
  const ext = (name.split('.').pop() || '').toLowerCase();
  return EXT_MIME[ext] || 'application/octet-stream';
}
function fmtSize(n) {
  if (n == null) return '';
  if (n < 1024) return n + ' B';
  if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
  if (n < 1073741824) return (n / 1048576).toFixed(1) + ' MB';
  return (n / 1073741824).toFixed(2) + ' GB';
}
// Display rule: long filenames are noise in the gallery and viewer. Show the
// first word of the name, capped at 6 chars + ellipsis. The full name is
// untouched metadata — search, export, and the hover tooltip all use it.
function shortName(name) {
  if (!name) return '';
  const base = name.replace(/\.[^./\\]+$/, ''); // drop the extension
  const first = base.split(/[\s_\-–—.]+/).filter(Boolean)[0] || base;
  if (first.length <= 6) return first;
  return first.slice(0, 6) + '…';
}
function stripExif(file) {
  // re-encode through a canvas: EXIF (GPS etc.) is never written and orientation
  // is baked in. Full resolution is kept — this is a personal archive, not a thumb.
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob((b) => {
          URL.revokeObjectURL(url);
          if (b) resolve(b); else reject(new Error('encode failed'));
        }, 'image/jpeg', 0.92);
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('not an image')); };
    img.src = url;
  });
}

// Every record keeps the phone vault's field names (`photo`/`photoIv` hold the
// content bytes regardless of kind) so the container + tamper code stay untouched.
async function encryptFile(kind, mime, name, bytes) {
  const itemKeyRaw = crypto.getRandomValues(new Uint8Array(32));
  const itemKey = await vaultImportAESKey(itemKeyRaw);
  const wrap = await wrapItemKey(state.dek, itemKeyRaw);
  vaultWipeRaw(itemKeyRaw); // raw item key dies here — sealed key + wrapped copy remain
  const nameEnc = await encText(itemKey, name);
  const enc = await encBytes(itemKey, bytes);
  return {
    id: (kind === 'photo' ? 'p' : kind === 'video' ? 'v' : kind === 'journal' ? 'j' : kind === 'life' ? 'l' : 'd') + vaultRandId(),
    kind, mime, size: bytes.length,
    createdAt: Date.now(),
    nameIv: nameEnc.iv, name: nameEnc.data,
    iv: wrap.iv, itemKey: wrap.key,   // key wrap — delete = cryptographic delete
    photoIv: enc.iv, photoLen: enc.data.length, photo: enc.data,
  };
}

// SEC-006: importing buffers the whole file in memory (file.arrayBuffer() → AES-GCM
// copy), so a file over ~2 GB means a multi-GB RAM spike and a real risk of an OOM
// crash mid-batch — which would also lose the files imported before it. Skip it with
// a clear message instead of a silent spike.
const MAX_IMPORT_BYTES = 2 * 1024 ** 3; // ~2 GB per file
// Save after this much new ciphertext, so a huge selection never sits in memory.
const IMPORT_FLUSH_BYTES = 256 * 1024 ** 2;
function vaultCapacity() { return state.storeToken ? INDEXED_MAX_VAULT_BYTES : MAX_VAULT_BYTES; }

// Add-files dialog flow: main returns real disk paths (the sandboxed renderer
// gets no File.path), bytes come back over the bridge, then the normal import
// path runs with a parallel paths array so the originals offer knows them.
// The hidden input + drag-drop stay as fallbacks — those files import fine,
// they just carry no path and are never offered for deletion.
async function addFilesViaDialog() {
  if (!state.unlocked) return;
  if (!window.vaultAPI || !window.vaultAPI.pickFiles) { const inp = $('photoInput'); if (inp) inp.click(); return; }
  let paths = null;
  try { paths = await window.vaultAPI.pickFiles(); } catch { return; }
  if (!paths || !paths.length) return;
  const files = [];
  const srcPaths = [];
  const refused = [];
  let projected = vaultByteLength(state.manifest, state.items);
  for (const p of paths) {
    const name = String(p).split(/[\\/]/).pop() || String(p);
    // Without a size the import cannot be checked safely first (older bridges).
    if (!window.vaultAPI.importFileSize) { refused.push(importResult(name, 'skipped', IMPORT_REASON.unchecked)); continue; }
    try {
      const size = await window.vaultAPI.importFileSize(p);
      if (size > MAX_IMPORT_BYTES) { refused.push(importResult(name, 'skipped', IMPORT_REASON.tooBig)); continue; }
      if (!importFits(projected, size, name, vaultCapacity())) { refused.push(importResult(name, 'skipped', IMPORT_REASON.vaultFull)); continue; }
      // Read each file only when its turn comes; handleFiles re-checks the real size.
      const read = async () => new File([await window.vaultAPI.readFile(p)], name, { type: mimeFromName(name) });
      files.push(Object.assign(read, { fileName: name, fileSize: size }));
      srcPaths.push(p);
      projected += size + new TextEncoder().encode(name).length * 4 + 4096;
    } catch {
      refused.push(importResult(name, 'failed', IMPORT_REASON.unreadable));
    }
  }
  await handleFiles(files, srcPaths, refused);
}

const IMPORT_REASON = {
  tooBig: 'over the 2 GB limit for one file',
  vaultFull: 'the vault is at its size limit',
  unchecked: 'its size couldn\'t be checked',
  unreadable: 'couldn\'t be read from disk',
  image: 'a damaged image, or an image format Vault can\'t open',
  unsaved: 'the vault couldn\'t be saved. check your disk space',
};
const importResult = (name, status, reason = '') => ({ name, status, reason });

// False stops the import: there is no room for it, or the user said no.
async function roomForImport(bytes) {
  if (!notice || !window.vaultAPI?.vaultSpace || !bytes) return true;
  const space = await window.vaultAPI.vaultSpace();
  if (!space) return true; // some network drives don't say; the save itself still fails safely
  const plan = importSpace(vaultByteLength(state.manifest, state.items), bytes, space.free);
  if (!plan.ask) return true;
  const free = `${fmtSize(space.free)} is free on ${space.drive.replace(/[\\/]$/, '')}.`;
  if (!plan.fits) {
    await notice.show({ title: 'not enough disk space',
      lines: [`these files need about ${fmtSize(plan.needed)}, but only ${free}`, 'nothing was added. free up some space, or add fewer files.'] });
    return false;
  }
  return await notice.show({ title: `add ${fmtSize(bytes)}?`,
    lines: [`saving can use up to ${fmtSize(plan.peak)} of temporary space. ${free}`,
      ...(plan.tight ? ['that may not be enough. if space runs out, your vault stays safe and you\'ll see which files weren\'t added.'] : [])],
    actions: [{ label: 'add files', value: 'add' }, { label: 'cancel', quiet: true }] }) === 'add';
}

function showImportResults(results) {
  const added = results.filter((r) => r.status === 'added');
  const rest = results.filter((r) => r.status !== 'added');
  const count = `${added.length} ${added.length === 1 ? 'file' : 'files'} added to the vault`;
  if (!rest.length) { if (added.length) toast(count); return; }
  if (!notice) { toast(`${count}, ${rest.length} not added`); return; }
  const group = (label, status) => ({ label, rows: results.filter((r) => r.status === status).map((r) => ({ name: r.name, note: r.reason })) });
  notice.show({
    title: added.length ? `${added.length} added, ${rest.length} not added` : 'nothing was added',
    lines: ['files that weren\'t added are still where you left them.'],
    groups: [group('failed', 'failed'), group('skipped', 'skipped'), group('added', 'added')].filter((g) => g.rows.length),
  });
}

async function handleFiles(files, srcPaths, refused = []) {
  const session = state.sessionId;
  if (!state.unlocked || !(files.length || refused.length)) return;
  const results = [...refused];
  const incoming = files.reduce((sum, f) => { const n = f.fileSize ?? f.size ?? 0; return sum + (n > MAX_IMPORT_BYTES ? 0 : n); }, 0);
  if (!(await roomForImport(incoming)) || !sessionActive(session)) return;
  let currentBytes = vaultByteLength(state.manifest, state.items);
  let unsavedBytes = 0;
  let waiting = []; // encrypted but not on disk yet
  const imported = []; // { id, path, name } — source paths for the originals offer (dialog flow only)
  // A file only counts as added once its save succeeds. If it fails, take the
  // records back out so the grid never shows files the vault doesn't have.
  const commit = async () => {
    if (!waiting.length) return true;
    const batch = waiting;
    waiting = [];
    unsavedBytes = 0;
    try { await saveVault(); } catch {
      const lost = new Set(batch.map((b) => b.id));
      state.items = state.items.filter((r) => !lost.has(r.id));
      for (const { id, result } of batch) {
        state.newIds.delete(id);
        state.nameCache.delete(id);
        Object.assign(result, { status: 'failed', reason: IMPORT_REASON.unsaved });
      }
      return false;
    }
    for (const { id, path, name } of batch) if (path) imported.push({ id, path, name });
    return true;
  };
  let saved = true;
  let idx = -1;
  for (const entry of files) {
    if (!sessionActive(session)) return;
    idx++;
    let file = entry;
    const reject = (status, reason) => results.push(importResult(file.fileName || file.name || 'a file', status, reason));
    if (!saved) { reject('failed', IMPORT_REASON.unsaved); continue; }
    if (typeof entry === 'function') {
      try { file = await entry(); } catch { reject('failed', IMPORT_REASON.unreadable); continue; }
      if (!sessionActive(session)) return;
    }
    if (file.size > MAX_IMPORT_BYTES) { reject('skipped', IMPORT_REASON.tooBig); continue; }
    if (!importFits(currentBytes, file.size, file.name, vaultCapacity())) { reject('skipped', IMPORT_REASON.vaultFull); continue; }
    const mime = file.type || mimeFromName(file.name);
    const image = mime.startsWith('image/');
    try {
      // photos are EXIF-stripped (canvas re-encode) exactly like the phone vault;
      // videos + docs keep their original bytes (no transcoding, no re-encode)
      const source = image ? await stripExif(file) : file;
      const bytes = new Uint8Array(await source.arrayBuffer());
      const kind = image ? 'photo' : mime.startsWith('video/') ? 'video' : 'doc';
      const rec = await encryptFile(kind, image ? 'image/jpeg' : mime, file.name, bytes);
      if (!sessionActive(session)) return;
      const nextBytes = currentBytes + recordByteLength(rec);
      if (nextBytes > vaultCapacity()) { reject('skipped', IMPORT_REASON.vaultFull); continue; }
      currentBytes = nextBytes;
      state.items.push(rec); state.newIds.add(rec.id);
      state.nameCache.set(rec.id, file.name);
      const result = importResult(file.name, 'added');
      results.push(result);
      waiting.push({ id: rec.id, path: (srcPaths && srcPaths[idx]) || file.path, name: file.name, result });
    } catch (err) {
      reject('failed', image ? IMPORT_REASON.image : IMPORT_REASON.unreadable);
      continue;
    }
    unsavedBytes += file.size;
    if (unsavedBytes >= IMPORT_FLUSH_BYTES) {
      saved = await commit();
      if (!sessionActive(session)) return;
    }
  }
  await commit();
  if (!sessionActive(session)) return;
  if (results.some((r) => r.status === 'added')) renderGrid();
  state.pendingOriginals.push(...imported);
  if (imported.length) {
    try { await maybeOfferOriginalsDelete(); } catch { /* offer is best-effort — imports already saved */ }
    if (!sessionActive(session)) return;
  }
  showImportResults(results);
}

// Re-read the vault file from disk and trial-decrypt every new record.
// Returns the bad file's name, or null when all verify. Nothing is deleted
// unless this passes — the vault must prove it holds good copies first.
async function verifyRecordsFromDisk(files) {
  const session = state.sessionId;
  try {
    // Indexed records read only their own committed bytes, never the whole file.
    const parsed = state.storeToken ? { items: state.items } : parseVault(await window.vaultAPI.readFile(state.path));
    if (!parsed) return 'vault file';
    for (const f of files) {
      const rec = parsed.items.find((r) => r.id === f.id);
      if (!rec) return f.name;
      try {
        const itemKey = await unwrapItemKey(state.dek, rec);
        const plain = await decBytes(itemKey, rec.photoIv, await recordBytes(rec, () => sessionActive(session), true));
        const ok = plain.length === rec.size;
        vaultWipeRaw(plain);
        if (!ok) return f.name;
      } catch {
        return f.name;
      }
    }
    return null;
  } catch {
    return 'vault file';
  }
}

async function maybeOfferOriginalsDelete() {
  if (!state.unlocked || !state.dek) return;
  if (originalsMode() !== 'delete') return;
  const seen = new Set();
  const files = [];
  for (const f of state.pendingOriginals) {
    if (!f.path || seen.has(f.path)) continue;
    seen.add(f.path);
    files.push(f);
  }
  if (!files.length) return;
  if (!window.vaultAPI || !window.vaultAPI.confirmDeleteOriginals) return; // browser preview
  const bad = await verifyRecordsFromDisk(files);
  if (bad) { toast(`kept originals: could not verify ${bad}`); return; }
  let go = null;
  try { go = await window.vaultAPI.confirmDeleteOriginals(files.map((f) => f.path)); } catch { return; }
  if (!go || !go.confirmed) return;
  let out = [];
  try { out = await window.vaultAPI.deleteOriginals(files.map((f) => f.path)); } catch { toast("couldn't delete originals"); return; }
  const dead = new Set((out || []).filter((r) => r && r.ok).map((r) => r.path));
  state.pendingOriginals = state.pendingOriginals.filter((f) => !dead.has(f.path));
  const n = dead.size;
  toast(n ? `${n} original${n === 1 ? '' : 's'} deleted from disk` : 'originals kept');
}

// ---- drag-and-drop reordering (native HTML5 DnD) ----
let dragId = null;
let dragDepth = 0;

// Move `fromId` to sit before (`after` false) or after (`after` true) `toId`.
function reorderItems(fromId, toId, after) {
  const from = state.items.findIndex((r) => r.id === fromId);
  if (from === -1) return false;
  let to = state.items.findIndex((r) => r.id === toId);
  if (to === -1 || from === to) return false;
  if (after) to += 1;
  const [moved] = state.items.splice(from, 1);
  let insertAt = to;
  if (from < to) insertAt -= 1; // removal shifts the target down by one
  state.items.splice(insertAt, 0, moved);
  return true;
}

function clearDropMarks() {
  document.querySelectorAll('#grid .drop-before, #grid .drop-after').forEach((c) =>
    c.classList.remove('drop-before', 'drop-after'));
}

function hasFiles(e) {
  return e.dataTransfer && e.dataTransfer.types && e.dataTransfer.types.includes('Files');
}

// ---- file imports by drag-and-drop, EVERYWHERE on the window ----
// The UI promises "drop them anywhere on this window", but before this the
// drop was only handled on #grid and #phantomGallery — dropping on the
// padding, header, sidebar or journal pane let the drop fall through to
// Electron, which NAVIGATES the window to the file (blank/white, nothing
// imported). A window-level dragover+drop pair now owns file imports: it
// accepts the drop on any unlocked screen and imports the files, and the
// per-element handlers (grid / gallery host) call into the same guarded path
// so a single drop can never import twice (the __vaultImportHandled flag).
function setDropOverlay(on) {
  const el = $('dropOverlay');
  if (el) {
    el.classList.toggle('hidden', !on);
    el.setAttribute('aria-hidden', String(!on));
  }
  if (document.body) document.body.classList.toggle('dropping', !!on);
}

function handleImportDrop(e) {
  if (e.__vaultImportHandled) return;
  if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
  if (!hasFiles(e)) return;
  e.__vaultImportHandled = true;
  dragDepth = 0;
  setDropOverlay(false);
  // ALWAYS stop the navigation (even locked): a file drop must never turn the
  // window into a blank file:// page. Import only happens when unlocked.
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  if (state.unlocked) handleFiles([...e.dataTransfer.files]);
}

function wireWindowDrop() {
  window.addEventListener('dragenter', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth++;
    if (state.unlocked) setDropOverlay(true);
  });
  window.addEventListener('dragover', (e) => {
    if (hasFiles(e)) {
      e.preventDefault(); // accept the drop everywhere (blocks Electron file navigation)
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      if (state.unlocked) setDropOverlay(true);
    }
  });
  window.addEventListener('dragleave', () => {
    if (!dragDepth) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) setDropOverlay(false);
  });
  window.addEventListener('drop', (e) => {
    dragDepth = 0;
    setDropOverlay(false);
    handleImportDrop(e);
  });
}

function wireReorder() {
  const grid = $('grid');
  grid.addEventListener('dragstart', (e) => {
    if ($('fileSort').value) { e.preventDefault(); return; }
    const cell = e.target.closest('.vault-photo-cell');
    if (!cell || !state.unlocked || !state.dek) return;
    dragId = cell.dataset.id;
    cell.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dragId);
  });
  grid.addEventListener('dragover', (e) => {
    if (!dragId || !state.unlocked || hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const cell = e.target.closest('.vault-photo-cell');
    clearDropMarks();
    if (cell && cell.dataset.id !== dragId) {
      const rect = cell.getBoundingClientRect();
      cell.classList.add(e.clientY < rect.top + rect.height / 2 ? 'drop-before' : 'drop-after');
    }
  });
  grid.addEventListener('drop', (e) => {
    if (!dragId || !state.unlocked || hasFiles(e)) return; // file imports keep their own handler
    e.preventDefault();
    const cell = e.target.closest('.vault-photo-cell');
    const from = state.items.findIndex((r) => r.id === dragId);
    let changed = false;
    if (from !== -1) {
      if (cell && cell.dataset.id !== dragId) {
        const rect = cell.getBoundingClientRect();
        changed = reorderItems(dragId, cell.dataset.id, e.clientY >= rect.top + rect.height / 2);
      } else if (!cell) {
        // dropped on empty space → move to the end
        state.items.push(state.items.splice(from, 1)[0]);
        changed = true;
      }
      if (changed) {
        renderGrid(); // thumbnails come from the cache — no re-decrypt
        saveVault().catch(() => toast("couldn't save the new order"));
      }
    }
    clearDropMarks();
    dragId = null;
  });
  grid.addEventListener('dragend', () => {
    document.querySelectorAll('#grid .dragging').forEach((c) => c.classList.remove('dragging'));
    clearDropMarks();
    dragId = null;
  });
}

// ---- search: names are encrypted, so the index is decrypted lazily in memory ----
// Decrypt every file name once (cached), then filter. Nothing is ever written to
// disk; the cache and query are wiped on lock like every other plaintext trace.
function ensureNames() {
  const session = state.sessionId;
  if (!state.namesReady) {
    state.namesReady = (async () => {
      const recs = vaultItems().filter((rec) => !state.nameCache.has(rec.id));
      const POOL = 6;
      let i = 0;
      const runners = Array.from({ length: Math.min(POOL, recs.length) }, async () => {
        while (sessionActive(session)) {
          const rec = recs[i++];
          if (!rec) return;
          try {
            const itemKey = await unwrapItemKey(state.dek, rec);
            const name = await decText(itemKey, { iv: rec.nameIv, data: rec.name });
            if (!sessionActive(session)) return;
            state.nameCache.set(rec.id, name);
          } catch (e) {
            if (!sessionActive(session)) return;
            state.nameCache.set(rec.id, ''); // tampered/damaged — won't match anything
          }
        }
      });
      await Promise.all(runners);
    })();
  }
  return state.namesReady;
}

// Journal + Secrets + Life are not files — the grid, search, and gallery all skip them.
function vaultItems() {
  return state.items.filter((r) => r.kind !== 'journal' && r.kind !== 'secret' && r.kind !== 'life');
}

// id → record without the O(n) scan (grid hydration hits this per cell).
// Safe because every mutation either reassigns state.items (filter paths) or
// changes its length (push paths); reorder keeps the same object refs.
let itemMapCache = null;
let itemMapRef = null;
let itemMapN = -1;
function itemById(id) {
  if (!itemMapCache || itemMapRef !== state.items || itemMapN !== state.items.length) {
    itemMapCache = new Map(state.items.map((r) => [r.id, r]));
    itemMapRef = state.items;
    itemMapN = state.items.length;
  }
  return itemMapCache.get(id);
}

function visibleFiles() {
  const type = $('fileType').value;
  const name = (record) => state.nameCache.get(record.id) || '';
  const items = vaultItems().filter((record) => {
    const kind = ['photo', 'video'].includes(record.kind) ? record.kind : 'other';
    return (!type || type === kind) && name(record).toLowerCase().includes(state.searchQuery);
  });
  switch ($('fileSort').value) {
    case 'new': return items.sort((a, b) => b.createdAt - a.createdAt);
    case 'old': return items.sort((a, b) => a.createdAt - b.createdAt);
    case 'size': return items.sort((a, b) => b.size - a.size);
    case 'name': {
      const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
      return items.sort((a, b) => collator.compare(name(a), name(b)));
    }
    default: return items;
  }
}

async function filteredItems() {
  await ensureNames();
  return visibleFiles();
}

function clearSearch() {
  state.searchQuery = '';
  const input = $('searchInput');
  if (input) input.value = '';
  $('searchRow').classList.remove('has-query');
  setHidden('searchCount', true);
}

// ---- secrets (like journal but per-row, masked, copy-clears in 30s) ----
const SECRET_CATEGORIES = ['login', 'api', 'ssh', 'phone', 'card', 'note'];
const SECRET_MIME = 'application/x-vault-secret';
function secretRecords() {
  return state.items.filter((r) => r.kind === 'secret');
}
async function decryptSecret(rec) {
  const session = state.sessionId;
  if (!sessionActive(session)) return null;
  if (state.secretsCache.has(rec.id)) return state.secretsCache.get(rec.id);
  try {
    const itemKey = await unwrapItemKey(state.dek, rec);
    const plain = await decryptRecord(itemKey, rec, () => sessionActive(session));
    try {
      const txt = new TextDecoder().decode(plain);
      const obj = JSON.parse(txt);
      const val = {
        label: String(obj.label || ''),
        category: SECRET_CATEGORIES.includes(obj.category) ? obj.category : 'login',
        username: String(obj.username || ''),
        secret: String(obj.secret || ''),
        url: String(obj.url || ''),
        notes: String(obj.notes || ''),
        otp: String(obj.otp || ''),
        updatedAt: Number(obj.updatedAt || rec.createdAt || Date.now()),
      };
      if (!sessionActive(session)) return null;
      state.secretsCache.set(rec.id, val);
      return val;
    } finally { vaultWipeRaw(plain); }
  } catch { return sessionActive(session) ? { label: '', category: 'login', username: '', secret: '', url: '', notes: '', updatedAt: rec.createdAt } : null; }
}
async function ensureSecretsCache() {
  await Promise.all(secretRecords().map(decryptSecret));
}
// What each kind of secret calls its fields. A field a kind does not use stays
// hidden unless an older record already has something in it.
const SECRET_KINDS = {
  login: { name: 'Login', many: 'Logins', username: 'Username', secret: 'Password', url: 'Website', otp: '2FA setup key', generate: true },
  api: { name: 'API key', many: 'API keys', username: 'Account', secret: 'Key', url: 'Endpoint' },
  ssh: { name: 'SSH', many: 'SSH', username: 'User and host', secret: 'Key or passphrase', generate: true },
  phone: { name: 'Phone', many: 'Phones', username: 'Number', secret: 'PIN' },
  card: { name: 'Card', many: 'Cards', username: 'Name on card', secret: 'Card number', notes: 'Expiry, security code, notes' },
  note: { name: 'Note', many: 'Notes', notes: 'Note' },
};
const SECRET_INPUTS = { label: 'secretsLabel', username: 'secretsUsername', secret: 'secretsSecret', url: 'secretsUrl', otp: 'secretsOtp', notes: 'secretsNotes' };
let secretSelected = null;  // id shown in the detail panel
let secretRevealed = false;
let secretRevealTimer = 0;
let secretEditing = false;  // the editor is open
let secretDirty = false;
let otpTimer = 0;

function setSecretMasked(masked) {
  $('secretsSecret').classList.toggle('masked', masked);
  $('secretsRevealBtn').textContent = masked ? 'Show' : 'Hide';
  $('secretsRevealBtn').setAttribute('aria-pressed', String(!masked));
}
function setSecretCategory(cat) {
  const kind = SECRET_KINDS[cat] || SECRET_KINDS.login;
  document.querySelectorAll('#secretsCategoryPills .vault-pill').forEach((b) => {
    const on = b.dataset.cat === cat;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });
  for (const [field, id] of Object.entries(SECRET_INPUTS)) {
    const row = $(id + 'Row');
    if (!row) continue;
    const used = field === 'label' || field === 'notes' || !!kind[field];
    row.classList.toggle('hidden', !used && !$(id).value);
    if (kind[field]) $(id + 'Name').textContent = kind[field];
    else if (field === 'notes') $(id + 'Name').textContent = 'Notes';
  }
  setHidden('secretGen', !kind.generate);
}
function clearSecretsForm() {
  editingSecretId = null;
  secretDirty = false;
  for (const id of Object.values(SECRET_INPUTS)) if ($(id)) $(id).value = '';
  setSecretMasked(true);
  setSecretCategory('login');
}
function secretsCategoryChoice() {
  const on = document.querySelector('#secretsCategoryPills .vault-pill.on');
  return on ? on.dataset.cat : 'login';
}
function showSecretEditor(open) {
  secretEditing = open;
  setHidden('secretsEditor', !open);
  setHidden('secretsDetail', open);
  $('secretsPane').classList.toggle('has-detail', open || !!secretSelected);
}
function openSecretEditor(id) {
  clearSecretsForm();
  const val = id && state.secretsCache.get(id);
  if (val) {
    editingSecretId = id;
    for (const [field, input] of Object.entries(SECRET_INPUTS)) $(input).value = val[field] || '';
    setSecretCategory(val.category);
  }
  $('secretsEditorTitle').textContent = val ? `Edit ${val.label}` : 'New secret';
  stopOtp();
  showSecretEditor(true);
  $('secretsLabel').focus();
}
function closeSecretEditor() {
  clearSecretsForm();
  showSecretEditor(false);
  renderSecretDetail();
}
function selectSecret(id) {
  if (secretEditing && secretDirty) { toast('save or cancel your changes first'); return; }
  if (secretEditing) clearSecretsForm();
  secretSelected = id;
  secretRevealed = false;
  showSecretEditor(false); // also swaps the list for the secret in a narrow window
  document.querySelectorAll('#secretsList .sv-row').forEach((row) => row.setAttribute('aria-pressed', String(row.dataset.id === id)));
  renderSecretDetail();
}
async function saveSecret() {
  const session = state.sessionId;
  if (!state.unlocked || !state.dek) return;
  const btn = $('secretsSaveBtn');
  if (btn && btn.disabled) return;
  const category = secretsCategoryChoice();
  const label = ($('secretsLabel').value || '').trim();
  const username = ($('secretsUsername').value || '').trim();
  const secret = ($('secretsSecret').value || '');
  const url = ($('secretsUrl').value || '').trim();
  const notes = ($('secretsNotes').value || '').trim();
  const otp = ($('secretsOtp').value || '').trim();
  if (!label) { toast('give it a name first'); $('secretsLabel').focus(); return; }
  if (!secret && category !== 'note') { toast(`${SECRET_KINDS[category].secret.toLowerCase()} is empty`); $('secretsSecret').focus(); return; }
  if (otp && !parseOtp(otp)) { toast("that 2FA setup key isn't valid. paste the key or otpauth:// link the site gives you."); $('secretsOtp').focus(); return; }
  const wasEditing = editingSecretId;
  const val = { label, category, username, secret, url, notes, updatedAt: Date.now(), ...(otp ? { otp } : {}) };
  setBusy(btn, true);
  try {
    const rec = await encryptFile('secret', SECRET_MIME, label, new TextEncoder().encode(JSON.stringify(val)));
    if (!sessionActive(session) || !state.dek) return;
    // Replace the old record only now that its replacement exists.
    if (wasEditing) {
      state.items = state.items.filter((r) => r.id !== wasEditing);
      state.secretsCache.delete(wasEditing);
    }
    rec.kind = 'secret'; // keep kind consistent for filtering
    state.items.push(rec);
    state.secretsCache.set(rec.id, { otp: '', ...val });
    if (wasEditing) editingSecretId = rec.id; // a retry after a failed save must not duplicate it
    await saveVault();
    if (!sessionActive(session)) return;
    secretSelected = rec.id;
    secretRevealed = false;
    clearSecretsForm();
    showSecretEditor(false);
    await renderSecrets();
    toast(wasEditing ? 'secret updated' : 'secret saved');
  } catch (err) {
    toast("couldn't save the secret");
  } finally {
    setBusy(btn, false);
  }
}
async function deleteSecret(id) {
  state.items = state.items.filter((r) => r.id !== id);
  state.secretsCache.delete(id);
  if (secretSelected === id) secretSelected = null;
  try {
    await saveVault();
    toast('secret deleted');
  } catch { toast("couldn't save that change"); }
  await renderSecrets();
}
function copyWithClear(text, label) {
  if (!text) return;
  if (!window.vaultAPI?.copySecret) { toast('copy is only available in the desktop app'); return; }
  window.vaultAPI.copySecret(text).then(() => {
    toast(label + ' copied — paste clears in 30s; Windows history may retain it');
  }).catch(() => toast("couldn't copy"));
}

// ---- offline secret generator (WebCrypto randomness, never leaves the app) ----
function secureRandomInt(max) {
  const c = (typeof window !== 'undefined' && window.crypto) || (typeof crypto !== 'undefined' ? crypto : null);
  if (!c || typeof c.getRandomValues !== 'function' || !(max > 0)) return null;
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  for (let tries = 0; tries < 64; tries++) {
    c.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % max;
  }
  return null;
}
function secretGenOptions() {
  const upper = $('secretGenUpper'); const digits = $('secretGenDigits'); const symbols = $('secretGenSymbols');
  return { upper: !!(upper && upper.checked), digits: !!(digits && digits.checked), symbols: !!(symbols && symbols.checked) };
}
function secretGenCharsets() {
  const opts = secretGenOptions();
  const sets = ['abcdefghijklmnopqrstuvwxyz'];
  if (opts.upper) sets.push('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
  if (opts.digits) sets.push('0123456789');
  if (opts.symbols) sets.push('!@#$%^&*()-_=+[]{};:,.?/');
  return sets;
}
function secretGenLength() {
  const inp = $('secretGenLen');
  const raw = parseInt(inp && inp.value, 10);
  return Number.isFinite(raw) ? Math.max(8, Math.min(64, raw)) : 20;
}
function renderSecretGenEstimate() {
  const len = secretGenLength();
  const lenVal = $('secretGenLenVal'); if (lenVal) lenVal.textContent = String(len);
  const alphabet = secretGenCharsets().join('').length;
  const bits = alphabet > 1 ? Math.round(len * Math.log2(alphabet)) : 0;
  const ent = $('secretGenEntropy'); if (ent) ent.textContent = `${len} characters, ${bits >= 100 ? 'very strong' : bits >= 70 ? 'strong' : 'fair'}`;
}
function generateSecret() {
  const sets = secretGenCharsets();
  const len = secretGenLength();
  const alphabet = sets.join('');
  if (!alphabet.length) { toast('pick at least one character set'); return; }
  const chars = [];
  for (const set of sets) {
    const idx = secureRandomInt(set.length);
    if (idx == null) { toast('secure randomness is unavailable on this device'); return; }
    chars.push(set[idx]);
  }
  while (chars.length < len) {
    const idx = secureRandomInt(alphabet.length);
    if (idx == null) { toast('secure randomness is unavailable on this device'); return; }
    chars.push(alphabet[idx]);
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    if (j == null) { toast('secure randomness is unavailable on this device'); return; }
    const tmp = chars[i]; chars[i] = chars[j]; chars[j] = tmp;
  }
  $('secretsSecret').value = chars.slice(0, len).join('');
  secretDirty = true;
  setSecretMasked(false);
}
// Problems worth fixing, worked out on this device from the unlocked values.
function secretIssues() {
  const uses = new Map();
  for (const val of state.secretsCache.values()) {
    if (val.category === 'login' && val.secret) uses.set(val.secret, (uses.get(val.secret) || 0) + 1);
  }
  return (val) => {
    if (val.category !== 'login' || !val.secret) return [];
    const issues = [];
    if (uses.get(val.secret) > 1) issues.push('Reused');
    if (vaultPassScore(val.secret) < 3) issues.push('Weak');
    return issues;
  };
}

async function renderSecrets() {
  const session = state.sessionId;
  if (!state.unlocked) return;
  await ensureSecretsCache();
  if (!sessionActive(session)) return;
  const issuesOf = secretIssues();
  const all = secretRecords().map((rec) => ({ rec, val: state.secretsCache.get(rec.id) }))
    .map((row) => (row.val ? row : { ...row, val: { category: 'note', label: "Can't be read", username: 'Damaged record', secret: '', url: '', notes: '' } }));
  for (const row of all) row.issues = issuesOf(row.val);

  // Only offer filters that lead somewhere.
  const counts = { all: all.length, issues: all.filter((row) => row.issues.length).length };
  for (const { val } of all) counts[val.category] = (counts[val.category] || 0) + 1;
  if (!counts[state.secretsFilter]) state.secretsFilter = 'all';
  const filter = state.secretsFilter;
  const names = { all: 'All', issues: 'Needs attention', ...Object.fromEntries(Object.entries(SECRET_KINDS).map(([id, kind]) => [id, kind.many])) };
  $('secretsFilterTabs').replaceChildren(...['all', 'issues', ...SECRET_CATEGORIES].filter((id) => counts[id]).map((id) => {
    const chip = make('button', 'sv-filter', names[id]);
    chip.dataset.cat = id;
    chip.setAttribute('aria-pressed', String(id === filter));
    chip.append(make('span', '', String(counts[id])));
    return chip;
  }));

  const query = state.secretsQuery || '';
  const rows = all.filter(({ val, issues }) =>
    (filter === 'all' || (filter === 'issues' ? issues.length : val.category === filter)) &&
    (!query || [val.label, val.username, val.url, val.notes, SECRET_KINDS[val.category].name].join(' ').toLowerCase().includes(query)));
  rows.sort((a, b) => a.val.label.localeCompare(b.val.label, undefined, { sensitivity: 'base', numeric: true }));

  if (!all.some(({ rec }) => rec.id === secretSelected)) secretSelected = null;
  if (!secretSelected && rows.length && window.matchMedia?.('(min-width: 860px)').matches) secretSelected = rows[0].rec.id;
  const list = $('secretsList');
  if (!rows.length) list.replaceChildren(make('p', 'jr-empty', all.length ? 'Nothing matches.' : 'Passwords, keys, cards and notes live here. Choose New to add the first one.'));
  else {
    list.replaceChildren(...rows.map(({ rec, val, issues }) => {
      const row = make('button', 'sv-row');
      row.dataset.id = rec.id;
      row.setAttribute('aria-pressed', String(rec.id === secretSelected));
      const text = make('span', 'sv-row-text');
      text.append(make('b', '', val.label || 'Untitled'), make('span', '', val.username || SECRET_KINDS[val.category].name));
      row.append(make('span', 'sv-mark', (val.label.trim()[0] || '?').toUpperCase()), text);
      if (issues.length) row.append(make('span', 'sv-issue', issues[0]));
      return row;
    }));
  }
  if (!secretEditing) showSecretEditor(false);
  renderSecretDetail();
}

function stopOtp() { clearInterval(otpTimer); otpTimer = 0; }
function hideSecretValue() {
  clearTimeout(secretRevealTimer);
  if (!secretRevealed) return;
  secretRevealed = false;
  renderSecretDetail();
}

function renderSecretDetail() {
  stopOtp();
  const panel = $('secretsDetail');
  const id = secretSelected;
  const val = id && state.secretsCache.get(id);
  if (!val && id) { // damaged: say so, and leave deleting it to the owner
    const gone = make('button', 'sv-btn', 'Delete this record');
    let sure = false;
    gone.addEventListener('click', () => { if (sure) deleteSecret(id); else { sure = true; gone.textContent = 'Delete for good?'; } });
    panel.replaceChildren(make('h2', 'jr-title', "Can't be read"), make('p', 'jr-meta', 'This record is damaged. A backup of your vault may still have it, so check there before deleting.'), gone);
    return;
  }
  if (!val) { panel.replaceChildren(); return; }
  const kind = SECRET_KINDS[val.category];
  const button = (text, action, className = 'sv-btn') => {
    const el = make('button', className, text);
    el.addEventListener('click', action);
    return el;
  };
  const field = (name, value, ...actions) => {
    const row = make('div', 'sv-field');
    const box = make('div', 'sv-value');
    box.append(value);
    const tools = make('div', 'sv-tools');
    tools.append(...actions);
    row.append(make('span', 'sv-name', name), box, tools);
    return row;
  };

  const head = make('header', 'sv-head');
  const title = make('div', '');
  title.append(make('h2', 'jr-title', val.label || 'Untitled'), make('p', 'jr-meta', `${kind.name}, last edited ${new Date(val.updatedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}`));
  head.append(button('Back', () => { secretSelected = null; $('secretsPane').classList.remove('has-detail'); renderSecretDetail(); }, 'sv-btn sv-back'), title);

  const body = make('div', 'sv-fields');
  if (val.username) body.append(field(kind.username || 'Username', val.username, button('Copy', () => copyWithClear(val.username, (kind.username || 'username').toLowerCase()))));
  if (val.secret) {
    const text = make('span', secretRevealed ? 'sv-secret' : 'sv-secret sv-dots', secretRevealed ? val.secret : '••••••••••••');
    const show = button(secretRevealed ? 'Hide' : 'Show', () => {
      if (secretRevealed) { hideSecretValue(); return; }
      secretRevealed = true;
      clearTimeout(secretRevealTimer);
      secretRevealTimer = setTimeout(hideSecretValue, 30000); // do not leave it on screen
      renderSecretDetail();
      panel.querySelector('.sv-show')?.focus();
    }, 'sv-btn sv-show');
    body.append(field(kind.secret || 'Secret', text, show, button('Copy', () => copyWithClear(val.secret, (kind.secret || 'secret').toLowerCase()), 'sv-btn sv-main')));
  }
  const otp = parseOtp(val.otp);
  if (otp) {
    const code = make('span', 'sv-code', '');
    const left = make('progress', 'sv-left');
    left.max = otp.period;
    left.setAttribute('aria-hidden', 'true');
    const holder = document.createDocumentFragment();
    holder.append(code, left);
    let current = '';
    const session = state.sessionId;
    const refresh = async () => {
      const digits = await otpCode(otp);
      if (!sessionActive(session) || secretSelected !== id || !otpTimer) return;
      current = digits;
      code.textContent = digits.slice(0, digits.length >> 1) + ' ' + digits.slice(digits.length >> 1);
      left.value = otp.period - (Date.now() / 1000) % otp.period;
    };
    otpTimer = setInterval(refresh, 1000);
    refresh();
    body.append(field('2FA code', holder, button('Copy', () => copyWithClear(current, 'code'))));
  }
  if (val.url) {
    const web = /^https?:\/\//i.test(val.url);
    const link = make(web ? 'a' : 'span', 'sv-link', val.url.replace(/^https?:\/\//i, '').replace(/\/$/, ''));
    if (web) { link.href = val.url; link.target = '_blank'; link.rel = 'noopener'; }
    body.append(field(kind.url || 'Website', link, button('Copy', () => copyWithClear(val.url, 'link'))));
  }
  if (val.notes) body.append(field(val.category === 'note' ? 'Note' : 'Notes', make('p', 'sv-notes', val.notes), button('Copy', () => copyWithClear(val.notes, 'note'))));

  const parts = [head];
  const issues = secretIssues()(val);
  if (issues.length) {
    const others = [...state.secretsCache.entries()].filter(([other, v]) => other !== id && v.category === 'login' && v.secret === val.secret).map(([, v]) => v.label);
    const advice = [];
    if (others.length) advice.push(`${others.slice(0, 3).join(', ')}${others.length > 3 ? ` and ${others.length - 3} more` : ''} ${others.length === 1 ? 'uses' : 'use'} this same password. If one site leaks it, the others open too.`);
    if (issues.includes('Weak')) advice.push('This password is short or simple enough to guess. Edit it and generate a longer one.');
    const note = make('div', 'sv-advice');
    note.append(...advice.map((text) => make('p', '', text)));
    parts.push(note);
  }
  const remove = make('button', 'sv-btn', 'Delete');
  let armed = 0;
  remove.addEventListener('click', () => {
    if (armed) { clearTimeout(armed); deleteSecret(id); return; }
    remove.textContent = 'Delete for good?';
    armed = setTimeout(() => { armed = 0; remove.textContent = 'Delete'; }, 3500);
  });
  const foot = make('footer', 'sv-foot');
  foot.append(button('Edit', () => openSecretEditor(id)), remove);
  panel.replaceChildren(...parts, body, foot);
}

// ---- life data (DOB + expectancy) — encrypted record, never localStorage ----
// manifest.prefs rides PLAINTEXT in the file header (see container.mjs + vault-crypto.mjs:144),
// so DOB must NOT go there. It lives in one encrypted record kind='life',
// decrypted to state.lifeCache, wiped on lock like journal/secrets.
const LIFE_MIME = 'application/x-vault-life';
const LIFE_NAME = '__life__';
function lifeRecord() {
  return state.items.find((r) => r.kind === 'life');
}
async function getLifeData() {
  const session = state.sessionId;
  if (!sessionActive(session)) return null;
  if (state.lifeCache) return state.lifeCache;
  const rec = lifeRecord();
  if (!rec) return null;
  try {
    const itemKey = await unwrapItemKey(state.dek, rec);
    const plain = await decryptRecord(itemKey, rec, () => sessionActive(session));
    try {
      const obj = JSON.parse(new TextDecoder().decode(plain));
      const dob = String(obj.dob || '');
      let exp = parseInt(obj.expectancy, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) return null;
      if (!Number.isFinite(exp)) exp = 90;
      exp = Math.max(1, Math.min(130, exp));
      if (!sessionActive(session)) return null;
      state.lifeCache = { dob, expectancy: exp };
      return state.lifeCache;
    } finally { vaultWipeRaw(plain); }
  } catch { return null; }
}
async function saveLifeData(dob, expectancy) {
  const session = state.sessionId;
  if (!state.unlocked || !state.dek) return false;
  const exp = Math.max(1, Math.min(130, parseInt(expectancy, 10) || 90));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) { toast('pick a valid date of birth'); return false; }
  const payload = JSON.stringify({ dob, expectancy: exp });
  const bytes = new TextEncoder().encode(payload);
  if (state.lifeCache && state.lifeCache.dob === dob && state.lifeCache.expectancy === exp) return true;
  const rec = await encryptFile('life', LIFE_MIME, LIFE_NAME, bytes);
  if (!sessionActive(session) || !state.dek) return false;
  state.items = state.items.filter((r) => r.kind !== 'life');
  rec.kind = 'life';
  state.items.push(rec);
  state.lifeCache = { dob, expectancy: exp };
  await saveVault();
  return true;
}
async function clearLifeData() {
  state.items = state.items.filter((r) => r.kind !== 'life');
  state.lifeCache = null;
  await saveVault();
}
// One-time migration: if an old localStorage DOB exists, fold it into the vault once then delete it.
async function adoptLifeFromLocalStorage() {
  const session = state.sessionId;
  if (!state.manifest || lifeRecord()) return false;
  let dob = null;
  let exp = 90;
  try {
    dob = localStorage.getItem('lifeWeeksDOB');
    const e = localStorage.getItem('lifeWeeksExpectancy');
    if (e) { const n = parseInt(e, 10); if (Number.isFinite(n)) exp = Math.max(1, Math.min(130, n)); }
  } catch { return false; }
  if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return false;
  try {
    const payload = JSON.stringify({ dob, expectancy: exp });
    const bytes = new TextEncoder().encode(payload);
    const rec = await encryptFile('life', LIFE_MIME, LIFE_NAME, bytes);
    if (session !== state.sessionId) return false;
    rec.kind = 'life';
    state.items.push(rec);
    state.lifeCache = { dob, expectancy: exp };
    try { localStorage.removeItem('lifeWeeksDOB'); localStorage.removeItem('lifeWeeksExpectancy'); } catch {}
    return true;
  } catch { return false; }
}
// Year progress — pure Date math, no storage, no PII.
function yearProgress(year) {
  const now = new Date();
  const start = new Date(year, 0, 1);
  const totalDays = Math.round((new Date(year, 11, 31) - new Date(year, 0, 1)) / 86400000) + 1;
  if (year < now.getFullYear()) return { pct: 100, passed: totalDays, remaining: 0, total: totalDays };
  if (year > now.getFullYear()) return { pct: 0, passed: 0, remaining: totalDays, total: totalDays };
  const passedFloat = Math.max(0, Math.min(totalDays, (now - start) / 86400000));
  const passed = Math.floor(passedFloat) + 1;
  const pct = Math.max(0, Math.min(100, Math.round((passedFloat / totalDays) * 100)));
  return { pct, passed: Math.min(totalDays, passed), remaining: Math.max(0, totalDays - passed), total: totalDays };
}
function lifeStats(dobStr, expectancy) {
  const birth = new Date(dobStr + 'T00:00:00');
  const now = new Date();
  if (isNaN(birth)) return null;
  const weekMs = 604800000;
  const weeksLived = Math.max(0, Math.floor((now - birth) / weekMs));
  const totalWeeks = Math.max(1, Math.floor(expectancy * 52));
  const weeksRemaining = Math.max(0, totalWeeks - weeksLived);
  const yearMs = 31557600000;
  const exactAge = Math.max(0, (now - birth) / yearMs);
  const percent = Math.min(100, Math.max(0, Math.round((weeksLived / totalWeeks) * 100)));
  const next = new Date(now.getFullYear(), birth.getMonth(), birth.getDate());
  if (next < now) next.setFullYear(now.getFullYear() + 1);
  const daysToNext = Math.ceil((next - now) / 86400000);
  let ageYears = now.getFullYear() - birth.getFullYear();
  if (now.getMonth() < birth.getMonth() || (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate())) ageYears--;
  return { weeksLived, totalWeeks, weeksRemaining, exactAge, percent, daysToNext, ageYears: Math.max(0, ageYears), weekendsLeft: weeksRemaining };
}

// ---- full-screen gallery (style-agnostic) ----
// Two controller styles share one item contract: phantom (the WebGL photo
// dome) and grid (plain scrolling DOM). Both take the same array of
// decrypted items and report clicks back through onItemClick.
// The gallery style is stored INSIDE the vault file (manifest.prefs.galleryStyle)
// so it travels with the vault — open the same .cvault on another PC and it
// comes back. localStorage is only a pre-unlock fallback / one-time migration:
// before a vault is loaded there's no manifest to read, and on first unlock the
// stored pick (if any) is folded into the file.
function galleryStyleChoice() {
  const saved = state.manifest?.prefs?.galleryStyle || localStorage.getItem(LS_GALLERY);
  return saved === 'grid' || saved === 'drift' ? 'grid' : 'phantom'; // retired styles open as the nearest current one
}

// Fold the legacy machine-local pick into the vault file on first unlock so it
// becomes part of the manifest from then on. Returns true if it changed.
function adoptGalleryStyleIntoFile() {
  if (!state.manifest) return false;
  if (state.manifest.prefs?.galleryStyle) return false;
  if (!state.manifest.prefs) state.manifest.prefs = {};
  state.manifest.prefs.galleryStyle = galleryStyleChoice();
  return true;
}

// Photo size on the phantom wall — rides in the vault file like the style itself.
function galleryScale() {
  const scale = parseFloat(state.manifest?.prefs?.pgScale);
  return Number.isFinite(scale) ? Math.max(0.6, Math.min(1.8, scale)) : 1;
}

function renderGalleryPills() {
  const choice = galleryStyleChoice();
  document.querySelectorAll('#galleryStylePills .vault-pill').forEach((p) => {
    const on = p.dataset.gallery === choice;
    p.classList.toggle('on', on);
    p.setAttribute('aria-pressed', String(on));
  });
  setHidden('pgGridSettings', choice !== 'phantom');
  const percent = Math.round(galleryScale() * 100);
  $('pgScaleInput').value = String(percent);
  $('pgScaleVal').textContent = percent + '%';
}

// Build the style-specific controller into the #phantomGallery host.
function makeGalleryController(kind) {
  const host = $('phantomGallery');
  const ground = document.body.classList.contains('theme-mono') ? '#0c0c0c' : '#171014';
  const phantom = kind === 'phantom' && createPhantomGallery(host, {
    ground,
    tileScale: galleryScale(),
    reduced: () => reducedMotion() || viewerOpen(), // rest while a file covers the wall
    onItemClick: (item) => openItem(item.id),
  });
  // Without WebGL2 the plain grid still works.
  return phantom || createPhotoGrid(host, { onItemClick: (id) => openItem(id) });
}

// Destroy any active gallery controller so the host is clean for a rebuild.
function destroyGallery() {
  if (state.galleryStyle) { state.galleryStyle.destroy(); state.galleryStyle = null; }
  state.galleryKind = null;
  state.galleryItems = [];
}

// (Re)build the active controller if it doesn't match the chosen style.
function ensureGalleryController() {
  const kind = galleryStyleChoice();
  if (state.galleryStyle && state.galleryKind === kind) return state.galleryStyle;
  destroyGallery();
  state.galleryStyle = makeGalleryController(kind);
  state.galleryKind = kind;
  return state.galleryStyle;
}

// Collect the decrypted items both gallery styles render. Names/short names come
// from the name cache; thumbnails from the thumb cache (drawn into the grid).
async function buildGalleryItems() {
  await ensureNames();
  return visibleFiles().map((rec) => {
    const full = state.nameCache.get(rec.id) || '';
    return {
      id: rec.id,
      thumbUrl: state.thumbCache.get(rec.id) || (rec.kind === 'video' && !canAutoThumbnail(rec) ? VIDEO_PLACEHOLDER_URL : ''),
      name: full,
      title: shortName(full),
      kind: rec.kind,
      meta: rec.kind === 'photo' ? String(new Date(rec.createdAt).getFullYear()) : fmtSize(rec.size),
    };
  });
}

let galleryHydrateSeq = 0; // stale-run guard — a reopened gallery drops the old queue
const GALLERY_POOL = 5;      // parallel decrypt+thumb jobs (was: serial, one at a time)
const GALLERY_THUMB_MAX = 320; // gallery tiles are small; the grid keeps 480
const VIDEO_BUDGET_MS = 6000;  // per-video cap on the first pass; slow videos retry on idle
// A preview must not decrypt hundreds of MB just because a tile is visible.
// Full playback is still available immediately when the user opens the tile.
const AUTO_VIDEO_THUMB_BYTES = 32 * 1024 ** 2;
const VIDEO_PLACEHOLDER_URL = new URL('./video-placeholder.svg', import.meta.url).href;
function canAutoThumbnail(rec) {
  return rec.kind === 'photo' || (rec.kind === 'video' && (rec.photoLen || rec.size || 0) <= AUTO_VIDEO_THUMB_BYTES);
}

function renderGalleryProgress(done, total, phase) {
  const pill = $('galleryProgress');
  if (!pill) return;
  if (!state.galleryMode || total <= 0 || done >= total) { setHidden('galleryProgress', true); return; }
  setHidden('galleryProgress', false);
  const label = $('galleryProgressLabel');
  if (label) label.textContent = (phase === 'videos' ? 'decrypting videos ' : 'decrypting ') + done + ' of ' + total;
  const fill = $('galleryProgressFill');
  if (fill) fill.style.width = Math.round((done / total) * 100) + '%';
}
function hideGalleryProgress() { setHidden('galleryProgress', true); }

// Populate the active gallery and hydrate any thumbnails that only the grid has
// touched. Mutating each item's thumbUrl in place (the gallery reads the array)
// avoids a rebuild — same approach both controllers support.
async function populateGallery() {
  if (!state.galleryStyle || !state.unlocked || !state.galleryMode) return;
  const seq = ++galleryHydrateSeq;
  const items = await buildGalleryItems();
  if (!state.unlocked || !state.galleryMode || seq !== galleryHydrateSeq) { hideGalleryProgress(); return; }
  state.galleryItems = items;
  state.galleryStyle.setItems(items);
  const byId = new Map(items.map((i) => [i.id, i]));
  const alive = () => state.unlocked && state.galleryMode && seq === galleryHydrateSeq;
  let hydrated = false;
  const publish = (id, url) => {
    state.thumbCache.set(id, url);
    const it = byId.get(id);
    if (it) { it.thumbUrl = url; hydrated = true; }
  };
  async function runPool(recs, worker) {
    let i = 0;
    const runners = Array.from({ length: Math.min(GALLERY_POOL, recs.length) }, async () => {
      while (alive()) {
        const rec = recs[i++];
        if (!rec) return;
        try { await worker(rec); } catch { /* dark tile, same as before */ }
        await new Promise((r) => setTimeout(r, 0)); // yield — the wall keeps animating
      }
    });
    await Promise.all(runners);
  }
  async function videoWithBudget(rec, ms) {
    let timer = 0;
    try {
      const job = videoThumbUrl(rec);
      const cap = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('video budget')), ms); });
      return await Promise.race([job, cap]);
    } finally { clearTimeout(timer); }
  }
  // The gallery shows photos and videos only — journals, secrets, and life
  // records never reach a tile, so they no longer burn decrypt cycles here.
  const missing = state.items.filter((r) => byId.has(r.id) && canAutoThumbnail(r) && !state.thumbCache.has(r.id));
  const photos = missing.filter((r) => r.kind === 'photo');
  const videos = missing.filter((r) => r.kind === 'video');
  const pending = new Set(missing.map((r) => r.id));
  const total = missing.length;
  const bump = (id, phase) => {
    pending.delete(id);
    renderGalleryProgress(total - pending.size, total, phase);
  };
  renderGalleryProgress(0, total, 'photos');
  await runPool(photos, async (rec) => {
    try {
      const url = await thumbUrl(rec, GALLERY_THUMB_MAX);
      if (!alive()) return;
      publish(rec.id, url);
    } finally {
      bump(rec.id, 'photos');
    }
  });
  if (!alive()) { hideGalleryProgress(); return; }
  const slowVideos = [];
  await runPool(videos, async (rec) => {
    try {
      const url = await videoWithBudget(rec, VIDEO_BUDGET_MS);
      if (!alive()) return;
      publish(rec.id, url);
    } catch (err) {
      if (err && err.message === 'video budget') slowVideos.push(rec);
      // damaged videos stay dark, never retried
    } finally {
      bump(rec.id, 'videos');
    }
  });
  // Slow videos get one full-budget retry on idle — a bad video never blocks photos.
  for (const rec of slowVideos) {
    if (!alive()) { hideGalleryProgress(); return; }
    await new Promise((r) => setTimeout(r, 0));
    if (!alive()) { hideGalleryProgress(); return; }
    try {
      const url = await videoThumbUrl(rec);
      if (!alive()) { hideGalleryProgress(); return; }
      publish(rec.id, url);
    } catch { /* stays dark */ }
  }
  // The phantom wall notices each thumbUrl as it lands.
  // The grid builds its images once, so give it the finished previews.
  if (hydrated && alive() && $('phantomGallery').classList.contains('photo-grid')) state.galleryStyle.setItems(items);
}

function toggleGallery() {
  if (!state.galleryMode) {
    state.galleryMode = true;
    if ($('galleryToggleBtn')) {
      $('galleryToggleBtn').classList.add('on');
      $('galleryToggleBtn').setAttribute('aria-pressed', 'true');
    }
    document.body.classList.add('gallery-mode');
    setHidden('grid', true);
    setHidden('phantomGallery', false);
    updateFileResults(visibleFiles().length);
    if ($('galleryExitBtn')) setHidden('galleryExitBtn', false);
    ensureGalleryController();
    populateGallery();
    $('phantomGallery').focus({ preventScroll: true });
  } else {
    state.galleryMode = false;
    galleryHydrateSeq++;
    if ($('galleryToggleBtn')) {
      $('galleryToggleBtn').classList.remove('on');
      $('galleryToggleBtn').setAttribute('aria-pressed', 'false');
    }
    document.body.classList.remove('gallery-mode');
    setHidden('grid', false);
    setHidden('phantomGallery', true);
    updateFileResults(visibleFiles().length);
    if ($('galleryExitBtn')) setHidden('galleryExitBtn', true);
    hideGalleryProgress();
    destroyGallery();
  }
}

// ---- journal ----
// One encrypted record per year. The record's ciphertext is the year blob JSON;
// decrypted once into state.journalCache, wiped on lock. Writing saves itself:
// every save replaces the year record, one at a time and in order.
const JOURNAL_MIME = 'application/x-vault-journal';
const JOURNAL_SAVE_MS = 900;
let journalEditKey = null; // the day open in the editor (a date key)
let journalDraft = null;   // { key, text, mood } typed but not yet saved
let journalTimer = 0;
let journalSaving = 0;
let journalQueue = Promise.resolve();
let journalMood = '';
const journalDamaged = new Set(); // years that could not be read — never overwritten
const JOURNAL_PROMPTS = [
  'What stayed with you from today?',
  'What did you notice that you usually walk past?',
  'What is one thing you want to remember about today?',
  'What felt heavier than it needed to?',
  'Who or what made today easier?',
  'What are you looking forward to tomorrow?',
  'What did you say no to, and how did it feel?',
  'What small thing went right?',
  'What would you tell yourself a year from now about today?',
  'What do you want to let go of before sleep?',
  'What are you quietly proud of?',
  'What does your body need tonight?',
];
let journalPromptIndex = 0;
function renderJournalPrompt(step = 0) {
  const el = $('journalPrompt');
  if (!el) return;
  journalPromptIndex = (journalPromptIndex + step + JOURNAL_PROMPTS.length) % JOURNAL_PROMPTS.length;
  el.textContent = JOURNAL_PROMPTS[journalPromptIndex];
}

function journalRecordForYear(year) {
  return state.items.find((r) => r.kind === 'journal' && r.year === year);
}

async function journalForYear(year) {
  const session = state.sessionId;
  if (!sessionActive(session)) return emptyYear(year);
  if (state.journalCache.has(year)) return state.journalCache.get(year);
  const rec = journalRecordForYear(year);
  if (!rec) {
    const empty = emptyYear(year);
    state.journalCache.set(year, empty);
    return empty;
  }
  try {
    const itemKey = await unwrapItemKey(state.dek, rec);
    const plain = await decryptRecord(itemKey, rec, () => sessionActive(session));
    try {
      const blob = parseYearJSON(new TextDecoder().decode(plain));
      if (!sessionActive(session)) return emptyYear(year);
      // Two readers can race here; both must end up editing the same object.
      if (!state.journalCache.has(year)) state.journalCache.set(year, blob);
      journalDamaged.delete(year);
      return state.journalCache.get(year);
    } finally {
      vaultWipeRaw(plain);
    }
  } catch (e) {
    // Show nothing, but remember why: saving over this year would destroy it.
    if (sessionActive(session)) journalDamaged.add(year);
    return emptyYear(year);
  }
}

function saveJournalEntry(year, key, text, mood) {
  journalSaving++;
  const run = journalQueue.then(() => writeJournalEntry(year, key, text, mood)).finally(() => { journalSaving--; });
  journalQueue = run.catch(() => {});
  return run;
}
async function writeJournalEntry(year, key, text, mood) {
  const session = state.sessionId;
  if (!state.unlocked || !state.dek) return;
  const blob = await journalForYear(year);
  if (!sessionActive(session)) return;
  if (journalDamaged.has(year)) throw new Error('journal year unreadable');
  const before = blob.days[key];
  const words = (text || '').trim();
  if (!words && !mood) {
    if (!before) return;
    delete blob.days[key];
  } else {
    blob.days[key] = { ...before, text: words, mood: mood || '', updatedAt: Date.now() };
  }
  // Encrypt first, swap after: a crash between the two can only leave the old
  // record in place, never a hole.
  const bytes = new TextEncoder().encode(serializeYear(blob));
  const rec = await encryptFile('journal', JOURNAL_MIME, String(year), bytes);
  if (!sessionActive(session) || !state.dek) return;
  state.items = state.items.filter((r) => !(r.kind === 'journal' && r.year === year));
  rec.year = year;
  state.items.push(rec);
  await saveVault();
}

function setJournalStatus(text) {
  const btn = $('journalSaveBtn');
  if (btn) btn.textContent = text;
}
function noteJournalEdit() {
  if ($('journalEntry').readOnly) return; // an unreadable year is never written
  journalDraft = { key: journalEditKey || todayKey(), text: $('journalEntry').value, mood: journalMood };
  setJournalStatus('Save now');
  renderJournalWords();
  clearTimeout(journalTimer);
  journalTimer = setTimeout(flushJournal, JOURNAL_SAVE_MS);
}
// Save whatever has been typed. Resolves to false only if it could not be saved.
async function flushJournal() {
  clearTimeout(journalTimer);
  const draft = journalDraft;
  if (!draft) { await journalQueue; return true; }
  const session = state.sessionId;
  journalDraft = null;
  setJournalStatus('Saving…');
  try {
    await saveJournalEntry(yearKey(draft.key), draft.key, draft.text, draft.mood);
    if (!sessionActive(session)) return true;
    if (!journalDraft) setJournalStatus('Saved');
    if (state.journalTab) renderJournalSide();
    return true;
  } catch (err) {
    if (!sessionActive(session)) return false;
    if (!journalDraft) journalDraft = draft; // keep it for the next attempt
    setJournalStatus('Not saved. Try again');
    if (journalDamaged.has(yearKey(draft.key))) toast(`${yearKey(draft.key)} can't be read right now, so it was left untouched. Copy your text, then reopen the vault.`);
    return false;
  }
}
// Locking wipes the page, so give typed words a moment to reach the disk first.
async function lockSafely() {
  if (journalDraft || journalSaving) await Promise.race([flushJournal(), sleep(2500)]);
  lock();
}

function prettyDay(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
}

async function saveCurrentJournalEntry() {
  noteJournalEdit();
  return flushJournal();
}

// Export the visible year as a markdown document — the "your words are never
// locked in" guarantee. Same save-dialog + write path as item export.
async function handleJournalExport() {
  if (!state.unlocked || state.journalYear == null) return;
  const api = window.vaultAPI;
  if (!api || typeof api.saveFileAs !== 'function' || typeof api.writeFile !== 'function') {
    toast('export is only available in the desktop app');
    return;
  }
  const btn = $('journalExportBtn');
  const year = state.journalYear;
  setBusy(btn, true);
  try {
    await flushJournal();
    const blob = await journalForYear(year);
    if (journalDamaged.has(year)) throw new Error('unreadable');
    const md = exportYearMarkdown(blob, prettyDay);
    const dst = await api.saveFileAs(`${year}.md`);
    if (!dst) return;
    await api.writeFile(dst, new TextEncoder().encode(md));
    toast(`exported ${year}.md`);
  } catch (err) {
    toast("couldn't export the journal");
  } finally {
    setBusy(btn, false);
  }
}

// Moods keep their original stored keys; the page shows plain words for them.
// Older vaults saved emoji instead, which map to the same keys.
const MOOD_WORDS = { sunny: 'happy', quiet: 'calm', growing: 'hopeful', blooming: 'proud', loving: 'loved', rainy: 'low' };
const LEGACY_MOOD = { '🌱': 'growing', '🌸': 'blooming', '☀️': 'sunny', '🌧️': 'rainy', '🍂': 'quiet', '❤️': 'loving' };
function moodKey(mood) {
  return MOOD_WORDS[mood] ? mood : (LEGACY_MOOD[mood] || '');
}
function setMoodSelection(mood) {
  journalMood = moodKey(mood);
  document.querySelectorAll('#journalMoodRow .jr-mood').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mood === journalMood)));
}

// Small DOM builder for the journal and secrets lists: text only, never markup.
function make(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text != null) el.textContent = text;
  if (tag === 'button') el.type = 'button';
  return el;
}

function journalYears() {
  const years = new Set([yearOf(new Date()), ...state.items.filter((r) => r.kind === 'journal' && r.year).map((r) => r.year)]);
  return [...years].sort((a, b) => b - a);
}
async function allJournals() {
  return (await Promise.all(journalYears().map(journalForYear)));
}

function renderJournalWords() {
  const words = entryWordCount($('journalEntry').value);
  $('journalWords').textContent = words ? `${words} word${words === 1 ? '' : 's'}` : '';
  setHidden('journalPromptRow', words > 0);
}

async function openJournalDay(key, focus = false) {
  const session = state.sessionId;
  const leaving = journalEditKey;
  if (journalDraft && leaving !== key && !(await flushJournal())) return; // never drop unsaved words
  if (!sessionActive(session)) return;
  journalEditKey = key;
  const year = yearKey(key);
  const blob = await journalForYear(year);
  if (!sessionActive(session) || journalEditKey !== key || journalDraft) return;
  const entry = blob.days[key] || {};
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  $('journalDayLabel').textContent = date.toLocaleDateString(undefined, { day: 'numeric', month: 'long', ...(y === yearOf(new Date()) ? {} : { year: 'numeric' }) });
  $('journalDayMeta').textContent = date.toLocaleDateString(undefined, { weekday: 'long' }) + (key === todayKey() ? ', today' : '');
  const damaged = journalDamaged.has(year);
  $('journalEntry').value = entry.text || '';
  $('journalEntry').readOnly = damaged;
  $('journalEntry').placeholder = damaged ? `${year} can't be read right now. Nothing here will be changed.` : 'Write…';
  setMoodSelection(entry.mood || '');
  setJournalStatus(entry.text || entry.mood ? 'Saved' : 'Saves as you write');
  renderJournalWords();
  $('journalNext').disabled = key >= todayKey();
  $('journalToday').disabled = key === todayKey();
  if (state.journalYear !== year) { state.journalYear = year; await renderJournalSide(); } else markJournalDay();
  if (focus) $('journalEntry').focus({ preventScroll: true });
  renderJournalExtras(key);
}
function stepJournalDay(delta) {
  const [y, m, d] = (journalEditKey || todayKey()).split('-').map(Number);
  const next = dateKey(new Date(y, m - 1, d + delta));
  if (next <= todayKey()) openJournalDay(next);
}
function changeJournalYear(delta) {
  const now = yearOf(new Date());
  const year = Math.min(now, (state.journalYear || now) + delta);
  if (year === state.journalYear) return;
  journalForYear(year).then((blob) => {
    const keys = sortedDayKeys(blob);
    openJournalDay(year === now ? todayKey() : keys[keys.length - 1] || `${year}-12-31`);
  });
}

function markJournalDay() {
  document.querySelectorAll('#journalPane [data-day]').forEach((el) => {
    const on = el.dataset.day === journalEditKey;
    if (on) el.setAttribute('aria-current', 'date'); else el.removeAttribute('aria-current');
    if (el.classList.contains('jr-cell')) el.tabIndex = on ? 0 : -1;
  });
}

// The year at a glance: one row per month, one cell per day, darker for longer
// entries. Cells outside a search fade back.
function renderYearMap(blob, matches) {
  const map = $('journalCalendar');
  const year = state.journalYear;
  const today = todayKey();
  const found = matches && new Set(matches);
  const rows = document.createDocumentFragment();
  for (let month = 0; month < 12; month++) {
    const row = make('div', 'jr-month');
    row.append(make('span', 'jr-month-name', new Date(year, month, 1).toLocaleDateString(undefined, { month: 'short' }).slice(0, 3)));
    const days = new Date(year, month + 1, 0).getDate();
    for (let day = 1; day <= days; day++) {
      const key = dateKey(new Date(year, month, day));
      const entry = blob.days[key];
      const cell = make('button', 'jr-cell');
      cell.dataset.day = key;
      cell.dataset.level = String(entry ? Math.max(1, growthStage(entryWordCount(entry.text))) : 0);
      if (key === today) cell.classList.add('today');
      if (found && !found.has(key)) cell.classList.add('faded');
      cell.disabled = key > today && !entry;
      cell.title = `${day} ${new Date(year, month, 1).toLocaleDateString(undefined, { month: 'long' })}${entry ? `, ${entryWordCount(entry.text)} words` : ''}`;
      cell.setAttribute('aria-label', cell.title);
      row.append(cell);
    }
    rows.append(row);
  }
  map.replaceChildren(rows);
}

const JOURNAL_LIST_MAX = 200;
function renderEntryList(found, query) {
  const list = $('journalEntryList');
  $('journalEntryCount').textContent = found.length ? String(found.length) : '';
  if (!found.length) {
    list.replaceChildren(make('p', 'jr-empty', query ? 'Nothing matches that search.' : 'Nothing written this year yet.'));
    return;
  }
  const out = document.createDocumentFragment();
  let group = '';
  for (const { key, entry } of found.slice(0, JOURNAL_LIST_MAX)) {
    const [y, m, d] = key.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    const heading = date.toLocaleDateString(undefined, query ? { month: 'long', year: 'numeric' } : { month: 'long' });
    if (heading !== group) { group = heading; out.append(make('h4', 'jr-group', heading)); }
    const row = make('button', 'jr-row');
    row.dataset.day = key;
    const when = make('span', 'jr-row-day');
    when.append(make('b', '', String(d)), date.toLocaleDateString(undefined, { weekday: 'short' }));
    row.append(when, make('span', 'jr-row-text', (entry.text || '').trim().replace(/\s+/g, ' ') || MOOD_WORDS[moodKey(entry.mood)] || ''));
    out.append(row);
  }
  if (found.length > JOURNAL_LIST_MAX) out.append(make('p', 'jr-empty', `Showing the newest ${JOURNAL_LIST_MAX} of ${found.length}. Search to narrow it down.`));
  list.replaceChildren(out);
}

let journalSideSeq = 0;
async function renderJournalSide() {
  const session = state.sessionId;
  const seq = ++journalSideSeq;
  const year = state.journalYear || yearOf(new Date());
  const query = $('journalSearchInput').value.trim();
  const blobs = await allJournals();
  if (!sessionActive(session) || seq !== journalSideSeq) return;
  const blob = blobs.find((b) => b.year === year) || await journalForYear(year);
  if (!sessionActive(session) || seq !== journalSideSeq) return;
  const scope = query ? blobs : [blob];
  const found = scope.flatMap((b) => searchYear(b, query).map((key) => ({ key, entry: b.days[key] }))).sort((a, b) => (a.key < b.key ? 1 : -1));
  $('journalYearBtn').textContent = String(year);
  $('journalYearNext').disabled = year >= yearOf(new Date());
  $('journalListTitle').textContent = query ? 'Matches from all years' : 'Entries';
  const streak = calcStreak(blobs.flatMap(sortedDayKeys));
  const count = Object.keys(blob.days).length;
  $('journalStreak').textContent = [count ? `${count} day${count === 1 ? '' : 's'} written` : '', streak > 1 && year === yearOf(new Date()) ? `${streak} in a row` : ''].filter(Boolean).join(', ');
  renderYearMap(blob, query ? found.map((f) => f.key) : null);
  renderEntryList(found, query);
  const tags = journalTags(blobs).slice(0, 8);
  $('journalTags').replaceChildren(...tags.map(([tag]) => {
    const chip = make('button', 'jr-tag', '#' + tag);
    chip.setAttribute('aria-pressed', String(query.toLowerCase() === '#' + tag));
    return chip;
  }));
  setHidden('journalTags', !tags.length);
  renderJournalTasks(blobs);
  markJournalDay();
}

function renderJournalTasks(blobs) {
  const tasks = openTasks(blobs);
  setHidden('journalTasks', !tasks.length);
  const more = tasks.length > 8 ? [make('p', 'jr-empty', `and ${tasks.length - 8} older. Tick some off to see them.`)] : [];
  $('journalTaskList').replaceChildren(...tasks.slice(0, 8).map((task) => {
    const row = make('div', 'jr-task');
    const tick = make('button', 'jr-tick');
    tick.setAttribute('aria-label', `Mark done: ${task.text}`);
    tick.addEventListener('click', () => finishTask(task));
    const text = make('button', 'jr-task-text', task.text);
    text.dataset.day = task.key;
    row.append(tick, text);
    return row;
  }), ...more);
}
async function finishTask(task) {
  const session = state.sessionId;
  if (!(await flushJournal()) || !sessionActive(session)) return;
  const blob = await journalForYear(yearKey(task.key));
  const entry = blob.days[task.key];
  const lines = entry ? entry.text.split('\n') : [];
  if (!sessionActive(session) || lines[task.line] !== task.source) { renderJournalSide(); return; }
  lines[task.line] = task.source.replace('[ ]', '[x]');
  try {
    await saveJournalEntry(yearKey(task.key), task.key, lines.join('\n'), entry.mood);
  } catch { toast("couldn't save that"); }
  if (!sessionActive(session)) return;
  if (journalEditKey === task.key && !journalDraft) openJournalDay(task.key);
  renderJournalSide();
}

// Under the page: the same date in other years, and files added that day.
async function renderJournalExtras(key) {
  const session = state.sessionId;
  const alive = () => sessionActive(session) && journalEditKey === key;
  const blobs = await allJournals();
  if (!alive()) return;
  const year = yearKey(key);
  const past = blobs.filter((b) => b.year !== year && b.days[b.year + key.slice(4)]?.text).slice(0, 3);
  setHidden('journalOnThisDay', !past.length);
  $('journalPastList').replaceChildren(...past.map((b) => {
    const day = b.year + key.slice(4);
    const row = make('button', 'jr-past');
    row.dataset.day = day;
    row.append(make('b', '', String(b.year)), make('span', '', b.days[day].text));
    return row;
  }));
  const files = vaultItems().filter((r) => dateKey(new Date(r.createdAt)) === key);
  setHidden('journalAdded', !files.length);
  $('journalAddedTitle').textContent = files.length === 1 ? 'Added to the vault that day' : `${files.length} files added to the vault that day`;
  await ensureNames();
  if (!alive()) return;
  $('journalAddedList').replaceChildren(...files.slice(0, 8).map((rec) => {
    const tile = make('button', 'jr-file');
    const name = state.nameCache.get(rec.id) || 'file';
    tile.title = name;
    tile.setAttribute('aria-label', `Open ${name}`);
    const paint = (url) => { const img = make('img'); img.alt = ''; img.src = url; tile.replaceChildren(img); };
    const cached = state.thumbCache.get(rec.id);
    if (cached) paint(cached);
    else {
      tile.append(make('span', '', shortName(name)));
      if (canAutoThumbnail(rec)) {
        (rec.kind === 'video' ? videoThumbUrl(rec) : thumbUrl(rec)).then((url) => {
          if (!sessionActive(session)) return;
          state.thumbCache.set(rec.id, url);
          if (alive()) paint(url);
        }).catch(() => {});
      }
    }
    tile.addEventListener('click', () => { clearSearch(); $('fileType').value = ''; openItem(rec.id); });
    return tile;
  }));
}

function toggleYearProgress(force) {
  state.lifeOpen = typeof force === 'boolean' ? force : !state.lifeOpen;
  setHidden('journalYearProgress', !state.lifeOpen);
  setHidden('journalPage', state.lifeOpen);
  $('lifeOpenBtn').setAttribute('aria-expanded', String(state.lifeOpen));
  if (state.lifeOpen) renderYearProgress();
}
async function renderYearProgress() {
  const session = state.sessionId;
  if (!state.unlocked || !state.lifeOpen) return;
  const year = state.journalYear || yearOf(new Date());
  const yp = yearProgress(year);
  const stats = $('yearProgressStats');
  if (stats) stats.textContent = yp.remaining ? `Day ${yp.passed} of ${year}, ${yp.remaining} to go` : `The last day of ${year}`;
  const grid = $('yearWeeksGrid');
  if (grid) {
    grid.textContent = '';
    const weeks = 53;
    const doneWeeks = Math.min(weeks, Math.floor((yp.pct / 100) * weeks));
    const nowWeek = Math.min(weeks - 1, doneWeeks);
    for (let i = 0; i < weeks; i++) {
      const d = document.createElement('span');
      d.className = 'year-week' + (i < doneWeeks ? ' done' : '') + (i === nowWeek && year === yearOf(new Date()) ? ' now' : '');
      grid.appendChild(d);
    }
  }
  const life = await getLifeData();
  if (!sessionActive(session)) return;
  const intro = $('lifeIntro');
  const main = $('lifeMain');
  if (!life) {
    if (intro) setHidden('lifeIntro', false);
    if (main) setHidden('lifeMain', true);
    return;
  }
  if (intro) setHidden('lifeIntro', true);
  if (main) setHidden('lifeMain', false);
  const dobInp = $('lifeDobInput');
  const expInp = $('lifeExpectancyInput');
  if (dobInp && !dobInp.value) dobInp.value = life.dob;
  if (expInp && (!expInp.value || expInp.value === '90')) expInp.value = String(life.expectancy);
  const st = lifeStats(life.dob, life.expectancy);
  if (!st) return;
  const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
  set('lsLived', st.weeksLived.toLocaleString());
  set('lsLeft', st.weeksRemaining.toLocaleString());
  set('lsTotal', st.totalWeeks.toLocaleString());
  set('lsTotalLabel', `if you reach ${life.expectancy}`);
  set('lsAge', String(st.ageYears));
  set('lsPct', st.percent + '%');
  set('lsBday', String(st.daysToNext));
  // one row per year, one cell per week
  const lwGrid = $('lifeWeeksGrid');
  if (lwGrid) {
    const key = life.dob + '|' + life.expectancy;
    if (lwGrid.dataset.key !== key) {
      lwGrid.dataset.key = key;
      lwGrid.textContent = '';
      const frag = document.createDocumentFragment();
      for (let i = 0; i < st.totalWeeks; i++) {
        const lived = i < st.weeksLived;
        const cur = i === Math.max(0, st.weeksLived - 1);
        const b = document.createElement('div');
        b.className = 'lw-box' + (cur ? ' now' : lived ? ' done' : '');
        b.title = lived ? `week ${i + 1} lived` : `week ${i + 1}`;
        frag.appendChild(b);
      }
      lwGrid.appendChild(frag);
    }
  }
}
async function renderJournal() {
  if (!state.unlocked) return;
  await openJournalDay(journalEditKey || todayKey());
  await renderJournalSide();
  if (state.lifeOpen) renderYearProgress();
}

function applyJournalSearch() {
  if (state.unlocked) renderJournalSide();
}

// v-tabs indicator — one shared pill slides behind the active tab (Phase 1 kit).
// Positions from layout (offsetLeft/offsetWidth), so it re-seats after fonts
// settle, on resize, and every tab switch. Skips when hidden (zero width).
function activeTabBtn() {
  if (state.secretsTab) return $('secretsTabBtn');
  if (state.journalTab) return $('journalTabBtn');
  return $('vaultTabBtn');
}
function setTabsSelected() {
  const map = [['vaultTabBtn', !state.journalTab && !state.secretsTab], ['journalTabBtn', state.journalTab], ['secretsTabBtn', state.secretsTab]];
  for (const [id, on] of map) {
    const b = $(id);
    if (b) b.setAttribute('aria-selected', String(!!on));
  }
}
function placeTabsIndicator(animate) {
  const wrap = $('vaultTabs');
  const ind = $('vaultTabsInd');
  if (!wrap || !ind) return;
  const el = activeTabBtn();
  if (!el || !el.offsetWidth) return;
  if (animate === false) ind.style.transitionDuration = '0ms';
  ind.style.width = el.offsetWidth + 'px';
  ind.style.transform = 'translateX(' + (el.offsetLeft - 3) + 'px)';
  if (animate === false) requestAnimationFrame(() => { ind.style.transitionDuration = ''; });
}
function clearJournalSearch(blur) {
  const input = $('journalSearchInput');
  if (input) input.value = '';
  const row = $('journalSearchRow');
  if (row) row.classList.remove('has-query');
  if (blur && input && typeof input.blur === 'function') input.blur();
  applyJournalSearch();
}
function clearSecretsSearch(blur) {
  state.secretsQuery = '';
  const input = $('secretsSearchInput');
  if (input) input.value = '';
  const row = $('secretsSearchRow');
  if (row) row.classList.remove('has-query');
  if (blur && input && typeof input.blur === 'function') input.blur();
  renderSecrets();
}
function showJournalTab() {
  stopOtp();
  if (state.galleryMode) toggleGallery();
  state.journalTab = true;
  state.secretsTab = false;
  setTabsSelected();
  placeTabsIndicator();
  setHidden('vaultPane', true);
  setHidden('journalPane', false);
  setHidden('secretsPane', true);
  // file controls are vault-only; journal has its own toolbar
  if ($('addFilesBtn')) setHidden('addFilesBtn', true);
  if ($('galleryToggleBtn')) setHidden('galleryToggleBtn', true);
  renderJournal();
}

function showVaultTab() {
  stopOtp();
  state.journalTab = false;
  state.secretsTab = false;
  setTabsSelected();
  placeTabsIndicator();
  setHidden('vaultPane', false);
  setHidden('journalPane', true);
  setHidden('secretsPane', true);
  if ($('addFilesBtn')) setHidden('addFilesBtn', false);
  if ($('galleryToggleBtn')) setHidden('galleryToggleBtn', false);
}

function showSecretsTab() {
  if (state.galleryMode) toggleGallery();
  state.secretsTab = true;
  state.journalTab = false;
  setTabsSelected();
  placeTabsIndicator();
  setHidden('vaultPane', true);
  setHidden('journalPane', true);
  setHidden('secretsPane', false);
  if ($('addFilesBtn')) setHidden('addFilesBtn', true);
  if ($('galleryToggleBtn')) setHidden('galleryToggleBtn', true);
  renderSecrets();
}

// ---- grid + lazy thumbs ----
let gridIO = null;
function ensureIO() {
  if (!gridIO) {
    gridIO = new IntersectionObserver((entries) => {
      for (const ent of entries) {
        if (ent.isIntersecting) {
          const cell = ent.target;
          hydrateCell(cell, itemById(cell.dataset.id));
          gridIO.unobserve(cell);
        }
      }
    }, { rootMargin: '150px' });
  }
}

let renderSeq = 0; // stale-render guard — a slow name decrypt must not overwrite a newer filter
function updateFileResults(count) {
  const total = vaultItems().length;
  const filtered = !!(state.searchQuery || $('fileType').value);
  setHidden('gridEmpty', state.galleryMode || filtered || count > 0);
  setHidden('noMatches', state.galleryMode || !filtered || count > 0);
  $('searchCount').textContent = filtered ? `${count} of ${total} files` : `${count} file${count === 1 ? '' : 's'}`;
  setHidden('searchCount', false);
}

async function renderGrid() {
  const session = state.sessionId;
  const seq = ++renderSeq;
  const shown = await filteredItems();
  if (!sessionActive(session)) return;
  // filteredItems has indexed the names for captions and sorting.
  if (seq !== renderSeq || !sessionActive(session)) return;
  $('grid').querySelectorAll('.vault-photo-cell').forEach((c) => c.remove());
  updateFileResults(shown.length);
  for (const rec of shown) {
    const cell = document.createElement('div');
    cell.className = 'vault-photo-cell';
    cell.draggable = !$('fileSort').value;
    cell.tabIndex = 0;
    cell.setAttribute('role', 'button');
    cell.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.stopPropagation();
        cell.click();
      }
    });
    cell.dataset.id = rec.id;
    cell.dataset.kind = rec.kind;
    const icon = rec.kind === 'photo' ? 'image' : rec.kind === 'video' ? 'film' : 'file';
    const cached = state.thumbCache.get(rec.id);
    const media = document.createElement('div');
    media.className = 'cell-media';
    if (cached) {
      setCellMedia(media, cached, rec.kind, true);
    } else {
      media.innerHTML = `<div class="ph">${ic(icon)}</div>`;
      if (canAutoThumbnail(rec)) { cell.classList.add('is-loading'); gridIO.observe(cell); }
      else if (rec.kind === 'video') {
        cell.title = 'open video to play — preview skipped to save memory';
        media.innerHTML += `<div class="play-badge">${ic('play')}</div>`;
      }
    }
    if (state.newIds.has(rec.id)) cell.classList.add('is-new');
    const name = state.nameCache.get(rec.id) || '';
    const caption = document.createElement('div');
    caption.className = 'cell-name';
    caption.textContent = shortName(name); // long titles stay out of the grid
    if (name) caption.title = name; // full name on hover, always
    cell.appendChild(media);
    cell.appendChild(caption);
    cell.addEventListener('click', () => openItem(rec.id));
    $('grid').appendChild(cell);
  }
  state.newIds.clear();
  const grid = $('grid');
  if (shown.length && !grid.classList.contains('settled')) setTimeout(() => grid.classList.add('settled'), 900);
  // keep the gallery in sync: after a reorder, re-populate so the changed
  // order/set shows in full-screen view too.
  if (state.galleryMode && state.galleryStyle) populateGallery();
}

const queueThumbnail = createThumbnailQueue(2);
function thumbUrl(rec, max = 480) {
  const session = state.sessionId;
  return queueThumbnail(() => makePhotoThumb(rec, max), () => sessionActive(session));
}
async function makePhotoThumb(rec, max) {
  const session = state.sessionId;
  const itemKey = await unwrapItemKey(state.dek, rec);
  const plain = await decryptRecord(itemKey, rec, () => sessionActive(session));
  if (!sessionActive(session)) { vaultWipeRaw(plain); throw new Error('session ended'); }
  let blob;
  try {
    blob = new Blob([plain], { type: 'image/jpeg' }); // the Blob copies the bytes
  } finally {
    vaultWipeRaw(plain);
  }
  const bmp = await createImageBitmap(blob);
  if (!sessionActive(session)) { bmp.close(); throw new Error('session ended'); }
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bmp.width * scale));
  canvas.height = Math.max(1, Math.round(bmp.height * scale));
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const thumb = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.8));
  if (!sessionActive(session)) throw new Error('session ended');
  const url = URL.createObjectURL(thumb);
  state.urls.add(url);
  return url;
}

async function hydrateCell(cell, rec) {
  const session = state.sessionId;
  if (!rec || cell.dataset.done) return;
  cell.dataset.done = '1';
  try {
    let url;
    if (rec.kind === 'video') url = await videoThumbUrl(rec);
    else url = await thumbUrl(rec);
    if (!sessionActive(session)) return;
    state.thumbCache.set(rec.id, url); // re-renders reuse this — no re-decrypt
    const media = cell.querySelector('.cell-media');
    if (media) setCellMedia(media, url, rec.kind, false);
  } catch (err) {
    if (!sessionActive(session)) return;
    const media = cell.querySelector('.cell-media');
    if (media) media.innerHTML = '<div class="ph"><span class="bad">can\'t open</span></div>';
  } finally {
    cell.classList.remove('is-loading');
  }
}

function frameToThumb(video) {
  const max = 480;
  const scale = Math.min(1, max / Math.max(video.videoWidth, video.videoHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
  canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
  canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
  return new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.8));
}

function videoThumbUrl(rec) {
  const session = state.sessionId;
  return queueThumbnail(() => makeVideoThumb(rec), () => sessionActive(session));
}
async function makeVideoThumb(rec) {
  const session = state.sessionId;
  const itemKey = await unwrapItemKey(state.dek, rec);
  const plain = await decryptRecord(itemKey, rec, () => sessionActive(session));
  if (!sessionActive(session)) { vaultWipeRaw(plain); throw new Error('session ended'); }
  let blob;
  try {
    blob = new Blob([plain], { type: rec.mime || 'video/mp4' });
  } finally {
    vaultWipeRaw(plain);
  }
  const url = URL.createObjectURL(blob);
  state.urls.add(url);
  const video = document.createElement('video');
  video.preload = 'metadata';
  video.muted = true;
  video.playsInline = true;
  video.src = url;
  try {
    await new Promise((resolve, reject) => {
    const to = setTimeout(() => reject(new Error('video timeout')), 15000);
    video.onloadeddata = () => {
      try { video.currentTime = Math.min(0.5, video.duration || 0.5); } catch (e) { /* seek may be async */ }
    };
    video.onseeked = () => { clearTimeout(to); resolve(); };
    video.onerror = () => { clearTimeout(to); reject(new Error('video error')); };
  });
    if (!sessionActive(session)) throw new Error('session ended');
    const thumbBlob = await frameToThumb(video);
    if (!sessionActive(session)) throw new Error('session ended');
    const thumbUrl = URL.createObjectURL(thumbBlob);
    state.urls.add(thumbUrl);
    return thumbUrl;
  } finally {
    video.onloadeddata = video.onseeked = video.onerror = null;
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
    state.urls.delete(url);
  }
}

// ---- in-app doc preview: PDF via offline pdf.js (canvas), text decoded safely ----
const TEXT_MIMES = new Set([
  'text/plain', 'text/markdown', 'text/csv', 'text/html',
  'application/json', 'application/xml', 'text/xml',
  'application/javascript', 'text/javascript', 'text/css',
]);
function isTextDoc(mime) { return mime && (TEXT_MIMES.has(mime) || mime.startsWith('text/')); }
const MAX_TEXT_PREVIEW = 200 * 1024; // enough to read, small enough to never freeze the UI
function decodeText(bytes) {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

// ---- offline pdf.js (bundled in src/vendor/pdfjs) ----
// Importing pdf.worker.min.mjs sets globalThis.pdfjsWorker, which pdf.js detects
// and uses as its main-thread "fake worker": no Web Worker, no worker-src, no
// eval, so the strict CSP stays intact with zero violations. Parsing runs on the
// main thread, which is fine for the personal documents this vault holds.
const PDF_CMAP_URL = new URL('./vendor/pdfjs/cmaps/', import.meta.url).href;
const PDF_FONT_URL = new URL('./vendor/pdfjs/standard_fonts/', import.meta.url).href;

function ensurePdfjs() {
  if (!pdfjsReady) {
    pdfjsReady = (async () => {
      const [pdfjsLib] = await Promise.all([
        import('./vendor/pdfjs/pdf.min.mjs'),
        import('./vendor/pdfjs/pdf.worker.min.mjs'), // side effect: globalThis.pdfjsWorker
      ]);
      return pdfjsLib;
    })();
  }
  return pdfjsReady;
}

async function openPdf(itemId, bytes) {
  const session = state.sessionId;
  const view = viewerSeq;
  const alive = () => sessionActive(session) && view === viewerSeq && currentItemId === itemId;
  closePdf(); // drop any previous document
  const data = new Uint8Array(bytes).slice(); // pdf.js may detach what it's handed, and the caller wipes its own
  const pdfjsLib = await ensurePdfjs();
  if (!alive()) return;
  const task = pdfjsLib.getDocument({
    data,
    cMapUrl: PDF_CMAP_URL,
    cMapPacked: true,
    standardFontDataUrl: PDF_FONT_URL,
  });
  pdfTask = task;
  const doc = await task.promise;
  if (!alive()) { task.destroy().catch(() => {}); return; }
  setHidden('itemPdf', false); // it needs a size before the pages are laid out
  setViewerTools('pdf');
  if (await pdfView.open(doc, alive)) $('itemPdf').focus({ preventScroll: true });
}

function closePdf() {
  const task = pdfTask;
  pdfTask = null;
  pdfView?.close();
  if (task) { try { task.destroy().catch(() => {}); } catch (e) { /* noop */ } }
  setHidden('itemPdf', true);
}

// ---- item view ----
let viewerSeq = 0;
async function openItem(id, dir) {
  if (!state.unlocked || overlayClosing) return;
  const files = visibleFiles();
  const rec = files.find((r) => r.id === id);
  if (!rec) return;
  const session = state.sessionId;
  const view = ++viewerSeq;
  const alive = () => sessionActive(session) && view === viewerSeq && currentItemId === id;
  currentItemId = id;
  currentItemKind = rec.kind;
  const viewIdx = files.findIndex((r) => r.id === id);
  $('viewerCount').textContent = `${viewIdx + 1} of ${files.length}`;
  $('viewerPrevBtn').disabled = $('viewerNextBtn').disabled = files.length < 2;
  clearStage();
  $('viewerStage').dataset.dir = dir || 'in';
  setViewerShown(true);
  $('viewerStage').focus?.({ preventScroll: true });
  viewerBusyTimer = setTimeout(() => { if (alive()) setHidden('viewerBusy', false); }, 250);
  pokeChrome();
  try {
    const itemKey = await unwrapItemKey(state.dek, rec);
    if (!alive()) return;
    const name = await decText(itemKey, { iv: rec.nameIv, data: rec.name });
    if (!alive()) return;
    $('itemTitle').textContent = name; // the bar has room; CSS trims what does not fit
    $('itemTitle').title = name;
    const metaBits = [new Date(rec.createdAt).toLocaleString()];
    if (rec.mime) metaBits.push(rec.mime);
    if (rec.kind !== 'photo' && rec.size != null) metaBits.push(fmtSize(rec.size));
    $('itemDate').textContent = metaBits.join(' · ');
    if (rec.kind === 'photo') {
      const plain = await decryptRecord(itemKey, rec, alive);
      if (!alive()) { vaultWipeRaw(plain); return; }
      let blob;
      try {
        blob = new Blob([plain], { type: 'image/jpeg' });
      } finally {
        vaultWipeRaw(plain);
      }
      const url = URL.createObjectURL(blob);
      state.urls.add(url);
      viewerUrl = url;
      const img = $('itemImg');
      img.src = url;
      try { await img.decode(); } catch { if (alive()) viewerMessage("This photo can't be shown. Export a copy to open it in another app."); return; }
      if (!alive()) return;
      setHidden('itemImg', false);
      setViewerTools('photo');
      photoView?.show();
    } else if (rec.kind === 'video' || rec.mime?.startsWith('audio/')) {
      const audio = rec.kind !== 'video';
      const plain = await decryptRecord(itemKey, rec, alive);
      if (!alive()) { vaultWipeRaw(plain); return; }
      let blob;
      try {
        blob = new Blob([plain], { type: rec.mime || 'video/mp4' });
      } finally {
        vaultWipeRaw(plain);
      }
      const url = URL.createObjectURL(blob);
      state.urls.add(url);
      viewerUrl = url;
      if (audio) { // nothing to look at: name it and let the toolbar play it
        currentItemKind = 'audio';
        showDocCard('music', name, rec);
      }
      setHidden('itemVideo', audio);
      $('itemVideo').src = url;
      setViewerTools('media');
      setHidden('viewerPlay', audio); // shown until playback starts
    } else {
      // docs: PDF and text render in-app; everything else falls back to icon + export
      const plain = await decryptRecord(itemKey, rec, alive);
      if (!alive()) { vaultWipeRaw(plain); return; }
      try {
        if (rec.mime === 'application/pdf') {
          await openPdf(rec.id, plain);
        } else if (isTextDoc(rec.mime)) {
          const bytes = new Uint8Array(plain);
          const slice = bytes.subarray(0, MAX_TEXT_PREVIEW);
          let text = decodeText(slice);
          if (bytes.length > MAX_TEXT_PREVIEW) {
            text += `\n\n… showing the first ${fmtSize(MAX_TEXT_PREVIEW)} of ${fmtSize(bytes.length)}`;
          }
          $('itemTextContent').textContent = text; // textContent, never innerHTML — the file is untrusted
          setHidden('itemText', false);
          setViewerTools('text');
          $('itemText').scrollTop = 0;
          $('itemText').focus?.({ preventScroll: true });
        } else {
          showDocCard('file', name, rec, 'No preview for this kind of file. Export a copy to open it.');
        }
      } finally {
        vaultWipeRaw(plain);
      }
    }
    if (alive()) { clearTimeout(viewerBusyTimer); setHidden('viewerBusy', true); }
  } catch (err) {
    if (!alive()) return;
    // tampered/damaged record — loud, with delete still available (the repair path)
    closePdf();
    setViewerTools('');
    setHidden('viewerPlay', true);
    viewerMessage("This file couldn't be read. A backup may still have it. Deleting it removes it from this vault.");
  }
}
function showDocCard(icon, name, rec, hint) {
  $('docIcon').innerHTML = ic(icon);
  $('docName').textContent = name;
  $('docName').title = name;
  $('docMeta').textContent = fmtSize(rec.size) + (hint ? '. ' + hint : '');
  setHidden('itemDocInfo', false);
}

function wireViewer() {
  const overlay = $('itemOverlay');
  const video = $('itemVideo');
  photoView = createPhotoView($('viewerStage'), $('itemImg'), ({ percent, fitted }) => {
    $('photoZoomLabel').textContent = percent + '%';
    $('photoFit').setAttribute('aria-pressed', String(fitted));
  });
  player = createPlayer(video, {
    play: $('mediaPlay'), seek: $('mediaSeek'), now: $('mediaNow'), total: $('mediaTotal'),
    mute: $('mediaMute'), volume: $('mediaVolume'), speed: $('mediaSpeed'),
  }, (playing) => {
    setHidden('viewerPlay', playing || currentItemKind !== 'video');
    pokeChrome();
  });
  pdfView = createPdfView($('itemPdf'), ({ page, pages, percent, fitted }) => {
    if (document.activeElement !== $('pdfPageInput')) $('pdfPageInput').value = String(page);
    $('pdfPageLabel').textContent = `of ${pages}`;
    $('pdfZoomLabel').textContent = percent + '%';
    $('pdfPrev').disabled = page <= 1;
    $('pdfNext').disabled = page >= pages;
    $('pdfFit').setAttribute('aria-pressed', String(fitted));
  });
  const click = (id, run) => $(id).addEventListener('click', run);
  click('viewerPrevBtn', () => viewerNav(-1));
  click('viewerNextBtn', () => viewerNav(1));
  click('viewerFullscreenBtn', toggleFullscreen);
  click('photoZoomOut', () => viewerZoomBy(-1));
  click('photoZoomIn', () => viewerZoomBy(1));
  click('photoFit', () => photoView.fit());
  click('photoActual', () => photoView.actual());
  click('photoRotate', () => photoView.rotate());
  click('pdfPrev', () => pdfView.turn(-1));
  click('pdfNext', () => pdfView.turn(1));
  click('pdfZoomOut', () => viewerZoomBy(-1));
  click('pdfZoomIn', () => viewerZoomBy(1));
  click('pdfFit', () => pdfView.fit());
  $('pdfPageInput').addEventListener('focus', () => $('pdfPageInput').select());
  $('pdfPageInput').addEventListener('change', () => { pdfView.go(Number($('pdfPageInput').value)); $('itemPdf').focus({ preventScroll: true }); });
  click('textSmaller', () => viewerZoomBy(-1));
  click('textLarger', () => viewerZoomBy(1));
  click('textWrap', () => {
    const wrap = $('textWrap').getAttribute('aria-pressed') !== 'true';
    $('textWrap').setAttribute('aria-pressed', String(wrap));
    $('itemText').classList.toggle('no-wrap', !wrap);
  });
  click('viewerPlay', () => player.toggle());
  video.addEventListener('click', () => player.toggle());
  video.addEventListener('dblclick', toggleFullscreen);
  video.addEventListener('error', () => {
    if (!viewerOpen() || !video.getAttribute('src')) return;
    setHidden('itemVideo', true);
    setHidden('viewerPlay', true);
    setHidden('itemDocInfo', true);
    setViewerTools('');
    viewerMessage("This format can't be played here. Export a copy to play it in another app.");
  });
  // Mouse clicks leave focus where it was, so the arrow keys and Space keep working.
  overlay.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
  overlay.addEventListener('change', (e) => { if (e.target.type === 'range') $('viewerStage').focus({ preventScroll: true }); });
  overlay.addEventListener('pointermove', pokeChrome);
  document.addEventListener('fullscreenchange', pokeChrome);
}

// Keys while a file is open. Returns true when the key was used.
function viewerKey(e) {
  const target = e.target;
  const kind = $('itemOverlay').dataset.tools;
  const onButton = target.tagName === 'BUTTON';
  if (target.type === 'range' && e.key.startsWith('Arrow')) return false; // the slider has focus
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const way = e.key === 'ArrowLeft' ? -1 : 1;
    if (e.shiftKey && kind === 'media') player?.seekBy(way * 5); else viewerNav(way);
    return true;
  }
  const key = e.key.toLowerCase();
  if (key === 'f') { toggleFullscreen(); return true; }
  if (key === '+' || key === '=') { viewerZoomBy(1); return true; }
  if (key === '-' || key === '_') { viewerZoomBy(-1); return true; }
  if (key === '0') { viewerZoomBy(0); return true; }
  if (key === '1' && kind === 'photo') { photoView?.actual(); return true; }
  if (key === 'r' && kind === 'photo') { photoView?.rotate(); return true; }
  if (key === 'm' && kind === 'media') { player?.mute(); return true; }
  if (key === ' ' && kind === 'media' && !onButton) { player?.toggle(); return true; }
  if (kind === 'pdf' && (key === 'pageup' || key === 'pagedown')) { pdfView?.turn(key === 'pageup' ? -1 : 1); return true; }
  if (key === 'delete') { handleDelete(); return true; }
  return false;
}

// export a decrypted copy — the only path that writes plaintext to disk, and only
// at the user's explicit request (save dialog)
async function handleExport() {
  if (!state.unlocked || !currentItemId) return;
  const api = window.vaultAPI;
  if (!api || typeof api.saveFileAs !== 'function' || typeof api.writeFile !== 'function') {
    toast('export is only available in the desktop app');
    return;
  }
  const rec = vaultItems().find((r) => r.id === currentItemId);
  if (!rec) return;
  const session = state.sessionId;
  const view = viewerSeq;
  const alive = () => sessionActive(session) && view === viewerSeq && currentItemId === rec.id;
  const btn = $('itemExportBtn');
  let plain;
  setBusy(btn, true);
  try {
    const itemKey = await unwrapItemKey(state.dek, rec);
    const name = await decText(itemKey, { iv: rec.nameIv, data: rec.name });
    plain = await decryptRecord(itemKey, rec, alive);
    if (!alive()) return;
    const dst = await api.saveFileAs(name || 'export');
    if (!dst || !alive()) return;
    await api.writeFile(dst, plain);
    toast('exported a copy');
  } catch (err) {
    toast("couldn't export. it may be damaged.");
  } finally {
    setBusy(btn, false);
    vaultWipeRaw(plain);
  }
}

async function handleDelete() {
  const btn = $('itemDeleteBtn');
  if (!state.unlocked || !vaultItems().some((r) => r.id === currentItemId)) return;
  if (btn.dataset.arm !== '1') {
    btn.dataset.arm = '1';
    btn.classList.add('armed');
    btn.textContent = 'Delete for good?';
    clearTimeout(deleteTimer);
    deleteTimer = setTimeout(disarmDelete, 4000);
    return;
  }
  disarmDelete();
  state.items = state.items.filter((r) => r.id !== currentItemId);
  currentItemId = null;
  closePdf();
  await saveVault(); // the record — and its wrapped key — is gone (cryptographic delete)
  toast('deleted from the vault.');
  renderGrid();
  closeItemOverlay();
}

// ---- settings ----
async function handleChangePass(e) {
  e.preventDefault();
  setErr('changeErr', '');
  setOk('changeOk', '');
  const btn = $('changePassBtn');
  if (btn && btn.disabled) return;
  const cur = $('changeCur').value;
  const n1 = $('changeNew').value;
  const n2 = $('changeNew2').value;
  const seed = $('changeSeed').value.trim();
  if (vaultPassScore(n1) < 3) {
    setErr('changeErr', 'that passphrase is too easy to guess. make it longer and mix in numbers or symbols.');
    return;
  }
  if (n1 !== n2) {
    setErr('changeErr', "the two passphrases don't match");
    return;
  }
  if (!state.manifest) {
    setErr('changeErr', 'unlock a vault before changing its passphrase.');
    return;
  }
  setBusy(btn, true);
  try {
    const r = await changePass(state.manifest, cur, n1, seed);
    if (!r.ok) {
      setErr('changeErr', r.err);
      return;
    }
    state.manifest = r.manifest;
    await saveVault();
    $('changeCur').value = $('changeNew').value = $('changeNew2').value = $('changeSeed').value = '';
    setOk('changeOk', 'passphrase changed. your recovery words still work.');
  } catch (err) {
    setErr('changeErr', "couldn't save the new passphrase.");
  } finally {
    setBusy(btn, false);
  }
}

async function handleRotate(e) {
  e.preventDefault();
  setErr('rotateErr', '');
  const btn = $('rotateBtn');
  if (btn && btn.disabled) return;
  if (!state.manifest) {
    setErr('rotateErr', 'unlock a vault before making new recovery words.');
    return;
  }
  const pass = $('rotatePass').value;
  setBusy(btn, true);
  try {
    // rotate on a copy — the live manifest swaps only on explicit confirm,
    // so a crash or lock before saving leaves the old words working
    const r = await rotateSeed(JSON.parse(JSON.stringify(state.manifest)), pass);
    if (!r.ok) {
      setErr('rotateErr', r.err);
      return;
    }
    state.rotateStaged = { manifest: r.manifest, phrase: r.phrase };
    state.rotatePhrase = r.phrase;
    $('rotatePass').value = '';
    showSeed(r.phrase, true);
  } catch (err) {
    setErr('rotateErr', "couldn't make new recovery words.");
  } finally {
    setBusy(btn, false);
  }
}

function renderIdlePills() {
  const min = idleMin();
  document.querySelectorAll('#idlePills .vault-pill').forEach((p) => {
    const on = parseInt(p.dataset.min, 10) === min;
    p.classList.toggle('on', on);
    p.setAttribute('aria-pressed', String(on));
  });
}

function originalsMode() {
  return localStorage.getItem(LS_ORIGINALS) === 'delete' ? 'delete' : 'keep';
}
function renderOriginalsSwitch() {
  const on = originalsMode() === 'delete';
  const sw = $('originalsSwitch');
  if (sw) sw.setAttribute('aria-checked', String(on));
  const st = $('originalsState');
  if (st) st.textContent = on ? 'delete' : 'keep';
}

// ---- background picker (wormhole vs particles vs custom image/video) ----
function bgChoice() {
  const v = localStorage.getItem(LS_BG);
  return ['particles', 'image', 'video', 'wormhole'].includes(v) ? v : 'ascii';
}

function asciiChoice() {
  const saved = localStorage.getItem(LS_ASCII_SCENE);
  return ASCII_SCENES.includes(saved) ? saved : ASCII_SCENES[0];
}

function selectAsciiScene(scene) {
  localStorage.setItem(LS_ASCII_SCENE, scene);
  bgCtrl?.setScene?.(scene);
  renderBgPills();
}

function bgCustom() {
  return localStorage.getItem(LS_BG) === 'image' || localStorage.getItem(LS_BG) === 'video';
}

function renderBgPills() {
  const choice = bgChoice();
  const custom = bgCustom();
  $('asciiSceneRow').hidden = choice !== 'ascii';
  $('asciiScene').value = asciiChoice();
  const sceneName = $('asciiScene').selectedOptions[0].textContent;
  $('sceneLabel').textContent = sceneName;
  $('sceneNext').setAttribute('aria-label', `Change ASCII scene. Current scene: ${sceneName}`);
  document.querySelectorAll('#bgPills .vault-pill').forEach((p) => {
    const on = p.dataset.bg === choice;
    p.classList.toggle('on', on);
    p.setAttribute('aria-pressed', String(on));
  });
  const row = $('bgCustom');
  if (row) row.hidden = !custom;
  // "remove" is only useful once a custom file is actually stored
  const clearBtn = $('bgClear');
  if (clearBtn) clearBtn.hidden = !custom;
}

// Render the custom image/video background. Async: the bytes come from main
// (the renderer never touches the file system). Falls back to wormhole when
// no file is set or the bridge is missing (browser preview).
let bgMedia = null;    // <img> or <video> element for the custom background
let bgBlobUrl = null;  // revoke on teardown

function teardownBgMedia() {
  if (bgBlobUrl) { URL.revokeObjectURL(bgBlobUrl); bgBlobUrl = null; }
  if (bgMedia) { bgMedia.remove(); bgMedia = null; }
  const canvas = $('authBg');
  if (canvas) canvas.style.display = 'block';
}

async function mountCustomBackground() {
  if (!window.vaultAPI || !window.vaultAPI.getBackground) {
    mountBackground(); // bridge missing → fall back to animated
    return;
  }
  const info = await window.vaultAPI.getBackground();
  const canvas = $('authBg');
  if (!info || !info.bytes || !canvas) {
    if (bgCustom()) localStorage.setItem(LS_BG, 'wormhole'); // stale choice → reset
    teardownBgMedia();
    mountBackground();
    renderBgPills();
    return;
  }
  teardownBgMedia();
  canvas.style.display = 'none';
  const blob = new Blob([info.bytes], { type: info.kind === 'video' ? 'video/mp4' : 'image/*' });
  bgBlobUrl = URL.createObjectURL(blob);
  bgMedia = document.createElement(info.kind === 'video' ? 'video' : 'img');
  bgMedia.src = bgBlobUrl;
  if (info.kind === 'video') {
    bgMedia.muted = true;
    bgMedia.loop = true;
    bgMedia.autoplay = true;
    bgMedia.playsInline = true;
  }
  bgMedia.setAttribute('aria-hidden', 'true');
  bgMedia.id = 'authBgMedia';
  canvas.after(bgMedia);
  // keep the same placement + interaction rules as the canvas
  bgMedia.style.cssText = 'position:fixed; inset:0; z-index:0; width:100%; height:100%; object-fit:cover; pointer-events:none;';
  if (info.kind === 'video') bgMedia.play().catch(() => {});
}

// ---- theme picker (cream vs mono — abstract minimal black & white) ----
function themeChoice() {
  const saved = localStorage.getItem(LS_THEME);
  return saved === 'cream' || saved === 'dark' ? saved : 'mono';
}

function applyTheme(theme) {
  const mono = theme !== 'cream'; // dark is mono with the ink and paper swapped
  // Mirror the theme on html too: Chromium may attach the viewport scrollbar
  // to html rather than body, so styling body alone leaves that edge mauve.
  document.body.classList.toggle('theme-mono', mono);
  document.documentElement.classList.toggle('theme-mono', mono);
  document.documentElement.classList.toggle('dark', theme === 'dark');
  refreshPrints();
  bgCtrl?.refresh?.();
  sky?.refresh();
}

function setTheme(theme) {
  const choice = theme === 'cream' || theme === 'dark' ? theme : 'mono';
  try { localStorage.setItem(LS_THEME, choice); } catch {}
  applyTheme(choice);
  renderThemePills();
  toast('theme: ' + choice);
}

function renderThemePills() {
  const choice = themeChoice();
  document.querySelectorAll('#themePills .vault-pill').forEach((p) => {
    const on = p.dataset.theme === choice;
    p.classList.toggle('on', on);
    p.setAttribute('aria-pressed', String(on));
  });
}

const FONT_CHOICES = new Set(['default', 'cormorant', 'dm-serif', 'jetbrains']);
function fontChoice() {
  const saved = localStorage.getItem(LS_FONT);
  return FONT_CHOICES.has(saved) ? saved : 'default';
}
function applyFont(font) {
  const choice = FONT_CHOICES.has(font) ? font : 'default';
  document.body.classList.remove(...[...FONT_CHOICES].map((name) => `font-${name}`));
  document.body.classList.add(`font-${choice}`);
}
function renderFontPills() {
  const choice = fontChoice();
  document.querySelectorAll('#fontPills .vault-pill').forEach((p) => {
    const on = p.dataset.font === choice;
    p.classList.toggle('on', on);
    p.setAttribute('aria-pressed', String(on));
  });
}

// ---- window-chrome picker (mac traffic lights vs compact windows controls) ----
function chromeChoice() {
  const saved = localStorage.getItem(LS_CHROME);
  if (saved === 'win' || saved === 'mac') return saved;
  return 'win'; // Windows-first app; the picker card is gone, old picks still respected
}

function applyChrome(style) {
  document.body.classList.toggle('chrome-win', style === 'win');
}

function groupOpen(name) {
  try {
    const saved = JSON.parse(localStorage.getItem(LS_SECGROUPS) || '{}');
    if (typeof saved[name] === 'boolean') return saved[name];
  } catch {}
  return name !== 'vault'; // danger group ships collapsed
}
function renderGroups() {
  document.querySelectorAll('.set-group-head').forEach((h) => {
    const name = h.dataset.group;
    if (!name) return;
    const bodyId = 'groupBody' + name[0].toUpperCase() + name.slice(1);
    if (!$(bodyId)) return;
    const open = groupOpen(name);
    h.setAttribute('aria-expanded', String(open));
    setHidden(bodyId, !open);
  });
}
function shieldOn() {
  try { return localStorage.getItem(LS_SHIELD) === 'on'; } catch { return false; }
}
function renderShieldSwitch() {
  const on = shieldOn();
  const sw = $('shieldSwitch');
  if (sw) sw.setAttribute('aria-checked', String(on));
  const st = $('shieldState');
  if (st) st.textContent = on ? 'on' : 'off';
}
async function applyShield() {
  if (!window.vaultAPI || !window.vaultAPI.setShield) return;
  try { await window.vaultAPI.setShield(shieldOn()); } catch { /* boot must never fail on this */ }
}

// Mount the selected background controller on #authBg. Call whenever the choice
// changes or on boot. Reuses the same canvas; the previous controller is
// destroyed first (particles has no destroy — optional chaining handles it).
function mountBackground() {
  document.body.classList.toggle('ascii-scene', bgChoice() === 'ascii');
  teardownBgMedia();
  bgCtrl?.destroy?.();
  bgCtrl = null;
  // Custom media needs the desktop bridge (bytes come from main). Without it,
  // calling mountCustomBackground() → mountBackground() looped forever and
  // blew the stack (RangeError on boot in the browser preview, and any custom
  // bg choice could wedge boot). Guard: only branch when the bridge exists;
  // otherwise fall through to the animated background.
  if (bgCustom() && window.vaultAPI && window.vaultAPI.getBackground) {
    mountCustomBackground();
    return;
  }
  const canvas = $('authBg');
  if (!canvas) { bgCtrl = null; return; }
  canvas.style.display = 'block';
  const choice = bgChoice();
  bgCtrl = choice === 'ascii' ? initAscii(canvas, asciiChoice())
    : choice === 'particles' ? initParticles(canvas) : initWormhole(canvas);
  const active = document.querySelector('.screen.active');
  bgCtrl.setActive(!!active && AUTH_SCREENS.has(active.id.replace('screen-', '')));
}

// ---- strength meter ----
function updateMeter(input) {
  const meter = input.dataset.meter ? $(input.dataset.meter) : null;
  if (!meter) return;
  const score = vaultPassScore(input.value);
  Array.from(meter.children).forEach((seg, i) => {
    seg.className = i < score ? (score < 3 ? 'w' : 's') : '';
  });
}

// ---- frameless titlebar (macOS-style traffic lights) ----
function initWindowControls() {
  const wc = window.vaultAPI && window.vaultAPI.windowControls;
  document.querySelectorAll('.tl, .win-ctl').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!wc) return;
      const act = btn.dataset.win;
      if (act === 'close') wc.close();
      else if (act === 'minimize') wc.minimize();
      else if (act === 'maximize') wc.toggleMaximize();
    });
  });
  $('titlebar').addEventListener('dblclick', (e) => {
    if (e.target.closest('.tl')) return;
    if (wc) wc.toggleMaximize();
  });
  // real fullscreen hides the bar entirely (like macOS)
  document.addEventListener('fullscreenchange', () => {
    $('titlebar').classList.toggle('hidden', !!document.fullscreenElement);
  });
  // minimized windows don't always fire blur on Windows — gray the dots while hidden
  document.addEventListener('visibilitychange', () => {
    document.body.classList.toggle('win-inactive', document.hidden);
  });
  if (!wc) return; // browser preview without the desktop bridge
  const setRestoreGlyphs = (max) => {
    document.querySelectorAll('[data-win="maximize"]').forEach((b) => b.classList.toggle('is-restore', !!max));
  };
  wc.getState().then((s) => {
    if (!s) return;
    setRestoreGlyphs(s.maximized);
    document.body.classList.toggle('win-inactive', !s.focused);
  }).catch(() => {});
  wc.onMaximized((max) => setRestoreGlyphs(max));
  wc.onFocus((f) => document.body.classList.toggle('win-inactive', !f));
}

// ---- command palette (Ctrl+P) — jump to a file or run an action ----
let paletteOpen = false;
let paletteItems = [];
let paletteIndex = 0;
let paletteReturnFocus = null;

function paletteActionList() {
  return [
    { id: 'tab-vault', label: 'go to vault', hint: 'tab', run: showVaultTab },
    { id: 'tab-journal', label: 'go to journal', hint: 'tab', run: showJournalTab },
    { id: 'tab-secrets', label: 'go to secrets', hint: 'tab', run: showSecretsTab },
    { id: 'add-files', label: 'add files', hint: 'Ctrl+I', run: () => runAction('add-files') },
    { id: 'gallery', label: 'toggle gallery', hint: 'g', run: () => runAction('gallery') },
    { id: 'search', label: 'search files', hint: 'Ctrl+K', run: focusSearch },
    { id: 'write', label: "write today's journal entry", hint: 'Ctrl+N', run: focusJournalEntry },
    { id: 'settings', label: 'settings', hint: 'Ctrl+,', run: openSettings },
    { id: 'theme', label: 'next theme (mono / dark / cream)', hint: 'theme', run: () => setTheme({ mono: 'dark', dark: 'cream', cream: 'mono' }[themeChoice()]) },
    { id: 'help', label: 'keyboard shortcuts', hint: 'Ctrl+/', run: showHelp },
    { id: 'lock', label: 'lock vault', hint: 'Ctrl+L', run: () => runAction('lock') },
  ];
}
function paletteResults(query) {
  const q = query.trim().toLowerCase();
  const actions = paletteActionList()
    .filter((a) => !q || a.label.toLowerCase().includes(q))
    .map((a) => ({ type: 'action', id: a.id, title: a.label, meta: a.hint, run: a.run }));
  const files = vaultItems()
    .map((rec) => ({ rec, name: state.nameCache.get(rec.id) || '' }))
    .filter(({ name }) => name && (!q || name.toLowerCase().includes(q)))
    .slice(0, 8)
    .map(({ rec, name }) => ({ type: 'file', id: rec.id, title: name, meta: rec.kind || 'file', run: () => openItem(rec.id) }));
  return q ? files.concat(actions) : actions.concat(files);
}
function renderPalette() {
  const list = $('paletteList');
  if (!list) return;
  const input = $('paletteInput');
  const q = input && typeof input.value === 'string' ? input.value : '';
  paletteItems = paletteResults(q);
  if (paletteIndex >= paletteItems.length) paletteIndex = 0;
  if (paletteIndex < 0) paletteIndex = Math.max(0, paletteItems.length - 1);
  list.textContent = '';
  if (!paletteItems.length) {
    const empty = document.createElement('p');
    empty.className = 'palette-empty';
    empty.textContent = 'no matching files or actions';
    list.appendChild(empty);
  } else {
    paletteItems.forEach((item, i) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'palette-row' + (i === paletteIndex ? ' on' : '');
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', String(i === paletteIndex));
      row.dataset.index = String(i);
      const title = document.createElement('span');
      title.className = 'palette-row-title';
      title.textContent = item.title;
      const meta = document.createElement('span');
      meta.className = 'palette-row-meta';
      meta.textContent = item.type === 'file' ? (item.meta || 'file') : (item.meta || '');
      row.appendChild(title);
      row.appendChild(meta);
      list.appendChild(row);
    });
  }
  const foot = $('paletteFoot');
  if (foot) foot.textContent = paletteItems.length ? 'up/down move · enter run · esc close' : 'esc close';
  if (input && input.setAttribute) input.setAttribute('aria-expanded', 'true');
}
function setPaletteIndex(i) {
  if (!paletteItems.length) return;
  paletteIndex = ((i % paletteItems.length) + paletteItems.length) % paletteItems.length;
  const list = $('paletteList');
  if (!list || !list.children) return;
  Array.from(list.children).forEach((row, idx) => {
    const on = idx === paletteIndex;
    row.classList.toggle('on', on);
    row.setAttribute('aria-selected', String(on));
  });
  const on = list.children[paletteIndex];
  if (on && typeof on.scrollIntoView === 'function') on.scrollIntoView({ block: 'nearest' });
}
function runPaletteItem(item) {
  if (!item) return;
  closePalette(false);
  if (typeof item.run === 'function') item.run();
}
function openPalette() {
  if (!state.unlocked) return;
  const el = $('commandPalette');
  if (!el) return;
  const ae = document.activeElement;
  paletteReturnFocus = ae && typeof ae.focus === 'function' ? ae : null;
  paletteOpen = true;
  paletteIndex = 0;
  el.classList.remove('hidden');
  el.setAttribute('aria-hidden', 'false');
  const input = $('paletteInput');
  if (input) {
    input.value = '';
    if (input.setAttribute) input.setAttribute('aria-expanded', 'true');
  }
  renderPalette();
  ensureNames().then(() => { if (paletteOpen) renderPalette(); }).catch(() => {});
  if (input && typeof input.focus === 'function') requestAnimationFrame(() => { if (paletteOpen && input.focus) input.focus(); });
}
function closePalette(restoreFocus) {
  const el = $('commandPalette');
  const was = paletteOpen;
  paletteOpen = false;
  paletteItems = [];
  paletteIndex = 0;
  if (el) {
    el.classList.add('hidden');
    el.setAttribute('aria-hidden', 'true');
  }
  const target = paletteReturnFocus;
  paletteReturnFocus = null;
  if (was && restoreFocus && target && typeof target.focus === 'function') {
    try { target.focus(); } catch {}
  }
}

// ---- wiring ----
function wire() {
  initWindowControls();

  wireReorder();
  wireWindowDrop(); // file drops land anywhere on the window, not just the grid
  $('sceneNext').addEventListener('click', () => {
    const next = (ASCII_SCENES.indexOf(asciiChoice()) + 1) % ASCII_SCENES.length;
    selectAsciiScene(ASCII_SCENES[next]);
  });
  $('asciiScene').addEventListener('change', (event) => selectAsciiScene(event.target.value));
  observePrint($('emptyPrint'), 0);
  $('browseFiles').addEventListener('click', () => runAction('add-files'));
  $('fileType').addEventListener('change', renderGrid);
  $('fileSort').addEventListener('change', renderGrid);
  $('resetFiles').addEventListener('click', () => {
    clearSearch();
    $('fileType').value = '';
    renderGrid();
    $('searchInput').focus();
  });
  $('welcomeCreateBtn').addEventListener('click', () => show('create'));
  $('welcomeOpenBtn').addEventListener('click', async () => {
    if (!window.vaultAPI) return; // browser preview without the desktop bridge
    const p = await window.vaultAPI.pickVaultFile();
    if (p) await tryLoad(p, false);
  });
  $('createBackBtn').addEventListener('click', () => show('welcome'));
  $('createForm').addEventListener('submit', handleCreate);
  $('seedDoneBtn').addEventListener('click', handleSeedDone);

  $('unlockForm').addEventListener('submit', handleUnlock);
  $('seedRecoveryLink').addEventListener('click', () => {
    setHidden('seedRecoveryForm', false);
    setHidden('seedRecoveryLink', true);
    setErr('seedRecoveryErr', '');
  });
  $('seedRecoveryCancel').addEventListener('click', () => {
    if (authBusy) lock();
    setHidden('seedRecoveryForm', true);
    setHidden('seedRecoveryLink', false);
    setErr('seedRecoveryErr', '');
  });
  $('seedRecoveryForm').addEventListener('submit', handleSeedRecovery);

  const debouncedGrid = debounce(() => { renderGrid(); }, 150);
  $('searchInput').addEventListener('input', () => {
    state.searchQuery = $('searchInput').value.trim().toLowerCase();
    $('searchRow').classList.toggle('has-query', !!state.searchQuery);
    debouncedGrid();
  });
  $('searchClear').addEventListener('click', () => {
    clearSearch();
    renderGrid();
  });
  $('searchInput').addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { clearSearch(); renderGrid(); $('searchInput').blur(); }
  });
  // sidebar tray — delegated click (toggle + actions)
  $('helpBtn').addEventListener('click', showHelp);
  const paletteBtn = $('paletteBtn');
  if (paletteBtn) paletteBtn.addEventListener('click', openPalette);
  const paletteBackdrop = $('commandPalette');
  if (paletteBackdrop) paletteBackdrop.addEventListener('mousedown', (e) => {
    if (e.target === paletteBackdrop) closePalette(true);
  });
  const paletteInput = $('paletteInput');
  if (paletteInput) paletteInput.addEventListener('input', () => {
    paletteIndex = 0;
    renderPalette();
  });
  const paletteListEl = $('paletteList');
  if (paletteListEl) {
    paletteListEl.addEventListener('click', (e) => {
      const row = e.target.closest && e.target.closest('.palette-row');
      if (!row) return;
      const idx = parseInt(row.dataset.index, 10);
      if (Number.isFinite(idx)) runPaletteItem(paletteItems[idx]);
    });
    paletteListEl.addEventListener('mousemove', (e) => {
      const row = e.target.closest && e.target.closest('.palette-row');
      if (!row) return;
      const idx = parseInt(row.dataset.index, 10);
      if (Number.isFinite(idx) && idx !== paletteIndex) setPaletteIndex(idx);
    });
  }
  const sidebarTray = $('sidebarTray');
  if (sidebarTray) {
    sidebarTray.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (btn) runAction(btn.dataset.action);
    });
  }
  const sidebarToggle = $('sidebarToggle');
  if (sidebarToggle) {
    sidebarToggle.addEventListener('click', () => {
      const collapsed = $('sidebarTray').classList.toggle('collapsed');
      $('sidebarTray').inert = collapsed;
      sidebarToggle.setAttribute('aria-expanded', String(!collapsed));
    });
  }
  $('vaultTabBtn').addEventListener('click', showVaultTab);
  $('journalTabBtn').addEventListener('click', showJournalTab);
  const stBtn = $('secretsTabBtn'); if (stBtn) stBtn.addEventListener('click', showSecretsTab);
  // the button carries data-action but lives outside #sidebarTray, so the
  // delegated click never reached it — wire it directly (Ctrl+I already worked)
  const addBtn = $('addFilesBtn');
  if (addBtn) addBtn.addEventListener('click', () => runAction('add-files'));
  // v-tabs: re-seat the sliding pill after fonts settle + on resize (both snap, like the kit); arrows move between tabs
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => { setTabsSelected(); placeTabsIndicator(false); });
  }
  window.addEventListener('resize', () => { placeTabsIndicator(false); });
  const tablist = $('vaultTabs');
  if (tablist) tablist.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    cycleTabs(e.key === 'ArrowRight' ? 1 : -1);
    const btn = activeTabBtn();
    if (btn) btn.focus();
  });
  $('journalSaveBtn').addEventListener('click', () => saveCurrentJournalEntry());
  const promptNext = $('journalPromptNext');
  if (promptNext) promptNext.addEventListener('click', () => renderJournalPrompt(1));
  // secrets wiring
  const ss = $('secretsSearchInput');
  const ssRow = $('secretsSearchRow');
  if (ss) ss.addEventListener('input', () => {
    state.secretsQuery = ss.value.trim().toLowerCase();
    if (ssRow) ssRow.classList.toggle('has-query', !!ss.value.trim());
    renderSecrets();
  });
  const ssc = $('secretsSearchClear');
  if (ssc) ssc.addEventListener('click', () => clearSecretsSearch(false));
  $('secretsFilterTabs').addEventListener('click', (e) => {
    const chip = e.target.closest('.sv-filter');
    if (!chip) return;
    state.secretsFilter = chip.dataset.cat;
    renderSecrets();
  });
  $('secretsList').addEventListener('click', (e) => {
    const row = e.target.closest('.sv-row');
    if (row) selectSecret(row.dataset.id);
  });
  $('secretsNewBtn').addEventListener('click', () => {
    if (secretEditing && secretDirty) { toast('save or cancel your changes first'); return; }
    openSecretEditor(null);
  });
  $('secretsEditor').addEventListener('input', (e) => { if (!e.target.closest('#secretGen')) secretDirty = true; });
  document.querySelectorAll('#secretsCategoryPills .vault-pill').forEach((b) => {
    b.addEventListener('click', () => { secretDirty = true; setSecretCategory(b.dataset.cat); });
  });
  const secGenLen = $('secretGenLen');
  if (secGenLen) secGenLen.addEventListener('input', renderSecretGenEstimate);
  ['secretGenUpper', 'secretGenDigits', 'secretGenSymbols'].forEach((id) => {
    const el = $(id);
    if (el) el.addEventListener('change', renderSecretGenEstimate);
  });
  const secGenBtn = $('secretGenBtn');
  if (secGenBtn) secGenBtn.addEventListener('click', generateSecret);
  const secSave = $('secretsSaveBtn');
  if (secSave) secSave.addEventListener('click', () => saveSecret());
  const secCancel = $('secretsCancelBtn');
  if (secCancel) secCancel.addEventListener('click', closeSecretEditor);
  $('secretsRevealBtn').addEventListener('click', () => setSecretMasked(!$('secretsSecret').classList.contains('masked')));
  // Enter saves, except in a key that may need several lines
  for (const id of ['secretsLabel', 'secretsUsername', 'secretsSecret', 'secretsUrl', 'secretsOtp']) {
    $(id).addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || (id === 'secretsSecret' && ['ssh', 'api'].includes(secretsCategoryChoice()))) return;
      e.preventDefault();
      saveSecret();
    });
  }
  document.querySelectorAll('#journalMoodRow .jr-mood').forEach((b) => {
    b.addEventListener('click', () => { setMoodSelection(b.dataset.mood === journalMood ? '' : b.dataset.mood); noteJournalEdit(); });
  });
  $('journalEntry').addEventListener('input', noteJournalEdit);
  $('journalPrev').addEventListener('click', () => stepJournalDay(-1));
  $('journalNext').addEventListener('click', () => stepJournalDay(1));
  $('journalToday').addEventListener('click', () => openJournalDay(todayKey(), true));
  $('journalTodoBtn').addEventListener('click', () => {
    const box = $('journalEntry');
    if (box.readOnly) return;
    const before = box.value.slice(0, box.selectionStart);
    box.focus();
    box.setRangeText((before && !before.endsWith('\n') ? '\n' : '') + '[ ] ', box.selectionStart, box.selectionEnd, 'end');
    noteJournalEdit();
  });
  // Every day shown anywhere in the journal opens with one click.
  $('journalPane').addEventListener('click', (e) => {
    const day = e.target.closest('[data-day]');
    if (day) { if (state.lifeOpen) toggleYearProgress(false); openJournalDay(day.dataset.day); return; }
    const tag = e.target.closest('.jr-tag');
    if (!tag) return;
    $('journalSearchInput').value = tag.getAttribute('aria-pressed') === 'true' ? '' : tag.textContent;
    $('journalSearchRow').classList.toggle('has-query', !!$('journalSearchInput').value);
    applyJournalSearch();
  });
  $('journalCalendar').addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -31, ArrowDown: 31 }[e.key];
    if (!step || e.altKey || !e.target.dataset.day) return;
    e.preventDefault();
    const cells = [...document.querySelectorAll('.jr-cell')];
    const at = cells.indexOf(e.target);
    const next = Math.abs(step) === 1 ? cells[at + step] : [...(e.target.parentElement[step < 0 ? 'previousElementSibling' : 'nextElementSibling']?.querySelectorAll('.jr-cell') || [])][Number(e.target.dataset.day.slice(8)) - 1];
    if (next && !next.disabled) next.focus();
  });
  let journalClosing = false;
  window.addEventListener('beforeunload', (e) => {
    if (!window.vaultAPI?.windowControls || journalClosing || (!journalDraft && !journalSaving)) return;
    e.preventDefault(); // one short wait for the last words, never more
    journalClosing = true;
    Promise.race([flushJournal(), sleep(2500)]).finally(() => window.vaultAPI.windowControls.close());
  });
  const jSearchInput = $('journalSearchInput');
  const jSearchRow = $('journalSearchRow');
  const debouncedJournalSearch = debounce(applyJournalSearch, 150);
  if (jSearchInput) jSearchInput.addEventListener('input', () => {
    if (jSearchRow) jSearchRow.classList.toggle('has-query', !!jSearchInput.value.trim());
    debouncedJournalSearch();
  });
  $('journalSearchClear').addEventListener('click', () => clearJournalSearch(false));
  $('journalExportBtn').addEventListener('click', handleJournalExport);
  $('journalYearPrev').addEventListener('click', () => changeJournalYear(-1));
  $('journalYearNext').addEventListener('click', () => changeJournalYear(1));
  $('lifeOpenBtn').addEventListener('click', () => toggleYearProgress());
  const yearClose = $('yearProgressClose');
  if (yearClose) yearClose.addEventListener('click', () => toggleYearProgress(false));
  const lifeViz = $('lifeVisualizeBtn');
  if (lifeViz) lifeViz.addEventListener('click', async () => {
    const dob = $('lifeDobIntro').value;
    if (!dob) { toast('enter a date of birth'); return; }
    setBusy(lifeViz, true);
    try {
      const ok = await saveLifeData(dob, 90);
      if (ok) toast('saved encrypted');
      await renderYearProgress();
    } catch (err) {
      toast("couldn't save the date");
    } finally {
      setBusy(lifeViz, false);
    }
  });
  const lifeDob = $('lifeDobInput');
  if (lifeDob) lifeDob.addEventListener('change', async () => {
    if (!lifeDob.value) return;
    setBusy(lifeDob, true);
    try {
      const cur = await getLifeData();
      if (!lifeDob.value) return;
      const ok = await saveLifeData(lifeDob.value, (cur && cur.expectancy) || $('lifeExpectancyInput').value || 90);
      if (ok) await renderYearProgress();
    } catch (err) {
      toast("couldn't save the date");
    } finally {
      setBusy(lifeDob, false);
    }
  });
  const lifeExp = $('lifeExpectancyInput');
  if (lifeExp) lifeExp.addEventListener('change', async () => {
    setBusy(lifeExp, true);
    try {
      const cur = await getLifeData();
      if (!cur) { renderYearProgress(); return; }
      const n = Math.max(1, Math.min(130, parseInt(lifeExp.value || '0', 10) || 90));
      lifeExp.value = String(n);
      const ok = await saveLifeData(cur.dob, n);
      if (ok) await renderYearProgress();
    } catch (err) {
      toast("couldn't save the expectation");
    } finally {
      setBusy(lifeExp, false);
    }
  });
  const lifeClear = $('lifeClearBtn');
  if (lifeClear) lifeClear.addEventListener('click', async () => {
    if (!confirm('remove date of birth from this vault?')) return;
    setBusy(lifeClear, true);
    try {
      await clearLifeData();
      if ($('lifeDobInput')) $('lifeDobInput').value = '';
      if ($('lifeExpectancyInput')) $('lifeExpectancyInput').value = '90';
      toast('removed');
      await renderYearProgress();
    } catch (err) {
      toast("couldn't remove the date");
    } finally {
      setBusy(lifeClear, false);
    }
  });
  $('photoInput').addEventListener('change', (e) => {
    handleFiles([...e.target.files]);
    e.target.value = '';
  });
  const grid = $('grid');
  ['dragover', 'dragenter'].forEach((ev) => grid.addEventListener(ev, (e) => { e.preventDefault(); grid.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => grid.addEventListener(ev, (e) => { e.preventDefault(); grid.classList.remove('over'); }));
  grid.addEventListener('drop', (e) => { handleImportDrop(e); });
  // same drag-to-import on the phantom gallery container
  const gal = $('phantomGallery');
  gal.addEventListener('dragover', (e) => { e.preventDefault(); });
  gal.addEventListener('drop', (e) => {
    e.preventDefault();
    handleImportDrop(e);
  });
  if ($('galleryExitBtn')) $('galleryExitBtn').addEventListener('click', () => toggleGallery());

  $('settingsBackBtn').addEventListener('click', () => show('unlocked'));
  $('itemBackBtn').addEventListener('click', closeItemOverlay);
  $('itemDeleteBtn').addEventListener('click', handleDelete);
  $('itemExportBtn').addEventListener('click', handleExport);
  wireViewer();
  sky = createSky($('sky'), { strength: 0.6, still: () => reducedMotion() || viewerOpen() || state.galleryMode });
  sky.setActive(false);

  $('changeForm').addEventListener('submit', handleChangePass);
  $('rotateForm').addEventListener('submit', handleRotate);
  document.querySelectorAll('#idlePills .vault-pill').forEach((p) => {
    p.addEventListener('click', () => {
      localStorage.setItem(LS_IDLE, p.dataset.min);
      renderIdlePills();
      resetIdle();
      toast(p.dataset.min === '0' ? 'auto-lock off' : `auto-lock: ${p.dataset.min} min`);
    });
  });
  const origSw = $('originalsSwitch');
  if (origSw) origSw.addEventListener('click', () => {
    const on = originalsMode() !== 'delete';
    localStorage.setItem(LS_ORIGINALS, on ? 'delete' : 'keep');
    if (!on) state.pendingOriginals = [];
    renderOriginalsSwitch();
    toast(on ? 'originals: offer delete after import' : 'originals: keep');
  });
  document.querySelectorAll('#themePills .vault-pill').forEach((p) => {
    p.addEventListener('click', () => setTheme(p.dataset.theme));
  });
  document.querySelectorAll('#fontPills .vault-pill').forEach((p) => {
    p.addEventListener('click', () => {
      localStorage.setItem(LS_FONT, p.dataset.font);
      applyFont(p.dataset.font);
      renderFontPills();
      const labels = {
        default: 'font: theme default', cormorant: 'font: cormorant',
        'dm-serif': 'font: dm serif', jetbrains: 'font: jetbrains',
      };
      toast(labels[p.dataset.font] || 'font changed');
    });
  });
  document.querySelectorAll('#bgPills .vault-pill').forEach((p) => {
    p.addEventListener('click', async () => {
      const kind = p.dataset.bg;
      if (kind === 'image' || kind === 'video') {
        if (!window.vaultAPI || !window.vaultAPI.pickBackground) {
          toast('pick an image or video background in the app');
          return;
        }
        const picked = await window.vaultAPI.pickBackground();
        if (!picked) return; // canceled — keep the previous choice
        localStorage.setItem(LS_BG, picked);
      } else {
        localStorage.setItem(LS_BG, kind);
      }
      renderBgPills();
      mountBackground();
      const b = localStorage.getItem(LS_BG);
      const label = b === 'ascii' ? 'background: ASCII'
        : b === 'particles' ? 'background: particles'
        : b === 'image' ? 'background: image'
        : b === 'video' ? 'background: video'
        : 'background: wormhole';
      toast(label);
    });
  });
  $('bgChoose').addEventListener('click', () => {
    document.querySelector('#bgPills .vault-pill[data-bg="image"]').click();
  });
  $('bgClear').addEventListener('click', async () => {
    if (window.vaultAPI && window.vaultAPI.clearBackground) await window.vaultAPI.clearBackground();
    localStorage.setItem(LS_BG, 'wormhole');
    renderBgPills();
    mountBackground();
    toast('background: wormhole');
  });
  const shSw = $('shieldSwitch');
  if (shSw) shSw.addEventListener('click', async () => {
    const on = !shieldOn();
    try { localStorage.setItem(LS_SHIELD, on ? 'on' : 'off'); } catch {}
    renderShieldSwitch();
    await applyShield();
    toast(on ? 'shield: on — captures omit this window' : 'shield: off');
  });
  document.querySelectorAll('.set-group-head').forEach((h) => {
    h.addEventListener('click', () => {
      const name = h.dataset.group;
      const bodyId = 'groupBody' + name[0].toUpperCase() + name.slice(1);
      if (!$(bodyId)) return;
      const open = !groupOpen(name);
      let saved = {};
      try { saved = JSON.parse(localStorage.getItem(LS_SECGROUPS) || '{}'); } catch {}
      saved[name] = open;
      try { localStorage.setItem(LS_SECGROUPS, JSON.stringify(saved)); } catch {}
      h.setAttribute('aria-expanded', String(open));
      setHidden(bodyId, !open);
    });
  });
  document.querySelectorAll('#motionPills .vault-pill').forEach((p) => {
    p.addEventListener('click', () => {
      localStorage.setItem(LS_MOTION, p.dataset.motion);
      applyMotion();
      renderMotionPills();
      toast(p.dataset.motion === 'reduced' ? 'motion: reduced' : p.dataset.motion === 'full' ? 'motion: full' : 'motion: follows system');
    });
  });
  document.querySelectorAll('#galleryStylePills .vault-pill').forEach((p) => {
    p.addEventListener('click', () => {
      state.manifest.prefs.galleryStyle = p.dataset.gallery; // travels with the vault file
      saveVault(); // persist the preference into the .cvault
      renderGalleryPills();
      // If the gallery is already open, rebuild it with the newly chosen style.
      if (state.galleryMode) {
        ensureGalleryController();
        populateGallery();
      }
      toast('gallery style: ' + p.dataset.gallery);
    });
  });
  // photo size on the phantom wall — saved with the vault, debounced
  const saveScale = debounce(() => { saveVault().catch(() => {}); }, 300);
  $('pgScaleInput').addEventListener('input', () => {
    if (!state.manifest) return;
    if (!state.manifest.prefs) state.manifest.prefs = {};
    state.manifest.prefs.pgScale = Number($('pgScaleInput').value) / 100;
    renderGalleryPills();
    saveScale();
  });
  const pathLineBtn = $('vaultPathLine');
  if (pathLineBtn) pathLineBtn.addEventListener('click', revealVaultFile);
  const revealBtnEl = $('revealBtn');
  if (revealBtnEl) revealBtnEl.addEventListener('click', revealVaultFile);
  const backupBtnEl = $('backupBtn');
  if (backupBtnEl) backupBtnEl.addEventListener('click', async () => {
    setOk('backupOk', '');
    const api = window.vaultAPI;
    if (!api || typeof api.saveCopyAs !== 'function' || typeof api.copyFile !== 'function') {
      toast('backup is only available in the desktop app');
      return;
    }
    setBusy(backupBtnEl, true);
    try {
      const dst = await api.saveCopyAs('my-vault-backup.cvault');
      if (!dst) return;
      await api.copyFile(state.path, dst);
      setOk('backupOk', 'backup saved. ' + dst);
    } catch (err) {
      setOk('backupOk', '');
      toast("couldn't write the backup");
    } finally {
      setBusy(backupBtnEl, false);
    }
  });

  notice = createNotice($('notice'));
  if (window.vaultAPI?.pickBackup) {
    $('backupCheckPick').addEventListener('click', () => pickBackup().catch(() => setErr('backupCheckErr', 'the check couldn\'t start. try again.')));
    $('backupCheckForm').addEventListener('submit', handleBackupCheck);
    $('backupCheckStop').addEventListener('click', resetBackupCheck);
  } else setHidden('backupCheckCard', true);
  if (window.vaultAPI?.appVersion) window.vaultAPI.appVersion().then((v) => { $('appVersion').textContent = 'you have version ' + v; }, () => {});

  document.querySelectorAll('.vault-input[data-meter]').forEach((inp) => {
    inp.addEventListener('input', () => updateMeter(inp));
  });

  // keyboard shortcuts — full set (Esc back-stack, Ctrl+Tab paging, gallery/viewer/journal)
  window.addEventListener('keydown', (e) => {
    if (paletteOpen) {
      const command = e.ctrlKey || e.metaKey;
      const pk = e.key.toLowerCase();
      if (e.key === 'Escape') { e.preventDefault(); closePalette(true); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); setPaletteIndex(paletteIndex + 1); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); setPaletteIndex(paletteIndex - 1); return; }
      if (e.key === 'Enter') { e.preventDefault(); runPaletteItem(paletteItems[paletteIndex]); return; }
      if (e.key === 'Tab') { e.preventDefault(); const input = $('paletteInput'); if (input && input.focus) input.focus(); return; }
      if (command && pk === 'p') { e.preventDefault(); closePalette(true); return; }
      if (command && pk === 'l') { e.preventDefault(); runAction('lock'); return; }
      return;
    }
    if (notice?.open) { // the dialog owns the keyboard; locking still has to work
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') { e.preventDefault(); runAction('lock'); }
      return;
    }
    if (isHelpOpen()) {
      const command = e.ctrlKey || e.metaKey;
      const hk = e.key.toLowerCase();
      if (e.key === 'Escape' || (command && ['/', '?'].includes(e.key))) {
        e.preventDefault();
        hideHelp();
        return;
      }
      if (command && hk === 'p') {
        e.preventDefault();
        hideHelp();
        openPalette();
        return;
      }
      if (command && hk === 'l') {
        e.preventDefault();
        runAction('lock');
      }
      return;
    }

    if (!state.unlocked) return;

    // ---- Ctrl/Cmd shortcuts — work even while typing ----
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const k = e.key.toLowerCase();

      // Ctrl+Tab / Ctrl+Shift+Tab — cycle Vault <-> Journal only (no Settings)
      if (e.key === 'Tab') {
        e.preventDefault();
        cycleTabs(e.shiftKey ? -1 : 1);
        return;
      }
      if (viewerOpen() && (e.key === 'Tab' || ['1', '2', '3', 'k', 'f', 'g', 'i', 'n', ','].includes(k))) closeItemOverlay();
      if (k === '1') { e.preventDefault(); showVaultTab(); return; }
      if (k === '2') { e.preventDefault(); showJournalTab(); return; }
      if (k === '3') { e.preventDefault(); showSecretsTab(); return; }
      if (k === 'k' || k === 'f') { e.preventDefault(); focusSearch(); return; }
      if (k === 'p') { e.preventDefault(); openPalette(); return; }
      if (k === 'i') { e.preventDefault(); runAction('add-files'); return; }
      if (k === 'g') { e.preventDefault(); runAction('gallery'); return; }
      if (k === ',') { e.preventDefault(); runAction('settings'); return; }
      if (k === 'l') { e.preventDefault(); runAction('lock'); return; }
      if (k === 'n') {
        e.preventDefault();
        if (state.secretsTab) { $('secretsNewBtn').click(); return; }
        focusJournalEntry(); return;
      }
      if (k === 's') {
        if (state.secretsTab) { e.preventDefault(); if (secretEditing) saveSecret(); return; }
        if (state.journalTab) {
          e.preventDefault();
          saveCurrentJournalEntry();
          return;
        }
      }
      if (k === 'e') {
        // Ctrl+E — export: viewer item if open, else journal year if on journal, else no-op
        if (viewerOpen()) { e.preventDefault(); handleExport(); return; }
        if (state.journalTab) { e.preventDefault(); handleJournalExport(); return; }
      }
      if (k === '/' || k === '?') { e.preventDefault(); showHelp(); return; }
      if (viewerOpen() && ['=', '+', '-', '_', '0'].includes(e.key)) {
        e.preventDefault();
        viewerZoomBy(e.key === '0' ? 0 : e.key === '-' || e.key === '_' ? -1 : 1);
        return;
      }
      // Ctrl+PageUp/PageDown — journal year nav
      if (e.key === 'PageUp') {
        if (state.journalTab) { e.preventDefault(); changeJournalYear(-1); return; }
      }
      if (e.key === 'PageDown') {
        if (state.journalTab) { e.preventDefault(); changeJournalYear(1); return; }
      }
    }

    // ---- Esc back-stack — works even when typing (highest priority after Ctrl) ----
    if (e.key === 'Escape') {
      // viewer has top priority
      if (viewerOpen()) {
        e.preventDefault();
        if (document.fullscreenElement) { try { document.exitFullscreen(); } catch {} return; }
        closeItemOverlay();
        return;
      }
      if (state.galleryMode) { e.preventDefault(); toggleGallery(); return; }
      if (isSettingsOpen()) { e.preventDefault(); show('unlocked'); return; }
      if (state.lifeOpen) {
        const yp = $('journalYearProgress');
        if (yp && !yp.classList.contains('hidden')) { e.preventDefault(); toggleYearProgress(false); return; }
      }
      // clear search if focused or has query
      const ae = document.activeElement;
      const aeTag = (ae && ae.tagName || '').toLowerCase();
      if (aeTag === 'input' || aeTag === 'textarea') {
        if (ae.id === 'searchInput') { e.preventDefault(); clearSearch(); renderGrid(); ae.blur(); return; }
        if (ae.id === 'journalSearchInput') { e.preventDefault(); clearJournalSearch(true); return; }
        if (ae.id === 'secretsSearchInput') { e.preventDefault(); clearSecretsSearch(true); return; }
        if (ae.id === 'journalEntry') { e.preventDefault(); ae.blur(); return; }
        if (['secretsLabel', 'secretsUsername', 'secretsSecret', 'secretsUrl', 'secretsOtp', 'secretsNotes'].includes(ae.id)) { e.preventDefault(); ae.blur(); return; }
        if (['lifeDobIntro','lifeDobInput','lifeExpectancyInput'].includes(ae.id)) { e.preventDefault(); ae.blur(); if (state.lifeOpen) toggleYearProgress(false); return; }
      }
      if (state.searchQuery) { e.preventDefault(); clearSearch(); renderGrid(); return; }
      const jq = $('journalSearchInput');
      if (jq && jq.value.trim()) { e.preventDefault(); clearJournalSearch(false); return; }
      const sq2 = $('secretsSearchInput');
      if (state.secretsQuery || (sq2 && sq2.value.trim())) { e.preventDefault(); clearSecretsSearch(false); return; }
      return;
    }

    // Backspace as Back when not typing (laptop parity with Esc)
    if (e.key === 'Backspace') {
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || e.target.isContentEditable) return;
      if (viewerOpen() || state.galleryMode || isSettingsOpen()) {
        e.preventDefault();
        if (viewerOpen()) { if (!document.fullscreenElement) closeItemOverlay(); return; }
        if (state.galleryMode) { toggleGallery(); return; }
        if (isSettingsOpen()) { show('unlocked'); return; }
      }
    }

    // ---- no-input shortcuts (let typing through) ----
    const tag = (e.target.tagName || '').toLowerCase();
    const typing = (tag === 'input' && e.target.type !== 'range') || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;
    if (typing) {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        if (e.target.id === 'journalEntry') {
          e.preventDefault();
          saveCurrentJournalEntry();
          return;
        }
        if (['secretsLabel', 'secretsUsername', 'secretsSecret', 'secretsUrl', 'secretsOtp', 'secretsNotes'].includes(e.target.id)) {
          e.preventDefault(); saveSecret(); return;
        }
      }
      return;
    }

    // viewer open — arrow nav, f, zoom, space, delete (typing already returned)
    if (viewerOpen()) {
      if (viewerKey(e)) e.preventDefault();
      return;
    }

    // gallery Esc already handled in back-stack; g toggles
    if (e.key === 'g' || e.key === 'G') { e.preventDefault(); toggleGallery(); return; }

    // journal year nav: Alt+ArrowLeft / Alt+ArrowRight
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      if (e.key === 'ArrowLeft') {
        if (state.journalTab) { e.preventDefault(); changeJournalYear(-1); return; }
      }
      if (e.key === 'ArrowRight') {
        if (state.journalTab) { e.preventDefault(); changeJournalYear(1); return; }
      }
    }

    // journal/secrets saves via Ctrl+Enter handled in typing branch; non-typing fallback
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      if (state.secretsTab) { e.preventDefault(); if (secretEditing) saveSecret(); return; }
      if (state.journalTab) {
        e.preventDefault();
        saveCurrentJournalEntry();
        return;
      }
    }
  });

  ['pointermove', 'keydown', 'click', 'wheel'].forEach((ev) =>
    window.addEventListener(ev, resetIdle, { passive: true }));

  // titlebar becomes frosted glass when scrolling the unlocked vault down
  let _scrollTicking = false;
  const SCROLL_GLASS = 8; // px threshold before the bar turns opaque
  window.addEventListener('scroll', () => {
    if (!_scrollTicking) {
      requestAnimationFrame(() => {
        document.body.classList.toggle('scrolled', window.scrollY > SCROLL_GLASS);
        _scrollTicking = false;
      });
      _scrollTicking = true;
    }
  }, { passive: true });
}

// ---- boot ----
async function boot() {
  wire();
  renderIdlePills();
  renderThemePills();
  renderFontPills();
  renderBgPills();
  renderGroups();
  renderMotionPills();
  renderShieldSwitch();
  renderGalleryPills();
  renderSecretGenEstimate();
  renderJournalPrompt(0);
  setMoodSelection('');
  setSecretCategory('login');
  applyTheme(themeChoice());
  applyFont(fontChoice());
  applyChrome(chromeChoice());
  configureAsciiMotion(reducedMotion);
  applyMotion();
  applyShield();
  ensureIO();
  mountBackground();
  if (!window.vaultAPI) {
    // The page only runs inside the desktop app: window.vaultAPI is injected by
    // preload.js (Electron-only). A plain browser serving the same files via the
    // dev server has no bridge — explain that instead of a cryptic TypeError.
    show('welcome');
    console.warn('[vault] window.vaultAPI missing — this page only runs inside the My Vault desktop app');
    toast('this page only works inside the My Vault desktop app. open the app, not a browser.');
    return;
  }
  const last = await window.vaultAPI.getLastPath();
  if (last && (await tryLoad(last, true))) return;
  show('welcome');
  console.debug('[vault] boot ok — welcome screen');
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      console.debug('[vault] fonts loaded:',
        document.fonts.check('italic 16px "DM Serif Display"'),
        document.fonts.check('16px "Cormorant Garamond"'),
        document.fonts.check('16px "JetBrains Mono"'));
    });
  }
}

boot().catch((err) => {
  console.error(err);
  toast("something went wrong starting the vault. " + err.message);
});

// minimal test surface for the browser-based integration harness
// (same module instance — importing this URL again returns these without re-running boot)
export { state, handleFiles, openItem, lock, populateGallery };
