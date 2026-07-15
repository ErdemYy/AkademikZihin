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
  ["/documents", "Belgeler"],
  ["/quizzes", "Testler"],
  ["/flashcards", "Kartlar"],
  ["/settings", "Ayarlar"],
] as const;

export function AppNavigation() {
  const pathname = usePathname();
  return (
    <nav className="app-nav" aria-label="Uygulama menüsü">
      {items.map(([href, label]) => {
        const active =
          pathname === href || (href !== "/dashboard" && pathname.startsWith(`${href}/`));
        return (
          <Link aria-current={active ? "page" : undefined} href={href} key={href}>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
