import { env } from "./env.ts";

const QUIET = 10 * 60_000; let last = -QUIET;
/** Sunucu hatasını, adres tanımlıysa bir webhook'a kısa metinle bildirir. Art arda hatalar tek alarm olur; alarmın kendi hatası siteyi etkilemez. */
export async function alert(text: string) {
  const url = env().ERROR_ALERT_WEBHOOK_URL, now = performance.now(); if (!url || now - last < QUIET) return; last = now;
  try { const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }), redirect: "error", signal: AbortSignal.timeout(5000) }); if (!r.ok) throw new Error(String(r.status)); } catch { console.warn(JSON.stringify({ event: "alert-failed" })); }
}
