import {
  BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, Vector2,
} from "three";
import { FILE_OF, RANK_OF, SQUARES } from "../engine/board.ts";
import { OUTLINE, worldX, worldZ } from "./layout.ts";
import type { PbrSet, Textures } from "./textures.ts";

/** Tekrarlanabilir küçük rastgelelik: her karenin damarı ve tonu sabit kalsın. */
const hash = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

class Geo {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []; idx: number[] = [];
  vert(p: number[], n: number[], u: number[], c = 1) { this.pos.push(...p); this.nor.push(...n); this.uv.push(...u); this.col.push(c, c, c); return this.pos.length / 3 - 1; }
  build() {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new Float32BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new Float32BufferAttribute(this.uv, 2));
    g.setAttribute("color", new Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    return g;
  }
}
const pbr = (s: PbrSet, extra: ConstructorParameters<typeof MeshStandardMaterial>[0] = {}) =>
  new MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, roughnessMap: s.arm, aoMap: s.arm, metalness: 0, vertexColors: true, ...extra });

// Traverten dokusundaki derzlere denk gelmeyen pencereler (sol üst köşe).
const SLABS = [[.08, .01], [.4, .01], [.7, .01], [.12, .235], [.26, .235], [.49, .235], [.75, .235], [.06, .475], [.36, .475], [.66, .475], [.09, .73], [.35, .73], [.6, .73], [.1, .79], [.37, .79]];

/** Pahlı köşeli kareler: üst yüz, dört pah ve aradaki derz. */
function tiles(dark: boolean) {
  const g = new Geo();
  for (let s = 0; s < SQUARES; s++) {
    if (((FILE_OF[s]! + RANK_OF[s]! + 40) % 2 === 0) !== dark) continue;
    const x = worldX(s), z = worldZ(s), r = hash(s), tone = dark ? .72 + hash(s + 9) * .5 : .86 + hash(s + 9) * .24;
    const size = dark ? .3 : .18, [ou, ov] = dark ? [r * .7, hash(s + 3) * .7] : SLABS[Math.floor(r * SLABS.length)]!;
    const flipU = hash(s + 5) > .5, flipV = hash(s + 6) > .5, turn = !dark && hash(s + 8) > .5;
    const uv = (px: number, pz: number) => {
      let a = px + .5, b = pz + .5;
      if (turn) [a, b] = [b, a];
      if (flipU) a = 1 - a; if (flipV) b = 1 - b;
      return dark ? [ou! + b * size, ov! + a * size] : [ou! + a * size, 1 - (ov! + b * size)];
    };
    const O = .4965, I = .474, H = .0, L = -.016, tilt = .7;
    const ring = (h: number, y: number, n: (cx: number, cz: number) => number[], c: number) =>
      ([[-h, -h], [h, -h], [h, h], [-h, h]] as const).map(([a, b]) => g.vert([x + a, y, z + b], n(Math.sign(a), Math.sign(b)), uv(a, b), c));
    const top = ring(I, H, () => [0, 1, 0], tone);
    g.idx.push(top[0]!, top[2]!, top[1]!, top[0]!, top[3]!, top[2]!);
    for (let e = 0; e < 4; e++) {
      const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]], [a, b] = [C[e]!, C[(e + 1) % 4]!], nx = (a[0]! + b[0]!) / 2, nz = (a[1]! + b[1]!) / 2, l = Math.hypot(tilt, 1);
      const n = [nx * tilt / l, 1 / l, nz * tilt / l], q = [[a, I, H], [b, I, H], [b, O, L], [a, O, L]] as [number[], number, number][];
      const v = q.map(([c, k, y]) => g.vert([x + c[0]! * k, y, z + c[1]! * k], n, uv(c[0]! * k, c[1]! * k), tone * (y ? .5 : 1.05)));
      g.idx.push(v[0]!, v[1]!, v[2]!, v[0]!, v[2]!, v[3]!);
    }
  }
  return g.build();
}

/** Çerçeve çizgisi boyunca, gönyeli köşelerle bir kesit çeker. prof: [dışa uzaklık, yükseklik, v]. */
function sweep(prof: [number, number, number][], uScale: number, along = 1, shade: (i: number) => number = () => 1) {
  const g = new Geo(), n = OUTLINE.length;
  const sub = prof.slice(0, -1).map((p, i) => { const q = prof[i + 1]!, l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [-(q[1] - p[1]) / l, (q[0] - p[0]) / l]; });
  for (let e = 0; e < n; e++) {
    const a = OUTLINE[e]!, b = OUTLINE[(e + 1) % n]!, prev = OUTLINE[(e + n - 1) % n]!, next = OUTLINE[(e + 2) % n]!;
    const dir = (p: number[], q: number[]) => { const l = Math.hypot(q[0]! - p[0]!, q[1]! - p[1]!); return [(q[0]! - p[0]!) / l, (q[1]! - p[1]!) / l]; };
    const out = (d: number[]) => [-d[1]!, d[0]]; // çizgi, dışarısı bu yönde kalacak biçimde dolaşılır
    const d = dir(a, b), o = out(d), oa = out(dir(prev, a)), ob = out(dir(b, next)), len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.round(len * along));
    for (let i = 0; i < prof.length - 1; i++) {
      // Yumuşak kesitlerde komşu normaller ortalanır, keskin köşelerde ayrı kalır.
      const mix = (j: number, k: number) => { const p = sub[j]!, q = sub[k]; if (!q || p[0]! * q[0]! + p[1]! * q[1]! < .75) return p; const m = [p[0]! + q[0]!, p[1]! + q[1]!], l = Math.hypot(m[0]!, m[1]!); return [m[0]! / l, m[1]! / l]; };
      const ns = [mix(i, i - 1), mix(i, i + 1)];
      const rows = [prof[i]!, prof[i + 1]!].map(([w, y, v], k) => {
        const A = [a[0] + (o[0]! + oa[0]!) * w, a[1] + (o[1]! + oa[1]!) * w], B = [b[0] + (o[0]! + ob[0]!) * w, b[1] + (o[1]! + ob[1]!) * w], nn = ns[k]!;
        return Array.from({ length: steps + 1 }, (_, s) => {
          const t = s / steps, x = A[0]! + (B[0]! - A[0]!) * t, z = A[1]! + (B[1]! - A[1]!) * t, u = (x - a[0]) * d[0]! + (z - a[1]) * d[1]! - len / 2;
          return g.vert([x, y, z], [o[0]! * nn[0]!, nn[1]!, o[1]! * nn[0]!], [u * uScale + .25, v], shade(i + k));
        });
      });
      for (let s = 0; s < steps; s++) g.idx.push(rows[0]![s]!, rows[1]![s + 1]!, rows[0]![s + 1]!, rows[0]![s]!, rows[1]![s]!, rows[1]![s + 1]!);
    }
  }
  return g.build();
}

/** Taşa kazınmış harf: koyu oyuk, altında ışık alan ince kenar. */
function glyphs(): { tex: CanvasTexture; cell: (i: number) => [number, number] } {
  const c = document.createElement("canvas"); c.width = 2048; c.height = 1024;
  const x = c.getContext("2d")!, labels = [..."ABCDEFGHIJK", ...Array.from({ length: 10 }, (_, i) => String(i + 1)), "✦"];
  x.font = "600 150px 'Cinzel Variable', Georgia, serif"; x.textAlign = "center"; x.textBaseline = "middle";
  labels.forEach((l, i) => {
    const px = (i % 8) * 256 + 128, py = Math.floor(i / 8) * 256 + 128;
    x.fillStyle = "rgba(255,240,210,.5)"; x.fillText(l, px + 3, py + 5);
    x.fillStyle = "rgba(24,17,11,.92)"; x.fillText(l, px, py);
  });
  const tex = new CanvasTexture(c); tex.colorSpace = SRGBColorSpace; tex.anisotropy = 8;
  return { tex, cell: (i) => [(i % 8) / 8, 1 - (Math.floor(i / 8) + 1) / 4] };
}
function coordinates() {
  const g = new Geo(), { tex, cell } = glyphs();
  const put = (i: number, x: number, z: number, s: number, flip = false) => {
    const [u, v] = cell(i), k = flip ? -1 : 1, h = s / 2;
    const q = ([[-h, h, 0, 0], [h, h, 1, 0], [h, -h, 1, 1], [-h, -h, 0, 1]] as const).map(([a, b, cu, cv]) => g.vert([x + a * k, .021, z + b * k], [0, 1, 0], [u + cu / 8, v + cv / 4]));
    g.idx.push(q[0]!, q[1]!, q[2]!, q[0]!, q[2]!, q[3]!);
  };
  for (let f = 0; f < 11; f++) { put(f, f - 5, 5.27, .62); put(f, f - 5, -5.27, .62, true); }
  for (let r = 0; r < 10; r++) { if (r !== 8) put(11 + r, -5.77, 4.5 - r, .56); if (r !== 1) put(11 + r, 5.77, 4.5 - r, .56, true); }
  const m = new Mesh(g.build(), new MeshStandardMaterial({ map: tex, transparent: true, roughness: .95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.receiveShadow = true;
  return m;
}

/** Hisar karelerine kakma sekiz köşeli yıldız. */
function citadelInlay() {
  const c = document.createElement("canvas"); c.width = c.height = 512; const x = c.getContext("2d")!; x.translate(256, 256);
  const star = (r: number) => { x.beginPath(); for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8, k = i % 2 ? r * .765 : r; x[i ? "lineTo" : "moveTo"](Math.cos(a) * k, Math.sin(a) * k); } x.closePath(); };
  x.strokeStyle = "#b98a3e"; x.lineWidth = 9; star(196); x.stroke(); x.lineWidth = 4; star(160); x.stroke();
  for (let i = 0; i < 8; i++) { x.save(); x.rotate((i * Math.PI) / 4); x.fillStyle = "rgba(20,92,92,.85)"; x.beginPath(); x.ellipse(0, -84, 17, 44, 0, 0, 7); x.fill(); x.stroke(); x.restore(); }
  x.fillStyle = "#b98a3e"; x.beginPath(); x.arc(0, 0, 25, 0, 7); x.fill();
  const tex = new CanvasTexture(c); tex.colorSpace = SRGBColorSpace; tex.anisotropy = 8;
  const mat = new MeshStandardMaterial({ map: tex, transparent: true, metalness: .55, roughness: .42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  return [110, 111].map((s) => { const m = new Mesh(new PlaneGeometry(.94, .94), mat); m.rotation.x = -Math.PI / 2; m.position.set(worldX(s), .002, worldZ(s)); m.receiveShadow = true; return m; });
}

export const TABLE_Y = -.5;
export function buildBoard(t: Textures): Group {
  const root = new Group();
  const add = (g: BufferGeometry, m: MeshStandardMaterial, cast = false) => { const x = new Mesh(g, m); x.receiveShadow = true; x.castShadow = cast; root.add(x); return x; };
  add(tiles(true), pbr(t.walnut, { color: new Color(.30, .40, .46), roughness: .8, normalScale: new Vector2(1.3, 1.3), envMapIntensity: .45 }));
  add(tiles(false), pbr(t.travertine, { color: new Color(1, .86, .72), roughness: .78, normalScale: new Vector2(1.5, 1.5), envMapIntensity: .5 }));
  const bed = new Mesh(new PlaneGeometry(13.2, 10.2), new MeshStandardMaterial({ color: 0x0b0705, roughness: 1 })); bed.rotation.x = -Math.PI / 2; bed.position.y = -.02; root.add(bed);

  // Taş koordinat şeridi, ince pirinç fileto, oymalı ceviz kuşak ve dış silme.
  add(sweep([[0, -.02, 0], [0, .012, .02], [.012, .02, .04], [.53, .02, .96], [.54, .012, 1]], .55, 2), pbr(t.stone, { color: new Color(.66, .64, .6), roughness: .9, normalScale: new Vector2(.7, .7) }));
  add(sweep([[.54, .0, 0], [.545, .032, .2], [.56, .045, .4], [.58, .045, .6], [.595, .032, .8], [.6, .0, 1]], 1), new MeshStandardMaterial({ color: 0x8a6430, metalness: .9, roughness: .42, vertexColors: true }), true);
  const band: [number, number, number][] = Array.from({ length: 25 }, (_, i) => { const k = i / 24; return [.6 + k * 1.04, .085 + Math.sin(k * Math.PI) * .05, 1 - k]; });
  const carved = pbr(t.frame, { color: new Color(.98, .88, .82), roughness: .8, envMapIntensity: .9 });
  carved.normalMap = t.reliefNormal; carved.normalScale.set(1.5, 1.5); carved.aoMap = t.reliefAo; carved.aoMapIntensity = 1.4;
  carved.displacementMap = t.reliefHeight; carved.displacementScale = .055;
  // Oyuklar yalnız ortam ışığında değil, boyada da kararır; cila yüksek yerlerde parlar.
  carved.onBeforeCompile = (s) => {
    s.uniforms.hMap = { value: t.reliefHeight }; s.uniforms.wood = { value: t.frame.map };
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D hMap;\nuniform sampler2D wood;")
      .replace("#include <map_fragment>", "float hgt = texture2D(hMap, vMapUv).r;\ndiffuseColor.rgb *= texture2D(wood, vMapUv * vec2(.5, .42)).rgb * mix(.2, 1.22, smoothstep(.02, .85, hgt));\nfloat lum = dot(diffuseColor.rgb, vec3(.3, .59, .11)); diffuseColor.rgb = mix(lum * vec3(1.62, 1.1, .76), diffuseColor.rgb, .3);")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = roughness * mix(1.15, .62, smoothstep(.3, .95, hgt));");
  };
  add(sweep(band, .5 / 1.04, 26), carved, true);
  add(sweep([[.6, .0, 0], [.6, .1, .1]], .4), pbr(t.frame, { color: new Color(.3, .24, .2) }));
  add(sweep([[1.64, .085, 0], [1.655, .15, .06], [1.68, .175, .1], [1.74, .185, .16], [1.8, .165, .22], [1.83, .11, .28], [1.835, .02, .36], [1.87, -.02, .42], [1.93, -.05, .48], [1.95, -.12, .55], [1.95, TABLE_Y, 1]], .4, 3), pbr(t.frame, { color: new Color(.46, .52, .54), roughness: .7, normalScale: new Vector2(1.6, 1.6) }), true);
  root.add(coordinates(), ...citadelInlay());

  // Ağır, yıpranmış savaş odası masası.
  const table = new Group();
  const plank = pbr(t.table, { color: new Color(.5, .45, .42), roughness: .88, normalScale: new Vector2(1.7, 1.7), vertexColors: false, envMapIntensity: .7, side: DoubleSide });
  const W = 30, D = 21, top = new PlaneGeometry(W, D), uv = top.attributes.uv!; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * W / 7.5, uv.getY(i) * D / 7.5);
  const deck = new Mesh(top, plank); deck.rotation.x = -Math.PI / 2; deck.position.y = TABLE_Y; deck.receiveShadow = deck.castShadow = true; table.add(deck);
  for (const s of [-1, 1]) {
    const lip = new Mesh(new PlaneGeometry(W, .9), plank); lip.position.set(0, TABLE_Y - .45, s * D / 2); if (s < 0) lip.rotation.y = Math.PI; table.add(lip);
    const end = new Mesh(new PlaneGeometry(D, .9), plank); end.position.set(s * W / 2, TABLE_Y - .45, 0); end.rotation.y = s * Math.PI / 2; table.add(end);
  }
  root.add(table);
  return root;
}
