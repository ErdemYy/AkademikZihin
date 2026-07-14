import "./globals.css";

import { APP_NAME, DEFAULT_LOCALE } from "@akademikzihin/config";
import type { Metadata } from "next";
import type { ReactNode } from "react";

import { ThemeSwitcher } from "@/components/theme-switcher";

export const metadata: Metadata = {
  description: "Derslerinizi, ödevlerinizi ve sınavlarınızı tek yerde yönetin.",
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
};

export default function RootLayout({ children }: { readonly children: ReactNode }) {
  return (
    <html data-scroll-behavior="smooth" lang={DEFAULT_LOCALE} suppressHydrationWarning>
      <body>
        <a className="skip-link" href="#main-content">
          Ana içeriğe geç
        </a>
        {children}
        <div className="theme-control">
          <ThemeSwitcher />
        </div>
      </body>
    </html>
  );
}
