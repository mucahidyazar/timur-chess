import { defineRouting } from "next-intl/routing";

/** İngilizce köktedir ("/"), öteki diller önek alır ("/tr", "/ru"). Dili yalnız adres belirler. */
export const routing = defineRouting({ locales: ["en", "tr", "ru"], defaultLocale: "en", localePrefix: "as-needed", localeDetection: false });
export const LANGUAGES = { en: "English", tr: "Türkçe", ru: "Русский" } as const;
