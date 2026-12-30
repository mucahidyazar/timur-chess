import { BLACK, FILES, FILE_OF, RANK_OF, PROMOTES, RANKS, SQUARES, T, at, citadelOf, clone, isPawn, isRoyal, make, onBoard, other, sideOf, sq, typeOf, type Position, type Side } from "./board.ts";

/** move: olağan hamle. swap: şah değişimi. drop: bekleyen piyonların piyonunun yerleştirilmesi. */
export type MoveKind = "move" | "swap" | "drop";
export interface Move { from: number; to: number; kind: MoveKind }
export type Outcome = { winner: Side | null; reason: "checkmate" | "stalemate" | "citadel" | "quiet" | "resign" | "time" | "abandon" };

/** Uzun süre alış ve piyon hamlesi olmazsa berabere. Tarihî kaynakta yok; oyunun bitmesi için konmuş ev kuralı. */
export const QUIET_LIMIT = 140;

const ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
const LEAPS: Record<number, readonly (readonly [number, number])[]> = {
  [T.general]: DIAG,
  [T.vizier]: ORTHO,
  [T.elephant]: DIAG.map(([x, y]) => [x * 2, y * 2] as const),
  [T.engine]: ORTHO.map(([x, y]) => [x * 2, y * 2] as const),
  [T.knight]: [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]],
  [T.camel]: [[1, 3], [3, 1], [-1, 3], [-3, 1], [1, -3], [3, -1], [-1, -3], [-3, -1]],
};
const forward = (s: Side) => (s === 0 ? 1 : -1);
const lastRank = (s: Side) => (s === 0 ? RANKS - 1 : 0);
const kingPawnHome = (s: Side) => sq(5, s === 0 ? 2 : RANKS - 3);

export function royalsOf(board: Uint8Array, side: Side): number[] {
  const out: number[] = [];
  for (let i = 0; i < SQUARES; i++) if (board[i] && isRoyal(typeOf(board[i]!)) && sideOf(board[i]!) === side) out.push(i);
  return out.sort((a, b) => typeOf(board[a]!) - typeOf(board[b]!));
}

/** Bir taşın ulaşabildiği kareler; şah güvenliğine bakmaz. */
export function targets(board: Uint8Array, from: number, visit: (to: number) => void) {
  const code = board[from]!, side = sideOf(code), t = typeOf(code), f = FILE_OF[from]!, r = RANK_OF[from]!;
  const land = (to: number) => {
    const c = board[to];
    if (!c || (sideOf(c) !== side && typeOf(c) !== T.pPawnWaiting)) visit(to);
  };
  const leaps = LEAPS[t];
  if (leaps) {
    for (const [dx, dy] of leaps) { const to = onBoard(f + dx, r + dy); if (to >= 0) land(to); }
  } else if (isRoyal(t)) {
    for (const [dx, dy] of [...ORTHO, ...DIAG]) {
      const to = at(f + dx, r + dy);
      if (to < 0) continue;
      if (to >= 110) {
        if (board[to]) continue;
        // Kendi hisarına yalnız sonradan şah, rakibinkine yalnız en üst rütbeli hükümdar girer.
        const allowed = to === citadelOf(side) ? t === T.adventitious : royalsOf(board, side)[0] === from;
        if (allowed) visit(to);
      } else land(to);
    }
  } else if (t === T.rook || t === T.picket) {
    for (const [dx, dy] of t === T.rook ? ORTHO : DIAG)
      for (let n = 1; ; n++) {
        const to = onBoard(f + dx * n, r + dy * n);
        if (to < 0) break;
        if (t === T.rook || n >= 2) land(to);
        if (board[to]) break;
      }
  } else if (t === T.giraffe) {
    for (const [dx, dy] of DIAG) {
      const elbow = onBoard(f + dx, r + dy);
      if (elbow < 0 || board[elbow]) continue;
      for (const [sx, sy] of [[dx, 0], [0, dy]] as const)
        for (let n = 1; ; n++) {
          const to = onBoard(f + dx + sx * n, r + dy + sy * n);
          if (to < 0) break;
          if (n >= 3) land(to);
          if (board[to]) break;
        }
    }
  } else if (isPawn(t) && t !== T.pPawnWaiting) {
    const dy = forward(side), ahead = onBoard(f, r + dy);
    if (ahead >= 0 && !board[ahead]) visit(ahead);
    for (const dx of [-1, 1]) { const to = onBoard(f + dx, r + dy); if (to >= 0 && board[to]) land(to); }
  }
}

function reaches(board: Uint8Array, from: number, to: number): boolean {
  const code = board[from]!, t = typeOf(code), dx = FILE_OF[to]! - FILE_OF[from]!, dy = RANK_OF[to]! - RANK_OF[from]!, ax = Math.abs(dx), ay = Math.abs(dy);
  if (to >= 110) return false; // Hisardaki hükümdara kimse dokunamaz.
  switch (t) {
    case T.king: case T.prince: case T.adventitious: return ax <= 1 && ay <= 1;
    case T.general: return ax === 1 && ay === 1;
    case T.vizier: return ax + ay === 1;
    case T.elephant: return ax === 2 && ay === 2;
    case T.engine: return ax + ay === 2 && ax !== 1;
    case T.knight: return ax + ay === 3 && ax > 0 && ay > 0;
    case T.camel: return (ax === 3 && ay === 1) || (ax === 1 && ay === 3);
    case T.pPawnWaiting: return false;
    case T.rook: if (ax && ay) return false; break;
    case T.picket: if (ax !== ay || ax < 2) return false; break;
    case T.giraffe: if (!((ay === 1 && ax >= 4) || (ax === 1 && ay >= 4))) return false; break;
    default: return ax === 1 && dy === forward(sideOf(code));
  }
  if (from >= 110) return false;
  const sx = Math.sign(dx), sy = Math.sign(dy);
  if (t === T.giraffe) {
    let f = FILE_OF[from]! + sx, r = RANK_OF[from]! + sy;
    while (r * FILES + f !== to) { if (board[r * FILES + f]) return false; if (ax > ay) f += sx; else r += sy; }
    return true;
  }
  const step = sy * FILES + sx;
  for (let s = from + step; s !== to; s += step) if (board[s]) return false;
  return true;
}

export function attacked(board: Uint8Array, target: number, by: Side): boolean {
  if (target >= 110) return false;
  const bit = by ? BLACK : 0;
  for (let i = 0; i < SQUARES; i++) { const c = board[i]; if (c && (c & BLACK) === bit && reaches(board, i, target)) return true; }
  return false;
}
export const attackersOf = (board: Uint8Array, target: number, by: Side) =>
  Array.from({ length: SQUARES }, (_, i) => i).filter((i) => board[i] && sideOf(board[i]) === by && reaches(board, i, target));

/** Birden çok hükümdarı olan taraf şah çekilmiş sayılmaz; hükümdarlarından biri alınabilir. */
export function inCheck(board: Uint8Array, side: Side): boolean {
  const r = royalsOf(board, side);
  return r.length === 1 && attacked(board, r[0]!, other(side));
}

/** Hamleyi uygular ve yeni konumu döndürür. Yasallık denetimi çağırana aittir. */
export function apply(p: Position, m: Move): Position {
  const n = clone(p), { board, ids } = n, code = board[m.from]!, side = sideOf(code), t = typeOf(code);
  n.quiet = isPawn(t) || board[m.to] ? 0 : p.quiet + 1;
  if (m.kind === "swap") {
    [board[m.from], board[m.to]] = [board[m.to]!, board[m.from]!];
    [ids[m.from], ids[m.to]] = [ids[m.to]!, ids[m.from]!];
    n.swapUsed[side] = true;
  } else {
    const id = ids[m.from]!;
    let to = m.to, next: number = t;
    board[m.from] = 0; ids[m.from] = 0;
    if (m.kind === "drop") next = T.pPawnSecond;
    else if (isPawn(t) && RANK_OF[to] === lastRank(side)) {
      if (t === T.pPawn) next = T.pPawnWaiting;
      else if (t === T.pPawnSecond) { board[to] = 0; ids[to] = 0; to = kingPawnHome(side); next = T.pPawnThird; }
      else next = PROMOTES[t] ?? t;
    }
    board[to] = make(next as never, side); ids[to] = id;
  }
  n.turn = other(p.turn);
  return n;
}

function safeAfter(p: Position, m: Move): boolean {
  return !inCheck(apply(p, m).board, p.turn);
}

/** Bekleyen piyon, iki rakip taşı birden vuran ya da kaçamayan bir taşı vuran boş kareye konabilir. */
function dropSquares(p: Position, from: number): number[] {
  const side = sideOf(p.board[from]!), dy = forward(side), out: number[] = [];
  for (let s = 0; s < 110; s++) {
    if (p.board[s] || RANK_OF[s] === lastRank(side)) continue;
    const hit = [-1, 1].map((dx) => onBoard(FILE_OF[s]! + dx, RANK_OF[s]! + dy)).filter((x) => x >= 0 && p.board[x] && sideOf(p.board[x]) !== side && typeOf(p.board[x]) !== T.pPawnWaiting);
    if (hit.length === 2) out.push(s);
    else if (hit.length === 1) {
      let free = false;
      p.board[s] = p.board[from]!;
      targets(p.board, hit[0]!, () => { free = true; });
      p.board[s] = 0;
      if (!free) out.push(s);
    }
  }
  return out;
}

export function pseudoMoves(p: Position): Move[] {
  const out: Move[] = [];
  for (let from = 0; from < SQUARES; from++) {
    const c = p.board[from];
    if (!c || sideOf(c) !== p.turn) continue;
    const t = typeOf(c);
    if (t === T.pPawnWaiting) { for (const to of dropSquares(p, from)) out.push({ from, to, kind: "drop" }); continue; }
    targets(p.board, from, (to) => {
      // İkinci seferini bitiren piyon şah piyonunun yerine döner; yer doluysa beklemesi gerekir.
      if (t === T.pPawnSecond && RANK_OF[to] === lastRank(p.turn) && p.board[kingPawnHome(p.turn)]) return;
      out.push({ from, to, kind: "move" });
    });
  }
  return out;
}

function swapMoves(p: Position): Move[] {
  const royals = royalsOf(p.board, p.turn);
  if (p.swapUsed[p.turn] || royals.length !== 1 || royals[0]! >= 110) return [];
  const from = royals[0]!, out: Move[] = [];
  for (let to = 0; to < 110; to++) {
    const c = p.board[to];
    if (!c || sideOf(c) !== p.turn || to === from || typeOf(c) === T.pPawnWaiting) continue;
    // Piyon değişimle son satıra taşınamaz; yoksa bedava terfi doğar.
    if (isPawn(typeOf(c)) && RANK_OF[from] === lastRank(p.turn)) continue;
    const m: Move = { from, to, kind: "swap" };
    if (safeAfter(p, m)) out.push(m);
  }
  return out;
}

export function legalMoves(p: Position): Move[] {
  const moves = pseudoMoves(p).filter((m) => safeAfter(p, m));
  return moves.length === 0 || inCheck(p.board, p.turn) ? [...moves, ...swapMoves(p)] : moves;
}

export function outcome(p: Position): Outcome | null {
  for (const s of [0, 1] as const) { const c = p.board[citadelOf(other(s))]; if (c && sideOf(c) === s) return { winner: null, reason: "citadel" }; }
  if (legalMoves(p).length === 0) return { winner: other(p.turn), reason: inCheck(p.board, p.turn) ? "checkmate" : "stalemate" };
  if (p.quiet >= QUIET_LIMIT) return { winner: null, reason: "quiet" };
  return null;
}
export const sameMove = (a: Move, b: Move) => a.from === b.from && a.to === b.to && a.kind === b.kind;
export const findLegal = (p: Position, m: Move) => legalMoves(p).find((x) => sameMove(x, m));
