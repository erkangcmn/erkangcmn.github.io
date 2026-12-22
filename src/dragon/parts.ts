// Sert parçalar (boynuz, diken, diş, pençe, dil), gözler ve eyer.
import * as THREE from "three";
import { EYE, EYE_R, H, HS, ID, NODE, TOES, curveAt, trunk, trunkWeights } from "./anatomy";
import { castRadius, torsoField } from "./body";
import { Buf, smoothPath, tube } from "./buffers";
import { type V3, lerp, sstep } from "./field";
import { frillSpines } from "./membrane";

const HORN0: V3 = [0.009, 0.0085, 0.01], HORN1: V3 = [0.17, 0.105, 0.055], IVORY: V3 = [0.4, 0.31, 0.19], CLAW: V3 = [0.022, 0.018, 0.017];
const HEADS = new Set([ID.head, ID.jaw, ID.frL]);
const tw = [0, 0, 0], c: V3 = [0, 0, 0];

export function buildHard(level: number): THREE.BufferGeometry {
  const buf = new Buf(2);
  const spike = (pts: V3[], r0: number, sides: number, seg: number, b: number[], a: V3, z: V3, o: { sx?: number; sy?: number; ring?: number; pinch?: number; up?: V3; pow?: number; gloss?: number } = {}) =>
    tube(pts.length > 2 ? smoothPath(pts, seg) : Array.from({ length: seg + 1 }, (_, i) => [0, 1, 2].map((q) => lerp(pts[0][q], pts[1][q], i / seg)) as V3), (t) => r0 * (HEADS.has(b[0]) ? HS : 1) * Math.pow(1 - t, o.pow ?? 0.8) * (1 + (o.ring ?? 0) * Math.sin(t * t * 20 + t * 30)) + 0.0015, sides, o.up ?? [0, 1, 0], o.sx ?? 1, o.sy ?? 1, (v) => {
      const k = sstep(0.1, 1, v.t), g = 0.85 + 0.25 * Math.sin(v.t * 40 + v.ang * 2) * (o.ring ? 1 : 0.3); return buf.vert(v.p, v.n, [lerp(a[0], z[0], k) * g, lerp(a[1], z[1], k) * g, lerp(a[2], z[2], k) * g], [o.gloss ?? 0.62, 0], b);
    }, buf.idx, o.pinch);
  const hd = [ID.head, 1], fine = level > 0;
  // ana boynuzlar: geriye, dışa, uçta yukarı
  spike([H(0.13, 0.2, 0.06), H(0.21, 0.36, -0.2), H(0.33, 0.44, -0.56), H(0.4, 0.55, -0.9), H(0.37, 0.76, -1.16)], 0.082, 11, 26, hd, HORN0, HORN1, { ring: 0.05, pow: 0.62 });
  spike([H(0.2, 0.09, -0.02), H(0.3, 0.12, -0.22), H(0.38, 0.09, -0.46), H(0.41, 0.13, -0.62)], 0.05, 8, 12, hd, HORN0, HORN1, { ring: 0.05 });
  spike([H(0.165, 0.225, 0.4), H(0.2, 0.3, 0.33), H(0.22, 0.34, 0.22)], 0.034, 6, 5, hd, HORN0, HORN1); spike([H(0.15, 0.225, 0.52), H(0.17, 0.27, 0.47), H(0.18, 0.29, 0.4)], 0.024, 6, 4, hd, HORN0, HORN1);
  for (const [z, l] of [[0.02, 0.2], [0.17, 0.15], [0.31, 0.1]]) spike([H(0.245 - Math.abs(z - 0.15) * 0.2, -0.13, z), H(0.3, -0.18, z - l * 0.6), H(0.32, -0.2, z - l)], 0.03, 6, 4, hd, HORN0, HORN1);
  for (const [z, l, x] of [[0.95, 0.13, 0.035], [0.78, 0.1, 0.05]]) spike([H(x, -0.215, z), H(x * 1.2, -0.27, z - l * 0.4), H(x * 1.2, -0.3, z - l)], 0.022, 5, 4, [ID.jaw, 1], HORN0, HORN1);
  for (const p of frillSpines()) spike(p, 0.021, 5, 6, [ID.frL, 1], HORN0, HORN1, { pow: 0.6 });
  // dişler: dudak hattı boyunca, köpek dişleri uzun
  for (let i = 0; i < 12; i++) { const t = i / 11, z = lerp(0.42, 1.2, t), x = lerp(0.182, 0.082, t), L = i === 10 ? 0.15 : i === 7 ? 0.11 : 0.052 + 0.02 * ((i * 7) % 3) / 2; spike([H(x, -0.095, z), H(x * 1.03, -0.1 - L * 0.6, z + 0.004), H(x * 0.98, -0.1 - L, z - L * 0.22)], 0.012 + L * 0.075, 5, 3, hd, IVORY, IVORY, { gloss: 0.3, up: [0, 0, 1] }); }
  for (let i = 0; i < 11; i++) { const t = i / 10, z = lerp(0.46, 1.13, t), x = lerp(0.15, 0.062, t), L = i === 9 ? 0.12 : 0.045 + 0.02 * ((i * 5) % 3) / 2; spike([H(x, -0.145, z), H(x * 1.02, -0.13 + L * 0.6, z), H(x * 0.98, -0.13 + L, z - L * 0.2)], 0.011 + L * 0.07, 5, 3, [ID.jaw, 1], IVORY, IVORY, { gloss: 0.3, up: [0, 0, 1] }); }
  for (const t of TOES) { const l = t.r * 2.9, p = t.tip, d = t.dir; spike([[p[0] + d[0] * t.r * 0.45, p[1] + 0.012, p[2] + d[2] * t.r * 0.45], [p[0] + d[0] * l * 0.65, p[1] + 0.024, p[2] + d[2] * l * 0.65], [p[0] + d[0] * l, 0.012, p[2] + d[2] * l]], t.r * 0.66, 7, 6, [ID[t.bone], 1], CLAW, [0.09, 0.07, 0.055], { gloss: 0.4, sx: 0.8, pow: 0.7 }); }
  // bilekteki kanat pençesi
  spike([[3.8, 3.4, 0.98], [3.86, 3.47, 1.16], [3.9, 3.38, 1.32]], 0.05, 6, 6, [ID.wlL, 1], CLAW, HORN1, { gloss: 0.25 });
  // sırtın iki yanındaki küçük kemik plakalar
  for (let i = 0; i < (fine ? 40 : 20); i++) for (const row of [0, 1]) {
    const u = lerp(2.2, NODE.head - 0.55, (i + row * 0.5) / (fine ? 40 : 20)); if (u > NODE.chest - 0.35 && u < NODE.neck0 + 0.35) continue;
    const a = row ? 0.62 : 0.3; castRadius(u, a, c); const t = curveAt(u), r = Math.min(0.62, t.r) * 0.14 * (row ? 0.75 : 1), n: V3 = [Math.sin(a), t.tz * Math.cos(a), -t.ty * Math.cos(a)], ty = t.ty, tz = t.tz; trunkWeights(u, tw);
    spike([[c[0] - n[0] * r * 0.5, c[1] - n[1] * r * 0.5 + ty * r, c[2] - n[2] * r * 0.5 + tz * r], [c[0] + n[0] * r * 0.7, c[1] + n[1] * r * 0.7 - ty * r, c[2] + n[2] * r * 0.7 - tz * r], [c[0] + n[0] * r * 0.9, c[1] + n[1] * r * 0.9 - ty * r * 2.8, c[2] + n[2] * r * 0.9 - tz * r * 2.8]], r, 5, 2, [tw[0], 1 - tw[2], tw[1], tw[2]], HORN0, [0.1, 0.075, 0.055], { sy: 0.7, up: n, gloss: 0.5 });
  }
  buf.mirror(0, 0);
  // sırt dikenleri: geriye yatık, bıçak kesitli; eyerin yerinde kesilir
  const NS = fine ? 46 : 30;
  for (let i = 0; i < NS; i++) {
    const u = lerp(0.9, NODE.head + 0.02, i / (NS - 1)); if (u > NODE.chest - 0.12 && u < NODE.neck0 + 0.42) continue;
    castRadius(u, 0, c); const t = curveAt(u), ty = t.ty, tz = t.tz, R = t.r, neck = u > NODE.neck0, h = (neck ? lerp(0.2, 0.36, sstep(NODE.neck0, NODE.head - 1, u)) : 0.09 + 0.34 * Math.sqrt(R) * (u > NODE.tail0 ? 0.75 : 0.85)) * (i % 2 ? 1 : 0.8);
    trunkWeights(u, tw); const b = [tw[0], 1 - tw[2], tw[1], tw[2]], ny = tz, nz = -ty, w = h * 0.36;
    spike([[0, c[1] - ny * 0.05 + ty * w * 0.4, c[2] - nz * 0.05 + tz * w * 0.4], [0, c[1] + ny * h * 0.55 - ty * h * 0.18, c[2] + nz * h * 0.55 - tz * h * 0.18], [0, c[1] + ny * h - ty * h * 0.75, c[2] + nz * h - tz * h * 0.75]], w, 7, 5, b, HORN0, HORN1, { sx: 0.3, up: [0, -ty, -tz], pow: 0.75 });
  }
  // dil
  tube(smoothPath([H(0, -0.16, 0.22), H(0, -0.112, 0.5), H(0, -0.108, 0.8), H(0, -0.125, 0.98)], 10), (t) => 0.075 * HS * Math.sqrt(1 - t * t * 0.96), 8, [0, 1, 0], 1, 0.35, (v) => buf.vert(v.p, v.n, [0.13, 0.022, 0.02], [0.5, 0], [ID.jaw, 1]), buf.idx);
  return buf.build([["aGloss", 2]]);
}

/** İki göz küresi; aEye = göz merkezine göre birim yön (gölgelendirici iris ve gözbebeğini çizer). */
export function buildEyes(fwd: THREE.Vector3): THREE.BufferGeometry {
  const buf = new Buf(2), g = new THREE.SphereGeometry(1, 22, 16), P = g.attributes.position, e = H(...EYE), sx = new THREE.Vector3(0, 1, 0).cross(fwd).normalize(), sy = new THREE.Vector3().crossVectors(fwd, sx), v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const f = v.dot(fwd); buf.vert([e[0] + v.x * EYE_R, e[1] + v.y * EYE_R, e[2] + v.z * EYE_R], [v.x, v.y, v.z], [1, 1, 1], f > 0 ? [v.dot(sx), v.dot(sy)] : [1, 1], [ID.eyeL, 1]); }
  buf.idx.push(...Array.from(g.index!.array)); buf.mirror(0, 0);
  return buf.build([["aEye", 2]]);
}

/** Eyer: kilim örtü, deri oturak, halat kolan ve üzengiler. uv: dokunun kilim/deri/halat bölgeleri. */
export function buildSaddle(): THREE.BufferGeometry {
  const buf = new Buf(2), n: V3 = [0, 0, 0], p: V3 = [0, 0, 0], q1: V3 = [0, 0, 0], q2: V3 = [0, 0, 0], W: V3 = [1, 1, 1];
  const weights = (u: number, a: number) => { trunkWeights(u, tw); curveAt(u); const rib = 0.6 * Math.exp(-(((trunk.z - 0.05) / 0.75) ** 2)) * sstep(0.12, 0.5, a / Math.PI); return [tw[0], (1 - tw[2]) * (1 - rib), tw[1], tw[2] * (1 - rib), ID.breath, rib]; };
  // yüzeyden `lift` kadar yukarıda, u∈[u0,u1], açı∈[-A,A] yaması
  const sheet = (u0: number, u1: number, A: number, nu: number, na: number, lift: (s: number, a: number) => number, uv: [number, number, number, number], edge = true) => {
    const o = buf.count, at = (s: number, a: number, out: V3) => { const ang = a * A, u = lerp(u0, u1, s); castRadius(u, Math.abs(ang), out, torsoField); const t = curveAt(u), l = lift(s, a), sn = Math.sin(ang), cs = Math.cos(ang); out[0] = Math.sign(ang) * out[0] + sn * l; out[1] += t.tz * cs * l; out[2] += -t.ty * cs * l; };
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= na; j++) {
      const s = i / nu, a = (j / na) * 2 - 1; at(s, a, p); at(Math.min(1, s + 0.03), a, q1); at(Math.max(0, s - 0.03), a, q2); const d1 = [q1[0] - q2[0], q1[1] - q2[1], q1[2] - q2[2]]; at(s, Math.min(1, a + 0.04), q1); at(s, Math.max(-1, a - 0.04), q2);
      const d2 = [q1[0] - q2[0], q1[1] - q2[1], q1[2] - q2[2]]; n[0] = d1[1] * d2[2] - d1[2] * d2[1]; n[1] = d1[2] * d2[0] - d1[0] * d2[2]; n[2] = d1[0] * d2[1] - d1[1] * d2[0]; const l = Math.hypot(...n) || 1, sg = 1; n[0] *= sg / l; n[1] *= sg / l; n[2] *= sg / l;
      if (edge && (i === 0 || i === nu || j === 0 || j === na)) { p[0] -= n[0] * lift(s, a) * 1.4; p[1] -= n[1] * lift(s, a) * 1.4; p[2] -= n[2] * lift(s, a) * 1.4; }
      buf.vert(p, n, W, [lerp(uv[0], uv[2], (a + 1) / 2), lerp(uv[1], uv[3], s)], weights(lerp(u0, u1, s), Math.abs(a * A)));
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < na; j++) { const a = o + i * (na + 1) + j, b = a + na + 1; buf.idx.push(a, b, a + 1, a + 1, b, b + 1); }
  };
  const U = NODE.chest;
  sheet(U + 0.12, U + 0.98, 1.22, 12, 24, () => 0.022, [0.02, 0.52, 0.98, 0.98]);
  sheet(U + 0.22, U + 0.86, 0.62, 16, 16, (s, a) => 0.07 + 0.13 * sstep(0.62, 0.92, s) * (1 - a * a * 0.85) + 0.19 * sstep(0.36, 0.08, s) * (1 - a * a * 0.7) + 0.02 * Math.cos(a * 3), [0.02, 0.14, 0.98, 0.48]);
  // halatlar: burulmuş görünüm dokudan gelir
  const rope = (pts: V3[], r: number, w: (p: V3) => number[], uvy: [number, number] = [0.02, 0.1], sides = 6, seg = pts.length - 1) => tube(pts, () => r, sides, [0, 0.3, 1], 1, 1, (v) => buf.vert(v.p, v.n, W, [v.len * 1.2 + 0.0, lerp(uvy[0], uvy[1], v.ang / (Math.PI * 2))], w(v.p)), buf.idx);
  const ring = (u: number, r: number, from = 0, lift = 0.02, uv?: [number, number]) => { const pts: V3[] = []; const N = 36; for (let i = 0; i <= N; i++) { const a = from + (i / N) * (2 * Math.PI - 2 * from), m = a > Math.PI ? 2 * Math.PI - a : a; castRadius(u, m, p, torsoField); const t = curveAt(u); pts.push([(a > Math.PI ? -1 : 1) * p[0] + Math.sin(a) * lift, p[1] + t.tz * Math.cos(a) * lift, p[2] - t.ty * Math.cos(a) * lift]); } let i = 0; rope(pts, r, () => { const a = from + (Math.floor(i++ / 7) / N) * (2 * Math.PI - 2 * from); return weights(u, a > Math.PI ? 2 * Math.PI - a : a); }, uv); };
  ring(U + 0.22, 0.026, 0.6); ring(U + 0.27, 0.026, 0.6); ring(NODE.neck0 + 0.32, 0.028); ring(NODE.neck0 + 0.37, 0.024);
  // ön kaştaki tutamak
  castRadius(U + 0.84, 0, p, torsoField); const h: V3 = [0, p[1] + 0.2, p[2]], ch = [ID.chest, 0.7, ID.n0, 0.3];
  rope(smoothPath([[-0.2, h[1] - 0.12, h[2] + 0.02], [-0.15, h[1] + 0.09, h[2] + 0.05], [0, h[1] + 0.15, h[2] + 0.06], [0.15, h[1] + 0.09, h[2] + 0.05], [0.2, h[1] - 0.12, h[2] + 0.02]], 16), 0.024, () => ch, [0.02, 0.1]);
  for (const g of [1, -1]) { // üzengi: kayış ve halka
    const top: V3 = [0, 0, 0]; castRadius(U + 0.55, 0.62, top, torsoField); const mid: V3 = [0, 0, 0]; castRadius(U + 0.55, 1.15, mid, torsoField); const a: V3 = [g * (top[0] + 0.04), top[1] + 0.03, top[2]], m: V3 = [g * (mid[0] + 0.06), mid[1] + 0.02, mid[2]], b: V3 = [g * (mid[0] + 0.27), mid[1] - 0.2, mid[2] - 0.05], sw = () => [ID.chest, 1];
    tube(smoothPath([a, m, b], 8), () => 0.045, 4, [0, 0, 1], 0.25, 1, (v) => buf.vert(v.p, v.n, W, [v.t * 0.4 + 0.1, 0.3], sw()), buf.idx);
    rope(Array.from({ length: 13 }, (_, i) => { const t = (i / 12) * Math.PI * 2; return [b[0], b[1] - 0.1 + Math.cos(t) * 0.1, b[2] + Math.sin(t) * 0.085] as V3; }), 0.02, sw, [0.11, 0.13]);
  }
  return buf.build([["uv", 2]]);
}
