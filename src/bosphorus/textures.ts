// Cephe ve malzeme dokuları: tuvalde çizilir, tek bir doku dizisine yüklenir.
import * as THREE from "three";
import { rng, hyp } from "./kit";

const S = 256, LAYERS = 21;
type X = CanvasRenderingContext2D;
const gray = (v: number, a = 1) => `rgba(${v},${v},${v},${a})`;

function wall(x: X, R: () => number, v = 200) {
  x.fillStyle = gray(v); x.fillRect(0, 0, S, S);
  for (let i = 0; i < 46; i++) { x.fillStyle = gray(R() < 0.6 ? v - 45 : v + 30, 0.05 + R() * 0.05); const w = 20 + R() * 90; x.fillRect(R() * S - 20, R() * S - 20, w, 6 + R() * 60); }
  for (let i = 0; i < 9; i++) { const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, gray(70, 0.12)); g.addColorStop(1, gray(70, 0)); x.fillStyle = g; x.fillRect(R() * S, 0, 3 + R() * 12, S); }
}
/** Cam alanı: maske tuvaline de yazılır. */
function glass(x: X, m: X, a: number, b: number, w: number, h: number, arch = 0) {
  for (const [c, f] of [[x, "#1b2129"], [m, "#fff"]] as const) { c.fillStyle = f; c.beginPath(); if (arch) { c.moveTo(a, b + h); c.lineTo(a, b + arch); c.quadraticCurveTo(a, b, a + w / 2, b); c.quadraticCurveTo(a + w, b, a + w, b + arch); c.lineTo(a + w, b + h); } else c.rect(a, b, w, h); c.fill(); }
}
function bar(x: X, m: X, a: number, b: number, w: number, h: number, v = 240) { x.fillStyle = gray(v); x.fillRect(a, b, w, h); m.fillStyle = "#000"; m.fillRect(a, b, w, h); }
function drop(x: X, a: number, b: number, w: number, h: number, al = 0.45) { const g = x.createLinearGradient(0, b, 0, b + h); g.addColorStop(0, gray(20, al)); g.addColorStop(1, gray(20, 0)); x.fillStyle = g; x.fillRect(a, b, w, h); }

const draw: ((x: X, m: X, R: () => number) => void)[] = [
  (x, m, R) => { wall(x, R); x.fillStyle = gray(235); x.fillRect(70, 48, 116, 156); x.fillRect(62, 200, 132, 12); drop(x, 62, 212, 132, 26); glass(x, m, 82, 60, 92, 136); bar(x, m, 125, 60, 6, 136); bar(x, m, 82, 100, 92, 5); drop(x, 82, 60, 92, 24, 0.7); x.fillStyle = gray(225); x.fillRect(58, 38, 140, 10); x.fillRect(0, 0, S, 7); drop(x, 0, 7, S, 14); },
  (x, m, R) => { wall(x, R, 205); for (let y = 0; y < S; y += 11) { x.fillStyle = gray(90, 0.55); x.fillRect(0, y, S, 2); x.fillStyle = gray(255, 0.25); x.fillRect(0, y + 2, S, 2); } for (const a of [34, 142]) { x.fillStyle = gray(250); x.fillRect(a - 10, 36, 100, 176); x.fillRect(a - 16, 30, 112, 10); x.fillRect(a - 16, 206, 112, 10); drop(x, a - 16, 216, 112, 20); glass(x, m, a, 48, 80, 152); bar(x, m, a + 37, 48, 6, 152, 250); for (const y of [96, 146]) bar(x, m, a, y, 80, 4, 250); drop(x, a, 48, 80, 22, 0.7); } x.fillStyle = gray(252); x.fillRect(0, 0, S, 12); x.fillRect(0, 0, 9, S); drop(x, 0, 12, S, 14); },
  (x, m, R) => { wall(x, R); glass(x, m, 66, 46, 124, 190); bar(x, m, 124, 46, 8, 190); bar(x, m, 66, 88, 124, 5); drop(x, 60, 40, 136, 40, 0.8); x.fillStyle = gray(215); x.fillRect(18, 226, 220, 16); drop(x, 18, 242, 220, 14, 0.7); x.fillStyle = gray(45); x.fillRect(20, 150, 216, 5); for (let i = 0; i < 24; i++) { x.fillRect(22 + i * 9, 152, 3, 76); } m.fillStyle = "rgba(0,0,0,.55)"; m.fillRect(20, 150, 216, 78); },
  (x, m, R) => { wall(x, R, 190); glass(x, m, 22, 62, 212, 116); for (const a of [90, 160]) bar(x, m, a, 62, 6, 116, 215); x.fillStyle = gray(230); x.fillRect(14, 178, 228, 9); drop(x, 14, 187, 228, 18); drop(x, 22, 62, 212, 24, 0.7); x.fillStyle = gray(150); x.fillRect(0, 0, S, 16); drop(x, 0, 16, S, 14); if (R() > 0) { x.fillStyle = gray(222); x.fillRect(196, 192, 42, 26); x.fillStyle = gray(120); x.beginPath(); x.arc(216, 205, 10, 0, 7); x.fill(); } },
  (x, m, R) => { wall(x, R, 195); for (let y = 0; y < S; y += 32) { x.fillStyle = gray(110, 0.4); x.fillRect(0, y, S, 2); } x.fillStyle = gray(240); x.beginPath(); x.moveTo(66, 222); x.lineTo(66, 84); x.quadraticCurveTo(66, 24, 128, 24); x.quadraticCurveTo(190, 24, 190, 84); x.lineTo(190, 222); x.fill(); glass(x, m, 80, 40, 96, 172, 52); bar(x, m, 125, 40, 6, 172, 230); bar(x, m, 80, 100, 96, 6, 230); x.fillStyle = gray(245); x.fillRect(118, 18, 20, 26); x.fillRect(56, 214, 144, 12); drop(x, 56, 226, 144, 20); x.fillRect(0, 0, S, 10); drop(x, 0, 10, S, 12); },
  (x, m, R) => { wall(x, R, 150); x.fillStyle = gray(70); x.fillRect(10, 34, 236, 222); glass(x, m, 18, 78, 140, 160); glass(x, m, 172, 78, 66, 170); bar(x, m, 86, 78, 4, 160, 60); x.fillStyle = gray(215); x.fillRect(8, 30, 240, 30); x.fillStyle = gray(120); for (let i = 0; i < 9; i++) x.fillRect(36 + i * 19, 38, 11, 14); for (let i = 0; i < 12; i++) { x.fillStyle = i % 2 ? gray(238) : gray(120); x.fillRect(8 + i * 20, 62, 20, 24); } m.fillStyle = "#000"; m.fillRect(0, 62, S, 24); drop(x, 8, 86, 240, 22, 0.7); },
  (x, m, R) => { wall(x, R, 185); x.fillStyle = gray(120); for (let y = 200; y < S; y += 28) x.fillRect(0, y, S, 2); x.fillStyle = gray(235); x.fillRect(24, 54, 92, 202); x.fillStyle = gray(88); x.fillRect(34, 84, 72, 172); for (const [a, b] of [[40, 94], [73, 94], [40, 170], [73, 170]]) { x.strokeStyle = gray(150); x.lineWidth = 3; x.strokeRect(a, b, 26, 62); } glass(x, m, 34, 62, 72, 18); x.fillStyle = gray(230); x.fillRect(148, 80, 82, 112); glass(x, m, 156, 88, 66, 96); x.fillStyle = gray(50); for (let i = 0; i < 6; i++) x.fillRect(160 + i * 11, 88, 3, 96); },
  (x, m, R) => { wall(x, R, 222); for (const a of [6, 218]) { const g = x.createLinearGradient(a, 0, a + 32, 0); g.addColorStop(0, gray(170)); g.addColorStop(0.4, gray(255)); g.addColorStop(1, gray(140)); x.fillStyle = g; x.fillRect(a, 22, 32, 214); x.fillStyle = gray(250); x.fillRect(a - 6, 14, 44, 16); x.fillRect(a - 6, 230, 44, 26); } x.fillStyle = gray(250); x.fillRect(60, 40, 136, 186); glass(x, m, 78, 50, 100, 166, 46); bar(x, m, 125, 50, 6, 166, 245); for (const y of [100, 156]) bar(x, m, 78, y, 100, 5, 245); x.fillStyle = gray(255); x.fillRect(0, 0, S, 13); drop(x, 0, 13, S, 12); x.fillStyle = gray(200); for (let i = 0; i < 9; i++) x.fillRect(64 + i * 15, 206, 8, 22); },
  (x, m) => { x.fillStyle = gray(248); x.fillRect(0, 0, S, S); x.fillStyle = gray(150); x.beginPath(); x.roundRect(36, 70, 184, 118, 20); x.fill(); glass(x, m, 46, 80, 164, 98); bar(x, m, 125, 80, 5, 98, 235); x.fillStyle = gray(200); x.fillRect(0, 0, S, 4); x.fillRect(0, 210, S, 3); drop(x, 46, 80, 164, 22, 0.6); },
  (x, m, R) => { wall(x, R, 205); for (let y = 0; y < S; y += 32) { x.fillStyle = gray(90, 0.35); x.fillRect(0, y, S, 2); for (let i = 0; i < 4; i++) x.fillRect(((y / 32) % 2) * 32 + i * 64, y, 2, 32); } x.fillStyle = gray(235); x.beginPath(); x.moveTo(74, 232); x.lineTo(74, 92); x.quadraticCurveTo(80, 50, 128, 26); x.quadraticCurveTo(176, 50, 182, 92); x.lineTo(182, 232); x.fill(); for (const [c, f] of [[x, "#20252b"], [m, "#fff"]] as const) { c.fillStyle = f; c.beginPath(); c.moveTo(88, 222); c.lineTo(88, 98); c.quadraticCurveTo(92, 62, 128, 44); c.quadraticCurveTo(164, 62, 168, 98); c.lineTo(168, 222); c.fill(); } x.fillStyle = gray(120); m.fillStyle = "#000"; for (let i = 1; i < 5; i++) { x.fillRect(88 + i * 16, 50, 3, 172); m.fillRect(88 + i * 16, 50, 3, 172); } for (let y = 76; y < 220; y += 20) { x.fillRect(88, y, 80, 3); m.fillRect(88, y, 80, 3); } },
  // --- malzemeler: m kanalı yükseklik
  (x, m, R) => { x.fillStyle = gray(158); x.fillRect(0, 0, S, S); m.fillStyle = gray(40); m.fillRect(0, 0, S, S); for (let r = 0; r < 6; r++) { const h = S / 6; let a = r % 2 ? -34 : 0; while (a < S) { const w = [58, 68, 74, 52][(r * 3 + (a > 0 ? Math.round(a / 31) : 0)) % 4], v = 192 + R() * 30; for (const o of [0, S]) { x.fillStyle = `rgb(${v},${v * (0.965 + R() * 0.03)},${v * 0.93})`; x.fillRect(a + 2 - o + (a < 0 ? S : 0) * 0, r * h + 2, w - 3, h - 3); } m.fillStyle = gray(170 + R() * 60); m.fillRect(a + 2, r * h + 2, w - 3, h - 3); a += w; } } speck(x, R, 900, 0.16); },
  (x, m, R) => { wall(x, R, 215); m.fillStyle = gray(150); m.fillRect(0, 0, S, S); speck(m, R, 900, 0.2); speck(x, R, 700, 0.08); },
  (x, m, R) => { for (let i = 0; i < 12; i++) { const y = (i * S) / 12, h = S / 12, v = 195 + R() * 40; x.fillStyle = gray(v); x.fillRect(0, y, S, h); x.fillStyle = gray(80, 0.8); x.fillRect(0, y + h - 2.5, S, 2.5); const g = m.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, gray(90)); g.addColorStop(0.92, gray(230)); g.addColorStop(0.95, gray(20)); m.fillStyle = g; m.fillRect(0, y, S, h + 1); for (let k = 0; k < 9; k++) { x.fillStyle = gray(R() < 0.5 ? 120 : 250, 0.13); x.fillRect(R() * S, y + R() * h, 30 + R() * 90, 1.2); } x.fillStyle = gray(80, 0.7); x.fillRect(R() * S, y, 2, h); } },
  (x, m, R) => { const n = 8, w = S / n; for (let r = 0; r < 8; r++) for (let i = 0; i < n; i++) { const v = 150 + R() * 90, y = r * 32, a = i * w; const g = x.createLinearGradient(a, 0, a + w, 0); g.addColorStop(0, gray(v * 0.32)); g.addColorStop(0.35, gray(v)); g.addColorStop(0.75, gray(v * 0.85)); g.addColorStop(1, gray(v * 0.3)); x.fillStyle = g; x.fillRect(a, y, w + 1, 32); x.fillStyle = gray(25, 0.55); x.fillRect(a, y + 28, w, 4); const q = m.createLinearGradient(a, 0, a + w, 0); q.addColorStop(0, gray(10)); q.addColorStop(0.5, gray(250)); q.addColorStop(1, gray(10)); m.fillStyle = q; m.fillRect(a, y, w + 1, 32); m.fillStyle = gray(0, 0.5); m.fillRect(a, y + 28, w, 4); } speck(x, R, 260, 0.2); },
  (x, m, R) => { wall(x, R, 200); m.fillStyle = gray(120); m.fillRect(0, 0, S, S); for (let i = 0; i < 4; i++) { const a = i * 64; x.fillStyle = gray(120, 0.7); x.fillRect(a, 0, 4, S); x.fillStyle = gray(255, 0.45); x.fillRect(a + 4, 0, 3, S); m.fillStyle = "#fff"; m.fillRect(a, 0, 7, S); x.fillStyle = gray(130, 0.45); x.fillRect(a, (i % 2) * 128 + 40, 64, 2); } },
  (x, m, R) => { x.fillStyle = gray(225); x.fillRect(0, 0, S, S); speck(x, R, 260, 0.07); m.fillStyle = gray(128); m.fillRect(0, 0, S, S); for (let i = 0; i < 10; i++) { x.fillStyle = "rgba(120,70,40,.12)"; x.fillRect(R() * S, R() * S, 2 + R() * 5, 20 + R() * 60); } },
  (x, m, R) => { for (let i = 0; i < 8; i++) { const a = i * 32, v = 150 + R() * 60; x.fillStyle = `rgb(${v},${v * 0.95},${v * 0.88})`; x.fillRect(a, 0, 32, S); m.fillStyle = gray(180); m.fillRect(a, 0, 32, S); for (let k = 0; k < 16; k++) { x.fillStyle = gray(R() < 0.6 ? 60 : 230, 0.14); x.fillRect(a + R() * 30, R() * S, 1 + R() * 1.6, 50 + R() * 150); } x.fillStyle = gray(25); x.fillRect(a, 0, 2.5, S); m.fillStyle = "#000"; m.fillRect(a, 0, 3, S); const j = R() * S; x.fillRect(a, j, 32, 2); } },
  (x, m, R) => { x.fillStyle = gray(120); x.fillRect(0, 0, S, S); speck(x, R, 1500, 0.16); m.fillStyle = gray(128); m.fillRect(0, 0, S, S); x.fillStyle = gray(235); x.fillRect(0, 0, 5, 130); },
  (x, m, R) => { x.fillStyle = gray(128); x.fillRect(0, 0, S, S); m.fillStyle = gray(128); m.fillRect(0, 0, S, S); for (const c of [x, m]) for (let i = 0; i < 150; i++) { const r = 8 + R() * 40, a = R() * S, b = R() * S, v = R() < 0.5 ? 0 : 255; for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { if (a + ox < -r || a + ox > S + r || b + oy < -r || b + oy > S + r) continue; const g = c.createRadialGradient(a + ox, b + oy, 0, a + ox, b + oy, r); g.addColorStop(0, gray(v, 0.13)); g.addColorStop(1, gray(v, 0)); c.fillStyle = g; c.fillRect(a + ox - r, b + oy - r, r * 2, r * 2); } } },
  // tabelalar: üç satır (üstten: çay bahçesi, simit, iskele)
  (x, m) => { const row = (y: number, h: number, bg: string, fg: string, t: string, px: number, f: string) => { x.fillStyle = bg; x.fillRect(0, y, S, h); x.strokeStyle = fg; x.lineWidth = 3; x.strokeRect(5, y + 5, S - 10, h - 10); x.fillStyle = fg; x.font = `${f} ${px}px Georgia, serif`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(t, S / 2, y + h / 2 + 2, S - 28); };
    row(0, 85, "#12382c", "#f3dfa8", "ÇAY BAHÇESİ", 34, "bold"); row(85, 85, "#a51d18", "#ffe9b8", "TAZE SİMİT", 38, "bold"); row(170, 86, "#123a6b", "#ffffff", "ÜSKÜDAR", 42, "bold"); m.fillStyle = gray(128); m.fillRect(0, 0, S, S); },
  // ay yıldızlı bayrak
  (x, m) => { x.fillStyle = "#e30a17"; x.fillRect(0, 0, S, S); m.fillStyle = gray(128); m.fillRect(0, 0, S, S); const k = 1 / 1.5, e = (cx: number, r: number, f: string) => { x.fillStyle = f; x.beginPath(); x.ellipse(cx * k, S / 2, r * k, r, 0, 0, 7); x.fill(); }; e(130, 64, "#fff"); e(146, 51, "#e30a17"); x.fillStyle = "#fff"; x.beginPath(); for (let i = 0; i < 10; i++) { const a = Math.PI + (i * Math.PI) / 5, r = i % 2 ? 12.5 : 32; x.lineTo((214 + Math.cos(a) * r) * k, S / 2 + Math.sin(a) * r); } x.fill(); },
];
function speck(x: X, R: () => number, n: number, a: number) { for (let i = 0; i < n; i++) { x.fillStyle = gray(R() < 0.55 ? 40 : 250, a * R()); const s = 1 + R() * 3; x.fillRect(R() * S, R() * S, s, s); } }

const canvas = (w: number, h: number, read = true) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c.getContext("2d", { willReadFrequently: read })!; };

export function buildAtlas(): THREE.DataArrayTexture {
  const x = canvas(S, S), m = canvas(S, S), out = new Uint8Array(S * S * 4 * LAYERS), o32 = new Uint32Array(out.buffer);
  for (let l = 0; l < LAYERS; l++) {
    x.clearRect(0, 0, S, S); m.fillStyle = "#000"; m.fillRect(0, 0, S, S); draw[l](x, m, rng(31 + l * 17));
    const a = new Uint32Array(x.getImageData(0, 0, S, S).data.buffer), b = m.getImageData(0, 0, S, S).data;
    for (let y = 0; y < S; y++) for (let i = 0, q = y * S, k = l * S * S + (S - 1 - y) * S; i < S; i++) o32[k + i] = (a[q + i] & 0xffffff) | (b[(q + i) * 4] << 24);
  }
  const t = new THREE.DataArrayTexture(out, S, S, LAYERS);
  t.format = THREE.RGBAFormat; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

/** Döşenebilir dalga: RG = eğim, B = yükseklik. Tam sayı dalga sayıları sayesinde tablo ile hesaplanır. */
export function buildWaves(): THREE.DataTexture {
  const N = 256, sin = new Float32Array(N), R = rng(7), h = new Float32Array(N * N), out = new Uint8Array(N * N * 4);
  for (let i = 0; i < N; i++) { const s = Math.sin((i / N) * Math.PI * 2); sin[i] = s + 0.28 * s * Math.abs(s); } // sivri tepe, yayvan çukur
  for (let w = 0; w < 30; w++) {
    const k = 2 + Math.pow(R(), 1.6) * 26, a = (R() - 0.5) * 2.5 + 0.4, kx = Math.round(Math.cos(a) * k), ky = Math.round(Math.sin(a) * k), l = hyp(kx, ky); if (l < 1) continue;
    const amp = Math.pow(l, -1.08), ph = (R() * N) | 0;
    for (let y = 0, q = 0; y < N; y++) { let p = (ky * y + ph) & 255; for (let x = 0; x < N; x++, q++) { h[q] += amp * sin[p]; p = (p + kx) & 255; } }
  }
  let mx = 0; for (const v of h) mx = Math.max(mx, Math.abs(v));
  for (let y = 0, q = 0; y < N; y++) for (let x = 0; x < N; x++, q++) {
    const dx = (h[y * N + ((x + 1) & 255)] - h[y * N + ((x + 255) & 255)]) / mx, dy = (h[((y + 1) & 255) * N + x] - h[((y + 255) & 255) * N + x]) / mx;
    out[q * 4] = Math.min(255, Math.max(0, 128 + dx * 420)); out[q * 4 + 1] = Math.min(255, Math.max(0, 128 + dy * 420)); out[q * 4 + 2] = 128 + (h[q] / mx) * 127; out[q * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(out, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

/** Yaprak dokusu: sol yarı yapraklı dal, sağ yarı servi; sağ altta gövde kabuğu. */
export function buildLeaves(): THREE.CanvasTexture {
  const x = canvas(512, 256, false), R = rng(99);
  const leaf = (a: number, b: number, s: number, r: number, v: number) => { x.save(); x.translate(a, b); x.rotate(r); x.fillStyle = `rgb(${v},${v},${v * 0.9})`; x.beginPath(); x.ellipse(0, 0, s, s * 0.42, 0, 0, 7); x.fill(); x.restore(); };
  for (let i = 0; i < 900; i++) { const t = i / 900, d = Math.pow(R(), 0.62) * 112, a = R() * 6.283; leaf(128 + Math.cos(a) * d, 128 + Math.sin(a) * d * 0.92, 4.5 + R() * 5, a + (R() - 0.5) * 2, 70 + t * 150 + R() * 30); }
  for (let i = 0; i < 620; i++) { const y = R(), w = 58 * Math.pow(Math.sin(Math.min(1, y * 1.12 + 0.02) * Math.PI * 0.62), 0.9); leaf(320 + (R() - 0.5) * 2 * w, 6 + y * 240, 5 + R() * 6, -1.57 + (R() - 0.5) * 0.9, 70 + (i / 620) * 130 + R() * 40); }
  x.fillStyle = "#7a6a5c"; x.fillRect(448, 0, 64, 256); for (let i = 0; i < 60; i++) { x.fillStyle = gray(R() < 0.5 ? 40 : 170, 0.3); x.fillRect(448 + R() * 60, R() * 256, 3, 20 + R() * 40); }
  const t = new THREE.CanvasTexture(x.canvas); t.premultiplyAlpha = true; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
