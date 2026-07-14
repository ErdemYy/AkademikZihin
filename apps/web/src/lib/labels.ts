export const DAY_LABELS = [
  "Pazar",
  "Pazartesi",
  "Salı",
  "Çarşamba",
  "Perşembe",
  "Cuma",
  "Cumartesi",
] as const;

export const COURSE_COLOR_OPTIONS = [
  { label: "Gece mavisi", value: "navy" },
  { label: "Mercan", value: "coral" },
  { label: "Zümrüt", value: "emerald" },
  { label: "Kehribar", value: "amber" },
  { label: "Menekşe", value: "violet" },
] as const;

export const COLOR_OPTIONS = [
  { label: "Gece mavisi", value: "#3659d9" },
  { label: "Mercan", value: "#d94f45" },
  { label: "Zümrüt", value: "#16846b" },
  { label: "Kehribar", value: "#a86408" },
  { label: "Menekşe", value: "#7651c9" },
] as const;

export const ASSIGNMENT_STATUS_LABELS: Readonly<Record<string, string>> = {
  cancelled: "İptal edildi",
  completed: "Tamamlandı",
  in_progress: "Devam ediyor",
  overdue: "Gecikmiş",
  pending: "Bekliyor",
  planned: "Planlandı",
};

export const PRIORITY_LABELS: Readonly<Record<string, string>> = {
  high: "Yüksek",
  low: "Düşük",
  medium: "Orta",
  urgent: "Acil",
};

export const EXAM_TYPE_LABELS: Readonly<Record<string, string>> = {
  final: "Final",
  laboratory: "Laboratuvar",
  makeup: "Bütünleme",
  midterm: "Ara sınav",
  other: "Diğer",
  presentation: "Sunum",
  project_evaluation: "Proje değerlendirmesi",
  quiz: "Kısa sınav",
};

export const SCHEDULE_TYPE_LABELS: Readonly<Record<string, string>> = {
  laboratory: "Laboratuvar",
  lecture: "Ders",
  online: "Çevrim içi",
  other: "Diğer",
  tutorial: "Uygulama",
};
