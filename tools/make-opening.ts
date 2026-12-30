// Açılış sayfasındaki 36 yarım hamlelik gösteri oyununu bota oynatıp kaydeder.
import { writeFileSync } from "node:fs";
import { startPosition } from "../src/engine/board.ts";
import { search } from "../src/engine/bot.ts";
import { apply, outcome } from "../src/engine/rules.ts";
import { encode } from "../src/engine/notation.ts";
let best: string[] = [], bestCaps = -1;
for (let seed = 1; seed <= 5; seed++) {
  let s = seed * 7919, p = startPosition(), caps = 0;
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff), line: string[] = [];
  while (line.length < 36 && !outcome(p)) {
    const m = search(p, 2, rnd)!;
    if (p.board[m.to]) caps++;
    line.push(encode(m)); p = apply(p, m);
  }
  console.log(seed, line.length, "alış:", caps);
  if (line.length === 36 && caps > bestCaps) { best = line; bestCaps = caps; }
}
writeFileSync("src/engine/opening.ts", `/** Açılış sayfasında kaydırmayla oynanan 36 yarım hamle. tools/make-opening.ts üretir. */\nexport const OPENING: readonly string[] = ${JSON.stringify(best)};\n`);
