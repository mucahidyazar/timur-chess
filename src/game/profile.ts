import type { Level } from "../engine/bot.ts";
export interface Profile { name: string; xp: number; played: number; won: number; drawn: number; streak: number; captures: number; badges: Badge[]; rulers: [string, string] }
const KEY = "timur-satranci-profil", EMPTY: Profile = { name: "Misafir", xp: 0, played: 0, won: 0, drawn: 0, streak: 0, captures: 0, badges: [], rulers: ["timur", "bayezid"] };
/** Adını yazmamış oyuncu; ekranda seçili dilde görünür. */
export const GUEST = "Misafir";
export const BADGES = ["first", "win", "streak", "citadel", "hunter", "conqueror", "quick", "online"] as const;
export type Badge = (typeof BADGES)[number];
export const levelOf = (xp: number) => Math.floor(Math.sqrt(xp / 60)) + 1;
/** Düzey içindeki ilerleme (0..1) ve sonraki düzeye kalan puan. */
export const progressOf = (xp: number) => { const l = levelOf(xp), a = 60 * (l - 1) ** 2, b = 60 * l ** 2; return { level: l, k: (xp - a) / (b - a), need: b - xp }; };
export function loadProfile(): Profile {
  try { const p = JSON.parse(localStorage.getItem(KEY) ?? "null"); return p && typeof p === "object" && Number.isFinite(p.xp) ? { ...EMPTY, ...p } : EMPTY; } catch { return EMPTY; }
}
export const saveProfile = (p: Profile) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* özel pencerede kayıt kapalı olabilir; oyun sürer */ } };
export interface Finished { score: 1 | 0 | .5; level: Level | null; online: boolean; citadel: boolean; captures: number; /** Tahtada biten oyunun yarım hamle sayısı; terk ve sürede Infinity. */ plies: number }
/** Oyun sonucunu profile işler; kazanılan puanı ve yeni nişanları da döndürür. */
export function reward(p: Profile, f: Finished): { profile: Profile; xp: number; badges: Badge[] } {
  const power = f.online ? 3 : f.level ?? 1, xp = Math.round((f.score === 1 ? 40 : f.score ? 20 : 8) * power) + f.captures, won = f.score === 1;
  const n: Profile = { ...p, xp: p.xp + xp, played: p.played + 1, won: p.won + (won ? 1 : 0), drawn: p.drawn + (f.score === .5 ? 1 : 0), streak: won ? p.streak + 1 : 0, captures: p.captures + f.captures };
  const has: Record<Badge, boolean> = { first: true, win: won, streak: n.streak >= 3, citadel: f.citadel && f.score === .5, hunter: n.captures >= 100, conqueror: won && f.level === 4, quick: won && f.plies < 80, online: f.online };
  const badges = BADGES.filter((b) => has[b] && !p.badges.includes(b)); n.badges = [...p.badges, ...badges];
  return { profile: n, xp, badges };
}
