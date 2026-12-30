// Ayarlar, işaretler, telefon ve metin sayfaları: node tools/look.mjs <çıktı klasörü>
import { chromium } from "@playwright/test"; import { EXE } from "./page-shot.mjs";
const out = process.argv[2], at = process.env.AT ?? "http://localhost:5317", b = await chromium.launch({ executablePath: EXE, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const open = async (w, h, path, o = {}) => { const c = await b.newContext({ viewport: { width: w, height: h }, ...o }), p = await c.newPage(); p.on("pageerror", (e) => console.log("HATA", path, e.message)); p.on("console", (m) => m.type() === "error" && console.log("KONSOL", path, m.text().slice(0, 300))); await p.goto(at + path); return p; };
const ready = (p) => p.waitForFunction(() => document.documentElement.dataset.ready === "1", null, { timeout: 45000 });
const phone = { hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
await Promise.all([
  (async () => { const p = await open(1440, 810, "/tr#setup"); await ready(p); await p.locator(".panel > .wide").click(); await p.waitForTimeout(4000);
    const spot = (sq) => p.evaluate((s) => { for (let j = 0; j < innerHeight; j += 6) for (let i = 0; i < innerWidth - 350; i += 6) if (window.stage.pick(i, j) === s) return [i, j]; }, sq);
    const m = await p.evaluate(() => { const o = window.oyun; return o.legal(o.shown(o.get())).find((x) => x.to === 38); }); await p.mouse.click(...await spot(m.from)); await p.waitForTimeout(600); await p.screenshot({ path: `${out}/isaret.png` });
    await p.mouse.move(500, 500); for (let i = 0; i < 9; i++) await p.mouse.wheel(0, -240); await p.waitForTimeout(1200); await p.screenshot({ path: `${out}/yakin.png` });
    await p.locator(".bar-tools > .icon").last().click(); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/ayar.png` }); })(),
  (async () => { const p = await open(390, 844, "/ru", phone); await ready(p); await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/tel-menu.png` }); await p.locator(".menu nav button").first().click(); await p.waitForTimeout(800); await p.locator(".panel > .wide").click(); await p.waitForTimeout(4200); await p.screenshot({ path: `${out}/tel-mac.png` }); await p.locator(".bar-tools > .icon").last().click(); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/tel-ayar.png` }); })(),
  ...[["/about", "hak-en"], ["/tr/privacy", "giz-tr"], ["/ru/about", "hak-ru"], ["/tr/yok", "yok"]].map(async ([path, n], i) => { const p = await open(i % 2 ? 390 : 1100, 900, path, i % 2 ? phone : {}); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${n}.png` }); }),
]);
await b.close();
