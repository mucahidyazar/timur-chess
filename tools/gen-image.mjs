// Görsel üretimi: Codex CLI'nin imagegen aracını paralel çalıştırır.
// Her iş kendi oturum kimliğiyle eşleştirilir, başka Codex oturumlarının dosyalarına bakılmaz.
// Kullanım: node tools/gen-image.mjs <isler.json> [eşzamanlılık]
import { spawn } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join, dirname, resolve } from "node:path";

const jobs = JSON.parse(readFileSync(process.argv[2], "utf8"));
const limit = Number(process.argv[3] ?? 3);
const model = process.env.CODEX_IMAGE_MODEL ?? "gpt-6-luna";
const root = join(homedir(), ".codex/sessions");

function rolloutFor(id) {
  const now = new Date();
  for (const back of [0, 1]) {
    const d = new Date(now.getTime() - back * 864e5);
    const dir = join(root, String(d.getFullYear()), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0"));
    if (!existsSync(dir)) continue;
    const hit = readdirSync(dir).find((f) => f.includes(id));
    if (hit) return join(dir, hit);
  }
  return null;
}

function largestImage(text) {
  let best = null;
  for (const m of text.matchAll(/(?:iVBORw0KGgo|\/9j\/|UklGR)[A-Za-z0-9+/=]{20000,}/g)) if (!best || m[0].length > best.length) best = m[0];
  return best;
}

function run(job) {
  return new Promise((done) => {
    const args = ["exec", "--json", "--skip-git-repo-check", "--sandbox", "read-only", "-m", model, "--enable", "image_generation"];
    for (const ref of job.refs ?? []) args.push("-i", resolve(ref));
    const p = spawn("codex", args, { stdio: ["pipe", "pipe", "pipe"] });
    let out = "", err = "";
    const timer = setTimeout(() => p.kill(), 420000);
    p.stdout.on("data", (b) => (out += b));
    p.stderr.on("data", (b) => (err += b));
    p.stdin.end(`Use the imagegen tool to generate one image for this request.${job.refs?.length ? " Use the attached image as visual style reference." : ""} Generate it directly, no explanation.\n\n${job.prompt}`);
    p.on("close", (code) => {
      clearTimeout(timer);
      const id = out.match(/"thread_id":"([^"]+)"/)?.[1];
      const file = id && rolloutFor(id);
      // Girdi olarak verilen referans da dosyada durur; yalnız asistanın ürettiği satırlara bakılır.
      const lines = file ? readFileSync(file, "utf8").split("\n").filter((l) => /image_generation/.test(l)).join("\n") : "";
      const b64 = largestImage(lines);
      if (!b64) return done({ job, ok: false, why: `code=${code} thread=${id ?? "yok"} ${err.slice(-300)} ${out.slice(-300)}` });
      mkdirSync(dirname(job.out), { recursive: true });
      writeFileSync(job.out, Buffer.from(b64, "base64"));
      done({ job, ok: true });
    });
  });
}

const queue = jobs.filter((j) => !existsSync(j.out));
let failed = 0;
await Promise.all(Array.from({ length: limit }, async () => {
  while (queue.length) {
    const job = queue.shift();
    const t = Date.now();
    let r = await run(job);
    if (!r.ok) r = await run(job);
    if (!r.ok) failed++;
    console.log(r.ok ? "OK  " : "HATA", job.out, `${Math.round((Date.now() - t) / 1000)}s`, r.why ?? "");
  }
}));
process.exit(failed ? 1 : 0);
