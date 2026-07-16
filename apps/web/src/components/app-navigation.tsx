"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  ["/dashboard", "Genel bakış"],
  ["/courses", "Dersler"],
  ["/schedule", "Program"],
  ["/assignments", "Ödevler"],
  ["/exams", "Sınavlar"],
  ["/study-plan", "Çalışma planı"],
  ["/study-session", "Odak"],
  ["/grades", "Notlar"],
  ["/attendance", "Devam"],
  ["/analytics", "Analitik"],
  ["/reports/weekly", "Raporlar"],
  ["/goals", "Hedefler"],
  ["/documents", "Belgeler"],
  ["/documents/ask", "Kaynaklara sor"],
  ["/quizzes", "Testler"],
  ["/flashcards", "Kartlar"],
  ["/email", "E-posta"],
  ["/settings", "Ayarlar"],
] as const;

export function AppNavigation() {
  const pathname = usePathname();
  const activeHref = items
    .filter(
      ([href]) => pathname === href || (href !== "/dashboard" && pathname.startsWith(`${href}/`)),
    )
    .sort(([left], [right]) => right.length - left.length)[0]?.[0];
  return (
    <nav className="app-nav" aria-label="Uygulama menüsü">
      {items.map(([href, label]) => {
        const active = activeHref === href;
        return (
          <Link aria-current={active ? "page" : undefined} href={href} key={href}>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
