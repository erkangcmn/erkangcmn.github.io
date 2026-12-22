// Siluetin anıtları: selatin camileri, Galata Kulesi, Kız Kulesi, Topkapı, Dolmabahçe.
import { MAIDEN_TOWER, type Collider } from "../shared/world";
import { Geo, K, L, Lights, hyp } from "./kit";
import { coastAt, isletR } from "./land";

const LEAD = 0x7d8a99, GOLD = 0xe0b050;
interface Mosque { x: number; y: number; z: number; yaw?: number; W: number; H: number; R: number; half: 0 | 2 | 4; color: number; minarets: [number, number, number, number][]; court?: number; baroque?: boolean; detail?: number; galleries?: boolean; buttress?: boolean }

function finial(g: Geo, x: number, y: number, z: number, s: number) { g.paint(GOLD, L.metal); g.lathe(x, y, z, [[0.12 * s, 0], [0.34 * s, 0.35 * s], [0.1 * s, 0.7 * s], [0.24 * s, 1 * s], [0.06 * s, 1.3 * s], [0, 2.2 * s]], 4, { round: true }); }
function smallDome(g: Geo, x: number, y: number, z: number, r: number, seg: number, color: number, drum = 0.5) { g.paint(color, L.stone); g.lathe(x, y, z, [[r * 1.04, 0], [r * 1.04, drum]], seg); g.paint(LEAD, L.lead); g.dome(x, y + drum, z, r, r * 0.82, seg, seg > 9 ? 5 : 3); }

function minaret(g: Geo, lights: Lights, px: number, py: number, pz: number, x: number, z: number, r: number, h: number, balconies: number, color: number, k = 1, seg = 8) {
  g.paint(color, L.stone).shade(0, h * 0.4, 0.75, 1).flood(0, h * 0.75, 0.42, 0.06); g.box(x, -2, z, r * 3.3, h * 0.17 + 2, r * 3.3); g.lathe(x, h * 0.17, z, [[r * 2.1, 0], [r * 1.12, h * 0.055]], 4, { flat: true, rot: Math.PI / 4 });
  const y0 = h * 0.225, y1 = h * 0.8; let y = y0, rr = r * 1.06; const step = (y1 - y0) / (balconies + 0.45);
  for (let i = 0; i < balconies; i++) {
    const yb = y + step * (i ? 0.85 : 1.15), rn = rr * 0.93; g.paint(color, L.stone).flood(0, h * 0.75, 0.42, 0.06); g.lathe(x, 0, z, [[rr, y], [rn, yb - r * 1.7], ...(seg > 8 ? [[rn * 1.25, yb - r * 1.1], [rn * 1.45, yb - r * 0.6]] as [number, number][] : []), [r * 1.95, yb], [r * 1.95, yb + r * 0.8], [rn * 0.9, yb + r * 0.7]], seg);
    g.flood(0, 1, 0.5, 0.5).paint(0xffb060, L.metal, K.light); g.lathe(x, yb + r * 0.82, z, [[r * 1.96, 0], [r * 1.96, r * 0.14]], seg); lights.add(px + x * k, py + (yb + r) * k, pz + z * k, 0xffa040, r * 2.2);
    y = yb; rr = rn * 0.95;
  }
  g.paint(color, L.stone).flood(0, h * 0.8, 0.4, 0.12); g.lathe(x, 0, z, [[rr, y], [rr * 0.95, y1], [rr * 1.2, y1 + r * 0.3], [rr * 1.2, y1 + r * 0.6]], seg); g.flood(0, 1, 0, 0);
  g.paint(LEAD, L.lead); g.lathe(x, y1 + r * 0.6, z, [[rr * 1.28, 0], [rr * 0.62, h * 0.09], [0.05, h * 0.185]], seg); finial(g, x, y1 + r * 0.6 + h * 0.18, z, r * 0.9);
}

function mosque(g: Geo, lights: Lights, col: Collider[], m: Mosque) {
  const { W, H, R, color } = m, yaw = m.yaw ?? 0, dt = m.detail ?? 1, seg = dt > 1 ? 32 : 20, S = dt > 1 ? 12 : 7; g.at(m.x, m.y, m.z, yaw); g.seed = 40;
  const hw = W / 2, total = H * 1.05 + R * 0.8 + R; g.shade(0, H, 0.72, 1).flood(0, H * 1.6, 0.3, 0.05);
  g.paint(0x9c9288, L.stone); g.box(0, -9, 0, W * 1.22, 9.5, W * 1.22);
  const bay = m.baroque ? W / 3 : Math.max(2.6, W / Math.round(W / 4.2)), fl = m.baroque ? 1 : Math.max(2, Math.round(H * 0.72 / 4.6));
  const wk = dt > 1 ? K.litFacade : K.facade, trim = m.baroque ? L.plaster : L.stone; g.paint(color, L.mosque, wk); g.box(0, 0.5, 0, W, H * 0.72, W, { bayW: bay, floors: fl, v0: 1 });
  g.paint(color, trim); if (m.baroque) baroque(g, W, H); g.box(0, 0.5 + H * 0.72, 0, W + 0.9, 0.7, W + 0.9, { bottom: true }); g.box(0, 0.2, 0, W + 0.8, 0.9, W + 0.8);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * hw, 0.5, sz * hw, W * 0.055, H * 0.76, W * 0.055);
  if (m.buttress) for (const sx of [-1, 1]) for (const q of [-0.3, 0.3]) { g.box(sx * hw * 0.98, 0, q * W, W * 0.2, H * 0.98, W * 0.1); g.box(sx * hw * 0.72, H * 0.6, q * W, W * 0.2, H * 0.62, W * 0.09); }
  if (m.galleries !== false && !m.baroque) for (const s of [-1, 1]) { const gx = s * (hw + W * 0.06); g.paint(color, L.arch, K.facade); g.box(gx, 0.3, 0, W * 0.12, H * 0.34, W * 0.96, { bayW: bay, floors: 1, v0: 1 }); g.paint(LEAD, L.lead); g.box(gx, 0.3 + H * 0.34, 0, W * 0.13, 0.4, W * 0.98); }
  // büyük kemerli ikinci kademe
  const y1 = 1.2 + H * 0.72, u = R * 1.16; g.paint(LEAD, L.lead); g.box(0, y1, 0, W * 0.98, 0.35, W * 0.98); g.paint(color, L.mosque, K.facade).flood(0, H * 1.6, 0.36, 0.12);
  g.box(0, y1, 0, u * 2, H * 0.34, u * 2, { bayW: m.baroque ? 2.6 : 3.2, floors: 1, v0: 1 }); g.paint(color, L.stone); g.box(0, y1 + H * 0.34, 0, u * 2.06, 0.5, u * 2.06, { bottom: true });
  const yd = y1 + H * 0.34 + 0.5;
  const hr = R * 0.88, dirs = m.half === 4 ? [0, 1, 2, 3] : m.half === 2 ? [0, 2] : [];
  for (const q of [0, 1, 2, 3]) { const a = (q * Math.PI) / 2, sx = Math.sin(a), cz = Math.cos(a), o = { a0: a - Math.PI / 2, a1: a + Math.PI / 2 }, cx = sx * u * 0.97, c2 = cz * u * 0.97;
    if (dirs.includes(q)) { g.paint(color, L.mosque, K.facade); g.lathe(cx, y1, c2, [[hr * 1.02, 0], [hr * 1.02, H * 0.13]], 12, { ...o, uRep: 9, vRep: 1 }); g.paint(LEAD, L.lead); g.dome(cx, y1 + H * 0.13, c2, hr, H * 0.25, 14, 5, o);
      for (const w of [-0.95, 0.95]) smallDomeHalf(g, cx + sx * hr * 0.55 + cz * w * hr * 0.72, y1 - 0.2, c2 + cz * hr * 0.55 - sx * w * hr * 0.72, hr * 0.4, a, color); }
    else { // kademeli kemer duvarı
      g.paint(color, L.stone); for (let i = 0; i < 4; i++) { const w = u * (1.7 - i * 0.36); g.box(cx + sx * 0.5, yd - 0.4 + i * R * 0.075, c2 + cz * 0.5, Math.abs(sx) > 0.5 ? 1.2 : w, R * 0.08, Math.abs(sx) > 0.5 ? w : 1.2); } } }
  // köşe kubbeleri ve ağırlık kuleleri
  const corner = (hw + u) / 2; for (const sx of [-1, 1]) for (const sz of [-1, 1]) { if (!m.baroque && hw - u > 2.5) smallDome(g, sx * corner, y1 + 0.3, sz * corner, Math.min((hw - u) * 0.62, R * 0.42), S, color, H * 0.07); g.paint(color, trim); const t = R * (m.baroque ? 0.11 : 0.15), th = R * (m.baroque ? 0.75 : 0.5); g.lathe(sx * u * 0.96, y1, sz * u * 0.96, [[t * 1.2, 0], [t * 1.1, H * 0.34 + th], [t * 1.35, H * 0.34 + th + 0.3], [t * 1.35, H * 0.34 + th + 0.7]], 8, { flat: true }); g.paint(LEAD, L.lead); g.dome(sx * u * 0.96, y1 + H * 0.34 + th + 0.7, sz * u * 0.96, t * 1.3, t * 1.7, 8, 4); }
  const dh = R * 0.3; g.paint(color, L.mosque, K.litFacade).flood(yd, yd + dh, 0.45, 0.3).shade(0, 1, 1, 1); g.lathe(0, yd, 0, [[R * 1.03, 0], [R * 1.03, dh]], seg, { uRep: Math.round(R * 2.1), vRep: 1 }); g.paint(color, L.stone); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832 + 0.13; g.lathe(Math.sin(a) * R * 1.05, yd, Math.cos(a) * R * 1.05, [[R * 0.06, 0], [R * 0.05, dh], [0, dh * 1.25]], 4, { rot: a }); }
  g.lathe(0, yd + dh, 0, [[R * 1.09, 0], [R * 1.09, 0.35], [R * 0.98, 0.5]], seg); g.paint(LEAD, L.lead).flood(yd + dh, yd + dh + R, 0.2, 0); g.dome(0, yd + dh + 0.4, 0, R, R * 0.8, seg, dt > 1 ? 10 : 7); g.flood(0, 1, 0, 0); finial(g, 0, yd + dh + R * 0.8, 0, R * 0.16);
  // revaklı avlu (yerel -z)
  if (m.court) { const c = m.court, z0 = -hw - c / 2, ch = H * 0.34; g.shade(0, ch, 0.7, 1).flood(0, ch * 1.4, 0.32, 0.05); const n = Math.max(3, Math.round(W / 7)), t = W / n; g.paint(color, L.arch, K.facade); g.box(-hw + t / 2, 0.2, z0, t, ch, c, { bayW: 4, floors: 1, v0: 1 }); g.box(hw - t / 2, 0.2, z0, t, ch, c, { bayW: 4, floors: 1, v0: 1 }); g.box(0, 0.2, z0 - c / 2 + t / 2, W, ch, t, { bayW: 4, floors: 1, v0: 1 }); g.box(0, 0.2, -hw - t / 2, W, ch * 1.12, t, { bayW: 4, floors: 1, v0: 1 }); g.paint(0xb6aa98, L.stone); g.box(0, -9, z0, W * 1.04, 9.2, c * 1.02);
    g.paint(LEAD, L.lead); for (const s of [-1, 1]) g.box(s * (hw - t / 2), 0.2 + ch, z0, t + 0.5, 0.4, c); g.box(0, 0.2 + ch, z0 - c / 2 + t / 2, W + 0.5, 0.4, t + 0.5); g.box(0, 0.2 + ch * 1.12, -hw - t / 2, W, 0.4, t + 0.3);
    const nz = Math.max(2, Math.round(c / t)); for (let i = 0; i < n; i++) { const x = -hw + t * (i + 0.5); smallDome(g, x, 0.4 + ch, z0 - c / 2 + t / 2, t * 0.42, S - 1, color, 0.3); smallDome(g, x, 0.4 + ch * 1.12, -hw - t / 2, t * 0.42, S - 1, color, 0.4); } for (let i = 1; i < nz - 1; i++) for (const s of [-1, 1]) smallDome(g, s * (hw - t / 2), 0.4 + ch, z0 - c / 2 + t * (i + 0.5), t * 0.42, S - 1, color, 0.3); }
  for (const [mx, mz, mh, b] of m.minarets) { const c = Math.cos(yaw), s = Math.sin(yaw), wx = mx * c + mz * s, wz = mz * c - mx * s, r = mh * 0.028; g.at(m.x + wx, m.y, m.z + wz, yaw); minaret(g, lights, m.x + wx, m.y, m.z + wz, 0, 0, r, mh, b, color, 1, dt > 1 ? 14 : 8); col.push({ kind: "circle", x: m.x + wx, z: m.z + wz, r: r * 2.4, y0: m.y - 5, y1: m.y + mh }); }
  col.push({ kind: "circle", x: m.x, z: m.z, r: W * 0.56, y0: m.y - 5, y1: m.y + yd }, { kind: "circle", x: m.x, z: m.z, r: R, y0: m.y, y1: m.y + Math.max(total * 0.9, yd + dh + R * 0.8) });
}
function smallDomeHalf(g: Geo, x: number, y: number, z: number, r: number, _a: number, color: number) { g.paint(color, L.stone); g.lathe(x, y, z, [[r, 0], [r, r * 0.35]], 9); g.paint(LEAD, L.lead); g.dome(x, y + r * 0.35, z, r, r * 0.8, 9, 3); }

export function buildFarLandmarks(north: Geo, south: Geo, lights: Lights, col: Collider[], pad: (x: number, z: number) => number) {
  const M = (m: Omit<Mosque, "y">) => mosque(m.z < -90 ? south : north, lights, col, { ...m, y: pad(m.x, m.z) });
  // Sultanahmet: altı minare, dört yarım kubbe
  M({ x: 742, z: -345, yaw: -2.0, W: 52, H: 25, R: 12, half: 4, color: 0xcfc9be, court: 40, minarets: [[-29, 29, 64, 3], [29, 29, 64, 3], [-29, -29, 64, 3], [29, -29, 64, 3], [-29, -68, 56, 2], [29, -68, 56, 2]] });
  // Ayasofya: kızıl gövde, payandalar, farklı minareler
  M({ x: 716, z: -236, yaw: -1.85, W: 56, H: 29, R: 16, half: 2, color: 0xc98e76, buttress: true, minarets: [[-35, 32, 60, 1], [35, 32, 58, 1], [-34, -33, 62, 1], [34, -33, 62, 1]] });
  // Süleymaniye: Haliç'e bakan tepede
  M({ x: 884, z: -262, yaw: -2.4, W: 54, H: 28, R: 14, half: 2, color: 0xc8c0b0, court: 42, minarets: [[-30, -31, 76, 3], [30, -31, 76, 3], [-30, -72, 58, 2], [30, -72, 58, 2]] });
  // Yeni Cami, Haliç ağzında
  M({ x: 764, z: -186, yaw: -0.4, W: 34, H: 19, R: 8.6, half: 4, color: 0xb9b0a4, court: 26, minarets: [[-19, -19, 50, 3], [19, -19, 50, 3]] });
  // Ortaköy: köprünün dibinde, suyun üstünde
  const o = coastAt(1, 296); M({ x: o.x + 3, z: 296, yaw: Math.PI / 2, W: 18, H: 21, R: 7.4, half: 0, color: 0xe6dccb, baroque: true, detail: 2, minarets: [[-8.5, 14, 39, 1], [8.5, 14, 39, 1]] });
  galata(north, lights, col, 706, pad(706, 82), 82); topkapi(south, lights, col, pad); dolmabahce(north, lights, col); hornBridge(south, lights, col);
}

/** Ortaköy'ün barok cephesi: çift sütunlar, kat silmeleri, dalgalı alınlık ve hünkâr kasrı. */
function baroque(g: Geo, W: number, H: number) {
  const h = H * 0.72, s = W / 2; for (let q = 0; q < 4; q++) { const a = (q * Math.PI) / 2, c = Math.round(Math.cos(a)), n = Math.round(Math.sin(a)), P = (u: number, o: number): [number, number] => [u * c + (s + o) * n, (s + o) * c - u * n];
    for (const u of [-W / 6 - 0.35, -W / 6 + 0.35, W / 6 - 0.35, W / 6 + 0.35, -s + 0.5, s - 0.5]) { const [x, z] = P(u, 0.35); g.lathe(x, 0.5, z, [[0.42, 0], [0.42, 0.7], [0.3, 0.9], [0.26, h * 0.86], [0.44, h * 0.92], [0.44, h]], 7); }
    for (const y of [h * 0.5]) { const [x, z] = P(0, 0.1); g.box(x, y, z, c ? W : 0.3, 0.32, c ? 0.3 : W); }
    for (let i = 0; i < 6; i++) { const u = -s + ((i + 0.5) * W) / 6, k = Math.sin(((i + 0.5) / 6) * Math.PI), [x, z] = P(u, 0); g.box(x, h + 0.9, z, c ? W / 6 : 0.7, 0.5 + k * 2.1, c ? 0.7 : W / 6); } }
  g.paint(0xe6dccb, L.palace, K.litFacade); g.box(0, 0.4, s + 6, W * 1.25, H * 0.52, 11, { bayW: 3.4, floors: 2, v0: 1 }); g.paint(0xe6dccb, L.plaster); g.box(0, 0.4 + H * 0.52, s + 6, W * 1.3, 0.5, 11.8, { bottom: true }); g.paint(LEAD, L.lead); g.hip(0, 0.9 + H * 0.52, s + 6, W * 1.25, 11, 2, 0.2, false); g.paint(0xe6dccb, L.plaster);
}
function galata(g: Geo, lights: Lights, col: Collider[], x: number, y: number, z: number) {
  g.at(x, y, z); g.seed = 200; const c = 0xb8a68c, s = 28; g.shade(0, 20, 0.7, 1).flood(0, 46, 0.55, 0.12); g.paint(c, L.stone); g.lathe(0, -6, 0, [[9.6, 0], [9.2, 7], [8.6, 14]], s, { uv: 0.35 });
  g.paint(c, L.stone); g.lathe(0, 8, 0, [[8.6, 0], [8.2, 27]], s, { uv: 0.35 }); g.paint(0x201c1a, L.arch, K.facade); for (let f = 0; f < 5; f++) for (let i = 0; i < 6; i++) { const a = i * 1.047 + (f % 2) * 0.5, r = 8.62 - f * 0.075; g.paint(c, L.mosque, K.litFacade); const w = 0.09; g.quad([Math.sin(a - w) * r, 11 + f * 5, Math.cos(a - w) * r], [Math.sin(a + w) * r, 11 + f * 5, Math.cos(a + w) * r], [Math.sin(a + w) * r, 14 + f * 5, Math.cos(a + w) * r], [Math.sin(a - w) * r, 14 + f * 5, Math.cos(a - w) * r], i, 1, i + 1, 2); }
  g.paint(c, L.stone); g.lathe(0, 35, 0, [[8.2, 0], [9.1, 1], [9.1, 1.8], [8.5, 2]], s); g.paint(c, L.arch, K.litFacade).flood(35, 62, 0.35, 0.25); g.lathe(0, 37, 0, [[8.4, 0], [8.4, 5.4]], s, { uRep: 14, vRep: 1 }); g.paint(c, L.stone); g.lathe(0, 42.4, 0, [[8.4, 0], [10, 0.7], [10, 1], [9.8, 1]], s);
  g.paint(0x38383c, L.metal); g.lathe(0, 44.5, 0, [[9.9, 0], [9.9, 0.12]], s); for (let i = 0; i < 28; i++) { const a = (i / 28) * 6.283; g.box(Math.sin(a) * 9.9, 43.4, Math.cos(a) * 9.9, 0.09, 1.2, 0.09); }
  g.paint(c, L.arch, K.litFacade); g.lathe(0, 43.3, 0, [[7.6, 0], [7.6, 5]], s, { uRep: 12, vRep: 1 }); g.flood(0, 1, 0, 0); g.paint(0x6d7480, L.lead); g.lathe(0, 48.3, 0, [[8.5, -0.3], [8.3, 0.2], [0.35, 16]], s); g.paint(GOLD, L.metal); g.lathe(0, 64, 0, [[0.4, 0], [0.7, 0.8], [0.25, 1.8], [0.45, 2.4], [0, 5.5]], 8);
  for (let i = 0; i < 8; i++) { const a = i * 0.785; lights.add(x + Math.sin(a) * 9.6, y + 43.6, z + Math.cos(a) * 9.6, 0xffb060, 1.8); } col.push({ kind: "circle", x, z, r: 11, y0: y - 5, y1: y + 60 });
}
function topkapi(g: Geo, lights: Lights, col: Collider[], pad: (x: number, z: number) => number) {
  const X = 662, Z = -196, y = pad(X, Z); g.seed = 90; g.at(X, y, Z, 0.35).shade(0, 8, 0.7, 1).flood(0, 14, 0.22, 0.03);
  const wing = (x: number, z: number, w: number, d: number, f: number, r = 3) => { g.paint(0xd9cbb2, L.arch, K.facade); g.box(x, -5, z, w, 5 + f * 4.4, d, { bayW: 3.6, floors: f + 1, v0: 1 }); g.paint(LEAD, L.lead); g.hip(x, f * 4.4, z, w, d, r, 1.5); };
  wing(0, 0, 58, 11, 1); wing(-24, 18, 11, 34, 1); wing(22, 20, 12, 38, 1); wing(0, 40, 50, 11, 1); wing(-34, -8, 16, 14, 2, 4); wing(34, -6, 14, 14, 1, 5);
  for (let i = 0; i < 9; i++) { g.paint(0xcabba4, L.stone); g.lathe(22, 6, 5 + i * 3.9, [[1.5, 0], [1.1, 5], [1.3, 5.2]], 8); g.paint(LEAD, L.lead); g.dome(22, 11.2, 5 + i * 3.9, 1.35, 1.6, 8, 3); }
  for (const [x, z, r] of [[-12, 1, 4], [6, 1, 3.4], [-24, 14, 4.2], [-24, 26, 3.4], [-34, -8, 4.4], [8, 40, 3.2]]) smallDome(g, x, 6, z, r, 12, 0xd9cbb2, 1.2);
  // Adalet Kulesi
  g.paint(0xe0d4bc, L.stone).flood(0, 30, 0.35, 0.2); g.box(-10, 0, 20, 7, 20, 7); g.paint(0xe8dcc6, L.palace, K.litFacade); g.box(-10, 20, 20, 6.4, 6, 6.4, { bayW: 2.2, floors: 1, v0: 1 }); g.paint(LEAD, L.lead); g.box(-10, 26, 20, 8, 0.4, 8, { bottom: true }); g.lathe(-10, 26.4, 20, [[4.2, 0], [2.4, 4.5], [0.08, 14]], 8, { flat: true }); finial(g, -10, 40.2, 20, 1.2);
  { const c = Math.cos(0.35), s = Math.sin(0.35), wx = X - 10 * c + 20 * s, wz = Z + 20 * c + 10 * s; col.push({ kind: "circle", x: wx, z: wz, r: 6, y0: 0, y1: y + 38 }, { kind: "circle", x: X, z: Z + 16, r: 40, y0: 0, y1: y + 11 }); }
  // deniz surları
  g.at(0, 0, 0); for (let z = -300; z < -172; z += 15) { const a = coastAt(2, z), b = coastAt(2, z + 15), dx = b.x - a.x, dz = b.z - a.z, yaw = Math.atan2(-dz, dx); g.at((a.x + b.x) / 2 + 27, 0.4, (a.z + b.z) / 2 + 2, yaw).shade(0, 7, 0.65, 1).flood(0, 8, 0.4, 0.05); g.paint(0xa8957c, L.stone); const l = hyp(dx, dz) + 0.6; g.box(0, 0, 0, l, 7.5, 2.2); for (let i = 0; i < 6; i++) g.box(-l / 2 + ((i + 0.5) * l) / 6, 7.5, 0, 1.3, 1, 2.2); if (((z + 300) / 15) % 2 === 0) { g.box(0, 0, 0, 6.5, 11, 6); for (const q of [-2.4, 0, 2.4]) { g.box(q, 11, 2.6, 1.2, 1, 0.7); g.box(q, 11, -2.6, 1.2, 1, 0.7); } } }
  g.flood(0, 1, 0, 0);
}
function dolmabahce(g: Geo, lights: Lights, col: Collider[]) {
  const c = coastAt(1, 196), yaw = -Math.PI / 2; g.at(c.x + 23, 0.75, 196, yaw); g.seed = 120; const C = 0xf1e7d6; // yerel -z... ön cephe +z yönü suya döner
  g.shade(0, 12, 0.8, 1).flood(0, 15, 0.4, 0.1); g.paint(0xcfc4b4, L.stone); g.box(0, 0, 0, 132, 1.2, 26);
  const part = (x: number, w: number, d: number, fl: number, fh: number) => { g.paint(C, L.palace, K.litFacade); g.box(x, 1.2, 0, w, fl * fh, d, { bayW: 3.6, floors: fl, v0: 1 }); g.paint(C, L.plaster); g.box(x, 1.2 + fl * fh, 0, w + 1.1, 0.7, d + 1.1, { bottom: true }); g.box(x, 1.1 + fh, 0, w + 0.5, 0.35, d + 0.5); const n = Math.round(w / 1.5), y = 1.9 + fl * fh; for (let i = 0; i <= n; i++) g.box(x - w / 2 + (w * i) / n, y, d / 2, 0.35, 0.9, 0.35); g.box(x, y + 0.9, d / 2, w + 0.4, 0.22, 0.5); g.paint(LEAD, L.lead); g.hip(x, y, -0.6, w - 2, d - 3, 2.6, 0, false); };
  part(-47, 36, 16, 2, 5.6); part(47, 36, 16, 2, 5.6); part(0, 32, 24, 2, 8); part(-24, 13, 18, 2, 5.8); part(24, 13, 18, 2, 5.8); part(-64, 7, 19, 2, 6); part(64, 7, 19, 2, 6);
  g.paint(C, L.plaster); for (const x of [-12, -8.6, -4.2, 4.2, 8.6, 12]) { g.lathe(x, 1.2, 13.2, [[0.75, 0], [0.55, 0.6], [0.5, 12.8], [0.8, 13.4], [0.8, 14.2]], 10); } g.box(0, 15.4, 13, 27, 1.4, 2.6, { bottom: true }); g.tri([-13.5, 16.8, 14.2], [13.5, 16.8, 14.2], [0, 21, 14.2], 0, 0, 9, 0, 4, 2); g.paint(LEAD, L.lead); g.quad([-14, 16.7, 14.4], [0, 21.4, 14.4], [0, 21.4, 2], [-14, 16.7, 2]); g.quad([0, 21.4, 14.4], [14, 16.7, 14.4], [14, 16.7, 2], [0, 21.4, 2]);
  g.paint(C, L.plaster); for (let i = 0; i < 5; i++) g.box(0, 0.2 + i * 0.2, 17 - i * 0.7, 18 - i, 0.22, 3);
  // rıhtım parmaklığı ve deniz kapısı
  for (let i = -8; i <= 8; i++) { if (!i) continue; g.paint(C, L.plaster); g.box(i * 8, -0.1, 21.4, 1.1, 3, 1.1); g.box(i * 8, 2.9, 21.4, 1.4, 0.3, 1.4); g.paint(GOLD, L.metal, K.light).flood(0, 1, 0.5, 0.5); g.box(i * 8, 3.25, 21.4, 0.45, 0.6, 0.45); g.flood(0, 15, 0.4, 0.1); lights.add(c.x + 1.6, 4.4, 196 + i * 8, 0xffb468, 2); }
  g.paint(0x2c3038, L.metal); for (const y of [0.5, 2.2]) for (const s of [-1, 1]) g.box(s * 36, y, 21.4, 56, 0.1, 0.1); for (let i = 0; i < 116; i++) { const x = -64 + i * 1.11; if (Math.abs(x) > 7.5) g.box(x, -0.1, 21.4, 0.07, 2.6, 0.07); }
  for (const s of [-1, 1]) { g.paint(C, L.stone); g.box(s * 4.4, 0, 21.4, 2.4, 8, 2.4); g.box(s * 4.4, 8, 21.4, 3, 0.6, 3); } g.box(0, 8.6, 21.4, 12, 1.5, 2.2, { bottom: true }); g.box(0, 10.1, 21.4, 5, 1.4, 1.8); g.flood(0, 1, 0, 0);
  col.push({ kind: "box", x0: c.x + 8, x1: c.x + 38, z0: 128, z1: 264, y0: -5, y1: 18 });
}
/** Haliç ağzında alçak Galata Köprüsü. */
function hornBridge(g: Geo, lights: Lights, col: Collider[]) {
  const x = 835, z0 = -152, z1 = -38; g.at(x, 0, 0); g.shade(0, 1, 1, 1).flood(0, 1, 0.1, 0.1); g.seed = 210; g.paint(0x8f8a86, L.stone); g.box(0, 6.4, (z0 + z1) / 2, 18, 1.2, z1 - z0 + 20, { bottom: true }); g.paint(0xb0a89c, L.shop, K.litFacade); g.box(0, 1, (z0 + z1) / 2, 15, 5.4, z1 - z0 - 30, { bayW: 4, floors: 1, v0: 1 });
  for (let i = 0; i < 8; i++) { const z = z0 + 8 + i * 14.5; g.paint(0x77726e, L.stone); g.box(0, -5, z, 12, 11.4, 2.4); for (const s of [-1, 1]) lights.add(x + s * 9, 11, z, 0xffa850, 2.4); } col.push({ kind: "box", x0: x - 9, x1: x + 9, z0, z1, y0: -5, y1: 9 });
}

export function buildMaidensTower(g: Geo, lights: Lights, col: Collider[]) {
  const { x, z } = MAIDEN_TOWER, W = 0xf1e9da, N = 48; g.at(x, 0, z, 0); g.seed = 60; g.shade(-3, 0.6, 0.4, 1).flood(-1, 2, 0.12, 0.2);
  // düzensiz rıhtım
  const p = (i: number, k: number): [number, number] => { const a = (i / N) * Math.PI * 2, r = isletR(a) * k; return [Math.cos(a) * r, Math.sin(a) * r]; };
  for (let i = 0; i < N; i++) { const ring = (k0: number, y0: number, k1: number, y1: number, c: number, l: number) => { const [ax, az] = p(i, k0), [bx, bz] = p(i + 1, k0), [cx, cz] = p(i + 1, k1), [dx, dz] = p(i, k1); g.paint(c, l); g.quad([bx, y0, bz], [ax, y0, az], [dx, y1, dz], [cx, y1, cz], i * 1.3, 0, i * 1.3 + 1.3, hyp((k1 - k0) * 21, y1 - y0) * 0.5); };
    ring(1.05, -4, 1, 0.75, 0x8a8076, L.stone); ring(1, 0.75, 0.97, 0.75, 0xc2b7a6, L.plaster); ring(0.97, 0.75, 0.965, 0.45, 0x9c9184, L.stone); ring(0.965, 0.45, 0.02, 0.45, 0xa59a8c, L.stone); }
  // kayalar
  for (let i = 0; i < 26; i++) { const a = i * 0.97 + Math.sin(i * 7) * 0.2, r = isletR(a) + 1.4 + Math.sin(i * 3.1) * 1.1, s = 0.9 + Math.abs(Math.sin(i * 5.3)) * 1.4; g.paint(0x5c564f, L.noise).flood(0, 1, 0, 0); g.lathe(Math.cos(a) * r, -1.9, Math.sin(a) * r, [[s * 1.1, 0], [s, s * 0.45], [s * 0.6, s * 0.85], [0, s]], 6, { round: true, rot: i }); }
  const T = 0x9d4a35, fl = (a: number, b: number) => g.flood(0, 22, a, b); g.shade(0, 6, 0.7, 1); fl(0.42, 0.24);
  // alçak kale yapısı: iki kanat, kiremit çatı, mazgallar
  const wing = (cx: number, cz: number, w: number, d: number, h: number) => { g.paint(W, L.window, K.facade); g.box(cx, 0.45, cz, w, h, d, { bayW: 2.8, floors: Math.round(h / 3.1), v0: 1 }); g.paint(W, L.stone); g.box(cx, 0.3, cz, w + 0.4, 0.9, d + 0.4); g.box(cx, 0.45 + h, cz, w + 0.8, 0.3, d + 0.8, { bottom: true }); g.paint(T, L.tile); g.hip(cx, 0.75 + h, cz, w, d, d * 0.28, 0.6, false); };
  wing(7, 2.5, 13, 10, 6.2); wing(-7.5, 4.5, 11, 8, 3.1); wing(1, -7.8, 15, 5, 3.1);
  g.paint(W, L.stone); for (const [cx, cz, w, d] of [[-12.6, -4, 0.7, 11], [-6, -10.6, 12, 0.7], [14, -5, 0.7, 10]]) { g.box(cx, 0.45, cz, w, 3, d); const n = Math.round(Math.max(w, d) / 1.5); for (let i = 0; i < n; i++) g.box(cx + (w > d ? -w / 2 + ((i + 0.5) * w) / n : 0), 3.45, cz + (d > w ? -d / 2 + ((i + 0.5) * d) / n : 0), Math.min(w, 0.8), 0.7, Math.min(d, 0.8)); }
  // ana kule
  const tx = -0.5, tz = 1; g.paint(W, L.stone); g.box(tx, 0.3, tz, 8.6, 1.6, 8.6); g.paint(W, L.window, K.facade); g.box(tx, 1.9, tz, 7.8, 9.6, 7.8, { bayW: 2.6, floors: 3, v0: 1 }); g.paint(W, L.stone); for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(tx + a * 3.85, 1.9, tz + b * 3.85, 0.6, 9.6, 0.6);
  g.lathe(tx, 11.5, tz, [[5.6, 0], [6.6, 0.8], [6.6, 1.15], [0.1, 1.15]], 4, { flat: true, rot: Math.PI / 4 }); // balkon
  g.paint(0xe9e2d4, L.metal); for (const s of [-1, 1]) { g.box(tx, 13.5, tz + s * 4.55, 9.2, 0.12, 0.14); g.box(tx + s * 4.55, 13.5, tz, 0.14, 0.12, 9.2); for (let i = 0; i <= 12; i++) { const q = -4.55 + (i * 9.1) / 12; g.box(tx + q, 12.6, tz + s * 4.55, 0.1, 0.95, 0.1); g.box(tx + s * 4.55, 12.6, tz + q, 0.1, 0.95, 0.1); } }
  g.paint(W, L.arch, K.litFacade); g.lathe(tx, 12.65, tz, [[3.35, 0], [3.35, 4]], 8, { flat: true, uRep: 8, vRep: 1, rot: Math.PI / 8 }); g.paint(W, L.stone); g.lathe(tx, 16.65, tz, [[3.4, 0], [4, 0.35], [4, 0.6], [3.3, 0.7]], 8, { flat: true, rot: Math.PI / 8 });
  g.paint(0x75818f, L.lead).flood(17, 23, 0.16, 0.05); g.lathe(tx, 17.3, tz, [[3.6, 0], [3.35, 0.9], [2.5, 1.9], [1.5, 2.5], [1.2, 2.9]], 16, { round: true }); g.paint(W, L.arch, K.litFacade).flood(0, 1, 0.3, 0.3); g.lathe(tx, 20.2, tz, [[1.15, 0], [1.15, 1.7]], 8, { flat: true, uRep: 8, vRep: 1 }); g.paint(0x75818f, L.lead).flood(0, 1, 0, 0); g.lathe(tx, 21.9, tz, [[1.55, 0], [1.3, 0.5], [0.6, 1.1], [0.16, 1.9]], 12, { round: true });
  g.paint(0xe8e8ea, L.metal); g.cyl(tx, 23.6, tz, 0.09, 0.05, 6.4, 6); // bayrak
  g.paint(0xffffff, L.flag).flood(0, 1, 0.3, 0.3); const fw = (i: number): [number, number] => [tx + 0.08 + i * 0.42, tz + Math.sin(i * 0.95) * 0.22 * Math.min(1, i / 2)]; for (let i = 0; i < 8; i++) { const [a, b] = fw(i), [c, d] = fw(i + 1); g.quad([a, 27.6, b], [c, 27.5, d], [c, 29.7, d], [a, 29.8, b], i / 8, 0, (i + 1) / 8, 1); g.quad([c, 27.5, d], [a, 27.6, b], [a, 29.8, b], [c, 29.7, d], (i + 1) / 8, 0, i / 8, 1); }
  // küçük iskele, basamaklar, fenerler
  g.flood(0, 1, 0, 0).shade(0, 1, 1, 1).paint(0x9a8468, L.planks); g.box(-25, 0.15, -3, 10, 0.25, 4); g.paint(0x4d4136, L.planks); for (const a of [-29.4, -25, -21.5]) for (const b of [-4.8, -1.2]) g.cyl(a, -5, b, 0.18, 0.18, 6, 6);
  for (let i = 0; i < 9; i++) { const [lx, lz] = p(i * 5.3 + 2, 0.92); g.paint(0x303034, L.metal); g.cyl(lx, 0.45, lz, 0.07, 0.05, 3, 5); g.paint(0xffc078, L.metal, K.light).flood(0, 1, 1, 1); g.box(lx, 3.45, lz, 0.32, 0.4, 0.32); g.flood(0, 1, 0, 0); lights.add(x + lx, 3.7, z + lz, 0xffa550, 1.9); }
  lights.add(x + tx, 21.2, z + tz, 0xfff0c8, 4.5); col.push({ kind: "circle", x, z, r: 17, y0: -5, y1: 8 }, { kind: "circle", x: x + tx, z: z + tz, r: 6.5, y0: 0, y1: 25 });
}

/** Meydanın kuzeyindeki küçük kıyı camisi (Şemsi Paşa ölçeğinde). */
export function buildShoreMosque(g: Geo, lights: Lights, col: Collider[], walk: Collider[]) {
  mosque(g, lights, col, { x: 46, y: 0, z: 65, yaw: 0, W: 11, H: 7.5, R: 4.1, half: 0, color: 0xd8ccb8, detail: 2, galleries: false, baroque: false, minarets: [[-6.9, -5.2, 24, 1]] });
  walk.push({ kind: "box", x0: 38, x1: 53, z0: 57.5, z1: 73 });
}
export function buildNearMosques(g: Geo, lights: Lights, col: Collider[], pad: (x: number, z: number) => number) {
  mosque(g, lights, col, { x: -118, z: 128, y: pad(-118, 128), yaw: 0.5, W: 30, H: 18, R: 9, half: 2, color: 0xc4bcae, court: 20, minarets: [[-17, -17, 46, 1], [17, -17, 46, 1]] });
  mosque(g, lights, col, { x: -545, z: 170, y: pad(-545, 170), yaw: -1.3, W: 74, H: 34, R: 18, half: 4, color: 0xd4cec4, court: 50, minarets: [[-42, 42, 96, 3], [42, 42, 96, 3], [-42, -42, 96, 3], [42, -42, 96, 3], [-42, -92, 84, 2], [42, -92, 84, 2]] });
  mosque(g, lights, col, { x: -150, z: -210, y: pad(-150, -210), yaw: 0.9, W: 24, H: 15, R: 7.5, half: 0, color: 0xcfc2ac, minarets: [[-14, -13, 38, 1]] });
}
