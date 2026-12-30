import { RELEASE } from "../../version.ts";

export const dynamic = "force-dynamic";
const KINDS = ["error", "promise", "scene", "context", "bot"], PER_MINUTE = 30, LIMIT = 4096;
let minute = 0, count = 0;
/** Tarayıcı ve cihaz ailesi; tam kullanıcı aracısı metni yazılmaz. */
const family = (ua: string) => {
  let browser = "other"; for (const [name, re] of [["Firefox", /(?:Firefox|FxiOS)\/(\d+)/], ["Edge", /Edg\w*\/(\d+)/], ["Chrome", /(?:Chrome|CriOS)\/(\d+)/], ["Safari", /Version\/(\d+).*Safari/]] as const) { const m = re.exec(ua); if (m) { browser = `${name} ${m[1]}`; break; } }
  return { browser, device: /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac OS/.test(ua) ? "macOS" : /Windows/.test(ua) ? "Windows" : /Linux|CrOS/.test(ua) ? "Linux" : "other" };
};
/** Satır sonu ve denetim karakterleri günlüğü bozmasın; e-posta ve oda kodu gibi kişiye ait parçalar yazılmasın. */
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[^\S\n]+/g, " ").replace(/[^\P{C}\n]/gu, "").replace(/[^\s@]+@[^\s@]+/g, "<mail>").replace(/([?&]room=)\w+/g, "$1<room>").slice(0, max) : "");
export async function POST(request: Request) {
  const now = Math.floor(Date.now() / 60_000); if (now !== minute) { minute = now; count = 0; } if (++count > PER_MINUTE) return new Response(null, { status: 429 });
  const text = await request.text(); if (text.length > LIMIT) return new Response(null, { status: 413 });
  let b: Record<string, unknown>; try { b = JSON.parse(text); } catch { return new Response(null, { status: 400 }); }
  if (!b || typeof b !== "object" || !KINDS.includes(String(b.kind)) || typeof b.message !== "string") return new Response(null, { status: 400 });
  console.error(JSON.stringify({ event: "client-crash", release: RELEASE, kind: b.kind, message: clean(b.message, 300), stack: clean(b.stack, 1500), webgl: b.webgl === true, ...family(request.headers.get("user-agent") ?? "") }));
  return new Response(null, { status: 204 });
}
