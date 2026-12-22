// Kedi, köpek ve güvercinler. Dış model dosyası yok: gövde işaretli uzaklık alanından (SDF) tek parça
// pürüzsüz yüzey olarak çıkarılır, kemiklere otomatik bağlanır; bacaklar iki kemikli IK ile yere basar.
import * as THREE from "three";
import { clamp, lerp, damp, TAU, lin, rng, mkCanvas, mkTex } from "./core.js";

/* ── yüzey çıkarma ── */
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
function primDist(p, x, y, z) { // iki ucu farklı yarıçaplı kapsül; sx/sy ile basıklaştırılabilir
  const ax = p.a[0], ay = p.a[1], az = p.a[2], dx = p.b[0] - ax, dy = p.b[1] - ay, dz = p.b[2] - az;
  const l = dx * dx + dy * dy + dz * dz;
  const t = l > 0 ? clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / l, 0, 1) : 0;
  const ex = (x - ax - dx * t) / p.sx, ey = (y - ay - dy * t) / p.sy, ez = z - az - dz * t;
  return (Math.sqrt(ex * ex + ey * ey + ez * ez) - lerp(p.ra, p.rb, t)) * Math.min(1, p.sx, p.sy);
}
function surfaceNets(f, min, max, h) {
  const n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / h) + 1), [nx, ny, nz] = n;
  const at = (i, j, k) => i + nx * (j + ny * k), val = new Float32Array(nx * ny * nz);
  const B = 4, far = h * B * 1.15; // yüzeyden uzak 4x4x4 blokları tek örnekle geç
  for (let K = 0; K < nz; K += B) for (let JJ = 0; JJ < ny; JJ += B) for (let I = 0; I < nx; I += B) {
    const m = (B - 1) / 2, d = f(min[0] + (I + m) * h, min[1] + (JJ + m) * h, min[2] + (K + m) * h), skip = Math.abs(d) > far;
    for (let k = K; k < Math.min(K + B, nz); k++) for (let j = JJ; j < Math.min(JJ + B, ny); j++) for (let i = I; i < Math.min(I + B, nx); i++)
      val[at(i, j, k)] = skip ? d : f(min[0] + i * h, min[1] + j * h, min[2] + k * h);
  }
  const vid = new Int32Array(val.length).fill(-1), pos = [], idx = [];
  const E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]], c = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    for (let q = 0; q < 8; q++) { c[q] = val[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (c[q] < 0) mask |= 1 << q; }
    if (!mask || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, m = 0;
    for (const [a, b] of E) if (c[a] < 0 !== c[b] < 0) {
      const t = c[a] / (c[a] - c[b]);
      sx += lerp(a & 1, b & 1, t); sy += lerp((a >> 1) & 1, (b >> 1) & 1, t); sz += lerp(a >> 2, b >> 2, t); m++;
    }
    vid[at(i, j, k)] = pos.length / 3;
    pos.push(min[0] + (i + sx / m) * h, min[1] + (j + sy / m) * h, min[2] + (k + sz / m) * h);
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

/* ── tür tanımları: bağlanma pozundaki eklemler (y yukarı, z ileri) ── */
const CAT = {
  size: 1, h: 0.0084, min: [-0.1, -0.012, -0.56], max: [0.1, 0.4, 0.37],
  J: { hips: [0.225, -0.13], spine: [0.238, -0.02], chest: [0.232, 0.09], neck: [0.25, 0.155], head: [0.305, 0.215], tail: [0.24, -0.185],
    fu: [0.185, 0.115], fl: [0.12, 0.085], fp: [0.035, 0.112], ft: [0.012, 0.135], hu: [0.2, -0.125], hl: [0.13, -0.08], hp: [0.07, -0.175], ht: [0.012, -0.148] },
  fx: 0.036, hx: 0.04, tailSeg: 0.05, tailR: [0.018, 0.012], fur: 0.0085,
  body: [ // [kemik, a(y,z), b(y,z), ra, rb, sx, sy, k]
    ["hips", [0.218, -0.135], [0.226, -0.05], 0.06, 0.06, 0.92, 1, 0.05], ["spine", [0.226, -0.05], [0.222, 0.05], 0.06, 0.064, 0.95, 1, 0.05],
    ["chest", [0.218, 0.05], [0.222, 0.115], 0.066, 0.06, 0.88, 1.06, 0.05], ["neck", [0.24, 0.125], [0.285, 0.19], 0.05, 0.04, 0.95, 1, 0.05],
  ],
  head: [[[0, 0.312, 0.212], [0, 0.312, 0.222], 0.047, 0.046, 1.05, 0.95, 0.03], [[0, 0.297, 0.244], [0, 0.295, 0.262], 0.024, 0.017, 1.15, 0.85, 0.022],
    [[0.013, 0.291, 0.263], [0.013, 0.291, 0.264], 0.0125, 0.0125, 1, 0.9, 0.008], [[-0.013, 0.291, 0.263], [-0.013, 0.291, 0.264], 0.0125, 0.0125, 1, 0.9, 0.008],
    [[0.026, 0.298, 0.225], [0.026, 0.296, 0.23], 0.024, 0.02, 1, 1, 0.02], [[-0.026, 0.298, 0.225], [-0.026, 0.296, 0.23], 0.024, 0.02, 1, 1, 0.02]],
  legF: [0.03, 0.019, 0.0145, 0.016], legH: [0.046, 0.026, 0.0135, 0.0155],
  eye: { x: 0.0215, y: 0.3175, z: 0.2495, r: 0.0118 }, nose: [0.2995, 0.2805, 0.0048],
};
const DOG = {
  size: 1, h: 0.0175, min: [-0.19, -0.02, -0.92], max: [0.19, 0.84, 0.72],
  J: { hips: [0.5, -0.27], spine: [0.515, -0.04], chest: [0.5, 0.19], neck: [0.555, 0.3], head: [0.69, 0.4], tail: [0.53, -0.36],
    fu: [0.42, 0.25], fl: [0.28, 0.18], fp: [0.08, 0.225], ft: [0.028, 0.265], hu: [0.44, -0.27], hl: [0.3, -0.18], hp: [0.16, -0.36], ht: [0.028, -0.31] },
  fx: 0.08, hx: 0.085, tailSeg: 0.075, tailR: [0.034, 0.017], fur: 0.018,
  body: [
    ["hips", [0.49, -0.27], [0.505, -0.12], 0.115, 0.11, 0.9, 1, 0.09], ["spine", [0.5, -0.12], [0.48, 0.07], 0.112, 0.135, 0.92, 1, 0.09],
    ["chest", [0.47, 0.08], [0.475, 0.22], 0.145, 0.125, 0.86, 1.06, 0.09], ["neck", [0.53, 0.25], [0.65, 0.355], 0.1, 0.078, 0.95, 1, 0.09],
  ],
  head: [[[0, 0.695, 0.385], [0, 0.69, 0.41], 0.082, 0.078, 1, 0.95, 0.05], [[0, 0.665, 0.45], [0, 0.65, 0.555], 0.05, 0.036, 1, 0.92, 0.04],
    [[0, 0.63, 0.45], [0, 0.625, 0.53], 0.034, 0.024, 1, 0.8, 0.02], [[0.045, 0.665, 0.4], [0.045, 0.66, 0.42], 0.042, 0.035, 1, 1, 0.03], [[-0.045, 0.665, 0.4], [-0.045, 0.66, 0.42], 0.042, 0.035, 1, 1, 0.03]],
  legF: [0.064, 0.043, 0.033, 0.039], legH: [0.09, 0.053, 0.031, 0.038],
  eye: { x: 0.038, y: 0.712, z: 0.4555, r: 0.0125 }, nose: [0.664, 0.588, 0.0155], dog: true,
};
const TAIL_N = 6;

function buildSpecies(S) {
  const bones = [], id = {};
  const bone = (name, parent, x, y, z) => { id[name] = bones.length; bones.push({ name, parent: parent ? id[parent] : -1, p: [x, y, z] }); };
  const J = S.J;
  bone("hips", null, 0, ...J.hips); bone("spine", "hips", 0, ...J.spine); bone("chest", "spine", 0, ...J.chest); bone("neck", "chest", 0, ...J.neck); bone("head", "neck", 0, ...J.head);
  for (let i = 0; i < TAIL_N; i++) bone("t" + i, i ? "t" + (i - 1) : "hips", 0, J.tail[0], J.tail[1] - i * S.tailSeg);
  for (const [s, sg] of [["L", 1], ["R", -1]]) {
    const X = S.fx * sg, H = S.hx * sg;
    bone("fu" + s, "chest", X, ...J.fu); bone("fl" + s, "fu" + s, X, ...J.fl); bone("fp" + s, "fl" + s, X, ...J.fp);
    bone("hu" + s, "hips", H, ...J.hu); bone("hl" + s, "hu" + s, H, ...J.hl); bone("hp" + s, "hl" + s, H, ...J.hp);
  }
  const prims = [];
  const add = (b, a, c, ra, rb, sx = 1, sy = 1, k = 0.02) => prims.push({ bone: id[b], a, b: c, ra, rb, sx, sy, k });
  for (const [b, a, c, ra, rb, sx, sy, k] of S.body) add(b, [0, ...a], [0, ...c], ra, rb, sx, sy, k);
  for (const [a, c, ra, rb, sx, sy, k] of S.head) add("head", a, c, ra, rb, sx, sy, k);
  for (let i = 0; i < TAIL_N; i++) { const z = J.tail[1] - i * S.tailSeg, r = (q) => lerp(S.tailR[0], S.tailR[1], q / TAIL_N); add("t" + i, [0, J.tail[0], z], [0, J.tail[0], z - S.tailSeg], r(i), r(i + 1), 1, 1, S.fur * 1.6); }
  const kk = S.fur * 1.9;
  for (const [s, sg] of [["L", 1], ["R", -1]]) {
    const X = S.fx * sg, H = S.hx * sg, F = S.legF, R = S.legH;
    add("fu" + s, [X * 0.92, ...J.fu], [X, ...J.fl], F[0], F[1], 0.8, 1, kk * 1.4); add("fl" + s, [X, ...J.fl], [X, ...J.fp], F[1], F[2], 0.9, 1, kk * 0.5);
    add("fp" + s, [X, ...J.fp], [X, J.ft[0] + F[3] * 0.25, J.ft[1]], F[2], F[3], 1.05, 0.92, kk * 0.5);
    add("hu" + s, [H * 0.85, ...J.hu], [H, ...J.hl], R[0], R[1], 0.72, 1, kk * 1.6); add("hl" + s, [H, ...J.hl], [H, ...J.hp], R[1], R[2], 0.85, 1, kk * 0.6);
    add("hp" + s, [H, ...J.hp], [H, J.ht[0] + R[3] * 0.25, J.ht[1]], R[2], R[3], 1.05, 0.92, kk * 0.5);
  }
  const f = (x, y, z) => { let d = 1e3; for (const p of prims) d = smin(d, primDist(p, x, y, z), p.k); return d; };
  const surfZ = (x, y) => { let z = S.max[2]; while (z > 0 && f(x, y, z) > 0) z -= S.h * 0.15; return z; }; // gözü ve burnu yüze oturt
  S.eye.z = surfZ(S.eye.x, S.eye.y) - S.eye.r * 0.5; S.nose[1] = surfZ(0, S.nose[0]);
  const { pos, idx } = surfaceNets(f, S.min, S.max, S.h);
  const n = pos.length / 3, nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), fl = new Float32Array(n), e = S.h * 0.6;
  const E = S.eye, big = S.J.head[0] / CAT.J.head[0];
  const reach = S.h * 1.5, acc = new Float32Array(bones.length);
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    const gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), gl = Math.hypot(gx, gy, gz) || 1;
    nor[i * 3] = gx / gl; nor[i * 3 + 1] = gy / gl; nor[i * 3 + 2] = gz / gl;
    uv[i * 2] = z / S.fur * 0.12; uv[i * 2 + 1] = Math.atan2(Math.abs(x), y - J.spine[0] * 0.6) * 1.2;
    // yüzde ve patilerde kürk kısa, göz çevresinde yok
    const ed = Math.hypot(Math.abs(x) - E.x, y - E.y, z - E.z), nd = Math.hypot(x, y - S.nose[0], z - S.nose[1]);
    fl[i] = Math.min(sstep(E.r * 1.0, E.r * 3.2, ed), 0.12 + sstep(0.01 * big, 0.075 * big, nd), 0.45 + sstep(0.02 * big, 0.12 * big, y));
    acc.fill(0); let dm = 1e3; const ds = prims.map((p) => { const d = primDist(p, x, y, z); dm = Math.min(dm, d); return d; });
    prims.forEach((p, q) => { acc[p.bone] = Math.max(acc[p.bone], Math.exp(-(ds[q] - dm) / reach)); });
    const top = [...acc.keys()].sort((a, b) => acc[b] - acc[a]).slice(0, 4), sum = top.reduce((a, b) => a + acc[b], 0);
    top.forEach((b, q) => { si[i * 4 + q] = b; sw[i * 4 + q] = acc[b] / sum; });
  }
  const g = new THREE.BufferGeometry(), R = S.dog ? 1.3 : 0.65;
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, R * 0.4, 0), R); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4)); g.setAttribute("furLen", new THREE.BufferAttribute(fl, 1)); g.setIndex(idx);
  return { S, bones, id, geo: g };
}

/* ── kürk renkleri ── */
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const COATS = {
  tekir(x, y, z, S) { // gri çizgili sokak kedisi, beyaz çene ve patiler
    const w = Math.sin(z * 95 + Math.sin(y * 40) * 1.1 + Math.abs(x) * 25), stripe = sstep(0.1, 0.75, w) * sstep(0.12, 0.2, y + (z < -0.19 ? 0.2 : 0));
    let c = mix3([0.33, 0.27, 0.2], [0.055, 0.045, 0.038], stripe * 0.9);
    c = mix3(c, [0.05, 0.04, 0.035], sstep(0.03, 0.0, Math.abs(x)) * sstep(0.255, 0.285, y) * (z < 0.13 ? 0.8 : 0));
    if (z > 0.2 && y > 0.325) c = mix3(c, [0.05, 0.045, 0.038], sstep(0.2, 0.8, Math.sin(Math.abs(x) * 420 + 1.2)) * 0.75); // alındaki M
    return mix3(c, [0.82, 0.78, 0.72], Math.max(sstep(0.05, 0.03, y), sstep(0.296, 0.284, y) * sstep(0.2, 0.235, z), sstep(0.19, 0.165, y) * sstep(0.08, 0.14, z) * 0.9));
  },
  sarman(x, y, z) {
    const w = Math.sin(z * 85 + Math.sin(y * 35) * 1.3), c = mix3([0.78, 0.36, 0.1], [0.5, 0.17, 0.035], sstep(0, 0.8, w) * 0.8);
    return mix3(c, [0.92, 0.82, 0.68], Math.max(sstep(0.045, 0.025, y), sstep(0.296, 0.282, y) * sstep(0.2, 0.235, z), sstep(0.185, 0.155, y) * sstep(-0.1, 0.1, z) * 0.7));
  },
  pamuk(x, y, z) { // siyah beyaz
    const n = Math.sin(z * 23 + 1.3) * Math.cos(x * 31 + y * 19), black = sstep(0.205, 0.225, y + n * 0.018);
    const c = mix3([0.86, 0.84, 0.8], [0.022, 0.021, 0.024], black);
    return mix3(c, [0.88, 0.86, 0.82], sstep(0.016, 0.009, Math.abs(x) + (y - 0.29) * 0.14) * sstep(0.19, 0.23, z));
  },
  comar(x, y, z) { // Kangal kırması: buğday rengi, koyu maske
    const c = mix3([0.62, 0.43, 0.24], [0.36, 0.23, 0.12], sstep(0.52, 0.62, y) * (z < 0.25 ? 0.7 : 0.1));
    const m = mix3(c, [0.035, 0.028, 0.025], sstep(0.44, 0.5, z) * sstep(0.55, 0.6, y));
    return mix3(m, [0.85, 0.77, 0.64], Math.max(sstep(0.12, 0.06, y), sstep(0.42, 0.36, y) * sstep(0.12, 0.24, z) * 0.8));
  },
};
function coat(sp, name) {
  const g = new THREE.BufferGeometry(); for (const k in sp.geo.attributes) g.setAttribute(k, sp.geo.attributes[k]); g.setIndex(sp.geo.index); g.boundingSphere = sp.geo.boundingSphere;
  const P = sp.geo.attributes.position, c = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) c.set(COATS[name](P.getX(i), P.getY(i), P.getZ(i), sp.S), i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return g;
}
let FUR_TEX, EYE_TEX, SHADOW_TEX;
function textures() {
  if (FUR_TEX) return;
  const r = rng(5), [c, x] = mkCanvas(256, 256); x.fillStyle = "#d0d0d0"; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5200; i++) { const v = r.range(120, 255) | 0, X = r() * 256, Y = r() * 256; x.strokeStyle = `rgba(${v},${v},${v},.4)`; x.lineWidth = r.range(0.6, 1.6); for (const o of [0, -256]) { x.beginPath(); x.moveTo(X + o, Y); x.lineTo(X + o + r.range(12, 30), Y + r.range(-4, 4)); x.stroke(); } }
  FUR_TEX = mkTex(c, { repeat: true });
  EYE_TEX = {};
  for (const [k, a, b, slit] of [["cat", "#d8e06a", "#5c8a2c", true], ["amber", "#ffd069", "#a8620e", true], ["dog", "#7a4a1e", "#2a1506", false]]) {
    const [e, q] = mkCanvas(128, 128), g = q.createRadialGradient(64, 64, 6, 64, 64, 60); g.addColorStop(0, a); g.addColorStop(0.75, b); g.addColorStop(1, "#0a0a06");
    q.fillStyle = g; q.fillRect(0, 0, 128, 128); q.fillStyle = "#030303"; q.beginPath(); q.ellipse(64, 64, slit ? 19 : 24, slit ? 38 : 24, 0, 0, TAU); q.fill();
    q.fillStyle = "#fff"; q.beginPath(); q.arc(50, 44, 7, 0, TAU); q.fill();
    EYE_TEX[k] = mkTex(e);
  }
  const [s, sx] = mkCanvas(64, 64), sg = sx.createRadialGradient(32, 32, 2, 32, 32, 32); sg.addColorStop(0, "rgba(0,0,0,.75)"); sg.addColorStop(0.5, "rgba(0,0,0,.42)"); sg.addColorStop(1, "rgba(0,0,0,0)"); sx.fillStyle = sg; sx.fillRect(0, 0, 64, 64);
  SHADOW_TEX = mkTex(s);
}
/** Yere yatırılmış yumuşak temas gölgesi. */
export function blobShadow(w, d, opacity = 0.8) {
  textures();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: SHADOW_TEX, transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 1; return m;
}
function shellMaterial(h, len, cell) { // kürk kabuğu: gövde normali boyunca şişen, tellere göre delinen katman
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.25 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uH = { value: h }; s.uniforms.uLen = { value: len }; s.uniforms.uCell = { value: cell };
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float furLen; uniform float uH,uLen; varying vec3 vBind; varying float vFl;").replace("#include <begin_vertex>", "vBind = position; vFl = furLen; vec3 transformed = position + (normal*uH + vec3(0.,-.35,-.5)*uH*uH)*uLen*furLen;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uH,uCell; varying vec3 vBind; varying float vFl; float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}")
      .replace("#include <color_fragment>", "#include <color_fragment>\nvec3 q=vBind/uCell; vec3 ic=floor(q); float r=h13(ic); if(vFl<.06||r<uH*.85||length(fract(q)-.5)>.78*(1.-uH*.7)) discard; diffuseColor.rgb*=.62+.55*uH+.2*r;");
  };
  m.customProgramCacheKey = () => "fur-shell";
  return m;
}
const SPECIES = {};
const shellMats = {};
const species = (k) => (SPECIES[k] ||= buildSpecies(k === "dog" ? DOG : CAT));

/* ── canlı ── */
const ang = (y, z) => Math.atan2(z, y);
const POSES = { // y: kalça yüksekliği (ayakta=1), pitch: gövde eğimi, bend: göğüs farkı; f/h: ön/arka pati konumu
  stand: { y: 1, pitch: 0, bend: 0, neck: 0, head: 0, fz: 0, hz: 0, hock: 0, tail: [0.5, 0.25, 0, -0.2, -0.3, -0.3], wrap: 0 },
  sit: { y: 0.4, pitch: -0.86, bend: 0.1, neck: 0.35, head: 0.5, fz: 0.02, hz: 0.5, hock: 1, tail: [0.6, 0.35, 0.1, 0, 0, 0], wrap: 0.5 },
  lie: { y: 0.37, pitch: 0.02, bend: 0, neck: -0.12, head: 0.12, fz: 0.42, hz: 0.42, hock: 1, tail: [0.1, 0.05, 0, 0, 0, 0], wrap: 0.42 },
  sleep: { y: 0.345, pitch: 0.06, bend: 0.06, neck: 0.75, head: 0.05, fz: 0.4, hz: 0.42, hock: 1, tail: [0.12, 0.04, 0, 0, 0, 0], wrap: 0.62 },
  eat: { y: 0.96, pitch: 0.2, bend: 0.14, neck: 0.95, head: 0.1, fz: 0.1, hz: 0, hock: 0, tail: [0.2, 0.1, 0, 0, 0, 0], wrap: 0 },
  stretch: { y: 1.02, pitch: 0.5, bend: -0.08, neck: -0.55, head: -0.2, fz: 0.5, hz: -0.1, hock: 0, tail: [-0.9, -0.3, 0, 0.1, 0.2, 0.2], wrap: 0 },
};
export class Creature {
  constructor({ kind = "cat", coatName, eye, name, scale = 1, fur = 0, castShadow = false }) {
    textures();
    const sp = species(kind), S = sp.S; Object.assign(this, { kind, name, S, sp, scale });
    this.group = new THREE.Group(); this.group.scale.setScalar(scale); this.group.name = name;
    this.bones = sp.bones.map((b) => { const o = new THREE.Bone(); o.name = b.name; o.rotation.order = "YXZ"; return o; });
    sp.bones.forEach((b, i) => { const p = b.parent < 0 ? [0, 0, 0] : sp.bones[b.parent].p; this.bones[i].position.set(b.p[0] - p[0], b.p[1] - p[1], b.p[2] - p[2]); if (b.parent < 0) this.group.add(this.bones[i]); else this.bones[b.parent].add(this.bones[i]); });
    this.group.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(this.bones), geo = coat(sp, coatName);
    const mat = new THREE.MeshStandardMaterial({ map: FUR_TEX, bumpMap: FUR_TEX, bumpScale: 0.6, vertexColors: true, roughness: 0.92, envMapIntensity: 0.25 });
    this.mesh = new THREE.SkinnedMesh(geo, mat); this.mesh.castShadow = castShadow; this.group.add(this.mesh);
    this.mesh.bind(skeleton, this.group.matrixWorld); this.mesh.boundingSphere = geo.boundingSphere;
    this.shells = [];
    for (let i = 1; i <= fur; i++) {
      const s = new THREE.SkinnedMesh(geo, (shellMats[kind + i + "/" + fur] ||= shellMaterial(i / fur, S.fur, S.fur * 0.24))); this.group.add(s); s.bind(skeleton, this.group.matrixWorld); s.boundingSphere = geo.boundingSphere; this.shells.push(s);
    }
    this.b = Object.fromEntries(this.bones.map((o) => [o.name, o]));
    this.buildFace(coatName, eye || (S.dog ? "dog" : "cat"));
    const L = S.dog ? 1.15 : 0.56; this.shadow = blobShadow(L * 0.62, L, 0.85); this.shadow.rotation.z = 0; this.shadow.position.y = 0.006; this.group.add(this.shadow);
    this.hit = new THREE.Mesh(new THREE.SphereGeometry(S.dog ? 0.5 : 0.27, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); this.hit.position.set(0, S.dog ? 0.42 : 0.2, 0.05); this.group.add(this.hit);
    this.cur = structuredClone(POSES.stand); this.pose = "stand"; this.phase = Math.random(); this.speed = 0; this.t = Math.random() * 50; this.heading = 0; this.lookYaw = 0; this.lookPitch = 0; this.blink = 2; this.wag = 0; this.earT = 0;
  }
  buildFace(coatName, eye) {
    const S = this.S, h = this.b.head, o = S.J.head, at = (m, x, y, z) => { m.position.set(x, y - o[0], z - o[1]); h.add(m); return m; };
    const eyeMat = new THREE.MeshStandardMaterial({ map: EYE_TEX[eye], roughness: 0.05, envMapIntensity: 1.3, emissive: 0xffffff, emissiveMap: EYE_TEX[eye], emissiveIntensity: 0.12 });
    const eg = new THREE.SphereGeometry(S.eye.r, 18, 14); eg.rotateY(-Math.PI / 2); // doku ortası +z'ye baksın
    { const U = eg.attributes.uv, P = eg.attributes.position; for (let i = 0; i < U.count; i++) U.setXY(i, 0.5 + P.getX(i) / S.eye.r * 0.52, 0.5 + P.getY(i) / S.eye.r * 0.52); }
    this.eyes = [1, -1].map((s) => { const e = at(new THREE.Mesh(eg, eyeMat), s * S.eye.x, S.eye.y, S.eye.z); e.rotation.y = s * (S.dog ? 0.35 : 0.3); return e; });
    const C = COATS[coatName], furC = (x, y, z) => new THREE.Color().fromArray(C(x, y, z, S));
    const lidMat = new THREE.MeshStandardMaterial({ color: furC(S.eye.x, S.eye.y + 0.01, S.eye.z).multiplyScalar(0.7), roughness: 0.95, side: THREE.DoubleSide });
    this.lids = this.eyes.map((e) => { const l = new THREE.Mesh(new THREE.SphereGeometry(S.eye.r * 1.09, 14, 8, 0, TAU, 0, Math.PI / 2), lidMat); l.position.copy(e.position); l.rotation.set(-0.95, e.rotation.y, 0, "YXZ"); h.add(l); return l; });
    const nose = at(new THREE.Mesh(new THREE.SphereGeometry(S.nose[2], 12, 8), new THREE.MeshStandardMaterial({ color: lin(S.dog ? "#0c0a0a" : "#b5626a"), roughness: 0.3, envMapIntensity: 0.8 })), 0, S.nose[0], S.nose[1]); nose.scale.set(1.35, 0.9, 0.8);
    // kulaklar: içe kıvrık üçgen yüzey
    const ew = S.dog ? 0.085 : 0.044, eh = S.dog ? 0.11 : 0.052, g = new THREE.BufferGeometry(), P = [], I = [], N = 8, M = 8;
    for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const v = j / M, u = i / N * 2 - 1, w = ew * 0.5 * Math.pow(1 - v, 0.72) * (1 - 0.1 * v) + 0.0012; P.push(u * w, v * eh, -0.011 * (S.dog ? 1.8 : 1) * (1 - u * u) * (1 - v * 0.6)); }
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; I.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1); }
    g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    const outer = new THREE.MeshStandardMaterial({ color: S.dog ? lin("#2a1c12") : furC(0.03, S.J.head[0] + 0.05, 0.2), roughness: 0.95, side: THREE.BackSide }), inner = new THREE.MeshStandardMaterial({ color: lin(S.dog ? "#6b4632" : "#c98d86"), roughness: 0.9 });
    this.ears = [1, -1].map((s) => {
      const e = new THREE.Group(); e.add(new THREE.Mesh(g, outer), new THREE.Mesh(g, inner));
      if (S.dog) { at(e, s * 0.06, 0.757, 0.372);
        const Y = new THREE.Vector3(s * 0.62, -0.76, 0.22).normalize(), Z = new THREE.Vector3(-s * 0.76, -0.62, 0.1), X = new THREE.Vector3().crossVectors(Y, Z).normalize(); Z.crossVectors(X, Y);
        e.setRotationFromMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); } else { at(e, s * 0.029, 0.346, 0.208); e.rotation.set(-0.08, s * 0.38, -s * 0.3); }
      e.userData.r = e.rotation.clone(); return e;
    });
    if (S.dog) { // belediyenin kulak küpesi ve tasma
      const tag = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.005, 12), new THREE.MeshStandardMaterial({ color: lin("#ffcf2e"), roughness: 0.4 })); tag.rotation.x = Math.PI / 2; tag.position.set(0, 0.05, 0.004); this.ears[0].add(tag);
    } else {
      const w = [], r = rng(3); for (const s of [1, -1]) for (let i = 0; i < 6; i++) { const y = 0.293 - o[0] + (i % 3) * 0.003, a = r.range(-0.012, 0.016), z = 0.267 - o[1]; const p0 = [s * 0.018, y, z], p1 = [s * 0.045, y + a * 0.6 + 0.002, z - 0.002], p2 = [s * 0.072, y + a, z - 0.014]; w.push(...p0, ...p1, ...p1, ...p2); }
      h.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(w, 3)), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 })));
    }
  }
  /** Tek bacak: gövdedeki eklemden pati hedefine; parentRot = üst kemiğin toplam eğimi. */
  leg(prefix, side, root, toe, meta, parentRot, dir) {
    const J = this.S.J, k = prefix, u0 = J[k + "u"], l0 = J[k + "l"], p0 = J[k + "p"], t0 = J[k + "t"];
    const L1 = Math.hypot(l0[0] - u0[0], l0[1] - u0[1]), L2 = Math.hypot(p0[0] - l0[0], p0[1] - l0[1]);
    const py = toe[0] + meta[0], pz = toe[1] + meta[1]; let dy = py - root[0], dz = pz - root[1], D = Math.hypot(dy, dz); const mx = (L1 + L2) * 0.995; if (D > mx) D = mx;
    D = Math.max(D, Math.abs(L1 - L2) * 1.05);
    const base = ang(dy, dz), A = Math.acos(clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1));
    const a1 = base + dir * A, ky = root[0] + Math.cos(a1) * L1, kz = root[1] + Math.sin(a1) * L1, a2 = ang(py - ky, pz - kz), a3 = ang(-meta[0], -meta[1]);
    const r1 = a1 - ang(l0[0] - u0[0], l0[1] - u0[1]), r2 = a2 - ang(p0[0] - l0[0], p0[1] - l0[1]), r3 = a3 - ang(t0[0] - p0[0], t0[1] - p0[1]);
    this.b[k + "u" + side].rotation.x = r1 - parentRot; this.b[k + "l" + side].rotation.x = r2 - r1; this.b[k + "p" + side].rotation.x = r3 - r2;
  }
  update(dt, camPos) {
    this.t += dt; const S = this.S, J = S.J, b = this.b, c = this.cur, T = POSES[this.pose], t = this.t;
    const k = 1 - Math.exp(-dt * 5);
    for (const q of ["y", "pitch", "bend", "neck", "head", "fz", "hz", "hock", "wrap"]) c[q] = lerp(c[q], T[q], k);
    for (let i = 0; i < 6; i++) c.tail[i] = lerp(c.tail[i], T.tail[i], k);
    const H = J.hips[0], moving = this.speed > 0.02, stride = this.speed / this.scale * (S.dog ? 0.42 : 0.3), freq = moving ? 1 / (S.dog ? 0.72 : 0.52) * (this.speed / this.scale > (S.dog ? 1.3 : 0.7) ? 1.35 : 1) : 0;
    this.phase = (this.phase + dt * freq) % 1;
    const bob = moving ? Math.sin(this.phase * TAU * 2) * H * 0.012 : 0, breath = Math.sin(t * (this.pose === "sleep" ? 1.6 : 2.6)) * (moving ? 0 : 0.008);
    // omurga
    const r0 = c.pitch, r1 = c.pitch + c.bend * 0.5, r2 = c.pitch + c.bend;
    const hy = H * c.y + bob, hz = J.hips[1] + (c.y < 0.7 ? (1 - c.y) * 0.02 : 0);
    b.hips.position.set(0, hy, hz); b.hips.rotation.x = r0; b.spine.rotation.x = r1 - r0; b.chest.rotation.x = r2 - r1; b.chest.scale.setScalar(1 + breath);
    const step = (P, a, d, r) => { const y = d[0] - a[0], z = d[1] - a[1]; return [P[0] + y * Math.cos(r) - z * Math.sin(r), P[1] + y * Math.sin(r) + z * Math.cos(r)]; };
    const hp = [hy, hz], sp = step(hp, J.hips, J.spine, r0), ch = step(sp, J.spine, J.chest, r1);
    const fr = step(ch, J.chest, J.fu, r2), hr = step(hp, J.hips, J.hu, r0);
    // patiler
    const Lf = J.fu[0], gait = { hL: 0, fL: 0.25, hR: 0.5, fR: 0.75 };
    for (const s of ["L", "R"]) {
      let oz = 0, oy = 0, Oz = 0, Oy = 0;
      if (moving) {
        const cyc = (g) => { const p = (this.phase + g) % 1, st = 0.6, A = Math.min(stride, Lf * 0.55); return p < st ? [lerp(A, -A, p / st), 0] : [lerp(-A, A, sstep(0, 1, (p - st) / (1 - st))), Math.sin((p - st) / (1 - st) * Math.PI) * Lf * 0.2]; };
        [oz, oy] = cyc(gait["f" + s]); [Oz, Oy] = cyc(gait["h" + s]);
      }
      const sit = c.hock, low = clamp((0.7 - c.y) / 0.3, 0, 1), up = -clamp(c.pitch / 0.86, -1, 0);
      const fzT = lerp(J.ft[1], fr[1] + (J.ft[1] - J.fu[1]) , 0.92) + c.fz * Lf + oz, hzT = lerp(J.ht[1], hr[1], sit * 0.9) + c.hz * J.hu[0] + Oz;
      const mf = [J.fp[0] - J.ft[0], J.fp[1] - J.ft[1]], flat = low * (1 - up); // yatarken bilek yere iner
      const m1 = [lerp(mf[0], mf[0] * 0.25, flat) + oy * 0.1, lerp(mf[1], mf[1] * 1.6, flat) - oy * 0.4], mh = [J.hp[0] - J.ht[0], J.hp[1] - J.ht[1]], ml = Math.hypot(...mh);
      const m2 = [lerp(mh[0], ml * 0.16, sit) + Oy * 0.2, lerp(mh[1], -ml * 0.98, sit) - Oy * 0.4];
      this.leg("f", s, fr, [J.ft[0] + oy, fzT], m1, r2, -1); this.leg("h", s, hr, [J.ht[0] + Oy, hzT], m2, r0, 1);
    }
    // baş: yakındaysa ziyaretçiye bakar
    let ly = 0, lp = 0;
    if (camPos && this.pose !== "sleep" && this.pose !== "eat") {
      const dx = camPos.x - this.group.position.x, dz = camPos.z - this.group.position.z, d = Math.hypot(dx, dz);
      if (d < 5) { let a = Math.atan2(dx, dz) - this.group.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) < 1.9) { ly = clamp(a, -1.15, 1.15); lp = -clamp(Math.atan2(camPos.y - (this.group.position.y + J.head[0] * this.scale * c.y), d), -0.2, 0.75); } }
      else if (!moving) ly = Math.sin(t * 0.31) * Math.sin(t * 0.17) * 0.8;
    }
    this.lookYaw = damp(this.lookYaw, ly, 4, dt); this.lookPitch = damp(this.lookPitch, lp, 4, dt);
    b.neck.rotation.set(c.neck + this.lookPitch * 0.35 + (this.pose === "eat" ? Math.sin(t * 9) * 0.03 : 0), this.lookYaw * 0.4, 0);
    b.head.rotation.set(c.head + this.lookPitch * 0.55, this.lookYaw * 0.6, Math.sin(t * 0.6) * 0.05);
    if (moving) { b.hips.rotation.y = Math.sin(this.phase * TAU) * 0.05; b.chest.rotation.y = -Math.sin(this.phase * TAU) * 0.07; } else { b.hips.rotation.y = damp(b.hips.rotation.y, 0, 5, dt); b.chest.rotation.y = damp(b.chest.rotation.y, 0, 5, dt); }
    // kuyruk: kalça eğimini geri alıp dünyaya göre kıvrılır
    this.wagA = damp(this.wagA || 0, this.wag, 4, dt);
    const lift = moving && !S.dog ? 0.5 : S.dog && (moving || this.wag > 0) ? 0.75 : 0;
    for (let i = 0; i < TAIL_N; i++) {
      const droop = this.pose === "sit" ? (i === 0 ? -r0 : 0) : -r0 * (i === 0 ? 1 : 0), side = c.wrap * (i > 0 ? 1 : 0.6);
      const x = -(-c.tail[i]) * -0.8;
      b["t" + i].rotation.set(droop + (c.y < 0.7 && this.pose !== "stand" ? (i === 0 ? -0.42 : i === 1 ? 0.42 : 0) : x + lift * (i < 3 ? 0.42 : S.dog ? 0.3 : -0.18)), side + Math.sin(t * (S.dog ? 11 : 1.7) - i * 0.6) * (S.dog ? this.wagA * 0.32 : 0.1 + i * 0.02 + this.wagA * 0.1), 0);
    }
    // göz kırpma ve kulak seğirmesi
    this.blink -= dt; if (this.blink < -0.16) this.blink = 1.5 + Math.random() * 4;
    const closed = this.pose === "sleep" ? 1 : this.happy > 0 ? 0.82 : this.blink < 0 ? 1 : 0; this.lid = damp(this.lid || 0, closed, 22, dt);
    this.lids.forEach((l) => (l.rotation.x = lerp(-0.95, 1.45, this.lid)));
    if (Math.random() < dt * 0.25) this.earT = 1; this.earT = Math.max(0, this.earT - dt * 4);
    this.ears.forEach((e, i) => (e.rotation.z = e.userData.r.z + (i === 0 ? Math.sin(this.earT * 12) * this.earT * 0.25 : 0)));
    if (this.happy > 0) this.happy -= dt;
    if (this.shells.length && camPos) { const near = camPos.distanceToSquared(this.group.position) < (this.S.dog ? 30 : 14); for (const s of this.shells) s.visible = near && !this.noFur; }
  }
  /** Hedefe yürü; vardığında true döner. */
  goTo(x, z, speed, dt, stop = 0.15) {
    const p = this.group.position, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
    if (d < stop) { this.speed = damp(this.speed, 0, 10, dt); if (this.speed < 0.03) this.speed = 0; return true; }
    const a = Math.atan2(dx, dz); let e = Math.atan2(Math.sin(a - this.group.rotation.y), Math.cos(a - this.group.rotation.y));
    this.group.rotation.y += clamp(e, -3.2 * dt, 3.2 * dt);
    this.pose = "stand"; this.speed = damp(this.speed, speed * (Math.abs(e) > 0.9 ? 0.35 : 1) * (this.cur.y > 0.85 ? 1 : 0), 5, dt);
    p.x += Math.sin(this.group.rotation.y) * this.speed * dt; p.z += Math.cos(this.group.rotation.y) * this.speed * dt;
    return false;
  }
}

/* ── güvercinler: üç InstancedMesh (gövde, sol/sağ kanat) ── */
export class Pigeons {
  constructor(n, cx, cz, R, groundY) {
    Object.assign(this, { n, cx, cz, R, groundY }); this.group = new THREE.Group();
    const prof = [[0.001, -0.15], [0.018, -0.13], [0.024, -0.09], [0.046, -0.045], [0.054, 0], [0.046, 0.045], [0.029, 0.078], [0.02, 0.095]].map(([r, y]) => new THREE.Vector2(r, y));
    const parts = [], B = new THREE.LatheGeometry(prof, 12); B.rotateX(Math.PI / 2 - 0.25); B.translate(0, 0.095, 0);
    const paint = (g, f) => { const P = g.attributes.position, c = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) c.set(lin(f(P.getX(i), P.getY(i), P.getZ(i))).toArray(), i * 3); g.setAttribute("color", new THREE.BufferAttribute(c, 3)); return g; };
    parts.push(paint(B, (x, y, z) => (z > 0.055 ? "#3f6a5c" : z < -0.11 ? "#23262e" : "#7d8596")));
    const hd = new THREE.SphereGeometry(0.023, 10, 8); hd.translate(0, 0.152, 0.095); parts.push(paint(hd, () => "#4d5566"));
    const nk = new THREE.CylinderGeometry(0.019, 0.032, 0.06, 10); nk.rotateX(0.35); nk.translate(0, 0.13, 0.082); parts.push(paint(nk, (x, y) => (y > 0.13 ? "#4a4f74" : "#3f7a64")));
    const bk = new THREE.ConeGeometry(0.006, 0.022, 6); bk.rotateX(Math.PI / 2); bk.translate(0, 0.149, 0.125); parts.push(paint(bk, () => "#cfc6b8"));
    for (const s of [1, -1]) { const l = new THREE.CylinderGeometry(0.003, 0.003, 0.05, 5); l.translate(s * 0.017, 0.025, 0.005); parts.push(paint(l, () => "#c0504a")); }
    const flat = parts.map((g) => g.toNonIndexed()), tot = flat.reduce((a, g) => a + g.attributes.position.count, 0), body = new THREE.BufferGeometry();
    for (const k of ["position", "normal", "color"]) { const a = new Float32Array(tot * 3); let o = 0; flat.forEach((g) => { a.set(g.attributes[k].array, o); o += g.attributes[k].array.length; }); body.setAttribute(k, new THREE.BufferAttribute(a, 3)); }
    const wing = (s) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.045, s * 0.09, 0.008, 0.05, s * 0.2, 0, -0.02, 0, 0, -0.06, s * 0.1, 0, -0.065], 3)); g.setIndex([0, 1, 3, 1, 4, 3, 1, 2, 4]); g.computeVertexNormals(); return paint(g, (x) => (Math.abs(x) > 0.15 ? "#2a2d36" : "#9aa2b2")); };
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide, envMapIntensity: 0.4 });
    this.meshes = [body, wing(1), wing(-1)].map((g) => { const m = new THREE.InstancedMesh(g, mat, n); m.frustumCulled = false; this.group.add(m); return m; });
    this.birds = Array.from({ length: n }, () => ({ p: this.spot(), a: Math.random() * TAU, t: Math.random() * 3, st: "peck", v: new THREE.Vector3(), ph: Math.random() * 9 }));
    this.o = new THREE.Object3D(); this.w = new THREE.Object3D(); this.o.add(this.w); this.o.rotation.order = "YXZ";
  }
  spot() { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * this.R; return new THREE.Vector3(this.cx + Math.cos(a) * r, this.groundY, this.cz + Math.sin(a) * r * 0.6); }
  scare() { let any = false; for (const b of this.birds) if (b.st === "peck") { b.st = "fly"; b.t = 0; b.home = this.spot(); b.dur = 7 + Math.random() * 5; b.from = b.p.clone(); b.ang = Math.random() * TAU; b.rad = 5 + Math.random() * 4; b.top = 5 + Math.random() * 4; any = true; } return any; }
  /** near: ürkütebilecek konumlar. Havalanma olursa true. */
  update(dt, t, near) {
    let flew = false; const v = new THREE.Vector3();
    for (const n of near) if (this.birds.some((b) => b.st === "peck" && b.p.distanceToSquared(v.set(n.x, b.p.y, n.z)) < n.r * n.r)) flew = this.scare() || flew;
    this.birds.forEach((b, i) => {
      b.t += dt; let flap = 0, pitch = 0;
      if (b.st === "peck") {
        const c = (t * 0.5 + b.ph) % 4;
        if (c < 1.6) pitch = Math.max(0, Math.sin(c * 12)) * 0.85;
        else if (c < 2.8) { b.p.x += Math.sin(b.a) * 0.13 * dt; b.p.z += Math.cos(b.a) * 0.13 * dt; if (Math.hypot(b.p.x - this.cx, b.p.z - this.cz) > this.R) b.a = Math.atan2(this.cx - b.p.x, this.cz - b.p.z); }
        else b.a += Math.sin(b.ph * 7 + t) * dt;
      } else {
        const u = Math.min(1, b.t / b.dur), s = u * u * (3 - 2 * u), e = Math.sin(u * Math.PI), an = b.ang + u * TAU * 1.6, px = b.p.x, pz = b.p.z, py = b.p.y;
        b.p.set(lerp(b.from.x, b.home.x, s) + Math.cos(an) * b.rad * e, this.groundY + Math.pow(e, 0.6) * b.top, lerp(b.from.z, b.home.z, s) + Math.sin(an) * b.rad * e);
        b.a = Math.atan2(b.p.x - px, b.p.z - pz); pitch = clamp(-(b.p.y - py) / Math.max(dt, 0.004) * 0.12, -0.7, 0.4); flap = Math.sin(t * 38 + b.ph) * (u > 0.45 && u < 0.7 ? 0.35 : 1);
        if (u >= 1) { b.st = "peck"; b.p.y = this.groundY; b.t = 0; }
      }
      this.o.position.copy(b.p); this.o.rotation.set(pitch, b.a, 0); this.o.updateMatrix(); this.meshes[0].setMatrixAt(i, this.o.matrix);
      for (const s of [1, -1]) { // yerdeyken kanat gövdeye katlanır
        if (b.st === "fly") { this.w.position.set(s * 0.03, 0.12, 0); this.w.rotation.set(0, 0, s * flap * 0.95, "XYZ"); this.w.scale.set(1.15, 1, 1.1); } else { this.w.position.set(s * 0.034, 0.128, 0.035); this.w.rotation.set(0.12, s * 1.5, -s * 0.05, "ZYX"); this.w.scale.set(0.8, 1, 0.55); }
        this.w.updateMatrix(); this.w.matrix.premultiply(this.o.matrix); this.meshes[s > 0 ? 1 : 2].setMatrixAt(i, this.w.matrix);
      }
    });
    this.meshes.forEach((m) => (m.instanceMatrix.needsUpdate = true));
    return flew;
  }
}
