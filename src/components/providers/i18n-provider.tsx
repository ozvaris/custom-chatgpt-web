"use client";

import { useEffect } from "react";
import { I18nextProvider } from "react-i18next";
import { i18n, resolveInitialLocale } from "@/i18n/client";
import { localeStorageKey, normalizeLocale } from "@/i18n/settings";

interface I18nProviderProps {
  children: React.ReactNode;
}

export function I18nProvider({ children }: I18nProviderProps) {
  useEffect(() => {
    const nextLocale = resolveInitialLocale();
    void i18n.changeLanguage(nextLocale);
    window.localStorage.setItem(localeStorageKey, nextLocale);
  }, []);

  useEffect(() => {
    function handleStorage(event: StorageEvent) {
      if (event.key !== localeStorageKey) {
        return;
      }

      void i18n.changeLanguage(normalizeLocale(event.newValue));
    }

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>;
}
