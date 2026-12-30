import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { MAIL, REPO } from "../app/site.ts";
import { getPathname } from "../i18n/navigation.ts";
import { Credit } from "./Credit.tsx";

const out = (href: string) => (c: ReactNode) => <a href={href} rel="noopener">{c}</a>;
/** Çevirilerdeki bağlantı etiketleri. */
export const LINKS = { site: out("https://mucahid.dev"), repo: out(REPO), issues: out(`${REPO}/issues`), assets: out(`${REPO}/blob/main/ASSETS.md`), licenses: out("/licenses.txt"), mail: out(`mailto:${MAIL}`) };
/** Oyun dışındaki düz metin sayfaları. */
export function Doc({ title, children }: { title: string; children: ReactNode }) {
  const t = useTranslations(), home = getPathname({ href: "/", locale: useLocale() });
  return <main className="doc"><a className="back" href={home}>{t("brand.full")}</a><h1>{title}</h1>{children}<p><a className="gold" href={home}>{t("about.play")}</a></p><Credit /></main>;
}
