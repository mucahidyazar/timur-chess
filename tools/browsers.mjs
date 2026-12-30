// Ölçüm betiklerinin ortak tarayıcı açılışı. BROWSER: chromium (varsayılan), firefox, webkit. CHROMIUM: çalıştırılacak dosya.
import { chromium, firefox, webkit } from "@playwright/test";
export const NAME = process.env.BROWSER ?? "chromium";
export const launch = () => ({ chromium, firefox, webkit })[NAME].launch(NAME === "chromium" ? { executablePath: process.env.CHROMIUM || undefined, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-precise-memory-info", "--js-flags=--expose-gc"] } : NAME === "firefox" ? { firefoxUserPrefs: { "webgl.force-enabled": true } } : {});
/** Sayfa hatalarını ve konsol hatalarını toplar. Firefox, sayfa yenilenirken yarım kalan geçiş için ileti yazar; hata değildir. */
export function watch(page, list = []) { page.on("pageerror", (e) => list.push(`hata: ${e.message}`)); page.on("console", (m) => m.type() === "error" && !m.text().includes("Navigated away from page") && list.push(`konsol: ${m.text().slice(0, 300)}`)); return list; }
export const ready = (page) => page.waitForFunction(() => document.documentElement.dataset.ready === "1", null, { timeout: 90_000 });
