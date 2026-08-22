import { defineConfig } from "vitest/config";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [svelte()],
  resolve: {
    conditions: ["browser"],
    alias: {
      $lib: fileURLToPath(new URL("./src/lib", import.meta.url)),
      "$app/environment": fileURLToPath(
        new URL("./src/test/app-environment-mock.ts", import.meta.url),
      ),
    },
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary", "html"],
      reportsDirectory: "coverage",
      include: ["src/lib/**/*.ts", "src/lib/**/*.svelte.ts"],
      exclude: [
        "src/lib/**/*.test.ts",
        "src/lib/model/types.ts", // type-only module
        "src/test/**",
      ],
      // Lines / statements / functions are gated at 95%+. Branch % lands lower
      // because hundreds of arms are defensive guards (`if (!entity) return`,
      // optional chains) that are unreachable through public APIs; those arms
      // are exercised where they matter via the Playwright e2e suite.
      thresholds: {
        lines: 95,
        statements: 95,
        functions: 95,
        branches: 85,
      },
    },
  },
});
