// Kedi, köpek ve güvercinlerin bedenleri. Dış model dosyası yok: gövde işaretli uzaklık alanından (SDF) tek
// parça yüzey olarak çıkarılır, kemiklere bağlanır. Kürk, desen, göz ve burun tek gölgelendiricide çizilir;
// böylece bir hayvan 3-4 çizim çağrısıdır. Bacaklar iki kemikli IK ile yere basar, adım gidilen yola bağlıdır.
import * as THREE from "three";
import { clamp, lerp, damp, TAU, lin, rng, mkCanvas, mkTex } from "./core.js";

/* ── yüzey çıkarma ── */
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function primDist(p, x, y, z) { // iki ucu farklı yarıçaplı kapsül; sx/sy ile basıklaştırılabilir
  const ax = p.a[0], ay = p.a[1], az = p.a[2], dx = p.b[0] - ax, dy = p.b[1] - ay, dz = p.b[2] - az, l = dx * dx + dy * dy + dz * dz;
  let t = l > 0 ? ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  const ex = (x - ax - dx * t) / p.sx, ey = (y - ay - dy * t) / p.sy, ez = z - az - dz * t;
  return (Math.sqrt(ex * ex + ey * ey + ez * ez) - (p.ra + (p.rb - p.ra) * t)) * p.sc;
}
const field = (list, x, y, z) => { let d = 1e3, cut = -1e3; for (const p of list) { const q = primDist(p, x, y, z); if (p.sub) cut = Math.max(cut, -q); else d = smin(d, q, p.k); } return cut > -1e2 ? -smin(-d, -cut, 0.012 * (list.big || 1)) : d; };
/** Adımları bölgeye göre değişen eksen: yüz sık, gövde seyrek örneklenir. */
function axis(min, max, step) { const a = [min]; while (a[a.length - 1] < max) a.push(a[a.length - 1] + step(a[a.length - 1])); return a; }
function surfaceNets(prims, X, Y, Z) {
  const nx = X.length, ny = Y.length, nz = Z.length, at = (i, j, k) => i + nx * (j + ny * k), val = new Float32Array(nx * ny * nz), B = 4, kMax = 0.06 * (prims.big || 1);
  for (let K = 0; K < nz; K += B) for (let J = 0; J < ny; J += B) for (let I = 0; I < nx; I += B) { // yüzeyden uzak bloklar tek örnek, yakınlar yalnızca komşu parçalarla
    const I1 = Math.min(I + B, nx) - 1, J1 = Math.min(J + B, ny) - 1, K1 = Math.min(K + B, nz) - 1, x = (X[I] + X[I1]) / 2, y = (Y[J] + Y[J1]) / 2, z = (Z[K] + Z[K1]) / 2;
    const rho = Math.hypot(X[I1] - X[I], Y[J1] - Y[J], Z[K1] - Z[K]) / 2, ds = prims.map((p) => primDist(p, x, y, z)); let m = 1e3; ds.forEach((d, i) => { if (!prims[i].sub) m = Math.min(m, d); });
    const skip = m > rho + kMax, near = skip ? null : prims.filter((p, i) => ds[i] < Math.max(m, 0) + rho * 2 + kMax); if (near) near.big = prims.big;
    for (let k = K; k <= K1; k++) for (let j = J; j <= J1; j++) for (let i = I; i <= I1; i++) val[at(i, j, k)] = skip ? m : field(near, X[i], Y[j], Z[k]);
  }
  const vid = new Int32Array(val.length).fill(-1), pos = [], idx = [], E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]], c = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0; for (let q = 0; q < 8; q++) { c[q] = val[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (c[q] < 0) mask |= 1 << q; }
    if (!mask || mask === 255) continue; let sx = 0, sy = 0, sz = 0, m = 0;
    for (const [a, b] of E) if (c[a] < 0 !== c[b] < 0) { const t = c[a] / (c[a] - c[b]); sx += lerp(a & 1, b & 1, t); sy += lerp((a >> 1) & 1, (b >> 1) & 1, t); sz += lerp(a >> 2, b >> 2, t); m++; }
    vid[at(i, j, k)] = pos.length / 3; pos.push(lerp(X[i], X[i + 1], sx / m), lerp(Y[j], Y[j + 1], sy / m), lerp(Z[k], Z[k + 1], sz / m));
  }
  const quad = (a, b, d, e, flip) => { if (flip) idx.push(a, d, b, b, d, e); else idx.push(a, b, d, b, e, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v = val[at(i, j, k)] < 0;
    if (v !== val[at(i + 1, j, k)] < 0) quad(vid[at(i, j - 1, k - 1)], vid[at(i, j, k - 1)], vid[at(i, j - 1, k)], vid[at(i, j, k)], !v);
    if (v !== val[at(i, j + 1, k)] < 0) quad(vid[at(i - 1, j, k - 1)], vid[at(i - 1, j, k)], vid[at(i, j, k - 1)], vid[at(i, j, k)], !v);
    if (v !== val[at(i, j, k + 1)] < 0) quad(vid[at(i - 1, j - 1, k)], vid[at(i, j - 1, k)], vid[at(i - 1, j, k)], vid[at(i, j, k)], !v);
  }
  return { pos, idx };
}
const prim = (bone, a, b, ra, rb = ra, sx = 1, sy = 1, k = 0.02, sub = false) => ({ bone, a, b, ra, rb, sx, sy, k, sub, sc: Math.min(1, sx, sy) });

/* ── tür tanımları: bağlanma pozundaki eklemler [y, z] (y yukarı, z ileri) ── */
const CAT = {
  J: { hips: [0.225, -0.13], spine: [0.238, -0.02], chest: [0.232, 0.09], neck: [0.25, 0.155], head: [0.305, 0.215], jaw: [0.291, 0.235], tail: [0.24, -0.185],
    fu: [0.185, 0.115], fl: [0.12, 0.085], fp: [0.035, 0.112], ft: [0.012, 0.135], hu: [0.2, -0.125], hl: [0.13, -0.08], hp: [0.07, -0.175], ht: [0.012, -0.148] },
  min: [-0.095, -0.01, -0.53], max: [0.095, 0.4, 0.3], sx: 0.0105, sy: (y) => (y > 0.25 ? 0.0088 : 0.0128), sz: (z) => (z < -0.21 ? 0.017 : z > 0.18 ? 0.0078 : 0.0135),
  fx: 0.034, hx: 0.038, tailSeg: 0.05, tailR: [0.0175, 0.0125], fur: 0.0085, big: 1,
  body: [
    ["hips", [0, 0.214, -0.138], [0, 0.222, -0.06], 0.056, 0.055, 0.9, 1, 0.05], ["spine", [0, 0.222, -0.05], [0, 0.216, 0.05], 0.055, 0.061, 0.94, 1.02, 0.05],
    ["chest", [0, 0.213, 0.05], [0, 0.216, 0.112], 0.063, 0.057, 0.84, 1.08, 0.05], ["neck", [0, 0.238, 0.125], [0, 0.284, 0.186], 0.046, 0.036, 0.95, 1, 0.05],
    ["chest", [0.03, 0.222, 0.1], [0.032, 0.19, 0.11], 0.03, 0.028, 1, 1, 0.03], ["chest", [-0.03, 0.222, 0.1], [-0.032, 0.19, 0.11], 0.03, 0.028, 1, 1, 0.03],
  ],
  head: [
    ["head", [0, 0.316, 0.203], [0, 0.315, 0.224], 0.043, 0.0425, 1.13, 0.97, 0.03], ["head", [0.026, 0.299, 0.216], [0.023, 0.297, 0.232], 0.0225, 0.018, 1, 1, 0.02], ["head", [-0.026, 0.299, 0.216], [-0.023, 0.297, 0.232], 0.0225, 0.018, 1, 1, 0.02],
    ["head", [0, 0.312, 0.245], [0, 0.302, 0.266], 0.0165, 0.0105, 1, 1, 0.014], ["head", [0.0092, 0.2935, 0.262], [0.0092, 0.2932, 0.266], 0.0122, 0.0118, 1, 0.92, 0.006], ["head", [-0.0092, 0.2935, 0.262], [-0.0092, 0.2932, 0.266], 0.0122, 0.0118, 1, 0.92, 0.006],
    ["jaw", [0, 0.286, 0.238], [0, 0.2805, 0.261], 0.0125, 0.0088, 1.15, 0.9, 0.007],
  ],
  legF: [0.029, 0.0185, 0.0138, 0.0165], legH: [0.047, 0.026, 0.013, 0.0165],
  eye: { x: 0.0212, y: 0.3165, z: 0, r: 0.0112, yaw: 0.42 }, nose: [0.3015, 0, 0.0046], legY: 0.17,
};
const DOG = {
  J: { hips: [0.5, -0.27], spine: [0.515, -0.04], chest: [0.5, 0.19], neck: [0.555, 0.3], head: [0.69, 0.4], jaw: [0.645, 0.43], tail: [0.53, -0.36],
    fu: [0.42, 0.25], fl: [0.28, 0.18], fp: [0.08, 0.225], ft: [0.028, 0.265], hu: [0.44, -0.27], hl: [0.3, -0.18], hp: [0.16, -0.36], ht: [0.028, -0.31] },
  min: [-0.19, -0.02, -0.88], max: [0.19, 0.82, 0.64], sx: 0.0235, sy: (y) => (y > 0.59 ? 0.0165 : 0.029), sz: (z) => (z < -0.42 ? 0.036 : z > 0.34 ? 0.0165 : 0.029),
  fx: 0.08, hx: 0.082, tailSeg: 0.075, tailR: [0.036, 0.021], fur: 0.017, big: 2.1,
  body: [
    ["hips", [0, 0.488, -0.275], [0, 0.505, -0.13], 0.112, 0.102, 0.88, 1, 0.09], ["spine", [0, 0.508, -0.12], [0, 0.482, 0.07], 0.1, 0.13, 0.9, 1, 0.09],
    ["chest", [0, 0.468, 0.08], [0, 0.468, 0.215], 0.145, 0.128, 0.84, 1.1, 0.09], ["neck", [0, 0.53, 0.245], [0, 0.655, 0.352], 0.108, 0.08, 0.92, 1, 0.09],
    ["chest", [0.068, 0.5, 0.2], [0.075, 0.42, 0.24], 0.066, 0.06, 1, 1, 0.06], ["chest", [-0.068, 0.5, 0.2], [-0.075, 0.42, 0.24], 0.066, 0.06, 1, 1, 0.06],
  ],
  head: [
    ["head", [0, 0.7, 0.38], [0, 0.694, 0.412], 0.081, 0.077, 1.06, 0.95, 0.05], ["head", [0.045, 0.672, 0.39], [0.04, 0.662, 0.43], 0.045, 0.034, 1, 1, 0.03], ["head", [-0.045, 0.672, 0.39], [-0.04, 0.662, 0.43], 0.045, 0.034, 1, 1, 0.03],
    ["head", [0, 0.684, 0.45], [0, 0.668, 0.552], 0.044, 0.034, 1.04, 0.95, 0.035], ["head", [0.017, 0.65, 0.48], [0.015, 0.646, 0.54], 0.031, 0.026, 1, 1, 0.016], ["head", [-0.017, 0.65, 0.48], [-0.015, 0.646, 0.54], 0.031, 0.026, 1, 1, 0.016],
    ["head", [0.032, 0.728, 0.428], [0.03, 0.727, 0.436], 0.022, 0.018, 1, 0.8, 0.03], ["head", [-0.032, 0.728, 0.428], [-0.03, 0.727, 0.436], 0.022, 0.018, 1, 0.8, 0.03],
    ["jaw", [0, 0.634, 0.44], [0, 0.624, 0.532], 0.032, 0.021, 1.1, 0.85, 0.012],
  ],
  legF: [0.064, 0.044, 0.034, 0.044], legH: [0.092, 0.053, 0.031, 0.042],
  eye: { x: 0.036, y: 0.7085, z: 0, r: 0.0125, yaw: 0.3 }, nose: [0.677, 0, 0.0165], dog: true, legY: 0.36,
};
const TAIL_N = 6, PART = { fur: 0, eye: 1, nose: 2, inner: 3, lid: 4, tag: 5, tongue: 6 };

function buildSpecies(S) {
  const bones = [], id = {}, J = S.J, E = S.eye, prims = [], k = S.big;
  const bone = (name, parent, x, y, z) => { id[name] = bones.length; bones.push({ name, parent: parent ? id[parent] : -1, p: [x, y, z] }); };
  bone("hips", null, 0, ...J.hips); bone("spine", "hips", 0, ...J.spine); bone("chest", "spine", 0, ...J.chest); bone("neck", "chest", 0, ...J.neck); bone("head", "neck", 0, ...J.head); bone("jaw", "head", 0, ...J.jaw);
  for (let i = 0; i < TAIL_N; i++) bone("t" + i, i ? "t" + (i - 1) : "hips", 0, J.tail[0], J.tail[1] - i * S.tailSeg);
  for (const [s, sg] of [["L", 1], ["R", -1]]) {
    const X = S.fx * sg, H = S.hx * sg;
    bone("fu" + s, "chest", X, ...J.fu); bone("fl" + s, "fu" + s, X, ...J.fl); bone("fp" + s, "fl" + s, X, ...J.fp); bone("hu" + s, "hips", H, ...J.hu); bone("hl" + s, "hu" + s, H, ...J.hl); bone("hp" + s, "hl" + s, H, ...J.hp);
  }
  const add = (b, ...r) => prims.push(prim(id[b], ...r)); prims.big = k;
  for (const q of S.body) add(...q); for (const q of S.head) add(...q);
  for (const s of [1, -1]) add("head", [s * E.x * 1.04, E.y + 0.001 * k, 1], [s * E.x * 1.04, E.y + 0.001 * k, 1.001], E.r * 0.8, E.r * 0.8, 1.1, 0.85, 0.01, true); // göz çukuru: yeri aşağıda bulunur
  for (let i = 0; i < TAIL_N; i++) { const z = J.tail[1] - i * S.tailSeg, r = (q) => lerp(S.tailR[0], S.tailR[1], q / TAIL_N); add("t" + i, [0, J.tail[0], z], [0, J.tail[0], z - S.tailSeg], r(i), r(i + 1), 1, 1, S.fur * 1.6); }
  const kk = S.fur * 1.9;
  for (const [s, sg] of [["L", 1], ["R", -1]]) {
    const X = S.fx * sg, H = S.hx * sg, F = S.legF, R = S.legH;
    add("fu" + s, [X * 0.92, ...J.fu], [X, ...J.fl], F[0], F[1], 0.8, 1, kk * 1.4); add("fl" + s, [X, ...J.fl], [X, ...J.fp], F[1], F[2], 0.9, 1, kk * 0.5); add("fp" + s, [X, ...J.fp], [X, J.ft[0] + F[3] * 0.12, J.ft[1]], F[2], F[3], 1.12, 0.86, kk * 0.4);
    add("hu" + s, [H * 0.85, ...J.hu], [H, ...J.hl], R[0], R[1], 0.72, 1, kk * 1.6); add("hl" + s, [H, ...J.hl], [H, ...J.hp], R[1], R[2], 0.85, 1, kk * 0.6); add("hp" + s, [H, ...J.hp], [H, J.ht[0] + R[3] * 0.12, J.ht[1]], R[2], R[3], 1.12, 0.86, kk * 0.4);
  }
  const f = (x, y, z) => field(prims, x, y, z), surfZ = (x, y) => { let z = S.max[2], d; for (let n = 0; n < 60 && (d = f(x, y, z)) > 1e-4; n++) z -= Math.max(d, 1e-4); return z; };
  E.z = surfZ(E.x, E.y) - E.r * 0.84; for (const p of prims) if (p.sub) { p.a[2] = E.z + E.r * 0.84; p.b[2] = p.a[2] + 0.001; } S.nose[1] = surfZ(0, S.nose[0]);
  const { pos, idx } = surfaceNets(prims, axis(S.min[0], S.max[0], () => S.sx), axis(S.min[1], S.max[1], S.sy), axis(S.min[2], S.max[2], S.sz));
  const n = pos.length / 3, nor = [], uv = [], si = [], sw = [], fl = [], part = [], e = S.sx * 0.5, reach = S.sx * 1.35, acc = new Float32Array(bones.length + 8), solid = prims.filter((p) => !p.sub);
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), gl = Math.hypot(gx, gy, gz) || 1;
    nor.push(gx / gl, gy / gl, gz / gl);
    const ao = clamp(f(x + gx / gl * 0.03 * k, y + gy / gl * 0.03 * k, z + gz / gl * 0.03 * k) / (0.03 * k), 0, 1); uv.push(0.35 + 0.65 * ao, 0); // u: köşe gölgesi
    const ed = Math.hypot(Math.abs(x) - E.x, y - E.y, z - E.z), nd = Math.hypot(x, y - S.nose[0], z - S.nose[1]);
    fl.push(Math.min(sstep(E.r * 1.1, E.r * 3.4, ed), 0.1 + sstep(0.01 * k, 0.07 * k, nd), 0.35 + sstep(0.02 * k, 0.12 * k, y))); part.push(0);
    acc.fill(0); let dm = 1e3; const ds = solid.map((p) => { const d = primDist(p, x, y, z); dm = Math.min(dm, d); return d; }); solid.forEach((p, q) => { acc[p.bone] = Math.max(acc[p.bone], Math.exp(-(ds[q] - dm) / reach)); });
    const w = [[0, 0], [0, 0], [0, 0], [0, 0]]; acc.forEach((v, b) => { for (let q = 0; q < 4; q++) if (v > w[q][1]) { w.splice(q, 0, [b, v]); w.length = 4; break; } }); const sum = w.reduce((a, q) => a + q[1], 0); for (const q of w) { si.push(q[0]); sw.push(q[1] / sum); }
  }
  /* aynı geometriye eklenen parçalar: gözler, kapaklar, burun, kulaklar, dil */
  const append = (g, b, partId, m, uvFn, fur = 0) => {
    if (m) g.applyMatrix4(m); const P = g.attributes.position, N = g.attributes.normal, base = pos.length / 3;
    for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); const u = uvFn ? uvFn(i) : [1, 0]; uv.push(u[0], u[1]); si.push(b, 0, 0, 0); sw.push(1, 0, 0, 0); fl.push(fur); part.push(partId); }
    if (g.index) for (const q of g.index.array) idx.push(base + q); else for (let i = 0; i < P.count; i++) idx.push(base + i);
  };
  const M = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")).setPosition(x, y, z);
  for (const [s, sg] of [["L", 1], ["R", -1]]) {
    bone("eye" + s, "head", sg * E.x, E.y, E.z); bone("lid" + s, "head", sg * E.x, E.y, E.z); bone("ear" + s, "head", ...(S.dog ? [sg * 0.058, 0.752, 0.374] : [sg * 0.029, 0.342, 0.206]));
    const eg = new THREE.SphereGeometry(E.r, 14, 6, 0, TAU, 0, Math.PI * 0.42); eg.rotateX(Math.PI / 2); const xy = []; for (let i = 0; i < eg.attributes.position.count; i++) xy.push([eg.attributes.position.getX(i) / E.r, eg.attributes.position.getY(i) / E.r]);
    append(eg, id["eye" + s], PART.eye, M(sg * E.x, E.y, E.z, -0.04, sg * E.yaw), (i) => xy[i]);
    append(new THREE.SphereGeometry(E.r * 1.09, 10, 4, 0, TAU, 0, Math.PI / 2), id["lid" + s], PART.lid, M(sg * E.x, E.y, E.z, 0, sg * E.yaw), null);
    const N = S.dog ? 5 : 6, R = S.dog ? 7 : 6; // kulak: dışı kürklü, içi pembe iki yüzey
    for (const inner of [0, 1]) {
      const P = [], I = [];
      for (let j = 0; j <= R; j++) for (let i = 0; i <= N; i++) {
        const v = j / R, u = i / N * 2 - 1;
        if (S.dog) { // sarkık kulak: önce dışa, sonra aşağı katlanır
          const a = Math.min(1, v * 2.6), dn = Math.max(0, v - 0.2) / 0.8, w = 0.055 * (v < 0.4 ? 0.62 + 0.38 * Math.sin(v / 0.4 * Math.PI / 2) : Math.sqrt(Math.max(0, 1 - Math.pow((v - 0.4) / 0.6, 2.2)))) + 0.001, o = inner ? -0.004 : 0;
          P.push(sg * (0.044 + a * 0.046 + dn * 0.012 - u * u * 0.007 + o), 0.748 + Math.sin(a * 1.9) * 0.012 - dn * 0.128 - u * 0.006, 0.374 + u * w + dn * 0.034);
        } else { // dik kulak: önü oyuk üçgen
          const w = (inner ? 0.0205 : 0.0245) * Math.pow(1 - v, 0.6) + 0.0009, o = inner ? 0.0012 : 0; P.push(u * w, v * (inner ? 0.041 : 0.047), -0.014 * (1 - u * u) * (1 - v * 0.55) + o + v * 0.004);
        }
      }
      const flip = (inner ? 1 : 0) ^ (S.dog && sg > 0 ? 1 : 0) ^ (S.dog ? 1 : 0); for (let j = 0; j < R; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; if (flip) I.push(a, a + 1, b, a + 1, b + 1, b); else I.push(a, b, a + 1, a + 1, b, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
      append(g, id["ear" + s], inner ? PART.inner : PART.fur, S.dog ? null : M(sg * 0.029, 0.342, 0.206, -0.1, sg * 0.42, -sg * 0.3), (i) => [inner ? 0.3 + 0.7 * Math.min(1, Math.floor(i / (N + 1)) / R * 1.4) * (1 - 0.35 * (1 - Math.abs((i % (N + 1)) / N * 2 - 1))) : 1, 0], inner ? 0.2 : 0.4);
    }
    if (sg > 0 && S.dog) { const t = new THREE.CylinderGeometry(0.0125, 0.0125, 0.006, 10); t.rotateZ(Math.PI / 2); append(t, id.earL, PART.tag, M(0.1, 0.705, 0.392)); } // belediye küpesi
  }
  const ng = new THREE.SphereGeometry(S.nose[2], 10, 6); ng.scale(1.35, 0.86, 0.75); append(ng, id.head, PART.nose, M(0, S.nose[0], S.nose[1] - S.nose[2] * 0.12));
  const tg = new THREE.SphereGeometry(0.008 * k, 8, 4); tg.scale(1, 0.3, 2.1); append(tg, id.jaw, PART.tongue, S.dog ? M(0, 0.642, 0.515) : M(0, 0.2875, 0.252));
  const g = new THREE.BufferGeometry(), R = S.dog ? 1.3 : 0.65, F = (a, q) => new THREE.Float32BufferAttribute(a, q);
  g.setAttribute("position", F(pos, 3)); g.setAttribute("normal", F(nor, 3)); g.setAttribute("uv", F(uv, 2)); g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute("skinWeight", F(sw, 4)); g.setAttribute("furLen", F(fl, 1)); g.setAttribute("part", F(part, 1)); g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, R * 0.4, 0), R);
  return { S, bones, id, geo: g };
}

/* ── kürk, desen ve yüz: tek gölgelendirici ── */
const COAT = { tekir: 0, sarman: 1, pamuk: 2, comar: 3 };
const GLSL = /* glsl */`
uniform int uCoat; uniform vec3 uEye; uniform float uBig, uPupil, uLegY; uniform vec3 uIrisA, uIrisB; uniform vec2 uNose;
varying vec3 vBind; varying float vFl; varying float vPart; varying vec2 vUvA;
float h13(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
uniform highp sampler3D uNoise;
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); return textureLod(uNoise, (i+f*f*(3.-2.*f)+.5)/32., 0.).r; }
#define ss smoothstep
float strands(vec3 p){ // kıl yönü: gövdede geriye, bacakta aşağı
  float leg = 1.-ss(uLegY*.75, uLegY*1.1, p.y), s = 1./uBig; vec3 a = p*s;
  float g = n3(a*vec3(520.,520.,70.)+7.)*.6+n3(a*vec3(240.,240.,34.))*.4, l = n3(a*vec3(520.,70.,520.))*.6+n3(a*vec3(240.,34.,240.)+3.)*.4;
  return mix(g, l, leg); }
vec3 coat(vec3 p){
  float ax = abs(p.x), y = p.y, z = p.z; vec3 c;
  if (uCoat == 0) { // tekir: gri-kahve zemin, koyu uskumru çizgiler, beyaz çene ve patiler
    float body = ss(-.2,-.17,z)*(1.-ss(.15,.19,z));
    float w = sin(z*98.+sin(y*38.)*1.3+ax*22.+n3(p*40.)*2.4), st = ss(.05,.75,w)*ss(.11,.2,y)*body;
    st = max(st, ss(.1,.6,sin(z*78.))*(1.-ss(-.21,-.18,z))); st = max(st, (1.-ss(-.49,-.47,z)));
    st = max(st, ss(.2,.7,sin(y*150.+z*40.))*(1.-ss(.12,.17,y))*ss(.045,.07,y)*.8);
    float head = ss(.165,.19,z);
    st = max(st, head*ss(.322,.33,y)*ss(.15,.7,sin(ax*470.+1.35+z*20.))); // alındaki M
    st = max(st, head*ss(.026,.034,ax)*ss(.2,.8,sin(y*330.+z*90.))*ss(.292,.3,y)*(1.-ss(.322,.328,y)));
    st = max(st, (1.-ss(.012,.026,ax))*ss(.25,.27,y)*body*.85);
    c = mix(vec3(.31,.245,.175), vec3(.045,.036,.03), st*.88); c = mix(c, vec3(.4,.27,.16), head*(1.-ss(.0,.014,ax))*ss(.25,.26,z)*.5);
    c = mix(c, vec3(.8,.76,.7), max(max(1.-ss(.034,.052,y), (1.-ss(.286,.3,y))*ss(.215,.24,z)), (1.-ss(.2,.235,y+n3(p*50.)*.02))*ss(.115,.15,z)*(1.-ss(.02,.032,ax))*.9));
  } else if (uCoat == 1) { // sarman
    float w = sin(z*84.+sin(y*35.)*1.5+ax*14.+n3(p*36.)*2.6), st = ss(-.1,.8,w)*ss(.09,.16,y); st = max(st, ss(.162,.19,z)*ss(.322,.33,y)*ss(.1,.7,sin(ax*450.+1.3+z*20.)));
    c = mix(vec3(.76,.36,.115), vec3(.46,.15,.03), st*.85);
    c = mix(c, vec3(.88,.76,.6), max(max(1.-ss(.024,.045,y), (1.-ss(.284,.3,y))*ss(.212,.24,z)), (1.-ss(.15,.19,y))*ss(-.1,.1,z)*.7));
  } else if (uCoat == 2) { // pamuk: siyah pelerin, beyaz yüz alevi, göğüs ve çoraplar
    float n = (n3(p*24.)-.5)*.05+(n3(p*70.)-.5)*.014, bl = ss(.196,.206,y+n+(z>.16?.0:0.)); bl *= 1.-(1.-ss(.0,.012,ax-max(.0,.302-y)*.55-.0035))*ss(.2,.215,z); bl = max(bl, 1.-ss(-.24,-.22,z)); bl *= ss(-.47,-.45,z);
    c = mix(vec3(.84,.82,.78), vec3(.02,.019,.021), bl);
  } else { // çomar: Kangal kırması; buğday sırt, koyu maske, açık göğüs ve çoraplar
    float n = n3(p*13.)-.5; c = mix(vec3(.47,.3,.155), vec3(.23,.14,.07), ss(.5,.6,y+n*.08)*(1.-ss(.1,.3,z))*.75);
    c = mix(c, vec3(.2,.13,.075), ss(.62,.8,n3(p*vec3(30.,30.,9.)))*.35); c = mix(c, vec3(.7,.6,.46), max(max(1.-ss(.05,.17,y+n*.04), (1.-ss(.4,.5,y+n*.08))*ss(.16,.27,z)*(1.-ss(.05,.09,ax))*.8), (1.-ss(.33,.42,y))*(1.-ss(.1,.2,z))*.22));
    float mask = ss(.445,.5,z+(.7-y)*.12+n*.03)*ss(.56,.6,y); mask = max(mask, (1.-ss(.0,.022,length(vec2(ax-uEye.x,y-uEye.y))-.016))*ss(.4,.42,z)*.85); c = mix(c, vec3(.032,.026,.023), mask*.93);
    c = mix(c, vec3(.05,.035,.026), ss(.07,.082,ax)*ss(.61,.63,y)*.94); // kulaklar
    c = mix(c, vec3(.12,.08,.05), 1.-ss(-.8,-.66,z)); }
  return c; }
`;
/** Kürkün gürültüsü hazır dokudan okunur: hesaplanınca gölgelendirici saniyelerce derleniyordu. */
let noiseTex = null;
function noise3D() {
  if (noiseTex) return noiseTex;
  const n = 32, d = new Uint8Array(n ** 3); let s = 9127; for (let i = 0; i < d.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = s >>> 24; }
  noiseTex = new THREE.Data3DTexture(d, n, n, n); Object.assign(noiseTex, { format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, unpackAlignment: 1, needsUpdate: true });
  return noiseTex;
}
function furMaterial(sp, coatName, eye, shell = 0, fur = 1) {
  const S = sp.S, iris = { cat: ["#d3dc62", "#4d7a26"], amber: ["#ffc95a", "#96520c"], dog: ["#8a5220", "#2a1406"] }[eye];
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, envMapIntensity: 0.32 }), h = shell / Math.max(1, fur);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uNoise: { value: noise3D() }, uCoat: { value: COAT[coatName] }, uEye: { value: new THREE.Vector3(S.eye.x, S.eye.y, S.eye.z) }, uBig: { value: S.big }, uLegY: { value: S.legY }, uPupil: { value: S.dog ? 0.42 : 0.3 }, uIrisA: { value: lin(iris[0]) }, uIrisB: { value: lin(iris[1]) }, uNose: { value: new THREE.Vector2(S.nose[0], S.nose[1]) }, uH: { value: h }, uLen: { value: S.fur } });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float furLen, part; uniform float uH, uLen; varying vec3 vBind; varying float vFl; varying float vPart; varying vec2 vUvA;")
      .replace("#include <begin_vertex>", "vBind = position; vFl = furLen; vPart = part; vUvA = uv; vec3 transformed = position + (normal*uH + vec3(0.,-.35,-.5)*uH*uH)*uLen*furLen;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uH;" + GLSL)
      .replace("#include <color_fragment>", /* glsl */`
        float fuzz = strands(vBind), px = fwidth(vBind.x+vBind.y+vBind.z)*260./uBig, crisp = 1.-ss(.35,1.4,px), gloss = 0.; bool furry = vPart < .5;
        float ndv = abs(dot(normalize(vNormal), normalize(vViewPosition)));
        ${shell ? `if (!furry || vFl < .12) discard; { vec3 q = vBind/(.0021*uBig), ic = floor(q); float r = h13(ic); if (r < uH*.8 || length(fract(q)-.5) > .82*(1.-uH*.6)) discard; }`
    : `if (furry && ndv < (fuzz-.45)*.5*vFl*crisp) discard;`}
        if (furry || (vPart > 3.5 && vPart < 4.5)) {
          vec3 p = vBind; p.z += (fuzz-.5)*.013*uBig; p.y += (fuzz-.5)*.006*uBig;
          diffuseColor.rgb = coat(p)*(1.+(fuzz-.5)*mix(.25,.95,crisp))${shell ? "*(.7+.5*uH)" : ""}*mix(1.,vUvA.x,.75);
          vec2 e = vec2(abs(vBind.x)-uEye.x, vBind.y-uEye.y); float ed = length(e)/uEye.z; float er = length(vec3(e, vBind.z-uEye.z))/(uBig>1.5?.0125:.0112);
          if (furry) diffuseColor.rgb *= mix(.08, 1., ss(1.05,1.42,er)); else diffuseColor.rgb *= .42;
          { float fx = uBig > 1.5 ? .08 : .036, pr = uBig > 1.5 ? .044 : .0165, tx = (abs(vBind.x)-fx)/pr, tz = vBind.z > 0. ? vBind.z-(uBig > 1.5 ? .265 : .135) : vBind.z+(uBig > 1.5 ? .31 : .148); // parmak araları
            float tl = min(abs(tx), abs(abs(tx)-.52)); diffuseColor.rgb *= 1.-.62*(1.-ss(.03,.13,tl))*(1.-ss(pr*.9,pr*1.5,vBind.y))*ss(pr*.25,pr*.6,tz); }
          // ağız ve bıyık yastığı çizgisi
          float mz = ss(uNose.y-.028*uBig, uNose.y-.012*uBig, vBind.z), dy = uNose.x-vBind.y; float ln = (1.-ss(.0004,.0016,abs(vBind.x)/uBig))*ss(.002,.004,dy/uBig)*(1.-ss(.0085,.0105,dy/uBig));
          float cv = abs(dy/uBig-.0105-.05*abs(vBind.x)/uBig-.0025*sin(min(abs(vBind.x)/uBig/.012,1.)*3.14)); ln = max(ln, (1.-ss(.0004,.0015,cv))*(1.-ss(.012,.016,abs(vBind.x)/uBig))); diffuseColor.rgb *= 1.-ln*mz*.8;
        } else if (vPart < 1.5) { // göz: iris lifleri, koyu halka, göz bebeği, sabit parıltı
          vec2 u = vUvA; float r = length(u), a = atan(u.y,u.x); vec3 ir = mix(uIrisA, uIrisB, ss(.2,.82,r))*(.8+.35*n3(vec3(a*9.,r*4.,2.)));
          float pu = uBig > 1.5 ? r/uPupil : length(vec2(u.x/uPupil, u.y/.66)); ir *= ss(.92,1.06,pu); ir *= 1.-.92*ss(.72,.86,r); diffuseColor.rgb = ir; gloss = 1.;
          float sd = sign(vBind.x), yy = u.y-u.x*sd*(uBig > 1.5 ? -.05 : .2)+.02, al = pow(max(0., 1.-u.x*u.x*1.12), uBig > 1.5 ? .5 : .62)*(yy > 0. ? .8 : .7); // badem biçimli göz kapağı
          float cv = ss(-.05,.05,abs(yy)-al); diffuseColor.rgb = mix(diffuseColor.rgb, coat(vBind+vec3(0.,.004,0.))*mix(.08,.4,ss(.0,.22,abs(yy)-al)), cv); gloss *= 1.-cv;
        } else if (vPart < 2.5) { diffuseColor.rgb = uBig > 1.5 ? vec3(.012,.01,.01) : vec3(.42,.14,.145); gloss = .55; }
        else if (vPart < 3.5) diffuseColor.rgb = (uBig > 1.5 ? vec3(.16,.075,.05) : mix(vec3(.36,.17,.15), coat(vBind)*1.1, ss(.45,.8,fuzz)*.4))*mix(.3,1.,vUvA.x*vUvA.x)*(.75+.5*fuzz);
        else if (vPart < 5.5) { diffuseColor.rgb = vec3(1.,.62,.03); gloss = .35; } else { diffuseColor.rgb = vec3(.55,.13,.14); gloss = .6; }`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(roughness, .07, gloss);")
      .replace("#include <normal_fragment_maps>", /* glsl */`if (furry) { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float dt = dot(sx, r1); vec3 gr = sign(dt)*(dFdx(fuzz)*r1+dFdy(fuzz)*r2); normal = normalize(abs(dt)*normal - gr*.0032*uBig*crisp); }`)
      .replace("#include <opaque_fragment>", /* glsl */`if (furry) outgoingLight *= 1.+1.1*pow(1.-ndv, 2.6)*vFl; // tüylerin arkadan ışıkta parlaması
        if (gloss > .9) { vec2 g = vUvA-vec2(-.26,.34); outgoingLight = outgoingLight*1.35+vec3(.9)*(1.-ss(.1,.17,length(g)))+vec3(.22)*(1.-ss(.05,.12,length(vUvA-vec2(.3,-.32)))); }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => "animal" + (shell ? "-shell" : ""); return m;
}
let SHADOW_TEX;
/** Yere yatırılmış yumuşak temas gölgesi. */
export function blobShadow(w, d, opacity = 0.8) {
  if (!SHADOW_TEX) { const [s, x] = mkCanvas(64, 64), g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, "rgba(0,0,0,.75)"); g.addColorStop(0.5, "rgba(0,0,0,.42)"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); SHADOW_TEX = mkTex(s); }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: SHADOW_TEX, transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 1; return m;
}
const SPECIES = {}, species = (k) => (SPECIES[k] ||= buildSpecies(k === "dog" ? DOG : CAT));

/* ── canlı ── */
const ang = (y, z) => Math.atan2(z, y);
/** y: kalça yüksekliği (ayakta=1), pitch: gövde eğimi, bend: göğüs farkı; f/h: ön/arka pati konumu; curl: yana kıvrılma; paw: sol ön pati kalkması; leg: sol arka bacak kaşıması. */
const POSES = {
  stand: { y: 1, pitch: 0, bend: 0, neck: 0, head: 0, fz: 0, hz: 0, hock: 0, tail: [0.5, 0.25, 0, -0.2, -0.3, -0.3], wrap: 0 },
  sit: { y: 0.42, pitch: -0.84, bend: 0.1, neck: 0.3, head: 0.5, fz: 0.02, hz: 0.5, hock: 1, tail: [0.6, 0.35, 0.1, 0, 0, 0], wrap: 0.5 },
  lie: { y: 0.34, pitch: -0.27, bend: 0.05, neck: 0, head: 0.12, fz: 0.42, hz: 0.42, hock: 1, tail: [0.1, 0.05, 0, 0, 0, 0], wrap: 0.42 },
  sleep: { y: 0.335, pitch: -0.14, bend: 0.1, neck: 0.9, head: -0.25, fz: 0.2, hz: 0.42, hock: 1, tail: [0.12, 0.04, 0, 0, 0, 0], wrap: 0.62, curl: 1 },
  eat: { y: 0.93, pitch: 0.24, bend: 0.12, neck: 0.95, head: 0.1, fz: 0.1, hz: 0, hock: 0, tail: [0.2, 0.1, 0, 0, 0, 0], wrap: 0 },
  stretch: { y: 1.02, pitch: 0.5, bend: -0.08, neck: -0.55, head: -0.2, fz: 0.5, hz: -0.1, hock: 0, tail: [-0.9, -0.3, 0, 0.1, 0.2, 0.2], wrap: 0 },
  groom: { y: 0.42, pitch: -0.72, bend: 0.22, neck: 0.95, head: 0.75, fz: 0.02, hz: 0.5, hock: 1, tail: [0.6, 0.35, 0.1, 0, 0, 0], wrap: 0.5, paw: 1 },
  stalk: { y: 0.66, pitch: 0.05, bend: 0.02, neck: 0.42, head: -0.3, fz: 0.06, hz: 0.05, hock: 0.25, tail: [0.15, 0.02, 0, 0, 0, 0.1], wrap: 0 },
  sniff: { y: 0.97, pitch: 0.14, bend: 0.1, neck: 1.0, head: 0.2, fz: 0.08, hz: 0, hock: 0, tail: [0.3, 0.2, 0, -0.1, -0.2, -0.2], wrap: 0 },
  bow: { y: 1.0, pitch: 0.5, bend: 0, neck: -0.5, head: -0.1, fz: 0.55, hz: -0.04, hock: 0, tail: [-0.8, -0.3, 0, 0.1, 0.1, 0.1], wrap: 0 },
  scratch: { y: 0.42, pitch: -0.7, bend: 0.12, neck: 0.5, head: 0.5, fz: 0.04, hz: 0.5, hock: 1, tail: [0.6, 0.35, 0.1, 0, 0, 0], wrap: 0.5, leg: 1 },
  carry: { y: 1, pitch: 0, bend: 0, neck: -0.12, head: 0.05, fz: 0, hz: 0, hock: 0, tail: [0.2, 0.1, 0, -0.2, -0.3, -0.3], wrap: 0 },
};
POSES.beg = POSES.sit;
const KEYS = ["y", "pitch", "bend", "neck", "head", "fz", "hz", "hock", "wrap", "curl", "paw", "leg"];
for (const p of Object.values(POSES)) for (const k of KEYS) p[k] ??= 0;
const vec = (n) => new Float32Array(n);
export class Creature {
  constructor({ kind = "cat", coatName, eye, name, scale = 1, fur = 0, castShadow = false }) {
    const sp = species(kind), S = sp.S; Object.assign(this, { kind, name, S, sp, scale });
    this.group = new THREE.Group(); this.group.scale.setScalar(scale); this.group.name = name; this.group.rotation.order = "YXZ";
    this.bones = sp.bones.map((b) => { const o = new THREE.Bone(); o.name = b.name; o.rotation.order = "YXZ"; return o; });
    sp.bones.forEach((b, i) => { const p = b.parent < 0 ? [0, 0, 0] : sp.bones[b.parent].p; this.bones[i].position.set(b.p[0] - p[0], b.p[1] - p[1], b.p[2] - p[2]); if (b.parent < 0) this.group.add(this.bones[i]); else this.bones[b.parent].add(this.bones[i]); });
    this.group.updateMatrixWorld(true); const skeleton = new THREE.Skeleton(this.bones), eyeKey = eye || (S.dog ? "dog" : "cat"), layers = fur >= 6 ? 4 : 0; this.shells = [];
    for (let i = 0; i <= layers; i++) { const m = new THREE.SkinnedMesh(sp.geo, furMaterial(sp, coatName, eyeKey, i, layers)); m.castShadow = castShadow && !i; this.group.add(m); m.bind(skeleton, this.group.matrixWorld); m.boundingSphere = sp.geo.boundingSphere; if (i) this.shells.push(m); else this.mesh = m; }
    this.b = Object.fromEntries(this.bones.map((o) => [o.name, o]));
    if (!S.dog) this.whiskers();
    const L = S.dog ? 1.15 : 0.56; this.shadow = blobShadow(L * 0.62, L, 0.85); this.shadow.position.y = 0.006; this.group.add(this.shadow);
    this.hit = new THREE.Mesh(new THREE.SphereGeometry(S.dog ? 0.5 : 0.27, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); this.hit.position.set(0, S.dog ? 0.42 : 0.2, 0.05); this.group.add(this.hit);
    this.pose = "stand"; this.cur = { ...POSES.stand, tail: [...POSES.stand.tail] }; this.vel = Object.fromEntries(KEYS.map((k) => [k, 0])); this.tailV = vec(6); this.legRot = vec(3);
    Object.assign(this, { phase: Math.random(), speed: 0, yawRate: 0, t: Math.random() * 50, lookYaw: 0, lookPitch: 0, lookT: null, blink: 2, wag: 0, wagA: 0, earT: 0, ears: 0, earA: 0, happy: 0, mouth: 0, jawA: 0, tailUp: 0, tailA: 0, wiggle: 0, gait: 0, turnA: 0, lid: 0, amp: 0, lx: 0, ly: 0, sac: 0 });
  }
  whiskers() {
    const S = this.S, o = S.J.head, w = [], r = rng(3);
    for (const s of [1, -1]) { for (let i = 0; i < 7; i++) { const y = 0.2935 - o[0] + (i % 3) * 0.0028, a = r.range(-0.014, 0.014), z = S.nose[1] - 0.004 - o[1], p0 = [s * 0.017, y, z], p1 = [s * 0.043, y + a * 0.6 + 0.003, z - 0.003], p2 = [s * 0.07, y + a - 0.002, z - 0.017]; w.push(...p0, ...p1, ...p1, ...p2); }
      for (let i = 0; i < 2; i++) w.push(s * 0.018, 0.332 - o[0], S.eye.z + 0.006 - o[1], s * (0.026 + i * 0.008), 0.35 - o[0], S.eye.z + 0.012 - o[1]); }
    this.b.head.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(w, 3)), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.38 })));
  }
  /** Tek bacak: gövdedeki eklemden pati hedefine; parentRot = üst kemiğin toplam eğimi, side: yana açılma. */
  leg(k, s, ry, rz, ty, tz, my, mz, parentRot, dir, side) {
    const J = this.S.J, u0 = J[k + "u"], l0 = J[k + "l"], p0 = J[k + "p"], t0 = J[k + "t"], L1 = Math.hypot(l0[0] - u0[0], l0[1] - u0[1]), L2 = Math.hypot(p0[0] - l0[0], p0[1] - l0[1]);
    const py = ty + my, pz = tz + mz, dy = py - ry, dz = pz - rz; let D = Math.hypot(dy, dz); D = clamp(D, Math.abs(L1 - L2) * 1.05, (L1 + L2) * 0.995);
    const base = ang(dy, dz), A = Math.acos(clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1)), a1 = base + dir * A, ky = ry + Math.cos(a1) * L1, kz = rz + Math.sin(a1) * L1, a2 = ang(py - ky, pz - kz), a3 = ang(-my, -mz);
    const r1 = a1 - ang(l0[0] - u0[0], l0[1] - u0[1]), r2 = a2 - ang(p0[0] - l0[0], p0[1] - l0[1]), r3 = a3 - ang(t0[0] - p0[0], t0[1] - p0[1]), b = this.b;
    b[k + "u" + s].rotation.set(r1 - parentRot, 0, Math.atan2(side, Math.max(0.05, ry - ty)), "ZYX"); b[k + "l" + s].rotation.x = r2 - r1; b[k + "p" + s].rotation.x = r3 - r2;
  }
  /** Benzetimdeki hayvanın durumunu bedene aktarır. */
  sync(a, y) { this.group.position.set(a.x, y, a.z); this.group.rotation.y = a.yaw; this.speed = a.speed; this.yawRate = a.yawRate; this.pose = a.pose; this.lookT = a.look; this.wag = a.wag; this.ears = a.ears; this.happy = a.happy; this.mouth = a.mouth; this.tailUp = a.tail; this.wiggle = a.lick; }
  update(dt, camPos) {
    this.t += dt; const S = this.S, J = S.J, b = this.b, c = this.cur, T = POSES[this.pose], t = this.t, dog = !!S.dog, V = this.vel, w0 = this.pose === "stand" || this.pose === "stalk" ? 8.5 : this.pose === "sleep" ? 3.6 : 6; // kritik sönümlü yay: yumuşak başlar, yumuşak durur
    const n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n;
    for (let q = 0; q < n; q++) { for (const k of KEYS) { V[k] += ((T[k] - c[k]) * w0 * w0 - 2 * w0 * V[k]) * h; c[k] += V[k] * h; } for (let i = 0; i < 6; i++) { this.tailV[i] += ((T.tail[i] - c.tail[i]) * 36 - 12 * this.tailV[i]) * h; c.tail[i] += this.tailV[i] * h; } }
    /* yürüyüş: evre gidilen yola bağlıdır; hız arttıkça yürüyüş → tırıs → dörtnal */
    const v = this.speed / this.scale, turn = Math.abs(this.yawRate) * (dog ? 0.26 : 0.12), pace = Math.hypot(v, turn), H = J.hips[0], up = sstep(0.6, 0.9, c.y), moving = pace > 0.03;
    const vt = dog ? 1.5 : 1.05, vr = dog ? 3.1 : 2.2, trot = sstep(vt * 0.75, vt * 1.15, v), gal = sstep(vr * 0.8, vr * 1.1, v); this.gait = damp(this.gait, gal, 6, dt); this.trot = damp(this.trot || 0, trot, 6, dt);
    const G = this.gait, Tr = this.trot, duty = lerp(lerp(0.63, 0.5, Tr), 0.34, G), cycle = (dog ? 0.62 : 0.3) * lerp(0.55 + 0.45 * clamp(v / vt, 0, 1), 1, Tr) * (1 + 0.55 * Tr + 0.75 * G), freq = pace / cycle; // cycle: bir tam adımda alınan yol
    this.phase = (this.phase + dt * freq) % 1; this.amp = damp(this.amp, moving ? 1 : 0, moving ? 14 : 9, dt); this.turnA = damp(this.turnA, this.yawRate, 8, dt);
    const A = cycle * duty / 2, share = pace > 1e-3 ? v / pace : 0, sideK = freq > 1e-3 ? this.yawRate * duty / (2 * freq) : 0, P = this.phase, amp = this.amp * up;
    const bob = amp * H * (Math.sin(P * TAU * 2) * lerp(0.012, 0.022, Tr) * (1 - G) + Math.sin(P * TAU) * 0.06 * G), breath = Math.sin(t * (this.pose === "sleep" ? 1.5 : dog && v < 0.2 ? 3.4 : 2.4)) * (moving ? 0.004 : 0.014), flex = Math.sin(P * TAU + 0.6) * G * amp;
    // omurga
    const wig = this.wiggle * Math.sin(t * 19), r0 = c.pitch * (c.pitch < 0 ? (dog ? 0.76 : 0.78) : 1) + flex * 0.1, r1 = r0 + c.bend * 0.5 - flex * 0.1, r2 = r0 + c.bend - flex * 0.22, hy = H * c.y + bob, hz = J.hips[1] + (c.y < 0.7 ? (1 - c.y) * 0.02 : 0), curl = c.curl * (dog ? 0.5 : 1);
    const sway = Math.sin(P * TAU) * amp * (1 - G), bendY = clamp(this.turnA * 0.09, -0.3, 0.3);
    b.hips.position.set(wig * 0.006 * S.big, hy, hz); b.hips.rotation.set(r0, sway * 0.03 - bendY * 0.6 + wig * 0.07 - curl * 0.25, sway * 0.035 + curl * 0.12); b.spine.rotation.set(r1 - r0, bendY * 0.7 + curl * 0.42, 0); b.chest.rotation.set(r2 - r1, -sway * 0.045 + bendY + curl * 0.42, -sway * 0.03); b.chest.scale.setScalar(1 + breath);
    const st = (y, z, a, d, r) => { const p = d[0] - a[0], q = d[1] - a[1], C = Math.cos(r), N = Math.sin(r); this.oy = y + p * C - q * N; this.oz = z + p * N + q * C; };
    st(hy, hz, J.hips, J.spine, r0); st(this.oy, this.oz, J.spine, J.chest, r1); st(this.oy, this.oz, J.chest, J.fu, r2); const fy = this.oy, fzR = this.oz; st(hy, hz, J.hips, J.hu, r0); const hyR = this.oy, hzR = this.oz;
    // patiler: basış sırasında dünyaya göre sabit kalır (ileri ve dönüş payı)
    const Lf = J.fu[0], off = { hL: 0, hR: lerp(0.5, 0.12, G), fL: lerp(lerp(0.25, 0.5, Tr), 0.52, G), fR: lerp(lerp(0.75, 1, Tr), 0.64, G) }, lift = Lf * lerp(lerp(0.17, 0.26, Tr), 0.34, G) * (this.pose === "stalk" ? 0.7 : 1);
    for (const s of ["L", "R"]) for (const k of ["f", "h"]) {
      const front = k === "f", p = (P + off[k + s]) % 1; let u, oy = 0; if (p < duty) u = 1 - 2 * p / duty; else { const q = (p - duty) / (1 - duty); u = -1 + 2 * sstep(0, 1, q); oy = Math.sin(q * Math.PI) * lift * amp; }
      const oz = u * A * share * amp, foot = front ? J.ft[1] : J.ht[1], ox = u * sideK * foot * amp, F = front ? J.fp : J.hp, G0 = front ? J.ft : J.ht;
      const sit = c.hock, low = clamp((0.7 - c.y) / 0.3, 0, 1), upr = -clamp(c.pitch / 0.84, -1, 0), flat = low * (1 - upr);
      if (front) {
        let ty = J.ft[0] + oy, tz = lerp(J.ft[1], fzR + J.ft[1] - J.fu[1], 0.92) + c.fz * Lf + oz, my = J.fp[0] - J.ft[0], mz = J.fp[1] - J.ft[1], side = ox; my = lerp(my, my * 0.25, flat) - oy * 0.25; mz = lerp(mz, mz * 1.6, flat) - oy * 0.55;
        if (s === "L" && c.paw > 0.01) { const lk = Math.sin(t * 7.5), pw = clamp(c.paw, 0, 1); ty = lerp(ty, fy + Lf * (0.02 + 0.07 * lk), pw); tz = lerp(tz, fzR + Lf * 0.62, pw); my = lerp(my, -Lf * 0.12, pw); mz = lerp(mz, -Lf * 0.17, pw); side = lerp(side, -S.fx * 0.7, pw); }
        this.leg("f", s, fy, fzR, ty, tz, my, mz, r2, 1, side);
      } else {
        const ml = Math.hypot(F[0] - G0[0], F[1] - G0[1]); let ty = J.ht[0] + oy, tz = lerp(J.ht[1], hzR, sit * 0.9) + c.hz * J.hu[0] + oz, my = lerp(F[0] - G0[0], ml * 0.16, sit) + oy * 0.1, mz = lerp(F[1] - G0[1], -ml * 0.98, sit) - oy * 0.5, side = ox + (s === "L" ? 1 : -1) * flat * 0.052 * S.big; // yatarken dizler yana açılır
        if (s === "L" && c.leg > 0.01) { const q = clamp(c.leg, 0, 1), sc = Math.sin(t * 34) * 0.03 * S.big; ty = lerp(ty, hyR + J.hu[0] * 0.42 + sc, q); tz = lerp(tz, hzR + J.hu[0] * 0.62, q); my = lerp(my, -ml * 0.75, q); mz = lerp(mz, -ml * 0.6, q); side = lerp(side, J.hu[0] * 0.12, q); }
        this.leg("h", s, hyR, hzR, ty, tz, my, mz, r0, -1, side);
      }
    }
    // baş: benzetimin verdiği hedefe bakar; boyun ve baş paylaşır
    const busy = this.pose === "sleep" || this.pose === "eat" || this.pose === "groom" || this.pose === "sniff" || this.pose === "scratch"; let ly = 0, lp = 0;
    if (this.lookT && !busy) { const dx = this.lookT.x - this.group.position.x, dz = this.lookT.z - this.group.position.z, d = Math.hypot(dx, dz); let a = Math.atan2(dx, dz) - this.group.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) < 2.3) { ly = clamp(a, -1.25, 1.25); lp = -clamp(Math.atan2(this.lookT.y - (this.group.position.y + J.head[0] * this.scale * lerp(0.6, 1, c.y)), Math.max(0.25, d)), -0.45, 0.85); } }
    const lk = v > 1 ? 9 : 5.5; this.lookYaw = damp(this.lookYaw, ly, lk, dt); this.lookPitch = damp(this.lookPitch, lp, lk, dt);
    const nod = this.pose === "eat" ? Math.sin(t * 8) * 0.05 : this.pose === "groom" ? Math.sin(t * 7.5) * 0.1 : this.pose === "sniff" ? Math.sin(t * 5) * 0.06 : 0, runNeck = G * 0.28;
    b.neck.rotation.set(c.neck + this.lookPitch * 0.4 + nod + runNeck - bob / H * 1.5 - flex * 0.1, this.lookYaw * 0.45 + bendY * 0.5 + curl * 0.75, 0); b.head.rotation.set(c.head + this.lookPitch * 0.55 + nod * 0.6 - runNeck, this.lookYaw * 0.55 + (this.pose === "sniff" ? Math.sin(t * 1.7) * 0.25 : 0) + curl * 0.5, Math.sin(t * 0.6) * 0.04 + curl * 0.3 + (this.pose === "groom" ? 0.22 : this.pose === "scratch" ? 0.35 : 0));
    // çene: miyavlama, havlama, soluma, çiğneme
    const pant = dog && (G > 0.2 || this.wagA > 0.5) && this.pose !== "carry" ? 0.16 + Math.sin(t * 15) * 0.05 : 0, chew = this.pose === "eat" ? Math.max(0, Math.sin(t * 13)) * 0.16 : this.pose === "groom" ? 0.12 : this.pose === "carry" ? 0.34 : 0; this.jawA = damp(this.jawA, Math.max(pant, chew, this.mouth > 0 ? 0.42 * Math.min(1, this.mouth * 5) : 0), 18, dt); b.jaw.rotation.x = this.jawA;
    // kuyruk: kalça eğimini geri alıp dünyaya göre kıvrılır
    this.wagA = damp(this.wagA, this.wag, 4, dt); this.tailA = damp(this.tailA, dog ? (moving || this.wag > 0.1 ? 0.75 : 0.1) : this.tailUp > 0.1 ? 1.15 : moving ? 0.35 * (1 - G) : 0, 4, dt); const ground = sstep(0.72, 0.5, c.y);
    for (let i = 0; i < TAIL_N; i++) {
      const droop = i === 0 ? -r0 : 0, side = c.wrap * (i > 0 ? 1 : 0.6) + curl * 0.12, x = -c.tail[i] * 0.8, tip = this.pose === "stalk" || this.tailUp > 0.3 ? i * i * 0.014 : 0;
      const lifted = x + this.tailA * (i < 3 ? 0.42 : dog ? 0.32 : -0.14), flat = i === 0 ? -0.42 : i === 1 ? 0.42 : 0;
      b["t" + i].rotation.set(droop + lerp(lifted, flat, ground), side + Math.sin(t * (dog ? 12 : 1.7) - i * 0.6) * (dog ? this.wagA * 0.3 : (0.07 + i * 0.02) * (this.pose === "sleep" ? 0.15 : 1)) + Math.sin(t * 6.5) * tip, 0);
    }
    // göz kırpma, bakış sıçraması, kulaklar
    this.blink -= dt; if (this.blink < -0.17) this.blink = 1.5 + Math.random() * 4.5; const closed = this.pose === "sleep" ? 1 : this.pose === "groom" ? 0.75 : this.happy > 0 ? 0.7 : this.blink < 0 ? 1 : this.pose === "lie" ? 0.28 : this.ears > 0.4 ? 0 : 0.1; this.lid = damp(this.lid, closed, 24, dt);
    this.sac -= dt; if (this.sac < 0) { this.sac = 0.4 + Math.random() * 1.8; this.lx = (Math.random() - 0.5) * 0.3; this.ly = (Math.random() - 0.5) * 0.16; }
    if (Math.random() < dt * 0.22) this.earT = 1; this.earT = Math.max(0, this.earT - dt * 4); this.earA = damp(this.earA, this.ears, 8, dt); const flick = Math.sin(this.earT * 12) * this.earT * 0.3;
    for (const s of ["L", "R"]) { const q = s === "L" ? 1 : -1, l = b["lid" + s], e = b["eye" + s], r = b["ear" + s]; l.rotation.x = lerp(dog ? -1.05 : -1.2, 0.7, this.lid); e.rotation.set(this.ly, this.lx, 0); if (dog) r.rotation.set(0, 0, q * (-this.earA * 0.25 + (s === "L" ? flick : 0) + bob / H * 3 + G * Math.sin(P * TAU) * 0.35)); else r.rotation.set(-this.earA * 0.5, q * this.earA * 0.7, -q * (this.earA * 0.55 + (s === "L" ? flick : 0))); }
    this.shadow.scale.set(1 + (1 - up) * 0.18, 1 - (1 - up) * 0.22, 1);
    if (this.shells.length && camPos) { const near = camPos.distanceToSquared(this.group.position) < (dog ? 40 : 18) && !this.noFur; for (const m of this.shells) m.visible = near; }
  }
}

/* ── güvercinler: tek InstancedMesh; kanat, baş ve bacaklar gölgelendiricide oynar ── */
export class Pigeons {
  constructor(n) {
    this.group = new THREE.Group(); this.n = n; const pos = [], nor = [], col = [], part = [], idx = [], c = new THREE.Color();
    const push = (P, N, I, f, id) => { const base = pos.length / 3; for (let i = 0; i < P.length; i += 3) { pos.push(P[i], P[i + 1], P[i + 2]); nor.push(N[i], N[i + 1], N[i + 2]); f(P[i], P[i + 1], P[i + 2]); col.push(c.r, c.g, c.b); part.push(id); } for (const q of I) idx.push(base + q); };
    const shape = [prim(0, [0, 0.098, -0.045], [0, 0.104, 0.028], 0.036, 0.045, 0.98, 1, 0.03), prim(0, [0, 0.122, 0.05], [0, 0.158, 0.075], 0.03, 0.019, 1, 1, 0.03), prim(0, [0, 0.171, 0.082], [0, 0.17, 0.09], 0.0195, 0.017, 0.95, 1, 0.012), prim(0, [0, 0.166, 0.1], [0, 0.162, 0.121], 0.0065, 0.0035, 1, 1, 0.005), prim(0, [0, 0.094, -0.07], [0, 0.083, -0.155], 0.026, 0.024, 1.05, 0.3, 0.03)]; shape.big = 1;
    const m = surfaceNets(shape, axis(-0.06, 0.06, () => 0.0105), axis(0.04, 0.2, (y) => (y > 0.14 ? 0.0075 : 0.0115)), axis(-0.19, 0.135, (z) => (z > 0.055 ? 0.0075 : 0.0145))), N = [];
    for (let i = 0; i < m.pos.length; i += 3) { const [x, y, z] = m.pos.slice(i, i + 3), e = 0.004, g = [field(shape, x + e, y, z) - field(shape, x - e, y, z), field(shape, x, y + e, z) - field(shape, x, y - e, z), field(shape, x, y, z + e) - field(shape, x, y, z - e)], l = Math.hypot(...g) || 1; N.push(g[0] / l, g[1] / l, g[2] / l); }
    const H = Object.fromEntries(Object.entries({ grey: "#79818f", pale: "#a3abb8", head: "#424a5c", green: "#2f6f58", purple: "#6a4274", dark: "#1d2028", beak: "#38343a", cere: "#e6e2dc", red: "#b8443c", rump: "#d5d9de" }).map(([k, v]) => [k, lin(v)])), mix = (a, b, t) => c.copy(a).lerp(b, clamp(t, 0, 1));
    push(m.pos, N, m.idx, (x, y, z) => { if (z > 0.108) return mix(H.beak, H.beak, 0); if (z > 0.1 && y > 0.167) return mix(H.head, H.cere, 0.5); if (y > 0.158) return mix(H.head, H.head, 0); if (z > 0.035 && y > 0.105) return mix(H.purple, y > 0.135 ? H.green : H.purple, (y - 0.12) * 40); if (z < -0.135) return mix(H.dark, H.dark, 0); if (z < -0.06 && y > 0.095) return mix(H.rump, H.grey, (-0.075 - z) * 40); return mix(H.grey, H.pale, (0.09 - y) * 12); }, 0);
    for (const s of [1, -1]) { const e = new THREE.SphereGeometry(0.0042, 6, 5); e.translate(s * 0.0165, 0.174, 0.092); push([...e.attributes.position.array], [...e.attributes.normal.array], [...e.index.array], () => c.copy(lin("#e0701c")), 0); const q = new THREE.SphereGeometry(0.0024, 5, 4); q.translate(s * 0.0197, 0.174, 0.0928); push([...q.attributes.position.array], [...q.attributes.normal.array], [...q.index.array], () => c.setRGB(0, 0, 0), 0); }
    for (const s of [1, -1]) { // kapalı kanat (1), açık kanat (2), bacak (3)
      const f = new THREE.SphereGeometry(1, 10, 7); f.scale(0.013, 0.034, 0.083); f.rotateX(0.1); f.rotateY(-s * 0.1); f.translate(s * 0.038, 0.107, -0.032); push([...f.attributes.position.array], [...f.attributes.normal.array], [...f.index.array], (x, y, z) => (z < -0.092 ? c.copy(H.dark) : (z < -0.052 && z > -0.068) || (z < -0.018 && z > -0.034 && y < 0.115) ? c.copy(H.dark) : c.copy(H.pale)), 1);
      const P = [], I = [], NN = [], U = 9; for (let i = 0; i <= U; i++) { const u = i / U, x = 0.022 + u * 0.265, lead = 0.045 + Math.sin(u * 2.2) * 0.022 - u * u * 0.075, chord = 0.1 * (1 - u * u * 0.62) * (u > 0.9 ? 0.72 : 1); for (let j = 0; j <= 3; j++) { const q = j / 3; P.push(s * x, 0.125 + Math.sin(q * 2.6) * 0.009 * (1 - u * 0.6), lead - q * (chord + (j === 3 && i % 2 ? -0.008 : 0))); NN.push(0, 1, 0); } }
      for (let i = 0; i < U; i++) for (let j = 0; j < 3; j++) { const a = i * 4 + j, b = a + 4; if (s > 0) I.push(a, b, a + 1, a + 1, b, b + 1); else I.push(a, a + 1, b, a + 1, b + 1, b); }
      push(P, NN, I, (x, y, z) => (Math.abs(x) > 0.2 || z < -0.045 ? mix(H.dark, H.grey, 0.25) : c.copy(H.pale)), 2);
      const l = new THREE.CylinderGeometry(0.0032, 0.0028, 0.055, 5); l.translate(s * 0.017, 0.032, 0.005); push([...l.attributes.position.array], [...l.attributes.normal.array], [...l.index.array], () => c.copy(H.red), 3 + (s > 0 ? 0 : 0.5));
      const t = new THREE.BoxGeometry(0.016, 0.004, 0.032); t.translate(s * 0.017, 0.003, 0.014); push([...t.attributes.position.array], [...t.attributes.normal.array], [...t.index.array], () => c.copy(H.red), 3 + (s > 0 ? 0 : 0.5));
    }
    const g = new THREE.InstancedBufferGeometry(), F = (a, q) => new THREE.Float32BufferAttribute(a, q); g.setAttribute("position", F(pos, 3)); g.setAttribute("normal", F(nor, 3)); g.setAttribute("color", F(col, 3)); g.setAttribute("part", F(part, 1)); g.setIndex(idx);
    this.pose = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.pose.setUsage(THREE.DynamicDrawUsage); g.setAttribute("aPose", this.pose); this.triangles = idx.length / 3;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide, envMapIntensity: 0.45 });
    mat.onBeforeCompile = (s) => { // aPose: kanat çırpma, uçuş oranı, baş sallama/adım evresi, gagalama
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float part; attribute vec4 aPose; varying float vNeck;")
        .replace("#include <begin_vertex>", /* glsl */`vec3 transformed = position; float fly = aPose.y; vNeck = part < .5 ? smoothstep(.03,.06,position.z)*smoothstep(.1,.13,position.y)*(1.-smoothstep(.15,.165,position.y)) : 0.;
          if (part < .5) { float hd = smoothstep(.115,.165,position.y)*smoothstep(.02,.06,position.z), bob = fract(aPose.z); // baş ileri fırlar, sonra gövde yetişir
            transformed.z += hd*(1.-fly)*(bob < .35 ? bob/.35 : 1.-(bob-.35)/.65)*.024; float a = hd*aPose.w*1.9; vec2 q = transformed.yz-vec2(.12,.05); transformed.yz = vec2(.12,.05)+vec2(q.x*cos(a)-q.y*sin(a), q.x*sin(a)+q.y*cos(a)); transformed.y -= hd*aPose.w*.035; transformed.z += hd*fly*.012; transformed.y -= hd*fly*.03; }
          else if (part < 1.5) transformed = mix(position, vec3(0.,.1,0.), step(.5,fly));
          else if (part < 2.5) { float sp = abs(position.x), a = aPose.x*(.85+sp*1.6)-max(0.,-aPose.x)*sp*1.2+.12, k = smoothstep(0.,1.,fly); transformed.x = sign(position.x)*(.022+(sp-.022)*cos(a))*k; transformed.y = .125+(position.y-.125)+(sp-.022)*sin(a); transformed.z -= sp*sp*.25; transformed = mix(vec3(0.,.11,0.), transformed, step(.02,fly)); }
          else { float sw = sin((aPose.z+(part > 3.25 ? .5 : 0.))*3.14159)*(1.-fly); transformed.z += sw*.02*(1.-position.y*12.); transformed.y += max(0., cos((aPose.z+(part > 3.25 ? .5 : 0.))*3.14159))*.008*(1.-fly)*step(.02,abs(sw)); transformed = mix(transformed, vec3(position.x*.6,.075,-.05), fly); }`);
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vNeck;").replace("#include <color_fragment>", "#include <color_fragment>\n{ float f = pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),1.5); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.05,.32,.2), vec3(.34,.09,.36), f), vNeck*.65); }"); // yanardöner boyun
    }; mat.customProgramCacheKey = () => "pigeon";
    this.mesh = new THREE.InstancedMesh(g, mat, n); this.mesh.frustumCulled = false; this.group.add(this.mesh); this.o = new THREE.Object3D(); this.o.rotation.order = "YXZ";
  }
  /** Sürü benzetimindeki kuşları çiz. */
  sync(birds, ground) {
    const o = this.o; for (let i = 0; i < this.n; i++) { const b = birds[i]; o.position.set(b.x, b.y + ground(b.x, b.z) * (b.st === "ground" ? 1 : 0), b.z); o.rotation.set(b.pitch, b.yaw, b.roll); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix); this.pose.setXYZW(i, b.flap, b.fly, b.bob, b.peck); }
    this.mesh.instanceMatrix.needsUpdate = true; this.pose.needsUpdate = true;
  }
}
