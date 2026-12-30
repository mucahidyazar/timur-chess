// Kapak görseli ve tanıtım videosu: ikisi de oyunun kendisinden çekilir. Geliştirme sunucusu açık olmalı (kareler window.stage ile bulunur). ffmpeg gerekir.
//   node tools/trailer.mjs   → public/cover.jpg, docs/trailer.mp4
import { execFileSync } from "node:child_process"; import { mkdtempSync, rmSync, writeFileSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
import { launch, ready, watch } from "./browsers.mjs";
const at = process.argv[2] ?? "http://localhost:5317", dir = mkdtempSync(join(tmpdir(), "tanitim-")), b = await launch(), parts = [], errors = [];
const open = async (w, h, path) => { const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage(); watch(p, errors); await p.goto(at + path); await ready(p); await p.waitForTimeout(2500); return p; };
const cover = await open(1200, 630, "/"); await cover.addStyleTag({ content: ".bar-tools, .menu nav, .made, nextjs-portal { visibility: hidden !important }" }); await cover.screenshot({ path: join(dir, "kapak.png") }); execFileSync("ffmpeg", ["-y", "-v", "error", "-i", join(dir, "kapak.png"), "-q:v", "3", "public/cover.jpg"]); await cover.context().close();
const page = await open(1920, 1080, "/"), canvas = page.locator(".stage canvas");
const shoot = async (name, act) => {
  await canvas.evaluate((c) => { const r = (window.rec = new MediaRecorder(c.captureStream(60), { mimeType: "video/webm;codecs=vp9", videoBitsPerSecond: 40e6 })), d = (window.recData = []); r.ondataavailable = (e) => d.push(e.data); r.start(500); });
  await act(); const data = await page.evaluate(async () => { const r = window.rec; await new Promise((ok) => { r.onstop = ok; r.stop(); }); const f = new FileReader(); f.readAsDataURL(new Blob(window.recData)); await new Promise((ok) => { f.onload = ok; }); return f.result.split(",")[1]; });
  const file = join(dir, `${name}.webm`); writeFileSync(file, Buffer.from(data, "base64")); parts.push(file);
};
await shoot("gece", () => page.waitForTimeout(4500));
const scroll = (a, b, ms) => page.evaluate(([a, b, ms]) => new Promise((ok) => { const h = document.querySelector(".home").offsetHeight - innerHeight, t0 = performance.now(), f = (t) => { const k = Math.min(1, (t - t0) / ms); scrollTo(0, h * (a + (b - a) * k)); if (k < 1) requestAnimationFrame(f); else ok(); }; requestAnimationFrame(f); }), [a, b, ms]);
await scroll(0, .12, 2500); await shoot("acilis", () => scroll(.12, .92, 13_200));
await page.locator(".brand").click(); await page.waitForTimeout(4000); await shoot("gun", async () => { await page.getByRole("button", { name: "Switch to day" }).click(); await page.waitForTimeout(15_000); });
await page.waitForFunction(() => document.documentElement.dataset.tour !== "1", null, { timeout: 30_000 }); await page.getByRole("button", { name: "Play", exact: true }).click(); await page.waitForTimeout(600); await page.getByText("Apprentice", { exact: true }).click();
const spot = (sq) => page.evaluate((s) => { for (let j = 0; j < innerHeight; j += 6) for (let i = 0; i < innerWidth - 350; i += 6) if (window.stage.pick(i, j) === s) return [i + 3, j + 4]; }, sq);
await shoot("mac", async () => {
  await page.getByRole("button", { name: "Start the battle" }).click(); await page.waitForTimeout(4200);
  for (const k of [0, 1, 2, 3]) { const m = await page.evaluate((k) => { const o = window.oyun, l = o.legal(o.shown(o.get())); return l.find((x) => o.shown(o.get()).board[x.to]) ?? l[(k * 7 + 3) % l.length]; }, k); await page.mouse.click(...await spot(m.from)); await page.waitForTimeout(500); await page.mouse.click(...await spot(m.to)); await page.waitForTimeout(2400); }
});
await b.close(); if (errors.length) console.log(errors);
const len = [4.4, 12.8, 14.8, 14], fade = .6, args = parts.flatMap((p) => ["-i", p]); let v = len.map((l, i) => `[${i}:v]fps=60,scale=1280:720,setsar=1,trim=0:${l},setpts=PTS-STARTPTS[v${i}]`).join(";"), last = "v0", t = len[0];
for (let i = 1; i < len.length; i++) { v += `;[${last}][v${i}]xfade=duration=${fade}:offset=${(t - fade).toFixed(2)}[x${i}]`; t += len[i] - fade; last = `x${i}`; }
v += `;[${last}]fade=out:st=${(t - 1).toFixed(2)}:d=1[v];[4:a]atrim=0:${t.toFixed(2)},afade=in:d=1,afade=out:st=${(t - 2).toFixed(2)}:d=2,loudnorm=I=-16:TP=-1.5[a]`;
execFileSync("ffmpeg", ["-y", "-v", "error", ...args, "-i", "public/assets/sounds/music.mp3", "-filter_complex", v, "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "slow", "-crf", "28", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", "docs/trailer.mp4"], { stdio: "inherit" }); rmSync(dir, { recursive: true });
