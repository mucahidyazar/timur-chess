import { expect, it } from "vitest";
import { levelOf, progressOf, reward, type Profile } from "../src/game/profile.ts";
const p: Profile = { name: "A", xp: 0, played: 0, won: 0, drawn: 0, streak: 0, captures: 0, badges: [], rulers: ["timur", "bayezid"] };
it("düzey sınırları ilerleme çubuğuyla uyuşur", () => { expect(levelOf(59)).toBe(1); expect(levelOf(60)).toBe(2); expect(progressOf(60)).toMatchObject({ level: 2, k: 0, need: 180 }); });
it("ödül puanı, seri ve nişanları bir kez işler", () => {
  const f = { score: 1, level: 4, online: false, citadel: false, captures: 5, plies: 70 } as const, a = reward(p, f);
  expect(a.xp).toBe(165); expect(a.badges).toEqual(["first", "win", "conqueror", "quick"]);
  const b = reward(a.profile, f), c = reward(b.profile, f); expect(b.badges).toEqual([]); expect(c.badges).toEqual(["streak"]); expect(reward(c.profile, { ...f, score: 0 }).profile.streak).toBe(0);
});
