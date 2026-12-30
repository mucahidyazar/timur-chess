import { BufferAttribute, PlaneGeometry, Vector3 } from "three";

/** Gerçek kumaş: direğe bir kenarından bağlı nokta ağı; rüzgâr her yüzeye açısına göre basar, yerçekimi ve dikiş gerilimi dengeler (Verlet). */
export class Cloth {
  readonly geometry: PlaneGeometry; private p: Float32Array; private q: Float32Array; private pins: Float32Array; private links: number[] = []; private rest: number[] = []; private left = 0; private t: number;
  private nx = 30; private ny = 18;
  /** origin: direğin üst bağı; along: rüzgârsız uzanacağı yön. Ölçü sahne birimi (1 m = 17). */
  constructor(origin: Vector3, along: Vector3, w: number, h: number, seed: number) {
    const { nx, ny } = this, n = (nx + 1) * (ny + 1); this.t = seed * 31; this.geometry = new PlaneGeometry(w, h, nx, ny); this.p = this.geometry.attributes.position!.array as Float32Array;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const k = (j * (nx + 1) + i) * 3, x = (i / nx) * w; this.p[k] = origin.x + along.x * x; this.p[k + 1] = origin.y - (j / ny) * h - x * .12; this.p[k + 2] = origin.z + along.z * x + Math.sin(i * .5) * .3; }
    this.q = this.p.slice(); this.pins = this.p.slice(); const at = (i: number, j: number) => j * (nx + 1) + i, add = (a: number, b: number, l: number) => { this.links.push(a * 3, b * 3); this.rest.push(l); }, dx = w / nx, dy = h / ny;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { if (i < nx) add(at(i, j), at(i + 1, j), dx); if (j < ny) add(at(i, j), at(i, j + 1), dy); if (i < nx && j < ny) { add(at(i, j), at(i + 1, j + 1), Math.hypot(dx, dy) * 1.01); add(at(i + 1, j), at(i, j + 1), Math.hypot(dx, dy) * 1.01); } if (i < nx - 1) add(at(i, j), at(i + 2, j), dx * 2.02); }
    (this.geometry.attributes.position as BufferAttribute).setUsage(35048); if (n) for (let i = 0; i < 260; i++) this.step(1 / 60, along); this.finish();
  }
  private step(dt: number, wind: Vector3) {
    const { p, q, nx, ny, links, rest } = this, t = (this.t += dt), gust = 105 + 34 * Math.sin(t * .63) + 22 * Math.sin(t * 1.71 + 1) + 12 * Math.sin(t * 3.9), turnX = .24 * Math.sin(t * .47) + .13 * Math.sin(t * 1.33), W = nx + 1;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const k = (j * W + i) * 3; if (i === 0) { p[k] = this.pins[k]!; p[k + 1] = this.pins[k + 1]!; p[k + 2] = this.pins[k + 2]!; continue; }
      const l = k - 3, r = i < nx ? k + 3 : k, u = j > 0 ? k - W * 3 : k, d = j < ny ? k + W * 3 : k, ax = p[r]! - p[l]!, ay = p[r + 1]! - p[l + 1]!, az = p[r + 2]! - p[l + 2]!, bx = p[d]! - p[u]!, by = p[d + 1]! - p[u + 1]!, bz = p[d + 2]! - p[u + 2]!;
      let mx = ay * bz - az * by, my = az * bx - ax * bz, mz = ax * by - ay * bx; const m = Math.hypot(mx, my, mz) || 1; mx /= m; my /= m; mz /= m;
      // Direğin ardında kopan girdaplar kumaş boyunca ilerler: dalga buradan doğar.
      const x = i / nx, y = j / ny, ph = t * 9.5 - x * 7.5, eddy = (Math.sin(ph + y * 1.7) + .6 * Math.sin(ph * 1.73 + y * 3.1 + 2) + .4 * Math.sin(ph * 2.9 - y * 4.3)) * (.16 + .2 * x), vx = (p[k]! - q[k]!) / dt, vy = (p[k + 1]! - q[k + 1]!) / dt, vz = (p[k + 2]! - q[k + 2]!) / dt;
      const wx = (wind.x - wind.z * (turnX + eddy)) * gust - vx, wy = gust * .12 * Math.sin(t * 2.1 + x * 5) - vy, wz = (wind.z + wind.x * (turnX + eddy)) * gust - vz, f = (wx * mx + wy * my + wz * mz) * 7.5, damp = 1 - .55 * dt;
      const ox = p[k]!, oy = p[k + 1]!, oz = p[k + 2]!, g = dt * dt; p[k]! += (ox - q[k]!) * damp + (f * mx + wx * .55) * g; p[k + 1]! += (oy - q[k + 1]!) * damp + (f * my - 118) * g; p[k + 2]! += (oz - q[k + 2]!) * damp + (f * mz + wz * .55) * g; q[k] = ox; q[k + 1] = oy; q[k + 2] = oz;
    }
    for (let it = 0; it < 7; it++) for (let c = 0; c < rest.length; c++) {
      const a = links[c * 2]!, b = links[c * 2 + 1]!, dx = p[b]! - p[a]!, dy = p[b + 1]! - p[a + 1]!, dz = p[b + 2]! - p[a + 2]!, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1, long = rest[c]! > (rest[0]! * 1.9); if (long && d > rest[c]! * .86) continue; // ikinci komşular yalnız keskin kırılmayı önler
      const fa = a % (W * 3) === 0 ? 0 : 1, fb = b % (W * 3) === 0 ? 0 : 1; if (!(fa + fb)) continue; const s = ((d - (long ? rest[c]! * .86 : rest[c]!)) / d / (fa + fb)) * (long ? .25 : 1); p[a]! += dx * s * fa; p[a + 1]! += dy * s * fa; p[a + 2]! += dz * s * fa; p[b]! -= dx * s * fb; p[b + 1]! -= dy * s * fb; p[b + 2]! -= dz * s * fb;
    }
  }
  private finish() { this.geometry.attributes.position!.needsUpdate = true; this.geometry.computeVertexNormals(); }
  update(dt: number, wind: Vector3) { this.left = Math.min(this.left + dt, 4 / 90); let moved = false; while (this.left >= 1 / 90) { this.step(1 / 90, wind); this.left -= 1 / 90; moved = true; } if (moved) this.finish(); }
}
