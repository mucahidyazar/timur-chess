// Yayın derlemesini temiz bir profille baştan sona oynar: menü, kurulum, bütün bir maç, sonuç, puan, profil, rövanş.
//   BROWSER=webkit node tools/playthrough.mjs https://timur-chess.mucahid.dev [bot düzeyi 1-4]
import { startPosition } from "../src/engine/board.ts"; import { search } from "../src/engine/bot.ts"; import { decode, encode } from "../src/engine/notation.ts"; import { apply, outcome } from "../src/engine/rules.ts";
import { launch, NAME, ready, watch } from "./browsers.mjs";
const [, , at = "http://localhost:5317", level = "1"] = process.argv, LEVELS = ["Apprentice", "Soldier", "General", "World Conqueror"], b = await launch(), page = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage(), errors = watch(page), t0 = Date.now();
await page.goto(at); await ready(page); const loaded = Date.now() - t0;
await page.getByRole("button", { name: "Play", exact: true }).click(); await page.getByText(LEVELS[level - 1], { exact: true }).click(); await page.getByRole("button", { name: "Start the battle" }).click(); await page.waitForTimeout(1500); await page.getByRole("button", { name: "2D view" }).click();
const moves = page.locator(".moves li button"), text = async (i) => (await moves.nth(i).textContent()).replace(/^\d+/, "").trim(), cell = (sq) => page.locator(`[data-sq="${sq}"]`);
let p = startPosition(), n = 0, end = null;
while (!(end = outcome(p)) && n < 400) {
  if (p.turn === 0) { const m = search(p, 3); await cell(m.from).click(); await cell(m.to).click(); await moves.nth(n).waitFor({ timeout: 5000 }); if (await text(n) !== encode(m)) throw new Error(`tahta ${await text(n)}, beklenen ${encode(m)}`); p = apply(p, m); }
  else { await moves.nth(n).waitFor({ timeout: 20_000 }); p = apply(p, decode(await text(n))); }
  n++;
}
const box = page.locator("dialog.result"); await box.waitFor({ timeout: 8000 }); const result = (await box.innerText()).replace(/\s+/g, " ");
await box.getByRole("button", { name: "View the board" }).click(); await page.getByRole("button", { name: "2D view" }).or(page.getByRole("button", { name: "3D view" })).click(); await page.waitForTimeout(1500);
await page.getByRole("button", { name: "Leave the table" }).click(); await page.getByRole("button", { name: "Home" }).click(); await page.getByRole("button", { name: "Profile" }).click(); const stats = await page.locator(".stats").innerText(), badges = await page.locator(".badges li:not([data-locked=true]) b").allInnerTexts();
await page.reload(); await ready(page); const kept = await page.locator(".stats").innerText().catch(() => "profil açılmadı"), release = (await (await page.request.get(`${at}/api/health?ready`)).json()).release;
console.log(JSON.stringify({ browser: `${NAME} ${b.version()}`, release, loadedMs: loaded, plies: n, end, result, stats: stats.replace(/\s+/g, " "), badges, savedAfterReload: kept === stats, errors }, null, 1)); await b.close(); if (errors.length || kept !== stats || !end) process.exit(1);
