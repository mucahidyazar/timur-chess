// Oyunun seslerini ElevenLabs ile üretir. ELEVEN_ENV: içinde ELEVENLABS_API_KEY geçen .env dosyasının yolu.
// Kullanım: ELEVEN_ENV=... node tools/make-sounds.mjs [ad süzgeci]; var olan ham dosya yeniden üretilmez.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
const key = readFileSync(process.env.ELEVEN_ENV, "utf8").match(/^\s*(?:export\s+)?ELEVENLABS_API_KEY\s*=\s*["']?([^"'\s#]+)/m)?.[1];
if (!key) throw new Error("ELEVENLABS_API_KEY bulunamadı");
const RAW = "art/raw/sounds", OUT = "public/assets/sounds"; mkdirSync(RAW, { recursive: true }); mkdirSync(OUT, { recursive: true });
/** ad: [tarif, süre (sn), hedef ses düzeyi (LUFS), döngü mü] */
const FX = {
  "wind": ["Steady strong dry wind blowing over an open steppe hilltop, long smooth gusts rising and falling, fine sand hissing past, no voices, no music, natural field recording", 22, -26, true],
  "camp": ["Distant medieval army camp heard from a hill far away: faint crowd murmur, horses neighing now and then, far blacksmith hammering, tent canvas and banners flapping in the wind, no music, no clear words", 22, -28, true],
  "night": ["Quiet summer night on a steppe hilltop: soft steady crickets, a small campfire crackling close by, very light breeze, no voices, no music, natural field recording", 22, -28, true],
  "day": ["Early morning on an open steppe: skylarks and small birds singing at a distance, light breeze through dry grass, calm, no voices, no music, natural field recording", 22, -28, true],
  "dawn": ["Time-lapse sunrise: a soft rising airy whoosh swelling with warm shimmering harmonics, night crickets fading into morning birdsong, one distant rooster, gentle bright bloom at the end, no drums", 7.5, -21],
  "dusk": ["Time-lapse sunset: a soft descending airy whoosh with warm low harmonics, birdsong fading into night crickets, small fires igniting with a gentle whoof, calm dark ending, no drums", 7.5, -21],
  "lift": ["A heavy chess piece with a stone base gently lifted off a wooden board, tiny felt and wood scrape, very short, close dry recording", .6, -26],
  "place-1": ["A heavy stone based chess piece set down firmly on a thick solid walnut board, single deep wooden knock, short, close dry recording", .7, -20],
  "place-2": ["Heavy marble chess piece put down on a thick wooden board, one loud warm low knock, close recording", 1, -20],
  "place-3": ["Heavy wooden chess piece placed on hardwood, one confident tock with a soft low body, very short, dry", .7, -20],
  "capture-1": ["Heavy stone chess piece strikes another one which topples and knocks over on a wooden board, sharp crack then a short wooden tumble, close dry recording", 1.3, -18],
  "capture-2": ["A sword blade strike with a short metallic ring together with a heavy wooden thud on a table, single impact, tight, cinematic", 1.2, -18],
  "check": ["Single deep war drum hit with a dark tense low brass swell, short cinematic warning, ends quickly", 1.8, -18],
  "swap": ["Quick magical shimmer of small bronze bells with a soft whoosh, two wooden knocks, short", 1.3, -21],
  "start": ["Distant ancient war horn blown once across a valley followed by three slow deep war drums, epic, medieval, no melody, fades out", 5, -18],
  "dive": ["Smooth airy cinematic whoosh moving forward and settling down, soft wind rush, low rumble tail, no impact", 2.8, -23],
  "win": ["Triumphant short medieval Central Asian fanfare, long karnay horns and kettledrums, victorious, ends with a cymbal ring", 5, -17],
  "lose": ["Slow mournful low horn call with a single fading deep drum, defeat, melancholic, medieval steppe", 5, -19],
  "draw": ["Calm unresolved short phrase on a plucked oud with a soft frame drum, peaceful ending, two bars", 4, -20],
  "click": ["Tiny soft tap of a wooden token on leather, subtle user interface click, extremely short, dry", .5, -28],
  "deny": ["Dull muted short wooden knock, two quick low taps, subtle user interface error, dry", .5, -26],
  "badge": ["A gold coin medal dropped lightly on a bronze plate with a warm short shimmer, reward, short", 1.6, -21],
  "clock": ["Single dry tick of a small wooden metronome, extremely short", .5, -26],
};
const MUSIC = ["Slow atmospheric instrumental for a historical strategy game menu, Timurid and Ottoman court around 1402. Breathy solo ney flute, sparse plucked oud and tanbur, low bowed drone, soft deep frame drum far away, D phrygian dominant, 62 bpm, contemplative, tense before battle, wide natural reverb, no vocals, no modern drums, no synth lead, quiet beginning and quiet ending", 75000];
const post = async (path, body) => { const r = await fetch(`https://api.elevenlabs.io/v1/${path}`, { method: "POST", headers: { "xi-api-key": key, "content-type": "application/json" }, body: JSON.stringify(body) }); if (!r.ok) throw new Error(`${path} ${r.status} ${(await r.text()).slice(0, 240)}`); return Buffer.from(await r.arrayBuffer()); };
const pick = process.argv[2], jobs = [...Object.keys(FX), "music"].filter((n) => !pick || new RegExp(pick).test(n)); let bad = 0;
await Promise.all(Array.from({ length: 4 }, async () => { for (let n; (n = jobs.shift()); ) try {
  const raw = `${RAW}/${n}.mp3`, [text, sec, lufs, loop] = FX[n] ?? ["", 0, -22];
  if (!existsSync(raw)) writeFileSync(raw, n === "music" ? await post("music?output_format=mp3_44100_128", { prompt: MUSIC[0], music_length_ms: MUSIC[1] })
    : await post("sound-generation?output_format=mp3_44100_128", { text, duration_seconds: sec, prompt_influence: .45, loop: !!loop, model_id: "eleven_text_to_sound_v2" }));
  // Kısa seslerde baştaki sessizlik atılır, son yumuşar; hepsi hedef düzeye getirilir.
  const long = loop || n === "music", trim = long ? "" : "silenceremove=start_periods=1:start_threshold=-46dB,areverse,silenceremove=start_periods=1:start_threshold=-52dB,afade=t=in:d=0.04,areverse,";
  const probe = execFileSync("sh", ["-c", `ffmpeg -hide_banner -i "$1" -af "${trim}volumedetect" -f null - 2>&1`, "sh", raw]).toString(), mean = Number(probe.match(/mean_volume: (-?[\d.]+)/)?.[1]), peak = Number(probe.match(/max_volume: (-?[\d.]+)/)?.[1]);
  const gain = Math.min(lufs + 2 - mean, -1.2 - peak); // kısa vuruşlarda ortalama yerine tepe sınırlar
  execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", raw, "-af", `${trim}volume=${gain.toFixed(1)}dB`, "-ac", long ? "2" : "1", "-b:a", long ? "112k" : "96k", `${OUT}/${n}.mp3`]);
  console.log("OK", n, `ortalama ${mean} tepe ${peak} kazanç ${gain.toFixed(1)}`);
} catch (e) { bad++; console.log("HATA", n, e.message); } }));
process.exit(bad ? 1 : 0);
