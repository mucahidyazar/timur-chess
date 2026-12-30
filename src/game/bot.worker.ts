import { search, type Level } from "../engine/bot.ts";
import type { Position } from "../engine/board.ts";
self.onmessage = (e: MessageEvent<{ id: number; position: Position; level: Level }>) => self.postMessage({ id: e.data.id, move: search(e.data.position, e.data.level) });
