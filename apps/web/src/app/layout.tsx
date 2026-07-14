import "./globals.css";

import { APP_NAME, DEFAULT_LOCALE } from "@akademikzihin/config";
import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  description: "Yapay zekâ destekli kişisel üniversite asistanı",
  title: APP_NAME,
};

interface RootLayoutProps {
  readonly children: ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang={DEFAULT_LOCALE}>
      <body>{children}</body>
    </html>
  );
}
