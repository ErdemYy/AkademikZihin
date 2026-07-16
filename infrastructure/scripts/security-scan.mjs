import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { extname, resolve } from "node:path";

const root = resolve(import.meta.dirname, "../..");
const findings = [];
const textExtensions = new Set([
  ".dart",
  ".env",
  ".json",
  ".js",
  ".md",
  ".mjs",
  ".sql",
  ".ts",
  ".tsx",
  ".yaml",
  ".yml",
]);
const ignored = new Set([".git", ".next", ".runtime", "build", "coverage", "node_modules"]);
const secretPatterns = [
  ["JWT", /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g],
  ["Supabase secret", /sb_secret_[A-Za-z0-9_-]{12,}/g],
  ["private key", /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g],
  ["OpenAI key", /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}/g],
  ["Telegram bot token", /\b\d{8,10}:[A-Za-z0-9_-]{30,}\b/g],
];
const clientForbidden = [
  "SUPABASE_SERVICE_ROLE_KEY",
  "GOOGLE_CLIENT_SECRET",
  "GOOGLE_TOKEN_ENCRYPTION_KEY",
  "EMAIL_TOKEN_ENCRYPTION_KEY",
  "N8N_WEBHOOK_JWT_SECRET",
  "N8N_EMAIL_GATEWAY_JWT_SECRET",
  "TELEGRAM_BOT_TOKEN",
  "OPENAI_API_KEY",
  "FIREBASE_PRIVATE_KEY",
];
const matches = (pattern, content) => {
  pattern.lastIndex = 0;
  return pattern.test(content);
};

function walk(directory) {
  for (const name of readdirSync(directory)) {
    if (ignored.has(name)) continue;
    const path = resolve(directory, name);
    const stat = statSync(path);
    if (stat.isDirectory()) walk(path);
    else if (textExtensions.has(extname(name)) && !name.endsWith(".env.example"))
      inspectText(path, readFileSync(path, "utf8"));
  }
}

function inspectText(path, content) {
  const sanitized = content.replaceAll(
    "123456789:abcdefghijklmnopqrstuvwxyz_ABC",
    "[KNOWN_MOCK_TELEGRAM_TOKEN]",
  );
  for (const [label, pattern] of secretPatterns)
    if (matches(pattern, sanitized)) findings.push(`${path}: possible ${label}`);
}

walk(resolve(root, "apps"));
walk(resolve(root, "infrastructure"));
walk(resolve(root, "n8n"));
walk(resolve(root, "packages"));
walk(resolve(root, "supabase"));

for (const artifact of [
  resolve(root, "apps/web/.next/static"),
  resolve(root, "apps/mobile/build/app/outputs/flutter-apk/app-debug.apk"),
]) {
  if (!existsSync(artifact)) continue;
  const content = statSync(artifact).isDirectory()
    ? readdirSync(artifact, { recursive: true })
        .filter((entry) => typeof entry === "string")
        .map((entry) => resolve(artifact, entry))
        .filter((entry) => existsSync(entry) && statSync(entry).isFile())
        .map((entry) => readFileSync(entry).toString("latin1"))
        .join("\n")
    : readFileSync(artifact).toString("latin1");
  for (const identifier of clientForbidden)
    if (content.includes(identifier)) findings.push(`${artifact}: forbidden ${identifier}`);
  for (const [label, pattern] of secretPatterns)
    if (matches(pattern, content)) findings.push(`${artifact}: possible ${label}`);
}

if (findings.length) {
  console.error(findings.join("\n"));
  process.exit(1);
}
console.log("Secret scan clean: source, workflows, browser bundle and available APK checked.");
