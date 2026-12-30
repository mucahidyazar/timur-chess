import { hasWebGL } from "./webgl.ts";

/** Çökme bildirimi: yalnız hata metni, sürüm ve tarayıcı bilgisi gider; ad, oda kodu, adres çubuğu ya da kimlik gitmez. */
let left = 3; const seen = new Set<string>();
export function report(kind: "error" | "promise" | "scene" | "context" | "bot", e: unknown) {
  if (process.env.NODE_ENV !== "production" || left <= 0) return;
  const x = e instanceof Error ? e : new Error(String(e)), message = x.message.slice(0, 300); if (seen.has(kind + message)) return; seen.add(kind + message); left--;
  // Yığındaki adreslerden yalnız dosya adı kalır.
  const stack = (x.stack ?? "").replace(/https?:\/\/[^\s)]*\//g, "").slice(0, 1500);
  void fetch("/api/crash", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, message, stack, webgl: hasWebGL }), keepalive: true }).catch(() => { /* bildirim gitmese de oyun sürer */ });
}
addEventListener("error", (e) => { if (e.error) report("error", e.error); });
addEventListener("unhandledrejection", (e) => report("promise", e.reason));
