import { z } from "zod";
import type { ClientMessage } from "../src/game/protocol.ts";

/** Oyuncunun yazdığı metin: denetim karakterleri ve açılı ayraçlar atılır, uzunluk sınırlanır. */
const text = (max: number) => z.string().catch("").transform((v) => v.replace(/[\p{C}<>]/gu, "").trim().slice(0, max));
/** İstemciden gelen her ileti buradan geçer. Uymayan ileti oyuna ulaşmadan reddedilir. */
const schema = z.discriminatedUnion("t", [
  z.object({ t: z.literal("create"), name: text(24), ruler: text(24), side: z.literal([0, 1]).catch(0), minutes: z.literal([0, 5, 10, 20, 30]).catch(0) }),
  z.object({ t: z.literal("join"), code: text(6).transform((c) => c.toUpperCase()), name: text(24), ruler: text(24), token: z.string().max(64).optional() }),
  z.object({ t: z.literal("move"), m: z.string().max(16), ply: z.number().int().nonnegative() }),
  z.object({ t: z.literal("resign") }), z.object({ t: z.literal("rematch") }),
]);
export function read(raw: string): ClientMessage | null { try { return schema.parse(JSON.parse(raw)); } catch { return null; } }
