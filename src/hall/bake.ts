// Köşeye ışık pişirme: sabit lambalar, ekranlar ve neonlar gerçek ışık olmadan zemini ve eşyayı aydınlatır.
import * as THREE from "three";

/** c = doğrusal renk × şiddet; n = yayma yönü; k = yönlülük üssü; R = menzil; s = kaynağın yumuşaklığı (m²). */
export interface Lamp { p: number[]; c: number[]; n?: number[]; k?: number; R: number; s?: number; free?: boolean }
const RAYS = (() => { // kosinüs dağılımlı 10 yön (z = normal)
  const o: number[][] = []; for (let i = 0; i < 10; i++) { const u = (i + 0.5) / 10, a = i * 2.39996, r = Math.sqrt(u); o.push([Math.cos(a) * r, Math.sin(a) * r, Math.sqrt(1 - u)]); } return o;
})();
const AO_R = 0.9;

export class Baker {
  constructor(private lamps: Lamp[], private occ: number[][], private room: { x: number; z0: number; z1: number }) {}
  /** Kutunun içinden başlayan ışın o kutuyu saymaz (yüzey kendi gövdesine takılmasın). */
  private seen = new Map<number, number[]>();
  private hit(o: number[], ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number) {
    if (ox > o[0] && ox < o[3] && oy > o[1] && oy < o[4] && oz > o[2] && oz < o[5]) return max;
    let a = 0, b = max, t0 = (o[0] - ox) / dx, t1 = (o[3] - ox) / dx; if (t0 > t1) { const q = t0; t0 = t1; t1 = q; } if (t0 > a) a = t0; if (t1 < b) b = t1; if (a >= b) return max;
    t0 = (o[1] - oy) / dy; t1 = (o[4] - oy) / dy; if (t0 > t1) { const q = t0; t0 = t1; t1 = q; } if (t0 > a) a = t0; if (t1 < b) b = t1; if (a >= b) return max;
    t0 = (o[2] - oz) / dz; t1 = (o[5] - oz) / dz; if (t0 > t1) { const q = t0; t0 = t1; t1 = q; } if (t0 > a) a = t0; if (t1 < b) b = t1; return a >= b ? max : a;
  }
  /** Menzildeki lambalar 1 m'lik hücre başına bir kez seçilir. */
  private cells = new Map<number, Lamp[]>();
  private around(x: number, y: number, z: number) { const a = Math.floor(x + 8), b = Math.floor(y + 1), c = Math.floor(z + 2), k = a + 32 * (b + 16 * c); let l = this.cells.get(k); if (!l) { const o = [a - 7.5, b - 0.5, c - 1.5]; l = this.lamps.filter((L) => Math.hypot(L.p[0] - o[0], L.p[1] - o[1], L.p[2] - o[2]) < L.R + 0.9); this.cells.set(k, l); } return l; }
  sample(px: number, py: number, pz: number, nx: number, ny: number, nz: number, out: number[] | Float32Array, at: number) {
    const ox = px + nx * 0.012, oy = py + ny * 0.012, oz = pz + nz * 0.012, near = [];
    for (const o of this.occ) if (ox > o[0] - AO_R && ox < o[3] + AO_R && oy > o[1] - AO_R && oy < o[4] + AO_R && oz > o[2] - AO_R && oz < o[5] + AO_R) near.push(o);
    // ortam gölgesi
    const s = nz >= 0 ? 1 : -1, a = -1 / (s + nz), b = nx * ny * a, tx = 1 + s * nx * nx * a, ty = s * b, tz = -s * nx, bx = b, by = s + ny * ny * a, bz = -ny;
    let open = 0;
    for (const r of RAYS) {
      const dx = tx * r[0] + bx * r[1] + nx * r[2] + 1e-6, dy = ty * r[0] + by * r[1] + ny * r[2] + 1e-6, dz = tz * r[0] + bz * r[1] + nz * r[2] + 1e-6; let t = AO_R;
      if (dy < 0) t = Math.min(t, Math.max(0, -oy / dy)); t = Math.min(t, Math.max(0, dx > 0 ? (this.room.x - ox) / dx : (-this.room.x - ox) / dx), Math.max(0, dz > 0 ? (this.room.z1 - oz) / dz : (this.room.z0 - oz) / dz));
      for (const o of near) t = this.hit(o, ox, oy, oz, dx, dy, dz, t);
      open += t / AO_R;
    }
    const ao = Math.pow(open / RAYS.length, 1.25), up = ny * 0.5 + 0.5;
    let R = (0.15 + 0.18 * up) * ao, G = (0.15 + 0.23 * up) * ao, B = (0.24 + 0.42 * up) * ao;
    for (const L of this.around(ox, oy, oz)) {
      const dx = L.p[0] - ox, dy = L.p[1] - oy, dz = L.p[2] - oz, d2 = dx * dx + dy * dy + dz * dz; if (d2 > L.R * L.R) continue;
      const d = Math.sqrt(d2) || 1e-4, nl = ((dx * nx + dy * ny + dz * nz) / d + 0.12) / 1.12; if (nl <= 0) continue;
      let e = nl / (d2 + (L.s ?? 0.08)); const w = 1 - (d2 / (L.R * L.R)) ** 2; e *= w * w;
      if (L.n) { const c = -(dx * L.n[0] + dy * L.n[1] + dz * L.n[2]) / d; if (c <= 0) continue; e *= Math.pow(c, L.k ?? 1); }
      if (e < 0.002) continue;
      if (!L.free) { const rx = dx / d + 1e-7, ry = dy / d + 1e-7, rz = dz / d + 1e-7, m = d - 0.06; let blocked = false; for (const o of this.occ) { if (this.hit(o, ox, oy, oz, rx, ry, rz, m) < m && !(L.p[0] > o[0] && L.p[0] < o[3] && L.p[1] > o[1] && L.p[1] < o[4] && L.p[2] > o[2] && L.p[2] < o[5])) { blocked = true; break; } } if (blocked) continue; }
      R += L.c[0] * e; G += L.c[1] * e; B += L.c[2] * e;
    }
    out[at] = R; out[at + 1] = G; out[at + 2] = B; out[at + 3] = ao;
  }
  /** Dünya konumundaki ağın her köşesine aBake yazar. */
  bake(g: THREE.BufferGeometry, M?: THREE.Matrix4) {
    const P = g.attributes.position, N = g.attributes.normal, out = new Float32Array(P.count * 4), p = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i); if (M) { p.applyMatrix4(M); n.transformDirection(M); }
      // aynı 2 cm'lik hücrede aynı yöne bakan köşeler tek hesapla geçer
      const q = Math.round((p.x + 8) * 50) + 1000 * (Math.round((p.y + 1) * 50) + 400 * (Math.round((p.z + 2) * 50) + 1000 * (Math.round(n.x * 3 + 3) + 7 * (Math.round(n.y * 3 + 3) + 7 * Math.round(n.z * 3 + 3)))));
      let c = this.seen.get(q); if (!c) { this.sample(p.x, p.y, p.z, n.x, n.y, n.z, (c = [0, 0, 0, 0]), 0); this.seen.set(q, c); } out.set(c, i * 4);
    }
    g.setAttribute("aBake", new THREE.BufferAttribute(out, 4)); return g;
  }
}
