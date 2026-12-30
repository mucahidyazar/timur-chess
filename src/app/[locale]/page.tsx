import type { Locale } from "next-intl";
import { getMessages, setRequestLocale } from "next-intl/server";
import { Root } from "../../ui/Root.tsx";
import { meta } from "../site.ts";

type Props = { params: Promise<{ locale: string }> };
export const generateMetadata = async ({ params }: Props) => meta("/", (await params).locale as Locale);
export default async function Page({ params }: Props) {
  const locale = (await params).locale as Locale; setRequestLocale(locale);
  return <Root locale={locale} messages={await getMessages()} />;
}
