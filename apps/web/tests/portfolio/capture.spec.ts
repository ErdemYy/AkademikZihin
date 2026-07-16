import { mkdir } from "node:fs/promises";
import path from "node:path";

import type { Database } from "@akademikzihin/shared-types";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

import { loadLocalSupabaseTestEnvironment } from "../helpers/local-supabase";

const marker = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
const email = `portfolio-${marker}@example.invalid`;
const password = `Portfolio-${crypto.randomUUID()}-9z`;
const screenshots = path.resolve(process.cwd(), "../../docs/portfolio/screenshots");
const courseId = crypto.randomUUID();
const assignmentId = crypto.randomUUID();
const examId = crypto.randomUUID();
const documentId = crypto.randomUUID();
const quizId = crypto.randomUUID();
const requestId = crypto.randomUUID();
const planId = crypto.randomUUID();
let userId: string | undefined;

const addDays = (days: number) => {
  const value = new Date();
  value.setDate(value.getDate() + days);
  return value;
};

const assertWrite = (error: { message: string } | null, context: string) => {
  if (error) throw new Error(`${context}: ${error.message}`);
};

test.beforeAll(async () => {
  await mkdir(screenshots, { recursive: true });
  const environment = loadLocalSupabaseTestEnvironment();
  const admin = createClient<Database>(
    environment.SUPABASE_URL!,
    environment.SUPABASE_SERVICE_ROLE_KEY!,
  );
  const created = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    password,
    user_metadata: { full_name: "Deniz Akademi" },
  });
  if (created.error || !created.data.user)
    throw created.error ?? new Error("PORTFOLIO_USER_FAILED");
  userId = created.data.user.id;
  const now = new Date();
  const periodStart = now.toISOString().slice(0, 10);
  const periodEnd = addDays(6).toISOString().slice(0, 10);

  assertWrite(
    (
      await admin.from("courses").insert({
        code: "BLM302",
        color: "#6d5dfc",
        credit: 4,
        difficulty_level: 4,
        id: courseId,
        instructor: "Dr. Öğr. Üyesi A. Yılmaz",
        name: "Algoritma Analizi",
        user_id: userId,
      })
    ).error,
    "course",
  );
  assertWrite(
    (
      await admin.from("course_schedules").insert({
        course_id: courseId,
        day_of_week: now.getDay(),
        end_time: "11:30",
        location: "Mühendislik B-204",
        start_date: periodStart,
        start_time: "10:00",
        user_id: userId,
      })
    ).error,
    "schedule",
  );
  assertWrite(
    (
      await admin.from("assignments").insert({
        course_id: courseId,
        description: "Dinamik programlama çözüm raporu",
        due_at: addDays(4).toISOString(),
        estimated_minutes: 120,
        id: assignmentId,
        priority: "high",
        progress_percent: 35,
        title: "Algoritma ödev raporu",
        user_id: userId,
      })
    ).error,
    "assignment",
  );
  assertWrite(
    (
      await admin.from("exams").insert({
        course_id: courseId,
        exam_at: addDays(12).toISOString(),
        exam_type: "final",
        id: examId,
        location: "A-101",
        preparation_level: 3,
        target_grade: 85,
        title: "Algoritma finali",
        user_id: userId,
        weight_percent: 50,
      })
    ).error,
    "exam",
  );
  assertWrite(
    (
      await admin.from("study_sessions").insert({
        completed_cycles: 3,
        course_id: courseId,
        ended_at: now.toISOString(),
        focus_minutes: 25,
        focus_rating: 4,
        idempotency_key: `portfolio-session-${marker}`,
        interruption_count: 1,
        planned_cycles: 3,
        started_at: new Date(now.getTime() - 75 * 60_000).toISOString(),
        status: "completed",
        total_focus_seconds: 4500,
        user_id: userId,
      })
    ).error,
    "study session",
  );
  assertWrite(
    (
      await admin.from("documents").insert({
        byte_size: 245_760,
        course_id: courseId,
        file_extension: "pdf",
        id: documentId,
        mime_type: "application/pdf",
        original_filename: "algoritma-ders-notlari.pdf",
        page_count: 24,
        processed_at: now.toISOString(),
        sha256: "a".repeat(64),
        status: "ready",
        storage_path: `${userId}/${documentId}/algoritma-ders-notlari.pdf`,
        title: "Algoritma Ders Notları",
        user_id: userId,
      })
    ).error,
    "document",
  );
  assertWrite(
    (
      await admin.from("quizzes").insert({
        document_id: documentId,
        id: quizId,
        provider_mode: "mock",
        question_count: 5,
        quiz_type: "mixed",
        status: "ready",
        title: "Graf Algoritmaları Mini Testi",
        user_id: userId,
      })
    ).error,
    "quiz",
  );
  assertWrite(
    (
      await admin.from("questions").insert({
        correct_answer: "O(V²)",
        explanation: "Komşuluk matrisi kullanılan temel uygulamanın karmaşıklığıdır.",
        options: ["O(V)", "O(V log V)", "O(V²)", "O(E²)"],
        position: 1,
        prompt: "Dijkstra algoritmasının matris tabanlı karmaşıklığı nedir?",
        question_type: "multiple_choice",
        quiz_id: quizId,
        source_pages: [8],
        user_id: userId,
      })
    ).error,
    "question",
  );
  assertWrite(
    (
      await admin.from("flashcards").insert([
        {
          back: "Negatif olmayan kenar ağırlıklarında en kısa yolu bulur.",
          document_id: documentId,
          due_at: addDays(-1).toISOString(),
          front: "Dijkstra algoritmasının temel kullanım koşulu nedir?",
          interval_days: 3,
          source_pages: [8],
          user_id: userId,
        },
        {
          back: "Alt problemlerin sonuçlarını saklayarak tekrar hesaplamayı önler.",
          document_id: documentId,
          due_at: now.toISOString(),
          front: "Dinamik programlama neden etkilidir?",
          interval_days: 5,
          source_pages: [14],
          user_id: userId,
        },
      ])
    ).error,
    "flashcards",
  );
  assertWrite(
    (
      await admin.from("study_plan_generation_requests").insert({
        completed_at: now.toISOString(),
        id: requestId,
        idempotency_key: `portfolio-plan-${marker}`,
        period_end: periodEnd,
        period_start: periodStart,
        provider_mode: "deterministic",
        status: "completed",
        user_id: userId,
      })
    ).error,
    "plan request",
  );
  assertWrite(
    (
      await admin.from("study_plans").insert({
        approved_at: now.toISOString(),
        explanation:
          "Teslim tarihi, sınav yakınlığı ve tamamlanmış odak oturumları birlikte değerlendirildi.",
        generated_by: "deterministic",
        generation_request_id: requestId,
        id: planId,
        period_end: periodEnd,
        period_start: periodStart,
        status: "active",
        user_id: userId,
      })
    ).error,
    "study plan",
  );
  assertWrite(
    (
      await admin.from("study_tasks").insert([
        {
          assignment_id: assignmentId,
          course_id: courseId,
          estimated_minutes: 50,
          priority_score: 92,
          scheduled_end: addDays(1).toISOString(),
          scheduled_start: new Date(addDays(1).getTime() - 50 * 60_000).toISOString(),
          study_plan_id: planId,
          title: "Dinamik programlama soru çözümü",
          user_id: userId,
        },
        {
          course_id: courseId,
          exam_id: examId,
          estimated_minutes: 40,
          priority_score: 84,
          scheduled_end: addDays(2).toISOString(),
          scheduled_start: new Date(addDays(2).getTime() - 40 * 60_000).toISOString(),
          study_plan_id: planId,
          title: "Graf algoritmaları tekrarı",
          user_id: userId,
        },
      ])
    ).error,
    "study tasks",
  );
  assertWrite(
    (
      await admin.from("telegram_connections").insert({
        linked_at: now.toISOString(),
        status: "active",
        telegram_chat_id: 100_000_001,
        telegram_display_name: "Deniz A.",
        telegram_user_id: 100_000_001,
        telegram_username: "deniz_demo",
        user_id: userId,
      })
    ).error,
    "telegram",
  );
  assertWrite(
    (
      await admin.from("calendar_connections").insert({
        calendar_id: "primary",
        calendar_name: "Akademik Takvim",
        calendar_timezone: "Europe/Istanbul",
        connected_at: now.toISOString(),
        granted_scopes: ["https://www.googleapis.com/auth/calendar.app.created"],
        last_successful_sync_at: now.toISOString(),
        provider_account_email: "deniz@example.test",
        status: "active",
        user_id: userId,
      })
    ).error,
    "calendar",
  );
  assertWrite(
    (
      await admin.from("security_events").insert({
        event_type: "session_revoked",
        metadata_json: { synthetic: true },
        severity: "info",
        source: "portfolio_capture",
        user_id: userId,
      })
    ).error,
    "security event",
  );
});

test.afterAll(async () => {
  if (!userId) return;
  const environment = loadLocalSupabaseTestEnvironment();
  await createClient<Database>(
    environment.SUPABASE_URL!,
    environment.SUPABASE_SERVICE_ROLE_KEY!,
  ).auth.admin.deleteUser(userId);
});

test("çalışan uygulamadan anonim portföy ekranları üretir", async ({ page }) => {
  await page.goto("/auth/login");
  for (let attempt = 0; attempt < 3 && !page.url().endsWith("/dashboard"); attempt++) {
    await page.getByLabel("E-posta").fill(email);
    await page.getByLabel("Şifre").fill(password);
    await page.getByRole("button", { name: "Giriş yap" }).click();
    await page.waitForURL(/\/dashboard$/, { timeout: 30_000 }).catch(() => undefined);
    if (!page.url().endsWith("/dashboard")) await page.goto("/auth/login");
  }
  await expect(page).toHaveURL(/\/dashboard$/);

  const capture = async (route: string, filename: string, heading?: string) => {
    await page.goto(route, { waitUntil: "networkidle" });
    if (heading) await expect(page.getByRole("heading", { name: heading }).first()).toBeVisible();
    await page.screenshot({ fullPage: true, path: path.join(screenshots, filename) });
  };

  await capture("/dashboard", "dashboard.png", "Merhaba, Deniz.");
  await page.goto("/settings/integrations", { waitUntil: "networkidle" });
  await page
    .locator("section.panel")
    .filter({ hasText: "Telegram" })
    .screenshot({ path: path.join(screenshots, "telegram.png") });
  await page
    .locator("section.panel")
    .filter({ hasText: "Google Calendar" })
    .screenshot({ path: path.join(screenshots, "google-calendar.png") });
  await capture("/study-plan", "study-plan.png", "Çalışma planı");
  await capture("/study-session", "pomodoro.png", "Çalışma oturumu");
  await capture("/documents", "documents.png", "Belgeler");
  await capture("/quizzes", "quiz.png", "Testler");
  await capture("/flashcards", "flashcards.png", "Bilgi kartları");
  await capture("/documents/ask", "rag.png", "Belgelerine soru sor");
  await capture("/analytics", "analytics.png", "Analitik");
  await capture("/settings/security", "security.png", "Güvenlik ve gizlilik");

  await page.setViewportSize({ height: 932, width: 430 });
  await capture("/dashboard", "mobile.png", "Merhaba, Deniz.");
});
