import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial,
  Box3, DataTexture, LinearFilter, MeshStandardMaterial, NoColorSpace, PlaneGeometry, PointLight, Points, Quaternion, RepeatWrapping, ShaderChunk, ShaderMaterial, Sphere, SplineCurve, SRGBColorSpace, TextureLoader, Vector2, Vector3, type Material, type Object3D, type Texture,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { Cloth } from "./cloth.ts";
import { SKY_GLSL, type Sky } from "./sky.ts";
import type { PbrSet, Textures } from "./textures.ts";

/** Ölçek: 1 metre 17 birim. Tahta (y = 0) masanın üstünde, tepe düzlüğü GROUND yüksekliğinde. */
export const GROUND = -13;
/** Otağın tepesinden sarkan fener: gecenin ana ışığı. tools/bake-hill.py aynı yeri kullanır. */
export const LAMP = new Vector3(0, 20, 0);
/** Tahtanın iki çapraz köşesindeki şamdanlar ve otağın dışındaki mangallar. */
export const CANDLES = [new Vector3(12.1, -.5, -6.9), new Vector3(-12.1, -.5, 6.9)], BRAZIERS = [new Vector3(-20, GROUND, 38), new Vector3(-20, GROUND, -38)];
/** Rüzgâr: Timur tarafından Bayezid tarafına, hafif izleyiciye doğru. */
export const WIND = new Vector3(.35, 0, -.94).normalize();
const SEAT = 16, PATCH = 70;
/** Ordugâh ateşlerinin ışık haritası bu kareyi örter (dünya x, z ve kenar). */
export const CAMP = [-4500, -4000, 8000] as const;

const smooth = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const WATER = -247;
/** İki ordunun arasından doğan güneşe doğru akan nehrin ekseni (z). */
const river = (x: number) => { const k = smooth(-350, -1500, x); return k * (75 * Math.sin(x * .0021 + .6) + 34 * Math.sin(x * .0047)) * (1 - .6 * smooth(-3000, -4600, x)); };
/** Arazi: düz tepe, dik yamaç, ortasından nehir geçen iki ordugâhın vadisi. */
export function height(x: number, z: number): number {
  const r = Math.hypot(x, z), a = Math.atan2(z, x), e = r / (1 + .13 * Math.sin(3 * a + 1) + .07 * Math.sin(5 * a));
  const bump = .25 * Math.sin(x * .21 + 1.3) * Math.sin(z * .17 + .4) + .12 * Math.sin(x * .53 + z * .41);
  const slope = smooth(56 + 22 * smooth(-.2, .6, x / (r + 1)), 640, e), roll = 13 * Math.sin(x * .0052 + 2) * Math.sin(z * .0061) + 6 * Math.sin(x * .016 + z * .011);
  const y = GROUND + bump - 222 * slope + slope * roll, bank = x < -200 ? (1 - smooth(34, 125, Math.abs(z - river(x)))) * smooth(-350, -900, x) : 0;
  return y + (WATER - 14 - y) * bank;
}
const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
/** Keskin sırtlı dağ gürültüsü: her katman bir öncekinin sırtında ayrıntılanır. */
const ridged = (x: number, y: number) => { let s = 0, a = .5, w = 1; for (let o = 0; o < 6; o++) { const n = (1 - Math.abs(noise(x, y) * 2 - 1)) ** 2 * w; s += n * a; w = Math.min(1, n * 1.8); a *= .5; x = x * 2.03 + 11.3; y = y * 2.03 + 5.7; } return s; };
/** Tohumlu rastgele sayı: sahne her açılışta aynı kurulur. */
const seeded = (s: number) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const tex = new TextureLoader();
const load = async (path: string, srgb = false) => { const t = await tex.loadAsync(path); t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace; t.anisotropy = 8; return t; };
const pbr = async (n: string): Promise<PbrSet> => { const [map, normalMap, arm] = await Promise.all([load(`/assets/textures/${n}-color.webp`, true), load(`/assets/textures/${n}-normal.webp`), load(`/assets/textures/${n}-arm.webp`)]); for (const t of [map, normalMap, arm]) t.wrapS = t.wrapT = RepeatWrapping; return { map, normalMap, arm }; };

const ARMY = ["timurid", "ottoman"] as const;
const MODELS = ["timur", "bayezid", "brazier", "canopy", "lantern", "candles", "citadel", "rock-a", "rock-b", "crate", ...ARMY.flatMap((a) => [`tent-${a}`, `tent-${a}-far`, ...["pawn", "knight", "picket", "camel", "elephant"].map((k) => `${a}-${k}-far`)])];
export type HillAssets = Awaited<ReturnType<typeof loadHill>>;
export async function loadHill(progress: () => void) {
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), models = new Map<string, Object3D>();
  const [hill, valley, carpet, lights] = await Promise.all([
    pbr("hill"), pbr("valley"), load("/assets/textures/carpet.webp", true), Promise.all(["ground", "timur", "bayezid"].map(async (n) => { const t = await load(`/assets/hill/${n}-light.webp`, true); t.flipY = n === "ground"; return t; })),
    ...MODELS.map(async (n) => { const g = await gltf.loadAsync(`/assets/hill/${n}.glb`); g.scene.updateMatrixWorld(true); models.set(n, g.scene); progress(); }),
  ]);
  return { hill, valley, carpet, lights, models };
}
export const HILL_STEPS = MODELS.length;

type Shader = { uniforms: Record<string, { value: unknown }>; vertexShader: string; fragmentShader: string };
/** Sancaklar: Timur'un üç halkalı damgası; Osmanlı'nın al zemin üstünde ak hilali (yıldız 1793'te eklendiği için yok). */
function flagTexture(army: number): Texture {
  const c = document.createElement("canvas"), W = c.width = 1024, H = c.height = 640, x = c.getContext("2d")!, rnd = seeded(army + 40); x.fillStyle = army ? "#8e1016" : "#12383c"; x.fillRect(0, 0, W, H);
  if (army) { // hilal: dış çap kumaş boyunun yarısından büyük, ağzı uca bakar
    const cx = W * .40, cy = H / 2, R = H * .30, r = R * .80; x.fillStyle = "#ece2cc"; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill(); x.globalCompositeOperation = "source-over"; x.fillStyle = "#8e1016"; x.beginPath(); x.arc(cx + R * .30, cy, r, 0, 7); x.fill();
  } else { x.strokeStyle = "#c49a50"; x.lineWidth = 10; x.strokeRect(30, 30, W - 60, H - 60); x.lineWidth = 32; for (const [cx, cy] of [[410, 236], [614, 236], [512, 412]]) { x.beginPath(); x.arc(cx, cy, 76, 0, 7); x.stroke(); } }
  // Dokuma: ince atkı ve çözgü, güneşte solma, etekte toz, kenarda dikiş.
  const im = x.getImageData(0, 0, W, H), d = im.data; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = (j * W + i) * 4, n = 1 + ((i % 3 === 0 ? -.07 : .02) + (j % 3 === 0 ? -.07 : .02)) + (rnd() - .5) * .10 + .07 * Math.sin(i * .011 + Math.sin(j * .017) * 2), f = (i / W) ** 3 * .16; for (let q = 0; q < 3; q++) d[k + q] = (d[k + q] * (1 - f) + [150, 128, 100][q] * f) * n; } x.putImageData(im, 0, 0);
  x.strokeStyle = "rgba(20,8,6,.35)"; x.lineWidth = 3; x.setLineDash([9, 6]); x.strokeRect(11, 11, W - 22, H - 22); const g = x.createLinearGradient(0, H * .6, 0, H); g.addColorStop(0, "rgba(120,95,66,0)"); g.addColorStop(1, "rgba(120,95,66,.30)"); x.fillStyle = g; x.fillRect(0, 0, W, H);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t;
}
function puffTexture(): Texture {
  const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d")!, rnd = seeded(5);
  for (let i = 0; i < 46; i++) { const a = rnd() * 7, d = rnd() * 34, px = 64 + Math.cos(a) * d, py = 64 + Math.sin(a) * d, r = 12 + rnd() * 20, g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, "rgba(255,255,255,.13)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
  return new CanvasTexture(c);
}

/** Menünün dünyası: tahtanın durduğu masa, iki hükümdar, tepe, vadi, ordugâhlar ve fırtına. */
export class Hill {
  readonly group = new Group();
  /** Vadideki ordugâhlar; tepeden bakan maç kamerası görmediği için o sırada çizilmez. */
  private valley = new Group();
  /** Menünün arkasında kalan ordugâhlar: yalnız kamera o yana dönünce çizilir. */
  private rear = new Group();
  private time = { value: 0 }; private pixels = { value: 1 }; private storm = { value: 1 }; private roof = { value: 1 };
  /** Ordugâh ateşlerinin yere düşen ışığı: vadiye yukarıdan bakan tek kanallı harita. */
  readonly glow: DataTexture; private hearths: [number, number, number, number][] = []; private canopy: Mesh[] = [];
  private kings: { mesh: Object3D; z: number; fade: { value: number } }[] = [];
  private lights: { light: PointLight; power: number }[] = [];
  private sky: Sky;

  constructor(t: Textures, a: HillAssets, lite: boolean, sky: Sky) {
    this.sky = sky; this.glow = new DataTexture(new Uint8Array(1024 * 1024 * 4), 1024, 1024); this.glow.minFilter = this.glow.magFilter = LinearFilter;
    this.table(t); this.terrain(a); this.mountains(a); this.rulers(a); this.pavilion(a); this.camps(a, lite); this.group.add(this.valley); this.valley.add(this.rear); this.water(); this.citadel(a); this.flags(t); this.fires(lite); this.grass(lite); this.grit(lite);
  }
  /** Pişmiş ışık haritası: kırmızı göğe açıklık, yeşil fenerin, mavi güneşin sekmeleri. Günün saatine göre karışır. */
  private baked(s: Shader) {
    Object.assign(s.uniforms, { uLamp: this.sky.u.lamp, uSun: this.sky.u.sunPower, uTone: this.sky.u.lightColor });
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uLamp, uSun; uniform vec3 uTone;").replace("#include <lights_fragment_maps>", ShaderChunk.lights_fragment_maps
      .replace("lightMapTexel.rgb * lightMapIntensity", "PI * (vec3(1., .66, .36) * lightMapTexel.g * uLamp + uTone * vec3(1., .82, .62) * lightMapTexel.b * uSun / 7.)")
      .replace("irradiance += getIBLIrradiance( geometryNormal );", "irradiance += getIBLIrradiance( geometryNormal ) * lightMapTexel.r;"));
  }
  /** Vadidekilere ateş ışığı düşürür; çadırlar ayrıca içeriden ışır. */
  private lit(m: MeshStandardMaterial, tent = false) {
    m.customProgramCacheKey = () => `vadi${tent}`;
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { fires: { value: this.glow }, uLamp: this.sky.u.lamp, time: this.time });
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW; varying vec4 vI;").replace("#include <project_vertex>", "#include <project_vertex>\nvW = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz; vI = vec4(instanceMatrix[3].xyz, length(instanceMatrix[1].xyz));");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nuniform sampler2D fires; uniform float uLamp, time; varying vec3 vW; varying vec4 vI;`).replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        float f = texture2D(fires, (vW.xz - vec2(${CAMP[0]}., ${CAMP[1]}.)) / ${CAMP[2]}.).r, up = max(vW.y - vI.y, 0.); f *= f; totalEmissiveRadiance += diffuseColor.rgb * vec3(2.3, .92, .26) * f * uLamp * exp(-up / 60.);
        ${tent ? `float id = fract(sin(dot(vI.xz, vec2(12.9898, 78.233))) * 43758.5453), on = smoothstep(.56, .62, id), k = up / (58. * vI.w); totalEmissiveRadiance += (diffuseColor.rgb * vec3(1.9, .80, .25) + vec3(.045, .015, .003)) * on * (.45 + .75 * fract(id * 7.3)) * uLamp * exp(-k * k * 5.5) * (.35 + .65 * smoothstep(0., .16, k)) * (.92 + .08 * sin(time * (5. + id * 6.) + id * 40.));` : ""}`); };
  }
  private table(t: Textures) {
    const map = (s: PbrSet, c: Color) => new MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, roughnessMap: s.arm, color: c, roughness: .85, normalScale: new Vector2(1.5, 1.5), envMapIntensity: .7 });
    const wood = map(t.frame, new Color(.5, .46, .43)), leg = new LatheGeometry(new SplineCurve([[0, 0], [1.25, 0], [1.3, .5], [.95, .9], [.75, 1.6], [1.15, 2.6], [1.25, 3.4], [.8, 4.4], [.7, 6.2], [1.05, 7.2], [1.2, 7.9], [.85, 8.5], [1.15, 9.2], [1.15, 11.7], [0, 11.7]].map(([x, y]) => new Vector2(x, y))).getPoints(90), 28);
    const add = (g: BufferGeometry, x: number, y: number, z: number) => { const m = new Mesh(g, wood); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; this.group.add(m); };
    for (const x of [-12.8, 12.8]) for (const z of [-8.6, 8.6]) add(leg, x, GROUND, z);
    for (const z of [-8.9, 8.9]) add(new BoxGeometry(24, 1.5, .7), 0, -2.1, z); for (const x of [-12.9, 12.9]) add(new BoxGeometry(.7, 1.5, 16), x, -2.1, 0);
  }
  private terrain(a: HillAssets) {
    const rings = 230, seg = 300, pos: number[] = [0, height(0, 0), 0], idx: number[] = [];
    for (let i = 1; i <= rings; i++) { const r = 1.6 * i + 8.5 * (Math.exp((i / rings) * 7) - 1); for (let j = 0; j < seg; j++) { const an = (j / seg) * Math.PI * 2, x = Math.cos(an) * r, z = Math.sin(an) * r; pos.push(x, height(x, z), z); } }
    for (let j = 0; j < seg; j++) idx.push(0, 1 + ((j + 1) % seg), 1 + j);
    for (let i = 0; i < rings - 1; i++) for (let j = 0; j < seg; j++) { const p = 1 + i * seg + j, q = 1 + i * seg + ((j + 1) % seg); idx.push(p, q, p + seg, q, q + seg, p + seg); }
    const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); g.computeVertexNormals();
    const uv = new Float32Array((pos.length / 3) * 2), uv1 = new Float32Array(uv.length); for (let i = 0; i < pos.length / 3; i++) { uv[i * 2] = pos[i * 3] / 34; uv[i * 2 + 1] = pos[i * 3 + 2] / 34; uv1[i * 2] = pos[i * 3] / (2 * PATCH) + .5; uv1[i * 2 + 1] = .5 - pos[i * 3 + 2] / (2 * PATCH); }
    g.setAttribute("uv", new BufferAttribute(uv, 2)); g.setAttribute("uv1", new BufferAttribute(uv1, 2));
    const light = a.lights[0]; light.channel = 1;
    const m = new MeshStandardMaterial({ map: a.hill.map, normalMap: a.hill.normalMap, roughness: 1, normalScale: new Vector2(1.3, 1.3), lightMap: light, lightMapIntensity: Math.PI, color: new Color(.80, .75, .67) });
    m.onBeforeCompile = (s) => { this.baked(s);
      s.uniforms.far = { value: a.valley.map }; s.uniforms.fires = { value: this.glow }; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvW = position;");
      // Yakında çakıllı toprak, uzakta havadan toprak; iki ayrı ölçek ve geniş lekeler tekrarı saklar. Düzlükler ve nehir boyu yeşerir.
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D far, fires; varying vec3 vW;").replace("#include <map_fragment>", `float dist = length(vW.xz); vec3 near1 = texture2D(map, vMapUv).rgb, near2 = texture2D(map, vMapUv * .31 + .37).rgb;
        vec3 wide = texture2D(far, vW.xz / 420.).rgb; float patchy = texture2D(far, vW.xz / 2900. + .2).r, patch2 = texture2D(far, vW.zx / 760.).g;
        vec3 ground = mix(mix(near1, near2, .42), mix(wide, texture2D(far, vW.zx / 1130.).rgb, .5) * vec3(1.05, .95, .8), smoothstep(90., 620., dist));
        float green = smoothstep(.16, .36, patchy * .6 + patch2 * .5) * smoothstep(70., 420., dist) * .9 + .22; float l = dot(ground, vec3(.3, .6, .1)); ground = mix(vec3(l), ground, .62); ground = mix(ground, l * vec3(.80, 1.04, .40), green);
        float wet = smoothstep(${WATER + 16}., ${WATER + 1}., vW.y); ground *= mix(1., .42, wet) * mix(.72, 1.25, smoothstep(.18, .5, patchy)); diffuseColor.rgb *= ground;`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\nfloat f = texture2D(fires, (vW.xz - vec2(${CAMP[0]}., ${CAMP[1]}.)) / ${CAMP[2]}.).r; totalEmissiveRadiance += diffuseColor.rgb * vec3(3., 1.15, .3) * f * f * uLamp;`); };
    const mesh = new Mesh(g, m); mesh.receiveShadow = true; mesh.frustumCulled = false; this.group.add(mesh);
    // Halı: kenarları toprağa uyar, aynı pişmiş ışığı alır.
    const cw = 50, cd = 66, c = new PlaneGeometry(cd, cw, 60, 44).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), p = c.attributes.position, u1 = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, height(x, z) + .16 + .12 * Math.sin(x * .9 + z * .3) * Math.sin(z * .55)); u1[i * 2] = x / (2 * PATCH) + .5; u1[i * 2 + 1] = .5 - z / (2 * PATCH); }
    c.setAttribute("uv1", new BufferAttribute(u1, 2)); c.computeVertexNormals();
    const cm = new MeshStandardMaterial({ map: a.carpet, roughness: 1, lightMap: light, lightMapIntensity: Math.PI, bumpMap: a.carpet, bumpScale: 1.5 }); cm.onBeforeCompile = (s) => this.baked(s); const rug = new Mesh(c, cm); rug.receiveShadow = true; this.group.add(rug);
    // Taşlar: düzlükte seyrek, yamaçta sık.
    const rnd = seeded(11), list: { m: Matrix4; big: boolean }[] = [];
    for (let i = 0; i < 230; i++) { const an = rnd() * 6.283, r = 42 + rnd() ** 1.7 * 420, x = Math.cos(an) * r, z = Math.sin(an) * r, k = (.09 + rnd() ** 4 * .78) * (r > 85 ? 1.35 : .7), big = rnd() < .35 && k < .42 && (r > 150 || x < -40); if ((x > 24 && r < 230 || Math.abs(z) < 48 && Math.abs(x) < 44 || x < 0 && Math.abs(z) < 1.1 * -x + 25) && k > .16) continue; list.push({ big, m: place(x, height(x, z) - k * (big ? 6.5 : 2), z, rnd() * 7, k, (rnd() - .5) * .25) }); }
    this.instances(a.models.get("rock-a")!, list.filter((l) => !l.big && Math.hypot(l.m.elements[12] - 5, l.m.elements[14] - 111) > 9).map((l) => l.m), true); this.instances(a.models.get("rock-b")!, list.filter((l) => l.big).map((l) => l.m), true);
    this.instances(a.models.get("crate")!, [place(-40, height(-40, -46), -46, .5, 1.1), place(-42, height(-42, -47) + 10.2, -47, .9, .8), place(-37, height(-37, 51), 51, 1.9, .8)], true);
  }
  /** Bir modelin bütün parçalarını aynı yerleşimlerle örnekler. */
  private instances(src: Object3D, list: Matrix4[], shadow: boolean, tint?: Color[], into = this.group) {
    if (!list.length) return;
    src.traverse((o) => { const m = o as Mesh; if (!m.isMesh) return; const i = new InstancedMesh(m.geometry, m.material, list.length), q = new Matrix4(); list.forEach((p, k) => { i.setMatrixAt(k, q.multiplyMatrices(p, m.matrixWorld)); if (tint) i.setColorAt(k, tint[k]); }); i.castShadow = i.receiveShadow = shadow; i.computeBoundingSphere(); into.add(i); });
  }
  private rulers(a: HillAssets) {
    (["timur", "bayezid"] as const).forEach((n, i) => {
      const mesh = a.models.get(n)!, side = i ? -1 : 1, fade = { value: 1 }; mesh.position.set(0, GROUND + .3, SEAT * side); mesh.rotation.y = side * Math.PI / 2;
      mesh.traverse((o) => { const m = o as Mesh; if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; const mat = m.material as MeshStandardMaterial; mat.lightMap = a.lights[i + 1]; mat.lightMapIntensity = Math.PI; for (const x of [mat.map, mat.normalMap]) if (x) x.anisotropy = 8;
        mat.customProgramCacheKey = () => n; mat.onBeforeCompile = (s) => { this.baked(s); s.uniforms.fade = fade; s.uniforms.time = this.time;
          // Soluk alma ve rüzgârda kıpırdayan etekler; kamera içinden geçerken benek benek kaybolur.
          s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float time;").replace("#include <begin_vertex>", `#include <begin_vertex>
            float up = position.y / 25.5; transformed += normal * sin(time * 1.35 + ${i}.8) * .045 * smoothstep(.42, .6, up) * smoothstep(.82, .7, up);
            transformed += normal * (sin(time * 5.3 + position.x * 1.1 + position.y * .8) + sin(time * 8.1 + position.z * 1.7)) * .05 * smoothstep(.36, .12, up) * smoothstep(.04, .12, up);`);
          s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float fade;").replace("#include <map_fragment>", "if (fade < .995 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) >= fade) discard;\n#include <map_fragment>"); };
      });
      this.kings.push({ mesh, z: SEAT * side, fade }); this.group.add(mesh);
    });
    for (const at of BRAZIERS) { const b = a.models.get("brazier")!.clone(); b.position.set(at.x, height(at.x, at.z) + .1, at.z); b.scale.setScalar(1.15); b.traverse((o) => { o.castShadow = o.receiveShadow = true; }); this.group.add(b); this.lamp(at.x, GROUND + 14, at.z, 1100); }
  }
  private lamp(x: number, y: number, z: number, power: number) { const light = new PointLight(new Color(1, .46, .15), power, power > 500 ? 130 : 34, 2); light.position.set(x, y, z); this.lights.push({ light, power }); this.group.add(light); }
  /** Otağ, tepesinden sarkan fener ve masadaki şamdanlar. */
  private pavilion(a: HillAssets) {
    const src = a.models.get("canopy")!, root = new Group(); root.position.y = GROUND; root.scale.set(1.3, 1.1, 1.62);
    src.traverse((o) => { const m = o as Mesh; if (!m.isMesh) return; const mat = m.material as MeshStandardMaterial; mat.side = DoubleSide; mat.map!.anisotropy = 8;
      mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, { fade: this.roof, uLamp: this.sky.u.lamp, uSun: this.sky.u.sunPower, uTone: this.sky.u.lightColor }); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;").replace("#include <project_vertex>", "#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.)).xyz;");
        // Kumaş ışığı geçirir: gece fener içini, gündüz güneş tepesini aydınlatır.
        s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float fade, uLamp, uSun; uniform vec3 uTone; varying vec3 vW;").replace("#include <map_fragment>", "if (fade < .995 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) >= fade) discard;\n#include <map_fragment>")
          .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\nvec3 toLamp = vW - vec3(0., ${LAMP.y}., 0.); float cloth = smoothstep(23., 28., vW.y); totalEmissiveRadiance += diffuseColor.rgb * (vec3(1., .62, .3) * uLamp * 300. / (dot(toLamp, toLamp) + 60.) * (gl_FrontFacing ? .34 : 1.) + uTone * uSun * .10) * cloth;`); };
      m.updateWorldMatrix(true, false); const g = m.geometry, p = g.attributes.position, ix = g.index!, all: number[] = [], post: number[] = [], v = new Vector3(), world = m.matrixWorld.clone();
      const in_ = (i: number) => v.fromBufferAttribute(p, i).applyMatrix4(world);
      // Modelin bir direği yarım gelmiş: karşı köşedeki sağlam direk yarım tur döndürülüp onun yerine konur.
      for (let i = 0; i < ix.count; i += 3) { const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; in_(t[0]); const low = v.y < 32; if (low && v.x > 0 && v.z < 0) continue; all.push(...t); if (low && v.x < 0 && v.z > 0) post.push(...t); }
      const add = (index: number[], turn: number) => { const n = new BufferGeometry(); for (const [k, x] of Object.entries(g.attributes)) n.setAttribute(k, x); n.setIndex(index); const q = new Mesh(n, mat); q.applyMatrix4(world); const h = new Group(); h.rotation.y = turn; h.add(q); root.add(h); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; this.canopy.push(q); };
      add(all, 0); add(post, Math.PI); });
    this.group.add(root);
    const lantern = a.models.get("lantern")!; lantern.position.set(0, LAMP.y - 3.4, 0); lantern.scale.setScalar(1.15); lantern.traverse((o) => { const m = o as Mesh; if (!m.isMesh) return; const mat = m.material as MeshStandardMaterial; this.canopy.push(m);
      mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uLamp: this.sky.u.lamp, fade: this.roof }); s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uLamp, fade;").replace("#include <map_fragment>", "if (fade < .5) discard;\n#include <map_fragment>").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += (vec3(9., 4.2, 1.1) * smoothstep(.12, .42, diffuseColor.r - diffuseColor.b) + diffuseColor.rgb * vec3(.7, .36, .12)) * uLamp;"); }; });
    const chain = new Mesh(new CylinderGeometry(.09, .09, 30, 5).translate(0, LAMP.y + 19.5, 0), new MeshStandardMaterial({ color: 0x3a2c18, metalness: .8, roughness: .5 })); this.canopy.push(chain); this.group.add(lantern, chain); this.hearths.push([0, LAMP.y + .6, 0, -2]);
    CANDLES.forEach((at, i) => { const c = a.models.get("candles")!.clone(), tips = [new Vector3(0, -9, 0), new Vector3(0, -9, 0), new Vector3(0, -9, 0)]; c.position.copy(at); c.rotation.y = i * Math.PI + .5; c.updateMatrixWorld(true); this.group.add(c);
      c.traverse((o) => { const m = o as Mesh; if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; const p = m.geometry.attributes.position, v = new Vector3(), inv = c.matrixWorld.clone().invert(); for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k).applyMatrix4(m.matrixWorld).applyMatrix4(inv); const w = v.z > .55 ? 0 : v.z < -.55 ? 1 : 2; if (v.y > tips[w].y && Math.hypot(v.x, v.z) < 1.7) tips[w].copy(v); } });
      for (const p of tips) { p.applyMatrix4(c.matrixWorld); this.hearths.push([p.x, p.y, p.z, -1]); } this.lamp(at.x * .93, 5, at.z * .9, 46); });
  }
  /** Ufuktaki sıradağlar: güneşin doğduğu yerde alçalan bir geçit, tepelerde kar. */
  private mountains(a: HillAssets) {
    const seg = 1500, rows = 84, pos: number[] = [], idx: number[] = [], H = (x: number, z: number) => {
      const r = Math.hypot(x, z), at = Math.atan2(z, x), an = Math.abs(Math.PI - Math.abs(at)), west = Math.abs(at), k = (r - 3900) / 5600, wx = x + 260 * (noise(x / 900, z / 900) - .5), wz = z + 260 * (noise(x / 900 + 7, z / 900 + 3) - .5), n = ridged(wx / 1900 + 4, wz / 1900 + 9), fine = ridged(wx / 310, wz / 310 + 2);
      return smooth(0, .5, k) * (.34 + .66 * smooth(.12, .7, an)) * (.42 + .58 * smooth(.45, 1.1, west)) * (70 + 1120 * n ** 1.35 + 170 * (fine - .4) * (.35 + n) + 34 * (ridged(wx / 95, wz / 95) - .4)) * (1 - .35 * smooth(.8, 1, k)); };
    for (let i = 0; i <= rows; i++) for (let j = 0; j < seg; j++) { const an = (j / seg) * Math.PI * 2, r = 3900 + 5600 * (i / rows), x = Math.cos(an) * r, z = Math.sin(an) * r; pos.push(x, -240 + H(x, z), z); }
    for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const p = i * seg + j, q = i * seg + ((j + 1) % seg); idx.push(p, q, p + seg, q, q + seg, p + seg); }
    const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); g.computeVertexNormals();
    const mat = new MeshStandardMaterial({ roughness: 1 }); mat.onBeforeCompile = (s) => { s.uniforms.far = { value: a.valley.map }; s.uniforms.rock = { value: a.hill.map }; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW, vN;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvW = position; vN = normal;");
      // Kaya, bozkır otu ve kar eğime göre dağılır; ince pütür dokudan, eğim değişimi ışığı kırar.
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D far, rock; varying vec3 vW, vN;").replace("#include <map_fragment>", `vec3 nn = normalize(vN), tw = abs(nn); tw /= tw.x + tw.y + tw.z;
        vec3 a1 = texture2D(rock, vW.zy / 520.).rgb * tw.x + texture2D(rock, vW.xz / 520.).rgb * tw.y + texture2D(rock, vW.xy / 520.).rgb * tw.z, a2 = texture2D(far, vW.xz / 1500.).rgb; float gy = dot(a1, vec3(.3, .6, .1)), b2 = dot(a2, vec3(.3, .6, .1)), h = vW.y + 240.;
        vec3 stone = mix(vec3(gy), a1, .35) * vec3(.92, .88, .86) * (.55 + 1.5 * b2), turf = vec3(.185, .175, .095) * (.45 + 2.2 * b2); float steep = smoothstep(.93, .74, nn.y + (gy - .35) * .35);
        vec3 c0 = mix(turf, stone, clamp(steep + smoothstep(260., 560., h + (b2 - .35) * 500.), 0., 1.)); float snow = smoothstep(430., 640., h + (b2 - .35) * 180. + (nn.y - .7) * 380.) * smoothstep(.52, .74, nn.y + (b2 - .35) * .4); diffuseColor.rgb = mix(c0, vec3(.80, .84, .90), snow);`)
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nvec3 dx_ = dFdx(vW), dy_ = dFdy(vW); float gx_ = dFdx(gy), gy_ = dFdy(gy); vec3 r1_ = cross(dy_, nn), r2_ = cross(nn, dx_); float dt_ = dot(dx_, r1_); normal = normalize((viewMatrix * vec4(normalize(abs(dt_) * nn - sign(dt_) * (gx_ * r1_ + gy_ * r2_) * 46. * smoothstep(46., 6., length(dx_) + length(dy_))), 0.)).xyz);"); };
    // On iki dilim: ekrana girmeyen dağ çizilmez.
    const n = seg / 12; for (let q = 0; q < 12; q++) { const cut: number[] = []; for (let i = 0; i < rows; i++) for (let k = (i * seg + q * n) * 6; k < (i * seg + (q + 1) * n) * 6; k++) cut.push(idx[k]); const part = new BufferGeometry(); for (const [k, x] of Object.entries(g.attributes)) part.setAttribute(k, x); part.setIndex(cut); const box = new Box3(), v = new Vector3(); for (const c of cut) box.expandByPoint(v.fromBufferAttribute(g.attributes.position, c)); part.boundingSphere = box.getBoundingSphere(new Sphere()); this.valley.add(new Mesh(part, mat)); }
  }
  /** Nehir göğü ve kıyıdaki ateşleri yansıtır; güneş doğarken altın bir şeride döner. */
  private water() {
    const n = 150, pos: number[] = [], idx: number[] = []; for (let i = 0; i <= n; i++) { const x = -560 - (i / n) ** 1.4 * 6900, z = river(x); pos.push(x, WATER, z - 118, x, WATER, z + 118); if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx);
    const m = new Mesh(g, new ShaderMaterial({ side: DoubleSide, uniforms: { ...this.sky.u, time: this.time, fires: { value: this.glow } }, vertexShader: "varying vec3 vW; void main() { vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: `varying vec3 vW; uniform sampler2D fires; uniform float time, lamp, sunPower; uniform vec3 lightColor; ${SKY_GLSL}
        float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + 1.), f.x), f.y); }
        void main() { vec3 v = vW - cameraPosition; float d = length(v); v /= d; vec2 p = vW.xz / vec2(15., 5.5); p.x += time * .6; float e = .034 * (1. - smoothstep(700., 3600., d) * .88);
          vec3 n = normalize(vec3((vn(p + vec2(.3, 0.)) - vn(p - vec2(.3, 0.)) + .5 * (vn(p * 2.7 + 3.) - vn(p * 2.7 + vec2(3.6, 3.)))) * e * 1.6, 1., (vn(p + vec2(0., .3)) - vn(p - vec2(0., .3))) * e)); vec3 r = reflect(v, n); r.y = abs(r.y) + .004;
          float fr = .06 + .94 * pow(1. - max(dot(-v, n), 0.), 4.); vec3 c = mix(low * vec3(.05, .09, .11), skyColor(normalize(r)), clamp(fr, 0., 1.)); c += lightColor * sunPower * pow(max(dot(r, sunDir), 0.), 420.) * 1.6;
          float f = 0.; for (int i = 0; i < 5; i++) { float k = float(i) * 26.; f = max(f, max(texture2D(fires, (vW.xz + vec2(-k, k * .8) - vec2(${CAMP[0]}., ${CAMP[1]}.)) / ${CAMP[2]}.).r, texture2D(fires, (vW.xz - vec2(k, k * .8) - vec2(${CAMP[0]}., ${CAMP[1]}.)) / ${CAMP[2]}.).r) * (1. - k / 190.)); } c += vec3(.9, .34, .08) * f * f * lamp * (.35 + 1.1 * vn(p * vec2(.8, 2.2)));
          gl_FragColor = vec4(c, 1.); }` })); m.frustumCulled = false; this.valley.add(m);
  }
  /** Ankara Kalesi: ufukta, doğan güneşin önünde siluet; geceleri pencerelerinde ışık. */
  private citadel(a: HillAssets) {
    const c = a.models.get("citadel")!; c.position.set(-3700, -275, 640); c.rotation.y = -.35; c.scale.set(1.25, 1.12, 1.25); this.valley.add(c); c.updateMatrixWorld(true);
    c.traverse((o) => { const m = o as Mesh; if (!m.isMesh) return; const mat = m.material as MeshStandardMaterial; mat.color.setRGB(.92, .86, .78); const p = m.geometry.attributes.position, v = new Vector3(), w = new Vector3(), rnd = seeded(77), nm = m.geometry.attributes.normal, spots: number[] = [];
      for (let k = 0; k < 6000 && spots.length < 34 * 3; k++) { const i = Math.floor(rnd() * p.count); v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); w.fromBufferAttribute(nm, i).transformDirection(m.matrixWorld); if (v.y < 10 || w.x < .5 || Math.abs(w.y) > .3) continue; let near = false; for (let q = 0; q < spots.length; q += 3) if (Math.hypot(spots[q] - v.x, spots[q + 1] - v.y, spots[q + 2] - v.z) < 34) near = true; if (!near) spots.push(v.x + 4, v.y, v.z); }
      const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(new Float32Array(spots), 3)); const pts = new Points(g, new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { lamp: this.sky.u.lamp, pixels: this.pixels, time: this.time }, vertexShader: "uniform float pixels, time; varying float vF; void main() { vF = .8 + .2 * sin(time * 3. + position.z); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); gl_PointSize = max(2.5, pixels * 20. / gl_Position.w); }",
        fragmentShader: "uniform float lamp; varying float vF; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(2.4, 1.05, .3) * (smoothstep(.5, .0, d) + .18 * smoothstep(1., 0., d)) * vF * lamp, 1.); }" })); pts.frustumCulled = false; this.valley.add(pts); });
  }
  private camps(a: HillAssets, lite: boolean) {
    const rnd = seeded(1402), shade: Matrix4[] = [];
    for (const n of ARMY) for (const [k, src] of a.models) if (k.startsWith(`${n}-`) || k.startsWith(`tent-${n}`)) src.traverse((o) => { const m = o as Mesh; if (m.isMesh) this.lit(m.material as MeshStandardMaterial, k.startsWith("tent")); });
    /** Nesnenin yere değdiği yerde yumuşak karartı. */
    const shadow = (x: number, y: number, z: number, w: number) => { shade.push(new Matrix4().compose(new Vector3(x, y + .8, z), new Quaternion(), new Vector3(w * 1.5, 1, w * 1.5))); };
    ARMY.forEach((army, i) => {
      const side = i ? -1 : 1, face = i ? 0 : Math.PI, near: Matrix4[] = [], far: Matrix4[] = [], tn: Color[] = [], tf: Color[] = [], taken: [number, number][] = [], groups: Record<string, Matrix4[]> = { pawn: [], knight: [], picket: [], camel: [], elephant: [] };
      for (let k = 0; k < 1400 && taken.length < (lite ? 95 : 150); k++) {
        const x = -(640 + rnd() ** 1.35 * 3300), z = river(x) + side * (250 + rnd() * (330 + -x * .40)); if (taken.some(([p, q]) => Math.hypot(p - x, q - z) < 122)) continue; taken.push([x, z]);
        const s = .72 + rnd() * .5, y = height(x, z), m = place(x, y - 2, z, rnd() * 6.3, s), c = new Color().setScalar(.72 + rnd() * .34); if (x > -1050) { near.push(m); tn.push(c); } else { far.push(m); tf.push(c); } shadow(x, y, z, 84 * s); if (rnd() < (lite ? .4 : .62)) { const an = rnd() * 6.3, fx = x + Math.cos(an) * 74, fz = z + Math.sin(an) * 74; this.hearths.push([fx, height(fx, fz) + 1, fz, .75 + rnd() * .5]); }
        for (let n = 0; n < (lite ? 2 : 4); n++) { const an = rnd() * 6.3, d = 62 + rnd() * 40, px = x + Math.cos(an) * d, pz = z + Math.sin(an) * d, kind = rnd() < .78 ? "pawn" : rnd() < .7 ? "picket" : "camel"; groups[kind].push(place(px, height(px, pz), pz, rnd() * 6.3, 1)); }
      }
      // Saflar: iki ordu vadinin ortasında karşı karşıya durur.
      const block = (kind: string, cx: number, cz: number, rows: number, cols: number, gap: number) => { for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const x = cx + (c - cols / 2) * gap + (rnd() - .5) * 5, z = river(x) + cz + side * r * gap * 1.15 + (rnd() - .5) * 5; groups[kind].push(place(x, height(x, z), z, face + (rnd() - .5) * .25, .95 + rnd() * .1)); } };
      for (let b = 0; b < 6; b++) block("pawn", -(1050 + b * 330), side * 145, lite ? 4 : 6, lite ? 8 : 12, 21); for (let b = 0; b < 5; b++) block("knight", -(1200 + b * 420), side * 292, 2, 7, 44);
      if (!i) block("elephant", -1010, side * 330, 1, 4, 95); else block("camel", -1010, side * 330, 1, 5, 60);
      for (let b = 0; b < 13; b++) { const x = -(985 + b * 165), z = river(x) + side * 122; this.hearths.push([x, height(x, z) + 1, z, .62]); } // kıyıdaki nöbet ateşleri
      this.instances(a.models.get(`tent-${army}`)!, near, false, tn, this.valley); this.instances(a.models.get(`tent-${army}-far`)!, far, false, tf, this.valley);
      for (const [kind, list] of Object.entries(groups)) { for (const m of list) { const p = new Vector3().setFromMatrixPosition(m); if (p.x > -2300) shadow(p.x, p.y, p.z, kind === "pawn" ? 13 : 28); } this.instances(a.models.get(`${army}-${kind}-far`)!, list, false, undefined, this.valley); }
    });
    // Arka yönler: kuzeyde Timur'un, güneyde Bayezid'in artçı ordugâhları, sürüleri ve ateşleri; otağın çevresinde boş ufuk kalmaz.
    ARMY.forEach((army, i) => {
      const side = i ? -1 : 1, tents: Matrix4[] = [], tint: Color[] = [], taken: [number, number][] = [], groups: Record<string, Matrix4[]> = { pawn: [], knight: [], picket: [], camel: [], elephant: [] };
      for (let k = 0; k < 2600 && taken.length < (lite ? 70 : 150); k++) {
        const an = side * (.03 + rnd() * 2.25), d = 560 + rnd() ** 1.5 * 2700, x = Math.cos(an) * d, z = Math.sin(an) * d; if (x < -380 && Math.abs(z) < 620 - x * .4) continue; if (taken.some(([p, q]) => Math.hypot(p - x, q - z) < 126)) continue; taken.push([x, z]);
        const s = .72 + rnd() * .5, y = height(x, z); tents.push(place(x, y - 2, z, rnd() * 6.3, s)); tint.push(new Color().setScalar(.72 + rnd() * .34)); shadow(x, y, z, 84 * s); if (rnd() < .55) { const a = rnd() * 6.3, fx = x + Math.cos(a) * 74, fz = z + Math.sin(a) * 74; this.hearths.push([fx, height(fx, fz) + 1, fz, .75 + rnd() * .5]); }
        for (let n = 0; n < (lite ? 1 : 3); n++) { const a = rnd() * 6.3, e = 62 + rnd() * 40, px = x + Math.cos(a) * e, pz = z + Math.sin(a) * e, kind = rnd() < .7 ? "pawn" : rnd() < .6 ? "knight" : "camel"; groups[kind].push(place(px, height(px, pz), pz, rnd() * 6.3, 1)); }
      }
      for (let b = 0; b < 4; b++) for (let c = 0; c < (lite ? 12 : 26); c++) { const x = 760 + b * 420 + Math.floor(c / 13) * 34, z = side * (150 + (c % 13) * 24 + b * 60); groups[b % 2 ? "knight" : "pawn"].push(place(x, height(x, z), z, Math.PI + (rnd() - .5) * .3, 1)); }
      this.instances(a.models.get(`tent-${army}-far`)!, tents, false, tint, this.rear);
      for (const [kind, list] of Object.entries(groups)) { for (const m of list) { const p = new Vector3().setFromMatrixPosition(m); if (Math.hypot(p.x, p.z) < 1700) shadow(p.x, p.y, p.z, kind === "pawn" ? 13 : 28); } this.instances(a.models.get(`${army}-${kind}-far`)!, list, false, undefined, this.rear); }
    });
    const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d")!, g = x.createRadialGradient(32, 32, 6, 32, 32, 32); g.addColorStop(0, "rgba(20,12,8,.62)"); g.addColorStop(.6, "rgba(20,12,8,.42)"); g.addColorStop(1, "rgba(20,12,8,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const blob = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), shade.length); shade.forEach((m, i) => blob.setMatrixAt(i, m)); blob.frustumCulled = false; this.valley.add(blob);
    // Işık haritası: her ateş çevresine yumuşakça düşer.
    const map = this.glow.image.data as Uint8Array, N = 1024, sum = new Float32Array(N * N), px = N / CAMP[2];
    for (const [hx, , hz, s] of this.hearths) { if (s < 0) continue; const u = (hx - CAMP[0]) * px, v = (hz - CAMP[1]) * px; for (let j = Math.max(0, Math.floor(v - 24)); j < Math.min(N, v + 24); j++) for (let i = Math.max(0, Math.floor(u - 24)); i < Math.min(N, u + 24); i++) { const d = Math.hypot(i - u, j - v) / px; sum[j * N + i] += s * Math.max(0, 1 / (1 + (d / 34) ** 2) - .045); } }
    sum.forEach((x, i) => { map.fill(Math.min(255, Math.sqrt(Math.min(1, x)) * 255), i * 4, i * 4 + 4); }); this.glow.needsUpdate = true;
  }
  private cloths: Cloth[] = []; private last = 0;
  private flags(t: Textures) {
    const rnd = seeded(7), pole = new CylinderGeometry(.018, .026, 1, 9).translate(0, .5, 0), poles: Matrix4[] = [], yaw = Math.atan2(-WIND.z, WIND.x);
    ARMY.forEach((_, i) => {
      const side = i ? -1 : 1, spots: [number, number, number][] = [], map = flagTexture(i);
      for (let k = 0; k < 34; k++) { const row = k < 14, x = row ? -(1000 + k * 150) : -(850 + rnd() * 2600), z = river(x) + side * (row ? 134 : 270 + rnd() * 800); spots.push([x, z, row ? 74 : 92 + rnd() * 30]); }
      // Tepede hükümdarın sancağı: gerçek kumaş benzetimi.
      const hx = -34, hz = i ? -46 : 70, top = GROUND + 62, hero = new Cloth(new Vector3(hx, top - 1.5, hz), WIND, 31, 19.5, i + 1), silk = new MeshStandardMaterial({ map, side: DoubleSide, roughness: .82, bumpMap: map, bumpScale: .6 }); this.cloths.push(hero);
      silk.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uSun: this.sky.u.sunPower, uTone: this.sky.u.lightColor }); s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uSun; uniform vec3 uTone;").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uTone * uSun * .055;"); };
      const big = new Mesh(hero.geometry, silk); big.frustumCulled = false; big.receiveShadow = true; this.group.add(big); poles.push(new Matrix4().compose(new Vector3(hx, height(hx, hz) - 1, hz), new Quaternion(), new Vector3(27, 63.5, 27)));
      const cloth = new PlaneGeometry(1, 1, 22, 8).translate(.5, 0, 0), seed = new Float32Array(spots.length), mat = new MeshStandardMaterial({ map, side: DoubleSide, roughness: .9 });
      this.lit(mat); const base = mat.onBeforeCompile; mat.customProgramCacheKey = () => "sancak";
      // Uzaktakiler: direkten uca büyüyen, üst üste binen gezgin dalgalar; ışık dalganın gerçek eğiminden hesaplanır.
      mat.onBeforeCompile = (s, r) => { base.call(mat, s, r); s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\nuniform float time; attribute float seed;
        float wave(vec2 p) { float w = p.x, ph = time * (5.6 + seed * 1.6) + seed * 40.; return smoothstep(0., .4, w) * (.085 * sin(w * 7.2 - ph + p.y * 1.5 + .9 * sin(ph * .21)) + .040 * sin(w * 14.5 - ph * 1.63 - p.y * 2.3) + .016 * sin(w * 27. - ph * 2.6 + p.y * 5.)); }
        float sag(float w) { return w * w * (.17 + .07 * sin(time * .8 + seed * 9.)); }`)
        .replace("#include <beginnormal_vertex>", "vec2 wp = position.xy; float w0 = wave(wp); vec3 objectNormal = normalize(vec3(-(wave(wp + vec2(.02, 0.)) - w0) / .02, -(wave(wp + vec2(0., .02)) - w0) / .02, 1.));").replace("#include <begin_vertex>", "vec3 transformed = vec3(position.x * (1. - .07 * abs(w0) * 6.), position.y - sag(position.x), w0);"); };
      const mesh = new InstancedMesh(cloth, mat, spots.length); mesh.frustumCulled = false;
      spots.forEach(([x, z, h], k) => { const y = height(x, z), fh = h * .25; seed[k] = rnd(); mesh.setMatrixAt(k, new Matrix4().compose(new Vector3(x, y + h - fh * .56, z), new Quaternion().setFromAxisAngle(Y, yaw + (rnd() - .5) * .3), new Vector3(fh * 1.6, fh, fh * 1.6))); poles.push(new Matrix4().compose(new Vector3(x, y - 1, z), new Quaternion(), new Vector3(60, h + 2, 60))); });
      cloth.setAttribute("seed", new InstancedBufferAttribute(seed, 1)); this.valley.add(mesh);
    });
    const p = new InstancedMesh(pole, new MeshStandardMaterial({ map: t.frame.map, color: new Color(.5, .42, .35), roughness: .9 }), poles.length); poles.forEach((m, i) => p.setMatrixAt(i, m)); p.frustumCulled = false; p.castShadow = true; this.group.add(p);
  }
  /** Alevler, ışık haleleri ve ordugâh dumanları: hepsi gölgelendiricide yaşar. */
  private fires(lite: boolean) {
    const rnd = seeded(21), per = lite ? 9 : 13, map = puffTexture(), cols = this.hearths.filter((h) => h[3] > .7).filter((_, i) => i % (lite ? 5 : 3) === 0), n = cols.length * per, at = new Float32Array(n * 4), s = new Float32Array(n * 2);
    cols.forEach((c, i) => { for (let k = 0; k < per; k++) { at.set(c, (i * per + k) * 4); s.set([(k + rnd() * .6) / per, rnd()], (i * per + k) * 2); } });
    const g = new PlaneGeometry(1, 1); g.setAttribute("spot", new InstancedBufferAttribute(at, 4)); g.setAttribute("seed", new InstancedBufferAttribute(s, 2));
    const smoke = new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: this.time, map: { value: map }, haze: this.sky.u.haze, beam: this.sky.u.beam, lamp: this.sky.u.lamp },
      vertexShader: `attribute vec4 spot; attribute vec2 seed; uniform float time; varying vec2 vUv; varying float vA, vK; void main() { float k = fract(seed.x + time * .032), h = k * 330.; vec3 p = spot.xyz + vec3(0., h, 0.) + vec3(${WIND.x.toFixed(2)}, 0., ${WIND.z.toFixed(2)}) * (h * .32 + k * k * 210.) + vec3(sin(k * 9. + seed.y * 6.) * 9. * k);
        float size = 14. + k * 120., a = seed.y * 6. + k * 2.; vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy; vec4 m = viewMatrix * vec4(p, 1.); m.xy += q * size; gl_Position = projectionMatrix * m; vUv = uv; vK = k; vA = smoothstep(0., .08, k) * pow(1. - k, 1.6) * .5; }`,
      fragmentShader: "uniform sampler2D map; uniform vec3 haze, beam; uniform float lamp; varying vec2 vUv; varying float vA, vK; void main() { float a = texture2D(map, vUv).a * vA; gl_FragColor = vec4(haze * 1.15 + beam * .16 + vec3(.55, .2, .05) * lamp * exp(-vK * 9.), a * mix(.42, 1., lamp)); }" });
    const mesh = new InstancedMesh(g, smoke, n); mesh.frustumCulled = false; mesh.renderOrder = 4; this.valley.add(mesh);
    // Alevler: üç boy (ordugâh, şamdan, fener halesi). Çok uzaktaki ateş bile birkaç piksel kalır.
    const make = (list: [number, number, number, number][], into: Group) => { const q = new PlaneGeometry(1, 1), f = new Float32Array(list.length * 4), sd = new Float32Array(list.length); list.forEach((h, i) => { f.set(h, i * 4); sd[i] = rnd(); }); q.setAttribute("spot", new InstancedBufferAttribute(f, 4)); q.setAttribute("seed", new InstancedBufferAttribute(sd, 1));
      const m = new InstancedMesh(q, new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { time: this.time, lamp: this.sky.u.lamp, fade: this.roof },
        vertexShader: `attribute vec4 spot; attribute float seed; uniform float time; varying vec2 vP; varying float vS, vKind; void main() { vKind = spot.w; vS = seed; float size = spot.w > 0. ? 15. * spot.w : spot.w < -1.5 ? 2.2 : .52; vec4 m = viewMatrix * vec4(spot.xyz, 1.); float R = spot.w > 0. ? 5. : 7.; vP = position.xy * R * 2.; vP.y += .5; if (spot.w > 0.) size *= max(1., -m.z / 3000.); m.xyz += vec3(vP * size, 0.); m.z += spot.w > 0. ? 6. : .1; gl_Position = projectionMatrix * m; }`,
        fragmentShader: `uniform float time, lamp, fade; varying vec2 vP; varying float vS, vKind; float h1(float x) { return fract(sin(x * 91.17) * 43758.5); } float n1(float x) { float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.), f * f * (3. - 2. * f)); }
          void main() { float t = time * (vKind > 0. ? 7. : 3.4) + vS * 100., fl = .82 + .3 * (n1(t) - .3), y = vP.y / (.9 + .25 * n1(t * .7)), sway = (n1(t * .8 + y) - .5) * (vKind > 0. ? .5 : .14) * max(y, 0.), w = .36 * sqrt(max(y, 0.) + .02) * (1. - clamp(y, 0., 1.)) * 1.6, d = abs(vP.x - sway);
            float body = vKind < -1.5 ? 0. : smoothstep(w, w * .25, d) * smoothstep(-.02, .08, y) * smoothstep(1., .7, y); float r = length(vP - vec2(0., .35)), R = vKind > 0. ? 4.4 : 6.4, halo = (.13 / (1. + r * r * 2.2)) * smoothstep(R, R * .2, r);
            vec3 c = mix(vec3(5., 1.6, .25), vec3(7., 4.4, 1.6), smoothstep(.8, .1, y)) * body + vec3(1., .42, .12) * halo * (vKind > 0. ? 3. : vKind < -1.5 ? 4.2 * fade : 2.1); gl_FragColor = vec4(c * fl * lamp, 1.); }` }), list.length); m.frustumCulled = false; m.renderOrder = 5; into.add(m); };
    make(this.hearths.filter((h) => h[3] > 0), this.valley); make(this.hearths.filter((h) => h[3] < 0), this.group);
    // Mangallar: yükselen alev ve savrulan kıvılcımlar.
    const fn = 80, fp = new Float32Array(fn * 4); for (let i = 0; i < fn; i++) fp.set([rnd(), rnd(), rnd(), i % 2], i * 4); const fg = new PlaneGeometry(1, 1); fg.setAttribute("seed", new InstancedBufferAttribute(fp, 4));
    const flame = new InstancedMesh(fg, new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { time: this.time, map: { value: map }, lamp: this.sky.u.lamp },
      vertexShader: `attribute vec4 seed; uniform float time; varying vec2 vUv; varying float vK, vE; void main() { vE = step(.82, seed.y); float k = fract(seed.x + time * mix(1.1 + seed.y * .7, .34, vE)); vec3 p = vec3(${BRAZIERS[0].x}., ${(GROUND + 9.8).toFixed(1)}, ${BRAZIERS[0].z}. * (1. - 2. * seed.w)) + vec3((seed.y - .5) * 6., 0., (seed.z - .5) * 6.) * (1. - k * .6) * (1. - vE) + vec3(.35, 0., -.94) * k * k * mix(2.6, 16., vE) + vec3(0., k * mix(4.5 + seed.z * 3.5, 24., vE), 0.) + vE * vec3(sin(k * 11. + seed.z * 9.), 0., cos(k * 9. + seed.x * 30.)) * 1.4 * k;
        vec4 m = viewMatrix * vec4(p, 1.); m.xy += position.xy * mix(vec2(1.8, 3.2) * (1.2 - k * .8), vec2(.32), vE); gl_Position = projectionMatrix * m; vUv = uv; vK = k; }`,
      fragmentShader: "uniform sampler2D map; uniform float lamp; varying vec2 vUv; varying float vK, vE; void main() { float a = mix(texture2D(map, vUv).a, smoothstep(.5, .1, length(vUv - .5)), vE); a = a * a * smoothstep(0., .12, vK) * (1. - vK); gl_FragColor = vec4(mix(vec3(3.4, 1.5, .4), vec3(2.2, .32, .04), vK) * a * mix(1.5, 2.6, vE) * lamp, 1.); }" }), fn); flame.frustumCulled = false; flame.renderOrder = 5; this.group.add(flame);
  }
  private grass(lite: boolean) { this.tufts(33, 16, lite ? 700 : 1500, 0, 95); this.tufts(34, 8, lite ? 700 : 2900, 95, 260); }
  private tufts(seed: number, blades: number, count: number, from: number, to: number) {
    const rnd = seeded(seed), pos: number[] = [], idx: number[] = [], tip: number[] = [], nor: number[] = [];
    for (let b = 0; b < blades; b++) { const a = rnd() * 6.28, r = rnd() * .5, h = .5 + rnd() * .75, lean = .15 + rnd() * .5, w = .022 + rnd() * .018, dx = Math.cos(a), dz = Math.sin(a), o = pos.length / 3; for (let k = 0; k < 4; k++) { const v = k / 3, wd = w * (1 - v * .92), x = dx * r + dx * lean * v * v, z = dz * r + dz * lean * v * v; pos.push(x - dz * wd, h * v, z + dx * wd, x + dz * wd, h * v, z - dx * wd); tip.push(v, v); nor.push(0, 1, 0, 0, 1, 0); if (k < 3) idx.push(o + k * 2, o + k * 2 + 1, o + k * 2 + 2, o + k * 2 + 1, o + k * 2 + 3, o + k * 2 + 2); } }
    const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3)); g.setAttribute("tip", new BufferAttribute(new Float32Array(tip), 1)); g.setIndex(idx);
    const m = new MeshStandardMaterial({ color: new Color(.56, .42, .2), roughness: 1, side: DoubleSide, envMapIntensity: .9 });
    m.onBeforeCompile = (s) => { s.uniforms.time = this.time; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float time; attribute float tip; varying float vTip;").replace("#include <project_vertex>", `vTip = tip; vec4 mvPosition = instanceMatrix * vec4(transformed, 1.); float gust = .55 + .45 * sin(time * 1.3 + mvPosition.z * .05 + mvPosition.x * .02);
      mvPosition.xyz += vec3(${WIND.x.toFixed(2)}, -.12, ${WIND.z.toFixed(2)}) * tip * tip * (gust * .9 + sin(time * 9. + mvPosition.x * 1.3 + mvPosition.z) * .22) * length(instanceMatrix[1].xyz) * .42; mvPosition = modelViewMatrix * mvPosition; gl_Position = projectionMatrix * mvPosition;`);
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vTip;").replace("#include <map_fragment>", "diffuseColor.rgb *= mix(vec3(.34, .3, .24), vec3(1.25, 1.16, .95), vTip);"); };
    const list: Matrix4[] = [], tint: Color[] = []; for (let i = 0; i < count * 6 && list.length < count; i++) { const cl = seeded(Math.floor(i / 13) + 90), a = cl() * 6.28 + (rnd() - .5) * .28, r = 36 + cl() ** 1.25 * 200 + (rnd() - .5) * 20, x = Math.cos(a) * r, z = Math.sin(a) * r; if (r < from || r > to || Math.abs(x) < 31 && Math.abs(z) < 39) continue; list.push(place(x, height(x, z) - .1, z, rnd() * 6.3, 1.3 + rnd() ** 2 * 3.6)); tint.push(new Color().setHSL(.115 + rnd() * .075, .30, .42 + rnd() * .26)); }
    const mesh = new InstancedMesh(g, m, list.length); list.forEach((x, i) => { mesh.setMatrixAt(i, x); mesh.setColorAt(i, tint[i]); }); mesh.receiveShadow = true; mesh.frustumCulled = false; this.group.add(mesh);
  }
  /** Işıkta parlayan toz ve gece uçuşan kor: izleyicinin önündeki kutuda sonsuz döner. */
  private grit(lite: boolean) {
    const n = lite ? 160 : 360, p = new Float32Array(n * 3), rnd = seeded(3); for (let i = 0; i < p.length; i++) p[i] = rnd(); const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(p, 3));
    const pts = new Points(g, new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: this.time, pixels: this.pixels, storm: this.storm, lamp: this.sky.u.lamp, beam: this.sky.u.beam, haze: this.sky.u.haze },
      vertexShader: `uniform float time, pixels, storm; varying float vA; void main() { vec3 box = vec3(120., 46., 150.), v = vec3(${WIND.x.toFixed(2)}, -.02, ${WIND.z.toFixed(2)}) * (3. + position.x * 5.); vec3 q = fract(position.zxy + v * time / box); 
        vec3 w = (q - vec3(.5, 0., .5)) * box + vec3(12., ${GROUND}., 0.); w.y += sin(time * 3. + position.x * 50.) * .7; vec4 m = viewMatrix * vec4(w, 1.); gl_Position = projectionMatrix * m; gl_PointSize = clamp(pixels * (.05 + position.y * .1) / -m.z, 1., 9.); vec3 e = min(q, 1. - q); vA = storm * smoothstep(0., .06, min(e.x, e.z)) * smoothstep(3., 14., -m.z) * (.2 + .4 * position.y); }`,
      fragmentShader: "uniform float lamp; uniform vec3 beam, haze; varying float vA; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(mix(haze + beam, vec3(1.6, .72, .22), lamp), smoothstep(1., .1, d) * vA); }" }));
    pts.frustumCulled = false; pts.renderOrder = 6; this.group.add(pts);
  }
  /** seat: 0 menüde öne eğilirler, 1 maçta geri çekilirler. Kameranın içine girdiği hükümdar, bir de tepeden bakınca yalnız kucağı görünecek olan rakip kaybolur; kamera alçalınca geri gelir. Görünürlük değiştiyse true döner. */
  update(time: number, seat: number, pitch: number, yaw: number, cam: Vector3, pixels: number): boolean {
    this.roof.value = 1 - smooth(12.9, 14.6, cam.y) * smooth(9, 34, pitch * 57) * Math.max(smooth(.8, .98, seat), 1 - smooth(38, 55, cam.length())); for (const m of this.canopy) m.visible = this.roof.value > .02;
    let changed = false; this.valley.visible = seat < .98 || pitch < .66; this.rear.visible = Math.sin(yaw) < .97;
    const dt = Math.min(.05, Math.max(0, time - this.last)); this.last = time; if (this.valley.visible && dt > 0) for (const c of this.cloths) c.update(dt, WIND);
    this.time.value = time; this.pixels.value = pixels; this.storm.value = 1 - seat * .72; for (const [i, l] of this.lights.entries()) l.light.intensity = l.power * this.sky.u.lamp.value * (.86 + .14 * Math.sin(time * 11 + i * 2) * Math.sin(time * 7.3 + i) + .07 * Math.sin(time * 19 + i * 5));
    for (const k of this.kings) { const s = Math.sign(k.z); k.mesh.position.z = k.z + s * seat * 2.5; const d = Math.hypot(cam.x, cam.z - k.mesh.position.z), over = cam.z * s > 0 ? 1 : 0; k.fade.value = (over ? smooth(8, 14, d) : 1) * (1 - smooth(.6, .72, pitch) * smooth(.6, 1, seat)); const v = k.fade.value > .01; if (v !== k.mesh.visible) { k.mesh.visible = v; changed = true; } }
    return changed;
  }
  dispose() { this.group.traverse((o) => { const m = o as Mesh; if (m.geometry) m.geometry.dispose(); if (m.material) for (const x of Array.isArray(m.material) ? m.material : [m.material as Material]) x.dispose(); }); }
}
const Y = new Vector3(0, 1, 0);
function place(x: number, y: number, z: number, yaw: number, s: number, tilt = 0) { return new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(Y, yaw).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), tilt)), new Vector3(s, s, s)); }
