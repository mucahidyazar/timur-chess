// Basit sayfa görüntüsü: node tools/page-shot.mjs <url> <çıktı> [genişlik] [yükseklik]
import { chromium } from "@playwright/test";
import { homedir } from "node:os";
export const EXE = process.env.CHROME_EXE ?? `${homedir()}/Library/Caches/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-mac-arm64/chrome-headless-shell`;
if (import.meta.url === `file://${process.argv[1]}`) {
  const [, , url, out, w = 1360, h = 700] = process.argv;
  const b = await chromium.launch({ executablePath: EXE, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
  const p = await b.newPage({ viewport: { width: +w, height: +h } });
  await p.goto(url); await p.waitForTimeout(400);
  await p.screenshot({ path: out }); await b.close();
}
