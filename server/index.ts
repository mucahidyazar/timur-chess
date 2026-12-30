import { createServer } from "node:http";
import { WebSocketServer, type WebSocket } from "ws";
import type { Side } from "../src/engine/board.ts";
import { PROTOCOL_LIMIT, type ClientMessage, type ServerMessage } from "../src/game/protocol.ts";
import { newCode, Room } from "./room.ts";

const PORT = Number(process.env.WS_PORT ?? 5318), HOST = process.env.WS_HOST ?? "127.0.0.1", MAX_ROOMS = 2000, MAX_LINKS = 4000, IDLE = 60 * 60_000, PER_SECOND = 20;
interface Link { room: Room | null; token: string; alive: boolean; count: number; since: number }
const rooms = new Map<string, Room>(), links = new Map<WebSocket, Link>();
const send = (ws: WebSocket, m: ServerMessage) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m)); };
const sideOf = (l: Link): Side | null => l.room?.sideOfToken(l.token) ?? null;
const broadcast = (room: Room) => { const now = Date.now(); for (const [ws, l] of links) if (l.room === room) { const s = sideOf(l); if (s !== null) send(ws, room.state(s, now)); } };
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\p{C}<>]/gu, "").trim().slice(0, max) : "");

function enter(ws: WebSocket, l: Link, room: Room, token: string) {
  // Aynı oyuncu ikinci sekmeden gelirse eski bağlantı bırakılır.
  for (const [other, o] of links) if (other !== ws && o.room === room && o.token === token) { o.room = null; other.close(4000, "başka yerden bağlandı"); }
  if (l.room && l.room !== room) leave(l);
  l.room = room; l.token = token; room.setOnline(sideOf(l)!, true, Date.now()); broadcast(room);
}
function leave(l: Link) { const s = sideOf(l), room = l.room; l.room = null; if (room && s !== null) { room.setOnline(s, false, Date.now()); broadcast(room); } }

function handle(ws: WebSocket, l: Link, m: ClientMessage) {
  const now = Date.now();
  if (m.t === "create") {
    if (rooms.size >= MAX_ROOMS) return send(ws, { t: "error", code: "full" });
    let code = newCode(); while (rooms.has(code)) code = newCode();
    const minutes = [0, 5, 10, 20, 30].includes(m.minutes) ? m.minutes : 0, room = new Room(code, minutes, now); rooms.set(code, room);
    return enter(ws, l, room, room.seat(m.side === 1 ? 1 : 0, text(m.name, 24), text(m.ruler, 24), now).token);
  }
  if (m.t === "join") {
    const room = rooms.get(text(m.code, 6).toUpperCase()); if (!room) return send(ws, { t: "error", code: "not-found" });
    if (room.sideOfToken(m.token) !== null) return enter(ws, l, room, m.token!);
    const side = room.freeSide(); if (side === null) return send(ws, { t: "error", code: "full" });
    return enter(ws, l, room, room.seat(side, text(m.name, 24), text(m.ruler, 24), now).token);
  }
  const s = sideOf(l), room = l.room; if (!room || s === null) return send(ws, { t: "error", code: "bad" });
  if (m.t === "move") { if (!room.move(s, String(m.m), Number(m.ply), now)) send(ws, { t: "error", code: "illegal" }); }
  else if (m.t === "resign") room.resign(s, now);
  else if (m.t === "rematch") room.askRematch(s, now);
  else return send(ws, { t: "error", code: "bad" });
  broadcast(room);
}

/** Düz istek sağlık yanıtı alır (/api/health?ready bunu sorar); yalnız /ws adresi oyuna bağlanır. */
const http = createServer((_, res) => { res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify({ rooms: rooms.size, links: links.size })); });
const server = new WebSocketServer({ server: http, path: "/ws", maxPayload: PROTOCOL_LIMIT });
server.on("connection", (ws) => {
  if (links.size >= MAX_LINKS) return ws.close(1013, "dolu");
  const l: Link = { room: null, token: "", alive: true, count: 0, since: Date.now() }; links.set(ws, l);
  ws.on("pong", () => { l.alive = true; });
  ws.on("message", (raw) => {
    const now = Date.now(); if (now - l.since > 1000) { l.since = now; l.count = 0; } if (++l.count > PER_SECOND) return ws.close(4008, "çok hızlı");
    let m: unknown; try { m = JSON.parse(raw.toString()); } catch { return send(ws, { t: "error", code: "bad" }); }
    if (!m || typeof m !== "object") return send(ws, { t: "error", code: "bad" });
    handle(ws, l, m as ClientMessage);
  });
  ws.on("error", (e) => console.warn("bağlantı hatası", e.message));
  ws.on("close", () => { leave(l); links.delete(ws); });
});
setInterval(() => { const now = Date.now(); for (const [code, r] of rooms) { if (r.tick(now)) broadcast(r); if (now - r.touched > IDLE) rooms.delete(code); } }, 500);
setInterval(() => { for (const [ws, l] of links) { if (!l.alive) { ws.terminate(); continue; } l.alive = false; ws.ping(); } }, 15_000);
http.listen(PORT, HOST, () => console.log(`Timur Satrancı sunucusu: ws://${HOST}:${PORT}/ws`));
