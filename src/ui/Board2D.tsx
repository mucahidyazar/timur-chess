import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { at, citadelOf, FILE_OF, isPawn, RANK_OF, sideOf, SQUARES, squareName, typeOf } from "../engine/board.ts";
import { useTranslations } from "next-intl";
import { iconOf, useNames } from "../game/names.ts";
import { marksOf, shown, tap, useStore } from "../game/store.ts";
import { badgeKind, KINDS } from "../three/pieces.ts";
import { getStage } from "./StageHost.tsx";

const ORDER = Array.from({ length: SQUARES }, (_, i) => i).sort((a, b) => RANK_OF[b]! - RANK_OF[a]! || FILE_OF[a]! - FILE_OF[b]!);
/**
 * Düz görünüm. Sahne varsa aynı tahtanın üstüne, tepeden bakan kameranın kareleriyle birebir çakışarak oturur: tahta ve işaretler 3D'den gelir, burada yalnız simgeler ve
 * klavye/ekran okuyucu düğmeleri vardır. WebGL yoksa kendi tahtasını çizer.
 */
export function Board2D({ on }: { on: boolean }) {
  const t = useTranslations(), names = useNames(), s = useStore(), p = shown(s), marks = new Map(marksOf(s).map((m) => [m.square, m.kind])), flip = s.game && s.game.mode !== "local" && s.game.side === 1, box = useRef<HTMLDivElement>(null), lost = document.documentElement.dataset.lost === "true", stage = lost ? null : getStage();
  const [place, setPlace] = useState(() => stage?.flatLayout()), [open, setOpen] = useState(false);
  useEffect(() => { const f = () => setPlace(stage?.flatLayout()); f(); addEventListener("resize", f); return () => removeEventListener("resize", f); }, [stage]);
  useLayoutEffect(() => { box.current!.getBoundingClientRect(); setOpen(on); }, [on]); // ilk çizim kapalı durur ki geçiş oynasın
  const key = (e: KeyboardEvent, sq: number) => {
    const d = ({ ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] } as Record<string, number[]>)[e.key]; if (e.key === "Escape") tap(-1); if (!d) return; e.preventDefault();
    const k = flip ? -1 : 1, n = at(FILE_OF[sq]! + d[0]! * k, RANK_OF[sq]! + d[1]! * k); if (n >= 0) box.current!.querySelector<HTMLElement>(`[data-sq="${n}"]`)?.focus();
  };
  const focus = s.selected >= 0 ? s.selected : ORDER.find((q) => p.board[q] && sideOf(p.board[q]) === p.turn) ?? 0;
  const col = (q: number) => (flip ? 11 - FILE_OF[q]! : FILE_OF[q]! + 1), row = (q: number) => (flip ? RANK_OF[q]! : 9 - RANK_OF[q]!);
  const men = ORDER.filter((q) => p.board[q]).sort((a, b) => p.ids[a]! - p.ids[b]!);
  return <div className="flat" data-on={open} data-solid={!place} style={place ? { "--cell": `${place.cell}px`, "--x": `${place.x}px`, "--y": `${place.y}px` } as CSSProperties : undefined}><div className="flat-frame"><div ref={box} className="flat-grid" role="group" aria-label={t("cell.board")}>
    {ORDER.map((q) => {
      const c = p.board[q], kind = marks.get(q);
      const label = `${squareName(q)}${q >= 110 ? ` ${t("cell.citadel", { x: names.army(q === citadelOf(0) ? 0 : 1) })}` : ""}: ${c ? `${names.army(sideOf(c))} ${names.piece(typeOf(c))}` : t("cell.empty")}${kind === "move" ? t("cell.move") : kind === "threat" ? t("cell.threat") : kind === "selected" ? t("cell.selected") : ""}`;
      return <button key={q} data-sq={q} data-mark={kind} className={`cell ${(FILE_OF[q]! + RANK_OF[q]! + 40) % 2 ? "light" : "dark"} ${q >= 110 ? "citadel" : ""}`} style={{ gridColumn: col(q) + 1, gridRow: row(q) + 1 }} aria-label={label} tabIndex={q === focus ? 0 : -1} onClick={() => tap(q)} onKeyDown={(e) => key(e, q)} />;
    })}
    <div className="men" aria-hidden>{men.map((q) => { const c = p.board[q]!, type = typeOf(c), side = sideOf(c), badge = badgeKind(type), cell = badge ? KINDS.indexOf(badge) : 0;
      return <div key={p.ids[q]} className="man" style={{ "--c": col(q), "--r": row(q) } as CSSProperties}><div style={{ transitionDelay: open && place ? `${520 + (col(q) + row(q)) * 14}ms` : "0ms" }}><img src={iconOf(type, side)} alt="" draggable={false} className={isPawn(type) ? "pawn" : ""} />{badge && <span className={`seal s${side}`}><i style={{ maskPosition: `${(cell % 6) * 20}% ${Math.floor(cell / 6) * 100}%` }} /></span>}</div></div>; })}</div>
    {!place && Array.from({ length: 11 }, (_, f) => <span key={`f${f}`} className="coord" style={{ gridColumn: flip ? 12 - f : f + 2, gridRow: 11 }}>{"ABCDEFGHIJK"[f]}</span>)}
    {!place && Array.from({ length: 10 }, (_, r) => (flip ? r !== 1 : r !== 8) && <span key={`r${r}`} className="coord rank" style={{ gridColumn: 1, gridRow: flip ? r + 1 : 10 - r }}>{r + 1}</span>)}
  </div></div></div>;
}
