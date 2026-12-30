// Menü tepesinin modelleri: ölçü metre → sahne birimi (1 m = 17), yakın ve uzak ayrıntı düzeyleri, sıkıştırma.
import { NodeIO } from "@gltf-transform/core"; import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, dequantize, flatten, join, meshopt, prune, simplify, textureCompress, transformMesh, weld } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import { existsSync, mkdirSync, statSync } from "node:fs"; import sharp from "sharp";
const M = 17, T = "art/raw/tripo", P = "art/raw/ph", G = "public/assets/pieces", OUT = "public/assets/hill"; mkdirSync(OUT, { recursive: true });
const ph = (id) => `${P}/${id}/${id}.gltf`;
/** çıktı: [kaynak, boy (m), dönüş (derece), üçgen, renk dokusu, diğer dokular, hata payı] */
const JOBS = {
  "timur": [`${T}/timur-seated.glb`, 1.5, 0, 60000, 2048, 1024, .002], "bayezid": [`${T}/bayezid-seated.glb`, 1.5, 0, 60000, 2048, 1024, .002],
  "brazier": [`${T}/brazier.glb`, .55, 0, 9000, 1024, 512, .004],
  "tent-timurid": [`${T}/tent-timurid.glb`, 3.6, 0, 6000, 1024, 512, .01], "tent-ottoman": [`${T}/tent-ottoman.glb`, 4.6, 0, 6000, 1024, 512, .01],
  "tent-timurid-far": [`${T}/tent-timurid.glb`, 3.6, 0, 1500, 512, 128, .06], "tent-ottoman-far": [`${T}/tent-ottoman.glb`, 4.6, 0, 1500, 512, 128, .06],
  ...Object.fromEntries(["timurid", "ottoman"].flatMap((a) => [["pawn", 1.85, 230], ["knight", 2.7, 480], ["picket", 2.5, 480], ["camel", 2.9, 480], ["elephant", 3.6, 700]].map(([k, h, n]) => [`${a}-${k}-far`, [`${G}/${a}-${k}.glb`, h, 0, n, 256, 64, .3]]))),
  "canopy": [`${T}/canopy.glb`, 3.35, 0, 26000, 2048, 1024, .003], "lantern": [`${T}/lantern.glb`, .42, 0, 9000, 1024, 512, .004], "candles": [`${T}/candles.glb`, .24, 0, 9000, 1024, 512, .004], "citadel": [`${T}/citadel.glb`, 34, 0, 16000, 1024, 512, .01],
  "rock-a": [ph("rock_09"), .55, 0, 1400, 512, 512, .01], "rock-b": [ph("namaqualand_boulder_03"), 1.1, 0, 2200, 1024, 512, .01],
  "crate": [ph("wooden_crate_01"), .55, 0, 3000, 512, 512, .01],
};
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
/** Askerler kaba sadeleşir; çadırların deseni bozulmasın diye dikişleri korunur. */
const coarse = (n) => n.endsWith("-far") && !n.startsWith("tent");
const pick = process.argv[2];
await Promise.all(Object.entries(JOBS).filter(([n, [src]]) => (!pick || new RegExp(pick).test(n)) && (existsSync(src) || console.log("kaynak yok", n))).map(async ([name, [src, h, deg, tris, size, other, error]]) => {
  const doc = await io.read(src); await doc.transform(dequantize(), flatten(), join());
  // Uzak modellerde köşe normalleri atılır: dikişler kaynar, sadeleştirme gerçekten hedefe iner (düz gölgeleme bu uzaklıkta seçilmez).
  if (coarse(name)) for (const p of doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())) for (const k of ["NORMAL", "TANGENT"]) p.setAttribute(k, null);
  await doc.transform(weld());
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), nodes = doc.getRoot().listNodes().filter((n) => n.getMesh()); let before = 0;
  for (const n of nodes) { transformMesh(n.getMesh(), n.getWorldMatrix()); transformMesh(n.getMesh(), [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); n.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    for (const p of n.getMesh().listPrimitives()) { const v = p.getAttribute("POSITION"), e = []; before += p.getIndices().getCount() / 3; for (let i = 0; i < v.getCount(); i++) { v.getElement(i, e); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], e[k]); hi[k] = Math.max(hi[k], e[k]); } } } }
  const k = (h * M) / (hi[1] - lo[1]); for (const n of nodes) transformMesh(n.getMesh(), [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, -k * (lo[0] + hi[0]) / 2, -k * lo[1], -k * (lo[2] + hi[2]) / 2, 1]);
  // Uzak modeller 30 piksel boyunda görünür: doku dikişlerini gözetmeyen kaba sadeleştirme hedef üçgen sayısına iner.
  if (coarse(name)) for (const p of nodes.flatMap((n) => n.getMesh().listPrimitives())) { const v = new Float32Array(p.getAttribute("POSITION").getArray()), [ix] = MeshoptSimplifier.simplifySloppy(new Uint32Array(p.getIndices().getArray()), v, 3, null, tris * 3, 1); p.getIndices().setArray(ix); }
  else await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, tris / before), error }));
  await doc.transform(
    textureCompress({ encoder: sharp, targetFormat: "webp", resize: [size, size], slots: /baseColor/, quality: 88 }), textureCompress({ encoder: sharp, targetFormat: "webp", resize: [other, other], slots: /normal|metallic|occlusion/, quality: 86 }),
    dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: "high" }));
  await io.write(`${OUT}/${name}.glb`, doc);
  console.log(name, hi.map((x, i) => ((x - lo[i]) * k).toFixed(1)).join("×"), "üçgen", Math.round(before), "→", Math.round(nodes.reduce((t, n) => t + n.getMesh().listPrimitives().reduce((q, p) => q + p.getIndices().getCount() / 3, 0), 0)), Math.round(statSync(`${OUT}/${name}.glb`).size / 1024) + "KB", nodes.length > 1 ? `${nodes.length} ağ` : "");
}));
