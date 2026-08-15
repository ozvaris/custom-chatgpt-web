"use client";

import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { resources } from "@/i18n/resources";
import { getDefaultLocale, normalizeLocale } from "@/i18n/settings";

const defaultLocale = getDefaultLocale();

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources,
    lng: defaultLocale,
    fallbackLng: defaultLocale,
    interpolation: {
      escapeValue: false,
    },
  });
}

export function resolveInitialLocale(): string {
  if (typeof window === "undefined") {
    return defaultLocale;
  }

  return normalizeLocale(window.localStorage.getItem("content-browser-locale"));
}

export { defaultLocale, i18n };
