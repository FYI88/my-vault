//! Tauri backend for My Vault.
//!
//! Mirrors the Electron main process (`main.js`) IPC surface 1:1 so the
//! renderer (`src/renderer.js`) works unchanged through the same
//! `window.vaultAPI` contract, backed by `__TAURI__.core.invoke` instead of
//! `ipcRenderer.invoke`.
//!
//! Security model (same as Electron): the renderer is treated as compromised.
//! Every path it can hand us must have been minted by one of our own dialogs
//! (or derived from the folder it picked). Nothing else reaches the filesystem.
//! All commands are marked with `#[tauri::command]` and only the ones listed in
//! `capabilities/default.json` are exposed.

use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use indexmap::IndexMap;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::collections::HashSet;
use std::fs::{self, File, OpenOptions};
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Component, Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::ipc::Response;
use tauri::{AppHandle, Manager, RunEvent, State};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind, MessageDialogResult};
use tauri_plugin_opener::OpenerExt;
use uuid::Uuid;

// ---- limits (same as Electron vault-store.js) ------------------------------

const CHUNK_BYTES: u64 = 4 * 1024 * 1024;
const MAX_RECORDS: usize = 100_000;
const MAX_JSON_BYTES: u64 = 8 * 1024 * 1024;
const MAX_INDEX_BYTES: u64 = 128 * 1024 * 1024;
const MAX_SAFE_INTEGER: u64 = 9_007_199_254_740_991;
const MAX_READER_BYTES: u64 = (i32::MAX as u64) - 1; // 2 GiB - 1, matches JS 2 ** 31 - 1

const CLIPBOARD_TTL_SECS: u64 = 30;
const CLIPBOARD_MAX_RETRIES: u32 = 60;

fn invalid() -> String {
    "VAULT_INVALID: invalid or truncated vault".into()
}
fn changed() -> String {
    "VAULT_CHANGED: vault changed on disk; reopen it before continuing".into()
}

// ---- path normalization ----------------------------------------------------

/// Collapse separators and `.` without touching the filesystem. Matches the
/// intent of Electron's `path.normalize()` for the trusted-path comparisons.
fn normalize_path(path: &Path) -> PathBuf {
    let mut out = PathBuf::new();
    for component in path.components() {
        if matches!(component, Component::CurDir) {
            continue;
        }
        out.push(component.as_os_str());
    }
    out
}

fn path_key(p: &str) -> Option<PathBuf> {
    if p.is_empty() {
        return None;
    }
    Some(normalize_path(Path::new(p)))
}

fn same_path(a: &str, b: &Path) -> bool {
    let Some(ka) = path_key(a) else {
        return false;
    };
    let bs = b.to_string_lossy();
    let Some(kb) = path_key(&bs) else {
        return false;
    };
    ka == kb
}

fn same_path_buf(a: &Path, b: &Path) -> bool {
    if a.as_os_str().is_empty() || b.as_os_str().is_empty() {
        return false;
    }
    normalize_path(a) == normalize_path(b)
}

/// Absolute lexical resolution (`path.resolve`) for the vault-file guard in
/// delete-originals. Does not follow symlinks, matching Electron.
fn absolute_normalized(path: &Path) -> PathBuf {
    let absolute = if path.is_absolute() {
        path.to_path_buf()
    } else {
        std::env::current_dir()
            .map(|dir| dir.join(path))
            .unwrap_or_else(|_| path.to_path_buf())
    };
    let mut out = PathBuf::new();
    for component in absolute.components() {
        match component {
            Component::CurDir => {}
            Component::ParentDir => {
                out.pop();
            }
            other => out.push(other.as_os_str()),
        }
    }
    out
}

// ---- clipboard (Windows) ---------------------------------------------------

#[cfg(windows)]
mod clip_os {
    use std::ffi::c_void;
    use std::ptr;
    use std::thread;
    use std::time::Duration;
    use windows_sys::Win32::Foundation::{GlobalFree, HANDLE, HWND};
    use windows_sys::Win32::System::DataExchange::{
        CloseClipboard, EmptyClipboard, GetClipboardData, OpenClipboard, SetClipboardData,
    };
    use windows_sys::Win32::System::Memory::{
        GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE,
    };
    use windows_sys::Win32::System::Ole::CF_UNICODETEXT;

    fn open() -> Result<(), String> {
        for attempt in 0..20 {
            let ok = unsafe { OpenClipboard(ptr::null_mut::<c_void>() as HWND) };
            if ok != 0 {
                return Ok(());
            }
            if attempt < 19 {
                thread::sleep(Duration::from_millis(10));
            }
        }
        Err("clipboard unavailable".into())
    }

    pub fn write_text(text: &str) -> Result<(), String> {
        let wide: Vec<u16> = text.encode_utf16().chain(std::iter::once(0)).collect();
        let byte_len = wide.len() * 2;
        open()?;
        let result = (|| -> Result<(), String> {
            let ok = unsafe { EmptyClipboard() };
            if ok == 0 {
                return Err("clipboard unavailable".into());
            }
            let hmem = unsafe { GlobalAlloc(GMEM_MOVEABLE, byte_len) };
            if hmem.is_null() {
                return Err("clipboard allocation failed".into());
            }
            let ptr = unsafe { GlobalLock(hmem) };
            if ptr.is_null() {
                unsafe { GlobalFree(hmem) };
                return Err("clipboard lock failed".into());
            }
            unsafe {
                ptr::copy_nonoverlapping(wide.as_ptr() as *const u8, ptr as *mut u8, byte_len);
                GlobalUnlock(hmem);
            }
            let set = unsafe { SetClipboardData(CF_UNICODETEXT as u32, hmem as HANDLE) };
            if set.is_null() {
                unsafe { GlobalFree(hmem) };
                return Err("clipboard write failed".into());
            }
            Ok(())
        })();
        unsafe { CloseClipboard() };
        result
    }

    pub fn read_text() -> Result<String, String> {
        open()?;
        let result = (|| -> Result<String, String> {
            let handle = unsafe { GetClipboardData(CF_UNICODETEXT as u32) };
            if handle.is_null() {
                return Ok(String::new());
            }
            let ptr = unsafe { GlobalLock(handle) };
            if ptr.is_null() {
                return Err("clipboard lock failed".into());
            }
            let mut len = 0usize;
            unsafe {
                let p = ptr as *const u16;
                while *p.add(len) != 0 {
                    len += 1;
                    if len > 128 * 1024 * 1024 {
                        break;
                    }
                }
            }
            let slice = unsafe { std::slice::from_raw_parts(ptr as *const u16, len) };
            let text = String::from_utf16_lossy(slice);
            unsafe { GlobalUnlock(handle) };
            Ok(text)
        })();
        unsafe { CloseClipboard() };
        result
    }

    pub fn clear() -> Result<(), String> {
        open()?;
        let ok = unsafe { EmptyClipboard() };
        unsafe { CloseClipboard() };
        if ok == 0 {
            Err("clipboard clear failed".into())
        } else {
            Ok(())
        }
    }
}

#[cfg(not(windows))]
mod clip_os {
    pub fn write_text(_text: &str) -> Result<(), String> {
        Err("clipboard unavailable".into())
    }
    pub fn read_text() -> Result<String, String> {
        Ok(String::new())
    }
    pub fn clear() -> Result<(), String> {
        Ok(())
    }
}

fn clipboard_hash(text: &str) -> String {
    use sha2::{Digest, Sha256};
    use std::fmt::Write as _;
    let digest = Sha256::digest(text.as_bytes());
    let mut out = String::with_capacity(digest.len() * 2);
    for b in digest.iter() {
        let _ = write!(&mut out, "{:02x}", b);
    }
    out
}

// ---- state -----------------------------------------------------------------

#[derive(Clone, PartialEq, Eq)]
struct Fingerprint {
    dev: u64,
    ino: u64,
    size: u64,
    mtime: u128,
    ctime: u128,
}

#[cfg(windows)]
fn fingerprint_of(md: &fs::Metadata) -> Fingerprint {
    use std::os::windows::fs::MetadataExt;
    Fingerprint {
        dev: md.file_attributes() as u64,
        ino: 0,
        size: md.len(),
        mtime: (md.last_write_time() as u128) * 100,
        ctime: (md.creation_time() as u128) * 100,
    }
}

#[cfg(not(windows))]
fn fingerprint_of(md: &fs::Metadata) -> Fingerprint {
    use std::os::unix::fs::MetadataExt;
    Fingerprint {
        dev: md.dev() as u64,
        ino: md.ino() as u64,
        size: md.len(),
        mtime: (md.mtime() as i128 * 1_000_000_000 + md.mtime_nsec() as i128) as u128,
        ctime: (md.ctime() as i128 * 1_000_000_000 + md.ctime_nsec() as i128) as u128,
    }
}

struct RecordEntry {
    metadata: Value,
    offset: u64,
    length: u64,
}

struct ActiveVault {
    token: String,
    path: PathBuf,
    manifest: Value,
    records: IndexMap<String, RecordEntry>,
    size: u64,
    fingerprint: Fingerprint,
}

struct StoreState {
    active: Option<ActiveVault>,
}

struct ClipState {
    digest: Option<String>,
    generation: u64,
    retries: u32,
}

struct Inner {
    vault_path: Mutex<Option<PathBuf>>,
    last_copy_dst: Mutex<Option<PathBuf>>,
    last_export_dst: Mutex<Option<PathBuf>>,
    allowed_import_paths: Mutex<HashSet<PathBuf>>,
    confirmed_delete_paths: Mutex<Vec<PathBuf>>,
    bg_file_path: Mutex<Option<PathBuf>>,
    store: Mutex<StoreState>,
    clipboard: Mutex<ClipState>,
}

#[derive(Clone)]
struct VaultState {
    inner: Arc<Inner>,
}

impl Default for VaultState {
    fn default() -> Self {
        Self {
            inner: Arc::new(Inner {
                vault_path: Mutex::new(None),
                last_copy_dst: Mutex::new(None),
                last_export_dst: Mutex::new(None),
                allowed_import_paths: Mutex::new(HashSet::new()),
                confirmed_delete_paths: Mutex::new(Vec::new()),
                bg_file_path: Mutex::new(None),
                store: Mutex::new(StoreState { active: None }),
                clipboard: Mutex::new(ClipState {
                    digest: None,
                    generation: 0,
                    retries: 0,
                }),
            }),
        }
    }
}

fn lock<T>(mutex: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

// ---- settings --------------------------------------------------------------

fn settings_file(app: &AppHandle) -> PathBuf {
    app.path()
        .app_config_dir()
        .map(|dir| dir.join("settings.json"))
        .unwrap_or_else(|_| PathBuf::from("settings.json"))
}

fn read_settings_map(app: &AppHandle) -> Map<String, Value> {
    let raw = fs::read_to_string(settings_file(app)).ok();
    match raw.and_then(|s| serde_json::from_str::<Value>(&s).ok()) {
        Some(Value::Object(map)) => map,
        _ => Map::new(),
    }
}

fn setting_string(map: &Map<String, Value>, keys: &[&str]) -> Option<String> {
    for key in keys {
        if let Some(Value::String(value)) = map.get(*key) {
            if !value.is_empty() {
                return Some(value.clone());
            }
        }
    }
    None
}

fn load_settings(app: &AppHandle, state: &VaultState) {
    let map = read_settings_map(app);
    if let Some(path) = setting_string(&map, &["vault_path", "vaultPath"]) {
        *lock(&state.inner.vault_path) = Some(PathBuf::from(path));
    }
    if let Some(path) = setting_string(&map, &["bg_file", "bgFile"]) {
        *lock(&state.inner.bg_file_path) = Some(PathBuf::from(path));
    }
}

fn save_settings(app: &AppHandle, state: &VaultState) {
    let mut map = read_settings_map(app);
    let vault = lock(&state.inner.vault_path).clone();
    let bg = lock(&state.inner.bg_file_path).clone();
    map.remove("vaultPath");
    map.remove("bgFile");
    map.insert(
        "vault_path".into(),
        vault
            .map(|p| Value::String(p.to_string_lossy().into_owned()))
            .unwrap_or(Value::Null),
    );
    map.insert(
        "bg_file".into(),
        bg.map(|p| Value::String(p.to_string_lossy().into_owned()))
            .unwrap_or(Value::Null),
    );
    let file = settings_file(app);
    if let Some(dir) = file.parent() {
        let _ = fs::create_dir_all(dir);
    }
    let _ = fs::write(
        file,
        serde_json::to_string(&Value::Object(map)).unwrap_or_default(),
    );
}

// ---- clipboard expiry ------------------------------------------------------

fn try_clear_matching(expected: &str) -> Result<bool, String> {
    let current = clip_os::read_text()?;
    if clipboard_hash(&current) != expected {
        return Ok(false);
    }
    clip_os::clear()?;
    let after = clip_os::read_text()?;
    if clipboard_hash(&after) == expected {
        return Err("clipboard clear did not take effect".into());
    }
    Ok(true)
}

fn clear_secret_if_owned(inner: &Arc<Inner>, generation: u64) {
    let retry = {
        let mut st = lock(&inner.clipboard);
        if st.generation != generation {
            return;
        }
        let Some(expected) = st.digest.clone() else {
            return;
        };
        match try_clear_matching(&expected) {
            Ok(_) => {
                st.digest = None;
                st.retries = 0;
                false
            }
            Err(_) => {
                if st.retries < CLIPBOARD_MAX_RETRIES {
                    st.retries += 1;
                    true
                } else {
                    false
                }
            }
        }
    };
    if retry {
        let inner = inner.clone();
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_secs(1));
            clear_secret_if_owned(&inner, generation);
        });
    }
}

fn clear_copied_secret_now(inner: &Arc<Inner>) {
    let (generation, retry) = {
        let mut st = lock(&inner.clipboard);
        st.generation = st.generation.wrapping_add(1);
        let generation = st.generation;
        let Some(expected) = st.digest.clone() else {
            return;
        };
        match try_clear_matching(&expected) {
            Ok(_) => {
                st.digest = None;
                st.retries = 0;
                (generation, false)
            }
            Err(_) => {
                if st.retries < CLIPBOARD_MAX_RETRIES {
                    st.retries += 1;
                    (generation, true)
                } else {
                    (generation, false)
                }
            }
        }
    };
    if retry {
        let inner = inner.clone();
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_secs(1));
            clear_secret_if_owned(&inner, generation);
        });
    }
}

fn clear_copied_secret_once(inner: &Arc<Inner>) {
    let mut st = lock(&inner.clipboard);
    if let Some(expected) = st.digest.clone() {
        if try_clear_matching(&expected).is_ok() {
            st.digest = None;
            st.retries = 0;
        }
    }
}

// ---- vault store (port of vault-store.js) ----------------------------------

fn read_exact_bytes(file: &mut File, buf: &mut [u8]) -> Result<(), String> {
    let mut read = 0usize;
    while read < buf.len() {
        match file.read(&mut buf[read..]) {
            Ok(0) => return Err(invalid()),
            Ok(n) => read += n,
            Err(e) if e.kind() == std::io::ErrorKind::Interrupted => continue,
            Err(e) => return Err(e.to_string()),
        }
    }
    Ok(())
}

fn read_at(file: &mut File, position: u64, buf: &mut [u8]) -> Result<(), String> {
    file.seek(SeekFrom::Start(position))
        .map_err(|e| e.to_string())?;
    read_exact_bytes(file, buf)
}

fn parse_object(bytes: &[u8]) -> Result<Value, String> {
    let value: Value = serde_json::from_slice(bytes).map_err(|_| invalid())?;
    if !value.is_object() {
        return Err(invalid());
    }
    Ok(value)
}

fn record_id(metadata: &Value) -> Result<String, String> {
    let obj = metadata.as_object().ok_or_else(invalid)?;
    let id = obj.get("id").and_then(Value::as_str).unwrap_or("");
    if id.is_empty() {
        return Err(invalid());
    }
    Ok(id.to_string())
}

fn record_length(metadata: &Value) -> Result<u64, String> {
    let obj = metadata.as_object().ok_or_else(invalid)?;
    match obj.get("photoLen") {
        None => Ok(0),
        Some(Value::Number(n)) => {
            let Some(v) = n.as_u64() else {
                return Err(invalid());
            };
            if v > MAX_SAFE_INTEGER {
                return Err(invalid());
            }
            Ok(v)
        }
        Some(_) => Err(invalid()),
    }
}

fn json_bytes(value: &Value) -> Result<Vec<u8>, String> {
    let bytes = serde_json::to_vec(value).map_err(|_| invalid())?;
    if bytes.is_empty() || bytes.len() as u64 > MAX_JSON_BYTES {
        return Err(invalid());
    }
    Ok(bytes)
}

fn check_file_raw(path: &Path, expected: &Fingerprint, handle: &File) -> Result<(), String> {
    let opened = handle.metadata().map_err(|e| e.to_string())?;
    let current = fs::metadata(path).map_err(|e| e.to_string())?;
    if &fingerprint_of(&opened) != expected || &fingerprint_of(&current) != expected {
        return Err(changed());
    }
    Ok(())
}

fn check_file(entry: &ActiveVault, handle: &File) -> Result<(), String> {
    check_file_raw(&entry.path, &entry.fingerprint, handle)
}

fn index_file(file_path: &Path) -> Result<ActiveVault, String> {
    let mut handle = File::open(file_path).map_err(|e| e.to_string())?;
    let stat = handle.metadata().map_err(|e| e.to_string())?;
    let size = stat.len();
    if size < 12 || !stat.is_file() {
        return Err(invalid());
    }
    let mut prefix = [0u8; 12];
    read_at(&mut handle, 0, &mut prefix)?;
    if &prefix[0..4] != b"CVLT" || u32::from_le_bytes([prefix[4], prefix[5], prefix[6], prefix[7]]) != 1
    {
        return Err(invalid());
    }
    let header_length = u32::from_le_bytes([prefix[8], prefix[9], prefix[10], prefix[11]]) as u64;
    if header_length > MAX_JSON_BYTES || header_length > size - 12 {
        return Err(invalid());
    }
    let mut header = vec![0u8; header_length as usize];
    read_at(&mut handle, 12, &mut header)?;
    let manifest = parse_object(&header)?;

    let mut offset = 12 + header_length;
    let mut index_bytes = header_length;
    let mut records: IndexMap<String, RecordEntry> = IndexMap::new();
    while offset < size {
        if size - offset < 4 || records.len() >= MAX_RECORDS {
            return Err(invalid());
        }
        let mut len_buf = [0u8; 4];
        read_at(&mut handle, offset, &mut len_buf)?;
        let length = u32::from_le_bytes(len_buf) as u64;
        offset += 4;
        index_bytes += length;
        if length > MAX_JSON_BYTES || index_bytes > MAX_INDEX_BYTES || length > size - offset {
            return Err(invalid());
        }
        let mut meta_bytes = vec![0u8; length as usize];
        read_at(&mut handle, offset, &mut meta_bytes)?;
        let metadata = parse_object(&meta_bytes)?;
        // Payload bytes belong after the JSON, never inside attacker-controlled JSON.
        if metadata
            .as_object()
            .map(|m| m.contains_key("photo"))
            .unwrap_or(true)
        {
            return Err(invalid());
        }
        let id = record_id(&metadata)?;
        let payload_length = record_length(&metadata)?;
        offset += length;
        if payload_length > size - offset || records.contains_key(&id) {
            return Err(invalid());
        }
        records.insert(
            id,
            RecordEntry {
                metadata,
                offset,
                length: payload_length,
            },
        );
        offset += payload_length;
    }

    let entry = ActiveVault {
        token: Uuid::new_v4().to_string(),
        path: file_path.to_path_buf(),
        manifest,
        records,
        size,
        fingerprint: fingerprint_of(&stat),
    };
    check_file(&entry, &handle)?;
    Ok(entry)
}

#[derive(Serialize)]
struct OpenResponse {
    token: String,
    manifest: Value,
    items: Vec<Value>,
    #[serde(rename = "byteLength")]
    byte_length: u64,
}

#[derive(Serialize)]
struct SaveResponse {
    #[serde(rename = "byteLength")]
    byte_length: u64,
}

#[derive(Deserialize)]
struct SaveRecord {
    metadata: Value,
    #[serde(rename = "photoB64", alias = "photo_b64", default)]
    photo_b64: Option<String>,
}

struct RecordPos {
    offset: u64,
    length: u64,
}

struct NextRecord {
    metadata: Value,
    json: Vec<u8>,
    photo: Option<Vec<u8>>,
    previous: Option<RecordPos>,
    length: u64,
    offset: u64,
}

fn open_indexed_impl(inner: &Inner, file_path: &str) -> Result<OpenResponse, String> {
    let trusted = lock(&inner.vault_path).clone();
    let Some(vault) = trusted else {
        return Err("forbidden path".into());
    };
    if !same_path(file_path, &vault) {
        return Err("forbidden path".into());
    }
    let mut store = lock(&inner.store);
    store.active = None;
    let entry = index_file(&vault)?;
    let response = OpenResponse {
        token: entry.token.clone(),
        manifest: entry.manifest.clone(),
        items: entry
            .records
            .values()
            .map(|r| r.metadata.clone())
            .collect(),
        byte_length: entry.size,
    };
    store.active = Some(entry);
    Ok(response)
}

fn read_record_chunk_impl(
    inner: &Inner,
    token: &str,
    id: &str,
    offset: u64,
    length: u64,
) -> Result<Response, String> {
    let trusted = lock(&inner.vault_path).clone();
    let store = lock(&inner.store);
    let entry = store
        .active
        .as_ref()
        .ok_or_else(|| "invalid vault session".to_string())?;
    if token != entry.token {
        return Err("invalid vault session".into());
    }
    let trusted_ok = trusted
        .as_ref()
        .map(|v| same_path_buf(&entry.path, v))
        .unwrap_or(false);
    if !trusted_ok {
        return Err("forbidden path".into());
    }
    let record = entry
        .records
        .get(id)
        .ok_or_else(|| "unknown vault record".to_string())?;
    if offset > record.length || length < 1 || length > CHUNK_BYTES {
        return Err("invalid payload range".into());
    }
    let to_read = std::cmp::min(length, record.length - offset);
    let mut handle = File::open(&entry.path).map_err(|e| e.to_string())?;
    check_file(entry, &handle)?;
    let mut bytes = vec![0u8; to_read as usize];
    if to_read > 0 {
        read_at(&mut handle, record.offset + offset, &mut bytes)?;
    }
    check_file(entry, &handle)?;
    Ok(Response::new(bytes))
}

fn save_indexed_impl(
    inner: &Inner,
    token: &str,
    manifest: Value,
    records: Vec<SaveRecord>,
) -> Result<SaveResponse, String> {
    let trusted = lock(&inner.vault_path).clone();
    let mut store = lock(&inner.store);
    let entry = store
        .active
        .as_ref()
        .ok_or_else(|| "invalid vault session".to_string())?;
    if token != entry.token {
        return Err("invalid vault session".into());
    }
    let trusted_ok = trusted
        .as_ref()
        .map(|v| same_path_buf(&entry.path, v))
        .unwrap_or(false);
    if !trusted_ok {
        return Err("forbidden path".into());
    }
    if !manifest.is_object() || records.len() > MAX_RECORDS {
        return Err(invalid());
    }
    let header = json_bytes(&manifest)?;
    let mut next: IndexMap<String, NextRecord> = IndexMap::new();
    let mut index_bytes = header.len() as u64;
    for part in records {
        let metadata = part.metadata;
        let meta_obj = metadata.as_object().ok_or_else(invalid)?;
        if meta_obj.contains_key("photo") {
            return Err(invalid());
        }
        let id = record_id(&metadata)?;
        if next.contains_key(&id) {
            return Err(invalid());
        }
        let length = record_length(&metadata)?;
        let json = json_bytes(&metadata)?;
        index_bytes += json.len() as u64;
        if index_bytes > MAX_INDEX_BYTES {
            return Err(invalid());
        }
        let previous = entry.records.get(&id).map(|r| RecordPos {
            offset: r.offset,
            length: r.length,
        });
        let photo = match part.photo_b64 {
            Some(b64) => {
                let bytes = BASE64.decode(b64.as_bytes()).map_err(|_| invalid())?;
                if bytes.len() as u64 != length {
                    return Err(invalid());
                }
                Some(bytes)
            }
            None => match &previous {
                Some(prev) if prev.length == length => None,
                _ => return Err("unknown or changed vault record".into()),
            },
        };
        next.insert(
            id,
            NextRecord {
                metadata,
                json,
                photo,
                previous,
                length,
                offset: 0,
            },
        );
    }

    let entry_path = entry.path.clone();
    let entry_fingerprint = entry.fingerprint.clone();
    let tmp = PathBuf::from(format!(
        "{}.tmp-{}",
        entry_path.to_string_lossy(),
        Uuid::new_v4()
    ));
    let mut created = false;
    let result: Result<u64, String> = (|| {
        let mut source = File::open(&entry_path).map_err(|e| e.to_string())?;
        check_file_raw(&entry_path, &entry_fingerprint, &source)?;
        let mut destination = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&tmp)
            .map_err(|e| e.to_string())?;
        created = true;

        let mut prefix = Vec::with_capacity(12 + header.len());
        prefix.extend_from_slice(b"CVLT");
        prefix.extend_from_slice(&1u32.to_le_bytes());
        prefix.extend_from_slice(&(header.len() as u32).to_le_bytes());
        prefix.extend_from_slice(&header);
        destination
            .write_all(&prefix)
            .map_err(|e| e.to_string())?;
        let mut position = prefix.len() as u64;

        let mut copy_buffer = vec![0u8; CHUNK_BYTES as usize];
        for record in next.values_mut() {
            destination
                .write_all(&(record.json.len() as u32).to_le_bytes())
                .map_err(|e| e.to_string())?;
            destination
                .write_all(&record.json)
                .map_err(|e| e.to_string())?;
            position += 4 + record.json.len() as u64;
            record.offset = position;
            if let Some(photo) = &record.photo {
                destination
                    .write_all(photo)
                    .map_err(|e| e.to_string())?;
                position += photo.len() as u64;
            } else {
                let previous = record.previous.as_ref().ok_or_else(invalid)?;
                source
                    .seek(SeekFrom::Start(previous.offset))
                    .map_err(|e| e.to_string())?;
                let mut remaining = record.length;
                while remaining > 0 {
                    let want = std::cmp::min(CHUNK_BYTES, remaining) as usize;
                    read_exact_bytes(&mut source, &mut copy_buffer[..want])?;
                    destination
                        .write_all(&copy_buffer[..want])
                        .map_err(|e| e.to_string())?;
                    remaining -= want as u64;
                    position += want as u64;
                }
            }
        }
        destination.sync_all().map_err(|e| e.to_string())?;
        check_file_raw(&entry_path, &entry_fingerprint, &source)?;
        drop(destination);
        drop(source);
        // Detect replacement of the path before committing our new snapshot.
        let current = fs::metadata(&entry_path).map_err(|e| e.to_string())?;
        if fingerprint_of(&current) != entry_fingerprint {
            return Err(changed());
        }
        fs::rename(&tmp, &entry_path).map_err(|e| e.to_string())?;
        Ok(position)
    })();
    let position = match result {
        Ok(position) => position,
        Err(error) => {
            if created {
                let _ = fs::remove_file(&tmp);
            }
            return Err(error);
        }
    };
    let stat = fs::metadata(&entry_path).map_err(|e| e.to_string())?;
    let new_records: IndexMap<String, RecordEntry> = next
        .into_iter()
        .map(|(id, r)| {
            (
                id,
                RecordEntry {
                    metadata: r.metadata,
                    offset: r.offset,
                    length: r.length,
                },
            )
        })
        .collect();
    let entry_mut = store.active.as_mut().ok_or_else(|| invalid())?;
    entry_mut.manifest = manifest;
    entry_mut.size = position;
    entry_mut.fingerprint = fingerprint_of(&stat);
    entry_mut.records = new_records;
    Ok(SaveResponse {
        byte_length: position,
    })
}

fn write_manifest_to_tmp(file_path: &Path, tmp: &Path, header: &[u8]) -> Result<(), String> {
    let mut source = File::open(file_path).map_err(|e| e.to_string())?;
    let size = source.metadata().map_err(|e| e.to_string())?.len();
    let mut prefix = [0u8; 12];
    let mut read = 0usize;
    while read < 12 {
        let n = source
            .read(&mut prefix[read..])
            .map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        read += n;
    }
    if read != 12
        || &prefix[0..4] != b"CVLT"
        || u32::from_le_bytes([prefix[4], prefix[5], prefix[6], prefix[7]]) != 1
    {
        return Err("invalid vault header".into());
    }
    let payload_start =
        12u64 + u32::from_le_bytes([prefix[8], prefix[9], prefix[10], prefix[11]]) as u64;
    if payload_start > size {
        return Err("truncated vault header".into());
    }
    prefix[8..12].copy_from_slice(&(header.len() as u32).to_le_bytes());
    let mut destination = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(tmp)
        .map_err(|e| e.to_string())?;
    destination
        .write_all(&prefix)
        .map_err(|e| e.to_string())?;
    destination
        .write_all(header)
        .map_err(|e| e.to_string())?;
    if payload_start < size {
        source
            .seek(SeekFrom::Start(payload_start))
            .map_err(|e| e.to_string())?;
        let mut buffer = vec![0u8; 256 * 1024];
        let mut remaining = size - payload_start;
        while remaining > 0 {
            let want = std::cmp::min(buffer.len() as u64, remaining) as usize;
            let n = source
                .read(&mut buffer[..want])
                .map_err(|e| e.to_string())?;
            if n == 0 {
                return Err("truncated vault payload".into());
            }
            destination
                .write_all(&buffer[..n])
                .map_err(|e| e.to_string())?;
            remaining -= n as u64;
        }
    }
    destination.flush().map_err(|e| e.to_string())?;
    drop(destination);
    drop(source);
    fs::rename(tmp, file_path).map_err(|e| e.to_string())?;
    Ok(())
}

fn write_manifest_atomic_impl(
    inner: &Inner,
    file_path: &str,
    manifest: &Value,
) -> Result<bool, String> {
    let trusted = lock(&inner.vault_path).clone();
    let Some(vault) = trusted else {
        return Err("forbidden path".into());
    };
    if !same_path(file_path, &vault) {
        return Err("forbidden path".into());
    }
    let header = serde_json::to_vec(manifest).map_err(|e| e.to_string())?;
    if header.len() > u32::MAX as usize {
        return Err("invalid vault header".into());
    }
    let tmp = PathBuf::from(format!(
        "{}.tmp-{}",
        vault.to_string_lossy(),
        Uuid::new_v4()
    ));
    let result = write_manifest_to_tmp(&vault, &tmp, &header);
    if result.is_err() {
        let _ = fs::remove_file(&tmp);
    }
    result?;
    Ok(true)
}

// ---- commands: clipboard ---------------------------------------------------

#[tauri::command]
async fn copy_secret(state: State<'_, VaultState>, text: String) -> Result<bool, String> {
    let inner = state.inner.clone();
    let generation = {
        let mut st = lock(&inner.clipboard);
        st.generation = st.generation.wrapping_add(1);
        st.retries = 0;
        st.digest = None;
        let generation = st.generation;
        clip_os::write_text(&text)?;
        let written = clip_os::read_text()?;
        st.digest = Some(clipboard_hash(&written));
        generation
    };
    let inner_timer = inner.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(CLIPBOARD_TTL_SECS));
        clear_secret_if_owned(&inner_timer, generation);
    });
    Ok(true)
}

#[tauri::command]
fn clear_copied_secret(state: State<'_, VaultState>) -> bool {
    clear_copied_secret_now(&state.inner);
    true
}

// ---- commands: vault paths / dialogs ---------------------------------------

#[tauri::command]
fn get_last_path(state: State<'_, VaultState>) -> Option<String> {
    lock(&state.inner.vault_path)
        .as_ref()
        .map(|p| p.to_string_lossy().into_owned())
}

#[tauri::command]
fn forget_path(app: AppHandle, state: State<'_, VaultState>) -> bool {
    *lock(&state.inner.vault_path) = None;
    save_settings(&app, &state);
    true
}

#[tauri::command]
async fn pick_folder(app: AppHandle, state: State<'_, VaultState>) -> Result<Option<String>, String> {
    let picked = app
        .dialog()
        .file()
        .set_title("Choose where your vault file lives")
        .blocking_pick_folder()
        .and_then(|p| p.into_path().ok());
    if let Some(folder_path) = picked {
        let folder = folder_path.to_string_lossy().into_owned();
        let vault = folder_path.join("myvault.cvault");
        *lock(&state.inner.vault_path) = Some(vault);
        save_settings(&app, &state);
        return Ok(Some(folder));
    }
    Ok(None)
}

#[tauri::command]
async fn pick_vault_file(
    app: AppHandle,
    state: State<'_, VaultState>,
) -> Result<Option<String>, String> {
    let picked = app
        .dialog()
        .file()
        .set_title("Open your vault file")
        .add_filter("My Vault file", &["cvault"])
        .blocking_pick_file()
        .and_then(|p| p.into_path().ok());
    if let Some(path) = picked {
        let value = path.to_string_lossy().into_owned();
        *lock(&state.inner.vault_path) = Some(path);
        save_settings(&app, &state);
        return Ok(Some(value));
    }
    Ok(None)
}

#[tauri::command]
async fn pick_files(app: AppHandle, state: State<'_, VaultState>) -> Result<Vec<String>, String> {
    let picked = app
        .dialog()
        .file()
        .set_title("Add files to your vault")
        .blocking_pick_files();
    let mut out = Vec::new();
    if let Some(list) = picked {
        let mut allowed = lock(&state.inner.allowed_import_paths);
        for file_path in list {
            if let Ok(path) = file_path.into_path() {
                allowed.insert(normalize_path(&path));
                out.push(path.to_string_lossy().into_owned());
            }
        }
    }
    Ok(out)
}

#[tauri::command]
async fn save_copy_as(
    app: AppHandle,
    state: State<'_, VaultState>,
    suggested_name: Option<String>,
) -> Result<Option<String>, String> {
    let default = suggested_name.unwrap_or_else(|| "my-vault-backup.cvault".to_string());
    let picked = app
        .dialog()
        .file()
        .set_title("Back up your vault")
        .add_filter("My Vault file", &["cvault"])
        .set_file_name(&default)
        .blocking_save_file()
        .and_then(|p| p.into_path().ok());
    if let Some(path) = picked {
        let value = path.to_string_lossy().into_owned();
        *lock(&state.inner.last_copy_dst) = Some(path);
        return Ok(Some(value));
    }
    Ok(None)
}

#[tauri::command]
async fn save_file_as(
    app: AppHandle,
    state: State<'_, VaultState>,
    suggested_name: Option<String>,
) -> Result<Option<String>, String> {
    let default = suggested_name.unwrap_or_else(|| "export.bin".to_string());
    let picked = app
        .dialog()
        .file()
        .set_title("Export a copy")
        .set_file_name(&default)
        .blocking_save_file()
        .and_then(|p| p.into_path().ok());
    if let Some(path) = picked {
        let value = path.to_string_lossy().into_owned();
        *lock(&state.inner.last_export_dst) = Some(path);
        return Ok(Some(value));
    }
    Ok(None)
}

#[tauri::command]
async fn import_file_size(state: State<'_, VaultState>, file_path: String) -> Result<u64, String> {
    let inner = state.inner.clone();
    tauri::async_runtime::spawn_blocking(move || -> Result<u64, String> {
        let normalized = path_key(&file_path).ok_or_else(|| "forbidden path".to_string())?;
        let allowed = lock(&inner.allowed_import_paths).contains(&normalized);
        if !allowed {
            return Err("forbidden path".into());
        }
        let metadata = fs::metadata(&file_path).map_err(|e| e.to_string())?;
        if !metadata.is_file() {
            return Err("not a file".into());
        }
        Ok(metadata.len())
    })
    .await
    .map_err(|e| e.to_string())?
}

// ---- commands: vault file I/O ----------------------------------------------

#[tauri::command]
async fn write_file(
    state: State<'_, VaultState>,
    file_path: String,
    bytes_b64: String,
) -> Result<bool, String> {
    let inner = state.inner.clone();
    tauri::async_runtime::spawn_blocking(move || -> Result<bool, String> {
        let dst = lock(&inner.last_export_dst).clone();
        let Some(dst) = dst else {
            return Err("forbidden path".into());
        };
        if !same_path(&file_path, &dst) {
            return Err("forbidden path".into());
        }
        let bytes = BASE64.decode(bytes_b64.as_bytes()).map_err(|e| e.to_string())?;
        fs::write(&dst, bytes).map_err(|e| e.to_string())?;
        Ok(true)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn read_file(state: State<'_, VaultState>, file_path: String) -> Result<Response, String> {
    let inner = state.inner.clone();
    tauri::async_runtime::spawn_blocking(move || -> Result<Response, String> {
        let trusted_vault = lock(&inner.vault_path).clone();
        let is_vault = trusted_vault
            .as_ref()
            .map(|v| same_path(&file_path, v))
            .unwrap_or(false);
        let allowed = is_vault
            || path_key(&file_path)
                .map(|key| lock(&inner.allowed_import_paths).contains(&key))
                .unwrap_or(false);
        if !allowed {
            return Err("forbidden path".into());
        }
        let mut handle = File::open(&file_path).map_err(|e| e.to_string())?;
        let metadata = handle.metadata().map_err(|e| e.to_string())?;
        if !metadata.is_file() {
            return Err("not a file".into());
        }
        if metadata.len() > MAX_READER_BYTES {
            return Err(
                "VAULT_TOO_LARGE: file exceeds the current 2 GiB reader limit".into(),
            );
        }
        let mut bytes = Vec::with_capacity(metadata.len() as usize);
        handle
            .read_to_end(&mut bytes)
            .map_err(|e| e.to_string())?;
        Ok(Response::new(bytes))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn open_indexed(
    state: State<'_, VaultState>,
    file_path: String,
) -> Result<OpenResponse, String> {
    let inner = state.inner.clone();
    tauri::async_runtime::spawn_blocking(move || open_indexed_impl(&inner, &file_path))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn read_record_chunk(
    state: State<'_, VaultState>,
    token: String,
    id: String,
    offset: u64,
    length: Option<u64>,
) -> Result<Response, String> {
    let inner = state.inner.clone();
    let length = length.unwrap_or(CHUNK_BYTES);
    tauri::async_runtime::spawn_blocking(move || {
        read_record_chunk_impl(&inner, &token, &id, offset, length)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn save_indexed(
    state: State<'_, VaultState>,
    token: String,
    manifest: Value,
    records: Vec<SaveRecord>,
) -> Result<SaveResponse, String> {
    let inner = state.inner.clone();
    tauri::async_runtime::spawn_blocking(move || {
        save_indexed_impl(&inner, &token, manifest, records)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn write_file_atomic(
    state: State<'_, VaultState>,
    file_path: String,
    bytes_b64: String,
) -> Result<bool, String> {
    let inner = state.inner.clone();
    tauri::async_runtime::spawn_blocking(move || -> Result<bool, String> {
        let trusted = lock(&inner.vault_path).clone();
        let Some(vault) = trusted else {
            return Err("forbidden path".into());
        };
        if !same_path(&file_path, &vault) {
            return Err("forbidden path".into());
        }
        let bytes = BASE64.decode(bytes_b64.as_bytes()).map_err(|e| e.to_string())?;
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0);
        let tmp = PathBuf::from(format!(
            "{}.tmp-{}-{}",
            vault.to_string_lossy(),
            std::process::id(),
            stamp
        ));
        fs::write(&tmp, &bytes).map_err(|e| e.to_string())?;
        match fs::rename(&tmp, &vault) {
            Ok(_) => Ok(true),
            Err(e) => {
                let _ = fs::remove_file(&tmp);
                Err(e.to_string())
            }
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn write_manifest_atomic(
    state: State<'_, VaultState>,
    file_path: String,
    manifest: Value,
) -> Result<bool, String> {
    let inner = state.inner.clone();
    tauri::async_runtime::spawn_blocking(move || {
        write_manifest_atomic_impl(&inner, &file_path, &manifest)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn copy_file(
    state: State<'_, VaultState>,
    src: String,
    dst: String,
) -> Result<bool, String> {
    let inner = state.inner.clone();
    tauri::async_runtime::spawn_blocking(move || -> Result<bool, String> {
        let vault = lock(&inner.vault_path).clone();
        let copy_dst = lock(&inner.last_copy_dst).clone();
        let (Some(vault), Some(copy_dst)) = (vault, copy_dst) else {
            return Err("forbidden path".into());
        };
        if !same_path(&src, &vault) || !same_path(&dst, &copy_dst) {
            return Err("forbidden path".into());
        }
        fs::copy(&vault, &copy_dst).map_err(|e| e.to_string())?;
        Ok(true)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn reveal(
    app: AppHandle,
    state: State<'_, VaultState>,
    file_path: String,
) -> Result<(), String> {
    let vault = lock(&state.inner.vault_path).clone();
    if let Some(vault) = vault {
        if same_path(&file_path, &vault) {
            app.opener()
                .reveal_item_in_dir(&vault)
                .map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

#[tauri::command]
fn is_dir(state: State<'_, VaultState>, p: String) -> bool {
    let vault = lock(&state.inner.vault_path).clone();
    let Some(vault) = vault else {
        return false;
    };
    let Some(parent) = vault.parent() else {
        return false;
    };
    if !same_path(&p, parent) {
        return false;
    }
    Path::new(&p).is_dir()
}

#[tauri::command]
fn exists(state: State<'_, VaultState>, p: String) -> bool {
    let vault = lock(&state.inner.vault_path).clone();
    let Some(vault) = vault else {
        return false;
    };
    if !same_path(&p, &vault) {
        return false;
    }
    Path::new(&p).exists()
}

// ---- commands: lock-screen background --------------------------------------

fn bg_dir(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("background"))
}

fn media_kind(path: &Path) -> &'static str {
    let ext = path
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    match ext.as_str() {
        "png" | "jpg" | "jpeg" | "webp" | "gif" | "bmp" | "svg" => "image",
        _ => "video",
    }
}

#[tauri::command]
async fn pick_background(
    app: AppHandle,
    state: State<'_, VaultState>,
) -> Result<Option<String>, String> {
    let picked = app
        .dialog()
        .file()
        .set_title("Choose a lock-screen background")
        .add_filter("Images", &["png", "jpg", "jpeg", "webp", "gif", "bmp", "svg"])
        .add_filter("Videos", &["mp4", "webm", "mov", "mkv", "avi"])
        .blocking_pick_file()
        .and_then(|p| p.into_path().ok());
    let Some(src) = picked else {
        return Ok(None);
    };
    let kind = media_kind(&src);
    let ext = src
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    let Some(dir) = bg_dir(&app) else {
        return Ok(None);
    };
    let file_name = if ext.is_empty() {
        "bg".to_string()
    } else {
        format!("bg.{}", ext)
    };
    let result = (|| -> std::io::Result<()> {
        fs::create_dir_all(&dir)?;
        let dst = dir.join(file_name);
        fs::copy(&src, &dst)?;
        *lock(&state.inner.bg_file_path) = Some(dst);
        Ok(())
    })();
    if result.is_err() {
        return Ok(None);
    }
    save_settings(&app, &state);
    Ok(Some(kind.to_string()))
}

#[tauri::command]
fn clear_background(app: AppHandle, state: State<'_, VaultState>) -> bool {
    *lock(&state.inner.bg_file_path) = None;
    save_settings(&app, &state);
    true
}

#[derive(Serialize)]
struct BackgroundInfo {
    kind: String,
    #[serde(rename = "bytesB64")]
    bytes_b64: String,
    name: String,
}

#[tauri::command]
async fn get_background(state: State<'_, VaultState>) -> Result<Option<BackgroundInfo>, String> {
    let bg = lock(&state.inner.bg_file_path).clone();
    let Some(path) = bg else {
        return Ok(None);
    };
    let bytes = match fs::read(&path) {
        Ok(b) => b,
        Err(_) => return Ok(None),
    };
    let kind = media_kind(&path).to_string();
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    Ok(Some(BackgroundInfo {
        kind,
        bytes_b64: BASE64.encode(bytes),
        name,
    }))
}

// ---- commands: delete originals --------------------------------------------

#[derive(Serialize)]
struct ConfirmDelete {
    confirmed: bool,
}

#[tauri::command]
async fn confirm_delete_originals(
    app: AppHandle,
    state: State<'_, VaultState>,
    files: Vec<String>,
) -> Result<ConfirmDelete, String> {
    let mut list: Vec<String> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();
    for file in files {
        if file.is_empty() {
            continue;
        }
        if seen.insert(file.clone()) {
            list.push(file);
        }
    }
    if list.is_empty() {
        *lock(&state.inner.confirmed_delete_paths) = Vec::new();
        return Ok(ConfirmDelete { confirmed: false });
    }
    let shown = list
        .iter()
        .take(20)
        .map(|p| format!("• {}", p))
        .collect::<Vec<_>>()
        .join("\n");
    let more = if list.len() > 20 {
        format!("\n… and {} more", list.len() - 20)
    } else {
        String::new()
    };
    let message = format!(
        "Delete {} original file(s) from this disk?\n\n{}{}\n\nThe vault already holds verified copies. Deletion is permanent (no recycle bin). It frees space and reduces traces, but does not defeat recovery tools on SSDs.",
        list.len(),
        shown,
        more
    );
    let result = app
        .dialog()
        .message(&message)
        .title("Delete originals")
        .kind(MessageDialogKind::Warning)
        .buttons(MessageDialogButtons::OkCancelCustom(
            "Delete originals".into(),
            "Keep".into(),
        ))
        .blocking_show_with_result();
    let confirmed = matches!(
        result,
        MessageDialogResult::Custom(ref label) if label == "Delete originals"
    );
    let normalized: Vec<PathBuf> = list
        .iter()
        .map(|p| normalize_path(Path::new(p)))
        .collect();
    if confirmed {
        {
            let mut allowed = lock(&state.inner.allowed_import_paths);
            for path in &normalized {
                allowed.remove(path);
            }
        }
        *lock(&state.inner.confirmed_delete_paths) = normalized;
    } else {
        *lock(&state.inner.confirmed_delete_paths) = Vec::new();
    }
    Ok(ConfirmDelete { confirmed })
}

#[derive(Serialize)]
struct DeleteResult {
    path: String,
    ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    reason: Option<String>,
}

#[tauri::command]
async fn delete_originals(
    app: AppHandle,
    state: State<'_, VaultState>,
    paths: Vec<String>,
) -> Result<Vec<DeleteResult>, String> {
    let asked: HashSet<PathBuf> = paths
        .iter()
        .filter(|p| !p.is_empty())
        .map(|p| normalize_path(Path::new(p)))
        .collect();
    let confirmed = {
        let mut guard = lock(&state.inner.confirmed_delete_paths);
        std::mem::take(&mut *guard)
    };
    let list: Vec<PathBuf> = confirmed
        .into_iter()
        .filter(|p| asked.contains(p))
        .collect();
    let vault_resolved = lock(&state.inner.vault_path)
        .clone()
        .map(|v| absolute_normalized(&v));
    let mut results: Vec<DeleteResult> = Vec::new();
    for path in list {
        let display = path.to_string_lossy().into_owned();
        if let Some(ref resolved) = vault_resolved {
            if absolute_normalized(&path) == *resolved {
                results.push(DeleteResult {
                    path: display,
                    ok: false,
                    reason: Some("vault file — refused".into()),
                });
                continue;
            }
        }
        match fs::remove_file(&path) {
            Ok(_) => results.push(DeleteResult {
                path: display,
                ok: true,
                reason: None,
            }),
            Err(error) => {
                let reason = if error.kind() == std::io::ErrorKind::NotFound {
                    "already gone"
                } else {
                    "delete failed"
                };
                results.push(DeleteResult {
                    path: display,
                    ok: false,
                    reason: Some(reason.into()),
                });
            }
        }
    }
    let ok_count = results.iter().filter(|r| r.ok).count();
    let kept: Vec<&DeleteResult> = results.iter().filter(|r| !r.ok).collect();
    let lines = kept
        .iter()
        .take(10)
        .map(|r| {
            format!(
                "• kept: {} ({})",
                r.path,
                r.reason.as_deref().unwrap_or("")
            )
        })
        .collect::<Vec<_>>()
        .join("\n");
    let detail = if lines.is_empty() {
        "All originals deleted from this disk.".to_string()
    } else {
        lines
    };
    let message = format!("{} deleted, {} kept\n\n{}", ok_count, kept.len(), detail);
    app.dialog()
        .message(&message)
        .title("Delete originals")
        .kind(if kept.is_empty() {
            MessageDialogKind::Info
        } else {
            MessageDialogKind::Warning
        })
        .buttons(MessageDialogButtons::Ok)
        .blocking_show();
    Ok(results)
}

// ---- commands: window shield -----------------------------------------------

#[tauri::command]
fn set_shield(window: tauri::WebviewWindow, on: bool) -> bool {
    let _ = window.set_content_protected(on);
    true
}

// ---- setup -----------------------------------------------------------------

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(VaultState::default())
        .setup(|app| {
            let state = app.state::<VaultState>();
            load_settings(app.handle(), &state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            copy_secret,
            clear_copied_secret,
            get_last_path,
            forget_path,
            pick_folder,
            pick_vault_file,
            pick_files,
            import_file_size,
            save_copy_as,
            save_file_as,
            write_file,
            read_file,
            open_indexed,
            read_record_chunk,
            save_indexed,
            write_file_atomic,
            write_manifest_atomic,
            copy_file,
            reveal,
            is_dir,
            exists,
            pick_background,
            clear_background,
            get_background,
            confirm_delete_originals,
            delete_originals,
            set_shield,
        ])
        .build(tauri::generate_context!())
        .expect("error while building My Vault");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            let state = app_handle.state::<VaultState>();
            clear_copied_secret_once(&state.inner);
        }
    });
}
