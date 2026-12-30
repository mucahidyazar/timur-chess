import { describe, expect, it } from "vitest";
import { SQUARES, T, make, startPosition, type Position } from "../src/engine/board.ts";
import { search } from "../src/engine/bot.ts";
import { apply, findLegal, legalMoves, outcome } from "../src/engine/rules.ts";
import { decode, encode } from "../src/engine/notation.ts";

const empty = (): Position => ({ board: new Uint8Array(SQUARES), ids: new Uint8Array(SQUARES), turn: 0, swapUsed: [true, true], quiet: 0 });
const put = (p: Position, s: string, t: number, side: 0 | 1) => { p.board[decode(`${s}-${s}`)!.from] = make(t as never, side); };

describe("bot", () => {
  it("tek hamlelik matı bulur", () => {
    const p = empty();
    put(p, "a10", T.king, 1); put(p, "k1", T.king, 0); put(p, "b1", T.rook, 0); put(p, "h2", T.rook, 0);
    const m = search(p, 3, () => 0.5)!;
    expect(outcome(apply(p, m))?.winner).toBe(0);
  });
  it("korumasız kaleyi alır", () => {
    const p = empty();
    put(p, "f10", T.king, 1); put(p, "f1", T.king, 0); put(p, "c3", T.knight, 0); put(p, "d5", T.rook, 1); put(p, "k9", T.pRook, 1);
    expect(encode(search(p, 2, () => 0.5)!)).toBe("c3-d5");
  });
  it("her seviyede yasal ve süresinde oynar", () => {
    const p = startPosition();
    for (const level of [1, 2, 3, 4] as const) {
      const t = performance.now(), m = search(p, level)!;
      expect(findLegal(p, m)).toBeTruthy();
      expect(performance.now() - t).toBeLessThan(4500);
    }
    expect(legalMoves(p).length).toBeGreaterThan(20);
  }, 12000);
});
