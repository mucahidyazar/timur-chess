// Gerçek modellerden 2D tahta simgelerini, hükümdar portrelerini ve madalyon atlasını üretir (dev sunucusu açık olmalı).
import { chromium } from "@playwright/test"; import sharp from "sharp"; import { mkdirSync } from "node:fs"; import { EXE } from "./page-shot.mjs";
const KINDS = ["king", "prince", "general", "vizier", "giraffe", "picket", "knight", "rook", "elephant", "camel", "engine", "pawn"], out = "public/assets/icons"; mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: EXE, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] }), p = await b.newPage(); p.on("pageerror", (e) => console.log("HATA", e.message));
await p.goto("http://localhost:5319/dev/icons.html"); await p.waitForFunction(() => document.title === "hazır", null, { timeout: 45000 });
const icons = await p.evaluate(() => window.icons); await b.close();
const png = (n) => Buffer.from(icons[n].split(",")[1], "base64");
await Promise.all(["timurid", "ottoman"].flatMap((a) => KINDS.flatMap((k) => [
  sharp(png(`${a}-${k}-full`)).resize(192).webp({ quality: 86 }).toFile(`${out}/${a}-${k}.webp`),
  ...(["king", "prince", "general", "vizier"].includes(k) ? [sharp(png(`${a}-${k}-head`)).webp({ quality: 88 }).toFile(`${out}/${a}-${k}-portrait.webp`)] : []),
])));
// Madalyon atlası: 6 × 2 hücre, beyaz silüet, alfa taşın biçimi.
const cells = await Promise.all(KINDS.map(async (k, i) => {
  const src = png(`timurid-${k}-${["elephant", "rook", "engine", "camel", "knight", "picket"].includes(k) ? "full" : k === "giraffe" ? "full" : "head"}`), alpha = await sharp(src).extractChannel("alpha").resize(236, 236).toBuffer();
  const solid = await sharp({ create: { width: 236, height: 236, channels: 3, background: "#fff" } }).joinChannel(alpha).png().toBuffer();
  return { input: solid, left: (i % 6) * 256 + 10, top: Math.floor(i / 6) * 256 + 10 };
}));
await sharp({ create: { width: 1536, height: 512, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 0 } } }).composite(cells).webp({ quality: 90, alphaQuality: 95 }).toFile("public/assets/icons.webp");
console.log("simgeler hazır");
