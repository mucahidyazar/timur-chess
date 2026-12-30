import type { Side } from "../engine/board.ts";
import type { Outcome } from "../engine/rules.ts";
export const PROTOCOL_LIMIT = 512;
export type ClientMessage =
  | { t: "create"; name: string; ruler: string; side: Side; minutes: number }
  | { t: "join"; code: string; name: string; ruler: string; token?: string }
  | { t: "move"; m: string; ply: number } | { t: "resign" } | { t: "rematch" };
export interface Seat { name: string; ruler: string; online: boolean }
/** Sunucu her değişimde bütün durumu yollar; istemci kopukluktan sonra ek işlem yapmadan eşitlenir. */
export interface RoomState { t: "state"; code: string; side: Side; token: string; moves: string[]; seats: [Seat | null, Seat | null]; clocks: [number, number] | null; result: Outcome | null; rematch: [boolean, boolean] }
export type ServerMessage = RoomState | { t: "error"; code: "not-found" | "full" | "bad" | "illegal" };
