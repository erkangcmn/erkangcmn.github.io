// Tek parça gövde derisi: gövde ızgarası, boyun ve kuyruk halkaları, ayak ve baş için ince ızgaralar,
// çene, göz kapakları ve kanat kemikleri aynı ağda toplanır.
import * as THREE from "three";
import { BONES, EYE, EYE_R, H, HEAD, HEAD as HP, HS, ID, LIMBS, LIMB_OF, NODE, SCALES_HALF, WING, curveAt, jawPrims, prims, trunk, trunkParam, trunkWeights } from "./anatomy";
import { Buf, smoothPath, tube } from "./buffers";
import { Field, type V3, clamp, lerp, sstep, surfaceNets } from "./field";

export const field = new Field(prims);
/** Bacaksız gövde: eyer ve kolan buna oturur. */
export const torsoField = new Field(prims.filter((p) => LIMB_OF[p.bone] < 0));
const jawField = new Field(jawPrims);

const hash = (x: number, y: number, z: number) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 ^ 0x5bd1e995); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
export function noise(x: number, y: number, z: number) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = sstep(0, 1, x - i), v = sstep(0, 1, y - j), w = sstep(0, 1, z - k), L = (c: number) => lerp(lerp(hash(i, j, k + c), hash(i + 1, j, k + c), u), lerp(hash(i, j + 1, k + c), hash(i + 1, j + 1, k + c), u), v);
  return lerp(L(0), L(1), w);
}
const BACK: V3 = [0.006, 0.012, 0.015], FLANK: V3 = [0.0085, 0.027, 0.031], BELLY: V3 = [0.2, 0.078, 0.032], COPPER: V3 = [0.15, 0.046, 0.016], DARK: V3 = [0.008, 0.0085, 0.0105], MOUTH: V3 = [0.075, 0.012, 0.011];
const mix = (o: V3, c: V3, t: number) => { o[0] += (c[0] - o[0]) * t; o[1] += (c[1] - o[1]) * t; o[2] += (c[2] - o[2]) * t; };

/** Bölgeye göre deri rengi: sırt koyu, yan petrol, karın bakır; sırttan inen düzensiz bantlar. */
function skinColor(out: V3, x: number, y: number, z: number, u: number, ang: number, limb: number, limbT: number) {
  const a = ang / Math.PI, n = noise(x * 2.3 + 9, y * 2.3, z * 2.3), n2 = noise(x * 7, y * 7 + 3, z * 7);
  out[0] = FLANK[0]; out[1] = FLANK[1]; out[2] = FLANK[2];
  const back = sstep(0.42 + (n - 0.5) * 0.24, 0.12, a), band = sstep(0.5, 0.75, Math.sin(u * 7.2 + n * 3.5) * 0.5 + 0.5) * sstep(0.62, 0.35, a);
  mix(out, BACK, Math.max(back * 0.92, band * 0.72) * (1 - limb * 0.5));
  mix(out, COPPER, sstep(0.5, 0.68, a + (n - 0.5) * 0.18) * 0.42 * (1 - limb));
  mix(out, BELLY, sstep(0.66, 0.8, a + (n2 - 0.5) * 0.05) * (1 - limb));
  if (limb > 0) mix(out, DARK, limb * sstep(0.35, 0.95, limbT) * 0.85);
  const g = 0.78 + n2 * 0.44; out[0] *= g; out[1] *= g; out[2] *= g;
}

const list = new Int32Array(field.n), dense = new Float64Array(BONES.length), tw = [0, 0, 0], ws: number[] = [], col: V3 = [0, 0, 0], nrm: V3 = [0, 0, 0], ext = new Float64Array(8);
const limbUv = { ang: 0, v: 0, t: 0 };
function limbParam(l: number, x: number, y: number, z: number) {
  const L = LIMBS[l]; let best = 1e9, acc = 0, total = 0;
  for (let i = 0; i + 1 < L.pts.length; i++) {
    const a = L.pts[i], b = L.pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const raw = ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (len * len), t = clamp(raw, 0, 1), ex = x - a[0] - dx * t, ey = y - a[1] - dy * t, ez = z - a[2] - dz * t, d = ex * ex + ey * ey + ez * ez;
    if (d < best) { best = d; const fw = (ez * -dy + ey * dz) / Math.sqrt(dy * dy + dz * dz); limbUv.ang = Math.atan2(Math.abs(ex), fw); limbUv.v = acc + clamp(raw, -0.4, 1.4) * len; }
    acc += len;
  }
  total = acc; limbUv.t = limbUv.v / total; limbUv.v *= 11 / (Math.PI * L.r);
}

/** Alanın yüzeyindeki noktayı normal, renk, pul koordinatı, ortam gölgesi ve kemik ağırlıklarıyla ekler. */
function emit(buf: Buf, F: Field, x: number, y: number, z: number, reach: number, e: number, jaw = false): number {
  const n = F.cullCell(x, y, z, 0.17, list);
  // dört noktalı gradyan
  const a = F.at(x + e, y - e, z - e, list, n), b = F.at(x - e, y - e, z + e, list, n), c = F.at(x - e, y + e, z - e, list, n), d = F.at(x + e, y + e, z + e, list, n);
  nrm[0] = a - b - c + d; nrm[1] = -a - b + c + d; nrm[2] = -a + b - c + d; if (x === 0) nrm[0] = 0;
  const l = Math.sqrt(nrm[0] * nrm[0] + nrm[1] * nrm[1] + nrm[2] * nrm[2]) || 1; nrm[0] /= l; nrm[1] /= l; nrm[2] /= l;
  const o1 = reach < 0.06 ? 0.05 : 0.13, o2 = o1 * 2.6, A1 = F.at(x + nrm[0] * o1, y + nrm[1] * o1, z + nrm[2] * o1, list, n) / o1, A2 = F.at(x + nrm[0] * o2, y + nrm[1] * o2, z + nrm[2] * o2, list, n) / o2;
  const ao = clamp(0.12 + 0.44 * A1 + 0.5 * A2, 0.12, 1);
  trunkParam(x, y, z); const u = trunk.u, ang = trunk.ang, vT = trunk.v;
  ws.length = 0; let limb = 0, limbT = 0, vL = 0, uL = 0;
  if (jaw) ws.push(ID.jaw, 1);
  else {
    dense.fill(9); let dT = 9, dL = 9, bl = -1;
    for (let q = 0; q < n; q++) { const i = list[q]; if (F.cut[i]) continue; const p = F.dist[i], bn = F.bone[i]; if (LIMB_OF[bn] < 0) dT = Math.min(dT, p); else { if (p < dense[bn]) dense[bn] = p; if (p < dL) { dL = p; bl = LIMB_OF[bn]; } } }
    const m = Math.min(dT, dL), wT = Math.exp(-(dT - m) / reach) + (x < 0.3 ? 1e-3 : 0), fade = sstep(0.02, 0.3, x); let sL = 0;
    if (bl >= 0) for (const lb of LIMBS) for (const bn of lb.bones) if (dense[bn] < 8) { const w = Math.exp(-(dense[bn] - m) / reach) * fade; ws.push(bn, w); sL += w; }
    trunkWeights(u, tw);
    const rib = 0.6 * Math.exp(-(((z - 0.05) / 0.75) ** 2)) * sstep(0.12, 0.5, ang / Math.PI) * (y < 2.9 ? 1 : 0);
    ws.push(tw[0], wT * (1 - tw[2]) * (1 - rib), tw[1], wT * tw[2] * (1 - rib), ID.breath, wT * rib);
    if (bl >= 0) { limb = sstep(0.3, 0.7, sL / (sL + wT)); limbParam(bl, x, y, z); uL = (limbUv.ang / Math.PI) * 11; vL = -limbUv.v; limbT = limbUv.t; }
  }
  skinColor(col, x, y, z, u, ang, limb, limbT);
  let nose = 0, detail = 1, belly = sstep(0.7, 0.78, ang / Math.PI) * (1 - limb) * (u < NODE.head - 0.3 ? 1 : 0) * sstep(1, 4, u);
  if (u > NODE.head - 0.4 || jaw) { // baş: göz çevresi, dudak ve ağız içi
    const hx = x / HS, hy = (y - HP[1]) / HS, hz = (z - HP[2]) / HS, ed = Math.hypot(hx - EYE[0], hy - EYE[1], hz - EYE[2]);
    mix(col, DARK, sstep(0.17, 0.09, ed) * 0.9); mix(col, COPPER, sstep(0.05, 0.0, Math.abs(ed - 0.19)) * 0.5 * (hy < EYE[1] + 0.05 ? 1 : 0));
    if (hz > 0.25) { const lip = Math.abs(hy + 0.105); mix(col, COPPER, sstep(0.09, 0.03, lip) * 0.5 * (jaw ? 0.8 : 1)); }
    const inner = jaw ? sstep(0.4, 0.8, nrm[1]) * (hz > 0.15 ? 1 : 0) : sstep(-0.4, -0.8, nrm[1]) * (hz > 0.4 && hy < -0.09 ? 1 : 0);
    mix(col, MOUTH, inner); detail *= 1 - inner * 0.8; detail *= 1 - 0.6 * sstep(0.12, 0.08, ed); if (hz > 0.8) { uL = hx * 34; vL = hy * 34; nose = sstep(0.3, 0.7, nrm[2]) * sstep(0.98, 1.1, hz); } mix(col, DARK, sstep(1.0, 1.25, hz) * 0.25); mix(col, DARK, 0.9 * sstep(0.042, 0.022, Math.hypot(hx - 0.1, hy - 0.056, (hz - 1.235) * 0.6)));
    if (jaw) belly *= 1 - inner;
  }
  const f = SCALES_HALF / Math.PI; ext[0] = ang * f; ext[1] = vT; ext[2] = uL; ext[3] = vL; ext[4] = Math.max(limb, nose); ext[5] = belly; ext[6] = detail; ext[7] = ao;
  return buf.vert([x, y, z], nrm, col, ext, ws);
}
function grid(buf: Buf, F: Field, min: V3, max: V3, h: number, reach: number, jaw = false) {
  const v0 = buf.count, i0 = buf.idx.length, m = surfaceNets(F, min, max, h);
  for (let i = 0; i < m.pos.length; i += 3) emit(buf, F, m.pos[i], m.pos[i + 1], m.pos[i + 2], reach, h * 0.3, jaw);
  for (const i of m.idx) buf.idx.push(i + v0);
  buf.mirror(v0, i0);
}
/** Eksene dik halkaları alan yüzeyine oturtur. */
const castList = new Int32Array(field.n); let castN = 0, castU = NaN, castF: Field | null = null;
export function castRadius(u: number, ang: number, out: V3, F: Field = field) {
  const t = curveAt(u), s = Math.sin(ang), c = Math.cos(ang), dy = t.tz * c, dz = -t.ty * c, oy = t.y, oz = t.z; let r = t.r * 0.3; if (castU !== u || castF !== F) { castN = F.cull(0, oy, oz, t.r * 1.7, castList); castU = u; castF = F; }
  for (let i = 0; i < 24; i++) { const d = F.at(s * r, oy + dy * r, oz + dz * r, castList, castN); r -= d; if (Math.abs(d) < 4e-4) break; }
  out[0] = s * r; out[1] = oy + dy * r; out[2] = oz + dz * r; return r;
}
function loft(buf: Buf, u0: number, u1: number, rings: number, half: number, reach: number) {
  const v0 = buf.count, i0 = buf.idx.length, p: V3 = [0, 0, 0];
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= half; j++) { castRadius(lerp(u0, u1, i / rings), (j / half) * Math.PI, p); if (j === 0 || j === half) p[0] = 0; emit(buf, field, p[0], p[1], p[2], reach, 0.012); }
  for (let i = 0; i < rings; i++) for (let j = 0; j < half; j++) { const a = v0 + i * (half + 1) + j, b = a + 1, c = a + half + 1, d = c + 1; if (u1 > u0) buf.idx.push(a, c, b, b, c, d); else buf.idx.push(a, b, c, b, d, c); }
  buf.mirror(v0, i0);
}

/** Göz kapağının dönme ekseni (sol göz). */
export const LID_FWD = new THREE.Vector3(0.87, 0.06, 0.49).normalize();
export const LID_AXIS = new THREE.Vector3(0, 1, 0).cross(LID_FWD).normalize().applyAxisAngle(LID_FWD, 0.34);
function lids(buf: Buf) {
  const v0 = buf.count, i0 = buf.idx.length, c = H(...EYE), up = new THREE.Vector3().crossVectors(LID_FWD, LID_AXIS), v = new THREE.Vector3();
  for (const g of [1, -1]) {
    const o = buf.count, N = 9, M = 5, R = EYE_R * (g > 0 ? 1.12 : 1.07);
    for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
      const th = (j / M) * 1.45, ph = lerp(-1.6, 1.6, i / N), edge = j === 0 ? 0.985 : 1; // kapak: bakış ekseninden yukarı (ya da aşağı) doğru yarım kubbe
      v.set(0, 0, 0).addScaledVector(LID_FWD, Math.cos(th) * Math.cos(ph)).addScaledVector(LID_AXIS, Math.cos(th) * Math.sin(ph)).addScaledVector(up, g * Math.sin(th));
      const ridge = 0.6 + 0.4 * Math.sin(j * 2.2);
      buf.vert([c[0] + v.x * R * edge, c[1] + v.y * R * edge, c[2] + v.z * R * edge], [v.x, v.y, v.z], j === 0 ? [0.12, 0.05, 0.025] : [0.008 + 0.006 * ridge, 0.018 * ridge + 0.004, 0.02 * ridge + 0.004], [i * 0.8, j * 0.8, i * 0.8, j * 0.8, 1, 0, 0.6, 0.85], [g > 0 ? ID.luL : ID.llL, 1]);
    }
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = o + j * (N + 1) + i, b = a + 1, d = a + N + 1, e = d + 1; if (g > 0) buf.idx.push(a, b, d, b, e, d); else buf.idx.push(a, d, b, b, d, e); }
  }
  buf.mirror(v0, i0);
}

/** Kanat kolu ve parmakları. */
export const fingerPath = (i: number, n: number) => smoothPath([WING.w, WING.f[i].m, WING.f[i].t], n);
function wingArms(buf: Buf) {
  const v0 = buf.count, i0 = buf.idx.length, { s, e, w } = WING;
  const arm = (path: V3[], r: (t: number) => number, sides: number, dark: number, wt: (t: number) => number[]) => tube(path, r, sides, [0, 1, 0], 1, 1, (v) => {
    const a = v.ang > Math.PI ? Math.PI * 2 - v.ang : v.ang; skinColor(col, ...v.p, v.len * 1.7, a * 0.9 + 0.1, 0, 0); mix(col, DARK, dark * (0.45 + 0.4 * v.t));
    const k = 9 / (Math.PI * Math.max(0.05, r(0.5)));
    return buf.vert(v.p, v.n, col, [0, 0, (a / Math.PI) * 9, -v.len * k, 1, 0, 0.9, 0.55 + 0.45 * Math.cos(a) * 0.5 + 0.2], wt(v.t));
  }, buf.idx);
  const bump = (t: number, c: number, q: number) => Math.exp(-(((t - c) / q) ** 2));
  const root: V3 = [0.12, 2.4, 0.5], up2: V3 = [lerp(s[0], e[0], 0.5), lerp(s[1], e[1], 0.5) + 0.03, lerp(s[2], e[2], 0.5) + 0.05], lo: V3 = [lerp(e[0], w[0], 0.4), lerp(e[1], w[1], 0.4) + 0.02, lerp(e[2], w[2], 0.4)];
  arm(smoothPath([root, s, up2, e, lo, w], 26), (t) => lerp(0.24, 0.085, Math.pow(t, 0.8)) + 0.05 * bump(t, 0.3, 0.12) + 0.03 * bump(t, 0.5, 0.05) + 0.045 * bump(t, 0.68, 0.1) + 0.035 * bump(t, 1, 0.05), 12, 0.15, (t) => {
    const x = t * 5, a = sstep(0.7, 1.5, x), b = sstep(2.55, 3.45, x); return [ID.chest, 1 - a, ID.wuL, a * (1 - b), ID.wlL, a * b];
  });
  WING.f.forEach((_, i) => arm(fingerPath(i, 14), (t) => lerp(0.07 - i * 0.004, 0.012, Math.pow(t, 0.75)) + 0.02 * bump(t, 0.5, 0.045) + 0.02 * bump(t, 0, 0.05), 7, 0.5, (t) => { const b = sstep(0.42, 0.58, t), a = sstep(0, 0.04, t); return [ID.wlL, 1 - a, ID[`w${i}aL`], a * (1 - b), ID[`w${i}bL`], a * b]; }));
  buf.mirror(v0, i0);
}

export function buildBody(level: number): THREE.BufferGeometry {
  const buf = new Buf(8), q = level === 0 ? 1.4 : level === 2 ? 0.88 : 1;
  grid(buf, field, [0, 0.5, -2.86], [1.3, 3.05, 2.18], 0.067 * q, 0.1);
  grid(buf, field, [0.45, -0.03, 0.58], [1.3, 0.56, 1.66], 0.038 * q, 0.035); grid(buf, field, [0.45, -0.03, -2.2], [1.36, 0.56, -0.9], 0.04 * q, 0.035);
  grid(buf, field, [0, HEAD[1] - 0.7, HEAD[2] - 0.3], [0.56, HEAD[1] + 0.56, HEAD[2] + 1.42 * HS], 0.037 * q, 0.05);
  grid(buf, jawField, [0, HEAD[1] - 0.5, HEAD[2] - 0.12], [0.48, HEAD[1] + 0.07, HEAD[2] + 1.3 * HS], 0.037 * q, 0.05, true);
  loft(buf, NODE.neck0 + 0.9, NODE.head - 0.05, Math.round(46 / q), Math.round(15 / q), 0.08); loft(buf, NODE.tail0 - 0.45, 0.02, Math.round(64 / q), Math.round(11 / q), 0.08);
  lids(buf); wingArms(buf);
  return buf.build([["aUv", 4], ["aMask", 4]]);
}
