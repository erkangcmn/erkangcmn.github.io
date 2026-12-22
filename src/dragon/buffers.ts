// Deri bağlı geometri biriktirici, ayna kopyalama ve bükülmüş tüp üretimi.
import * as THREE from "three";
import { MIRROR } from "./anatomy";
import type { V3 } from "./field";

/** Köşe başına: konum, normal, renk, 4 kemik + ağırlık ve `extra` sayıda ek değer. */
export class Buf {
  pos: number[] = []; nor: number[] = []; col: number[] = []; ext: number[] = []; si: number[] = []; sw: number[] = []; idx: number[] = [];
  readonly extra: number;
  constructor(extra: number) { this.extra = extra; }
  get count() { return this.pos.length / 3; }
  /** ws: [kemik, ağırlık, ...]; en büyük dördü alınıp toplamı 1 yapılır. */
  vert(p: ArrayLike<number>, n: ArrayLike<number>, c: ArrayLike<number>, e: ArrayLike<number>, ws: number[]) {
    this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]); this.col.push(c[0], c[1], c[2]);
    for (let i = 0; i < this.extra; i++) this.ext.push(e[i]);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, w0 = 0, w1 = 0, w2 = 0, w3 = 0;
    for (let i = 0; i < ws.length; i += 2) {
      const b = ws[i], w = ws[i + 1]; if (w <= 1e-4) continue;
      if (w > w0) { b3 = b2; w3 = w2; b2 = b1; w2 = w1; b1 = b0; w1 = w0; b0 = b; w0 = w; } else if (w > w1) { b3 = b2; w3 = w2; b2 = b1; w2 = w1; b1 = b; w1 = w; } else if (w > w2) { b3 = b2; w3 = w2; b2 = b; w2 = w; } else if (w > w3) { b3 = b; w3 = w; }
    }
    const k = 1 / (w0 + w1 + w2 + w3 || 1); this.si.push(b0, b1, b2, b3); this.sw.push(w0 * k, w1 * k, w2 * k, w3 * k);
    return this.count - 1;
  }
  /** v0/i0'dan bu yana eklenen sol yarıyı sağa aynalar. */
  mirror(v0: number, i0: number, flipExtra: number[] = []) {
    const v1 = this.count, i1 = this.idx.length, off = v1 - v0, E = this.extra;
    for (let v = v0; v < v1; v++) {
      this.pos.push(-this.pos[v * 3], this.pos[v * 3 + 1], this.pos[v * 3 + 2]); this.nor.push(-this.nor[v * 3], this.nor[v * 3 + 1], this.nor[v * 3 + 2]);
      this.col.push(this.col[v * 3], this.col[v * 3 + 1], this.col[v * 3 + 2]);
      for (let e = 0; e < E; e++) this.ext.push(flipExtra.includes(e) ? -this.ext[v * E + e] : this.ext[v * E + e]);
      for (let q = 0; q < 4; q++) { this.si.push(MIRROR[this.si[v * 4 + q]]); this.sw.push(this.sw[v * 4 + q]); }
    }
    for (let i = i0; i < i1; i += 3) this.idx.push(this.idx[i] + off, this.idx[i + 2] + off, this.idx[i + 1] + off);
  }
  build(names: [string, number][]): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), n = this.count;
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(this.sw, 4));
    let o = 0;
    for (const [name, size] of names) { const a = new Float32Array(n * size); for (let v = 0; v < n; v++) for (let q = 0; q < size; q++) a[v * size + q] = this.ext[v * this.extra + o + q]; g.setAttribute(name, new THREE.BufferAttribute(a, size)); o += size; }
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2, -1), 12);
    return g;
  }
}

/** Noktalardan geçen eğri üzerinde n+1 örnek. */
export function smoothPath(pts: V3[], n: number): V3[] {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, "centripetal"), v = new THREE.Vector3();
  return Array.from({ length: n + 1 }, (_, i) => { c.getPoint(i / n, v); return [v.x, v.y, v.z] as V3; });
}
export interface TubeVert { p: V3; n: V3; t: number; ang: number; len: number }
const T = new THREE.Vector3(), U = new THREE.Vector3(), S = new THREE.Vector3(), N = new THREE.Vector3();
/** Yol boyunca kesiti eliptik tüp. up: kesitin y ekseni; r(t) yarıçap; sx/sy basıklık. Her köşe için `emit` çağrılır. */
export function tube(path: V3[], r: (t: number) => number, sides: number, up: V3, sx: number, sy: number, emit: (v: TubeVert) => number, idx: number[], pinch = 0) {
  const n = path.length - 1, rows: number[][] = []; let len = 0;
  for (let i = 0; i <= n; i++) {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(n, i + 1)], p = path[i], t = i / n, R = r(t);
    if (i) len += Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1], p[2] - path[i - 1][2]);
    T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); U.set(...up).addScaledVector(T, -T.dot(U.set(...up))).normalize(); S.crossVectors(U, T);
    const slope = (r(Math.min(1, t + 0.01)) - r(Math.max(0, t - 0.01))) / 0.02, L = Math.max(0.05, len / Math.max(t, 0.01)) || 1, row: number[] = [];
    for (let j = 0; j <= sides; j++) {
      const ang = (j / sides) * Math.PI * 2, c = Math.cos(ang), s = Math.sin(ang), pin = 1 - pinch * Math.max(0, c); // pinch: üst kenarı bıçak gibi inceltir
      N.set(0, 0, 0).addScaledVector(U, c / sy).addScaledVector(S, s / (sx * (1 - pinch * 0.4))).normalize().addScaledVector(T, -slope / L).normalize();
      const X = s * sx * R * pin, Y = c * sy * R;
      row.push(emit({ p: [p[0] + U.x * Y + S.x * X, p[1] + U.y * Y + S.y * X, p[2] + U.z * Y + S.z * X], n: [N.x, N.y, N.z], t, ang, len }));
    }
    rows.push(row);
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < sides; j++) { const a = rows[i][j], b = rows[i][j + 1], c = rows[i + 1][j], d = rows[i + 1][j + 1]; idx.push(a, c, b, b, c, d); }
}
