"use client";
import { NextIntlClientProvider, type Locale, type Messages } from "next-intl";
import dynamic from "next/dynamic";
import { createContext, useContext, useEffect, useState } from "react";
import { getPathname } from "../i18n/navigation.ts";

const App = dynamic(() => import("./App.tsx").then((m) => m.App), { ssr: false });
const Choose = createContext<(l: Locale) => void>(() => {});
export const useChooseLanguage = () => useContext(Choose);

/** Dil adresle gelir. Oyun içinde değişince sayfa yenilenmez: yalnız metinler ve adres değişir, sahne ile süren maç yerinde kalır. */
export function Root({ locale, messages }: { locale: Locale; messages: Messages }) {
  const [now, set] = useState({ locale, messages });
  // Geri tuşu dil değişmeden önceki adrese döner. Seçilen dil kalır, adres ona uydurulur; yoksa sayfa yenilenince eski dil açılırdı.
  useEffect(() => { const f = () => history.replaceState(null, "", getPathname({ href: "/", locale: now.locale }) + location.hash); addEventListener("popstate", f); return () => removeEventListener("popstate", f); }, [now.locale]);
  const choose = async (l: Locale) => {
    const next = (await import(`../../messages/${l}.json`)).default as Messages; set({ locale: l, messages: next });
    document.documentElement.lang = l; history.replaceState(null, "", getPathname({ href: "/", locale: l }) + location.hash);
  };
  return <NextIntlClientProvider locale={now.locale} messages={now.messages} timeZone="UTC"><Choose value={choose}><App /></Choose></NextIntlClientProvider>;
}
