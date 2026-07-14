import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

export function loadLocalSupabaseTestEnvironment() {
  const root = existsSync(path.join(process.cwd(), "supabase"))
    ? process.cwd()
    : path.resolve(process.cwd(), "../..");
  const output =
    process.platform === "win32"
      ? execFileSync(
          process.env.ComSpec ?? "cmd.exe",
          ["/d", "/s", "/c", "pnpm exec supabase status -o env"],
          { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
        )
      : execFileSync("pnpm", ["exec", "supabase", "status", "-o", "env"], {
          cwd: root,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "ignore"],
        });
  const values = Object.fromEntries(
    output.split(/\r?\n/).flatMap((line) => {
      const match = /^([A-Z_]+)="(.*)"$/.exec(line.trim());
      return match ? [[match[1], match[2]]] : [];
    }),
  );
  if (!values.API_URL || !values.ANON_KEY || !values.SERVICE_ROLE_KEY)
    throw new Error("Yerel Supabase çalışma bilgileri alınamadı.");
  return {
    SUPABASE_ANON_KEY: values.ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: values.SERVICE_ROLE_KEY,
    SUPABASE_URL: values.API_URL,
  };
}
