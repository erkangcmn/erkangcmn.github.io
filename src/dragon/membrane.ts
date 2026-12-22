// İnce zar yüzeyleri: kanat perdeleri, ense yelesi ve kuyruk yelpazesi. Parmakların arasında gerilir,
// kapanınca `aMem` ile verilen yönde kıvrılır.
import * as THREE from "three";
import { H, ID, NODE, WING, trunk, trunkParam, trunkWeights } from "./anatomy";
import { fingerPath, castRadius } from "./body";
import { Buf, smoothPath } from "./buffers";
import { skinFolded } from "./fold";
import { type V3, lerp, sstep } from "./field";

const BASE: V3 = [0.075, 0.021, 0.012], ROOT: V3 = [0.026, 0.016, 0.014];
interface Pt { p: V3; w: number[]; /** Kanat kapalıyken istenen yer. */ f?: V3 }
const path = (pts: V3[]) => (t: number): V3 => { const f = Math.min(Math.max(t, 0) * (pts.length - 1), pts.length - 1.0001), i = Math.floor(f), q = f - i, a = pts[i], b = pts[i + 1]; return [lerp(a[0], b[0], q), lerp(a[1], b[1], q), lerp(a[2], b[2], q)]; };

/** (nu+1)×(nv+1) yama. extra: uv(2), aMem(4: eğim xyz, orta payı), aMat(2: ışık geçirgenliği, damar gücü). */
function patch(buf: Buf, nu: number, nv: number, f: (u: number, v: number) => Pt, bulge: (u: number, v: number) => number, tone: (u: number, v: number) => number, trans: number, uvS: [number, number, number, number] = [0, 0, 1, 1]) {
  const v0 = buf.count, W = nu + 1, P: Pt[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(), g = new THREE.Vector3();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(f(i / nu, j / nv));
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const iu = Math.max(0, i - 1), iv = Math.min(nu, i + 1), ju = Math.max(0, j - 1), jv = Math.min(nv, j + 1), A = P[j * W + iu].p, B = P[j * W + iv].p, C = P[ju * W + i].p, D = P[jv * W + i].p, o = P[j * W + i];
    a.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]); b.set(D[0] - C[0], D[1] - C[1], D[2] - C[2]); n.crossVectors(b, a); if (n.lengthSq() < 1e-10) n.set(0, 1, 0); n.normalize(); if (n.y < 0) n.negate();
    const lu = Math.max(0.05, a.length()), lv = Math.max(0.05, b.length()), m = bulge(i / nu, j / nv);
    g.set(0, 0, 0).addScaledVector(a, (bulge(iv / nu, j / nv) - bulge(iu / nu, j / nv)) / (lu * lu)).addScaledVector(b, (bulge(i / nu, jv / nv) - bulge(i / nu, ju / nv)) / (lv * lv));
    const k = tone(i / nu, j / nv), fd = [0, 0, 0], fn = [n.x, n.y, n.z];
    if (o.f) { // kapalı pozdaki düzeltme ve normal
      const L = skinFolded(o.p, o.w); for (let q = 0; q < 3; q++) fd[q] = o.f[q] - L[q];
      const fA = P[j * W + iu].f!, fB = P[j * W + iv].f!, fC = P[ju * W + i].f!, fD = P[jv * W + i].f!; a.set(fB[0] - fA[0], fB[1] - fA[1], fB[2] - fA[2]); b.set(fD[0] - fC[0], fD[1] - fC[1], fD[2] - fC[2]); a.cross(b).normalize(); if (a.lengthSq() < 0.5) a.set(1, 0, 0); if (a.x < 0) a.negate(); fn[0] = a.x; fn[1] = a.y; fn[2] = a.z;
    }
    buf.vert(o.p, [n.x, n.y, n.z], [lerp(BASE[0], ROOT[0], k), lerp(BASE[1], ROOT[1], k), lerp(BASE[2], ROOT[2], k)], [uvS[0] + (i / nu) * uvS[2], uvS[1] + (j / nv) * uvS[3], g.x, g.y, g.z, m, trans * (1 - 0.5 * k), o.f ? 1 : 0, fd[0], fd[1], fd[2], fn[0], fn[1], fn[2]], o.w);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = v0 + j * W + i; buf.idx.push(p, p + W, p + 1, p + 1, p + W, p + W + 1); }
}

export function buildMembrane(level: number): THREE.BufferGeometry {
  const buf = new Buf(14), F = WING.f.map((_, i) => path(fingerPath(i, 24))), hi = level ? 1 : 0.7, N = (n: number) => Math.round(n * hi);
  const fw = (i: number, t: number, k: number) => { const b = sstep(0.42, 0.58, t); return [ID[`w${i}aL`], k * (1 - b), ID[`w${i}bL`], k * b]; };
  const G = WING.f.map((_, i) => { const n = 24, pts = fingerPath(i, n).map((p, j) => skinFolded(p, fw(i, j / n, 1))); return path(pts); });
  const scal = (u: number, v: number, d: number) => v * (1 - d * Math.pow(4 * u * (1 - u), 0.8) * v); // arka kenar kemer kemer
  for (let i = 0; i < 3; i++) patch(buf, N(10), N(18), (u, v) => {
    const t = scal(u, v, 0.2), a = F[i](t), b = F[i + 1](t), fa = G[i](t), fb = G[i + 1](t), sag = 4 * u * (1 - u) * sstep(0, 0.5, t);
    return { p: [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)], w: [...fw(i, t, 1 - u), ...fw(i + 1, t, u)], f: [lerp(fa[0], fb[0], u) - sag * 0.13, lerp(fa[1], fb[1], u) - sag * 0.05, lerp(fa[2], fb[2], u)] };
  }, (u, v) => 4 * u * (1 - u) * sstep(0, 0.55, v) * 0.6, (u, v) => sstep(0.25, 0, v) * 0.6, 1);
  // kapalı pozdaki eğriler
  // kol perdesi: omuz–dirsek–bilek üstte, dördüncü parmak yanda, gövde diğer yanda
  const { s, e, w } = WING, top = path(smoothPath([s, e, w], 24)), hip: V3 = [0.4, 2.2, -2.1], side = path(smoothPath([s, [0.5, 2.42, -0.4], [0.47, 2.32, -1.2], hip], 20)), tip = WING.f[3].t;
  const armW = (u: number, k: number) => { const a = sstep(0.02, 0.2, u), b = sstep(0.42, 0.62, u); return [ID.chest, k * (1 - a), ID.wuL, k * a * (1 - b), ID.wlL, k * a * b]; }, tw = [0, 0, 0];
  const topF = path(Array.from({ length: 25 }, (_, i) => skinFolded(top(i / 24), armW(i / 24, 1)))), tipF = G[3](1), WF = G[3](0);
  const coons = (u: number, vv: number, T: V3, L: V3, R: V3, S0: V3, W0: V3, tp: V3): V3 => [0, 1, 2].map((q) => (1 - vv) * T[q] + vv * lerp(hip[q], tp[q], u) + (1 - u) * L[q] + u * R[q] - ((1 - u) * (1 - vv) * S0[q] + u * (1 - vv) * W0[q] + (1 - u) * vv * hip[q] + u * vv * tp[q])) as V3;
  patch(buf, N(18), N(16), (u, v) => {
    const vv = scal(u, v, 0.2), p = coons(u, vv, top(u), side(vv), F[3](vv), s, w, tip), f = coons(u, vv, topF(u), side(vv), G[3](vv), s, WF, tipF); f[1] -= 4 * u * (1 - u) * vv * 0.1; f[0] += 0.05 * u;
    trunkParam(0, side(vv)[1], side(vv)[2]); trunkWeights(Math.max(trunk.u, NODE.tail0 + 0.2), tw); const kl = vv * (1 - u) + (u === 0 ? 1 : 0);
    return { p, f, w: [...armW(u, 1 - vv), ...fw(3, vv, vv * u), tw[0], kl * (1 - tw[2]), tw[1], kl * tw[2]] };
  }, (u, v) => 4 * u * (1 - u) * sstep(0, 0.5, v) * 0.7, (u, v) => Math.max(sstep(0.3, 0, u), sstep(0.18, 0, v) * 0.7), 0.85);
  // ön perde: omuzdan bileğe
  const front0: V3 = [0.3, 2.45, 0.85];
  patch(buf, N(16), 4, (u, v) => { const T = top(u), d = 4 * u * (1 - u), E: V3 = [lerp(front0[0], w[0], u), lerp(front0[1], w[1], u) + d * 0.08, lerp(front0[2], w[2], u) - d * 0.22]; return { p: [lerp(T[0], E[0], v), lerp(T[1], E[1], v), lerp(T[2], E[2], v)], w: armW(u, 1), f: ((A, B) => [lerp(A[0], B[0], v * 0.3), lerp(A[1], B[1], v * 0.3), lerp(A[2], B[2], v * 0.3)] as V3)(topF(u), [lerp(front0[0], WF[0], u), lerp(front0[1], WF[1], u), lerp(front0[2], WF[2], u)]) }; }, () => 0, () => 0.45, 0.6);
  // ense yelesi: çene ardında dikenlerle gerilen küçük perde
  const fr = frillSpines(), FP = fr.map((q) => path(q));
  patch(buf, 12, 5, (u, v) => { const x = Math.min(u * (fr.length - 1), fr.length - 1.0001), i = Math.floor(x), q = x - i, t = v * (0.94 - 0.2 * 4 * q * (1 - q) * v), a = FP[i](t), b = FP[i + 1](t); return { p: [lerp(a[0], b[0], q), lerp(a[1], b[1], q), lerp(a[2], b[2], q)], w: [ID.frL, 1] }; }, () => 0, (_, v) => sstep(0.45, 0, v), 0.9, [0, 0.3, 1, 0.6]);
  buf.mirror(0, 0, [2, 8, 11]);
  // kuyruk yelpazesi: ucta yatay yaprak
  for (const g of [1, -1]) {
    patch(buf, 6, 16, (u, v) => { const c: V3 = [0, 0, 0], uu = lerp(2.15, -0.02, v); castRadius(Math.max(0.01, uu), 0, c); const wd = 0.52 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(v, 0.72))), 0.85) * (1 - 0.1 * Math.abs(Math.sin(v * 19))) + 0.012, z = c[2] - 0.32 * u * wd * 1.6 - (uu < 0.01 ? 0.06 : 0); trunkWeights(uu, tw); return { p: [g * u * wd, 1.95, z], w: [tw[0], 1 - tw[2], tw[1], tw[2]] }; }, () => 0, (u) => sstep(0.5, 0, u), 0.9, [0, 0.35, 0.5, 0.6]);
  }
  return buf.build([["uv", 2], ["aMem", 4], ["aMat", 2], ["aFoldD", 3], ["aFoldN", 3]]);
}
/** Yele dikenleri (sol): kökten uca. */
export function frillSpines(): V3[][] {
  return ([[0.62, 0.5, 0.78], [0.8, 0.16, 0.86], [0.78, -0.2, 0.72], [0.55, -0.5, 0.46]] as const).map(([o, y, l], i) => {
    const b = H(0.2 - i * 0.012, 0.06 - i * 0.075, -0.06 + i * 0.012), d = new THREE.Vector3(o, y, -0.95).normalize();
    return smoothPath([b, [b[0] + d.x * l * 0.55, b[1] + d.y * l * 0.5, b[2] + d.z * l * 0.5], [b[0] + d.x * l * 0.85, b[1] + d.y * l * 1.05, b[2] + d.z * l]], 6);
  });
}
