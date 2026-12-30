import { z } from "zod";

const production = process.env.NODE_ENV === "production";
const schema = z.object({
  /** Sitenin asıl adresi: bağlantılar, site haritası ve CSP bundan üretilir. */
  SITE_URL: production ? z.url() : z.url().default("http://localhost:5317"),
  /** Çevrim içi oyun sunucusunun dinlediği yer ve sitenin ona ulaştığı adres. */
  WS_HOST: z.string().min(1).default("127.0.0.1"),
  WS_PORT: z.coerce.number().int().min(1).max(65535).default(5318),
  WS_ORIGIN: z.url({ protocol: /^https?$/ }).default("http://127.0.0.1:5318"),
  /** İsteğe bağlı: sunucu hatası buraya bildirilir. Yoksa ya da bozuksa alarm kapalı kalır, site çalışır. */
  ERROR_ALERT_WEBHOOK_URL: z.url({ protocol: /^https?$/ }).optional().catch(undefined),
});
/** Çağrıldığı anda okunur; böylece derleme hiçbir değişken olmadan geçer. Hata yalnız değişken adlarını söyler, değerlerini söylemez. */
export function env() {
  const r = schema.safeParse(process.env); if (r.success) return r.data;
  throw new Error(`eksik ya da geçersiz ortam değişkeni: ${[...new Set(r.error.issues.map((i) => i.path.join(".")))].join(", ")}`);
}
