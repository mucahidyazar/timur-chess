/** Ses: ElevenLabs ile üretilmiş dosyalar, tek Web Audio çıkışı. Tarayıcı kuralı gereği ilk dokunuşta açılır. */
const LOOPS = ["wind", "camp", "night", "day", "music"] as const;
const SHOTS = ["lift", "place-1", "place-2", "place-3", "capture-1", "capture-2", "check", "swap", "start", "dive", "win", "lose", "draw", "click", "deny", "badge", "clock", "dawn", "dusk"] as const;
export type Loop = (typeof LOOPS)[number]; export type Shot = (typeof SHOTS)[number];
const KEY = "timur-satranci-ses", buffers = new Map<string, Promise<AudioBuffer | null>>(), gains = new Map<Loop, GainNode>();
let ctx: AudioContext | null = null, master: GainNode, on = localStorage.getItem(KEY) !== "0", levels: Record<Loop, number> = { wind: 0, camp: 0, night: 0, day: 0, music: 0 };
export const soundOn = () => on;

function buffer(name: string) {
  let b = buffers.get(name);
  if (!b) buffers.set(name, (b = fetch(`/assets/sounds/${name}.mp3`).then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.arrayBuffer(); }).then((a) => ctx!.decodeAudioData(a)).catch((e) => { console.warn("ses yüklenemedi", name, e); return null; })));
  return b;
}
/** Sonu başına karıştırılmış, eki duyulmayan döngü. */
function seamless(b: AudioBuffer, seconds: number) {
  const x = Math.floor(seconds * b.sampleRate), n = b.length - x, out = ctx!.createBuffer(b.numberOfChannels, n, b.sampleRate);
  for (let c = 0; c < b.numberOfChannels; c++) { const s = b.getChannelData(c), d = out.getChannelData(c); d.set(s.subarray(0, n)); for (let i = 0; i < x; i++) { const k = i / x; d[i] = s[i] * Math.sqrt(k) + s[n + i] * Math.sqrt(1 - k); } }
  return out;
}
/** İlk kullanıcı hareketinde çağrılır. */
export function unlock() {
  if (ctx) { if (on && !document.hidden) void ctx.resume(); return; }
  if (!on) return;
  ctx = new AudioContext(); master = ctx.createGain(); master.connect(ctx.destination); void ctx.resume();
  for (const name of LOOPS) void buffer(name).then((b) => { if (!b) return; const g = ctx!.createGain(), s = ctx!.createBufferSource(); g.gain.value = 0; s.buffer = seamless(b, 2.5); s.loop = true; s.connect(g).connect(master); s.start(); gains.set(name, g); ease(name); });
  for (const name of SHOTS) void buffer(name);
}
const ease = (n: Loop, t = .9) => { const g = gains.get(n); if (g && ctx) g.gain.setTargetAtTime(levels[n], ctx.currentTime, t); };
export function ambience(next: Record<Loop, number>) { levels = next; for (const n of LOOPS) ease(n); }
export function sfx(name: Shot, volume = 1, { rate = 1, pan = 0, delay = 0 } = {}) {
  if (!ctx || !on || ctx.state !== "running") return;
  void buffer(name).then((b) => { if (!b || !on) return; const s = ctx!.createBufferSource(), g = ctx!.createGain(), p = ctx!.createStereoPanner(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = volume; p.pan.value = pan; s.connect(g).connect(p).connect(master); s.start(ctx!.currentTime + delay); });
}
export function setSound(v: boolean) { on = v; localStorage.setItem(KEY, v ? "1" : "0"); if (v) unlock(); else void ctx?.suspend(); }
document.addEventListener("visibilitychange", () => { if (document.hidden) void ctx?.suspend(); else if (on) void ctx?.resume(); });
