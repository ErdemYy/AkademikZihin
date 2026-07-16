import path from "node:path";
import { fileURLToPath } from "node:url";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const directory = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "@": path.resolve(directory, "src") },
  },
  test: {
    environment: "jsdom",
    exclude: [
      "tests/e2e/**",
      "tests/integration/**",
      "tests/performance/**",
      "tests/portfolio/**",
      "node_modules/**",
    ],
    maxWorkers: 4,
    setupFiles: ["./src/test/setup.ts"],
  },
});
