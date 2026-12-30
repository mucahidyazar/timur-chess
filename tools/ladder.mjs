// Bot kademeleri gerçekten sıralı mı: komşu düzeyler kendi süreleriyle oynar. node tools/ladder.mjs [maç sayısı]
// 160 yarım hamlede bitmeyen maç, taş değeri farkıyla karara bağlanır.
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { startPosition, sideOf, typeOf } from "../src/engine/board.ts"; import { search, VALUE } from "../src/engine/bot.ts"; import { apply, outcome } from "../src/engine/rules.ts";
if (isMainThread) {
  const N = +(process.argv[2] ?? 6), jobs = [[2, 1], [3, 2], [4, 3]].flatMap(([a, b]) => Array.from({ length: N }, (_, i) => ({ a, b, first: i % 2 === 0 }))), sum = new Map();
  await Promise.all(Array.from({ length: 8 }, async () => { for (let j; (j = jobs.shift()); ) { const r = await new Promise((ok, no) => new Worker(new URL(import.meta.url), { workerData: j }).once("message", ok).once("error", no)); const k = `${j.a} - ${j.b}`, s = sum.get(k) ?? { güçlü: 0, zayıf: 0, berabere: 0, hamle: [] }; s[r.score > 0 ? "güçlü" : r.score < 0 ? "zayıf" : "berabere"]++; s.hamle.push(`${r.plies}${r.how ? ` ${r.how}` : ""}`); sum.set(k, s); } }));
  for (const [k, s] of [...sum].sort()) console.log(k, `güçlü ${s.güçlü}, zayıf ${s.zayıf}, berabere ${s.berabere}`, s.hamle.join("; "));
} else {
  const { a, b, first } = workerData; let p = startPosition(), plies = 0, end = null;
  while (!(end = outcome(p)) && plies < 160) { p = apply(p, search(p, p.turn === (first ? 0 : 1) ? a : b)); plies++; }
  const mine = first ? 0 : 1; let score = end ? (end.winner === null ? 0 : end.winner === mine ? 1 : -1) : 0; if (!end) { let v = 0; for (const c of p.board) if (c) v += (VALUE[typeOf(c)] ?? 85) * (sideOf(c) === mine ? 1 : -1); score = Math.abs(v) < 150 ? 0 : v; }
  parentPort.postMessage({ score, plies, how: end?.reason ?? null });
}
