import type { Locale } from "next-intl";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { Doc, LINKS } from "../../../ui/Doc.tsx";
import { meta } from "../../site.ts";

type Props = { params: Promise<{ locale: string }> };
/** Metin değişince bu tarih de değişir. */
const UPDATED = new Date("2026-12-30T00:00:00Z");
export const generateMetadata = async ({ params }: Props) => meta("/privacy", (await params).locale as Locale);
export default async function Privacy({ params }: Props) {
  setRequestLocale((await params).locale as Locale); const t = await getTranslations(), f = await getFormatter();
  return <Doc title={t("privacy.title")}><p>{t("privacy.intro")}</p>
    {(["device", "online", "crash", "network"] as const).map((k) => <section key={k}><h2>{t(`privacy.${k}`)}</h2><p>{t(`privacy.${k}Text`)}</p></section>)}
    <h2>{t("privacy.contact")}</h2><p>{t.rich("privacy.contactText", LINKS)}</p><p>{t("privacy.updated", { date: f.dateTime(UPDATED, { dateStyle: "long" }) })}</p></Doc>;
}
