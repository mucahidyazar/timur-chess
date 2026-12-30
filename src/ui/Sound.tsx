import { useEffect, useState } from "react";
import type { Position } from "../engine/board.ts";
import { inCheck } from "../engine/rules.ts";
import { ambience, setSound, sfx, soundOn, unlock } from "../game/audio.ts";
import { useTranslations } from "next-intl";
import { last, leftOf, useStore, type Screen } from "../game/store.ts";

const men = (p: Position) => p.board.reduce((n, c) => n + (c ? 1 : 0), 0);
let turnOf = 0;
/** Taş tahtaya değdiği an çalınır; sahne yoksa hamleyle birlikte. x: karenin yatay yeri (-6..6). */
export function landed(a: Position, b: Position, x = 0) {
  const pan = x / 11, rate = .95 + Math.random() * .1, m = useStore.getState().game?.moves.at(-1), place = (["place-1", "place-2", "place-3"] as const)[turnOf++ % 3]!;
  if (m?.kind === "swap" && last(useStore.getState().game!) === b) sfx("swap", .8, { pan }); else if (men(b) < men(a)) { sfx(Math.random() < .5 ? "capture-1" : "capture-2", .95, { rate, pan }); sfx(place, .6, { rate: rate * .9, pan, delay: .05 }); } else sfx(place, .85, { rate, pan });
  if (inCheck(b.board, b.turn)) sfx("check", .7, { delay: .15 });
}
export const lifted = (x = 0) => sfx("lift", .45, { rate: .95 + Math.random() * .1, pan: x / 11 });

const MIX: Record<Screen, { wind: number; camp: number; music: number; near: number }> = { home: { wind: .3, camp: .34, music: .42, near: .5 }, setup: { wind: .22, camp: .24, music: .36, near: .55 }, profile: { wind: .2, camp: .2, music: .32, near: .4 }, rules: { wind: .2, camp: .2, music: .32, near: .4 }, match: { wind: .12, camp: .1, music: .07, near: .3 } };
/** Ekrana göre ortam sesi, düğme sesleri ve oyun olayları. */
export function useSound() {
  const screen = useStore((s) => s.screen), day = useStore((s) => s.day);
  useEffect(() => { const { near, ...m } = MIX[screen]; ambience({ ...m, night: day ? 0 : near, day: day ? near : 0 }); }, [screen, day]);
  useEffect(() => {
    const stop = new AbortController(), o = { signal: stop.signal };
    addEventListener("pointerdown", unlock, o); addEventListener("keydown", unlock, o);
    addEventListener("click", (e) => { const t = e.target as HTMLElement; if (t.closest?.("button:not(.cell), .choice label, .rulers label")) sfx("click", .5); }, o);
    const off = useStore.subscribe((s, p) => {
      if (s.screen === "match" && p.screen !== "match") { sfx("dive", .7); if (s.game && !s.game.moves.length) sfx("start", .7, { delay: 2 }); }
      if (s.selected >= 0 && s.selected !== p.selected) lifted();
      const r = s.game?.result; if (r && !p.game?.result && p.game?.moves.length !== undefined) { const g = s.game!; sfx(r.winner === null ? "draw" : g.mode === "local" || r.winner === g.side ? "win" : "lose", .8, { delay: .7 }); if (g.gain?.badges.length || g.gain?.level) sfx("badge", .7, { delay: 3 }); }
    });
    const tick = setInterval(() => { const g = useStore.getState().game; if (!g?.clocks || g.result || g.waiting || !g.since) return; const side = last(g).turn; if ((g.mode === "local" || side === g.side) && leftOf(g, side) < 10_000) sfx("clock", .5); }, 1000);
    return () => { stop.abort(); off(); clearInterval(tick); };
  }, []);
}
/** Gece ile gündüz arasında geçirir: basınca zaman hızla akar, güneş doğar ya da batar. */
export function DayToggle() {
  const t = useTranslations(), day = useStore((s) => s.day);
  const label = day ? t("bar.toNight") : t("bar.toDay");
  return <button className="icon day" data-day={day} aria-label={label} title={label} onClick={() => { useStore.setState({ day: !day }); localStorage.setItem("timur-satranci-gun", day ? "0" : "1"); sfx(day ? "dusk" : "dawn", .75); }}><svg viewBox="0 0 24 24" aria-hidden><g className="sun"><circle cx="12" cy="12" r="4.4" />{Array.from({ length: 8 }, (_, i) => <path key={i} d="M12 2.6v2.6" transform={`rotate(${i * 45} 12 12)`} />)}</g><path className="moon" d="M19.6 14.6A8.2 8.2 0 0 1 9.4 4.4a8.2 8.2 0 1 0 10.2 10.2z" /></svg></button>;
}
export function SoundToggle() {
  const t = useTranslations(), [on, set] = useState(soundOn), label = on ? t("bar.mute") : t("bar.unmute");
  return <button className="icon sound" data-on={on} aria-label={label} title={label} onClick={() => { setSound(!on); set(!on); }}><svg viewBox="0 0 24 24" aria-hidden><path d="M4 9.6v4.8h3.3l4.7 4V5.6l-4.7 4z" /><g className="waves"><path d="M15.3 9.2a4 4 0 0 1 0 5.6" /><path d="M17.9 6.6a7.6 7.6 0 0 1 0 10.8" /></g><path className="off" d="m16 9.6 4.8 4.8m0-4.8L16 14.4" /></svg></button>;
}
/** Menüden açılış partisine tek uçuşla iner. */
export function WatchOpening() {
  const label = useTranslations()("bar.watch");
  return <button className="icon watch" aria-label={label} title={label} onClick={() => dispatchEvent(new Event("acilisi-izle"))}><svg viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="8.6" /><path d="M10 8.4v7.2l5.8-3.6z" /></svg></button>;
}
