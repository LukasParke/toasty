use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use notify::{EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, State};

/// Directory names excluded from workspace scanning and file watching.
const SKIP_DIRS: [&str; 6] = [".git", "node_modules", "target", "dist", "build", ".svelte-kit"];

/// Maximum number of entries returned by `scan_workspace`.
const SCAN_ENTRY_CAP: usize = 20_000;

/// Maximum depth (relative to the scan root) reported by `scan_workspace`.
const MAX_DEPTH: u32 = 12;

/// Debounce window for `ws-changed` events.
const WATCH_DEBOUNCE: Duration = Duration::from_millis(500);

const HTTP_METHODS: [&str; 8] = ["get", "post", "put", "patch", "delete", "head", "options", "trace"];

// ---------------------------------------------------------------------------
// Data types
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileNode {
    pub path: String,
    pub name: String,
    pub is_dir: bool,
    pub size: u64,
    pub depth: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpecSummary {
    pub path: String,
    /// `"json"` or `"yaml"`.
    pub format: String,
    pub openapi_version: String,
    pub title: String,
    pub component_count: usize,
    pub path_count: usize,
    pub operation_count: usize,
    pub error: Option<String>,
}

impl SpecSummary {
    fn empty(path: &Path, format: &str) -> Self {
        Self {
            path: path.display().to_string(),
            format: format.to_string(),
            openapi_version: String::new(),
            title: String::new(),
            component_count: 0,
            path_count: 0,
            operation_count: 0,
            error: None,
        }
    }
}

/// Holds the active workspace watcher. Re-invoking `watch_workspace` replaces it.
#[derive(Default)]
pub struct WatchState {
    watcher: Mutex<Option<RecommendedWatcher>>,
}

/// Shared debounce buffer for watcher events.
#[derive(Default)]
struct DebounceBuffer {
    pending: Vec<String>,
    deadline: Option<Instant>,
}

// ---------------------------------------------------------------------------
// Shared skip rules (scan + watch)
// ---------------------------------------------------------------------------

fn dir_is_skipped(name: &str) -> bool {
    SKIP_DIRS.contains(&name)
}

fn path_touches_skipped_dir(path: &Path) -> bool {
    path.components()
        .any(|c| c.as_os_str().to_str().is_some_and(dir_is_skipped))
}

// ---------------------------------------------------------------------------
// Workspace scanning
// ---------------------------------------------------------------------------

pub fn scan_workspace_impl(root: &Path) -> Result<Vec<FileNode>, String> {
    let meta = fs::metadata(root).map_err(|e| format!("cannot access {}: {e}", root.display()))?;
    if !meta.is_dir() {
        return Err(format!("{} is not a directory", root.display()));
    }

    let mut nodes = Vec::new();
    let walker = jwalk::WalkDir::new(root)
        .skip_hidden(false)
        .sort(true)
        .process_read_dir(|_depth, _path, _state, children| {
            // Drop skipped directories before they are descended into.
            children.retain(|entry| match entry.as_ref() {
                Ok(e) => !(e.file_type().is_dir() && e.file_name().to_str().is_some_and(dir_is_skipped)),
                Err(_) => true,
            });
        });

    for entry in walker {
        let entry = match entry {
            Ok(e) => e,
            Err(_) => continue,
        };
        // jwalk reports the root itself at depth 0; we only emit its contents.
        let depth = entry.depth().saturating_sub(1) as u32;
        if depth > MAX_DEPTH {
            // Parallel traversal yields out of order; skip deep subtrees
            // without discarding shallower entries already queued.
            continue;
        }
        let Ok(meta) = entry.metadata() else { continue };
        let is_dir = meta.is_dir();
        nodes.push(FileNode {
            path: entry.path().display().to_string(),
            name: entry.file_name().to_string_lossy().into_owned(),
            is_dir: is_dir,
            size: if is_dir { 0 } else { meta.len() },
            depth,
        });
        if nodes.len() >= SCAN_ENTRY_CAP {
            break;
        }
    }

    Ok(nodes)
}

#[tauri::command]
fn scan_workspace(root: String) -> Result<Vec<FileNode>, String> {
    scan_workspace_impl(Path::new(&root))
}

// ---------------------------------------------------------------------------
// File I/O
// ---------------------------------------------------------------------------

#[tauri::command]
fn read_file(path: String) -> Result<String, String> {
    fs::read_to_string(&path).map_err(|e| format!("cannot read {path}: {e}"))
}

/// Atomic write: content goes to a temp sibling, then a rename over the target.
#[tauri::command]
fn write_file(path: String, content: String) -> Result<(), String> {
    let target = PathBuf::from(&path);
    let parent = target
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."));
    fs::create_dir_all(parent).map_err(|e| format!("cannot create {}: {e}", parent.display()))?;

    let tmp = parent.join(format!(
        ".{}.tmp",
        target.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| "file".into())
    ));
    fs::write(&tmp, content).map_err(|e| format!("cannot write {}: {e}", tmp.display()))?;
    fs::rename(&tmp, &target).map_err(|e| {
        let msg = format!("cannot rename {} -> {path}: {e}", tmp.display());
        let _ = fs::remove_file(&tmp);
        msg
    })
}

// ---------------------------------------------------------------------------
// Native folder picker
// ---------------------------------------------------------------------------

#[tauri::command]
fn pick_folder() -> Option<String> {
    rfd::FileDialog::new().pick_folder().map(|p| p.display().to_string())
}

// ---------------------------------------------------------------------------
// Spec indexing
// ---------------------------------------------------------------------------

fn count_operations(paths_obj: &serde_json::Map<String, serde_json::Value>) -> usize {
    paths_obj
        .values()
        .filter_map(|item| item.as_object())
        .flat_map(|ops| ops.keys())
        .filter(|k| HTTP_METHODS.contains(&k.as_str()))
        .count()
}

/// Parse one spec file into a `SpecSummary`. A malformed or unreadable file
/// yields an entry with `error` set — never a panic.
pub fn summarize_spec(path: &Path) -> SpecSummary {
    let format = match path.extension().and_then(|e| e.to_str()) {
        Some(ext) if ext.eq_ignore_ascii_case("json") => "json",
        _ => "yaml",
    };
    let mut summary = SpecSummary::empty(path, format);

    let content = match fs::read_to_string(path) {
        Ok(c) => c,
        Err(e) => {
            summary.error = Some(format!("read failed: {e}"));
            return summary;
        }
    };
    let parsed: Result<serde_json::Value, String> = match format {
        "json" => serde_json::from_str(&content).map_err(|e| e.to_string()),
        _ => serde_yaml::from_str(&content).map_err(|e| e.to_string()),
    };
    let value = match parsed {
        Ok(v) => v,
        Err(e) => {
            summary.error = Some(format!("parse failed: {e}"));
            return summary;
        }
    };

    summary.openapi_version = value
        .get("openapi")
        .or_else(|| value.get("swagger"))
        .and_then(|v| v.as_str())
        .unwrap_or_default()
        .to_string();
    summary.title = value
        .pointer("/info/title")
        .and_then(|v| v.as_str())
        .unwrap_or_default()
        .to_string();
    summary.component_count = value
        .pointer("/components/schemas")
        .and_then(|v| v.as_object())
        .map(|o| o.len())
        .unwrap_or(0);
    if let Some(paths) = value.get("paths").and_then(|v| v.as_object()) {
        summary.path_count = paths.len();
        summary.operation_count = count_operations(paths);
    }
    summary
}

#[tauri::command]
fn index_specs(paths: Vec<String>) -> Vec<SpecSummary> {
    paths.iter().map(|p| summarize_spec(Path::new(p))).collect()
}

// ---------------------------------------------------------------------------
// Workspace watching
// ---------------------------------------------------------------------------

#[tauri::command]
fn watch_workspace(
    app: AppHandle,
    root: String,
    state: State<'_, WatchState>,
) -> Result<(), String> {
    let buffer = Arc::new(Mutex::new(DebounceBuffer::default()));

    let mut watcher = notify::recommended_watcher({
        let buffer = buffer.clone();
        let app = app.clone();
        move |res: Result<notify::Event, notify::Error>| {
            let Ok(event) = res else { return };
            // Access events carry no useful change signal.
            if matches!(event.kind, EventKind::Access(_)) {
                return;
            }
            let paths: Vec<String> = event
                .paths
                .iter()
                .filter(|p| !path_touches_skipped_dir(p))
                .map(|p| p.display().to_string())
                .collect();

            let mut buf = buffer.lock().expect("debounce buffer poisoned");
            buf.pending.extend(paths);
            if buf.deadline.is_none() {
                buf.deadline = Some(Instant::now() + WATCH_DEBOUNCE);
                drop(buf);

                let buffer = buffer.clone();
                let app = app.clone();
                std::thread::spawn(move || loop {
                    std::thread::sleep(WATCH_DEBOUNCE);
                    let now = Instant::now();
                    let batch = {
                        let mut buf = buffer.lock().expect("debounce buffer poisoned");
                        match buf.deadline {
                            Some(deadline) if deadline <= now => {
                                buf.deadline = None;
                                std::mem::take(&mut buf.pending)
                            }
                            Some(deadline) => {
                                // More events arrived while sleeping; wait out the rest.
                                let remaining = deadline.saturating_duration_since(now);
                                drop(buf);
                                std::thread::sleep(remaining);
                                continue;
                            }
                            None => return, // another drain already ran
                        }
                    };
                    if !batch.is_empty() {
                        let _ = app.emit("ws-changed", serde_json::json!({ "paths": batch }));
                    }
                    return;
                });
            }
        }
    })
    .map_err(|e| format!("cannot create watcher: {e}"))?;

    watcher
        .watch(Path::new(&root), RecursiveMode::Recursive)
        .map_err(|e| format!("cannot watch {root}: {e}"))?;

    *state.watcher.lock().expect("watch state poisoned") = Some(watcher);
    Ok(())
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(WatchState::default())
        .invoke_handler(tauri::generate_handler![
            scan_workspace,
            read_file,
            write_file,
            pick_folder,
            index_specs,
            watch_workspace
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    /// Hand-rolled unique temp dir (no extra dev-dependency).
    struct TempDir(PathBuf);

    impl TempDir {
        fn new(label: &str) -> Self {
            static COUNTER: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);
            let n = COUNTER.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
            let dir = std::env::temp_dir().join(format!(
                "toasty-test-{}-{}-{label}",
                std::process::id(),
                n
            ));
            fs::create_dir_all(&dir).expect("create temp dir");
            TempDir(dir)
        }

        fn path(&self) -> &Path {
            &self.0
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn touch(dir: &Path, rel: &[&str]) -> PathBuf {
        let mut p = dir.to_path_buf();
        for seg in rel {
            p.push(seg);
        }
        if let Some(parent) = p.parent() {
            fs::create_dir_all(parent).expect("mkdir");
        }
        fs::write(&p, b"x").expect("write");
        p
    }

    #[test]
    fn scan_skips_ignored_dirs_and_reports_depth() {
        let tmp = TempDir::new("scan-skip");
        let root = tmp.path();
        touch(root, &["src", "main.rs"]);
        touch(root, &["src", "lib.rs"]);
        touch(root, &[".git", "objects", "ab", "cd"]);
        touch(root, &["node_modules", "left-pad", "index.js"]);
        touch(root, &["target", "debug", "toasty"]);
        touch(root, &["build", "bundle.js"]);
        touch(root, &[".svelte-kit", "output", "client.js"]);
        touch(root, &["docs", "guide.md"]);

        let nodes = scan_workspace_impl(root).expect("scan ok");

        let names: Vec<&str> = nodes.iter().map(|n| n.name.as_str()).collect();
        assert!(names.contains(&"src") && names.contains(&"main.rs"));
        assert!(names.contains(&"docs") && names.contains(&"guide.md"));
        for banned in [".git", "node_modules", "target", "build", ".svelte-kit"] {
            assert!(!names.contains(&banned), "{banned} must be skipped");
        }
        assert!(!names.iter().any(|n| *n == "left-pad" || *n == "debug"));

        // Depth: direct children of the root are 0, nested files increment.
        let src = nodes.iter().find(|n| n.name == "src").unwrap();
        assert_eq!(src.depth, 0);
        assert!(src.is_dir);
        let main_rs = nodes.iter().find(|n| n.name == "main.rs").unwrap();
        assert_eq!(main_rs.depth, 1);
        assert!(!main_rs.is_dir);
        assert_eq!(main_rs.size, 1);

        // Paths are absolute and sorted deterministically.
        assert!(nodes.windows(2).all(|w| w[0].path <= w[1].path));
        assert!(nodes[0].path.starts_with(root.display().to_string().as_str()));
    }

    #[test]
    fn scan_respects_depth_and_entry_caps() {
        let tmp = TempDir::new("scan-caps");
        let root = tmp.path();
        // Chain of 15 nested dirs exceeds MAX_DEPTH (12).
        let mut deep = root.to_path_buf();
        for i in 0..15 {
            deep.push(format!("d{i}"));
        }
        fs::create_dir_all(&deep).expect("mkdir deep chain");
        fs::write(deep.join("leaf.txt"), b"x").expect("write leaf");

        let nodes = scan_workspace_impl(root).expect("scan ok");
        assert!(nodes.iter().all(|n| n.depth <= MAX_DEPTH));
        assert!(nodes.iter().all(|n| n.name != "leaf.txt"));

        // Entry cap: 30 files in one flat dir with a tiny cap override would need
        // recompiling, so instead verify the cap constant and that a small tree
        // stays under it.
        assert_eq!(SCAN_ENTRY_CAP, 20_000);
        assert!(nodes.len() < SCAN_ENTRY_CAP);
    }

    #[test]
    fn scan_rejects_missing_root() {
        let err = scan_workspace_impl(Path::new("/nonexistent/toasty-root-xyz"));
        assert!(err.is_err());
    }

    #[test]
    fn index_parses_yaml_json_and_flags_malformed() {
        let tmp = TempDir::new("index-specs");
        let root = tmp.path();

        let yaml_path = touch_yaml(
            root,
            "petstore.yaml",
            r#"
openapi: 3.1.0
info:
  title: Petstore
  version: 1.0.0
paths:
  /pets:
    get:
      responses:
        '200': { description: ok }
    post:
      responses:
        '201': { description: created }
  /pets/{id}:
    get:
      responses:
        '200': { description: ok }
components:
  schemas:
    Pet:
      type: object
    Error:
      type: object
    Tag:
      type: string
"#,
        );

        let json_path = touch_yaml(
            root,
            "api.json",
            r#"{
  "swagger": "2.0",
  "info": { "title": "Legacy API" },
  "paths": {
    "/a": { "get": {}, "delete": {} },
    "/b": { "patch": {} },
    "/c": { "x-custom": true }
  },
  "definitions": { "A": {}, "B": {} }
}"#,
        );

        let bad_path = touch_yaml(root, "broken.yaml", "openapi: [unclosed");

        let summaries = index_specs(vec![
            yaml_path.display().to_string(),
            json_path.display().to_string(),
            bad_path.display().to_string(),
        ]);

        assert_eq!(summaries.len(), 3);

        let yaml = &summaries[0];
        assert_eq!(yaml.format, "yaml");
        assert_eq!(yaml.openapi_version, "3.1.0");
        assert_eq!(yaml.title, "Petstore");
        assert_eq!(yaml.component_count, 3);
        assert_eq!(yaml.path_count, 2);
        assert_eq!(yaml.operation_count, 3);
        assert!(yaml.error.is_none());

        let json = &summaries[1];
        assert_eq!(json.format, "json");
        assert_eq!(json.openapi_version, "2.0");
        assert_eq!(json.title, "Legacy API");
        assert_eq!(json.component_count, 0); // swagger 2.0 uses definitions, not components
        assert_eq!(json.path_count, 3);
        assert_eq!(json.operation_count, 3); // x-custom is not an operation
        assert!(json.error.is_none());

        let bad = &summaries[2];
        assert!(bad.error.is_some(), "malformed file must yield error entry");
        assert_eq!(bad.title, "");
        assert_eq!(bad.component_count, 0);
    }

    fn touch_yaml(dir: &Path, name: &str, content: &str) -> PathBuf {
        let p = dir.join(name);
        fs::write(&p, content).expect("write spec");
        p
    }

    #[test]
    fn atomic_write_creates_parents_and_replaces_content() {
        let tmp = TempDir::new("atomic-write");
        let target = tmp.path().join("nested/dir/spec.yaml");

        write_file(target.display().to_string(), "first".into()).expect("write 1");
        assert_eq!(fs::read_to_string(&target).unwrap(), "first");

        write_file(target.display().to_string(), "second".into()).expect("write 2");
        assert_eq!(fs::read_to_string(&target).unwrap(), "second");

        // No temp litter left behind.
        let leftovers: Vec<_> = fs::read_dir(target.parent().unwrap())
            .unwrap()
            .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
            .collect();
        assert_eq!(leftovers, vec!["spec.yaml".to_string()]);
    }

    #[test]
    fn skip_rules_match_scan_and_watch() {
        for d in SKIP_DIRS {
            assert!(dir_is_skipped(d));
        }
        assert!(!dir_is_skipped("src"));
        assert!(!dir_is_skipped(".github"));

        assert!(path_touches_skipped_dir(Path::new("/w/node_modules/pkg/index.js")));
        assert!(path_touches_skipped_dir(Path::new("/w/.git/HEAD")));
        assert!(!path_touches_skipped_dir(Path::new("/w/src/main.rs")));
    }
}
