import type { Locale } from "next-intl";
import { getMessages, setRequestLocale } from "next-intl/server";
import { Root } from "../../ui/Root.tsx";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const locale = (await params).locale as Locale; setRequestLocale(locale);
  return <Root locale={locale} messages={await getMessages()} />;
}
