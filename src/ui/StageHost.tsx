import { useEffect, useRef, useState } from "react";
import { startPosition, type Position } from "../engine/board.ts";
import { useFormatter, useTranslations } from "next-intl";
import { canMove, legal, marksOf, notify, shown, tap, useStore } from "../game/store.ts";
import { hasWebGL } from "../game/webgl.ts";
import { landed, lifted } from "./Sound.tsx";
import { report } from "../game/crash.ts";
import { isCalm, useSettings } from "../game/settings.ts";
import { POSES, Stage } from "../three/stage.ts";

/** Tek sahne bütün ekranların arkasında yaşar; böylece kamera kurulumdan maça kesintisiz uçar. */
let stage: Stage | null = null;
const START = startPosition();
export const getStage = () => stage;
const waiting = new Set<(s: Stage) => void>();
export function whenStage(f: (s: Stage) => void): () => void { if (stage) { f(stage); return () => {}; } waiting.add(f); return () => void waiting.delete(f); }

export function StageHost() {
  const t = useTranslations(), f = useFormatter(), box = useRef<HTMLDivElement>(null), [load, setLoad] = useState(0), [ready, setReady] = useState(false), [failed, setFailed] = useState(false), [lost, setLost] = useState(false), tour = useStore((s) => s.tour);
  useEffect(() => {
    if (!hasWebGL) { document.documentElement.dataset.ready = "1"; return; }
    let dead = false, s: Stage;
    const canvas = document.createElement("canvas"); canvas.setAttribute("role", "img"); box.current!.append(canvas);
    try { s = new Stage(canvas); } catch (e) { console.error("sahne kurulamadı", e); report("scene", e); setFailed(true); useStore.setState({ view: "2d" }); notify("no3d"); return; }
    s.reduced = isCalm(); const offCalm = useSettings.subscribe(() => { s.reduced = isCalm(); });
    // Bağlam geri gelene kadar düz tahta sahnenin yerine geçer; oyun kaybolmaz.
    let was: "3d" | "2d" = "3d"; s.onLost = (lost) => { if (dead) return; document.documentElement.dataset.lost = String(lost); if (lost) { was = useStore.getState().view; report("context", "webgl context lost"); useStore.setState({ view: "2d" }); notify("lost3d"); } else useStore.setState({ view: was }); setLost(lost); };
    void s.setDay(useStore.getState().day, true);
    s.load((k) => !dead && setLoad(k)).then(() => {
      if (dead) return;
      s.onPick = (q) => useStore.getState().screen === "match" && tap(q); s.onLand = (a, b, x) => useStore.getState().screen === "match" ? landed(a, b, x) : landed(a, b, x * .3); s.setPosition(shown(useStore.getState())); s.onTour = (on) => { if (on) document.documentElement.dataset.tour = "1"; else delete document.documentElement.dataset.tour; useStore.setState({ tour: on }); }; stage = s; if (process.env.NODE_ENV !== "production") Object.assign(window, { stage: s });
      for (const f of waiting) f(s); waiting.clear(); setReady(true); document.documentElement.dataset.ready = "1";
    }).catch((e) => { if (dead) return; console.error("sahne yüklenemedi", e); report("scene", e); setFailed(true); notify("no3d"); useStore.setState({ view: "2d" }); document.documentElement.dataset.ready = "1"; });
    return () => { dead = true; stage = null; offCalm(); s.dispose(); canvas.remove(); };
  }, []);

  // Oyun durumunu sahneye yansıt: bir hamle ilerlediyse oynat, yoksa konumu kur.
  useEffect(() => {
    if (!ready || !stage) return;
    const s = stage; let now: Position | null = null, side = -1;
    const sync = () => {
      const st = useStore.getState(), g = st.game, match = st.screen === "match" && g, p = match ? shown(st) : null, facing = match && g.mode !== "local" ? g.side : 0;
      s.controls = !!match && st.view === "3d"; s.prefer = new Set(); s.mine = new Set(); s.held = -1;
      if (!p) { if (now) { now = null; s.setMarks([]); } if (side === 1) { side = 0; s.setSide(0); } if (st.screen !== "home") s.settle(START); return; }
      if (facing !== side) { side = facing; s.setSide(facing); now = p; s.settle(p); }
      if (!now) { now = p; s.settle(p); }
      if (canMove(st)) { s.mine = new Set(legal(p).map((m) => m.from)); s.held = st.selected; }
      const marks = marksOf(st); s.prefer = new Set(marks.filter((m) => m.kind === "move" || (m.kind === "threat" && st.selected >= 0)).map((m) => m.square));
      if (p !== now) {
        const i = g!.history.indexOf(p), step = i > 0 && g!.history[i - 1] === now; const from = now; now = p;
        if (step && from) { s.setMarks([]); if (g!.mode !== "local" && from.turn !== g!.side) lifted(); void s.play(from, p).then(() => { if (now === p) s.setMarks(marksOf(useStore.getState())); }); return; }
        s.setPosition(p);
      }
      s.setMarks(marks);
    };
    sync(); return useStore.subscribe(sync);
  }, [ready]);

  const screen = useStore((s) => s.screen), view = useStore((s) => s.view);
  useEffect(() => {
    if (!ready || !stage) return;
    if (lost) return; const s = stage, fit = () => {
      const wide = innerWidth > 900, set = screen === "setup" || screen === "profile" || screen === "rules";
      if (screen === "home") s.setInset(0, 0); else if (wide) s.setInset(set ? 520 : 348, 0); else s.setInset(0, set ? innerHeight * .62 : 0);
      if (s.isFlat) s.setFlat(true);
    };
    fit(); addEventListener("resize", fit);
    if (screen === "match" && view === "2d") s.setFlat(true); else { const was = s.isFlat; s.setFlat(false); if (screen === "match") void s.fly(POSES.match, was ? 1300 : 3200); else if (screen !== "home") void s.fly(POSES.setup, 3000); }
    return () => removeEventListener("resize", fit);
  }, [ready, screen, view, lost]);

  const day = useStore((s) => s.day);
  useEffect(() => { box.current?.querySelector("canvas")?.setAttribute("aria-label", t("stage.board")); }, [t]);
  useEffect(() => { if (ready) void stage?.setDay(day); }, [ready, day]);
  useEffect(() => { if (!tour) return; const skip = (e: Event) => { if (!(e.target as HTMLElement).closest?.(".bar")) stage?.skip(); }, stop = new AbortController(), o = { signal: stop.signal, passive: true }; for (const e of ["pointerdown", "wheel", "keydown"]) addEventListener(e, skip, o); return () => stop.abort(); }, [tour]);

  return <div ref={box} className="stage" data-ready={ready}>
    {tour && <p className="skip">{t("stage.skip")}</p>}
    {!ready && hasWebGL && !failed && <div className="loader" role="progressbar" aria-label={t("stage.loading")} aria-valuenow={Math.round(load * 100)} aria-valuemin={0} aria-valuemax={100}><span>{t("stage.placing")} {f.number(load, { style: "percent", maximumFractionDigits: 0 })}</span><i><b style={{ transform: `scaleX(${load})` }} /></i></div>}
  </div>;
}
