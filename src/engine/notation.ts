import { squareName } from "./board.ts";
import type { Move, MoveKind } from "./rules.ts";
/** Kayıt ve ağ biçimi: "e2-e4", "x" değişim, "@" yerleştirme. */
const SIGN: Record<MoveKind, string> = { move: "-", swap: "x", drop: "@" };
const parseSquare = (s: string) => (s === "l2" ? 110 : s === "z9" ? 111 : (Number(s.slice(1)) - 1) * 11 + "abcdefghijk".indexOf(s[0]!));
export const encode = (m: Move) => squareName(m.from) + SIGN[m.kind] + squareName(m.to);
export function decode(text: string): Move | null {
  const m = /^([a-kz]\d{1,2}|l2)([-x@])([a-kz]\d{1,2}|l2)$/.exec(text);
  if (!m) return null;
  const from = parseSquare(m[1]!), to = parseSquare(m[3]!);
  if (!(from >= 0 && from < 112 && to >= 0 && to < 112)) return null;
  return { from, to, kind: m[2] === "-" ? "move" : m[2] === "x" ? "swap" : "drop" };
}
