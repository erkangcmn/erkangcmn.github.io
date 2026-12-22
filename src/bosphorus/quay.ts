// Üsküdar sahil meydanı, çay bahçesi ve ahşap iskele.
import * as THREE from "three";
import { DRAGON_HOME, PIER, QUAY, STREET_RECT, WATER_Y, type Collider } from "../shared/world";
import { surface } from "../shared/assets";
import { Geo, K, L, Lights, rng } from "./kit";
import { groundMaterial, LAMP_COUNT, U } from "./shading";
import type { TreeSpec } from "./trees";

type V3 = [number, number, number];
const { x0: QX0, x1: QX1 } = QUAY, CZ = (PIER.z0 + PIER.z1) / 2;

function rects(list: [number, number, number, number, number?][], uv: number) {
  const p: number[] = [], n: number[] = [], u: number[] = [], ix: number[] = []; for (const [x0, x1, z0, z1, y = 0] of list) { const nx = Math.ceil((x1 - x0) / 6), nz = Math.ceil((z1 - z0) / 6); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const b = p.length / 3, a0 = x0 + ((x1 - x0) * i) / nx, a1 = x0 + ((x1 - x0) * (i + 1)) / nx, c0 = z0 + ((z1 - z0) * j) / nz, c1 = z0 + ((z1 - z0) * (j + 1)) / nz; for (const [x, z] of [[a0, c1], [a1, c1], [a1, c0], [a0, c0]]) { p.push(x, y, z); n.push(0, 1, 0); u.push(x * uv, z * uv); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g;
}
/** Yağmur sonrası ıslaklık: gürültüyle birikintiler, büyük ölçekli leke. */
const WET = {
  color: "float wn=texture(uAtlas,vec3(vWP.xz*.075,18.)).r*.65+texture(uAtlas,vec3(vWP.xz*.021+.3,18.)).r*.35; float pud=smoothstep(.55,.66,wn); diffuseColor.rgb*=mix(.92,.42,smoothstep(.40,.62,wn))*(.8+.4*texture(uAtlas,vec3(vWP.xz*.17,18.)).r);",
  rough: "roughnessFactor=mix(roughnessFactor*mix(1.,.62,smoothstep(.40,.60,wn)),.06,pud);",
};

function lamp(g: Geo, x: number, z: number, y = 0, h = 4.2) {
  g.at(x, y, z); g.paint(0x26302e, L.metal); g.lathe(0, 0, 0, [[0.24, 0], [0.24, 0.12], [0.17, 0.2], [0.15, 0.62], [0.19, 0.68], [0.1, 0.85], [0.065, 1.2], [0.055, h - 0.5], [0.1, h - 0.42], [0.05, h - 0.32], [0.04, h + 0.25], [0.08, h + 0.32], [0, h + 0.5]], 8, { round: true });
  for (const s of [-1, 1]) { const pts: V3[] = []; for (let i = 0; i <= 7; i++) { const t = i / 7; pts.push([s * (0.05 + 0.62 * t), h - 0.35 + 0.34 * Math.sin(t * Math.PI * 0.9), 0]); } g.tube(pts, 0.022, 4); g.tube([[s * 0.06, h - 0.75, 0], [s * 0.26, h - 0.62, 0], [s * 0.38, h - 0.3, 0]], 0.014, 4);
    const lx = s * 0.68, ly = h - 0.62; g.paint(0x26302e, L.metal); g.lathe(lx, ly, 0, [[0.1, 0], [0.12, 0.05]], 6); g.lathe(lx, ly + 0.44, 0, [[0.23, 0], [0.24, 0.04], [0.09, 0.2], [0.03, 0.26], [0, 0.32]], 6, { flat: true }); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; g.tube([[lx + Math.sin(a) * 0.12, ly + 0.05, Math.cos(a) * 0.12], [lx + Math.sin(a) * 0.2, ly + 0.45, Math.cos(a) * 0.2]], 0.009, 3); }
    g.flood(0, 1, 0.62, 0.62).paint(0xffc27c, L.metal, K.light); g.lathe(lx, ly + 0.05, 0, [[0.11, 0], [0.185, 0.39]], 6, { flat: true }); g.flood(0, 1, 0, 0); g.paint(0x26302e, L.metal); }
}
function bench(g: Geo, x: number, z: number, yaw: number) {
  g.at(x, 0, z, yaw); for (const s of [-0.75, 0.75]) { g.paint(0x232a2a, L.metal); g.tube([[s, 0, 0.24], [s, 0.4, 0.22], [s, 0.42, -0.18], [s, 0.9, -0.33]], 0.026, 6); g.tube([[s, 0, -0.28], [s, 0.4, -0.16]], 0.026, 6); g.tube([[s, 0.42, 0.22], [s, 0.64, 0.22], [s, 0.64, -0.2]], 0.02, 6); }
  g.paint(0x9a6a42, L.planks); for (let i = 0; i < 4; i++) g.bevel(0, 0.43, 0.2 - i * 0.115, 1.8, 0.035, 0.095, 0.01); for (let i = 0; i < 3; i++) g.bevel(0, 0.55 + i * 0.13, -0.235 - i * 0.045, 1.8, 0.1, 0.03, 0.01);
}
function torus(g: Geo, x: number, y: number, z: number, R: number, r: number, axis: "y" | "z" | "x", seg = 12, tube = 6) { const p: V3[] = []; for (let i = 0; i <= seg; i++) { const a = (i / seg) * 6.2832, c = Math.cos(a) * R, s = Math.sin(a) * R; p.push(axis === "y" ? [x + c, y, z + s] : axis === "z" ? [x + c, y + s, z] : [x, y + s, z + c]); } g.tube(p, r, tube); }
function gull(g: Geo, x: number, y: number, z: number, yaw: number) { g.at(x, y, z, yaw); g.paint(0xf4f3f0, L.noise); g.ball(0, 0.17, 0, 0.17, 0.075, 0.072, 0.2, 9, 5); g.ball(0.115, 0.25, 0, 0.075, 0.05, 0.042, 1.05); g.ball(0.15, 0.315, 0, 0.05, 0.042, 0.038, 0, 7, 5); g.paint(0x9aa4b1, L.noise); for (const s of [-1, 1]) g.ball(-0.055, 0.185, s * 0.052, 0.2, 0.06, 0.028, 0.1, 6, 5); g.paint(0x1b1c20, L.noise); g.ball(-0.25, 0.16, 0, 0.09, 0.018, 0.025, 0.12, 6, 4); for (const s of [-1, 1]) g.box(0.168, 0.32, s * 0.034, 0.014, 0.014, 0.01); g.paint(0xf0a81e, L.metal); g.ball(0.215, 0.305, 0, 0.04, 0.012, 0.011, -0.12, 5, 3); for (const s of [-1, 1]) { g.tube([[0.01, 0, s * 0.03], [0, 0.12, s * 0.03]], 0.007, 4); g.box(0.025, 0, s * 0.03, 0.06, 0.008, 0.035); } }

function simitCart(g: Geo, x: number, z: number, yaw: number) {
  g.at(x, 0, z, yaw); g.seed = 0; g.paint(0xb3241c, L.siding); g.bevel(0, 0.55, 0, 1.7, 0.5, 0.8, 0.025); g.paint(0xe8b84a, L.metal); for (const y of [0.57, 1.0]) for (const s of [-1, 1]) { g.box(0, y, s * 0.405, 1.7, 0.025, 0.01); g.box(s * 0.855, y, 0, 0.01, 0.025, 0.8); }
  g.paint(0xffffff, L.sign); g.quad([-0.62, 0.64, 0.412], [0.62, 0.64, 0.412], [0.62, 0.97, 0.412], [-0.62, 0.97, 0.412], 0, 0.336, 1, 0.668); g.quad([0.62, 0.64, -0.412], [-0.62, 0.64, -0.412], [-0.62, 0.97, -0.412], [0.62, 0.97, -0.412], 0, 0.336, 1, 0.668);
  g.paint(0xc9b28a, L.planks); g.bevel(0, 1.05, 0, 1.78, 0.04, 0.88, 0.012); g.paint(0xe8b84a, L.metal); for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(a * 0.82, 1.09, b * 0.38, 0.03, 0.62, 0.03); g.box(0, 1.7, 0, 1.7, 0.03, 0.82); g.box(0, 1.38, 0, 1.62, 0.015, 0.74);
  const R = rng(4); g.paint(0xc07a34, L.noise); for (const y of [1.11, 1.415]) for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 2; k++) torus(g, -0.62 + i * 0.31 + (R() - 0.5) * 0.03, y + k * 0.05, -0.18 + j * 0.34, 0.085, 0.024, "y", 8, 3);
  g.flood(0, 1, 0.55, 0.55).paint(0xffcf86, L.metal, K.light); g.box(0, 1.665, 0, 1.3, 0.02, 0.05); g.flood(0, 1, 0, 0);
  for (const s of [-1, 1]) { g.paint(0x2a2a2c, L.metal); torus(g, 0.35, 0.36, s * 0.46, 0.33, 0.028, "z", 16, 4); g.paint(0xb3241c, L.metal); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI; g.tube([[0.35 - Math.cos(a) * 0.32, 0.36 - Math.sin(a) * 0.32, s * 0.46], [0.35 + Math.cos(a) * 0.32, 0.36 + Math.sin(a) * 0.32, s * 0.46]], 0.012, 4); } g.paint(0x6a4a30, L.planks); g.tube([[-0.7, 0.8, s * 0.3], [-1.35, 0.92, s * 0.3]], 0.022, 6); g.tube([[-0.75, 0.56, s * 0.32], [-0.75, 0, s * 0.32]], 0.025, 6); }
  g.tube([[-1.33, 0.92, -0.32], [-1.33, 0.92, 0.32]], 0.02, 6); g.paint(0x8a8a8e, L.metal); g.tube([[0, 1.7, 0], [0, 2.35, 0]], 0.022, 6);
  const N = 12, r = 1.3; for (let i = 0; i < N; i++) { const a = (i / N) * 6.2832, b = ((i + 1) / N) * 6.2832; g.paint(i % 2 ? 0xf3e8d2 : 0xb3241c, L.noise); const A: V3 = [Math.sin(a) * r, 2.12, Math.cos(a) * r], B: V3 = [Math.sin(b) * r, 2.12, Math.cos(b) * r], C: V3 = [0, 2.62, 0], dn = (p: V3): V3 => [p[0] * 1.01, p[1] - 0.16, p[2] * 1.01]; g.tri(A, B, C, 0, 0, 1, 0, 0.5, 1); g.tri(B, A, C, 0, 0, 1, 0, 0.5, 1); g.quad(dn(A), dn(B), B, A); g.quad(dn(B), dn(A), A, B); }
}
function teaTable(g: Geo, x: number, z: number, seed: number) {
  const R = rng(seed); g.at(x, 0, z, R() * 3); g.paint(0x2b3030, L.metal); g.lathe(0, 0, 0, [[0.24, 0], [0.22, 0.03], [0.035, 0.07], [0.03, 0.66], [0.12, 0.7]], 10); g.paint(0xb03028, L.noise); g.lathe(0, 0.7, 0, [[0.36, 0], [0.375, 0.012], [0.375, 0.03], [0.36, 0.04], [0, 0.04]], 20); g.paint(0xf0e6d0, L.noise); g.lathe(0, 0.742, 0, [[0.24, 0], [0, 0.002]], 16);
  for (let i = 0; i < 3; i++) { const a = i * 2.1 + R(), tx = Math.sin(a) * 0.2, tz = Math.cos(a) * 0.2; g.paint(0xf6f6f6, L.metal); g.lathe(tx, 0.745, tz, [[0.035, 0], [0.058, 0.012], [0, 0.008]], 10); g.flood(0, 1, 0.25, 0.25).paint(0xb8380e, L.noise); g.lathe(tx, 0.757, tz, [[0.02, 0], [0.024, 0.02], [0.017, 0.045], [0.027, 0.08], [0, 0.08]], 8, { round: true }); g.flood(0, 1, 0, 0); }
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + R() * 0.7, sx = Math.sin(a) * 0.78, sz = Math.cos(a) * 0.78; g.paint(0x8a5c38, L.planks); for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.tube([[sx + p * 0.17, 0, sz + q * 0.17], [sx + p * 0.14, 0.4, sz + q * 0.14]], 0.02, 3); g.box(sx, 0.4, sz, 0.36, 0.045, 0.36); g.paint(i % 2 ? 0x2f6a68 : 0xb84a34, L.noise); g.box(sx, 0.445, sz, 0.32, 0.035, 0.32); }
}

export function buildQuay(base: Geo, props: Geo, pier: Geo, lights: Lights, walk: Collider[], trees: TreeSpec[], root: THREE.Group, paveMat: THREE.Material[]) {
  let g = base; const R = rng(21), rz0 = STREET_RECT.z0, rz1 = STREET_RECT.z1, EX = 55.3;
  // --- zemin
  const mk = (geo: THREE.BufferGeometry, m: THREE.Material, n: string) => { const o = new THREE.Mesh(geo, m); o.receiveShadow = true; o.name = n; root.add(o); paveMat.push(m); };
  mk(rects([[QX0, 51.6, rz0, 14.4], [QX0, 51.6, 22.4, rz1]], 0.42), groundMaterial({ ...surface("cobble"), color: 0xb9b0aa }, WET), "cobble");
  mk(rects([[QX0, 51.6, 14.4, 22.4], [51.6, EX, rz0, rz1]], 0.4), groundMaterial({ ...surface("concrete"), color: 0xa79c92 }, WET), "slabs");
  mk(rects([[PIER.x0, PIER.x1, PIER.z0, PIER.z1, PIER.y]], 0.5), groundMaterial({ ...surface("planks"), color: 0xa8937c }, { color: WET.color, rough: "roughnessFactor*=mix(1.,.55,smoothstep(.42,.6,wn));" }), "deck");
  g.seed = 0; g.shade(0, 1, 1, 1).flood(0, 1, 0, 0);
  // derz çizgileri: büyük taş plakalar
  g.at(0, 0, 0).paint(0x5c564f, L.noise); for (let z = rz0; z < rz1; z += 1.85) g.box((51.6 + EX) / 2, 0.001, z, EX - 51.6, 0.004, 0.022); for (let x = QX0; x < 51.6; x += 1.95) g.box(x, 0.001, 18.4, 0.022, 0.004, 8); for (const z of [14.4, 16.4, 18.4, 20.4, 22.4]) g.box((QX0 + 51.6) / 2, 0.001, z, 51.6 - QX0, 0.004, 0.022); g.box(51.6, 0.001, 30, 0.05, 0.006, 88);
  // kenar taşı ve rıhtım duvarı
  for (let z = rz0; z < rz1 - 0.1; z += 2.2) { if (z + 1.1 > PIER.z0 && z + 1.1 < PIER.z1) continue; const v = 0.94 + R() * 0.12; g.paint(new THREE.Color(0xb2a798).multiplyScalar(v).getHex(), L.plaster); g.bevel((EX + QX1 + 0.12) / 2, -0.32, z + 1.1, QX1 + 0.12 - EX, 0.44 + R() * 0.01, 2.17, 0.03, 0.5); }
  g.shade(-3, 0, 0.35, 1).paint(0x8f867b, L.stone); g.quad([QX1, -5, rz1], [QX1, -5, rz0], [QX1, 0.05, rz0], [QX1, 0.05, rz1], 0, 0, 40, 2.3); g.paint(0x3e4a3a, L.noise).shade(0, 1, 0.8, 0.8); g.quad([QX1 + 0.02, -5, rz1], [QX1 + 0.02, -5, rz0], [QX1 + 0.02, -0.75, rz0], [QX1 + 0.02, -0.75, rz1], 0, 0, 20, 1); g.shade(0, 1, 1, 1);
  // rampa
  g.paint(0x9a846a, L.planks); g.quad([54.4, 0.005, PIER.z1], [PIER.x0, PIER.y, PIER.z1], [PIER.x0, PIER.y, PIER.z0], [54.4, 0.005, PIER.z0], 0, 0, 1, 3); for (const z of [PIER.z0 + 0.03, PIER.z1 - 0.03]) { g.paint(0x6a5644, L.planks); const s = z > CZ; g.tri([54.4, 0, z], [PIER.x0, 0, z], [PIER.x0, PIER.y, z], 0, 0, 1, 0, 1, 1); if (!s) g.tri([PIER.x0, 0, z], [54.4, 0, z], [PIER.x0, PIER.y, z], 0, 0, 1, 0, 1, 1); }

  g = props; g.seed = 0;
  // --- korkuluk, oltalar, babalar
  const rail = (a: number, b: number) => { const n = Math.round((b - a) / 2); for (let i = 0; i <= n; i++) { const z = a + ((b - a) * i) / n; g.at(55.62, 0.12, z).paint(0x2c3634, L.metal); g.lathe(0, 0, 0, [[0.07, 0], [0.07, 0.05], [0.035, 0.09], [0.032, 0.9], [0.055, 0.94], [0.055, 0.98], [0, 1.04]], 8, { round: true }); } g.at(55.62, 0.12, 0); g.paint(0x2c3634, L.metal); for (const y of [0.3, 0.6]) g.tube([[0, y, a], [0, y, b]], 0.016, 5); g.paint(0x8a5a38, L.planks); g.bevel(0, 0.9, (a + b) / 2, 0.09, 0.045, b - a, 0.015); };
  rail(0.4, 14.4); rail(21.6, 27.6);
  for (let i = 0; i < 5; i++) { const z = 2 + i * 2.5 + R() * 0.7, dz = (R() - 0.5) * 1.2; g.at(55.62, 1.04, z).paint(0x3a2c22, L.metal); g.tube([[-0.75, -0.62, 0], [0, 0.03, dz * 0.1], [1.5, 1.15, dz * 0.5], [2.9, 1.95, dz]], 0.013, 5); g.paint(0xd8dde2, L.metal); g.tube([[2.9, 1.95, dz], [3.5, -2.1, dz * 1.15]], 0.003, 3); g.paint(0x1c1c20, L.metal); g.lathe(-0.48, -0.42, 0, [[0.045, 0], [0.045, 0.06], [0, 0.06]], 8); if (i % 2 === 0) { g.at(54.9, 0, z + 0.5).paint([0x2d6fa8, 0xd8d2c4, 0xc0392b][i >> 1], L.metal); g.lathe(0, 0, 0, [[0.12, 0], [0.155, 0.3], [0.165, 0.31], [0.14, 0.3], [0.13, 0.2], [0, 0.2]], 14); } }
  const bz: number[] = []; for (let z = 29.2; z < 51.6; z += 3.7) bz.push(z); g.at(54.9, 0, 0); for (const z of bz) { g.paint(0x22282b, L.metal); g.lathe(0, 0, z, [[0.24, 0], [0.24, 0.05], [0.15, 0.09], [0.13, 0.42], [0.2, 0.5], [0.23, 0.58], [0.19, 0.66], [0, 0.7]], 14, { round: true }); } for (let i = 0; i < bz.length - 1; i++) { const p: V3[] = []; for (let k = 0; k <= 6; k++) { const t = k / 6; p.push([0, 0.44 - Math.sin(t * Math.PI) * 0.22, bz[i] + 0.15 + t * (bz[i + 1] - bz[i] - 0.3)]); } g.paint(0x3a3d40, L.metal); g.tube(p, 0.02, 5); }
  g.at(54.9, 0.2, 40.3).paint(0xb39a6c, L.noise); for (let i = 0; i < 4; i++) torus(g, 0, i * 0.045, 0, 0.17, 0.026, "y", 12, 4); g.at(53.7, 0, 47.4); for (let i = 0; i < 5; i++) torus(g, 0, 0.03 + i * 0.05, 0, 0.36 - i * 0.03, 0.028, "y", 14, 4);

  // --- lambalar (yerdeki ışık havuzları gölgelendiricide)
  const LP: [number, number][] = [[51.2, 4], [51.2, 13.2], [51.2, 24.6], [51.4, 50.6], [36.2, 13.2], [36.2, 24.2]]; LP.forEach(([x, z], i) => { lamp(g, x, z); U.uLamps.value[i].set(x, 3.7, z); for (const s of [-0.68, 0.68]) lights.add(x + s, 3.85, z, 0xffa85a, 0.85); walk.push({ kind: "circle", x, z, r: 0.3 }); });
  for (const [x, z] of [[52.3, 7.2], [52.3, 10.2], [52, 27.2], [52.2, 48.8]]) { bench(g, x, z, Math.PI / 2); walk.push({ kind: "box", x0: x - 0.4, x1: x + 0.4, z0: z - 0.95, z1: z + 0.95 }); }
  simitCart(g, 46.6, 12.4, 0.12); walk.push({ kind: "box", x0: 45.1, x1: 47.8, z0: 11.8, z1: 13 });

  // --- çay bahçesi
  const tables: [number, number][] = [[37.6, 3], [41, 2.2], [44.4, 3.2], [39.2, 6.4], [43, 6.6], [47.3, 6]]; tables.forEach(([x, z], i) => { teaTable(g, x, z, i + 3); walk.push({ kind: "circle", x, z, r: 0.95 }); });
  g = base; g.shade(0, 3, 0.75, 1); g.at(42, 0, -6.2); g.seed = 77; g.paint(0x9b8f82, L.stone); g.box(0, 0, 0, 12.6, 0.35, 6.6); g.paint(0x2f6a5a, L.timber, K.litFacade); g.box(0, 0.35, 0, 12, 3.2, 6, { bayW: 2, floors: 1, v0: 1 }); g.paint(0xf0e6d2, L.plaster); for (const x of [-6, -2, 2, 6]) g.box(x, 0.35, 3, 0.2, 3.2, 0.2); g.box(0, 3.5, 0.6, 14, 0.2, 8.6, { bottom: true }); g.paint(0xa9553a, L.tile); g.hip(0, 3.7, 0.6, 13, 7.6, 1.9, 0.5, false); g.paint(0xffffff, L.sign); g.quad([-2.3, 3.0, 4.92], [2.3, 3.0, 4.92], [2.3, 3.85, 4.92], [-2.3, 3.85, 4.92], 0, 0.668, 1, 1); g.paint(0x4a3a2c, L.planks); g.box(0, 2.95, 4.86, 4.8, 0.95, 0.08); for (const x of [-6.2, 6.2]) g.box(x, 0, 4.5, 0.16, 3.5, 0.16);
  g = props; g.shade(0, 1, 1, 1); g.at(0, 0, 0); // ışık zinciri
  const posts: V3[] = [[35.4, 3.2, 0.9], [35.4, 3.2, 8.6], [49.4, 3.2, 8.6], [49.4, 3.2, 0.9]]; for (const p of posts) { g.paint(0x5a4634, L.planks); g.cyl(p[0], 0, p[2], 0.055, 0.05, 3.3, 8); walk.push({ kind: "circle", x: p[0], z: p[2], r: 0.15 }); }
  for (const [a, b] of [[0, 2], [1, 3], [1, 2], [0, 3]]) { const A = posts[a], B = posts[b], n = 14, p: V3[] = []; for (let i = 0; i <= n; i++) { const t = i / n; p.push([A[0] + (B[0] - A[0]) * t, 3.2 - Math.sin(t * Math.PI) * 0.55, A[2] + (B[2] - A[2]) * t]); } g.flood(0, 1, 0, 0).paint(0x1c1c1c, L.noise); g.tube(p, 0.008, 3); g.flood(0, 1, 0.8, 0.8).paint(0xffcb80, L.metal, K.light); for (let i = 1; i < n; i++) { g.lathe(p[i][0], p[i][1] - 0.1, p[i][2], [[0, 0], [0.032, 0.035], [0, 0.085]], 4, { round: true }); lights.add(p[i][0], p[i][1] - 0.05, p[i][2], 0xffb060, 0.2); } } g.flood(0, 1, 0, 0);

  // --- alçak duvarlar (yürüyüş sınırı) ve saksılar
  g = base;
  g.at(0, 0, 0); for (const z of [-0.2, 52.2]) { g.shade(0, 0.6, 0.65, 1).paint(0xa59a8c, L.stone); g.bevel((QX0 + 55.4) / 2, 0, z, 55.4 - QX0, 0.5, 0.4, 0.02, 0.6); g.shade(0, 1, 1, 1).paint(0xbcb1a2, L.plaster); g.bevel((QX0 + 55.4) / 2, 0.5, z, 55.6 - QX0, 0.09, 0.52, 0.02, 0.6); }
  walk.push({ kind: "box", x0: QX0, x1: QX1, z0: -1, z1: 0.05 }, { kind: "box", x0: QX0, x1: QX1, z0: 51.95, z1: 53 });
  // --- iskele
  g = pier; g.seed = 0;
  const Y = PIER.y, z0 = PIER.z0, z1 = PIER.z1; g.shade(-4, 0, 0.45, 1).paint(0x6e5b49, L.planks); for (const z of [z0 + 0.06, z1 - 0.06]) g.bevel((PIER.x0 + PIER.x1) / 2, Y - 0.32, z, PIER.x1 - PIER.x0, 0.31, 0.14, 0.02); g.bevel(PIER.x1 - 0.06, Y - 0.32, CZ, 0.14, 0.31, 6, 0.02); g.quad([PIER.x0, Y - 0.06, z0], [PIER.x1, Y - 0.06, z0], [PIER.x1, Y - 0.06, z1], [PIER.x0, Y - 0.06, z1], 0, 0, 18, 3);
  for (let i = 0; i <= 6; i++) { const x = PIER.x0 + 0.5 + i * 5.85; g.paint(0x5a4a3c, L.planks); for (const z of [z0 + 0.35, z1 - 0.35]) { g.cyl(x, -6, z, 0.19, 0.17, 6 + Y - 0.32, 10); g.paint(0x2c3428, L.noise); g.lathe(x, -2, z, [[0.2, 0], [0.2, 0.95]], 10); g.paint(0x5a4a3c, L.planks); } g.box(x, Y - 0.55, CZ, 0.26, 0.24, 5.9); g.tube([[x, -1.7, z0 + 0.35], [x, Y - 0.5, z1 - 0.35]], 0.07, 6); g.tube([[x, -1.7, z1 - 0.35], [x, Y - 0.5, z0 + 0.35]], 0.07, 6); if (i < 6) for (const z of [z0 + 0.35, z1 - 0.35]) g.tube([[x, i % 2 ? -1.6 : Y - 0.5, z], [x + 5.85, i % 2 ? Y - 0.5 : -1.6, z]], 0.06, 6); }
  g.shade(0, 1, 1, 1); const PN = 12; for (const [k, z] of [z0 + 0.14, z1 - 0.14].entries()) for (let i = 0; i <= PN; i++) { const x = PIER.x0 + 0.2 + (i * (PIER.x1 - PIER.x0 - 0.4)) / PN, tall = i % 4 === 2; g.at(x, Y, z, 0).paint(0x76614c, L.planks); g.cyl(0, -0.4, 0, 0.085, 0.075, tall ? 2.75 : 1.5, 9); g.paint(0xcfc2a4, L.noise); g.lathe(0, 0.88, 0, [[0.095, 0], [0.105, 0.04], [0.095, 0.08]], 7);
    if (i < PN) { const w = (PIER.x1 - PIER.x0 - 0.4) / PN; for (const y of [0.92, 0.52]) { const p: V3[] = []; for (let j = 0; j <= 6; j++) { const t = j / 6; p.push([t * w, y - Math.sin(t * Math.PI) * 0.16, 0]); } g.paint(0xb59e74, L.noise); g.tube(p, 0.022, 4); } }
    if (tall) { const s = k ? 1 : -1, ly = 2.0; g.paint(0x2a2f2e, L.metal); g.tube([[0, 2.25, 0], [0, 2.34, -s * 0.2], [0, 2.28, -s * 0.34]], 0.014, 5); g.lathe(0, ly - 0.02, -s * 0.34, [[0.08, 0], [0.09, 0.03]], 8); g.lathe(0, ly + 0.2, -s * 0.34, [[0.1, 0], [0.05, 0.07], [0, 0.1]], 8); for (const [a, b] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) g.box(a * 0.075, ly, -s * 0.34 + b * 0.075, 0.01, 0.21, 0.01); g.flood(0, 1, 0.7, 0.7).paint(0xffb868, L.metal, K.light); g.lathe(0, ly + 0.02, -s * 0.34, [[0.05, 0], [0.062, 0.09], [0.04, 0.17]], 8, { round: true }); g.flood(0, 1, 0, 0); lights.add(x, Y + ly + 0.1, z - s * 0.34, 0xff9f4a, 0.6); }
    if (i % 3 === 1) { g.paint(0x1d1e20, L.noise); torus(g, 0.9, -0.55, (k ? 1 : -1) * 0.3, 0.3, 0.115, "z", 14, 6); g.paint(0xb59e74, L.noise); g.tube([[0.9, -0.27, (k ? 1 : -1) * 0.28], [0.9, 0.02, (k ? 1 : -1) * 0.08]], 0.014, 4); } }
  U.uLamps.value[6].set(68, 2.5, CZ); U.uLamps.value[7].set(86, 2.5, CZ); void LAMP_COUNT;
  // giriş tabelası, can simidi, baba, martılar
  g.at(PIER.x0 - 0.4, 0, CZ, -Math.PI / 2); g.paint(0x4d5a63, L.metal); for (const s of [-1, 1]) g.cyl(s * 3.15, 0, 0, 0.07, 0.06, 3.5, 10); g.bevel(0, 2.75, 0, 3.3, 0.86, 0.08, 0.02); g.paint(0xffffff, L.sign).flood(0, 1, 0.12, 0.12); g.quad([-1.6, 2.79, 0.045], [1.6, 2.79, 0.045], [1.6, 3.57, 0.045], [-1.6, 3.57, 0.045], 0, 0, 1, 0.332); g.quad([1.6, 2.79, -0.045], [-1.6, 2.79, -0.045], [-1.6, 3.57, -0.045], [1.6, 3.57, -0.045], 0, 0, 1, 0.332); g.flood(0, 1, 0, 0).paint(0x4d5a63, L.metal); for (const s of [-1, 1]) g.box(s * 2.4, 3.15, 0, 1.5, 0.05, 0.05);
  g.at(89.5, Y, z0 + 0.5); g.paint(0xe8e4da, L.noise); g.bevel(0, 0, 0, 0.5, 1.15, 0.12, 0.02); g.paint(0xe0491f, L.noise); torus(g, 0, 0.72, 0.1, 0.24, 0.055, "z", 20, 8); g.at(90.6, Y, CZ).paint(0x22282b, L.metal); g.lathe(0, 0, 0, [[0.2, 0], [0.12, 0.08], [0.11, 0.3], [0.2, 0.4], [0.16, 0.5], [0, 0.52]], 12, { round: true }); g.paint(0x8a6a48, L.planks).at(87.8, Y, z1 - 0.75, 0.2); g.bevel(0, 0, 0, 0.8, 0.4, 0.55, 0.02); g.at(87.9, Y + 0.4, z1 - 0.7, 0.5); g.bevel(0, 0, 0, 0.55, 0.3, 0.42, 0.02);
  const pw = (PIER.x1 - PIER.x0 - 0.4) / PN; for (const [i, k, a] of [[5, 0, 0.6], [8, 1, 2.5], [11, 0, -0.4], [12, 1, 1.3], [9, 0, 3]]) g.at(0, 0, 0), gull(g, PIER.x0 + 0.2 + i * pw, Y + 1.1, k ? z1 - 0.14 : z0 + 0.14, a); gull(g, 54.9, 0.7, bz[3], 0.4);
  // çarpışma: deniz kenarı ve iskele korkulukları
  walk.push({ kind: "box", x0: 55.3, x1: 58, z0: -14, z1: z0 + 0.25 }, { kind: "box", x0: 55.3, x1: 58, z0: z1 - 0.25, z1: 74 }, { kind: "box", x0: PIER.x0, x1: PIER.x1 + 2, z0: z0 - 2, z1: z0 + 0.25 }, { kind: "box", x0: PIER.x0, x1: PIER.x1 + 2, z0: z1 - 0.25, z1: z1 + 2 }, { kind: "box", x0: PIER.x1 - 0.25, x1: PIER.x1 + 3, z0: z0 - 2, z1: z1 + 2 }, { kind: "box", x0: 89.2, x1: 89.8, z0: z0, z1: z0 + 0.65 }, { kind: "box", x0: 87.3, x1: 88.3, z0: z1 - 1.1, z1: z1 }, { kind: "circle", x: 90.6, z: CZ, r: 0.3 });
  g = base;
  // ağaçlar ve dipleri
  const T: [number, number, number, number?][] = [[36.6, 9.8, 3.3], [49.6, 0.4 - 3, 3.6], [36.2, 49.6, 3.4], [36.4, -10.5, 3.2], [53, -9, 3.0, 0xd07a9c], [36.4, 57, 3.1, 0xc96f96], [54.2, 60, 2.6]]; for (const [x, z, s, hue] of T) { trees.push({ x, y: 0.1, z, s, kind: "near", hue }); g.at(x, 0, z).shade(0, 0.4, 0.7, 1).paint(0x9c9184, L.stone); g.lathe(0, 0, 0, [[0.95, 0], [0.95, 0.36], [0.92, 0.4], [0.72, 0.4], [0.7, 0.3]], 16); g.paint(0x3a2c20, L.noise); g.lathe(0, 0.3, 0, [[0.72, 0], [0, 0.04]], 12); g.shade(0, 1, 1, 1); if (z > 0 && z < 52) walk.push({ kind: "circle", x, z, r: 0.98 }); }
  void DRAGON_HOME; void WATER_Y;
}
