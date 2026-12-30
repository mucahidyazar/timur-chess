import { expect, test } from "vitest";
import { createFormatter, createTranslator } from "next-intl";
import en from "../messages/en.json" with { type: "json" };
import ru from "../messages/ru.json" with { type: "json" };
import tr from "../messages/tr.json" with { type: "json" };
import { routing } from "../src/i18n/routing.ts";

const flat = (o: object, p = ""): [string, string][] => Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [[p + k, v] as [string, string]] : flat(v, `${p}${k}.`)));
/** Boşluklar ({n}) ve bağlantı etiketleri (<mail>). */
const holes = (s: string) => [...new Set([...s.matchAll(/\{(\w+)[,}]|<(\w+)>/g)].map((m) => m[1] ?? m[2]))].sort();
test("üç dilde aynı anahtarlar ve aynı boşluklar var, boş metin yok", () => {
  const base = flat(en); for (const other of [tr, ru]) { const o = new Map(flat(other)); expect([...o.keys()].sort()).toEqual(base.map(([k]) => k).sort()); for (const [k, v] of base) { expect(o.get(k), k).toBeTruthy(); expect(holes(o.get(k)!), k).toEqual(holes(v)); } }
});
test("metinler dilin kendi kurallarıyla kurulur: her dil kendi metnini, sayısını ve tarihini yazar", () => {
  const all = { en, tr, ru } as const, day = new Date("2026-12-30T00:00:00Z"), says = (l: keyof typeof all) => { const f = createFormatter({ locale: l, timeZone: "UTC" }); return [createTranslator({ locale: l, messages: all[l] })("menu.play"), f.number(12345.5), f.dateTime(day, { dateStyle: "long" })]; };
  expect(says("en")).toEqual(["Play", "12,345.5", "December 30, 2026"]); expect(says("tr")).toEqual(["Oyna", "12.345,5", "30 Aralık 2026"]); expect(says("ru")[0]).toBe("Играть"); expect(says("ru")[2]).toMatch(/^30 декабря 2026/);
});
test("dil yalnız adresten gelir: İngilizce ön eksiz, algılama ve çerez kapalı", () => { expect(routing).toMatchObject({ locales: ["en", "tr", "ru"], defaultLocale: "en", localePrefix: "as-needed", localeDetection: false, localeCookie: false }); });
