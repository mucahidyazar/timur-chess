import { ClampToEdgeWrapping, LinearFilter, NoColorSpace, RepeatWrapping, SRGBColorSpace, TextureLoader, type Texture } from "three";

const DIR = "/assets/textures/";
const loader = new TextureLoader();
async function load(name: string, srgb = false): Promise<Texture> {
  const t = await loader.loadAsync(`${DIR}${name}.webp`);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  t.anisotropy = 8;
  return t;
}
export interface PbrSet { map: Texture; normalMap: Texture; arm: Texture }
const set = async (name: string): Promise<PbrSet> => {
  const [map, normalMap, arm] = await Promise.all([load(`${name}-color`, true), load(`${name}-normal`), load(`${name}-arm`)]);
  return { map, normalMap, arm };
};
async function loadAll() {
  const [table, walnut, travertine, frame, stone, reliefNormal, reliefAo, reliefHeight, clouds] = await Promise.all([
    set("table"), set("walnut"), set("travertine"), set("frame"), set("stone"), load("relief-normal"), load("relief-ao"), load("relief-height"),
    load("clouds").then((t) => { t.wrapT = ClampToEdgeWrapping; t.minFilter = LinearFilter; t.generateMipmaps = false; t.anisotropy = 1; return t; }),
  ]);
  return { table, walnut, travertine, frame, stone, reliefNormal, reliefAo, reliefHeight, clouds };
}
export type Textures = Awaited<ReturnType<typeof loadAll>>;
let cache: Promise<Textures> | null = null;
/** Dokular sahneler arasında paylaşılır; bir kez yüklenir. */
export const loadTextures = () => (cache ??= loadAll().catch((e) => { cache = null; throw e; }));
