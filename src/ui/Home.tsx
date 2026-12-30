import { useEffect, useRef, useState } from "react";
import { sideOf, startPosition, typeOf, type Position } from "../engine/board.ts";
import { decode } from "../engine/notation.ts";
import { OPENING } from "../engine/opening.ts";
import { apply } from "../engine/rules.ts";
import { useTranslations } from "next-intl";
import { useNames } from "../game/names.ts";
import { isCalm, useSettings } from "../game/settings.ts";
import { go, useStore } from "../game/store.ts";
import { blend, POSES, type Pose, type Stage } from "../three/stage.ts";
import { Credit } from "./Credit.tsx";
import { whenStage } from "./StageHost.tsx";

const GAME: Position[] = [startPosition()]; for (const m of OPENING) GAME.push(apply(GAME[GAME.length - 1]!, decode(m)!));
const N = OPENING.length;
/** İlk sahnenin durağı; "Açılışı izle" menüden buraya tek, dengeli bir uçuşla iner. */
const FIRST = .2;
/** Kaydırma boyunca kamera durakları: [ilerleme, duruş]. Son durak tam tepeden bakar. */
const MENU_TALL: Pose = { ...POSES.menu, z: 4, y: -6, dist: 150 };
const PATH = (): [number, Pose][] => { const wide = innerWidth > 900, end: Pose = wide ? { ...POSES.top, x: 4.4, dist: 30 } : { ...POSES.top, z: 5.5 }; return [
  [0, wide ? POSES.menu : MENU_TALL], [FIRST, POSES.hero], [.3, { yaw: -.3, pitch: .3, dist: 10.5, x: .4, y: .8, z: 1.4, fov: 32, focus: 3.4 }], [.42, { yaw: -.75, pitch: .5, dist: 15, x: 0, y: .4, z: .2, fov: 33, focus: 6, fit: .3 }],
  [.68, { yaw: .35, pitch: .85, dist: 20.5, x: 0, y: .1, z: 0, fov: 33, focus: 10, fit: .7 }], [.88, POSES.top], [.97, end], [1, end],
]; };
const poseAt = (t: number) => { const P = PATH(), i = Math.max(0, P.findIndex((_, j) => j === P.length - 1 || t < P[j + 1]![0])), [a, p] = P[i]!, [b, q] = P[Math.min(i + 1, P.length - 1)]!, k = b > a ? (t - a) / (b - a) : 1; return blend(p, q, k * k * (3 - 2 * k)); };
/** Menüde hükümdarlar arada bir hamle yapar (base); kaydırma kaldıkları yerden sürer. Kalan yarım hamleler kaydırmaya yayılır. */
const plyAt = (t: number, base = 0) => base + (N - base) * Math.min(1, Math.max(0, (t - .16) / .68));

const SCENES = [
  { from: .15, to: .32, id: "pieces" },
  { from: .38, to: .56, id: "board" },
  { from: .62, to: .8, id: "ankara" },
] as const;

export function Home() {
  const t = useTranslations(), names = useNames(), root = useRef<HTMLDivElement>(null), [at, setAt] = useState(0), reduced = useSettings(isCalm), base = useRef(0), open = useStore((s) => !!s.game && !s.game.result);
  useEffect(() => {
    let raf = 0, last = 0, stage: Stage | null = null, cur = -1, drawn = -1, alive = true, glide: { from: number; start: number } | null = null;
    const stop = new AbortController(), o = { signal: stop.signal, passive: true };
    // Uçuş boyunca sayfa yerinde durur; bitince ya da yarıda kesilince kaydırma, varılan yere alınır.
    const land = () => { if (!glide) return; glide = null; scrollTo(0, cur * (root.current!.offsetHeight - innerHeight)); };
    const target = () => { const h = root.current!.offsetHeight - innerHeight; return h > 0 ? Math.min(1, Math.max(0, scrollY / h)) : 0; };
    const draw = (k: number) => {
      if (!stage) return;
      stage.setPose(reduced ? (k < .07 ? poseAt(0) : POSES.match) : poseAt(k)); const top = k <= .16, was = drawn <= .16; drawn = k; if (top && was) return;
      const exact = plyAt(k, base.current), ply = reduced ? Math.round(exact) : exact, i = Math.min(N - 1, Math.floor(ply)), f = ply - i;
      // Hamle, kendi payının ilk %78'inde tamamlanır; kalanında taş yerinde durur.
      const e = Math.min(1, f / .78); stage.setMoment(GAME[i]!, GAME[i + 1]!, e, e > 0 && e < 1);
    };
    const loop = (now: number) => { if (!alive) return; const dt = Math.min(100, now - last); last = now; let w = target();
      if (glide) { const k = Math.min(1, (now - glide.start) / 3800); w = cur = glide.from + (FIRST - glide.from) * k; if (k >= 1) land(); }
      const high = cur < .03 && !glide; if (useStore.getState().top !== high) useStore.setState({ top: high });
      if (cur < 0 || reduced) cur = w; else cur += (w - cur) * (1 - Math.exp(-dt / 120)); if (Math.abs(w - cur) < 2e-4) cur = w; if (cur !== drawn) draw(cur); setAt((o) => (Math.abs(o - cur) > .0015 || cur === w ? cur : o)); raf = requestAnimationFrame(loop); };
    addEventListener("acilisi-izle", () => { if (reduced) scrollTo(0, FIRST * (root.current!.offsetHeight - innerHeight)); else glide = { from: Math.max(0, cur), start: performance.now() }; }, o);
    // Başa dönüş: kaydırılan sahneleri geri sarmadan, bulunduğu yerden doğrudan tepeye uzaklaşır.
    addEventListener("basa-don", () => { glide = null; scrollTo(0, 0); cur = 0; if (stage) { stage.settle(GAME[base.current]!); void stage.fly(poseAt(0), 3200); drawn = 0; } }, o);
    for (const e of ["wheel", "touchstart", "keydown"]) addEventListener(e, land, o);
    const off = whenStage((s) => { stage = s; s.setMarks([]); s.setSide(0); s.settle(GAME[0]!); cur = target(); if (s.warm && !reduced && cur <= .07) { void s.fly(poseAt(cur), 3000); drawn = cur; } s.warm = true; });
    const idle = setInterval(() => { if (!stage || reduced || document.hidden || cur > .01) return; if (base.current >= N) { base.current = 0; stage.settle(GAME[0]!); return; } const i = base.current++; void stage.play(GAME[i]!, GAME[i + 1]!); }, 4600);
    raf = requestAnimationFrame(loop);
    return () => { alive = false; stop.abort(); useStore.setState({ top: true }); cancelAnimationFrame(raf); clearInterval(idle); off(); };
  }, [reduced]);

  const ply = Math.min(N, Math.floor(plyAt(at, base.current) + .25)), move = ply > 0 ? decode(OPENING[ply - 1]!)! : null, piece = move ? GAME[ply - 1]!.board[move.from]! : 0;
  const fade = (from: number, to: number) => Math.max(0, Math.min(1, (at - from) / .03, (to - at) / .03));
  return <main ref={root} className="home">
    <section className="menu" style={{ opacity: Math.max(0, 1 - at / .05), visibility: at > .05 ? "hidden" : undefined }}>
      <h1 className="hero-title"><span>{t("brand.first")}</span> <span>{t("brand.second")}</span></h1>
      <nav aria-label={t("menu.label")}>{open && <button onClick={() => go("match")}>{t("menu.resume")}</button>}<button onClick={() => { useStore.setState((s) => ({ setup: { ...s.setup, mode: s.setup.mode === "online" ? "bot" : s.setup.mode } })); go("setup"); }}>{t("menu.play")}</button><button onClick={() => { useStore.setState((s) => ({ setup: { ...s.setup, mode: "online" } })); go("setup"); }}>{t("menu.online")}</button><button onClick={() => go("rules")}>{t("menu.rules")}</button><button onClick={() => go("profile")}>{t("menu.profile")}</button></nav>
      <Credit />
    </section>
    {SCENES.map((s, i) => <section key={s.id} className={`scene ${i % 2 ? "right" : ""}`} aria-hidden={fade(s.from, s.to) < .5} style={{ opacity: fade(s.from, s.to), translate: reduced ? undefined : `0 ${(1 - fade(s.from, s.to)) * 24}px` }}><h2>{t(`tour.${s.id}.title`)}</h2><p>{t(`tour.${s.id}.text`)}</p></section>)}
    {piece > 0 && at > .08 && at < .94 && <div className="ticker" aria-hidden><b>{ply}<small> / {N}</small></b><span>{names.army(sideOf(piece))}</span><em>{names.piece(typeOf(piece))}</em><code>{OPENING[ply - 1]}</code></div>}
    <section className="finale" style={{ opacity: fade(.93, 1.1), visibility: at < .92 ? "hidden" : undefined }}><h2>{t("tour.end.title")}</h2><p>{t("tour.end.text")}</p><button className="gold" onClick={() => go("setup")}>{t("tour.end.action")}</button><Credit /></section>
  </main>;
}
