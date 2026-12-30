import { randomInt, randomUUID } from "node:crypto";
import { other, startPosition, type Position, type Side } from "../src/engine/board.ts";
import { decode } from "../src/engine/notation.ts";
import { apply, findLegal, outcome, type Outcome } from "../src/engine/rules.ts";
import type { RoomState } from "../src/game/protocol.ts";

export interface Player { name: string; ruler: string; token: string; online: boolean; left: number }
const LETTERS = "ABCDEFGHJKLMNPRSTUVYZ23456789";
export const newCode = () => Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join("");
/** Kopan oyuncunun dönmesi için tanınan süre. */
export const GRACE = 120_000;

/** Tek oda; kurallar, sıra ve saat yalnız burada karara bağlanır. */
export class Room {
  readonly code: string; readonly minutes: number;
  players: [Player | null, Player | null] = [null, null];
  position: Position = startPosition(); moves: string[] = []; result: Outcome | null = null; rematch: [boolean, boolean] = [false, false];
  private clocks: [number, number]; private since = 0; touched: number;
  constructor(code: string, minutes: number, now: number) { this.code = code; this.minutes = minutes; this.touched = now; this.clocks = [minutes * 60000, minutes * 60000]; }

  seat(side: Side, name: string, ruler: string, now: number): Player {
    const p: Player = { name, ruler, token: randomUUID(), online: true, left: 0 }; this.players[side] = p; this.touched = now;
    if (this.players[0] && this.players[1]) this.since = now;
    return p;
  }
  get ready() { return !!(this.players[0] && this.players[1]); }
  freeSide(): Side | null { return !this.players[0] ? 0 : !this.players[1] ? 1 : null; }
  sideOfToken(token: string | undefined): Side | null { return !token ? null : this.players[0]?.token === token ? 0 : this.players[1]?.token === token ? 1 : null; }
  /** Kalan süre; ilk hamleye kadar saat işlemez. */
  left(side: Side, now: number) { return this.clocks[side] - (this.ready && !this.result && this.moves.length > 0 && this.position.turn === side ? now - this.since : 0); }

  move(side: Side, text: string, ply: number, now: number): boolean {
    this.tick(now);
    if (!this.ready || this.result || this.position.turn !== side || ply !== this.moves.length) return false;
    const m = decode(text), legal = m && findLegal(this.position, m); if (!legal) return false;
    if (this.minutes) this.clocks[side] = this.left(side, now);
    this.position = apply(this.position, legal); this.moves.push(text); this.since = this.touched = now; this.result = outcome(this.position);
    return true;
  }
  resign(side: Side, now: number) { if (this.ready && !this.result) { this.result = { winner: other(side), reason: "resign" }; this.touched = now; } }
  setOnline(side: Side, online: boolean, now: number) { const p = this.players[side]; if (p) { p.online = online; p.left = now; this.touched = now; } }
  /** Süre veya terk ile biten oyunu saptar; değişirse true. */
  tick(now: number): boolean {
    if (this.result || !this.ready) return false;
    if (this.minutes) for (const s of [0, 1] as const) if (this.left(s, now) <= 0) { this.clocks[s] = 0; this.result = { winner: other(s), reason: "time" }; return true; }
    for (const s of [0, 1] as const) { const p = this.players[s]!, q = this.players[other(s)]!; if (!p.online && q.online && now - p.left > GRACE) { this.result = { winner: other(s), reason: "abandon" }; return true; } }
    return false;
  }
  /** İki taraf da isteyince renkler değişerek yeniden başlar. */
  askRematch(side: Side, now: number): boolean {
    if (!this.result) return false;
    this.rematch[side] = true; this.touched = now;
    if (!this.rematch[0] || !this.rematch[1]) return false;
    this.players = [this.players[1], this.players[0]]; this.position = startPosition(); this.moves = []; this.result = null; this.rematch = [false, false]; this.clocks = [this.minutes * 60000, this.minutes * 60000]; this.since = now;
    return true;
  }
  state(side: Side, now: number): RoomState {
    const seat = (p: Player | null) => p && { name: p.name, ruler: p.ruler, online: p.online };
    return { t: "state", code: this.code, side, token: this.players[side]!.token, moves: this.moves, seats: [seat(this.players[0]), seat(this.players[1])], clocks: this.minutes ? [Math.max(0, this.left(0, now)), Math.max(0, this.left(1, now))] : null, result: this.result, rematch: this.rematch };
  }
}
