import { DefaultLoadingManager, NoColorSpace, SRGBColorSpace, TextureLoader, type Texture, type WebGLRenderer } from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { asset } from "../game/asset.ts";

DefaultLoadingManager.setURLModifier((u) => (u.startsWith("/assets/") && !u.includes("?") ? asset(u.slice(8)) : u));
const ktx2 = new KTX2Loader().setTranscoderPath("/assets/basis/"), image = new TextureLoader();
export const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx2);
/** Sıkıştırılmış dokular ekran kartının tanıdığı biçime açılır; bu yüzden yüklemeden önce bir kez çağrılır. */
export const prepare = (r: WebGLRenderer) => void ktx2.detectSupport(r);
export async function texture(path: string, srgb = false): Promise<Texture> {
  const t: Texture = await (path.endsWith(".ktx2") ? ktx2 : image).loadAsync(`/assets/${path}`);
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace; t.anisotropy = 8;
  return t;
}
