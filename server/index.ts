import { createServer } from "node:http";
import { WebSocketServer, type WebSocket } from "ws";
import type { Side } from "../src/engine/board.ts";
import { env } from "../src/env.ts";
import { PROTOCOL_LIMIT, type ClientMessage, type ServerMessage } from "../src/game/protocol.ts";
import { read } from "./messages.ts";
import { newCode, Room } from "./room.ts";

const { WS_PORT: PORT, WS_HOST: HOST } = env(), MAX_ROOMS = 2000, MAX_LINKS = 4000, PER_VISITOR = 20, IDLE = 60 * 60_000, PER_SECOND = 20;
interface Link { ip: string; room: Room | null; token: string; alive: boolean; count: number; since: number }
const rooms = new Map<string, Room>(), links = new Map<WebSocket, Link>();
const send = (ws: WebSocket, m: ServerMessage) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m)); };
const sideOf = (l: Link): Side | null => l.room?.sideOfToken(l.token) ?? null;
const broadcast = (room: Room) => { const now = Date.now(); for (const [ws, l] of links) if (l.room === room) { const s = sideOf(l); if (s !== null) send(ws, room.state(s, now)); } };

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
    const room = new Room(code, m.minutes, now); rooms.set(code, room);
    return enter(ws, l, room, room.seat(m.side, m.name, m.ruler, now).token);
  }
  if (m.t === "join") {
    const room = rooms.get(m.code); if (!room) return send(ws, { t: "error", code: "not-found" });
    if (room.sideOfToken(m.token) !== null) return enter(ws, l, room, m.token!);
    const side = room.freeSide(); if (side === null) return send(ws, { t: "error", code: "full" });
    return enter(ws, l, room, room.seat(side, m.name, m.ruler, now).token);
  }
  const s = sideOf(l), room = l.room; if (!room || s === null) return send(ws, { t: "error", code: "bad" });
  if (m.t === "move") { if (!room.move(s, m.m, m.ply, now)) send(ws, { t: "error", code: "illegal" }); }
  else if (m.t === "resign") room.resign(s, now);
  else room.askRematch(s, now);
  broadcast(room);
}

/** Düz istek sağlık yanıtı alır (/api/health?ready bunu sorar); yalnız /ws adresi oyuna bağlanır. */
const http = createServer((_, res) => { res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify({ rooms: rooms.size, links: links.size })); });
const server = new WebSocketServer({ server: http, path: "/ws", maxPayload: PROTOCOL_LIMIT });
server.on("connection", (ws, request) => {
  // Ziyaretçinin adresini Cloudflare bildirir. Yalnız bağlantı sürerken bellekte durur, yazılmaz.
  const ip = String(request.headers["cf-connecting-ip"] ?? ""); let same = 0; if (ip) for (const o of links.values()) if (o.ip === ip) same++;
  if (links.size >= MAX_LINKS || same >= PER_VISITOR) return ws.close(1013, "dolu");
  const l: Link = { ip, room: null, token: "", alive: true, count: 0, since: Date.now() }; links.set(ws, l);
  ws.on("pong", () => { l.alive = true; });
  ws.on("message", (raw) => {
    const now = Date.now(); if (now - l.since > 1000) { l.since = now; l.count = 0; } if (++l.count > PER_SECOND) return ws.close(4008, "çok hızlı");
    const m = read(raw.toString()); if (m) handle(ws, l, m); else send(ws, { t: "error", code: "bad" });
  });
  ws.on("error", (e) => console.warn("bağlantı hatası", e.message));
  ws.on("close", () => { leave(l); links.delete(ws); });
});
setInterval(() => { const now = Date.now(); for (const [code, r] of rooms) { if (r.tick(now)) broadcast(r); if (now - r.touched > IDLE) rooms.delete(code); } }, 500);
setInterval(() => { for (const [ws, l] of links) { if (!l.alive) { ws.terminate(); continue; } l.alive = false; ws.ping(); } }, 15_000);
http.listen(PORT, HOST, () => console.log(`Timur Satrancı sunucusu: ws://${HOST}:${PORT}/ws`));
// Dağıtımda eski süreç bağlantıları düzgün kapatır; istemciler hemen yeniden bağlanmayı dener.
for (const signal of ["SIGTERM", "SIGINT"]) process.once(signal, () => { for (const ws of links.keys()) ws.close(1012, "yeniden başlıyor"); http.close(); setTimeout(() => process.exit(0), 1000); });
