import type { Instrumentation } from "next";

/** Sunucu hatası günlüğe yalnız türü, metni ve yolu ile düşer; başlıklar, sorgu ve gövde yazılmaz. */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  const e = error instanceof Error ? error : new Error(String(error));
  console.error(JSON.stringify({ event: "server-error", name: e.name, message: e.message.slice(0, 300), digest: (e as { digest?: string }).digest, method: request.method, path: request.path.split("?")[0], route: context.routePath }));
};
