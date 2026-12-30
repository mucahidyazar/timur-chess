// Görüntü al: node tools/shot.mjs <çıktı> <yol> [genişlik] [yükseklik] [ölçek]; sayfa başlığı ya da data-ready beklenir.
import { chromium } from "@playwright/test";
import { EXE } from "./page-shot.mjs";
const [, , out, path, w = 1600, h = 900, dpr = 1] = process.argv;
const b = await chromium.launch({ executablePath: EXE, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr });
const seen = new Set(); p.on("console", (m) => { const k = m.text().slice(0, 700); if (["error", "warning"].includes(m.type()) && !seen.has(k) && seen.size < 4) { seen.add(k); console.log(m.type(), k); } });
p.on("pageerror", (e) => console.log("HATA", e.message));
await p.goto(`http://localhost:${path.startsWith("/dev/") ? 5319 : 5317}${path}`);
await p.waitForFunction(() => document.title === "hazır" || document.documentElement.dataset.ready === "1", null, { timeout: 30000 }).catch(() => console.log("hazır sinyali gelmedi"));
await p.waitForTimeout(+(process.env.WAIT ?? 300)); await p.screenshot({ path: out }); await b.close();
