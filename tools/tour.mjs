// Ekran turu: node tools/tour.mjs <klasör> [desktop|phone]
import { chromium } from "@playwright/test"; import { EXE } from "./page-shot.mjs";
const [, , dir, kind = "desktop"] = process.argv, phone = kind === "phone";
const b = await chromium.launch({ executablePath: EXE, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const c = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1600, height: 900 } }), p = await c.newPage();
p.on("console", (m) => m.type() === "error" && console.log("konsol:", m.text().slice(0, 300))); p.on("pageerror", (e) => console.log("HATA", e.message));
const shot = (n) => p.screenshot({ path: `${dir}/${kind}-${n}.png` });
await p.goto("http://localhost:5317/tr"); await p.waitForSelector("html[data-ready='1']", { timeout: 40000 }); await p.waitForTimeout(1100); await shot("1-acilis");
for (const [i, k] of [.24, .5, .72, 1].entries()) { await p.evaluate((k) => scrollTo(0, (document.querySelector(".home").offsetHeight - innerHeight) * k), k); await p.waitForTimeout(1500); await shot(`2-kaydir${i + 1}`); }
await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(2200); await p.getByRole("navigation").getByRole("button", { name: "Oyna", exact: true }).click(); await p.waitForTimeout(1500); await shot("3-yaklasma"); await p.waitForTimeout(2200); await shot("3-kurulum");
await p.getByRole("button", { name: "Savaşı başlat" }).click(); await p.waitForTimeout(1700); await shot("4-dalis"); await p.waitForTimeout(2200); await shot("4-mac");
await p.evaluate(() => window.oyun.tap(20)); await p.waitForTimeout(400); await shot("5-secim");
await p.evaluate(() => { const s = window.oyun.get(), m = window.oyun.legal(window.oyun.shown(s)).find((m) => m.from === 20); window.oyun.tap(m.to); }); await p.waitForTimeout(260); await shot("6-ziplama");
await p.waitForTimeout(3500);
await p.getByRole("button", { name: "2D görünüm" }).click(); await p.waitForTimeout(780); await shot("7-gecis"); await p.waitForTimeout(1300); await p.evaluate(() => window.oyun.tap(23)); await p.waitForTimeout(300); await shot("7-duz");
console.log(kind, await p.evaluate(() => ({ tasma: document.documentElement.scrollWidth - innerWidth, sahne: window.stage?.info() }))); await b.close();
