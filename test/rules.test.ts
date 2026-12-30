import { describe, expect, it } from "vitest";
import { BLACK_CITADEL, SQUARES, T, WHITE_CITADEL, make, sideOf, sq, startPosition, typeOf, type PieceType, type Position, type Side } from "../src/engine/board.ts";
import { apply, attacked, findLegal, inCheck, legalMoves, outcome, royalsOf } from "../src/engine/rules.ts";
import { decode, encode } from "../src/engine/notation.ts";

const parse = (s: string) => decode(`${s}-${s}`)!.from;
function setup(pieces: Record<string, [PieceType, Side]>, turn: Side = 0): Position {
  const p: Position = { board: new Uint8Array(SQUARES), ids: new Uint8Array(SQUARES), turn, swapUsed: [true, true], quiet: 0 };
  Object.entries(pieces).forEach(([s, [t, side]], i) => { p.board[parse(s)] = make(t, side); p.ids[parse(s)] = i + 1; });
  return p;
}
const dests = (p: Position, from: string) => legalMoves(p).filter((m) => m.from === parse(from)).map((m) => encode(m).split(/[-x@]/)[1]).sort();
const kings = { f1: [T.king, 0], f10: [T.king, 1] } as Record<string, [PieceType, Side]>;

describe("diziliş", () => {
  const p = startPosition();
  it("112 kare ve taraf başına 28 taş", () => {
    expect(p.board.length).toBe(112);
    for (const s of [0, 1]) expect(Array.from(p.board).filter((c) => c && sideOf(c) === s)).toHaveLength(28);
  });
  it("arka satır ve ana satır", () => {
    expect(typeOf(p.board[sq(0, 0)]!)).toBe(T.elephant);
    expect(p.board[sq(1, 0)]).toBe(0);
    expect(typeOf(p.board[sq(5, 1)]!)).toBe(T.king);
    expect(typeOf(p.board[sq(5, 8)]!)).toBe(T.king);
    expect(new Set(Array.from({ length: 11 }, (_, f) => typeOf(p.board[sq(f, 2)]!))).size).toBe(11);
  });
  it("hisarlar boş başlar", () => expect(p.board[WHITE_CITADEL]! + p.board[BLACK_CITADEL]!).toBe(0));
});

describe("taş hareketleri", () => {
  const on = (t: PieceType, extra: Record<string, [PieceType, Side]> = {}) => dests(setup({ ...kings, e5: [t, 0], ...extra }), "e5");
  it("vezir dik, general çapraz bir kare", () => {
    expect(on(T.vizier)).toEqual(["d5", "e4", "e6", "f5"]);
    expect(on(T.general)).toEqual(["d4", "d6", "f4", "f6"]);
  });
  it("fil ve savaş makinesi iki kare sıçrar, engel tanımaz", () => {
    expect(on(T.elephant, { d4: [T.rook, 1], f6: [T.pRook, 0] })).toEqual(["c3", "c7", "g3", "g7"]);
    expect(on(T.engine, { e6: [T.pRook, 0] })).toEqual(["c5", "e3", "e7", "g5"]);
  });
  it("deve üçe bir sıçrar", () => expect(on(T.camel)).toEqual(["b4", "b6", "d2", "d8", "f2", "f8", "h4", "h6"]));
  it("gözcü bitişik çapraza gidemez, engeli aşamaz", () => {
    expect(on(T.picket)).toEqual(["a1", "a9", "b2", "b8", "c3", "c7", "g3", "g7", "h2", "h8", "i1", "i9", "j10"]);
    expect(on(T.picket, { d4: [T.pRook, 0] })).not.toContain("c3");
  });
  it("zürafa bir çapraz, sonra en az üç düz gider", () => {
    expect(on(T.giraffe)).toEqual(["a4", "a6", "d1", "d10", "d9", "f10", "f9", "i4", "i6", "j4", "j6", "k4", "k6"]);
    expect(on(T.giraffe, { d6: [T.pRook, 0] })).not.toContain("a6");
    expect(on(T.giraffe, { h6: [T.pRook, 1] })).not.toContain("i6");
  });
  it("piyon düz gider, çapraz alır, iki kare açılmaz", () => expect(on(T.pRook, { d6: [T.rook, 1], e7: [T.rook, 1] })).toEqual(["d6", "e6"]));
  it("hamle üretimi ile tehdit denetimi aynı sonucu verir", () => {
    let p = startPosition(), seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let ply = 0; ply < 160 && !outcome(p); ply++) {
      const moves = legalMoves(p);
      for (const m of moves) if (m.kind === "move" && p.board[m.to]) expect(attacked(p.board, m.to, p.turn)).toBe(true);
      p = apply(p, moves[Math.floor(rnd() * moves.length)]!);
    }
  });
});

describe("terfi", () => {
  it("her piyon kendi taşına döner", () => {
    const p = setup({ ...kings, a9: [T.pCamel, 0] });
    expect(typeOf(apply(p, decode("a9-a10")!).board[parse("a10")]!)).toBe(T.camel);
  });
  it("şah piyonu prens olur ve şah çekme zorunluluğu kalkar", () => {
    const p = apply(setup({ ...kings, a9: [T.pKing, 0] }), decode("a9-a10")!);
    expect(typeOf(p.board[parse("a10")]!)).toBe(T.prince);
    p.board[parse("f5")] = make(T.rook, 1);
    expect(royalsOf(p.board, 0)).toHaveLength(2);
    expect(inCheck(p.board, 0)).toBe(false);
  });
  it("piyonların piyonu üç seferde sonradan şah olur", () => {
    let p = setup({ ...kings, a9: [T.pPawn, 0], c6: [T.rook, 1], e6: [T.knight, 1] });
    p = apply(p, decode("a9-a10")!);
    expect(typeOf(p.board[parse("a10")]!)).toBe(T.pPawnWaiting);
    expect(attacked(p.board, parse("a10"), 1)).toBe(false);
    p.turn = 0;
    expect(dests(p, "a10")).toEqual(["d5"]); // iki taşı birden vuran tek kare
    p = apply(p, findLegal(p, decode("a10@d5")!)!);
    expect(typeOf(p.board[parse("d5")]!)).toBe(T.pPawnSecond);
    p = setup({ ...kings, d9: [T.pPawnSecond, 0] });
    p = apply(p, decode("d9-d10")!);
    expect(typeOf(p.board[parse("f3")]!)).toBe(T.pPawnThird);
    expect(p.board[parse("d10")]).toBe(0);
    p = apply(setup({ ...kings, d9: [T.pPawnThird, 0] }), decode("d9-d10")!);
    expect(typeOf(p.board[parse("d10")]!)).toBe(T.adventitious);
  });
});

describe("hisar, değişim ve bitiş", () => {
  it("şah rakip hisara girince berabere", () => {
    const p = setup({ a9: [T.king, 0], f1: [T.king, 1] });
    const m = findLegal(p, decode("a9-z9")!);
    expect(m).toBeTruthy();
    expect(outcome(apply(p, m!))).toEqual({ winner: null, reason: "citadel" });
  });
  it("başka taş hisara giremez, şah kendi hisarına giremez, sonradan şah girebilir", () => {
    expect(dests(setup({ ...kings, k2: [T.rook, 0] }), "k2")).not.toContain("l2");
    expect(dests(setup({ k2: [T.king, 0], a10: [T.king, 1] }), "k2")).not.toContain("l2");
    expect(dests(setup({ ...kings, k2: [T.adventitious, 0] }), "k2")).toContain("l2");
  });
  it("değişim yalnız şahta ve bir kez", () => {
    const p = setup({ f1: [T.king, 0], a1: [T.elephant, 0], f10: [T.king, 1], f8: [T.rook, 1] });
    p.swapUsed = [false, false];
    const m = findLegal(p, decode("f1xa1")!);
    expect(m).toBeTruthy();
    const n = apply(p, m!);
    expect(typeOf(n.board[parse("a1")]!)).toBe(T.king);
    expect(n.swapUsed[0]).toBe(true);
    p.board[parse("f8")] = 0;
    expect(findLegal(p, decode("f1xa1")!)).toBeUndefined();
  });
  it("mat ve pat aynı tarafa kaybettirir", () => {
    const mate = setup({ a1: [T.king, 0], a8: [T.rook, 1], b8: [T.rook, 1], k10: [T.king, 1] });
    expect(outcome(mate)).toEqual({ winner: 1, reason: "checkmate" });
    const stale = setup({ a1: [T.king, 0], b8: [T.rook, 1], k2: [T.rook, 1], k10: [T.king, 1] });
    expect(outcome(stale)).toEqual({ winner: 1, reason: "stalemate" });
  });
  it("rastgele oyunlarda taş sayısı artmaz, hükümdar hiç bitmez", () => {
    let seed = 99;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let g = 0; g < 6; g++) {
      let p = startPosition(), count = 56;
      for (let ply = 0; ply < 200 && !outcome(p); ply++) {
        const ms = legalMoves(p), m = ms[Math.floor(rnd() * ms.length)]!;
        expect(decode(encode(m))).toEqual(m);
        p = apply(p, m);
        const n = p.board.filter(Boolean).length;
        expect(n).toBeLessThanOrEqual(count); count = n;
        expect(royalsOf(p.board, 0).length).toBeGreaterThan(0);
        expect(royalsOf(p.board, 1).length).toBeGreaterThan(0);
        expect(new Set(p.ids.filter(Boolean)).size).toBe(n);
      }
    }
  });
});
