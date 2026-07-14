import { spawn } from "node:child_process";

import { loadLocalSupabaseEnvironment } from "./local-supabase-env.mjs";

const requestedMode = process.argv[2];
const mode = requestedMode === "build" || requestedMode === "start" ? requestedMode : "dev";
const command = process.platform === "win32" ? (process.env.ComSpec ?? "cmd.exe") : "pnpm";
const args =
  process.platform === "win32"
    ? ["/d", "/s", "/c", `pnpm exec next ${mode}`]
    : ["exec", "next", mode];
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
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 1));
