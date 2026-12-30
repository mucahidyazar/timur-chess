import {
  ACESFilmicToneMapping, BasicShadowMap, Color, DirectionalLight, MathUtils, PCFShadowMap, PerspectiveCamera, Scene, SpotLight, Vector3, WebGLRenderer,
} from "three";
import type { Position, Side } from "../engine/board.ts";
import { FILE_OF, RANK_OF, SQUARES } from "../engine/board.ts";
import { buildBoard } from "./board.ts";
import { Marks, Post, Sparks, type MarkKind } from "./effects.ts";
import { CAMP, Hill, HILL_STEPS, LAMP, loadHill, WIND } from "./hill.ts";
import { worldX, worldZ } from "./layout.ts";
import { loadIcons, loadModels, Pieces } from "./pieces.ts";
import { HOUR, LAPSE, Sky } from "./sky.ts";
import { comparesDepth } from "./depth.ts";
import { prepare } from "./loaders.ts";
import { release } from "./release.ts";
import { loadTextures } from "./textures.ts";

/** Kamera: hedef nokta çevresinde yön, eğim (radyan) ve uzaklık. */
export interface Pose { yaw: number; pitch: number; dist: number; x: number; y: number; z: number; fov: number; focus?: number; /** 1: dar ekranda bütün tahta genişliği sığsın. */ fit?: number; /** 0: menü, hükümdarlar öne eğik, toz ve kor uçuşur; 1: maç. */ seat?: number; /** 1: uzaklık ekran oranına göre düzeltilmez. */ exact?: number }
export const POSES = {
  /** Açılış: tepe ortada küçük kalır; vadi, iki ordu ve dağlar bütün genişliğiyle görünür. */
  menu: { yaw: Math.PI / 2, pitch: .115, dist: 205, x: 0, y: 27, z: 38, fov: 46, focus: 30000, seat: 0 },
  match: { yaw: 0, pitch: .76, dist: 18.2, x: 0, y: .2, z: 0, fov: 37, focus: 8.5, fit: 1 },
  setup: { yaw: 1.2, pitch: .27, dist: 62, x: 0, y: 1.5, z: 0, fov: 33, focus: 1600, seat: 0 },
  hero: { yaw: 1.05, pitch: .2, dist: 10.5, x: -.5, y: 1.3, z: 1.6, fov: 32, focus: 2.9, seat: .4 },
  top: { yaw: 0, pitch: 1.5, dist: 27.5, x: 0, y: 0, z: 0, fov: 30, focus: 20, fit: 1 },
  close: { yaw: .3, pitch: .3, dist: 6.4, x: .4, y: .85, z: 3.2, fov: 30, focus: 1.7 },
} satisfies Record<string, Pose>;
export type PoseName = keyof typeof POSES;
const KEYS = ["yaw", "pitch", "dist", "x", "y", "z", "fov", "focus", "fit", "seat", "exact"] as const;
const BASE = { focus: 9, fit: 0, seat: 1, exact: 0 } as Record<string, number>;
/** Uzaklık orantılı değişir: yüzlerce birimden tahtaya inerken yaklaşma hızı sabit hissedilir. */
export const blend = (a: Pose, b: Pose, k: number): Pose => Object.fromEntries(KEYS.map((n) => [n, n === "dist" ? a.dist * (b.dist / a.dist) ** k : (a[n] ?? BASE[n]!) + ((b[n] ?? BASE[n]!) - (a[n] ?? BASE[n]!)) * k])) as unknown as Pose;
const smooth = (k: number) => k * k * k * (k * (k * 6 - 15) + 10);

export class Stage {
  private renderer: WebGLRenderer; private scene = new Scene(); private camera = new PerspectiveCamera(30, 1, .8, 16000);
  private post!: Post; private sky!: Sky; private lamp!: SpotLight; private marks = new Marks(); private sparks = new Sparks(); private pieces!: Pieces; private hill!: Hill; private key!: DirectionalLight; private reach = 0;
  /** Rüzgârın saati ve oturulan tarafa dönüş (0 Timur, π Bayezid). */
  private clock = 0; private turn = 0; private lite = matchMedia("(pointer: coarse)").matches; private beat = 0;
  private pose: Pose = { ...POSES.setup }; private offset = { yaw: 0, pitch: 0, zoom: 1 }; private wanted = { yaw: 0, pitch: 0, zoom: 1 };
  private flight: { from: Pose; to: Pose; start: number; ms: number; done: () => void } | null = null;
  private hop: { a: Position; b: Position; start: number; ms: number; landed: boolean; quiet: boolean; done: () => void } | null = null;
  /** Günün saati (güneşin saat açısı) ve süren geçiş: q ilerleme, dir ileri ya da geri, pace hızlandırma. */
  private hour = HOUR.night; private lapse: { day: boolean; q: number; dir: 1 | -1; pace: number; ms: number; done: () => void } | null = null; private shade = 0;
  /** Geçişte kamera otağın çevresinde döner; ağırlık 0 (ekranın kendi duruşu) ile 1 (tur) arasında yürür. */
  private tour = 0; private touring = false; onTour: (on: boolean) => void = () => {};
  private goal: Position | null = null; private flatGoal = 0; private flatAt = 0;
  /** Taş kareye değdiği an. */
  onLand: (a: Position, b: Position, x: number) => void = () => {};
  private raf = 0; private dirty = true; private last = 0; private side: Side = 0; private ratio: number; private slow = 0; private observer: ResizeObserver;
  private inset = { right: 0, bottom: 0 }; private room = { right: 0, bottom: 0 };
  /** Uzaktan ölçüm için: son karelerin süreleri (ms). */
  readonly frames: number[] = [];
  /** Menü bir kez gösterildi; sonraki dönüşlerde kamera uçarak uzaklaşır. */
  warm = false;
  controls = true; reduced = false;
  /** Ekran kartı sahneyi bıraktı (true) ya da geri verdi (false). */
  onLost: (lost: boolean) => void = () => {};
  /** Tuvalin boyu ya da boş bırakılan kenarı değişti; düz tahta yerini buna göre yeniden alır. */
  followLayout(f: () => void) { this.layout = f; return () => { this.layout = () => {}; }; }
  private layout = () => {};
  onPick: (square: number) => void = () => {};
  private abort = new AbortController();

  private canvas: HTMLCanvasElement;
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", alpha: false });
    this.renderer.toneMapping = ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = comparesDepth() ? PCFShadowMap : BasicShadowMap; this.renderer.shadowMap.autoUpdate = false; this.renderer.info.autoReset = false;
    this.ratio = Math.min(devicePixelRatio, 1.75);
    this.observer = new ResizeObserver(() => this.resize()); this.observer.observe(canvas.parentElement!); this.resize();
    this.listen();
  }

  async load(progress: (k: number) => void = () => {}) {
    prepare(this.renderer); let step = 0; const total = 24 + HILL_STEPS, tick = () => progress(++step / total);
    const [t, models, icons, land] = await Promise.all([loadTextures(), loadModels(tick), loadIcons(), loadHill(tick)]);
    if (this.abort.signal.aborted) return;
    const s = this.scene;
    // İki ana ışık: gökteki (güneş, gece ay) ve otağdaki fener. Dolaylı payları Cycles'ta pişirildi, burada yalnız doğrudan ışık ve gölge hesaplanır.
    const sky = this.sky = new Sky(t.clouds), key = this.key = new DirectionalLight(new Color(1, 1, 1), 1), lamp = this.lamp = new SpotLight(new Color(1, .70, .40), 1, 150, 1.22, .55, 2);
    lamp.position.copy(LAMP).add(new Vector3(-1.6, 0, 1.2)); lamp.castShadow = true; lamp.shadow.mapSize.setScalar(this.lite ? 1024 : 2048); lamp.shadow.radius = 5; lamp.shadow.bias = -.0006; lamp.shadow.normalBias = .03; lamp.shadow.camera.near = 2;
    key.castShadow = true;
    key.shadow.mapSize.setScalar(this.lite ? 2048 : 4096); key.shadow.radius = 4; key.shadow.bias = -.0004; key.shadow.normalBias = .03;
    this.hill = new Hill(t, land, this.lite, sky); this.post = new Post(this.ratio >= 1.5 ? 2 : 4, { sunDir: sky.u.sunDir, haze: sky.u.haze, beam: sky.u.beam, mist: sky.u.mist, lamp: sky.u.lamp, fires: { value: this.hill.glow }, camp: { value: new Vector3(...CAMP) } }); // yoğun ekranda 2 örnek yeter
    this.light(this.hour); this.resize(); s.add(sky.mesh, key, lamp, lamp.target, buildBoard(t), this.hill.group, this.marks.group, this.sparks.points);
    this.pieces = new Pieces(models, t, icons); s.add(this.pieces.group);
    await this.renderer.compileAsync(s, this.camera);
    if (this.abort.signal.aborted) return;
    this.raf = requestAnimationFrame(this.frame);
  }

  // --- günün saati ----------------------------------------------------
  private light(hour: number, env = true) {
    const s = this.sky, u = s.u; this.hour = hour; s.set(hour); if (env) this.scene.environment = s.bake(this.renderer); this.scene.environmentIntensity = s.key.env;
    this.key.color.copy(u.lightColor.value); this.key.intensity = s.power; this.key.position.copy(s.light).multiplyScalar(130); this.lamp.intensity = 1750 * u.lamp.value; this.touch(true);
  }
  /** Zaman hızla akar: batan gök cismi izlenir, sonra karşı ufukta öbürü doğar. Yarıda ters basılırsa zaman geri sarar. now: geçişsiz kurar. */
  setDay(on: boolean, now = false): Promise<void> {
    const to = on ? HOUR.day : HOUR.night, l = this.lapse; if (!this.sky) { this.hour = to; return Promise.resolve(); }
    if (l && !now) { const dir = l.day === on ? 1 : -1; if (dir !== l.dir) { l.dir = dir; l.pace = 1; } this.touring = !this.isFlat; return Promise.resolve(); }
    if (now || this.reduced || document.hidden) { l?.done(); this.lapse = null; this.sky.u.flow.value = 0; if (Math.abs(this.hour % 360 - to) > .01) this.light(to); return Promise.resolve(); }
    if (Math.abs(this.hour % 360 - to) < .01) return Promise.resolve();
    this.touring = !this.isFlat; return new Promise((done) => { this.lapse = { day: on, q: 0, dir: 1, pace: 1, ms: this.touring ? 17000 : 8000, done }; this.onTour(this.touring); this.touch(); });
  }
  /** Turu kısaltır: kamera yerine döner, zaman hızlanıp yeni saate ulaşır. */
  skip() { if (this.lapse && this.touring) { this.lapse.pace = 9; this.touring = false; this.onTour(false); } }

  // --- konum ve hamle -------------------------------------------------
  setPosition(p: Position) { this.hop?.done(); this.hop = null; this.goal = p; this.pieces.show(p); this.touch(true); }
  /** Kaydırma ile yönetilen an; kıvılcım isteğe bağlı. */
  setMoment(a: Position, b: Position, k: number, sparkle = false) {
    this.hop?.done(); this.hop = null; this.goal = k < .5 ? a : b; this.pieces.tween(a, b, k);
    if (sparkle && !this.reduced) this.trail(a, b, .24);
    this.touch(true);
  }
  /** Taşlar bulundukları yerden verilen konuma sessizce yürür (menüdeki oyundan başlangıç dizilişine dönüş gibi). */
  settle(p: Position) {
    const a = this.goal; if (a === p) return; if (!a || this.reduced || document.hidden || a.ids.every((x, i) => x === p.ids[i])) { this.setPosition(p); return; }
    this.hop?.done(); this.goal = p; this.hop = { a, b: p, start: performance.now(), ms: 1300, landed: true, quiet: true, done: () => {} }; this.touch();
  }
  play(a: Position, b: Position): Promise<void> {
    this.hop?.done(); this.hop = null; this.goal = b;
    if (this.reduced || document.hidden) { this.setPosition(b); this.land(a, b); return Promise.resolve(); }
    let d = 0; for (let s = 0; s < SQUARES; s++) if (b.ids[s] && a.ids[s] !== b.ids[s]) { const o = a.ids.indexOf(b.ids[s]!); if (o >= 0) d = Math.max(d, Math.hypot(worldX(s) - worldX(o), worldZ(s) - worldZ(o))); }
    return new Promise((done) => { this.hop = { a, b, start: performance.now(), ms: 420 + Math.min(420, d * 60), landed: false, quiet: false, done }; this.touch(); });
  }
  private land(a: Position, b: Position) { let x = 0; for (let s = 0; s < SQUARES; s++) if (b.ids[s] && a.ids[s] !== b.ids[s]) x = worldX(s); this.onLand(a, b, this.side ? -x : x); }
  /** Uçan taşın ardındaki kıvılcımlar; rate milisaniyedeki tane sayısıdır, kare hızından bağımsızdır. */
  private step = 0; private spill = 0;
  private trail(a: Position, b: Position, rate: number) {
    this.spill += this.step * rate; const n = Math.floor(this.spill); if (!n) return; this.spill -= n;
    for (const p of this.pieces.placed) if (p.y > .06 && a.ids[p.square] !== b.ids[p.square]) this.sparks.emit(p.x, p.y + .05, p.z, n, .35, .35, performance.now() / 1000);
  }
  setMarks(list: { square: number; kind: MarkKind }[]) { this.list = list; this.drawMarks(); }
  setSide(s: Side) { this.side = s; if (this.reduced || !this.flight && (this.pose.seat ?? 1) < .01) this.turn = s * Math.PI; this.pieces.facing = s; this.pieces.redraw(); this.touch(true); }

  // --- kamera ---------------------------------------------------------
  setPose(p: Pose) { this.flight = null; this.pose = { ...p }; this.touch(); }
  fly(to: Pose, ms = 2200): Promise<void> {
    this.wanted = { yaw: 0, pitch: 0, zoom: 1 };
    if (this.reduced) { this.offset = { ...this.wanted }; this.setPose(to); return Promise.resolve(); }
    this.flight?.done();
    return new Promise((done) => { this.flight = { from: { ...this.pose }, to, start: performance.now(), ms, done }; this.touch(); });
  }
  // --- düz görünüm: aynı tahta, tam tepeden ------------------------------
  private flatPose(): Pose { const w = Math.max(1, this.canvas.clientWidth - this.inset.right), h = Math.max(1, this.canvas.clientHeight - this.inset.bottom), fov = 24; return { yaw: 0, pitch: Math.PI / 2, dist: Math.max(14.5, 14.3 * h / w) / (2 * Math.tan(MathUtils.degToRad(fov / 2))), x: 0, y: 0, z: 0, fov, focus: 60, exact: 1 }; }
  /** Kamera tepeye vardığında karelerin ekrandaki yeri: 13 sütunluk ızgaranın sol üst köşesi ve kare boyu (px). */
  flatLayout() { const p = this.flatPose(), w = this.canvas.clientWidth - this.inset.right, h = this.canvas.clientHeight - this.inset.bottom, cell = h / (2 * Math.tan(MathUtils.degToRad(p.fov / 2)) * p.dist); return { cell, x: w / 2 - cell * 6.5, y: h / 2 - cell * 5 }; }
  get isFlat() { return this.flatGoal === 1; }
  setFlat(on: boolean, ms = 1200) { if (on === this.isFlat) { if (on && !this.flight) this.setPose(this.flatPose()); return; } this.flatGoal = on ? 1 : 0; this.flatAt = performance.now() + (on && !this.reduced ? ms * .42 : 0); if (this.reduced) { this.pieces.flat = this.flatGoal; this.pieces.redraw(); } if (on) void this.fly(this.flatPose(), ms); this.touch(true); }
  resetView() { this.wanted = { yaw: 0, pitch: 0, zoom: 1 }; if (this.reduced) this.offset = { ...this.wanted }; this.touch(); }
  /** Arayüz panellerinin örttüğü alan; tahta kalan boşluğun ortasında durur. */
  setInset(right: number, bottom: number, now = false) { this.inset = { right, bottom }; if (now || this.reduced) this.room = { ...this.inset }; this.touch(); this.layout(); }
  private aim() {
    // Tur: hedef otağdır, kamera gökteki cismin tam karşısına geçer. Turun yarısından sonra yön bir tur eksiltilir ki dönüş kısa yoldan olsun.
    const T = smooth(this.tour), l = this.lapse, look = l ? LAPSE[l.day ? "day" : "night"].look(l.q) : 0;
    const p = T > 0 ? blend(this.pose, { yaw: Math.PI / 2 - MathUtils.degToRad(look > 180 && !(l && l.q < .5) ? look - 360 : look), pitch: .092, dist: 200, x: 0, y: 34, z: 0, fov: 48, focus: 30000, seat: 0 }, T) : this.pose;
    const o = this.offset, { width: w, height: h } = this.canvas.getBoundingClientRect(), fw = Math.max(1, w - this.room.right * (1 - T)), fh = Math.max(1, h - this.room.bottom * (1 - T)), aspect = fw / fh;
    // Dar ekranda bütün tahta genişliği sığana kadar uzaklaş ve biraz yukarıdan bak.
    const fit = p.fit ?? 0, need = MathUtils.lerp(MathUtils.lerp(MathUtils.clamp(1.1 / aspect, 1, 1.5), Math.max(1, 1.19 / aspect), fit), 1, p.exact ?? 0), tall = fit * MathUtils.clamp(1.25 - aspect, 0, .6) * .42;
    const pitch = MathUtils.clamp(p.pitch + o.pitch + tall, .1, Math.PI / 2), seat = p.seat ?? 1, sway = this.reduced ? 0 : 1 - seat, yaw = p.yaw + o.yaw + this.turn * seat + sway * Math.sin(this.clock * .11) * .05, dist = p.dist * need * o.zoom, q = this.turn * seat, pz = p.z * (1 - tall), x = p.x * Math.cos(q) + pz * Math.sin(q), z = pz * Math.cos(q) - p.x * Math.sin(q);
    // Fener oturulan tarafa hafifçe yaklaşır: öndeki taşların sırtı karanlıkta kalmaz.
    this.lamp.position.set(LAMP.x - 1.6, LAMP.y, LAMP.z + 1.2 + (6.2 * Math.cos(q) - 1.2) * seat);
    this.camera.fov = p.fov; this.camera.position.set(x + Math.sin(yaw) * Math.cos(pitch) * dist, p.y + Math.sin(pitch) * dist + sway * Math.sin(this.clock * .17) * .35, z + Math.cos(yaw) * Math.cos(pitch) * dist);
    this.camera.up.set(-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch)); this.camera.lookAt(x, p.y, z); // tam tepede de yönü belirli kalır
    this.camera.setViewOffset(fw, fh, 0, 0, w, h); this.camera.aspect = aspect; this.camera.near = MathUtils.clamp(dist * .06, .5, 4); this.camera.updateProjectionMatrix();
    // Gölge haritası yakında yalnız masayı, uzakta bütün düzlüğü kapsar.
    const reach = MathUtils.clamp(Math.round(dist * .62 + 2), 13, 84); if (reach !== this.reach) { this.reach = reach; Object.assign(this.key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 10, far: 270 }); this.key.shadow.camera.updateProjectionMatrix(); this.lamp.shadow.focus = MathUtils.clamp(reach / 60, .38, 1); this.renderer.shadowMap.needsUpdate = true; }
    if (this.hill.update(this.clock, seat, pitch, yaw, this.camera.position, this.canvas.height)) this.renderer.shadowMap.needsUpdate = true; if (seat > 0 && seat < 1) this.renderer.shadowMap.needsUpdate = true;
    this.post.focus.distance = dist; this.post.focus.range = (p.focus ?? 9) * Math.max(1, need * o.zoom);
  }

  // --- girdi ----------------------------------------------------------
  private listen() {
    const c = this.canvas, signal = this.abort.signal, touches = new Map<number, PointerEvent>(); let start: PointerEvent | null = null, moved = false, pinch = 0;
    c.addEventListener("pointerdown", (e) => { touches.set(e.pointerId, e); this.pointer = { x: e.clientX, y: e.clientY }; start = e; moved = touches.size > 1; c.setPointerCapture(e.pointerId); }, { signal });
    c.addEventListener("pointermove", (e) => {
      const was = touches.get(e.pointerId);
      if (!was) { if (e.pointerType === "mouse") this.pointer = { x: e.clientX, y: e.clientY }; return; }
      if (start && Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) > (e.pointerType === "mouse" ? 7 : 12)) { moved = true; this.pointer = null; }
      touches.set(e.pointerId, e);
      if (!this.controls || this.tour || !moved) return;
      if (touches.size === 2) { const [a, b] = [...touches.values()] as [PointerEvent, PointerEvent], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pinch) this.zoom(pinch / d); pinch = d; return; }
      this.wanted.yaw = MathUtils.clamp(this.wanted.yaw - (e.clientX - was.clientX) * .0042, -1.25, 1.25);
      this.wanted.pitch = MathUtils.clamp(this.wanted.pitch + (e.clientY - was.clientY) * .0034, -.5, .76); this.touch();
    }, { signal });
    const up = (e: PointerEvent) => { touches.delete(e.pointerId); this.pointer = e.pointerType === "mouse" ? { x: e.clientX, y: e.clientY } : null; pinch = 0; if (!moved && e.type === "pointerup" && this.controls && !this.tour) { const s = this.pick(e.clientX, e.clientY); this.onPick(s); } };
    c.addEventListener("pointerup", up, { signal }); c.addEventListener("pointercancel", up, { signal });
    c.addEventListener("pointerleave", () => { this.pointer = null; }, { signal });
    c.addEventListener("wheel", (e) => { if (!this.controls) return; e.preventDefault(); this.zoom(Math.exp(e.deltaY * .0011)); }, { signal, passive: false });
    document.addEventListener("visibilitychange", () => this.touch(), { signal });
    // three dokuları ve ağları kendisi yeniden yükler; burada yalnız bir kez hesaplanan gökyüzü ışığı ile gölgeler tazelenir.
    c.addEventListener("webglcontextlost", () => this.onLost(true), { signal });
    c.addEventListener("webglcontextrestored", () => { if (this.sky) this.light(this.hour); this.resize(); this.touch(true); this.onLost(false); }, { signal });
  }
  private zoom(k: number) { this.wanted.zoom = MathUtils.clamp(this.wanted.zoom * k, .34, 1.25); this.touch(); }

  /** Seçili taşın gidebileceği kareler ve şu an oynatılabilecek taşlar; seçimde ikisi de önceliklidir. */
  prefer = new Set<number>(); mine = new Set<number>(); held = -1;
  private wants(s: number) { return s >= 0 && (this.prefer.has(s) || this.mine.has(s)); }
  /** Ekrandaki noktanın karesi. Önce görünen gövde, sonra altındaki kare; ikisi de işe yaramıyorsa en yakındaki uygun taş (pad: hoş görülen piksel). */
  pick(cx: number, cy: number, pad = this.lite ? 24 : 13): number {
    if (!this.pieces) return -1;
    const b = this.canvas.getBoundingClientRect(), v = new Vector3((cx - b.left) / b.width * 2 - 1, 1 - (cy - b.top) / b.height * 2, .5).unproject(this.camera), o = this.camera.position, d = v.sub(o).normalize(), body = this.pieces.hit(o, d)?.square ?? -1;
    if (this.wants(body)) return body;
    const t = -o.y / d.y, x = o.x + d.x * t, z = o.z + d.z * t; let flat = -1;
    if (t > 0) { const f = Math.round(x + 5), r = Math.round(4.5 - z); for (let s = SQUARES - 1; s >= 0; s--) if (FILE_OF[s] === f && RANK_OF[s] === r) { flat = s; break; } }
    if (this.wants(flat)) return flat;
    let best = -1, near = pad; const at = new Vector3(), px = (y: number, p: { x: number; z: number }) => { at.set(p.x, y, p.z).project(this.camera); return [b.left + (at.x + 1) / 2 * b.width, b.top + (1 - at.y) / 2 * b.height] as const; };
    for (const p of this.pieces.placed) { if (!this.wants(p.square)) continue; const [x0, y0] = px(0, p), [x1, y1] = px(p.h * .85, p), dx = x1 - x0, dy = y1 - y0, k = MathUtils.clamp(((cx - x0) * dx + (cy - y0) * dy) / (dx * dx + dy * dy + 1e-6), 0, 1), w = Math.hypot(dx, dy) / p.h * p.r * .8, far = Math.hypot(cx - x0 - dx * k, cy - y0 - dy * k) - w; if (far < near) { near = far; best = p.square; } }
    return best >= 0 ? best : body >= 0 ? body : flat;
  }
  /** İşaretçinin altındaki oynatılabilir taş ya da gidilebilir kare parlar; dokunmatikte parmak basılıyken. */
  private pointer: { x: number; y: number } | null = null; private hover = -1; private list: { square: number; kind: MarkKind }[] = [];
  private drawMarks() { const h = this.prefer.has(this.hover) ? this.hover : -1; this.marks.set(h < 0 ? this.list : [...this.list.filter((m) => m.square !== h), { square: h, kind: this.list.some((m) => m.square === h && m.kind === "threat") ? "threat" : "hover" }]); this.touch(); }
  private glow(dt: number) {
    const p = this.pointer, live = this.controls && !this.tour && !this.flatGoal && !this.hop, s = p && live && !this.flight ? this.pick(p.x, p.y) : -1, h = this.wants(s) ? s : -1;
    if (h !== this.hover) { this.hover = h; this.canvas.style.cursor = h >= 0 ? "pointer" : ""; this.drawMarks(); }
    const goal = new Map<number, number>(); if (this.goal && live) { if (this.held >= 0) goal.set(this.goal.ids[this.held]!, .8); if (h >= 0 && this.goal.ids[h]) goal.set(this.goal.ids[h], this.prefer.has(h) ? -1 : 1); }
    if (this.pieces.warm(goal, this.reduced ? 1 : 1 - Math.exp(-dt / 70))) this.touch(true);
  }

  // --- çizim ----------------------------------------------------------
  private resize() {
    const p = this.canvas.parentElement!, w = Math.max(1, p.clientWidth), h = Math.max(1, p.clientHeight);
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h, false); this.canvas.style.width = `${w}px`; this.canvas.style.height = `${h}px`;
    this.post?.resize(Math.floor(w * this.ratio), Math.floor(h * this.ratio)); this.touch(); if (this.isFlat) { this.room = { ...this.inset }; this.setFlat(true); } this.layout();
  }
  private touch(shadows = false) { this.dirty = true; if (shadows) this.renderer.shadowMap.needsUpdate = true; }
  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const dt = this.step = Math.min(100, now - this.last); this.last = now;
    if (this.flight) {
      const f = this.flight, k = Math.min(1, (now - f.start) / f.ms); this.pose = blend(f.from, f.to, smooth(Math.max(0, k))); this.dirty = true;
      if (k >= 1) { this.flight = null; f.done(); }
    }
    const o = this.offset, w = this.wanted, g = this.reduced ? 1 : 1 - Math.exp(-dt / 85);
    if (Math.abs(o.yaw - w.yaw) + Math.abs(o.pitch - w.pitch) + Math.abs(o.zoom - w.zoom) > 1e-4) { o.yaw += (w.yaw - o.yaw) * g; o.pitch += (w.pitch - o.pitch) * g; o.zoom += (w.zoom - o.zoom) * g; this.dirty = true; }
    const m = this.room, i = this.inset, e = 1 - Math.exp(-dt / 260);
    if (Math.abs(m.right - i.right) + Math.abs(m.bottom - i.bottom) > .3) { m.right += (i.right - m.right) * e; m.bottom += (i.bottom - m.bottom) * e; this.dirty = true; }
    if (this.hop) {
      const h = this.hop, k = Math.min(1, Math.max(0, (now - h.start) / h.ms)); this.pieces.tween(h.a, h.b, k); if (!h.quiet && !this.flatGoal) this.trail(h.a, h.b, .3); this.touch(true);
      if (k > .93 && !h.landed) { h.landed = true; this.land(h.a, h.b); if (!this.flatGoal) for (const p of this.pieces.placed) if (h.a.ids[p.square] !== h.b.ids[p.square] && p.y > 0) this.sparks.emit(p.x, .06, p.z, h.a.ids[p.square] ? 70 : 26, 1.5, h.a.ids[p.square] ? 1.3 : .5, now / 1000); }
      if (k >= 1) { this.hop = null; h.done(); }
    }
    if (this.pieces.flat !== this.flatGoal && now > this.flatAt) { const d = dt / 520; this.pieces.flat = this.flatGoal ? Math.min(1, this.pieces.flat + d) : Math.max(0, this.pieces.flat - d); this.pieces.redraw(); this.touch(true); }
    const goal = this.side * Math.PI; if (Math.abs(goal - this.turn) > 1e-3) { this.turn += (goal - this.turn) * (1 - Math.exp(-dt / 420)); this.touch(true); } else this.turn = goal;
    // Rüzgâr: menüde her karede, maçta seyrek; telefonda maç sırasında durur.
    if (!this.reduced) { const calm = (this.pose.seat ?? 1) > .98; if (!calm || this.dirty || (!this.lite && ++this.beat % 2 === 0)) { this.clock += dt / 1000 * (calm && !this.dirty ? 2 : 1); if (!calm || !this.lite) this.dirty = true; } }
    if (this.lapse) {
      const l = this.lapse, t = LAPSE[l.day ? "day" : "night"]; l.q = Math.min(1, Math.max(0, l.q + dt / l.ms * l.dir * l.pace)); const end = l.dir > 0 ? l.q >= 1 : l.q <= 0, left = l.dir > 0 ? 1 - l.q : l.q;
      this.clock += dt / 1000 * 1.6 * Math.sin(l.q * Math.PI) ** 2; this.sky.u.flow.value = end ? 0 : l.q * l.q * (3 - 2 * l.q); this.light(t.hour(l.q), ++this.shade % 4 === 0 || end);
      if (this.touring && left < .11) { this.touring = false; this.onTour(false); } if (end) { this.lapse = null; this.hour = l.day === l.dir > 0 ? HOUR.day : HOUR.night; l.done(); }
    }
    if (this.tour > 0 || this.touring) { this.tour = Math.min(1, Math.max(0, this.tour + (this.touring ? 1 : -1) * dt / 1900)); this.dirty = true; }
    this.glow(dt); this.sky.u.clock.value = this.clock; this.sky.u.drift.value = .004 * Math.sin(this.clock * .012);
    if (this.sparks.tick(now / 1000, this.canvas.height)) this.dirty = true;
    if (!this.dirty || document.hidden) { this.slow = 0; return; }
    this.dirty = false; this.aim(); this.renderer.info.reset(); this.post.render(this.renderer, this.scene, this.camera, { time: this.clock, wind: WIND });
    this.frames.push(dt); if (this.frames.length > 240) this.frames.shift();
    // Kare süresi uzun kalırsa çözünürlük kademeyle iner.
    this.slow = dt > 21 ? this.slow + 1 : Math.max(0, this.slow - 1);
    if (this.slow > 24 && this.ratio > 1) { this.slow = 0; this.ratio = Math.max(1, this.ratio - .25); this.resize(); }
  };
  info() { return { calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles, ratio: this.ratio }; }
  dispose() { this.abort.abort(); this.observer.disconnect(); cancelAnimationFrame(this.raf); this.flight?.done(); this.hop?.done(); this.pieces?.dispose(); this.hill?.dispose(); this.post?.dispose(); this.sky?.dispose(); release(this.scene); this.renderer.dispose(); this.renderer.forceContextLoss(); }
}
