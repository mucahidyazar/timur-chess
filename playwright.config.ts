import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e", timeout: 60_000, workers: 2, fullyParallel: true,
  use: { baseURL: "http://localhost:5317", viewport: { width: 1280, height: 800 }, launchOptions: { executablePath: process.env.CHROMIUM || undefined, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] } },
  webServer: [{ command: "npm run dev", port: 5317, reuseExistingServer: true }, { command: "npm run server", port: 5318, reuseExistingServer: true }],
});
