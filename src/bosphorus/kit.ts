// Geometri kurucu: bütün sabit yapılar tek köşe biçiminde toplanır, böylece her bölge tek çizim çağrısı olur.
import * as THREE from "three";

/** Doku dizisindeki katmanlar. 0–9 cephe (alfa = cam), 10+ malzeme (alfa = yükseklik). */
export const L = {
  window: 0, timber: 1, balcony: 2, modern: 3, arch: 4, shop: 5, door: 6, palace: 7, cabin: 8, mosque: 9,
  stone: 10, plaster: 11, siding: 12, tile: 13, lead: 14, metal: 15, planks: 16, road: 17, noise: 18, sign: 19, flag: 20,
} as const;
/** Köşe türü: 0 malzeme, 1 cephe, 2 cephe (hepsi ışıklı), 3 ışık kaynağı, 4 köprü LED'i. */
export const K = { solid: 0, facade: 1, litFacade: 2, light: 3, led: 4 } as const;

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Math.hypot V8'de yavaş; kurulumda yüz binlerce kez çağrılıyor. */
export const hyp = (a: number, b: number, c = 0) => Math.sqrt(a * a + b * b + c * c);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

type V3 = readonly [number, number, number];
type Profile = readonly (readonly [number, number])[];

export class Geo {
  private pos = new Float32Array(3 * 4096); private nor = new Int8Array(4 * 4096); private uvs = new Float32Array(2 * 4096);
  private col = new Uint8Array(4 * 4096); private mat = new Uint8Array(4 * 4096); private idx = new Uint32Array(3 * 8192);
  nv = 0; ni = 0;
  private r = 255; private g = 255; private b = 255;
  layer = 0; kind = 0; seed = 0;
  /** Yerel y'ye göre ortam gölgesi ve aydınlatma: [y0, y1, değer0, değer1]. */
  ao: [number, number, number, number] = [0, 1, 1, 1];
  glow: [number, number, number, number] = [0, 1, 0, 0];
  private ox = 0; private oy = 0; private oz = 0; private c = 1; private s = 0; private k = 1;

  at(x: number, y: number, z: number, yaw = 0, k = 1) { this.ox = x; this.oy = y; this.oz = z; this.c = Math.cos(yaw); this.s = Math.sin(yaw); this.k = k; return this; }
  paint(hex: number, layer: number, kind = 0) { this.r = (hex >> 16) & 255; this.g = (hex >> 8) & 255; this.b = hex & 255; this.layer = layer; this.kind = kind; return this; }
  shade(y0: number, y1: number, a0: number, a1: number) { this.ao = [y0, y1, a0, a1]; return this; }
  flood(y0: number, y1: number, a0: number, a1: number) { this.glow = [y0, y1, a0, a1]; return this; }

  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, w: number) {
    const n = this.nv;
    if ((n + 1) * 3 > this.pos.length) {
      const g = <T extends Float32Array | Int8Array | Uint8Array>(a: T): T => { const q = new (a.constructor as new (n: number) => T)(a.length * 2); q.set(a as never); return q; };
      this.pos = g(this.pos); this.nor = g(this.nor); this.uvs = g(this.uvs); this.col = g(this.col); this.mat = g(this.mat);
    }
    const { c, s, k } = this;
    this.pos[n * 3] = this.ox + (x * c + z * s) * k; this.pos[n * 3 + 1] = this.oy + y * k; this.pos[n * 3 + 2] = this.oz + (z * c - x * s) * k;
    this.nor[n * 4] = (nx * c + nz * s) * 127; this.nor[n * 4 + 1] = ny * 127; this.nor[n * 4 + 2] = (nz * c - nx * s) * 127;
    this.uvs[n * 2] = u; this.uvs[n * 2 + 1] = w;
    const a = this.ao, f = this.glow, i = n * 4;
    this.col[i] = this.r; this.col[i + 1] = this.g; this.col[i + 2] = this.b;
    this.col[i + 3] = 255 * lerp(a[2], a[3], Math.min(1, Math.max(0, (y - a[0]) / (a[1] - a[0]))));
    this.mat[i] = this.layer; this.mat[i + 1] = 255 * lerp(f[2], f[3], Math.min(1, Math.max(0, (y - f[0]) / (f[1] - f[0]))));
    this.mat[i + 2] = this.seed; this.mat[i + 3] = this.kind;
    return this.nv++;
  }
  t(a: number, b: number, c: number) {
    if (this.ni + 3 > this.idx.length) { const q = new Uint32Array(this.idx.length * 2); q.set(this.idx); this.idx = q; }
    this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c;
  }
  /** Dört köşe, dışarıdan bakınca saat yönünün tersine. */
  quad(a: V3, b: V3, c: V3, d: V3, u0 = 0, v0 = 0, u1 = 1, v1 = 1) {
    let nx = (b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]), ny = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]), nz = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
    const l = hyp(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const p = this.v(a[0], a[1], a[2], nx, ny, nz, u0, v0), q = this.v(b[0], b[1], b[2], nx, ny, nz, u1, v0), r = this.v(c[0], c[1], c[2], nx, ny, nz, u1, v1), s = this.v(d[0], d[1], d[2], nx, ny, nz, u0, v1);
    this.t(p, q, r); this.t(p, r, s);
  }
  tri(a: V3, b: V3, c: V3, u0: number, v0: number, u1: number, v1: number, u2: number, v2: number) {
    let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const l = hyp(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    this.t(this.v(a[0], a[1], a[2], nx, ny, nz, u0, v0), this.v(b[0], b[1], b[2], nx, ny, nz, u1, v1), this.v(c[0], c[1], c[2], nx, ny, nz, u2, v2));
  }
  /** Kutu; y0 taban. bays/floors verilirse cephe dokusu bu sayıda tekrar eder, verilmezse uv metredir. */
  box(cx: number, y0: number, cz: number, w: number, h: number, d: number, o: { bayW?: number; floors?: number; top?: boolean; bottom?: boolean; uv?: number; v0?: number } = {}) {
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, y1 = y0 + h, s = o.uv ?? 0.5;
    const nx = o.bayW ? Math.max(1, Math.round(w / o.bayW)) : w * s, nz = o.bayW ? Math.max(1, Math.round(d / o.bayW)) : d * s;
    const va = o.floors ? (o.v0 ?? 0) : y0 * s, vb = o.floors ? va + o.floors : y1 * s;
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0, va, nx, vb);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], 20, va, 20 + nx, vb);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], 40, va, 40 + nz, vb);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], 60, va, 60 + nz, vb);
    if (o.top !== false && !o.floors) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], 0, 0, w * s, d * s);
    if (o.bottom) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], 0, 0, w * s, d * s);
  }
  /** Pahlı kutu: yakından bakılan eşyalar için. */
  bevel(cx: number, y0: number, cz: number, w: number, h: number, d: number, b = 0.015, uv = 1) {
    const X = w / 2, Z = d / 2, x = X - b, z = Z - b, ya = y0 + b, yb = y0 + h - b, yt = y0 + h;
    const P = (px: number, py: number, pz: number): V3 => [cx + px, py, cz + pz];
    this.quad(P(-x, ya, Z), P(x, ya, Z), P(x, yb, Z), P(-x, yb, Z), 0, y0 * uv, w * uv, yt * uv); this.quad(P(x, ya, -Z), P(-x, ya, -Z), P(-x, yb, -Z), P(x, yb, -Z), 0, y0 * uv, w * uv, yt * uv);
    this.quad(P(X, ya, z), P(X, ya, -z), P(X, yb, -z), P(X, yb, z), 0, y0 * uv, d * uv, yt * uv); this.quad(P(-X, ya, -z), P(-X, ya, z), P(-X, yb, z), P(-X, yb, -z), 0, y0 * uv, d * uv, yt * uv);
    this.quad(P(-x, yt, z), P(x, yt, z), P(x, yt, -z), P(-x, yt, -z), 0, 0, w * uv, d * uv); this.quad(P(-x, y0, -z), P(x, y0, -z), P(x, y0, z), P(-x, y0, z), 0, 0, w * uv, d * uv);
    this.quad(P(-x, yb, Z), P(x, yb, Z), P(x, yt, z), P(-x, yt, z), 0, 0, w * uv, b); this.quad(P(x, yb, -Z), P(-x, yb, -Z), P(-x, yt, -z), P(x, yt, -z), 0, 0, w * uv, b);
    this.quad(P(X, yb, z), P(X, yb, -z), P(x, yt, -z), P(x, yt, z), 0, 0, d * uv, b); this.quad(P(-X, yb, -z), P(-X, yb, z), P(-x, yt, z), P(-x, yt, -z), 0, 0, d * uv, b);
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
      const a = P(sx * X, ya, sz * z), c = P(sx * x, ya, sz * Z), a2 = P(sx * X, yb, sz * z), c2 = P(sx * x, yb, sz * Z);
      if (sx * sz > 0) { this.quad(c, a, a2, c2, 0, 0, b, h); this.tri(c2, a2, P(sx * x, yt, sz * z), 0, 0, b, 0, 0, b); } else { this.quad(a, c, c2, a2, 0, 0, b, h); this.tri(a2, c2, P(sx * x, yt, sz * z), 0, 0, b, 0, 0, b); }
    }
  }
  /** Dönel yüzey. round: profil boyunca da yumuşak; uRep/vRep: doku tekrarı (yoksa metre). */
  lathe(cx: number, y0: number, cz: number, prof: Profile, seg: number, o: { a0?: number; a1?: number; round?: boolean; flat?: boolean; uRep?: number; vRep?: number; uv?: number; rot?: number } = {}) {
    const a0 = o.a0 ?? 0, a1 = o.a1 ?? Math.PI * 2, s = o.uv ?? 0.5, n = prof.length, rot = o.rot ?? 0;
    const len = [0]; for (let i = 1; i < n; i++) len.push(len[i - 1] + hyp(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
    let rm = 0; for (const p of prof) rm = Math.max(rm, p[0]);
    const uT = o.uRep ?? Math.max(1, Math.round((a1 - a0) * rm * s)), vT = o.vRep ? o.vRep / len[n - 1] : s;
    const nrm = (i: number): [number, number] => { const dr = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1], l = hyp(dr, dy) || 1; return [dy / l, -dr / l]; };
    for (let i = 0; i < n - 1; i++) {
      let na = nrm(i), nb = na;
      if (o.round) { const f = na; if (i > 0) { const q = nrm(i - 1); na = [q[0] + f[0], q[1] + f[1]]; } if (i < n - 2) { const q = nrm(i + 1); nb = [q[0] + f[0], q[1] + f[1]]; } }
      const la = hyp(na[0], na[1]) || 1, lb = hyp(nb[0], nb[1]) || 1, [ra, ya] = prof[i], [rb, yb] = prof[i + 1];
      for (let j = 0; j < seg; j++) {
        const t0 = a0 + ((a1 - a0) * j) / seg + rot, t1 = a0 + ((a1 - a0) * (j + 1)) / seg + rot, tm = (t0 + t1) / 2;
        const p0 = o.flat ? tm : t0, p1 = o.flat ? tm : t1, u0 = (uT * j) / seg, u1 = (uT * (j + 1)) / seg, v0 = len[i] * vT, v1 = len[i + 1] * vT;
        const A = this.v(cx + ra * Math.sin(t0), y0 + ya, cz + ra * Math.cos(t0), (na[0] / la) * Math.sin(p0), na[1] / la, (na[0] / la) * Math.cos(p0), u0, v0);
        const B = this.v(cx + ra * Math.sin(t1), y0 + ya, cz + ra * Math.cos(t1), (na[0] / la) * Math.sin(p1), na[1] / la, (na[0] / la) * Math.cos(p1), u1, v0);
        const C = this.v(cx + rb * Math.sin(t1), y0 + yb, cz + rb * Math.cos(t1), (nb[0] / lb) * Math.sin(p1), nb[1] / lb, (nb[0] / lb) * Math.cos(p1), u1, v1);
        const D = this.v(cx + rb * Math.sin(t0), y0 + yb, cz + rb * Math.cos(t0), (nb[0] / lb) * Math.sin(p0), nb[1] / lb, (nb[0] / lb) * Math.cos(p0), u0, v1);
        if (ra > 1e-4) this.t(A, B, C); if (rb > 1e-4) this.t(A, C, D);
      }
    }
  }
  dome(cx: number, y: number, cz: number, r: number, h: number, seg: number, rings = 6, o: { a0?: number; a1?: number } = {}) {
    const p: [number, number][] = []; for (let i = 0; i <= rings; i++) { const a = (i / rings) * Math.PI / 2; p.push([r * Math.cos(a), h * Math.sin(a)]); } p[rings][0] = 0;
    this.lathe(cx, y, cz, p, seg, { round: true, uRep: Math.max(4, Math.round(((o.a1 ?? 6.283) - (o.a0 ?? 0)) * r * 0.55)), ...o });
  }
  cyl(x: number, y0: number, z: number, r0: number, r1: number, h: number, seg = 8, cap = true) { this.lathe(x, y0, z, cap ? [[r0, 0], [r1, h], [0, h]] : [[r0, 0], [r1, h]], seg); }
  /** İki nokta ya da daha fazlası boyunca boru. */
  tube(pts: readonly V3[], r: number, seg = 6, close = false) {
    let prev = -1; const n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = hyp(dx, dy, dz) || 1;
      const tx = dx / l, ty = dy / l, tz = dz / l; let ux = -tz, uz = tx; const q = hyp(ux, uz); if (q < 1e-3) { ux = 1; uz = 0; } else { ux /= q; uz /= q; }
      const wx = ty * uz, wy = tz * ux - tx * uz, wz = -ty * ux; let first = -1;
      for (let j = 0; j <= seg; j++) {
        const t = (j / seg) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), nx = ux * c + wx * s, ny = wy * s, nz = uz * c + wz * s;
        const k = this.v(pts[i][0] + nx * r, pts[i][1] + ny * r, pts[i][2] + nz * r, nx, ny, nz, j / seg, i * l * 0.5); if (j === 0) first = k;
      }
      if (prev >= 0) for (let j = 0; j < seg; j++) { this.t(prev + j, prev + j + 1, first + j + 1); this.t(prev + j, first + j + 1, first + j); }
      prev = first;
    }
    if (close) { /* uçlar küçük olduğundan kapatılmaz */ }
  }
  /** Kırma çatı; uzun kenar boyunca mahya, saçak ve alın. */
  hip(cx: number, y: number, cz: number, w: number, d: number, h: number, over = 0.5, soffit = true, uv = 0.5) {
    const X = w / 2 + over, Z = d / 2 + over, x = Math.max(0, X - Z), z = Math.max(0, Z - X), x0 = cx - X, x1 = cx + X, z0 = cz - Z, z1 = cz + Z, yt = y + h;
    const sl = hyp(h, Math.min(X, Z)) * uv, W = 2 * X * uv, D = 2 * Z * uv;
    if (X >= Z) {
      this.quad([x0, y, z1], [x1, y, z1], [cx + x, yt, cz], [cx - x, yt, cz], 0, 0, W, sl); this.quad([x1, y, z0], [x0, y, z0], [cx - x, yt, cz], [cx + x, yt, cz], 0, 0, W, sl);
      this.tri([x1, y, z1], [x1, y, z0], [cx + x, yt, cz], 0, 0, D, 0, D / 2, sl); this.tri([x0, y, z0], [x0, y, z1], [cx - x, yt, cz], 0, 0, D, 0, D / 2, sl);
    } else {
      this.quad([x1, y, z1], [x1, y, z0], [cx, yt, cz - z], [cx, yt, cz + z], 0, 0, D, sl); this.quad([x0, y, z0], [x0, y, z1], [cx, yt, cz + z], [cx, yt, cz - z], 0, 0, D, sl);
      this.tri([x0, y, z1], [x1, y, z1], [cx, yt, cz + z], 0, 0, W, 0, W / 2, sl); this.tri([x1, y, z0], [x0, y, z0], [cx, yt, cz - z], 0, 0, W, 0, W / 2, sl);
    }
    if (soffit) this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], 0, 0, W, D);
  }
  /** Eğik elipsoit; martı gövdesi gibi küçük yuvarlak biçimler için. */
  ball(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, tilt = 0, seg = 6, rings = 4) {
    const c = Math.cos(tilt), s = Math.sin(tilt), b = this.nv;
    for (let i = 0; i <= rings; i++) for (let j = 0; j <= seg; j++) { const p = (i / rings) * Math.PI, t = (j / seg) * Math.PI * 2, x = Math.cos(p), y = Math.sin(p) * Math.cos(t), z = Math.sin(p) * Math.sin(t), X = x * rx, Y = y * ry, nx = x / rx, ny = y / ry, nz = z / rz, l = hyp(nx, ny, nz); this.v(cx + X * c - Y * s, cy + X * s + Y * c, cz + z * rz, (nx * c - ny * s) / l, (nx * s + ny * c) / l, nz / l, j / seg, i / rings); }
    for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = b + i * (seg + 1) + j, d = a + seg + 1; this.t(a, a + 1, d + 1); this.t(a, d + 1, d); }
  }
  /** Kenarları bu boydan kısa üçgenler (kubbe ve cepheler hariç, siluet bozulmasın) sona atılır; uzaktan yalnız userData.coarse kadarı çizilir. */
  build(fine = 0): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), n = this.nv;
    g.setAttribute("position", new THREE.BufferAttribute(this.pos.slice(0, n * 3), 3)); g.setAttribute("normal", new THREE.BufferAttribute(this.nor.slice(0, n * 4), 4, true));
    g.setAttribute("uv", new THREE.BufferAttribute(this.uvs.slice(0, n * 2), 2)); g.setAttribute("aCol", new THREE.BufferAttribute(this.col.slice(0, n * 4), 4, true));
    g.setAttribute("aMat", new THREE.BufferAttribute(this.mat.slice(0, n * 4), 4)); g.setIndex(new THREE.BufferAttribute(this.idx.slice(0, this.ni), 1));
    g.userData.coarse = this.ni;
    if (fine) {
      const ix = g.index!.array as Uint32Array, tail: number[] = [], p = this.pos, f2 = fine * fine, len = (a: number, b: number) => (p[a * 3] - p[b * 3]) ** 2 + (p[a * 3 + 1] - p[b * 3 + 1]) ** 2 + (p[a * 3 + 2] - p[b * 3 + 2]) ** 2; let w = 0;
      for (let i = 0; i < ix.length; i += 3) { const a = ix[i], b = ix[i + 1], c = ix[i + 2]; if (this.mat[a * 4] !== L.lead && this.mat[a * 4 + 3] === K.solid && len(a, b) < f2 && len(b, c) < f2 && len(a, c) < f2) tail.push(a, b, c); else { ix[w++] = a; ix[w++] = b; ix[w++] = c; } }
      g.userData.coarse = w; ix.set(tail, w);
    }
    g.computeBoundingSphere(); return g;
  }
}

/** Uzaktan parlayan ışık noktaları; hepsi tek çizim çağrısı. */
export class Lights {
  readonly d: number[] = [];
  /** move: x yönünde hız (m/sn), 0 ise sabit. */
  add(x: number, y: number, z: number, hex: number, size: number, move = 0) { const c = new THREE.Color(hex); this.d.push(x, y, z, size, c.r, c.g, c.b, move); }
}
