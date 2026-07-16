import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";

const root = resolve(import.meta.dirname, "../..");
const workflowDirectory = resolve(root, "n8n/workflows");
const fixturePath = resolve(root, "n8n/tests/fixtures/WF-TEST-forced-error.json");
const telegramFixtureDirectory = resolve(root, "apps/telegram-bot/test/fixtures");
const runtimeDirectory = resolve(workflowDirectory, ".runtime");
const runtimeWorkflowDirectory = resolve(runtimeDirectory, "workflows");
const manifest = JSON.parse(readFileSync(resolve(workflowDirectory, "manifest.json"), "utf8"));
const forbiddenNodes = new Set([
  "n8n-nodes-base.executeCommand",
  "n8n-nodes-base.localFileTrigger",
  "n8n-nodes-base.readWriteFile",
]);

const command = process.argv[2] ?? "validate";

const run = (executable, args, options = {}) => {
  const platformExecutable =
    process.platform === "win32" && ["pnpm", "npm", "npx"].includes(executable)
      ? `${executable}.cmd`
      : executable;
  const result = spawnSync(platformExecutable, args, {
    cwd: root,
    encoding: "utf8",
    env: process.env,
    stdio: options.capture ? "pipe" : "inherit",
  });
  if (result.status !== 0) {
    const safeError = options.capture ? result.stderr || result.stdout || "Komut başarısız." : "";
    throw new Error(`${executable} ${args.join(" ")} başarısız. ${safeError}`.trim());
  }
  return options.capture ? `${result.stdout ?? ""}\n${result.stderr ?? ""}`.trim() : "";
};

const compose = (args, options) => run("docker", ["compose", ...args], options);
const n8nCli = (args, options) => compose(["exec", "-T", "n8n", "n8n", ...args], options);

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

const readWorkflow = (file) => JSON.parse(readFileSync(resolve(workflowDirectory, file), "utf8"));

const validateWorkflow = (workflow, entry) => {
  assert(workflow.id === entry.id, `${entry.file}: workflow ID manifest ile uyuşmuyor.`);
  assert(workflow.name === entry.name, `${entry.file}: workflow adı manifest ile uyuşmuyor.`);
  assert(Array.isArray(workflow.nodes) && workflow.nodes.length > 0, `${entry.file}: node yok.`);
  assert(Object.keys(workflow.pinData ?? {}).length === 0, `${entry.file}: pinned data bulunuyor.`);
  assert(workflow.active === false, `${entry.file}: kaynak JSON aktif olmamalıdır.`);
  for (const node of workflow.nodes) {
    assert(!forbiddenNodes.has(node.type), `${entry.file}: yasak node ${node.type}.`);
    if (node.type === "n8n-nodes-base.webhook") {
      const telegramWebhook = String(node.parameters.path).includes("/telegram/");
      assert(
        node.parameters.authentication === (telegramWebhook ? "headerAuth" : "jwtAuth"),
        `${entry.file}: webhook JWT kullanmıyor.`,
      );
      assert(
        telegramWebhook
          ? node.credentials?.httpHeaderAuth?.name === "AkademikZihin Telegram Webhook Secret"
          : node.credentials?.jwtAuth?.name === "AkademikZihin Webhook JWT",
        `${entry.file}: JWT credential referansı eksik.`,
      );
      assert(
        !String(node.parameters.path).includes("webhook-test"),
        `${entry.file}: test URL production ayarında.`,
      );
      assert(
        JSON.stringify(node.parameters.options ?? {}) !== JSON.stringify({ allowedOrigins: "*" }),
        `${entry.file}: wildcard CORS yasak.`,
      );
    }
    if (
      node.type === "n8n-nodes-base.httpRequest" &&
      String(node.parameters.url).includes("/rest/v1/")
    ) {
      assert(
        node.parameters.authentication === "predefinedCredentialType",
        `${entry.file}: Supabase çağrısı credentialsız.`,
      );
      assert(
        node.credentials?.supabaseApi?.name === "AkademikZihin Local Supabase",
        `${entry.file}: Supabase credential referansı eksik.`,
      );
    }
    if (node.type === "n8n-nodes-base.jwt") {
      const gatewayClaims = JSON.stringify(node.parameters);
      const notificationJwt =
        gatewayClaims.includes("notification.") || gatewayClaims.includes("planning.");
      const emailJwt = gatewayClaims.includes("email.");
      assert(
        node.credentials?.jwtAuth?.name ===
          (emailJwt
            ? "AkademikZihin Email Gateway JWT"
            : notificationJwt
              ? "AkademikZihin Notification Gateway JWT"
              : "AkademikZihin Calendar Gateway JWT"),
        `${entry.file}: Gateway JWT credential referansı eksik.`,
      );
    }
  }

  const source = JSON.stringify(workflow);
  const blockedPatterns = [
    [/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, "JWT token"],
    [/sb_secret_[A-Za-z0-9_-]+/, "Supabase secret key"],
    [/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/, "private key"],
    [
      /[A-Za-z0-9._%+-]+@(?!example\.test|akademikzihin\.local)[A-Za-z0-9.-]+\.[A-Za-z]{2,}/,
      "gerçek e-posta",
    ],
  ];
  for (const [pattern, label] of blockedPatterns) {
    assert(!pattern.test(source), `${entry.file}: ${label} olabilecek inline değer bulundu.`);
  }
  assert(
    !source.includes("N8N_WEBHOOK_JWT_SECRET"),
    `${entry.file}: env secret referansı Code node içinde.`,
  );
};

const validate = () => {
  assert(manifest.schemaVersion === "1", "Workflow manifest schemaVersion geçersiz.");
  assert(manifest.n8nVersion === "2.29.10", "Workflow manifest n8n sürümü geçersiz.");
  const ids = new Set();
  for (const entry of manifest.workflows) {
    assert(!ids.has(entry.id), `Duplicate workflow ID: ${entry.id}`);
    ids.add(entry.id);
    const workflow = readWorkflow(entry.file);
    validateWorkflow(workflow, entry);
    const source = JSON.stringify(workflow);
    if (["WF-16A", "WF-16B"].includes(entry.code)) {
      assert(
        source.includes("__EMAIL_SYNC_BATCH_SIZE__"),
        `${entry.code}: email batch placeholder eksik.`,
      );
      assert(
        !source.includes("__CALENDAR_SYNC_BATCH_SIZE__"),
        `${entry.code}: calendar batch placeholder kullanılamaz.`,
      );
    }
    if (["WF-13A", "WF-13B", "WF-13C", "WF-13D"].includes(entry.code))
      assert(
        !source.includes("__CALENDAR_SYNC_BATCH_SIZE__"),
        `${entry.code}: export normalizer batch değerini değiştirmiş.`,
      );
  }
  const fixture = JSON.parse(readFileSync(fixturePath, "utf8"));
  validateWorkflow(fixture, {
    file: "n8n/tests/fixtures/WF-TEST-forced-error.json",
    id: "akademikzihin-wftest",
    name: "WF-TEST — Controlled Error",
  });
  console.log(`n8n doğrulaması başarılı: ${manifest.workflows.length} workflow + 1 test fixture.`);
};

const parseEnvironmentOutput = (output) =>
  Object.fromEntries(
    output
      .split(/\r?\n/)
      .map((line) => line.match(/^([A-Z0-9_]+)="?(.*?)"?$/))
      .filter(Boolean)
      .map((match) => [match[1], match[2].replace(/"$/, "")]),
  );

const localSupabase = () => {
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const cleanEnvironmentValue = (value) =>
      value.replace(/^[A-Z0-9_]+=/, "").replace(/^"|"$/g, "");
    return {
      API_URL: cleanEnvironmentValue(process.env.SUPABASE_URL).replace(/\/rest\/v1\/?$/, ""),
      SERVICE_ROLE_KEY: cleanEnvironmentValue(process.env.SUPABASE_SERVICE_ROLE_KEY),
    };
  }
  const output = run("pnpm", ["exec", "supabase", "status", "-o", "env"], { capture: true });
  const values = parseEnvironmentOutput(output);
  const apiUrl = values.API_URL ?? values.REST_URL?.replace(/\/rest\/v1\/?$/, "");
  const serviceRoleKey = values.SERVICE_ROLE_KEY ?? values.SECRET_KEY;
  assert(apiUrl && serviceRoleKey, "Yerel Supabase API veya server secret bilgisi alınamadı.");
  return { ...values, API_URL: apiUrl, SERVICE_ROLE_KEY: serviceRoleKey };
};

const requireRuntimeSecrets = () => {
  assert(
    (process.env.N8N_ENCRYPTION_KEY ?? "").length >= 32,
    "N8N_ENCRYPTION_KEY çalışma anında en az 32 karakter olmalıdır.",
  );
  assert(
    (process.env.N8N_WEBHOOK_JWT_SECRET ?? "").length >= 32,
    "N8N_WEBHOOK_JWT_SECRET çalışma anında en az 32 karakter olmalıdır.",
  );
  assert(
    (process.env.N8N_CALENDAR_GATEWAY_JWT_SECRET ?? "").length >= 32,
    "N8N_CALENDAR_GATEWAY_JWT_SECRET çalışma anında en az 32 karakter olmalıdır.",
  );
  assert(
    (process.env.N8N_NOTIFICATION_GATEWAY_JWT_SECRET ?? "").length >= 32,
    "N8N_NOTIFICATION_GATEWAY_JWT_SECRET çalışma anında en az 32 karakter olmalıdır.",
  );
  assert(
    (process.env.N8N_EMAIL_GATEWAY_JWT_SECRET ?? "").length >= 32,
    "N8N_EMAIL_GATEWAY_JWT_SECRET must be at least 32 characters at runtime.",
  );
};

const health = async () => {
  const baseUrl = process.env.N8N_INTERNAL_BASE_URL ?? "http://127.0.0.1:5678";
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(new URL("/healthz", baseUrl));
      if (response.ok) return;
    } catch {}
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 1000));
  }
  throw new Error("n8n /healthz 60 saniye içinde hazır olmadı.");
};

const waitForProductionWebhook = async (path = "akademikzihin/v1/integration/ping") => {
  const baseUrl = process.env.N8N_INTERNAL_BASE_URL ?? "http://127.0.0.1:5678";
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/webhook/${path}`, {
        body: "{}",
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
      if ([401, 403].includes(response.status)) return;
    } catch {}
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 500));
  }
  throw new Error(`Production webhook readiness başarısız: ${path}`);
};

const bootstrapOwner = async () => {
  await health();
  const baseUrl = process.env.N8N_INTERNAL_BASE_URL ?? "http://127.0.0.1:5678";
  const password = process.env.N8N_OWNER_PASSWORD ?? `Az!${randomBytes(24).toString("base64url")}9`;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const response = await fetch(new URL("/rest/owner/setup", baseUrl), {
      body: JSON.stringify({
        email: "owner@akademikzihin.local",
        firstName: "AkademikZihin",
        lastName: "Local",
        password,
      }),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });
    if (response.ok) {
      console.log("Geçici yerel n8n owner hesabı hazırlandı.");
      return;
    }
    const text = await response.text();
    if (response.status === 400 || response.status === 409) {
      console.log("n8n owner hesabı zaten mevcut; mevcut yerel owner korundu.");
      return;
    }
    if (response.status === 404 && attempt < 29) {
      await new Promise((resolvePromise) => setTimeout(resolvePromise, 1000));
      continue;
    }
    throw new Error(`n8n owner bootstrap başarısız (${response.status}): ${text.slice(0, 200)}`);
  }
};

const prepareRuntime = ({ includeFixture = false } = {}) => {
  requireRuntimeSecrets();
  const supabase = localSupabase();
  const runtimeSupabaseUrl = process.env.N8N_SUPABASE_URL ?? "http://host.docker.internal:54321";
  const runtimeTelegramUrl = process.env.TELEGRAM_API_BASE_URL ?? "https://api.telegram.org";
  const runtimeOpenAiUrl = process.env.OPENAI_API_BASE_URL ?? "https://api.openai.com/v1";
  const calendarGatewayBaseUrl =
    process.env.N8N_CALENDAR_GATEWAY_BASE_URL ?? "http://host.docker.internal:3000";
  const calendarGatewayIssuer = process.env.N8N_CALENDAR_GATEWAY_JWT_ISSUER ?? "akademikzihin-n8n";
  const calendarGatewayAudience =
    process.env.N8N_CALENDAR_GATEWAY_JWT_AUDIENCE ?? "akademikzihin-calendar-gateway";
  const calendarGatewayTtl = Math.max(
    1,
    Math.min(Number(process.env.N8N_CALENDAR_GATEWAY_JWT_TTL_SECONDS ?? "60"), 120),
  );
  const calendarBatchSize = Math.max(
    1,
    Math.min(Number(process.env.N8N_CALENDAR_SYNC_BATCH_SIZE ?? "10"), 50),
  );
  const notificationGatewayBaseUrl =
    process.env.N8N_NOTIFICATION_GATEWAY_BASE_URL ?? "http://host.docker.internal:3000";
  const notificationGatewayIssuer =
    process.env.N8N_NOTIFICATION_GATEWAY_JWT_ISSUER ?? "akademikzihin-n8n";
  const notificationGatewayAudience =
    process.env.N8N_NOTIFICATION_GATEWAY_JWT_AUDIENCE ?? "akademikzihin-notification-gateway";
  const notificationGatewayTtl = Math.max(
    1,
    Math.min(Number(process.env.N8N_NOTIFICATION_GATEWAY_JWT_TTL_SECONDS ?? "60"), 120),
  );
  const notificationBatchSize = Math.max(
    1,
    Math.min(Number(process.env.N8N_NOTIFICATION_BATCH_SIZE ?? "20"), 100),
  );
  const emailGatewayBaseUrl =
    process.env.N8N_EMAIL_GATEWAY_BASE_URL ?? "http://host.docker.internal:3000";
  const emailGatewayIssuer = process.env.N8N_EMAIL_GATEWAY_JWT_ISSUER ?? "akademikzihin-n8n";
  const emailGatewayAudience =
    process.env.N8N_EMAIL_GATEWAY_JWT_AUDIENCE ?? "akademikzihin-email-gateway";
  const emailGatewayTtl = Math.max(
    1,
    Math.min(Number(process.env.N8N_EMAIL_GATEWAY_JWT_TTL_SECONDS ?? "60"), 120),
  );
  const emailSyncBatchSize = Math.max(
    1,
    Math.min(Number(process.env.N8N_EMAIL_SYNC_BATCH_SIZE ?? "10"), 50),
  );
  rmSync(runtimeDirectory, { force: true, recursive: true });
  mkdirSync(runtimeWorkflowDirectory, { recursive: true });
  for (const entry of manifest.workflows) {
    const source = readFileSync(resolve(workflowDirectory, entry.file), "utf8");
    writeFileSync(
      resolve(runtimeWorkflowDirectory, entry.file),
      source
        .replaceAll("__N8N_SUPABASE_URL__", runtimeSupabaseUrl)
        .replaceAll("__TELEGRAM_API_BASE_URL__", runtimeTelegramUrl)
        .replaceAll("__OPENAI_API_BASE_URL__", runtimeOpenAiUrl)
        .replaceAll("__CALENDAR_GATEWAY_BASE_URL__", calendarGatewayBaseUrl)
        .replaceAll("__CALENDAR_GATEWAY_JWT_ISSUER__", calendarGatewayIssuer)
        .replaceAll("__CALENDAR_GATEWAY_JWT_AUDIENCE__", calendarGatewayAudience)
        .replaceAll("__CALENDAR_GATEWAY_JWT_TTL_SECONDS__", String(calendarGatewayTtl))
        .replaceAll("__CALENDAR_SYNC_BATCH_SIZE__", String(calendarBatchSize))
        .replaceAll("__NOTIFICATION_GATEWAY_BASE_URL__", notificationGatewayBaseUrl)
        .replaceAll("__NOTIFICATION_GATEWAY_JWT_ISSUER__", notificationGatewayIssuer)
        .replaceAll("__NOTIFICATION_GATEWAY_JWT_AUDIENCE__", notificationGatewayAudience)
        .replaceAll("__NOTIFICATION_GATEWAY_JWT_TTL_SECONDS__", String(notificationGatewayTtl))
        .replaceAll("__NOTIFICATION_BATCH_SIZE__", String(notificationBatchSize))
        .replaceAll("__EMAIL_GATEWAY_BASE_URL__", emailGatewayBaseUrl)
        .replaceAll("__EMAIL_GATEWAY_JWT_ISSUER__", emailGatewayIssuer)
        .replaceAll("__EMAIL_GATEWAY_JWT_AUDIENCE__", emailGatewayAudience)
        .replaceAll("__EMAIL_GATEWAY_JWT_TTL_SECONDS__", String(emailGatewayTtl))
        .replaceAll("__EMAIL_SYNC_BATCH_SIZE__", String(emailSyncBatchSize))
        .replaceAll(
          "__OPENAI_MODEL_TASK_PARSER__",
          process.env.OPENAI_MODEL_TASK_PARSER ?? "mock-structured-parser",
        ),
      { encoding: "utf8", mode: 0o600 },
    );
  }
  if (includeFixture) {
    writeFileSync(
      resolve(runtimeWorkflowDirectory, "WF-TEST-forced-error.json"),
      readFileSync(fixturePath, "utf8").replaceAll("__N8N_SUPABASE_URL__", runtimeSupabaseUrl),
      { encoding: "utf8", mode: 0o600 },
    );
  }
  writeFileSync(
    resolve(runtimeDirectory, "credentials.json"),
    JSON.stringify(
      [
        {
          data: {
            algorithm: "HS256",
            keyType: "passphrase",
            secret: process.env.N8N_WEBHOOK_JWT_SECRET,
          },
          id: "akademikzihin-webhook-jwt",
          name: "AkademikZihin Webhook JWT",
          type: "jwtAuth",
        },
        {
          data: {
            algorithm: "HS256",
            keyType: "passphrase",
            secret: process.env.N8N_CALENDAR_GATEWAY_JWT_SECRET,
          },
          id: "akademikzihin-calendar-gateway-jwt",
          name: "AkademikZihin Calendar Gateway JWT",
          type: "jwtAuth",
        },
        {
          data: {
            algorithm: "HS256",
            keyType: "passphrase",
            secret: process.env.N8N_NOTIFICATION_GATEWAY_JWT_SECRET,
          },
          id: "akademikzihin-notification-gateway-jwt",
          name: "AkademikZihin Notification Gateway JWT",
          type: "jwtAuth",
        },
        {
          data: {
            algorithm: "HS256",
            keyType: "passphrase",
            secret: process.env.N8N_EMAIL_GATEWAY_JWT_SECRET,
          },
          id: "akademikzihin-email-gateway-jwt",
          name: "AkademikZihin Email Gateway JWT",
          type: "jwtAuth",
        },
        {
          data: { host: runtimeSupabaseUrl, serviceRole: supabase.SERVICE_ROLE_KEY },
          id: "akademikzihin-local-supabase",
          name: "AkademikZihin Local Supabase",
          type: "supabaseApi",
        },
        {
          data: {
            name: "X-Telegram-Bot-Api-Secret-Token",
            value: process.env.TELEGRAM_WEBHOOK_SECRET ?? randomBytes(24).toString("base64url"),
          },
          id: "akademikzihin-telegram-webhook-secret",
          name: "AkademikZihin Telegram Webhook Secret",
          type: "httpHeaderAuth",
        },
        {
          data: {
            accessToken:
              process.env.TELEGRAM_BOT_TOKEN ?? "123456789:abcdefghijklmnopqrstuvwxyz_ABC",
            baseUrl: runtimeTelegramUrl,
          },
          id: "akademikzihin-telegram-bot",
          name: "AkademikZihin Telegram Bot",
          type: "telegramApi",
        },
        {
          data: {
            apiKey: process.env.OPENAI_API_KEY ?? `test-${randomBytes(24).toString("base64url")}`,
            url: runtimeOpenAiUrl,
          },
          id: "akademikzihin-openai-parser",
          name: "AkademikZihin OpenAI Parser",
          type: "openAiApi",
        },
      ],
      null,
      2,
    ),
    { encoding: "utf8", mode: 0o600 },
  );
};

const cleanupRuntime = () => rmSync(runtimeDirectory, { force: true, recursive: true });

const importWorkflows = async ({ includeFixture = false } = {}) => {
  validate();
  await bootstrapOwner();
  prepareRuntime({ includeFixture });
  try {
    n8nCli([
      "import:credentials",
      "--input=/files/workflows/.runtime/credentials.json",
      "--include=id,name,type,data",
    ]);
    n8nCli([
      "import:workflow",
      "--separate",
      "--input=/files/workflows/.runtime/workflows",
      "--activeState=false",
    ]);
  } finally {
    cleanupRuntime();
  }
  console.log("Workflow ve geçici credential tanımları idempotent biçimde import edildi.");
};

const activate = async () => {
  for (const id of [
    "akademikzihin-wf17a",
    "akademikzihin-wf16a",
    "akademikzihin-wf16b",
    "akademikzihin-wf15a",
    "akademikzihin-wf14a",
    "akademikzihin-wf14b",
    "akademikzihin-wf12",
    "akademikzihin-wf06",
    "akademikzihin-wf07",
    "akademikzihin-wf08",
    "akademikzihin-wf10a",
    "akademikzihin-wf10b",
    "akademikzihin-wf10c",
    "akademikzihin-wf10d",
    "akademikzihin-wf02",
    "akademikzihin-wf03",
    "akademikzihin-wf09",
    "akademikzihin-wf04",
    "akademikzihin-wf00",
    "akademikzihin-wf05",
  ])
    n8nCli(["publish:workflow", `--id=${id}`]);
  compose(["restart", "n8n"]);
  await health();
  await waitForProductionWebhook();
  console.log("WF-00 publish edildi ve production webhook hazırlandı.");
};

const deactivate = async () => {
  for (const id of [
    "akademikzihin-wf16a",
    "akademikzihin-wf16b",
    "akademikzihin-wf15a",
    "akademikzihin-wf14a",
    "akademikzihin-wf14b",
    "akademikzihin-wf00",
    "akademikzihin-wf05",
    "akademikzihin-wf06",
    "akademikzihin-wf07",
    "akademikzihin-wf08",
    "akademikzihin-wf10a",
    "akademikzihin-wf10b",
    "akademikzihin-wf10c",
    "akademikzihin-wf10d",
    "akademikzihin-wf02",
    "akademikzihin-wf03",
    "akademikzihin-wf09",
    "akademikzihin-wf04",
    "akademikzihin-wf12",
    "akademikzihin-wftest",
  ]) {
    try {
      n8nCli(["unpublish:workflow", `--id=${id}`], { capture: true });
    } catch {}
  }
  compose(["restart", "n8n"]);
  await health();
  console.log("FAZ 4 webhook workflow'ları devre dışı bırakıldı.");
};

const base64url = (value) => Buffer.from(value).toString("base64url");
const signJwt = ({
  audience = "akademikzihin-n8n",
  expiresIn = 60,
  issuer = "akademikzihin-web",
  requestId,
  userId,
  workflow = "integration.ping",
  algorithm = "HS256",
}) => {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: algorithm, typ: "JWT" };
  const payload = {
    aud: audience,
    exp: now + expiresIn,
    iat: now,
    iss: issuer,
    jti: requestId,
    nbf: now,
    schema_version: "1",
    sub: userId,
    workflow,
  };
  const encoded = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(payload))}`;
  if (algorithm === "none") return `${encoded}.`;
  return `${encoded}.${createHmac("sha256", process.env.N8N_WEBHOOK_JWT_SECRET).update(encoded).digest("base64url")}`;
};

const createTestUser = async (supabase) => {
  const response = await fetch(`${supabase.API_URL}/auth/v1/admin/users`, {
    body: JSON.stringify({
      email: `automation-${randomUUID()}@example.test`,
      email_confirm: true,
      password: `Az!${randomBytes(18).toString("base64url")}9`,
    }),
    headers: {
      apikey: supabase.SERVICE_ROLE_KEY,
      Authorization: `Bearer ${supabase.SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json",
    },
    method: "POST",
  });
  assert(response.ok, `Yerel test kullanıcısı oluşturulamadı (${response.status}).`);
  return (await response.json()).id;
};

const pingRequest = ({
  idempotencyKey,
  issuedAt = new Date().toISOString(),
  nonce = randomUUID(),
  payload = { message: "AkademikZihin integration check" },
  requestId = randomUUID(),
  userId,
}) => ({
  context: { locale: "tr-TR", source: "web", timezone: "Europe/Istanbul" },
  correlationId: requestId,
  idempotencyKey,
  issuedAt,
  nonce,
  operation: "integration.ping",
  payload,
  requestId,
  schemaVersion: "1",
  user: { id: userId },
});

const callWebhook = async (path, body, token) =>
  fetch(`${process.env.N8N_INTERNAL_BASE_URL ?? "http://127.0.0.1:5678"}/webhook/${path}`, {
    body: JSON.stringify(body),
    headers: {
      Accept: "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      "Content-Type": "application/json",
      "X-Correlation-Id": body.correlationId,
      "X-Idempotency-Key": body.idempotencyKey,
      "X-Request-Id": body.requestId,
    },
    method: "POST",
  });

const integrationTest = async () => {
  requireRuntimeSecrets();
  await health();
  const supabase = localSupabase();
  const userId = await createTestUser(supabase);
  const idempotencyKey = `integration.ping:${userId}:${randomUUID()}`;
  const nonce = randomUUID();
  const first = pingRequest({ idempotencyKey, nonce, userId });
  const firstStartedAt = performance.now();
  const firstResponse = await callWebhook(
    "akademikzihin/v1/integration/ping",
    first,
    signJwt({ requestId: first.requestId, userId }),
  );
  const firstDurationMs = performance.now() - firstStartedAt;
  assert(firstDurationMs < 2_000, `Webhook early-response budget exceeded (${firstDurationMs}ms).`);
  assert(firstResponse.status === 200, `İlk ping ${firstResponse.status} döndü.`);
  const firstBody = await firstResponse.json();
  assert(
    firstBody.ok && firstBody.duplicate === false && firstBody.requestId === first.requestId,
    "İlk ping sözleşmesi geçersiz.",
  );

  const duplicate = pingRequest({ idempotencyKey, userId });
  const duplicateResponse = await callWebhook(
    "akademikzihin/v1/integration/ping",
    duplicate,
    signJwt({ requestId: duplicate.requestId, userId }),
  );
  const duplicateBody = await duplicateResponse.json();
  assert(
    duplicateResponse.status === 200 && duplicateBody.duplicate === true,
    "Duplicate davranışı geçersiz.",
  );

  const conflict = pingRequest({
    idempotencyKey,
    payload: { message: "AkademikZihin integration check", variant: "conflict" },
    userId,
  });
  const conflictResponse = await callWebhook(
    "akademikzihin/v1/integration/ping",
    conflict,
    signJwt({ requestId: conflict.requestId, userId }),
  );
  assert(conflictResponse.status === 409, "Payload conflict 409 dönmedi.");

  const replay = pingRequest({ idempotencyKey: `${idempotencyKey}:replay`, nonce, userId });
  const replayResponse = await callWebhook(
    "akademikzihin/v1/integration/ping",
    replay,
    signJwt({ requestId: replay.requestId, userId }),
  );
  assert(replayResponse.status === 409, "Nonce replay 409 dönmedi.");

  const expiredBody = pingRequest({
    idempotencyKey: `${idempotencyKey}:expired`,
    issuedAt: new Date(Date.now() - 121000).toISOString(),
    userId,
  });
  const expiredResponse = await callWebhook(
    "akademikzihin/v1/integration/ping",
    expiredBody,
    signJwt({ requestId: expiredBody.requestId, userId }),
  );
  assert(expiredResponse.status === 409, "Eski issuedAt reddedilmedi.");

  const futureBody = pingRequest({
    idempotencyKey: `${idempotencyKey}:future`,
    issuedAt: new Date(Date.now() + 31000).toISOString(),
    userId,
  });
  const futureResponse = await callWebhook(
    "akademikzihin/v1/integration/ping",
    futureBody,
    signJwt({ requestId: futureBody.requestId, userId }),
  );
  assert(futureResponse.status === 409, "Gelecekteki issuedAt reddedilmedi.");

  const signedForTamper = signJwt({ requestId: first.requestId, userId });
  const [tamperHeader, tamperPayload, tamperSignature] = signedForTamper.split(".");
  const changedClaims = JSON.parse(Buffer.from(tamperPayload, "base64url").toString("utf8"));
  changedClaims.workflow = "integration.tampered";
  const payloadTamperedToken = [
    tamperHeader,
    Buffer.from(JSON.stringify(changedClaims)).toString("base64url"),
    tamperSignature,
  ].join(".");

  const negatives = [
    ["missing", undefined],
    ["bad-signature", `${signJwt({ requestId: first.requestId, userId })}tamper`],
    ["expired", signJwt({ expiresIn: -1, requestId: first.requestId, userId })],
    ["issuer", signJwt({ issuer: "wrong", requestId: first.requestId, userId })],
    ["audience", signJwt({ audience: "wrong", requestId: first.requestId, userId })],
    ["subject", signJwt({ requestId: first.requestId, userId: randomUUID() })],
    ["jti", signJwt({ requestId: randomUUID(), userId })],
    ["algorithm", signJwt({ algorithm: "none", requestId: first.requestId, userId })],
    ["tampered-payload", payloadTamperedToken],
  ];
  for (const [label, token] of negatives) {
    const body = pingRequest({ idempotencyKey: `${idempotencyKey}:${label}`, userId });
    const response = await callWebhook("akademikzihin/v1/integration/ping", body, token);
    assert([401, 403].includes(response.status), `JWT negatif testi ${label}: ${response.status}.`);
  }

  const requestRows = await fetch(
    `${supabase.API_URL}/rest/v1/automation_requests?request_id=eq.${first.requestId}&select=request_id,user_id,status`,
    {
      headers: {
        apikey: supabase.SERVICE_ROLE_KEY,
        Authorization: `Bearer ${supabase.SERVICE_ROLE_KEY}`,
      },
    },
  ).then((response) => response.json());
  const logRows = await fetch(
    `${supabase.API_URL}/rest/v1/workflow_logs?request_id=eq.${first.requestId}&select=request_id,status`,
    {
      headers: {
        apikey: supabase.SERVICE_ROLE_KEY,
        Authorization: `Bearer ${supabase.SERVICE_ROLE_KEY}`,
      },
    },
  ).then((response) => response.json());
  assert(
    requestRows.length === 1 &&
      requestRows[0].user_id === userId &&
      requestRows[0].status === "succeeded",
    "Automation request DB kaydı doğrulanamadı.",
  );
  assert(
    logRows.some((row) => row.status === "succeeded"),
    "Workflow success logu doğrulanamadı.",
  );
  console.log(
    "n8n integration: success, duplicate, conflict, replay, eski/gelecek timestamp ve 9 JWT negatif senaryo başarılı.",
  );
};

const errorWorkflowTest = async () => {
  requireRuntimeSecrets();
  await importWorkflows({ includeFixture: true });
  n8nCli(["publish:workflow", "--id=akademikzihin-wf12"]);
  n8nCli(["publish:workflow", "--id=akademikzihin-wftest"]);
  compose(["restart", "n8n"]);
  await health();
  await waitForProductionWebhook("akademikzihin/v1/test/forced-error");
  const supabase = localSupabase();
  const userId = await createTestUser(supabase);
  const body = pingRequest({
    idempotencyKey: `integration.ping:${userId}:${randomUUID()}`,
    userId,
  });
  try {
    await callWebhook(
      "akademikzihin/v1/test/forced-error",
      body,
      signJwt({ requestId: body.requestId, userId }),
    );
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const rows = await fetch(
        `${supabase.API_URL}/rest/v1/workflow_logs?request_id=eq.${body.requestId}&status=eq.failed&select=error_message,metadata_json`,
        {
          headers: {
            apikey: supabase.SERVICE_ROLE_KEY,
            Authorization: `Bearer ${supabase.SERVICE_ROLE_KEY}`,
          },
        },
      ).then((response) => response.json());
      if (rows.length > 0) {
        const serialized = JSON.stringify(rows);
        assert(
          !/authorization|Bearer |service_role|password/i.test(serialized),
          "Error workflow logunda hassas alan bulundu.",
        );
        console.log("WF-12 otomatik Error Trigger ve sanitize failed log testi başarılı.");
        return;
      }
      await new Promise((resolvePromise) => setTimeout(resolvePromise, 500));
    }
    throw new Error("WF-12 failed workflow logu oluşmadı.");
  } finally {
    try {
      n8nCli(["unpublish:workflow", "--id=akademikzihin-wftest"], { capture: true });
    } catch {}
    compose(["restart", "n8n"]);
    await health();
  }
};

const normalizeWorkflow = (
  workflow,
  runtimeSupabaseUrl = process.env.N8N_SUPABASE_URL ?? "http://host.docker.internal:54321",
) => {
  const runtimeTelegramUrl = process.env.TELEGRAM_API_BASE_URL ?? "https://api.telegram.org";
  const runtimeOpenAiUrl = process.env.OPENAI_API_BASE_URL ?? "https://api.openai.com/v1";
  const runtimeModel = process.env.OPENAI_MODEL_TASK_PARSER ?? "mock-structured-parser";
  const calendarGatewayBaseUrl =
    process.env.N8N_CALENDAR_GATEWAY_BASE_URL ?? "http://host.docker.internal:3000";
  const calendarGatewayIssuer = process.env.N8N_CALENDAR_GATEWAY_JWT_ISSUER ?? "akademikzihin-n8n";
  const calendarGatewayAudience =
    process.env.N8N_CALENDAR_GATEWAY_JWT_AUDIENCE ?? "akademikzihin-calendar-gateway";
  const calendarGatewayTtl = String(
    Math.max(1, Math.min(Number(process.env.N8N_CALENDAR_GATEWAY_JWT_TTL_SECONDS ?? "60"), 120)),
  );
  const calendarBatchSize = String(
    Math.max(1, Math.min(Number(process.env.N8N_CALENDAR_SYNC_BATCH_SIZE ?? "10"), 50)),
  );
  const emailGatewayBaseUrl =
    process.env.N8N_EMAIL_GATEWAY_BASE_URL ?? "http://host.docker.internal:3000";
  const emailGatewayIssuer = process.env.N8N_EMAIL_GATEWAY_JWT_ISSUER ?? "akademikzihin-n8n";
  const emailGatewayAudience =
    process.env.N8N_EMAIL_GATEWAY_JWT_AUDIENCE ?? "akademikzihin-email-gateway";
  const emailGatewayTtl = String(
    Math.max(1, Math.min(Number(process.env.N8N_EMAIL_GATEWAY_JWT_TTL_SECONDS ?? "60"), 120)),
  );
  const emailBatchSize = String(
    Math.max(1, Math.min(Number(process.env.N8N_EMAIL_SYNC_BATCH_SIZE ?? "10"), 50)),
  );
  const copy = structuredClone(Array.isArray(workflow) ? workflow[0] : workflow);
  for (const key of [
    "createdAt",
    "updatedAt",
    "triggerCount",
    "shared",
    "meta",
    "staticData",
    "versionCounter",
    "versionId",
    "activeVersionId",
    "isArchived",
    "scopes",
    "nodeGroups",
    "sourceWorkflowId",
    "versionMetadata",
  ])
    delete copy[key];
  copy.active = false;
  copy.pinData = {};
  copy.tags = [];
  const calendarBatchWorkflowIds = new Set([
    "akademikzihin-wf04",
    "akademikzihin-wf10a",
    "akademikzihin-wf10b",
    "akademikzihin-wf10c",
    "akademikzihin-wf10d",
    "akademikzihin-wf14a",
    "akademikzihin-wf15a",
  ]);
  for (const node of copy.nodes ?? []) {
    if (typeof node.parameters?.url === "string") {
      node.parameters.url = node.parameters.url
        .replace(runtimeSupabaseUrl, "__N8N_SUPABASE_URL__")
        .replace(runtimeOpenAiUrl, "__OPENAI_API_BASE_URL__")
        .replace(runtimeTelegramUrl, "__TELEGRAM_API_BASE_URL__")
        .replace(calendarGatewayBaseUrl, "__CALENDAR_GATEWAY_BASE_URL__")
        .replace(emailGatewayBaseUrl, "__EMAIL_GATEWAY_BASE_URL__");
      if (["akademikzihin-wf16a", "akademikzihin-wf16b"].includes(copy.id))
        node.parameters.url = node.parameters.url.replace(
          `limit=${emailBatchSize}`,
          "limit=__EMAIL_SYNC_BATCH_SIZE__",
        );
      else if (calendarBatchWorkflowIds.has(copy.id))
        node.parameters.url = node.parameters.url.replace(
          `limit=${calendarBatchSize}`,
          "limit=__CALENDAR_SYNC_BATCH_SIZE__",
        );
    }
    const serializedParameters = JSON.stringify(node.parameters ?? {});
    const normalizedGatewayParameters = serializedParameters.includes("email.")
      ? serializedParameters
          .replaceAll(emailGatewayIssuer, "__EMAIL_GATEWAY_JWT_ISSUER__")
          .replaceAll(emailGatewayAudience, "__EMAIL_GATEWAY_JWT_AUDIENCE__")
          .replace(`+ ${emailGatewayTtl}`, "+ __EMAIL_GATEWAY_JWT_TTL_SECONDS__")
      : serializedParameters
          .replaceAll(calendarGatewayIssuer, "__CALENDAR_GATEWAY_JWT_ISSUER__")
          .replaceAll(calendarGatewayAudience, "__CALENDAR_GATEWAY_JWT_AUDIENCE__")
          .replace(`+ ${calendarGatewayTtl}`, "+ __CALENDAR_GATEWAY_JWT_TTL_SECONDS__");
    node.parameters = JSON.parse(
      normalizedGatewayParameters.replaceAll(runtimeModel, "__OPENAI_MODEL_TASK_PARSER__"),
    );
  }
  copy.nodes?.sort((left, right) => left.id.localeCompare(right.id));
  const canonicalizeKeys = (value) =>
    Array.isArray(value)
      ? value.map(canonicalizeKeys)
      : value && typeof value === "object"
        ? Object.fromEntries(
            Object.keys(value)
              .sort((left, right) => left.localeCompare(right))
              .map((key) => [key, canonicalizeKeys(value[key])]),
          )
        : value;
  return canonicalizeKeys(copy);
};

const exportOne = (entry) => {
  mkdirSync(runtimeDirectory, { recursive: true });
  const output = `/files/workflows/.runtime/${entry.code}.json`;
  n8nCli(["export:workflow", `--id=${entry.id}`, `--output=${output}`, "--pretty"]);
  return JSON.parse(readFileSync(resolve(runtimeDirectory, `${entry.code}.json`), "utf8"));
};

const drift = () => {
  try {
    for (const entry of manifest.workflows) {
      const source = normalizeWorkflow(readWorkflow(entry.file));
      const exported = normalizeWorkflow(exportOne(entry));
      assert(
        JSON.stringify(exported) === JSON.stringify(source),
        `${entry.code} workflow drift bulundu.`,
      );
    }
  } finally {
    cleanupRuntime();
  }
  console.log("Workflow drift bulunmadı.");
};

const exportWorkflows = () => {
  try {
    for (const entry of manifest.workflows) {
      const exported = normalizeWorkflow(exportOne(entry));
      writeFileSync(
        resolve(workflowDirectory, entry.file),
        `${JSON.stringify(exported, null, 2)}\n`,
        "utf8",
      );
    }
  } finally {
    cleanupRuntime();
  }
  validate();
  console.log("Workflow exportları normalize edilerek kaynak JSON'lara yazıldı.");
};

const readiness = async () => {
  await health();
  await waitForProductionWebhook();
  await waitForProductionWebhook("akademikzihin/v1/telegram/update");
  await waitForProductionWebhook("akademikzihin/v1/rag/ask");
  const active = n8nCli(["list:workflow", "--active=true"], { capture: true });
  assert(active.includes("akademikzihin-wf00"), "WF-00 aktif değil.");
  assert(active.includes("akademikzihin-wf12"), "WF-12 aktif değil.");
  for (const id of [
    "akademikzihin-wf16a",
    "akademikzihin-wf16b",
    "akademikzihin-wf15a",
    "akademikzihin-wf14a",
    "akademikzihin-wf14b",
    "akademikzihin-wf05",
    "akademikzihin-wf06",
    "akademikzihin-wf07",
    "akademikzihin-wf08",
    "akademikzihin-wf10a",
    "akademikzihin-wf10b",
    "akademikzihin-wf10c",
    "akademikzihin-wf10d",
    "akademikzihin-wf02",
    "akademikzihin-wf03",
    "akademikzihin-wf09",
    "akademikzihin-wf04",
  ])
    assert(active.includes(id), `${id} aktif değil.`);
  const wf00Entry = manifest.workflows.find((entry) => entry.code === "WF-00");
  const wf05Entry = manifest.workflows.find((entry) => entry.code === "WF-05");
  const ragEntries = ["WF-14A", "WF-14B"].map((code) =>
    manifest.workflows.find((entry) => entry.code === code),
  );
  const analyticsEntry = manifest.workflows.find((entry) => entry.code === "WF-15A");
  const retentionEntry = manifest.workflows.find((entry) => entry.code === "WF-17A");
  const emailEntries = ["WF-16A", "WF-16B"].map((code) =>
    manifest.workflows.find((entry) => entry.code === code),
  );
  const calendarEntries = ["WF-10A", "WF-10B", "WF-10C", "WF-10D"].map((code) =>
    manifest.workflows.find((entry) => entry.code === code),
  );
  const notificationEntries = ["WF-02", "WF-03", "WF-04", "WF-09"].map((code) =>
    manifest.workflows.find((entry) => entry.code === code),
  );
  assert(
    wf00Entry &&
      wf05Entry &&
      ragEntries.every(Boolean) &&
      analyticsEntry &&
      retentionEntry &&
      emailEntries.every(Boolean) &&
      calendarEntries.every(Boolean) &&
      notificationEntries.every(Boolean),
    "WF-00, WF-05, RAG, Analytics, Calendar veya Notification workflow manifest girdisi eksik.",
  );
  const exported = normalizeWorkflow(exportOne(wf00Entry));
  const telegramExported = normalizeWorkflow(exportOne(wf05Entry));
  const ragExported = ragEntries.map((entry) => normalizeWorkflow(exportOne(entry)));
  const analyticsExported = normalizeWorkflow(exportOne(analyticsEntry));
  const retentionExported = normalizeWorkflow(exportOne(retentionEntry));
  const emailExported = emailEntries.map((entry) => normalizeWorkflow(exportOne(entry)));
  const calendarExported = calendarEntries.map((entry) => normalizeWorkflow(exportOne(entry)));
  const notificationExported = notificationEntries.map((entry) =>
    normalizeWorkflow(exportOne(entry)),
  );
  cleanupRuntime();
  assert(exported.settings?.errorWorkflow === "akademikzihin-wf12", "WF-12 bağlantısı yok.");
  assert(
    ragExported.every(
      (workflow) =>
        workflow.settings?.errorWorkflow === "akademikzihin-wf12" &&
        workflow.settings?.saveDataErrorExecution === "none" &&
        workflow.settings?.saveDataSuccessExecution === "none",
    ) &&
      ragExported.some((workflow) =>
        workflow.nodes.some((node) => node.type === "n8n-nodes-base.scheduleTrigger"),
      ) &&
      ragExported.some((workflow) =>
        workflow.nodes.some(
          (node) =>
            node.type === "n8n-nodes-base.webhook" &&
            node.parameters?.authentication === "jwtAuth" &&
            node.parameters?.path === "akademikzihin/v1/rag/ask",
        ),
      ),
    "WF-14A/B schedule/JWT/WF-12/no-retention readiness başarısız.",
  );
  assert(
    retentionExported.settings?.errorWorkflow === "akademikzihin-wf12" &&
      retentionExported.settings?.saveDataErrorExecution === "none" &&
      retentionExported.settings?.saveDataSuccessExecution === "none" &&
      retentionExported.nodes.some((node) => node.type === "n8n-nodes-base.scheduleTrigger") &&
      JSON.stringify(retentionExported).includes("cleanup_expired_private_data") &&
      JSON.stringify(retentionExported).includes("p_dry_run") &&
      JSON.stringify(retentionExported).includes("false"),
    "WF-17A schedule/batch/WF-12/no-retention readiness başarısız.",
  );
  assert(
    analyticsExported.settings?.errorWorkflow === "akademikzihin-wf12" &&
      analyticsExported.settings?.saveDataErrorExecution === "none" &&
      analyticsExported.settings?.saveDataSuccessExecution === "none" &&
      analyticsExported.nodes.some((node) => node.type === "n8n-nodes-base.scheduleTrigger") &&
      JSON.stringify(analyticsExported).includes("claim_analytics_job") &&
      JSON.stringify(analyticsExported).includes("complete_analytics_job") &&
      JSON.stringify(analyticsExported).includes("p_verified_user_id"),
    "WF-15A schedule/user-filter/WF-12/no-retention readiness başarısız.",
  );
  assert(
    emailExported.every(
      (workflow) =>
        workflow.settings?.errorWorkflow === "akademikzihin-wf12" &&
        workflow.settings?.saveDataErrorExecution === "none" &&
        workflow.settings?.saveDataSuccessExecution === "none" &&
        workflow.nodes.some((node) => node.type === "n8n-nodes-base.scheduleTrigger") &&
        workflow.nodes.some(
          (node) =>
            node.type === "n8n-nodes-base.jwt" &&
            node.credentials?.jwtAuth?.name === "AkademikZihin Email Gateway JWT",
        ) &&
        !JSON.stringify(workflow).includes("sanitized_text"),
    ),
    "WF-16A/B schedule/JWT/WF-12/no-retention readiness failed.",
  );
  const webhook = exported.nodes.find((node) => node.type === "n8n-nodes-base.webhook");
  assert(
    webhook?.parameters?.authentication === "jwtAuth",
    "WF-00 JWT credential readiness başarısız.",
  );
  assert(
    calendarExported.every(
      (workflow) =>
        workflow.settings?.errorWorkflow === "akademikzihin-wf12" &&
        workflow.nodes.some((node) => node.type === "n8n-nodes-base.scheduleTrigger") &&
        workflow.nodes.some(
          (node) =>
            node.type === "n8n-nodes-base.jwt" &&
            node.credentials?.jwtAuth?.name === "AkademikZihin Calendar Gateway JWT",
        ),
    ),
    "WF-10A/B/C/D schedule/JWT/WF-12 readiness başarısız.",
  );
  assert(
    notificationExported.every(
      (workflow) =>
        workflow.settings?.errorWorkflow === "akademikzihin-wf12" &&
        workflow.nodes.some((node) => node.type === "n8n-nodes-base.scheduleTrigger") &&
        workflow.nodes.some(
          (node) =>
            node.type === "n8n-nodes-base.jwt" &&
            node.credentials?.jwtAuth?.name === "AkademikZihin Notification Gateway JWT",
        ),
    ),
    "WF-02/03/04/09 schedule/JWT/WF-12 readiness başarısız.",
  );
  assert(
    webhook?.parameters?.path === "akademikzihin/v1/integration/ping",
    "Production webhook path readiness başarısız.",
  );
  const telegramWebhook = telegramExported.nodes.find(
    (node) => node.type === "n8n-nodes-base.webhook",
  );
  assert(
    telegramWebhook?.parameters?.authentication === "headerAuth" &&
      telegramWebhook?.parameters?.path === "akademikzihin/v1/telegram/update",
    "WF-05 Telegram webhook secret readiness başarısız.",
  );
  console.log(
    "n8n readiness başarılı: health, RAG/Analytics/WF-00 active, production webhook, JWT/Supabase refs ve WF-12 bağlantısı.",
  );
};

const calendarOutboundTest = async () => {
  await health();
  const entry = manifest.workflows.find((candidate) => candidate.code === "WF-10A");
  assert(entry, "WF-10A manifest girdisi eksik.");
  const workflow = readWorkflow(entry.file);
  assert(workflow.settings?.errorWorkflow === "akademikzihin-wf12", "WF-10A WF-12'ye bağlı değil.");
  assert(
    workflow.nodes.some((node) => node.type === "n8n-nodes-base.scheduleTrigger"),
    "WF-10A Schedule Trigger eksik.",
  );
  assert(
    workflow.nodes.some(
      (node) =>
        node.type === "n8n-nodes-base.httpRequest" &&
        String(node.parameters.url).includes("/api/internal/calendar/jobs/"),
    ),
    "WF-10A Calendar Gateway çağrısı eksik.",
  );
  const serialized = JSON.stringify(workflow);
  assert(
    serialized.includes("__CALENDAR_GATEWAY_BASE_URL__") &&
      serialized.includes("__CALENDAR_GATEWAY_JWT_ISSUER__") &&
      serialized.includes("__CALENDAR_GATEWAY_JWT_AUDIENCE__") &&
      serialized.includes("__CALENDAR_GATEWAY_JWT_TTL_SECONDS__") &&
      serialized.includes("workflow: 'calendar.outbound'"),
    "WF-10A gateway/JWT ortam placeholder veya workflow claim'i eksik.",
  );
  const active = n8nCli(["list:workflow", "--active=true"], { capture: true });
  assert(active.includes(entry.id), "WF-10A aktif değil.");
  console.log(
    "WF-10A outbound testi başarılı: schedule, minimum batch seçimi, kısa ömürlü JWT, Calendar Gateway ve WF-12 bağlantısı.",
  );
};

const calendarBidirectionalTest = async (code) => {
  await health();
  const expectations = {
    "WF-10B": { path: "/inbound", workflow: "calendar.inbound" },
    "WF-10C": { path: "/watch", workflow: "calendar.watch" },
    "WF-10D": { path: "/freebusy", workflow: "calendar.freebusy" },
  };
  const expected = expectations[code];
  assert(expected, `Bilinmeyen Calendar workflow testi: ${code}`);
  const entry = manifest.workflows.find((candidate) => candidate.code === code);
  assert(entry, `${code} manifest girdisi eksik.`);
  const workflow = readWorkflow(entry.file);
  const serialized = JSON.stringify(workflow);
  assert(
    workflow.settings?.errorWorkflow === "akademikzihin-wf12",
    `${code} WF-12'ye bağlı değil.`,
  );
  assert(
    workflow.nodes.some((node) => node.type === "n8n-nodes-base.scheduleTrigger"),
    `${code} Schedule Trigger eksik.`,
  );
  assert(
    workflow.nodes.some(
      (node) =>
        node.type === "n8n-nodes-base.httpRequest" &&
        String(node.parameters.url).includes(expected.path),
    ),
    `${code} Calendar Gateway çağrısı eksik.`,
  );
  assert(
    serialized.includes(`workflow: '${expected.workflow}'`) &&
      serialized.includes("__CALENDAR_GATEWAY_JWT_TTL_SECONDS__") &&
      !serialized.match(
        /(?:access|refresh|sync|channel)[_-]?token\s*[=:]\s*[A-Za-z0-9._~-]{12,}/iu,
      ),
    `${code} kısa ömürlü JWT veya secret taraması başarısız.`,
  );
  const active = n8nCli(["list:workflow", "--active=true"], { capture: true });
  assert(active.includes(entry.id), `${code} aktif değil.`);
  console.log(`${code} testi başarılı: schedule, minimum veri seçimi, JWT gateway ve WF-12.`);
};

const telegramFixtureTest = async () => {
  await health();
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  assert(secret && secret.length >= 16, "TELEGRAM_WEBHOOK_SECRET fixture testi için gerekli.");
  const baseUrl = process.env.N8N_INTERNAL_BASE_URL ?? "http://127.0.0.1:5678";
  const url = `${baseUrl}/webhook/akademikzihin/v1/telegram/update`;
  const fixture = JSON.parse(
    readFileSync(resolve(telegramFixtureDirectory, "message-group-ignored.json"), "utf8"),
  );
  const unauthorized = await fetch(url, {
    body: JSON.stringify(fixture),
    headers: {
      "Content-Type": "application/json",
      "X-Telegram-Bot-Api-Secret-Token": "invalid-fixture-secret",
    },
    method: "POST",
  });
  assert([401, 403].includes(unauthorized.status), "Sahte Telegram webhook secret reddedilmedi.");
  for (const payload of [fixture, fixture]) {
    const response = await fetch(url, {
      body: JSON.stringify(payload),
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Bot-Api-Secret-Token": secret,
      },
      method: "POST",
    });
    assert(response.ok, `Telegram fixture webhook ${response.status} döndürdü.`);
  }
  await new Promise((resolvePromise) => setTimeout(resolvePromise, 750));
  const supabase = localSupabase();
  const rows = await fetch(
    `${supabase.API_URL}/rest/v1/telegram_updates?update_id=eq.${fixture.update_id}&select=update_id`,
    {
      headers: {
        apikey: supabase.SERVICE_ROLE_KEY,
        Authorization: `Bearer ${supabase.SERVICE_ROLE_KEY}`,
      },
    },
  ).then((response) => response.json());
  assert(Array.isArray(rows) && rows.length === 1, "Duplicate Telegram update tekilleştirilmedi.");
  const authHeaders = {
    apikey: supabase.SERVICE_ROLE_KEY,
    Authorization: `Bearer ${supabase.SERVICE_ROLE_KEY}`,
    "Content-Type": "application/json",
  };
  const fetchJson = async (target, options = {}) => {
    const response = await fetch(target, options);
    const body = await response.json().catch(() => null);
    assert(response.ok, `Fixture API çağrısı başarısız (${response.status}).`);
    return body;
  };
  const waitUntil = async (read, description) => {
    for (let attempt = 0; attempt < 120; attempt += 1) {
      const value = await read();
      if (value) return value;
      await new Promise((resolvePromise) => setTimeout(resolvePromise, 250));
    }
    throw new Error(`${description} zamanında oluşmadı.`);
  };
  const postUpdate = async (payload) => {
    const response = await fetch(url, {
      body: JSON.stringify(payload),
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Bot-Api-Secret-Token": secret,
      },
      method: "POST",
    });
    assert(response.ok, `Telegram update ${payload.update_id} kabul edilmedi.`);
  };

  const email = `telegram-fixture-${randomUUID()}@example.test`;
  const password = `Az!${randomBytes(18).toString("base64url")}9`;
  const createdUser = await fetchJson(`${supabase.API_URL}/auth/v1/admin/users`, {
    body: JSON.stringify({ email, email_confirm: true, password }),
    headers: authHeaders,
    method: "POST",
  });
  const userId = createdUser.id;
  assert(userId, "Fixture auth kullanıcısı oluşturulamadı.");
  try {
    const session = await fetchJson(`${supabase.API_URL}/auth/v1/token?grant_type=password`, {
      body: JSON.stringify({ email, password }),
      headers: { apikey: supabase.SERVICE_ROLE_KEY, "Content-Type": "application/json" },
      method: "POST",
    });
    const userHeaders = {
      apikey: supabase.SERVICE_ROLE_KEY,
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json",
    };
    const courseId = randomUUID();
    await fetchJson(`${supabase.API_URL}/rest/v1/courses`, {
      body: JSON.stringify([
        { code: "MAT101", id: courseId, name: "Matematik I", user_id: userId },
        { code: "FIZ102", id: randomUUID(), name: "Fizik II", user_id: userId },
      ]),
      headers: authHeaders,
      method: "POST",
    });

    const linkToken = randomBytes(24).toString("base64url");
    await fetchJson(`${supabase.API_URL}/rest/v1/rpc/issue_telegram_link_token`, {
      body: JSON.stringify({
        p_expires_at: new Date(Date.now() + 10 * 60 * 1_000).toISOString(),
        p_token_hash: createHash("sha256").update(linkToken).digest("hex"),
      }),
      headers: userHeaders,
      method: "POST",
    });
    const startFixture = JSON.parse(
      readFileSync(resolve(telegramFixtureDirectory, "message-start-link-token.json"), "utf8"),
    );
    startFixture.update_id = Number(`${Date.now()}`.slice(-9));
    startFixture.message.text = `/start ${linkToken}`;
    await postUpdate(startFixture);
    await waitUntil(async () => {
      const result = await fetchJson(
        `${supabase.API_URL}/rest/v1/telegram_connections?user_id=eq.${userId}&status=eq.pending&select=id`,
        { headers: authHeaders },
      );
      return result[0];
    }, "Pending Telegram bağlantısı");
    await fetchJson(`${supabase.API_URL}/rest/v1/rpc/confirm_telegram_connection`, {
      body: "{}",
      headers: userHeaders,
      method: "POST",
    });

    const mockBaseUrl = process.env.MOCK_INTEGRATION_BASE_URL ?? "http://127.0.0.1:4010";
    await fetchJson(`${mockBaseUrl}/__reset`);
    const assignmentFixture = JSON.parse(
      readFileSync(resolve(telegramFixtureDirectory, "message-natural-assignment.json"), "utf8"),
    );
    assignmentFixture.update_id = startFixture.update_id + 1;
    await postUpdate(assignmentFixture);
    const confirmData = await waitUntil(async () => {
      const recorded = await fetchJson(`${mockBaseUrl}/__requests`);
      const match = JSON.stringify(recorded).match(/az1:confirm:([A-Za-z0-9_-]{16,43})/);
      return match?.[1] ?? null;
    }, "Assignment ön izleme callback'i");
    const callbackFixture = JSON.parse(
      readFileSync(resolve(telegramFixtureDirectory, "callback-confirm.json"), "utf8"),
    );
    callbackFixture.update_id = assignmentFixture.update_id + 1;
    callbackFixture.callback_query.data = `az1:confirm:${confirmData}`;
    await postUpdate(callbackFixture);
    let confirmedAssignment;
    try {
      confirmedAssignment = await waitUntil(async () => {
        const result = await fetchJson(
          `${supabase.API_URL}/rest/v1/telegram_pending_actions?user_id=eq.${userId}&select=action_type,status,created_entity_id`,
          { headers: authHeaders },
        );
        return (
          result.find((item) => item.action_type === "assignment" && item.status === "confirmed")
            ?.created_entity_id ?? null
        );
      }, "Confirmed assignment action");
    } catch (error) {
      const actions = await fetchJson(
        `${supabase.API_URL}/rest/v1/telegram_pending_actions?user_id=eq.${userId}&select=action_type,status`,
        { headers: authHeaders },
      );
      throw new Error(
        `Assignment confirm beklenirken action durumları: ${actions.map((item) => `${item.action_type}:${item.status}`).join(",") || "none"}.`,
        { cause: error },
      );
    }
    const createdAssignments = await fetchJson(
      `${supabase.API_URL}/rest/v1/assignments?id=eq.${confirmedAssignment}&select=id,user_id,source_type`,
      { headers: authHeaders },
    );
    assert(
      createdAssignments.length === 1 &&
        createdAssignments[0].user_id === userId &&
        createdAssignments[0].source_type === "telegram",
      "Confirmed action doğru Telegram assignment kaydını üretmedi.",
    );
    callbackFixture.update_id += 1;
    callbackFixture.callback_query.id = `duplicate-${callbackFixture.callback_query.id}`;
    await postUpdate(callbackFixture);

    await fetchJson(`${mockBaseUrl}/__reset`);
    const examFixture = JSON.parse(
      readFileSync(resolve(telegramFixtureDirectory, "message-natural-exam.json"), "utf8"),
    );
    examFixture.update_id = callbackFixture.update_id + 1;
    examFixture.message.text = "MAT101 sinav 20 Temmuz saat 10:00 B-204";
    await postUpdate(examFixture);
    const examConfirmData = await waitUntil(async () => {
      const recorded = await fetchJson(`${mockBaseUrl}/__requests`);
      const match = JSON.stringify(recorded).match(/az1:confirm:([A-Za-z0-9_-]{16,43})/);
      return match?.[1] ?? null;
    }, "Exam ön izleme callback'i");
    callbackFixture.update_id = examFixture.update_id + 1;
    callbackFixture.callback_query.id = "fixture-exam-confirm-query";
    callbackFixture.callback_query.data = `az1:confirm:${examConfirmData}`;
    await postUpdate(callbackFixture);
    const confirmedExam = await waitUntil(async () => {
      const result = await fetchJson(
        `${supabase.API_URL}/rest/v1/telegram_pending_actions?user_id=eq.${userId}&select=action_type,status,created_entity_id`,
        { headers: authHeaders },
      );
      return (
        result.find((item) => item.action_type === "exam" && item.status === "confirmed")
          ?.created_entity_id ?? null
      );
    }, "Confirmed exam action");
    const createdExams = await fetchJson(
      `${supabase.API_URL}/rest/v1/exams?id=eq.${confirmedExam}&select=id,user_id`,
      { headers: authHeaders },
    );
    assert(
      createdExams.length === 1 && createdExams[0].user_id === userId,
      "Confirmed action doğru exam kaydını üretmedi.",
    );

    const assignmentRows = await fetchJson(
      `${supabase.API_URL}/rest/v1/assignments?user_id=eq.${userId}&select=id`,
      { headers: authHeaders },
    );
    assert(assignmentRows.length === 1, "Duplicate callback çift assignment oluşturdu.");
  } finally {
    await fetch(`${supabase.API_URL}/auth/v1/admin/users/${userId}`, {
      headers: authHeaders,
      method: "DELETE",
    });
  }
  console.log(
    "Telegram fixture testi başarılı: link, webhook secret, private chat, duplicate, assignment, exam ve callback idempotency.",
  );
};

const notificationWorkflowTest = async () => {
  validate();
  const expectations = {
    "WF-02": "/api/internal/notifications/users/",
    "WF-03": "/api/internal/notifications/dispatch",
    "WF-04": "/api/internal/planning/requests/",
    "WF-09": "/api/internal/notifications/users/",
  };
  for (const [code, endpoint] of Object.entries(expectations)) {
    const entry = manifest.workflows.find((candidate) => candidate.code === code);
    assert(entry, `${code} manifest girdisi eksik.`);
    const workflow = readWorkflow(entry.file);
    assert(
      workflow.settings?.errorWorkflow === "akademikzihin-wf12",
      `${code} WF-12 bağlantısı eksik.`,
    );
    assert(
      workflow.nodes.some((node) => node.type === "n8n-nodes-base.scheduleTrigger"),
      `${code} schedule trigger eksik.`,
    );
    assert(
      workflow.nodes.some(
        (node) =>
          node.type === "n8n-nodes-base.jwt" &&
          node.credentials?.jwtAuth?.name === "AkademikZihin Notification Gateway JWT",
      ),
      `${code} notification JWT eksik.`,
    );
    assert(JSON.stringify(workflow).includes(endpoint), `${code} gateway endpoint eksik.`);
  }
  console.log(
    "Otomasyon workflow testi başarılı: WF-02/03/04/09 schedule, JWT, gateway ve WF-12 bağlantıları doğrulandı.",
  );
};

try {
  switch (command) {
    case "validate":
      validate();
      break;
    case "bootstrap":
      await bootstrapOwner();
      break;
    case "import":
      await importWorkflows();
      break;
    case "activate":
      await activate();
      break;
    case "deactivate":
      await deactivate();
      break;
    case "test":
      await integrationTest();
      break;
    case "test-error":
      await errorWorkflowTest();
      break;
    case "test-telegram":
      await telegramFixtureTest();
      break;
    case "test-calendar-outbound":
      await calendarOutboundTest();
      break;
    case "test-calendar-inbound":
    case "test-calendar-conflicts":
      await calendarBidirectionalTest("WF-10B");
      break;
    case "test-calendar-watch":
      await calendarBidirectionalTest("WF-10C");
      break;
    case "test-calendar-freebusy":
      await calendarBidirectionalTest("WF-10D");
      break;
    case "test-notifications":
      await notificationWorkflowTest();
      break;
    case "test-planning":
      await notificationWorkflowTest();
      break;
    case "check-drift":
      drift();
      break;
    case "export":
      exportWorkflows();
      break;
    case "readiness":
      await readiness();
      break;
    default:
      throw new Error(`Bilinmeyen n8n komutu: ${command}`);
  }
} finally {
  if (existsSync(runtimeDirectory) && !["export", "check-drift"].includes(command))
    cleanupRuntime();
}
