import { defineConfig } from "vitest/config";

// Oyun Next.js ile çalışır. Vite yalnız birim testleri ve dev/ altındaki model deneme sayfaları (npm run lab) içindir.
export default defineConfig({ server: { port: 5319, strictPort: true }, test: { include: ["test/**/*.test.ts"] } });
