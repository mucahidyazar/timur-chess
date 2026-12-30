import { describe, expect, it } from "vitest";
import { encode } from "../src/engine/notation.ts";
import { legalMoves } from "../src/engine/rules.ts";
import { GRACE, Room } from "../server/room.ts";

const open = (minutes = 0) => { const r = new Room("ABCDEF", minutes, 0); r.seat(0, "A", "timur", 0); r.seat(1, "B", "bayezid", 0); return r; };
const first = (r: Room) => encode(legalMoves(r.position)[0]!);
describe("oda", () => {
  it("yalnız sırası gelenin yasal hamlesini kabul eder", () => {
    const r = open(), m = first(r);
    expect(r.move(1, m, 0, 1)).toBe(false); expect(r.move(0, "a1-k10", 0, 1)).toBe(false); expect(r.move(0, "çöp", 0, 1)).toBe(false); expect(r.move(0, m, 3, 1)).toBe(false);
    expect(r.move(0, m, 0, 1)).toBe(true); expect(r.position.turn).toBe(1); expect(r.move(0, m, 1, 2)).toBe(false);
  });
  it("rakip gelmeden hamle yapılamaz", () => { const r = new Room("ABCDEF", 0, 0); r.seat(0, "A", "timur", 0); expect(r.move(0, first(r), 0, 1)).toBe(false); });
  it("saat ilk hamleyle başlar ve süresi biten kaybeder", () => {
    const r = open(10); expect(r.tick(3_600_000)).toBe(false);
    r.move(0, first(r), 0, 1000); expect(r.left(0, 5000)).toBe(600_000); expect(r.left(1, 5000)).toBe(596_000);
    expect(r.tick(601_001)).toBe(true); expect(r.result).toEqual({ winner: 0, reason: "time" });
  });
  it("kopan oyuncu süre dolunca kaybeder, dönerse oyun sürer", () => {
    const r = open(); r.setOnline(1, false, 1000); expect(r.tick(GRACE)).toBe(false); r.setOnline(1, true, GRACE); expect(r.tick(GRACE * 3)).toBe(false);
    r.setOnline(1, false, 0); expect(r.tick(GRACE + 1)).toBe(true); expect(r.result).toEqual({ winner: 0, reason: "abandon" });
  });
  it("rövanş iki tarafın onayıyla renkleri değiştirir", () => {
    const r = open(), a = r.players[0]!.token; expect(r.askRematch(0, 1)).toBe(false); r.resign(0, 1); expect(r.result).toEqual({ winner: 1, reason: "resign" });
    expect(r.askRematch(0, 2)).toBe(false); expect(r.askRematch(1, 2)).toBe(true); expect(r.sideOfToken(a)).toBe(1); expect(r.result).toBeNull(); expect(r.moves).toEqual([]);
  });
  it("durum rakibin anahtarını sızdırmaz", () => { const r = open(); expect(JSON.stringify(r.state(0, 0))).not.toContain(r.players[1]!.token); });
});
