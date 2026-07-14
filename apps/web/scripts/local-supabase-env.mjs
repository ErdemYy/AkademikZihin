import { execFileSync } from "node:child_process";

export function loadLocalSupabaseEnvironment() {
  const output =
    process.platform === "win32"
      ? execFileSync(
          process.env.ComSpec ?? "cmd.exe",
          ["/d", "/s", "/c", "pnpm exec supabase status -o env"],
          {
            cwd: new URL("../../..", import.meta.url),
            encoding: "utf8",
            stdio: ["ignore", "pipe", "ignore"],
          },
        )
      : execFileSync("pnpm", ["exec", "supabase", "status", "-o", "env"], {
          cwd: new URL("../../..", import.meta.url),
          encoding: "utf8",
          stdio: ["ignore", "pipe", "ignore"],
        });
  const values = Object.fromEntries(
    output.split(/\r?\n/).flatMap((line) => {
      const match = /^([A-Z_]+)="(.*)"$/.exec(line.trim());
      return match ? [[match[1], match[2]]] : [];
    }),
  );
  if (!values.API_URL || !values.ANON_KEY)
    throw new Error("Yerel Supabase çalışma bilgileri alınamadı. Önce pnpm db:start çalıştırın.");
  return {
    NEXT_PUBLIC_SUPABASE_ANON_KEY: values.ANON_KEY,
    NEXT_PUBLIC_SUPABASE_URL: values.API_URL,
    SUPABASE_ANON_KEY: values.ANON_KEY,
    SUPABASE_URL: values.API_URL,
  };
}
