import type { Level } from "../engine/bot.ts";
export const BADGES = ["first", "win", "streak", "citadel", "hunter", "conqueror", "quick", "online"] as const;
export type Badge = (typeof BADGES)[number];
/** Adı boş olan oyuncu misafirdir; ekranda seçili dildeki karşılığı görünür. */
export interface Profile { name: string; xp: number; played: number; won: number; drawn: number; streak: number; captures: number; badges: Badge[]; rulers: [string, string] }
const KEY = "timur-satranci-profil", SPARE = `${KEY}-yedek`;
/** Kayıt biçimi. 1: sürüm alanı yoktu, adsız oyuncu "Misafir" diye yazılırdı. 2: v alanı var, adsız oyuncunun adı boş. */
export const VERSION = 2;
export const EMPTY: Profile = { name: "", xp: 0, played: 0, won: 0, drawn: 0, streak: 0, captures: 0, badges: [], rulers: ["timur", "bayezid"] };
export const levelOf = (xp: number) => Math.floor(Math.sqrt(xp / 60)) + 1;
/** Düzey içindeki ilerleme (0..1) ve sonraki düzeye kalan puan. */
export const progressOf = (xp: number) => { const l = levelOf(xp), a = 60 * (l - 1) ** 2, b = 60 * l ** 2; return { level: l, k: (xp - a) / (b - a), need: b - xp }; };

/** Kayıttan profil çıkarır; tanınmayan ya da bozuk alan boş haline döner. Metin hiç okunamıyorsa null. */
export function parseProfile(text: string): Profile | null {
  let p: Record<string, unknown>; try { p = JSON.parse(text); } catch { return null; }
  if (!p || typeof p !== "object" || typeof p.xp !== "number") return null;
  const n = (k: keyof Profile) => { const v = p[k]; return typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0; }, ruler = (i: 0 | 1) => { const v = Array.isArray(p.rulers) ? p.rulers[i] : null; return typeof v === "string" ? v : EMPTY.rulers[i]; };
  const name = typeof p.name === "string" ? p.name.slice(0, 24) : "";
  return { name: p.v === undefined && name === "Misafir" ? "" : name, xp: n("xp"), played: n("played"), won: n("won"), drawn: n("drawn"), streak: n("streak"), captures: n("captures"), badges: BADGES.filter((b) => Array.isArray(p.badges) && p.badges.includes(b)), rulers: [ruler(0), ruler(1)] };
}
type Store = Pick<Storage, "getItem" | "setItem">;
/** Bozuk kayıt silinmez: yanına yedeği konur, varsa son sağlam yedekten, yoksa boş profille devam edilir. */
export function loadProfile(store: Store = localStorage): { profile: Profile; broken: boolean } {
  const text = store.getItem(KEY); if (text === null) return { profile: EMPTY, broken: false };
  const p = parseProfile(text); if (p) return { profile: p, broken: false };
  try { store.setItem(`${KEY}-bozuk`, text); } catch { /* yer yoksa eski metin yine KEY altında */ }
  return { profile: parseProfile(store.getItem(SPARE) ?? "") ?? EMPTY, broken: true };
}
/** Önce eldeki sağlam kayıt yedeğe geçer, sonra yenisi yazılır; tek setItem ya tamamen yazar ya hiç yazmaz. */
export function saveProfile(p: Profile, store: Store = localStorage) {
  try { const old = store.getItem(KEY); if (old && parseProfile(old)) store.setItem(SPARE, old); store.setItem(KEY, JSON.stringify({ v: VERSION, ...p })); } catch { /* özel pencerede kayıt kapalı olabilir; oyun sürer */ }
}
export interface Finished { score: 1 | 0 | .5; level: Level | null; online: boolean; citadel: boolean; captures: number; /** Tahtada biten oyunun yarım hamle sayısı; terk ve sürede Infinity. */ plies: number }
/** Oyun sonucunu profile işler; kazanılan puanı ve yeni nişanları da döndürür. */
export function reward(p: Profile, f: Finished): { profile: Profile; xp: number; badges: Badge[] } {
  const power = f.online ? 3 : f.level ?? 1, xp = Math.round((f.score === 1 ? 40 : f.score ? 20 : 8) * power) + f.captures, won = f.score === 1;
  const n: Profile = { ...p, xp: p.xp + xp, played: p.played + 1, won: p.won + (won ? 1 : 0), drawn: p.drawn + (f.score === .5 ? 1 : 0), streak: won ? p.streak + 1 : 0, captures: p.captures + f.captures };
  const has: Record<Badge, boolean> = { first: true, win: won, streak: n.streak >= 3, citadel: f.citadel && f.score === .5, hunter: n.captures >= 100, conqueror: won && f.level === 4, quick: won && f.plies < 80, online: f.online };
  const badges = BADGES.filter((b) => has[b] && !p.badges.includes(b)); n.badges = [...p.badges, ...badges];
  return { profile: n, xp, badges };
}
