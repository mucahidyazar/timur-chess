import { defineConfig } from "vitest/config";

// Oyun Next.js ile çalışır. Vite yalnız birim testleri ve dev/ altındaki model deneme sayfaları (npm run lab) içindir.
export default defineConfig({ define: { "process.env.ASSETS_VERSION": "undefined" }, server: { port: 5319, strictPort: true }, test: { include: ["test/**/*.test.ts"], testTimeout: 60_000 } });
