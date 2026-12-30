import type { Instrumentation } from "next";
import { alert } from "./alert.ts";
import { env } from "./env.ts";
import { RELEASE } from "./app/version.ts";

/** Eksik ya da bozuk ayarla başlanmaz: süreç düşer, dağıtım sağlıksız görünür. */
export function register() { if (!env().ERROR_ALERT_WEBHOOK_URL) console.warn("ERROR_ALERT_WEBHOOK_URL yok: hata alarmı kapalı"); }

/** Sunucu hatası günlüğe yalnız türü, metni ve yolu ile düşer; başlıklar, sorgu ve gövde yazılmaz. */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  const e = error instanceof Error ? error : new Error(String(error));
  console.error(JSON.stringify({ event: "server-error", name: e.name, message: e.message.slice(0, 300), digest: (e as { digest?: string }).digest, method: request.method, path: request.path.split("?")[0], route: context.routePath }));
  return alert(`Timur Chess: ${e.name} ${request.method} ${context.routePath} (${RELEASE})`);
};
