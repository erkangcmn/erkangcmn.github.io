// Salonun kabuğu: terrazzo zemin, lambri, boyalı sıva, kirişli tavan, armatürler, neon yazılar ve vitrin.
import * as THREE from "three";
import { box, rbox, cyl, plane, grid, lathe, torus, tube, roundPath, cell, lin, Batch, Part, type Surf } from "./kit";
import { BACK_Z, FRONT_Z, ROOM_H, ROOM_X } from "./layout";
import { neonText } from "./neon";
import { SIG } from "./material";
import type { Lamp } from "./bake";
import type { GlowField } from "./glow";

export const WOOD: Surf = { c: new THREE.Color(1.22, 0.98, 0.80), r: 0.66 }, WOOD_LIGHT: Surf = { c: new THREE.Color(1.45, 1.13, 0.88), r: 0.55 };
const PAINT: Surf = { c: new THREE.Color(0.50, 0.78, 0.90), r: 0.9 }, METAL: Surf = { c: "#8d9197", r: 0.36, m: 1 }, IRON: Surf = { c: "#1c1c22", r: 0.45, m: 0.6 };
const WAIN = 1.12, D = FRONT_Z - BACK_Z, MZ = (FRONT_Z + BACK_Z) / 2;
export const LOUNGE = { x0: -6.86, x1: -4.05, z0: 1.75, z1: 6.95 };

export function buildShell(b: Batch, glow: GlowField, lamps: Lamp[], signX: number, secret: { x: number; y: number; z: number; ry: number }) {
  const k = new Part(b);
  k.add("floor", grid(50, 44, (u, v) => [(u * 2 - 1) * ROOM_X, 0, FRONT_Z - v * D]), {});
  const L = LOUNGE, lw = L.x1 - L.x0, ld = L.z1 - L.z0, lx = (L.x0 + L.x1) / 2, lz = (L.z0 + L.z1) / 2;
  k.add("carpet", grid(16, 28, (u, v) => [(u - 0.5) * lw, 0, (0.5 - v) * ld]), { r: 1 }, lx, 0.012, lz);
  for (const s of [-1, 1]) k.add("plain", rbox(lw + 0.04, 0.016, 0.04, 0.006), { c: "#b08a4a", r: 0.35, m: 1 }, lx, 0.007, lz + s * ld / 2); k.add("plain", rbox(0.04, 0.016, ld, 0.006), { c: "#b08a4a", r: 0.35, m: 1 }, L.x1, 0.007, lz);

  // duvarlar: M duvarın sol alt köşesinden bakan yerel eksen (x boyunca, z odaya)
  const walls: [Part, number][] = [[k.sub(0, 0, BACK_Z), ROOM_X * 2], [k.sub(-ROOM_X, 0, MZ, 0, Math.PI / 2), D], [k.sub(ROOM_X, 0, MZ, 0, -Math.PI / 2), D]];
  for (const [w, W] of walls) {
    w.add("plaster", grid(Math.round(W / 0.26), 12, (u, v) => [(u - 0.5) * W, WAIN - 0.04 + v * (ROOM_H - WAIN + 0.04), 0]), PAINT);
    w.add("planks", grid(Math.round(W / 0.3), 6, (u, v) => [(u - 0.5) * W, v * WAIN, 0.012]), WOOD);
    w.add("planks", rbox(W, 0.055, 0.05, 0.012, 2), WOOD_LIGHT, 0, WAIN, 0.025); w.add("planks", rbox(W, 0.02, 0.03, 0.006), WOOD_LIGHT, 0, WAIN - 0.05, 0.018);
    w.add("planks", rbox(W, 0.14, 0.03, 0.01), { c: new THREE.Color(0.7, 0.5, 0.42), r: 0.6 }, 0, 0.07, 0.02);
    const n = Math.round(W / 1.15); for (let i = 0; i <= n; i++) w.add("planks", rbox(0.07, WAIN - 0.18, 0.018, 0.005), WOOD_LIGHT, (i / n - 0.5) * (W - 0.07), 0.14 + (WAIN - 0.18) / 2, 0.02);
    // 80'lerin boyalı şeritleri
    ["#c9762c", "#a93a3a", "#5d2450"].forEach((c, i) => w.add("plaster", grid(Math.round(W / 0.4), 1, (u, v) => [(u - 0.5) * W, 3.14 + i * 0.115 + v * 0.085, 0.003]), { c: lin(c).multiplyScalar(3.6).convertLinearToSRGB(), r: 0.9 }));
    // priz ve boru
    w.add("plain", cyl(0.012, 0.012, ROOM_H - WAIN, 6), { ...METAL, fine: true }, -W * 0.31, (ROOM_H + WAIN) / 2, 0.02); w.add("plain", rbox(0.09, 0.09, 0.03, 0.008), { c: "#d8cfba", r: 0.5, fine: true }, -W * 0.31, 1.45, 0.02);
  }
  // tavan, kirişler, havalandırma kanalı
  k.add("concrete", grid(34, 30, (u, v) => [(u * 2 - 1) * ROOM_X, ROOM_H, BACK_Z + v * D]), { c: new THREE.Color(0.52, 0.5, 0.58), r: 1.2 });
  for (const z of [0.7, 3.55, 7.0, 10.0]) { k.add("concrete", box(ROOM_X * 2, 0.26, 0.24, 40, 2, 1), { c: new THREE.Color(0.62, 0.58, 0.62), r: 1.1 }, 0, ROOM_H - 0.13, z); k.occ(ROOM_X * 2, 0.26, 0.24, 0, ROOM_H - 0.26, z); }
  const duct = k.sub(-3.15, 3.42, MZ); duct.add("plain", new THREE.CylinderGeometry(0.21, 0.21, D, 20, 28, true), { ...METAL, r: 0.42 }, 0, 0, 0, Math.PI / 2);
  for (let i = 0; i <= 9; i++) duct.add("plain", torus(0.213, 0.012, 5, 20), METAL, 0, 0, -D / 2 + 0.3 + i * (D - 0.6) / 9);
  for (const z of [-3, 0.4, 3.6]) { duct.add("plain", rbox(0.16, 0.05, 0.46, 0.01), METAL, 0.17, -0.14, z, 0, 0, 0.75); for (let i = 0; i < 6; i++) duct.add("plain", box(0.12, 0.004, 0.012), { ...IRON, fine: true }, 0.19, -0.162, z - 0.18 + i * 0.072, 0, 0, 0.75); duct.add("plain", cyl(0.004, 0.004, 0.4, 4), IRON, 0, 0.38, z + 0.5); }
  duct.occ(0.36, 0.36, D, 0, -0.18, 0);
  k.add("plain", tube(roundPath([[-ROOM_X + 0.1, 3.86], [1.2, 3.86], [1.2, 3.7], [ROOM_X - 0.1, 3.7]], 0.08).map(([x, y]) => [x, y, BACK_Z + 0.08]), 0.016, 0, 6), METAL);

  // sallanan floresanlar: bazıları sönük
  const cool = new THREE.Color(0.78, 0.92, 1.0);
  for (let i = 0; i < 4; i++) for (const z of [2.1, 5.3]) {
    const x = -ROOM_X + (i + 0.5) * ROOM_X / 2 + (i === 1 ? 0.55 : 0), on = !(i === 1 && z > 5) && !(i === 3 && z < 3), f = k.sub(x, 3.42, z);
    f.add("plain", grid(1, 6, (u, v) => { const s = [[-0.13, -0.035], [-0.075, 0.03], [-0.03, 0.045], [0, 0.047], [0.03, 0.045], [0.075, 0.03], [0.13, -0.035]][Math.round(v * 6)]; return [(u - 0.5) * 1.36, s[1], -s[0]]; }), { c: "#d9d6cc", r: 0.5, m: 0.2 });
    f.add("plain", grid(1, 6, (u, v) => { const s = [[-0.13, -0.037], [-0.075, 0.028], [-0.03, 0.043], [0, 0.045], [0.03, 0.043], [0.075, 0.028], [0.13, -0.037]][Math.round(v * 6)]; return [(u - 0.5) * 1.36, s[1], s[0]]; }), { c: "#eae7dc", r: 0.4, e: on ? 0.5 : 0 });
    for (const s of [-1, 1]) { f.add("plain", box(0.02, 0.09, 0.2), IRON, s * 0.68, 0, 0); f.add("plain", cyl(0.003, 0.003, 0.54, 4), IRON, s * 0.5, 0.31, 0); for (const dz of [-0.045, 0.045]) f.add("plain", cyl(0.016, 0.016, 0.03, 8), METAL, s * 0.65, 0, dz, 0, 0, Math.PI / 2); }
    for (const dz of [-0.045, 0.045]) f.add("lit", cyl(0.0135, 0.0135, 1.28, 8, true), { c: on ? "#eef7ff" : "#3d4148", r: SIG.on, m: on ? 1 : 0 }, 0, 0, dz, 0, 0, Math.PI / 2);
    if (on) { glow.add(cool, f.pos(0, -0.06, 0), 2.1, 0.5, 0.2); for (const dx of [-0.42, 0, 0.42]) lamps.push({ p: f.pos(dx, -0.04, 0).toArray(), n: [0, -1, 0], k: 0.8, c: [0.66, 0.84, 1.0].map((v) => v * 1.35), R: 6.5, s: 0.25 }); }
  }

  // neon yazı: cam tüpler, duvara vuran hale
  const pink = "#ff1f86", sg = k.sub(signX, 2.44, BACK_Z), SH = 0.40, sw = neonText(sg, "PROJE SALONU", SH, pink, SIG.sign, 0.0185, 0.07);
  sg.add("halo", cell(plane(1024 / 82 * SH, 256 / 82 * SH), [0, 1 - 256 / 768, 1, 1]), { c: lin(pink).multiplyScalar(0.34).convertLinearToSRGB(), r: SIG.sign }, 0, 0, 0.006);
  // altındaki ve üstündeki bükümlü camgöbeği tüp
  const hw = sw / 2 + 0.24, cy = "#22d8f5"; for (const [s, y] of [[1, 0.42], [-1, -0.36]]) { const pts = roundPath([[-hw, y - s * 0.16], [-hw, y], [hw, y], [hw, y - s * 0.16]], 0.13, false, 7); sg.add("lit", tube(pts.map(([x, q]) => [x, q, 0.05]), 0.013, 0, 7), { c: cy, r: SIG.on, m: 1 }); for (const x of [-hw, 0, hw]) sg.add("plain", cyl(0.005, 0.005, 0.05, 5), { ...METAL, fine: true }, x, y - (x ? s * 0.12 : 0), 0.025, Math.PI / 2); }
  sg.add("plain", rbox(0.3, 0.1, 0.08, 0.01), IRON, sw / 2 + 0.55, -0.05, 0.04); sg.add("plain", tube([[sw / 2 + 0.24, 0.3, 0.05], [sw / 2 + 0.4, 0.12, 0.03], [sw / 2 + 0.5, 0, 0.05]], 0.005, 8, 5), IRON);
  const P = lin(pink), C = lin(cy); for (let i = 0; i < 6; i++) { const x = signX + (i / 5 - 0.5) * sw; lamps.push({ p: [x, 2.44, BACK_Z + 0.16], c: [P.r * 0.4, P.g * 0.4 + 0.01, P.b * 0.4], R: 5, s: 0.05, free: true }); if (i % 2) lamps.push({ p: [x - 0.2, 2.86, BACK_Z + 0.14], c: [C.r * 0.42, C.g * 0.42, C.b * 0.42], R: 4, s: 0.04, free: true }); }
  const signGlow = glow.add(P.clone().multiplyScalar(0.4), new THREE.Vector3(signX, 2.44, BACK_Z + 0.35), 5.4, 1.8, 0.35);

  // gizli köşe neonu (başta sönük)
  const sec = k.sub(secret.x, secret.y, secret.z, 0, secret.ry), green = "#38ff8a"; neonText(sec, "GİZLİ KÖŞE", 0.21, green, SIG.secret, 0.0105, 0.045, false);
  sec.add("halo", cell(plane(1024 / 96 * 0.21, 256 / 96 * 0.21), [0, 1 - 512 / 768, 1, 1 - 256 / 768]), { c: green, r: SIG.secret }, 0, 0, 0.006);
  const G = lin(green), secGlow = glow.add(G, sec.pos(0, 0, 0.3), 2.6, 1.0, 0), secPool = glow.add(G.clone().multiplyScalar(0.5), sec.pos(0, 0.02 - secret.y, 1.9), 2.6, 2.2, 0, true);
  return { signGlow, secGlow, secPool, signW: sw };
}

/** Vitrin cephesi: duvar, doğrama, cam. Kapı ayrı döner. */
export function buildFront(b: Batch, glow: GlowField, lamps: Lamp[]) {
  const k = new Part(b), Z = FRONT_Z, T = 0.14, winL = -5.6, winR = 5.6, sill = 0.75, head = 3.25, doorW = 1.3, doorH = 2.6, FR: Surf = { c: "#3a3b42", r: 0.34, m: 0.85 };
  const wall = (w: number, h: number, x: number, y: number) => k.add("plaster", box(w, h, T, Math.max(1, Math.round(w / 0.3)), Math.max(1, Math.round(h / 0.3)), 1), PAINT, x, y, Z + T / 2);
  wall(ROOM_X + winL, ROOM_H, (-ROOM_X + winL) / 2, ROOM_H / 2); wall(ROOM_X - winR, ROOM_H, (ROOM_X + winR) / 2, ROOM_H / 2); wall(winR - winL, ROOM_H - head, 0, (ROOM_H + head) / 2);
  const half = (winR - winL - doorW) / 2;
  for (const s of [-1, 1]) { const x = s * (doorW / 2 + half / 2); wall(half, sill, x, sill / 2); k.add("planks", grid(18, 4, (u, v) => [(0.5 - u) * half, v * (sill - 0.05), 0]), WOOD, x, 0, Z - 0.012); k.add("planks", rbox(half, 0.05, 0.2, 0.012, 2), WOOD_LIGHT, x, sill + 0.005, Z - 0.06); k.add("planks", rbox(half, 0.14, 0.03, 0.01), { c: new THREE.Color(0.7, 0.5, 0.42), r: 0.6 }, x, 0.07, Z - 0.02);
    for (let i = 0; i <= 4; i++) k.add("planks", rbox(0.07, sill - 0.2, 0.018, 0.005), WOOD_LIGHT, x + (i / 4 - 0.5) * (half - 0.07), 0.14 + (sill - 0.2) / 2, Z - 0.02); const cx = s * (ROOM_X + winR) / 2; k.add("planks", box(ROOM_X - winR, WAIN, 0.02, 4, 4, 1), WOOD, cx, WAIN / 2, Z - 0.01); }
  const bar = (w: number, h: number, x: number, y: number, d = 0.1) => k.add("plain", rbox(w, h, d, 0.012), FR, x, y, Z + d / 2 - 0.01);
  for (const mx of [winL, -3.6, -1.6, -doorW / 2, doorW / 2, 1.6, 3.6, winR]) { const dr = Math.abs(mx) === doorW / 2; bar(0.07, dr ? head : head - sill, mx, dr ? head / 2 : (head + sill) / 2); }
  bar(winR - winL, 0.07, 0, head); for (const s of [-1, 1]) bar(half, 0.07, s * (doorW / 2 + half / 2), sill); bar(doorW, 0.07, 0, doorH);
  k.add("glass", plane(winR - winL, head - sill), { c: "#000000", r: 0.04 }, 0, (head + sill) / 2, Z + 0.03, 0, Math.PI);
  k.add("plain", rbox(1.7, 0.014, 1.0, 0.006), { c: "#19171c", r: 0.95 }, 0, 0.007, Z - 0.75); for (let i = 0; i < 16; i++) k.add("plain", box(1.6, 0.004, 0.018), { c: "#2b2830", r: 1, fine: true }, 0, 0.016, Z - 1.2 + i * 0.06);

  // vitrinde asılı AÇIK neonu: sokaktan okunur
  const red = "#ff2a3c", o = k.sub(-2.6, 2.32, Z - 0.17); const w = neonText(o, "AÇIK", 0.36, red, SIG.open, 0.0125, 0.05, true, 1);
  o.add("lit", tube(roundPath([[-w / 2 - 0.2, -0.36], [-w / 2 - 0.2, 0.3], [w / 2 + 0.2, 0.3], [w / 2 + 0.2, -0.36]], 0.14, true, 6).map(([x, y]) => [x, y, 0.05]), 0.0095, 0, 7, true), { c: "#ffb23a", r: SIG.on, m: 1 });
  for (const y of [-0.22, 0.22]) o.add("plain", rbox(w + 0.44, 0.014, 0.008, 0.003), IRON, 0, y, 0.0); for (const x of [-0.45, 0.45]) o.add("plain", cyl(0.0035, 0.0035, 0.98, 4), IRON, x, 0.7, 0.0);
  const RC = lin(red); glow.add(RC.multiplyScalar(0.6), o.pos(0, 0, 0.02), 2.4, 1.3, 0.35); lamps.push({ p: o.pos(0, 0, -0.12).toArray(), c: [0.7, 0.06, 0.07], R: 4.5, s: 0.2, free: true });
  // alacakaranlık: vitrinden giren ışık
  for (const x of [-4.4, -2.2, 0, 2.2, 4.4]) lamps.push({ p: [x, 2.0, Z + 0.35], n: [0, -0.35, -0.94], k: 1.2, c: [1.1, 0.72, 0.95].map((v) => v * 1.5), R: 7, s: 1.4, free: true });

  const DOOR_X = -0.6, door = new THREE.Group(); door.position.set(DOOR_X, 0, Z + 0.05); door.updateMatrixWorld(); const db = new Batch(), d = new Part(db);
  for (const [bw, bh, x, y] of [[0.06, doorH - 0.04, 0.03, doorH / 2], [0.06, doorH - 0.04, 1.17, doorH / 2], [1.2, 0.2, 0.6, 0.12], [1.2, 0.07, 0.6, doorH - 0.055]]) d.add("plain", rbox(bw, bh, 0.05, 0.01), FR, x, y, 0);
  for (const s of [-1, 1]) { d.add("plain", cyl(0.016, 0.016, 0.9, 12), { c: "#c9a052", r: 0.22, m: 1 }, 1.06, 1.12, s * 0.075); for (const y of [0.74, 1.5]) d.add("plain", cyl(0.011, 0.011, 0.07, 8), { c: "#c9a052", r: 0.25, m: 1 }, 1.06, y, s * 0.04, Math.PI / 2); }
  d.add("plain", lathe([[0.0, 0.0], [0.035, 0.004], [0.05, 0.03], [0.055, 0.05]], 14), { c: "#d6a645", r: 0.2, m: 1 }, 0.16, doorH - 0.17, -0.06); // kapı çıngırağı
  return { door, doorBatch: db, glassRects: [[winR - winL, head - sill, 0, (head + sill) / 2], [doorW, head - doorH, 0, (head + doorH) / 2]], doorGlass: [doorW - 0.18, doorH - 0.3, 0.6, doorH / 2 + 0.06], DOOR_X };
}
