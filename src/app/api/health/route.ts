import { env } from "../../../env.ts";
import { RELEASE } from "../../version.ts";

export const dynamic = "force-dynamic";
/** Süreç ayakta mı; ?ready ile çevrim içi oyun sunucusu da yanıt veriyor mu. */
export async function GET(request: Request) {
  const body = { status: "ok", release: RELEASE }, headers = { "Cache-Control": "no-store" };
  if (!new URL(request.url).searchParams.has("ready")) return Response.json(body, { headers });
  const online = await fetch(env().WS_ORIGIN, { signal: AbortSignal.timeout(2000), redirect: "error", cache: "no-store" }).then((r) => r.ok, () => false);
  return Response.json({ ...body, status: online ? "ready" : "unavailable", checks: { online } }, { status: online ? 200 : 503, headers });
}
