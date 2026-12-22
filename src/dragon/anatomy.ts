// Ejderhanın iskeleti ve kas kütleleri. Bağlanma pozu: ayakta, kanatlar açık, burun +z, ayak tabanı y=0.
import { type Prim, type V3, clamp, lerp, sstep } from "./field";

export interface BoneDef { name: string; parent: number; p: V3 }
export const BONES: BoneDef[] = [];
export const ID: Record<string, number> = {};
const bone = (name: string, parent: string | null, p: V3) => { ID[name] = BONES.length; BONES.push({ name, parent: parent === null ? -1 : ID[parent], p }); };

export const TAIL_N = 10, NECK_N = 6, TAIL_LEN = 0.66;
export const NECK: V3[] = [[0, 2.2, 1.2], [0, 2.5, 1.77], [0, 2.92, 2.27], [0, 3.4, 2.7], [0, 3.84, 3.2], [0, 4.14, 3.8]];
export const HEAD: V3 = [0, 4.27, 4.45];
/** Baş yerel koordinatı → bağlanma pozu. */
export const HS = 1.36;
export const H = (x: number, y: number, z: number): V3 => [x * HS, HEAD[1] + y * HS, HEAD[2] + z * HS];
export const EYE: V3 = [0.183, 0.1, 0.5], EYE_R = 0.062 * HS;
export const FRONT = { s: [0.58, 1.85, 0.85] as V3, e: [0.8, 1.12, 0.5] as V3, w: [0.84, 0.36, 0.82] as V3, t: [0.87, 0.12, 1.08] as V3 };
export const HIND = { s: [0.5, 1.92, -1.75] as V3, e: [0.88, 1.27, -1.05] as V3, w: [0.84, 0.62, -1.95] as V3, t: [0.86, 0.14, -1.6] as V3 };
/** Sol kanat (x>0): omuz, dirsek, bilek ve dört parmak (orta eklem, uç). */
export const WING = {
  s: [0.4, 2.56, 0.42] as V3, e: [1.95, 3.0, -0.35] as V3, w: [3.8, 3.38, 0.95] as V3,
  f: [
    { m: [6.05, 3.55, 0.75] as V3, t: [8.0, 3.2, -0.55] as V3 },
    { m: [5.75, 3.42, -0.75] as V3, t: [7.0, 2.95, -2.85] as V3 },
    { m: [4.8, 3.25, -1.45] as V3, t: [5.2, 2.75, -4.1] as V3 },
    { m: [3.55, 3.12, -1.5] as V3, t: [3.15, 2.6, -4.2] as V3 },
  ],
};

bone("hips", null, [0, 1.95, -1.8]);
bone("spine", "hips", [0, 2.02, -0.95]); bone("chest", "spine", [0, 2.02, 0.15]); bone("breath", "chest", [0, 1.95, 0]);
NECK.forEach((p, i) => bone("n" + i, i ? "n" + (i - 1) : "chest", p));
bone("head", "n5", HEAD); bone("jaw", "head", H(0, -0.1, 0.1));
for (let i = 0; i < TAIL_N; i++) bone("t" + i, i ? "t" + (i - 1) : "hips", [0, 1.95, -2.4 - i * TAIL_LEN]);
for (const [s, g] of [["L", 1], ["R", -1]] as const) {
  const m = (p: V3): V3 => [p[0] * g, p[1], p[2]];
  bone("eye" + s, "head", m(H(...EYE))); bone("lu" + s, "head", m(H(...EYE))); bone("ll" + s, "head", m(H(...EYE)));
  bone("fr" + s, "head", m(H(0.2, 0, -0.08)));
  bone("fu" + s, "chest", m(FRONT.s)); bone("fl" + s, "fu" + s, m(FRONT.e)); bone("fp" + s, "fl" + s, m(FRONT.w)); bone("ft" + s, "fp" + s, m(FRONT.t));
  bone("hu" + s, "hips", m(HIND.s)); bone("hl" + s, "hu" + s, m(HIND.e)); bone("hp" + s, "hl" + s, m(HIND.w)); bone("ht" + s, "hp" + s, m(HIND.t));
  bone("wu" + s, "chest", m(WING.s)); bone("wl" + s, "wu" + s, m(WING.e));
  WING.f.forEach((f, i) => { bone(`w${i}a${s}`, "wl" + s, m(WING.w)); bone(`w${i}b${s}`, `w${i}a${s}`, m(f.m)); });
}
/** Sol kemiğin sağdaki eşi (ortadakiler kendisi). */
export const MIRROR = Int16Array.from(BONES, (b) => (/L$/.test(b.name) ? ID[b.name.slice(0, -1) + "R"] : ID[b.name]));

/* ── gövde ekseni: kuyruk ucundan buruna ── */
interface Node { y: number; z: number; r: number }
const tailR = (i: number) => 0.42 * Math.pow(1 - i / TAIL_N, 1.1) + 0.045;
const nodes: Node[] = [{ y: 1.95, z: -2.4 - TAIL_N * TAIL_LEN, r: tailR(TAIL_N) }];
for (let i = TAIL_N - 1; i >= 0; i--) nodes.push({ y: 1.95, z: -2.4 - i * TAIL_LEN, r: tailR(i) });
nodes.push({ y: 2.02, z: -0.95, r: 0.56 }, { y: 2.0, z: 0.15, r: 0.74 });
const NECK_R = [0.6, 0.49, 0.42, 0.375, 0.345, 0.335];
NECK.forEach((p, i) => nodes.push({ y: p[1], z: p[2], r: NECK_R[i] }));
nodes.push({ y: HEAD[1], z: HEAD[2], r: 0.35 }, { y: HEAD[1] - 0.02, z: HEAD[2] + 1.45 * HS, r: 0.2 });
/** Her aralığı taşıyan kemik. */
const SPAN = [...Array.from({ length: TAIL_N }, (_, i) => ID["t" + (TAIL_N - 1 - i)]), ID.hips, ID.spine, ID.chest, ...NECK.map((_, i) => ID["n" + i]), ID.head];
export const NODE = { tailTip: 0, tail0: TAIL_N, spine: TAIL_N + 1, chest: TAIL_N + 2, neck0: TAIL_N + 3, head: TAIL_N + 3 + NECK_N, snout: TAIL_N + 4 + NECK_N };

const SUB = 8, CN = (nodes.length - 1) * SUB + 1;
/** Eksen örnekleri: y, z, teğet(y,z), yarıçap, birikmiş pul koordinatı. */
export const curve = { n: CN, y: new Float64Array(CN), z: new Float64Array(CN), ty: new Float64Array(CN), tz: new Float64Array(CN), r: new Float64Array(CN), v: new Float64Array(CN) };
export const SCALES_HALF = 17; // yarım çevredeki pul sayısı
{
  const cr = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < CN; i++) {
    const s = Math.min(nodes.length - 2, Math.floor(i / SUB)), t = i / SUB - s, A = nodes[Math.max(0, s - 1)], b = nodes[s], c = nodes[s + 1], D = nodes[Math.min(nodes.length - 1, s + 2)];
    curve.y[i] = cr(A.y, b.y, c.y, D.y, t); curve.z[i] = cr(A.z, b.z, c.z, D.z, t); curve.r[i] = lerp(b.r, c.r, t);
  }
  for (let i = 0; i < CN; i++) {
    const a = Math.max(0, i - 1), b = Math.min(CN - 1, i + 1), dy = curve.y[b] - curve.y[a], dz = curve.z[b] - curve.z[a], l = Math.hypot(dy, dz);
    curve.ty[i] = dy / l; curve.tz[i] = dz / l;
    if (i) curve.v[i] = curve.v[i - 1] + (Math.hypot(curve.y[i] - curve.y[i - 1], curve.z[i] - curve.z[i - 1]) * SCALES_HALF) / (Math.PI * Math.max(0.1, (curve.r[i] + curve.r[i - 1]) / 2));
  }
}
/** p noktasının eksendeki karşılığı: u düğüm cinsinden konum, ang sırttan karna açı (0..π), v pul koordinatı. */
export const trunk = { u: 0, ang: 0, v: 0, y: 0, z: 0, ty: 0, tz: 0, r: 0 };
export function curveAt(u: number) {
  const f = clamp(u * SUB, 0, CN - 1.0001), i = Math.floor(f), t = f - i, L = (a: Float64Array) => a[i] + (a[i + 1] - a[i]) * t;
  trunk.u = u; trunk.y = L(curve.y); trunk.z = L(curve.z); trunk.ty = L(curve.ty); trunk.tz = L(curve.tz); trunk.r = L(curve.r); trunk.v = L(curve.v);
  return trunk;
}
export function trunkParam(x: number, y: number, z: number) {
  let best = 1e9, bi = 0;
  for (let i = 0; i < CN; i += 6) { const dy = y - curve.y[i], dz = z - curve.z[i], d = dy * dy + dz * dz; if (d < best) { best = d; bi = i; } }
  for (let i = Math.max(0, bi - 6), e = Math.min(CN - 1, bi + 6); i <= e; i++) { const dy = y - curve.y[i], dz = z - curve.z[i], d = dy * dy + dz * dz; if (d < best) { best = d; bi = i; } }
  const j = bi < CN - 1 ? bi + 1 : bi - 1, step = Math.hypot(curve.y[j] - curve.y[bi], curve.z[j] - curve.z[bi]);
  const f = clamp(((y - curve.y[bi]) * curve.ty[bi] + (z - curve.z[bi]) * curve.tz[bi]) / step, -0.5, 0.5);
  curveAt(clamp((bi + f) / SUB, 0, (CN - 1) / SUB));
  const up = (y - trunk.y) * trunk.tz - (z - trunk.z) * trunk.ty;
  trunk.ang = Math.atan2(Math.abs(x), up);
  return trunk;
}
/** Eksen boyunca yumuşak iki kemik ağırlığı. out: [kemikA, kemikB, ağırlıkB]. */
export function trunkWeights(u: number, out: number[]) {
  const c = clamp(u - 0.5, 0, SPAN.length - 1.0001), i = Math.floor(c), f = c - i;
  out[0] = SPAN[i]; out[1] = SPAN[Math.min(i + 1, SPAN.length - 1)]; out[2] = sstep(0.12, 0.88, f);
}

/* ── kütleler ── */
export const prims: Prim[] = [], jawPrims: Prim[] = [];
const GIRTH: Record<string, number> = { fuL: 1.16, flL: 1.3, fpL: 1.24, ftL: 1.24, huL: 1.12, hlL: 1.28, hpL: 1.24, htL: 1.24 };
const add = (b: string, a: V3, c: V3, ra: number, rb: number, k = 0.1, s: V3 = [1, 1, 1], cut = false) => { const g = GIRTH[b] ?? 1; prims.push({ bone: ID[b], a, b: c, ra: ra * g, rb: rb * g, k, s, cut }); };
for (let i = 0; i < TAIL_N; i++) { const z = -2.4 - i * TAIL_LEN; add("t" + i, [0, 1.95, z], [0, 1.95, z - TAIL_LEN], tailR(i), tailR(i + 1), 0.05, [0.95, 1, 1]); }
add("hips", [0, 1.95, -2.4], [0, 2.0, -1.55], 0.46, 0.55, 0.16, [0.92, 1, 1]);
add("hips", [0, 2.04, -1.55], [0, 2.06, -0.8], 0.5, 0.54, 0.2, [0.92, 1, 1]);
add("spine", [0, 2.04, -0.8], [0, 1.92, 0.35], 0.58, 0.84, 0.2, [0.86, 1, 1]);
add("chest", [0, 1.92, 0.35], [0, 2.0, 0.95], 0.84, 0.68, 0.2, [0.84, 1, 1]);
add("chest", [0, 2.04, 0.9], NECK[0], 0.67, 0.58, 0.2, [0.86, 1, 1]);
const joints = [...NECK, HEAD];
for (let i = 0; i < NECK_N; i++) add("n" + i, joints[i], joints[i + 1], NECK_R[i], i < 5 ? NECK_R[i + 1] : 0.31, 0.08, [0.84, 1, 1]);
// boyun kasları: enseden göğse inen iki şerit
for (let i = 0; i < 5; i++) { const a = joints[i], b = joints[i + 1], r = NECK_R[i], r2 = NECK_R[i + 1]; add("n" + i, [r * 0.6, a[1] - r * 0.12, a[2] + r * 0.12], [r2 * 0.62, b[1] + r2 * 0.1, b[2] - r2 * 0.1], r * 0.42, r2 * 0.4, 0.07); }
add("chest", [0, 1.27, 0.85], [0, 1.4, -0.35], 0.17, 0.1, 0.24, [0.8, 1, 1]); // göğüs omurgası
add("chest", [0, 2.68, 0.75], [0, 2.58, -0.4], 0.1, 0.08, 0.2); add("hips", [0, 2.56, -0.5], [0, 2.4, -2.2], 0.08, 0.07, 0.16);
add("chest", [0.2, 1.52, 1.1], [0.5, 1.62, 0.92], 0.33, 0.27, 0.12, [0.95, 1, 0.9]); // göğüs kası
add("chest", [0.4, 2.42, 0.42], [0.56, 1.95, 0.86], 0.25, 0.3, 0.13, [0.66, 1, 1]); // kürek
add("chest", [0.36, 2.5, 0.1], [0.42, 2.58, 0.5], 0.2, 0.24, 0.12, [0.9, 0.9, 1]); // kanat kökü
add("chest", [0.46, 2.3, 0.2], [0.42, 2.0, -0.9], 0.2, 0.1, 0.16, [0.75, 1, 1]); // sırt kanat kası
for (let i = 0; i < 6; i++) { const z = 0.02 - i * 0.215, q = 1 - i * 0.07; add(i < 2 ? "chest" : "spine", [0.5 * q, 2.18, z], [0.45 * q, 1.62 + i * 0.045, z + 0.2], 0.052, 0.04, 0.075); }
add("hips", [0.24, 2.36, -2.05], [0.36, 2.28, -1.5], 0.12, 0.13, 0.14); // leğen
{ // ön bacak
  const { s, e, w } = FRONT;
  add("fuL", s, e, 0.25, 0.165, 0.12, [0.85, 1, 1]); add("fuL", [0.68, 1.88, 0.92], [0.79, 1.42, 0.74], 0.23, 0.13, 0.07, [0.8, 1, 1]);
  add("fuL", [0.68, 1.72, 0.55], [0.8, 1.26, 0.42], 0.19, 0.11, 0.07, [0.8, 1, 1]); add("fuL", [0.8, 1.13, 0.41], [0.8, 1.13, 0.42], 0.085, 0.085, 0.07);
  add("flL", e, w, 0.15, 0.098, 0.05); add("flL", [0.86, 1.04, 0.6], [0.86, 0.7, 0.75], 0.115, 0.07, 0.06); add("flL", [0.76, 1.0, 0.5], [0.79, 0.62, 0.68], 0.1, 0.06, 0.06);
  add("fpL", w, [0.85, 0.17, 0.97], 0.1, 0.115, 0.05, [1.15, 0.95, 1]);
}
{ // arka bacak
  const { s, e, w } = HIND;
  add("huL", s, e, 0.4, 0.21, 0.16, [0.66, 1, 1]); add("huL", [0.66, 1.88, -1.42], [0.89, 1.4, -1.0], 0.26, 0.16, 0.08, [0.75, 1, 1]);
  add("huL", [0.6, 1.82, -2.02], [0.82, 1.24, -1.42], 0.25, 0.13, 0.08, [0.75, 1, 1]); add("huL", [0.89, 1.27, -0.98], [0.89, 1.27, -0.97], 0.13, 0.13, 0.07);
  add("hlL", e, w, 0.17, 0.082, 0.06); add("hlL", [0.89, 1.08, -1.38], [0.86, 0.83, -1.72], 0.135, 0.07, 0.06); add("hlL", [0.92, 1.12, -1.12], [0.88, 0.82, -1.62], 0.09, 0.05, 0.05);
  add("hpL", w, [0.85, 0.2, -1.66], 0.085, 0.105, 0.04, [1.05, 1, 1]); add("hpL", [0.84, 0.66, -2.02], [0.84, 0.6, -1.98], 0.062, 0.06, 0.05);
}
/** Ayak parmakları: kök, boğum, uç; pençeler ucun önüne takılır. */
export const TOES: { bone: string; tip: V3; dir: V3; r: number }[] = [];
const toe = (b: string, root: V3, ang: number, len: number, r: number) => {
  const dx = Math.sin(ang), dz = Math.cos(ang), kn: V3 = [root[0] + dx * len * 0.5, r + 0.085, root[2] + dz * len * 0.5], tp: V3 = [root[0] + dx * len, r + 0.012, root[2] + dz * len];
  const G = 1.24, y0 = r * (G - 1); kn[1] += y0; tp[1] += y0; add(b, root, kn, r * 1.12, r * 0.95, 0.035); add(b, kn, tp, r * 1.08, r * 0.92, 0.02);
  TOES.push({ bone: b, tip: tp, dir: [dx, -0.18, dz], r: r * G });
};
for (const [q, L] of [[-0.5, 0.33], [-0.05, 0.4], [0.42, 0.36]] as const) toe("ftL", [0.86 + q * 0.17, 0.16, 1.0], q, L, 0.066);
toe("fpL", [0.76, 0.14, 0.9], -1.9, 0.2, 0.05);
for (const [q, L] of [[-0.45, 0.4], [0, 0.48], [0.45, 0.42]] as const) toe("htL", [0.86 + q * 0.18, 0.16, -1.6], q, L, 0.076);
toe("hpL", [0.82, 0.17, -1.74], 3.4, 0.22, 0.05);

/* ── baş ── */
const hd = (a: V3, b: V3, ra: number, rb: number, k: number, s: V3 = [1, 1, 1], cut = false) => add("head", H(...a), H(...b), ra * HS, rb * HS, k * HS, s, cut);
hd([0, 0.06, -0.02], [0, 0.09, 0.34], 0.25, 0.225, 0.1, [1, 0.85, 1]);
hd([0, 0.03, 0.42], [0, -0.03, 1.2], 0.19, 0.105, 0.12, [0.95, 0.8, 1]);
hd([0, 0.165, 0.45], [0, 0.085, 1.1], 0.055, 0.045, 0.06); hd([0, 0.085, 1.1], [0, 0.075, 1.2], 0.05, 0.045, 0.05);
hd([0.06, 0.03, 1.14], [0.05, 0.015, 1.235], 0.068, 0.052, 0.04); hd([0.085, 0.085, 1.09], [0.07, 0.072, 1.2], 0.036, 0.024, 0.045); // burun kanatları
hd([0.125, 0.23, 0.16], [0.188, 0.198, 0.46], 0.066, 0.05, 0.04); hd([0.188, 0.198, 0.46], [0.15, 0.125, 0.7], 0.05, 0.026, 0.035); // kaş kemeri
hd([0.19, 0.0, 0.0], [0.205, -0.06, 0.28], 0.14, 0.1, 0.085); // çene kası
hd([0.205, 0.0, 0.42], [0.15, -0.015, 0.78], 0.046, 0.024, 0.05); // elmacık
hd([0.165, -0.095, 0.32], [0.085, -0.09, 1.2], 0.048, 0.044, 0.04); // üst dudak
hd([0, -0.17, -0.35], [0, -0.2, 0.18], 0.17, 0.13, 0.1, [0.95, 1, 1]); // boğaz
hd([EYE[0] + 0.035, EYE[1] - 0.004, EYE[2]], [EYE[0] + 0.03, EYE[1] - 0.012, EYE[2] + 0.05], 0.062, 0.042, 0.03, [1, 1, 1], true); // göz çukuru
hd([0.088, 0.05, 1.27], [0.125, 0.062, 1.19], 0.022, 0.018, 0.014, [1, 1, 1], true); // burun deliği
hd([0.17, 0.105, 0.72], [0.1, 0.06, 1.05], 0.03, 0.02, 0.05, [1, 1, 1], true); // burun yanı oluğu
hd([0, -0.41, 0.42], [0, -0.40, 1.6], 0.29, 0.29, 0.02, [1.6, 1, 1], true); // ağız boşluğu
const jw = (a: V3, b: V3, ra: number, rb: number, k: number, s: V3 = [1, 1, 1], cut = false) => { jawPrims.push({ bone: ID.jaw, a: H(...a), b: H(...b), ra: ra * HS, rb: rb * HS, k: k * HS, s, cut }); };
jw([0.17, -0.12, 0.08], [0.15, -0.185, 0.4], 0.085, 0.066, 0.05); jw([0.15, -0.185, 0.4], [0.066, -0.17, 1.12], 0.064, 0.044, 0.05);
jw([0, -0.2, 0.2], [0, -0.19, 1.08], 0.1, 0.052, 0.08, [1.35, 0.6, 1]); jw([0, -0.175, 1.1], [0.02, -0.175, 1.14], 0.062, 0.055, 0.04);
jw([0, 0.17, 0.36], [0, 0.17, 1.6], 0.29, 0.29, 0.02, [1.6, 1, 1], true);

/** Uzuv eksenleri (pul yönü için). */
export const LIMBS = [
  { pts: [FRONT.s, FRONT.e, FRONT.w, [0.87, 0.1, 1.4] as V3], r: 0.17, bones: ["fuL", "flL", "fpL", "ftL"].map((n) => ID[n]) },
  { pts: [HIND.s, HIND.e, HIND.w, HIND.t, [0.86, 0.1, -1.1] as V3], r: 0.2, bones: ["huL", "hlL", "hpL", "htL"].map((n) => ID[n]) },
];
export const LIMB_OF = new Int8Array(BONES.length).fill(-1); LIMBS.forEach((l, i) => l.bones.forEach((b) => (LIMB_OF[b] = i)));
