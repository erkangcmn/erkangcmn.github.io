// İşaretli uzaklık alanı (SDF) ve yüzey çıkarma. Yalnız x≥0 yarısı hesaplanır; diğer yarı aynalanır.
export type V3 = [number, number, number];
/** İki ucu farklı yarıçaplı, eksenlere göre basıklaştırılabilen kapsül. `cut` ise yüzeyden oyar. */
export interface Prim { bone: number; a: V3; b: V3; ra: number; rb: number; s: V3; k: number; cut: boolean }

const STRIDE = 16;
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const sstep = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export class Field {
  readonly n: number;
  readonly bone: Int16Array;
  readonly cut: Uint8Array;
  private d: Float64Array;
  private all: Int32Array;
  /** Son cull çağrısındaki parça uzaklıkları (parça sırasıyla). */
  readonly dist: Float64Array;
  constructor(prims: Prim[]) {
    // önce birleşimler, sonra oymalar
    const ps = [...prims.filter((p) => !p.cut), ...prims.filter((p) => p.cut)];
    this.n = ps.length; this.d = new Float64Array(this.n * STRIDE); this.dist = new Float64Array(this.n);
    this.bone = Int16Array.from(ps, (p) => p.bone); this.cut = Uint8Array.from(ps, (p) => (p.cut ? 1 : 0));
    this.all = Int32Array.from(ps, (_, i) => i);
    ps.forEach((p, i) => {
      const dx = p.b[0] - p.a[0], dy = p.b[1] - p.a[1], dz = p.b[2] - p.a[2], l = dx * dx + dy * dy + dz * dz;
      this.d.set([p.a[0], p.a[1], p.a[2], dx, dy, dz, l > 0 ? 1 / l : 0, p.ra, p.rb - p.ra, 1 / p.s[0], 1 / p.s[1], 1 / p.s[2], Math.min(1, p.s[0], p.s[1], p.s[2]), p.k], i * STRIDE);
    });
  }
  /** Tek parçanın uzaklığı. */
  prim(i: number, x: number, y: number, z: number): number {
    const D = this.d, o = i * STRIDE, px = x - D[o], py = y - D[o + 1], pz = z - D[o + 2];
    let t = (px * D[o + 3] + py * D[o + 4] + pz * D[o + 5]) * D[o + 6]; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = (px - D[o + 3] * t) * D[o + 9], ey = (py - D[o + 4] * t) * D[o + 10], ez = (pz - D[o + 5] * t) * D[o + 11];
    return (Math.sqrt(ex * ex + ey * ey + ez * ez) - D[o + 7] - D[o + 8] * t) * D[o + 12];
  }
  at(x: number, y: number, z: number, list: Int32Array = this.all, n = this.n): number {
    let d = 10; const D = this.d;
    for (let q = 0; q < n; q++) {
      const i = list[q], k = D[i * STRIDE + 13]; let p = this.prim(i, x, y, z);
      if (this.cut[i]) { p = -p; const h = k - Math.abs(d - p); d = Math.max(d, p); if (h > 0) d += (h * h * 0.25) / k; }
      else { const h = k - Math.abs(d - p); d = Math.min(d, p); if (h > 0) d -= (h * h * 0.25) / k; }
    }
    return d;
  }
  /** Merkezi c, yarıçapı R olan küre içinde etkisi olabilecek parçaları `from` içinden seçer; uzaklıklar `dist`'e yazılır. */
  cull(x: number, y: number, z: number, R: number, out: Int32Array, from: Int32Array = this.all, m = this.n): number {
    let near = 10, n = 0; const S = this.dist;
    for (let q = 0; q < m; q++) { const i = from[q], p = (S[i] = this.prim(i, x, y, z)); if (!this.cut[i] && p < near) near = p; }
    for (let q = 0; q < m; q++) { const i = from[q], p = S[i], k = this.d[i * STRIDE + 13]; if (this.cut[i] ? p < R + k : p < near + 2 * R + k + 0.05) out[n++] = i; }
    return n;
  }
  private cells = new Map<number, Int32Array>();
  /** Aynı bölgedeki noktalar için önce kaba hücre listesini kurar, sonra onun içinden eler. */
  cullCell(x: number, y: number, z: number, R: number, out: Int32Array): number {
    const C = 0.36, i = Math.floor(x / C), j = Math.floor(y / C), k = Math.floor(z / C), key = i + 64 * (j + 64 * (k + 64)); let c = this.cells.get(key);
    if (!c) { const t = new Int32Array(this.n); c = t.slice(0, this.cull((i + 0.5) * C, (j + 0.5) * C, (k + 0.5) * C, C * 0.8661 + R, t)); this.cells.set(key, c); }
    return this.cull(x, y, z, R, out, c, c.length);
  }
}

/** Naive surface nets; x ekseni -h/2'den başlar ki orta düzlem hücre ortasına gelsin. Açık uçlar kapatılmaz. */
export function surfaceNets(f: Field, min: V3, max: V3, h: number): { pos: number[]; idx: number[] } {
  const x0 = min[0] <= 0 ? -h / 2 : min[0], y0 = min[1], z0 = min[2];
  const nx = Math.ceil((max[0] - x0) / h) + 1, ny = Math.ceil((max[1] - y0) / h) + 1, nz = Math.ceil((max[2] - z0) / h) + 1;
  const val = new Float32Array(nx * ny * nz), B = 5, list = new Int32Array(f.n), R = ((B - 1) / 2) * h * 1.7321 + 1e-4, sxy = nx * ny;
  for (let K = 0; K < nz; K += B) for (let J = 0; J < ny; J += B) for (let I = 0; I < nx; I += B) {
    const m = (B - 1) / 2, cx = x0 + (I + m) * h, cy = y0 + (J + m) * h, cz = z0 + (K + m) * h;
    const n = f.cull(cx, cy, cz, R, list), d = f.at(cx, cy, cz, list, n), skip = Math.abs(d) > R + h;
    const ke = Math.min(K + B, nz), je = Math.min(J + B, ny), ie = Math.min(I + B, nx);
    for (let k = K; k < ke; k++) for (let j = J; j < je; j++) for (let i = I; i < ie; i++)
      val[i + nx * j + sxy * k] = skip ? d : f.at(Math.abs(x0 + i * h), y0 + j * h, z0 + k * h, list, n);
  }
  const vid = new Int32Array(val.length).fill(-1), pos: number[] = [], idx: number[] = [], c = new Float64Array(8);
  const EA = [0, 0, 0, 1, 1, 2, 2, 3, 4, 4, 5, 6], EB = [1, 2, 4, 3, 5, 3, 6, 7, 5, 6, 7, 7];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = i + nx * j + sxy * k; let mask = 0;
    c[0] = val[o]; c[1] = val[o + 1]; c[2] = val[o + nx]; c[3] = val[o + nx + 1]; c[4] = val[o + sxy]; c[5] = val[o + sxy + 1]; c[6] = val[o + sxy + nx]; c[7] = val[o + sxy + nx + 1];
    for (let q = 0; q < 8; q++) if (c[q] < 0) mask |= 1 << q;
    if (!mask || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, m = 0;
    for (let e = 0; e < 12; e++) { const a = EA[e], b = EB[e]; if (c[a] < 0 === c[b] < 0) continue; const t = c[a] / (c[a] - c[b]);
      sx += lerp(a & 1, b & 1, t); sy += lerp((a >> 1) & 1, (b >> 1) & 1, t); sz += lerp(a >> 2, b >> 2, t); m++; }
    vid[o] = pos.length / 3;
    pos.push(i === 0 && min[0] <= 0 ? 0 : x0 + (i + sx / m) * h, y0 + (j + sy / m) * h, z0 + (k + sz / m) * h);
  }
  const quad = (a: number, b: number, d: number, e: number, flip: boolean) => { if (a < 0 || b < 0 || d < 0 || e < 0) return; if (flip) idx.push(a, d, b, b, d, e); else idx.push(a, b, d, b, e, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = i + nx * j + sxy * k, v = val[o] < 0;
    if (v !== val[o + 1] < 0) quad(vid[o - nx - sxy], vid[o - sxy], vid[o - nx], vid[o], !v);
    if (v !== val[o + nx] < 0) quad(vid[o - 1 - sxy], vid[o - 1], vid[o - sxy], vid[o], !v);
    if (v !== val[o + sxy] < 0) quad(vid[o - 1 - nx], vid[o - nx], vid[o - 1], vid[o], !v);
  }
  return { pos, idx };
}
