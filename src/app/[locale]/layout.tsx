import "@fontsource-variable/cinzel";
import "@fontsource/forum/400.css";
import "@fontsource/alegreya-sans/400.css";
import "@fontsource/alegreya-sans/500.css";
import "@fontsource/alegreya-sans/700.css";
import "../../style.css";
import type { Metadata, Viewport } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { getPathname } from "../../i18n/navigation.ts";
import { routing } from "../../i18n/routing.ts";

type Props = { children: ReactNode; params: Promise<{ locale: string }> };
export const generateStaticParams = () => routing.locales.map((locale) => ({ locale }));
export const dynamicParams = false;
export const viewport: Viewport = { themeColor: "#140d09", viewportFit: "cover" };
export async function generateMetadata({ params }: Omit<Props, "children">): Promise<Metadata> {
  const { locale } = await params; if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale }), at = (l: typeof locale) => getPathname({ href: "/", locale: l });
  return { metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:5317"), title: t("brand.full"), description: t("meta.description"), icons: "/assets/icons/timurid-king.webp", alternates: { canonical: at(locale), languages: { ...Object.fromEntries(routing.locales.map((l) => [l, at(l)])), "x-default": at(routing.defaultLocale) } } };
}
export default async function Layout({ children, params }: Props) {
  const { locale } = await params; if (!hasLocale(routing.locales, locale)) notFound(); setRequestLocale(locale);
  return <html lang={locale} suppressHydrationWarning><body>{children}</body></html>;
}
