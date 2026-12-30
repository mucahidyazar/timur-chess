// Oyunla dağıtılan paketlerin lisans metinlerini public/licenses.txt dosyasına toplar. MIT ve OFL, metnin kopyayla birlikte verilmesini ister. "npm run build" çağırır.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
const dirs = execFileSync("npm", ["ls", "--omit=dev", "--all", "--parseable"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim().split("\n").slice(1), parts = new Map(), missing = [];
for (const dir of dirs) {
  if (!existsSync(`${dir}/package.json`)) continue; // bu işletim sistemine ait olmayan isteğe bağlı paket
  const p = JSON.parse(readFileSync(`${dir}/package.json`, "utf8")), files = readdirSync(dir).filter((f) => /^(licen[cs]e|notice|copying)/i.test(f));
  if (!files.length) missing.push(`${p.name} (${p.license})`);
  parts.set(`${p.name} ${p.version}`, `${p.license ?? ""}\n\n${files.map((f) => readFileSync(`${dir}/${f}`, "utf8").trim()).join("\n\n") || `Lisans: ${p.license}. ${p.repository?.url ?? p.homepage ?? ""}`}`);
}
// three.js paketinin içinde gelen iki çözücü; Apache 2.0 metni aynı lisanslı TypeScript paketinden alınır.
parts.set("meshoptimizer (three.js)", `MIT. https://github.com/zeux/meshoptimizer\n\nCopyright (C) 2016-2026, by Arseny Kapoulkine\n\n${readFileSync("node_modules/three/LICENSE", "utf8").split("\n").filter((l) => !/^(The MIT License|Copyright)/.test(l)).join("\n").trim()}`);
parts.set("Basis Universal transcoder (three.js)", `Apache-2.0. Copyright Binomial LLC. Changed for this game: the compiled glue code no longer uses "new Function". https://github.com/BinomialLLC/basis_universal\n\n${readFileSync(`node_modules/typescript/${readdirSync("node_modules/typescript").find((f) => /^license/i.test(f))}`, "utf8").trim()}`);
writeFileSync("public/licenses.txt", `Timur Chess: licences of the software it ships with\n\n${[...parts].toSorted(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${"=".repeat(78)}\n${k}\n${v}`).join("\n\n")}\n`);
console.log(`licenses.txt: ${parts.size} paket${missing.length ? `, metni olmayan: ${missing.join(", ")}` : ""}`);
