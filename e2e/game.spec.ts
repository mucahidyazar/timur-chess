import { expect, test, type Page } from "@playwright/test";
const ready = (p: Page) => p.waitForSelector("html[data-ready='1']", { timeout: 120_000 });
const cell = (p: Page, sq: string) => p.getByRole("button", { name: new RegExp(`^${sq}[ :]`) });
const flat = async (p: Page) => { await p.getByRole("button", { name: "2D görünüm" }).click(); };
test.beforeEach(({ page }) => { page.on("pageerror", (e) => { throw e; }); });

test("bota karşı 3D tahtada taş tıklanarak oynanır, bot yanıtlar, hamle geri alınır", async ({ page }) => {
  await page.goto("/tr"); await ready(page); await page.getByRole("navigation").getByRole("button", { name: "Oyna", exact: true }).click(); await page.getByText("Çırak", { exact: true }).click();
  await page.getByRole("button", { name: "Savaşı başlat" }).click(); await page.waitForTimeout(3700);
  // Ekrandaki noktayı sahnenin kendi isabet hesabıyla bul, sonra gerçek fareyle tıkla.
  const spot = (sq: number) => page.evaluate((s) => { const st = (window as never as { stage: { pick(x: number, y: number): number } }).stage; const hit: [number, number][] = []; for (let i = 0; i < innerWidth - 350; i += 8) for (let j = 0; j < innerHeight; j += 8) if (st.pick(i, j) === s) hit.push([i, j]); const [x, y] = hit[hit.length >> 1]!; return { x, y }; }, sq);
  const from = await page.evaluate(() => { const o = (window as never as { oyun: { get(): never; shown(s: never): never; legal(p: never): { from: number; to: number }[] } }).oyun; return o.legal(o.shown(o.get())).find((m) => m.to === 38)!; });
  let c = await spot(from.from); await page.mouse.click(c.x, c.y); await expect(page.locator(".card")).toBeVisible(); await page.waitForTimeout(200);
  c = await spot(from.to); await page.mouse.click(c.x, c.y); await expect(page.locator(".moves li")).toHaveCount(2, { timeout: 15_000 });
  await page.getByRole("button", { name: "Geri al" }).click(); await expect(page.locator(".moves li")).toHaveCount(0);
});
test("klavyeyle düz tahtada oynanır ve terk edilince puan yazılır", async ({ page }) => {
  await page.goto("/tr#setup"); await ready(page); await page.getByRole("button", { name: "Savaşı başlat" }).click(); await flat(page);
  await cell(page, "e3").focus(); await page.keyboard.press("Enter"); await expect(cell(page, "e4")).toHaveAccessibleName(/gidilebilir/); await page.keyboard.press("ArrowUp"); await page.keyboard.press("Enter");
  await expect(page.locator(".moves li")).toHaveCount(2, { timeout: 15_000 });
  await page.getByRole("button", { name: "Terk et" }).click(); await page.getByRole("button", { name: "Evet, terk et" }).click(); await expect(page.getByRole("heading", { name: "Yenildin" })).toBeVisible(); await expect(page.getByText("İlk sefer")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Masadan kalk" }).click(); await page.getByRole("button", { name: "Ana sayfa" }).click(); await page.getByRole("button", { name: "Profil" }).click(); await expect(page.locator(".stats dd").first()).toHaveText("1");
});
/** Altındaki kareyle çakışmayan düğme sayısı. */
const misplaced = () => { const st = (window as never as { stage: { pick(x: number, y: number): number } }).stage; return [...document.querySelectorAll<HTMLElement>(".cell")].filter((c) => { const b = c.getBoundingClientRect(); return [.1, .9].some((k) => st.pick(b.left + b.width * k, b.top + b.height * k) !== +c.dataset.sq!); }).length; };
test("2D görünüm aynı tahtanın üstüne oturur: her düğme altındaki kareyle çakışır", async ({ page }) => {
  for (const side of ["Timurlular, önce başlar", "Osmanlılar"]) {
    await page.goto("/tr#setup"); await page.reload(); await ready(page); await page.getByText(side, { exact: true }).click(); await page.getByRole("button", { name: "Savaşı başlat" }).click(); await flat(page); await page.waitForTimeout(2500);
    expect(await page.evaluate(misplaced)).toBe(0);
    // Pencere küçülünce ve telefon yan dönünce de çakışma sürer.
    for (const [width, height] of [[1000, 700], [390, 844], [844, 390], [1280, 800]] as const) { await page.setViewportSize({ width, height }); await page.waitForTimeout(800); expect(await page.evaluate(misplaced), `${width}x${height}`).toBe(0); }
  }
});
test("iki oyuncu çevrim içi oynar, yenileyen kaldığı yerden sürer", async ({ page, browser }) => {
  await page.goto("/tr#setup"); await ready(page); await page.getByText("Çevrim içi", { exact: true }).click(); await page.getByRole("button", { name: "Oda kur" }).click();
  const code = (await page.locator(".invite output").textContent())!, other = await (await browser.newContext()).newPage(); await other.goto(`/tr?room=${code}`); await ready(other);
  await expect(page.locator(".invite")).toHaveCount(0); await flat(page); await flat(other);
  await cell(page, "e3").click(); await cell(page, "e4").click(); await expect(other.locator(".moves li")).toHaveCount(1);
  await other.reload(); await ready(other); await expect(other.locator(".moves li")).toHaveCount(1); await flat(other); await cell(other, "e8").click(); await cell(other, "e7").click(); await expect(page.locator(".moves li")).toHaveCount(2);
  await other.getByRole("button", { name: "Terk et" }).click(); await other.getByRole("button", { name: "Evet, terk et" }).click(); await expect(page.getByRole("heading", { name: "Zafer senin" })).toBeVisible();
  await page.getByRole("button", { name: "Yeniden oyna" }).click(); await other.getByRole("button", { name: "Rövanşı kabul et" }).click(); await expect(page.locator(".moves li")).toHaveCount(0); await expect(page.locator(".plate").last()).toHaveAttribute("data-side", "1");
});
test("azaltılmış harekette kamera sabit kalır, hamleler yine ilerler", async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: "reduce" })).newPage(); await page.goto("/tr"); await ready(page);
  await page.evaluate(() => scrollTo(0, (document.querySelector<HTMLElement>(".home")!.offsetHeight - innerHeight) / 2)); await expect(page.locator(".ticker b")).toHaveText(/^18/);
});

test("İngilizce köktedir, dil değişince adres değişir, sahne ve maç yerinde kalır", async ({ page }) => {
  await page.goto("/en"); await expect(page).toHaveURL(/5317\/$/); await ready(page); await expect(page.locator("html")).toHaveAttribute("lang", "en"); await expect(page).toHaveTitle("Timur Chess"); await expect(page.getByRole("link", { name: "mucahid.dev" }).first()).toBeVisible();
  const corner = async () => { await page.waitForTimeout(1600); const b = (await page.locator(".brand span").first().boundingBox())!; expect(b.y).toBeLessThan(40); expect(b.x).toBeLessThan(60); expect(b.height).toBeLessThan(40); };
  await page.getByRole("button", { name: "Play", exact: true }).click(); await corner(); await page.getByRole("button", { name: "Start the battle" }).click(); await corner();
  await page.evaluate(() => { (window as never as { mark: unknown }).mark = (window as never as { stage: unknown }).stage; });
  await page.getByRole("button", { name: "Русский" }).click(); await expect(page).toHaveURL(/5317\/ru#match$/); await expect(page.locator("html")).toHaveAttribute("lang", "ru"); await expect(page.getByRole("button", { name: "Сдаться" })).toBeVisible(); expect(await page.evaluate(() => { const w = window as never as { mark: unknown; stage: unknown }; return !!w.mark && w.mark === w.stage; })).toBe(true);
  // Geri tuşu dili bozmaz: adres de seçilen dilde kalır.
  await page.goBack(); await expect(page).toHaveURL(/5317\/ru#setup$/); await expect(page.locator("html")).toHaveAttribute("lang", "ru"); await page.goForward(); await expect(page).toHaveURL(/5317\/ru#match$/);
  await page.getByRole("link", { name: "Шахматы Тимура" }).click(); await expect(page.getByRole("button", { name: "Вернуться к игре" })).toBeVisible(); await expect(page).toHaveURL(/5317\/ru$/); await page.reload(); await ready(page); await expect(page.getByRole("button", { name: "Правила" })).toBeVisible();
});
test("ses ve açılış simgeleri sağ üsttedir", async ({ page }) => {
  await page.goto("/"); await ready(page); const mute = page.locator(".bar").getByRole("button", { name: "Mute", exact: true }); await mute.click(); await expect(page.locator(".bar").getByRole("button", { name: "Unmute" })).toBeVisible(); expect(await page.evaluate(() => localStorage.getItem("timur-satranci-ses"))).toBe("0");
  await page.locator(".bar").getByRole("button", { name: "Watch the opening" }).click(); await expect(page.locator(".ticker")).toBeVisible({ timeout: 8000 });
});
test("gün geçişinde kamera turu atlanabilir ve sahne gündüze varır", async ({ page }) => {
  await page.goto("/tr"); await ready(page); await page.waitForTimeout(800); await page.getByRole("button", { name: "Gündüze geç" }).click(); await expect(page.locator("html")).toHaveAttribute("data-tour", "1"); await page.waitForTimeout(2500);
  await page.mouse.click(500, 500); await expect(page.locator("html")).not.toHaveAttribute("data-tour", "1"); await expect(page.getByRole("button", { name: "Geceye geç" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => { const s = (window as never as { stage: { sky: { height: number }; lapse: unknown } }).stage; return s.sky.height > 20 && !s.lapse; }), { timeout: 10_000 }).toBe(true);
});
test("üzerine gelinen taş parlar, gövdesine tıklayınca seçilir", async ({ page }) => {
  await page.goto("/tr#setup"); await ready(page); await page.getByRole("button", { name: "Savaşı başlat" }).click(); await page.waitForTimeout(3700);
  const top = (sq: number) => page.evaluate((q) => { const s = (window as never as { stage: { pick(x: number, y: number): number } }).stage; for (let y = 60; y < innerHeight; y += 4) for (let x = 0; x < innerWidth - 350; x += 4) if (s.pick(x, y) === q) return { x: x + 2, y: y + 3 }; return null; }, sq);
  const own = await page.evaluate(() => [...(window as never as { stage: { mine: Set<number> } }).stage.mine]); for (const q of own.slice(0, 4)) { const c = (await top(q))!; expect(c).not.toBeNull(); await page.mouse.move(c.x, c.y); await expect(page.locator(".stage canvas")).toHaveCSS("cursor", "pointer"); await page.mouse.click(c.x, c.y); expect(await page.evaluate(() => (window as never as { oyun: { get(): { selected: number } } }).oyun.get().selected)).toBe(q); }
});
type Debug = { oyun: { get(): { game: { clocks: [number, number]; since: number }; view: string }; set(s: object): void }; stage: { pieces: { flat: number } } };
const clocks = (p: Page) => p.evaluate(() => (window as never as Debug).oyun.get().game);
test("aynı cihazdaki oyunun saati sekme gizlenince ve menüdeyken durur, dönüşte zaman sıçramaz", async ({ page }) => {
  await page.goto("/tr#setup"); await ready(page); await page.getByText("Aynı masada", { exact: true }).click(); await page.getByText("10 dk", { exact: true }).click(); await page.getByRole("button", { name: "Savaşı başlat" }).click(); await flat(page); await cell(page, "e3").click(); await cell(page, "e4").click(); await page.waitForTimeout(700);
  const hide = (on: boolean) => page.evaluate((h) => { Object.defineProperty(document, "hidden", { value: h, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); }, on);
  await hide(true); const a = await clocks(page); expect(a.since).toBe(0); expect(a.clocks[1]).toBeLessThan(600_000); await page.waitForTimeout(1500); await hide(false); const b = await clocks(page); expect(b.clocks).toEqual(a.clocks); expect(b.since).toBeGreaterThan(0);
  // Pencere görünürken odak başka uygulamaya geçince de durur.
  const focus = (on: boolean) => page.evaluate((f) => { Object.defineProperty(document, "hasFocus", { value: () => f, configurable: true }); dispatchEvent(new Event(f ? "focus" : "blur")); }, on);
  await focus(false); const d = await clocks(page); expect(d.since).toBe(0); await page.waitForTimeout(800); await focus(true); const e = await clocks(page); expect(e.clocks).toEqual(d.clocks); expect(e.since).toBeGreaterThan(0);
  await page.locator(".brand").click(); const c = await clocks(page); expect(c.since).toBe(0); await page.waitForTimeout(800); await page.getByRole("button", { name: "Oyuna dön" }).click(); expect((await clocks(page)).clocks).toEqual(c.clocks);
});
test("ekran kartı sahneyi bırakınca oyun düz tahtada sürer, geri gelince 3D döner", async ({ page }) => {
  await page.goto("/tr#setup"); await ready(page); await page.getByRole("button", { name: "Savaşı başlat" }).click(); await page.waitForTimeout(3700);
  await page.evaluate(() => { const x = document.querySelector("canvas")!.getContext("webgl2")!.getExtension("WEBGL_lose_context")!; (window as never as { x: typeof x }).x = x; x.loseContext(); });
  await expect(page.getByText("Ekran kartı 3D sahneyi bıraktı", { exact: false })).toBeVisible(); await expect(page.locator(".flat[data-solid=true]")).toBeVisible(); await cell(page, "e3").click(); await cell(page, "e4").click(); await expect(page.locator(".moves li")).toHaveCount(2, { timeout: 15_000 });
  await page.evaluate(() => (window as never as { x: WEBGL_lose_context }).x.restoreContext()); await expect(page.getByRole("button", { name: "2D görünüm" })).toBeVisible(); await expect(page.locator(".flat")).toHaveCount(0); await page.waitForTimeout(800);
  const lit = await page.locator(".stage canvas").screenshot(); expect(lit.length).toBeGreaterThan(300_000); // boş ya da siyah tuval çok daha küçük sıkışır
});
test("WebGL yoksa açık bir ileti çıkar ve oyun düz tahtada oynanır", async ({ page }) => {
  await page.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, k: string, ...a: unknown[]) { return k.startsWith("webgl") ? null : get.call(this, k as "2d", ...a as []); } as typeof get; });
  await page.goto("/tr"); await ready(page); await expect(page.getByText("3D sahneyi gösteremiyor", { exact: false })).toBeVisible(); await page.getByRole("button", { name: "Oyna", exact: true }).click(); await page.getByRole("button", { name: "Savaşı başlat" }).click();
  await cell(page, "e3").click(); await expect(cell(page, "e4")).toHaveAttribute("data-mark", "move"); await cell(page, "e4").click(); await expect(page.locator(".moves li")).toHaveCount(2, { timeout: 15_000 });
});
test("ayarlar saklanır: ses düzeyleri ayrı, az hareket sahneyi durdurur; ilk maç ipuçları bir kez çıkar", async ({ page }) => {
  await page.goto("/"); await ready(page); await page.getByRole("button", { name: "Settings" }).click(); await page.getByRole("slider", { name: "Music" }).fill("0.2"); await page.getByRole("checkbox", { name: "Less motion" }).check(); await page.getByRole("button", { name: "Done" }).click(); await page.reload(); await ready(page);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("timur-satranci-ayar")!))).toMatchObject({ music: .2, effects: 1, ambience: 1, calm: true }); await expect(page.locator("html")).toHaveAttribute("data-calm", "true"); expect(await page.evaluate(() => (window as never as { stage: { reduced: boolean } }).stage.reduced)).toBe(true);
  await page.getByRole("button", { name: "Play", exact: true }).click(); await page.getByText("Same table", { exact: true }).click(); await page.getByRole("button", { name: "Start the battle" }).click(); await expect(page.getByText("Tap one of your pieces", { exact: false })).toBeVisible(); await page.getByRole("button", { name: "2D view" }).click();
  await cell(page, "e3").click(); await expect(page.getByText("Tap a square with a diamond", { exact: false })).toBeVisible(); for (const [a, b] of [["e3", "e4"], ["e8", "e7"], ["f3", "f4"], ["f8", "f7"]] as const) { if (a !== "e3") await cell(page, a).click(); await cell(page, b).click(); } await expect(page.locator(".coach")).toHaveCount(0);
});
test("hakkında ve gizlilik sayfaları oyundan açılır, dili korur; bilinmeyen adres 404 verir", async ({ page }) => {
  await page.goto("/tr"); await ready(page); await page.getByRole("button", { name: "Ayarlar" }).click(); const opened = page.waitForEvent("popup"); await page.getByRole("link", { name: "Hakkında ve emeği geçenler" }).click(); const about = await opened; await expect(about).toHaveURL(/\/tr\/about$/); await expect(about.getByRole("heading", { level: 1 })).toHaveText("Timur Satrancı hakkında"); await expect(about.getByRole("link", { name: "contact@mucahid.dev" })).toHaveAttribute("href", "mailto:contact@mucahid.dev");
  await about.getByRole("link", { name: "Oyuna dön" }).click(); await expect(about).toHaveURL(/\/tr$/); await ready(about); await about.close(); await page.goto("/ru/privacy"); await expect(page.locator("html")).toHaveAttribute("lang", "ru"); await expect(page.getByText("30 декабря 2026", { exact: false })).toBeVisible();
  const r = await page.goto("/tr/yok"); expect(r!.status()).toBe(404); await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bu kare tahtanın dışında");
});
