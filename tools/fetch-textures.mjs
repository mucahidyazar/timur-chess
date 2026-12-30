// Poly Haven (CC0) dokularını ve ortam ışığını indirir, WebP'ye çevirir.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const SETS = { table: ["dark_wooden_planks", "2k"], walnut: ["dark_wood", "2k"], travertine: ["marble_01", "2k"], frame: ["wood_table_worn", "2k"], stone: ["grey_plaster_02", "1k"] };
const HDRI = ["old_room", "1k"];
const out = "public/assets/textures", tmp = mkdtempSync(join(tmpdir(), "ph-"));
mkdirSync(out, { recursive: true });
const get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} ${u}`); return r; };
const files = async (id) => (await get(`https://api.polyhaven.com/files/${id}`)).json();
await Promise.all(Object.entries(SETS).map(async ([name, [id, res]]) => {
  const f = await files(id);
  await Promise.all([["Diffuse", "color", 86], ["nor_gl", "normal", 90], ["arm", "arm", 84]].map(async ([key, suffix, q]) => {
    const dst = join(out, `${name}-${suffix}.webp`);
    if (existsSync(dst)) return;
    const src = join(tmp, `${name}-${suffix}.jpg`);
    writeFileSync(src, Buffer.from(await (await get(f[key][res].jpg.url)).arrayBuffer()));
    execFileSync("cwebp", ["-quiet", "-q", String(q), src, "-o", dst]);
    console.log("OK", dst);
  }));
}));
const h = await files(HDRI[0]);
if (!existsSync(join(out, "room.hdr"))) writeFileSync(join(out, "room.hdr"), Buffer.from(await (await get(h.hdri[HDRI[1]].hdr.url)).arrayBuffer()));
