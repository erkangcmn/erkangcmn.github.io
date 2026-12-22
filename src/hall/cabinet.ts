// Oyun makinesi: üç farklı yan silüet, ortak gövde ölçüleri. Jeton, ekran ve panel çerçeveleri (F) hepsinde aynıdır.
import * as THREE from "three";
import { box, rbox, cyl, plane, ball, lathe, tube, grid, molding, roundPath, cell, lin, Part, type Pt, type Surf, type Batch } from "./kit";
import { BODY_W, CTRL, F, INNER_W, ROOM_X, SCREEN, SIDE_T, slotFor, type EdgeFrame, type Project } from "./layout";
import { capCell, extra, marqCell, panCell, sideCell } from "./art";
import { SIG, signals } from "./material";
import type { Lamp } from "./bake";
import type { Glow, GlowField } from "./glow";

export interface ScreenSource { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; tex: THREE.Texture; draw: unknown }
export interface Machine extends Record<string, unknown> {
  p: Project; i: number; group: THREE.Group; mode: string; modeT: number; door: THREE.Group; scrGroup: THREE.Group;
  stick: { position: { x: number } }; note?: THREE.Mesh; mGlow: Glow; sGlow: Glow; pool: Glow;
}
/* Yan silüetler: [z, y, köşe yarıçapı], önden yukarı, sonra tepeden arkaya. */
const SHAPES: number[][][] = [
  // klasik: düz hatlar, yumuşak köşeler
  [[0.262, 0.02], [0.262, 0.84, 0.05], [0.535, 0.925, 0.03], [0.535, 1.062, 0.035], [0.335, 1.128, 0.06], [0.185, 1.545, 0.03], [0.268, 1.572, 0.02], [0.268, 1.868, 0.05], [-0.30, 1.868, 0.05], [-0.445, 1.645, 0.06], [-0.445, 0.02]],
  // kavisli: derin boyun, yuvarlak alın
  [[0.262, 0.02], [0.262, 0.62, 0.3], [0.40, 0.86, 0.14], [0.565, 0.93, 0.05], [0.565, 1.07, 0.06], [0.34, 1.10, 0.16], [0.17, 1.46, 0.22], [0.325, 1.615, 0.1], [0.325, 1.80, 0.13], [0.12, 1.905, 0.16], [-0.445, 1.86, 0.2], [-0.445, 0.02]],
  // köşeli: derin yanlar, öne uzanan başlık
  [[0.275, 0.02], [0.275, 0.80, 0.02], [0.555, 0.89, 0.02], [0.555, 1.075, 0.02], [0.44, 1.10, 0.03], [0.275, 1.50, 0.03], [0.365, 1.555, 0.02], [0.345, 1.89, 0.03], [-0.36, 1.89, 0.03], [-0.445, 1.78, 0.03], [-0.445, 0.02]],
];
const TRIMS: Record<Project["trim"], Surf> = { chrome: { c: "#d9dde2", r: 0.2, m: 1 }, yellow: { c: "#e9b21e", r: 0.34, m: 0 }, black: { c: "#17161a", r: 0.38, m: 0 } };
const BLACK: Surf = { c: "#121116", r: 0.5 }, STEEL: Surf = { c: "#a9adb3", r: 0.3, m: 1 }, CHROME: Surf = { c: "#dfe2e6", r: 0.14, m: 1 }, DARK: Surf = { c: "#050506", r: 0.7 };
const BTN = ["#d3202a", "#f0b81a", "#1f5fd8", "#d3202a", "#f0b81a", "#1f5fd8"];
const FL = (s: Surf): Surf => ({ ...s, fine: true });

function sidePanel(k: Part, i: number, shape: Pt[], sx: number, trim: Surf) {
  const top = Math.max(...shape.map((p) => p[1])), ys = [...new Set(shape.map((p) => +p[1].toFixed(4)))].sort((a, b) => a - b).filter((y, n, a) => n === 0 || y === top || y - a[n - 1] > 0.004 || n % 3 === 0);
  for (let y = 0.12; y < 1.85; y += 0.12) if (!ys.some((q) => Math.abs(q - y) < 0.05)) ys.push(+y.toFixed(3)); ys.sort((a, b) => a - b);
  const span = ys.map((y) => { let lo = 9, hi = -9; const Y = Math.min(Math.max(y, 0.0201), top - 1e-4); for (let j = 0; j < shape.length; j++) { const a = shape[j], b = shape[(j + 1) % shape.length]; if ((a[1] - Y) * (b[1] - Y) > 0 || a[1] === b[1]) continue; const z = a[0] + (b[0] - a[0]) * (Y - a[1]) / (b[1] - a[1]); lo = Math.min(lo, z); hi = Math.max(hi, z); } return [lo, hi]; });
  const r = sideCell(i), xo = sx * (INNER_W / 2 + SIDE_T), xi = sx * INNER_W / 2, NU = 3;
  const face = (x: number, dir: number, from: number) => { const y0 = ys.findIndex((y) => y >= from), n = ys.length - 1 - y0;
    return grid(NU, n, (u, v) => { const q = y0 + Math.round(v * n), [a, b] = span[q], t = dir > 0 ? 1 - u : u; return [x, ys[q], a + (b - a) * t]; }, (u, v) => { const q = y0 + Math.round(v * n), [a, b] = span[q], t = dir > 0 ? 1 - u : u, z = a + (b - a) * t; return [r[0] + (r[2] - r[0]) * (z + 0.46) / 1.03, r[1] + (r[3] - r[1]) * ys[q] / 2.06]; }); };
  k.add("art", face(xo, sx, 0), { r: 0.42 });
  k.add("plain", face(xi, -sx, 0.8), { c: "#17151b", r: 0.55 });
  k.add("plain", molding(shape, sx * (INNER_W / 2 + SIDE_T / 2), SIDE_T + 0.004, 0.0075), trim);
}
/** İç içe yuvarlak dikdörtgen halkalardan kalıp çerçeve. */
function loft(rings: { w: number; h: number; z: number; r: number; cy?: number }[], per = 5) {
  const pts = rings.map(({ w, h, r, cy = 0 }) => { const o: number[][] = []; for (let c = 0; c < 4; c++) { const sx = c === 0 || c === 3 ? 1 : -1, sy = c < 2 ? 1 : -1; for (let q = 0; q <= per; q++) { const a = (c + q / per) * Math.PI / 2; o.push([sx * (w / 2 - r) + Math.cos(a) * r, sy * (h / 2 - r) + Math.sin(a) * r + cy]); } } o.push(o[0]); return o; });
  const n = pts[0].length - 1; return grid(n, rings.length - 1, (u, v) => { const j = Math.round(v * (rings.length - 1)), p = pts[j][Math.round(u * n) % n]; return [p[0], p[1], rings[j].z]; });
}
const strip = (f: EdgeFrame, t0: number, t1: number, nv: number, w = INNER_W, nu = 6) => grid(nu, nv, (u, v) => [(u - 0.5) * w, (t0 + (t1 - t0) * v - 0.5) * f.L, 0]);
const screw = (k: Part, x: number, y: number, z: number, r = 0.006) => { k.add("plain", new THREE.CircleGeometry(r, 8), FL(STEEL), x, y, z + 0.001); k.add("plain", plane(r * 1.5, r * 0.3), FL(DARK), x, y, z + 0.002, 0, 0, 0.6); };

export class CabinetMaker {
  private crt = (() => { const g = plane(SCREEN.w, SCREEN.h, 16, 12), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / (SCREEN.w / 2), v = p.getY(i) / (SCREEN.h / 2); p.setZ(i, 0.016 * (1 - u * u) * (1 - v * v)); } g.computeVertexNormals(); return g; })();
  private sticks: { M: THREE.Matrix4; x: number }[] = []; private stickMesh?: THREE.InstancedMesh;
  readonly lamps: Lamp[] = [];
  constructor(private batch: Batch, private glow: GlowField, private o: { makeScreen(p: Project): ScreenSource; hitBoxes: THREE.Object3D[]; doorMeshes: THREE.Object3D[] }) {}

  build(p: Project, i: number): Machine {
    const g = new THREE.Group(), slot = p.corner === "backLeft" ? { x: -ROOM_X + 0.8, z: 0, ry: 0.45 } : slotFor(i);
    g.position.set(slot.x, 0, slot.z); g.rotation.y = slot.ry; g.updateMatrixWorld();
    const k = new Part(this.batch, g.matrixWorld.clone()), model = p.arcade ? 2 : [1, 0, 2, 1, 0, 1, 2, 0, 1, 0][i] ?? 0, trim = TRIMS[p.trim], shape = roundPath(SHAPES[model], 0.03, false, 4);
    k.occ(BODY_W, 0.86, 0.66, 0, 0, -0.09).occ(BODY_W, 1.0, 0.54, 0, 0.86, -0.15).occ(BODY_W, 0.16, 0.9, 0, 0.87, 0.05).shadow(1.0, 1.0, 0, -0.06, 0.92).shadow(1.5, 1.5, 0, 0, 0.5);
    for (const sx of [-1, 1]) sidePanel(k, i, shape, sx, trim);

    // gövde: ön kapak, dip levhası, panel altı, tepe ve arka
    const paint: Surf = { c: p.paint, r: 0.45 }, fr = k.on(F.front.mat(0.5));
    fr.add("plain", strip(F.front, 0.02, 1, 10), { c: lin(p.paint).multiplyScalar(0.8).convertLinearToSRGB(), r: 0.5 });
    fr.add("plain", rbox(INNER_W, 0.15, 0.01, 0.004), { c: "#7d8086", r: 0.42, m: 0.9, tint: (q, c) => c.multiplyScalar(0.55 + 0.45 * Math.sin(q.x * 31 + q.y * 7) ** 2) }, 0, -F.front.L / 2 + 0.095, 0.004);
    for (const sx of [-0.29, 0.29]) for (const y of [0.035, 0.155]) screw(fr, sx, -F.front.L / 2 + y, 0.0095);
    k.on(F.under.mat(0.5)).add("plain", strip(F.under, 0, 1, 2), BLACK); k.on(F.marquee.mat(0.5)).add("plain", strip(F.marquee, 0, 1, 1), BLACK);
    k.add("plain", box(INNER_W, 0.02, 0.5), paint, 0, 1.838, -0.03); k.add("plain", box(INNER_W, 1.62, 0.02), BLACK, 0, 0.83, -0.41); k.add("plain", box(INNER_W, 0.02, 0.27), paint, 0, 1.73, -0.355, -1.0);
    for (const sx of [-0.26, 0.26]) for (const z of [-0.34, 0.17]) k.add("plain", cyl(0.02, 0.026, 0.03, 10), BLACK, sx, 0.015, z);

    // hoparlör ızgarası (jeton kapısının üstünde) ve havalandırma
    const sp = fr.sub(0, 0.342, 0.001); sp.add("plain", rbox(0.40, 0.066, 0.008, 0.004), BLACK, 0, 0, 0);
    for (let r = 0; r < 4; r++) for (const sx of [-0.095, 0.095]) sp.add("plain", rbox(0.165, 0.006, 0.006, 0.002), FL({ c: "#3a3940", r: 0.35, m: 0.8 }), sx, (r - 1.5) * 0.013, 0.005, -0.5);
    for (const sx of [-0.19, 0.19]) screw(sp, sx, 0, 0.005, 0.005);

    const door = this.coinDoor(k, g, p, i);
    this.controls(k, p, i);

    // ekran çerçevesi: kalıp plastik, tüpe doğru içe eğimli
    const sc = k.on(F.screen.mat(0.5)), L = F.screen.L, cy = SCREEN.cy, inner = lin(p.scr);
    sc.add("plain", loft([{ w: INNER_W - 0.002, h: L, z: 0.026, r: 0.004 }, { w: 0.53, h: 0.412, z: 0.027, r: 0.03, cy }, { w: 0.512, h: 0.396, z: 0.024, r: 0.032, cy }, { w: 0.462, h: 0.348, z: -0.001, r: 0.022, cy }]), { c: "#131218", r: 0.42, tint: (q, c) => { const e = q.z < 0.02 ? 1 : 0; c.r += inner.r * 0.05 * e; c.g += inner.g * 0.05 * e; c.b += inner.b * 0.05 * e; } });
    sc.add("pan", cell(plane(0.42, 0.041), capCell()), { r: 0.42, fine: true }, 0, -L / 2 + 0.029, 0.0275);
    for (const [x, y] of [[-0.295, 0.215], [0.295, 0.215], [-0.295, -0.215], [0.295, -0.215]]) screw(sc, x, y, 0.028);
    sc.add("glass", this.crt.clone(), { c: "#000000", r: 0.05, e: 0.35 }, 0, cy, 0.004); // tüpün camı: yalnız odanın yansıması
    sc.add("glass", plane(INNER_W - 0.01, L - 0.01), { c: "#000000", r: 0.03, e: 0.4 }, 0, 0, 0.034);
    const scrGroup = new THREE.Group(); F.screen.mat(0.5 + cy / L, 0.003).decompose(scrGroup.position, scrGroup.quaternion, scrGroup.scale); g.add(scrGroup);
    const S = this.o.makeScreen(p), scr = new THREE.Mesh(this.crt, screenMaterial(S.tex, S.canvas.width, S.canvas.height)); scr.name = "hall:screen"; scrGroup.add(scr);

    // tabela kutusu: alüminyum çıtalar, arkadan ışıklı pleksi
    const mq = k.on(F.marquee.mat(0.5)), ML = F.marquee.L; mq.add("marq", cell(plane(INNER_W - 0.012, ML - 0.03), marqCell(i)), { r: SIG.marquee + i, m: 0 }, 0, 0, 0.006);
    for (const s of [-1, 1]) { mq.add("plain", rbox(INNER_W, 0.02, 0.022, 0.004), trim, 0, s * (ML / 2 - 0.008), 0.008); mq.add("plain", box(0.012, ML, 0.016), BLACK, s * (INNER_W / 2 - 0.006), 0, 0.006); }

    // elektrik kablosu duvar prizine iner
    k.add("plain", tube(roundPath([[0.24, 0.16], [0.30, 0.10], [0.36, 0.012], [0.44, 0.012], [0.47, 0.10], [0.47, 0.27]], 0.05).map(([x, y]) => [x, y, -0.40]), 0.006, 0, 5), FL(BLACK));

    // ışıklar: tabela, ekran ve üstteki sıcak spot
    const lamp = (q: THREE.Vector3, n: number[], c: THREE.Color, s: number, R: number, kk = 1, soft = 0.12) => { const d = new THREE.Vector3(n[0], n[1], n[2]).transformDirection(g.matrixWorld); this.lamps.push({ p: k.pos(q.x, q.y, q.z).toArray(), n: d.toArray(), c: [c.r * s, c.g * s, c.b * s], R, k: kk, s: soft }); };
    const c1 = lin(p.c1).lerp(new THREE.Color(1, 0.8, 0.6), 0.25), scrC = lin(p.scr).lerp(new THREE.Color(1, 1, 1), 0.12);
    lamp(F.marquee.at(0.5, 0.05), [0, -0.35, 0.94], c1, 0.7, 2.8, 0.7, 0.3); lamp(F.screen.at(0.56, 0.06), [0, F.screen.n.y * 0.4 - 0.25, 0.95], scrC, 0.8, 3.0, 0.8, 0.3);
    lamp(new THREE.Vector3(0, 3.25, 1.15), [0, -0.93, -0.36], new THREE.Color(1, 0.64, 0.32), 9.5, 4.2, 9, 0.2);

    const mGlow = this.glow.add(lin(p.c1).multiplyScalar(0.38), k.pos(...F.marquee.at(0.5, 0.1).toArray()), 1.5, 0.75, 0.42), sGlow = this.glow.add(lin(p.scr).multiplyScalar(0.2), k.pos(...F.screen.at(0.55, 0.1).toArray()), 0.95, 0.8, 0.3), pool = this.glow.add(lin(p.scr).multiplyScalar(0.35), k.pos(0, 0.012, 0.95), 1.5, 1.2, 0.3, true);

    const hb = new THREE.Mesh(new THREE.BoxGeometry(0.74, 1.88, 0.98), new THREE.MeshBasicMaterial({ visible: false })); hb.position.set(0, 0.94, 0.04); hb.userData.machine = i; g.add(hb); this.o.hitBoxes.push(hb);
    return { p, i, group: g, mode: "attract", modeT: 0, door, scrGroup, stick: this.sticks[i] && this.stickHandle(i), lamps: [{ mat: { color: signals[SIG.lamp + i] }, glow: this.glow.add(new THREE.Color(1, 0.05, 0.03), k.pos(...F.front.at(0.6 + 0.155 / F.front.L, 0.03).toArray()), 0.26, 0.11, 0.35) }],
      sCanvas: S.canvas, sCtx: S.ctx, sTex: S.tex, draw: S.draw, marqMat: { color: signals[SIG.marquee + i] }, mGlow, sGlow, pool, fine: [], fineOn: true } as Machine;
  }

  /** Metal jeton kapısı: menteşe, kilit, iki yuva, iade düğmeleri. Yuva yeri insertCoin ile aynı: (0,07; 0,09). */
  private coinDoor(k: Part, g: THREE.Group, p: Project, i: number) {
    const M = F.front.mat(0.6, 0.004), d = k.on(M), door = new THREE.Group(); M.decompose(door.position, door.quaternion, door.scale); g.add(door);
    d.add("plain", rbox(0.366, 0.426, 0.012, 0.005), { c: "#6f7278", r: 0.36, m: 1 }, 0, 0, 0); d.add("art", cell(rboxFace(0.332, 0.392), extra("coin")), { r: 0.4, m: 0.8 }, 0, 0, 0.0095); d.add("plain", rbox(0.336, 0.396, 0.006, 0.003), { c: "#45474d", r: 0.34, m: 1 }, 0, 0, 0.006);
    for (const x of [-0.07, 0.07]) {
      const c = d.sub(x, 0.09, 0.010); c.add("plain", rbox(0.066, 0.094, 0.010, 0.006), STEEL, 0, 0, 0.002); c.add("plain", rbox(0.024, 0.058, 0.006, 0.003), CHROME, 0, 0.002, 0.007); c.add("plain", box(0.0065, 0.044, 0.002), DARK, 0, 0.002, 0.0098);
      d.add("plain", cyl(0.0165, 0.0185, 0.008, 14), CHROME, x, 0.155, 0.012, Math.PI / 2); d.add("lit", ball(0.0125, 12, 6), { c: "#ff2a18", r: SIG.lamp + i, m: 0 }, x, 0.155, 0.013);
      d.add("plain", rbox(0.05, 0.034, 0.008, 0.004), DARK, x, -0.045, 0.010); d.add("plain", rbox(0.038, 0.022, 0.004, 0.002), FL(STEEL), x, -0.040, 0.013, 0.35);
    }
    d.add("plain", cyl(0.017, 0.019, 0.008, 14), CHROME, 0, -0.045, 0.013, Math.PI / 2); d.add("plain", box(0.003, 0.014, 0.001), FL(DARK), 0, -0.045, 0.0175);
    for (const y of [-0.13, 0, 0.13]) d.add("plain", cyl(0.0065, 0.0065, 0.07, 8), STEEL, -0.176, y, 0.010);
    for (const [x, y] of [[-0.15, 0.18], [0.15, 0.18], [-0.15, -0.18], [0.15, -0.18]]) screw(d, x, y, 0.0105);
    const pick = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.40), new THREE.MeshBasicMaterial({ visible: false })); pick.position.z = 0.012; pick.userData.machine = i; door.add(pick); this.o.doorMeshes.push(pick); void p;
    return door;
  }

  private controls(k: Part, p: Project, i: number) {
    const top = k.on(F.panel.mat(0.5, 0.002)); top.add("pan", cell(grid(8, 4, (u, v) => [(u - 0.5) * INNER_W, (v - 0.5) * F.panel.L, 0]), panCell(i)), { r: 0.33 });
    k.on(F.lip.mat(0.5)).add("plain", rbox(INNER_W, F.lip.L + 0.006, 0.02, 0.008, 2), { c: p.c1, r: 0.35, e: 0.04 }, 0, 0, -0.004);
    const [jx, jy] = CTRL.stick;
    top.add("plain", lathe([[0.036, 0], [0.036, 0.003], [0.030, 0.006], [0.008, 0.008]], 18), BLACK, jx, jy, 0, Math.PI / 2);
    this.sticks[i] = { M: k.on(F.panel.mat(0.5, 0.002)).M.clone(), x: jx };
    CTRL.buttons.forEach(([x, y], n) => {
      top.add("plain", lathe([[0.0225, 0], [0.0225, 0.004], [0.0205, 0.007], [0.0178, 0.0072], [0.0172, 0.004]], 12), { c: BTN[n], r: 0.3 }, x, y, 0, Math.PI / 2);
      top.add("plain", lathe([[0.0165, 0.004], [0.0165, 0.0115], [0.0145, 0.0132], [0.008, 0.0112], [0, 0.0104]], 12), { c: BTN[n], r: 0.22, e: 0.05 }, x, y, 0, Math.PI / 2);
    });
    const [sx, sy] = CTRL.start; top.add("plain", lathe([[0.014, 0], [0.014, 0.004], [0.010, 0.005], [0.010, 0.010], [0, 0.0085]], 12), { c: "#efe9dc", r: 0.3 }, sx, sy, 0, Math.PI / 2);
    for (const [x, y] of [[-0.3, 0.11], [0.3, 0.11], [-0.3, -0.11], [0.3, -0.11]]) screw(top, x, y, 0.0015, 0.005);
  }

  /** Bütün joystickler tek çizim; tutamaç yalnız x konumunu değiştirir. */
  private stickHandle(i: number) { const self = this, s = this.sticks[i], m = new THREE.Matrix4(); let x = s.x; return { position: { get x() { return x; }, set x(v: number) { x = v; self.stickMesh?.setMatrixAt(i, m.makeTranslation(v, CTRL.stick[1], 0).premultiply(s.M)); if (self.stickMesh) self.stickMesh.instanceMatrix.needsUpdate = true; } } }; }
  finishSticks(b: Batch, mat: THREE.Material, bake: (p: THREE.Vector3, n: THREE.Vector3) => number[]) {
    const k = new Part(b); k.add("plain", cyl(0.0052, 0.0052, 0.08, 8), CHROME, 0, 0, 0.044, Math.PI / 2); k.add("plain", cyl(0.0085, 0.0075, 0.014, 10), CHROME, 0, 0, 0.074, Math.PI / 2); k.add("plain", ball(0.0205, 14, 9), { c: "#c8141c", r: 0.16 }, 0, 0, 0.092);
    const g = b.finish({ plain: mat })[0].mesh.geometry, n = this.sticks.length, a = new Float32Array(n * 4), m = (this.stickMesh = new THREE.InstancedMesh(g, mat, n));
    this.sticks.forEach((s, i) => { const M = new THREE.Matrix4().makeTranslation(s.x, CTRL.stick[1], 0).premultiply(s.M); m.setMatrixAt(i, M); a.set(bake(new THREE.Vector3(0, 0, 0.1).applyMatrix4(M), new THREE.Vector3(0, 0, 1).transformDirection(M)), i * 4); });
    g.setAttribute("aBake", new THREE.InstancedBufferAttribute(a, 4)); m.frustumCulled = false; m.name = "hall:sticks"; return m;
  }
}
const rboxFace = (w: number, h: number) => plane(w, h, 2, 2);

/** Tüplü ekran: tarama çizgisi, renk maskesi, kenar karartması. Uzaktan bakınca çizgiler kendiliğinden kaybolur. */
function screenMaterial(tex: THREE.Texture, w: number, h: number) {
  const m = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false });
  // Ekran her saniye onlarca kez yüklenir: sRGB doku biçimine yükleme yavaş olduğundan ham yüklenip gölgelendiricide çözülür
  m.onBeforeCompile = (s) => {
    s.uniforms.uRes = { value: new THREE.Vector2(w, h) };
    s.fragmentShader = "uniform vec2 uRes;\n" + s.fragmentShader.replace("#include <map_fragment>", `
      vec4 px=texture2D(map,vMapUv); vec3 c=mix(px.rgb/12.92,pow((px.rgb+.055)/1.055,vec3(2.4)),step(.04045,px.rgb));
      vec2 q=vMapUv*uRes; float fy=fwidth(q.y), line=.5+.5*cos(6.28318*(q.y-.5)), k=clamp(1.-fy*1.6,0.,1.);
      c*=1.+(line*.55-.33)*k; float tri=fract(q.x*2.); vec3 mask=vec3(step(tri,.334),step(.334,tri)*step(tri,.667),step(.667,tri)); c*=mix(vec3(1.),.72+mask*.84,.5*clamp(1.-fwidth(q.x)*4.,0.,1.));
      vec2 d=abs(vMapUv*2.-1.); c*=1.-.42*pow(max(d.x,d.y),5.)-.18*dot(d*d,d*d); vec2 r=max(d-vec2(.93,.91),0.)/vec2(.07,.09); c*=1.-smoothstep(.85,1.,length(r));
      diffuseColor.rgb*=c*1.12+vec3(.0015,.0018,.003);`);
  };
  m.customProgramCacheKey = () => "arcade-screen2"; return m;
}
