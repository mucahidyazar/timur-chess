import { defineRouting } from "next-intl/routing";

/** İngilizce köktedir ("/"), öteki diller önek alır ("/tr", "/ru"). Dili yalnız adres belirler; bu yüzden dil çerezi de yazılmaz. */
export const routing = defineRouting({ locales: ["en", "tr", "ru"], defaultLocale: "en", localePrefix: "as-needed", localeDetection: false, localeCookie: false });
export const LANGUAGES = { en: "English", tr: "Türkçe", ru: "Русский" } as const;
