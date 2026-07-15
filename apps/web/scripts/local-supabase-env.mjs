import { spawnSync } from "node:child_process";

export function loadLocalSupabaseEnvironment() {
  const result =
    process.platform === "win32"
      ? spawnSync(
          process.env.ComSpec ?? "cmd.exe",
          ["/d", "/s", "/c", "pnpm exec supabase status -o env"],
          {
            cwd: new URL("../../..", import.meta.url),
            encoding: "utf8",
          },
        )
      : spawnSync("pnpm", ["exec", "supabase", "status", "-o", "env"], {
          cwd: new URL("../../..", import.meta.url),
          encoding: "utf8",
        });
  if (result.status !== 0) throw new Error("Yerel Supabase durumu okunamadı.");
  const output = `${result.stdout ?? ""}\n${result.stderr ?? ""}`;
  const values = Object.fromEntries(
    output.split(/\r?\n/).flatMap((line) => {
      const match = /^([A-Z_]+)="(.*)"$/.exec(line.trim());
      return match ? [[match[1], match[2]]] : [];
    }),
  );
  const apiUrl = values.API_URL ?? values.REST_URL?.replace(/\/rest\/v1\/?$/, "");
  const serviceRoleKey = values.SERVICE_ROLE_KEY ?? values.SECRET_KEY;
  if (!apiUrl || !values.ANON_KEY || !serviceRoleKey)
    throw new Error("Yerel Supabase çalışma bilgileri alınamadı. Önce pnpm db:start çalıştırın.");
  return {
    NEXT_PUBLIC_SUPABASE_ANON_KEY: values.ANON_KEY,
    NEXT_PUBLIC_SUPABASE_URL: apiUrl,
    SUPABASE_ANON_KEY: values.ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: serviceRoleKey,
    SUPABASE_URL: apiUrl,
  };
}
