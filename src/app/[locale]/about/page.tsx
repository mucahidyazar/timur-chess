import type { Locale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Doc, LINKS } from "../../../ui/Doc.tsx";
import { meta } from "../../site.ts";
import { RELEASE } from "../../version.ts";

type Props = { params: Promise<{ locale: string }> };
export const generateMetadata = async ({ params }: Props) => meta("/about", (await params).locale as Locale);
export default async function About({ params }: Props) {
  setRequestLocale((await params).locale as Locale); const t = await getTranslations();
  return <Doc title={t("about.title")}><p>{t("about.intro")}</p>
    <h2>{t("about.made")}</h2><p>{t.rich("about.madeText", LINKS)}</p>
    <h2>{t("about.credits")}</h2><ul>{(["poly", "tripo", "eleven", "fonts", "code"] as const).map((k) => <li key={k}>{t(`about.${k}`)}</li>)}</ul><p>{t.rich("about.full", LINKS)}</p>
    <h2>{t("about.contact")}</h2><p>{t.rich("about.contactText", LINKS)}</p><p>{t("settings.version", { x: RELEASE })}</p></Doc>;
}
