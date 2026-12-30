import type { MetadataRoute } from "next";
import { SITE } from "./site.ts";
export default (): MetadataRoute.Robots => ({ rules: { userAgent: "*", allow: "/", disallow: "/api/" }, sitemap: `${SITE}/sitemap.xml` });
