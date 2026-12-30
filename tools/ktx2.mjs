// Dokuları GPU biçimine (KTX2) çevirir: bellekte açılmadan durur, sıkıştırılmamış halin dörtte biri kadar yer tutar.
//   node tools/ktx2.mjs textures            art/webp/textures/*.webp → public/assets/textures/*.ktx2
//   node tools/ktx2.mjs models              art/webp/{pieces,hill}/*.glb → public/assets/{pieces,hill}/*.glb
//   node tools/ktx2.mjs try <ad> <e|u> <kalite> <çıktı>
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { encodeToKTX2 } from "ktx2-encoder";
import sharp from "sharp";

const [, , job, ...rest] = process.argv, SRC = "art/webp", OUT = "public/assets", kb = (n) => `${Math.round(n / 1024)}KB`;
const imageDecoder = async (b) => { const { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; };
/** ETC1S küçük dosya verir ve çoğu yüzeyde farkı görünmez; UASTC ince kabartmayı korur ama birkaç kat büyüktür. */
const options = (slot, mode, quality, flip) => ({
  imageDecoder, generateMipmap: true, isYFlip: flip, isPerceptual: slot === "color", isSetKTX2SRGBTransferFunc: slot === "color", isNormalMap: slot === "normal",
  ...(mode === "e" ? { isUASTC: false, qualityLevel: quality, compressionLevel: 2 } : { isUASTC: true, needSupercompression: true, enableRDO: true, rdoQualityLevel: quality, uastcLDRQualityLevel: 2 }),
});
const PLAN = { color: ["e", 230], normal: ["e", 255], arm: ["e", 170] };
/** Yükseklik haritasında basamak, bulutta renk halkası oluşmasın diye bu ikisi WebP kalır. */
const KEEP = ["relief-height", "clouds"];
const slotOf = (name) => (/normal/.test(name) ? "normal" : /arm|ao$/.test(name) ? "arm" : "color");
/** Kodlayıcı tek iş parçacıklıdır; dosyalar en çok beş süreçte yan yana işlenir. */
async function pool(kind, names) {
  const queue = [...names]; await Promise.all(Array.from({ length: 5 }, async () => { for (let n; (n = queue.shift()); ) await new Promise((ok, no) => spawn(process.execPath, [import.meta.filename, kind, n], { stdio: "inherit" }).on("exit", (c) => (c ? no(new Error(n)) : ok()))); }));
}
async function texture(name) {
  const slot = slotOf(name), out = await encodeToKTX2(new Uint8Array(readFileSync(`${SRC}/textures/${name}.webp`)), options(slot, ...PLAN[slot], true));
  writeFileSync(`${OUT}/textures/${name}.ktx2`, out); console.log(name, kb(statSync(`${SRC}/textures/${name}.webp`).size), "→", kb(out.length));
}
async function model(path) {
  const [{ NodeIO }, { ALL_EXTENSIONS, KHRTextureBasisu }, { listTextureSlots }, { MeshoptDecoder, MeshoptEncoder }] = await Promise.all([import("@gltf-transform/core"), import("@gltf-transform/extensions"), import("@gltf-transform/functions"), import("meshoptimizer")]);
  await MeshoptDecoder.ready; await MeshoptEncoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder }), doc = await io.read(`${SRC}/${path}`);
  for (const t of doc.getRoot().listTextures()) {
    const slots = listTextureSlots(t).join(), slot = /normal/i.test(slots) ? "normal" : /metallic|occlusion/i.test(slots) ? "arm" : "color";
    t.setImage(await encodeToKTX2(t.getImage(), options(slot, ...PLAN[slot], false))).setMimeType("image/ktx2");
  }
  for (const x of doc.getRoot().listExtensionsUsed()) if (x.extensionName === "EXT_texture_webp") x.dispose();
  doc.createExtension(KHRTextureBasisu).setRequired(true); mkdirSync(`${OUT}/${path.split("/")[0]}`, { recursive: true });
  await io.write(`${OUT}/${path}`, doc); console.log(path, kb(statSync(`${SRC}/${path}`).size), "→", kb(statSync(`${OUT}/${path}`).size));
}
if (job === "textures") await pool("texture", readdirSync(`${SRC}/textures`).filter((f) => f.endsWith(".webp")).map((f) => f.slice(0, -5)).filter((n) => !KEEP.includes(n)));
else if (job === "models") await pool("model", ["pieces", "hill"].flatMap((d) => readdirSync(`${SRC}/${d}`).filter((f) => f.endsWith(".glb")).map((f) => `${d}/${f}`)));
else if (job === "texture") await texture(rest[0]);
else if (job === "model") await model(rest[0]);
else if (job === "try") { const t = Date.now(), out = await encodeToKTX2(new Uint8Array(readFileSync(`${SRC}/textures/${rest[0]}.webp`)), options(slotOf(rest[0]), rest[1], +rest[2], true)); writeFileSync(rest[3], out); console.log(rest.slice(0, 3).join(" "), kb(out.length), `${Date.now() - t}ms`); }
