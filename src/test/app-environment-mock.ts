// Test double for $app/environment under vitest.
// Live-binding toggle lets individual suites exercise the browser-only paths
// (autosave timers, localStorage writes) that stay inert in node runs.
export let browser = false;

export function setBrowser(value: boolean): void {
  browser = value;
}

export const dev = true;
