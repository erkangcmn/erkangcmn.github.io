// Boğaz Köprüsü: iki ayak, ana halatlar, LED'li askılar, viyadükler ve akan trafik.
import * as THREE from "three";
import { BRIDGE, type Collider } from "../shared/world";
import { Geo, K, L, Lights, rng, hyp } from "./kit";
import { landHeight } from "./land";
import { farMaterial } from "./shading";

const X0 = 74, X1 = 600, HW = 15.5, D = BRIDGE.deckY, TOP = BRIDGE.towerH, Z = BRIDGE.z, END0 = -190, END1 = 800;
const deckY = (x: number) => D + (x > X0 && x < X1 ? 3.2 * Math.sin(((x - X0) / (X1 - X0)) * Math.PI) : 0);
const cableY = (x: number) => { const m = (X0 + X1) / 2, h = (X1 - X0) / 2, low = deckY(m) + 3.4; return low + (TOP - 1.5 - low) * ((x - m) / h) ** 2; };

export function buildBridge(g: Geo, lights: Lights, col: Collider[], fly: Collider[]) {
  void col; g.at(0, 0, Z); g.seed = 0; const STEEL = 0x9ea6b4; g.shade(0, 1, 1, 1);
  // tabliye: aerodinamik kesit
  const sec: [number, number][] = [[-HW - 2.4, -0.5], [-HW + 2, -3], [HW - 2, -3], [HW + 2.4, -0.5], [HW + 2.2, 0], [HW - 1.6, 0.02], [-HW + 1.6, 0.02], [-HW - 2.2, 0]];
  const N = 60; for (let i = 0; i < N; i++) {
    const a = END0 + ((END1 - END0) * i) / N, b = END0 + ((END1 - END0) * (i + 1)) / N, ya = deckY(a), yb = deckY(b);
    for (let j = 0; j < 8; j++) { const [z0, y0] = sec[j], [z1, y1] = sec[(j + 1) % 8], road = j === 5; g.paint(road ? 0x55535c : j === 1 ? 0x707888 : STEEL, road ? L.road : L.metal); g.flood(0, 1, j < 3 ? 0.05 : 0, j < 3 ? 0.05 : 0); const u0 = a / 3.4, u1 = b / 3.4;
      { const p = g.v.bind(g), dy = z1 - z0, dz = y0 - y1, l = hyp(dy, dz) || 1, W = road ? 8 : 3, A = p(a, ya + y0, z0, 0, -dy / l, -dz / l, 0, u0), B = p(b, yb + y0, z0, 0, -dy / l, -dz / l, 0, u1), C = p(b, yb + y1, z1, 0, -dy / l, -dz / l, W, u1), E = p(a, ya + y1, z1, 0, -dy / l, -dz / l, W, u0); g.t(A, B, C); g.t(A, C, E); } }
    for (const s of [-1, 1]) { g.flood(0, 1, 0, 0).paint(0xb9bfca, L.metal); const z = s * (HW + 1.9); g.quad([a, ya + 0.9, z], [b, yb + 0.9, z], [b, yb + 1.15, z], [a, ya + 1.15, z]); g.quad([b, yb + 0.9, z], [a, ya + 0.9, z], [a, ya + 1.15, z], [b, yb + 1.15, z]); g.paint(0x2a3cff, L.metal, K.led).flood(0, 1, 0.6, 0.6); g.quad(...(s > 0 ? [[a, ya - 0.42, z + 0.42], [b, yb - 0.42, z + 0.42], [b, yb - 0.1, z + 0.4], [a, ya - 0.1, z + 0.4]] : [[b, yb - 0.42, z - 0.42], [a, ya - 0.42, z - 0.42], [a, ya - 0.1, z - 0.4], [b, yb - 0.1, z - 0.4]]) as [[number, number, number], [number, number, number], [number, number, number], [number, number, number]]); }
  }
  // ayaklar
  for (const x of [X0, X1]) {
    g.flood(0, TOP, 0.34, 0.1);
    for (const s of [-1, 1]) {
      const z = s * (HW - 0.6), lean = 1.4; g.paint(0x8f8a84, L.plaster); g.box(x, -5, z, 15, 8, 12); g.paint(0xa19b94, L.plaster); g.box(x, 3, z, 13.4, 0.7, 10.6); g.paint(STEEL, L.metal);
      for (let i = 0; i < 12; i++) { const t0 = i / 12, t1 = (i + 1) / 12, y0 = 3.4 + t0 * (TOP - 3.4), y1 = 3.4 + t1 * (TOP - 3.4), wa = 3.5 - t0 * 1, wb = 3.5 - t1 * 1, da = 2.6 - t0 * 0.6, db = 2.6 - t1 * 0.6, za = z - s * lean * t0, zb = z - s * lean * t1, c = 0.7;
        const o: [number, number][] = [[-1, -1 + c / 2], [-1 + c / 2, -1], [1 - c / 2, -1], [1, -1 + c / 2], [1, 1 - c / 2], [1 - c / 2, 1], [-1 + c / 2, 1], [-1, 1 - c / 2]];
        for (let j = 0; j < 8; j++) { const p = o[j], q = o[(j + 1) % 8]; g.quad([x + p[0] * wa, y0, za + p[1] * da], [x + p[0] * wb, y1, zb + p[1] * db], [x + q[0] * wb, y1, zb + q[1] * db], [x + q[0] * wa, y0, za + q[1] * da], 0, y0 / 6, 1, y1 / 6); }
        g.shade(0, 1, 0.6, 0.6); g.box(x, y1 - 0.12, zb, wb * 2.04, 0.12, db * 2.04); g.shade(0, 1, 1, 1); }
      fly.push({ kind: "box", x0: x - 4.5, x1: x + 4.5, z0: Z + z - 4, z1: Z + z + 4, y0: -5, y1: TOP + 2 }); lights.add(x, TOP + 3.4, Z + z - s * lean, 0xff2018, 5); g.paint(STEEL, L.metal); g.box(x, TOP, z - s * lean, 6.2, 2, 4.6);
    }
    for (const [y, h] of [[D - 8.5, 4.4], [D + 26, 4], [TOP - 5.5, 4.6]]) { g.paint(STEEL, L.metal); g.box(x, y, 0, 4.4, h, HW * 2 - 5, { bottom: true }); fly.push({ kind: "box", x0: x - 3, x1: x + 3, z0: Z - HW, z1: Z + HW, y0: y, y1: y + h }); }
  }
  // ana halatlar ve askılar
  for (const s of [-1, 1]) {
    const z = s * (HW + 0.7); g.paint(0xb4bac6, L.metal).flood(0, 1, 0.12, 0.12); const pts: [number, number, number][] = [[END0 + 14, D + 1, z], [X0, TOP + 1.4, z * 0.92]]; for (let i = 1; i < 40; i++) { const x = X0 + ((X1 - X0) * i) / 40; pts.push([x, cableY(x), z * (0.92 + 0.08 * (1 - Math.abs(i / 20 - 1)))]); } pts.push([X1, TOP + 1.4, z * 0.92], [END1 - 14, D + 1, z]); g.tube(pts, 0.42, 6);
    g.paint(0xffffff, L.metal, K.led); for (let i = 1; i < 44; i++) { const x = X0 + ((X1 - X0) * i) / 44, y0 = deckY(x), y1 = cableY(x); g.flood(y0, y1, 1, 0.25); if (y1 - y0 > 1) g.tube([[x, y0, z], [x, y1, z]], 0.13, 3); }
    for (let i = 0; i < 24; i++) { const x = X0 + ((X1 - X0) * (i + 0.5)) / 24; lights.add(x, cableY(x) + 0.6, Z + z, 0xffd9a0, 1.1); }
  }
  // yaklaşım viyadüğü ayakları
  g.flood(0, D, 0.05, 0.12); for (const x of [36, 0, -36, -72, -106, 640, 676, 712, 746]) { const y = landHeight(x, Z); if (y > D - 6) continue; g.paint(0xa39d95, L.plaster); for (const s of [-1, 1]) { g.box(x, y - 3, s * 8.5, 3, D - 3 - y + 3, 3.6); fly.push({ kind: "box", x0: x - 1.7, x1: x + 1.7, z0: Z + s * 8.5 - 2, z1: Z + s * 8.5 + 2, y0: y - 3, y1: D }); } g.box(x, D - 5, 0, 3.6, 2.2, 27, { bottom: true }); }
  g.flood(0, 1, 0, 0);
  for (let x = END0 + 20; x < END1; x += 32) for (const s of [-1, 1]) { const y = deckY(x), z = s * (HW - 1); g.paint(0x9298a4, L.metal); g.box(x, y, z, 0.2, 9, 0.2); g.box(x, y + 9, z - s * 1, 0.2, 0.18, 2.4); lights.add(x, y + 8.9, Z + z - s * 2, 0xffc890, 2.2); }
  for (let i = 0; i < 10; i++) { const x = END0 + ((END1 - END0) * i) / 10, x1 = x + (END1 - END0) / 10; fly.push({ kind: "box", x0: x, x1, z0: Z - HW - 2.6, z1: Z + HW + 2.6, y0: D - 3.2, y1: D + 5 }); }
}

/** Trafik: gövdeler örneklenmiş, konum gölgelendiricide akar; farlar ışık noktalarında aynı hızla gider. */
export function buildTraffic(lights: Lights) {
  const N = 60, R = rng(5), g = new Geo(); g.seed = 3; g.paint(0xffffff, L.metal); g.box(0, 0.35, 0, 4.3, 0.75, 1.8); g.paint(0x20242c, L.metal); g.lathe(-0.2, 1.05, 0, [[1.5, 0], [1.05, 0.55], [0, 0.6]], 4, { flat: true, rot: Math.PI / 4 }); g.paint(0x101012, L.noise); for (const x of [-1.35, 1.35]) g.box(x, 0, 0, 0.65, 0.6, 1.84);
  g.paint(0xfff0d0, L.metal, K.light).flood(0, 1, 1, 1); g.box(2.16, 0.62, 0, 0.04, 0.2, 1.5); g.paint(0xff1a10, L.metal, K.light); g.box(-2.16, 0.7, 0, 0.04, 0.18, 1.5);
  const geo = g.build(), mv = new Float32Array(N * 4), m = new THREE.InstancedMesh(geo, farMaterial({ moving: true }), N), M = new THREE.Matrix4(), lanes = [3, 6.4, 9.8], S = END1 - END0;
  for (let i = 0; i < N; i++) { const dir = i % 2 ? 1 : -1, ln = lanes[(i >> 1) % 3], z = dir * ln, x = R() * S + END0, big = R() < 0.12 ? 2.1 : 1, v = dir * (15 + ((i >> 1) % 3) * -2.5); M.makeRotationY(dir > 0 ? 0 : Math.PI).scale(new THREE.Vector3(big > 1 ? 2.4 : 1, big, big > 1 ? 1.35 : 1)).setPosition(x, D + 1.4, Z + z); m.setMatrixAt(i, M); mv.set([v, S, END0, 0], i * 4); lights.add(x + (dir * 2.4), D + 2.2, Z + z, 0xffe6b8, 1.5, v); lights.add(x - dir * 2.4, D + 2.2, Z + z, 0xff2a18, 1.1, v); }
  geo.setAttribute("aMove", new THREE.InstancedBufferAttribute(mv, 4)); m.frustumCulled = false; m.name = "traffic"; return m;
}
export const TRAFFIC = { END0, LEN: END1 - END0 };
