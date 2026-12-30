// Yayın imajının tek süreci: çevrim içi oyun sunucusu (127.0.0.1:5318) ve Next.js (PORT). Biri açılamazsa süreç düşer, Coolify yeniden başlatır.
await import("./index.ts");
await import("../server.js");
