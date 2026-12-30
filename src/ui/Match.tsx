import { useEffect, useRef, useState } from "react";
import { other, sideOf, typeOf, type Side } from "../engine/board.ts";
import { encode } from "../engine/notation.ts";
import { inCheck } from "../engine/rules.ts";
import { useLocale, useTranslations } from "next-intl";
import { getPathname } from "../i18n/navigation.ts";
import { iconOf, portrait, rulerOf, useNames } from "../game/names.ts";
import { last, leave, leftOf, notify, peekTo, rematch, resign, shown, undo, useStore, type Game } from "../game/store.ts";
import { hasWebGL } from "../game/webgl.ts";
import { setSettings, useSettings } from "../game/settings.ts";
import { Board2D } from "./Board2D.tsx";
import { getStage } from "./StageHost.tsx";

function Clock({ g, side }: { g: Game; side: Side }) {
  const [, tick] = useState(0); useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 250); return () => clearInterval(t); }, []);
  const s = Math.ceil(leftOf(g, side) / 1000); return <time data-low={s < 60}>{Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}</time>;
}
function Plate({ g, side }: { g: Game; side: Side }) {
  const t = useTranslations(), names = useNames(), r = rulerOf(g.rulers[side], side), turn = last(g).turn === side && !g.result && !g.waiting, thinking = useStore((s) => s.thinking) && g.side !== side, p = last(g), first = g.history[0]!;
  const alive = new Set(p.ids), lost: number[] = []; first.ids.forEach((id, sq) => { if (id && !alive.has(id) && sideOf(first.board[sq]!) !== side) lost.push(typeOf(first.board[sq]!)); }); lost.sort((a, b) => a - b);
  return <section className="plate" data-turn={turn} data-side={side}><img className="face" src={portrait(r)} alt={t(`ruler.${r.id}`)} /><div><b>{names.player(g, side)}</b><small>{!g.online[side] && !g.waiting ? t("match.disconnected") : thinking && turn ? t("match.thinking") : t(`ruler.${r.id}`)}</small></div>{g.clocks && <Clock g={g} side={side} />}
    {lost.length > 0 && <ul aria-label={t("match.captured", { n: lost.length })}>{lost.map((p, i) => <li key={i}><img src={iconOf(p, other(side))} alt={names.piece(p)} title={names.piece(p)} /></li>)}</ul>}</section>;
}
function Moves({ g }: { g: Game }) {
  const t = useTranslations(), names = useNames(), peek = useStore((s) => s.peek), box = useRef<HTMLOListElement>(null), at = peek < 0 ? g.moves.length : peek;
  useEffect(() => { const el = box.current; if (el) { const c = el.querySelector<HTMLElement>("[aria-current]"); if (c) el.scrollTop = c.offsetTop - el.clientHeight / 2; } }, [at]);
  // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- kaydırılan liste klavyeyle de gezilebilmeli
  return <div className="moves"><ol ref={box} tabIndex={0} aria-label={t("match.moves")}>{g.moves.map((m, i) => { const c = g.history[i]!.board[m.from]!; return <li key={i}><button aria-current={at === i + 1 || undefined} onClick={() => peekTo(i + 1)}><small>{i + 1}</small><img src={iconOf(typeOf(c), sideOf(c))} alt={names.piece(typeOf(c))} />{encode(m)}</button></li>; })}</ol>
    {g.moves.length > 0 && <div className="row"><button aria-label={t("match.previous")} onClick={() => peekTo(Math.max(0, at - 1))}>‹</button><button aria-label={t("match.next")} onClick={() => peekTo(at + 1)}>›</button>{peek >= 0 && <button onClick={() => peekTo(-1)}>{t("menu.resume")}</button>}</div>}</div>;
}
/** İlk maçta tek satırlık ipuçları: taş seç, oyna, kamerayı çevir, amacı öğren. Dördüncü hamleden sonra bir daha çıkmaz. */
function Coach({ g }: { g: Game }) {
  const t = useTranslations(), taught = useSettings((s) => s.taught), held = useStore((s) => s.selected >= 0), flat = useStore((s) => s.view === "2d"), mine = g.moves.filter((_, i) => g.mode === "local" || i % 2 === g.side).length;
  useEffect(() => { if (!taught && mine >= 4) setSettings({ taught: true }); }, [taught, mine]);
  if (taught || g.waiting || g.result) return null;
  return <p className="coach">{t(`coach.${held ? "move" : mine < 1 ? "pick" : mine < 2 && !flat ? "look" : "goal"}`)}</p>;
}
function Result({ g }: { g: Game }) {
  const t = useTranslations(), names = useNames(), box = useRef<HTMLDialogElement>(null), r = g.result!, draw = r.winner === null, won = g.mode !== "local" && r.winner === g.side; useEffect(() => { const d = box.current!, wait = setTimeout(() => d.open || d.showModal(), 900); return () => clearTimeout(wait); }, []);
  const face = rulerOf(g.rulers[r.winner ?? g.side], r.winner ?? g.side);
  return <dialog ref={box} className="result" aria-labelledby="sonuc"><img src={portrait(face)} alt="" /><h2 id="sonuc">{draw ? t("common.draw") : g.mode === "local" ? t("match.armyWon", { x: names.army(r.winner!) }) : won ? t("match.won") : t("match.lost")}</h2><p>{t("match.summary", { x: t(`reason.${r.reason}`), n: g.moves.length })}</p>
    {g.gain && <p className="gain"><b>+{g.gain.xp}</b> {t("match.experience")}{g.gain.level && t("match.levelUp", { n: g.gain.level })}</p>}{g.gain?.badges.map((b) => <p key={b} className="gain">{t("match.newBadge")}: <b>{t(`badge.${b}.name`)}</b></p>)}
    <div className="row"><button className="gold" onClick={() => { rematch(); if (g.mode !== "online") box.current?.close(); }}>{g.rematch[g.side] ? t("common.waiting") : g.rematch[other(g.side)] ? t("match.acceptRematch") : t("match.again")}</button><button className="ghost" onClick={() => box.current?.close()}>{t("match.viewBoard")}</button><button className="ghost" onClick={leave}>{t("common.leave")}</button></div></dialog>;
}
export function Match() {
  const t = useTranslations(), names = useNames(), locale = useLocale(), s = useStore(), g = s.game, [ask, setAsk] = useState(false), flat = s.view === "2d", [mounted, setMounted] = useState(flat);
  useEffect(() => { if (flat) { setMounted(true); return; } const wait = setTimeout(() => setMounted(false), 420); return () => clearTimeout(wait); }, [flat]);
  useEffect(() => { const f = (e: KeyboardEvent) => { if ((e.target as HTMLElement).closest("input,[role=group]")) return; const n = useStore.getState(), at = n.peek < 0 ? n.game?.moves.length ?? 0 : n.peek; if (e.key === "ArrowLeft") peekTo(Math.max(0, at - 1)); if (e.key === "ArrowRight") peekTo(at + 1); if (e.key === "Escape") useStore.setState({ selected: -1 }); }; addEventListener("keydown", f); return () => removeEventListener("keydown", f); }, []);
  if (!g) return null;
  const p = shown(s), bottom: Side = g.mode === "local" ? 0 : g.side, c = s.selected >= 0 ? p.board[s.selected] : 0, link = g.room ? `${location.origin}${getPathname({ href: { pathname: "/", query: { room: g.room } }, locale })}` : "";
  const share = async () => { try { await navigator.clipboard.writeText(link); notify("linkCopied"); } catch { notify("link", { x: link }); } };
  return <main className="match" data-view={s.view}>
    {(flat || mounted) && <Board2D on={flat} />}
    <aside className="side">
      <Plate g={g} side={other(bottom)} />
      <div className="mid">{c ? <div className="card"><img src={iconOf(typeOf(c), sideOf(c))} alt="" /><div><b>{names.piece(typeOf(c))}</b><p>{names.how(typeOf(c))}</p></div></div>
        : <p className="status" role="status">{g.result ? t("match.over") : g.waiting ? t("match.waitingOpponent") : [s.peek >= 0 && t("match.pastMove"), p.turn ? t("match.ottomanTurn") : t("match.timuridTurn"), inCheck(p.board, p.turn) && t("match.check")].filter(Boolean).join(" ")}{g.mode === "online" && !s.connected && ` ${t("match.reconnecting")}`}</p>}
        <Coach g={g} /><Moves g={g} /></div>
      <Plate g={g} side={bottom} />
      <div className="tools">{hasWebGL && <button aria-pressed={s.view === "2d"} onClick={() => useStore.setState({ view: s.view === "3d" ? "2d" : "3d" })}>{s.view === "3d" ? t("match.view2d") : t("match.view3d")}</button>}{s.view === "3d" && <button onClick={() => getStage()?.resetView()}>{t("match.centre")}</button>}{g.mode !== "online" && <button disabled={!g.moves.length || !!g.result} onClick={undo}>{t("match.undo")}</button>}
        {g.result ? <button onClick={leave}>{t("common.leave")}</button> : g.waiting ? <button onClick={leave}>{t("match.cancel")}</button> : ask ? <><button className="danger" onClick={() => { setAsk(false); resign(); }}>{t("match.confirmResign")}</button><button onClick={() => setAsk(false)}>{t("match.keepPlaying")}</button></> : <button onClick={() => setAsk(true)}>{t("match.resign")}</button>}</div>
    </aside>
    {g.waiting && <div className="invite"><h2>{t("match.inviteTitle")}</h2><p>{t("match.inviteText")}</p><output>{g.room}</output><button className="gold" onClick={share}>{t("match.copyLink")}</button></div>}
    {g.result && <Result key={g.moves.length} g={g} />}
  </main>;
}
