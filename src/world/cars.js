// Arabalar: kesit eğrilerinden örülen pürüzsüz gövde, delinmiş camlar, içi, jantlı ve dönen tekerlekler.
// Boya, kapı aralığı, cam ve çıta, gövdeye yandan/üstten/önden yansıtılan tek dokudan okunur (R: açıklık, G: boya, B: cam).
// Araba başına iki çizim: gövde ve cam. Uzakta sade gövde çizilir.
import * as THREE from "three";
import { mkCanvas, mkTex, lin, bevelBox, bakedLight, TAU } from "./core.js";

/* ── eğriler ── */
/** Köşeleri yumuşatılmış kırık çizgi: [x, y, köşe yarıçapı]. */
function roundPoly(pts) {
  const out = []; pts.forEach(([x, y, r = 0], i) => {
    if (!r || !i || i === pts.length - 1) { out.push([x, y]); return; }
    const to = (q) => { const dx = q[0] - x, dy = q[1] - y, l = Math.hypot(dx, dy), k = Math.min(r, l * 0.48) / l; return [x + dx * k, y + dy * k]; }, a = to(pts[i - 1]), b = to(pts[i + 1]);
    for (let k = 0; k <= 5; k++) { const t = k / 5, u = 1 - t; out.push([u * u * a[0] + 2 * u * t * x + t * t * b[0], u * u * a[1] + 2 * u * t * y + t * t * b[1]]); }
  });
  const f = (x) => { if (x <= out[0][0]) return out[0][1]; for (let i = 1; i < out.length; i++) if (x <= out[i][0]) { const [a, b] = out[i - 1], [c, d] = out[i]; return c - a < 1e-6 ? d : b + (d - b) * (x - a) / (c - a); } return out[out.length - 1][1]; };
  f.xs = out.map((p) => p[0]); return f;
}
const SIDE = roundPoly([[0, 0.925], [0.12, 0.972, 0.08], [0.45, 1, 0.2], [0.72, 0.992, 0.12], [0.76, 0.98, 0.02], [1, 0.95]]);

/* ── modeller ── (burun +x, y=0 yol) */
export const MODELS = {
  classic: { L: 4.26, W: 1.68, wb: 2.46, xf: 1.3, Rw: 0.295, Ra: 0.355, sill: 0.2, tumble: 0.3, nose: 0.16, tail: 0.14, plan: 0.09, bulge: 0.025, bumper: "bar",
    top: [[-2.13, 0.85], [-2.05, 0.9, 0.05], [-1.36, 0.945, 0.08], [-0.98, 1.345, 0.12], [-0.5, 1.39, 0.4], [0.2, 1.375, 0.12], [0.86, 0.945, 0.08], [2.04, 0.845, 0.1], [2.13, 0.78]],
    belt: [[-2.13, 0.815], [-1.3, 0.865, 0.4], [0.9, 0.86, 0.4], [2.13, 0.775]], glass: [[-1.12, -0.93], [-0.85, -0.12], [-0.03, 0.8]], doors: [-0.98, -0.08, 0.86], ws: [0.26, 0.82], rw: [-1.33, -1.03], seats: 2, driverX: 0.12 },
  modern: { L: 4.46, W: 1.79, wb: 2.64, xf: 1.42, Rw: 0.325, Ra: 0.385, sill: 0.19, tumble: 0.42, nose: 0.42, tail: 0.3, plan: 0.2, bulge: 0.09, bumper: "lip",
    top: [[-2.23, 0.98], [-2.1, 1.05, 0.08], [-1.72, 1.075, 0.2], [-0.95, 1.42, 0.3], [-0.3, 1.49, 0.6], [0.28, 1.45, 0.3], [1.16, 1.0, 0.14], [1.85, 0.88, 0.4], [2.23, 0.66]],
    belt: [[-2.23, 0.9], [-1.4, 0.95, 0.5], [0.9, 0.895, 0.6], [2.23, 0.625]], glass: [[-1.36, -1.1], [-1.03, -0.16], [-0.08, 1.02]], doors: [-1.12, -0.12, 0.98], ws: [0.36, 1.1], rw: [-1.6, -0.92], seats: 2, driverX: 0.28 },
  minibus: { L: 5.3, W: 1.98, wb: 3.2, xf: 1.72, Rw: 0.34, Ra: 0.41, sill: 0.24, tumble: 0.11, nose: 0.3, tail: 0.1, plan: 0.12, bulge: 0.06, bumper: "bar",
    top: [[-2.65, 2.14], [-2.58, 2.27, 0.08], [-2.2, 2.33, 0.4], [1.15, 2.31, 0.3], [1.42, 2.22, 0.2], [2.12, 1.24, 0.12], [2.58, 1.1, 0.1], [2.65, 1.02]],
    belt: [[-2.65, 1.16], [1.5, 1.16, 0.4], [2.65, 0.98]], glass: [[-2.48, -1.42], [-1.34, -0.28], [-0.2, 0.62], [0.74, 2.02]], doors: [-0.24, 0.68, 1.9], ws: [1.46, 2.08], rw: null, seats: 5, driverX: 1.0 },
};
for (const k in MODELS) { const m = MODELS[k]; m.key = k; m.topF = roundPoly(m.top); m.beltF = roundPoly(m.belt); m.xr = m.xf - m.wb; m.H = Math.max(...m.top.map((p) => p[1])); }

const RAIL = 0.05;
function halfWidth(m, x) { const e = x > 0 ? m.L / 2 - x : m.L / 2 + x, d = x > 0 ? m.nose : m.tail, t = Math.max(0, 1 - e / d), k = x > 0 ? m.plan : m.plan * 0.7; return m.W / 2 * (1 - k * (1 - Math.sqrt(Math.max(0, 1 - t * t)))); }
function bottomAt(m, x) { for (const c of [m.xf, m.xr]) { const d = Math.abs(x - c); if (d < m.Ra) return Math.max(m.sill, m.Rw + Math.sqrt(m.Ra * m.Ra - d * d)); } return m.sill; }
/** x kesitinin sağ yarısı: tabandan tavan ortasına [y, z]. */
function section(m, x, n) {
  const w = halfWidth(m, x), yb = m.beltF(x), H = Math.max(m.topF(x), yb + 0.02), b = bottomAt(m, x), P = [];
  for (let i = 0; i <= n.side; i++) { const y = b + (yb - b) * i / n.side, t = Math.max(0, (y - m.sill) / (yb - m.sill)); P.push([y, w * SIDE(t)]); }
  const zg = w * 0.9, yg = yb + 0.012, hr = Math.max(0, H - RAIL - yg), rc = Math.min(0.075, hr * 0.5), zr = zg - Math.max(0, hr - rc) * m.tumble; P.push([yg, zg]);
  for (let i = 1; i <= n.win; i++) P.push([yg + (hr - rc) * i / n.win, zg - (hr - rc) * i / n.win * m.tumble]);
  for (let i = 1; i <= n.rail; i++) { const a = i / n.rail * Math.PI / 2; P.push([yg + hr - rc + Math.sin(a) * rc, zr - (1 - Math.cos(a)) * rc]); }
  const zt = zr - rc, yt = yg + hr; for (let i = 1; i <= n.top; i++) { const f = 1 - i / n.top; P.push([yt + (H - yt) * (1 - f * f), zt * f]); }
  return P;
}
function stations(m, fine) {
  const s = new Set(), h = m.L / 2, add = (x) => { if (x > -h - 1e-6 && x < h + 1e-6) s.add(+x.toFixed(3)); }, na = fine ? 8 : 5;
  for (const c of [m.xf, m.xr]) { for (let k = 0; k <= na; k++) add(c + m.Ra * Math.cos(k / na * Math.PI)); add(c - m.Ra - 0.004); add(c + m.Ra + 0.004); }
  for (const [e, d, q] of [[h, m.nose, -1], [-h, m.tail, 1]]) { const k = fine ? 5 : 2; for (let i = 0; i <= k; i++) add(e + q * d * (1 - Math.sin(i / k * Math.PI / 2))); }
  const t = m.topF.xs; if (fine) t.forEach(add); else for (let i = 0; i < t.length; i += 3) add(t[i]);
  const a = [...s].sort((p, q) => p - q), out = [a[0]], gap = fine ? 0.03 : 0.08; for (const x of a) if (x - out[out.length - 1] > gap || Math.abs(Math.abs(x - m.xf) - m.Ra) < 0.006 || Math.abs(Math.abs(x - m.xr) - m.Ra) < 0.006) { if (x !== out[out.length - 1]) out.push(x); } if (out[out.length - 1] !== a[a.length - 1]) out.push(a[a.length - 1]);
  const max = fine ? (m.key === "minibus" ? 0.6 : 0.34) : 0.6, res = [out[0]]; for (let i = 1; i < out.length; i++) { const d = out[i] - out[i - 1], n = Math.ceil(d / max); for (let k = 1; k <= n; k++) res.push(out[i - 1] + d * k / n); } return res;
}

/* ── doku ── atlas: yan (0-0.42), üst yarı (0.42-0.66), ön/arka (0.66-0.94), alt şerit: plaka, yazı, jant */
const TW = 1024, TH = 1024, A = { side: [0, 430], top: [434, 236], end: [674, 222], strip: [900, 124] };
const uvSide = (m, x, y) => [(x + m.L / 2) / m.L, 1 - (A.side[0] + A.side[1] * (1 - y / 2.42)) / TH], uvTop = (m, x, z) => [(x + m.L / 2) / m.L, 1 - (A.top[0] + A.top[1] * Math.abs(z) / 1.02) / TH], uvEnd = (m, y, z, front) => [(front ? 0 : 0.5) + 0.25 + z / 2.06 * 0.49 * (front ? -1 : 1), 1 - (A.end[0] + A.end[1] * (1 - (y - 0.15) / 1.1)) / TH];
const PAINT = "rgb(255,255,0)", LINE = "rgb(38,255,0)", SOFT = "rgb(170,255,0)", RUB = "rgb(14,0,0)", BLACK = "rgb(26,0,0)", GLASS = "rgb(20,0,255)", CHROME = "rgb(235,0,0)";
function carTexture(m, o) {
  const [c, x] = mkCanvas(TW, TH); x.fillStyle = PAINT; x.fillRect(0, 0, TW, TH); x.lineJoin = x.lineCap = "round";
  const X = (v) => (v + m.L / 2) / m.L * TW, Y = (v) => A.side[0] + A.side[1] * (1 - v / 2.42), Z = (z) => A.top[0] + A.top[1] * z / 1.02, clip = (r, f) => { x.save(); x.beginPath(); x.rect(0, r[0], TW, r[1]); x.clip(); f(); x.restore(); }, line = (st, w, ...p) => { x.strokeStyle = st; x.lineWidth = w; x.beginPath(); p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); };
  const railY = (v) => Math.max(m.beltF(v), m.topF(v) - RAIL - 0.055), railZ = (v) => { const P = section(m, v, { side: 2, win: 1, rail: 1, top: 1 }); return P[P.length - 2][1]; };
  clip(A.side, () => {
    x.fillStyle = BLACK; x.fillRect(0, Y(m.sill + 0.05), TW, 60); // marşpiyel
    for (const cx of [m.xf, m.xr]) { x.strokeStyle = o.trim === "chrome" ? CHROME : LINE; x.lineWidth = 5; x.save(); x.translate(X(cx), Y(m.Rw)); x.scale(TW / m.L, A.side[1] / 2.42); x.lineWidth = 0.018; x.beginPath(); x.arc(0, 0, m.Ra + 0.012, Math.PI, TAU); x.stroke(); x.restore(); }
    const lo = 0.035; for (const pass of [0, 1]) for (const [a, b] of m.glass) { // conta, sonra cam
      const top = [], bot = []; for (let k = 0; k <= 24; k++) { const v = a + (b - a) * k / 24, y = railY(v); if (y > m.beltF(v) + lo + 0.05) { top.push([X(v), Y(y)]); bot.push([X(v), Y(m.beltF(v) + lo)]); } }
      if (top.length < 2) continue; x.beginPath(); [...top, ...bot.reverse()].forEach(([p, q], i) => (i ? x.lineTo(p, q) : x.moveTo(p, q))); x.closePath(); x.lineWidth = pass ? 5 : 21; x.strokeStyle = x.fillStyle = pass ? GLASS : RUB; x.stroke(); x.fill();
    }
    const g0 = m.glass[0][0], g1 = m.glass[m.glass.length - 1][1]; line(o.trim === "chrome" ? CHROME : BLACK, 4, ...Array.from({ length: 13 }, (_, k) => { const v = g0 - 0.05 + (g1 - g0 + 0.1) * k / 12; return [X(v), Y(m.beltF(v) + 0.004)]; }));
    m.doors.forEach((d, i) => { const e = i === m.doors.length - 1, rear = Math.abs(d - m.xr) < m.Ra + 0.12, yb = m.beltF(d); line(LINE, 3, ...(rear ? [[X(d), Y(yb)], [X(d - 0.02), Y(yb - 0.14)], [X(m.xr + m.Ra + 0.06), Y(m.Rw + 0.16)], [X(m.xr + m.Ra + 0.08), Y(m.sill + 0.07)]] : [[X(d), Y(yb + (e ? 0.02 : 0))], [X(d), Y(m.sill + 0.07)]])); if (!e) line(LINE, 2, [X(d), Y(yb)], [X(d), Y(railY(d) + 0.03)]); });
    line(LINE, 2, [X(m.doors[0]), Y(m.sill + 0.07)], [X(m.doors[m.doors.length - 1]), Y(m.sill + 0.07)]);
    for (let i = 1; i < m.doors.length; i++) { const d = m.doors[i - 1] + 0.12, y = m.beltF(d) - 0.105; line("rgb(60,255,0)", 13, [X(d), Y(y)], [X(d + 0.15), Y(y)]); line(o.trim === "chrome" ? CHROME : "rgb(230,255,0)", 7, [X(d), Y(y)], [X(d + 0.15), Y(y)]); }
    if (o.strip) line(o.trim === "chrome" ? CHROME : BLACK, 8, [X(-m.L / 2), Y(0.56)], [X(m.L / 2), Y(0.56)]);
    line(SOFT, 2, [X(-m.L / 2), Y(m.sill + 0.5 * (m.beltF(0) - m.sill) + 0.16)], [X(m.L / 2), Y(m.sill + 0.5 * (m.beltF(0) - m.sill) + 0.12)]);
    x.fillStyle = LINE; x.fillRect(X(m.xr - 0.36), Y(0.74), 26, 22); x.fillStyle = PAINT; x.fillRect(X(m.xr - 0.36) + 2, Y(0.74) + 2, 22, 18); // yakıt kapağı
  });
  clip(A.top, () => {
    for (const [w, k] of [[m.ws, 1], [m.rw, 0]]) if (w) for (const pass of [0, 1]) { const pts = []; for (let i = 0; i <= 10; i++) { const v = w[0] + (w[1] - w[0]) * i / 10; pts.push([X(v), Z(Math.max(0.1, railZ(v) - 0.045))]); } x.beginPath(); x.moveTo(X(w[0]), Z(-0.2)); pts.forEach((p) => x.lineTo(...p)); x.lineTo(X(w[1]), Z(-0.2)); x.closePath(); x.lineWidth = pass ? 4 : 18; x.strokeStyle = x.fillStyle = pass ? GLASS : RUB; x.stroke(); x.fill(); if (pass && k) { line(RUB, 5, [X(w[1] - 0.02), Z(0.12)], [X(w[1] - 0.14), Z(0.62)]); } }
    const hx = m.ws[1] + 0.1; x.fillStyle = BLACK; x.fillRect(X(m.ws[1]) + 8, Z(0), X(hx) - X(m.ws[1]) - 6, Z(m.W * 0.4) - Z(0)); // ızgara
    line(LINE, 3, [X(hx + 0.02), Z(0)], [X(hx + 0.02), Z(m.W * 0.415)], [X(m.L / 2 - 0.12), Z(m.W * 0.38)], [X(m.L / 2 - 0.06), Z(0)]); if (o.ribs) for (let k = 1; k < 5; k++) line(SOFT, 5, [X(-m.L / 2 + 0.2), Z(k * 0.17)], [X(m.ws[0] - 0.14), Z(k * 0.17)]);
    if (m.rw) line(LINE, 3, [X(m.rw[0] - 0.1), Z(0)], [X(m.rw[0] - 0.1), Z(m.W * 0.4)], [X(-m.L / 2 + 0.06), Z(m.W * 0.39)]); line(SOFT, 3, [X(hx), Z(0.42)], [X(m.L / 2 - 0.1), Z(0.36)]);
  });
  for (const f of [1, 0]) { // ön ve arka
    const cx = f ? 256 : 768, S = 512 / 2.06 * 0.98, y = (v) => A.end[0] + A.end[1] * (1 - (v - 0.15) / 1.1), rr = (a, b, w, h, q, st) => { x.fillStyle = st; x.beginPath(); x.roundRect(cx + a * S, y(b), w * S, h / 1.1 * A.end[1], q); x.fill(); };
    x.save(); x.beginPath(); x.rect(f ? 0 : 512, A.end[0], 512, A.end[1]); x.clip();
    if (o.face === "classic") { if (f) { rr(-0.74, 0.735, 1.48, 0.2, 5, CHROME); rr(-0.72, 0.725, 1.44, 0.18, 4, BLACK); for (let k = 0; k < 7; k++) line("rgb(70,0,0)", 2, [cx - 0.36 * S, y(0.71 - k * 0.024)], [cx + 0.36 * S, y(0.71 - k * 0.024)]); rr(-0.06, 0.68, 0.12, 0.08, 9, CHROME); } else { line(LINE, 3, [cx - 0.62 * S, y(0.8)], [cx - 0.6 * S, y(0.52)], [cx + 0.6 * S, y(0.52)], [cx + 0.62 * S, y(0.8)]); rr(-0.3, 0.7, 0.6, 0.17, 4, BLACK); } rr(-1, 0.33, 2, 0.2, 0, BLACK); }
    else if (o.face === "modern") { if (f) { rr(-0.46, 0.6, 0.92, 0.09, 10, BLACK); line(CHROME, 3, [cx - 0.45 * S, y(0.6)], [cx + 0.45 * S, y(0.6)]); rr(-0.62, 0.42, 1.24, 0.15, 16, BLACK); for (let k = 0; k < 5; k++) line("rgb(60,0,0)", 2, [cx - 0.55 * S, y(0.4 - k * 0.025)], [cx + 0.55 * S, y(0.4 - k * 0.025)]); for (const s of [-1, 1]) rr(s * 0.72 - 0.08, 0.41, 0.16, 0.12, 12, BLACK); line(LINE, 2, [cx - 0.9 * S, y(0.64)], [cx + 0.9 * S, y(0.64)]); } else { line(LINE, 3, [cx - 0.6 * S, y(0.96)], [cx - 0.56 * S, y(0.62)], [cx + 0.56 * S, y(0.62)], [cx + 0.6 * S, y(0.96)]); rr(-0.32, 0.78, 0.64, 0.14, 6, "rgb(120,255,0)"); rr(-0.7, 0.36, 1.4, 0.2, 14, BLACK); line(LINE, 2, [cx - 0.9 * S, y(0.6)], [cx + 0.9 * S, y(0.6)]); } }
    else { if (f) { rr(-0.6, 0.86, 1.2, 0.2, 14, BLACK); for (let k = 0; k < 5; k++) line("rgb(90,0,0)", 3, [cx - 0.55 * S, y(0.83 - k * 0.034)], [cx + 0.55 * S, y(0.83 - k * 0.034)]); } else { line(LINE, 3, [cx, y(1.25)], [cx, y(0.36)]); line(LINE, 3, [cx - 0.82 * S, y(1.25)], [cx - 0.82 * S, y(0.4)], [cx + 0.82 * S, y(0.4)], [cx + 0.82 * S, y(1.25)]); rr(0.06, 0.92, 0.16, 0.05, 4, BLACK); } rr(-1.1, 0.34, 2.2, 0.2, 0, BLACK); }
    x.restore();
  }
  // plaka, yazı, jant
  const S0 = A.strip[0]; x.fillStyle = "rgb(225,0,0)"; x.fillRect(0, S0, 420, 84); x.fillStyle = "rgb(10,0,0)"; x.textAlign = "center"; x.textBaseline = "middle"; x.font = "700 70px 'Chakra Petch', Arial"; x.fillText(o.plate, 226, S0 + 46); x.strokeStyle = "rgb(10,0,0)"; x.lineWidth = 4; x.strokeRect(3, S0 + 3, 414, 78);
  x.fillStyle = "rgb(6,0,0)"; x.fillRect(430, S0, 420, 84); x.fillStyle = "rgb(255,0,0)"; x.font = "60px Bungee, Arial"; x.fillText(o.text || "", 640, S0 + 46);
  { const cx = 936, cy = S0 + 62, R = 60; x.fillStyle = "rgb(30,0,0)"; x.fillRect(872, S0, 152, 124); x.beginPath(); x.arc(cx, cy, R, 0, TAU); x.fillStyle = "rgb(205,0,0)"; x.fill(); x.beginPath(); x.arc(cx, cy, R - 5, 0, TAU); x.fillStyle = "rgb(34,0,0)"; x.fill(); if (o.rim === "steel") { x.beginPath(); x.arc(cx, cy, R - 9, 0, TAU); x.fillStyle = "rgb(160,0,0)"; x.fill(); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; x.beginPath(); x.ellipse(cx + Math.cos(a) * 38, cy + Math.sin(a) * 38, 6, 9, a, 0, TAU); x.fillStyle = "rgb(20,0,0)"; x.fill(); } } else { x.lineCap = "butt"; for (let k = 0; k < 10; k++) { const a = (k / 10 + (k % 2 ? 0.02 : -0.02)) * TAU; x.strokeStyle = "rgb(215,0,0)"; x.lineWidth = 8; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * (R - 3), cy + Math.sin(a) * (R - 3)); x.stroke(); } } x.beginPath(); x.arc(cx, cy, 15, 0, TAU); x.fillStyle = "rgb(225,0,0)"; x.fill(); x.beginPath(); x.arc(cx, cy, 8, 0, TAU); x.fillStyle = "rgb(40,0,0)"; x.fill(); }
  const t = mkTex(c, { srgb: false }); return t;
}

/* ── örgü ── */
const K = { SHELL: 0, PLAIN: 1, HEAD: 2, TAIL: 3, LEFT: 4, RIGHT: 5, TEX: 6, PAINT: 7, SIGN: 8 };
class Mesh3 { // konum, normal, uv, renk, tür (kind, pürüz, metal, tekerlek x'i)
  constructor() { this.P = []; this.N = []; this.U = []; this.C = []; this.K = []; this.I = []; }
  v(p, n, u, c, k) { this.P.push(...p); this.N.push(...n); this.U.push(...u); this.C.push(...c); this.K.push(...k); return this.P.length / 3 - 1; }
  add(geo, m4, col, kind, rough = 0.5, metal = 0, wheel = 0, uv) {
    const p = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m4), P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, b = this.P.length / 3, c = lin(col).toArray();
    for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i).applyMatrix4(m4); n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); const u = U ? [U.getX(i), U.getY(i)] : [0, 0]; this.v(p.toArray(), n.toArray(), uv ? [uv[0] + u[0] * uv[2], uv[1] + u[1] * uv[3]] : u, c, [kind, rough, metal, wheel]); }
    const I = geo.index, f = m4.determinant() < 0; for (let i = 0, k = I ? I.count : P.count; i < k; i += 3) { const q = [0, 1, 2].map((j) => b + (I ? I.getX(i + j) : i + j)); this.I.push(q[0], f ? q[2] : q[1], f ? q[1] : q[2]); }
  }
  geo() { const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute("position", f(this.P, 3)); g.setAttribute("normal", f(this.N, 3)); g.setAttribute("uv", f(this.U, 2)); g.setAttribute("color", f(this.C, 3)); g.setAttribute("aKind", f(this.K, 4)); g.setIndex(this.I); g.computeBoundingSphere(); return g; }
}
function shell(m, fine) {
  const n = fine ? { side: 5, win: 1, rail: 2, top: 3 } : { side: 3, win: 1, rail: 1, top: 2 }, xs = stations(m, fine), S = xs.map((x) => section(m, x, n)), M = S[0].length, rw = n.side + 1, rt = n.side + 1 + n.win + n.rail, V = [], T = [], G = [], h = m.L / 2;
  // uv'si ayrı köşeler: yan bölge (0..rt) ve üst bölge (rt..M-1)
  const id = new Map(), pk = (p) => (Math.round(p[0] * 1000 + 8000) * 8000 + Math.round(p[1] * 1000 + 1000)) * 8000 + Math.round(p[2] * 1000 + 4000), vtx = (p, uv, region) => { const k = pk(p) * 4 + region; let i = id.get(k); if (i === undefined) { i = V.length; V.push([p, uv]); id.set(k, i); } return i; }, tri = (L, a, b, c) => { if (a !== b && b !== c && a !== c) L.push([a, b, c]); };
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < M; j++) for (const s of [1, -1]) {
    const top = j >= rt, at = (a, b) => { const [y, z] = S[a][b], p = [xs[a], y, z * s]; return vtx(p, top ? uvTop(m, p[0], z) : uvSide(m, p[0], y), top ? 1 : 0); }, a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1), xm = (xs[i] + xs[i + 1]) / 2;
    const gl = top ? (xm > m.ws[0] - 0.1 && xm < m.ws[1] + 0.1) || (m.rw && xm > m.rw[0] - 0.1 && xm < m.rw[1] + 0.1) : j >= rw - 1 && xm > m.glass[0][0] - 0.1 && xm < m.glass[m.glass.length - 1][1] + 0.1;
    for (const L of gl ? [T, G] : [T]) if (s > 0) { tri(L, a, b, c); tri(L, a, c, d); } else { tri(L, a, c, b); tri(L, a, d, c); }
  }
  for (const f of [1, 0]) { // ön ve arka yüz: yan ve üst kenara dikişsiz bağlanır
    const E = S[f ? xs.length - 1 : 0], x0 = f ? h : -h, C = n.top * 2, rows = []; for (let j = 0; j <= n.side; j++) rows.push(E[j]); const grid = rows.map(([y, z], j) => Array.from({ length: C + 1 }, (_, k) => { const t = 1 - k / n.top, zz = z * t, bul = m.bulge * (1 - t * t) * (0.55 + 0.45 * Math.sin((j + 0.6) / (n.side + 1) * Math.PI)); return [x0 + (f ? bul : -bul), y, zz]; }));
    grid.push(Array.from({ length: C + 1 }, (_, k) => { const q = k <= n.top ? M - 1 - n.top + k : M - 1 - (k - n.top), [y, z] = E[q]; return [x0, y, k <= n.top ? z : -z]; }));
    const w = grid.map((g) => g.map((p) => vtx(p, uvEnd(m, p[1], p[2], f), f ? 2 : 3))); for (let j = 0; j + 1 < w.length; j++) for (let k = 0; k < C; k++) { const a = w[j][k], b = w[j][k + 1], c = w[j + 1][k + 1], d = w[j + 1][k]; if (f) { tri(T, a, b, c); tri(T, a, c, d); } else { tri(T, a, c, b); tri(T, a, d, c); } }
  }
  // konumu aynı olan köşeler ortak normal alır (dikişte ışık kırılmaz)
  const acc = new Map(), e = new THREE.Vector3(), g = new THREE.Vector3(), o = new THREE.Vector3(); for (const [a, b, c] of T) { o.fromArray(V[a][0]); e.fromArray(V[b][0]).sub(o); g.fromArray(V[c][0]).sub(o); e.cross(g); for (const q of [a, b, c]) { const k = pk(V[q][0]); let v = acc.get(k); if (!v) acc.set(k, (v = new THREE.Vector3())); v.add(e); } }
  for (const v of acc.values()) v.normalize();
  const emit = (list) => { const out = new Mesh3(), map = new Map(); for (const t of list) out.I.push(...t.map((q) => { let i = map.get(q); if (i === undefined) { const [p, uv] = V[q], nn = acc.get(pk(p)); i = out.v(p, nn.toArray(), uv, [1, 1, 1], [K.SHELL, 0.42, 0, 0]); map.set(q, i); } return i; })); return out; };
  return { body: emit(T), glass: emit(G).geo() };
}
const shells = {};
/** Aynı modelin gövdesi bir kez örülür; üstüne eklenecekler için kopyası verilir. */
function shellCopy(m, fine) {
  const q = (shells[m.key + fine] ||= shell(m, fine)), b = new Mesh3(); for (const k of ["P", "N", "U", "C", "K", "I"]) b[k] = q.body[k].slice(); return { body: b, glass: q.glass };
}
const M4 = (p, r = [0, 0, 0], s = [1, 1, 1]) => new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s));
function sweep(path, prof) { // plan yolu (x, z) boyunca kapalı [dışa, y] kesiti
  const P = [], I = [], n = prof.length; path.forEach(([x, z], i) => { const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l; for (const [o, y] of prof) P.push(x + nx * o, y, z + nz * o); });
  for (let i = 0; i + 1 < path.length; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n, c = b + n, d = a + n; I.push(a, b, c, a, c, d); } const g = new THREE.BufferGeometry(); { // yüzler dışarı baksın
    const c = [0, 1, 2].map((k) => P.reduce((a, v, i) => (i % 3 === k ? a + v : a), 0) / (P.length / 3)); let v = 0; const q = (i, k) => P[i * 3 + k] - c[k]; for (let i = 0; i < I.length; i += 3) { const [a, b, d] = [I[i], I[i + 1], I[i + 2]]; v += q(a, 0) * (q(b, 1) * q(d, 2) - q(b, 2) * q(d, 1)) + q(a, 1) * (q(b, 2) * q(d, 0) - q(b, 0) * q(d, 2)) + q(a, 2) * (q(b, 0) * q(d, 1) - q(b, 1) * q(d, 0)); } if (v < 0) I.reverse();
  }
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
export function buildCarGeometry(key, fine, { driver = false, sign = false } = {}) {
  const m = MODELS[key], { body: b, glass } = shellCopy(m, fine), h = m.L / 2, W = m.W, box = (w, hh, d, p, col, kind = K.PLAIN, ro = 0.6, me = 0, r, bv = 0.02) => b.add(fine && bv ? bevelBox(w, hh, d, bv) : new THREE.BoxGeometry(w, hh, d), M4(p, r), col, kind, ro, me), stripV = 1 - (A.strip[0] + 84) / TH, tex = (u0, px, w) => [u0 / TW, stripV, w / TW, 84 / TH];
  // tekerlekler
  const seg = fine ? 14 : 8, Rw = m.Rw, ty = fine ? [[0.6, 0.07], [0.68, 0.104], [0.93, 0.104], [1, 0.06], [1, -0.09]] : [[0.62, 0.09], [0.96, 0.1], [1, -0.08]];
  const tyre = new THREE.LatheGeometry(ty.map(([r, y]) => new THREE.Vector2(r * Rw, y)), seg), rim = new THREE.LatheGeometry([new THREE.Vector2(0.001, 0.055), new THREE.Vector2(0.18 * Rw, 0.055), new THREE.Vector2(0.52 * Rw, 0.035), new THREE.Vector2(0.62 * Rw, 0.085)], seg);
  { const U = rim.attributes.uv, P = rim.attributes.position; for (let i = 0; i < U.count; i++) U.setXY(i, (936 + P.getX(i) / (0.62 * Rw) * 59) / TW, 1 - (A.strip[0] + 62 - P.getZ(i) / (0.62 * Rw) * 59) / TH); }
  for (const g of [tyre, rim]) { const v = new THREE.Vector3(), P = g.attributes.position, I = g.index; let s = 0; for (let i = 0; i < I.count; i += 3) { const a = v.fromBufferAttribute(P, I.getX(i)).clone(), c = new THREE.Vector3().fromBufferAttribute(P, I.getX(i + 1)).sub(a), d = new THREE.Vector3().fromBufferAttribute(P, I.getX(i + 2)).sub(a); c.cross(d); s += g === rim ? c.y : c.x * a.x + c.z * a.z; } if (s < 0) { I.array.reverse(); } g.computeVertexNormals(); }
  for (const x of [m.xf, m.xr]) for (const s of [1, -1]) { const p = [x, Rw, s * (W / 2 - 0.135)], r = [s * Math.PI / 2, 0, 0]; b.add(tyre, M4(p, r), "#1b1b1d", K.PLAIN, 0.85, 0, x); b.add(rim, M4(p, r), "#ffffff", K.TEX, 0.3, 0.9, x); }
  for (const x of [m.xf, m.xr]) b.add(new THREE.CylinderGeometry(m.Ra, m.Ra, W - 0.5, fine ? 12 : 8), M4([x, Rw + 0.02, 0], [Math.PI / 2, 0, 0]), "#050506", K.PLAIN, 1);
  box(m.L - 0.3, 0.03, W - 0.2, [0, m.sill + 0.03, 0], "#060607", K.PLAIN, 1, 0, undefined, 0);
  // içi: koltuk, gösterge, direksiyon, sürücü
  const fy = m.sill + 0.12, sb = m.beltF(0) - 0.42; for (let k = 0; k < m.seats; k++) { const x = m.driverX - 0.12 - k * 0.86; if (k === 0 || key === "minibus") for (const z of key === "minibus" && k ? [-0.42, 0.42] : [-0.36, 0.36]) { box(0.13, 0.58, 0.42, [x - 0.24, sb + 0.36, z], "#23242a", K.PLAIN, 0.9, 0, [0, 0, 0.16], 0); if (fine && !k) box(0.09, 0.15, 0.24, [x - 0.31, sb + 0.73, z], "#23242a", K.PLAIN, 0.9, 0, [0, 0, 0.1], 0); } else box(0.14, 0.52, W * 0.7, [x - 0.2, sb + 0.32, 0], "#23242a", K.PLAIN, 0.9, 0, [0, 0, 0.2], 0); }
  box(m.L * 0.62, 0.05, W - 0.28, [-0.2, fy + 0.05, 0], "#101114", K.PLAIN, 1, 0, undefined, 0); box(0.34, 0.2, W - 0.34, [m.ws[1] - 0.3, m.beltF(m.ws[1]) - 0.08, 0], "#15161a", K.PLAIN, 0.8, 0, undefined, 0.05);
  if (fine) { b.add(new THREE.TorusGeometry(0.18, 0.016, 4, 12), M4([m.driverX + 0.42, m.beltF(0) + 0.03, -0.36], [0, Math.PI / 2, 0.45]), "#111114", K.PLAIN, 0.6); if (driver) { const x = m.driverX - 0.18, y = sb; b.add(new THREE.SphereGeometry(0.105, 8, 6), M4([x + 0.02, y + 0.82, -0.36], [0, 0, 0], [1, 1.2, 0.92]), "#a5735a", K.PLAIN, 0.8); b.add(new THREE.SphereGeometry(0.115, 8, 4, 0, TAU, 0, 1.4), M4([x, y + 0.845, -0.36], [0, 0, 0.35], [1.02, 1.2, 0.95]), "#191512", K.PLAIN, 0.9); box(0.24, 0.5, 0.42, [x - 0.02, y + 0.42, -0.36], key === "minibus" ? "#5a6f8a" : "#6b2f2f", K.PLAIN, 0.95, 0, [0, 0, 0.1], 0.09); for (const s of [-1, 1]) b.add(new THREE.CylinderGeometry(0.04, 0.05, 0.44, 6), M4([x + 0.24, y + 0.42, -0.36 + s * 0.2], [0, 0, 1.25]), "#5a6f8a", K.PLAIN, 0.95); } }
  // tamponlar
  const pl = (f, dep, ins = 0) => { const q = [], s = f ? 1 : -1, N = fine ? 6 : 3; for (let k = -N; k <= N; k++) { const t = k / N, zz = (W / 2 - ins) * Math.sign(t) * Math.min(1, Math.abs(t) * 1.25), ed = Math.max(0, Math.abs(t) - 0.8) / 0.2; q.push([s * (h + m.bulge * 0.6 * (1 - t * t) - ed * dep - (Math.abs(t) > 0.6 ? 0.03 : 0)), zz]); } return f ? q : q.reverse(); };
  for (const f of [1, 0]) { if (m.bumper === "bar") { const y = key === "minibus" ? 0.46 : 0.44, t = key === "minibus" ? 0.13 : 0.085; b.add(sweep(pl(f, 0.3, -0.01), [[0.0, y - t], [0.06, y - t], [0.085, y - t * 0.5], [0.085, y + t * 0.5], [0.06, y + t], [0, y + t]].reverse()), M4([0, 0, 0]), key === "minibus" ? "#22242a" : "#1f2125", K.PLAIN, 0.55); if (key === "classic") b.add(sweep(pl(f, 0.3, -0.015), [[0.05, y - 0.03], [0.097, y - 0.025], [0.097, y + 0.025], [0.05, y + 0.03]].reverse()), M4([0, 0, 0]), "#d6d8da", K.PLAIN, 0.18, 1); } else b.add(sweep(pl(f, 0.4, 0.03), [[-0.02, 0.2], [0.03, 0.2], [0.04, 0.235], [0, 0.26]].reverse()), M4([0, 0, 0]), "#17181b", K.PLAIN, 0.7); }
  // farlar, stoplar, sinyaller
  const lens = (w, hh, p, yaw, kind, col, pitch = 0) => { box(w + 0.03, hh + 0.03, 0.07, p, kind === K.HEAD ? "#a9adb2" : "#2a0f0e", K.PLAIN, 0.25, kind === K.HEAD ? 0.9 : 0, [0, yaw, pitch], 0.018); const g = new THREE.PlaneGeometry(w, hh, 2, 2), P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, 0.036 + 0.014 * (1 - (P.getX(i) / w * 2) ** 2) * (1 - (P.getY(i) / hh * 2) ** 2)); g.computeVertexNormals(); b.add(g, M4(p, [0, yaw, pitch]), col, kind, 0.12); }, Fy = Math.PI / 2;
  /** Burun ya da arka yüzeyde z genişliğindeki nokta: x ve yüzeyin dönüklüğü. */
  const skin = (f, z) => { const q = (zz) => { const e = halfWidth(m, h) * 0.97; if (zz <= e) return h + m.bulge * (1 - (zz / e) ** 2) * 0.85; let a = h - (f ? m.nose : m.tail), c = h; for (let i = 0; i < 24; i++) { const g = (a + c) / 2; halfWidth(m, f ? g : -g) * 0.985 > zz ? (a = g) : (c = g); } return a; }, x = q(z), d = (q(z + 0.05) - q(z - 0.05)) / 0.1; return [x, Math.atan(-d)]; };
  for (const s of [1, -1]) { // +z aracın sağı
    const ind = s > 0 ? K.RIGHT : K.LEFT;
    if (key === "classic") { lens(0.34, 0.15, [h + 0.012, 0.645, s * 0.53], Fy, K.HEAD, "#ffffff"); lens(0.1, 0.13, [h - 0.045, 0.645, s * 0.765], Fy - s * 0.5, ind, "#ff9a30"); lens(0.34, 0.15, [-h - 0.012, 0.68, s * 0.56], -Fy, K.TAIL, "#ff2a1c"); lens(0.09, 0.15, [-h + 0.02, 0.68, s * 0.77], -Fy + s * 0.4, ind, "#ff9a30"); }
    else if (key === "modern") { for (const [f, z, w, hh, y, kind, col] of [[1, 0.585, 0.25, 0.1, 0.575, K.HEAD, "#ffffff"], [1, 0.765, 0.13, 0.085, 0.6, ind, "#ff9a30"], [0, 0.6, 0.27, 0.13, 0.81, K.TAIL, "#ff2a1c"], [0, 0.78, 0.13, 0.11, 0.82, ind, "#ff9a30"]]) { const [x, yaw] = skin(f, z); lens(w, hh, f ? [x - 0.022, y, s * z] : [-x + 0.022, y, s * z], f ? Fy - s * yaw : -Fy + s * yaw, kind, col); } }
    else { const c = [h + 0.03, 0.78, s * 0.74]; if (fine) { b.add(new THREE.CylinderGeometry(0.135, 0.135, 0.07, 12), M4(c, [0, 0, Math.PI / 2]), "#c9ccd0", K.PLAIN, 0.2, 1); const g = new THREE.CircleGeometry(0.115, 12); b.add(g, M4([c[0] + 0.038, c[1], c[2]], [0, Fy, 0]), "#ffffff", K.HEAD, 0.1); } else lens(0.22, 0.2, c, Fy, K.HEAD, "#ffffff"); lens(0.16, 0.08, [h + 0.02, 0.97, s * 0.74], Fy, ind, "#ff9a30"); lens(0.13, 0.3, [-h - 0.01, 0.86, s * 0.86], -Fy, K.TAIL, "#ff2a1c"); lens(0.13, 0.11, [-h - 0.01, 1.08, s * 0.86], -Fy, ind, "#ff9a30"); }
    // ayna
    const ax = m.ws[1] - (key === "minibus" ? 0.12 : 0.16), my = m.beltF(ax) + (key === "minibus" ? 0.34 : 0.09), mh = key === "minibus" ? 0.3 : 0.13; box(0.1, mh, 0.19, [ax, my, s * (W / 2 + 0.085)], key === "modern" ? "#ffffff" : "#1b1b1e", key === "modern" ? K.PAINT : K.PLAIN, 0.35, 0, undefined, 0.035); box(0.012, mh - 0.03, 0.155, [ax - 0.052, my, s * (W / 2 + 0.085)], "#c8d0d8", K.PLAIN, 0.05, 1, undefined, 0); box(0.05, 0.03, 0.12, [ax + 0.01, my - mh * 0.35, s * (W / 2 - 0.01)], "#141416");
  }
  const py = key === "classic" ? 0.33 : key === "modern" ? 0.36 : 0.36, quad = (w, hh, p, yaw, kind, uv, col = "#ffffff") => b.add(new THREE.PlaneGeometry(w, hh), M4(p, [0, yaw, 0]), col, kind, 0.5, 0, 0, uv);
  quad(0.52, 0.11, [h + m.bulge + 0.075 + (key === "modern" ? -0.02 : 0.018), key === "modern" ? 0.42 : py + 0.1, 0], Fy, K.TEX, tex(0, 0, 420)); quad(0.52, 0.11, [-h - m.bulge - (key === "modern" ? 0.006 : 0.095), key === "modern" ? 0.71 : key === "minibus" ? 0.46 : 0.44, 0], -Fy, K.TEX, tex(0, 0, 420));
  if (sign) { const y = m.H; box(0.16, 0.05, 0.5, [-0.05, y + 0.005, 0], "#18181a"); box(0.13, 0.15, 0.52, [-0.05, y + 0.1, 0], "#e6b010", K.PLAIN, 0.4, 0, undefined, 0.03); for (const s of [1, -1]) quad(0.46, 0.12, [-0.05 + s * 0.068, y + 0.1, 0], s * Fy, K.SIGN, tex(430, 0, 420), "#ffd040"); }
  if (key === "minibus") { quad(0.8, 0.16, [m.ws[1] - 0.24, m.beltF(m.ws[1]) + 0.13, 0.42], Fy - 0.0, K.SIGN, tex(430, 0, 420), "#ffb040"); box(0.7, 0.09, 0.9, [-0.4, m.H + 0.03, 0], "#c9ccd0", K.PLAIN, 0.5, 0, undefined, 0.03); }
  if (key === "classic" && fine) b.add(new THREE.CylinderGeometry(0.004, 0.006, 0.7, 4), M4([1.0, 1.2, 0.72], [0, 0, 0.25]), "#b8bcc2", K.PLAIN, 0.3, 1);
  return { body: b.geo(), glass };
}

/* ── malzeme ── */
const HEAD_FS = `#include <common>\nuniform vec3 uPaint; uniform vec4 uState; uniform float uDim,uTaxi; varying vec4 vKind; varying vec3 vObj;`;
function bodyMaterial(envMap, tex, u) {
  const m = new THREE.MeshPhysicalMaterial({ map: tex, vertexColors: true, envMap, envMapIntensity: 0.85, roughness: 0.4, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.045, specularIntensity: 0.3, side: THREE.DoubleSide });
  bakedLight(m, (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aKind; varying vec4 vKind; varying vec3 vObj; uniform float uSpin,uSteer,uRw,uTrack;")
      .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\n mat3 wr=mat3(1.); if(aKind.w!=0.){ float a=-uSpin, c=cos(a), n=sin(a); wr=mat3(c,n,0.,-n,c,0.,0.,0.,1.); if(aKind.w>0.){ float t=-uSteer, d=cos(t), e=sin(t); wr=mat3(d,0.,e,0.,1.,0.,-e,0.,d)*wr; } objectNormal=wr*objectNormal; }")
      .replace("#include <begin_vertex>", "vec3 transformed=position; if(aKind.w!=0.){ vec3 c=vec3(aKind.w,uRw,sign(position.z)*uTrack); transformed=wr*(position-c)+c; } vKind=aKind; vObj=position;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", HEAD_FS)
      .replace("#include <map_fragment>", `vec4 tx=texture2D(map,vMapUv); float kd=floor(vKind.x+.5), shellF=kd<.5?1.:0., pm=shellF*tx.g; float sm=tx.r*tx.r; vec3 em=vec3(0.);
 if(shellF>.5){ if(tx.b>.5) discard; diffuseColor.rgb=mix(vec3(sm),uPaint*mix(tx.r,1.,.0),tx.g); float bd=step(.665,vObj.y)*step(vObj.y,.775)*step(abs(vObj.x),1.5); float ck=step(.5,fract(floor(vObj.x/.055)*.5+floor((vObj.y-.665)/.055)*.5)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012),uTaxi*bd*ck*tx.g*step(.6,abs(vObj.z))); }
 else if(kd>5.5&&kd<6.5) diffuseColor.rgb=vec3(sm);
 else if(kd>6.5&&kd<7.5){ diffuseColor.rgb=uPaint; pm=1.; }`)
      .replace("#include <color_fragment>", `if(shellF<.5&&kd!=6.&&kd!=7.){ diffuseColor.rgb*=vColor; }
 if(kd>1.5&&kd<5.5){ vec2 q=vMapUv*2.-1.; float hot=exp(-dot(q,q)*3.5), rib=.8+.2*sin(vMapUv.x*60.); float on=kd<2.5?uState.x:kd<3.5?uState.y:kd<4.5?uState.z:uState.w; diffuseColor.rgb*=kd<2.5?.55:.32; em=vColor*(kd<2.5?vec3(1.,.86,.62)*(on*(.5+7.*hot)):vec3(on*(.35+1.5*hot)))*rib; }
 if(kd>7.5){ diffuseColor.rgb*=.1; em=vColor*sm*1.6*uState.x; }
 bool inner=!gl_FrontFacing; if(inner){ diffuseColor.rgb=vec3(.018); pm=0.; em=vec3(0.); }`)
      .replace("#include <roughnessmap_fragment>", "float chr=(1.-pm)*step(.72,tx.r)*max(shellF,kd==6.?step(.2,vKind.z):0.); float roughnessFactor=inner?.9:shellF>.5?mix(mix(.55,.16,chr),.42,pm):kd==6.?mix(.6,.22,chr):vKind.y;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor=inner?0.:max(chr,(kd<1.5&&shellF<.5)?vKind.z:0.);")
      .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\n material.clearcoat*=pm; if(kd>1.5&&kd<5.5) material.clearcoat=1.;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=em;")
      .replace("#include <opaque_fragment>", "outgoingLight=mix(em*.8,outgoingLight,uDim);\n#include <opaque_fragment>");
  }, "car"); return m;
}
function glassMaterial(envMap, tex, u) {
  const m = new THREE.MeshStandardMaterial({ map: tex, color: 0x0a0d10, envMap, envMapIntensity: 1, roughness: 0.03, transparent: true, depthWrite: false });
  m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
  bakedLight(m, (s) => { s.uniforms.uDim = u.uDim; s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uDim;").replace("#include <map_fragment>", "if(texture2D(map,vMapUv).b<.5) discard;")
    .replace("#include <opaque_fragment>", "float fz=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.); gl_FragColor=vec4(outgoingLight*uDim,(.3+.5*fz));"); }, "carglass"); return m;
}
const OPT = { classic: { trim: "chrome", strip: true, face: "classic", rim: "steel", plate: "34 ERK 87" }, modern: { trim: "black", face: "modern", rim: "alloy", plate: "34 TDT 18", text: "TAKSİ" }, minibus: { trim: "black", strip: true, face: "van", rim: "steel", ribs: true, plate: "34 M 2110", text: "ÜSKÜDAR" } };
const store = {};
/** Tek araba: { root, state: Vector4(far, stop, sol, sağ), setSpin, setSteer, setDim } */
export function makeCar(key, paint, envMap, { taxi = false, driver = false, detail = 1 } = {}) {
  const m = MODELS[key], id = key + (taxi ? "T" : "") + (driver ? "D" : ""), T = (store["t" + key] ||= carTexture(m, OPT[key])), hi = (store["h" + id] ||= buildCarGeometry(key, true, { driver, sign: taxi })), lo = (store["l" + id] ||= buildCarGeometry(key, false, { sign: taxi }));
  const u = { uPaint: { value: lin(paint) }, uState: { value: new THREE.Vector4() }, uSpin: { value: 0 }, uSteer: { value: 0 }, uRw: { value: m.Rw }, uTrack: { value: m.W / 2 - 0.135 }, uDim: { value: 1 }, uTaxi: { value: taxi ? 1 : 0 } }, bm = bodyMaterial(envMap, T, u), gm = glassMaterial(envMap, T, u);
  const root = new THREE.Group(), lod = new THREE.LOD(), pair = (g) => { const q = new THREE.Group(), a = new THREE.Mesh(g.body, bm), b = new THREE.Mesh(g.glass, gm); a.name = "car"; b.name = "carGlass"; b.renderOrder = 2; q.add(a, b); return q; };
  if (detail) lod.addLevel(pair(hi), 0, 0.1); lod.addLevel(pair(lo), detail ? (detail > 1 ? 32 : 17) : 0, 0.1); root.add(lod);
  return { root, model: m, u, state: u.uState.value, length: m.L + 0.18, width: m.W + 0.06, wheelbase: m.wb, wheelR: m.Rw };
}
export const carTriangles = () => Object.fromEntries(Object.entries(store).filter(([k]) => k[0] !== "t").map(([k, g]) => [k, (g.body.index.count + g.glass.index.count) / 3]));
