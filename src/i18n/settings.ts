export const supportedLocales = ["tr", "en"] as const;

export type AppLocale = (typeof supportedLocales)[number];

export const localeStorageKey = "content-browser-locale";

function isSupportedLocale(value: string): value is AppLocale {
  return supportedLocales.includes(value as AppLocale);
}

export function getDefaultLocale(): AppLocale {
  const envLocale = process.env.NEXT_PUBLIC_DEFAULT_LOCALE?.trim().toLowerCase();
  if (envLocale && isSupportedLocale(envLocale)) {
    return envLocale;
  }

  return "tr";
}

export function normalizeLocale(value: string | null | undefined): AppLocale {
  if (value && isSupportedLocale(value)) {
    return value;
  }

  return getDefaultLocale();
}
