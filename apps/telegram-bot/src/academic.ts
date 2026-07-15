export interface CourseReference {
  readonly code: string | null;
  readonly id: string;
  readonly name: string;
}

export const normalizeCourseQuery = (value: string): string =>
  value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("tr-TR")
    .replace(/[^a-z0-9çğıöşü]+/giu, " ")
    .trim();

export const matchCourse = (
  query: string,
  courses: readonly CourseReference[],
): { course: CourseReference | null; status: "ambiguous" | "matched" | "not_found" } => {
  const normalized = normalizeCourseQuery(query);
  const exact = courses.filter((course) =>
    [course.name, course.code]
      .filter(Boolean)
      .some((candidate) => normalizeCourseQuery(candidate!) === normalized),
  );
  if (exact.length === 1) return { course: exact[0] ?? null, status: "matched" };
  if (exact.length > 1) return { course: null, status: "ambiguous" };
  const partial = courses.filter((course) =>
    [course.name, course.code]
      .filter(Boolean)
      .some((candidate) => normalizeCourseQuery(candidate!).includes(normalized)),
  );
  if (partial.length === 1) return { course: partial[0] ?? null, status: "matched" };
  return { course: null, status: partial.length > 1 ? "ambiguous" : "not_found" };
};

export const zonedDateTimeToUtc = (
  parts: { day: number; hour: number; minute: number; month: number; year: number },
  timeZone = "Europe/Istanbul",
): Date => {
  const requestedAsUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
  let result = requestedAsUtc;
  const formatter = new Intl.DateTimeFormat("en-CA", {
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
    minute: "2-digit",
    month: "2-digit",
    timeZone,
    year: "numeric",
  });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const rendered = Object.fromEntries(
      formatter.formatToParts(new Date(result)).map((part) => [part.type, part.value]),
    );
    const renderedAsUtc = Date.UTC(
      Number(rendered.year),
      Number(rendered.month) - 1,
      Number(rendered.day),
      Number(rendered.hour),
      Number(rendered.minute),
    );
    const delta = requestedAsUtc - renderedAsUtc;
    result += delta;
    if (delta === 0) return new Date(result);
  }
  throw new Error("LOCAL_DATETIME_INVALID");
};

export const formatAssignmentPreview = (input: {
  readonly course: string;
  readonly dueAt: string;
  readonly title: string;
}): string =>
  `<b>Ödev ön izlemesi</b>\n<b>Ders:</b> ${input.course}\n<b>Başlık:</b> ${input.title}\n<b>Zaman:</b> ${input.dueAt}`;

export const formatExamPreview = (input: {
  readonly course: string;
  readonly examAt: string;
  readonly title: string;
}): string =>
  `<b>Sınav ön izlemesi</b>\n<b>Ders:</b> ${input.course}\n<b>Başlık:</b> ${input.title}\n<b>Zaman:</b> ${input.examAt}`;
