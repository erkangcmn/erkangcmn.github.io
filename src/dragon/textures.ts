// Koddan üretilen dokular: pul (normal+boşluk+kimlik), zar damarları, eyer.
import * as THREE from "three";

const rng = (s: number) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function finish(t: THREE.Texture, srgb = false) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }

export const SCALE_TILE = 8;
/** Kiremit gibi binen pullar. RG normal, B yükseklik, A pul kimliği. Ucu -v yönünde. */
export function scaleTexture(size: number): THREE.DataTexture {
  const C = SCALE_TILE, ROWS = 12, r = rng(11), jit = new Float32Array(C * ROWS * 4); for (let i = 0; i < jit.length; i++) jit[i] = r();
  const h = new Float32Array(size * size), id = new Uint8Array(size * size), RH = C / ROWS, L = 1.42;
  const wid = Float32Array.from({ length: 257 }, (_, i) => 0.56 * Math.pow(1 - Math.pow(i / 256, 2.6), 0.55));
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const x = (px / size) * C, y = (py / size) * C, r0 = Math.floor(y / RH); let H = 0, I = 0;
    // başa yakın (büyük v) sıra üstte: yukarıdan aşağı ilk içeren pul kazanır
    for (let row = r0 + 3; row >= r0 - 1; row--) {
      const top = (row + 0.6) * RH, t = (top - y) / L; if (t < 0 || t > 1) continue;
      const off = row & 1 ? 0.5 : 0, cx = Math.floor(x - off + 0.5), w = wid[(t * 256) | 0], dx = x - off - cx, q = ((((row % ROWS) + ROWS) % ROWS) * C + (((cx % C) + C) % C)) * 4;
      const edge = w - Math.abs(dx - (jit[q] - 0.5) * 0.05); if (edge <= 0) continue;
      const e = Math.min(1, edge * 7), dome = 1 - (dx * dx) / 0.32, keel = Math.max(0, 1 - Math.abs(dx) * 11) * (0.35 + 0.65 * t);
      H = (0.18 + 0.55 * t * (0.75 + jit[q + 1] * 0.5)) * (0.45 + 0.55 * dome) * (0.35 + 0.65 * e * (2 - e)) + keel * 0.13; I = 40 + jit[q + 2] * 215; break;
    }
    h[py * size + px] = H; id[py * size + px] = I;
  }
  const d = new Uint8Array(size * size * 4), S = size / 64;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const o = y * size + x, xl = y * size + ((x + size - 1) % size), xr = y * size + ((x + 1) % size), yd = ((y + size - 1) % size) * size + x, yu = ((y + 1) % size) * size + x;
    const nx = (h[xl] - h[xr]) * S, ny = (h[yd] - h[yu]) * S, l = 1 / Math.sqrt(nx * nx + ny * ny + 1);
    d[o * 4] = (nx * l * 0.5 + 0.5) * 255; d[o * 4 + 1] = (ny * l * 0.5 + 0.5) * 255; d[o * 4 + 2] = Math.min(255, h[o] * 270); d[o * 4 + 3] = id[o];
  }
  return finish(new THREE.DataTexture(d, size, size)) as THREE.DataTexture;
}

/** Zar: R damar, G kırışık yüksekliği, B leke. u parmaktan parmağa, v bilekten uca. */
export function veinTexture(size: number): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = c.height = size; const x = c.getContext("2d")!, r = rng(7), k = size / 512; x.fillStyle = "rgb(0,110,128)"; x.fillRect(0, 0, size, size); x.globalCompositeOperation = "lighter";
  for (let i = 0; i < 70; i++) { const X = r() * size, Y = r() * size, R = (20 + r() * 70) * k, g = x.createRadialGradient(X, Y, 0, X, Y, R), b = (r() * 46) | 0; g.addColorStop(0, `rgba(0,0,${b},1)`); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(X - R, Y - R, 2 * R, 2 * R); }
  x.lineCap = "round";
  for (let i = 0; i < 90; i++) { const X = r() * size, l = (60 + r() * 200) * k, Y = r() * size; x.strokeStyle = `rgba(0,${20 + r() * 45},0,1)`; x.lineWidth = (1 + r() * 3.5) * k; x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X + (r() - 0.5) * 26 * k, Y + l / 2, X + (r() - 0.5) * 30 * k, Y + l); x.stroke(); }
  x.globalCompositeOperation = "source-over";
  const vein = (X: number, Y: number, a: number, w: number, len: number, depth: number) => {
    let px = X, py = Y; const st = 9 * k;
    for (let s = 0; s < len; s += st) { a += (r() - 0.5) * 0.3; const nx = px + Math.cos(a) * st, ny = py + Math.sin(a) * st, W = w * (1 - s / len) + 0.5 * k; x.globalAlpha = 0.35 + 0.4 * (1 - s / len); x.strokeStyle = "rgb(255,150,120)"; x.lineWidth = W; x.beginPath(); x.moveTo(px, py); x.lineTo(nx, ny); x.stroke(); px = nx; py = ny; if (depth < 3 && r() < 0.16) vein(px, py, a + (r() < 0.5 ? -1 : 1) * (0.4 + r() * 0.5), W * 0.65, (len - s) * 0.6, depth + 1); }
  };
  for (let i = 0; i < 9; i++) { const y = (i / 9) * 0.92 * size; vein(0, y, 0.65 + r() * 0.3, 4.2 * k, (190 + r() * 90) * k, 0); vein(size, y + 14 * k, Math.PI - 0.65 - r() * 0.3, 4.2 * k, (190 + r() * 90) * k, 0); }
  const t = new THREE.CanvasTexture(c); t.flipY = false; return finish(t) as THREE.CanvasTexture;
}

/** Üst yarı kilim, orta deri, alt şerit halat. */
export function saddleTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = c.height = 512; const x = c.getContext("2d")!, r = rng(5), V = (v: number) => v * 512; // flipY kapalı: v aşağı artar
  x.fillStyle = "#3a2113"; x.fillRect(0, 0, 512, 512);
  // halat 0–0.1
  x.fillStyle = "#6b5233"; x.fillRect(0, 0, 512, V(0.1)); for (let i = -2; i < 34; i++) { x.strokeStyle = i % 2 ? "#a98a5a" : "#2f2214"; x.lineWidth = i % 2 ? 7 : 3; x.beginPath(); x.moveTo(i * 16, 0); x.lineTo(i * 16 + 32, V(0.1)); x.stroke(); }
  x.fillStyle = "#4a443c"; x.fillRect(0, V(0.105), 512, V(0.03));
  // deri 0.135–0.5
  for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(${r() < 0.5 ? "0,0,0" : "150,90,50"},${r() * 0.13})`; x.beginPath(); x.ellipse(r() * 512, V(0.135 + r() * 0.365), 1 + r() * 7, 1 + r() * 4, r() * 3, 0, 7); x.fill(); }
  x.strokeStyle = "#b98f58"; x.lineWidth = 2; x.setLineDash([7, 5]); for (const q of [0.05, 0.95]) { x.beginPath(); x.moveTo(q * 512, V(0.15)); x.lineTo(q * 512, V(0.47)); x.stroke(); } for (const v of [0.165, 0.455]) { x.beginPath(); x.moveTo(26, V(v)); x.lineTo(486, V(v)); x.stroke(); } x.setLineDash([]);
  // kilim 0.5–1
  x.fillStyle = "#5c1518"; x.fillRect(0, 256, 512, 256); const P = ["#c08a3e", "#132c3a", "#d8c4a0", "#7e2a1c"];
  const dia = (X: number, Y: number, w: number, h: number, f: string) => { x.fillStyle = f; const n = 7; for (let i = -n; i <= n; i++) { const q = 1 - Math.abs(i) / (n + 1); x.fillRect(X - w * q, Y + (i * h) / n - h / n / 2, 2 * w * q, h / n + 0.6); } };
  for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) { const X = 28 + i * 57, Y = 318 + j * 66; dia(X, Y, 25, 28, P[(i + j) % 2 ? 1 : 0]); dia(X, Y, 15, 17, P[(i + j) % 2 ? 0 : 3]); dia(X, Y, 6, 7, P[2]); }
  for (const Y of [262, 494]) { x.fillStyle = P[1]; x.fillRect(0, Y, 512, 16); for (let i = 0; i < 32; i++) { x.fillStyle = i % 2 ? P[0] : P[2]; x.fillRect(i * 16 + 3, Y + 4, 10, 8); } }
  for (const X of [0, 496]) { x.fillStyle = P[1]; x.fillRect(X, 256, 16, 256); for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? P[0] : P[2]; x.fillRect(X + 4, 256 + i * 16 + 3, 8, 10); } }
  for (let y = 256; y < 512; y += 3) { x.fillStyle = "rgba(0,0,0,.2)"; x.fillRect(0, y, 512, 1); }
  const t = new THREE.CanvasTexture(c); t.flipY = false; return finish(t, true) as THREE.CanvasTexture;
}
export function blobTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d")!, g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.45, "rgba(255,255,255,.62)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
