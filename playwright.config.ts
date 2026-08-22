import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  use: {
    baseURL: "http://127.0.0.1:5179",
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: "pnpm exec vite preview --host 127.0.0.1 --port 5179 --strictPort",
    url: "http://127.0.0.1:5179",
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
