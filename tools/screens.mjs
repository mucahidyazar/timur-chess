// Gerçek uygulamanın ekranlarını çeker: node tools/screens.mjs <çıktı klasörü> <tr|en|ru> <genişlik> <yükseklik> [day]
import { chromium } from "@playwright/test"; import { EXE } from "./page-shot.mjs";
const [, , out, lang = "tr", w = 1440, h = 810, day] = process.argv, b = await chromium.launch({ executablePath: EXE, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] }), c = await b.newContext({ viewport: { width: +w, height: +h }, hasTouch: +w < 700, isMobile: +w < 700 }), p = await c.newPage();
p.on("pageerror", (e) => console.log("HATA", e.message)); p.on("console", (m) => m.type() === "error" && console.log("KONSOL", m.text().slice(0, 300)));
await p.addInitScript(([d]) => { localStorage.setItem("timur-satranci-gun", d ? "1" : "0"); }, [day]);
await p.goto(`http://localhost:5317/${lang === "en" ? "" : lang}`); await p.waitForFunction(() => document.documentElement.dataset.ready === "1", null, { timeout: 45000 }); await p.waitForTimeout(2200);
let i = 0; const shot = async (ms = 0) => { await p.waitForTimeout(ms); await p.screenshot({ path: `${out}/l${i++}.png` }); }, menu = (n) => p.locator(".menu nav button").nth(n).click();
await shot(); await p.locator(".watch").click(); await shot(1500); await shot(3200); await p.locator(".brand").click(); await p.waitForTimeout(3600);
await menu(0); await shot(600); await shot(2900); await p.locator(".panel > .wide").click(); await shot(3800); await p.locator(".tools button").first().click(); await shot(2300);
await p.locator(".brand").click(); await p.waitForTimeout(3300); await p.locator(".menu nav button").nth(3).click(); await shot(3200);
const f = await p.evaluate(() => [...window.stage.frames].sort((a, b) => a - b)); console.log(lang, w, "ortanca", f[f.length >> 1]?.toFixed(1), await p.evaluate(() => JSON.stringify([window.stage.info(), document.documentElement.scrollWidth, innerWidth]))); await b.close();
