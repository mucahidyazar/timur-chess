/** 11 x 10 kare (0..109) ve iki hisar. Beyaz birinci satırda başlar. */
export const FILES = 11;
export const RANKS = 10;
export const WHITE_CITADEL = 110; // 2. satırın sağında
export const BLACK_CITADEL = 111; // 9. satırın solunda
export const SQUARES = 112;

export type Side = 0 | 1;
export const other = (s: Side): Side => (s === 0 ? 1 : 0);

export const T = {
  king: 1, prince: 2, adventitious: 3, general: 4, vizier: 5, giraffe: 6, picket: 7, knight: 8, rook: 9,
  elephant: 10, camel: 11, engine: 12,
  pKing: 13, pGeneral: 14, pVizier: 15, pGiraffe: 16, pPicket: 17, pKnight: 18, pRook: 19,
  pElephant: 20, pCamel: 21, pEngine: 22,
  /** Piyonların piyonu: ilk sefer, son satırda dokunulmaz bekleyiş, ikinci sefer, üçüncü sefer. */
  pPawn: 23, pPawnWaiting: 24, pPawnSecond: 25, pPawnThird: 26,
} as const;
export type PieceType = (typeof T)[keyof typeof T];

/** Taş kodu: tür + siyah için 32. Boş kare 0. */
export const BLACK = 32;
export const typeOf = (code: number) => (code & 31) as PieceType;
export const sideOf = (code: number): Side => (code & BLACK ? 1 : 0);
export const make = (type: PieceType, side: Side) => type | (side ? BLACK : 0);
export const isPawn = (t: number) => t >= 13;
export const isRoyal = (t: number) => t >= 1 && t <= 3;

export const PROMOTES: Partial<Record<PieceType, PieceType>> = {
  [T.pKing]: T.prince, [T.pGeneral]: T.general, [T.pVizier]: T.vizier, [T.pGiraffe]: T.giraffe,
  [T.pPicket]: T.picket, [T.pKnight]: T.knight, [T.pRook]: T.rook, [T.pElephant]: T.elephant,
  [T.pCamel]: T.camel, [T.pEngine]: T.engine, [T.pPawnThird]: T.adventitious,
};

export const sq = (file: number, rank: number) => rank * FILES + file;
export const citadelOf = (s: Side) => (s === 0 ? WHITE_CITADEL : BLACK_CITADEL);

/** Koordinat; hisarlar tahtanın dışındaki gerçek yerlerinde durur. */
export const FILE_OF = Int8Array.from({ length: SQUARES }, (_, i) => (i === WHITE_CITADEL ? 11 : i === BLACK_CITADEL ? -1 : i % FILES));
export const RANK_OF = Int8Array.from({ length: SQUARES }, (_, i) => (i === WHITE_CITADEL ? 1 : i === BLACK_CITADEL ? 8 : Math.floor(i / FILES)));

/** Hisarı da tanıyan kare araması; tahta dışı için -1. */
export function at(file: number, rank: number): number {
  if (file >= 0 && file < FILES && rank >= 0 && rank < RANKS) return rank * FILES + file;
  if (file === 11 && rank === 1) return WHITE_CITADEL;
  if (file === -1 && rank === 8) return BLACK_CITADEL;
  return -1;
}
/** Yalnız 110 ana kare. */
export const onBoard = (file: number, rank: number) => (file >= 0 && file < FILES && rank >= 0 && rank < RANKS ? rank * FILES + file : -1);

export const squareName = (s: number) => (s >= 110 ? (s === WHITE_CITADEL ? "l2" : "z9") : "abcdefghijk"[s % FILES]! + (Math.floor(s / FILES) + 1));

const BACK: (PieceType | 0)[] = [T.elephant, 0, T.camel, 0, T.engine, 0, T.engine, 0, T.camel, 0, T.elephant];
const MAIN: PieceType[] = [T.rook, T.knight, T.picket, T.giraffe, T.general, T.king, T.vizier, T.giraffe, T.picket, T.knight, T.rook];
const PAWNS: PieceType[] = [T.pPawn, T.pEngine, T.pCamel, T.pElephant, T.pGeneral, T.pKing, T.pVizier, T.pGiraffe, T.pPicket, T.pKnight, T.pRook];

export interface Position {
  board: Uint8Array;
  /** Her karedeki taşın değişmeyen kimliği (1..56); sahne taşları bununla izler. */
  ids: Uint8Array;
  turn: Side;
  swapUsed: [boolean, boolean];
  /** Alış veya piyon hamlesi olmadan geçen yarım hamle. */
  quiet: number;
}

/** Eril diziliş. Siyah, beyazın yatay aynasıdır; iki şah aynı sütunda karşı karşıya durur. */
export function startPosition(): Position {
  const board = new Uint8Array(SQUARES), ids = new Uint8Array(SQUARES);
  let id = 1;
  const put = (s: number, t: PieceType | 0) => {
    if (!t) return;
    board[s] = make(t, 0); ids[s] = id;
    const m = sq(s % FILES, RANKS - 1 - Math.floor(s / FILES));
    board[m] = make(t, 1); ids[m] = id + 28;
    id++;
  };
  BACK.forEach((t, f) => put(sq(f, 0), t));
  MAIN.forEach((t, f) => put(sq(f, 1), t));
  PAWNS.forEach((t, f) => put(sq(f, 2), t));
  return { board, ids, turn: 0, swapUsed: [false, false], quiet: 0 };
}
export const clone = (p: Position): Position => ({ board: p.board.slice(), ids: p.ids.slice(), turn: p.turn, swapUsed: [...p.swapUsed], quiet: p.quiet });
