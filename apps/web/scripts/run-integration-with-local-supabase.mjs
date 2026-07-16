import { spawn } from "node:child_process";

import { loadLocalSupabaseEnvironment } from "./local-supabase-env.mjs";

const command = process.platform === "win32" ? (process.env.ComSpec ?? "cmd.exe") : "pnpm";
const args =
  process.platform === "win32"
    ? ["/d", "/s", "/c", "pnpm exec vitest run --config vitest.integration.config.ts"]
    : ["exec", "vitest", "run", "--config", "vitest.integration.config.ts"];
const child = spawn(command, args, {
  env: {
    ...process.env,
    ...loadLocalSupabaseEnvironment(),
    APP_ENV: "test",
    APP_TIMEZONE: "Europe/Istanbul",
    APP_URL: "http://localhost:3000",
  },
  stdio: "inherit",
});
child.on("exit", (code) => process.exit(code ?? 1));
