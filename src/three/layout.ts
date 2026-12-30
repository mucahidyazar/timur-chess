import { FILE_OF, RANK_OF } from "../engine/board.ts";
/** Dünya: bir kare bir birim, tahta ortası başlangıç, beyaz +z tarafında. */
export const worldX = (s: number) => FILE_OF[s]! - 5;
export const worldZ = (s: number) => 4.5 - RANK_OF[s]!;
/** Kare alanının dış çizgisi (iki hisar çıkıntısıyla), yukarıdan bakınca saat yönünün tersine: [x, z]. */
export const OUTLINE: [number, number][] = [
  [-5.5, 5], [5.5, 5], [5.5, 4], [6.5, 4], [6.5, 3], [5.5, 3], [5.5, -5], [-5.5, -5], [-5.5, -4], [-6.5, -4], [-6.5, -3], [-5.5, -3],
];
