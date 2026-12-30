import { expect, test } from "vitest";
import en from "../messages/en.json" with { type: "json" };
import ru from "../messages/ru.json" with { type: "json" };
import tr from "../messages/tr.json" with { type: "json" };

const flat = (o: object, p = ""): [string, string][] => Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [[p + k, v] as [string, string]] : flat(v, `${p}${k}.`)));
/** Boşluklar ({n}) ve bağlantı etiketleri (<mail>). */
const holes = (s: string) => [...new Set([...s.matchAll(/\{(\w+)[,}]|<(\w+)>/g)].map((m) => m[1] ?? m[2]))].sort();
test("üç dilde aynı anahtarlar ve aynı boşluklar var, boş metin yok", () => {
  const base = flat(en); for (const other of [tr, ru]) { const o = new Map(flat(other)); expect([...o.keys()].sort()).toEqual(base.map(([k]) => k).sort()); for (const [k, v] of base) { expect(o.get(k), k).toBeTruthy(); expect(holes(o.get(k)!), k).toEqual(holes(v)); } }
});
