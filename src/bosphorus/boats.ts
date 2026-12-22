// Tekne geometrileri: gövde, şehir hatları vapuru, balıkçı teknesi, sandal.
import { Geo, K, L, hyp } from "./kit";
type V3 = [number, number, number];

/** Burun +x yönünde. bands: su hattından yukarı doğru [yükseklik oranı, renk]. */
export function hull(g: Geo, len: number, beam: number, h: number, draft: number, o: { sheer?: number; stern?: number; n?: number; bands: [number, number][]; layer?: number; inside?: number }) {
  const n = o.n ?? 16, sheer = o.sheer ?? h * 0.4, pts: V3[][] = [], bands = o.bands;
  for (let i = 0; i <= n; i++) {
    const t = i / n, bow = Math.max(0, (t - 0.52) / 0.48), st = Math.max(0, (0.22 - t) / 0.22), b = (beam / 2) * (1 - Math.pow(bow, 2.1)) * (1 - (o.stern ?? 0.3) * st * st), top = h + sheer * (bow * bow + 0.3 * st * st), x0 = -len / 2 + len * t, row: V3[] = [];
    row.push([x0 - bow * len * 0.05, -draft * (1 - bow * 0.5), 0]); row.push([x0 - bow * len * 0.035, -draft * 0.55, b * 0.72]); for (const [f] of bands) row.push([x0 + bow * bow * len * 0.03 * f, top * f, b * (0.93 + 0.07 * f)]); pts.push(row);
  }
  const m = pts[0].length;
  for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) {
    g.paint(j < 2 ? bands[0][1] : bands[j - 1][1], o.layer ?? L.metal); const a = pts[i][j], b = pts[i + 1][j], c = pts[i + 1][j + 1], d = pts[i][j + 1], M = (p: V3): V3 => [p[0], p[1], -p[2]], u = (i / n) * len * 0.4, u1 = ((i + 1) / n) * len * 0.4;
    g.quad(a, b, c, d, u, a[1] * 0.4, u1, c[1] * 0.4); g.quad(M(b), M(a), M(d), M(c), u1, a[1] * 0.4, u, c[1] * 0.4);
    if (o.inside && j >= 1) { g.paint(o.inside, o.layer ?? L.metal); const I = (p: V3): V3 => [p[0], p[1], p[2] * 0.93]; g.quad(I(b), I(a), I(d), I(c), u, 0, u1, 1); g.quad(M(I(a)), M(I(b)), M(I(c)), M(I(d)), u, 0, u1, 1); }
  }
  for (let j = 0; j < m - 1; j++) { const a = pts[0][j], d = pts[0][j + 1]; g.paint(j < 2 ? bands[0][1] : bands[j - 1][1], o.layer ?? L.metal); g.quad([a[0], a[1], -a[2]], a, d, [d[0], d[1], -d[2]], 0, 0, 2, 1); }
  return pts.map((r) => r[m - 1]);
}
/** Uçları yuvarlak üst yapı katı. */
function deckHouse(g: Geo, x0: number, x1: number, hw: number, y: number, h: number, color: number, windows: boolean, over = 0.5) {
  const p: [number, number][] = [], S = 6; for (let i = 0; i <= S; i++) { const a = -Math.PI / 2 + (i / S) * Math.PI; p.push([x1 - hw * 0.9 + Math.cos(a) * hw * 0.9, Math.sin(a) * hw]); } for (let i = 0; i <= S; i++) { const a = Math.PI / 2 + (i / S) * Math.PI; p.push([x0 + hw * 0.55 + Math.cos(a) * hw * 0.55, Math.sin(a) * hw]); }
  let u = 0; const cx = (x0 + x1) / 2, n = p.length;
  for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], l = hyp(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(l / 1.9)); g.paint(color, windows ? L.cabin : L.metal, windows ? K.litFacade : K.solid); g.quad([b[0], y, b[1]], [a[0], y, a[1]], [a[0], y + h, a[1]], [b[0], y + h, b[1]], u + k, 1, u, 2); u += k;
    const e = (q: [number, number]): [number, number] => [cx + (q[0] - cx) * (1 + over / (x1 - cx)), q[1] * (1 + over / hw)], A = e(a), B = e(b); g.paint(0xf4f1ea, L.metal); g.quad([B[0], y + h, B[1]], [A[0], y + h, A[1]], [A[0], y + h + 0.22, A[1]], [B[0], y + h + 0.22, B[1]]); g.tri([A[0], y + h + 0.22, A[1]], [B[0], y + h + 0.22, B[1]], [cx, y + h + 0.24, 0], 0, 0, 1, 0, 1, 1); g.tri([B[0], y + h, B[1]], [A[0], y + h, A[1]], [cx, y + h, 0], 0, 0, 1, 0, 1, 1); }
}
export function ferry(g: Geo) {
  g.at(0, 0, 0); g.seed = 30; g.shade(-1, 2, 0.6, 1).flood(0, 1, 0, 0); const top = hull(g, 62, 11.4, 2.7, 1.2, { sheer: 1.5, stern: 0.35, n: 20, bands: [[0.12, 0x9c2a22], [0.62, 0x16202c], [0.74, 0xe8c25a], [1, 0xf4f1ea]] });
  g.paint(0x8a7660, L.planks); for (let i = 0; i < top.length - 1; i++) { const a = top[i], b = top[i + 1]; g.quad([a[0], a[1] - 0.35, a[2]], [b[0], b[1] - 0.35, b[2]], [b[0], b[1] - 0.35, -b[2]], [a[0], a[1] - 0.35, -a[2]], 0, i, 4, i + 1); }
  g.shade(0, 1, 1, 1); deckHouse(g, -25, 20, 4.9, 2.4, 2.8, 0xf6f3ec, true, 0.7); deckHouse(g, -21, 15.5, 4.3, 5.42, 2.6, 0xf6f3ec, true, 1.1); deckHouse(g, 7.5, 13.5, 2.7, 8.24, 2.3, 0xe9dcc0, true, 0.5);
  g.paint(0xe2ab3a, L.metal); g.lathe(-3, 8.2, 0, [[1.75, 0], [1.6, 3.6], [1.62, 3.6]], 14, { round: true }); g.paint(0x9c2a22, L.metal); g.lathe(-3, 10.2, 0, [[1.7, 0], [1.69, 0.6]], 14); g.paint(0x17181c, L.metal); g.lathe(-3, 11.8, 0, [[1.68, 0], [1.7, 1], [1.45, 1], [1.4, 0.2], [0, 0.2]], 14);
  g.paint(0xe9e4d8, L.metal); g.cyl(10, 10.6, 0, 0.12, 0.05, 6, 6); g.cyl(-19, 8.2, 0, 0.1, 0.05, 5, 6); g.tube([[10, 16, 0], [-3, 13, 0], [-19, 13, 0]], 0.03, 3);
  for (const s of [-1, 1]) { for (const x of [-14, -8.5, 2.5]) { g.paint(0xe8622a, L.metal); g.lathe(x, 8.75, s * 3.6, [[0, -0.5], [0.7, -0.15], [0.8, 0.2], [0, 0.5]], 8, { round: true }); g.paint(0xe9e4d8, L.metal); g.box(x, 8.2, s * 3.6, 0.1, 1.5, 0.1); }
    g.paint(0xf0ede6, L.metal); for (const y of [6.3, 6.7]) g.box(-24, y, s * 4.6, 7, 0.06, 0.06); for (const y of [9.1, 9.5]) g.box(-12, y, s * 4.9, 20, 0.05, 0.05); for (let i = 0; i < 11; i++) g.box(-22 + i * 2, 8.4, s * 4.9, 0.06, 1.1, 0.06); g.paint(0x25262a, L.noise); for (let i = 0; i < 6; i++) g.lathe(-20 + i * 7, 1.6, s * 5.78, [[0.12, -0.4], [0.5, -0.2], [0.5, 0.2], [0.12, 0.4]], 5, { round: true }); }
  g.paint(0xe9e4d8, L.metal); g.tube([[-29, 3, 0], [-31.5, 6.6, 0]], 0.05, 4); g.paint(0xffffff, L.flag).flood(0, 1, 0.15, 0.15); g.quad([-33.6, 4.9, 0.3], [-31, 5, 0], [-31.5, 6.6, 0], [-33.9, 6.4, 0.3], 1, 0, 0, 1); g.quad([-31, 5, 0], [-33.6, 4.9, 0.3], [-33.9, 6.4, 0.3], [-31.5, 6.6, 0], 0, 0, 1, 1);
  g.flood(0, 1, 1, 1).paint(0xffe2a8, L.metal, K.light); g.box(10, 16.4, 0, 0.35, 0.35, 0.35); g.box(-19, 13.1, 0, 0.3, 0.3, 0.3); for (let i = 0; i < 7; i++) for (const s of [-1, 1]) g.box(-20 + i * 5.6, 5.1, s * 5.3, 0.5, 0.12, 0.2); g.paint(0xff2015, L.metal, K.light); g.box(9.5, 9.6, -3.2, 0.3, 0.3, 0.2); g.paint(0x18ff50, L.metal, K.light); g.box(9.5, 9.6, 3.2, 0.3, 0.3, 0.2); g.flood(0, 1, 0, 0);
}
export function fishingBoat(g: Geo) {
  g.at(0, 0, 0); g.seed = 90; g.shade(-0.6, 1, 0.6, 1).flood(0, 1, 0, 0); hull(g, 9.5, 3.1, 1.05, 0.5, { sheer: 0.9, stern: 0.25, n: 12, layer: L.siding, inside: 0x8c7a62, bands: [[0.15, 0xa03a2a], [0.8, 0xf0ece0], [1, 0x2a6a9a]] });
  g.paint(0x9a8468, L.planks); g.box(-0.6, 0.35, 0, 7, 0.08, 2.5); g.paint(0xf2eee2, L.siding); g.bevel(-0.8, 0.4, 0, 2.4, 1.75, 1.7, 0.06); g.paint(0x1c2530, L.metal); g.box(0.42, 1.35, 0, 0.03, 0.5, 1.3); for (const s of [-1, 1]) g.box(-0.7, 1.35, s * 0.86, 1.5, 0.5, 0.03); g.paint(0x2a6a9a, L.metal); g.bevel(-0.8, 2.15, 0, 2.8, 0.1, 2.1, 0.03);
  g.paint(0x6a5a48, L.planks); g.cyl(1.2, 0.4, 0, 0.07, 0.04, 4, 6); g.tube([[1.2, 4.3, 0], [4.6, 2, 0]], 0.02, 3); g.tube([[1.2, 4.3, 0], [-4.4, 1.3, 0]], 0.02, 3); g.paint(0x3f7d5a, L.noise); g.lathe(-3.3, 0.45, 0, [[0.9, 0], [0.7, 0.35], [0, 0.55]], 9, { round: true });
  g.flood(0, 1, 1, 1).paint(0xffd890, L.metal, K.light); g.box(1.2, 4.4, 0, 0.18, 0.2, 0.18); g.box(-0.8, 2.02, 0, 0.6, 0.06, 0.2); g.flood(0, 1, 0, 0);
}
export function rowboat(g: Geo) {
  g.at(0, 0, 0); g.seed = 10; g.shade(-0.3, 0.5, 0.6, 1).flood(0, 1, 0, 0); hull(g, 4.6, 1.6, 0.55, 0.22, { sheer: 0.32, stern: 0.2, n: 14, layer: L.siding, inside: 0xa58a68, bands: [[0.1, 0x7a2f26], [0.78, 0xf3efe4], [1, 0x2f7f8a]] });
  g.paint(0xa98c68, L.planks); for (const x of [-1.5, -0.2, 1]) g.bevel(x, 0.3, 0, 0.26, 0.05, 1.32 - Math.max(0, x) * 0.25, 0.012); g.box(-0.3, -0.02, 0, 3.2, 0.03, 0.8); g.paint(0xc4a070, L.planks); for (const s of [-1, 1]) { g.tube([[-1.6, 0.5, s * 0.25], [1.1, 0.66, s * 0.5]], 0.025, 6); g.bevel(1.35, 0.62, s * 0.52, 0.6, 0.03, 0.14, 0.01); }
}
