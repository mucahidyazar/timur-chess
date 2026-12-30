import type { MetadataRoute } from "next";
import { routing } from "../i18n/routing.ts";
import { languages, url, type Path } from "./site.ts";
const PAGES: Path[] = ["/", "/about", "/privacy"];
export default (): MetadataRoute.Sitemap => PAGES.flatMap((p) => routing.locales.map((l) => ({ url: url(p, l), alternates: { languages: languages(p) } })));
