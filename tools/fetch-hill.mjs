// Menü tepesinin Poly Haven (CC0) varlıkları: gökyüzü, zemin dokuları, kayalar ve kuru ot. Ham dosyalar art/raw altına iner.
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import sharp from "sharp";
const RAW = "art/raw/ph", OUT = "public/assets/textures";
const get = async (u) => { const r = await fetch(u, { headers: { "User-Agent": "asset-fetch" } }); if (!r.ok) throw new Error(`${r.status} ${u}`); return r; };
const files = async (id) => (await get(`https://api.polyhaven.com/files/${id}`)).json();
const save = async (url, to) => { if (existsSync(to)) return; mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, Buffer.from(await (await get(url)).arrayBuffer())); console.log("OK", to); };
const TEX = { hill: ["dry_ground_rocks", "2k"], valley: ["dirt_aerial_03", "2k"] };
await Promise.all([
  ...Object.entries(TEX).map(async ([name, [id, res]]) => { const f = await files(id);
    await Promise.all([["Diffuse", "color", 86], ["nor_gl", "normal", 88], ["arm", "arm", 82]].map(async ([k, s, q]) => { const raw = join(RAW, `${name}-${s}.jpg`); await save(f[k][res].jpg.url, raw); await sharp(raw).webp({ quality: q }).toFile(join(OUT, `${name}-${s}.webp`)); })); }),
  (async () => { const f = await files("flamingo_pan"); await save(f.hdri["2k"].hdr.url, join(RAW, "sky.hdr")); })(),
  ...["rock_09", "namaqualand_boulder_03", "namaqualand_rocks_01", "grass_medium_02", "dry_branches_medium_01", "wooden_crate_01", "Barrel_01"].map(async (id) => { const g = (await files(id)).gltf["1k"].gltf; await save(g.url, join(RAW, id, `${id}.gltf`)); await Promise.all(Object.entries(g.include).map(([p, x]) => save(x.url, join(RAW, id, p)))); }),
]);
