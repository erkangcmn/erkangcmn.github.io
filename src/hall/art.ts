// Salonun çizimleri: hepsi üç büyük atlasta toplanır ki makineler ve eşyalar az çizimle bitsin.
import * as THREE from "three";
import type { Project } from "./layout";
import { CTRL, F, INNER_W } from "./layout";
import { neonHalo } from "./neon";

type C2 = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), rr = (a: number, b: number) => a + rnd() * (b - a);
export const canvas = (w: number, h: number): [HTMLCanvasElement, C2] => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")!]; };
const rgb = (h: string) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mix = (a: string, b: string, t: number) => { const A = rgb(a), B = rgb(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join()})`; };
const al = (h: string, a: number) => `rgba(${rgb(h).join()},${a})`;
const fit = (x: C2, t: string, fs: number, w: number, font = "Bungee") => { x.font = `${fs}px ${font}`; while (x.measureText(t).width > w && fs > 8) { fs -= 2; x.font = `${fs}px ${font}`; } return fs; };
const mid = (x: C2) => { x.textAlign = "center"; x.textBaseline = "middle"; };
function speckle(x: C2, w: number, h: number, n: number, a: number) { for (let i = 0; i < n; i++) { x.fillStyle = `rgba(${rnd() < 0.5 ? "0,0,0" : "255,255,255"},${rr(0, a)})`; x.fillRect(rr(0, w), rr(0, h), rr(1, 3), 1); } }

/* ── atlas yerleşimi ── */
export const ART = { W: 4096, H: 2048 }, PAN = { W: 3072, H: 2048 }, MARQ = { W: 3072, H: 1696 };
const uv = (S: { W: number; H: number }, x: number, y: number, w: number, h: number) => [(x + 1) / S.W, 1 - (y + h - 1) / S.H, (x + w - 1) / S.W, 1 - (y + 1) / S.H];
export const sideCell = (i: number) => uv(ART, (i % 8) * 512, ((i / 8) | 0) * 1024, 512, 1024);
const EXTRA = { poster0: [1536, 1024, 512, 720], poster1: [2048, 1024, 512, 720], poster2: [2560, 1024, 512, 720], juke: [3072, 1024, 512, 860], coin: [3584, 1024, 340, 400], price: [3584, 1440, 512, 440], clock: [1536, 1760, 272, 272], keys: [1824, 1760, 224, 272], pitch: [2064, 1760, 480, 272], label: [2560, 1760, 496, 272], songs: [3584, 1896, 512, 144] } as const;
export const extra = (n: keyof typeof EXTRA) => uv(ART, ...(EXTRA[n] as unknown as [number, number, number, number]));
export const panCell = (i: number) => uv(PAN, (i % 3) * 1024, ((i / 3) | 0) * 406, 1024, 406);
export const capCell = () => uv(PAN, 2048, 1218, 1024, 100);
export const marqCell = (i: number) => uv(MARQ, (i % 3) * 1024, ((i / 3) | 0) * 424, 1024, 424);

/* ── yan yüzey resimleri: 512×1024 = 1,03 × 2,06 m ── */
const SIDE: Record<string, (x: C2, p: Project) => void> = {
  tarot(x, p) { // hilal ve ışınları
    x.save(); x.translate(250, 560); for (let i = 0; i < 40; i++) { x.rotate(TAU / 40); x.fillStyle = i % 2 ? al(p.c1, 0.85) : al(p.c2, 0.8); x.beginPath(); x.moveTo(-5, -170); x.lineTo(5, -170); x.lineTo(1, i % 2 ? -420 : -300); x.fill(); } x.restore();
    x.fillStyle = p.c2; x.beginPath(); x.arc(250, 560, 140, 0, TAU); x.fill(); x.fillStyle = mix(p.paint, "#000000", 0.35); x.beginPath(); x.arc(300, 530, 118, 0, TAU); x.fill();
    for (let i = 0; i < 34; i++) star(x, rr(20, 490), rr(180, 1000), rr(3, 11), i % 3 ? "#f3ead0" : p.c1);
  },
  chart(x, p) { for (let i = 0; i < 7; i++) { const h = 120 + i * i * 13 + i * 40; x.fillStyle = i % 2 ? p.c1 : mix(p.c1, p.paint, 0.45); x.fillRect(30 + i * 68, 1024 - h, 50, h); } x.strokeStyle = p.c2; x.lineWidth = 22; x.lineJoin = "miter"; x.beginPath(); x.moveTo(-10, 860); x.lineTo(150, 720); x.lineTo(250, 780); x.lineTo(500, 380); x.stroke(); x.fillStyle = p.c2; x.beginPath(); x.moveTo(520, 330); x.lineTo(410, 400); x.lineTo(500, 470); x.fill(); },
  snake(x, p) { x.lineCap = "round"; for (const [w, c] of [[104, mix(p.c1, "#000000", 0.45)], [84, p.c1], [26, p.c2]] as [number, string][]) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.moveTo(560, 930); x.bezierCurveTo(60, 1010, 20, 760, 260, 740); x.bezierCurveTo(520, 720, 470, 480, 250, 520); x.bezierCurveTo(90, 550, 60, 400, 190, 320); x.stroke(); } },
  stars(x, p) { const g = x.createLinearGradient(0, 500, 512, 1024); g.addColorStop(0, p.c1); g.addColorStop(1, p.c2); for (let i = 0; i < 9; i++) { x.fillStyle = g; x.beginPath(); x.moveTo(-20, 1000 - i * 74); x.lineTo(540, 640 - i * 74); x.lineTo(540, 640 - i * 74 + 40 - i * 4); x.lineTo(-20, 1000 - i * 74 + 40 - i * 4); x.fill(); } x.fillStyle = p.c2; x.beginPath(); x.arc(330, 420, 100, 0, TAU); x.fill(); x.fillStyle = al("#000000", 0.35); x.beginPath(); x.arc(360, 440, 88, 0, TAU); x.fill(); x.strokeStyle = "#f4e9ff"; x.lineWidth = 12; x.beginPath(); x.ellipse(330, 420, 180, 40, -0.4, 0, TAU); x.stroke(); for (let i = 0; i < 50; i++) star(x, rr(10, 500), rr(150, 1000), rr(2, 7), "#ffffff"); },
  bricks(x, p) { for (let r = 0; r < 13; r++) for (let c = 0; c < 6; c++) { if (c + r * 0.55 < 3.2 || rnd() < 0.08) continue; const bx = c * 104 - (r % 2) * 52, by = 370 + r * 52; x.fillStyle = [p.c1, p.c2, mix(p.c1, p.paint, 0.5)][(r + c) % 3]; x.fillRect(bx, by, 96, 44); x.fillStyle = "rgba(255,255,255,.35)"; x.fillRect(bx, by, 96, 6); } },
  blocks(x, p) { const S = 78, T = [[0, 0], [1, 0], [2, 0], [1, 1]], L = [[0, 0], [0, 1], [0, 2], [1, 2]], Z = [[0, 0], [1, 0], [1, 1], [2, 1]]; ([[T, 40, 860, p.c1], [L, 330, 700, p.c2], [Z, 100, 660, "#ff8a3d"], [T, 280, 480, p.c2], [L, 60, 330, p.c1]] as [number[][], number, number, string][]).forEach(([s, ox, oy, c]) => s.forEach(([a, b]) => { x.fillStyle = c; x.fillRect(ox + a * S, oy + b * S, S - 5, S - 5); x.fillStyle = "rgba(255,255,255,.4)"; x.fillRect(ox + a * S, oy + b * S, S - 5, 9); x.fillStyle = "rgba(0,0,0,.35)"; x.fillRect(ox + a * S, oy + b * S + S - 16, S - 5, 11); })); },
  code(x, p) { x.lineWidth = 46; x.lineJoin = "miter"; for (let i = 0; i < 5; i++) { x.strokeStyle = i % 2 ? p.c2 : p.c1; x.globalAlpha = 1 - i * 0.15; x.beginPath(); x.moveTo(400 - i * 10, 960 - i * 130); x.lineTo(180 - i * 10, 830 - i * 130); x.lineTo(400 - i * 10, 700 - i * 130); x.stroke(); } x.globalAlpha = 1; },
  qr(x, p) { for (let r = 0; r < 20; r++) for (let c = 0; c < 12; c++) if (rnd() < 0.15 + r / 24) { x.fillStyle = rnd() < 0.7 ? p.c1 : p.c2; x.fillRect(c * 43, 200 + r * 42, 38, 37); } },
  synth(x, p) { const g = x.createLinearGradient(0, 330, 0, 700); g.addColorStop(0, "#ffd36b"); g.addColorStop(1, p.c1); x.fillStyle = g; x.beginPath(); x.arc(256, 530, 190, 0, TAU); x.fill(); x.fillStyle = p.paint; for (let i = 0; i < 6; i++) x.fillRect(40, 540 + i * 30, 440, 6 + i * 3.4); x.fillStyle = "#1a1030"; x.fillRect(0, 720, 512, 304); x.strokeStyle = p.c1; x.lineWidth = 5; for (let i = -8; i < 9; i++) { x.beginPath(); x.moveTo(256 + i * 34, 720); x.lineTo(256 + i * 170, 1024); x.stroke(); } for (let i = 0; i < 8; i++) { x.beginPath(); x.moveTo(0, 720 + i * i * 6); x.lineTo(512, 720 + i * i * 6); x.stroke(); } },
  glitch(x, p) { for (let i = 0; i < 46; i++) { x.fillStyle = [p.c1, p.c2, "#e9e4da", "#3a0d0d"][(rnd() * 4) | 0]; x.globalAlpha = rr(0.35, 1); x.fillRect(rr(-80, 380), rr(330, 1010), rr(40, 300), rr(4, 26)); } x.globalAlpha = 1; x.save(); x.translate(0, 940); for (let i = -2; i < 14; i++) { x.fillStyle = i % 2 ? "#141414" : p.c2; x.beginPath(); x.moveTo(i * 50, 90); x.lineTo(i * 50 + 50, 90); x.lineTo(i * 50 + 100, 0); x.lineTo(i * 50 + 50, 0); x.fill(); } x.restore(); },
  arcade(x, p) { x.save(); x.translate(256, 640); for (let i = 0; i < 24; i++) { x.rotate(TAU / 24); x.fillStyle = i % 2 ? al(p.c2, 0.9) : "#5a1f7a"; x.beginPath(); x.moveTo(0, 0); x.lineTo(-70, -620); x.lineTo(70, -620); x.fill(); } x.restore(); for (const [o, c] of [[14, "#1a0a20"], [0, p.c1]] as [number, string][]) { x.fillStyle = c; x.beginPath(); ([[330, 300], [120, 660], [245, 660], [170, 980], [420, 560], [290, 560], [390, 300]]).forEach(([a, b], i) => (i ? x.lineTo(a + o, b + o) : x.moveTo(a + o, b + o))); x.fill(); } },
};
function star(x: C2, sx: number, sy: number, r: number, c: string) { x.fillStyle = c; x.beginPath(); x.moveTo(sx, sy - r); for (const [a, b] of [[r, 0], [0, r], [-r, 0], [0, -r]]) x.quadraticCurveTo(sx, sy, sx + a, sy + b); x.fill(); }
function side(x: C2, p: Project) {
  const g = x.createLinearGradient(0, 0, 0, 1024); g.addColorStop(0, mix(p.paint, "#ffffff", 0.06)); g.addColorStop(1, mix(p.paint, "#000000", 0.3)); x.fillStyle = g; x.fillRect(0, 0, 512, 1024);
  (SIDE[p.scene] ?? SIDE.stars)(x, p);
  // havalandırma ızgarası, tekme izleri ve nem
  x.fillStyle = "rgba(0,0,0,.6)"; for (let i = 0; i < 7; i++) x.fillRect(70, 150 + i * 13, 110, 6); x.fillStyle = "rgba(255,255,255,.13)"; for (let i = 0; i < 7; i++) x.fillRect(70, 156 + i * 13, 110, 2);
  const d = x.createLinearGradient(0, 880, 0, 1024); d.addColorStop(0, "rgba(8,5,8,0)"); d.addColorStop(1, "rgba(8,5,8,.72)"); x.fillStyle = d; x.fillRect(0, 880, 512, 144);
  for (let i = 0; i < 26; i++) { x.strokeStyle = `rgba(230,220,210,${rr(0.04, 0.2)})`; x.lineWidth = rr(0.6, 1.8); const a = rr(180, 480), b = rr(560, 1010); x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + rr(-30, 30), b + rr(-10, 14), a + rr(-60, 60), b + rr(-20, 24)); x.stroke(); }
  speckle(x, 512, 1024, 2200, 0.07);
}

/* ── ışıklı tabela 1024×424 ── */
function marquee(x: C2, p: { c1: string; c2: string; paint: string; name: string; scene: string }) {
  const W = 1024, H = 424, cy = 190, g = x.createLinearGradient(0, 0, 0, H); const deep = mix(p.c1, "#120818", 0.72);
  g.addColorStop(0, mix(p.c1, "#120818", 0.88)); g.addColorStop(0.55, deep); g.addColorStop(1, mix(p.c2, "#120818", 0.8)); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.save(); const k = Object.keys(SIDE).indexOf(p.scene) % 4;
  if (k === 0) { x.translate(W / 2, 420); for (let i = 0; i < 26; i++) { const a = Math.PI + (i / 26) * Math.PI; x.fillStyle = i % 2 ? al(p.c1, 0.4) : al(p.c2, 0.16); x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a) * 900, Math.sin(a) * 900); x.lineTo(Math.cos(a + 0.12) * 900, Math.sin(a + 0.12) * 900); x.fill(); } }
  else if (k === 1) for (let i = 0; i < 9; i++) { x.fillStyle = al(i % 2 ? p.c1 : p.c2, 0.32 - i * 0.02); x.beginPath(); x.moveTo(i * 150 - 220, H); x.lineTo(i * 150 - 150, H); x.lineTo(i * 150 + 70, 0); x.lineTo(i * 150, 0); x.fill(); }
  else if (k === 2) { for (let i = 0; i < 7; i++) { x.strokeStyle = al(i % 2 ? p.c2 : p.c1, 0.5 - i * 0.05); x.lineWidth = 16; x.beginPath(); x.arc(W / 2, 470, 190 + i * 62, Math.PI, 0); x.stroke(); } }
  else { x.strokeStyle = al(p.c1, 0.55); x.lineWidth = 3; for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(0, 290 + i * i * 2.4); x.lineTo(W, 290 + i * i * 2.4); x.stroke(); } for (let i = -14; i < 15; i++) { x.beginPath(); x.moveTo(W / 2 + i * 50, 290); x.lineTo(W / 2 + i * 190, H); x.stroke(); } }
  x.restore(); for (let i = 0; i < 22; i++) star(x, rr(20, W - 20), rr(14, 150), rr(3, 10), i % 3 ? "#fff" : p.c2);
  mid(x); const name = p.name.toLocaleUpperCase("tr"), fs = fit(x, name, 176, 900), ty = cy + 6;
  x.lineJoin = "round"; for (let i = 14; i > 0; i--) { x.fillStyle = i > 11 ? "#050208" : mix(p.c1, "#0a0410", 0.62); x.fillText(name, W / 2 + i * 0.7, ty + i * 1.3); }
  x.strokeStyle = "#fff8ec"; x.lineWidth = Math.max(7, fs * 0.09); x.strokeText(name, W / 2, ty); x.strokeStyle = "#170a1e"; x.lineWidth = Math.max(2, fs * 0.03); x.strokeText(name, W / 2, ty);
  const t = x.createLinearGradient(0, ty - fs * 0.4, 0, ty + fs * 0.4); t.addColorStop(0, "#fffbe8"); t.addColorStop(0.45, p.c2); t.addColorStop(0.5, mix(p.c1, "#000000", 0.35)); t.addColorStop(0.56, p.c1); t.addColorStop(1, mix(p.c1, "#ffffff", 0.45)); x.fillStyle = t; x.fillText(name, W / 2, ty);
  x.font = '20px "Press Start 2P"'; x.fillStyle = "#050208"; x.fillText("1 OYUNCU · 1 JETON", W / 2 + 2, 362); x.fillStyle = "#fff3d6"; x.fillText("1 OYUNCU · 1 JETON", W / 2, 360);
  // arkadaki floresanın düzensiz ışığı
  const b = x.createLinearGradient(0, 0, 0, H); b.addColorStop(0, "rgba(0,0,0,.62)"); b.addColorStop(0.35, "rgba(0,0,0,0)"); b.addColorStop(0.65, "rgba(0,0,0,0)"); b.addColorStop(1, "rgba(0,0,0,.6)"); x.fillStyle = b; x.fillRect(0, 0, W, H);
  const e = x.createLinearGradient(0, 0, W, 0); e.addColorStop(0, "rgba(0,0,0,.6)"); e.addColorStop(0.14, "rgba(0,0,0,0)"); e.addColorStop(0.86, "rgba(0,0,0,0)"); e.addColorStop(1, "rgba(0,0,0,.6)"); x.fillStyle = e; x.fillRect(0, 0, W, H);
}

/* ── kontrol paneli 1024×406 ── */
function panel(x: C2, p: Project) {
  const W = 1024, H = 406, PL = F.panel.L, px = (lx: number, ly: number) => [(lx + INNER_W / 2) / INNER_W * W, (1 - (ly + PL / 2) / PL) * H];
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#0c0b12"); g.addColorStop(1, "#1b1924"); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.save(); x.globalAlpha = 0.85; for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? p.c2 : p.c1; x.beginPath(); x.moveTo(-10, 300 + i * 26); x.lineTo(330, 300 + i * 26); x.lineTo(440, 372 + i * 9); x.lineTo(W + 10, 372 + i * 9); x.lineTo(W + 10, 378 + i * 9); x.lineTo(436, 378 + i * 9); x.lineTo(326, 314 + i * 26); x.lineTo(-10, 314 + i * 26); x.fill(); } x.restore();
  mid(x);
  const [sx, sy] = px(CTRL.stick[0], CTRL.stick[1]); for (const [r, c, w] of [[88, p.c1, 7], [74, p.c2, 3]] as [number, string, number][]) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.arc(sx, sy, r, 0, TAU); x.stroke(); }
  x.fillStyle = p.c1; for (let i = 0; i < 4; i++) { x.save(); x.translate(sx, sy); x.rotate(i * Math.PI / 2); x.beginPath(); x.moveTo(0, -118); x.lineTo(-13, -98); x.lineTo(13, -98); x.fill(); x.restore(); }
  CTRL.buttons.forEach(([bx, by], i) => { const [a, b] = px(bx, by); x.strokeStyle = i < 3 ? p.c2 : p.c1; x.lineWidth = 5; x.beginPath(); x.arc(a, b, 47, 0, TAU); x.stroke(); });
  x.font = '700 22px "Chakra Petch"'; x.fillStyle = "#f3efe4"; const [a1, b1] = px(CTRL.buttons[1][0], CTRL.buttons[1][1] + 0.06); x.fillText("VUR · ZIPLA · KAÇ", a1, b1); x.font = "26px Bungee"; const [a2, b2] = px(-0.285, 0.095); x.fillText("1P", a2, b2);
  const [a3, b3] = px(CTRL.start[0], CTRL.start[1] - 0.04); x.font = '15px "Press Start 2P"'; x.fillText("BAŞLA", a3, b3);
  // aşınma: joystick çevresi ve avuç içi
  for (const [ax, ay, r] of [[sx, sy + 90, 120], [a1, H - 40, 190]]) { const q = x.createRadialGradient(ax, ay, 4, ax, ay, r); q.addColorStop(0, "rgba(190,176,160,.17)"); q.addColorStop(1, "rgba(190,176,160,0)"); x.fillStyle = q; x.fillRect(ax - r, ay - r, r * 2, r * 2); }
  speckle(x, W, H, 1600, 0.09); x.strokeStyle = "rgba(255,255,255,.16)"; x.lineWidth = 4; x.strokeRect(5, 5, W - 10, H - 10);
}

/* ── afişler ve küçük baskılar ── */
function paper(x: C2, W: number, H: number) { for (let i = 0; i < 5; i++) { const y = rr(0, H), g = x.createLinearGradient(0, y - 8, 0, y + 8); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.5, "rgba(0,0,0,.12)"); g.addColorStop(0.55, "rgba(255,255,255,.10)"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, y - 8, W, 16); } speckle(x, W, H, 1500, 0.1); }
const DRAW: Record<keyof typeof EXTRA, (x: C2, W: number, H: number) => void> = {
  poster0(x, W, H) {
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#241042"); g.addColorStop(0.55, "#b52a5c"); g.addColorStop(1, "#f0803c"); x.fillStyle = g; x.fillRect(0, 0, W, H); mid(x);
    x.fillStyle = "#ffd27a"; x.beginPath(); x.arc(W / 2, 400, 150, 0, TAU); x.fill(); x.fillStyle = "#b8325a"; for (let i = 0; i < 6; i++) x.fillRect(80, 400 + i * 24, W - 160, 4 + i * 2.5);
    x.fillStyle = "#1a0b2c"; x.beginPath(); x.moveTo(0, 560); for (let i = 0; i <= 16; i++) x.lineTo(i * 32, 540 - (i % 3) * 22 - (i % 5) * 9); x.lineTo(W, H); x.lineTo(0, H); x.fill(); x.fillRect(150, 440, 10, 120); x.fillRect(340, 420, 10, 140); x.beginPath(); x.arc(245, 540, 66, Math.PI, 0); x.fill();
    x.font = "38px Bungee"; x.fillStyle = "#ffd27a"; x.fillText("BÜYÜK", W / 2, 84); fit(x, "TURNUVA", 92, 430); x.fillStyle = "#1a0b2c"; x.fillText("TURNUVA", W / 2 + 5, 165); x.fillStyle = "#fff5e0"; x.fillText("TURNUVA", W / 2, 160);
    x.font = '700 30px "Chakra Petch"'; x.fillText("HER CUMARTESİ · 14.00", W / 2, 630); x.font = '20px "Press Start 2P"'; x.fillStyle = "#ffd27a"; x.fillText("ÖDÜL: 50 JETON", W / 2, 680); paper(x, W, H);
  },
  poster1(x, W, H) {
    x.fillStyle = "#ead9b6"; x.fillRect(0, 0, W, H); mid(x); for (let i = 0; i < 5; i++) { x.fillStyle = ["#1d5c63", "#e0862f", "#c23b2e", "#7a2346", "#262042"][i]; x.beginPath(); x.moveTo(0, 330 + i * 44); x.bezierCurveTo(200, 330 + i * 44, 260, 520 + i * 34, W, 440 + i * 44); x.lineTo(W, 490 + i * 44); x.bezierCurveTo(260, 570 + i * 34, 200, 380 + i * 44, 0, 376 + i * 44); x.fill(); }
    x.fillStyle = "#262042"; x.font = "44px Bungee"; x.fillText("YENİ", W / 2, 80); x.font = "80px Bungee"; x.fillText("MAKİNE", W / 2, 156); x.fillStyle = "#c23b2e"; x.fillText("GELDİ!", W / 2, 240);
    x.fillStyle = "#262042"; x.font = '700 30px "Chakra Petch"'; x.fillText("İlk oyun bizden", W / 2, 640); x.font = '14px "Press Start 2P"'; x.fillText("SIRA SENDE", W / 2, 684); paper(x, W, H);
  },
  poster2(x, W, H) {
    x.fillStyle = "#efe4ca"; x.fillRect(0, 0, W, H); x.fillStyle = "#b3202c"; x.fillRect(0, 0, W, 150); mid(x); x.font = "68px Bungee"; x.fillStyle = "#fff6e4"; x.fillText("DİKKAT", W / 2, 80); x.font = '700 34px "Chakra Petch"'; x.fillStyle = "#28221a";
    ["Makinelere", "vurmak, sallamak", "ve tekmelemek", "YASAKTIR"].forEach((t, i) => x.fillText(t, W / 2, 240 + i * 58)); x.font = '46px "Permanent Marker"'; x.fillStyle = "#1f3f86"; x.fillText("— İşletme", W / 2 + 40, 540); x.strokeStyle = "#b3202c"; x.lineWidth = 6; x.strokeRect(20, 172, W - 40, H - 196); paper(x, W, H);
  },
  juke(x, W, H) { // plak penceresinin arkası: ışıklı ayna ve plak rafı
    const g = x.createRadialGradient(W / 2, 260, 20, W / 2, 300, 420); g.addColorStop(0, "#ffd9a0"); g.addColorStop(0.35, "#d0662c"); g.addColorStop(0.75, "#5a1c22"); g.addColorStop(1, "#1a0a12"); x.fillStyle = g; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 30; i++) { x.fillStyle = i % 2 ? "rgba(255,220,160,.14)" : "rgba(40,5,10,.2)"; x.save(); x.translate(W / 2, 520); x.rotate((i - 15) * 0.1); x.fillRect(-9, -700, 18, 700); x.restore(); }
  },
  coin(x, W, H) {
    x.clearRect(0, 0, W, H); x.fillStyle = "#a7aaaf"; x.fillRect(0, 0, W, H); for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(${rnd() < 0.5 ? "255,255,255" : "0,0,0"},${rr(0.01, 0.06)})`; x.fillRect(rr(-60, W), rr(0, H), rr(40, 220), 1); }
    mid(x); for (const sx of [100, 240]) { x.font = '700 19px "Chakra Petch"'; x.fillStyle = "#16171a"; x.fillText("1 JETON", sx, 178); } x.font = "36px Bungee"; x.fillStyle = "rgba(255,255,255,.6)"; x.fillText("JETON", 171, 332); x.fillStyle = "#8c1620"; x.fillText("JETON", 170, 330); x.font = '700 15px "Chakra Petch"'; x.fillStyle = "#26282c"; x.fillText("İADE İÇİN DÜĞMEYE BAS", 170, 366);
  },
  price(x, W, H) { // harf takılan fiyat tablosu
    x.fillStyle = "#16181c"; x.fillRect(0, 0, W, H); for (let y = 0; y < H; y += 8) { x.fillStyle = "rgba(255,255,255,.045)"; x.fillRect(0, y, W, 2); } x.textBaseline = "middle"; x.fillStyle = "#f4ead2"; x.font = "44px Bungee"; x.textAlign = "center"; x.fillText("JETON", W / 2, 50);
    [["1 JETON", "50 TL"], ["5 JETON", "200 TL"], ["GAZOZ", "75 TL"], ["ÇAY", "25 TL"], ["TOST", "150 TL"]].forEach(([a, b], i) => { x.font = "32px Bungee"; x.fillStyle = "#f4ead2"; x.textAlign = "left"; x.fillText(a, 34, 122 + i * 54); x.textAlign = "right"; x.fillStyle = "#ffc857"; x.fillText(b, W - 34, 122 + i * 54); }); x.font = '700 20px "Chakra Petch"'; x.textAlign = "center"; x.fillStyle = "#c8bfa8"; x.fillText("Veresiye teklif etmeyiniz", W / 2, 408);
  },
  clock(x, W, H) { const r = 132, c = W / 2; x.fillStyle = "#efe6d0"; x.fillRect(0, 0, W, H); x.save(); x.translate(c, c); for (let i = 0; i < 60; i++) { x.fillStyle = "#221c18"; x.fillRect(-(i % 5 ? 1 : 3), -r + 8, i % 5 ? 2 : 6, i % 5 ? 8 : 18); x.rotate(TAU / 60); } x.restore(); mid(x); x.fillStyle = "#221c18"; x.font = '700 32px "Chakra Petch"'; for (let i = 1; i <= 12; i++) { const a = i / 12 * TAU; x.fillText(String(i), c + Math.sin(a) * 92, c - Math.cos(a) * 92 + 2); } x.font = '700 13px "Chakra Petch"'; x.fillStyle = "#9c2a2a"; x.fillText("ÜSKÜDAR", c, c + 42); },
  keys(x, W, H) { x.fillStyle = "#2a2622"; x.fillRect(0, 0, W, H); mid(x); x.font = '700 22px "Chakra Petch"'; for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) { x.fillStyle = c === 3 ? "#b3402c" : r === 4 ? "#3f6d63" : "#e6dcc4"; x.beginPath(); x.roundRect(12 + c * 52, 10 + r * 52, 44, 42, 8); x.fill(); x.fillStyle = c === 3 || r === 4 ? "#fff" : "#222"; x.fillText(c === 3 ? ["+", "−", "×", "%", "="][r] : r === 4 ? ["C", "0", "00"][c] : String(9 - r * 3 - (2 - c) > 0 ? 9 - r * 3 - (2 - c) : "·"), 34 + c * 52, 32 + r * 52); } },
  pitch(x, W, H) { x.fillStyle = "#1f6b3a"; x.fillRect(0, 0, W, H); for (let i = 0; i < 8; i += 2) { x.fillStyle = "rgba(255,255,255,.05)"; x.fillRect(i * W / 8, 0, W / 8, H); } x.strokeStyle = "rgba(255,255,255,.8)"; x.lineWidth = 4; x.strokeRect(8, 8, W - 16, H - 16); x.beginPath(); x.moveTo(W / 2, 8); x.lineTo(W / 2, H - 8); x.stroke(); x.beginPath(); x.arc(W / 2, H / 2, 46, 0, TAU); x.stroke(); x.strokeRect(8, H / 2 - 64, 62, 128); x.strokeRect(W - 70, H / 2 - 64, 62, 128); speckle(x, W, H, 900, 0.12); },
  label(x, W, H) { [["GAZOZ", "#1f7a4d", "#fff3cf"], ["VİŞNE", "#8a1c34", "#ffe3c0"], ["LİMON", "#d9a520", "#33270a"], ["ÇİKOLATA", "#4a2a18", "#f2d8a8"]].forEach(([t, b, f], i) => { const X = (i % 2) * W / 2, Y = (i >> 1) * H / 2; x.fillStyle = b; x.fillRect(X, Y, W / 2, H / 2); x.fillStyle = f; x.fillRect(X, Y + 14, W / 2, 6); x.fillRect(X, Y + H / 2 - 20, W / 2, 6); mid(x); fit(x, t, 50, W / 2 - 30); x.fillText(t, X + W / 4, Y + H / 4 + 2); }); },
  songs(x, W, H) { x.fillStyle = "#f2e2b8"; x.fillRect(0, 0, W, H); x.textBaseline = "middle"; const L = ["A1 Gece Vardiyası", "A2 Son Jeton", "A3 Boğaz Havası", "B1 Yüksek Skor", "B2 Devam? 9..8..7", "B3 İskele Işıkları"]; L.forEach((t, i) => { const X = (i / 3 | 0) * W / 2, Y = (i % 3) * H / 3; x.fillStyle = i % 2 ? "#fff6dd" : "#ffe9c4"; x.fillRect(X + 4, Y + 4, W / 2 - 8, H / 3 - 8); x.fillStyle = "#b3202c"; x.fillRect(X + 4, Y + 4, 8, H / 3 - 8); x.fillStyle = "#2a211a"; x.textAlign = "left"; x.font = '700 22px "Chakra Petch"'; x.fillText(t, X + 22, Y + H / 6 + 1); }); },
};

/* ── zemin ── */
/** Cilalı terrazzo: 2×2 plaka, aralarında ince pirinç çizgi. Renk ve pürüz birlikte çizilir. */
function terrazzo(S: number): [HTMLCanvasElement, HTMLCanvasElement] {
  const [c, x] = canvas(S, S), [rc, rx] = canvas(S, S), k = S / 1024, T = S / 2, tones = ["#48424d", "#443f4a", "#46404a", "#4a444e"]; rx.fillStyle = "rgb(0,34,0)"; rx.fillRect(0, 0, S, S);
  for (let t = 0; t < 4; t++) { x.fillStyle = tones[t]; x.fillRect((t % 2) * T, (t >> 1) * T, T, T); }
  const chip = ["#8d7d70", "#735e58", "#5f5663", "#4e5a62", "#1d1a22", "#8a5a5a", "#b0a390", "#405a5a"];
  for (let i = 0; i < 3600; i++) { const X = rr(0, S), Y = rr(0, S), r = (rnd() < 0.12 ? rr(4, 9) : rr(1, 4)) * k, a = rr(0, TAU), n = 5; const col = chip[(rnd() * rnd() * 8) | 0], g = Math.round(rr(22, 44)); for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { const px = X + ox, py = Y + oy; if (px < -14 || py < -14 || px > S + 14 || py > S + 14) continue; for (const [q, f] of [[x, col], [rx, `rgb(0,${g},0)`]] as [C2, string][]) { q.fillStyle = f; q.beginPath(); for (let j = 0; j < n; j++) { const b = a + j / n * TAU, rj = r * (0.7 + 0.5 * Math.abs(Math.sin(i * 3.1 + j * 1.7))); q.lineTo(px + Math.cos(b) * rj, py + Math.sin(b) * rj * 0.8); } q.fill(); } } }
  for (let i = 0; i < 40; i++) { const X = rr(0, S), Y = rr(0, S), r = rr(30, 120) * k, q = rx.createRadialGradient(X, Y, 0, X, Y, r); q.addColorStop(0, `rgba(0,${rnd() < 0.6 ? 110 : 20},0,.32)`); q.addColorStop(1, "rgba(0,60,0,0)"); rx.fillStyle = q; rx.fillRect(X - r, Y - r, r * 2, r * 2); }
  for (const [q, f, w] of [[x, "#17131a", 5], [x, "#8a6d42", 2.4], [rx, "rgb(0,90,0)", 4]] as [C2, string, number][]) { q.fillStyle = f; const W = w * k; for (const o of [0, T]) { q.fillRect(o - W / 2, 0, W, S); q.fillRect(0, o - W / 2, S, W); } q.fillRect(S - W / 2, 0, W, S); q.fillRect(0, S - W / 2, S, W); }
  return [c, rc];
}
function carpet(S: number) {
  const [c, x] = canvas(S, S), k = S / 512; x.scale(k, k); x.fillStyle = "#2a2048"; x.fillRect(0, 0, 512, 512); const cols = ["#c63f78", "#2f9aa6", "#d79a35", "#6a4bb0", "#d8cdb8"];
  const it = Array.from({ length: 36 }, (_, i) => ({ t: (i * 7 + (i / 6 | 0)) % 5, x: (i % 6) * 85 + rr(0, 40), y: ((i / 6) | 0) * 85 + rr(0, 40), r: rr(16, 34), a: rr(0, TAU), c: cols[(i * 3 + (i / 6 | 0) * 2) % 5] }));
  x.lineCap = "round"; for (const s of it) for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) { x.save(); x.translate(s.x + ox, s.y + oy); x.rotate(s.a); x.strokeStyle = x.fillStyle = s.c; x.lineWidth = 6; x.beginPath(); if (s.t === 0) { x.moveTo(0, -s.r); x.lineTo(s.r, s.r * 0.7); x.lineTo(-s.r, s.r * 0.7); x.closePath(); x.stroke(); } else if (s.t === 1) { for (let j = 0; j < 6; j++) x.lineTo((j - 2.5) * s.r * 0.6, j % 2 ? 9 : -9); x.stroke(); } else if (s.t === 2) { x.arc(0, 0, s.r * 0.55, 0, TAU); x.fill(); } else if (s.t === 3) { x.arc(0, 0, s.r * 0.7, 0, Math.PI); x.stroke(); } else for (let j = 0; j < 9; j++) x.fillRect((j % 3) * 11 - 14, ((j / 3) | 0) * 11 - 14, 5, 5); x.restore(); }
  speckle(x, 512, 512, 5000, 0.12); return c;
}

export interface HallCanvases { art: HTMLCanvasElement; pan: HTMLCanvasElement; marq: HTMLCanvasElement; halo: HTMLCanvasElement; contact: HTMLCanvasElement; floor: HTMLCanvasElement; floorRough: HTMLCanvasElement; carpet: HTMLCanvasElement }
/** q: çözünürlük çarpanı (telefonda 0,5). */
export function drawAll(ps: Project[], q: number): HallCanvases {
  const at = (x: C2, X: number, Y: number, W: number, H: number, f: () => void) => { x.save(); x.translate(X, Y); x.beginPath(); x.rect(0, 0, W, H); x.clip(); f(); x.restore(); };
  const [art, a] = canvas(ART.W * q, ART.H * q); a.scale(q, q); ps.forEach((p, i) => at(a, (i % 8) * 512, ((i / 8) | 0) * 1024, 512, 1024, () => side(a, p)));
  for (const n of Object.keys(EXTRA) as (keyof typeof EXTRA)[]) { const [X, Y, W, H] = EXTRA[n]; at(a, X, Y, W, H, () => DRAW[n](a, W, H)); }
  const [pan, b] = canvas(PAN.W * q, PAN.H * q); b.scale(q, q); ps.forEach((p, i) => at(b, (i % 3) * 1024, ((i / 3) | 0) * 406, 1024, 406, () => panel(b, p)));
  at(b, 2048, 1218, 1024, 100, () => { b.fillStyle = "#131218"; b.fillRect(0, 0, 1024, 100); mid(b); b.font = '700 40px "Chakra Petch"'; b.fillStyle = "#cfc6b4"; b.fillText("JETON AT  ·  OYUNA BAŞLA", 512, 52); });
  const [marq, m] = canvas(MARQ.W * q, MARQ.H * q); m.scale(q, q); [...ps, { name: "JETON", c1: "#ff8a2a", c2: "#ffe08a", paint: "#000000", scene: "tarot" }].forEach((p, i) => at(m, (i % 3) * 1024, ((i / 3) | 0) * 424, 1024, 424, () => marquee(m, p)));
  const [halo, h] = canvas(1024, 768); h.fillStyle = "#000"; h.fillRect(0, 0, 1024, 768); neonHalo(h, "PROJE SALONU", 512, 128, 82); neonHalo(h, "GİZLİ KÖŞE", 512, 390, 96); neonHalo(h, "AÇIK", 512, 640, 130);
  const [contact, k] = canvas(128, 128), im = k.createImageData(128, 128); for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const s = (v: number) => { const t = Math.min(1, Math.min(v, 127 - v) / 34); return t * t * (3 - 2 * t); }, v = 255 * s(x) * s(y); im.data.set([v, v, v, 255], (y * 128 + x) * 4); } k.putImageData(im, 0, 0);
  const [floor, floorRough] = terrazzo(1024 * Math.max(q, 0.5)); return { art, pan, marq, halo, contact, floor, floorRough, carpet: carpet(512) };
}
