// Tripo çıktısını oyun varlığına çevirir: ayakları sıfıra oturtur, boyunu ayarlar, sadeleştirir, dokuları küçültür, sıkıştırır.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, flatten, join, meshopt, prune, simplify, textureCompress, transformMesh, weld, dequantize } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import { readdirSync, mkdirSync, existsSync, statSync } from "node:fs";
import sharp from "sharp";
// [yükseklik, en büyük taban genişliği, üçgen hedefi, y ekseninde ek dönüş (derece)]
const SPEC = { king: [1.62, .8, 30000], prince: [1.36, .74, 22000], general: [1.44, .76, 24000], vizier: [1.4, .74, 24000], giraffe: [1.72, .9, 20000], picket: [1.34, .94, 24000], knight: [1.42, .94, 26000], rook: [1.3, .72, 18000], elephant: [1.5, 1.0, 28000], camel: [1.46, 1.0, 26000], engine: [1.02, .94, 22000], pawn: [1.04, .64, 13000] };
const TURN = JSON.parse(process.env.TURN ?? "{}");
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
const out = "public/assets/pieces"; mkdirSync(out, { recursive: true });
const pick = process.argv.slice(2);
await Promise.all(readdirSync("art/raw/tripo").filter((f) => f.endsWith(".glb") && (!pick.length || pick.some((p) => f.includes(p)))).map(async (f) => {
  const name = f.replace(".glb", ""), kind = name.split("-")[1], [h, w, tris] = SPEC[kind];
  const doc = await io.read(`art/raw/tripo/${f}`);
  await doc.transform(dequantize(), flatten(), join(), weld());
  const mesh = doc.getRoot().listMeshes()[0], node = doc.getRoot().listNodes().find((n) => n.getMesh());
  const { default: turns } = await import("./piece-turns.json", { with: { type: "json" } });
  const a = ((TURN[name] ?? turns[name] ?? 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  transformMesh(mesh, node.getWorldMatrix());
  transformMesh(mesh, [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let before = 0;
  for (const p of mesh.listPrimitives()) { const v = p.getAttribute("POSITION"), e = []; before += p.getIndices().getCount() / 3; for (let i = 0; i < v.getCount(); i++) { v.getElement(i, e); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], e[k]); hi[k] = Math.max(hi[k], e[k]); } } }
  const size = hi.map((x, i) => x - lo[i]), k = Math.min(h / size[1], w / Math.max(size[0], size[2]) * 1.25, w * 1.12 / Math.min(size[0], size[2]));
  transformMesh(mesh, [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, -k * (lo[0] + hi[0]) / 2, -k * lo[1], -k * (lo[2] + hi[2]) / 2, 1]);
  node.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const small = kind === "pawn" ? 512 : 1024;
  await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, tris / before), error: .004 }),
    textureCompress({ encoder: sharp, targetFormat: "webp", resize: [1024, 1024], slots: /baseColor/, quality: 88 }),
    textureCompress({ encoder: sharp, targetFormat: "webp", resize: [small, small], slots: /normal|metallic|occlusion/, quality: 86 }),
    dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: "high" }));
  await io.write(`${out}/${f}`, doc);
  console.log(name, "boyut", size.map((x) => (x * k).toFixed(2)).join("×"), "üçgen", Math.round(before), "→", Math.round(mesh.listPrimitives().reduce((n, p) => n + p.getIndices().getCount() / 3, 0)), Math.round(statSync(`${out}/${f}`).size / 1024) + "KB");
}));
