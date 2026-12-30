import {
  BufferGeometry, CanvasTexture, Color, CylinderGeometry, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, LatheGeometry, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, TextureLoader, Vector2, Vector3, type Material, type Texture,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { isPawn, PROMOTES, sideOf, SQUARES, T, typeOf, type Position, type Side } from "../engine/board.ts";
import { worldX, worldZ } from "./layout.ts";
import type { Textures } from "./textures.ts";

export const ARMIES = ["timurid", "ottoman"] as const;
export const KINDS = ["king", "prince", "general", "vizier", "giraffe", "picket", "knight", "rook", "elephant", "camel", "engine", "pawn"] as const;
export type Kind = (typeof KINDS)[number];
const KIND: Record<number, Kind> = {
  [T.king]: "king", [T.prince]: "prince", [T.adventitious]: "king", [T.general]: "general", [T.vizier]: "vizier", [T.giraffe]: "giraffe",
  [T.picket]: "picket", [T.knight]: "knight", [T.rook]: "rook", [T.elephant]: "elephant", [T.camel]: "camel", [T.engine]: "engine",
};
export const kindOf = (t: number): Kind => KIND[t] ?? "pawn";
/** Piyonun madalyonunda, dönüşeceği taş görünür; piyonların piyonunda kendi simgesi. */
export const badgeKind = (t: number): Kind | null => (isPawn(t) ? kindOf(PROMOTES[t as keyof typeof PROMOTES] ?? 0) : null);
/** Kaide yarıçapı ve taşın kaide üstündeki yaklaşık boyu (tıklama için). */
const SHAPE: Record<Kind, [number, number]> = {
  king: [.405, 1.62], prince: [.37, 1.36], general: [.385, 1.44], vizier: [.38, 1.4], giraffe: [.41, 1.72], picket: [.42, 1.34], knight: [.42, 1.42],
  rook: [.4, 1.3], elephant: [.44, 1.3], camel: [.42, 1.4], engine: [.43, .9], pawn: [.33, 1.04],
};
/** Uzun gövdeli taşlar siluetleri okunsun diye hafif çapraz durur. */
const YAW: Partial<Record<Kind, number>> = { engine: .85, elephant: .5, camel: .42, giraffe: .5, picket: .4, knight: .3 };
const BASE_H = .19, CAP_PAWN = 11, CAP = 7;

export interface Model { geometry: BufferGeometry; material: Material; base: Matrix4 }
let models: Promise<Map<string, Model>> | null = null;
export function loadModels(progress: (done: number, total: number) => void = () => {}): Promise<Map<string, Model>> {
  if (models) return models;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), names = ARMIES.flatMap((a) => KINDS.map((k) => `${a}-${k}`));
  let done = 0;
  models = Promise.all(names.map(async (n): Promise<[string, Model]> => {
    const { scene } = await loader.loadAsync(`/assets/pieces/${n}.glb`);
    let mesh: Mesh | undefined; scene.updateMatrixWorld(true); scene.traverse((o) => { if (!mesh && (o as Mesh).isMesh) mesh = o as Mesh; });
    if (!mesh) throw new Error(`${n}: modelde ağ yok`);
    const material = mesh.material as MeshStandardMaterial;
    material.envMapIntensity = 1.1; for (const t of [material.map, material.normalMap]) if (t) t.anisotropy = 4;
    progress(++done, names.length);
    return [n, { geometry: mesh.geometry, material, base: mesh.matrixWorld.clone() }];
  })).then((e) => new Map(e)).catch((e) => { models = null; throw e; });
  return models;
}

/** Taşın kaba hacmi: ışının gövdeye gerçekten değip değmediği buradan okunur. Kenarı G hücrelik ızgara, hücre CELL birim. */
const G = 34, CELL = .06;
function volume({ geometry, base }: Model): Uint8Array {
  const grid = new Uint8Array(G * G * G), p = geometry.attributes.position, v = new Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(base); const x = Math.floor(v.x / CELL + G / 2), y = Math.floor(v.y / CELL), z = Math.floor(v.z / CELL + G / 2); if (x >= 0 && x < G && y >= 0 && y < G && z >= 0 && z < G) grid[(y * G + z) * G + x] = 1; }
  return grid;
}
const ease = (k: number) => (k < .5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Tüm taşlar: her ordu ve tür için bir örnekli ağ, ortak kaideler, temas gölgeleri ve piyon madalyonları. */
export class Pieces {
  readonly group = new Group();
  private meshes = new Map<string, { mesh: InstancedMesh; base: Matrix4; n: number; hot: InstancedBufferAttribute; grid: Uint8Array }>();
  /** Taşların ısısı: 1 altın (seçilebilir), -1 kızıl (alınabilir); üzerine gelince yumuşakça yanar, taş hafifçe kalkar. */
  private heat = new Map<number, number>();
  private body: InstancedMesh; private band: InstancedMesh; private blob: InstancedMesh; private badge: InstancedMesh;
  private cell = new InstancedBufferAttribute(new Float32Array(60), 1);
  private m = new Matrix4(); private q = new Quaternion(); private v = new Vector3(); private s = new Vector3(); private c = new Color(); private warmth = new Color();
  /** İzleyicinin oturduğu taraf; madalyonlar ona döner. Taşlar her zaman rakibe bakar. */
  facing: Side = 0;
  /** 0: üç boyutlu taşlar, 1: yerlerini düz simgelere bırakmış. */
  flat = 0;
  private latest: [Position, Position, number] | null = null;
  redraw() { if (this.latest) this.tween(...this.latest); }
  /** Son çizimde taşların yerleri; tıklama ve kıvılcımlar kullanır. */
  placed: { id: number; square: number; x: number; y: number; z: number; r: number; h: number; yaw: number; s: number; grid: Uint8Array }[] = [];

  constructor(models: Map<string, Model>, t: Textures, icons: Texture) {
    for (const [name, { geometry, material, base }] of models) {
      const mesh = new InstancedMesh(geometry, material, name.endsWith("pawn") ? CAP_PAWN : CAP);
      mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(DynamicDrawUsage); mesh.count = 0;
      const hot = new InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count), 1); hot.setUsage(DynamicDrawUsage); geometry.setAttribute("hot", hot);
      material.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float hot; varying float vHot;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvHot = hot;");
        s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vHot;").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\nfloat edge = pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 2.4); totalEmissiveRadiance += abs(vHot) * (vHot > 0. ? vec3(1.5, .88, .28) * edge + diffuseColor.rgb * vec3(.34, .27, .17) : vec3(2.2, .16, .08) * edge + diffuseColor.rgb * vec3(.4, .08, .05));"); };
      this.meshes.set(name, { mesh, base, n: 0, hot, grid: volume({ geometry, material, base }) }); this.group.add(mesh);
    }
    // Torna taş kaide; ortasındaki oyma kuşak ayrı bir şerittir.
    const p = [[0, 0], [1, 0], [1.02, .012], [1.02, .038], [.985, .052], [.955, .058], [.955, .128], [.985, .134], [1.0, .146], [1.0, .168], [.985, .182], [.955, BASE_H], [.6, BASE_H + .003], [0, BASE_H]];
    const lathe = new LatheGeometry(p.map(([a, b]) => new Vector2(a, b)), 56), uv = lathe.attributes.uv, pos = lathe.attributes.position;
    for (let i = 0; i < uv.count; i++) { // üst yüz düzlemsel, yan yüz sarmal doku alır
      const y = pos.getY(i); if (y > .17) uv.setXY(i, pos.getX(i) * .16 + .4, pos.getZ(i) * .16 + .4); else uv.setXY(i, uv.getX(i) * .9, y * .16 + .1);
    }
    const stone = new MeshStandardMaterial({ map: t.stone.map, normalMap: t.stone.normalMap, roughnessMap: t.stone.arm, aoMap: t.stone.arm, roughness: .95, normalScale: new Vector2(1.1, 1.1) });
    const ring = new CylinderGeometry(.968, .968, .072, 56, 1, true), ruv = ring.attributes.uv; ring.translate(0, .093, 0);
    for (let i = 0; i < ruv.count; i++) ruv.setX(i, ruv.getX(i) * 6);
    const carved = new MeshStandardMaterial({ normalMap: t.reliefNormal, normalScale: new Vector2(1.6, 1.6), aoMap: t.reliefAo, roughness: .82, map: t.reliefHeight });
    carved.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", "diffuseColor.rgb *= mix(.28, 1.25, smoothstep(.05, .8, texture2D(map, vMapUv).r));"); };
    const make = (g: BufferGeometry, mat: Material, shadow: boolean) => { const x = new InstancedMesh(g, mat, 60); x.castShadow = x.receiveShadow = shadow; x.frustumCulled = false; x.count = 0; x.instanceMatrix.setUsage(DynamicDrawUsage); this.group.add(x); return x; };
    this.body = make(lathe, stone, true); this.band = make(ring, carved, true); this.band.castShadow = false;
    const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d")!, g = x.createRadialGradient(64, 64, 20, 64, 64, 64);
    g.addColorStop(0, "rgba(0,0,0,.95)"); g.addColorStop(.62, "rgba(0,0,0,.72)"); g.addColorStop(.8, "rgba(0,0,0,.24)"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const blob = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.blob = make(blob, new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), false);
    this.blob.renderOrder = 1;
    // Piyon madalyonu: tunç levha üstünde dönüşeceği taşın kabartması.
    const plate = new CylinderGeometry(.128, .138, .026, 32).rotateX(Math.PI / 2); plate.setAttribute("cell", this.cell);
    const bronze = new MeshStandardMaterial({ metalness: .35, roughness: .6, envMapIntensity: .35 });
    bronze.onBeforeCompile = (s) => {
      s.uniforms.icons = { value: icons };
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float cell; varying vec3 vP; varying float vCell;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvP = position; vCell = cell;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D icons; varying vec3 vP; varying float vCell;")
        .replace("#include <color_fragment>", `#include <color_fragment>
          float mark = 0.; vec2 q = vP.xy / .212 + .5;
          if (vP.z > .012) { if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) mark = texture2D(icons, vec2((mod(vCell, 6.) + q.x) / 6., 1. - (floor(vCell / 6.) + 1. - q.y) / 2.)).a; float r = length(vP.xy); mark = max(mark, smoothstep(.108, .112, r) * (1. - smoothstep(.118, .122, r))); }
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .43, .2), mark);`)
        .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metalness * (1. - .55 * mark);");
    };
    this.badge = make(plate, bronze, false); this.badge.receiveShadow = true;
  }

  /** Isıları hedeflerine yaklaştırır; değişen varsa yeniden çizip true döner. */
  warm(goal: Map<number, number>, k: number): boolean {
    let changed = false; for (const id of new Set([...this.heat.keys(), ...goal.keys()])) { const g = goal.get(id) ?? 0, h = this.heat.get(id) ?? 0; if (h === g) { if (!g) this.heat.delete(id); continue; } const n = Math.abs(g - h) < .01 ? g : h + (g - h) * k; this.heat.set(id, n); changed = true; }
    if (changed) this.redraw(); return changed;
  }
  /** Işının ilk değdiği taş (gövde ya da kaide); yoksa null. */
  hit(o: Vector3, d: Vector3): { square: number; t: number } | null {
    let best: { square: number; t: number } | null = null; const A = d.x * d.x + d.z * d.z;
    for (const p of this.placed) {
      const x = o.x - p.x, z = o.z - p.z, B = x * d.x + z * d.z, C = x * x + z * z, wide = 1.02 * p.s, D = B * B - A * (C - wide * wide); if (D < 0) continue;
      const near = (-B - Math.sqrt(D)) / A, far = (-B + Math.sqrt(D)) / A, E = B * B - A * (C - p.r * p.r); let t = Infinity;
      if (E >= 0) { const a = (-B - Math.sqrt(E)) / A, b = (-B + Math.sqrt(E)) / A, top = (p.y + BASE_H * p.s - o.y) / d.y, y = o.y + d.y * a; if (y >= p.y && y <= p.y + BASE_H * p.s) t = a; else if (top > a && top < b) t = top; }
      const cos = Math.cos(p.yaw), sin = Math.sin(p.yaw), step = CELL * .6 * p.s;
      for (let q = Math.max(0, near); q < far && q < t; q += step) { const y = (o.y + d.y * q - p.y) / p.s - BASE_H; if (y < 0) break; if (y >= G * CELL) continue; const wx = (x + d.x * q) / p.s, wz = (z + d.z * q) / p.s, gx = Math.floor((wx * cos - wz * sin) / CELL + G / 2), gz = Math.floor((wx * sin + wz * cos) / CELL + G / 2); if (gx >= 0 && gx < G && gz >= 0 && gz < G && p.grid[(Math.floor(y / CELL) * G + gz) * G + gx]) { t = q; break; } }
      if (t < (best?.t ?? Infinity)) best = { square: p.square, t };
    }
    return best;
  }

  show(p: Position) { this.tween(p, p, 1); }

  /** a konumundan b konumuna k (0..1) kadar ilerlemiş anı çizer. Kaydırmalı açılış ile maç aynı yolu kullanır. */
  tween(a: Position, b: Position, k: number) {
    this.latest = [a, b, k]; for (const x of this.meshes.values()) x.n = 0;
    this.placed.length = 0;
    const from = new Map<number, number>(); for (let s = 0; s < SQUARES; s++) if (a.ids[s]) from.set(a.ids[s], s);
    const seen = new Set<number>(); let n = 0, w = 0;
    const put = (code: number, id: number, square: number, x: number, y: number, z: number, scale = 1, tilt = 0) => {
      const t = typeOf(code), side = sideOf(code), kind = kindOf(t), e = this.meshes.get(`${ARMIES[side]}-${kind}`)!, [r0, h] = SHAPE[kind];
      if (e.n >= e.mesh.instanceMatrix.count || n >= 60) return;
      const sunk = clamp01(this.flat * 1.7 - ((x + z + 12) / 24) * .7); if (sunk >= 1) return; scale *= 1 - sunk * sunk;
      const hot = this.heat.get(id) ?? 0; y += Math.abs(hot) * .075;
      const grow = t === T.adventitious ? .86 : 1, r = r0 * scale, yaw = (side ? 0 : Math.PI) + (YAW[kind] ?? 0) * (((id - 1) % 28) % 2 ? -1 : 1) + Math.sin(id * 12.9) * .06;
      this.q.setFromAxisAngle(this.v.set(1, 0, 0), tilt).multiply(new Quaternion().setFromAxisAngle(this.v.set(0, 1, 0), yaw));
      this.m.compose(this.v.set(x, y + BASE_H * scale, z), this.q, this.s.setScalar(scale * grow)).multiply(e.base);
      e.hot.setX(e.n, hot); e.mesh.setMatrixAt(e.n++, this.m);
      this.m.compose(this.v.set(x, y, z), this.q, this.s.set(r, scale, r));
      this.body.setMatrixAt(n, this.m); this.band.setMatrixAt(n, this.m);
      const royal = t <= 3, tone = side ? [.88, .84, .86] : [.64, .62, .65];
      const lit = 1 + Math.abs(hot) * .9; this.body.setColorAt(n, (royal ? this.c.setRGB(.95, .78, .5) : this.c.setRGB(tone[0], tone[1], tone[2])).multiply(this.warmth.setRGB(lit * (hot ? 1.1 : 1), hot < 0 ? 1 - hot * -.5 : lit, hot < 0 ? 1 - hot * -.55 : 1 + (lit - 1) * .4)));
      this.band.setColorAt(n, royal ? this.c.setRGB(.52, .33, .12) : side ? this.c.setRGB(.44, .39, .33) : this.c.setRGB(.33, .315, .29));
      const lift = clamp01(1 - y * .9), b = r * 1.34;
      this.blob.setMatrixAt(n, this.m.compose(this.v.set(x + y * .12, .004, z - y * .1), this.q.identity(), this.s.set(b * (.4 + .6 * lift), 1, b * (.4 + .6 * lift))));
      const mark = badgeKind(t);
      if (mark) {
        const f = this.facing ? -1 : 1;
        this.q.setFromAxisAngle(this.v.set(0, 1, 0), this.facing ? Math.PI : 0).multiply(new Quaternion().setFromAxisAngle(this.v.set(1, 0, 0), -.62));
        this.m.compose(this.v.set(x, y + .155 * scale, z + f * r * 1.05), this.q, this.s.setScalar(scale));
        this.badge.setMatrixAt(w, this.m); this.badge.setColorAt(w, side ? this.c.setRGB(.17, .018, .012) : this.c.setRGB(.012, .05, .05)); this.cell.setX(w++, KINDS.indexOf(mark));
      }
      n++;
      this.placed.push({ id, square, x, y, z, r, h: h * grow + BASE_H, yaw, s: scale * grow, grid: e.grid });
    };
    for (let s = 0; s < SQUARES; s++) {
      const id = b.ids[s]; if (!id) continue;
      seen.add(id);
      const o = from.get(id) ?? s;
      if (o === s || k >= 1) { put(k >= 1 ? b.board[s] : a.board[o], id, s, worldX(s), 0, worldZ(s)); continue; }
      const e = ease(clamp01(k)), x0 = worldX(o), z0 = worldZ(o), x1 = worldX(s), z1 = worldZ(s), d = Math.hypot(x1 - x0, z1 - z0);
      put(a.board[o], id, s, x0 + (x1 - x0) * e, Math.sin(e * Math.PI) ** .8 * Math.min(1.5, .55 + d * .16), z0 + (z1 - z0) * e, 1, Math.sin(e * Math.PI * 2) * -.07 * Math.sign(z1 - z0 || 1));
    }
    if (k < 1) for (const [id, s] of from) if (!seen.has(id)) { // alınan taş: vuruş anında devrilir ve kaybolur
      const f = clamp01((k - .66) / .34); put(a.board[s], id, s, worldX(s), -.1 * f, worldZ(s), 1 - f * f * .98, f * 1.1 * (sideOf(a.board[s]) ? -1 : 1));
    }
    for (const x of this.meshes.values()) { x.mesh.count = x.n; x.mesh.visible = x.n > 0; x.mesh.instanceMatrix.needsUpdate = true; x.hot.needsUpdate = true; }
    for (const x of [this.body, this.band, this.blob]) { x.count = n; x.instanceMatrix.needsUpdate = true; if (x.instanceColor) x.instanceColor.needsUpdate = true; }
    this.badge.count = w; this.badge.instanceMatrix.needsUpdate = true; if (this.badge.instanceColor) this.badge.instanceColor.needsUpdate = true; this.cell.needsUpdate = true;
  }
  dispose() { for (const x of this.meshes.values()) x.mesh.dispose(); for (const x of [this.body, this.band, this.blob, this.badge]) { x.geometry.dispose(); (x.material as Material).dispose(); x.dispose(); } }
}
/** Taş simgeleri: 6 × 2 hücrelik silüet atlası (KINDS sırası). */
export const loadIcons = async () => { const t = await new TextureLoader().loadAsync("/assets/icons.webp"); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t; };
