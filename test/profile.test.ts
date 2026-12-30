import { expect, it, vi } from "vitest";
import { EMPTY, levelOf, loadProfile, parseProfile, progressOf, reward, saveProfile, VERSION, type Profile } from "../src/game/profile.ts";
const p: Profile = { name: "A", xp: 0, played: 0, won: 0, drawn: 0, streak: 0, captures: 0, badges: [], rulers: ["timur", "bayezid"] };
it("düzey sınırları ilerleme çubuğuyla uyuşur", () => { expect(levelOf(59)).toBe(1); expect(levelOf(60)).toBe(2); expect(progressOf(60)).toMatchObject({ level: 2, k: 0, need: 180 }); });
it("ödül puanı, seri ve nişanları bir kez işler", () => {
  const f = { score: 1, level: 4, online: false, citadel: false, captures: 5, plies: 70 } as const, a = reward(p, f);
  expect(a.xp).toBe(165); expect(a.badges).toEqual(["first", "win", "conqueror", "quick"]);
  const b = reward(a.profile, f), c = reward(b.profile, f); expect(b.badges).toEqual([]); expect(c.badges).toEqual(["streak"]); expect(reward(c.profile, { ...f, score: 0 }).profile.streak).toBe(0);
});

const KEY = "timur-satranci-profil", shelf = (o: Record<string, string> = {}) => { const m = new Map(Object.entries(o)); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
it("sürümsüz ilk kayıt açılır: puanlar durur, varsayılan ad boşa döner", () => {
  const old = { ...p, name: "Misafir", xp: 420, badges: ["first", "win"] }, s = shelf({ [KEY]: JSON.stringify(old) }), { profile, broken } = loadProfile(s); expect(broken).toBe(false); expect(profile).toEqual({ ...old, name: "" });
  saveProfile(profile, s); expect(JSON.parse(s.m.get(KEY)!).v).toBe(VERSION); expect(loadProfile(s).profile).toEqual(profile);
});
it("bozuk ya da yarım kayıt oyunu çökertmez: son sağlam yedek açılır, bozuk metin saklanır", () => {
  const s = shelf(); saveProfile({ ...p, xp: 100 }, s); saveProfile({ ...p, xp: 200 }, s); const half = s.m.get(KEY)!.slice(0, 20); s.m.set(KEY, half);
  expect(loadProfile(s)).toEqual({ profile: { ...p, xp: 100 }, broken: true }); expect(s.m.get(`${KEY}-bozuk`)).toBe(half); expect(loadProfile(shelf({ [KEY]: "çöp" }))).toEqual({ profile: EMPTY, broken: true }); expect(loadProfile(shelf()).broken).toBe(false);
});
it("yazma yarıda kesilirse eski kayıt yerinde kalır", () => { const s = shelf(); saveProfile({ ...p, xp: 100 }, s); const full = { ...s, setItem: () => { throw new Error("QuotaExceededError"); } }; saveProfile({ ...p, xp: 200 }, full); expect(loadProfile(s).profile.xp).toBe(100); });
it("geçersiz alanlar tek tek temizlenir", () => { expect(parseProfile(JSON.stringify({ xp: 50, won: -3, played: "9", streak: null, badges: ["win", "uydurma"], rulers: [7], name: "x".repeat(90) }))).toEqual({ ...EMPTY, xp: 50, badges: ["win"], name: "x".repeat(24) }); });
it("ayarlar sınır dışındaki değeri kabul etmez", async () => {
  vi.stubGlobal("localStorage", { getItem: () => null }); vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {} })); vi.stubGlobal("document", { documentElement: { dataset: {} } });
  const { readSettings } = await import("../src/game/settings.ts"); const base = { music: 1, ambience: 1, effects: 1, calm: null, taught: false }; expect(readSettings(null)).toEqual(base); expect(readSettings("{")).toEqual(base); expect(readSettings('{"music":0,"ambience":5,"effects":"x","calm":true,"taught":1}')).toEqual({ ...base, music: 0, calm: true }); });
