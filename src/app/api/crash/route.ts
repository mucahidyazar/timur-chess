import { z } from "zod";
import { RELEASE } from "../../version.ts";

export const dynamic = "force-dynamic";
const PER_MINUTE = 120, PER_VISITOR = 10, LIMIT = 4096;
const schema = z.object({ kind: z.enum(["error", "promise", "scene", "context", "bot"]), message: z.string(), stack: z.string().catch(""), webgl: z.boolean().catch(false) });
/** Son dakikanın rapor sayıları. Adresler yazılmaz, bellekten de en geç bir dakikada silinir. */
let count = 0; const visitors = new Map<string, number>();
/** Tarayıcı ve cihaz ailesi; tam kullanıcı aracısı metni yazılmaz. */
const family = (ua: string) => {
  let browser = "other"; for (const [name, re] of [["Firefox", /(?:Firefox|FxiOS)\/(\d+)/], ["Edge", /Edg\w*\/(\d+)/], ["Chrome", /(?:Chrome|CriOS)\/(\d+)/], ["Safari", /Version\/(\d+).*Safari/]] as const) { const m = re.exec(ua); if (m) { browser = `${name} ${m[1]}`; break; } }
  return { browser, device: /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac OS/.test(ua) ? "macOS" : /Windows/.test(ua) ? "Windows" : /Linux|CrOS/.test(ua) ? "Linux" : "other" };
};
/** Satır sonu ve denetim karakterleri günlüğü bozmasın; e-posta ve oda kodu gibi kişiye ait parçalar yazılmasın. */
const clean = (v: string, max: number) => v.replace(/[^\S\n]+/g, " ").replace(/[^\P{C}\n]/gu, "").replace(/[^\s@]+@[^\s@]+/g, "<mail>").replace(/([?&]room=)\w+/g, "$1<room>").slice(0, max);
export async function POST(request: Request) {
  if (!count) setTimeout(() => { count = 0; visitors.clear(); }, 60_000).unref();
  const ip = request.headers.get("cf-connecting-ip") ?? "", mine = (visitors.get(ip) ?? 0) + 1; visitors.set(ip, mine);
  if (++count > PER_MINUTE || (ip && mine > PER_VISITOR)) return new Response(null, { status: 429 });
  const text = await request.text(); if (text.length > LIMIT) return new Response(null, { status: 413 });
  let b: z.infer<typeof schema>; try { b = schema.parse(JSON.parse(text)); } catch { return new Response(null, { status: 400 }); }
  console.error(JSON.stringify({ event: "client-crash", release: RELEASE, kind: b.kind, message: clean(b.message, 300), stack: clean(b.stack, 1500), webgl: b.webgl, ...family(request.headers.get("user-agent") ?? "") }));
  return new Response(null, { status: 204 });
}
