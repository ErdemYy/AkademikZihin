import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";

const root = resolve(import.meta.dirname, "../..");
const workflowDirectory = resolve(root, "n8n/workflows");
const fixturePath = resolve(root, "n8n/tests/fixtures/WF-TEST-forced-error.json");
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
      assert(
        node.parameters.authentication === "jwtAuth",
        `${entry.file}: webhook JWT kullanmıyor.`,
      );
      assert(
        node.credentials?.jwtAuth?.name === "AkademikZihin Webhook JWT",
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
    validateWorkflow(readWorkflow(entry.file), entry);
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
    return {
      API_URL: process.env.SUPABASE_URL,
      SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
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
  throw new Error(`n8n owner bootstrap başarısız (${response.status}): ${text.slice(0, 200)}`);
};

const prepareRuntime = ({ includeFixture = false } = {}) => {
  requireRuntimeSecrets();
  const supabase = localSupabase();
  const runtimeSupabaseUrl = process.env.N8N_SUPABASE_URL ?? "http://host.docker.internal:54321";
  rmSync(runtimeDirectory, { force: true, recursive: true });
  mkdirSync(runtimeWorkflowDirectory, { recursive: true });
  for (const entry of manifest.workflows) {
    const source = readFileSync(resolve(workflowDirectory, entry.file), "utf8");
    writeFileSync(
      resolve(runtimeWorkflowDirectory, entry.file),
      source.replaceAll("__N8N_SUPABASE_URL__", runtimeSupabaseUrl),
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
          data: { host: runtimeSupabaseUrl, serviceRole: supabase.SERVICE_ROLE_KEY },
          id: "akademikzihin-local-supabase",
          name: "AkademikZihin Local Supabase",
          type: "supabaseApi",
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
  n8nCli(["publish:workflow", "--id=akademikzihin-wf12"]);
  n8nCli(["publish:workflow", "--id=akademikzihin-wf00"]);
  compose(["restart", "n8n"]);
  await health();
  await waitForProductionWebhook();
  console.log("WF-00 publish edildi ve production webhook hazırlandı.");
};

const deactivate = async () => {
  for (const id of ["akademikzihin-wf00", "akademikzihin-wf12", "akademikzihin-wftest"]) {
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
  const firstResponse = await callWebhook(
    "akademikzihin/v1/integration/ping",
    first,
    signJwt({ requestId: first.requestId, userId }),
  );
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
  ])
    delete copy[key];
  copy.active = false;
  copy.pinData = {};
  copy.tags = [];
  for (const node of copy.nodes ?? []) {
    if (typeof node.parameters?.url === "string")
      node.parameters.url = node.parameters.url.replace(runtimeSupabaseUrl, "__N8N_SUPABASE_URL__");
  }
  copy.nodes?.sort((left, right) => left.id.localeCompare(right.id));
  return copy;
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
  const active = n8nCli(["list:workflow", "--active=true"], { capture: true });
  assert(active.includes("akademikzihin-wf00"), "WF-00 aktif değil.");
  assert(active.includes("akademikzihin-wf12"), "WF-12 aktif değil.");
  const exported = normalizeWorkflow(exportOne(manifest.workflows[0]));
  cleanupRuntime();
  assert(exported.settings?.errorWorkflow === "akademikzihin-wf12", "WF-12 bağlantısı yok.");
  const webhook = exported.nodes.find((node) => node.type === "n8n-nodes-base.webhook");
  assert(
    webhook?.parameters?.authentication === "jwtAuth",
    "WF-00 JWT credential readiness başarısız.",
  );
  assert(
    webhook?.parameters?.path === "akademikzihin/v1/integration/ping",
    "Production webhook path readiness başarısız.",
  );
  console.log(
    "n8n readiness başarılı: health, WF-00 active, production webhook, JWT/Supabase refs ve WF-12 bağlantısı.",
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
