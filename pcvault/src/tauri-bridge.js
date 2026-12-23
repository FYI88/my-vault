// tauri-bridge.js — exposes the same `window.vaultAPI` contract the renderer
// expects, backed by Tauri's invoke() instead of Electron's preload.
//
// Loaded only by the Tauri build (before renderer.js). In Electron the preload
// script already defines window.vaultAPI; in a plain browser neither exists and
// the renderer shows its friendly "open the app" toast.
//
// Reads come back from Rust as raw IPC bytes (ArrayBuffer); writes, photos and
// custom backgrounds travel as base64 strings because Tauri's JSON IPC
// serializes JSON arrays horribly for large Uint8Arrays.
(function () {
  'use strict';
  if (window.vaultAPI || !window.__TAURI__ || !window.__TAURI__.core) return;
  const { invoke } = window.__TAURI__.core;
  const tauriWindow = window.__TAURI__.window && window.__TAURI__.window.getCurrentWindow
    ? window.__TAURI__.window.getCurrentWindow()
    : null;

  // Uint8Array <-> base64 (browser-safe, no atob/btoa stack limits for big files)
  function bytesToB64(bytes) {
    const view = bytes instanceof Uint8Array
      ? bytes
      : new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < view.length; i += chunk) {
      bin += String.fromCharCode.apply(null, view.subarray(i, i + chunk));
    }
    return btoa(bin);
  }
  function b64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function toBytes(value) {
    if (value instanceof Uint8Array) return value;
    if (value instanceof ArrayBuffer) return new Uint8Array(value);
    if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    if (typeof value === 'string') return b64ToBytes(value);
    if (Array.isArray(value)) return Uint8Array.from(value);
    return new Uint8Array(0);
  }

  window.vaultAPI = {
    copySecret: (text) => invoke('copy_secret', { text }),
    clearCopiedSecret: () => invoke('clear_copied_secret'),
    pickFolder: () => invoke('pick_folder'),
    pickVaultFile: () => invoke('pick_vault_file'),
    pickFiles: () => invoke('pick_files'),
    importFileSize: (p) => invoke('import_file_size', { filePath: p }),
    saveCopyAs: (suggestedName) => invoke('save_copy_as', { suggestedName }),
    saveFileAs: (suggestedName) => invoke('save_file_as', { suggestedName }),
    writeFile: (p, bytes) => invoke('write_file', { filePath: p, bytesB64: bytesToB64(bytes) }),
    readFile: async (p) => toBytes(await invoke('read_file', { filePath: p })),
    openIndexed: (p) => invoke('open_indexed', { filePath: p }),
    readRecordChunk: async (token, id, offset, length) => toBytes(
      await invoke('read_record_chunk', { token, id, offset, length }),
    ),
    saveIndexed: (token, manifest, records) => invoke('save_indexed', {
      token,
      manifest,
      records: (records || []).map((record) => {
        const out = { metadata: record.metadata };
        if (record.photo !== undefined) out.photoB64 = bytesToB64(record.photo);
        return out;
      }),
    }),
    writeFileAtomic: (p, bytes) => invoke('write_file_atomic', { filePath: p, bytesB64: bytesToB64(bytes) }),
    writeManifestAtomic: (p, manifest) => invoke('write_manifest_atomic', { filePath: p, manifest }),
    copyFile: (src, dst) => invoke('copy_file', { src, dst }),
    reveal: (p) => invoke('reveal', { filePath: p }),
    isDir: (p) => invoke('is_dir', { p }),
    exists: (p) => invoke('exists', { p }),
    getLastPath: () => invoke('get_last_path'),
    forgetPath: () => invoke('forget_path'),

    // Custom lock-screen background (image/video).
    pickBackground: () => invoke('pick_background'),
    clearBackground: () => invoke('clear_background'),
    getBackground: async () => {
      const info = await invoke('get_background');
      if (!info) return null;
      return { kind: info.kind, name: info.name, bytes: b64ToBytes(info.bytesB64 || '') };
    },

    // Delete originals after verified import (Settings → Originals).
    confirmDeleteOriginals: (files) => invoke('confirm_delete_originals', { files }),
    deleteOriginals: (paths) => invoke('delete_originals', { paths }),

    // Screenshot shield (Settings → Privacy).
    setShield: (on) => invoke('set_shield', { on: !!on }),

    // Frameless window controls (the page draws its own traffic lights).
    windowControls: {
      minimize: () => (tauriWindow ? tauriWindow.minimize() : Promise.resolve()),
      toggleMaximize: () => (tauriWindow ? tauriWindow.toggleMaximize() : Promise.resolve()),
      close: () => (tauriWindow ? tauriWindow.close() : Promise.resolve()),
      getState: async () => {
        if (!tauriWindow) return { maximized: false, focused: document.hasFocus() };
        const [maximized, focused] = await Promise.all([
          tauriWindow.isMaximized().catch(() => false),
          tauriWindow.isFocused().catch(() => document.hasFocus()),
        ]);
        return { maximized: !!maximized, focused: !!focused };
      },
      onMaximized: (cb) => {
        if (!tauriWindow || typeof tauriWindow.onResized !== 'function') return;
        tauriWindow.onResized(async () => {
          try {
            const maximized = await tauriWindow.isMaximized();
            cb(!!maximized);
          } catch (e) { /* window may be gone */ }
        }).catch(() => {});
      },
      onFocus: (cb) => {
        if (!tauriWindow || typeof tauriWindow.onFocusChanged !== 'function') return;
        tauriWindow.onFocusChanged((event) => {
          cb(!!(event && event.payload));
        }).catch(() => {});
      },
    },
  };

  // ---- manual titlebar drag -------------------------------------------------
  // Tauri's injected drag.js would also act on data-tauri-drag-region and fire
  // its own double-click maximize, which double-toggles with renderer.js's
  // dblclick handler. Drop the attribute and drive the window ourselves:
  // mousedown detail 1 starts the OS move loop, detail 2 toggles maximize once
  // (the capture listener below swallows the follow-up dblclick event).
  function initTitlebar() {
    const titlebar = document.getElementById('titlebar');
    if (!titlebar) return;
    titlebar.removeAttribute('data-tauri-drag-region');
    let suppressDblClick = false;
    titlebar.addEventListener('dblclick', (e) => {
      if (!suppressDblClick) return;
      suppressDblClick = false;
      e.preventDefault();
      e.stopImmediatePropagation();
    }, true);
    titlebar.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || !tauriWindow) return;
      const target = e.target;
      if (target && typeof target.closest === 'function'
        && target.closest('button, a, input, select, textarea, [role="button"], [data-no-drag]')) return;
      if (e.detail === 1) {
        e.preventDefault();
        tauriWindow.startDragging().catch(() => {});
      } else if (e.detail === 2) {
        e.preventDefault();
        suppressDblClick = true;
        setTimeout(() => { suppressDblClick = false; }, 500);
        tauriWindow.toggleMaximize().catch(() => {});
      }
    });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTitlebar, { once: true });
  } else {
    initTitlebar();
  }
})();
