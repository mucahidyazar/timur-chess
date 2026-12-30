import { FILE_OF, RANK_OF, SQUARES, T, isPawn, sideOf, typeOf, type Position } from "./board.ts";
import { apply, inCheck, legalMoves, pseudoMoves, royalsOf, type Move } from "./rules.ts";

export const VALUE: Record<number, number> = {
  [T.king]: 420, [T.prince]: 420, [T.adventitious]: 420, [T.general]: 200, [T.vizier]: 180, [T.giraffe]: 420, [T.picket]: 330,
  [T.knight]: 400, [T.rook]: 650, [T.elephant]: 170, [T.camel]: 300, [T.engine]: 170,
  [T.pKing]: 110, [T.pPawn]: 95, [T.pPawnWaiting]: 240, [T.pPawnSecond]: 130, [T.pPawnThird]: 160,
};
const valueOf = (t: number) => VALUE[t] ?? 85;
const MATE = 100000;

export type Level = 1 | 2 | 3 | 4;
export const LEVELS: Record<Level, { ms: number; depth: number; noise: number }> = {
  1: { ms: 150, depth: 1, noise: 130 }, 2: { ms: 450, depth: 2, noise: 40 }, 3: { ms: 1200, depth: 3, noise: 10 }, 4: { ms: 2800, depth: 6, noise: 0 },
};

/** Sıradaki oyuncu gözünden değer. */
export function evaluate(p: Position): number {
  let score = 0;
  for (let i = 0; i < SQUARES; i++) {
    const c = p.board[i];
    if (!c) continue;
    const t = typeOf(c), s = sideOf(c), r = s ? 9 - RANK_OF[i]! : RANK_OF[i]!, centre = 5 - Math.abs(FILE_OF[i]! - 5);
    let v = valueOf(t);
    if (isPawn(t)) v += (r - 2) * 9 + centre * 2 + (r >= 7 ? 45 : 0);
    else if (t === T.king) v += r <= 1 ? 25 : -r * 9;
    else v += centre * 4 + Math.min(r, 6) * 5;
    score += s === p.turn ? v : -v;
  }
  return score;
}

export function search(root: Position, level: Level, random: () => number = Math.random): Move | null {
  const cfg = LEVELS[level], deadline = performance.now() + cfg.ms;
  let nodes = 0, stopped = false;
  const gain = (p: Position, m: Move) => (m.kind === "move" && p.board[m.to] ? valueOf(typeOf(p.board[m.to]!)) * 10 - valueOf(typeOf(p.board[m.from]!)) : 0);

  function quiesce(p: Position, alpha: number, beta: number, depth: number): number {
    const stand = evaluate(p);
    if (stand >= beta || depth === 0) return stand;
    alpha = Math.max(alpha, stand);
    const caps = pseudoMoves(p).filter((m) => m.kind === "move" && p.board[m.to]).sort((a, b) => gain(p, b) - gain(p, a));
    for (const m of caps) {
      const n = apply(p, m);
      if (inCheck(n.board, p.turn)) continue;
      const v = -quiesce(n, -beta, -alpha, depth - 1);
      if (v >= beta) return v;
      alpha = Math.max(alpha, v);
    }
    return alpha;
  }
  function negamax(p: Position, depth: number, alpha: number, beta: number, ply: number): number {
    if ((++nodes & 127) === 0 && performance.now() > deadline) stopped = true;
    if (stopped) return 0;
    if (p.board[110] && sideOf(p.board[110]) === 1) return 0;
    if (p.board[111] && sideOf(p.board[111]) === 0) return 0;
    if (depth === 0) return quiesce(p, alpha, beta, 3);
    const moves = pseudoMoves(p).sort((a, b) => gain(p, b) - gain(p, a));
    let any = false;
    for (const m of moves) {
      const n = apply(p, m);
      if (inCheck(n.board, p.turn)) continue;
      any = true;
      const v = -negamax(n, depth - 1, -beta, -alpha, ply + 1);
      if (stopped) return 0;
      if (v >= beta) return v;
      alpha = Math.max(alpha, v);
    }
    // Değişim hakkı ve pat (o da kayıp) burada aynı sonuca bağlanır.
    if (!any) return p.swapUsed[p.turn] || royalsOf(p.board, p.turn).length !== 1 ? -MATE + ply : -900;
    return alpha;
  }

  const scored = legalMoves(root).map((move) => ({ move, score: gain(root, move), bias: (random() - 0.5) * cfg.noise }));
  if (!scored.length) return null;
  let best = scored.sort((a, b) => b.score - a.score)[0]!.move;
  for (let depth = 1; depth <= cfg.depth && !stopped; depth++) {
    let alpha = -Infinity, leader = best;
    for (const s of scored) {
      // Gürültü pencereyi bozmasın diye alfa, yanlılık payı kadar gevşetilir.
      const v = -negamax(apply(root, s.move), depth - 1, -Infinity, -(alpha - cfg.noise), 1);
      if (stopped) break;
      s.score = v + s.bias;
      if (s.score > alpha) { alpha = s.score; leader = s.move; }
    }
    if (!stopped) { best = leader; scored.sort((a, b) => b.score - a.score); }
    if (Math.abs(alpha) > MATE - 50) break;
  }
  return best;
}
