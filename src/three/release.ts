import { type Material, type Mesh, type Object3D, Texture } from "three";

/**
 * Ağaçtaki geometri, malzeme, doku ve gölge haritalarını ekran kartından bırakır.
 * Dokular ve modeller sahneler arasında önbellekte paylaşılır; bırakmak yalnız kart belleğini boşaltır, yeni sahne onları yeniden yükler.
 * Bırakılmayan her doku eski çiziciyi, o da eski tuvali bellekte tutar.
 */
export function release(...roots: Object3D[]) {
  for (const root of roots) root.traverse((o) => {
    const mesh = o as Mesh & { dispose?: () => void }; mesh.dispose?.(); mesh.geometry?.dispose();
    for (const m of [mesh.material ?? []].flat() as (Material & { uniforms?: Record<string, { value: unknown }> })[]) {
      for (const v of [...Object.values(m), ...Object.values(m.uniforms ?? {}).map((u) => u.value)]) if (v instanceof Texture) v.dispose();
      m.dispose();
    }
  });
}
