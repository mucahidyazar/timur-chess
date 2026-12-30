/** Oyun dosyasının adresi. Sürüm, içerik özetidir (next.config.ts); bu sayede dosyalar tarayıcıda süresiz saklanır ve değişince yenisi iner. */
const V = process.env.ASSETS_VERSION;
export const asset = (path: string) => (V ? `/assets/${path}?v=${V}` : `/assets/${path}`);
