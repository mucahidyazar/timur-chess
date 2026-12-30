// Gün geçişini gerçek uygulamada izler: node tools/lapse.mjs <çıktı klasörü> [genişlik] [yükseklik] [night]; sekiz kare, kare süreleri ve üçgen dökümü.
import { chromium } from "@playwright/test"; import { EXE } from "./page-shot.mjs";
const [, , out, w = 1600, h = 900, from] = process.argv, b = await chromium.launch({ executablePath: EXE, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on("pageerror", (e) => console.log("HATA", e.message)); p.on("console", (m) => m.type() === "error" && console.log(m.text().slice(0, 400)));
if (from) await p.addInitScript(() => localStorage.setItem("timur-satranci-gun", "1"));
await p.goto("http://localhost:5317/"); await p.waitForFunction(() => document.documentElement.dataset.ready === "1", null, { timeout: 45000 }); await p.waitForTimeout(1500);
console.log("dururken", await p.evaluate(() => { const l = [...window.stage.frames].sort((a, c) => a - c); return JSON.stringify([l[l.length >> 1], window.stage.info()]); }));
console.log(await p.evaluate(() => { const o = []; window.stage.hill.group.traverse((m) => { if (m.isMesh && m.visible) { const g = m.geometry, t = (g.index ? g.index.count : g.attributes.position.count) / 3 * (m.count ?? 1); o.push([Math.round(t / 1000), m.material.name || m.name || m.type, m.count ?? 1]); } }); return o.sort((a, c) => c[0] - a[0]).slice(0, 14).map((x) => x.join(":")).join("  "); }));
await p.evaluate(() => window.stage.frames.splice(0)); await p.locator(".day").click(); const f = [];
for (const [i, q] of [.08, .3, .46, .55, .66, .77, .87, 1].entries()) { await p.waitForFunction((k) => { const l = window.stage.lapse; return !l || l.q >= k; }, q, { polling: 30, timeout: 90000 }); if (q === 1) await p.waitForTimeout(2200); f.push(...await p.evaluate(() => window.stage.frames.splice(0))); await p.screenshot({ path: `${out}/l${i}.png` }); }
f.sort((a, c) => a - c); console.log("geçişte ortanca", f[f.length >> 1]?.toFixed(1), "p95", f[Math.floor(f.length * .95)]?.toFixed(1), await p.evaluate(() => JSON.stringify(window.stage.info()))); await b.close();
