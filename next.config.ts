import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

export default createNextIntlPlugin("./src/i18n/request.ts")({
  // Katı kip geliştirmede her etkiyi iki kez çalıştırır; 3D sahne iki kez kurulmasın.
  reactStrictMode: false, poweredByHeader: false, devIndicators: false,
  // Tür denetimi build betiğinde tsc ile yapılır.
  typescript: { ignoreBuildErrors: true },
  // Çevrim içi oyun sunucusu ayrı süreçtir (npm run server).
  rewrites: async () => [{ source: "/ws", destination: `${process.env.WS_ORIGIN ?? "http://localhost:5318"}/ws` }],
} satisfies NextConfig);
