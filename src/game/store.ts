import { create } from "zustand";
import { other, sideOf, startPosition, type Position, type Side } from "../engine/board.ts";
import type { Level } from "../engine/bot.ts";
import { decode, encode } from "../engine/notation.ts";
import { apply, inCheck, legalMoves, outcome, royalsOf, type Move, type Outcome } from "../engine/rules.ts";
import type { MarkKind } from "../three/effects.ts";
import { report } from "./crash.ts";
import { rulerOf, SECOND, WAITING } from "./names.ts";
import { levelOf, loadProfile, reward, saveProfile, type Badge, type Profile } from "./profile.ts";
import type { Messages } from "next-intl";
import type { ClientMessage, RoomState, ServerMessage } from "./protocol.ts";
import { hasWebGL } from "./webgl.ts";

export type Screen = "home" | "setup" | "match" | "profile" | "rules";
export type Mode = "bot" | "local" | "online";
export interface Game {
  mode: Mode; level: Level; side: Side; history: Position[]; moves: Move[]; result: Outcome | null;
  names: [string, string]; rulers: [string, string];
  clocks: [number, number] | null; since: number;
  room: string | null; online: [boolean, boolean]; waiting: boolean; rematch: [boolean, boolean];
  gain: { xp: number; badges: Badge[]; level: number | null } | null;
}
export interface Setup { mode: Mode; level: Level; side: Side; minutes: number }
/** Kısa bildirim; metni gösterilirken seçili dilde okunur. */
export interface Notice { id: keyof Messages["notice"]; values?: Record<string, string> }
interface State {
  screen: Screen; view: "3d" | "2d"; game: Game | null; selected: number; thinking: boolean; notice: Notice | null; profile: Profile; setup: Setup; connected: boolean; /** Sahne gündüz mü; seçim tarayıcıda saklanır. */ day: boolean; /** Ana sayfa en üstte mi; oyunun adı o zaman büyük durur. */ top: boolean; /** Gün geçişinde kamera otağın çevresinde dönüyor; arayüz çekilir. */ tour: boolean;
  /** Geçmişte bakılan konum; -1 canlı oyun. */
  peek: number;
}
const KEY = "timur-satranci-oda", PAID = "timur-satranci-odul";
const start = loadProfile();
export const useStore = create<State>(() => ({
  screen: "home", view: hasWebGL ? "3d" : "2d", game: null, selected: -1, thinking: false, notice: null, profile: start.profile, setup: { mode: "bot", level: 2, side: 0, minutes: 0 }, connected: false, peek: -1, day: localStorage.getItem("timur-satranci-gun") === "1", top: true, tour: false,
}));
const set = useStore.setState, get = useStore.getState;
export const last = (g: Game) => g.history[g.history.length - 1]!;
export const shown = (s: State): Position => (s.game ? s.peek >= 0 ? s.game.history[s.peek]! : last(s.game) : START);
const START = startPosition();
export const setProfile = (p: Partial<Profile>) => { const profile = { ...get().profile, ...p }; saveProfile(profile); set({ profile }); };
export const go = (screen: Screen) => { if (get().screen === screen) return; set({ screen, selected: -1 }); const h = screen === "home" ? "" : { setup: "#setup", match: "#match", profile: "#profile", rules: "#rules" }[screen]; history.pushState(null, "", h || location.pathname); scrollTo(0, 0); };
addEventListener("popstate", () => { const s = ({ "#setup": "setup", "#match": "match", "#profile": "profile", "#rules": "rules" } as Record<string, Screen>)[location.hash] ?? "home"; set({ screen: s === "match" && !get().game ? "setup" : s, selected: -1 }); });
let noticeTimer = 0;
export const notify = (id: Notice["id"], values?: Notice["values"]) => { clearTimeout(noticeTimer); set({ notice: { id, values } }); noticeTimer = window.setTimeout(() => set({ notice: null }), 4200); };

if (start.broken) setTimeout(() => notify("saveBroken"), 1500); else if (!hasWebGL) setTimeout(() => notify("no3d"), 1500);

// --- yasal hamleler (konuma göre bir kez hesaplanır) --------------------
const cache = new WeakMap<Position, Move[]>();
export const legal = (p: Position) => { let m = cache.get(p); if (!m) cache.set(p, (m = legalMoves(p))); return m; };
/** Bu cihazdaki oyuncu şu an oynayabilir mi? */
export const canMove = (s: State) => { const g = s.game; return !!g && !g.result && !g.waiting && s.peek < 0 && (g.mode === "local" || last(g).turn === g.side) && (g.mode !== "online" || s.connected); };
export function marksOf(s: State): { square: number; kind: MarkKind }[] {
  const g = s.game; if (!g) return [];
  const p = shown(s), i = (s.peek >= 0 ? s.peek : g.moves.length) - 1, out: { square: number; kind: MarkKind }[] = [], used = new Set<number>();
  const add = (square: number, kind: MarkKind) => { if (!used.has(square)) { used.add(square); out.push({ square, kind }); } };
  if (s.selected >= 0) { add(s.selected, "selected"); for (const m of legal(p)) if (m.from === s.selected) add(m.to, m.kind === "move" && p.board[m.to] ? "threat" : "move"); }
  if (inCheck(p.board, p.turn)) add(royalsOf(p.board, p.turn)[0]!, "threat");
  if (g.moves[i]) { add(g.moves[i].from, "last"); add(g.moves[i].to, "last"); }
  return out;
}

// --- oyun akışı ---------------------------------------------------------
export function startGame(o: Setup) {
  const { profile } = get(), me = profile.name; stopNet();
  if (o.mode === "online") { send({ t: "create", name: me, ruler: profile.rulers[o.side], side: o.side, minutes: o.minutes }); return; }
  const foe = o.mode === "bot" ? "Bot" : SECOND, names: [string, string] = o.side ? [foe, me] : [me, foe];
  const rulers: [string, string] = [profile.rulers[0], profile.rulers[1]]; if (o.mode === "bot") rulers[other(o.side)] = rulerOf(undefined, other(o.side)).id;
  set({ game: { mode: o.mode, level: o.level, side: o.side, history: [startPosition()], moves: [], result: null, names, rulers, clocks: o.minutes ? [o.minutes * 60000, o.minutes * 60000] : null, since: 0, room: null, online: [true, true], waiting: false, rematch: [false, false], gain: null }, selected: -1, peek: -1, thinking: false });
  go("match"); think();
}
export function tap(square: number) {
  const s = get(), g = s.game; if (!g || !canMove(s)) return;
  const p = last(g), c = square >= 0 ? p.board[square] : 0;
  if (s.selected >= 0 && square !== s.selected) { const m = legal(p).find((x) => x.from === s.selected && x.to === square); if (m) return play(m); }
  set({ selected: square >= 0 && square !== s.selected && c && sideOf(c) === p.turn ? square : -1 });
}
export const leftOf = (g: Game, side: Side, now = Date.now()) => (g.clocks ? Math.max(0, g.clocks[side] - (g.since && !g.result && last(g).turn === side ? now - g.since : 0)) : 0);
function play(m: Move) {
  const g = get().game!; if (g.mode === "online") { set({ selected: -1 }); send({ t: "move", m: encode(m), ply: g.moves.length }); return; }
  commit(m); think();
}
function commit(m: Move) {
  const g = get().game!, p = last(g), n = apply(p, m), now = Date.now(), clocks: Game["clocks"] = g.clocks && [...g.clocks]; if (clocks) clocks[p.turn] = leftOf(g, p.turn, now);
  set({ game: { ...g, history: [...g.history, n], moves: [...g.moves, m], clocks, since: away(g) ? 0 : now }, selected: -1 }); finish(outcome(n));
}
function finish(result: Outcome | null) {
  const { game: g, profile } = get(); if (!g || !result || g.result) return;
  let gain: Game["gain"] = null;
  // Çevrim içi oyuna yeniden bağlanınca aynı sonuç ikinci kez puan vermesin.
  const mark = `${g.room}:${g.side}:${g.moves.length}:${g.moves.length ? encode(g.moves[g.moves.length - 1]!) : ""}`, paid = g.mode === "online" && localStorage.getItem(PAID) === mark;
  if (g.mode === "online") localStorage.setItem(PAID, mark);
  if (g.mode !== "local" && !paid) {
    let captures = 0; for (let i = 1; i < g.history.length; i++) if (g.history[i - 1]!.turn === g.side && count(g.history[i]!, other(g.side)) < count(g.history[i - 1]!, other(g.side))) captures++;
    const before = levelOf(profile.xp), r = reward(profile, { score: result.winner === null ? .5 : result.winner === g.side ? 1 : 0, level: g.mode === "bot" ? g.level : null, online: g.mode === "online", citadel: result.reason === "citadel", captures, plies: result.reason === "checkmate" || result.reason === "stalemate" ? g.moves.length : Infinity });
    saveProfile(r.profile); const after = levelOf(r.profile.xp); set({ profile: r.profile }); gain = { xp: r.xp, badges: r.badges, level: after > before ? after : null };
  }
  const now = Date.now(); set({ game: { ...g, result, gain, clocks: g.clocks && [leftOf(g, 0, now), leftOf(g, 1, now)] }, selected: -1, thinking: false });
}
export const count = (p: Position, side: Side) => { let n = 0; for (const c of p.board) if (c && sideOf(c) === side) n++; return n; };
export function resign() { const g = get().game; if (!g || g.result) return; if (g.mode === "online") send({ t: "resign" }); else finish({ winner: other(g.mode === "local" ? last(g).turn : g.side), reason: "resign" }); }
export function undo() {
  const g = get().game; if (!g || g.mode === "online" || g.result || !g.moves.length) return;
  const n = g.mode === "bot" ? (last(g).turn === g.side ? 2 : 1) : 1; if (g.moves.length < n) return;
  job++; set({ game: { ...g, history: g.history.slice(0, -n), moves: g.moves.slice(0, -n), since: away(g) ? 0 : Date.now() }, selected: -1, thinking: false, peek: -1 });
}
export function peekTo(i: number) { const g = get().game; if (g) set({ peek: i < 0 || i >= g.history.length - 1 ? -1 : i, selected: -1 }); }
export function rematch() { const g = get().game; if (!g?.result) return; if (g.mode === "online") send({ t: "rematch" }); else startGame({ mode: g.mode, level: g.level, side: g.side, minutes: get().setup.minutes }); }
export function leave() { stopNet(); job++; localStorage.removeItem(KEY); set({ game: null, peek: -1, thinking: false }); go("setup"); }

let worker: Worker | null = null, job = 0;
function think() {
  const g = get().game; if (!g || g.mode !== "bot" || g.result || last(g).turn === g.side) return;
  const id = ++job, began = performance.now(); set({ thinking: true });
  worker ??= new Worker(new URL("./bot.worker.ts", import.meta.url), { type: "module" });
  worker.onerror = (e) => { console.error("bot hatası", e.message); report("bot", e.message); set({ thinking: false }); notify("botFailed"); worker?.terminate(); worker = null; };
  worker.onmessage = (e: MessageEvent<{ id: number; move: Move | null }>) => {
    // Taşın inişi görülsün diye çok hızlı yanıt biraz bekletilir; ilk hamle kameranın tahtaya inmesini bekler.
    setTimeout(() => { if (e.data.id !== job || get().game?.result) return; set({ thinking: false }); if (e.data.move) commit(e.data.move); }, Math.max(0, (get().game?.moves.length ? 900 : 3800) - (performance.now() - began)));
  };
  worker.postMessage({ id, position: last(g), level: g.level });
}
setInterval(() => { const g = get().game; if (g?.clocks && !g.result && g.mode !== "online" && g.since && leftOf(g, last(g).turn) <= 0) { job++; finish({ winner: other(last(g).turn), reason: "time" }); } }, 250);

/** Aynı cihazdaki oyunda sekme gizliyken, pencere arkada kalınca (başka uygulama, arama, uyku) ya da menüdeyken saat durur. Çevrim içi oyunun saati sunucudadır, durmaz. */
const away = (g: Game) => g.mode !== "online" && (document.hidden || !document.hasFocus() || get().screen !== "match");
function holdClock() {
  const g = get().game; if (!g?.clocks || g.result || g.mode === "online" || !g.moves.length) return;
  if (away(g) && g.since) { const clocks: Game["clocks"] = [leftOf(g, 0), leftOf(g, 1)]; set({ game: { ...g, clocks, since: 0 } }); } else if (!away(g) && !g.since) set({ game: { ...g, since: Date.now() } });
}
document.addEventListener("visibilitychange", holdClock); addEventListener("blur", holdClock); addEventListener("focus", holdClock); useStore.subscribe((s, p) => { if (s.screen !== p.screen) holdClock(); });

// --- çevrim içi ---------------------------------------------------------
let ws: WebSocket | null = null, queue: ClientMessage[] = [], wanted = false, tries = 0, retry = 0;
const saved = (): { code: string; token: string } | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { return null; } };
function connect() {
  wanted = true; if (ws) return;
  const s = (ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`));
  s.onopen = () => { tries = 0; set({ connected: true }); const g = get().game, k = saved(); if (g?.room && k) raw({ t: "join", code: k.code, token: k.token, name: get().profile.name, ruler: "" }); for (const m of queue) raw(m); queue = []; };
  s.onmessage = (e) => { const m = JSON.parse(e.data) as ServerMessage; if (m.t === "state") receive(m); else problem(m.code); };
  s.onclose = (e) => {
    if (ws !== s) return; ws = null; set({ connected: false });
    if (e.code === 4000) { wanted = false; notify("otherWindow"); return; }
    if (!wanted) return;
    if (!get().game?.room && tries >= 2) { wanted = false; queue = []; notify("noServer"); return; }
    retry = window.setTimeout(connect, Math.min(8000, 500 * 2 ** tries++));
  };
}
const raw = (m: ClientMessage) => ws!.send(JSON.stringify(m));
function send(m: ClientMessage) { if (ws?.readyState === WebSocket.OPEN) raw(m); else { if (m.t === "create" || m.t === "join") queue = [m]; connect(); } }
function stopNet() { wanted = false; clearTimeout(retry); queue = []; const s = ws; ws = null; s?.close(); set({ connected: false }); }
export function joinRoom(code: string) { stopNet(); const k = saved(), p = get().profile; send({ t: "join", code: code.toUpperCase(), name: p.name, ruler: p.rulers[1], ...(k?.code === code.toUpperCase() ? { token: k.token } : {}) }); }
function problem(code: string) {
  if (code === "not-found") { if (get().game?.room) { stopNet(); set({ game: null }); go("setup"); } notify("noRoom"); localStorage.removeItem(KEY); }
  else if (code === "full") notify("roomFull"); else notify("rejected");
}
function receive(m: RoomState) {
  localStorage.setItem(KEY, JSON.stringify({ code: m.code, token: m.token }));
  const was = get().game, same = was?.room === m.code && was.side === m.side && m.moves.length >= was.moves.length && was.moves.every((x, i) => encode(x) === m.moves[i]);
  const history = same ? [...was!.history] : [startPosition()], moves = same ? [...was!.moves] : [];
  for (const t of m.moves.slice(moves.length)) { const x = decode(t)!; history.push(apply(history[history.length - 1]!, x)); moves.push(x); }
  const seat = (s: Side) => m.seats[s];
  set({ game: { mode: "online", level: 2, side: m.side, history, moves, result: same ? was!.result : null, gain: same ? was!.gain : null, names: [seat(0)?.name ?? WAITING, seat(1)?.name ?? WAITING], rulers: [rulerOf(seat(0)?.ruler, 0).id, rulerOf(seat(1)?.ruler, 1).id], clocks: m.clocks, since: m.moves.length ? Date.now() : 0, room: m.code, online: [!!seat(0)?.online, !!seat(1)?.online], waiting: !seat(0) || !seat(1), rematch: m.rematch }, thinking: false, ...(same && moves.length === was!.moves.length ? {} : { selected: -1, peek: -1 }) });
  if (get().screen !== "match") go("match"); if (m.result) finish(m.result);
}
const invite = new URLSearchParams(location.search).get("room"); if (invite && /^[A-Z0-9]{6}$/i.test(invite)) { history.replaceState(null, "", location.pathname); setTimeout(() => joinRoom(invite)); }
else if (location.hash === "#match" && saved()) setTimeout(() => joinRoom(saved()!.code));
else if (location.hash) dispatchEvent(new PopStateEvent("popstate"));
if (process.env.NODE_ENV !== "production") Object.assign(window, { oyun: { get, tap, startGame, legal, shown, set } });
