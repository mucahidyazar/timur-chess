// Kare süresi: açılış kaydırması ve maç kamerası. node tools/fps.mjs
import { chromium } from "@playwright/test"; import { EXE } from "./page-shot.mjs";
const b = await chromium.launch({ executablePath: EXE, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
const read = (n) => p.evaluate((n) => { const f = [...window.stage.frames].sort((a, b) => a - b); return { n, kare: f.length, ortanca: f[f.length >> 1], p95: f[Math.floor(f.length * .95)], ...window.stage.info() }; }, n);
await p.goto("http://localhost:5317/"); await p.waitForSelector("html[data-ready='1']"); await p.waitForTimeout(1000);
await p.evaluate(() => { window.stage.frames.length = 0; }); await p.waitForTimeout(4000); console.log(await read("menü"));
await p.evaluate(async () => { window.stage.frames.length = 0; const h = document.querySelector(".home").offsetHeight - innerHeight, t0 = performance.now(); await new Promise((r) => { const f = (t) => { const k = Math.min(1, (t - t0) / 6000); scrollTo(0, h * k); if (k < 1) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); }); });
console.log(await read("kaydırma")); await p.evaluate(() => window.oyun.startGame({ mode: "local", level: 1, side: 0, minutes: 0 })); await p.waitForTimeout(4200); await p.evaluate(() => { window.stage.frames.length = 0; });
await p.mouse.move(600, 500); await p.mouse.down(); for (let i = 0; i < 150; i++) await p.mouse.move(600 + Math.sin(i / 20) * 200, 500 + Math.sin(i / 13) * 80); await p.mouse.up(); await p.waitForTimeout(400); console.log(await read("maç")); await b.close();
