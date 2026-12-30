import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, DataTexture, DepthTexture, Group, HalfFloatType, InstancedMesh, LinearFilter, Matrix4, Mesh, RepeatWrapping, Vector3, MeshBasicMaterial, OrthographicCamera,
  PlaneGeometry, Points, Scene, ShaderMaterial, Shape, ShapeGeometry, UnsignedIntType, Vector2, WebGLRenderTarget, type PerspectiveCamera, type WebGLRenderer,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { worldX, worldZ } from "./layout.ts";
import { release } from "./release.ts";

/** Karenin köşelerine oturan ışıklı işaretler. Anlam yalnız renkte değil biçimde de durur: gidilebilir karenin ortasında elmas, alınabilir taşın köşelerinde dolu üçgen vardır. */
export type MarkKind = "selected" | "move" | "threat" | "last" | "hover";
const TONE: Record<MarkKind, [Color, number]> = {
  selected: [new Color(.03, 1.0, .12), 1], move: [new Color(.015, .6, .07), .9], threat: [new Color(1.5, .025, .015), 1], last: [new Color(.62, .33, .07), .96], hover: [new Color(1.5, 1.35, 1.0), .96],
};
export class Marks {
  readonly group = new Group(); private shapes: Record<"corner" | "move" | "threat", InstancedMesh>; private glow: InstancedMesh;
  constructor() {
    const corner = (t: number, l: number, o: number) => {
      const s = new Shape(); s.moveTo(-o, -o); s.lineTo(-o + l, -o); s.lineTo(-o + l - t * .8, -o + t); s.lineTo(-o + t * 1.7, -o + t); s.lineTo(-o + t, -o + t * 1.7); s.lineTo(-o + t, -o + l - t * .8); s.lineTo(-o, -o + l); s.closePath();
      return mergeGeometries([0, 1, 2, 3].map((i) => new ShapeGeometry(s).rotateZ((i * Math.PI) / 2).rotateX(-Math.PI / 2)));
    };
    const make = (g: BufferGeometry, opacity: number, order: number) => {
      const m = new InstancedMesh(g, new MeshBasicMaterial({ transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, ...(opacity < 1 ? { blending: AdditiveBlending } : {}) }), 112);
      m.count = 0; m.frustumCulled = false; m.renderOrder = order; return m;
    };
    const wedge = new Shape(); wedge.moveTo(-.468, -.468); wedge.lineTo(-.215, -.468); wedge.lineTo(-.468, -.215); wedge.closePath();
    const gem = new Shape(); gem.moveTo(0, -.085); gem.lineTo(.085, 0); gem.lineTo(0, .085); gem.lineTo(-.085, 0); gem.closePath();
    const thin = corner(.042, .235, .468), lay = (s: Shape, turns: number[]) => turns.map((i) => new ShapeGeometry(s).rotateZ((i * Math.PI) / 2).rotateX(-Math.PI / 2));
    this.shapes = { corner: make(thin, 1, 3), move: make(mergeGeometries([thin, ...lay(gem, [0])]), 1, 3), threat: make(mergeGeometries(lay(wedge, [0, 1, 2, 3])), 1, 3) }; this.glow = make(corner(.12, .3, .5), .1, 2);
    this.group.add(this.glow, ...Object.values(this.shapes));
  }
  set(list: { square: number; kind: MarkKind }[]) {
    const m = new Matrix4(), all = [this.glow, ...Object.values(this.shapes)]; for (const x of all) x.count = 0;
    list.forEach(({ square, kind }) => {
      const [c, s] = TONE[kind]; m.makeScale(s, 1, s).setPosition(worldX(square), .009, worldZ(square));
      for (const x of [this.shapes[kind === "move" || kind === "threat" ? kind : "corner"], this.glow]) { x.setMatrixAt(x.count, m); x.setColorAt(x.count++, c); }
    });
    for (const x of all) { x.instanceMatrix.needsUpdate = true; if (x.instanceColor) x.instanceColor.needsUpdate = true; }
  }
}

/** Altın ve turkuaz kıvılcımlar: sabit havuz, bütün hareket köşe gölgelendiricisinde. */
export class Sparks {
  readonly points: Points; private head = 0; private until = 0; private n = 900;
  private pos = new Float32Array(this.n * 3); private vel = new Float32Array(this.n * 3); private life = new Float32Array(this.n * 3);
  private u = { time: { value: 0 }, scale: { value: 1 } };
  constructor() {
    const g = new BufferGeometry(); this.life.fill(-100);
    g.setAttribute("position", new BufferAttribute(this.pos, 3)); g.setAttribute("vel", new BufferAttribute(this.vel, 3)); g.setAttribute("life", new BufferAttribute(this.life, 3));
    this.points = new Points(g, new ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: `attribute vec3 vel, life; uniform float time, scale; varying vec3 vC; varying float vA;
        void main() { float a = time - life.x, k = a / life.y; vA = (k < 0. || k > 1.) ? 0. : pow(1. - k, 1.6) * min(1., k * 14.);
          vec3 p = position + vel * a * (1. - .35 * k) + vec3(sin(a * 9. + life.z * 40.) * .02, -1.15 * a * a, cos(a * 8. + life.z * 31.) * .02); p.y = max(p.y, .015);
          vC = life.z < .62 ? mix(vec3(1., .45, .1), vec3(1., .82, .4), 1. - k) : mix(vec3(.02, .35, .4), vec3(.2, 1., .95), 1. - k);
          vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = vA > 0. ? projectionMatrix * m : vec4(2., 2., 2., 1.); gl_PointSize = scale * (.5 + fract(life.z * 17.) * .9) * (1. - .5 * k) / -m.z; }`,
      fragmentShader: `varying vec3 vC; varying float vA; void main() { float d = length(gl_PointCoord - .5) * 2.; float a = smoothstep(1., 0., d); gl_FragColor = vec4(vC * (a * a * 1.6 + smoothstep(.3, 0., d) * 4.) * vA, 1.); }`,
    }));
    this.points.frustumCulled = false; this.points.renderOrder = 5;
  }
  emit(x: number, y: number, z: number, count: number, spread: number, up: number, now: number) {
    for (let i = 0; i < count; i++) {
      const j = this.head = (this.head + 1) % this.n, a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * spread, life = .45 + Math.random() * .7;
      this.pos.set([x + Math.cos(a) * .3 * Math.random(), y + Math.random() * .1, z + Math.sin(a) * .3 * Math.random()], j * 3);
      this.vel.set([Math.cos(a) * r, up * (.3 + Math.random()), Math.sin(a) * r], j * 3); this.life.set([now, life, Math.random()], j * 3);
      this.until = Math.max(this.until, now + life);
    }
    for (const k of ["position", "vel", "life"]) this.points.geometry.attributes[k]!.needsUpdate = true;
  }
  /** true: hâlâ canlı kıvılcım var. */
  tick(now: number, pixels: number) { this.u.time.value = now; this.u.scale.value = pixels * .15; return (this.points.visible = now < this.until); }
}

/** Son işlem: çok örneklemeli sahne, ucuz alan derinliği, hafif parlama, ton eşleme, köşe karartma ve film greni. */
export class Post {
  private scene = new Scene(); private cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1); private quad = new Mesh(new PlaneGeometry(2, 2));
  private main: WebGLRenderTarget; private a: WebGLRenderTarget; private b: WebGLRenderTarget; private c: WebGLRenderTarget; private d: WebGLRenderTarget;
  private down: ShaderMaterial; private blur: ShaderMaterial; private out: ShaderMaterial; private air: ShaderMaterial; private clear: WebGLRenderTarget;
  readonly focus = { distance: 12, range: 9 };
  constructor(samples: number, air: Record<string, { value: unknown }>) {
    const rt = (extra = {}) => new WebGLRenderTarget(4, 4, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, ...extra });
    this.main = rt({ samples, depthBuffer: true, depthTexture: new DepthTexture(4, 4, UnsignedIntType) });
    this.clear = rt(); this.a = rt(); this.b = rt(); this.c = rt(); this.d = rt();
    const vertexShader = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }";
    const noise = new Uint8Array(128 * 128 * 4); for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 256; const grain = new DataTexture(noise, 128, 128); grain.wrapS = grain.wrapT = 1000; grain.needsUpdate = true;
    this.down = new ShaderMaterial({ vertexShader, depthTest: false, depthWrite: false, uniforms: { t: { value: null }, px: { value: new Vector2() } },
      fragmentShader: "uniform sampler2D t; uniform vec2 px; varying vec2 vUv; void main() { vec4 s = vec4(0.); for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++) s += min(texture2D(t, vUv + (vec2(x, y) * 2. - 1.) * px), vec4(12.)); gl_FragColor = s * .25; }" });
    this.blur = new ShaderMaterial({ vertexShader, depthTest: false, depthWrite: false, uniforms: { t: { value: null }, dir: { value: new Vector2() } },
      fragmentShader: "uniform sampler2D t; uniform vec2 dir; varying vec2 vUv; void main() { vec4 s = texture2D(t, vUv) * .2270; s += (texture2D(t, vUv + dir * 1.3846) + texture2D(t, vUv - dir * 1.3846)) * .3162; s += (texture2D(t, vUv + dir * 3.2308) + texture2D(t, vUv - dir * 3.2308)) * .0703; gl_FragColor = s; }" });
    this.out = new ShaderMaterial({ vertexShader, depthTest: false, depthWrite: false,
      uniforms: { t: { value: null }, soft: { value: null }, wide: { value: null }, depth: { value: null }, grain: { value: grain }, res: { value: new Vector2() }, nf: { value: new Vector2() }, focus: { value: new Vector2() }, seed: { value: 0 } },
      fragmentShader: `uniform sampler2D t, soft, wide, depth, grain; uniform vec2 res, nf, focus; varying vec2 vUv;
        float zAt(vec2 p) { return nf.x * nf.y / (nf.y - texture2D(depth, p).r * (nf.y - nf.x)); }
        float coc(float z) { return max(smoothstep(0., 1., (z - focus.x - focus.y) / (focus.y * 2.6)), .75 * smoothstep(0., 1., (focus.x - focus.y - z) / (focus.y * 1.2))); }
        void main() { vec3 c = texture2D(t, vUv).rgb; float z = zAt(vUv), r = coc(z), R = res.y * .011;
          // Daire biçimli toplama; öndeki net yüzey arkaya, arkadaki net yüzey öne bulaşmaz.
          vec3 sum = c; float n = 1.; float spin = texture2D(grain, vUv * res / 128.).g * 6.283;
          if (r > .02) for (int i = 1; i < 44; i++) { float k = sqrt(float(i) / 43.) * R, a = float(i) * 2.39996 + spin; vec2 p = vUv + vec2(cos(a), sin(a)) * k / res; float zi = zAt(p), ci = coc(zi) * R;
            float w = zi > z + .4 ? smoothstep(k - 1.5, k + 1., r * R) * smoothstep(.0, .6, ci) : smoothstep(k - 1.5, k + 1., ci); sum += min(texture2D(t, p).rgb, vec3(4.)) * w; n += w; }
          c = sum / n;
          vec3 s = texture2D(soft, vUv).rgb, w = texture2D(wide, vUv).rgb;
          c += max(w - .6, 0.) * .15 + max(s - 1.1, 0.) * .05;
          vec2 q = vUv - .5; c *= 1. - dot(q, q) * .85; c = max(mix(vec3(dot(c, vec3(.25, .65, .10))), c, 1.12), 0.);
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor.rgb += (texture2D(grain, vUv * res / 128.).r - .5) * .018; }` });
    // Vadi sisi: alçakta toplanan, rüzgârla sürüklenen örtü. Güneşe bakınca parlar, ateşlerin üstünde kızarır.
    this.air = new ShaderMaterial({ vertexShader, depthTest: false, depthWrite: false,
      uniforms: { t: { value: null }, depth: { value: null }, cloud: { value: cloudTexture() }, inv: { value: new Matrix4() }, eye: { value: new Vector3() }, wind: { value: new Vector3() }, time: { value: 0 }, ...air },
      fragmentShader: `uniform sampler2D t, depth, cloud, fires; uniform mat4 inv; uniform vec3 eye, sunDir, wind, haze, beam, camp; uniform float time, mist, lamp; varying vec2 vUv;
        // Yükseklikle azalan yoğunluğun bir ışın parçasındaki ortalaması, kapalı biçimde: adım izleri görünmez.
        float sum(float y, float h) { return y < 0. ? y : h * (1. - exp(-y / h)); }
        float layer(vec2 y, float h) { float d = y.y - y.x; return abs(d) < .01 ? exp(-max(y.x, 0.) / h) : (sum(y.y, h) - sum(y.x, h)) / d; }
        void main() { vec3 c = texture2D(t, vUv).rgb; float z = texture2D(depth, vUv).r; vec4 h = inv * vec4(vUv * 2. - 1., z * 2. - 1., 1.); vec3 v = h.xyz / h.w - eye; float d = min(length(v), 13000.); vec3 rd = normalize(v);
          float T = 1., last = 6.; vec3 L = vec3(0.);
          float mu = max(dot(rd, sunDir), 0.); vec3 glow = haze + beam * (pow(mu, 4.) * .5 + pow(mu, 22.) * .7);
          if (d > 60.) for (int i = 0; i < 10; i++) { float e = 6. * pow(d / 6., (float(i) + 1.) / 10.), ds = e - last; vec3 p = eye + rd * (last + ds * .5); vec2 y = eye.y + rd.y * vec2(last, e), w = wind.xz * time; last = e;
            float big = texture2D(cloud, (p.xz - w * 9.) / 2300. + p.y / 2100.).r, mid = texture2D(cloud, (p.xz - w * 15.) / 610. - p.y / 900.).r, low = layer(y + 247., 62.);
            float n = mist * (.00062 * low * (.15 + 2.6 * smoothstep(.3, .8, big * .68 + mid * .42)) + .000040 * layer(y + 247., 820.));
            float f = texture2D(fires, (p.xz - camp.xy) / camp.z).r, a = 1. - exp(-n * ds); L += T * a * (glow * (.75 + .4 * big) + vec3(.85, .33, .085) * f * lamp * low); T *= 1. - a; }
          gl_FragColor = vec4(c * T + L, 1.); }` });
    this.quad.frustumCulled = false; this.scene.add(this.quad);
  }
  resize(w: number, h: number) {
    this.main.setSize(w, h); this.clear.setSize(w, h); const s = (t: WebGLRenderTarget, k: number) => t.setSize(Math.max(1, Math.round(w / k)), Math.max(1, Math.round(h / k)));
    s(this.a, 2.5); s(this.b, 2.5); s(this.c, 6); s(this.d, 6); this.out.uniforms.res!.value.set(w, h);
  }
  private pass(r: WebGLRenderer, m: ShaderMaterial, to: WebGLRenderTarget | null) { this.quad.material = m; r.setRenderTarget(to); r.render(this.scene, this.cam); }
  private gauss(r: WebGLRenderer, x: WebGLRenderTarget, y: WebGLRenderTarget, k: number) {
    const u = this.blur.uniforms; u.t!.value = x.texture; u.dir!.value.set(k / x.width, 0); this.pass(r, this.blur, y); u.t!.value = y.texture; u.dir!.value.set(0, k / x.height); this.pass(r, this.blur, x);
  }
  render(r: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, air: { time: number; wind: Vector3 }) {
    r.setRenderTarget(this.main); r.render(scene, camera);
    const f = this.air.uniforms; f.t!.value = this.main.texture; f.depth!.value = this.main.depthTexture; f.inv!.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); f.eye!.value.setFromMatrixPosition(camera.matrixWorld);
    f.wind!.value.copy(air.wind); f.time!.value = air.time; this.pass(r, this.air, this.clear);
    const d = this.down.uniforms;
    d.t!.value = this.clear.texture; d.px!.value.set(.6 / this.main.width, .6 / this.main.height); this.pass(r, this.down, this.a); this.gauss(r, this.a, this.b, .8);
    d.t!.value = this.a.texture; d.px!.value.set(.6 / this.a.width, .6 / this.a.height); this.pass(r, this.down, this.c); this.gauss(r, this.c, this.d, 1); this.gauss(r, this.c, this.d, 1.8);
    const u = this.out.uniforms; u.t!.value = this.clear.texture; u.soft!.value = this.a.texture; u.wide!.value = this.c.texture; u.depth!.value = this.main.depthTexture;
    u.nf!.value.set(camera.near, camera.far); u.focus!.value.set(this.focus.distance, this.focus.range); this.pass(r, this.out, null);
  }
  dispose() {
    for (const t of [this.main, this.clear, this.a, this.b, this.c, this.d]) { t.depthTexture?.dispose(); t.dispose(); }
    for (const m of [this.air, this.down, this.blur, this.out]) { this.quad.material = m; release(this.quad); }
  }
}

/** Döşenebilir bulut gürültüsü: beş katmanlı değer gürültüsü, tek kanal. */
function cloudTexture(): DataTexture {
  const n = 256, v = new Float32Array(n * n); let seed = 9; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let o = 0; o < 6; o++) { const c = 4 << o, g = Float32Array.from({ length: c * c }, rnd), at = (x: number, y: number) => g[(y % c) * c + (x % c)]!, amp = .5 ** o;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const fx = (x * c) / n, fy = (y * c) / n, ix = Math.floor(fx), iy = Math.floor(fy), u = fx - ix, w = fy - iy, a = u * u * (3 - 2 * u), b = w * w * (3 - 2 * w); v[y * n + x]! += amp * ((at(ix, iy) * (1 - a) + at(ix + 1, iy) * a) * (1 - b) + (at(ix, iy + 1) * (1 - a) + at(ix + 1, iy + 1) * a) * b); } }
  let lo = 9, hi = 0; for (const x of v) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
  const d = new Uint8Array(n * n * 4); v.forEach((x, i) => { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = ((x - lo) / (hi - lo)) * 255; d[i * 4 + 3] = 255; });
  const t = new DataTexture(d, n, n); t.wrapS = t.wrapT = RepeatWrapping; t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true; return t;
}
