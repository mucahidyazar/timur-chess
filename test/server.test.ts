import { spawn, type ChildProcess } from "node:child_process";
import { afterAll, beforeAll, expect, test } from "vitest";
import { WebSocket } from "ws";
import type { ClientMessage, RoomState, ServerMessage } from "../src/game/protocol.ts";

/** Gerçek sunucu süreciyle konuşur: gecikme, art arda ve yinelenen iletiler, ani kopma ve yeniden bağlanma. */
const PORT = 5400 + (process.pid % 500); let server: ChildProcess;
beforeAll(async () => {
  server = spawn(process.execPath, ["server/index.ts"], { env: { ...process.env, WS_PORT: String(PORT) }, stdio: ["ignore", "pipe", "inherit"] });
  await new Promise<void>((ok, no) => { server.stdout!.once("data", () => ok()); server.once("exit", () => no(new Error("sunucu açılmadı"))); });
});
afterAll(() => { server.kill(); });

class Player {
  state: RoomState | null = null; errors: string[] = []; private ws!: WebSocket; private wake: (() => void)[] = [];
  /** lag: her iletiye eklenen gecikme (ms). */
  private lag: number; constructor(lag = 0) { this.lag = lag; }
  async open() {
    const ws = (this.ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`)); await new Promise((ok, no) => { ws.once("open", ok); ws.once("error", no); });
    ws.on("message", (d) => setTimeout(() => { const m = JSON.parse(d.toString()) as ServerMessage; if (m.t === "state") this.state = m; else this.errors.push(m.code); this.wake.splice(0).forEach((f) => f()); }, this.lag)); return this;
  }
  send(m: ClientMessage | string) { setTimeout(() => this.ws.send(typeof m === "string" ? m : JSON.stringify(m)), this.lag); }
  async until(ok: () => boolean) { while (!ok()) await new Promise<void>((r, no) => { const t = setTimeout(() => no(new Error("beklenen durum gelmedi")), 4000); this.wake.push(() => { clearTimeout(t); r(); }); }); }
  /** Kapanış el sıkışması olmadan kopar; kablo çekilmiş gibi. */
  cut() { this.ws.terminate(); }
}
async function table(lagA = 0, lagB = 0) {
  const a = await new Player(lagA).open(), b = await new Player(lagB).open();
  a.send({ t: "create", name: "", ruler: "timur", side: 0, minutes: 10 }); await a.until(() => !!a.state);
  b.send({ t: "join", code: a.state!.code, name: "Ayşe", ruler: "bayezid" }); await b.until(() => !!b.state); await a.until(() => !!a.state!.seats[1]); return { a, b };
}

test("düz istek sağlık yanıtı alır", async () => { const r = await fetch(`http://127.0.0.1:${PORT}`); expect(r.status).toBe(200); expect(await r.json()).toMatchObject({ rooms: expect.any(Number), links: expect.any(Number) }); });
test("adını yazmayan oyuncunun adı boş gider; arayüz kendi dilinde yazar", async () => { const { b } = await table(); expect(b.state!.seats.map((s) => s!.name)).toEqual(["", "Ayşe"]); });
test("sonucu sunucu belirler: sıra dışı, kural dışı ve yinelenen hamle reddedilir", async () => {
  const { a, b } = await table();
  b.send({ t: "move", m: "e8-e7", ply: 0 }); await b.until(() => b.errors.length === 1); a.send({ t: "move", m: "e3-e7", ply: 0 }); await a.until(() => a.errors.length === 1);
  a.send({ t: "move", m: "e3-e4", ply: 0 }); a.send({ t: "move", m: "e3-e4", ply: 0 }); await a.until(() => a.errors.length === 2); await b.until(() => b.state!.moves.length === 1); expect(a.state!.moves).toEqual(["e3-e4"]);
});
test("yavaş ve farklı gecikmeli iki uç aynı hamle sırasında buluşur", async () => {
  const { a, b } = await table(120, 260), line = ["e3-e4", "e8-e7", "f3-f4", "f8-f7"];
  for (const [i, m] of line.entries()) { const p = i % 2 ? b : a; await p.until(() => p.state!.moves.length === i); p.send({ t: "move", m, ply: i }); }
  await Promise.all([a, b].map((p) => p.until(() => p.state!.moves.length === 4))); expect(a.state!.moves).toEqual(line); expect(b.state!.moves).toEqual(line);
});
test("kopan oyuncu çevrim dışı görünür, belirteciyle dönünce kaçırdığı hamleyi alır", async () => {
  const { a, b } = await table(), { code, token } = b.state!;
  b.cut(); await a.until(() => a.state!.seats[1]!.online === false); a.send({ t: "move", m: "e3-e4", ply: 0 }); await a.until(() => a.state!.moves.length === 1);
  const back = await new Player().open(); back.send({ t: "join", code, token, name: "", ruler: "" }); await back.until(() => !!back.state); expect(back.state).toMatchObject({ side: 1, moves: ["e3-e4"] });
  await a.until(() => a.state!.seats[1]!.online === true); back.send({ t: "move", m: "e8-e7", ply: 1 }); await a.until(() => a.state!.moves.length === 2);
});
test("bozuk ileti bağlantıyı düşürmez, belirteçsiz üçüncü kişi masaya giremez", async () => {
  const { a } = await table(); a.send("{bozuk"); a.send("7"); await a.until(() => a.errors.length === 2); expect(a.errors).toEqual(["bad", "bad"]);
  const c = await new Player().open(); c.send({ t: "join", code: a.state!.code, name: "", ruler: "" }); await c.until(() => c.errors.length === 1); expect(c.errors).toEqual(["full"]);
});
