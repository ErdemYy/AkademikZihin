"use client";

import { useEffect, useSyncExternalStore } from "react";

type Theme = "dark" | "light" | "system";
const THEMES: readonly Theme[] = ["system", "light", "dark"];
const LABELS: Record<Theme, string> = { dark: "Koyu", light: "Açık", system: "Sistem" };

const applyTheme = (theme: Theme) => {
  const resolved =
    theme === "system"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light"
      : theme;
  document.documentElement.dataset.theme = resolved;
};

const getTheme = (): Theme => {
  const saved = window.localStorage.getItem("akademikzihin-theme");
  return THEMES.includes(saved as Theme) ? (saved as Theme) : "system";
};

const subscribe = (onStoreChange: () => void) => {
  window.addEventListener("akademikzihin-theme", onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener("akademikzihin-theme", onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
};

const getServerTheme = (): Theme => "system";

export const ThemeSwitcher = () => {
  const theme = useSyncExternalStore<Theme>(subscribe, getTheme, getServerTheme);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const cycleTheme = () => {
    const next = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length] ?? "system";
    window.localStorage.setItem("akademikzihin-theme", next);
    applyTheme(next);
    window.dispatchEvent(new Event("akademikzihin-theme"));
  };

  return (
    <button
      aria-label={`Tema: ${LABELS[theme]}. Değiştir`}
      className="theme-switcher"
      onClick={cycleTheme}
      type="button"
    >
      <span aria-hidden="true">◐</span> {LABELS[theme]}
    </button>
  );
};
