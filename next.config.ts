import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import pkg from "./package.json" with { type: "json" };

/** public/assets içeriğinin özeti: dosya adreslerine eklenir, böylece tarayıcı onları süresiz saklar ama değişince yenisini indirir. */
function assetsVersion() {
  const hash = createHash("sha256"), dir = "public/assets/";
  for (const f of readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => `${e.parentPath}/${e.name}`).toSorted()) hash.update(f).update(readFileSync(f));
  return hash.digest("hex").slice(0, 12);
}
const dev = process.env.NODE_ENV !== "production";
// Sayfalar derlemede bir kez üretildiği için satır içi betiklere istek başına anahtar verilemez; bu yüzden 'unsafe-inline' var. Dış kaynak hiç yok.
// blob: ve wasm, sıkıştırılmış dokuları (KTX2) ve ağları (meshopt) açan işçiler içindir.
const CSP = [
  "default-src 'self'", `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ""}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self'", "media-src 'self'",
  "worker-src 'self' blob:", `connect-src 'self' blob: data: ${dev ? "ws:" : (process.env.SITE_URL ?? "").replace(/^http/, "ws")}`.trim(), "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
].join("; ");
const HEADERS = {
  "Content-Security-Policy": CSP, "Strict-Transport-Security": "max-age=31536000", "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()", "Cross-Origin-Opener-Policy": "same-origin",
};

export default createNextIntlPlugin("./src/i18n/request.ts")({
  // Yayın imajı yalnız gereken dosyaları içeren çıktıyı kullanır; yerelde "npm start" olağan derlemeyle çalışır.
  output: process.env.STANDALONE ? "standalone" : undefined,
  // Katı kip geliştirmede her etkiyi iki kez çalıştırır; 3D sahne iki kez kurulmasın.
  reactStrictMode: false, poweredByHeader: false, devIndicators: false,
  // Tür denetimi build betiğinde tsc ile yapılır.
  typescript: { ignoreBuildErrors: true },
  logging: { serverFunctions: false },
  // SOURCE_COMMIT derlemeyi yapan yerden gelir (Coolify, docker build --build-arg).
  env: { ASSETS_VERSION: assetsVersion(), RELEASE: [pkg.version, process.env.SOURCE_COMMIT?.slice(0, 7)].filter(Boolean).join("+") },
  headers: async () => [
    { source: "/:path*", headers: Object.entries(HEADERS).map(([key, value]) => ({ key, value })) },
    { source: "/assets/:path*", has: [{ type: "query", key: "v" }], headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
  ],
  // Çevrim içi oyun sunucusu ayrı süreçtir (npm run server).
  rewrites: async () => [{ source: "/ws", destination: `${process.env.WS_ORIGIN ?? "http://127.0.0.1:5318"}/ws` }],
} satisfies NextConfig);
