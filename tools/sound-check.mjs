// Siyah tarafla başlama, 2D geçişi ve seslerin gerçekten çalınması: node tools/sound-check.mjs <klasör>
import { chromium } from "@playwright/test"; import { EXE } from "./page-shot.mjs";
const dir = process.argv[2], b = await chromium.launch({ executablePath: EXE, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on("console", (m) => ["error", "warning"].includes(m.type()) && console.log("konsol:", m.text().slice(0, 300))); p.on("pageerror", (e) => console.log("HATA", e.message));
await p.addInitScript(() => { window.calinan = []; const names = new WeakMap(), d = AudioContext.prototype.decodeAudioData, s = AudioBufferSourceNode.prototype.start, f = window.fetch, last = new WeakMap();
  window.fetch = async (u, o) => { const r = await f(u, o); if (String(u).includes("/sounds/")) { const a = r.arrayBuffer.bind(r); r.arrayBuffer = async () => { const x = await a(); last.set(x, String(u).split("/").pop()); return x; }; } return r; };
  AudioContext.prototype.decodeAudioData = async function (x) { const n = last.get(x), y = await d.call(this, x); names.set(y, n); return y; };
  AudioBufferSourceNode.prototype.start = function (...a) { window.calinan.push(names.get(this.buffer) ?? `döngü ${this.buffer.duration.toFixed(0)} sn`); return s.apply(this, a); }; });
const heard = async (n) => console.log(n, await p.evaluate(() => window.calinan.splice(0).join(", ")));
await p.goto("http://localhost:5317/"); await p.waitForSelector("html[data-ready='1']", { timeout: 40000 }); await p.waitForTimeout(500);
await p.getByRole("navigation").getByRole("button", { name: "Oyna", exact: true }).click(); await p.waitForTimeout(3300); await p.screenshot({ path: `${dir}/x1.png` }); await heard("menü");
await p.getByText("Osmanlılar", { exact: true }).click(); await p.getByRole("button", { name: "Savaşı başlat" }).click(); await p.waitForTimeout(1500); await p.screenshot({ path: `${dir}/x2.png` }); await p.waitForTimeout(4500); await p.screenshot({ path: `${dir}/x3.png` }); await heard("dalış ve bot hamlesi");
await p.evaluate(() => { const o = window.oyun, m = o.legal(o.shown(o.get()))[0]; o.tap(m.from); setTimeout(() => o.tap(m.to), 300); }); await p.waitForTimeout(3500); await heard("hamle");
await p.getByRole("button", { name: "2D görünüm" }).click(); await p.waitForTimeout(700); await p.screenshot({ path: `${dir}/x4.png` }); await p.waitForTimeout(1300); await p.screenshot({ path: `${dir}/x5.png` });
await p.getByRole("button", { name: "3D görünüm" }).click(); await p.waitForTimeout(450); await p.screenshot({ path: `${dir}/x6.png` });
await p.getByRole("button", { name: "Terk et" }).click(); await p.getByRole("button", { name: "Evet, terk et" }).click(); await p.waitForTimeout(1500); await p.screenshot({ path: `${dir}/x7.png` }); await heard("yenilgi"); await b.close();
