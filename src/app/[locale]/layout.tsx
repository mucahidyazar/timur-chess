import "@fontsource-variable/cinzel";
import "@fontsource/forum/400.css";
import "@fontsource/alegreya-sans/400.css";
import "@fontsource/alegreya-sans/500.css";
import "@fontsource/alegreya-sans/700.css";
import "../../style.css";
import type { Metadata, Viewport } from "next";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { asset } from "../../game/asset.ts";
import { routing } from "../../i18n/routing.ts";
import { SITE } from "../site.ts";

type Props = { children: ReactNode; params: Promise<{ locale: string }> };
export const generateStaticParams = () => routing.locales.map((locale) => ({ locale }));
export const dynamicParams = false;
export const viewport: Viewport = { themeColor: "#140d09", viewportFit: "cover" };
export const metadata: Metadata = { metadataBase: new URL(SITE), icons: asset("icons/timurid-king.webp") };
export default async function Layout({ children, params }: Props) {
  const { locale } = await params; if (!hasLocale(routing.locales, locale)) notFound(); setRequestLocale(locale);
  return <html lang={locale} suppressHydrationWarning><body>{children}</body></html>;
}
