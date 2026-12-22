// Geometri takımı: parçalar malzemeye göre biriktirilir, sonunda her malzeme tek ağ olur.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export type Pt = [number, number];
/** Yüzey: c = sRGB renk, r = pürüz, m = metal, e = ışıma. "lit" ve "marq" için r = sinyal no, m = tüp gölgesi (0/1). */
export interface Surf { c?: THREE.ColorRepresentation; r?: number; m?: number; e?: number; fine?: boolean; tint?: (p: THREE.Vector3, out: THREE.Color) => void }
interface Bucket { pos: number[]; nor: number[]; uv: number[]; col: number[]; surf: number[]; idx: number[]; n: number }

export const lin = (c: THREE.ColorRepresentation) => new THREE.Color(c).convertSRGBToLinear();
const TAU = Math.PI * 2;

/* ── geometriler ── */
export const box = (w: number, h: number, d: number, sx = 1, sy = 1, sz = 1) => new THREE.BoxGeometry(w, h, d, sx, sy, sz);
export const rbox = (w: number, h: number, d: number, r = 0.01, s = 1) => (Math.min(w, h, d) < 0.0121 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2.01, h / 2.01, d / 2.01))); // ince parçada pah görünmez
export const cyl = (r1: number, r2: number, h: number, seg = 16, open = false) => new THREE.CylinderGeometry(r1, r2, h, seg, 1, open);
export const plane = (w: number, h: number, sx = 1, sy = 1) => new THREE.PlaneGeometry(w, h, sx, sy);
export const ball = (r: number, a = 16, b = 10) => new THREE.SphereGeometry(r, a, b);
export const torus = (r: number, t: number, a = 6, b = 24, arc = TAU) => new THREE.TorusGeometry(r, t, a, b, arc);
export const lathe = (pts: Pt[], seg = 16) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);

/** Köşeleri yuvarlatılmış çizgi. Noktanın üçüncü değeri o köşenin yarıçapıdır. */
export function roundPath(pts: number[][], r = 0.05, closed = false, seg = 5): Pt[] {
  const out: Pt[] = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
    if (!closed && (i === 0 || i === n - 1)) { out.push([p[0], p[1]]); continue; }
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), q = Math.min(p[2] ?? r, la * 0.49, lb * 0.49);
    const A = [p[0] + (a[0] - p[0]) / la * q, p[1] + (a[1] - p[1]) / la * q], B = [p[0] + (b[0] - p[0]) / lb * q, p[1] + (b[1] - p[1]) / lb * q];
    for (let k = 0; k <= seg; k++) { const t = k / seg, u = 1 - t; out.push([u * u * A[0] + 2 * u * t * p[0] + t * t * B[0], u * u * A[1] + 2 * u * t * p[1] + t * t * B[1]]); }
  }
  return out;
}
class Poly extends THREE.Curve<THREE.Vector3> {
  private len: number[] = [0];
  constructor(private p: THREE.Vector3[]) { super(); for (let i = 1; i < p.length; i++) this.len.push(this.len[i - 1] + p[i].distanceTo(p[i - 1])); }
  getPoint(t: number, out = new THREE.Vector3()) {
    const L = this.len, s = t * L[L.length - 1]; let i = 1; while (i < L.length - 1 && L[i] < s) i++;
    return out.lerpVectors(this.p[i - 1], this.p[i], Math.min(1, (s - L[i - 1]) / (L[i] - L[i - 1] || 1)));
  }
  getPointAt(t: number, out?: THREE.Vector3) { return this.getPoint(t, out); }
}
/** Nokta dizisi boyunca boru. */
export function tube(pts: number[][], r: number, seg = 0, rad = 7, closed = false) {
  const v = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2] ?? 0)); if (closed) v.push(v[0].clone());
  return new THREE.TubeGeometry(new Poly(v), seg || Math.max(2, Math.round(v.length * 1.4)), r, rad, closed);
}
/** Elle verilen köşelerden ızgara yüzey: f(i,j) → [x,y,z]; dışa bakan yön (di × dj). */
export function grid(nu: number, nv: number, f: (u: number, v: number) => number[], uv?: (u: number, v: number) => Pt) {
  const pos: number[] = [], uvs: number[] = [], idx: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = f(i / nu, j / nv), t = uv ? uv(i / nu, j / nv) : [i / nu, j / nv]; pos.push(p[0], p[1], p[2]); uvs.push(t[0], t[1]); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Kenar profili boyunca yuvarlak bant (T-molding): kontur [z,y], xc merkezinde w genişlikte, b kadar kabarık. */
export function molding(c: Pt[], xc: number, w: number, b: number) {
  const n = c.length, S = [[-0.5, 0], [-0.42, 0.62], [0, 1], [0.42, 0.62], [0.5, 0]];
  const nrm = c.map((_, i) => { const a = c[Math.max(0, i - 1)], d = c[Math.min(n - 1, i + 1)], dz = d[0] - a[0], dy = d[1] - a[1], l = Math.hypot(dz, dy) || 1; return [dy / l, -dz / l]; });
  return grid(4, n - 1, (u, v) => { const i = Math.round(v * (n - 1)), s = S[Math.round(u * 4)], o = s[1] * b - 0.001; return [xc + s[0] * w, c[i][1] + nrm[i][1] * o, c[i][0] + nrm[i][0] * o]; });
}
/** Atlas hücresine sığdır: [u0,v0,u1,v1]. */
export function cell<T extends THREE.BufferGeometry>(g: T, r: number[]): T {
  const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, r[0] + (r[2] - r[0]) * u.getX(i), r[1] + (r[3] - r[1]) * u.getY(i)); return g;
}
/** Kutu izdüşümüyle metre başına tekrar. */
function boxUv(g: THREE.BufferGeometry, s: number) {
  const p = g.attributes.position, n = g.attributes.normal, u = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (ay > ax && ay > az) { u[i * 2] = x * s; u[i * 2 + 1] = z * s; } else if (ax > az) { u[i * 2] = z * s; u[i * 2 + 1] = y * s; } else { u[i * 2] = x * s; u[i * 2 + 1] = y * s; }
  }
  g.setAttribute("uv", new THREE.BufferAttribute(u, 2));
}

/* ── biriktirici ── */
/** Bu malzemelerin dokusu metreye göre döşenir (değer: metre başına tekrar). */
const TILED: Record<string, number> = { plaster: 0.45, planks: 0.6, leather: 1.6, concrete: 0.4, carpet: 0.9, floor: 1 };
export class Batch {
  private b = new Map<string, Bucket>();
  /** Işık pişirmede gölge atan kutular: x0,y0,z0,x1,y1,z1. */
  occ: number[][] = [];
  add(mat: string, g: THREE.BufferGeometry, M: THREE.Matrix4, s: Surf = {}) {
    const key = mat + (s.fine ? "|fine" : ""); let k = this.b.get(key); if (!k) this.b.set(key, (k = { pos: [], nor: [], uv: [], col: [], surf: [], idx: [], n: 0 }));
    if (TILED[mat]) boxUv(g, TILED[mat]);
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, nm = new THREE.Matrix3().getNormalMatrix(M), v = new THREE.Vector3(), l = new THREE.Vector3(), c = lin(s.c ?? 0xffffff), cc = new THREE.Color();
    for (let i = 0; i < P.count; i++) {
      l.fromBufferAttribute(P, i); v.copy(l).applyMatrix4(M); k.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); k.nor.push(v.x, v.y, v.z);
      k.uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0); cc.copy(c); s.tint?.(l, cc); k.col.push(cc.r, cc.g, cc.b); k.surf.push(s.r ?? 0.6, s.m ?? 0, s.e ?? 0);
    }
    const flip = M.determinant() < 0, ix = g.index, n = ix ? ix.count : P.count;
    for (let i = 0; i < n; i += 3) { const a = k.n + (ix ? ix.getX(i) : i), b = k.n + (ix ? ix.getX(i + 1) : i + 1), d = k.n + (ix ? ix.getX(i + 2) : i + 2); flip ? k.idx.push(a, d, b) : k.idx.push(a, b, d); }
    k.n += P.count; g.dispose(); return this;
  }
  /** Her kova için tek geometri; `mats` malzeme adından malzemeyi verir. */
  finish(mats: Record<string, THREE.Material>) {
    const out: { name: string; fine: boolean; mesh: THREE.Mesh }[] = [];
    for (const [key, k] of this.b) {
      const [name, fine] = key.split("|"), g = new THREE.BufferGeometry(), A = (n: string, a: number[], s: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
      A("position", k.pos, 3); A("normal", k.nor, 3); A("uv", k.uv, 2); A("color", k.col, 3); A("aSurf", k.surf, 3); g.setIndex(k.idx); g.computeBoundingSphere();
      if (!mats[name]) throw new Error("malzeme yok: " + name);
      const mesh = new THREE.Mesh(g, mats[name]); mesh.name = "hall:" + key; mesh.matrixAutoUpdate = false; out.push({ name, fine: !!fine, mesh });
    }
    this.b.clear(); return out;
  }
}
const E1 = new THREE.Euler(), Q1 = new THREE.Quaternion(), P1 = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
/** Yerel eksenli çalışma alanı: parça eklemek için kısa yollar. */
export class Part {
  constructor(public b: Batch, public M = new THREE.Matrix4()) {}
  private at(x: number, y: number, z: number, rx: number, ry: number, rz: number) { return new THREE.Matrix4().compose(P1.set(x, y, z), Q1.setFromEuler(E1.set(rx, ry, rz)), ONE).premultiply(this.M); }
  sub(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { return new Part(this.b, this.at(x, y, z, rx, ry, rz)); }
  on(m: THREE.Matrix4) { return new Part(this.b, m.clone().premultiply(this.M)); }
  add(mat: string, g: THREE.BufferGeometry, s: Surf, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { this.b.add(mat, g, this.at(x, y, z, rx, ry, rz), s); return this; }
  /** Gölge atan kutu (merkez x,z; taban y0). */
  occ(w: number, h: number, d: number, x = 0, y0 = 0, z = 0) {
    const bb = new THREE.Box3(new THREE.Vector3(x - w / 2, y0, z - d / 2), new THREE.Vector3(x + w / 2, y0 + h, z + d / 2)).applyMatrix4(this.M);
    this.b.occ.push([bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z]); return this;
  }
  /** Yere yumuşak temas gölgesi. */
  shadow(w: number, d: number, x = 0, z = 0, a = 0.75, y = 0.004) { return this.add("contact", plane(w, d), { r: a }, x, y, z, -Math.PI / 2); }
  pos(x = 0, y = 0, z = 0) { return new THREE.Vector3(x, y, z).applyMatrix4(this.M); }
}
