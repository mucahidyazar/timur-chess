import { BackSide, BoxGeometry, Color, Mesh, PMREMGenerator, Scene, ShaderMaterial, Vector3, type Texture, type WebGLRenderer, type WebGLRenderTarget } from "three";

/**
 * Zaman, güneşin saat açısıdır (derece): 0 öğle, 90'a doğru batış, 270'e doğru doğuş; hep artar. Menü doğuya bakar: doğu -x, güney -z.
 * Yaylar Ankara'nın enleminden ve savaşın yapıldığı 20 Temmuz'un güneşinden hesaplanır. Güneş batarken doğan ay dolunaydır, bu yüzden ay güneşin karşısında durur.
 */
export const HOUR = { night: 131, day: 291.1 };
const RAD = Math.PI / 180, LAT = 39.93 * RAD, SUN = 20.7 * RAD, MOON = -13 * RAD, POLE = new Vector3(0, Math.sin(LAT), Math.cos(LAT));
/** Saat açısı ve sapma açısından gökteki yön. */
const place = (v: Vector3, hour: number, dec: number) => { const h = hour * RAD; return v.set(Math.cos(dec) * Math.sin(h), Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(h), Math.cos(LAT) * Math.sin(dec) - Math.sin(LAT) * Math.cos(dec) * Math.cos(h)); };
/** Verilen noktalardan taşmadan geçen, iki ucunda duran yumuşak eğri. */
const track = (p: [number, number][]) => { const d = p.slice(1).map(([x, y], i) => (y - p[i]![1]) / (x - p[i]![0])), m = p.map((_, i) => (i === 0 || i === p.length - 1 || d[i - 1]! * d[i]! <= 0 ? 0 : (2 * d[i - 1]! * d[i]!) / (d[i - 1]! + d[i]!)));
  return (q: number) => { const i = Math.min(p.length - 2, Math.max(0, p.findIndex(([x]) => q < x) - 1 + (q >= p[p.length - 1]![0] ? p.length : 0))), [a, y] = p[i]!, [b, z] = p[i + 1]!, h = b - a, t = (Math.min(1, Math.max(0, q)) - a) / h; return (2 * t ** 3 - 3 * t * t + 1) * y + (t ** 3 - 2 * t * t + t) * h * m[i]! + (3 * t * t - 2 * t ** 3) * z + (t ** 3 - t * t) * h * m[i + 1]!; }; };
/** Geçişler (ilerleme 0..1): güneşin saati ve kameranın baktığı yön (derece; 0 doğu, 90 güney, 180 batı). Önce batan izlenir, sonra karşı ufukta doğan. */
export const LAPSE = {
  day: { hour: track([[0, 131], [.34, 228], [.50, 247], [.61, 250.5], [.77, 258], [.88, 267], [1, 291.1]]), look: track([[0, 0], [.32, 135], [.46, 164], [.56, 170], [.77, 333], [.9, 352], [1, 360]]) },
  night: { hour: track([[0, 291.1], [.18, 360], [.37, 452], [.55, 469], [.66, 474], [.82, 485.5], [1, 491]]), look: track([[0, 0], [.17, 78], [.38, 194], [.56, 206], [.84, 358], [1, 360]]) },
};
type RGB = [number, number, number];
interface Key { top: RGB; mid: RGB; low: RGB; glow: RGB; cloud: RGB; haze: RGB; beam: RGB; light: RGB; power: number; env: number; stars: number; lamp: number; mist: number }
/** Göğün, sisin ve ışığın anahtar renkleri: gece, şafak, doğuş, sabah, gündüz. light × power: güneşin (gece ayın) sahneye düşen ışığı. */
const KEYS: [number, Key][] = [
  [-10, { top: [.007, .017, .058], mid: [.014, .036, .112], low: [.040, .058, .130], glow: [.56, .185, .042], cloud: [.028, .028, .058], haze: [.014, .024, .054], beam: [.15, .055, .025], light: [.46, .62, 1], power: .9, env: 1.8, stars: 1, lamp: 1, mist: 1 }],
  [-4, { top: [.020, .042, .130], mid: [.070, .095, .230], low: [.25, .165, .230], glow: [1.35, .42, .10], cloud: [.30, .10, .11], haze: [.075, .068, .115], beam: [.55, .20, .08], light: [.6, .6, .9], power: 0, env: 1.15, stars: .3, lamp: .9, mist: 1.15 }],
  [1, { top: [.060, .125, .330], mid: [.180, .220, .420], low: [.56, .350, .300], glow: [2.1, .82, .24], cloud: [.95, .36, .22], haze: [.20, .150, .175], beam: [1.35, .60, .22], light: [1, .40, .13], power: 1.5, env: .85, stars: 0, lamp: .6, mist: 1.3 }],
  [10, { top: [.080, .200, .520], mid: [.230, .370, .640], low: [.68, .550, .450], glow: [1.45, .88, .44], cloud: [1.15, .74, .50], haze: [.33, .30, .32], beam: [1.05, .62, .30], light: [1, .64, .34], power: 4.6, env: .82, stars: 0, lamp: .15, mist: 1 }],
  [29, { top: [.045, .150, .480], mid: [.150, .340, .740], low: [.40, .570, .780], glow: [.26, .22, .14], cloud: [1.05, 1.02, .98], haze: [.27, .36, .49], beam: [.40, .30, .17], light: [1, .84, .62], power: 7, env: .92, stars: 0, lamp: 0, mist: .42 }],
];
const smooth = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const mix = <T extends number | RGB>(a: T, b: T, k: number): T => (typeof a === "number" ? a + ((b as number) - a) * k : (a as RGB).map((x, i) => x + ((b as RGB)[i]! - x) * k)) as T;
function at(e: number): Key {
  const i = Math.max(0, KEYS.findLastIndex(([x]) => x <= e)), [a, p] = KEYS[i]!, [b, q] = KEYS[Math.min(i + 1, KEYS.length - 1)]!, k = b > a ? Math.min(1, Math.max(0, (e - a) / (b - a))) : 0;
  return Object.fromEntries((Object.keys(p) as (keyof Key)[]).map((n) => [n, mix(p[n], q[n], k)])) as unknown as Key;
}

/** Göğün rengi; su da yansımasını buradan okur. Yönler dünya eksenlerindedir, bulut dokusunda doğu ufku (-x) u = 0'dır. flow: geçişte bulutlar akar, iki örnek arasında yer değiştirip başladıkları düzende durur. */
export const SKY_GLSL = `
uniform sampler2D clouds; uniform vec3 top, mid, low, glow, cloudTint, sunDir, moonDir; uniform vec3 pole; uniform float stars, drift, turn, clock, disc, flow;
float h21(vec2 p) { p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
vec3 skyColor(vec3 d) {
  float el = degrees(asin(clamp(d.y, -1., 1.))), up = max(el, 0.), se = degrees(asin(sunDir.y));
  float az = degrees(acos(clamp(dot(normalize(d.xz + 1e-5), normalize(sunDir.xz)), -1., 1.))), near = exp(-az * az / 3400.), wide = exp(-az * az / 9000.);
  vec3 c = mix(mix(low, mid, pow(min(up / 24., 1.), .7)), top, pow(clamp((el - 13.) / 58., 0., 1.), .75));
  vec3 fire = glow * near * exp(-up / 5.) + glow * vec3(.24, .22, .40) * wide * exp(-up / 15.);
  vec2 uv = vec2(atan(d.z, d.x) / 6.2831853 + .5 + drift, clamp(up / 90., .002, .998)); float cl = textureLod(clouds, uv + vec2(flow * .09, 0.), 0.).r; if (flow > 0.) cl = mix(cl, textureLod(clouds, uv + vec2((flow - 1.) * .09, 0.), 0.).r, flow); float n = (cl - .5) * 2.4, det = exp(clamp(n, -1.4, 1.4));
  vec3 col = c * (.5 + .5 * det) + fire * (.3 + .7 * det);
  col = mix(col, cloudTint * (.42 + .58 * wide) + fire * .4, smoothstep(.0, 1.05, n) * .8 * smoothstep(0., 7., up));
  float mu = dot(d, sunDir), aura = max(mu, 0.); col += glow * (pow(aura, 60.) * .30 + pow(aura, 700.) * 1.3) * smoothstep(-6., 2., se);
  if (disc > .5 && el > -.4) {
    col += vec3(1., .72, .42) * 26. * smoothstep(.99983, .99991, mu) * smoothstep(-2., 1., se);
    float cover = smoothstep(.45, -.1, n);
    if (stars > .01) { // yıldızlar gök kutbunun çevresinde doğudan batıya döner; iki boy, parlak olanlar titrer
      vec3 e = cross(pole, vec3(1., 0., 0.)); float ca = cos(turn), sa = sin(turn), qx = d.x, qy = dot(d, e); vec3 q = vec3(qx * ca - qy * sa, dot(d, pole), qx * sa + qy * ca); float lon = atan(q.z, q.x) * 57.29578, lat = degrees(asin(clamp(q.y, -1., 1.)));
      for (int i = 0; i < 2; i++) { float s = i == 0 ? 1.5 : .62; float row = floor(lat * s); vec2 p = vec2(lon * max(.03, cos(radians((row + .5) / s))) * s + float(i) * 17.3, lat * s), id = floor(p); float r = h21(id), m = h21(id + 7.7); vec2 o = (vec2(h21(id + 3.1), h21(id + 5.3)) - .5) * .7; float l = length(fract(p) - .5 - o) / s, w = i == 0 ? .052 : .085;
        if (r > .52) col += mix(vec3(.72, .84, 1.), vec3(1., .84, .66), m) * smoothstep(w, w * .25, l) * (i == 0 ? .5 : 1.7 * (.8 + .2 * sin(clock * (1.5 + m * 3.) + m * 40.))) * (.2 + m * .8) * stars * cover * smoothstep(1., 12., el); }
    }
    // Dolunay: küre gerçekten güneşin yönünden aydınlanır; denizleri koyu, kenarı yumuşak, çevresinde solgun hale.
    vec3 e1 = normalize(cross(vec3(0., 1., 0.), moonDir)), e2 = cross(moonDir, e1); vec2 m = vec2(dot(d, e1), dot(d, e2)) / .0175; if (dot(d, moonDir) > .8) {
      float r = length(m), dark = smoothstep(4., -7., se), face = smoothstep(1.03, .965, r), a = mix(.4, 1., dark) * smoothstep(-1., 1.5, el); vec3 nm = normalize(e1 * m.x + e2 * m.y - moonDir * sqrt(max(0., 1. - r * r))); float lit = smoothstep(-.04, .22, dot(nm, sunDir));
      vec2 q = m * 1.7 + 4.; float sea = 0., w = .55; for (int i = 0; i < 4; i++) { vec2 b = floor(q), f = fract(q); f = f * f * (3. - 2. * f); sea += w * mix(mix(h21(b), h21(b + vec2(1., 0.)), f.x), mix(h21(b + vec2(0., 1.)), h21(b + 1.), f.x), f.y); w *= .5; q = q * 2.1 + 3.7; }
      vec3 tone = mix(vec3(1.9, 1.15, .62), vec3(1.75, 1.72, 1.6), smoothstep(1., 11., el)) * mix(1., .52, smoothstep(.42, .72, sea)) * (.82 + .18 * sqrt(max(0., 1. - r * r)));
      float veil = mix(.35, 1., cover); col = mix(col, tone * lit, face * a * veil); col += mix(vec3(.42, .26, .14), vec3(.20, .25, .36), smoothstep(1., 11., el)) * (exp(-max(r - 1., 0.) * .55) * .42 + exp(-r * .10) * .10) * a * dark * (1. - face) * mix(.55, 1., cover); }
  }
  // Ufkun altı: yakın yer rengi, yalnız ortam ışığında görünür.
  return el < 0. ? mix(col, low * vec3(.34, .30, .24) + glow * near * .04, smoothstep(0., -5., el)) : col;
}`;

/** Canlı gök: tek sayıyla (güneşin saat açısı) bütün renkleri, güneşi, ayı ve ortam ışığını sürer. */
export class Sky {
  readonly mesh: Mesh; readonly env: Scene; key: Key = at(-15); height = -15; private moonlight = 1;
  /** Işığın geldiği yön: güneş doğana kadar ay, sonra güneş. */
  readonly light = new Vector3(); private target: WebGLRenderTarget | null = null; private pmrem: PMREMGenerator | null = null;
  readonly u;
  constructor(clouds: Texture) {
    const c = () => ({ value: new Color() }), v = () => ({ value: new Vector3(0, 1, 0) }), n = (x = 0) => ({ value: x });
    this.u = { clouds: { value: clouds }, top: c(), mid: c(), low: c(), glow: c(), cloudTint: c(), haze: c(), beam: c(), lightColor: c(), sunDir: v(), moonDir: v(), stars: n(), drift: n(), turn: n(), flow: n(), pole: { value: POLE }, clock: n(), disc: n(1), lamp: n(1), mist: n(1), sunPower: n() };
    const m = new ShaderMaterial({ side: BackSide, depthWrite: false, uniforms: this.u, vertexShader: "varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }", fragmentShader: `varying vec3 vD; ${SKY_GLSL} void main() { gl_FragColor = vec4(skyColor(normalize(vD)), 1.); }` });
    this.mesh = new Mesh(new BoxGeometry(20, 20, 20), m); this.mesh.frustumCulled = false; this.mesh.renderOrder = -10; this.env = new Scene(); const copy = this.mesh.clone(); this.env.add(copy); this.set(HOUR.night);
  }
  set(hour: number) {
    const u = this.u, h = ((hour % 360) + 360) % 360; place(u.sunDir.value, h, SUN); const e = this.height = Math.asin(u.sunDir.value.y) / RAD, s = this.key = at(e);
    // Ay akşam güneşten biraz sonra doğar, sabah ondan biraz önce batar; geçişte ikisi de ayrı ayrı görülsün diye gece boyunca payı kayar.
    place(u.moonDir.value, h - 180 - 16 + 22 * smooth(131, 235, h) * (1 - smooth(275, 330, h)), MOON);
    for (const [n, x] of [["top", s.top], ["mid", s.mid], ["low", s.low], ["glow", s.glow], ["cloudTint", s.cloud], ["haze", s.haze], ["beam", s.beam], ["lightColor", s.light]] as const) u[n].value.setRGB(...x);
    u.stars.value = s.stars; u.lamp.value = s.lamp; u.mist.value = s.mist; u.turn.value = -(h - HOUR.night) * RAD; const day = e > -4; u.sunPower.value = day ? s.power * smooth(-1.5, 3, e) : 0; this.moonlight = smooth(-1, 6, Math.asin(u.moonDir.value.y) / RAD);
    if (day) this.light.copy(u.sunDir.value).setY(Math.max(.035, u.sunDir.value.y)).normalize(); else this.light.copy(u.moonDir.value).setY(Math.max(.42, u.moonDir.value.y)).normalize();
  }
  get power() { return this.height > -4 ? this.u.sunPower.value : this.key.power * this.moonlight; }
  /** Ortam ışığını göğün o anki hâlinden yeniden süzer. */
  bake(r: WebGLRenderer): Texture {
    this.pmrem ??= new PMREMGenerator(r); this.u.disc.value = 0; const next = this.pmrem.fromScene(this.env, 0, .1, 100); this.u.disc.value = 1; this.target?.dispose(); this.target = next; return next.texture;
  }
  dispose() { this.target?.dispose(); this.pmrem?.dispose(); this.mesh.geometry.dispose(); (this.mesh.material as ShaderMaterial).dispose(); }
}
