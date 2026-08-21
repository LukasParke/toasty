import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

/** True when running inside the Tauri desktop shell (vs plain browser). */
export function isDesktop(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export interface FileNode {
  path: string;
  name: string;
  isDir: boolean;
  size: number;
  depth: number;
}

export interface SpecSummary {
  path: string;
  format: "json" | "yaml";
  openapiVersion: string;
  title: string;
  componentCount: number;
  pathCount: number;
  operationCount: number;
  error?: string;
}

async function requireDesktop<T>(
  operation: () => Promise<T>,
  what: string,
): Promise<T> {
  if (!isDesktop()) throw new Error(`${what} requires the Toasty desktop app`);
  return operation();
}

export const desktop = {
  scanWorkspace(root: string): Promise<FileNode[]> {
    return requireDesktop(
      () => invoke("scan_workspace", { root }),
      "Scanning folders",
    );
  },
  readFile(path: string): Promise<string> {
    return requireDesktop(() => invoke("read_file", { path }), "Reading files");
  },
  writeFile(path: string, content: string): Promise<void> {
    return requireDesktop(
      () => invoke("write_file", { path, content }),
      "Writing files",
    );
  },
  pickFolder(): Promise<string | null> {
    return requireDesktop(() => invoke("pick_folder"), "Opening folders");
  },
  indexSpecs(paths: string[]): Promise<SpecSummary[]> {
    return requireDesktop(
      () => invoke("index_specs", { paths }),
      "Indexing specs",
    );
  },
  watchWorkspace(root: string): Promise<void> {
    return requireDesktop(
      () => invoke("watch_workspace", { root }),
      "Watching files",
    );
  },
  onWorkspaceChanged(callback: (paths: string[]) => void): Promise<UnlistenFn> {
    return requireDesktop(
      () =>
        listen<{ paths: string[] }>("ws-changed", (event) => {
          callback(event.payload.paths ?? []);
        }),
      "Watching files",
    );
  },
};
