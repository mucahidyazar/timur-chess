import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { getPathname } from "../i18n/navigation.ts";
import { routing } from "../i18n/routing.ts";

export const SITE = process.env.SITE_URL ?? "http://localhost:5317";
export const REPO = "https://github.com/mucahidyazar/timur-chess", MAIL = "contact@mucahid.dev";
export type Path = "/" | "/about" | "/privacy";
export const url = (href: Path, locale: Locale) => new URL(getPathname({ href, locale }), SITE).href;
export const languages = (href: Path) => ({ ...Object.fromEntries(routing.locales.map((l) => [l, url(href, l)])), "x-default": url(href, routing.defaultLocale) });
export async function meta(href: Path, locale: Locale): Promise<Metadata> {
  const t = await getTranslations({ locale }), brand = t("brand.full"), page = href === "/" ? null : href === "/about" ? "about" : "privacy";
  const title = page ? `${t(`${page}.title`)} · ${brand}` : brand, description = page ? t(`${page}.description`) : t("meta.description");
  return { title, description, alternates: { canonical: url(href, locale), languages: languages(href) }, openGraph: { type: "website", siteName: brand, title, description, url: url(href, locale), locale, images: [{ url: "/cover.jpg", width: 1200, height: 630, alt: brand }] }, twitter: { card: "summary_large_image", title, description, images: ["/cover.jpg"] } };
}
