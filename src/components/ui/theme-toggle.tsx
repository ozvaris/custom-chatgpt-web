"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { i18n } from "@/i18n/client";
import {
  getDefaultLocale,
  localeStorageKey,
  normalizeLocale,
  supportedLocales,
  type AppLocale,
} from "@/i18n/settings";

type Theme = "light" | "dark";

export function ThemeToggle() {
  const { t } = useTranslation();
  const [theme, setTheme] = useState<Theme>("light");
  const [locale, setLocale] = useState<AppLocale>(getDefaultLocale());

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    const storedTheme = window.localStorage.getItem("content-browser-theme") as Theme | null;
    if (storedTheme) {
      setTheme(storedTheme);
    } else if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
      setTheme("dark");
    }

    const storedLocale = normalizeLocale(window.localStorage.getItem(localeStorageKey));
    setLocale(storedLocale);
    void i18n.changeLanguage(storedLocale);
    window.localStorage.setItem(localeStorageKey, storedLocale);
  }, []);

  useEffect(() => {
    void i18n.changeLanguage(locale);
    window.localStorage.setItem(localeStorageKey, locale);
  }, [locale]);

  function toggleTheme() {
    const next: Theme = theme === "light" ? "dark" : "light";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    window.localStorage.setItem("content-browser-theme", next);
  }

  return (
    <div className="theme-language-controls" aria-label={t("common.themeAndLanguage")}>
      <button type="button" className="theme-toggle theme-language-controls__button" onClick={toggleTheme}>
        {t("common.changeTheme")}
      </button>
      <label className="sr-only" htmlFor="language-select">
        {t("language.label")}
      </label>
      <select
        id="language-select"
        className="theme-language-controls__select"
        value={locale}
        onChange={(event) => setLocale(normalizeLocale(event.target.value))}
      >
        {supportedLocales.map((item) => (
          <option key={item} value={item}>
            {item}
          </option>
        ))}
      </select>
    </div>
  );
}
