import { create } from "zustand";

/** Oyuncunun tercihleri. calm null ise işletim sisteminin "hareketi azalt" ayarı geçerlidir; taught ilk maç ipuçlarının bittiğini söyler. */
export interface Settings { music: number; ambience: number; effects: number; calm: boolean | null; taught: boolean }
const KEY = "timur-satranci-ayar", EMPTY: Settings = { music: 1, ambience: 1, effects: 1, calm: null, taught: false };
export const VOLUMES = ["music", "ambience", "effects"] as const;
const part = (v: unknown) => (typeof v === "number" && v >= 0 && v <= 1 ? v : 1);
export function readSettings(text: string | null): Settings {
  try { const s = JSON.parse(text ?? "null"); if (!s || typeof s !== "object") return EMPTY; return { music: part(s.music), ambience: part(s.ambience), effects: part(s.effects), calm: typeof s.calm === "boolean" ? s.calm : null, taught: s.taught === true }; } catch { return EMPTY; }
}
export const useSettings = create<Settings>(() => readSettings(localStorage.getItem(KEY)));
const media = matchMedia("(prefers-reduced-motion: reduce)");
export const isCalm = (s = useSettings.getState()) => s.calm ?? media.matches;
export function setSettings(p: Partial<Settings>) {
  useSettings.setState(p); try { localStorage.setItem(KEY, JSON.stringify(useSettings.getState())); } catch { /* özel pencerede kayıt kapalı olabilir */ }
}
const mark = () => { document.documentElement.dataset.calm = String(isCalm()); };
mark(); useSettings.subscribe(mark); media.addEventListener("change", () => { mark(); useSettings.setState({}); });
