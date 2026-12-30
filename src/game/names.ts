import { useLocale, useTranslations } from "next-intl";
import { isPawn, PROMOTES, T, type PieceType, type Side } from "../engine/board.ts";
import { ARMIES, kindOf, type Kind } from "../three/pieces.ts";
import { asset } from "./asset.ts";
import type { Game } from "./store.ts";

const NAME = {
  [T.king]: "king", [T.prince]: "prince", [T.adventitious]: "adventitious", [T.general]: "general", [T.vizier]: "vizier", [T.giraffe]: "giraffe",
  [T.picket]: "picket", [T.knight]: "knight", [T.rook]: "rook", [T.elephant]: "elephant", [T.camel]: "camel", [T.engine]: "engine",
} as const;
type Named = keyof typeof NAME;
export const ARMY = ["timurid", "ottoman"] as const;
/** Oyunun kendi koyduğu adlar; oyuncunun yazdığı ad çevrilmez. */
export const GUEST = "", SECOND = "İkinci oyuncu", WAITING = "Rakip bekleniyor";
const OURS: Record<string, "guest" | "secondPlayer" | "waiting"> = { [GUEST]: "guest", [SECOND]: "secondPlayer", [WAITING]: "waiting" };
/** Taş, ordu ve oyuncu adları seçili dilde. */
export function useNames() {
  const t = useTranslations(), locale = useLocale(), third = (p: number) => p === T.pPawn || p === T.pPawnSecond || p === T.pPawnThird || p === T.pPawnWaiting, heir = (p: number) => NAME[PROMOTES[p as PieceType] as Named];
  return {
    army: (side: Side) => t(`army.${ARMY[side]}`),
    piece: (p: number) => { if (!isPawn(p)) return t(`piece.${NAME[p as Named]}`); const h = third(p) ? null : heir(p); return h && h !== "king" && h !== "adventitious" ? t(`pawn.${h}`) : t("pawn.pawns"); },
    how: (p: number) => !isPawn(p) ? t(`how.${NAME[p as Named]}`) : p === T.pPawnWaiting ? t("how.pawnWaiting") : third(p) ? t("how.pawnOfPawns") : t("how.pawn", { x: t(`piece.${heir(p)}`).toLocaleLowerCase(locale) }),
    player: (g: Game, side: Side) => { const n = g.names[side]; return g.mode === "bot" && side !== g.side ? `${t("common.bot")}, ${t(`botLevel.${g.level}`).toLocaleLowerCase(locale)}` : OURS[n] ? t(`common.${OURS[n]}`) : n; },
  };
}
export const iconOf = (t: number, side: Side) => asset(`icons/${ARMIES[side]}-${kindOf(t)}.webp`);

export const RULERS = [
  { id: "timur", side: 0, kind: "king", level: 1 },
  { id: "muhammed-sultan", side: 0, kind: "prince", level: 2 },
  { id: "miransah", side: 0, kind: "general", level: 4 },
  { id: "ulug-bey", side: 0, kind: "vizier", level: 6 },
  { id: "bayezid", side: 1, kind: "king", level: 1 },
  { id: "mehmed", side: 1, kind: "prince", level: 2 },
  { id: "timurtas", side: 1, kind: "general", level: 4 },
  { id: "ali-pasa", side: 1, kind: "vizier", level: 6 },
] as const satisfies { id: string; side: Side; kind: Kind; level: number }[];
export type Ruler = (typeof RULERS)[number];
export const rulerOf = (id: string | undefined, side: Side): Ruler => RULERS.find((r) => r.id === id && r.side === side) ?? RULERS.find((r) => r.side === side)!;
export const portrait = (r: Ruler) => asset(`icons/${ARMIES[r.side]}-${r.kind}-portrait.webp`);
