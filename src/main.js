import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Quality } from "./world/quality.js";
import { buildStreet, FACE, SKY } from "./world/street.js";
import { buildLife } from "./world/life.js";


/* ═══════════════════════════════════════════════════════════════════
   PROJELER — salondaki makineler soldan sağa bu sırayla dizilir.
   Ad, açıklama, etiketler, linkler ve not data/site-data.js'ten (SITE_PROJECTS) ada göre gelir;
   burada sadece salona özgü görsel ayarlar durur.
   scene: ekranda oynayan sahne (stars, synth, bricks, snake, glitch,
          tarot, chart, blocks, code, qr)
   paint: gövde rengi · trim: T-molding rengi · c1/c2: vurgu renkleri
   scr: ekran ışığı · demo/github: link ya da null · note: küçük etiket
   secret: true ise ekranda "ARIZALI" notu olan gizli makine
   arcade: true ise gerçekten oynanan oyun makinesi (corner ile köşeye konur)
   secret/arcade makinelerinin içeriği ortak veride yoktur, burada yazılır.
   ═══════════════════════════════════════════════════════════════════ */
const PROJECTS = [
  { name: "Mistik", scene: "tarot", paint: "#1b2a5c", trim: "chrome", c1: "#b26bff", c2: "#ffd166", scr: "#9b6bff" },
  { name: "Kapi", scene: "chart", paint: "#0f4a4a", trim: "yellow", c1: "#2ee6a6", c2: "#ffd23f", scr: "#39ffb0" },
  { name: "EduFlow", scene: "snake", paint: "#55585f", trim: "black", c1: "#3fa9ff", c2: "#ff8a3d", scr: "#4fb8ff" },
  { name: "vitrAI", scene: "stars", paint: "#15151a", trim: "chrome", c1: "#ff3fa4", c2: "#00e5ff", scr: "#ff4fb0" },
  { name: "Software Library", scene: "bricks", paint: "#1b2a5c", trim: "yellow", c1: "#61dafb", c2: "#ffe066", scr: "#61dafb" },
  { name: "BlockBlast", scene: "blocks", paint: "#5c1424", trim: "chrome", c1: "#ff4d4d", c2: "#ffd23f", scr: "#ff6a3d" },
  { name: "Live Editör", scene: "code", paint: "#15151a", trim: "yellow", c1: "#a8ff3e", c2: "#00e5ff", scr: "#8aff5a" },
  { name: "QR Restoran", scene: "qr", paint: "#0f4a4a", trim: "chrome", c1: "#ffb000", c2: "#ff3fa4", scr: "#ffc04d" },
  { name: "ArtWall", scene: "synth", paint: "#55585f", trim: "chrome", c1: "#ff7ad9", c2: "#7a5cff", scr: "#c06bff" },
  { name: "???", scene: "glitch", paint: "#15151a", trim: "black", c1: "#ff2a2a", c2: "#ffb000", scr: "#ff3030",
    desc: "", tags: ["Sürpriz", "Gizli köşe", "+1 kredi"], demo: null, github: null, secret: true },
  // Oynanabilir makine (proje değil): sol arka köşede, jeton atınca oyun menüsü açılır
  { name: "Oyun Köşesi", arcade: true, corner: "backLeft", scene: "arcade", paint: "#15151a", trim: "yellow", c1: "#ffd23f", c2: "#ff3fa4", scr: "#ffd23f",
    desc: "", tags: [], demo: null, github: null },
].map((p) => {
  if (p.secret || p.arcade) return p;
  const d = SITE_PROJECTS.find((q) => q.title === p.name);
  if (!d) throw new Error("data/site-data.js içinde proje yok: " + p.name);
  return Object.assign(p, { desc: d.description, tags: d.tags, demo: d.link || null, github: d.github || null, note: d.note });
});

/* GitHub Achievements — sağ duvardaki "Başarımlar" panosu. GITHUB_USER, BADGES, badgeUrl ve
   badgeImgUrl data/site-data.js'te tanımlı (klasik siteyle ortak). */

/* ─────────────────────────── yardımcılar ─────────────────────────── */
const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const isTouch = window.matchMedia("(pointer: coarse)").matches;
if (isTouch) document.body.classList.add("touch");

function store(key, val) {
  try { if (val === undefined) return localStorage.getItem(key); localStorage.setItem(key, val); } catch (e) { return null; }
}
function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
function shade(hex, f) { // f<1 koyulaştır, f>1 aç
  const n = parseInt(hex.slice(1), 16);
  const ch = (v) => clamp(Math.round(f < 1 ? v * f : v + (255 - v) * (f - 1)), 0, 255);
  return `rgb(${ch((n >> 16) & 255)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}
function fail(msg) {
  if (msg) $("#errorMsg").textContent = msg;
  $("#error").classList.add("show");
  $("#boot").classList.add("out");
}

/* ─────────────────────────── ses (WebAudio) ─────────────────────────── */
const Sound = {
  ctx: null, master: null, on: store("js-sound") !== "0",
  init() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.on ? 0.7 : 0;
    this.master.connect(this.ctx.destination);
  },
  set(on) {
    this.on = on; store("js-sound", on ? "1" : "0");
    if (this.master) this.master.gain.setTargetAtTime(on ? 0.7 : 0, this.ctx.currentTime, 0.02);
  },
  tone(freq, at, dur, type = "square", vol = 0.06, slideTo) {
    if (!this.ctx || !this.on || !(vol > 0.0005)) return; // 0 ses seviyesi WebAudio'da hata fırlatır
    const t = this.ctx.currentTime + at;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  },
  noise(at, dur, vol = 0.05, freq = 3000, q = 1, type = "bandpass", sweepTo) {
    if (!this.ctx || !this.on || !(vol > 0.0005)) return;
    const t = this.ctx.currentTime + at;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master); src.start(t);
  },
  blip() { this.tone(1400, 0, 0.04, "square", 0.018); },
  whoosh() { this.noise(0, 0.6, 0.05, 400, 0.8, "bandpass", 2400); },
  clink() {
    [[2637, 0], [3520, 0], [4699, 0.002], [2793, 0.11], [3729, 0.112], [2349, 0.2]].forEach(([f, at]) =>
      this.tone(f, at, at > 0.1 ? 0.18 : 0.32, "sine", at > 0.1 ? 0.04 : 0.07));
    this.noise(0, 0.03, 0.12, 6000, 2);
    this.noise(0.11, 0.025, 0.07, 5000, 2);
    this.noise(0.24, 0.25, 0.03, 900, 0.7, "lowpass"); // içeride yuvarlanma
  },
  credit() { this.tone(988, 0.32, 0.09, "square", 0.06); this.tone(1319, 0.42, 0.32, "square", 0.06); },
  arp() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.tone(f, i * 0.07, 0.12, "square", 0.045)); },
  fall() { this.tone(900, 0, 0.6, "triangle", 0.05, 160); this.noise(0.55, 0.2, 0.05, 700, 0.6, "lowpass"); },
  fanfare() { [392, 523, 659, 784, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.15 + i * 0.1, i === 6 ? 0.5 : 0.14, "square", 0.05)); },
};

/* ─────────────────────────── başlangıç kontrolü ─────────────────────────── */
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
} catch (e) {
  fail("Tarayıcın WebGL'i başlatamadı. Donanım hızlandırmayı açmayı ya da başka bir tarayıcı denemeyi öneririm.");
  throw e;
}
const V3 = THREE.Vector3;
THREE.ColorManagement.enabled = false; // renk kodları doğrudan doğrusal değer sayılır (salonun ışık ayarı buna göre)

/* ─────────────────────────── canvas dokuları ─────────────────────────── */
function mkCanvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; }
function mkTex(c, { repeat, nearest = false, srgb = true, aniso = 4 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  if (nearest) { t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; }
  t.anisotropy = Math.min(aniso, renderer.capabilities.getMaxAnisotropy());
  return t;
}
// Bungee yazıyı maxW'ye sığana kadar step px küçült (min'in altına inme); son boyutu döndürür
function fitFont(x, text, fs, maxW, min = 0, step = 4) {
  x.font = `${fs}px Bungee`;
  while (x.measureText(text).width > maxW && fs > min) { fs -= step; x.font = `${fs}px Bungee`; }
  return fs;
}
const grainTiles = {};
/** Dokuya hafif kumlanma ekler (hazır desenle; pikselleri tek tek okumak açılışı yavaşlatıyordu). */
function grain(ctx, w, h, amt) {
  const tile = (grainTiles[amt] ||= (() => {
    const [c, x] = mkCanvas(256, 256), img = x.createImageData(256, 256), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const n = Math.random() - 0.5; d[i] = d[i + 1] = d[i + 2] = n > 0 ? 255 : 0; d[i + 3] = Math.abs(n) * amt * 1.6; }
    x.putImageData(img, 0, 0); return c;
  })());
  ctx.save(); ctx.globalCompositeOperation = "source-atop"; ctx.fillStyle = ctx.createPattern(tile, "repeat"); ctx.fillRect(0, 0, w, h); ctx.restore();
}

const NEON = ["#ff3fa4", "#18e0ff", "#ffd23f", "#9b5cff", "#3dff7a"];

function carpetTexture() {
  const S = 512, [c, x] = mkCanvas(S, S);
  x.fillStyle = "#0b0912"; x.fillRect(0, 0, S, S);
  const shapes = [];
  for (let i = 0; i < 70; i++) shapes.push({ k: (Math.random() * 4) | 0, x: rand(0, S), y: rand(0, S), r: rand(9, 26), a: rand(0, 6.28), col: pick(NEON), fill: Math.random() < 0.4 });
  for (const s of shapes) for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
    x.save(); x.translate(s.x + dx, s.y + dy); x.rotate(s.a);
    x.strokeStyle = s.col; x.fillStyle = s.col; x.lineWidth = 4; x.lineJoin = "round"; x.lineCap = "round";
    x.beginPath();
    if (s.k === 0) { x.moveTo(0, -s.r); x.lineTo(s.r * 0.9, s.r * 0.6); x.lineTo(-s.r * 0.9, s.r * 0.6); x.closePath(); s.fill ? x.fill() : x.stroke(); }
    else if (s.k === 1) { x.moveTo(-s.r * 1.4, 0); for (let j = 1; j <= 6; j++) x.lineTo(-s.r * 1.4 + j * s.r * 0.47, j % 2 ? -s.r * 0.35 : s.r * 0.35); x.stroke(); }
    else if (s.k === 2) { x.arc(0, 0, s.r * 0.7, 0, Math.PI * 2); x.stroke(); }
    else { x.moveTo(-s.r, 0); x.bezierCurveTo(-s.r * 0.4, -s.r, s.r * 0.4, s.r, s.r, 0); x.stroke(); }
    x.restore();
  }
  for (let i = 0; i < 1400; i++) { x.fillStyle = `rgba(255,255,255,${rand(0.02, 0.08)})`; x.fillRect(rand(0, S), rand(0, S), 1.5, 1.5); }
  grain(x, S, S, 26);
  return c;
}

function wallTexture() {
  const S = 512, [c, x] = mkCanvas(S, S);
  const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, "#0a0f24"); g.addColorStop(1, "#111a3a");
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  const wy = S * 0.72; // lambri başlangıcı
  x.fillStyle = "#070a16"; x.fillRect(0, wy, S, S - wy);
  for (let px = 0; px < S; px += 64) {
    x.fillStyle = "rgba(0,0,0,.55)"; x.fillRect(px, wy, 3, S - wy);
    x.fillStyle = "rgba(120,140,220,.06)"; x.fillRect(px + 3, wy, 2, S - wy);
  }
  x.fillStyle = "#1b2550"; x.fillRect(0, wy - 8, S, 8);
  x.fillStyle = "rgba(255,255,255,.08)"; x.fillRect(0, wy - 8, S, 2);
  grain(x, S, S, 14);
  return c;
}

function glowTexture() {
  const [c, x] = mkCanvas(128, 128);
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,255,255,.45)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return c;
}

function vinylTexture(p) {
  // UV = profil koordinatı: u=(z+0.42)/0.92, v=y/1.84
  const W = 512, H = 1024, [c, x] = mkCanvas(W, H);
  const g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, shade(p.paint, 0.8)); g.addColorStop(1, shade(p.paint, 1.12));
  x.fillStyle = g; x.fillRect(0, 0, W, H / 2);
  x.fillStyle = "#170a2a"; x.fillRect(0, H / 2, W, H / 2);
  x.save(); x.beginPath(); x.rect(0, H / 2, W, H / 2); x.clip();
  const ox = W * 0.95, oy = H * 1.02;
  for (let i = 0; i < 16; i++) {
    const a = Math.PI + 0.12 + i * 0.085, col = [p.c1, p.c2, "#ff3fa4"][i % 3];
    x.strokeStyle = col; x.lineWidth = 2.5 + (i % 2) * 2; x.shadowColor = col; x.shadowBlur = 18;
    x.beginPath(); x.moveTo(ox, oy); x.lineTo(ox + Math.cos(a) * 1400, oy + Math.sin(a) * 1400); x.stroke();
  }
  x.shadowBlur = 0;
  for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(255,255,255,${rand(0.3, 0.9)})`; x.fillRect(rand(0, W), rand(H / 2, H), 2, 2); }
  x.restore();
  x.fillStyle = p.c1; x.fillRect(0, H / 2 - 10, W, 10);
  x.fillStyle = p.c2; x.fillRect(0, H / 2, W, 6);
  grain(x, W, H, 10);
  return c;
}

function marqueeTexture(p) {
  const W = 1024, H = 424, [c, x] = mkCanvas(W, H);
  const cx = W / 2, cy = H * 0.46;
  x.fillStyle = shade(p.c1, 0.18); x.fillRect(0, 0, W, H);
  for (let i = 0; i < 28; i++) { // ışın patlaması
    const a0 = (i / 28) * Math.PI * 2, a1 = ((i + 0.5) / 28) * Math.PI * 2;
    x.fillStyle = i % 2 ? hexA(p.c2, 0.22) : hexA(p.c1, 0.42);
    x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a0) * 900, cy + Math.sin(a0) * 900); x.lineTo(cx + Math.cos(a1) * 900, cy + Math.sin(a1) * 900); x.fill();
  }
  const v = x.createRadialGradient(cx, cy, 60, cx, cy, 560); v.addColorStop(0, "rgba(255,255,255,.25)"); v.addColorStop(0.5, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,.7)");
  x.fillStyle = v; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 16; i++) { // yıldızlar
    const sx = rand(30, W - 30), sy = rand(20, H - 80), r = rand(6, 16);
    x.fillStyle = i % 3 ? "#fff" : p.c2; x.beginPath();
    x.moveTo(sx, sy - r); x.quadraticCurveTo(sx, sy, sx + r, sy); x.quadraticCurveTo(sx, sy, sx, sy + r); x.quadraticCurveTo(sx, sy, sx - r, sy); x.quadraticCurveTo(sx, sy, sx, sy - r); x.fill();
  }
  const name = p.name.toUpperCase();
  const fs = fitFont(x, name, 170, 880, 40);
  x.textAlign = "center"; x.textBaseline = "middle";
  const ty = cy - 6;
  for (let i = 12; i > 0; i--) { x.fillStyle = i > 9 ? "#000" : shade(p.c1, 0.22); x.fillText(name, cx + i * 1.1, ty + i * 1.5); }
  x.lineJoin = "round"; x.strokeStyle = "#fff"; x.lineWidth = Math.max(6, fs * 0.07); x.strokeText(name, cx, ty);
  const tg = x.createLinearGradient(0, ty - fs / 2, 0, ty + fs / 2);
  tg.addColorStop(0, p.c2); tg.addColorStop(0.5, "#ffffff"); tg.addColorStop(0.52, p.c1); tg.addColorStop(1, shade(p.c1, 0.6));
  x.fillStyle = tg; x.fillText(name, cx, ty);
  x.font = '22px "Press Start 2P"';
  const sub = "1 OYUNCU · 1 JETON", sw = x.measureText(sub).width + 40;
  x.fillStyle = "rgba(0,0,0,.75)"; x.fillRect(cx - sw / 2, H - 70, sw, 40);
  x.fillStyle = "#fff"; x.fillText(sub, cx, H - 48);
  x.strokeStyle = "rgba(255,255,255,.35)"; x.lineWidth = 6; x.strokeRect(8, 8, W - 16, H - 16);
  return c;
}

// kontrol paneli: lokal (x: -0.315..0.315, y: -0.125..0.125) → piksel
const PANEL_W = 0.63;
const PANEL_TW = 1024, PANEL_TH = 406; // panel dokusunun piksel boyutu
const panelPx = (lx, ly, PL) => [(lx + PANEL_W / 2) / PANEL_W * PANEL_TW, (1 - (ly + PL / 2) / PL) * PANEL_TH];
const CTRL = { stick: [-0.17, 0.0], start: [0.245, 0.075], buttons: [[-0.02, 0.03], [0.055, 0.042], [0.13, 0.042], [-0.02, -0.04], [0.055, -0.028], [0.13, -0.028]] };
const BTN_COLORS = ["#e3242b", "#f5c400", "#1e6cff", "#e3242b", "#f5c400", "#1e6cff"];

function panelTexture(p, PL) {
  const W = PANEL_TW, H = PANEL_TH, [c, x] = mkCanvas(W, H);
  x.fillStyle = "#121219"; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(255,255,255,${rand(0.01, 0.035)})`; x.fillRect(0, rand(0, H), W, 1); }
  x.save(); x.globalAlpha = 0.18;
  for (let i = -4; i < 14; i++) { x.fillStyle = i % 2 ? p.c1 : p.c2; x.beginPath(); x.moveTo(i * 90, H); x.lineTo(i * 90 + 30, H); x.lineTo(i * 90 + 230, 0); x.lineTo(i * 90 + 200, 0); x.fill(); }
  x.restore();
  x.fillStyle = p.c1; x.fillRect(0, H - 46, W, 22);
  x.fillStyle = p.c2; x.fillRect(0, H - 24, W, 24);
  const [sx, sy] = panelPx(CTRL.stick[0], CTRL.stick[1], PL);
  x.fillStyle = "rgba(0,0,0,.6)"; x.beginPath(); x.arc(sx, sy, 70, 0, Math.PI * 2); x.fill();
  x.strokeStyle = hexA(p.c1, 0.6); x.lineWidth = 4; x.stroke();
  for (const [bx, by] of CTRL.buttons) { const [px, py] = panelPx(bx, by, PL); x.fillStyle = "rgba(0,0,0,.55)"; x.beginPath(); x.arc(px, py, 44, 0, Math.PI * 2); x.fill(); }
  x.font = "28px Bungee"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#fff";
  const [lx, ly] = panelPx(CTRL.stick[0] - 0.115, CTRL.stick[1] + 0.06, PL); x.fillText("1P", lx, ly);
  const [stx, sty] = panelPx(CTRL.start[0], CTRL.start[1] - 0.045, PL); x.font = '18px "Press Start 2P"'; x.fillText("START", stx, sty);
  return c;
}

function bezelTexture(L) {
  const W = 512, H = Math.round(512 * L / PANEL_W), [c, x] = mkCanvas(W, H);
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, "#1a1a20"); g.addColorStop(0.45, "#050506"); g.addColorStop(1, "#111116");
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = "rgba(255,255,255,.05)"; x.beginPath(); x.moveTo(0, 0); x.lineTo(W * 0.55, 0); x.lineTo(W * 0.25, H); x.lineTo(0, H); x.fill();
  const toPx = (lx, ly) => [(lx + PANEL_W / 2) / PANEL_W * W, (1 - (ly + L / 2) / L) * H];
  const [x0, y0] = toPx(-0.245, SCREEN.cy + SCREEN.h / 2 + 0.015), [x1, y1] = toPx(0.245, SCREEN.cy - SCREEN.h / 2 - 0.015);
  x.fillStyle = "#000"; x.fillRect(x0, y0, x1 - x0, y1 - y0);
  x.strokeStyle = "rgba(255,255,255,.12)"; x.lineWidth = 2; x.strokeRect(x0, y0, x1 - x0, y1 - y0);
  x.font = '700 22px "Chakra Petch"'; x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#c8c6d6";
  x.fillText("JETON AT · OYUNA BAŞLA", W / 2, (y1 + H) / 2);
  return c;
}

function coinDoorTexture() {
  const W = 340, H = 400, [c, x] = mkCanvas(W, H);
  x.fillStyle = "#8d9299"; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 700; i++) { x.fillStyle = Math.random() < 0.5 ? `rgba(255,255,255,${rand(0.03, 0.12)})` : `rgba(0,0,0,${rand(0.03, 0.1)})`; x.fillRect(rand(-40, W), rand(0, H), rand(40, 200), 1); }
  x.strokeStyle = "rgba(255,255,255,.5)"; x.lineWidth = 4; x.strokeRect(4, 4, W - 8, H - 8);
  x.strokeStyle = "rgba(0,0,0,.45)"; x.lineWidth = 3; x.strokeRect(10, 10, W - 20, H - 20);
  for (const [sx, sy] of [[22, 22], [W - 22, 22], [22, H - 22], [W - 22, H - 22]]) {
    x.fillStyle = "#555a60"; x.beginPath(); x.arc(sx, sy, 7, 0, 7); x.fill();
    x.strokeStyle = "#2a2d31"; x.lineWidth = 2; x.beginPath(); x.moveTo(sx - 5, sy); x.lineTo(sx + 5, sy); x.stroke();
  }
  for (const sx of [100, 240]) {
    x.fillStyle = "#2a2d31"; x.beginPath(); x.arc(sx, 45, 15, 0, 7); x.fill(); // ışık yuvası
    x.fillStyle = "#5c6168"; x.fillRect(sx - 30, 72, 60, 76);
    x.fillStyle = "rgba(255,255,255,.35)"; x.fillRect(sx - 30, 72, 60, 3);
    x.fillStyle = "#050505"; x.fillRect(sx - 5, 88, 10, 44);
    x.font = '10px "Press Start 2P"'; x.textAlign = "center"; x.fillStyle = "#1b1d20"; x.fillText("1 JETON", sx, 170);
  }
  x.fillStyle = "#c7cbd1"; x.beginPath(); x.arc(170, 250, 20, 0, 7); x.fill();
  x.strokeStyle = "#555"; x.lineWidth = 3; x.stroke();
  x.fillStyle = "#222"; x.beginPath(); x.arc(170, 246, 5, 0, 7); x.fill(); x.fillRect(168, 246, 4, 14);
  x.font = "38px Bungee"; x.textAlign = "center"; x.textBaseline = "middle";
  x.fillStyle = "rgba(0,0,0,.45)"; x.fillText("JETON", 172, 332); x.fillStyle = "#e8ebef"; x.fillText("JETON", 170, 330);
  return c;
}

function scanlineTexture() {
  const [c, x] = mkCanvas(4, 4);
  x.fillStyle = "rgba(0,0,0,.55)"; x.fillRect(0, 2, 4, 2);
  return c;
}
function glassTexture() {
  const S = 256, [c, x] = mkCanvas(S, S);
  const g = x.createLinearGradient(0, 0, S, S); g.addColorStop(0, "rgba(255,255,255,.75)"); g.addColorStop(0.32, "rgba(255,255,255,.08)"); g.addColorStop(0.5, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  const v = x.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S * 0.75); v.addColorStop(0, "rgba(255,255,255,0)"); v.addColorStop(1, "rgba(255,255,255,.25)");
  x.fillStyle = v; x.fillRect(0, 0, S, S);
  return c;
}

function noteTexture() {
  const W = 512, H = 360, [c, x] = mkCanvas(W, H);
  x.save(); x.translate(W / 2, H / 2); x.rotate(-0.02);
  x.fillStyle = "#f3ecc0"; x.fillRect(-220, -150, 440, 300);
  x.strokeStyle = "rgba(80,120,200,.25)"; x.lineWidth = 2;
  for (let y = -110; y < 150; y += 34) { x.beginPath(); x.moveTo(-220, y); x.lineTo(220, y); x.stroke(); }
  x.fillStyle = "rgba(0,0,0,.06)"; x.fillRect(-220, 140, 440, 10);
  x.textAlign = "center"; x.textBaseline = "middle";
  x.font = '96px "Permanent Marker"'; x.fillStyle = "#c0162e"; x.fillText("ARIZALI", 0, -40);
  x.strokeStyle = "#c0162e"; x.lineWidth = 6; x.lineCap = "round";
  x.beginPath(); x.moveTo(-170, 22); x.quadraticCurveTo(0, 8, 170, 26); x.stroke();
  x.font = '44px "Permanent Marker"'; x.fillStyle = "#1c1c22"; x.fillText("jeton yutuyor!", 0, 78);
  x.restore();
  for (const [tx, ty, a] of [[70, 40, -0.6], [W - 70, 40, 0.55]]) {
    x.save(); x.translate(tx, ty); x.rotate(a);
    x.fillStyle = "rgba(235,228,196,.82)"; x.fillRect(-60, -16, 120, 32);
    x.fillStyle = "rgba(0,0,0,.06)"; for (let i = -60; i < 60; i += 8) x.fillRect(i, -16, 1, 32);
    x.restore();
  }
  return c;
}

function neonSignTexture(text, color, w = 1024, h = 256, fontPx = 150) {
  const [c, x] = mkCanvas(w, h);
  fitFont(x, text, fontPx, w - 100);
  x.textAlign = "center"; x.textBaseline = "middle";
  for (const [blur, col, lw] of [[60, color, 10], [34, color, 8], [16, color, 6], [6, "#fff", 4]]) {
    x.shadowColor = col; x.shadowBlur = blur; x.strokeStyle = col; x.lineWidth = lw; x.strokeText(text, w / 2, h / 2);
  }
  x.shadowBlur = 8; x.shadowColor = color; x.fillStyle = "#fff6fb"; x.fillText(text, w / 2, h / 2);
  return c;
}

/* ─────────────────────────── ekran sahneleri (160x120) ─────────────────────────── */
const SW = 160, SH = 120;
function pxText(x, s, px, py, col, size = 8, align = "left") {
  s = s.replace(/İ/g, "I"); x.font = `${size}px "Press Start 2P"`; x.fillStyle = col; x.textAlign = align; x.textBaseline = "top"; x.fillText(s, px, py);
}
function spacedText(x, s, cx, py, col, size = 8, gap = 2) {
  s = s.replace(/İ/g, "I"); x.font = `${size}px "Press Start 2P"`; x.textBaseline = "top"; x.textAlign = "left"; x.fillStyle = col;
  const chars = [...s], ws = chars.map((ch) => x.measureText(ch).width);
  let total = ws.reduce((a, b) => a + b, 0) + gap * (chars.length - 1), px = cx - total / 2;
  chars.forEach((ch, i) => { x.fillText(ch, px, py); px += ws[i] + gap; });
}

const SCENES = {
  stars(p) {
    const stars = Array.from({ length: 70 }, () => ({ x: rand(0, SW), y: rand(0, SH), s: rand(8, 70) }));
    const SHIP = ["...#...", "..###..", "..#.#..", ".#####.", "##.#.##", "#..#..#"];
    let bullets = [], foes = [], parts = [], fire = 0, spawn = 0;
    return (x, t, dt) => {
      x.fillStyle = "#03030c"; x.fillRect(0, 0, SW, SH);
      for (const s of stars) { s.y += s.s * dt; if (s.y > SH) { s.y = 0; s.x = rand(0, SW); } x.fillStyle = s.s > 45 ? "#fff" : "#6a6a9a"; x.fillRect(s.x | 0, s.y | 0, 1, s.s > 45 ? 2 : 1); }
      const sx = 80 + Math.sin(t * 1.3) * 52, sy = 92;
      if ((fire -= dt) < 0) { fire = 0.3; bullets.push({ x: sx, y: sy - 2 }); }
      if ((spawn -= dt) < 0) { spawn = rand(0.5, 1.1); foes.push({ x: rand(16, 144), y: 12, ph: rand(0, 6) }); }
      x.fillStyle = p.c2; bullets = bullets.filter((b) => (b.y -= 130 * dt) > 0);
      bullets.forEach((b) => x.fillRect(b.x | 0, b.y | 0, 1, 4));
      foes = foes.filter((f) => {
        f.y += 22 * dt; f.x += Math.sin(t * 2 + f.ph) * 0.6;
        const hit = bullets.findIndex((b) => Math.abs(b.x - f.x) < 6 && Math.abs(b.y - f.y) < 6);
        if (hit >= 0) { bullets.splice(hit, 1); for (let i = 0; i < 10; i++) parts.push({ x: f.x, y: f.y, vx: rand(-40, 40), vy: rand(-40, 40), l: 0.5 }); return false; }
        x.fillStyle = p.c1; x.beginPath(); x.moveTo(f.x, f.y - 5); x.lineTo(f.x + 5, f.y); x.lineTo(f.x, f.y + 5); x.lineTo(f.x - 5, f.y); x.fill();
        x.fillStyle = "#fff"; x.fillRect((f.x - 1) | 0, (f.y - 1) | 0, 2, 2);
        return f.y < SH;
      });
      parts = parts.filter((q) => { q.x += q.vx * dt; q.y += q.vy * dt; q.l -= dt; x.fillStyle = q.l > 0.25 ? "#fff" : p.c2; x.fillRect(q.x | 0, q.y | 0, 1, 1); return q.l > 0; });
      SHIP.forEach((row, r) => [...row].forEach((ch, cc) => { if (ch === "#") { x.fillStyle = r < 2 ? "#fff" : p.c2; x.fillRect((sx - 7 + cc * 2) | 0, sy + r * 2, 2, 2); } }));
      x.fillStyle = Math.random() < 0.5 ? "#ff7a00" : "#ffd23f"; x.fillRect((sx - 1) | 0, sy + 12, 2, 2 + ((t * 20) % 3));
    };
  },
  synth(p) {
    const blds = []; let bx = 0;
    while (bx < SW) { const w = rand(8, 18) | 0, h = rand(10, 34) | 0; blds.push({ x: bx, w, h, win: Array.from({ length: 10 }, () => [rand(1, w - 2) | 0, rand(2, h - 2) | 0]) }); bx += w + 1; }
    return (x, t) => {
      const hz = 74, g = x.createLinearGradient(0, 0, 0, hz); g.addColorStop(0, "#0d0221"); g.addColorStop(0.6, "#4a0b5c"); g.addColorStop(1, "#ff4f8b");
      x.fillStyle = g; x.fillRect(0, 0, SW, hz);
      for (let i = 0; i < 20; i++) { x.fillStyle = "rgba(255,255,255,.6)"; x.fillRect((i * 37) % SW, (i * 13) % 40, 1, 1); }
      const sg = x.createLinearGradient(0, 30, 0, hz); sg.addColorStop(0, "#ffe66d"); sg.addColorStop(1, "#ff3f8e");
      x.fillStyle = sg; x.beginPath(); x.arc(80, 60, 26, Math.PI, 0); x.lineTo(106, hz); x.lineTo(54, hz); x.fill();
      for (let i = 0; i < 6; i++) { const y = 50 + i * 4 + ((t * 6) % 4); x.fillStyle = "#6a1060"; x.fillRect(50, y, 60, 1 + i * 0.4); }
      for (const b of blds) {
        x.fillStyle = "#12021f"; x.fillRect(b.x, hz - b.h, b.w, b.h);
        for (const [wx, wy] of b.win) if ((wx * 7 + wy * 3 + ((t * 0.5) | 0)) % 5) { x.fillStyle = "#ffd23f"; x.fillRect(b.x + wx, hz - b.h + wy, 1, 1); }
      }
      x.fillStyle = "#14001f"; x.fillRect(0, hz, SW, SH - hz);
      x.strokeStyle = p.c1; x.lineWidth = 1;
      for (let i = 0; i < 8; i++) { const k = ((i + (t * 1.2) % 1) / 8), y = hz + (SH - hz) * k * k; x.globalAlpha = 0.3 + k * 0.7; x.beginPath(); x.moveTo(0, y | 0); x.lineTo(SW, y | 0); x.stroke(); }
      x.globalAlpha = 0.8;
      for (let i = -10; i <= 10; i++) { x.beginPath(); x.moveTo(80 + i * 4, hz); x.lineTo(80 + i * 26, SH); x.stroke(); }
      x.globalAlpha = 1;
    };
  },
  bricks(p) {
    const cols = 10, rows = 5, bw = 14, bh = 5, ox = 5, oy = 22;
    let bricks, ball, padX = 80;
    const reset = () => { bricks = Array.from({ length: rows * cols }, () => 1); ball = { x: 80, y: 90, vx: 70, vy: -75 }; };
    reset();
    const rowCol = [p.c1, "#ff4d4d", p.c2, "#3dff7a", "#9b5cff"];
    return (x, t, dt) => {
      x.fillStyle = "#05060f"; x.fillRect(0, 0, SW, SH);
      x.fillStyle = "#2a2a44"; x.fillRect(0, 14, SW, 2); x.fillRect(0, 14, 2, SH); x.fillRect(SW - 2, 14, 2, SH);
      const n = 4; for (let s = 0; s < n; s++) {
        ball.x += ball.vx * dt / n; ball.y += ball.vy * dt / n;
        if (ball.x < 4 || ball.x > SW - 4) { ball.vx *= -1; ball.x = clamp(ball.x, 4, SW - 4); }
        if (ball.y < 18) { ball.vy = Math.abs(ball.vy); }
        if (ball.y > 104 && ball.y < 109 && Math.abs(ball.x - padX) < 14 && ball.vy > 0) { ball.vy = -Math.abs(ball.vy); ball.vx = (ball.x - padX) * 6; }
        if (ball.y > SH) reset();
        const cc = Math.floor((ball.x - ox) / (bw + 1)), rr = Math.floor((ball.y - oy) / (bh + 1));
        if (cc >= 0 && cc < cols && rr >= 0 && rr < rows && bricks[rr * cols + cc]) { bricks[rr * cols + cc] = 0; ball.vy *= -1; }
      }
      if (!bricks.some(Boolean)) reset();
      padX = lerp(padX, ball.x, 0.12);
      bricks.forEach((b, i) => { if (!b) return; const r = (i / cols) | 0, c = i % cols; x.fillStyle = rowCol[r]; x.fillRect(ox + c * (bw + 1), oy + r * (bh + 1), bw, bh); });
      x.fillStyle = "#fff"; x.fillRect((padX - 12) | 0, 106, 24, 3); x.fillRect((ball.x - 1) | 0, (ball.y - 1) | 0, 3, 3);
    };
  },
  snake(p) {
    const C = 6, GW = 26, GH = 15, OX = 2, OY = 16;
    let body, dir, food, acc = 0;
    const reset = () => { body = [[6, 7], [5, 7], [4, 7]]; dir = [1, 0]; place(); };
    const place = () => { do food = [(Math.random() * GW) | 0, (Math.random() * GH) | 0]; while (body.some((b) => b[0] === food[0] && b[1] === food[1])); };
    reset();
    return (x, t, dt) => {
      if ((acc += dt) > 0.085) {
        acc = 0;
        const h = body[0], opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter((d) => !(d[0] === -dir[0] && d[1] === -dir[1]));
        const safe = opts.filter((d) => { const nx = h[0] + d[0], ny = h[1] + d[1]; return nx >= 0 && ny >= 0 && nx < GW && ny < GH && !body.slice(0, -1).some((b) => b[0] === nx && b[1] === ny); });
        if (!safe.length) reset();
        else {
          safe.sort((a, b) => (Math.abs(h[0] + a[0] - food[0]) + Math.abs(h[1] + a[1] - food[1])) - (Math.abs(h[0] + b[0] - food[0]) + Math.abs(h[1] + b[1] - food[1])));
          dir = Math.random() < 0.08 ? pick(safe) : safe[0];
          const nh = [h[0] + dir[0], h[1] + dir[1]]; body.unshift(nh);
          if (nh[0] === food[0] && nh[1] === food[1]) { place(); if (body.length > 60) reset(); } else body.pop();
        }
      }
      x.fillStyle = "#04080c"; x.fillRect(0, 0, SW, SH);
      x.strokeStyle = "#1b2b3a"; x.strokeRect(OX - 0.5, OY - 0.5, GW * C + 1, GH * C + 1);
      if ((t * 4 | 0) % 2) { x.fillStyle = p.c2; x.fillRect(OX + food[0] * C + 1, OY + food[1] * C + 1, C - 2, C - 2); }
      body.forEach((b, i) => { x.fillStyle = i === 0 ? "#fff" : (i % 2 ? p.c1 : shade(p.c1, 0.75)); x.fillRect(OX + b[0] * C, OY + b[1] * C, C - 1, C - 1); });
    };
  },
  glitch(p) {
    const img = new ImageData(SW, SH);
    return (x, t) => {
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) { const v = Math.random() * 180; d[i] = v; d[i + 1] = v; d[i + 2] = v; d[i + 3] = 255; }
      x.putImageData(img, 0, 0);
      const roll = ((t * 40) % (SH + 30)) - 30;
      x.fillStyle = "rgba(0,0,0,.45)"; x.fillRect(0, roll, SW, 20);
      for (let i = 0; i < 4; i++) { x.fillStyle = pick([p.c1, "#18e0ff", "#3dff7a", "#fff"]); x.globalAlpha = 0.5; x.fillRect(rand(-40, SW), rand(0, SH), rand(20, 90), rand(1, 4)); }
      x.globalAlpha = 1;
      if ((t * 2 | 0) % 2) pxText(x, "SİNYAL YOK", 80, 56, "#fff", 8, "center");
    };
  },
  tarot(p) {
    const stars = Array.from({ length: 40 }, () => [rand(0, SW), rand(0, SH), rand(0, 6)]);
    const sym = [
      (x, cx, cy) => { x.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 4 : 10, a = -Math.PI / 2 + i * Math.PI / 5; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.fill(); },
      (x, cx, cy) => { x.beginPath(); x.arc(cx, cy, 10, 0, 7); x.fill(); x.fillStyle = "#1a0b2e"; x.beginPath(); x.arc(cx + 5, cy - 3, 9, 0, 7); x.fill(); },
      (x, cx, cy) => { x.beginPath(); x.arc(cx, cy, 7, 0, 7); x.fill(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; x.fillRect(cx + Math.cos(a) * 11 - 1, cy + Math.sin(a) * 11 - 1, 3, 3); } },
    ];
    return (x, t) => {
      x.fillStyle = "#0b0418"; x.fillRect(0, 0, SW, SH);
      for (const [sx, sy, ph] of stars) { x.fillStyle = Math.sin(t * 3 + ph) > 0.3 ? "#fff" : "#4a3a7a"; x.fillRect(sx | 0, sy | 0, 1, 1); }
      for (let i = 0; i < 3; i++) {
        const ph = (t * 0.35 + i * 0.22) % 1, k = Math.cos(ph * Math.PI * 2), w = Math.max(2, Math.abs(k) * 34), cx = 30 + i * 50, cy = 64;
        x.fillStyle = k > 0 ? shade(p.c1, 0.5) : "#1a0b2e"; x.fillRect(cx - w / 2, cy - 27, w, 54);
        x.strokeStyle = p.c2; x.lineWidth = 1; x.strokeRect((cx - w / 2) + 0.5, cy - 26.5, w - 1, 53);
        if (Math.abs(k) > 0.35) {
          x.save(); x.translate(cx, cy); x.scale(Math.abs(k), 1); x.translate(-cx, -cy);
          if (k > 0) { x.strokeStyle = p.c2; x.beginPath(); x.moveTo(cx, cy - 18); x.lineTo(cx + 12, cy); x.lineTo(cx, cy + 18); x.lineTo(cx - 12, cy); x.closePath(); x.stroke(); }
          else { x.fillStyle = p.c2; sym[i](x, cx, cy); }
          x.restore();
        }
      }
    };
  },
  chart(p) {
    let vals = Array.from({ length: 16 }, (_, i) => 60 - i * 1.5 + rand(-6, 6)), acc = 0, coins = [];
    return (x, t, dt) => {
      if ((acc += dt) > 0.45) { acc = 0; const last = vals[vals.length - 1]; vals.push(clamp(last + rand(-9, 5), 22, 96)); vals.shift(); }
      if (Math.random() < dt * 2) coins.push({ x: rand(20, 140), y: 10, v: 0 });
      x.fillStyle = "#03120e"; x.fillRect(0, 0, SW, SH);
      x.strokeStyle = "#0d2f26"; x.lineWidth = 1;
      for (let gy = 20; gy < 110; gy += 15) { x.beginPath(); x.moveTo(0, gy + 0.5); x.lineTo(SW, gy + 0.5); x.stroke(); }
      vals.forEach((v, i) => {
        const prev = vals[i - 1] ?? v, up = v < prev, cx = 8 + i * 9.5;
        x.fillStyle = up ? p.c1 : "#ff4d6d"; x.fillRect(cx, Math.min(v, prev), 6, Math.max(2, Math.abs(v - prev)));
        x.fillRect(cx + 2.5, Math.min(v, prev) - 3, 1, Math.abs(v - prev) + 6);
      });
      x.strokeStyle = p.c2; x.beginPath(); vals.forEach((v, i) => (i ? x.lineTo(11 + i * 9.5, v - 10) : x.moveTo(11, v - 10))); x.stroke();
      coins = coins.filter((c) => { c.v += 160 * dt; c.y += c.v * dt; x.fillStyle = p.c2; x.beginPath(); x.arc(c.x, c.y, 3, 0, 7); x.fill(); x.fillStyle = "#a87b00"; x.fillRect(c.x - 0.5, c.y - 2, 1, 4); return c.y < SH; });
    };
  },
  blocks(p) {
    const N = 8, C = 10, OX = 40, OY = 18, cols = [p.c1, p.c2, "#3dff7a", "#18e0ff", "#9b5cff"];
    let grid = Array(N * N).fill(null), acc = 0, flash = [], flashT = 0;
    const shapes = [[[0, 0], [1, 0], [2, 0]], [[0, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [0, 1], [1, 1]], [[0, 0], [0, 1], [0, 2]], [[0, 0], [1, 0], [2, 0], [3, 0]]];
    return (x, t, dt) => {
      if (flashT > 0) { flashT -= dt; if (flashT <= 0) { flash.forEach((i) => (grid[i] = null)); flash = []; } }
      else if ((acc += dt) > 0.32) {
        acc = 0; const s = pick(shapes), col = pick(cols);
        for (let tries = 0; tries < 30; tries++) {
          const ox = (Math.random() * N) | 0, oy = (Math.random() * N) | 0;
          if (s.every(([a, b]) => ox + a < N && oy + b < N && !grid[(oy + b) * N + ox + a])) { s.forEach(([a, b]) => (grid[(oy + b) * N + ox + a] = col)); break; }
          if (tries === 29) grid = Array(N * N).fill(null);
        }
        for (let r = 0; r < N; r++) if ([...Array(N)].every((_, c) => grid[r * N + c])) for (let c = 0; c < N; c++) flash.push(r * N + c);
        for (let c = 0; c < N; c++) if ([...Array(N)].every((_, r) => grid[r * N + c])) for (let r = 0; r < N; r++) flash.push(r * N + c);
        if (flash.length) flashT = 0.35;
      }
      x.fillStyle = "#0a0610"; x.fillRect(0, 0, SW, SH);
      x.fillStyle = "#1c1428"; x.fillRect(OX - 2, OY - 2, N * C + 3, N * C + 3);
      for (let i = 0; i < N * N; i++) {
        const c = i % N, r = (i / N) | 0, v = grid[i];
        x.fillStyle = flash.includes(i) && (t * 16 | 0) % 2 ? "#fff" : v || "#140e1e";
        x.fillRect(OX + c * C, OY + r * C, C - 1, C - 1);
        if (v) { x.fillStyle = "rgba(255,255,255,.35)"; x.fillRect(OX + c * C, OY + r * C, C - 1, 1); }
      }
    };
  },
  code(p) {
    const toks = [p.c1, p.c2, "#ff79c6", "#8be9fd", "#f8f8f2", "#6272a4"];
    const lines = Array.from({ length: 22 }, () => { let pos = rand(0, 3) | 0; const out = []; const n = rand(2, 5) | 0; for (let i = 0; i < n; i++) { const w = rand(4, 16) | 0; out.push([pos, w, pick(toks)]); pos += w + 2; } return out; });
    return (x, t) => {
      x.fillStyle = "#0b0c14"; x.fillRect(0, 0, SW, SH);
      x.fillStyle = "#141626"; x.fillRect(0, 14, 96, SH - 14);
      const shown = (t * 6) % 30, first = Math.max(0, Math.floor(shown) - 11);
      for (let i = first; i < Math.min(lines.length, Math.floor(shown) + 1); i++) {
        const y = 18 + (i - first) * 8;
        x.fillStyle = "#3a3f5c"; x.fillRect(2, y + 1, 5, 3);
        const prog = i === Math.floor(shown) ? (shown % 1) : 1;
        for (const [px, w, col] of lines[i]) { const vis = Math.min(w, Math.max(0, prog * 70 - px)); if (vis > 0) { x.fillStyle = col; x.fillRect(10 + px, y, vis, 4); } }
        if (i === Math.floor(shown) && (t * 3 | 0) % 2) { x.fillStyle = "#fff"; x.fillRect(10 + Math.min(80, prog * 70), y - 1, 1, 6); }
      }
      x.fillStyle = "#f2f2f6"; x.fillRect(100, 18, 56, 96);
      x.fillStyle = p.c1; x.fillRect(104, 22, 48, 10);
      x.fillStyle = "#c8c8d6"; x.fillRect(104, 36, 48, 26);
      x.fillStyle = "#9a9ab0"; for (let i = 0; i < 4; i++) x.fillRect(104, 66 + i * 6, 30 + (i * 7) % 18, 3);
      x.fillStyle = p.c2; x.fillRect(104, 98, 24, 9);
      const target = [[104, 22, 48, 10], [104, 36, 48, 26], [104, 98, 24, 9]][(t * 0.7 | 0) % 3];
      x.strokeStyle = "#18e0ff"; x.lineWidth = 1; x.setLineDash([2, 2]); x.strokeRect(target[0] - 1.5, target[1] - 1.5, target[2] + 3, target[3] + 3); x.setLineDash([]);
      x.fillStyle = "#fff"; x.beginPath(); const mx = target[0] + target[2] - 4, my = target[1] + target[3] - 2; x.moveTo(mx, my); x.lineTo(mx, my + 8); x.lineTo(mx + 2, my + 6); x.lineTo(mx + 5, my + 9); x.lineTo(mx + 5, my + 6); x.lineTo(mx + 7, my + 6); x.fill();
    };
  },
  qr(p) {
    const N = 21, M = 3, OX = 49, OY = 22;
    let mat, gen = -1;
    const finder = (r, c) => { for (const [fr, fc] of [[0, 0], [0, N - 7], [N - 7, 0]]) { const a = r - fr, b = c - fc; if (a >= 0 && a < 7 && b >= 0 && b < 7) return (a === 0 || a === 6 || b === 0 || b === 6 || (a > 1 && a < 5 && b > 1 && b < 5)) ? 1 : 0; } return -1; };
    return (x, t) => {
      const cycle = 5, g = Math.floor(t / cycle), k = (t % cycle) / cycle;
      if (g !== gen) { gen = g; mat = Array.from({ length: N * N }, (_, i) => { const f = finder((i / N) | 0, i % N); return f >= 0 ? f : Math.random() < 0.48 ? 1 : 0; }); }
      x.fillStyle = "#120a02"; x.fillRect(0, 0, SW, SH);
      x.fillStyle = "#fff6e0"; x.fillRect(OX - 4, OY - 4, N * M + 8, N * M + 8);
      const reveal = clamp(k * 1.6, 0, 1) * N;
      for (let i = 0; i < N * N; i++) { const r = (i / N) | 0, c = i % N; if (r > reveal) continue; if (mat[i]) { x.fillStyle = "#1a1206"; x.fillRect(OX + c * M, OY + r * M, M, M); } }
      if (k < 0.65) { const sy = OY + (k / 0.65) * N * M; x.fillStyle = hexA(p.c2, 0.85); x.fillRect(OX - 8, sy, N * M + 16, 2); x.fillStyle = hexA(p.c2, 0.25); x.fillRect(OX - 8, sy - 4, N * M + 16, 10); }
      else if ((t * 4 | 0) % 2) pxText(x, "MENÜ HAZIR", 80, 96, p.c1, 8, "center");
    };
  },
};

/* ─────────────────────────── sahne kurulumu ─────────────────────────── */
const stage = $("#stage");
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false; // sahne sabit: gölge haritası sadece gerektiğinde
stage.appendChild(renderer.domElement);
renderer.domElement.setAttribute("tabindex", "0");

const scene = new THREE.Scene();
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 24, 95);
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.05, 320);
const quality = new Quality(renderer, scene, camera, isTouch);
let ENV, ENV_OUT; // salonun ve sokağın ortam yansımaları

// Metal yüzeyler için küçük, sentetik bir ortam haritası
(function buildEnv() {
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), new THREE.MeshBasicMaterial({ color: 0x07070c, side: THREE.BackSide })));
  const panel = (col, pos, sz) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(sz[0], sz[1]), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })); m.position.set(...pos); m.lookAt(0, 0, 0); env.add(m); };
  panel(0xff3fa4, [0, 2, -4.9], [4, 1]); panel(0x18e0ff, [-4.9, 3, 0], [3, 0.5]); panel(0xffd9a8, [2, 4.9, 2], [3, 3]); panel(0x6f88ff, [4.9, 1, 2], [2, 2]);
  const pm = new THREE.PMREMGenerator(renderer);
  ENV = pm.fromScene(env, 0.04).texture;
  // sokağın ortamı: gece göğü, iki sıra ışıklı cephe, sokak lambaları
  const out = new THREE.Scene(), add = (col, x, y, z, w, h, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: col })); m.position.set(x, y, z); out.add(m); };
  out.add(new THREE.Mesh(new THREE.BoxGeometry(60, 60, 60), new THREE.MeshBasicMaterial({ color: 0x0a0d20, side: THREE.BackSide }))); add(0x0c0b0e, 0, -3, 0, 58, 0.5, 58);
  const SG = [0xff3fa4, 0xffb000, 0x18e0ff, 0x3dff7a, 0xffd23f, 0xff5c5c];
  for (const z of [-7, 8]) for (let k = -3; k <= 3; k++) { add(0x1c1512, k * 6, 3, z, 5.9, 12, 0.2); add(SG[(k + 3 + (z > 0 ? 2 : 0)) % 6], k * 6, 2, z * 0.97, 4.6, 0.6, 0.1); add(0xffc98a, k * 6, 0, z * 0.97, 4.2, 2.2, 0.1); for (let q = -1; q < 2; q++) add(0xb98a50, k * 6 + q * 1.8, 5, z * 0.97, 1, 1.4, 0.1); }
  for (const x of [-10, 0, 10]) for (const z of [-4, 5]) add(0xfff0d0, x, 4.5, z, 1.2, 0.2, 1.2);
  ENV_OUT = pm.fromScene(out, 0.02).texture;
  pm.dispose();
})();

const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ envMap: ENV, envMapIntensity: 0.3 }, o));
const TRIM = {
  chrome: std({ color: 0xd8dde3, metalness: 1, roughness: 0.22, envMapIntensity: 1.2 }),
  yellow: std({ color: 0xf2c230, metalness: 0.3, roughness: 0.35, envMapIntensity: 0.8 }),
  black: std({ color: 0x111114, metalness: 0.4, roughness: 0.4, envMapIntensity: 0.8 }),
};
let GLOW_TEX;
function glowSprite(color, sx, sy, opacity) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW_TEX, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
  s.scale.set(sx, sy, 1);
  return s;
}
// Yere yatırılmış ışık lekesi (gerçek ışık yerine, performans için)
function glowPool(color, w, h, opacity, fog = true) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: GLOW_TEX, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog }));
  m.rotation.x = -Math.PI / 2;
  return m;
}
// Jeton kapısı lambaları: normal, yanıp sönerken açık ve sönük renk
const LAMP_ON = 0xff2a2a, LAMP_FLASH = 0xff6a6a, LAMP_OFF = 0x400808;

/* Makine geometrisi */
const PROFILE = [[-0.42, 0], [0.24, 0], [0.24, 0.86], [0.50, 0.94], [0.50, 1.03], [0.26, 1.10], [0.12, 1.56], [0.22, 1.58], [0.22, 1.84], [-0.28, 1.84], [-0.42, 1.62]];
const BODY_W = 0.70, SIDE_T = 0.035, INNER_W = BODY_W - 2 * SIDE_T, SPACING = 1.35;
const ROOM_X = 6.9;     // salonun yarı genişliği (yan duvarlar x = ±ROOM_X)
const RIGHT_RUN = 4;    // sağ duvara dizilen makine sayısı; kalanlar arka duvara
// Makinenin önünde dururken i+1. makine izleyicinin SOLUNDA kalır (iki sırada da), o yüzden ◀/← = +1
const LEFT_STEP = 1;
// i. makinenin yeri: sağ duvarda önden arkaya, köşeden sonra arka duvarda sağdan sola
function slotFor(i) {
  if (i < RIGHT_RUN) return { x: ROOM_X - 0.47, z: 1.25 + (RIGHT_RUN - 1 - i) * SPACING, ry: -Math.PI / 2 };
  return { x: 4.85 - (i - RIGHT_RUN) * SPACING, z: 0, ry: 0 };
}
const SCREEN = { w: 0.46, h: 0.345, cy: 0.03 };

function profileGeometry(depth) {
  const s = new THREE.Shape(); PROFILE.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 1 });
  g.rotateY(-Math.PI / 2); g.translate(depth / 2, 0, 0); // profil x → dünya z, ekstrüzyon → dünya x
  return g;
}
// Profil kenarına (P[i]→P[i+1]) hizalı çerçeve: yerel x = genişlik, y = kenar yönü, z = dış normal
function edgeFrame(i) {
  const p1 = PROFILE[i], p2 = PROFILE[i + 1], dz = p2[0] - p1[0], dy = p2[1] - p1[1], L = Math.hypot(dz, dy);
  const yA = new V3(0, dy / L, dz / L), n = new V3(0, -dz / L, dy / L);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3(1, 0, 0), yA, n));
  return { L, q, n, at: (t, off = 0) => new V3(0, p1[1] + dy * t, p1[0] + dz * t).addScaledVector(n, off) };
}
function onEdge(obj, f, t, off) { obj.position.copy(f.at(t, off)); obj.quaternion.copy(f.q); return obj; }

const F = { front: edgeFrame(1), lip: edgeFrame(3), panel: edgeFrame(4), screen: edgeFrame(5), marquee: edgeFrame(7) };

const shared = {};
function buildShared() {
  GLOW_TEX = mkTex(glowTexture(), { srgb: false });
  const sg = new THREE.PlaneGeometry(SCREEN.w, SCREEN.h, 20, 15), pos = sg.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) / (SCREEN.w / 2), v = pos.getY(i) / (SCREEN.h / 2);
    pos.setZ(i, 0.022 * (1 - u * u) * (1 - v * v));
  }
  sg.computeVertexNormals();
  Object.assign(shared, {
    bodyGeo: profileGeometry(INNER_W),
    sideGeo: profileGeometry(SIDE_T),
    screenGeo: sg,
    bezelMat: std({ map: mkTex(bezelTexture(F.screen.L)), roughness: 0.18, metalness: 0.1, envMapIntensity: 1 }),
    kickMat: std({ color: 0x0a0a0c, roughness: 0.7 }),
    doorMat: std({ map: mkTex(coinDoorTexture()), metalness: 0.75, roughness: 0.38, envMapIntensity: 1 }),
    scanMat: new THREE.MeshBasicMaterial({ map: mkTex(scanlineTexture(), { repeat: [1, 60], nearest: true, srgb: false }), transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false }),
    glassMat: new THREE.MeshBasicMaterial({ map: mkTex(glassTexture(), { srgb: false }), transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    blackPlastic: std({ color: 0x0c0c0e, roughness: 0.35, envMapIntensity: 0.6 }),
    metal: std({ color: 0xcfd3d8, metalness: 1, roughness: 0.25, envMapIntensity: 1.2 }),
    stickBall: std({ color: 0xd6141c, roughness: 0.25, envMapIntensity: 0.9 }),
    chrome: std({ color: 0xd8dde3, metalness: 1, roughness: 0.2, envMapIntensity: 1.2 }), // kapı kolu, masa/tabure ayakları (TRIM.chrome'dan biraz parlak)
    coinMat: std({ color: 0xffc94a, metalness: 1, roughness: 0.28, envMapIntensity: 1.6, emissive: 0x3a2400 }),
    coinGeo: new THREE.CylinderGeometry(0.026, 0.026, 0.005, 32),
  });
}

const machines = [];
const hitBoxes = [];
const doorMeshes = [];

function buildMachine(p, i) {
  const g = new THREE.Group();
  const slot = p.corner === "backLeft" ? { x: -ROOM_X + 0.8, z: 0, ry: 0.45 } : slotFor(i);
  g.position.set(slot.x, 0, slot.z); g.rotation.y = slot.ry; g.updateMatrixWorld();
  const m = { p, i, group: g, mode: "attract", modeT: 0 };

  const body = new THREE.Mesh(shared.bodyGeo, std({ color: p.paint, roughness: 0.5, envMapIntensity: 0.5 }));
  body.castShadow = body.receiveShadow = true; g.add(body);

  const vt = mkTex(vinylTexture(p)); vt.repeat.set(1 / 0.92, 1 / 1.84); vt.offset.set(0.42 / 0.92, 0);
  const vinylMat = std({ map: vt, roughness: 0.45, envMapIntensity: 0.6 });
  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(shared.sideGeo, [vinylMat, TRIM[p.trim]]);
    side.scale.set(1, 1.006, 1.01); side.position.x = sx * (INNER_W / 2 + SIDE_T / 2);
    side.castShadow = side.receiveShadow = true; g.add(side);
  }

  const kick = new THREE.Mesh(new THREE.PlaneGeometry(INNER_W, 0.16), shared.kickMat);
  g.add(onEdge(kick, F.front, 0.095, 0.002));

  // Jeton kapısı
  const door = new THREE.Group(); onEdge(door, F.front, 0.6, 0.004); g.add(door);
  const doorMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.40), shared.doorMat);
  doorMesh.receiveShadow = true; doorMesh.userData.machine = i; door.add(doorMesh); doorMeshes.push(doorMesh);
  m.lamps = [];
  for (const lx of [-0.07, 0.07]) {
    const lampMat = new THREE.MeshBasicMaterial({ color: LAMP_ON, toneMapped: false });
    const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.011, 16), lampMat); lamp.position.set(lx, 0.155, 0.002); door.add(lamp);
    const gl = glowSprite(0xff2020, 0.09, 0.09, 0.6); gl.position.set(lx, 0.155, 0.01); door.add(gl);
    m.lamps.push({ mat: lampMat, glow: gl });
  }
  m.door = door;

  // Kontrol paneli
  const pTex = mkTex(panelTexture(p, F.panel.L));
  const pm = new THREE.Mesh(new THREE.PlaneGeometry(INNER_W, F.panel.L), std({ map: pTex, roughness: 0.4, envMapIntensity: 0.5 }));
  pm.receiveShadow = true; g.add(onEdge(pm, F.panel, 0.5, 0.002));
  const lip = new THREE.Mesh(new THREE.PlaneGeometry(INNER_W, F.lip.L), std({ color: p.c1, roughness: 0.4, emissive: p.c1, emissiveIntensity: 0.15 }));
  g.add(onEdge(lip, F.lip, 0.5, 0.002));
  const ctrl = new THREE.Group(); onEdge(ctrl, F.panel, 0.5, 0.003); g.add(ctrl);
  const cyl = (r1, r2, h, mat, x, y, z) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 24), mat); c.rotation.x = Math.PI / 2; c.position.set(x, y, z + h / 2); c.castShadow = true; ctrl.add(c); return c; };
  const [jx, jy] = CTRL.stick;
  cyl(0.034, 0.036, 0.008, shared.blackPlastic, jx, jy, 0);
  cyl(0.006, 0.006, 0.075, shared.metal, jx, jy, 0.008);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.022, 24, 16), shared.stickBall); ball.position.set(jx, jy, 0.092); ball.castShadow = true; ctrl.add(ball);
  m.stick = ball;
  CTRL.buttons.forEach(([bx, by], k) => {
    cyl(0.022, 0.022, 0.006, shared.blackPlastic, bx, by, 0);
    cyl(0.016, 0.017, 0.014, std({ color: BTN_COLORS[k], roughness: 0.3, envMapIntensity: 0.8 }), bx, by, 0.004);
  });
  cyl(0.012, 0.012, 0.004, shared.blackPlastic, CTRL.start[0], CTRL.start[1], 0);
  cyl(0.009, 0.009, 0.01, std({ color: 0xf2f2f2, roughness: 0.3 }), CTRL.start[0], CTRL.start[1], 0.002);

  // Ekran
  const bezel = new THREE.Mesh(new THREE.PlaneGeometry(INNER_W, F.screen.L), shared.bezelMat);
  g.add(onEdge(bezel, F.screen, 0.5, 0.002));
  const scrGroup = new THREE.Group(); onEdge(scrGroup, F.screen, 0.5 + SCREEN.cy / F.screen.L, 0.003); g.add(scrGroup);
  const [sc, sx] = p.arcade ? mkCanvas(ARC_W, ARC_H) : mkCanvas(SW, SH);
  // Ekran her saniye onlarca kez yüklenir: sRGB doku biçimine yükleme yavaş olduğundan ham yüklenip gölgelendiricide çözülür
  const sTex = mkTex(sc, { nearest: true, srgb: false }), sMat = new THREE.MeshBasicMaterial({ map: sTex, toneMapped: false });
  sMat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", "vec4 px = texture2D(map, vMapUv); diffuseColor.rgb *= mix(px.rgb / 12.92, pow((px.rgb + 0.055) / 1.055, vec3(2.4)), step(0.04045, px.rgb));"); };
  sMat.customProgramCacheKey = () => "arcade-screen";
  scrGroup.add(new THREE.Mesh(shared.screenGeo, sMat));
  const scan = new THREE.Mesh(shared.screenGeo, shared.scanMat); scan.position.z = 0.0012; scrGroup.add(scan);
  const glass = new THREE.Mesh(shared.screenGeo, shared.glassMat); glass.position.z = 0.0025; scrGroup.add(glass);
  Object.assign(m, { sCanvas: sc, sCtx: sx, sTex, scrGroup, draw: p.arcade ? null : SCENES[p.scene] ? SCENES[p.scene](p) : SCENES.glitch(p) }); // oyun makinesi kendi ekranını çizer

  // Tabela
  const marqMat = new THREE.MeshBasicMaterial({ map: mkTex(marqueeTexture(p)), toneMapped: false, fog: false });
  marqMat.color.setScalar(0.92);
  g.add(onEdge(new THREE.Mesh(new THREE.PlaneGeometry(INNER_W, F.marquee.L), marqMat), F.marquee, 0.5, 0.002));
  m.marqMat = marqMat;

  // Işıklar ve ışımalar
  const mg = glowSprite(new THREE.Color(p.c1), 1.4, 0.62, 0.42); mg.position.copy(F.marquee.at(0.5, 0.14)); g.add(mg);
  const sgl = glowSprite(new THREE.Color(p.scr), 0.95, 0.8, 0.3); sgl.position.copy(F.screen.at(0.55, 0.12)); g.add(sgl);
  m.mGlow = mg; m.sGlow = sgl;
  // ekran ışığının halıya vurduğu leke (gerçek ışık yerine, performans için)
  const pool = glowPool(new THREE.Color(p.scr), 1.5, 1.3, 0.32);
  pool.position.set(0, 0.004, 0.85); g.add(pool);
  m.pool = pool;

  // Görünmez tıklama kutusu
  const hb = new THREE.Mesh(new THREE.BoxGeometry(0.74, 1.88, 0.98), new THREE.MeshBasicMaterial({ visible: false }));
  hb.position.set(0, 0.94, 0.04); hb.userData.machine = i; g.add(hb); hitBoxes.push(hb);

  if (p.secret) {
    const note = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.28), new THREE.MeshStandardMaterial({ map: mkTex(noteTexture()), transparent: true, roughness: 0.9, side: THREE.DoubleSide, envMapIntensity: 0.2, emissive: 0xffffff, emissiveIntensity: 0.08 }));
    note.position.set(0.01, 0.0, 0.03); note.rotation.z = 0.07; note.castShadow = true;
    scrGroup.add(note); m.note = note;
  }

  m.fine = [ctrl, kick, scan, glass, ...door.children.slice(1)]; m.fineOn = true; // sokaktan seçilmeyen parçalar: dışarıdayken gizlenir
  scene.add(g);
  machines.push(m);
  return m;
}

function buildRoom() {
  const back0 = machines.filter((m) => m.group.rotation.y === 0).map((m) => m.group.position.x);
  const NX = back0.length ? (Math.min(...back0) + Math.max(...back0)) / 2 : 0; // arka sıranın ortası
  const floorTex = mkTex(carpetTexture(), { repeat: [ROOM_X * 2 / 1.5, 12 / 1.5], aniso: 8 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_X * 2, 12), std({ map: floorTex, color: 0x6a6a6a, roughness: 0.95, emissive: 0xffffff, emissiveMap: floorTex, emissiveIntensity: 0.1, envMapIntensity: 0.1 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 5.2); floor.receiveShadow = true; scene.add(floor);

  const wc = wallTexture();
  const wallMat = (w) => std({ map: mkTex(wc, { repeat: [w / 4, 1] }), roughness: 0.92, envMapIntensity: 0.15 });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_X * 2, 4), wallMat(ROOM_X * 2)); back.position.set(0, 2, -0.8); back.receiveShadow = true; scene.add(back);
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(12, 4), wallMat(12)); w.position.set(s * ROOM_X, 2, 5.2); w.rotation.y = -s * Math.PI / 2; w.receiveShadow = true; scene.add(w); }
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_X * 2, 12), std({ color: 0x15151f, roughness: 1 })); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 4, 5.2); scene.add(ceil);

  // Neon yazı ve tüp
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.9), new THREE.MeshBasicMaterial({ map: mkTex(neonSignTexture("PROJE SALONU", "#ff2f9a")), transparent: true, toneMapped: false, fog: false, depthWrite: false }));
  sign.position.set(NX, 2.5, -0.78); scene.add(sign);
  const sGlow = glowSprite(0xff2f9a, 4.6, 1.5, 0.35); sGlow.position.set(NX, 2.5, -0.7); scene.add(sGlow);
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 3.8, 12), new THREE.MeshBasicMaterial({ color: 0x9ff6ff, toneMapped: false, fog: false }));
  tube.rotation.z = Math.PI / 2; tube.position.set(NX, 3.05, -0.74); scene.add(tube);
  const tGlow = glowSprite(0x18e0ff, 4.8, 0.42, 0.55); tGlow.position.set(NX, 3.05, -0.68); scene.add(tGlow);
  room.neon = [sign.material, sGlow];

  // Gizli köşe neonu (sağ duvar, başta sönük)
  const sec = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshBasicMaterial({ map: mkTex(neonSignTexture("GİZLİ KÖŞE", "#38ff8a")), transparent: true, opacity: 0, toneMapped: false, fog: false, depthWrite: false }));
  const sm = machines.find((m) => m.p.secret) || machines[machines.length - 1];
  sec.scale.setScalar(0.8);
  const wallZ = sm.group.rotation.y === 0 ? -0.78 : -0.45; // makinenin arkasındaki duvar (yerel z)
  sec.position.copy(sm.group.localToWorld(new V3(0, 2.32, wallZ))); sec.rotation.y = sm.group.rotation.y; scene.add(sec);
  const secGlow = glowSprite(0x38ff8a, 2.6, 0.9, 0); secGlow.position.copy(sm.group.localToWorld(new V3(0, 2.32, wallZ + 0.1))); scene.add(secGlow);
  const secPool = glowPool(0x38ff8a, 2.6, 2.2, 0);
  secPool.position.copy(sm.group.localToWorld(new V3(0, 0.006, 1.1))); scene.add(secPool);
  room.secret = { sec, secGlow, secPool, on: false, t: 0 };

  // Işıklar
  scene.add(new THREE.AmbientLight(0x50506e, 1.5));
  scene.add(new THREE.HemisphereLight(0x7a86c0, 0x1a1020, 1.9));
  const key = new THREE.SpotLight(0xffd6a0, 7.5, 22, 0.85, 0.7, 0);
  key.position.set(-1.5, 4.6, 6.5); key.target.position.set(2.8, 0.8, 1.6);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -0.0006; key.shadow.camera.near = 1; key.shadow.camera.far = 14;
  scene.add(key, key.target);
  const fill = new THREE.SpotLight(0x8aa8ff, 2.8, 20, 0.95, 0.8, 0);
  fill.position.set(1.5, 3.6, 9); fill.target.position.set(3, 1, 1.5); scene.add(fill, fill.target);
  const pink = new THREE.PointLight(0xff3fa4, 5, 7, 1.2); pink.position.set(NX, 2.5, -0.35); scene.add(pink);
  room.pink = pink;

  // Tavan armatürleri: sıcak floresan tüpler ve altlarında yumuşak ışık
  const tubeMat = new THREE.MeshBasicMaterial({ color: 0xfff1d6, toneMapped: false });
  const housing = std({ color: 0x2a2a33, metalness: 0.6, roughness: 0.4 });
  for (let k = 0; k < 4; k++) {
    const x = -ROOM_X + (k + 0.5) * (ROOM_X * 2) / 4;
    for (const z of [1.4, 5.2]) {
      const h = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 0.22), housing); h.position.set(x, 3.97, z); scene.add(h);
      for (const dz of [-0.05, 0.05]) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.4, 8), tubeMat); t.rotation.z = Math.PI / 2; t.position.set(x, 3.92, z + dz); scene.add(t); }
      const gl = glowSprite(0xffe6c0, 2.2, 0.5, 0.25); gl.position.set(x, 3.88, z); scene.add(gl);
    }
  }

  const lightTargets = new Set([key.target, fill.target]);
  buildBadges();
  buildDecor(ROOM_X);
  buildStorefront(ROOM_X, wc);
  renderer.shadowMap.needsUpdate = true;
  // salonun içi tek grupta: sokakta uzaklaşınca toptan gizlenir (ışıklar kalır, yoksa shader'lar yeniden derlenir)
  room.inside = new THREE.Group(); scene.children.filter((o) => !o.isLight && !(o.parent !== scene)).forEach((o) => { if (!lightTargets.has(o)) room.inside.add(o); }); scene.add(room.inside);
  mergeStatic(room.inside);
}
/** Salonun kıpırdamayan parçalarını malzemeye göre tek ağda toplar: her kare yüzlerce ayrı çizim yerine birkaç düzine.
 *  Hareket eden (kapı, joystick topu, not) ve saydam parçalar olduğu gibi kalır. */
function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const keep = new Set([room2.door.g, ...machines.map((m) => m.stick)]), picked = new Set([...doorMeshes, ...frameMeshes, ...hitBoxes]);
  const fineRoots = new Set(machines.flatMap((m) => m.fine)), overlays = new Set([shared.scanMat, shared.glassMat]);
  const buckets = new Map(), done = [];
  const slice = (geo, start, count, M, col) => { // geometrinin bir bölümünü dünya konumuna taşınmış yalın kopya olarak verir
    const g = new THREE.BufferGeometry(), ix = geo.index;
    for (const n of ["position", "normal", "uv"]) {
      const A = geo.attributes[n], S = A.itemSize, out = new Float32Array(count * S);
      for (let i = 0; i < count; i++) { const v = ix ? ix.getX(start + i) : start + i; for (let k = 0; k < S; k++) out[i * S + k] = A.getComponent(v, k); }
      g.setAttribute(n, new THREE.BufferAttribute(out, S));
    }
    if (col) { const C = new Float32Array(count * 3); for (let i = 0; i < count; i++) col.toArray(C, i * 3); g.setAttribute("color", new THREE.BufferAttribute(C, 3)); }
    return g.applyMatrix4(M);
  };
  const walk = (o, fine) => {
    if (keep.has(o) || !o.visible) return;
    fine = fine || fineRoots.has(o);
    if (o.isMesh && !hitBoxes.includes(o)) {
      const mats = [].concat(o.material);
      if (mats.every((m) => m.visible && (!m.transparent || overlays.has(m)))) {
        const geo = o.geometry, total = geo.index ? geo.index.count : geo.attributes.position.count;
        const groups = Array.isArray(o.material) ? geo.groups : [{ start: 0, count: total, materialIndex: 0 }];
        for (const gr of groups) {
          const m = mats[gr.materialIndex], count = Math.min(gr.count, total - gr.start);
          const plain = m.isMeshStandardMaterial && !m.map && m.side === THREE.FrontSide && m.emissive.getHex() === 0; // düz renk: rengi köşeye yaz
          const key = (plain ? [m.roughness, m.metalness, m.envMapIntensity].join() : m.uuid) + "|" + fine;
          if (!buckets.has(key)) buckets.set(key, { m, plain, fine, parts: [], cast: false, recv: false });
          const b = buckets.get(key); b.parts.push(slice(geo, gr.start, count, o.matrixWorld, plain && m.color)); b.cast ||= o.castShadow; b.recv ||= o.receiveShadow;
        }
        done.push(o);
      }
    }
    o.children.forEach((c) => walk(c, fine));
  };
  walk(root, false);
  room.fine = [];
  for (const { m, plain, fine, parts, cast, recv } of buckets.values()) {
    let mat = m; if (plain) { mat = m.clone(); mat.envMap = m.envMap; mat.color.setRGB(1, 1, 1); mat.vertexColors = true; }
    const mesh = new THREE.Mesh(mergeGeometries(parts, false), mat); mesh.castShadow = cast; mesh.receiveShadow = recv; mesh.matrixAutoUpdate = false;
    root.add(mesh); if (fine) room.fine.push(mesh);
  }
  for (const o of done) if (picked.has(o) || o.children.length) o.layers.set(1); // çizilmez, yalnız tıklama ışını görür
    else o.removeFromParent();
  const live = new Set(); root.traverse((o) => live.add(o)); machines.forEach((m) => (m.fine = m.fine.filter((o) => live.has(o))));
}
const room = {};

/* ─────────────────────────── başarım tabloları ─────────────────────────── */
const frameMeshes = [];
function loadBadgeImage(b) {
  return new Promise((res) => {
    const img = new Image(); img.crossOrigin = "anonymous";
    img.onload = () => res(img); img.onerror = () => res(null);
    img.src = badgeImgUrl(b);
  });
}
function roundRect(x, X, Y, W, H, R) { x.beginPath(); x.moveTo(X + R, Y); x.arcTo(X + W, Y, X + W, Y + H, R); x.arcTo(X + W, Y + H, X, Y + H, R); x.arcTo(X, Y + H, X, Y, R); x.arcTo(X, Y, X + W, Y, R); x.closePath(); }
function badgeArt(x, b, img, cx, cy, R) {
  if (img) { x.save(); x.shadowColor = "rgba(0,0,0,.6)"; x.shadowBlur = 24; x.shadowOffsetY = 10; x.drawImage(img, cx - R, cy - R, R * 2, R * 2); x.restore(); }
  else { // görsel yüklenemezse yedek madalyon
    const g = x.createRadialGradient(cx - R * 0.3, cy - R * 0.3, R * 0.1, cx, cy, R); g.addColorStop(0, "#fff"); g.addColorStop(0.4, b.color); g.addColorStop(1, shade(b.color, 0.4));
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, R * 0.9, 0, 7); x.fill();
    x.fillStyle = "rgba(0,0,0,.55)"; x.font = `${Math.round(R * 0.7)}px Bungee`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(b.name[0], cx, cy + 4);
  }
  if (b.tier) {
    const tx = cx + R * 0.72, ty = cy - R * 0.72;
    x.fillStyle = "#ffb000"; roundRect(x, tx - 34, ty - 20, 68, 40, 20); x.fill();
    x.fillStyle = "#2a1600"; x.font = "24px Bungee"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(b.tier, tx, ty + 2);
  }
}
function drawPanoArt(x, W, H, imgs) {
  x.fillStyle = "#0f0c1c"; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(255,255,255,${rand(0.01, 0.04)})`; x.fillRect(rand(0, W), rand(0, H), 2, 2); }
  x.textAlign = "center"; x.textBaseline = "middle";
  x.shadowColor = "#ffb000"; x.shadowBlur = 24; x.fillStyle = "#ffd36b"; x.font = "64px Bungee"; x.fillText("BAŞARIMLAR", W / 2, 80); x.shadowBlur = 0;
  x.font = '700 20px "Chakra Petch"'; x.fillStyle = "#9a97ad"; x.fillText("GITHUB.COM/" + GITHUB_USER.toUpperCase() + " · ONUR TABLOSU", W / 2, 132);
  const n = BADGES.length, cw = (W - 80) / n;
  BADGES.forEach((b, k) => {
    const cx = 40 + cw * (k + 0.5), cy = 300;
    x.fillStyle = hexA(b.color, 0.12); x.beginPath(); x.arc(cx, cy, cw * 0.44, 0, 7); x.fill();
    badgeArt(x, b, imgs[k], cx, cy, cw * 0.36);
    x.fillStyle = "#e9e7f2"; fitFont(x, b.name, 24, cw - 12, 12, 1);
    x.fillText(b.name, cx, 450);
  });
  x.strokeStyle = "rgba(255,176,0,.6)"; x.lineWidth = 8; x.strokeRect(12, 12, W - 24, H - 24);
}
function makeFrame(w, h, art, badge) {
  const g = new THREE.Group();
  const [c, x] = mkCanvas(art.W, art.H); art.draw(x, null);
  const tex = mkTex(c);
  const canvasMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), std({ map: tex, roughness: 0.75, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.28, envMapIntensity: 0.2 }));
  canvasMesh.position.z = 0.012; canvasMesh.userData.badge = badge; g.add(canvasMesh); frameMeshes.push(canvasMesh);
  const fm = std({ color: 0xc9a14a, metalness: 0.85, roughness: 0.32, envMapIntensity: 1.1 });
  const t = 0.06, d = 0.05;
  for (const [bw, bh, px, py] of [[w + 2 * t, t, 0, h / 2 + t / 2], [w + 2 * t, t, 0, -h / 2 - t / 2], [t, h, -w / 2 - t / 2, 0], [t, h, w / 2 + t / 2, 0]]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, d), fm); bar.position.set(px, py, d / 2); bar.castShadow = true; g.add(bar);
  }
  // tablo lambası
  const brass = std({ color: 0xb08a3c, metalness: 0.9, roughness: 0.3, envMapIntensity: 1 });
  const ly = h / 2 + t + 0.04;
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 8), brass); arm.rotation.x = Math.PI / 2; arm.position.set(0, ly, 0.08); g.add(arm);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, 0.03, 0.06), brass); hood.position.set(0, ly, 0.17); hood.rotation.x = 0.5; g.add(hood);
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(w * 0.55, 0.006, 0.03), new THREE.MeshBasicMaterial({ color: 0xfff1cf, toneMapped: false })); bulb.position.set(0, ly - 0.018, 0.17); g.add(bulb);
  const gl = glowSprite(0xffe2b0, w * 1.3, 0.4, 0.4); gl.position.set(0, ly - 0.08, 0.12); g.add(gl);
  if (art.load) art.load().then((data) => { art.draw(x, data); tex.needsUpdate = true; });
  return g;
}
function buildBadges() {
  const panoArt = { W: 1200, H: 600, draw: (x, imgs) => drawPanoArt(x, 1200, 600, imgs || []), load: () => Promise.all(BADGES.map(loadBadgeImage)) };
  const pano = makeFrame(2.2, 1.1, panoArt, { name: "Başarımlar", color: "#ffb000", lang: "tr", url: `https://github.com/${GITHUB_USER}?tab=achievements` });
  pano.position.set(-4.15, 2.3, -0.79); scene.add(pano);
}

/* ─────────────────────────── dekor ─────────────────────────── */
const obstacles = []; // yürürken içinden geçilmesin: {x, z, r}
const room2 = { arches: [], door: null };
const FRONT_Z = 11.2; // ön cephe (vitrin) duvarı

function storefrontGlassTexture() { // vitrin camındaki yansıma çizgileri
  const W = 512, H = 256, [c, x] = mkCanvas(W, H);
  x.clearRect(0, 0, W, H);
  for (let i = 0; i < 5; i++) {
    const gx = rand(0, W), gw = rand(20, 80);
    const g = x.createLinearGradient(gx, 0, gx + gw, 0); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, `rgba(200,220,255,${rand(0.08, 0.2)})`); g.addColorStop(1, "rgba(255,255,255,0)");
    x.save(); x.translate(gx, 0); x.transform(1, 0, -0.5, 1, 0, 0); x.fillStyle = g; x.fillRect(-gx, 0, gw + gx, H); x.restore();
  }
  return c;
}
function buildStorefront(roomX, wallCanvas) {
  const Z = FRONT_Z, T = 0.16, WH = 4;
  const winL = -5.6, winR = 5.6, sill = 0.75, head = 3.25, doorW = 1.3, doorH = 2.6;
  const wallM = std({ map: mkTex(wallCanvas, { repeat: [3, 1] }), roughness: 0.92, envMapIntensity: 0.15 });
  const frameM = std({ color: 0x23242c, metalness: 0.7, roughness: 0.35, envMapIntensity: 0.9 });
  const box = (w, h, x, y, mat = wallM, d = T) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); b.position.set(x, y, Z + d / 2); b.receiveShadow = true; scene.add(b); return b; };
  // duvar parçaları (vitrin boşluğu ve kapı bırakılarak)
  box(roomX + winL, WH, (-roomX + winL) / 2, WH / 2);               // sol dolu duvar
  box(roomX - winR, WH, (roomX + winR) / 2, WH / 2);                // sağ dolu duvar
  box(winR - winL, WH - head, 0, (WH + head) / 2);                  // üst kiriş
  // alt parapet: kapının iki yanında
  const half = (winR - winL - doorW) / 2;
  box(half, sill, winL + half / 2, sill / 2); box(half, sill, winR - half / 2, sill / 2);
  // doğramalar
  const mullions = [winL, -3.6, -1.6, -doorW / 2, doorW / 2, 1.6, 3.6, winR];
  for (const mx of mullions) { const isDoor = Math.abs(mx) === doorW / 2; box(0.07, isDoor ? head : head - sill, mx, isDoor ? head / 2 : (head + sill) / 2, frameM, 0.1); }
  box(winR - winL, 0.07, 0, head, frameM, 0.1);
  box(half, 0.07, winL + half / 2, sill, frameM, 0.1); box(half, 0.07, winR - half / 2, sill, frameM, 0.1);
  box(doorW, 0.07, 0, doorH, frameM, 0.1);
  // camlar ve sokağa açılan kapı (menteşe solda)
  const DOOR_X = -0.6, doorG = new THREE.Group(); doorG.position.set(DOOR_X, 0, Z + 0.05); scene.add(doorG); room2.door = { g: doorG, a: 0 };
  const gTex = mkTex(storefrontGlassTexture(), { srgb: false });
  const glassMat = new THREE.MeshBasicMaterial({ map: gTex, color: 0xaecbff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const tint = new THREE.MeshBasicMaterial({ color: 0x0a1424, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide });
  for (const [w, h, x, y] of [[winR - winL, head - sill, 0, (head + sill) / 2], [doorW, head - doorH, 0, (head + doorH) / 2], [doorW - 0.1, doorH - 0.05, 0, doorH / 2]]) {
    const isDoor = w < doorW;
    for (const m of [tint, glassMat]) { const g = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); if (isDoor) { g.position.set(x - DOOR_X, y, 0); doorG.add(g); } else { g.position.set(x, y, Z + 0.05); g.rotation.y = Math.PI; scene.add(g); } }
  }
  for (const [w, h, x, y] of [[0.06, doorH - 0.04, 0.03, doorH / 2], [0.06, doorH - 0.04, 1.17, doorH / 2], [1.2, 0.08, 0.6, 0.06], [1.2, 0.06, 0.6, doorH - 0.05]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), frameM); b.position.set(x, y, 0); doorG.add(b); }
  // kapı kolu ve "İTİNİZ" etiketi
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 10), shared.chrome);
  bar.position.set(1.05, 1.1, -0.07); doorG.add(bar); const bar2 = bar.clone(); bar2.position.z = 0.07; doorG.add(bar2);
  const [lc, lx] = mkCanvas(256, 64); lx.fillStyle = "#c4102c"; lx.fillRect(0, 0, 256, 64); lx.font = "30px Bungee"; lx.fillStyle = "#fff"; lx.textAlign = "center"; lx.textBaseline = "middle"; lx.fillText("İTİNİZ", 128, 34);
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.09), new THREE.MeshBasicMaterial({ map: mkTex(lc) })); lab.position.set(0.6, 1.45, -0.012); lab.rotation.y = Math.PI; doorG.add(lab);
  // vitrinde asılı "AÇIK" neonu
  const open = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.42), new THREE.MeshBasicMaterial({ map: mkTex(neonSignTexture("AÇIK", "#ff2a4a", 768, 256, 170)), transparent: true, toneMapped: false, fog: false, depthWrite: false }));
  open.position.set(-2.6, 2.35, Z - 0.12); open.material.side = THREE.DoubleSide; // sokaktan okunur, içeriden tersi görünür
  scene.add(open);
  const og = glowSprite(0xff2a4a, 2.0, 0.9, 0.4); og.position.set(-2.6, 2.35, Z - 0.3); scene.add(og);
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.9, 4), frameM); chain.position.set(-2.6, 2.98, Z - 0.12); scene.add(chain);
  // vitrinden içeri vuran sokak ışığı
  const spill = glowPool(0x5a7cff, 11, 3.2, 0.22);
  spill.position.set(0, 0.006, Z - 1.2); scene.add(spill);

}
function posterTexture(kind) {
  const W = 512, H = 720, [c, x] = mkCanvas(W, H);
  x.textAlign = "center"; x.textBaseline = "middle";
  if (kind === 0) {
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#2b0a4a"); g.addColorStop(1, "#ff3f8e");
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 18; i++) { x.fillStyle = i % 2 ? "rgba(255,210,63,.22)" : "rgba(24,224,255,.12)"; x.beginPath(); x.moveTo(W / 2, 330); const a = i / 18 * Math.PI * 2; x.lineTo(W / 2 + Math.cos(a) * 700, 330 + Math.sin(a) * 700); x.lineTo(W / 2 + Math.cos(a + 0.17) * 700, 330 + Math.sin(a + 0.17) * 700); x.fill(); }
    x.font = "40px Bungee"; x.fillStyle = "#ffd23f"; x.fillText("BÜYÜK", W / 2, 110);
    x.font = "86px Bungee"; x.lineWidth = 10; x.strokeStyle = "#1a0630"; x.strokeText("TURNUVA", W / 2, 200); x.fillStyle = "#fff"; x.fillText("TURNUVA", W / 2, 200);
    x.fillStyle = "#18e0ff"; x.beginPath(); x.arc(W / 2, 370, 90, 0, 7); x.fill();
    x.font = "120px Bungee"; x.fillStyle = "#1a0630"; x.fillText("1", W / 2, 378);
    x.font = '700 30px "Chakra Petch"'; x.fillStyle = "#fff"; x.fillText("HER CUMARTESİ · 14:00", W / 2, 520);
    x.fillStyle = "#1a0630"; x.fillRect(60, 570, W - 120, 70); x.font = '22px "Press Start 2P"'; x.fillStyle = "#ffd23f"; x.fillText("ÖDÜL: 50 JETON", W / 2, 607);
  } else if (kind === 1) {
    x.fillStyle = "#0b1a2e"; x.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 14) for (let xx = (y / 14) % 2 * 7; xx < W; xx += 14) { x.fillStyle = "rgba(61,255,122,.08)"; x.beginPath(); x.arc(xx, y, 3 + (y / H) * 3, 0, 7); x.fill(); }
    x.font = "56px Bungee"; x.fillStyle = "#3dff7a"; x.fillText("YENİ", W / 2, 120);
    x.font = "70px Bungee"; x.fillStyle = "#fff"; x.fillText("MAKİNE", W / 2, 200); x.fillText("GELDİ!", W / 2, 280);
    x.save(); x.translate(W / 2, 450); x.rotate(-0.12); x.fillStyle = "#ffd23f"; x.fillRect(-170, -60, 340, 120);
    x.font = '700 34px "Chakra Petch"'; x.fillStyle = "#0b1a2e"; x.fillText("SIRA SENDE", 0, -14); x.font = '700 22px "Chakra Petch"'; x.fillText("ilk oyun bizden", 0, 26); x.restore();
    x.font = '16px "Press Start 2P"'; x.fillStyle = "#3dff7a"; x.fillText("INSERT COIN", W / 2, 640);
  } else {
    x.fillStyle = "#f2e6c9"; x.fillRect(0, 0, W, H);
    x.fillStyle = "#c4102c"; x.fillRect(0, 0, W, 150);
    x.font = "64px Bungee"; x.fillStyle = "#fff"; x.fillText("DİKKAT", W / 2, 80);
    x.font = '700 32px "Chakra Petch"'; x.fillStyle = "#26221a";
    ["Makinelere", "vurmak, sallamak", "ve tekmelemek", "YASAKTIR"].forEach((t, i) => x.fillText(t, W / 2, 240 + i * 56));
    x.font = '400 46px "Permanent Marker"'; x.fillStyle = "#1f3f86"; x.fillText("— İşletme", W / 2 + 40, 520);
    x.strokeStyle = "#c4102c"; x.lineWidth = 6; x.strokeRect(20, 170, W - 40, H - 190);
  }
  grain(x, W, H, 16);
  return c;
}
function buildDecor(roomX) {
  // Posterler: sol duvarda iki, sağ duvarda bir
  [[0, -roomX + 0.012, 2.1, 2.2, Math.PI / 2, 0.03], [1, -roomX + 0.012, 2.05, 4.0, Math.PI / 2, -0.02], [2, roomX - 0.012, 2.0, 7.4, -Math.PI / 2, 0.02]].forEach(([k, x, y, z, ry, rz]) => {
    const tex = mkTex(posterTexture(k));
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 1.2), std({ map: tex, roughness: 0.6, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.18 }));
    p.position.set(x, y, z); p.rotation.set(0, ry, rz); scene.add(p);
  });

  // Sol köşe: kafe masası ve etrafında tabureler
  const vinyl = std({ color: 0xc4102c, roughness: 0.35, envMapIntensity: 0.6 });
  const chrome = shared.chrome;
  const stoolGeo = { seat: new THREE.CylinderGeometry(0.17, 0.16, 0.08, 20), pole: new THREE.CylinderGeometry(0.025, 0.025, 0.58, 10), base: new THREE.CylinderGeometry(0.2, 0.22, 0.03, 20), ring: new THREE.TorusGeometry(0.13, 0.01, 6, 20) };
  const tables = [[-roomX + 1.3, 3.1], [-roomX + 1.3, 5.6]];
  const tableTop = std({ color: 0x1b1b22, roughness: 0.3, envMapIntensity: 0.8 });
  const edge = std({ color: 0xff3fa4, roughness: 0.4, emissive: 0xff3fa4, emissiveIntensity: 0.4 });
  for (const [tx, tz] of tables) {
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 28), tableTop); top.position.set(tx, 0.76, tz); top.castShadow = true; scene.add(top);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.012, 6, 32), edge); rim.rotation.x = Math.PI / 2; rim.position.set(tx, 0.76, tz); scene.add(rim);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.74, 10), chrome); leg.position.set(tx, 0.37, tz); scene.add(leg);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.03, 24), chrome); foot.position.set(tx, 0.015, tz); scene.add(foot);
    // masada bir bardak gazoz ve jeton kabı
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.032, 0.13, 14), std({ color: 0xd8f6ff, transparent: true, opacity: 0.55, roughness: 0.1 })); cup.position.set(tx + 0.12, 0.845, tz - 0.08); scene.add(cup);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.04, 16), shared.coinMat); bowl.position.set(tx - 0.13, 0.8, tz + 0.06); scene.add(bowl);
    obstacles.push({ x: tx, z: tz, r: 0.75 });
  }
  const stoolSpots = [];
  tables.forEach(([tx, tz]) => [0.3, 1.9, 3.6].forEach((a) => stoolSpots.push([tx + Math.cos(a) * 0.68, tz + Math.sin(a) * 0.68])));
  for (const [sx, sz] of stoolSpots) {
    const st = new THREE.Group();
    const seat = new THREE.Mesh(stoolGeo.seat, vinyl); seat.position.y = 0.64; seat.castShadow = true; st.add(seat);
    const pole = new THREE.Mesh(stoolGeo.pole, chrome); pole.position.y = 0.31; st.add(pole);
    const base = new THREE.Mesh(stoolGeo.base, chrome); base.position.y = 0.015; base.receiveShadow = true; st.add(base);
    const ring = new THREE.Mesh(stoolGeo.ring, chrome); ring.rotation.x = Math.PI / 2; ring.position.y = 0.3; st.add(ring);
    st.position.set(sx, 0, sz); scene.add(st);
  }
  // Çöp kutusu: sıranın sağ ucunda
  const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.62, 20, 1, true), std({ color: 0x1c1c24, metalness: 0.5, roughness: 0.5, side: THREE.DoubleSide }));
  bin.position.set(roomX - 0.55, 0.31, 0.15); bin.castShadow = true; scene.add(bin);
  const lid = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.015, 6, 24), chrome); lid.rotation.x = Math.PI / 2; lid.position.set(roomX - 0.55, 0.62, 0.15); scene.add(lid);
  obstacles.push({ x: roomX - 0.55, z: 0.15, r: 0.35 });

  // Müzik kutusu: sağ arka köşe
  const jb = new THREE.Group();
  const wood = std({ color: 0x5a2a12, roughness: 0.45, envMapIntensity: 0.6 });
  const W = 0.86, D = 0.55, BH = 1.05;
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, BH, D), wood); body.position.y = BH / 2; body.castShadow = true; jb.add(body);
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(W / 2, W / 2, D, 32, 1, false, -Math.PI / 2, Math.PI), wood);
  dome.rotation.x = Math.PI / 2; dome.position.y = BH; dome.castShadow = true; jb.add(dome);
  // ön yüz: plak penceresi, şarkı listesi, hoparlör ızgarası
  const [fc, fx] = mkCanvas(512, 860);
  fx.fillStyle = "#1a0d06"; fx.fillRect(0, 0, 512, 860);
  const wg = fx.createRadialGradient(256, 250, 20, 256, 250, 220); wg.addColorStop(0, "#ffe6a8"); wg.addColorStop(1, "#7a3a10");
  fx.fillStyle = wg; fx.beginPath(); fx.arc(256, 256, 200, Math.PI, 0); fx.lineTo(456, 400); fx.lineTo(56, 400); fx.fill();
  for (let i = 0; i < 5; i++) { fx.fillStyle = "#111"; fx.beginPath(); fx.ellipse(256, 320 - i * 6, 150, 26, 0, 0, 7); fx.fill(); fx.fillStyle = "#c4102c"; fx.beginPath(); fx.ellipse(256, 320 - i * 6, 30, 6, 0, 0, 7); fx.fill(); }
  fx.fillStyle = "#f2e6c9"; fx.fillRect(66, 430, 380, 150);
  fx.font = '700 18px "Chakra Petch"'; fx.fillStyle = "#26221a"; fx.textAlign = "left";
  ["A1  Gece Vardiyası", "A2  Son Jeton", "B1  Yüksek Skor", "B2  Devam? 9..8..7"].forEach((t, i) => fx.fillText(t, 84, 466 + i * 32));
  for (let yy = 610; yy < 840; yy += 14) for (let xx = 70; xx < 450; xx += 14) { fx.fillStyle = "#3a1a0a"; fx.beginPath(); fx.arc(xx, yy, 4, 0, 7); fx.fill(); }
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.86, (BH + W / 2) * 0.92), std({ map: mkTex(fc), roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 0.35 }));
  face.material.emissiveMap = face.material.map;
  face.position.set(0, (BH + W / 2) * 0.48, D / 2 + 0.003); jb.add(face);
  // ışıklı kemerler
  const archCols = [0xff3fa4, 0xffd23f, 0x18e0ff];
  archCols.forEach((col, k) => {
    const r = W / 2 - 0.03 - k * 0.045;
    const mat = new THREE.MeshBasicMaterial({ color: col, toneMapped: false });
    const arch = new THREE.Mesh(new THREE.TorusGeometry(r, 0.014, 8, 40, Math.PI), mat);
    arch.position.set(0, BH, D / 2 + 0.02); jb.add(arch);
    for (const sx of [-1, 1]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, BH - 0.1, 8), mat); leg.position.set(sx * r, BH / 2 + 0.05, D / 2 + 0.02); jb.add(leg); }
    room2.arches.push({ mat, base: new THREE.Color(col) });
  });
  const jg = glowSprite(0xff8ad0, 1.8, 2.0, 0.35); jg.position.set(0, 1.0, D / 2 + 0.25); jb.add(jg); room2.jbGlow = jg;
  const jpool = glowPool(0xff6ab0, 2.2, 1.8, 0.28);
  jpool.position.set(0, 0.005, D / 2 + 0.6); jb.add(jpool);
  const jhit = new THREE.Mesh(new THREE.BoxGeometry(W + 0.1, BH + W / 2 + 0.1, D + 0.1), new THREE.MeshBasicMaterial({ visible: false }));
  jhit.position.y = (BH + W / 2) / 2; jhit.userData.badge = { name: "Müzik kutusu · çal / durdur", color: "#ff7ad9", lang: "tr", jukebox: true }; jb.add(jhit); frameMeshes.push(jhit);
  jb.position.set(-roomX + 0.6, 0, FRONT_Z - 0.8); jb.rotation.y = Math.PI / 2 + 0.5; scene.add(jb); // girişte sol köşe
  obstacles.push({ x: -roomX + 0.6, z: FRONT_Z - 0.8, r: 0.75 });
}

// Müzik kutusu: WebAudio ile sentezlenen kısa, özgün bir chiptune döngüsü
const Jukebox = {
  playing: false, timer: null,
  toggle() { this.playing ? this.stop() : this.play(); },
  play() {
    Sound.init(); if (!Sound.ctx) return;
    this.playing = true;
    const bass = [110, 110, 146.8, 146.8, 123.5, 123.5, 98, 98];
    const lead = [440, 523.3, 659.3, 587.3, 523.3, 440, 392, 440, 587.3, 659.3, 784, 659.3, 587.3, 523.3, 493.9, 523.3];
    let step = 0;
    const tick = () => {
      if (!this.playing) return;
      const b = bass[(step >> 1) % bass.length];
      if (step % 2 === 0) Sound.tone(b, 0, 0.22, "triangle", 0.07);
      Sound.tone(lead[step % lead.length], 0, 0.12, "square", 0.028);
      if (step % 4 === 2) Sound.noise(0, 0.05, 0.04, 7000, 1, "highpass");
      step++;
      this.timer = setTimeout(tick, 150);
    };
    tick();
  },
  stop() { this.playing = false; clearTimeout(this.timer); },
};

/* ─────────────────────────── oyun köşesi: oynanabilir makine ─────────────────────────── */
// Makinenin ekranında gerçekten oynanan sekiz özgün oyun (liste: ARC_GAMES).
// Tüm görseller ve sesler burada üretilir; dış dosya yok.
const ARC_W = 256, ARC_H = 192;
const pad = { left: false, right: false, up: false, down: false, a: false, b: false, start: false };
const padHit = new Set(); // bu karede yeni basılan tuşlar
function padPress(k) { if (!pad[k]) padHit.add(k); pad[k] = true; }
function padRelease(k) { pad[k] = false; }
const hit = (k) => padHit.has(k);
const KEYMAP = {
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
  Space: "a", KeyZ: "a", KeyK: "a", KeyX: "b", KeyJ: "b", ShiftLeft: "b", ShiftRight: "b", Enter: "start", NumpadEnter: "start",
};
const hiGet = (k) => +(store("js-hi-" + k) || 0);
const hiSet = (k, v) => { if (v > hiGet(k)) store("js-hi-" + k, String(v)); };
const pad6 = (n) => String(Math.max(0, n | 0)).padStart(6, "0");

// ── Oyunlar arası ortak çizim ve efekt yardımcıları ──
// Karartılmış yatay bant ve ortalanmış satırlar: rows = [[metin, y, renk, boyut], ...] (boş satır atlanır)
function arcBanner(x, by, bh, rows, a = 0.78) {
  x.fillStyle = `rgba(0,0,0,${a})`; x.fillRect(0, by, ARC_W, bh);
  for (const r of rows) if (r) pxText(x, r[0], ARC_W / 2, r[1], r[2] || "#fff", r[3] || 8, "center");
}
// "Oyun bitti" bandı + yanıp sönen tekrar ipucu (hy: ipucunun y'si)
function arcGameOver(x, t, by, bh, rows, hy, a) {
  arcBanner(x, by, bh, rows, a);
  if (((t * 2) | 0) % 2) pxText(x, "A: TEKRAR  ESC: MENÜ", ARC_W / 2, hy, "#ffd23f", 8, "center");
}
// Ekran sarsıntısı: rastgele ±2 px titreme ya da zamana bağlı ±1 px salınım
const shakeJitter = (x) => x.translate(((Math.random() * 5) | 0) - 2, ((Math.random() * 5) | 0) - 2);
const shakeWobble = (x, t) => x.translate(((t * 60) | 0) % 3 - 1, ((t * 47) | 0) % 3 - 1);
// Parçacık + uçan yazı efektleri. max/maxPops dolunca en eskisi düşer.
// grav: yerçekimi (px/sn²) · drag: güncelleme başına hız çarpanı · rise: yazının yükselme hızı (px/sn)
// big: kalan ömrü bundan uzun parçacık 2 px, kısa olan 1 px çizilir (0 = hep 2 px)
function ArcFx({ max = 120, maxPops = 8, grav = 0, drag = 1, rise = 12, big = 0 } = {}) {
  let parts = [], pops = [];
  return {
    spark(x, y, vx, vy, l, c) { if (parts.length >= max) parts.shift(); parts.push({ x, y, vx, vy, l, c }); },
    pop(x, y, s, c, l = 1) { if (pops.length >= maxPops) pops.shift(); pops.push({ x, y, s, c, l }); },
    // dy: parçacıklara eklenen ek dikey kayma (ör. akan yolun hızı)
    update(dt, dy = 0) {
      for (const p of parts) { p.x += p.vx * dt; p.y += (p.vy + dy) * dt; p.vy += grav * dt; p.vx *= drag; p.vy *= drag; p.l -= dt; }
      for (const p of pops) { p.y -= rise * dt; p.l -= dt; }
      if (parts.length && parts.some((p) => p.l <= 0)) parts = parts.filter((p) => p.l > 0);
      if (pops.length && pops.some((p) => p.l <= 0)) pops = pops.filter((p) => p.l > 0);
    },
    draw(x) {
      for (const p of parts) { const s = p.l > big ? 2 : 1; x.fillStyle = p.c; x.fillRect(p.x | 0, p.y | 0, s, s); }
      for (const p of pops) pxText(x, p.s, p.x | 0, p.y | 0, p.c, 6, "center");
    },
    clear() { parts = []; pops = []; },
  };
}

// Piksel sprite: her satır bir string, her harf paletteki bir renk ("." saydam)
function drawSprite(x, rows, pal, px, py, flip = false, sy = 1) {
  const w = rows[0].length;
  for (let r = 0; r < rows.length; r++) for (let c = 0; c < w; c++) {
    const ch = rows[r][flip ? w - 1 - c : c];
    if (ch !== ".") { x.fillStyle = pal[ch]; x.fillRect((px + c) | 0, (py + r * sy) | 0, 1, Math.ceil(sy)); }
  }
}
// Kahraman: kapüşonlu, kısa siyah saçlı geliştirici (Erkan'ın piksel hali)
const HERO_PAL = { K: "#1a1410", S: "#f0c08a", E: "#111111", H: "#7a3cff", L: "#ffd23f", N: "#20305a", W: "#f2f2f2" };
const HERO_PAL_DEBUG = Object.assign({}, HERO_PAL, { H: "#22b35a", L: "#ffffff" }); // debugger gücü: yeşil kapüşon
const HERO_TOP = [
  "....KKKKK...", "...KKKKKKK..", "...KKSSSSK..", "...KSSESES..", "...KSSSSSS..", "....SSSSS...",
  "...HHHHHHH..", "..HHHHLHHHH.", "..HHHHHHHHH.", "..SHHHHHHHS.", "...HHHHHHH..", "...NNNNNNN..",
];
const HERO = {
  stand: HERO_TOP.concat(["...NNN.NNN..", "...NN...NN..", "..WWW...WWW.", "............"]),
  walk1: HERO_TOP.concat(["...NNN.NN...", "..NN....NN..", ".WWW.....WW.", "............"]),
  walk2: HERO_TOP.concat(["....NNNNN...", "....NN.NN...", "...WWW.WWW..", "............"]),
  jump: HERO_TOP.slice(0, 9).concat(["S.HHHHHHH.S.", "...HHHHHHH..", "...NNNNNNN..", "..NNN..NNN..", "..NN....NN..", ".WW......WW.", "............"]),
};
const BUG_PAL = { A: "#222222", G: "#ff4d6d", D: "#a01830", E: "#ffffff", L: "#222222" };
const BUG_TOP = ["...A......A...", "....A....A....", "...GGGGGGGG...", "..GGEGGGGEGG..", ".GGGGGGGGGGGG.", ".GGDGGDGGDGGG.", ".GGGGGGGGGGGG.", "..GGGGGGGGGG.."];
const BUG = [BUG_TOP.concat([".L.L..L..L.L..", "L.L..L..L..L.."]), BUG_TOP.concat(["..L.L..L.L.L..", ".L..L..L..L.L."])];

/* ── Blok Yağmuru ── */
function BlockGame(hiKey) {
  const W = 10, H = 20, C = 8, OX = 88, OY = 16;
  const SHAPES = { I: [[0, 1], [1, 1], [2, 1], [3, 1]], O: [[0, 0], [1, 0], [0, 1], [1, 1]], T: [[1, 0], [0, 1], [1, 1], [2, 1]], S: [[1, 0], [2, 0], [0, 1], [1, 1]], Z: [[0, 0], [1, 0], [1, 1], [2, 1]], J: [[0, 0], [0, 1], [1, 1], [2, 1]], L: [[2, 0], [0, 1], [1, 1], [2, 1]] };
  const COL = { I: "#18e0ff", O: "#ffd23f", T: "#b26bff", S: "#3dff7a", Z: "#ff4d6d", J: "#3f7bff", L: "#ff8a3d" };
  const BOX = { I: 4, O: 2, T: 3, S: 3, Z: 3, J: 3, L: 3 };
  const g = { over: false, hint: "← → kaydır · ↑ / Boşluk döndür · ↓ hızlandır · X bırak · Esc menü" };
  const LINES_PER_LEVEL = 10, GARBAGE_FROM = 8, GARBAGE_COL = "#5a5a78";
  let grid, cur, next, bag, score, lines, level, fallT, lockT, dasT, clearRows, clearT, annT, garbT, riseFl;
  // Düşme aralığı: seviye 1 0.80 sn, 5 ~0.42, 10 ~0.18, tavan 0.10 (her seviye %15 hızlanır)
  const fallInterval = () => Math.max(0.1, 0.8 * Math.pow(0.85, level - 1));
  // Çöp satır aralığı (sn): seviye 8'de 14, her seviye 1.5 kısalır, en az 5
  const garbageGap = () => Math.max(5, 14 - (level - GARBAGE_FROM) * 1.5);
  const take = () => { if (!bag.length) bag = Object.keys(SHAPES).sort(() => Math.random() - 0.5); return bag.pop(); };
  const piece = (k) => ({ k, cells: SHAPES[k].map((c) => c.slice()), x: k === "O" ? 4 : 3, y: k === "I" ? -1 : 0 });
  const fits = (cells, px, py) => cells.every(([cx, cy]) => { const x = px + cx, y = py + cy; return x >= 0 && x < W && y < H && (y < 0 || !grid[y * W + x]); });
  const rot = (p) => (p.k === "O" ? p.cells : p.cells.map(([x, y]) => [BOX[p.k] - 1 - y, x]));
  function reset() { grid = Array(W * H).fill(null); bag = []; cur = piece(take()); next = take(); score = 0; lines = 0; level = 1; fallT = 0; lockT = 0; dasT = 0; clearRows = []; clearT = 0; annT = 0; garbT = 0; riseFl = 0; g.over = false; }
  function end() { g.over = true; hiSet(hiKey, score); Sound.fall(); }
  function spawn() { cur = piece(next); next = take(); if (!fits(cur.cells, cur.x, cur.y)) end(); }
  function lock() {
    for (const [cx, cy] of cur.cells) { const y = cur.y + cy; if (y < 0) { end(); return; } grid[y * W + cur.x + cx] = COL[cur.k]; }
    clearRows = [];
    for (let r = 0; r < H; r++) if (grid.slice(r * W, r * W + W).every(Boolean)) clearRows.push(r);
    if (clearRows.length) { clearT = 0.25; [523, 659, 784, 1047].slice(0, clearRows.length + 1).forEach((f, i) => Sound.tone(f, i * 0.05, 0.1, "square", 0.04)); }
    else { Sound.tone(110, 0, 0.06, "triangle", 0.06); spawn(); }
  }
  function finishClear() {
    const n = clearRows.length;
    for (const r of clearRows) { grid.splice(r * W, W); grid.unshift(...Array(W).fill(null)); }
    score += [0, 100, 300, 500, 800][n] * level; lines += n;
    const nl = 1 + Math.floor(lines / LINES_PER_LEVEL);
    if (nl > level) levelUp(nl);
    clearRows = []; spawn();
  }
  function levelUp(nl) {
    level = nl; annT = 1.6;
    if (level >= GARBAGE_FROM && garbT <= 0) garbT = garbageGap();
    [523, 659, 784, 1047, 1319].forEach((f, i) => Sound.tone(f, 0.12 + i * 0.07, i === 4 ? 0.25 : 0.1, "square", 0.045));
  }
  // Alttan tek boşluklu gri "çöp satır" yükselir
  function addGarbage() {
    if (grid.slice(0, W).some(Boolean)) { end(); return; } // en üst satır doluysa taşar
    grid.splice(0, W);
    const hole = (Math.random() * W) | 0;
    for (let c = 0; c < W; c++) grid.push(c === hole ? null : GARBAGE_COL);
    if (!fits(cur.cells, cur.x, cur.y)) { if (fits(cur.cells, cur.x, cur.y - 1)) cur.y--; else { end(); return; } }
    riseFl = 0.3;
    Sound.tone(140, 0, 0.18, "sawtooth", 0.05, 70); Sound.noise(0, 0.15, 0.04, 500, 0.8, "lowpass");
  }
  function tryMove(d) { if (fits(cur.cells, cur.x + d, cur.y)) { cur.x += d; lockT = 0; Sound.tone(300, 0, 0.02, "square", 0.012); } }
  reset();
  g._test = { // test kancası: oyunda kullanılmaz
    level(n) { lines = (n - 1) * LINES_PER_LEVEL; levelUp(n); },
    garbage() { addGarbage(); },
    state: () => ({ level, lines, score, interval: fallInterval(), garbT, annT }),
  };
  g.update = (dt) => {
    if (annT > 0) annT -= dt;
    if (riseFl > 0) riseFl -= dt;
    if (g.over) { if (hit("a") || hit("start")) reset(); return; }
    if (clearT > 0) { clearT -= dt; if (clearT <= 0) finishClear(); return; }
    if (level >= GARBAGE_FROM) { garbT -= dt; if (garbT <= 0) { garbT = garbageGap(); addGarbage(); if (g.over) return; } }
    const dir = (pad.left ? -1 : 0) + (pad.right ? 1 : 0);
    if (hit("left") || hit("right")) { tryMove(hit("left") ? -1 : 1); dasT = 0.17; }
    else if (dir) { dasT -= dt; if (dasT <= 0) { tryMove(dir); dasT = 0.05; } }
    if (hit("up") || hit("a")) {
      const rc = rot(cur);
      for (const k of [0, -1, 1, -2, 2]) if (fits(rc, cur.x + k, cur.y)) { cur.cells = rc; cur.x += k; lockT = 0; Sound.tone(660, 0, 0.03, "square", 0.02); break; }
    }
    if (hit("b")) { let d = 0; while (fits(cur.cells, cur.x, cur.y + 1)) { cur.y++; d++; } score += d * 2; lock(); return; }
    fallT += dt;
    const interval = pad.down ? Math.min(0.035, fallInterval()) : fallInterval();
    if (fallT >= interval) { fallT = 0; if (fits(cur.cells, cur.x, cur.y + 1)) { cur.y++; lockT = 0; if (pad.down) score += 1; } }
    if (!fits(cur.cells, cur.x, cur.y + 1)) { lockT += dt; if (lockT > 0.45) { lockT = 0; lock(); } }
  };
  const cell = (x, px, py, col) => {
    x.fillStyle = col; x.fillRect(px, py, C - 1, C - 1);
    x.fillStyle = "rgba(255,255,255,.4)"; x.fillRect(px, py, C - 1, 1);
    x.fillStyle = "rgba(0,0,0,.35)"; x.fillRect(px, py + C - 2, C - 1, 1);
  };
  g.draw = (x, t) => {
    x.fillStyle = "#070712"; x.fillRect(0, 0, ARC_W, ARC_H);
    x.fillStyle = "#0e0e24"; for (let i = 0; i < ARC_W; i += 16) x.fillRect(i, 0, 1, ARC_H);
    pxText(x, "BLOK YAĞMURU", 128, 4, "#ffd23f", 8, "center");
    x.fillStyle = "#2a2a55"; x.fillRect(OX - 2, OY - 2, W * C + 3, H * C + 3);
    x.fillStyle = "#04040a"; x.fillRect(OX, OY, W * C - 1, H * C - 1);
    const flash = clearT > 0 && ((t * 20) | 0) % 2;
    for (let i = 0; i < W * H; i++) {
      const r = (i / W) | 0, c = i % W;
      if (grid[i]) cell(x, OX + c * C, OY + r * C, flash && clearRows.includes(r) ? "#ffffff" : grid[i]);
    }
    if (!g.over && clearT <= 0) {
      let gy = cur.y; while (fits(cur.cells, cur.x, gy + 1)) gy++;
      x.strokeStyle = hexA(COL[cur.k], 0.45); x.lineWidth = 1;
      for (const [cx, cy] of cur.cells) if (gy + cy >= 0) x.strokeRect(OX + (cur.x + cx) * C + 0.5, OY + (gy + cy) * C + 0.5, C - 2, C - 2);
      for (const [cx, cy] of cur.cells) if (cur.y + cy >= 0) cell(x, OX + (cur.x + cx) * C, OY + (cur.y + cy) * C, COL[cur.k]);
    }
    [["SKOR", pad6(score)], ["SATIR", String(lines)], ["SEVİYE", String(level)], ["REKOR", pad6(Math.max(hiGet(hiKey), score))]].forEach(([k, v], i) => {
      pxText(x, k, 8, 22 + i * 36, "#8a8aa8", 8); pxText(x, v, 8, 34 + i * 36, "#ffffff", 8);
    });
    pxText(x, "SIRADAKİ", 176, 22, "#8a8aa8", 8);
    x.fillStyle = "#04040a"; x.fillRect(182, 36, 48, 32);
    for (const [cx, cy] of SHAPES[next]) cell(x, 190 + cx * C, 44 + cy * C, COL[next]);
    if (level >= GARBAGE_FROM && !g.over && garbT < 2 && ((t * 8) | 0) % 2) { // çöp satır uyarısı
      x.fillStyle = "#ff4d6d"; x.fillRect(OX - 2, OY + H * C + 1, W * C + 3, 2);
    }
    if (riseFl > 0) { x.fillStyle = hexA("#ff4d6d", riseFl); x.fillRect(OX, OY + (H - 1) * C, W * C - 1, C - 1); }
    if (level >= GARBAGE_FROM) { pxText(x, "ÇÖP SATIR", 176, 120, "#ff4d6d", 6); pxText(x, Math.max(0, Math.ceil(garbT)) + " SN", 176, 130, "#8a8aa8", 6); }
    if (annT > 0 && !g.over) {
      const k = Math.min(1, (1.6 - annT) / 0.2), a = Math.min(1, annT / 0.3);
      x.globalAlpha = a;
      x.fillStyle = "rgba(0,0,0,.8)"; x.fillRect(OX - 2, 72, W * C + 3, (36 * k) | 0);
      if (k >= 1) {
        pxText(x, "SEVİYE " + level, OX + (W * C) / 2, 78, ((t * 10) | 0) % 2 ? "#ffd23f" : "#ffffff", 8, "center");
        pxText(x, level >= GARBAGE_FROM ? "ÇÖP YÜKSELİYOR!" : "HIZ ARTIYOR!", OX + (W * C) / 2, 94, level >= GARBAGE_FROM ? "#ff4d6d" : "#18e0ff", 6, "center");
      }
      x.globalAlpha = 1;
    }
    pxText(x, "X: BIRAK", 176, 150, "#55557a", 8); pxText(x, "^: DÖNDÜR", 176, 164, "#55557a", 8);
    if (g.over) arcGameOver(x, t, 64, 64, [["OYUN BİTTİ", 74, "#ff4d6d", 16], ["SKOR " + pad6(score), 98]], 112);
  };
  return g;
}

/* ── Bug Avcısı (platform) ── */
// İki dünya, sekiz bölüm: 1-1..1-4 (Şehir, Yer Altı, Bulutlar, Veri Merkezi), 2-1..2-4 (Gece Şehri, Lav Tüneli,
// Fırtına Bulutları, Ana Sunucu). 1-1'de gizli bonus odası.
// Tile kodları: 1 zemin · 2 tuğla · 3 jeton bloğu · 4 boş blok · 5/6 sunucu rafı (gövde/üst)
//               7 güç bloğu (kahve/debugger) · 9 disket bloğu (+1 can) · 10 bulut · 11 eriyik (öldürür)
// Düşmanlar: yürüyen böcek (varsayılan) · "hop" zıplayan pire · "fly" uçan güve · "spit" NULL tüküren böcek
// Hareketli platformlar: L.mover(sütun, satır, uzunluk, "x"|"y", mesafe, periyot, faz)
const BUG_THEMES = {
  sehir: { sky: ["#090c26", "#2a1850"], stars: true, skyline: "#151a3c", ground: ["#2b1d4a", "#3a2864", "#ff3fa4"], brick: ["#b5532c", "#6b2a12"], bug: BUG_PAL },
  yeralti: { sky: ["#000000", "#04050c"], stars: false, ground: ["#0f2a4a", "#173a63", "#18e0ff"], brick: ["#2a5a9a", "#0f2a4a"], bug: Object.assign({}, BUG_PAL, { G: "#5aa0ff", D: "#1d4a8a" }) },
  bulut: { sky: ["#1a1050", "#7a3a9a"], stars: true, clouds: true, ground: ["#3a2864", "#4a3878", "#ffd23f"], brick: ["#c06bff", "#5a2a8a"], bug: BUG_PAL },
  merkez: { sky: ["#0a0a0e", "#2a0e0a"], stars: false, ground: ["#2a2a32", "#3a3a44", "#ff6a3d"], brick: ["#4a4a55", "#22222a"], bug: Object.assign({}, BUG_PAL, { G: "#ffb000", D: "#8a5a00" }) },
  gece: { sky: ["#02030c", "#120a26"], stars: true, skyline: "#0c0f26", windows: "#ffd23f", ground: ["#16122a", "#221c40", "#3dff7a"], brick: ["#6a2a6a", "#2e0e30"], bug: Object.assign({}, BUG_PAL, { G: "#ff3fa4", D: "#8a1050" }) },
  lav: { sky: ["#120200", "#3a0c02"], stars: false, embers: true, ground: ["#3a1a10", "#4e2616", "#ff8a1a"], brick: ["#7a3014", "#3a1206"], bug: Object.assign({}, BUG_PAL, { G: "#ff9a3d", D: "#8a3a00" }) },
  firtina: { sky: ["#05040f", "#2a1a4a"], stars: false, clouds: true, storm: true, ground: ["#2a2050", "#3a2e66", "#9ad0ff"], brick: ["#7a5aff", "#3a2a8a"], bug: BUG_PAL },
  kale: { sky: ["#05000a", "#22000e"], stars: false, pillars: "#160a16", lift: true, ground: ["#1e1e26", "#2c2c38", "#ff2a4a"], brick: ["#3e3a4e", "#1a1822"], bug: Object.assign({}, BUG_PAL, { G: "#d04dff", D: "#5a1a8a" }) },
};
const BUG_ROWS = 12; // bölüm yüksekliği (satır)
function bugLevel(w, theme, label) {
  const L = { w, theme, label, map: Array.from({ length: BUG_ROWS }, () => new Uint8Array(w)), coins: new Set(), foes: [], warps: [], movers: [], flag: w - 10, mid: Math.floor(w / 2), midRow: 10, time: 200, spd: 32 };
  L.set = (c, r, v) => { if (c >= 0 && c < w && r >= 0 && r < BUG_ROWS) L.map[r][c] = v; };
  L.row = (c0, c1, r, v) => { for (let c = c0; c <= c1; c++) L.set(c, r, v); };
  L.ground = (gaps = [], from = 0, to = w, v = 1) => { for (let c = from; c < to; c++) if (!gaps.some(([a, b]) => c >= a && c <= b)) { L.set(c, 10, v); L.set(c, 11, v); } };
  L.lava = (pits) => pits.forEach(([a, b]) => { L.row(a, b, 10, 11); L.row(a, b, 11, 11); });
  L.coin = (c, r) => L.coins.add(c + "," + r);
  L.coinRow = (c0, c1, r) => { for (let c = c0; c <= c1; c++) L.coin(c, r); };
  L.rack = (c, h, warp) => { for (let k = 0; k < h; k++) { const v = k === h - 1 ? 6 : 5; L.set(c, 9 - k, v); L.set(c + 1, 9 - k, v); } if (warp) L.warps.push(Object.assign({ c, top: 10 - h }, warp)); };
  L.stairs = (c, n, up = true) => { for (let k = 0; k < n; k++) for (let h = 0; h <= k; h++) L.set(up ? c + k : c + n - 1 - k, 9 - h, 1); };
  L.foe = (c, r = 10, kind = "walk") => L.foes.push({ c, r, kind });
  L.mover = (c, r, len, ax, dist, per = 4, off = 0) => L.movers.push({ c, r, len, ax, dist, per, off });
  return L;
}
const bugDef = (label, title, build) => Object.assign(build, { label, title });
const BUG_LEVELS = [
  bugDef("1-1", "ŞEHİR", () => {
    const L = bugLevel(214, "sehir", "1-1");
    const gaps = [[38, 40], [74, 76], [118, 121], [158, 160]];
    L.ground(gaps);
    L.set(12, 6, 3); [15, 17, 19].forEach((c) => L.set(c, 6, 2)); L.set(16, 6, 7); L.set(18, 6, 3); L.set(17, 2, 3);
    [[26, 2], [34, 3], [46, 4], [64, 2], [108, 3], [146, 2], [166, 3]].forEach(([c, h]) => L.rack(c, h));
    L.rack(56, 4, { to: "bonus" }); // ↓ ile gizli bonus odasına
    L.row(80, 87, 6, 2); L.set(84, 6, 7); L.row(90, 97, 3, 2); L.set(93, 3, 9);
    L.coinRow(91, 96, 2); L.coinRow(81, 86, 5);
    L.row(124, 128, 6, 2); L.set(126, 6, 7); L.set(126, 2, 3); L.row(134, 136, 6, 3);
    gaps.forEach(([a, b]) => { for (let c = a - 1; c <= b + 1; c++) L.coin(c, c === a - 1 || c === b + 1 ? 7 : 6); });
    L.coinRow(20, 22, 8); L.coinRow(50, 52, 7); L.coinRow(100, 103, 8); L.coinRow(140, 142, 8); L.coinRow(196, 198, 8);
    L.stairs(182, 8);
    [22, 44, 52, 60, 70, 100, 104, 130, 138, 142, 150, 170, 176].forEach((c) => L.foe(c)); L.foe(84, 6);
    L.flag = 204; L.mid = 100;
    return L;
  }),
  bugDef("1-2", "YER ALTI", () => {
    const L = bugLevel(196, "yeralti", "1-2");
    const gaps = [[40, 43], [95, 98], [139, 143]];
    L.ground(gaps); L.spd = 40;
    L.row(8, 175, 0, 2); L.row(8, 175, 1, 2); // tavan
    L.row(14, 18, 6, 3); L.set(16, 6, 7);
    L.row(24, 25, 7, 2); L.row(24, 25, 8, 2); L.row(24, 25, 9, 2);
    L.row(30, 36, 5, 2); L.coinRow(30, 36, 4);
    L.row(48, 53, 7, 2); L.coinRow(48, 53, 6); L.foe(50, 7);
    L.rack(58, 2); L.rack(66, 3); L.rack(74, 2);
    for (let c = 82; c <= 90; c += 2) { L.set(c, 6, 2); L.coin(c, 5); }
    L.set(86, 6, 3);
    L.row(102, 110, 4, 2); L.row(102, 102, 5, 2); L.row(110, 110, 5, 2); L.coinRow(103, 109, 6); L.coinRow(103, 109, 7);
    L.row(118, 122, 7, 2); L.row(119, 121, 3, 2); L.set(120, 3, 9);
    gaps.forEach(([a, b]) => L.coinRow(a, b, 6));
    L.row(150, 156, 6, 2); L.set(153, 6, 3);
    L.stairs(164, 6);
    [20, 28, 34, 46, 56, 70, 78, 100, 106, 112, 124, 132, 136, 148, 154, 172].forEach((c) => L.foe(c));
    L.flag = 184; L.mid = 92;
    return L;
  }),
  bugDef("1-3", "BULUTLAR", () => {
    const L = bugLevel(190, "bulut", "1-3");
    L.ground([], 0, 14); L.ground([], 170, 190); L.spd = 42;
    const plats = [[16, 21, 9], [25, 29, 8], [33, 36, 7], [40, 47, 8], [51, 54, 6], [58, 66, 7], [70, 73, 9], [77, 83, 8], [87, 90, 6], [94, 103, 7],
      [107, 111, 9], [115, 118, 7], [122, 130, 6], [134, 137, 8], [141, 148, 7], [152, 155, 9], [159, 166, 8]];
    plats.forEach(([a, b, r]) => { L.row(a, b, r, 10); L.coinRow(a, b, r - 2); });
    L.set(43, 4, 7); L.set(98, 3, 3); L.set(126, 2, 3); L.set(62, 3, 9);
    [[44, 8], [62, 7], [80, 8], [99, 7], [126, 6], [145, 7], [163, 8], [34, 7], [88, 6], [102, 7], [117, 7], [176, 10]].forEach(([c, r]) => L.foe(c, r));
    L.flag = 180; L.mid = 98; L.midRow = 7; L.time = 220;
    return L;
  }),
  bugDef("1-4", "VERİ MERKEZİ", () => { // eriyik çukurları, ilk zıplayan pireler
    const L = bugLevel(200, "merkez", "1-4");
    const pits = [[30, 34], [60, 65], [95, 100], [130, 136], [160, 164]];
    L.ground(pits); L.lava(pits); L.spd = 46;
    L.row(0, 199, 0, 2);
    L.row(12, 16, 6, 3); L.set(14, 6, 7);
    L.row(29, 34, 6, 2); L.coinRow(29, 34, 5);
    L.rack(44, 3); L.rack(52, 4);
    L.row(59, 61, 7, 2); L.row(63, 65, 5, 2); L.coinRow(63, 65, 4);
    L.row(76, 82, 6, 2); L.set(79, 6, 3); L.row(76, 82, 2, 2);
    L.row(94, 95, 7, 2); L.row(99, 100, 7, 2); L.coinRow(96, 98, 6);
    L.rack(110, 3); L.rack(118, 2);
    L.row(129, 131, 6, 2); L.row(134, 136, 6, 2); L.set(135, 2, 9);
    L.row(144, 150, 6, 2); L.set(147, 6, 3);
    L.row(159, 164, 7, 2); L.coinRow(159, 164, 6);
    L.stairs(172, 7);
    [20, 26, 36, 40, 56, 66, 70, 74, 90, 102, 104, 124, 138, 140, 154, 166, 168].forEach((c) => L.foe(c));
    [48, 86, 114, 150].forEach((c) => L.foe(c, 10, "hop"));
    L.flag = 190; L.mid = 104;
    return L;
  }),
  bugDef("2-1", "GECE ŞEHRİ", () => { // geniş çukurlar, ilk uçan güveler
    const L = bugLevel(224, "gece", "2-1");
    const gaps = [[28, 31], [50, 54], [76, 80], [104, 109], [138, 142], [168, 173]];
    L.ground(gaps); L.spd = 50;
    L.row(12, 16, 6, 2); L.set(14, 6, 7); L.set(16, 2, 3);
    [[22, 3], [40, 4], [62, 3], [90, 4], [124, 3], [152, 4]].forEach(([c, h]) => L.rack(c, h));
    L.row(66, 72, 6, 2); L.set(69, 6, 3); L.coinRow(66, 72, 5);
    L.row(84, 88, 6, 2); L.set(86, 6, 3);
    L.row(105, 108, 6, 2); L.coinRow(105, 108, 5);
    L.row(114, 120, 6, 2); L.set(117, 6, 3);
    L.row(128, 134, 6, 2); L.coinRow(128, 134, 5);
    L.row(144, 148, 6, 2); L.set(146, 6, 9);
    L.stairs(163, 5);
    gaps.forEach(([a, b]) => { for (let c = a - 1; c <= b + 1; c++) L.coin(c, c === a - 1 || c === b + 1 ? 7 : 5); });
    L.stairs(194, 7);
    [18, 26, 36, 44, 46, 58, 60, 70, 72, 86, 94, 98, 112, 118, 122, 130, 134, 146, 150, 158, 178, 182, 186].forEach((c) => L.foe(c));
    L.foe(69, 6); L.foe(131, 6);
    [100, 144, 176, 190].forEach((c) => L.foe(c, 10, "hop"));
    [[52, 7], [106, 4], [140, 7], [170, 6]].forEach(([c, r]) => L.foe(c, r, "fly"));
    L.flag = 212; L.mid = 112; L.time = 220;
    return L;
  }),
  bugDef("2-2", "LAV TÜNELİ", () => { // alçak tavanlı koridorlar, NULL tüküren böcekler
    const L = bugLevel(214, "lav", "2-2");
    const pits = [[24, 27], [44, 49], [68, 73], [96, 102], [124, 129], [150, 156], [176, 180]];
    L.ground(pits); L.lava(pits); L.spd = 54;
    L.row(6, 184, 0, 2); L.row(6, 184, 1, 2); // tavan
    L.row(12, 15, 6, 3); L.set(13, 6, 7);
    L.row(30, 40, 6, 2); L.coinRow(31, 39, 9);
    L.row(54, 62, 7, 2); L.coinRow(55, 61, 6);
    L.rack(64, 3);
    L.row(80, 86, 6, 2); L.set(83, 6, 3);
    L.coinRow(97, 101, 6);
    L.row(108, 114, 6, 2); L.coinRow(108, 114, 5);
    L.rack(134, 4); L.rack(142, 2);
    L.row(152, 154, 7, 2);
    L.row(160, 170, 6, 2); L.coinRow(161, 169, 9);
    L.stairs(188, 6);
    [20, 34, 38, 52, 78, 84, 88, 92, 106, 112, 132, 138, 146, 158, 164, 168, 184].forEach((c) => L.foe(c));
    L.foe(60, 7); L.foe(58, 7, "hop");
    [90, 140, 182].forEach((c) => L.foe(c, 10, "hop"));
    [[46, 7], [99, 6], [127, 7], [178, 7]].forEach(([c, r]) => L.foe(c, r, "fly"));
    [118, 172].forEach((c) => L.foe(c, 10, "spit"));
    L.flag = 204; L.mid = 104; L.time = 220;
    return L;
  }),
  bugDef("2-3", "FIRTINA BULUTLARI", () => { // hareketli bulutlar olmadan geçilemeyen boşluklar
    const L = bugLevel(214, "firtina", "2-3");
    L.ground([], 0, 12); L.ground([], 196, 214); L.spd = 56;
    const plats = [[15, 19, 9], [24, 27, 8], [42, 46, 7], [51, 53, 6], [62, 68, 7], [73, 75, 8], [92, 100, 7], [105, 107, 5], [111, 114, 7],
      [130, 133, 8], [138, 141, 6], [151, 155, 7], [160, 163, 9], [181, 184, 7], [188, 191, 8]];
    plats.forEach(([a, b, r]) => { L.row(a, b, r, 10); L.coinRow(a, b, r - 2); });
    L.mover(31, 8, 3, "x", 5, 4, 0); L.mover(57, 5, 3, "y", 4, 4, 1.5); L.mover(79, 7, 3, "x", 6, 4.5, 0);
    L.mover(118, 9, 3, "x", 6, 4, 2); L.mover(145, 4, 3, "y", 5, 4, 0); L.mover(167, 8, 3, "x", 7, 5, 1);
    L.set(44, 3, 7); L.set(96, 3, 3); L.set(140, 2, 3);
    [[44, 7], [65, 7], [95, 7], [98, 7], [153, 7], [183, 7], [204, 10]].forEach(([c, r]) => L.foe(c, r));
    [[139, 6], [113, 7]].forEach(([c, r]) => L.foe(c, r, "hop"));
    [[29, 6], [55, 4], [84, 5], [121, 6], [148, 5], [171, 5], [186, 5]].forEach(([c, r]) => L.foe(c, r, "fly"));
    L.flag = 204; L.mid = 96; L.midRow = 7; L.time = 240;
    return L;
  }),
  bugDef("2-4", "ANA SUNUCU", () => { // son kale: eriyik, asansörler, her türden böcek
    const L = bugLevel(236, "kale", "2-4");
    const pits = [[20, 24], [44, 50], [74, 79], [104, 110], [136, 142], [166, 173], [196, 201]];
    L.ground(pits); L.lava(pits); L.spd = 60;
    L.row(6, 200, 0, 2); L.row(6, 200, 1, 2); // tavan
    L.row(10, 13, 6, 3); L.set(11, 6, 7);
    L.rack(28, 3); L.rack(34, 4);
    L.row(46, 48, 7, 2); L.coinRow(46, 48, 6);
    L.row(56, 66, 6, 2); L.coinRow(57, 65, 9);
    L.row(84, 90, 6, 2); L.set(87, 6, 9); L.rack(94, 4);
    L.mover(104, 8, 3, "x", 4, 3.5, 0);
    L.stairs(120, 4); for (let r = 6; r <= 9; r++) L.row(124, 128, r, 1); L.coinRow(124, 128, 4);
    L.set(139, 7, 2);
    L.row(146, 160, 6, 2); L.coinRow(147, 159, 9);
    L.mover(168, 5, 3, "y", 4, 4, 0);
    L.rack(178, 3); L.rack(186, 4);
    L.stairs(206, 6);
    [[44, 7], [76, 6], [107, 5], [139, 5], [198, 6]].forEach(([a, r]) => { for (let c = a - 1; c <= a + 1; c++) L.coin(c, r); });
    [26, 31, 41, 54, 60, 64, 82, 88, 98, 101, 116, 131, 133, 150, 156, 175, 184, 190, 204].forEach((c) => L.foe(c));
    [118, 153, 192, 216].forEach((c) => L.foe(c, 10, "hop"));
    [[22, 7], [47, 4], [76, 7], [139, 4], [198, 7]].forEach(([c, r]) => L.foe(c, r, "fly"));
    [[38, 10], [70, 10], [94, 6], [126, 6], [182, 10]].forEach(([c, r]) => L.foe(c, r, "spit"));
    L.flag = 222; L.mid = 114; L.time = 260;
    return L;
  }),
];
const BUG_SUBS = {
  bonus: () => { // 1-1 gizli bonus odası: jeton dolu yer altı odası
    const L = bugLevel(18, "yeralti", "BONUS");
    L.ground(); L.row(0, 17, 0, 2); L.row(0, 17, 1, 2);
    for (let r = 2; r < 10; r++) L.set(0, r, 2);
    for (let r = 4; r <= 8; r++) L.coinRow(3, 12, r);
    L.row(3, 12, 9, 2);
    L.rack(15, 3); L.exit = { c: 15, col: 163 };
    L.flag = -99; L.time = 0;
    return L;
  },
};
// Yeni düşman sprite'ları (14x10, BUG gibi sola bakar)
const BUG_HOP_PAL = Object.assign({}, BUG_PAL, { G: "#7dff3d", D: "#2a8a10", L: "#1a3a10" });
const BUG_HOP_TOP = ["...A......A...", "....A....A....", "....GGGGGG....", "...GEGGGGEG...", "..GGGGGGGGGG..", ".GGDDGGGGDDGG.", ".GGGGGGGGGGGG.", "..GGGGGGGGGG.."];
const BUG_HOP = [BUG_HOP_TOP.concat([".LL..L..L..LL.", "L....L..L....L"]), BUG_HOP_TOP.concat(["..L........L..", ".L..........L."])];
const BUG_FLY_PAL = Object.assign({}, BUG_PAL, { G: "#18e0ff", D: "#0a5a7a", W: "#cfe9ff" });
const BUG_FLY = [
  ["WW..........WW", "WWW...AA...WWW", ".WWW.GGGG.WWW.", "..WWGEGGEGWW..", "...GGGGGGGG...", "...GDGGGGDG...", "....GGGGGG....", ".....GGGG.....", "......LL......", ".............."],
  ["..............", "......AA......", "....GGGGGG....", "...GEGGGGEG...", "WWWGGGGGGGGWWW", "WWWWGDGGDGWWWW", ".WWWWGGGGWWWW.", "..WW.GGGG.WW..", "......LL......", ".............."],
];
const BUG_SPIT_PAL = Object.assign({}, BUG_PAL, { G: "#e4e4ee", D: "#6a6a86", E: "#ff3fa4", M: "#ff3fa4" });
const BUG_SPIT_TOP = ["...A......A...", "....A....A....", "...GGGGGGGG...", "..GEGGGGEGGG..", "MGGGGGGGGGGGG.", "MMMMGDGGDGGGG.", "MGGGGGGGGGGGG.", "..GGGGGGGGGG.."];
const BUG_SPIT = [BUG_SPIT_TOP.concat([".LL.LL..LL.LL.", "L..L..LL..L..L"]), BUG_SPIT_TOP.map((s, i) => (i === 3 || i === 7 ? "M" + s.slice(1) : s)).concat([".LL.LL..LL.LL.", "L..L..LL..L..L"])];

function BugGame(hiKey) {
  const T = 16, ROWS = BUG_ROWS, SMALL_H = 15, BIG_H = 23;
  const g = { over: false, hint: "← → yürü · ↑ / Boşluk zıpla · X koş (debugger ile fırlat) · ↓ rafa gir · Esc menü" };
  let L, li, map, coins, enemies, p, camX, score, coinCount, lives, timeLeft, state, stateT, checkpoint, bumps, popups, items, shots, debris, warpTo, savedMain = null;
  let plats = [], eshots = [], lt = 0, frozen = null; // hareketli platformlar, düşman mermileri, bölüm saati
  const stars = Array.from({ length: 50 }, () => [Math.random() * ARC_W * 3, Math.random() * 110, Math.random()]);
  const maxW = Math.max(...BUG_LEVELS.map((d) => d().w)); // en geniş bölüm (sütun)
  const skyline = []; for (let sx = 0; sx < maxW * T * 0.35 + ARC_W; ) { const w = 18 + Math.random() * 30, h = 30 + Math.random() * 70; skyline.push([sx, w, h]); sx += w + 2; }
  const CLOUD_N = 14, CLOUD_GAP = 140, CLOUD_WRAP = CLOUD_N * CLOUD_GAP;
  const cloudsBg = Array.from({ length: CLOUD_N }, (_, i) => [i * CLOUD_GAP + Math.random() * 60, 20 + Math.random() * 90, 30 + Math.random() * 30]);
  const solidCode = (v) => v > 0 && v !== 11;
  const isQ = (v) => v === 3 || v === 7 || v === 9;
  const th = () => BUG_THEMES[L.theme];
  const ov = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  function followCam() { camX = clamp(p.x - 110, 0, Math.max(0, L.w * T - ARC_W)); } // kamera oyuncuyu izler, bölüm sonunda durur
  function at(c, r) { if (r < 0 || r >= ROWS) return 0; if (c < 0 || c >= L.w) return 1; return map[r][c]; }

  function movePlats(dt) {
    lt += dt;
    for (const m of plats) {
      const f = frozen ?? 0.5 - 0.5 * Math.cos((lt / m.per) * Math.PI * 2 + m.off);
      const nx = m.ax === "x" ? m.x0 + m.dist * f : m.x0, ny = m.ax === "y" ? m.y0 + m.dist * f : m.y0;
      m.dx = nx - m.x; m.dy = ny - m.y; m.x = nx; m.y = ny;
    }
  }
  // Bölümü (ya da bonus odasını) baştan kurar: bloklar, jetonlar, düşmanlar, platformlar sıfırlanır
  function load(def, col, row) {
    L = def(); map = L.map; coins = new Set(L.coins);
    const spd = L.spd;
    // checkpoint'ten doğarken hemen yanındaki böcekler kurulmaz (doğar doğmaz ölmesin)
    enemies = L.foes.filter(({ c }) => col <= 2 || Math.abs(c - col) > 4).map(({ c, r, kind }) => {
      const e = { kind, x: c * T, y: r * T - 10, w: 14, h: 10, vx: -spd, vy: 0, dead: false, t: 0, a: 0, cd: 0, x0: c * T, y0: r * T - 12, ph: c * 0.7, face: -1, ground: false };
      if (kind === "hop") { e.vx = -spd * 0.7; e.cd = 0.6 + (c % 5) * 0.15; }
      else if (kind === "fly") e.vx = -spd * 0.75;
      else if (kind === "spit") { e.vx = 0; e.cd = 1.2 + (c % 3) * 0.4; }
      return e;
    });
    plats = L.movers.map((m) => ({ x0: m.c * T, y0: m.r * T, x: m.c * T, y: m.r * T, w: m.len * T, h: 8, ax: m.ax, dist: m.dist * T, per: m.per, off: m.off, dx: 0, dy: 0 }));
    lt = 0; movePlats(0); plats.forEach((m) => { m.dx = 0; m.dy = 0; });
    items = []; shots = []; debris = []; bumps = []; popups = []; eshots = [];
    const keepPower = p ? p.power : 0;
    p = { x: col * T, y: (row ?? 10) * T - SMALL_H, w: 12, h: SMALL_H, vx: 0, vy: 0, face: 1, onGround: false, anim: 0, inv: 0, power: 0, ride: null };
    if (L.label === "BONUS" || warpTo) { if (keepPower) { p.power = keepPower; p.h = BIG_H; p.y -= BIG_H - SMALL_H; } }
    followCam();
  }
  function startLevel(i, fromCheckpoint) {
    li = i; warpTo = null; savedMain = null;
    const col = fromCheckpoint && checkpoint ? checkpoint.col : 2, row = fromCheckpoint && checkpoint ? checkpoint.row : 10;
    const keep = p && !fromCheckpoint ? p.power : 0; // bölüm geçişinde güç korunur, ölünce sıfırlanır
    load(BUG_LEVELS[i], col, row);
    L.name = BUG_LEVELS[i].title;
    if (keep) setPower(keep);
    if (!fromCheckpoint) checkpoint = null;
    timeLeft = L.time; state = "intro"; stateT = 0;
  }
  function reset() { score = 0; coinCount = 0; lives = 3; p = null; checkpoint = null; g.over = false; startLevel(0, false); }
  function setPower(n) {
    if (n > 0 && p.power === 0) { p.y -= BIG_H - SMALL_H; p.h = BIG_H; }
    if (n === 0 && p.power > 0) { p.y += BIG_H - SMALL_H; p.h = SMALL_H; }
    p.power = n;
  }
  function hurt() { // büyükken ölmez, küçülür
    if (p.power > 0) { setPower(0); p.inv = 1.6; Sound.tone(600, 0, 0.35, "square", 0.05, 200); }
    else die();
  }
  function die() {
    if (state !== "play") return;
    state = "dead"; stateT = 0; lives--; p.vy = -330; p.ride = null;
    Sound.tone(700, 0, 0.9, "square", 0.05, 90);
  }
  function forTiles(b, fn) {
    const c0 = Math.floor(b.x / T), c1 = Math.floor((b.x + b.w - 0.01) / T), r0 = Math.floor(b.y / T), r1 = Math.floor((b.y + b.h - 0.01) / T);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) fn(c, r);
  }
  const boxHitsSolid = (b) => { let s = false; forTiles(b, (c, r) => { if (solidCode(at(c, r))) s = true; }); return s; };
  const touchesLava = (b) => { let s = false; forTiles(b, (c, r) => { if (at(c, r) === 11) s = true; }); return s; };
  // dikey çarpışmada sadece altındaki satıra oturt (yan duvara değil)
  function landOn(b) { b.y = Math.floor((b.y + b.h) / T) * T - b.h - 0.001; }
  function bump(c, r) {
    const v = at(c, r);
    bumps.push({ c, r, t: 0 });
    if (v === 3) {
      map[r][c] = 4; score += 100; coinCount++;
      popups.push({ x: c * T + 4, y: r * T - 6, t: 0, txt: "+100" });
      Sound.tone(988, 0, 0.07, "square", 0.04); Sound.tone(1319, 0.07, 0.2, "square", 0.04);
    } else if (v === 7 || v === 9) { // güçlendirme bloktan yükselir
      map[r][c] = 4;
      const type = v === 9 ? "disk" : p.power === 0 ? "kahve" : "debug";
      items.push({ type, x: c * T + 1, y: r * T, w: 14, h: 14, vx: type === "debug" ? 0 : 55, vy: 0, rise: r * T - 14, out: false });
      [262, 330, 392, 523].forEach((f, i) => Sound.tone(f, i * 0.05, 0.08, "square", 0.035));
    } else if (v === 2 && p.power > 0) { // büyükken tuğla kırılır
      map[r][c] = 0; score += 50;
      for (let i = 0; i < 4; i++) debris.push({ x: c * T + 8, y: r * T + 8, vx: (i % 2 ? 1 : -1) * 60, vy: -220 + (i > 1 ? 80 : 0), t: 0 });
      Sound.noise(0, 0.15, 0.1, 900, 0.8);
    } else Sound.tone(150, 0, 0.08, "triangle", 0.06);
    for (const e of enemies) if (!e.dead && Math.abs(e.x + 7 - (c * T + 8)) < 14 && Math.abs(e.y + e.h - r * T) < 3) { e.dead = true; e.t = 0; score += 200; }
  }
  function stepPlayer(h) {
    const run = pad.b ? 165 : 110;
    const dir = (pad.left ? -1 : 0) + (pad.right ? 1 : 0);
    if (dir) { p.vx += dir * 900 * h; p.face = dir; }
    else { const f = 1000 * h; p.vx = Math.abs(p.vx) <= f ? 0 : p.vx - Math.sign(p.vx) * f; }
    p.vx = clamp(p.vx, -run, run);
    if ((hit("a") || hit("up")) && p.onGround) { p.vy = p.power ? -420 : -400; p.onGround = false; Sound.tone(320, 0, 0.15, "square", 0.035, 640); }
    if (hit("b") && p.power === 2 && shots.length < 2) {
      shots.push({ x: p.x + (p.face > 0 ? p.w : -6), y: p.y + 6, w: 6, h: 6, vx: p.face * 210, vy: 60, t: 0 });
      Sound.tone(880, 0, 0.06, "square", 0.03, 440);
    }
    const holding = pad.a || pad.up;
    p.vy = Math.min(520, p.vy + (p.vy < 0 && holding ? 950 : 1700) * h);
    p.x += p.vx * h;
    let hx = false;
    forTiles(p, (c, r) => { if (!solidCode(at(c, r))) return; hx = true; if (p.vx > 0) p.x = Math.min(p.x, c * T - p.w - 0.001); else if (p.vx < 0) p.x = Math.max(p.x, (c + 1) * T + 0.001); });
    if (hx) p.vx = 0;
    p.x = Math.max(p.x, camX);
    const oldB = p.y + p.h;
    p.y += p.vy * h; p.onGround = false;
    let hy = false, head = null;
    forTiles(p, (c, r) => {
      if (!solidCode(at(c, r))) return; hy = true;
      if (p.vy > 0) { p.y = Math.min(p.y, r * T - p.h - 0.001); p.onGround = true; }
      else if (p.vy < 0) { p.y = Math.max(p.y, (r + 1) * T + 0.001); if (!head) head = [c, r]; }
    });
    if (hy) {
      if (p.vy < 0 && head) { const cc = Math.floor((p.x + p.w / 2) / T); bump(solidCode(at(cc, head[1])) ? cc : head[0], head[1]); }
      p.vy = 0;
    }
    // hareketli platformlar: yalnızca üstten basılır (alttan ve yandan geçilebilir)
    p.ride = null;
    if (p.vy >= 0) for (const m of plats) {
      if (p.x + p.w > m.x + 1 && p.x < m.x + m.w - 1 && oldB <= m.y + 3 && p.y + p.h >= m.y) { p.y = m.y - p.h - 0.001; p.vy = 0; p.onGround = true; p.ride = m; break; }
    }
  }
  function stepFoe(e, dt) {
    if (e.kind === "fly") { // uçan güve: dalgalı uçuş, kendi bölgesinde devriye
      e.a += dt; e.x += e.vx * dt;
      if (boxHitsSolid(e) || Math.abs(e.x - e.x0) > 52) { e.x -= e.vx * dt; e.vx *= -1; }
      e.y = e.y0 + Math.sin(e.a * 2.6 + e.ph) * 14;
      return;
    }
    if (e.kind === "spit") { // NULL tüküren böcek: yerinde durur, oyuncuya nişan alır
      e.face = p.x + p.w / 2 < e.x + 7 ? -1 : 1;
      e.cd -= dt;
      if (e.cd <= 0) {
        const dx = p.x + p.w / 2 - (e.x + 7), dy = p.y + p.h / 2 - (e.y + 5), d = Math.hypot(dx, dy) || 1;
        if (d < 170 && state === "play") {
          const s = 80 + li * 4;
          eshots.push({ x: e.x + 4, y: e.y + 3, w: 6, h: 6, vx: (dx / d) * s, vy: (dy / d) * s, t: 0 });
          e.cd = Math.max(1.5, 2.6 - li * 0.12);
          Sound.tone(260, 0, 0.12, "sawtooth", 0.03, 120);
        } else e.cd = 0.3;
      }
    } else {
      e.x += e.vx * dt; if (boxHitsSolid(e)) { e.x -= e.vx * dt; e.vx *= -1; }
    }
    if (e.kind === "hop" && e.ground) { e.cd -= dt; if (e.cd <= 0) { e.vy = -380; e.cd = 0.9 + Math.random() * 0.7; } }
    e.vy = Math.min(500, e.vy + 1400 * dt); e.y += e.vy * dt; e.ground = false;
    if (boxHitsSolid(e)) {
      if (e.vy < 0) e.y = (Math.floor(e.y / T) + 1) * T + 0.001; // tavana çarptı
      else { landOn(e); e.ground = true; }
      e.vy = 0;
    }
    if (e.y > ROWS * T + 30) { e.dead = true; e.t = 9; }
  }
  reset();
  g.update = (dt) => {
    stateT += dt;
    bumps = bumps.filter((b) => (b.t += dt) < 0.18);
    popups = popups.filter((q) => (q.t += dt) < 0.8);
    debris = debris.filter((d) => { d.t += dt; d.vy += 900 * dt; d.x += d.vx * dt; d.y += d.vy * dt; return d.t < 1.2; });
    if (state === "over" || state === "win") { if (stateT > 0.8 && (hit("a") || hit("start"))) reset(); return; }
    if (state === "intro") { if (stateT > 1.8) { state = "play"; stateT = 0; } return; }
    if (state === "clear") { if (stateT > 2.6) { if (li + 1 < BUG_LEVELS.length) startLevel(li + 1, false); else { state = "win"; stateT = 0; g.over = true; hiSet(hiKey, score); Sound.fanfare(); } } return; }
    if (state === "warp") { // rafa girme / raftan çıkma animasyonu
      p.y += (warpTo.dir === "down" ? 30 : 0) * dt; p.x += (warpTo.dir === "right" ? 30 : 0) * dt;
      if (stateT > 0.9) {
        const w = warpTo;
        if (w.sub) { savedMain = { L, map, coins, enemies, plats, lt }; load(BUG_SUBS[w.sub], 2, 3); state = "play"; }
        else { // bonus odasından çık: ana bölüm kaldığı gibi (toplanan jetonlar, ezilen bug'lar) geri gelir
          const keep = p.power;
          ({ L, map, coins, enemies, plats, lt } = savedMain); savedMain = null;
          items = []; shots = []; bumps = []; popups = []; eshots = [];
          p.x = w.col * T; p.y = 10 * T - p.h; p.vx = 0; p.vy = 0; p.power = keep; p.ride = null;
          followCam();
          warpTo = null; state = "play";
        }
        stateT = 0; p.inv = 0.6;
      }
      return;
    }
    if (state === "dead") {
      p.vy += 900 * dt; p.y += p.vy * dt;
      if (stateT > 1.8) { if (lives <= 0) { state = "over"; stateT = 0; g.over = true; hiSet(hiKey, score); } else startLevel(li, true); }
      return;
    }
    if (L.time) { timeLeft -= dt; if (timeLeft <= 0) { timeLeft = 0; die(); return; } }
    p.inv = Math.max(0, p.inv - dt);
    movePlats(dt);
    if (p.ride) { p.x += p.ride.dx; p.y = p.ride.y - p.h - 0.001; } // platform oyuncuyu taşır
    const steps = dt > 0.017 ? 2 : 1;
    for (let s = 0; s < steps; s++) stepPlayer(dt / steps);
    p.anim += Math.abs(p.vx) * dt;
    if (L.label !== "BONUS" && p.x > L.mid * T && !(checkpoint && checkpoint.col === L.mid)) checkpoint = { col: L.mid, row: L.midRow };
    // raflar: üstünde ↓ ile bonus odasına; bonus odasında sağdaki rafa → ile çıkış
    if (p.onGround && pad.down) for (const w of L.warps) {
      if (p.x + p.w / 2 > w.c * T + 2 && p.x + p.w / 2 < (w.c + 2) * T - 2 && Math.abs(p.y + p.h - w.top * T) < 2) {
        warpTo = { sub: w.to, dir: "down" }; state = "warp"; stateT = 0; p.vx = 0; Sound.tone(400, 0, 0.6, "square", 0.04, 90);
      }
    }
    if (L.exit && p.onGround && pad.right && p.x + p.w >= L.exit.c * T - 1) {
      warpTo = { col: L.exit.col, dir: "right" }; state = "warp"; stateT = 0; p.vx = 0; Sound.tone(400, 0, 0.6, "square", 0.04, 90);
    }
    for (const e of enemies) {
      if (e.dead) { e.t += dt; continue; }
      if (Math.abs(e.x - p.x) > ARC_W * 1.3) continue;
      stepFoe(e, dt);
      if (e.dead) continue;
      if (ov(p, e)) {
        if (p.vy > 40 && p.y + p.h - e.y < 9) {
          e.dead = true; e.t = 0; p.vy = -260; score += 200;
          popups.push({ x: e.x, y: e.y - 8, t: 0, txt: "+200" });
          Sound.noise(0, 0.08, 0.08, 1200, 1); Sound.tone(220, 0, 0.1, "square", 0.04, 110);
        } else if (p.inv <= 0) hurt();
      }
    }
    for (const s of eshots) { // NULL mermileri: duvara çarpınca söner, {} ile vurulabilir
      s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.t > 3.5 || s.y > ROWS * T || boxHitsSolid(s)) { s.dead = true; continue; }
      if (ov(p, s)) { s.dead = true; if (p.inv <= 0) hurt(); continue; }
      for (const sh of shots) if (!sh.dead && ov(sh, s)) { sh.dead = true; s.dead = true; score += 50; }
    }
    eshots = eshots.filter((s) => !s.dead);
    for (const it of items) {
      if (!it.out) { it.y -= 30 * dt; if (it.y <= it.rise) { it.y = it.rise; it.out = true; } continue; } // bloktan çıkış
      it.x += it.vx * dt; if (boxHitsSolid(it)) { it.x -= it.vx * dt; it.vx *= -1; }
      it.vy = Math.min(500, it.vy + 1200 * dt); it.y += it.vy * dt;
      if (boxHitsSolid(it)) { landOn(it); it.vy = 0; }
      if (ov(p, it)) {
        it.got = true;
        if (it.type === "disk") { lives++; popups.push({ x: it.x, y: it.y - 6, t: 0, txt: "+1 CAN" }); }
        else { setPower(it.type === "debug" ? 2 : Math.max(1, p.power)); score += 1000; popups.push({ x: it.x, y: it.y - 6, t: 0, txt: "+1000" }); }
        [523, 659, 784, 1047, 1319].forEach((f, i) => Sound.tone(f, i * 0.05, 0.09, "square", 0.04));
      }
    }
    items = items.filter((it) => !it.got && it.y < ROWS * T + 30);
    for (const sh of shots) {
      if (sh.dead) continue;
      sh.t += dt; sh.x += sh.vx * dt;
      if (boxHitsSolid(sh)) { sh.dead = true; continue; }
      sh.vy = Math.min(400, sh.vy + 1100 * dt); sh.y += sh.vy * dt;
      if (boxHitsSolid(sh)) { landOn(sh); sh.vy = -170; }
      for (const e of enemies) if (!e.dead && ov(sh, e)) {
        e.dead = true; e.t = 0; sh.dead = true; score += 200; popups.push({ x: e.x, y: e.y - 8, t: 0, txt: "+200" });
        Sound.noise(0, 0.08, 0.08, 1500, 1);
      }
      if (sh.t > 1.6 || Math.abs(sh.x - p.x) > ARC_W || sh.y > ROWS * T) sh.dead = true;
    }
    shots = shots.filter((sh) => !sh.dead);
    forTiles(p, (c, r) => {
      const k = c + "," + r;
      if (coins.has(k)) { coins.delete(k); score += 100; coinCount++; Sound.tone(988, 0, 0.06, "square", 0.035); Sound.tone(1319, 0.06, 0.15, "square", 0.035); }
    });
    if (touchesLava(p)) { p.power = 0; die(); return; }
    if (p.y > ROWS * T + 8) die();
    if (state === "play" && L.flag > 0 && p.x + p.w >= L.flag * T + 6) {
      state = "clear"; stateT = 0; score += Math.floor(timeLeft) * 10; p.ride = null; Sound.fanfare();
    }
    followCam();
  };
  function drawTile(x, v, px, py, c, r, t) {
    const TH = th();
    if (v === 1) {
      x.fillStyle = TH.ground[0]; x.fillRect(px, py, T, T);
      x.fillStyle = TH.ground[1]; x.fillRect(px + 1, py + 1, 6, 6); x.fillRect(px + 9, py + 9, 6, 6);
      if (!solidCode(at(c, r - 1))) { x.fillStyle = TH.ground[2]; x.fillRect(px, py, T, 2); }
    } else if (v === 2) {
      x.fillStyle = TH.brick[0]; x.fillRect(px, py, T, T);
      x.fillStyle = TH.brick[1]; x.fillRect(px, py + 7, T, 1); x.fillRect(px, py + 15, T, 1); x.fillRect(px + 7, py, 1, 7); x.fillRect(px + 3, py + 8, 1, 7); x.fillRect(px + 12, py + 8, 1, 7);
    } else if (isQ(v) || v === 4) {
      const q = isQ(v), lit = q && ((t * 3) | 0) % 3 !== 0;
      x.fillStyle = q ? (lit ? "#ffc23d" : "#e8a020") : "#6a4a2a"; x.fillRect(px, py, T, T);
      x.fillStyle = q ? "#7a4a00" : "#3a2a18"; x.strokeStyle = x.fillStyle; x.strokeRect(px + 0.5, py + 0.5, T - 1, T - 1);
      if (q) pxText(x, "?", px + 4, py + 4, "#7a4a00", 8);
    } else if (v === 5 || v === 6) { // sunucu rafı (giriş rafı mavi ışıklı)
      const warp = L.warps.some((w) => c >= w.c && c <= w.c + 1) || (L.exit && c >= L.exit.c && c <= L.exit.c + 1);
      x.fillStyle = v === 6 ? "#5a6075" : "#3a3f4f"; x.fillRect(px, py, T, T);
      x.fillStyle = "#23262f"; x.fillRect(px + 2, py + 4, T - 4, 2); x.fillRect(px + 2, py + 10, T - 4, 2);
      x.fillStyle = warp ? (((t * 4) | 0) % 2 ? "#18e0ff" : "#0a5a7a") : ((t * 4 + c + r) | 0) % 3 ? "#3dff7a" : "#ff4d6d"; x.fillRect(px + 12, py + 4, 2, 2);
    } else if (v === 10) { // bulut
      x.fillStyle = "#e9dcff"; x.fillRect(px, py + 2, T, T - 4);
      x.fillStyle = "#ffffff"; x.fillRect(px + 2, py, T - 4, 6);
      x.fillStyle = "#b9a6e6"; x.fillRect(px, py + T - 4, T, 2);
    } else if (v === 11) { // eriyik
      x.fillStyle = "#ff5a1a"; x.fillRect(px, py, T, T);
      if (at(c, r - 1) !== 11) { x.fillStyle = "#ffd23f"; const o = Math.sin(t * 4 + c) * 2; x.fillRect(px, py + 2 + o, T, 2); }
    }
  }
  function drawBackdrop(x, TH, t) {
    if (TH.pillars) { // ana sunucu: arka planda raf sütunları, yanıp sönen ledler
      const off = ((camX * 0.5) % 72 + 72) % 72;
      for (let px = -off; px < ARC_W; px += 72) {
        x.fillStyle = TH.pillars; x.fillRect(px | 0, 0, 22, ARC_H);
        for (let ly = 24; ly < ARC_H - 40; ly += 14) { x.fillStyle = ((t * 2 + ly + px) | 0) % 4 ? "#3a0a1a" : "#ff2a4a"; x.fillRect((px + 4) | 0, ly, 3, 2); x.fillRect((px + 14) | 0, ly + 5, 3, 2); }
      }
    }
    if (TH.stars) for (const [sx, sy, ph] of stars) { const px = ((sx - camX * 0.1) % (ARC_W * 3) + ARC_W * 3) % (ARC_W * 3); if (px < ARC_W) { x.fillStyle = Math.sin(t * 3 + ph * 9) > 0 ? "#fff" : "#555a8a"; x.fillRect(px | 0, sy | 0, 1, 1); } }
    if (TH.skyline) for (const [sx, w, h] of skyline) {
      const px = sx - camX * 0.35; if (px <= -w || px >= ARC_W) continue;
      x.fillStyle = TH.skyline; x.fillRect(px | 0, ARC_H - 32 - h, w | 0, h);
      if (TH.windows) { x.fillStyle = TH.windows; for (let wy = 5; wy < h - 8; wy += 7) for (let wx = 3; wx < w - 4; wx += 6) if (((sx | 0) * 13 + wx * 7 + wy * 3) % 5 === 0) x.fillRect((px + wx) | 0, ARC_H - 32 - h + wy, 2, 2); }
    }
    if (TH.clouds) { x.fillStyle = TH.storm ? "rgba(150,140,200,.10)" : "rgba(255,255,255,.12)"; for (const [cx, cy, r] of cloudsBg) { const px = ((cx - camX * 0.25) % CLOUD_WRAP + CLOUD_WRAP) % CLOUD_WRAP - 60; if (px < ARC_W + 60) { x.beginPath(); x.ellipse(px, cy, r * 1.6, r * 0.6, 0, 0, 7); x.fill(); } } }
    if (TH.embers) for (let i = 0; i < 26; i++) { // yükselen kıvılcımlar
      const [sx, sy, ph] = stars[i], px = ((sx - camX * 0.3) % ARC_W + ARC_W) % ARC_W, py = ((sy * 1.7 - t * (14 + ph * 20)) % ARC_H + ARC_H) % ARC_H;
      x.fillStyle = ph > 0.5 ? "#ff8a1a" : "#ffd23f"; x.fillRect(px | 0, py | 0, 1, ph > 0.7 ? 2 : 1);
    }
    if (TH.storm) { // yağmur + ara sıra şimşek
      x.fillStyle = "rgba(160,170,255,.35)";
      for (let i = 0; i < 36; i++) { const rx = ((i * 53 + t * 40 - camX * 0.2) % (ARC_W + 20) + ARC_W + 20) % (ARC_W + 20) - 10, ry = ((i * 37 + t * 260) % (ARC_H + 10)) - 10; x.fillRect(rx | 0, ry | 0, 1, 5); }
      const ph = t % 7; if (ph < 0.08 || (ph > 0.16 && ph < 0.22)) { x.fillStyle = "rgba(220,220,255,.22)"; x.fillRect(0, 0, ARC_W, ARC_H); }
    }
  }
  g.draw = (x, t) => {
    const TH = th();
    const sky = x.createLinearGradient(0, 0, 0, ARC_H); sky.addColorStop(0, TH.sky[0]); sky.addColorStop(1, TH.sky[1]);
    x.fillStyle = sky; x.fillRect(0, 0, ARC_W, ARC_H);
    drawBackdrop(x, TH, t);
    const c0 = Math.floor(camX / T), ox = -(camX % T);
    for (let r = 0; r < ROWS; r++) for (let k = 0; k <= ARC_W / T + 1; k++) {
      const c = c0 + k, v = at(c, r); if (!v || c >= L.w) continue;
      const b = bumps.find((q) => q.c === c && q.r === r);
      drawTile(x, v, (ox + k * T) | 0, r * T - (b ? Math.sin(b.t / 0.18 * Math.PI) * 4 : 0), c, r, t);
    }
    for (const m of plats) { // hareketli platform: bulut ya da sunucu asansörü
      const px = (m.x - camX) | 0, py = m.y | 0; if (px < -m.w || px > ARC_W) continue;
      if (TH.lift) {
        x.fillStyle = "#5a6075"; x.fillRect(px, py, m.w, m.h);
        x.fillStyle = "#ffd23f"; for (let k = 2; k < m.w - 4; k += 8) x.fillRect(px + k, py + 2, 4, 3);
        x.fillStyle = "#23262f"; x.fillRect(px, py + m.h - 2, m.w, 2);
      } else {
        x.fillStyle = "#cfe0ff"; x.fillRect(px, py + 1, m.w, m.h - 2);
        x.fillStyle = "#ffffff"; x.fillRect(px + 3, py, m.w - 6, 4);
        x.fillStyle = "#18e0ff"; x.fillRect(px + 2, py + m.h - 2, m.w - 4, 2);
      }
    }
    for (const k of coins) {
      const [c, r] = k.split(",").map(Number), px = c * T - camX; if (px < -T || px > ARC_W) continue;
      const w = Math.max(1, Math.abs(Math.cos(t * 4 + c)) * 8);
      x.fillStyle = "#ffd23f"; x.fillRect((px + 8 - w / 2) | 0, r * T + 3, w | 0, 10);
      x.fillStyle = "#a87b00"; x.fillRect((px + 8) | 0, r * T + 5, 1, 6);
    }
    const fx = L.flag * T - camX;
    if (L.flag > 0 && fx > -40 && fx < ARC_W + 10) {
      x.fillStyle = "#cfd3d8"; x.fillRect(fx + 7, 2 * T, 2, 8 * T);
      x.fillStyle = "#3dff7a"; x.fillRect(fx + 9, 2 * T + 2, 30, 14);
      pxText(x, "DEPLOY", fx + 11, 2 * T + 6, "#08300f", 6);
    }
    for (const it of items) {
      const px = (it.x - camX) | 0, py = it.y | 0;
      if (px < -16 || px > ARC_W) continue;
      if (it.type === "kahve") { // buharı tüten kahve fincanı
        x.fillStyle = "#f2f2f2"; x.fillRect(px + 2, py + 5, 9, 9); x.fillRect(px + 11, py + 7, 2, 4);
        x.fillStyle = "#6b3a1a"; x.fillRect(px + 3, py + 5, 7, 2);
        x.fillStyle = "rgba(255,255,255,.7)"; const s = ((t * 6) | 0) % 2; x.fillRect(px + 4 + s, py, 1, 3); x.fillRect(px + 7 - s, py + 1, 1, 3);
      } else if (it.type === "debug") { // debugger çipi
        x.fillStyle = "#22b35a"; x.fillRect(px + 1, py + 1, 12, 12);
        x.fillStyle = "#0b3a1c"; for (let k = 0; k < 4; k++) { x.fillRect(px + 2 + k * 3, py - 1, 1, 2); x.fillRect(px + 2 + k * 3, py + 13, 1, 2); }
        pxText(x, "{}", px + 2, py + 4, "#fff", 6);
      } else { // disket: +1 can
        x.fillStyle = "#2f6bff"; x.fillRect(px + 1, py + 1, 12, 12);
        x.fillStyle = "#cfd3d8"; x.fillRect(px + 4, py + 1, 6, 4);
        x.fillStyle = "#f2f2f2"; x.fillRect(px + 3, py + 8, 8, 5);
        x.fillStyle = "#ff4d6d"; x.fillRect(px + 5, py + 9, 4, 1);
      }
    }
    for (const e of enemies) {
      const px = e.x - camX; if (px < -20 || px > ARC_W + 20 || e.t > 0.5) continue;
      const pal = e.kind === "hop" ? BUG_HOP_PAL : e.kind === "fly" ? BUG_FLY_PAL : e.kind === "spit" ? BUG_SPIT_PAL : TH.bug;
      if (e.dead) { x.fillStyle = pal.D; x.fillRect(px | 0, (e.y + e.h - 3) | 0, 14, 3); continue; }
      const fr = e.kind === "hop" ? BUG_HOP[e.ground ? 0 : 1] : e.kind === "fly" ? BUG_FLY[((t * 10) | 0) % 2] : e.kind === "spit" ? BUG_SPIT[e.cd < 0.35 ? 1 : 0] : BUG[((t * 6) | 0) % 2];
      drawSprite(x, fr, pal, px, e.y, e.kind === "spit" ? e.face > 0 : e.vx > 0);
    }
    for (const s of eshots) { // NULL mermisi
      const px = (s.x - camX) | 0, py = s.y | 0;
      x.fillStyle = ((t * 14) | 0) % 2 ? "#ff3fa4" : "#ffd23f"; x.fillRect(px, py + 1, 6, 4); x.fillRect(px + 1, py, 4, 6);
      x.fillStyle = "#fff"; x.fillRect(px + 2, py + 2, 2, 2);
    }
    for (const sh of shots) pxText(x, "{}", ((sh.x - camX) | 0) - 2, sh.y | 0, ((t * 12) | 0) % 2 ? "#3dff7a" : "#ffffff", 6);
    for (const d of debris) { x.fillStyle = TH.brick[0]; x.fillRect((d.x - camX) | 0, d.y | 0, 4, 4); }
    if (state !== "over" && state !== "win" && !(p.inv > 0 && ((t * 16) | 0) % 2)) {
      const fr = !p.onGround || state === "dead" ? HERO.jump : Math.abs(p.vx) > 5 ? ((p.anim / 10) | 0) % 2 ? HERO.walk1 : HERO.walk2 : HERO.stand;
      x.save();
      if (state === "warp") { // rafın içine girerken rafın arkasında kalsın
        const w = warpTo.dir === "down" ? L.warps.find((q) => Math.abs(p.x - q.c * T) < 3 * T) : null;
        x.beginPath(); x.rect(0, 0, warpTo.dir === "right" && L.exit ? L.exit.c * T - camX : ARC_W, w ? w.top * T : ARC_H); x.clip();
      }
      drawSprite(x, fr, p.power === 2 ? HERO_PAL_DEBUG : HERO_PAL, p.x - camX, p.y - 1, p.face < 0, p.power > 0 ? (BIG_H + 1) / 16 : 1);
      x.restore();
    }
    for (const q of popups) pxText(x, q.txt, q.x - camX, q.y - q.t * 20, "#fff", 6);
    // üst bilgi çubuğu
    x.fillStyle = "rgba(0,0,0,.5)"; x.fillRect(0, 0, ARC_W, 12);
    pxText(x, pad6(score), 4, 2, "#fff", 8);
    x.fillStyle = "#ffd23f"; x.fillRect(58, 3, 5, 7); pxText(x, "x" + String(coinCount).padStart(2, "0"), 65, 2, "#fff", 8);
    pxText(x, L.label, 112, 2, "#9ad0ff", 8);
    if (L.time) pxText(x, String(Math.ceil(timeLeft)).padStart(3, "0"), 252, 2, timeLeft < 30 ? "#ff4d6d" : "#fff", 8, "right");
    for (let i = 0; i < Math.min(lives, 5); i++) { x.fillStyle = "#ff4d6d"; x.fillRect(166 + i * 9, 3, 7, 6); }
    if (state === "intro") {
      x.fillStyle = "rgba(0,0,0,.75)"; x.fillRect(0, 56, ARC_W, 68);
      pxText(x, "DÜNYA " + L.label[0] + (L.label[0] === "2" ? " · ZOR" : ""), 128, 61, L.label[0] === "2" ? "#ff4d6d" : "#9ad0ff", 6, "center");
      pxText(x, "BÖLÜM " + L.label, 128, 72, "#ffd23f", 16, "center");
      pxText(x, L.name || "", 128, 94, "#9ad0ff", 8, "center");
      pxText(x, "CAN x" + lives, 128, 108, "#fff", 8, "center");
    }
    if (state === "clear") {
      const nx = BUG_LEVELS[li + 1];
      x.fillStyle = "rgba(0,0,0,.75)"; x.fillRect(0, 66, ARC_W, 48);
      pxText(x, "DEPLOY BAŞARILI!", 128, 74, "#3dff7a", 12, "center");
      pxText(x, nx ? (nx.label[0] !== L.label[0] ? "DÜNYA " + nx.label[0] + " BAŞLIYOR!" : "SIRADAKİ: BÖLÜM " + nx.label) : "SON BÖLÜM BİTTİ", 128, 96, nx && nx.label[0] !== L.label[0] ? "#ff4d6d" : "#fff", 8, "center");
    }
    if (state === "over" || state === "win") {
      const win = state === "win";
      arcGameOver(x, t, 56, 80, [[win ? "TEBRİKLER!" : "OYUN BİTTİ", 64, win ? "#3dff7a" : "#ff4d6d", 16], win && ["TÜM BÖLÜMLER CANLIDA", 86], ["SKOR " + pad6(score) + "  REKOR " + pad6(hiGet(hiKey)), 102]], 118, 0.8);
    }
  };
  g._test = { // test kancası (konsoldan bölüm atlamak / erişilebilirlik taraması için)
    count: BUG_LEVELS.length,
    level: (i) => startLevel(i, false), st: () => ({ state, li, label: L.label, x: p.x | 0, y: p.y | 0, power: p.power, lives, foes: enemies.filter((e) => !e.dead).length, coins: coins.size, ride: !!p.ride }),
    put: (x, y) => { p.x = x; p.y = y; p.vy = 0; }, bump: (c, r) => bump(c, r), items: () => items.map((i) => i.type + "@" + (i.x | 0) + "," + (i.y | 0)), kill: () => { state = "play"; die(); },
    play: () => { state = "play"; stateT = 0; }, // duyuruyu atla
    goto: (col, row = 10) => { state = "play"; p.x = col * T; p.y = row * T - p.h - 0.001; p.vx = 0; p.vy = 0; p.ride = null; followCam(); },
    // tarayıcı için: oyuncuyu küçük/ölümsüz koyar, düşman ve eşyaları temizler, platformları sabitler
    place: (x, y, vx) => { state = "play"; p.x = x; p.y = y; p.vx = vx; p.vy = 0; p.onGround = true; p.ride = null; p.power = 0; p.h = SMALL_H; p.inv = 99; timeLeft = 999; enemies = []; items = []; eshots = []; shots = []; followCam(); },
    clr: () => { items = []; enemies = []; eshots = []; p.power = 0; p.h = SMALL_H; },
    freeze: (f) => { frozen = f; movePlats(0); plats.forEach((m) => { m.dx = 0; m.dy = 0; }); },
    raw: () => ({ L, map, coins, p, plats, state, camX }),
  };
  return g;
}

/* ── Gece Sürüşü (yarış) ── */
// Yukarıdan görünüşlü gece yarışı: yol aşağı akar, trafikten kaç, yakıt topla
// Bölümler: her L (4500) metrede yeni ortam (8 ortam sırayla döner, zorluk artmaya devam eder)
// w: yol genişliği çarpanı, cv: viraj sertliği, dec: kenar süsleri, trucks: ek tır olasılığı
const RACE_ZONES = [
  { name: "ŞEHİR", g1: "#06120c", g2: "#0a1a12", as: "#15151f", ed: "#18e0ff", kr: "#ff4d6d", kw: "#d8d8e8", dash: "#8a8aa8", w: 1, cv: 0.55, dec: [0, 0, 1, 1, 2, 3] },
  { name: "OTOYOL", g1: "#0b0b13", g2: "#0f0f19", as: "#1a1a25", ed: "#ffd23f", kr: "#55557a", kw: "#d8d8e8", dash: "#d8d8e8", w: 1.06, cv: 0.45, dec: [1, 1, 10, 3], trucks: 0.12 },
  { name: "SAHİL", g1: "#2a2214", g2: "#30281a", as: "#16161f", ed: "#3dff7a", kr: "#ff8a3d", kw: "#f2e6c8", dash: "#8a8aa8", w: 1, cv: 0.95, dec: [4, 4, 4, 3], sea: true },
  { name: "TÜNEL", g1: "#15151b", g2: "#1a1a22", as: "#0f0f15", ed: "#ff8a3d", kr: "#3a3a48", kw: "#55557a", dash: "#ffd23f", w: 0.84, cv: 0.35, dec: [6], tunnel: true },
  { name: "DAĞ YOLU", g1: "#0d1317", g2: "#11191e", as: "#14141c", ed: "#d8d8e8", kr: "#ff4d6d", kw: "#d8d8e8", dash: "#8a8aa8", w: 0.8, cv: 1.45, dec: [7, 7, 8, 7] },
  { name: "VERİ MERKEZİ", g1: "#05091a", g2: "#070c22", as: "#12121c", ed: "#3dff7a", kr: "#3dff7a", kw: "#0a2a14", dash: "#3dff7a", w: 0.9, cv: 0.8, dec: [9, 9, 1] },
  { name: "FIRTINA", g1: "#050d0a", g2: "#08120e", as: "#111a1e", ed: "#18e0ff", kr: "#ff4d6d", kw: "#d8d8e8", dash: "#8a8aa8", w: 0.9, cv: 1.1, dec: [0, 7, 1, 3], rain: true },
  { name: "NEON BULVARI", g1: "#10061a", g2: "#160822", as: "#140c1c", ed: "#ff3fa4", kr: "#ff3fa4", kw: "#18e0ff", dash: "#b26bff", w: 0.82, cv: 1.25, dec: [2, 2, 1, 2] },
];
const RACE_TIPS = { 2: "DİKKAT: YAĞ BİRİKİNTİSİ", 3: "ŞERİT DEĞİŞTİREN ARAÇLAR", 4: "YOL ÇALIŞMASI: BARİYER", 5: "DAR VİRAJLI YOL", 7: "KAYGAN YOL" };
function RaceGame(hiKey) {
  const PY = 160, TOP = 22, LANES = [-0.62, 0, 0.62], L = 4500, ZONES = RACE_ZONES, NZ = ZONES.length; // PY: oyuncu y'si · TOP: üst bilgi yüksekliği · L: bölüm uzunluğu
  const g = { over: false, hint: "← → direksiyon · ↑ gaz · ↓ fren · Esc menü" };
  const mk = (col, w, h, truck) => ({ col, dark: shade(col, 0.5), light: shade(col, 1.4), w, h, truck: !!truck });
  const TYPES = [mk("#18e0ff", 10, 16), mk("#3dff7a", 10, 16), mk("#b26bff", 10, 15), mk("#ff8a3d", 10, 17), mk("#3f7bff", 11, 17)];
  const TRUCK = mk("#ffd23f", 14, 30, true), PLAYER = mk("#ff3fa4", 10, 16);
  const BARR = { col: "#ff8a3d", w: 16, h: 6, stat: true }; // yol çalışması bariyeri (sabit)
  const CONE = hexA("#ffd23f", 0.06), POOL = hexA("#ffd23f", 0.045), TAIL = hexA("#ff4d6d", 0.35);
  const NEON = ["#ff3fa4", "#18e0ff", "#3dff7a", "#ffd23f"], NEON_GLOW = NEON.map((c) => hexA(c, 0.16));
  const SPARK = ["#ffd23f", "#ff4d6d", "#ffffff", "#ff8a3d"];
  const SEA = "#061a33", FOAM = hexA("#a8e8ff", 0.55), WAVE = hexA("#18e0ff", 0.35), RIB = "#262632";
  const TLAMP = hexA("#ff8a3d", 0.09), RAIN = hexA("#8ab4ff", 0.35), SHEEN1 = hexA("#b26bff", 0.5), SHEEN2 = hexA("#18e0ff", 0.45);
  const zoneAt = (z) => ZONES[Math.max(0, Math.floor(z / L)) % NZ];

  // yol: mesafeye göre merkez ve yarı genişlik (bölüme göre kıvrılır/daralır, bölüm geçişinde yumuşak)
  let rc = 128, rh = 58;
  function road(z) {
    const i = Math.max(0, Math.floor(z / L)), a = ZONES[i % NZ], b = ZONES[Math.max(0, i - 1) % NZ];
    const tt = clamp((z - i * L) / 500, 0, 1), w = lerp(b.w, a.w, tt), cv = lerp(b.cv, a.cv, tt);
    const k = Math.min(1, 0.35 + z / 9000) * cv;
    rc = 128 + k * (34 * Math.sin(z * 0.0024) + 12 * Math.sin(z * 0.0059 + 2));
    const n = Math.max(0, Math.sin(z * 0.0008 - 1.5));
    const late = Math.min(0.12, Math.max(0, i - 7) * 0.02); // tur tamamlanınca yol biraz daha dar
    rh = Math.max(30, 58 * (w - late) - 16 * n * n * Math.min(1, z / 6000));
  }

  let dist, spd, px, vx, fuel, bonus, stage, state, readyT, lastN, goT, crashT, invT, shakeT, flashT, bannerT, outT, engT, warnT, slipT, plane;
  let nextCar, nextFuel, nextCoin, nextOil, nextBar, nextDecor, hi, blinkOn = false;
  const cars = [], items = [], decor = [];
  const fx = ArcFx({ max: 16, maxPops: 4, grav: 200, rise: 24 }); // kaza kıvılcımları + uçan yazılar
  const score = () => Math.floor(dist / 10) + bonus;
  const maxSpd = () => Math.min(270, 178 + stage * 11);

  function reset() {
    dist = 0; spd = 0; vx = 0; fuel = 100; bonus = 0; stage = 1; state = 0; readyT = 3; lastN = 4; goT = 0;
    crashT = 0; invT = 0; shakeT = 0; flashT = 0; bannerT = 0; outT = 0; engT = 0; warnT = 0; slipT = 0; plane = 1;
    nextCar = 120; nextFuel = 700; nextCoin = 400; nextOil = L + 300; nextBar = 3 * L + 400; nextDecor = -80;
    cars.length = 0; items.length = 0; decor.length = 0;
    fx.clear();
    road(8); px = rc;
    hi = hiGet(hiKey); g.over = false;
    updDecor();
  }
  const popup = (s, c, x, y) => fx.pop(x, y, s, c, 0.9);
  function updDecor() {
    while (nextDecor < dist + PY + 40) {
      const Z = zoneAt(nextDecor), type = pick(Z.dec);
      decor.push({ z: nextDecor, side: Z.sea ? 1 : Math.random() < 0.5 ? -1 : 1, type, off: type === 6 ? rand(3, 6) : rand(10, 30), c: (Math.random() * 4) | 0 });
      nextDecor += type === 6 ? rand(26, 34) : rand(20, 40);
    }
    while (decor.length && decor[0].z < dist - (ARC_H - PY) - 40) decor.shift();
  }
  const laneFree = (f, z, gap) => {
    for (const c of cars) if ((Math.abs(c.f - f) < 0.35 || Math.abs(c.tf - f) < 0.35) && Math.abs(c.z - z) < gap) return false;
    return true;
  };
  const nearCount = (z, r) => { let n = 0; for (const c of cars) if (Math.abs(c.z - z) < r) n++; return n; };
  function spawnCar() {
    const Z = zoneAt(dist + PY);
    const ty = Math.random() < 0.08 + stage * 0.025 + (Z.trucks || 0) ? TRUCK : pick(TYPES);
    const z = dist + PY - TOP + ty.h + 6;
    if (nearCount(z, 70) >= 2) return; // en az bir şerit hep açık
    const lane = (Math.random() * 3) | 0, f = LANES[lane];
    if (!laneFree(f, z, 64)) return;
    const v = ty.truck ? 55 + stage * 5 : rand(75, 120) + stage * 8;
    const swc = stage < 3 ? 0.15 : Math.min(0.75, 0.2 + stage * 0.08); // 3. bölümden itibaren sık şerit değiştirme
    cars.push({ z, f, tf: f, v, ty, sw: !ty.truck && Math.random() < swc ? rand(0.6, 2) : -1, ag: stage >= 4 && Math.random() < 0.5, sx: 0, sy: -40 });
  }
  function spawnBarrier() {
    const z = dist + PY - TOP + 10;
    if (nearCount(z, 80) >= 2) return false;
    const s = (Math.random() * 3) | 0;
    for (let i = 0; i < 3; i++) {
      const f = LANES[(s + i) % 3];
      if (laneFree(f, z, 110)) { cars.push({ z, f, tf: f, v: 0, ty: BARR, sw: -1, ag: false, sx: 0, sy: -40 }); return true; }
    }
    return false;
  }
  function spawnItem(kind) {
    const z = dist + PY - TOP + 12, s = (Math.random() * 3) | 0;
    for (let i = 0; i < 3; i++) {
      const f = LANES[(s + i) % 3];
      if (laneFree(f, z, 40)) { items.push({ z, f, kind, used: false }); return; }
    }
  }
  function crash(side) {
    crashT = 0.9; invT = 1.9; spd *= 0.3; shakeT = 0.35; flashT = 0.12; vx = side * 110; slipT = 0;
    if (stage >= 3) fuel = Math.max(0, fuel - (2 + stage)); // ileri bölümlerde kaza yakıt da yakar
    for (let i = 0; i < 16; i++) fx.spark(px, PY + 8, rand(-70, 70), rand(-90, 30), rand(0.3, 0.7), pick(SPARK));
    Sound.noise(0, 0.5, 0.14, 700, 0.7, "lowpass", 120);
    Sound.tone(320, 0, 0.45, "square", 0.04, 60);
  }

  reset();
  g.update = (dt) => {
    if (g.over) { if (hit("a") || hit("start")) reset(); return; }
    flashT -= dt; shakeT -= dt; bannerT -= dt; goT -= dt;
    if (state === 0) { // HAZIR? 3-2-1
      readyT -= dt;
      const n = Math.ceil(readyT);
      if (n !== lastN && n > 0) { lastN = n; Sound.tone(440, 0, 0.12, "square", 0.05); }
      if (readyT <= 0) { state = 1; goT = 0.8; Sound.tone(880, 0, 0.35, "square", 0.05); }
      return;
    }
    crashT -= dt; invT -= dt; slipT -= dt;
    const ctl = state === 1 && crashT <= 0;
    road(dist + 8);
    const pf = (px - rc) / rh; plane = pf < -0.31 ? 0 : pf > 0.31 ? 2 : 1;
    const off = Math.abs(px - rc) > rh + 2;
    const maxS = maxSpd(), Zp = zoneAt(dist);
    if (ctl && pad.up) spd += 120 * (1 - 0.55 * spd / maxS) * dt;
    else if (ctl && pad.down) spd -= 230 * dt;
    else spd -= 22 * dt;
    if (state === 2) spd -= 90 * dt;
    if (off && spd > 60) spd -= 260 * dt; // çimde ağır yavaşlama
    spd = clamp(spd, 0, maxS);
    // direksiyon: ataletli yanal hız (yağda direksiyon tutmaz, yağmurda yol kaygan)
    const dir = ctl && slipT <= 0 ? (pad.left ? -1 : 0) + (pad.right ? 1 : 0) : 0;
    if (dir) vx += dir * 520 * dt;
    vx -= vx * Math.min(1, (slipT > 0 ? 0.8 : Zp.rain ? (dir ? 2 : 3.5) : (dir ? 3 : 7)) * dt);
    vx = clamp(vx, -120, 120);
    px += vx * (crashT > 0 ? 1 : Math.min(1, 0.25 + spd / 90)) * dt;
    px = clamp(px, Math.max(6, rc - rh - 34), Math.min(250, rc + rh + 34));
    dist += spd * dt;

    const st = 1 + Math.floor(dist / L);
    if (st > stage) { stage = st; bannerT = 3; fuel = Math.min(100, fuel + 15); bonus += 1000; Sound.fanfare(); }
    if (state === 1) {
      fuel -= (2.4 + stage * 0.35) * dt;
      if (fuel < 20) { warnT -= dt; if (warnT <= 0) { warnT = 0.7; Sound.tone(1200, 0, 0.06, "square", 0.03); } }
      if (fuel <= 0) { fuel = 0; state = 2; outT = 1.6; Sound.fall(); }
    } else if (state === 2) {
      outT -= dt;
      if (outT <= 0) { g.over = true; hiSet(hiKey, score()); hi = Math.max(hi, score()); return; }
    }
    engT -= dt;
    if (engT <= 0) { engT = 0.13; if (state === 1) Sound.tone(48 + spd * 0.55, 0, 0.12, "sawtooth", off ? 0.02 : 0.012); }

    if (state === 1) {
      if (dist >= nextCar) { spawnCar(); nextCar = dist + rand(0.7, 1.3) * Math.max(38, 150 - stage * 20); }
      if (dist >= nextFuel) { spawnItem(0); nextFuel = dist + rand(950, 1350) + stage * 110; }
      if (dist >= nextCoin) { spawnItem(1); nextCoin = dist + rand(500, 900); }
      if (stage >= 2 && dist >= nextOil) { spawnItem(2); nextOil = dist + Math.max(320, rand(900, 1400) - stage * 70); }
      if (stage >= 4 && dist >= nextBar) nextBar = dist + (spawnBarrier() ? Math.max(420, rand(1500, 2100) - stage * 110) : 60);
    }
    updDecor();

    // trafik: öndeki yavaş araca yetişen yavaşlar; bariyere yaklaşan şerit değiştirir
    for (const a of cars) {
      if (a.ty.stat) continue;
      for (const b of cars) {
        if (a === b || b.z <= a.z || Math.abs(a.f - b.f) >= 0.35) continue;
        const gap = b.z - b.ty.h - a.z;
        if (b.ty.stat) {
          if (gap < 40 && a.f === a.tf) {
            const li = LANES.indexOf(a.f), nl = li === 1 ? (Math.random() < 0.5 ? 0 : 2) : 1;
            if (li >= 0 && laneFree(LANES[nl], a.z, 30)) a.tf = LANES[nl];
            else if (gap < 12) a.v = 0;
          }
        } else if (gap < 12 && a.v > b.v) a.v = b.v;
      }
    }
    const laneV = Math.min(0.7, 0.38 + stage * 0.03);
    for (let i = cars.length - 1; i >= 0; i--) {
      const c = cars[i], T = c.ty;
      c.z += c.v * dt;
      if (c.f !== c.tf) { const s = laneV * dt; c.f = Math.abs(c.tf - c.f) <= s ? c.tf : c.f + Math.sign(c.tf - c.f) * s; }
      else if (c.sw > 0) {
        c.sw -= dt;
        if (c.sw <= 0) {
          c.sw = stage >= 3 ? rand(1.1, 2.4) : rand(2, 4);
          const li = LANES.indexOf(c.f);
          let nl = li === 0 ? 1 : li === 2 ? 1 : Math.random() < 0.5 ? 0 : 2;
          if (c.ag && plane !== li) nl = li + Math.sign(plane - li); // agresif sürücü oyuncunun şeridine kayar
          if (li >= 0 && c.sy < PY - 50 && c.sy > TOP && laneFree(LANES[nl], c.z, 50)) c.tf = LANES[nl];
        }
      }
      road(c.z - T.h / 2);
      c.sx = rc + c.f * rh; c.sy = PY - (c.z - dist);
      if (c.sy > ARC_H + 30 || c.sy < -160) { cars.splice(i, 1); continue; }
      if (state !== 0 && crashT <= 0 && invT <= 0 && Math.abs(c.sx - px) < (T.w + 10) / 2 - 1 && c.sy + T.h - 1 > PY && c.sy + 1 < PY + 16) {
        crash(px < c.sx ? -1 : 1);
        if (T.stat) { cars.splice(i, 1); continue; }
        c.v += 25; c.z += 4;
      }
    }
    // toplanacaklar ve yağ birikintileri
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      road(it.z); const ix = rc + it.f * rh, iy = PY - (it.z - dist);
      if (iy > ARC_H + 10) { items.splice(i, 1); continue; }
      if (it.kind === 2) {
        if (!it.used && crashT <= 0 && state === 1 && Math.abs(ix - px) < 11 && iy + 8 > PY && iy < PY + 16) {
          it.used = true; slipT = 0.75; spd *= 0.85; vx = (Math.random() < 0.5 ? -1 : 1) * rand(70, 100);
          popup("KAYDIN!", "#b26bff", px, PY - 12);
          Sound.noise(0, 0.4, 0.07, 1800, 0.8, "bandpass", 500);
        }
        continue;
      }
      if (Math.abs(ix - px) < 9 && iy + 8 > PY && iy < PY + 16 && crashT <= 0) {
        items.splice(i, 1);
        if (it.kind === 0) { fuel = Math.min(100, fuel + 20); bonus += 100; popup("+YAKIT", "#3dff7a", ix, iy); Sound.tone(660, 0, 0.08, "square", 0.04); Sound.tone(990, 0.07, 0.12, "square", 0.04); }
        else { bonus += 500; popup("+500", "#ffd23f", ix, iy); Sound.tone(1319, 0, 0.06, "square", 0.04); Sound.tone(1760, 0.06, 0.14, "square", 0.04); }
      }
    }
    fx.update(dt, spd);
  };

  // araba: birkaç dikdörtgen (sprite yerine, çağrı sayısı düşük kalsın)
  function car(x, T, lx, ly, me) {
    const w = T.w, h = T.h;
    if (T.stat) { // turuncu-beyaz bariyer, yanıp sönen lambalar
      x.fillStyle = "#55557a"; x.fillRect(lx + 1, ly + 5, 1, 2); x.fillRect(lx + w - 2, ly + 5, 1, 2);
      x.fillStyle = T.col; x.fillRect(lx, ly + 1, w, 4);
      x.fillStyle = "#f2f2f2"; for (let i = 2; i < w - 1; i += 5) x.fillRect(lx + i, ly + 1, 2, 4);
      if (blinkOn) { x.fillStyle = "#ffd23f"; x.fillRect(lx, ly - 1, 2, 2); x.fillRect(lx + w - 2, ly - 1, 2, 2); }
      return;
    }
    x.fillStyle = "#020205";
    x.fillRect(lx - 1, ly + 2, w + 2, 4); x.fillRect(lx - 1, ly + h - 6, w + 2, 4);
    if (T.truck) {
      x.fillRect(lx - 1, ly + h - 12, w + 2, 4);
      x.fillStyle = T.col; x.fillRect(lx + 1, ly, w - 2, 8);
      x.fillStyle = "#0a0a18"; x.fillRect(lx + 2, ly + 2, w - 4, 3);
      x.fillStyle = "#3a3a5a"; x.fillRect(lx, ly + 9, w, h - 9);
      x.fillStyle = "#55557a"; x.fillRect(lx + 1, ly + 10, w - 2, h - 12);
      x.fillStyle = T.col; x.fillRect(lx + 1, ly + 18, w - 2, 2);
    } else {
      x.fillStyle = T.col; x.fillRect(lx, ly, w, h);
      x.fillStyle = T.dark; x.fillRect(lx + w - 1, ly + 1, 1, h - 2);
      x.fillStyle = "#0a0a18"; x.fillRect(lx + 1, ly + 3, w - 2, 3); x.fillRect(lx + 1, ly + h - 5, w - 2, 2);
      x.fillStyle = T.light; x.fillRect(lx + 2, ly + 6, w - 4, h - 11);
    }
    x.fillStyle = me ? "#fff3b0" : "#ffffff"; x.fillRect(lx + 1, ly, 2, 1); x.fillRect(lx + w - 3, ly, 2, 1);
    x.fillStyle = "#ff2040"; x.fillRect(lx + 1, ly + h - 1, 2, 1); x.fillRect(lx + w - 3, ly + h - 1, 2, 1);
  }

  function drawDecor(x, d, bx, y, t) {
    switch (d.type) {
      case 0: // ağaç
        x.fillStyle = "#3a2618"; x.fillRect(bx - 1, y - 3, 2, 3);
        x.fillStyle = "#0f3a22"; x.fillRect(bx - 5, y - 10, 10, 7); x.fillRect(bx - 3, y - 13, 6, 3);
        x.fillStyle = "#1d5a34"; x.fillRect(bx - 3, y - 9, 3, 3);
        break;
      case 1: { // sokak lambası
        const lx = d.side < 0 ? bx + 5 : bx - 5;
        x.fillStyle = POOL; x.fillRect(lx - 11, y - 19, 22, 14); x.fillRect(lx - 6, y - 16, 12, 8);
        x.fillStyle = "#55557a"; x.fillRect(bx, y - 14, 1, 14); x.fillRect(Math.min(bx, lx), y - 14, 6, 1);
        x.fillStyle = "#ffd23f"; x.fillRect(lx - 1, y - 13, 3, 1);
        break;
      }
      case 2: { // neon tabela
        const col = NEON[d.c];
        x.fillStyle = NEON_GLOW[d.c]; x.fillRect(bx - 10, y - 18, 20, 14);
        x.fillStyle = "#55557a"; x.fillRect(bx, y - 6, 1, 6);
        x.fillStyle = col; x.fillRect(bx - 8, y - 16, 16, 10);
        x.fillStyle = "#0a0a14"; x.fillRect(bx - 7, y - 15, 14, 8);
        if (((t * 2.5 + d.c) | 0) % 3) { x.fillStyle = col; x.fillRect(bx - 5, y - 13, 2, 4); x.fillRect(bx - 1, y - 13, 2, 4); x.fillRect(bx + 3, y - 13, 2, 4); }
        break;
      }
      case 3: // çalı
        x.fillStyle = "#123a24"; x.fillRect(bx - 3, y - 4, 7, 4); x.fillRect(bx - 2, y - 5, 4, 1);
        break;
      case 4: // palmiye
        x.fillStyle = "#6a4a2a"; x.fillRect(bx, y - 4, 2, 4); x.fillRect(bx + 1, y - 8, 2, 4); x.fillRect(bx + 2, y - 12, 2, 4);
        x.fillStyle = "#1d7a3e"; x.fillRect(bx - 4, y - 15, 14, 2); x.fillRect(bx - 2, y - 17, 10, 2); x.fillRect(bx - 5, y - 13, 3, 2); x.fillRect(bx + 8, y - 13, 3, 2);
        x.fillStyle = "#3dff7a"; x.fillRect(bx + 1, y - 16, 4, 1);
        break;
      case 6: { // tünel duvar lambası
        const lx = d.side < 0 ? bx + 3 : bx - 3;
        x.fillStyle = TLAMP; x.fillRect(lx - 8, y - 8, 16, 12);
        x.fillStyle = "#3a3a48"; x.fillRect(lx - 2, y - 3, 4, 3);
        x.fillStyle = "#ff8a3d"; x.fillRect(lx - 1, y - 2, 2, 1);
        break;
      }
      case 7: // çam
        x.fillStyle = "#3a2618"; x.fillRect(bx - 1, y - 2, 2, 2);
        x.fillStyle = "#0d2e24"; x.fillRect(bx - 5, y - 6, 10, 4); x.fillRect(bx - 4, y - 10, 8, 4); x.fillRect(bx - 2, y - 14, 4, 4);
        x.fillStyle = "#c8d8e8"; x.fillRect(bx - 1, y - 15, 2, 2);
        break;
      case 8: // kaya
        x.fillStyle = "#2e333d"; x.fillRect(bx - 5, y - 5, 10, 5); x.fillRect(bx - 3, y - 7, 6, 2);
        x.fillStyle = "#4a5160"; x.fillRect(bx - 3, y - 6, 3, 2);
        break;
      case 9: { // sunucu dolabı, yanıp sönen ledler
        x.fillStyle = "#1a1a2e"; x.fillRect(bx - 5, y - 16, 10, 16);
        x.fillStyle = "#2a2a55"; x.fillRect(bx - 4, y - 15, 8, 1); x.fillRect(bx - 4, y - 10, 8, 1); x.fillRect(bx - 4, y - 5, 8, 1);
        const k = ((t * 5 + d.c * 3) | 0);
        x.fillStyle = k % 3 ? "#3dff7a" : "#0a3a1a"; x.fillRect(bx - 3, y - 13, 1, 1); x.fillRect(bx + 1, y - 8, 1, 1);
        x.fillStyle = k % 4 ? "#18e0ff" : "#ff4d6d"; x.fillRect(bx - 1, y - 13, 1, 1); x.fillRect(bx - 3, y - 3, 1, 1);
        break;
      }
      case 10: // otoyol tabelası
        x.fillStyle = "#55557a"; x.fillRect(bx - 6, y - 6, 1, 6); x.fillRect(bx + 5, y - 6, 1, 6);
        x.fillStyle = "#1f7a4c"; x.fillRect(bx - 9, y - 16, 18, 10);
        x.fillStyle = "#e8f2ea"; x.fillRect(bx - 7, y - 14, 10, 1); x.fillRect(bx - 7, y - 11, 7, 1); x.fillRect(bx + 4, y - 14, 3, 4);
        break;
    }
  }

  g.draw = (x, t) => {
    const Zp = zoneAt(dist);
    blinkOn = ((t * 4) | 0) % 2 === 0;
    x.fillStyle = Zp.g1; x.fillRect(0, 0, ARC_W, ARC_H);
    x.save();
    if (shakeT > 0) shakeWobble(x, t);
    const zLo = dist - (ARC_H - PY) - 16, zHi = dist + PY - TOP + 16;
    for (let s = Math.floor(zLo / 8); s * 8 < zHi; s++) { // zemin (bölüme göre) + kırmızı/beyaz bordür
      const z = s * 8, Z = zoneAt(z + 4); road(z + 4);
      const y = (PY - (z + 8 - dist)) | 0, l = (rc - rh) | 0, r = (rc + rh) | 0;
      x.fillStyle = (((z % 64) + 64) % 64) >= 32 ? Z.g2 : Z.g1; x.fillRect(0, y, ARC_W, 8);
      if (Z.sea) {
        const sr = Math.max(0, l - 16);
        x.fillStyle = SEA; x.fillRect(0, y, sr, 8);
        x.fillStyle = FOAM; x.fillRect(sr, y, 2, 8);
        if (s % 3 === 0) { x.fillStyle = WAVE; x.fillRect(((s * 37) % 40) + 4, y + 3, 7, 1); }
      } else if (Z.tunnel && (((z % 96) + 96) % 96) < 8) { x.fillStyle = RIB; x.fillRect(0, y, l - 6, 8); x.fillRect(r + 6, y, ARC_W, 8); }
      x.fillStyle = s & 1 ? Z.kw : Z.kr;
      x.fillRect(l - 5, y, 6, 8); x.fillRect(r - 1, y, 6, 8);
    }
    for (let y = TOP; y < ARC_H; y += 4) { // yol bantları
      const z = dist + PY - y - 2, Z = zoneAt(z); road(z);
      const l = (rc - rh) | 0, r = (rc + rh) | 0;
      x.fillStyle = Z.ed; x.fillRect(l - 1, y, r - l + 2, 4);
      x.fillStyle = Z.as; x.fillRect(l, y, r - l, 4);
    }
    for (let s = Math.floor(zLo / 32); s * 32 < zHi; s++) {
      const z = s * 32; road(z + 8);
      const y = (PY - (z + 16 - dist)) | 0;
      x.fillStyle = zoneAt(z + 8).dash;
      x.fillRect((rc - rh * 0.31) | 0, y, 2, 14); x.fillRect(((rc + rh * 0.31) | 0) - 1, y, 2, 14);
    }
    // yol kenarı süsleri
    for (const d of decor) {
      road(d.z);
      const bx = (d.side < 0 ? rc - rh - 5 - d.off : rc + rh + 5 + d.off) | 0, y = (PY - (d.z - dist)) | 0;
      if (bx < -12 || bx > ARC_W + 12 || y < TOP - 4 || y > ARC_H + 20) continue;
      drawDecor(x, d, bx, y, t);
    }
    for (const it of items) { // yağ birikintileri (yolun üstünde, her şeyin altında)
      if (it.kind !== 2) continue;
      road(it.z);
      const ix = (rc + it.f * rh) | 0, iy = (PY - (it.z - dist)) | 0;
      x.fillStyle = "#020205"; x.fillRect(ix - 7, iy + 1, 14, 6); x.fillRect(ix - 5, iy, 10, 8);
      x.fillStyle = SHEEN1; x.fillRect(ix - 4, iy + 2, 4, 1);
      x.fillStyle = SHEEN2; x.fillRect(ix + 1, iy + 5, 3, 1);
    }
    for (const it of items) {
      if (it.kind === 2) continue;
      road(it.z);
      const ix = (rc + it.f * rh) | 0, iy = (PY - (it.z - dist)) | 0;
      if (it.kind === 0) {
        x.fillStyle = hexA("#3dff7a", 0.12 + 0.1 * Math.sin(t * 8)); x.fillRect(ix - 6, iy - 2, 13, 13);
        x.fillStyle = "#ff4d6d"; x.fillRect(ix - 3, iy + 1, 7, 8);
        x.fillStyle = "#ffd23f"; x.fillRect(ix - 2, iy, 3, 1); x.fillRect(ix - 1, iy + 3, 3, 3);
      } else {
        const w = 1 + ((Math.abs(Math.sin(t * 6)) * 6) | 0);
        x.fillStyle = "#ffd23f"; x.fillRect(ix - (w >> 1), iy, w, 7);
        x.fillStyle = "#ffffff"; x.fillRect(ix - (w >> 1), iy + 1, 1, 3);
      }
    }
    for (const c of cars) {
      const T = c.ty, lx = (c.sx - T.w / 2) | 0, ly = c.sy | 0;
      if (ly > ARC_H || ly + T.h < TOP) continue;
      if (!T.stat) { x.fillStyle = TAIL; x.fillRect(lx, ly + T.h, T.w, 3); }
      car(x, T, lx, ly, false);
      if (c.f !== c.tf && ((t * 6) | 0) % 2) { x.fillStyle = "#ff8a3d"; x.fillRect(c.tf < c.f ? lx - 2 : lx + T.w + 1, ly + 1, 1, 2); }
    }
    // oyuncu
    const pxi = px | 0;
    if (crashT > 0) {
      x.save(); x.translate(pxi, PY + 8); x.rotate((((crashT * 14) | 0) % 4) * Math.PI / 2);
      car(x, PLAYER, -5, -8, true); x.restore();
    } else if (invT <= 0 || ((t * 16) | 0) % 2) {
      if (state !== 2 || outT > 1) {
        x.fillStyle = CONE;
        for (let i = 0; i < 8; i++) x.fillRect(pxi - 4 - i, PY - 6 - i * 6, 8 + i * 2, 6);
      }
      if (slipT > 0) { x.save(); x.translate(pxi, PY + 8); x.rotate(Math.sin(t * 28) * 0.35); car(x, PLAYER, -5, -8, true); x.restore(); }
      else car(x, PLAYER, pxi - 5, PY, true);
    }
    fx.draw(x);
    x.restore();
    if (Zp.rain) { // yağmur çizgileri + ara sıra şimşek
      x.fillStyle = RAIN;
      for (let i = 0; i < 40; i++) x.fillRect(((i * 53 + t * 40) % ARC_W) | 0, ((i * 97 + t * 320) % ARC_H) | 0, 1, 5);
      if (Math.sin(t * 1.7) * Math.sin(t * 2.9) > 0.985) { x.fillStyle = "rgba(200,220,255,.18)"; x.fillRect(0, 0, ARC_W, ARC_H); }
    }
    if (flashT > 0) { x.fillStyle = "rgba(255,255,255,.5)"; x.fillRect(0, 0, ARC_W, ARC_H); }

    // HUD
    const sc = score();
    x.fillStyle = "#05050c"; x.fillRect(0, 0, ARC_W, TOP);
    x.fillStyle = "#ff3fa4"; x.fillRect(0, TOP - 1, ARC_W, 1);
    pxText(x, "SKOR", 4, 2, "#8a8aa8"); pxText(x, pad6(sc), 40, 2, "#ffffff");
    pxText(x, (dist / 1000).toFixed(1) + "KM", 122, 3, "#18e0ff", 6, "center");
    pxText(x, "REKOR " + pad6(Math.max(hi, sc)), 252, 2, "#ffd23f", 8, "right");
    pxText(x, "HIZ", 4, 12, "#8a8aa8"); pxText(x, String((spd * 1.2) | 0).padStart(3, "0"), 32, 12, "#ffffff");
    pxText(x, "KM/S", 58, 14, "#8a8aa8", 6);
    pxText(x, "YAKIT", 120, 12, "#8a8aa8");
    x.fillStyle = "#2a2a55"; x.fillRect(164, 12, 88, 8);
    x.fillStyle = "#04040a"; x.fillRect(165, 13, 86, 6);
    if (fuel >= 20 || ((t * 4) | 0) % 2) { x.fillStyle = fuel < 20 ? "#ff4d6d" : fuel < 45 ? "#ffd23f" : "#3dff7a"; x.fillRect(165, 13, (86 * fuel / 100) | 0, 6); }
    x.fillStyle = "rgba(5,5,12,.7)"; x.fillRect(0, TOP, 6 + (("B" + stage + " " + Zp.name).length) * 6, 9);
    pxText(x, "B" + stage + " " + Zp.name, 3, TOP + 2, Zp.ed, 6);
    if (state === 1 && fuel < 20 && ((t * 3) | 0) % 2) pxText(x, "YAKIT AZ!", 128, 34, "#ff4d6d", 8, "center");

    if (state === 0) {
      x.fillStyle = "rgba(0,0,0,.6)"; x.fillRect(0, 62, ARC_W, 78);
      pxText(x, "HAZIR?", 128, 70, "#ff3fa4", 16, "center");
      pxText(x, String(Math.max(1, Math.ceil(readyT))), 128, 94, "#ffd23f", 16, "center");
      pxText(x, "BÖLÜM 1 - " + ZONES[0].name, 128, 116, "#18e0ff", 6, "center");
      pxText(x, "^ GAZ", 128, 128, "#8a8aa8", 6, "center");
    } else if (goT > 0) {
      pxText(x, "BAŞLA!", 128, 80, "#3dff7a", 16, "center");
    }
    if (bannerT > 0 && !g.over && ((t * 4) | 0) % 4) {
      const Z = ZONES[(stage - 1) % NZ];
      x.fillStyle = "rgba(0,0,0,.65)"; x.fillRect(0, 58, ARC_W, 60);
      pxText(x, "BÖLÜM " + stage, 128, 62, "#18e0ff", 16, "center");
      pxText(x, Z.name, 128, 82, Z.ed, 8, "center");
      pxText(x, RACE_TIPS[stage] || "HIZ ARTIYOR", 128, 95, "#ff4d6d", 6, "center");
      pxText(x, "+YAKIT  +1000", 128, 106, "#ffd23f", 6, "center");
    }
    if (g.over) arcGameOver(x, t, 56, 80, [["YAKIT BİTTİ", 64, "#ff4d6d", 16], ["SKOR " + pad6(sc), 88], [(dist / 1000).toFixed(1) + " KM  BÖLÜM " + stage, 100, "#18e0ff"]], 118);
  };

  // test kancası: g._test.stage(n) n. bölümün hemen öncesine ışınlar; g._test.info() durum özeti
  g._test = {
    stage(n) {
      reset();
      state = 1; readyT = 0; goT = 0; fuel = 100;
      dist = Math.max(0, (n - 1) * L - 250); stage = Math.max(1, n - 1);
      spd = maxSpd(); nextCar = dist + 40; nextFuel = dist + 500; nextCoin = dist + 250; nextOil = dist + 300; nextBar = dist + 450;
      nextDecor = dist - 80; decor.length = 0; updDecor();
      road(dist + 8); px = rc;
    },
    info: () => ({ stage, zone: zoneAt(dist).name, dist: Math.round(dist), spd: Math.round(spd), maxS: maxSpd(), fuel: Math.round(fuel), cars: cars.length, items: items.length, over: g.over, bars: cars.filter((c) => c.ty.stat && c.sy > 40 && c.sy < 130).length }),
  };
  return g;
}

/* ── Bug İstilası (uzay atıcı) ── */
// Sprite'ı yatay şeritlere çevir; tarayıcıda OffscreenCanvas'a bir kez çiz (her karede tek drawImage)
function SHOOT_bake(rows, pal) {
  const w = rows[0].length, h = rows.length, runs = [];
  for (let r = 0; r < h; r++) {
    let c = 0;
    while (c < w) {
      const ch = rows[r][c];
      if (ch === ".") { c++; continue; }
      let e = c; while (e < w && rows[r][e] === ch) e++;
      runs.push([pal[ch], c, r, e - c]); c = e;
    }
  }
  let img = null;
  if (typeof OffscreenCanvas !== "undefined") {
    try {
      img = new OffscreenCanvas(w, h); const c = img.getContext("2d");
      for (const [col, rx, ry, len] of runs) { c.fillStyle = col; c.fillRect(rx, ry, len, 1); }
    } catch (e) { img = null; }
  }
  return { w, h, img, runs };
}
function SHOOT_put(x, s, px, py) {
  px |= 0; py |= 0;
  if (s.img) { x.drawImage(s.img, px, py); return; }
  for (const [col, rx, ry, len] of s.runs) { x.fillStyle = col; x.fillRect(px + rx, py + ry, len, 1); }
}
// Sol yarıdan simetrik sprite üret
const SHOOT_mirror = (rows) => rows.map((r) => r + [...r].reverse().join(""));

function ShooterGame(hiKey) {
  const COLS = 8, ROWS = 5, SX = 16, SY = 13, EW = 11, EH = 8, PY = 168, PW = 13, GROUND = 179, BOSS_EVERY = 4;
  const CY = "#18e0ff", PK = "#ff3fa4", YE = "#ffd23f", GR = "#3dff7a", RD = "#ff4d6d", OR = "#ff8a3d", PU = "#b26bff", ARM = "#9aa4c8", SLIME = "#b6ff3d";
  // Üç böcek türü: güve (40), örümcek (20), böcek (10) — iki kare kanat/bacak animasyonu
  const SPR_ROWS = [
    [["....a.a....", "BB..BBB..BB", "BBB.BwB.BBB", "BBBBBBBBBBB", ".BBBBdBBBB.", "..B.BBB.B..", ".....B.....", "..........."],
     ["....a.a....", "....BBB....", "BB..BwB..BB", "BBBBBBBBBBB", "BBBBBdBBBBB", "B.B.BBB.B.B", ".....B.....", "..........."]],
    [["...BBBBB...", "..BwBBBwB..", "B.BBBBBBB.B", ".BBdBBBdBB.", "..BBBBBBB..", ".B.B...B.B.", "B...B.B...B", "..........."],
     ["...BBBBB...", "..BwBBBwB..", "..BBBBBBB..", "BBBdBBBdBBB", "..BBBBBBB..", "..B.B.B.B..", ".B..B.B..B.", "..........."]],
    [["..a.....a..", "...a...a...", "..BBBBBBB..", ".BBwBBBwBB.", "BBBBBBBBBBB", "B.BdBdBdB.B", "..B.....B..", ".B.......B."],
     ["..a.....a..", "...a...a...", "..BBBBBBB..", ".BBwBBBwBB.", "BBBBBBBBBBB", ".BBdBdBdBB.", "B.B.....B.B", "..B.....B.."]],
  ];
  const TYPE_COL = [YE, PK, GR], TYPE_PTS = [40, 20, 10], ROW_TYPE = [0, 1, 1, 2, 2];
  const SHIP_ROWS = ["......C......", ".....CCC.....", "..CCCCCCCCC..", ".CCKKKKKKKCC.", ".CCKGKGGKKCC.", ".CCKKKKKKKCC.", "CCCCCCCCCCCCC", "CC.C.....C.CC"];
  const DISK_ROWS = ["....PPPPPP....", "..PPWWWWWWPP..", ".PPPPPPPPPPPP.", "PPKPPKPPKPPKPP", ".PPPPPPPPPPPP.", "...PP....PP..."];
  const LIFE_ROWS = ["...C...", "..CCC..", "CCCCCCC", "C.....C"];
  const SHIELD_MASK = ["..######..", ".########.", "##########", "##########", "###....###", "##......##"];
  const SHC = 2, SHN = SHIELD_MASK[0].length, SHR = SHIELD_MASK.length, SHW = SHN * SHC, SHH = SHR * SHC; // hücre boyu, sütun/satır, piksel boyutu
  // Boss'lar: DEV BUG (dev kırmızı böcek) ve BELLEK SIZINTISI (damlayan, kendini onaran RAM modülü)
  const BOSS_ROWS = [
    SHOOT_mirror(["....a.........", ".....a........", "......a...GGGG", ".......GGGGGGG", "......GGGGGGGG", ".....GGwwGGGGG", "....GGGwkGGGGG",
      "...GGGGGGGGGGG", "L.GGGDDGGGDDGG", ".LGGGGGGGGGGGG", "..LGDDGGGDDGGG", ".L.GGGGGGGGGGG", "L..GGDDGGGDDGG", "..L.GGGGGGGGGG",
      ".L...GGGGGGGGG", "L.....GGGGGGGm", "..........mm.."]),
    SHOOT_mirror(["........SSSSSS", "......SSSSSSSS", ".....SS.SSSSSS", ".PPPPPPPPPPPPP", "PPPPPPPPPPPPPP", "PPKKKPKKKPKKww",
      "PPKKKPKKKPKwEE", "PPKKKPKKKPKwEE", "PPKKKPKKKPKKww", "PPPPPPPPPPPPPP", "PYPYPYPYPYPYPY", "PYPYPYPYPYPYPY",
      ".S....S.....S.", ".S....S.......", "......S......."]),
  ];
  const BOSS_PAL = [
    { G: RD, D: "#a01830", w: "#ffffff", k: "#111111", a: "#8a8aa8", L: "#55557a", m: YE },
    { P: "#1a6a3a", K: "#14141c", Y: YE, S: SLIME, w: "#ffffff", E: RD },
  ];
  const BOSS_NAME = ["DEV BUG", "BELLEK SIZINTISI"];
  const MARCH = [98, 87, 78, 73]; // 4 notalık bas yürüyüşü
  const g = { over: false, hint: "← → hareket · Boşluk / ↑ ateş · Esc menü" };
  let SPR, SPR_ARM, SHIP, DISK, LIFE, BOSS_SPR, BOSS_HIT;
  let score, lives, wave, en, fx, fy, dir, dropNext, stepT, noteAcc, noteI, anim, shots, ebul, shields;
  let px, fireCd, deadT, invT, flashT, bannerT, diveT, shootT, ufo, ufoT, overT, boss, god = false;
  const efx = ArcFx({ max: 160, grav: 60, rise: 12, big: 0.4 });
  const stars = [];
  for (let i = 0; i < 48; i++) stars.push({ x: rand(0, ARC_W), y: rand(0, ARC_H), l: (Math.random() * 3) | 0 });

  // Zorluk çarpanı: eski 1 + 0.14/dalga → yeni 1 + 0.22/dalga (üst sınır 3.2)
  const spd = () => Math.min(3.2, 1 + (wave - 1) * 0.22);
  const isBoss = (w) => w % BOSS_EVERY === 0;
  const slotX = (e) => fx + e.c * SX, slotY = (e) => fy + e.r * SY;
  function bake() {
    if (SPR) return;
    SPR = SPR_ROWS.map((fr, i) => fr.map((rows) => SHOOT_bake(rows, { B: TYPE_COL[i], d: shade(TYPE_COL[i], 0.45), w: "#ffffff", a: "#8a8aa8" })));
    SPR_ARM = SPR_ROWS.map((fr, i) => fr.map((rows) => SHOOT_bake(rows, { B: ARM, d: TYPE_COL[i], w: "#ffffff", a: "#8a8aa8" })));
    SHIP = SHOOT_bake(SHIP_ROWS, { C: CY, K: "#06202a", G: GR });
    DISK = SHOOT_bake(DISK_ROWS, { P: PU, W: "#ffffff", K: "#2a1050" });
    LIFE = SHOOT_bake(LIFE_ROWS, { C: CY });
    BOSS_SPR = BOSS_ROWS.map((rows, i) => SHOOT_bake(rows, BOSS_PAL[i]));
    const white = new Proxy({}, { get: () => "#ffffff" });
    BOSS_HIT = BOSS_ROWS.map((rows) => SHOOT_bake(rows, white));
  }
  function setupWave() {
    en = []; boss = null;
    if (isBoss(wave)) {
      const lvl = (wave / BOSS_EVERY) | 0, kind = (lvl - 1) % 2, hp = (kind ? 28 : 24) + lvl * 8;
      boss = { kind, lvl, w: BOSS_SPR[kind].w, h: BOSS_SPR[kind].h, x: 114, y: -30, ty: 30, in: 0, hp, max: hp, t: 0, vx: 30 + lvl * 4, fireT: 1.2, spawnT: 4, dripT: 1, hitT: 0, calm: 0, pause: 0 };
      Sound.tone(220, 0, 0.35, "sawtooth", 0.04, 440); Sound.tone(220, 0.4, 0.35, "sawtooth", 0.04, 440);
    } else {
      // ileri dalgalarda üst sıralar zırhlı (2 vuruş)
      const armRows = wave >= 10 ? 3 : wave >= 6 ? 2 : wave >= 3 ? 1 : 0;
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++)
        en.push({ r, c, t: ROW_TYPE[r], alive: true, st: 0, x: 0, y: 0, vx: 0, vy: 0, fire: 0, hp: r < armRows ? 2 : 1, m: 0 });
    }
    fx = 64; fy = 26 + Math.min(wave - 1, 6) * 5; dir = 1; dropNext = false; stepT = 0.3; noteAcc = 0; anim = 0;
    for (const e of en) { e.x = slotX(e); e.y = slotY(e); }
    shields = (boss ? [] : [32, 96, 160, 224]).map((cx) => ({ x: cx - SHW / 2, y: 146, cells: SHIELD_MASK.join("").split("").map((ch) => (ch === "#" ? 1 : 0)) }));
    shots = []; ebul = []; ufo = null; ufoT = rand(12, 20);
    bannerT = boss ? 2.6 : 1.8; diveT = rand(2, 3.5); shootT = 1.0;
  }
  function reset() {
    bake();
    score = 0; lives = 3; wave = 1; noteI = 0; efx.clear();
    px = 122; fireCd = 0; deadT = 0; invT = 0; flashT = 0; overT = 0; g.over = false;
    setupWave();
  }
  function end() { g.over = true; overT = 0; hiSet(hiKey, score); Sound.fall(); }
  function burst(x0, y0, col, n, sp) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), v = rand(sp * 0.3, sp);
      efx.spark(x0, y0, Math.cos(a) * v, Math.sin(a) * v, rand(0.3, 0.7), Math.random() < 0.3 ? "#ffffff" : col);
    }
  }
  function killEnemy(e) {
    e.alive = false;
    const pts = TYPE_PTS[e.t] * (e.st ? 2 : 1);
    score += pts;
    if (e.st) efx.pop(e.x + 5, e.y, String(pts), YE, 0.8);
    burst(e.x + 5, e.y + 4, TYPE_COL[e.t], 10, 60);
    Sound.noise(0, 0.12, 0.05, 2200, 1.2, "bandpass", 500);
  }
  function killPlayer() {
    if (god) return;
    lives--; deadT = 1.4; flashT = 0.25; shots = [];
    burst(px + 6, PY + 4, CY, 28, 80); burst(px + 6, PY + 4, YE, 10, 50);
    Sound.noise(0, 0.6, 0.08, 900, 0.7, "lowpass", 120); Sound.tone(440, 0, 0.5, "sawtooth", 0.04, 60);
  }
  function killBoss() {
    const b = boss, pts = 2000 * b.lvl, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    score += pts; boss = null; flashT = 0.3;
    for (let i = 0; i < 4; i++) burst(cx + rand(-10, 10), cy + rand(-6, 6), i % 2 ? YE : b.kind ? SLIME : RD, 18, 90);
    efx.pop(cx, cy - 8, String(pts), YE, 1.6);
    if (lives < 5) { lives++; efx.pop(cx, cy + 4, "+1 CAN", CY, 1.6); }
    for (const e of en) if (e.alive) { e.alive = false; burst(e.x + 5, e.y + 4, TYPE_COL[e.t], 6, 40); }
    ebul = [];
    Sound.noise(0, 0.9, 0.1, 600, 0.6, "lowpass", 80); Sound.fanfare();
  }
  // Güvenlik duvarı: x sütununda [y0,y1] aralığındaki ilk dolu bloğu sil
  function shieldHit(x, y0, y1, down) {
    for (const s of shields) {
      if (x < s.x || x >= s.x + SHW || y1 < s.y || y0 >= s.y + SHH) continue;
      const c = ((x - s.x) / SHC) | 0, ra = clamp(((y0 - s.y) / SHC) | 0, 0, SHR - 1), rb = clamp(((y1 - s.y) / SHC) | 0, 0, SHR - 1);
      for (let k = 0; k <= rb - ra; k++) {
        const r = down ? ra + k : rb - k;
        if (s.cells[r * SHN + c]) {
          s.cells[r * SHN + c] = 0;
          const nc = c + (Math.random() < 0.5 ? -1 : 1), nr = r + (down ? 1 : -1);
          if (Math.random() < 0.6 && nc >= 0 && nc < SHN) s.cells[r * SHN + nc] = 0;
          if (Math.random() < 0.4 && nr >= 0 && nr < SHR) s.cells[nr * SHN + c] = 0;
          burst(s.x + c * SHC + SHC / 2, s.y + r * SHC + SHC / 2, OR, 3, 30);
          return true;
        }
      }
    }
    return false;
  }
  function shieldErase(x0, y0, w, h) {
    for (const s of shields) {
      if (x0 + w <= s.x || x0 >= s.x + SHW || y0 + h <= s.y || y0 >= s.y + SHH) continue;
      for (let i = 0; i < SHN * SHR; i++) {
        const cx = s.x + (i % SHN) * SHC, cy = s.y + ((i / SHN) | 0) * SHC;
        if (cx + SHC > x0 && cx < x0 + w && cy + SHC > y0 && cy < y0 + h) s.cells[i] = 0;
      }
    }
  }
  function formationStep() {
    let minC = COLS, maxC = -1;
    for (const e of en) if (e.alive && !e.m) { minC = Math.min(minC, e.c); maxC = Math.max(maxC, e.c); }
    if (maxC < 0) return;
    if (dropNext) { fy += 6; dir = -dir; dropNext = false; }
    else {
      fx += dir * 2;
      const left = fx + minC * SX, right = fx + maxC * SX + EW;
      if ((dir > 0 && right + 2 > ARC_W - 4) || (dir < 0 && left - 2 < 4)) dropNext = true;
    }
  }
  // mermi hızı: eski min(120, 72+6·dalga) → yeni min(150, 78+8·dalga)
  function enemyFire(x0, y0, vx = 0, v = Math.min(150, 78 + wave * 8), drip = 0) { ebul.push({ x: x0, y: y0, v, vx, drip }); }
  function launchDiver(e) {
    const side = e.x < 128 ? -1 : 1;
    e.st = 1; e.vx = side * 40; e.vy = -55; e.fire = rand(0.3, 0.8);
  }
  function updateBoss(dt) {
    const b = boss;
    b.t += dt; b.hitT -= dt;
    if (b.in < 1 || bannerT > 0) { b.in = Math.min(1, b.in + dt / 1.5); b.y = lerp(-30, b.ty, easeOut(b.in)); return; }
    const rage = b.hp < b.max / 2, canShoot = deadT <= 0;
    if (b.kind === 0) { // DEV BUG: sağa sola koşar, yelpaze ateş eder, yavru böcek salar
      b.pause -= dt;
      if (b.pause <= 0) b.x += b.vx * (rage ? 1.5 : 1) * dt; // ateş ederken kısa duraklar (vuruş fırsatı)
      if (b.x < 4) { b.x = 4; b.vx = Math.abs(b.vx); }
      if (b.x > ARC_W - b.w - 4) { b.x = ARC_W - b.w - 4; b.vx = -Math.abs(b.vx); }
      b.y = b.ty + Math.sin(b.t * 1.3) * 6;
      b.fireT -= dt;
      if (b.fireT <= 0 && canShoot) {
        b.fireT = Math.max(0.6, 1.5 - b.lvl * 0.12) * (rage ? 0.65 : 1);
        const n = rage ? 5 : 3;
        for (let k = 0; k < n; k++) enemyFire(b.x + b.w / 2, b.y + b.h, (k - (n - 1) / 2) * 30, 95 + b.lvl * 8);
        b.pause = rage ? 0.45 : 0.7; Sound.tone(180, 0, 0.12, "square", 0.04, 90);
      }
      b.spawnT -= dt;
      if (b.spawnT <= 0 && canShoot) {
        b.spawnT = rage ? 4.5 : 6.5;
        for (let k = 0; k < 2; k++) {
          const e = { r: 0, c: 0, t: 1 + k, alive: true, st: 0, x: k ? b.x + b.w - 4 : b.x - 7, y: b.y + 6, vx: 0, vy: 0, fire: 0, hp: 1, m: 1 };
          launchDiver(e); e.vx = (k ? 1 : -1) * 50; en.push(e);
        }
        Sound.tone(600, 0, 0.25, "triangle", 0.03, 1200);
      }
    } else { // BELLEK SIZINTISI: süzülür, sürekli damlatır, nişanlı atar, kendini onarır
      b.x = 128 - b.w / 2 + Math.sin(b.t * 0.45) * 85;
      b.y = b.ty + Math.sin(b.t * 0.9) * 5;
      b.dripT -= dt;
      if (b.dripT <= 0 && canShoot) {
        b.dripT = (rage ? 0.22 : 0.34) / (1 + b.lvl * 0.08);
        enemyFire(b.x + rand(3, b.w - 3), b.y + b.h, 0, rand(45, 70), 1);
      }
      b.fireT -= dt;
      if (b.fireT <= 0 && canShoot) {
        b.fireT = rage ? 1.7 : 2.5;
        const cx = b.x + b.w / 2, cy = b.y + b.h, dx = px + 6 - cx, dy = PY - cy, d = Math.hypot(dx, dy) || 1, v = 115 + b.lvl * 6;
        for (let k = -1; k <= 1; k++) { const a = Math.atan2(dy, dx) + k * 0.2; enemyFire(cx, cy, Math.cos(a) * v, Math.sin(a) * v); }
        Sound.tone(300, 0, 0.18, "square", 0.04, 120);
      }
      b.calm += dt;
      if (b.calm > 2 && b.hp < b.max) b.hp = Math.min(b.max, b.hp + (0.6 + b.lvl * 0.15) * dt); // vurulmazsa sızıntı büyür (kendini onarır)
    }
  }

  reset();
  g.update = (dt) => {
    for (const s of stars) { s.y += (6 + s.l * 10) * dt; if (s.y > ARC_H) { s.y -= ARC_H; s.x = rand(0, ARC_W); } }
    efx.update(dt);
    flashT = Math.max(0, flashT - dt);
    if (g.over) { overT += dt; if (overT > 0.4 && (hit("a") || hit("start"))) reset(); return; }

    // Oyuncu
    if (deadT > 0) {
      deadT -= dt;
      if (deadT <= 0) { if (lives <= 0) { end(); return; } px = 122; invT = 1.6; ebul = []; }
    } else {
      const d = (pad.right ? 1 : 0) - (pad.left ? 1 : 0);
      px = clamp(px + d * 95 * dt, 2, ARC_W - PW - 2);
      fireCd -= dt; invT -= dt;
      if ((pad.a || pad.up) && fireCd <= 0 && shots.length < 2) {
        shots.push({ x: (px + 6) | 0, y: PY - 4 }); fireCd = 0.2;
        Sound.tone(1200, 0, 0.07, "square", 0.025, 300);
      }
    }

    const alive = en.filter((e) => e.alive);
    if (bannerT > 0) { bannerT -= dt; if (boss && bannerT < 1.5) updateBoss(dt); } // boss duyuru bitmeden iner (ateş etmez)
    else {
      if (boss) updateBoss(dt);
      else {
        // Formasyon yürüyüşü: kalan böcek azaldıkça hızlanır
        const interval = Math.max(0.016, 0.012 + 0.11 * (alive.length / en.length)) / spd();
        stepT -= dt;
        if (stepT <= 0) {
          stepT = interval; formationStep();
          noteAcc += interval;
          if (noteAcc >= clamp(interval * 4, 0.14, 0.5)) { noteAcc = 0; anim ^= 1; Sound.tone(MARCH[noteI++ % 4], 0, 0.09, "square", 0.04); }
        }
      }
      if (deadT <= 0 && !boss) {
        // Dalış: formasyondan kopup kavisli yolla oyuncuya süzülür; ileri dalgalarda 2-3'lü gruplar
        diveT -= dt;
        let divers = alive.filter((e) => e.st).length;
        if (diveT <= 0) {
          diveT = rand(1.8, 4) / spd();
          const cand = alive.filter((e) => !e.st && !e.m), maxD = Math.min(6, 1 + ((wave * 2 / 3) | 0));
          let grp = wave >= 9 ? 3 : wave >= 5 ? 2 : 1, any = false;
          while (grp-- > 0 && cand.length && divers < maxD) {
            const i = (Math.random() * cand.length) | 0, e = cand[i];
            cand.splice(i, 1); launchDiver(e); divers++; any = true;
          }
          if (any) Sound.tone(600, 0, 0.25, "triangle", 0.03, 1200);
        }
        shootT -= dt;
        if (shootT <= 0) {
          shootT = rand(0.45, 1.1) / spd();
          const shooters = alive.filter((e) => !e.st);
          for (let k = 0; k < (wave >= 7 && Math.random() < 0.35 ? 2 : 1); k++) {
            const col = pick(shooters);
            if (col && ebul.length < Math.min(9, 2 + wave)) {
              let low = col; for (const e of alive) if (!e.st && e.c === col.c && e.r > low.r) low = e;
              enemyFire(low.x + 5, low.y + EH);
            }
          }
        }
        ufoT -= dt;
        if (ufoT <= 0 && !ufo) {
          const fromL = Math.random() < 0.5;
          ufo = { x: fromL ? -14 : ARC_W, v: fromL ? 45 : -45 }; ufoT = rand(15, 25);
          Sound.tone(500, 0, 0.3, "sine", 0.03, 900);
        }
      }
    }
    if (ufo) { ufo.x += ufo.v * dt; if (ufo.x < -16 || ufo.x > ARC_W + 2) ufo = null; }

    // Böcek konumları (dalışçılar ileri dalgalarda daha hızlı ve isabetli)
    const s = spd(), acc = Math.min(150, 95 + wave * 5), vxMax = Math.min(110, 70 + wave * 3), fireK = Math.min(2, Math.sqrt(s));
    for (const e of alive) {
      if (e.st === 0) { e.x = slotX(e); e.y = slotY(e); }
      else if (e.st === 1) {
        e.vy = Math.min(e.vy + 130 * dt, Math.min(170, 85 * s));
        const tx = deadT > 0 ? e.x : px + 1;
        e.vx = clamp(e.vx + Math.sign(tx - e.x) * acc * dt, -vxMax, vxMax);
        e.x = clamp(e.x + e.vx * dt, 0, ARC_W - EW); e.y += e.vy * dt;
        e.fire -= dt;
        if (e.fire <= 0 && e.y > 30 && e.y < 125 && deadT <= 0) { enemyFire(e.x + 5, e.y + EH); e.fire = rand(0.6, 1.2) / fireK; }
        if (e.y > ARC_H + 4) { if (e.m) e.alive = false; else { e.y = -12; e.st = 2; } }
        shieldErase(e.x, e.y, EW, EH);
      } else {
        const dx = slotX(e) - e.x, dy = slotY(e) - e.y, d = Math.hypot(dx, dy), v = 80 * dt;
        if (d <= v + 0.5) { e.st = 0; e.x = slotX(e); e.y = slotY(e); } else { e.x += (dx / d) * v; e.y += (dy / d) * v; }
      }
      if (e.st === 0 && e.y + EH > 146) shieldErase(e.x, e.y, EW, EH);
      if (e.st === 0 && e.y + EH >= PY && deadT <= 0 && lives > 0 && !god) { lives = 1; killPlayer(); } // istila tabana ulaştı
    }

    // Oyuncu mermileri
    for (const sh of shots) {
      const y0 = sh.y; sh.y -= 190 * dt;
      if (sh.y < 14) { sh.dead = true; continue; }
      if (shieldHit(sh.x, sh.y, y0 + 4, false)) { sh.dead = true; continue; }
      for (const e of alive) if (e.alive && sh.x >= e.x && sh.x < e.x + EW && sh.y < e.y + EH && y0 + 4 > e.y) {
        if (e.hp > 1) { e.hp--; burst(e.x + 5, e.y + 4, ARM, 4, 40); Sound.tone(1800, 0, 0.04, "square", 0.03); }
        else killEnemy(e);
        sh.dead = true; break;
      }
      if (!sh.dead && boss && boss.in >= 1 && sh.x >= boss.x && sh.x < boss.x + boss.w && sh.y < boss.y + boss.h && y0 + 4 > boss.y) {
        sh.dead = true; boss.hp -= 1; boss.hitT = 0.06; boss.calm = 0; score += 5;
        burst(sh.x, sh.y, boss.kind ? SLIME : RD, 3, 40); Sound.tone(900, 0, 0.03, "square", 0.02);
        if (boss.hp <= 0) killBoss();
      }
      if (!sh.dead && ufo && sh.x >= ufo.x && sh.x < ufo.x + 14 && sh.y < 24 && y0 + 4 > 17) {
        const pts = pick([50, 100, 150, 300]); score += pts; sh.dead = true;
        efx.pop(ufo.x + 7, 18, String(pts), PU, 1.2);
        burst(ufo.x + 7, 20, PU, 16, 60); ufo = null;
        [880, 1175, 1568].forEach((f, i) => Sound.tone(f, i * 0.06, 0.1, "square", 0.035));
      }
    }
    shots = shots.filter((sh) => !sh.dead);

    // Düşman mermileri
    const pAlive = deadT <= 0;
    for (const b of ebul) {
      const y0 = b.y; b.y += b.v * dt; b.x += b.vx * dt;
      if (b.y > GROUND || b.x < -4 || b.x > ARC_W + 4) { b.dead = true; continue; }
      if (shieldHit(b.x, y0, b.y + 4, true)) { b.dead = true; continue; }
      if (pAlive && invT <= 0 && b.x >= px + 1 && b.x < px + PW - 1 && b.y + 4 > PY + 2 && b.y < PY + 8) { b.dead = true; killPlayer(); }
    }
    ebul = ebul.filter((b) => !b.dead);
    if (deadT <= 0 && invT <= 0) for (const e of alive) {
      if (e.alive && e.st && e.x + EW > px + 2 && e.x < px + PW - 2 && e.y + EH > PY + 2 && e.y < PY + 8) { killEnemy(e); killPlayer(); break; }
    }

    // Dalga temizlendi
    if (!boss && !en.some((e) => e.alive) && deadT <= 0) {
      wave++; setupWave();
      [523, 659, 784, 1047].forEach((f, i) => Sound.tone(f, i * 0.07, 0.1, "square", 0.04));
    }
  };

  g.draw = (x, t) => {
    x.fillStyle = "#05050f"; x.fillRect(0, 0, ARC_W, ARC_H);
    const SC = ["#22224a", "#55557a", "#c8c8ff"];
    for (const s of stars) {
      if (s.l === 2 && ((t * 3 + s.x) | 0) % 5 === 0) continue; // parıltı
      x.fillStyle = SC[s.l]; x.fillRect(s.x | 0, s.y | 0, 1, 1);
    }
    x.fillStyle = "#1a3a2a"; x.fillRect(0, GROUND, ARC_W, 1);
    // Güvenlik duvarları: satır bazında birleşik şeritler
    for (const s of shields) {
      for (let r = 0; r < SHR; r++) {
        x.fillStyle = r === 0 ? "#ffb070" : OR;
        let c = 0;
        while (c < SHN) {
          if (!s.cells[r * SHN + c]) { c++; continue; }
          let e = c; while (e < SHN && s.cells[r * SHN + e]) e++;
          x.fillRect(s.x + c * SHC, s.y + r * SHC, (e - c) * SHC, SHC); c = e;
        }
      }
    }
    if (boss) {
      const b = boss;
      if (b.hp < b.max / 2) { x.fillStyle = hexA(RD, 0.1 + 0.08 * Math.sin(t * 10)); x.fillRect((b.x | 0) - 3, (b.y | 0) - 2, b.w + 6, b.h + 4); }
      SHOOT_put(x, b.hitT > 0 ? BOSS_HIT[b.kind] : BOSS_SPR[b.kind], b.x, b.y);
    }
    for (const e of en) if (e.alive) SHOOT_put(x, (e.hp > 1 ? SPR_ARM : SPR)[e.t][e.st ? ((t * 8) | 0) % 2 : anim], e.x, e.y);
    if (ufo) SHOOT_put(x, DISK, ufo.x, 17);
    if (deadT <= 0 && !g.over && (invT <= 0 || ((t * 12) | 0) % 2)) SHOOT_put(x, SHIP, px, PY);
    for (const s of shots) { x.fillStyle = "#ffffff"; x.fillRect(s.x, s.y | 0, 1, 4); x.fillStyle = CY; x.fillRect(s.x, (s.y | 0) + 4, 1, 2); }
    for (const b of ebul) {
      const bx = b.x | 0, by = b.y | 0;
      if (b.drip) { x.fillStyle = SLIME; x.fillRect(bx, by, 2, 3); x.fillRect(bx, by - 1, 1, 1); continue; }
      const k = ((b.y / 3) | 0) % 2;
      x.fillStyle = RD; x.fillRect(bx - k, by, 1, 2); x.fillRect(bx - 1 + k, by + 2, 1, 2);
    }
    efx.draw(x);

    // HUD
    x.fillStyle = "#05050f"; x.fillRect(0, 0, ARC_W, 13);
    x.fillStyle = "#1a1a3a"; x.fillRect(0, 13, ARC_W, 1);
    pxText(x, "SKOR", 4, 4, "#8a8aa8", 6); pxText(x, pad6(score), 32, 3, "#ffffff", 8);
    pxText(x, "REKOR", 150, 4, "#8a8aa8", 6); pxText(x, pad6(Math.max(hiGet(hiKey), score)), 186, 3, YE, 8);
    for (let i = 0; i < lives; i++) SHOOT_put(x, LIFE, 4 + i * 10, 183);
    pxText(x, "DALGA " + wave, 252, 183, GR, 6, "right");
    if (boss && boss.in > 0.3) { // boss can çubuğu
      pxText(x, BOSS_NAME[boss.kind], 4, 16, boss.kind ? SLIME : RD, 6);
      x.fillStyle = "#2a2a55"; x.fillRect(132, 16, 120, 6);
      x.fillStyle = "#04040a"; x.fillRect(133, 17, 118, 4);
      x.fillStyle = boss.hp < boss.max / 2 && ((t * 6) | 0) % 2 ? "#ffffff" : boss.kind ? SLIME : RD;
      x.fillRect(133, 17, Math.max(0, (118 * boss.hp / boss.max) | 0), 4);
    }

    if (bannerT > 0 && !g.over) {
      x.fillStyle = "rgba(0,0,0,.6)"; x.fillRect(0, 100, ARC_W, boss ? 44 : 34);
      pxText(x, "DALGA " + wave, 128, 104, YE, 16, "center");
      if (boss) {
        pxText(x, "! BOSS: " + BOSS_NAME[boss.kind] + " !", 128, 124, ((t * 4) | 0) % 2 ? RD : YE, 8, "center");
        pxText(x, boss.kind ? "SIZINTI KENDİNİ ONARIR" : "YAVRULARINA DİKKAT", 128, 135, CY, 6, "center");
      } else if (((t * 3) | 0) % 2) pxText(x, wave === 1 ? "SUNUCUYU KORU!" : wave % BOSS_EVERY === BOSS_EVERY - 1 ? "SIRADA BOSS VAR!" : "HAZIR OL!", 128, 123, CY, 8, "center");
    }
    if (flashT > 0) { x.fillStyle = hexA("#ffffff", flashT * 2); x.fillRect(0, 0, ARC_W, ARC_H); }
    if (g.over) {
      arcGameOver(x, t, 64, 64, [["SUNUCU ÇÖKTÜ", 74, RD, 16], ["SKOR " + pad6(score) + "  DALGA " + wave, 98]], 112);
    }
  };

  // test kancası: g._test.wave(n) n. dalgaya atlar, god(true) ölümsüzlük, info() durum özeti
  g._test = {
    wave(n) { reset(); wave = Math.max(1, n | 0); setupWave(); },
    god(on) { god = !!on; },
    info: () => ({ wave, spd: +spd().toFixed(2), alive: en.filter((e) => e.alive).length, armored: en.filter((e) => e.alive && e.hp > 1).length,
      boss: boss ? { name: BOSS_NAME[boss.kind], hp: Math.round(boss.hp), max: boss.max } : null, ebul: ebul.length, lives, score, over: g.over, px: px | 0, bx: boss ? (boss.x + boss.w / 2) | 0 : -1 }),
  };
  return g;
}

/* ── Duvar Kırıcı (tuğla kırma) ── */
// Tuğla haritaları: küçük harf 1 vuruş, büyük harf 2 vuruş (2. turdan itibaren 3), A zırhlı 3 vuruş,
// M kırılmaz metal, "." boş
const BRK_COLS = 12, BRK_BW = 20, BRK_BH = 8, BRK_X0 = 8, BRK_Y0 = 26;
const BRK_COL = { r: "#ff4d6d", o: "#ff8a3d", y: "#ffd23f", g: "#3dff7a", c: "#18e0ff", b: "#3f7bff", v: "#b26bff", p: "#ff3fa4", a: "#b8c0e0" };
const BRK_DARK = {}, BRK_LIGHT = {};
for (const k in BRK_COL) { BRK_DARK[k] = shade(BRK_COL[k], 0.5); BRK_LIGHT[k] = shade(BRK_COL[k], 1.45); }
const BRK_LEVELS = [
  { name: "GİRİŞ KAPISI", map: ["pppppppppppp", "yyyyyyyyyyyy", "gggggggggggg"] },
  { name: "PROXY KATMANI", map: ["..pppppppp..", ".pyyyyyyyyp.", "pyyggggggyyp", "pyg.cccc.gyp", "pyg.c..c.gyp", "............", "MM........MM"] },
  { name: "ŞİFRELİ ÇEKİRDEK", map: ["yyyyyyyyyyyy", "YrrrrrrrrrrY", "YrMMrrrrMMrY", "YrrrrrrrrrrY", "oooooooooooo", "............", "MMM..MM..MMM"] },
  { name: "KAFES PROTOKOLÜ", map: ["CbCbCbCbCbCb", "bCbCbCbCbCbC", "CbCbCbCbCbCb", "............", "gMgMgMgMgMgM", "GgGgGgGgGgGg", "pppppppppppp"] },
  { name: "SON SAVUNMA", map: ["...vvvvvv...", "..vVVVVVVv..", ".vVrrVVrrVv.", ".vVrrVVrrVv.", ".vVVVVVVVVv.", "..vVpVVpVv..", "...v.vv.v...", "............", "MM...MM...MM"] },
  { name: "VERİ TABLOSU", map: ["CCCCCCCCCCCC", "b.b.b..b.b.b", "g.g.g..g.g.g", "b.b.b..b.b.b", "g.g.g..g.g.g", "oooooooooooo", "............", "...MM..MM..."] },
  { name: "GÜVENLİK DUVARI", map: ["rrRRrrRRrrRR", "OooOOooOOooO", "yAyyAyyAyyAy", "MM..MMMM..MM", "............", "..gggggggg.."] },
  { name: "BELLEK SIZINTISI", map: ["PPv...PPv...", ".PPv...PPv..", "..PPv...PPv.", "...PPv...PPv", "v...PPv...PP", "Mv...PPv...M", "............", "....MMMM...."] },
  { name: "YIĞIN TAŞMASI", map: [".....AA.....", "....yYYy....", "...oOooOo...", "..rRrrrrRr..", ".gGggggggGg.", "cccccccccccc", "M..........M"] },
  { name: "ÖNBELLEK LABİRENTİ", map: ["AbbbbbbbbbbA", "M.cccMMccc.M", "..CCC..CCC..", "MM..M..M..MM", "y.y.y..y.y.y", "............", "...MMMMMM..."] },
  { name: "ANA SUNUCU", map: ["MAAAAAAAAAAM", "MvVVVVVVVVvM", "MvRRrrrrRRvM", "Mvr.AAAA.rvM", "MvrrrrrrrrvM", "M.vvvvvvvv.M", "............", "..M......M.."] },
];
// Güçlendirme kapsülleri
const BRK_PW = {
  G: { name: "GENİŞ", col: "#3dff7a" }, Ç: { name: "ÇOKLU", col: "#18e0ff" }, Y: { name: "YAVAŞ", col: "#ffd23f" },
  L: { name: "LAZER", col: "#ff4d6d" }, "+": { name: "+1 CAN", col: "#ff3fa4" },
};
const BRK_DROP = ["G", "G", "Ç", "Ç", "Y", "Y", "L", "L", "+"];

function BreakoutGame(hiKey) {
  const L = 8, R = 248, TOP = 14, PY = 178, PH = 4, BR = 1.5;
  const g = { over: false, hint: "← → raket · Boşluk / ↑ fırlat · Boşluk lazer · Esc menü" };
  const stars = Array.from({ length: 26 }, (_, i) => ({ x: L + ((i * 97) % 240), y: (i * 53) % 178, s: 3 + (i % 5) * 3 }));
  const FRAME = hexA("#18e0ff", 0.35);
  let bricks, rows, left, balls, caps, lasers, score, lives, lvl, loop, px, pv, pw, wideT, slowT, laserT, sp, readyT, clearT, shakeT, overT, snd;
  const NL = BRK_LEVELS.length;
  const efx = ArcFx({ max: 90, grav: 160, rise: 14, big: 0.3 });
  const li = () => lvl % NL; // tur içindeki bölüm (0..NL-1)
  // Top hızı: ilk bölüm yavaş başlar, bölüm başına +7 başlangıç / +12 tavan, her tur +%25;
  // bölüm içinde saniyede 1+0.3*bölüm artar (B1: 80→125, B11: 150→245)
  const baseSp = () => (80 + li() * 7) * (1 + 0.25 * loop);
  const maxSp = () => Math.min(320, (125 + li() * 12) * (1 + 0.15 * loop));
  const accel = () => (1 + li() * 0.3) * (1 + 0.5 * loop);
  // Raket: B1'de 42 px, bölüm başına ~1.2 px, her tur 4 px küçülür (en az 22)
  const basePw = () => Math.max(22, 42 - Math.round(li() * 1.2) - loop * 4);

  function reset() { score = 0; lives = 3; lvl = 0; loop = 0; px = 128; pv = 0; pw = basePw(); efx.clear(); shakeT = 0; overT = 0; g.over = false; loadLevel(); }
  function loadLevel() {
    const m = BRK_LEVELS[li()].map;
    rows = m.length; bricks = []; left = 0;
    for (let r = 0; r < rows; r++) for (let c = 0; c < BRK_COLS; c++) {
      const ch = m[r][c];
      if (ch === ".") bricks.push(null);
      else if (ch === "M") bricks.push({ metal: true, fl: 0 });
      else { const hp = ch === "A" ? 3 + (loop > 0 ? 1 : 0) : ch === ch.toUpperCase() ? 2 + (loop > 0 ? 1 : 0) : 1; bricks.push({ k: ch.toLowerCase(), hp, max: hp, fl: 0 }); left++; }
    }
    clearT = 0; readyT = 2.4; sp = baseSp(); newLife();
    if (lvl > 0) [440, 554, 659, 880].forEach((f, i) => Sound.tone(f, 0.05 + i * 0.08, i === 3 ? 0.3 : 0.1, "square", 0.04));
  }
  function newLife() {
    balls = [{ x: px, y: PY - BR, dx: 0, dy: -1, stuck: true, off: rand(-8, 8) }];
    caps = []; lasers = []; wideT = 0; slowT = 0; laserT = 0;
  }
  function setDir(b, a) {
    b.dx = Math.sin(a); b.dy = -Math.cos(a);
    if (Math.abs(b.dy) < 0.4) { b.dy = b.dy < 0 ? -0.4 : 0.4; b.dx = (b.dx < 0 ? -1 : 1) * 0.9165; }
  }
  function launch(b) { b.stuck = false; setDir(b, clamp(b.off / (pw / 2), -1, 1) * 0.9 || 0.2); }
  function burst(cx, cy, col, n) {
    for (let i = 0; i < n; i++) efx.spark(cx + rand(-8, 8), cy + rand(-3, 3), rand(-60, 60), rand(-70, 10), rand(0.3, 0.6), col);
  }
  function damage(i) {
    const b = bricks[i];
    const r = (i / BRK_COLS) | 0, c = i % BRK_COLS, cx = BRK_X0 + c * BRK_BW + BRK_BW / 2, cy = BRK_Y0 + r * BRK_BH + BRK_BH / 2;
    b.fl = 0.1;
    if (b.metal) { if (!snd) { snd = 1; Sound.tone(1900, 0, 0.05, "square", 0.02); Sound.noise(0, 0.05, 0.04, 5200, 5); } return; }
    if (--b.hp > 0) { score += 5; burst(cx, cy, BRK_DARK[b.k], 3); if (!snd) { snd = 1; Sound.tone(240, 0, 0.06, "triangle", 0.06); } return; }
    bricks[i] = null; left--; score += 10 * b.max * (1 + loop);
    burst(cx, cy, BRK_COL[b.k], 7);
    if (!snd) { snd = 1; Sound.tone(1100 - r * 70, 0, 0.06, "square", 0.035); }
    if (Math.random() < 0.16 && caps.length < 3) caps.push({ x: cx, y: cy, k: pick(BRK_DROP) });
  }
  // Topun kapladığı hücrelerdeki tuğlalara vur (en fazla 4 hücre)
  function hitBricks(b) {
    const c0 = Math.floor((b.x - BR - BRK_X0) / BRK_BW), c1 = Math.floor((b.x + BR - 0.001 - BRK_X0) / BRK_BW);
    const r0 = Math.floor((b.y - BR - BRK_Y0) / BRK_BH), r1 = Math.floor((b.y + BR - 0.001 - BRK_Y0) / BRK_BH);
    let h = false;
    for (let r = Math.max(0, r0); r <= Math.min(rows - 1, r1); r++)
      for (let c = Math.max(0, c0); c <= Math.min(BRK_COLS - 1, c1); c++) if (bricks[r * BRK_COLS + c]) { damage(r * BRK_COLS + c); h = true; }
    return h;
  }
  function moveBall(b, dist) {
    const n = Math.max(1, Math.ceil(dist / 2)), st = dist / n; // alt adım: tünellemeyi önler
    for (let k = 0; k < n; k++) {
      let o = b.x; b.x += b.dx * st;
      if (hitBricks(b)) { b.x = o; b.dx = -b.dx; }
      else if (b.x - BR < L) { b.x = L + BR; b.dx = Math.abs(b.dx); }
      else if (b.x + BR > R) { b.x = R - BR; b.dx = -Math.abs(b.dx); }
      o = b.y; b.y += b.dy * st;
      if (hitBricks(b)) { b.y = o; b.dy = -b.dy; }
      else if (b.y - BR < TOP) { b.y = TOP + BR; b.dy = Math.abs(b.dy); }
      else if (b.dy > 0 && b.y + BR >= PY && b.y + BR <= PY + PH + 2 && Math.abs(b.x - px) <= pw / 2 + BR) {
        setDir(b, clamp((b.x - px) / (pw / 2), -1, 1) * 1.05 + clamp(pv * 0.0008, -0.15, 0.15));
        b.y = PY - BR; Sound.tone(330, 0, 0.05, "square", 0.035);
      }
      if (b.y > ARC_H + 6) { b.dead = true; return; }
    }
  }
  function catchCap(k) {
    score += 50; efx.pop(px, PY - 10, BRK_PW[k].name, BRK_PW[k].col);
    [784, 1047, 1319].forEach((f, i) => Sound.tone(f, i * 0.05, 0.08, "square", 0.035));
    if (k === "G") wideT = 12;
    else if (k === "Y") slowT = 8;
    else if (k === "L") laserT = 8;
    else if (k === "+") lives = Math.min(6, lives + 1);
    else if (balls.length) {
      const src = balls[0];
      if (src.stuck) launch(src);
      const a = Math.atan2(src.dx, -src.dy);
      for (const d of [-0.5, 0.5]) if (balls.length < 6) { const nb = { x: src.x, y: src.y, dx: 0, dy: -1 }; setDir(nb, a + d); balls.push(nb); }
    }
  }
  reset();

  g._test = { // test kancası: zararsız, oyunda kullanılmaz
    level(n) { lvl = n; loop = Math.floor(n / NL); loadLevel(); },
    clear() { for (let i = 0; i < bricks.length; i++) if (bricks[i] && !bricks[i].metal) { bricks[i].hp = 1; damage(i); } },
    state: () => ({ balls, bricks, rows, left, lvl, loop, sp, px, pw, lives, score, clearT, L, R, TOP, BR, base: baseSp(), max: maxSp(), basePw: basePw() }),
    maxSpeed() { sp = maxSp(); },
    cap(k, cx, cy) { caps.push({ x: cx, y: cy, k }); },
  };

  g.update = (dt) => {
    snd = 0;
    efx.update(dt);
    if (shakeT > 0) shakeT -= dt;
    if (g.over) { overT += dt; if (overT > 0.6 && (hit("a") || hit("start"))) reset(); return; }
    if (clearT > 0) { clearT -= dt; if (clearT <= 0) { lvl++; if (lvl % NL === 0) loop++; loadLevel(); } return; }
    for (const b of bricks) if (b && b.fl > 0) b.fl -= dt;
    if (readyT > 0) readyT -= dt;
    // Raket: hafif ivmeli hareket
    const dir = (pad.right ? 1 : 0) - (pad.left ? 1 : 0);
    if (dir) { if (pv * dir < 0) pv = 0; pv = clamp(pv + dir * 1500 * dt, -210, 210); }
    else { const d = 1800 * dt; pv = Math.abs(pv) <= d ? 0 : pv - Math.sign(pv) * d; }
    if (wideT > 0) wideT -= dt;
    pw += ((wideT > 0 ? basePw() + 16 : basePw()) - pw) * Math.min(1, dt * 10);
    px += pv * dt;
    if (px - pw / 2 < L) { px = L + pw / 2; pv = 0; } else if (px + pw / 2 > R) { px = R - pw / 2; pv = 0; }
    const stuck = balls.some((b) => b.stuck);
    if (stuck && (hit("a") || hit("up"))) { balls.forEach((b) => b.stuck && launch(b)); readyT = 0; Sound.tone(520, 0, 0.06, "square", 0.03, 900); }
    else if (laserT > 0 && hit("a") && lasers.length < 6) {
      lasers.push({ x: px - pw / 2 + 2, y: PY - 4 }, { x: px + pw / 2 - 3, y: PY - 4 });
      Sound.tone(1300, 0, 0.06, "sawtooth", 0.018, 500);
    }
    if (laserT > 0) laserT -= dt;
    if (slowT > 0) slowT -= dt;
    if (!stuck) sp = Math.min(maxSp(), sp + accel() * dt);
    const v = sp * (slowT > 0 ? 0.6 : 1) * dt;
    for (const b of balls) { if (b.stuck) { b.x = px + b.off; b.y = PY - BR; } else moveBall(b, v); }
    balls = balls.filter((b) => !b.dead);
    // Lazer ışınları: 4px adımlarla yukarı
    for (const s of lasers) {
      const n = Math.ceil(260 * dt / 4);
      for (let k = 0; k < n && !s.dead; k++) {
        s.y -= 260 * dt / n;
        const c = Math.floor((s.x - BRK_X0) / BRK_BW), r = Math.floor((s.y - BRK_Y0) / BRK_BH);
        if (s.y < TOP) s.dead = true;
        else if (r >= 0 && r < rows && c >= 0 && c < BRK_COLS && bricks[r * BRK_COLS + c]) { damage(r * BRK_COLS + c); s.dead = true; }
      }
    }
    lasers = lasers.filter((s) => !s.dead);
    for (const cp of caps) {
      cp.y += 45 * dt;
      if (cp.y + 3 >= PY && cp.y - 3 <= PY + PH && Math.abs(cp.x - px) <= pw / 2 + 7) { cp.dead = true; catchCap(cp.k); }
      else if (cp.y > ARC_H + 4) cp.dead = true;
    }
    caps = caps.filter((c) => !c.dead);
    if (!balls.length) {
      lives--; shakeT = 0.4; Sound.fall();
      if (lives <= 0) { g.over = true; overT = 0; hiSet(hiKey, score); } else { sp = baseSp(); newLife(); }
    } else if (left <= 0) {
      score += 100 * (lvl + 1); clearT = 2.4; caps = []; lasers = []; Sound.fanfare();
    }
  };

  const BW = BRK_BW - 1, BH = BRK_BH - 1; // 1 px aralıklı tuğla gövdesi
  const brick = (x, b, bx, by) => {
    if (b.metal) {
      x.fillStyle = b.fl > 0 ? "#ffffff" : "#6a7090"; x.fillRect(bx, by, BW, BH);
      x.fillStyle = "#c8cce0"; x.fillRect(bx, by, BW, 1);
      x.fillStyle = "#2a2e40"; x.fillRect(bx, by + BH - 1, BW, 1); x.fillRect(bx + 2, by + 3, 1, 1); x.fillRect(bx + BW - 3, by + 3, 1, 1);
      return;
    }
    const dmg = b.hp < b.max;
    x.fillStyle = b.fl > 0 ? "#ffffff" : dmg ? BRK_DARK[b.k] : BRK_COL[b.k]; x.fillRect(bx, by, BW, BH);
    x.fillStyle = dmg ? BRK_COL[b.k] : BRK_LIGHT[b.k]; x.fillRect(bx, by, BW, 1);
    x.fillStyle = "rgba(0,0,0,.4)"; x.fillRect(bx, by + BH - 1, BW, 1);
    if (dmg) { x.fillStyle = "#05050c"; x.fillRect(bx + 6, by + 1, 1, 3); x.fillRect(bx + 7, by + 3, 3, 1); x.fillRect(bx + 10, by + 4, 1, 2); x.fillRect(bx + 14, by + 1, 1, 2); }
    else if (b.k === "a") { x.fillStyle = BRK_DARK.a; x.fillRect(bx + 1, by + 2, BW - 2, 3); x.fillStyle = "#ffffff"; x.fillRect(bx + 3, by + 3, 1, 1); x.fillRect(bx + 9, by + 3, 1, 1); x.fillRect(bx + 15, by + 3, 1, 1); }
    else if (b.max > 1) { x.fillStyle = BRK_DARK[b.k]; x.fillRect(bx + 2, by + 2, BW - 4, 3); x.fillStyle = BRK_LIGHT[b.k]; x.fillRect(bx + 4, by + 3, BW - 8, 1); }
    else { x.fillStyle = BRK_DARK[b.k]; x.fillRect(bx + 3, by + 3, 4 + ((bx * 3 + by) % 9), 1); } // kod satırı süsü
  };
  g.draw = (x, t) => {
    x.save();
    if (shakeT > 0) shakeJitter(x);
    x.fillStyle = "#070712"; x.fillRect(-4, -4, ARC_W + 8, ARC_H + 8);
    x.fillStyle = "#0e0e24";
    for (let i = L; i <= R; i += 16) x.fillRect(i, TOP, 1, ARC_H);
    for (let i = TOP + ((t * 6) % 16); i < ARC_H; i += 16) x.fillRect(L, i | 0, R - L, 1);
    for (const s of stars) { x.fillStyle = s.s > 9 ? "#8a8aa8" : "#3a3a66"; x.fillRect(s.x, TOP + ((s.y + t * s.s) % (ARC_H - TOP)) | 0, 1, 1); }
    // Çerçeve
    x.fillStyle = "#2a2a55"; x.fillRect(L - 3, TOP - 2, 3, ARC_H); x.fillRect(R, TOP - 2, 3, ARC_H); x.fillRect(L - 3, TOP - 2, R - L + 6, 2);
    x.fillStyle = FRAME; x.fillRect(L - 1, TOP, 1, ARC_H); x.fillRect(R, TOP, 1, ARC_H); x.fillRect(L, TOP - 1, R - L, 1);
    for (let i = 0; i < bricks.length; i++) if (bricks[i]) brick(x, bricks[i], BRK_X0 + (i % BRK_COLS) * BRK_BW, BRK_Y0 + ((i / BRK_COLS) | 0) * BRK_BH);
    for (const cp of caps) {
      const p = BRK_PW[cp.k], cx = (cp.x - 8) | 0, cy = (cp.y - 3) | 0;
      x.fillStyle = ((t * 6) | 0) % 2 ? p.col : "#ffffff"; x.fillRect(cx + 1, cy - 1, 14, 9); x.fillRect(cx, cy, 16, 7);
      x.fillStyle = p.col; x.fillRect(cx + 1, cy, 14, 7);
      pxText(x, cp.k, cx + 8, cy + 1, "#05050c", 6, "center");
    }
    x.fillStyle = "#ff4d6d";
    for (const s of lasers) x.fillRect(s.x | 0, s.y | 0, 1, 4);
    // Raket
    const pl = (px - pw / 2) | 0, pwi = pw | 0;
    x.fillStyle = "#ff3fa4"; x.fillRect(pl + 2, PY, pwi - 4, PH);
    x.fillStyle = "#ffb3dc"; x.fillRect(pl + 2, PY, pwi - 4, 1);
    x.fillStyle = laserT > 0 ? "#ff4d6d" : "#18e0ff"; x.fillRect(pl, PY + 1, 3, PH - 1); x.fillRect(pl + pwi - 3, PY + 1, 3, PH - 1);
    if (laserT > 0) { x.fillRect(pl + 1, PY - 2, 2, 2); x.fillRect(pl + pwi - 3, PY - 2, 2, 2); }
    for (const b of balls) {
      const bx = (b.x - BR) | 0, by = (b.y - BR) | 0;
      x.fillStyle = slowT > 0 ? "rgba(255,210,63,.3)" : "rgba(24,224,255,.3)"; x.fillRect(bx - 1, by - 1, 5, 5);
      x.fillStyle = "#ffffff"; x.fillRect(bx, by, 3, 3);
    }
    efx.draw(x);
    // HUD
    x.fillStyle = "#0b0b1e"; x.fillRect(-4, -4, ARC_W + 8, 15);
    pxText(x, "SKOR", 3, 3, "#8a8aa8", 6); pxText(x, pad6(score), 30, 3, "#ffffff", 6);
    pxText(x, "REKOR", 74, 3, "#8a8aa8", 6); pxText(x, pad6(Math.max(hiGet(hiKey), score)), 106, 3, "#ffd23f", 6);
    pxText(x, "BÖLÜM", 148, 3, "#8a8aa8", 6); pxText(x, String(lvl + 1), 182, 3, "#3dff7a", 6);
    x.fillStyle = "#ff3fa4";
    for (let i = 0; i < Math.min(lives, 5); i++) { x.fillRect(212 + i * 9, 4, 7, 3); }
    const lvName = BRK_LEVELS[li()].name;
    if (readyT > 0 && !g.over) {
      const k = Math.min(1, (2.4 - readyT) / 0.25), h = (46 * k) | 0;
      x.fillStyle = "rgba(0,0,0,.78)"; x.fillRect(L, 133 - (h >> 1), R - L, h);
      x.fillStyle = loop > 0 ? "#ff4d6d" : "#18e0ff"; x.fillRect(L, 133 - (h >> 1), R - L, 1); x.fillRect(L, 133 + (h >> 1), R - L, 1);
      if (k >= 1) {
        pxText(x, "BÖLÜM " + (lvl + 1), 128, 112, ((t * 8) | 0) % 2 ? "#ffd23f" : "#ffffff", 16, "center");
        pxText(x, lvName, 128, 133, "#18e0ff", 6, "center");
        if (loop > 0) pxText(x, "TUR " + (loop + 1) + " - HIZ +" + Math.round(loop * 25) + "%", 128, 145, "#ff4d6d", 6, "center");
        else pxText(x, (li() + 1) + "/" + NL, 128, 145, "#8a8aa8", 6, "center");
      }
    }
    if (!g.over && clearT <= 0 && balls.some((b) => b.stuck) && ((t * 2) | 0) % 2) pxText(x, "A: FIRLAT", 128, 160, "#ffffff", 6, "center");
    if (laserT > 0 && !g.over) pxText(x, "LAZER " + Math.ceil(laserT), 244, 168, "#ff4d6d", 6, "right");
    if (clearT > 0) {
      const fin = li() === NL - 1;
      arcBanner(x, 76, 44, [[fin ? "TÜM DUVARLAR AŞILDI!" : "DUVAR AŞILDI!", 82, "#3dff7a", fin ? 8 : 12], [fin ? "TUR " + (loop + 2) + " DAHA HIZLI!" : "BONUS +" + 100 * (lvl + 1), 104, fin ? "#ff4d6d" : "#ffd23f"]]);
    }
    if (g.over) {
      arcGameOver(x, t, 64, 64, [["DUVAR DAYANDI!", 72, "#ff4d6d", 16], ["SKOR " + pad6(score), 94]], 110);
    }
    x.restore();
  };
  return g;
}

/* ── Kablo Yılanı ── */
// Ağ kablosu ızgarada ilerler, veri paketlerini toplayıp uzar. Her SNK_PER pakette yeni seviye + yeni harita.
const SNK_COLS = 30, SNK_ROWS = 21, SNK_C = 8, SNK_X0 = 8, SNK_Y0 = 16, SNK_PER = 8;
// Haritalar: sunucu rafı dikdörtgenleri [sütun, satır, genişlik, yükseklik]. Başlangıç şeridi (satır 10, sütun 0-10) hep boş kalır.
const SNK_MAPS = [
  { name: "AÇIK HAT", rects: [] },
  { name: "SUNUCU ODASI", rects: [[6, 3, 2, 5], [6, 13, 2, 5], [22, 3, 2, 5], [22, 13, 2, 5], [14, 6, 2, 9]] },
  { name: "GÜVENLİK DUVARI", rects: [[4, 5, 9, 1], [17, 5, 9, 1], [4, 15, 9, 1], [17, 15, 9, 1], [14, 0, 2, 4], [14, 17, 2, 4], [27, 9, 1, 3]] },
  { name: "VERİ MERKEZİ", rects: [[5, 3, 2, 5], [11, 3, 2, 5], [17, 3, 2, 5], [23, 3, 2, 5], [5, 13, 2, 5], [11, 13, 2, 5], [17, 13, 2, 5], [23, 13, 2, 5]] },
  { name: "ÇEKİRDEK", rects: [[10, 5, 10, 1], [10, 15, 10, 1], [10, 5, 1, 4], [10, 12, 1, 4], [19, 5, 1, 4], [19, 12, 1, 4], [2, 2, 4, 1], [24, 2, 4, 1], [2, 18, 4, 1], [24, 18, 4, 1]] },
  { name: "LABİRENT", rects: [[11, 0, 1, 14], [19, 0, 1, 14], [15, 7, 1, 14], [23, 7, 1, 14], [7, 13, 1, 8], [26, 4, 4, 1]] },
  { name: "KABLO KANALI", rects: [[13, 9, 4, 3], [14, 2, 2, 5], [14, 14, 2, 5], [20, 10, 7, 1], [6, 4, 5, 1], [6, 16, 5, 1], [20, 4, 5, 1], [20, 16, 5, 1]] },
  { name: "SON KATMAN", rects: [[4, 2, 2, 4], [9, 2, 2, 4], [14, 2, 2, 4], [19, 2, 2, 4], [24, 2, 2, 4], [4, 15, 2, 4], [9, 15, 2, 4], [14, 15, 2, 4], [19, 15, 2, 4], [24, 15, 2, 4], [12, 8, 1, 5], [17, 8, 1, 5], [22, 8, 1, 5]] },
];
const SNK_DX = [1, 0, -1, 0], SNK_DY = [0, 1, 0, -1]; // 0 sağ, 1 aşağı, 2 sol, 3 yukarı
const SNK_BUG = [
  ["A.....A", ".GGGGG.", "GEGGGEG", "GGDGDGG", ".GGGGG.", "L.L.L.L"],
  ["A.....A", ".GGGGG.", "GEGGGEG", "GGDGDGG", ".GGGGG.", ".L.L.L."],
];
// Kablo renk paletleri (baştan kuyruğa): normal neon camgöbeği→pembe, kahvede amber→turuncu
function snkRamp(a, b, n) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16), out = [], hi = [], glow = [], glow2 = [];
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1), ch = (s) => Math.round(lerp((pa >> s) & 255, (pb >> s) & 255, f));
    const hex = "#" + [16, 8, 0].map((s) => ch(s).toString(16).padStart(2, "0")).join("");
    out.push(hex); hi.push(shade(hex, 1.6)); glow.push(hexA(hex, 0.13)); glow2.push(hexA(hex, 0.32));
  }
  return { c: out, h: hi, g: glow, g2: glow2 };
}
const SNK_RAMP = snkRamp("#18e0ff", "#ff3fa4", 24), SNK_RAMP_K = snkRamp("#ffd23f", "#ff6a2a", 24);

function SnakeGame(hiKey) {
  const N = SNK_COLS * SNK_ROWS;
  const g = { over: false, hint: "Oklar / WASD yön · Boşluk duraklat · Esc menü" };
  const wall = new Uint8Array(N), occ = new Uint8Array(N), reach = new Uint8Array(N);
  const bfsQ = new Int16Array(N);
  const rain = Array.from({ length: 16 }, (_, i) => ({ x: SNK_X0 + 4 + ((i * 61) % 232), y: (i * 37) % 170, s: 8 + (i % 4) * 5, ch: i % 2 ? "1" : "0" }));
  let state = "title", paused = false, body, dir, queue, grow, food, coffee, bug, score, lvl, eaten, total, stepAcc, coffeeT,
    bonusT, readyT, clearT, dyingT, cutAcc, overT, shakeT, glitchT, flashT, pulses, pulseT, newHi, hi;
  const efx = ArcFx({ max: 140, drag: 0.96, rise: 12, big: 0.35 });

  const cx = (i) => i % SNK_COLS, cy = (i) => (i / SNK_COLS) | 0;
  // Adım aralığı: seviye başına %8 hızlanır, en hızlı 0.07 sn (saniyede ~14 kare)
  const interval = () => Math.max(0.07, 0.16 * Math.pow(0.92, lvl) * (1 - 0.015 * eaten)) * (coffeeT > 0 ? 1.6 : 1);
  const mapOf = (l) => SNK_MAPS[l % SNK_MAPS.length];

  function reset() {
    score = 0; lvl = 0; total = 0; efx.clear(); shakeT = 0; glitchT = 0; flashT = 0; overT = 0; newHi = false;
    hi = hiGet(hiKey); g.over = false; paused = false; loadLevel();
  }
  function loadLevel() {
    wall.fill(0); occ.fill(0);
    for (const [c0, r0, w, h] of mapOf(lvl).rects)
      for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++) if (c >= 0 && c < SNK_COLS && r >= 0 && r < SNK_ROWS) wall[r * SNK_COLS + c] = 1;
    for (let c = 0; c <= 10; c++) wall[10 * SNK_COLS + c] = 0;
    // Erişilebilir hücreler (paket asla kapalı odaya düşmesin)
    reach.fill(0);
    let qh = 0, qt = 0; const s0 = 10 * SNK_COLS + 5; bfsQ[qt++] = s0; reach[s0] = 1;
    while (qh < qt) {
      const i = bfsQ[qh++], c = cx(i), r = cy(i);
      for (let d = 0; d < 4; d++) {
        const nc = c + SNK_DX[d], nr = r + SNK_DY[d];
        if (nc < 0 || nr < 0 || nc >= SNK_COLS || nr >= SNK_ROWS) continue;
        const j = nr * SNK_COLS + nc;
        if (!wall[j] && !reach[j]) { reach[j] = 1; bfsQ[qt++] = j; }
      }
    }
    body = [s0, s0 - 1, s0 - 2, s0 - 3];
    for (const i of body) occ[i]++;
    dir = 0; queue = []; grow = 0; eaten = 0; stepAcc = 0; coffeeT = 0; coffee = null; bug = null;
    bonusT = rand(9, 14); pulses = []; pulseT = 0;
    food = spot(4); readyT = 2.2; state = "ready";
  }
  // Boş, erişilebilir, baştan en az minD uzakta rastgele hücre
  function spot(minD) {
    const h = body[0], hc = cx(h), hr = cy(h);
    const ok = (i) => reach[i] && !occ[i] && (food == null || i !== food) && (!coffee || i !== coffee.i) && (!bug || i !== bug.i) &&
      Math.abs(cx(i) - hc) + Math.abs(cy(i) - hr) >= minD;
    for (let k = 0; k < 80; k++) { const i = (Math.random() * N) | 0; if (ok(i)) return i; }
    const start = (Math.random() * N) | 0;
    for (let k = 0; k < N; k++) { const i = (start + k) % N; if (ok(i)) return i; }
    for (let k = 0; k < N; k++) { const i = (start + k) % N; if (reach[i] && !occ[i]) return i; }
    return -1;
  }
  function burst(i, col, n, sp = 50) {
    const px = SNK_X0 + cx(i) * SNK_C + 4, py = SNK_Y0 + cy(i) * SNK_C + 4;
    for (let k = 0; k < n; k++) {
      const a = rand(0, 6.283), v = rand(sp * 0.3, sp);
      efx.spark(px, py, Math.cos(a) * v, Math.sin(a) * v, rand(0.3, 0.7), col);
    }
  }
  const pop = (i, s, c) => efx.pop(SNK_X0 + cx(i) * SNK_C + 4, SNK_Y0 + cy(i) * SNK_C - 4, s, c);
  function enqueue(d) {
    const last = queue.length ? queue[queue.length - 1] : dir;
    if (d === last || (d + 2) % 4 === last || queue.length >= 2) return;
    queue.push(d);
  }
  function die() {
    state = "dying"; dyingT = 0; cutAcc = 0; shakeT = 0.45; flashT = 0.15; Sound.fall(); Sound.noise(0, 0.3, 0.08, 1200, 0.7);
  }
  function step() {
    if (queue.length) dir = queue.shift();
    const h = body[0], nc = cx(h) + SNK_DX[dir], nr = cy(h) + SNK_DY[dir];
    if (nc < 0 || nr < 0 || nc >= SNK_COLS || nr >= SNK_ROWS) return die();
    const ni = nr * SNK_COLS + nc;
    if (wall[ni]) return die();
    const tail = body[body.length - 1];
    if (occ[ni] && !(ni === tail && grow === 0)) return die();
    body.unshift(ni); occ[ni]++;
    if (grow > 0) grow--; else { occ[tail]--; body.pop(); }
    if (ni === food) {
      eaten++; total++; grow += 2;
      const pts = 10 + 5 * lvl; score += pts;
      burst(ni, "#ffd23f", 10); pop(ni, "+" + pts, "#ffd23f"); pulses.push(0);
      Sound.tone(880, 0, 0.05, "square", 0.04); Sound.tone(1320, 0.05, 0.08, "square", 0.04);
      if (eaten >= SNK_PER) {
        food = -1; score += 100 * (lvl + 1); state = "clear"; clearT = 1.8; coffee = null; bug = null; Sound.fanfare();
      } else food = spot(4);
    }
    if (coffee && ni === coffee.i) {
      coffee = null; coffeeT = 6; score += 30; burst(ni, "#ff8a3d", 10); pop(ni, "KAHVE!", "#ff8a3d");
      [392, 330, 262].forEach((f, k) => Sound.tone(f, k * 0.07, 0.14, "triangle", 0.06));
    }
    if (bug && ni === bug.i) bugBite(ni);
  }
  function bugBite(ni) {
    bug = null; glitchT = 0.6; shakeT = 0.25; score = Math.max(0, score - 50);
    pop(ni, "BUG! -50", "#ff4d6d"); burst(ni, "#ff4d6d", 14, 70);
    for (let k = 0; k < 3 && body.length > 3; k++) { const t = body.pop(); occ[t]--; burst(t, "#ff3fa4", 4); }
    grow = 0;
    Sound.tone(600, 0, 0.3, "sawtooth", 0.05, 90); Sound.noise(0, 0.2, 0.07, 2500, 2);
  }
  function bugStep() {
    const c = cx(bug.i), r = cy(bug.i), h = body[0], hc = cx(h), hr = cy(h);
    const near = Math.abs(c - hc) + Math.abs(r - hr) < 7;
    let best = -1, bestS = -1e9;
    for (let d = 0; d < 4; d++) {
      const nc = c + SNK_DX[d], nr = r + SNK_DY[d];
      if (nc < 0 || nr < 0 || nc >= SNK_COLS || nr >= SNK_ROWS) continue;
      const j = nr * SNK_COLS + nc;
      if (wall[j] || occ[j] || (coffee && j === coffee.i)) continue;
      const s = (near ? Math.abs(nc - hc) + Math.abs(nr - hr) : 0) + rand(0, near ? 1.5 : 4) + (d === bug.d ? 1 : 0);
      if (s > bestS) { bestS = s; best = d; }
    }
    if (best < 0) return;
    bug.d = best; bug.i = (r + SNK_DY[best]) * SNK_COLS + c + SNK_DX[best]; bug.flip = SNK_DX[best] < 0;
    if (bug.i === food) { pop(food, "PAKET BOZULDU", "#ff4d6d"); burst(food, "#ff4d6d", 6); Sound.tone(220, 0, 0.12, "square", 0.04, 110); food = spot(5); }
  }

  reset();
  state = "title";

  g._test = { // test kancası (oyunda kullanılmaz)
    state: () => ({ state, lvl, eaten, total, score, len: body.length, dir, food, coffee, bug, interval: interval(), map: mapOf(lvl).name }),
    grid: () => ({ body, wall, occ, food, dir, queue, bug }),
    level(n) { lvl = n; loadLevel(); },
    eatAll() { eaten = SNK_PER - 1; food = body[0] + (SNK_DX[dir] + SNK_DY[dir] * SNK_COLS); },
    spawn(k) { const i = spot(3); if (k === "bug") bug = { i, l: 9, d: 0, t: 0, flip: false }; else coffee = { i, l: 7 }; },
  };

  g.update = (dt) => {
    efx.update(dt);
    if (shakeT > 0) shakeT -= dt;
    if (glitchT > 0) glitchT -= dt;
    if (flashT > 0) flashT -= dt;
    if (g.over) { overT += dt; if (overT > 0.6 && (hit("a") || hit("start"))) { reset(); Sound.credit(); } return; }
    if (state === "title") { if (hit("a") || hit("start")) { reset(); Sound.credit(); } return; }
    if (state === "dying") {
      dyingT += dt;
      // Kablo baştan kuyruğa parça parça kopar
      if (dyingT > 0.3) {
        cutAcc += dt;
        while (cutAcc >= 0.035 && body.length) {
          cutAcc -= 0.035; const s = body.shift(); burst(s, pick(["#18e0ff", "#ff3fa4", "#ffffff"]), 5, 60);
          if (body.length % 3 === 0) Sound.noise(0, 0.04, 0.03, 3000, 2);
        }
      }
      if (dyingT > 1.8 || (!body.length && dyingT > 1)) {
        g.over = true; overT = 0; newHi = score > hi && score > 0; hiSet(hiKey, score); hi = Math.max(hi, score);
      }
      return;
    }
    if (state === "clear") { clearT -= dt; if (clearT <= 0) { lvl++; loadLevel(); Sound.arp(); } return; }
    // Yön girişleri (duraklatılmışken de kuyruğa alınmaz)
    if (!paused) {
      if (hit("left")) enqueue(2); if (hit("right")) enqueue(0); if (hit("up")) enqueue(3); if (hit("down")) enqueue(1);
    }
    if (state === "ready") { readyT -= dt; if (readyT <= 0 || (queue.length && readyT < 1.2)) state = "play"; return; }
    if (hit("a") || hit("start")) { paused = !paused; Sound.blip(); }
    if (paused) return;
    if (coffeeT > 0) coffeeT -= dt;
    // Kablo boyunca akan veri darbeleri
    pulseT -= dt; if (pulseT <= 0) { pulseT = 1.4; pulses.push(0); }
    for (let i = 0; i < pulses.length; i++) pulses[i] += 28 * dt;
    if (pulses.length && pulses[0] > body.length) pulses.shift();
    // Bonuslar: kahve (yavaşlatır) ve bug (kaçar; yersen kablo kısalır)
    bonusT -= dt;
    if (bonusT <= 0) {
      bonusT = rand(8, 13) - Math.min(4, lvl * 0.6);
      const i = spot(6);
      if (i >= 0) {
        if (lvl >= 1 && !bug && (Math.random() < 0.5 || coffee)) { bug = { i, l: 9, d: 0, t: 0, flip: false }; Sound.tone(180, 0, 0.15, "sawtooth", 0.035, 260); }
        else if (!coffee) { coffee = { i, l: 7 }; Sound.tone(660, 0, 0.08, "triangle", 0.04); }
      }
    }
    if (coffee && (coffee.l -= dt) <= 0) coffee = null;
    if (bug) {
      bug.l -= dt; bug.t -= dt;
      if (bug.l <= 0) { pop(bug.i, "BUG KAÇTI", "#8a8aa8"); bug = null; }
      else if (bug.t <= 0) { bug.t = Math.max(0.22, 0.42 - lvl * 0.025); bugStep(); }
    }
    stepAcc += dt;
    let n = 0;
    while (state === "play" && n++ < 3) { const iv = interval(); if (stepAcc < iv) break; stepAcc -= iv; step(); }
    if (state !== "play") stepAcc = 0;
  };

  // ── Çizim ──
  const cellX = (i) => SNK_X0 + cx(i) * SNK_C, cellY = (i) => SNK_Y0 + cy(i) * SNK_C;
  function drawRack(x, i, t) {
    const px = cellX(i), py = cellY(i), c = cx(i), r = cy(i);
    const up = r > 0 && wall[i - SNK_COLS], lf = c > 0 && wall[i - 1];
    x.fillStyle = "#151935"; x.fillRect(px, py, 8, 8);
    x.fillStyle = "#2b3170"; if (!up) x.fillRect(px, py, 8, 1); if (!lf) x.fillRect(px, py, 1, 8);
    x.fillStyle = "#0a0c1e"; x.fillRect(px + 1, py + 3, 6, 1); x.fillRect(px, py + 7, 8, 1);
    const hsh = (c * 7 + r * 13) % 11;
    const on = (((t * 1.5 + hsh * 0.37) | 0) + hsh) % 3;
    x.fillStyle = on ? "#3dff7a" : "#1a5a30"; x.fillRect(px + 2, py + 5, 1, 1);
    x.fillStyle = on === 2 ? "#ffd23f" : "#5a4a10"; x.fillRect(px + 5, py + 5, 1, 1);
  }
  function drawCable(x, body, dir) {
    const R = coffeeT > 0 ? SNK_RAMP_K : SNK_RAMP, L = body.length, sc = (k) => Math.min(23, ((k / Math.max(1, L - 1)) * 23) | 0);
    // Parlama (2 katman), ardından 4px kablo çekirdeği ve üst parlak şerit
    for (let pass = 0; pass < 3; pass++) {
      const e = pass === 0 ? 3 : pass === 1 ? 1 : 0;
      for (let k = L - 1; k >= 0; k--) {
        const a = body[k], b = k + 1 < L ? body[k + 1] : a;
        const ax = cellX(a) + 2, ay = cellY(a) + 2, bx = cellX(b) + 2, by = cellY(b) + 2;
        const rx = Math.min(ax, bx), ry = Math.min(ay, by), w = Math.abs(ax - bx) + 4, h = Math.abs(ay - by) + 4;
        const ci = sc(k);
        if (pass < 2) { x.fillStyle = pass ? R.g2[ci] : R.g[ci]; x.fillRect(rx - e, ry - e, w + 2 * e, h + 2 * e); }
        else {
          x.fillStyle = R.c[ci]; x.fillRect(rx, ry, w, h);
          x.fillStyle = R.h[ci];
          if (ay === by) x.fillRect(rx, ry, w, 1); else x.fillRect(rx, ry, 1, h);
        }
      }
    }
    // Veri darbeleri
    x.fillStyle = "#ffffff";
    for (const p of pulses) { const k = p | 0; if (k < L && k > 0) x.fillRect(cellX(body[k]) + 3, cellY(body[k]) + 3, 2, 2); }
    // Baş: RJ45 fiş
    const h = body[0], px = cellX(h), py = cellY(h);
    x.fillStyle = hexA(R.c[0], 0.35); x.fillRect(px - 1, py - 1, 10, 10);
    x.fillStyle = "#e6f6ff"; x.fillRect(px + 1, py + 1, 6, 6);
    x.fillStyle = R.c[0]; x.fillRect(px + 2, py + 2, 4, 4);
    x.fillStyle = "#ffd23f";
    if (SNK_DX[dir]) { const fx = SNK_DX[dir] > 0 ? px + 6 : px + 1; x.fillRect(fx, py + 2, 1, 1); x.fillRect(fx, py + 4, 1, 1); }
    else { const fy = SNK_DY[dir] > 0 ? py + 6 : py + 1; x.fillRect(px + 2, fy, 1, 1); x.fillRect(px + 4, fy, 1, 1); }
    x.fillStyle = "#05050c";
    if (SNK_DX[dir]) x.fillRect(px + 3 + SNK_DX[dir], py + 3, 1, 2); else x.fillRect(px + 3, py + 3 + SNK_DY[dir], 2, 1);
  }
  function drawPacket(x, i, t) {
    const px = cellX(i), py = cellY(i), b = Math.sin(t * 6) * 0.5 + 0.5;
    x.fillStyle = hexA("#ffd23f", 0.12 + b * 0.18); x.fillRect(px - 2, py - 2, 12, 12);
    x.fillStyle = "#ffd23f"; x.fillRect(px + 1, py + 1, 6, 6);
    x.fillStyle = "#fff3b0"; x.fillRect(px + 1, py + 1, 6, 1);
    x.fillStyle = "#8a6a00"; x.fillRect(px + 1, py + 6, 6, 1);
    x.fillStyle = "#5a4400";
    if (((t * 3) | 0) % 2) { x.fillRect(px + 2, py + 3, 1, 2); x.fillRect(px + 4, py + 3, 2, 2); }
    else { x.fillRect(px + 2, py + 3, 2, 2); x.fillRect(px + 5, py + 3, 1, 2); }
  }
  function drawCoffee(x, t) {
    if (coffee.l < 2 && ((t * 8) | 0) % 2) return;
    const px = cellX(coffee.i), py = cellY(coffee.i);
    x.fillStyle = hexA("#ff8a3d", 0.2 + 0.1 * Math.sin(t * 5)); x.fillRect(px - 2, py - 2, 12, 12);
    x.fillStyle = "#e8e0d0"; x.fillRect(px + 1, py + 3, 5, 5); x.fillRect(px + 6, py + 4, 1, 1); x.fillRect(px + 7, py + 4, 1, 3); x.fillRect(px + 6, py + 6, 1, 1);
    x.fillStyle = "#6a3a14"; x.fillRect(px + 2, py + 3, 3, 1);
    x.fillStyle = "#ff8a3d"; x.fillRect(px + 2, py + 5, 3, 1);
    const s = (t * 4) | 0;
    x.fillStyle = "rgba(255,255,255,.6)"; x.fillRect(px + 2 + (s % 2), py + 1, 1, 1); x.fillRect(px + 4 - (s % 2), py, 1, 1);
  }
  function drawBug(x, t) {
    if (bug.l < 2 && ((t * 8) | 0) % 2) return;
    const px = cellX(bug.i), py = cellY(bug.i);
    x.fillStyle = hexA("#ff4d6d", 0.18 + 0.12 * Math.sin(t * 9)); x.fillRect(px - 1, py - 1, 10, 10);
    drawSprite(x, SNK_BUG[((t * 8) | 0) % 2], BUG_PAL, px, py + 1, bug.flip);
  }
  function hud(x, t) {
    x.fillStyle = "#0b0b1e"; x.fillRect(-4, -4, ARC_W + 8, 18);
    pxText(x, "SKOR", 3, 4, "#8a8aa8", 6); pxText(x, pad6(score), 30, 4, "#ffffff", 6);
    pxText(x, "REKOR", 74, 4, "#8a8aa8", 6); pxText(x, pad6(Math.max(hi, score)), 106, 4, "#ffd23f", 6);
    pxText(x, "SEV", 150, 4, "#8a8aa8", 6); pxText(x, String(lvl + 1), 170, 4, "#3dff7a", 6);
    for (let k = 0; k < SNK_PER; k++) {
      const bx = 186 + k * 8;
      x.fillStyle = k < eaten ? "#ffd23f" : "#23234a"; x.fillRect(bx, 4, 6, 6);
      if (k < eaten) { x.fillStyle = "#fff3b0"; x.fillRect(bx, 4, 6, 1); }
    }
    // Alt şerit: bonus durumları
    if (coffeeT > 0) pxText(x, "KAHVE MOLASI " + Math.ceil(coffeeT), SNK_X0, 186, "#ff8a3d", 6);
    else pxText(x, mapOf(lvl).name, SNK_X0, 186, "#3a3a70", 6);
    if (bug && ((t * 3) | 0) % 2) pxText(x, "BUG SERBEST!", 248, 186, "#ff4d6d", 6, "right");
  }
  function background(x, t) {
    x.fillStyle = "#06060f"; x.fillRect(-4, -4, ARC_W + 8, ARC_H + 8);
    for (const d of rain) pxText(x, d.ch, d.x, SNK_Y0 + ((d.y + t * d.s) % 168) | 0, "#10102e", 6);
    x.fillStyle = "#0c0c22";
    for (let c = 0; c <= SNK_COLS; c++) x.fillRect(SNK_X0 + c * SNK_C, SNK_Y0, 1, SNK_ROWS * SNK_C);
    for (let r = 0; r <= SNK_ROWS; r++) x.fillRect(SNK_X0, SNK_Y0 + r * SNK_C, SNK_COLS * SNK_C, 1);
    // Çerçeve
    const fw = SNK_COLS * SNK_C, fh = SNK_ROWS * SNK_C;
    x.fillStyle = "#2a2a55"; x.fillRect(SNK_X0 - 3, SNK_Y0 - 2, 3, fh + 4); x.fillRect(SNK_X0 + fw, SNK_Y0 - 2, 3, fh + 4);
    x.fillRect(SNK_X0 - 3, SNK_Y0 - 2, fw + 6, 2); x.fillRect(SNK_X0 - 3, SNK_Y0 + fh, fw + 6, 2);
    x.fillStyle = hexA(coffeeT > 0 ? "#ff8a3d" : "#18e0ff", 0.4);
    x.fillRect(SNK_X0 - 1, SNK_Y0, 1, fh); x.fillRect(SNK_X0 + fw, SNK_Y0, 1, fh); x.fillRect(SNK_X0, SNK_Y0 - 1, fw, 1); x.fillRect(SNK_X0, SNK_Y0 + fh, fw, 1);
  }
  function crt(x, t) {
    x.fillStyle = "rgba(0,0,0,.16)";
    for (let y = 1; y < ARC_H; y += 2) x.fillRect(0, y, ARC_W, 1);
    x.fillStyle = "rgba(0,0,0,.22)";
    x.fillRect(0, 0, ARC_W, 2); x.fillRect(0, ARC_H - 2, ARC_W, 2); x.fillRect(0, 0, 2, ARC_H); x.fillRect(ARC_W - 2, 0, 2, ARC_H);
    const sy = ((t * 40) % (ARC_H + 30)) - 15;
    x.fillStyle = "rgba(120,220,255,.035)"; x.fillRect(0, sy | 0, ARC_W, 10);
  }
  function title(x, t) {
    background(x, t);
    // Çerçeve çevresinde dönen demo kablo
    const P = 2 * (SNK_COLS + SNK_ROWS) - 4, head = (t * 9) | 0;
    const perim = (k) => {
      k = ((k % P) + P) % P;
      if (k < SNK_COLS) return k;
      k -= SNK_COLS; if (k < SNK_ROWS - 1) return (k + 1) * SNK_COLS + SNK_COLS - 1;
      k -= SNK_ROWS - 1; if (k < SNK_COLS - 1) return (SNK_ROWS - 1) * SNK_COLS + SNK_COLS - 2 - k;
      k -= SNK_COLS - 1; return (SNK_ROWS - 2 - k) * SNK_COLS;
    };
    const demo = []; for (let k = 0; k < 18; k++) demo.push(perim(head - k));
    const d0 = demo[0] - demo[1];
    drawCable(x, demo, d0 === 1 ? 0 : d0 === -1 ? 2 : d0 > 0 ? 1 : 3);
    drawPacket(x, perim(head + 6), t);
    x.fillStyle = "rgba(0,0,0,.6)"; x.fillRect(24, 40, 208, 112);
    pxText(x, "KABLO", 128, 50, "#18e0ff", 16, "center");
    pxText(x, "YILANI", 128, 70, "#ff3fa4", 16, "center");
    pxText(x, "VERİ PAKETLERİNİ TOPLA", 128, 96, "#ffd23f", 6, "center");
    pxText(x, "KAHVE: YAVAŞLAT  BUG: KAÇIN", 128, 106, "#8a8aa8", 6, "center");
    pxText(x, "REKOR " + pad6(hi), 128, 120, "#ffd23f", 8, "center");
    if (((t * 2) | 0) % 2) pxText(x, "A: BAŞLA", 128, 136, "#ffffff", 8, "center");
    x.fillStyle = "#0b0b1e"; x.fillRect(-4, -4, ARC_W + 8, 18);
    pxText(x, "OYUN KÖŞESİ", 128, 4, "#3a3a70", 6, "center");
  }

  g.draw = (x, t) => {
    x.save();
    if (state === "title" && !g.over) { title(x, t); crt(x, t); x.restore(); return; }
    if (shakeT > 0) shakeJitter(x);
    background(x, t);
    for (let i = 0; i < N; i++) if (wall[i]) drawRack(x, i, t);
    if (food >= 0 && state !== "clear") drawPacket(x, food, t);
    if (coffee) drawCoffee(x, t);
    if (bug) drawBug(x, t);
    if (body.length) drawCable(x, body, dir);
    efx.draw(x);
    if (glitchT > 0) {
      for (let k = 0; k < 5; k++) {
        x.fillStyle = k % 2 ? "rgba(255,77,109,.22)" : "rgba(24,224,255,.18)";
        x.fillRect(((Math.random() * 12) | 0) - 6, SNK_Y0 + ((Math.random() * 160) | 0), ARC_W, 2 + ((Math.random() * 6) | 0));
      }
    }
    if (flashT > 0) { x.fillStyle = "rgba(255,255,255,.35)"; x.fillRect(-4, -4, ARC_W + 8, ARC_H + 8); }
    hud(x, t);
    if (state === "ready" && !g.over) {
      x.fillStyle = "rgba(0,0,0,.72)"; x.fillRect(0, 40, ARC_W, 40);
      pxText(x, "SEVİYE " + (lvl + 1), 128, 45, "#ffd23f", 16, "center");
      pxText(x, mapOf(lvl).name, 128, 66, "#18e0ff", 6, "center");
    }
    if (state === "clear") {
      arcBanner(x, 76, 44, [["AKTARIM TAMAM!", 82, "#3dff7a", 12], ["BONUS +" + 100 * (lvl + 1), 104, "#ffd23f"]]);
    }
    if (paused && state === "play" && !g.over) {
      x.fillStyle = "rgba(0,0,0,.72)"; x.fillRect(0, 78, ARC_W, 36);
      pxText(x, "DURAKLATILDI", 128, 84, "#18e0ff", 12, "center");
      if (((t * 2) | 0) % 2) pxText(x, "A: DEVAM", 128, 102, "#ffffff", 6, "center");
    }
    if (g.over) {
      arcGameOver(x, t, 56, 80, [["BAĞLANTI KOPTU", 62, "#ff4d6d", 16], ["SKOR " + pad6(score), 84], ["SEVİYE " + (lvl + 1) + "  PAKET " + total, 96, "#18e0ff", 6],
        newHi && ["YENİ REKOR!", 106, ((t * 6) | 0) % 2 ? "#ffd23f" : "#ff3fa4", 6]], 118, 0.8);
    }
    crt(x, t);
    x.restore();
  };
  return g;
}

/* ── Ofise Yetiş ── */
// Karşıdan karşıya geçme: kaldırım → trafik → orta refüj → veri nehri → ofis kapıları.
// Izgara adımlı hareket; nehirde kablo / palet / sunucu kartlarının üstünde yürünür, suya düşen ölür.
const CROSS_NAMES = ["SABAH TRAFİĞİ", "SCOOTER SAATİ", "SUNUCULAR ÇÖKÜYOR", "KAPIDA BUG VAR", "KABLODA BUG", "YAĞMURLU PAZARTESİ", "SPRİNT SONU", "DEADLINE GÜNÜ"];
const CROSS_TIPS = ["5 KAPIYI DA DOLDUR", "KURYELER ÇOK HIZLI!", "KIRMIZI YANAN KART BATAR", "BUG OLAN KAPIYA GİRME", "KABLODAKİ BUGLARA DİKKAT", "TRAFİK DALGA DALGA AKIYOR", "HER ŞEY HIZLANDI", "SON SÜRAT!"];

function CrossGame(hiKey) {
  const ROW = 13, TOPY = 13, BARY = 183, MARGIN = 80;
  const rowY = (r) => TOPY + (12 - r) * ROW;
  const DOORS = [24, 76, 128, 180, 232];
  const g = { over: false, hint: "Oklar / WASD adım · A başla · Esc menü" };
  const mod = (a, m) => ((a % m) + m) % m;
  const CAR_COLS = ["#18e0ff", "#3dff7a", "#b26bff", "#ff8a3d", "#3f7bff", "#ff3fa4"];
  const CAR_DARK = CAR_COLS.map((c) => shade(c, 0.5)), CAR_LIGHT = CAR_COLS.map((c) => shade(c, 1.45));
  const BIT = hexA("#18e0ff", 0.35), BIT2 = hexA("#3dff7a", 0.3), RIPPLE = hexA("#18e0ff", 0.45);
  const RAIN = hexA("#9ab8ff", 0.45), SHADOW = hexA("#000000", 0.35), COF_GLOW = hexA("#ffd23f", 0.22);
  const WIN_LIT = hexA("#ffd23f", 0.55), WIN_DIM = hexA("#18e0ff", 0.18);
  const HURT_PAL = Object.assign({}, HERO_PAL, { H: "#ff4d6d", L: "#ffffff" });
  const HEAD = HERO.stand.slice(0, 6), BUST = HERO.stand.slice(0, 11);
  const DEATH_MSG = { car: "EZİLDİN!", water: "VERİYE DÜŞTÜN!", drift: "AKINTIYA KAPILDIN!", bug: "BUG ISIRDI!", time: "GEÇ KALDIN!" };

  let state, lvl, score, lives, hi, lanes, doors, doorEv, evT, hx, hr, maxR, hopT, hopDX, hopDY, face, holdT;
  let timeLeft, timeMax, lvT, gt, deadT, deadKind, deadX, deadR, bannerT, clearT, enterT, shakeT, flashT, coffeeT, mbug, tickT, overT;
  const efx = ArcFx({ max: 28, maxPops: 5, grav: 160, rise: 16 });

  // Hız: seviye başına +%20 (en çok 2.8x); seviye içinde 20. saniyeden sonra yavaşça +%25'e kadar
  const ramp = () => 1 + Math.min(0.25, Math.max(0, lvT - 20) / 240);
  const spdMul = () => Math.min(2.8, 1 + 0.2 * (lvl - 1)) * ramp();
  const rivMul = () => Math.min(2.2, 1 + 0.13 * (lvl - 1)) * ramp();

  function mkLane(r, dir, v, L, specs) {
    const n = specs.length, sp = L / n;
    const objs = specs.map((s, i) => ({
      type: s.type, w: s.w, off: i * sp + rand(0, Math.max(0, sp - s.w - (s.gap || 8))),
      c: (Math.random() * CAR_COLS.length) | 0, sink: s.sink ? rand(0, 5) : -1,
      bug: s.bug ? { p: rand(0, s.w - 14), d: 1 } : null, coffee: false,
    }));
    return { r, dir, v, L, s: rand(0, L), objs, river: r >= 7, wave: -1, dx: 0 };
  }
  function buildLanes() {
    const k = (n) => lvl >= n;
    const rep = (n, f) => Array.from({ length: n }, (_, i) => f(i));
    const car = { type: "car", w: 20, gap: 34 }, bus = { type: "bus", w: 42, gap: 40 };
    const sc = { type: "scooter", w: 12, gap: 40 }, tr = { type: "truck", w: 32, gap: 36 };
    lanes = [];
    lanes[1] = mkLane(1, -1, 20, 380, k(5) ? [car, sc, car, car] : rep(2 + k(3), () => car));
    lanes[2] = mkLane(2, 1, 26, 360, k(4) ? rep(2 + k(6), () => tr) : rep(2 + k(2), () => car));
    lanes[3] = mkLane(3, -1, 16, 400, rep(1 + k(3) + k(6), () => bus));
    lanes[4] = mkLane(4, 1, k(2) ? 46 : 30, 380, k(2) ? rep(2 + k(4) + k(7), () => sc) : [car, car]);
    lanes[5] = mkLane(5, -1, 34, 360, rep(2 + k(3) + k(5), () => car));
    if (k(6)) for (let r = 1; r <= 5; r++) lanes[r].wave = rand(0, 6.28);
    const pw = 30 - Math.min(8, (lvl - 1) * 2);
    lanes[7] = mkLane(7, 1, 18, 360, rep(3, () => ({ type: "pallet", w: pw })));
    const cw8 = 56 - Math.min(16, (lvl - 1) * 4);
    lanes[8] = mkLane(8, -1, 24, 360, k(3) ? rep(3, (i) => ({ type: "srv", w: 32, sink: i !== 1 || k(8) })) : rep(2, () => ({ type: "cable", w: cw8 })));
    const cw9 = 76 - Math.min(26, (lvl - 1) * 6);
    lanes[9] = mkLane(9, 1, 14, 380, rep(2, (i) => ({ type: "cable", w: cw9, bug: k(5) && i === 0 })));
    lanes[10] = mkLane(10, -1, 28, 360, rep(3, (i) => ({ type: "srv", w: 32 - Math.min(6, lvl - 1), sink: k(3) && (i === 0 || (k(6) && i === 2)) })));
    const cw11 = 60 - Math.min(18, (lvl - 1) * 4);
    lanes[11] = mkLane(11, 1, 20, 360, rep(k(3) ? 2 : 3, (i) => ({ type: "cable", w: cw11, bug: k(7) && i === 1 })));
  }
  const ox = (ln, o) => mod(o.off + ln.s, ln.L) - MARGIN;
  const sunk = (o) => o.sink >= 0 && mod(gt + o.sink, 5) >= 4.2;
  const warn = (o) => o.sink >= 0 && mod(gt + o.sink, 5) >= 3.1;

  const popup = (s, c, px, py) => efx.pop(clamp(px, 30, 226), py, s, c);
  function burst(n, px, py, cols, sp, up) {
    for (let k = 0; k < n; k++) efx.spark(px, py, rand(-sp, sp), rand(-sp, sp * 0.4) - up, rand(0.35, 0.8), pick(cols));
  }
  function respawn() {
    hr = 0; hx = 128; maxR = 0; hopT = 0; hopDX = 0; hopDY = 0; face = 1; holdT = 0;
    timeLeft = timeMax; tickT = 0;
  }
  function startLevel() {
    buildLanes();
    doors = DOORS.map(() => 0); doorEv = DOORS.map(() => null); evT = rand(3, 5);
    timeMax = Math.max(16, 32 - (lvl - 1) * 2.5);
    lvT = 0; bannerT = 2.6; clearT = 0; enterT = 0; coffeeT = 6;
    mbug = lvl >= 5 ? { x: rand(30, 226), d: Math.random() < 0.5 ? -1 : 1 } : null;
    respawn();
  }
  function reset(play) {
    score = 0; lives = 3; lvl = 1; gt = 0; deadT = 0; shakeT = 0; flashT = 0; overT = 0;
    efx.clear();
    hi = hiGet(hiKey); g.over = false;
    startLevel();
    state = play ? "play" : "title";
    if (!play) bannerT = 0;
  }

  function die(kind) {
    state = "dead"; deadT = 1.5; deadKind = kind; deadX = hx; deadR = hr; lives--;
    const cy = rowY(hr) + 6;
    if (kind === "car") {
      shakeT = 0.3; flashT = 0.1;
      burst(14, hx, cy, ["#ffd23f", "#ffffff", "#ff4d6d", "#7a3cff"], 70, 30);
      Sound.noise(0, 0.35, 0.14, 900, 0.7, "lowpass", 120); Sound.tone(300, 0, 0.35, "square", 0.04, 70);
    } else if (kind === "water" || kind === "drift") {
      burst(16, clamp(hx, 4, 252), cy, ["#18e0ff", "#3dff7a", "#ffffff", "#3f7bff"], 50, 60);
      Sound.noise(0, 0.45, 0.1, 1800, 0.8, "bandpass", 300); Sound.tone(700, 0.05, 0.4, "triangle", 0.04, 120);
    } else if (kind === "bug") {
      flashT = 0.08; burst(12, hx, cy, ["#ff4d6d", "#a01830", "#ffffff"], 60, 30);
      Sound.tone(180, 0, 0.3, "sawtooth", 0.05, 60); Sound.noise(0, 0.15, 0.08, 3000, 2);
    } else {
      [880, 660, 440, 330].forEach((f, i) => Sound.tone(f, i * 0.12, 0.14, "square", 0.04));
    }
  }
  function enterDoor(i) {
    const ev = doorEv[i];
    hx = DOORS[i]; hr = 12; hopT = 0.1; hopDX = 0; hopDY = ROW;
    if (ev && ev.k === "bug") { die("bug"); return; }
    doors[i] = 1;
    let pts = 50 + Math.floor(timeLeft) * 10 + 10;
    const cof = ev && ev.k === "cof";
    if (cof) pts += 300;
    doorEv[i] = null;
    score += pts;
    popup("+" + pts, cof ? "#ffd23f" : "#3dff7a", DOORS[i], 30);
    if (cof) popup("KAHVE!", "#ffd23f", DOORS[i], 40);
    burst(10, DOORS[i], 22, ["#3dff7a", "#ffd23f", "#18e0ff"], 50, 40);
    [784, 988, 1175, 1568].forEach((f, k) => Sound.tone(f, k * 0.06, 0.1, "square", 0.04));
    state = "enter"; enterT = 0.45;
  }
  function tryMove(dx, dr) {
    if (dr > 0 && hr === 11) {
      let di = -1;
      for (let i = 0; i < DOORS.length; i++) if (Math.abs(hx - DOORS[i]) <= 9) di = i;
      if (di < 0 || doors[di]) { Sound.tone(140, 0, 0.06, "square", 0.04); popup(di < 0 ? "DUVAR" : "DOLU", "#8a8aa8", hx, rowY(12) + 14); return; }
      enterDoor(di); return;
    }
    const nr = clamp(hr + dr, 0, 11), nx = clamp(hx + dx, 8, 248);
    if (nr === hr && nx === hx) return;
    hopDX = hx - nx; hopDY = (nr - hr) * ROW; hopT = 0.1;
    hr = nr; hx = nx;
    if (dx) face = dx > 0 ? 1 : -1;
    if (hr > maxR) { maxR = hr; score += 10; }
    Sound.tone(500 + hr * 35, 0, 0.04, "square", 0.022);
  }
  function input(dt) {
    const dirs = [["up", 0, 1], ["down", 0, -1], ["left", -16, 0], ["right", 16, 0]];
    for (const [k, dx, dr] of dirs) if (hit(k)) { holdT = 0.26; tryMove(dx, dr); return; }
    for (const [k, dx, dr] of dirs) if (pad[k]) {
      holdT -= dt;
      if (holdT <= 0 && hopT <= 0) { holdT = 0.15; tryMove(dx, dr); }
      return;
    }
  }
  function updLanes(dt) {
    const m = spdMul(), rm = rivMul();
    for (let r = 1; r <= 11; r++) {
      const ln = lanes[r];
      if (!ln) continue;
      let v = ln.v * (ln.river ? rm : m);
      if (ln.wave >= 0) v *= 1 + 0.5 * Math.sin(gt * 0.9 + ln.wave);
      ln.dx = v * ln.dir * dt; ln.s = mod(ln.s + ln.dx, ln.L);
      for (const o of ln.objs) if (o.bug) {
        o.bug.p += o.bug.d * 12 * dt;
        if (o.bug.p < 0) { o.bug.p = 0; o.bug.d = 1; }
        if (o.bug.p > o.w - 14) { o.bug.p = o.w - 14; o.bug.d = -1; }
      }
    }
    if (mbug) {
      mbug.x += mbug.d * 26 * m * dt;
      if (mbug.x < 14) { mbug.x = 14; mbug.d = 1; }
      if (mbug.x > 242) { mbug.x = 242; mbug.d = -1; }
    }
  }
  function updEvents(dt) {
    evT -= dt;
    for (let i = 0; i < DOORS.length; i++) { const e = doorEv[i]; if (e) { e.t -= dt; if (e.t <= 0) doorEv[i] = null; } }
    if (evT <= 0) {
      evT = rand(3.5, 6.5) - Math.min(1.5, lvl * 0.15);
      const free = [];
      for (let i = 0; i < DOORS.length; i++) if (!doors[i] && !doorEv[i]) free.push(i);
      if (free.length > 1 || (free.length === 1 && lvl < 4)) {
        const i = pick(free), bug = lvl >= 4 && Math.random() < (lvl >= 7 ? 0.6 : 0.45);
        doorEv[i] = { k: bug ? "bug" : "cof", t: bug ? 3.5 : 4.5 };
        if (bug) Sound.tone(220, 0, 0.12, "sawtooth", 0.025);
      }
    }
    coffeeT -= dt;
    if (coffeeT <= 0) {
      coffeeT = rand(9, 14);
      let has = false;
      for (let r = 7; r <= 11; r++) for (const o of lanes[r].objs) if (o.coffee) has = true;
      if (!has) {
        const ln = lanes[7 + ((Math.random() * 5) | 0)], o = pick(ln.objs);
        if (o.sink < 0) o.coffee = true;
      }
    }
  }
  function collide() {
    if (hr >= 1 && hr <= 5) {
      for (const o of lanes[hr].objs) {
        const x0 = ox(lanes[hr], o), m = o.type === "scooter" ? 2 : 1;
        if (hx + 4 > x0 + m && hx - 4 < x0 + o.w - m) { die("car"); return; }
      }
    } else if (hr >= 7 && hr <= 11) {
      if (hx < 3 || hx > 253) { die("drift"); return; }
      if (hopT > 0) return; // havada: inince kontrol
      const ln = lanes[hr];
      let on = null, onX = 0;
      for (const o of ln.objs) { const x0 = ox(ln, o); if (hx >= x0 + 1 && hx <= x0 + o.w - 1 && !sunk(o)) { on = o; onX = x0; break; } }
      if (!on) { die("water"); return; }
      if (on.bug && Math.abs(hx - (onX + on.bug.p + 7)) < 9) { die("bug"); return; }
      if (on.coffee && Math.abs(hx - (onX + on.w / 2)) < 12) {
        on.coffee = false; score += 200; popup("+200 KAHVE", "#ffd23f", hx, rowY(hr) - 8);
        Sound.tone(1047, 0, 0.07, "square", 0.04); Sound.tone(1568, 0.07, 0.14, "square", 0.04);
      }
    } else if (hr === 6 && mbug && Math.abs(hx - mbug.x) < 10) die("bug");
  }

  reset(false);
  g._test = {
    level(n) { lvl = n; startLevel(); state = "play"; g.over = false; },
    lives(n) { lives = n; },
    fill(n) { for (let i = 0; i < Math.min(DOORS.length - 1, n); i++) doors[i] = 1; },
    peek: () => ({ lanes, hr, hx, hopT, gt, doors, doorEv, mbug, state, MARGIN, DOORS }),
    info: () => ({ state, lvl, score, lives, hr, hx, timeLeft: +timeLeft.toFixed(1), doors: doors.join(""), mul: +spdMul().toFixed(2) }),
  };

  g.update = (dt) => {
    gt += dt; shakeT -= dt; flashT -= dt; bannerT -= dt;
    efx.update(dt);
    if (g.over) { updLanes(dt); overT += dt; if (overT > 0.6 && (hit("a") || hit("start"))) reset(true); return; } // kazara anında yeniden başlamasın
    if (state === "title") { updLanes(dt); if (hit("a") || hit("start")) { reset(true); Sound.credit(); } return; }
    updLanes(dt);
    if (state === "dead") {
      deadT -= dt;
      if (deadT <= 0) {
        if (lives <= 0) { state = "over"; g.over = true; overT = 0; hiSet(hiKey, score); hi = Math.max(hi, score); Sound.fall(); }
        else { state = "play"; respawn(); }
      }
      return;
    }
    if (state === "enter") {
      enterT -= dt; hopT -= dt;
      if (enterT <= 0) {
        if (doors.every((d) => d)) {
          state = "clear"; clearT = 2.4; score += 1000 * lvl; Sound.fanfare();
        } else { state = "play"; respawn(); }
      }
      return;
    }
    if (state === "clear") {
      clearT -= dt;
      if (clearT <= 0) { lvl++; startLevel(); state = "play"; }
      return;
    }
    // oyun
    lvT += dt;
    updEvents(dt);
    if (bannerT < 1.3) timeLeft -= dt;
    if (timeLeft < 6 && timeLeft > 0) { tickT -= dt; if (tickT <= 0) { tickT = 0.5; Sound.tone(1300, 0, 0.04, "square", 0.025); } }
    if (timeLeft <= 0) { timeLeft = 0; die("time"); return; }
    if (hopT > 0) hopT -= dt;
    if (hr >= 7 && hr <= 11) hx += lanes[hr].dx;
    input(dt);
    if (state === "play") collide();
  };

  // ── çizim ──
  function drawVeh(x, o, X, y, dir) {
    const w = o.w;
    if (o.type === "car") {
      x.fillStyle = "#020205"; x.fillRect(X + 3, y + 1, 4, 11); x.fillRect(X + w - 7, y + 1, 4, 11);
      x.fillStyle = CAR_COLS[o.c]; x.fillRect(X, y + 2, w, 9);
      x.fillStyle = CAR_DARK[o.c]; x.fillRect(X, y + 9, w, 2);
      x.fillStyle = "#0a0a18"; x.fillRect(X + 5, y + 3, w - 10, 6);
      x.fillStyle = CAR_LIGHT[o.c]; x.fillRect(X + 7, y + 4, w - 14, 4);
      const f = dir > 0 ? X + w - 1 : X, b = dir > 0 ? X : X + w - 1;
      x.fillStyle = "#fff3b0"; x.fillRect(f, y + 3, 1, 2); x.fillRect(f, y + 8, 1, 2);
      x.fillStyle = "#ff2040"; x.fillRect(b, y + 3, 1, 2); x.fillRect(b, y + 8, 1, 2);
    } else if (o.type === "bus") {
      x.fillStyle = "#020205"; x.fillRect(X + 5, y, 5, 13); x.fillRect(X + w - 10, y, 5, 13);
      x.fillStyle = "#ffd23f"; x.fillRect(X, y + 1, w, 11);
      x.fillStyle = "#b8901a"; x.fillRect(X, y + 10, w, 2);
      x.fillStyle = "#0a0a18"; x.fillRect(X + 3, y + 3, w - 6, 4);
      x.fillStyle = "#ffd23f"; for (let p = X + 9; p < X + w - 4; p += 7) x.fillRect(p, y + 3, 1, 4);
      x.fillStyle = "#ff3fa4"; x.fillRect(X + 1, y + 8, w - 2, 1);
      const f = dir > 0 ? X + w - 2 : X;
      x.fillStyle = "#18e0ff"; x.fillRect(f, y + 2, 2, 7);
    } else if (o.type === "truck") {
      const cab = dir > 0 ? X + w - 9 : X, box = dir > 0 ? X : X + 10;
      x.fillStyle = "#020205"; x.fillRect(X + 3, y + 1, 4, 11); x.fillRect(X + w - 7, y + 1, 4, 11); x.fillRect(X + 13, y + 1, 4, 11);
      x.fillStyle = "#d8d8e8"; x.fillRect(box, y + 1, w - 10, 11);
      x.fillStyle = "#a8a8c0"; x.fillRect(box, y + 10, w - 10, 2);
      x.fillStyle = "#3dff7a"; x.fillRect(box + 2, y + 5, w - 14, 2);
      x.fillStyle = "#ff4d6d"; x.fillRect(cab, y + 2, 9, 9);
      x.fillStyle = "#0a0a18"; x.fillRect(dir > 0 ? cab + 5 : cab + 1, y + 3, 3, 7);
      x.fillStyle = "#fff3b0"; x.fillRect(dir > 0 ? cab + 8 : cab, y + 3, 1, 2); x.fillRect(dir > 0 ? cab + 8 : cab, y + 8, 1, 2);
    } else { // kurye scooter
      const f = dir > 0 ? X + w - 2 : X, b = dir > 0 ? X : X + w - 4;
      x.fillStyle = "#020205"; x.fillRect(X, y + 9, 3, 3); x.fillRect(X + w - 3, y + 9, 3, 3);
      x.fillStyle = "#55557a"; x.fillRect(X + 1, y + 9, w - 2, 1); x.fillRect(f, y + 4, 2, 6);
      x.fillStyle = "#3dff7a"; x.fillRect(b, y + 2, 4, 5);
      x.fillStyle = "#0f3a22"; x.fillRect(b + 1, y + 4, 2, 1);
      x.fillStyle = "#ff8a3d"; x.fillRect(X + 4, y + 4, 4, 5);
      x.fillStyle = "#f0c08a"; x.fillRect(X + 5, y + 2, 2, 2);
      x.fillStyle = "#ffffff"; x.fillRect(X + 4, y + 1, 4, 1);
      x.fillStyle = "#fff3b0"; x.fillRect(dir > 0 ? X + w - 1 : X, y + 4, 1, 1);
    }
  }
  function drawCup(x, cx, y, t) {
    x.fillStyle = COF_GLOW; x.fillRect(cx - 6, y, 13, 12);
    x.fillStyle = "#ffffff"; x.fillRect(cx - 3, y + 4, 6, 6); x.fillRect(cx + 3, y + 5, 2, 1); x.fillRect(cx + 4, y + 5, 1, 3); x.fillRect(cx + 3, y + 7, 2, 1);
    x.fillStyle = "#6b3a1a"; x.fillRect(cx - 2, y + 4, 4, 1);
    x.fillStyle = "#ff3fa4"; x.fillRect(cx - 3, y + 7, 6, 1);
    const s = ((t * 4) | 0) % 2;
    x.fillStyle = "#d8d8e8"; x.fillRect(cx - 1 + s, y + 1, 1, 2); x.fillRect(cx + 1 - s, y, 1, 2);
  }
  function drawPlat(x, o, X, y, t) {
    const w = o.w;
    if (o.type === "cable") {
      x.fillStyle = "#05050c"; x.fillRect(X, y + 3, w, 8);
      x.fillStyle = "#ff4d6d"; x.fillRect(X + 3, y + 4, w - 6, 2);
      x.fillStyle = "#3f7bff"; x.fillRect(X + 3, y + 6, w - 6, 2);
      x.fillStyle = "#ffd23f"; x.fillRect(X + 3, y + 8, w - 6, 2);
      x.fillStyle = "#d8d8e8"; for (let b = X + 10; b < X + w - 8; b += 14) x.fillRect(b, y + 3, 2, 8);
      x.fillStyle = "#b8b8c8"; x.fillRect(X, y + 2, 4, 10); x.fillRect(X + w - 4, y + 2, 4, 10);
      x.fillStyle = "#ffd23f"; x.fillRect(X, y + 4, 1, 6); x.fillRect(X + w - 1, y + 4, 1, 6);
    } else if (o.type === "pallet") {
      x.fillStyle = "#5a3418"; x.fillRect(X, y + 2, w, 10);
      x.fillStyle = "#a8703a"; for (let b = X + 1; b < X + w - 1; b += 5) x.fillRect(b, y + 2, 3, 10);
      x.fillStyle = "#d9a85a"; x.fillRect(X + 4, y + 3, w - 8, 7);
      x.fillStyle = "#8a5a2a"; x.fillRect(X + 4, y + 6, w - 8, 1); x.fillRect(X + (w >> 1) - 1, y + 3, 2, 7);
    } else {
      if (sunk(o)) {
        x.fillStyle = RIPPLE; x.fillRect(X + 2, y + 6, w - 4, 1); x.fillRect(X + 6, y + 9, w - 12, 1);
        return;
      }
      const wr = warn(o), bob = wr && ((t * 10) | 0) % 2 ? 1 : 0;
      y += bob;
      x.fillStyle = wr ? "#5a2a3a" : "#3a3a5a"; x.fillRect(X, y + 2, w, 10);
      x.fillStyle = "#1e2430"; x.fillRect(X + 1, y + 3, w - 2, 8);
      x.fillStyle = "#2f3a50"; x.fillRect(X + 3, y + 5, w - 14, 1); x.fillRect(X + 3, y + 8, w - 14, 1);
      const led = wr ? (((t * 8) | 0) % 2 ? "#ff4d6d" : "#5a1020") : "#3dff7a";
      x.fillStyle = led; x.fillRect(X + w - 9, y + 4, 2, 2); x.fillRect(X + w - 5, y + 4, 2, 2);
      x.fillStyle = wr ? led : "#18e0ff"; x.fillRect(X + w - 9, y + 8, 6, 1);
    }
  }
  function drawGround(x, y, base, line, curb) {
    x.fillStyle = base; x.fillRect(0, y, ARC_W, ROW);
    x.fillStyle = line; for (let i = 8; i < ARC_W; i += 16) x.fillRect(i, y + 1, 1, ROW - 1);
    x.fillRect(0, y + 6, ARC_W, 1);
    x.fillStyle = curb; x.fillRect(0, y, ARC_W, 1);
  }
  function heroAt(x, X, Y, frame, flip) {
    x.fillStyle = SHADOW; x.fillRect((X - 5) | 0, (Y + 13) | 0, 10, 2);
    drawSprite(x, frame, HERO_PAL, (X - 6) | 0, Y | 0, flip);
  }

  g.draw = (x, t) => {
    x.fillStyle = "#05050c"; x.fillRect(0, 0, ARC_W, ARC_H);
    x.save();
    if (shakeT > 0) shakeWobble(x, t);

    // ofis cephesi + kapılar
    const yD = rowY(12);
    x.fillStyle = "#2a1f45"; x.fillRect(0, yD, ARC_W, ROW);
    x.fillStyle = "#35295a"; x.fillRect(0, yD + 4, ARC_W, 1); x.fillRect(0, yD + 9, ARC_W, 1);
    for (let i = 0; i < DOORS.length - 1; i++) {
      const mx = (DOORS[i] + DOORS[i + 1]) / 2;
      for (let j = -1; j <= 1; j += 2) {
        x.fillStyle = (i + j + ((t * 0.5) | 0)) % 3 ? WIN_LIT : WIN_DIM;
        x.fillRect(mx + j * 9 - 3, yD + 3, 6, 6);
      }
    }
    for (let i = 0; i < DOORS.length; i++) {
      const X = DOORS[i] - 9, ev = doorEv[i];
      x.fillStyle = doors[i] ? "#3dff7a" : ev && ev.k === "bug" ? "#ff4d6d" : "#18e0ff"; x.fillRect(X - 1, yD, 20, ROW);
      x.fillStyle = doors[i] ? "#0f3a22" : "#081020"; x.fillRect(X + 1, yD + 2, 16, ROW - 2);
      if (doors[i]) drawSprite(x, BUST, HERO_PAL, X + 3, yD + 2);
      else if (ev && ev.k === "bug") drawSprite(x, BUG[((t * 6) | 0) % 2], BUG_PAL, X + 2, yD + 2);
      else if (ev && ev.k === "cof" && (ev.t > 1.2 || ((t * 8) | 0) % 2)) drawCup(x, DOORS[i], yD + 1, t);
    }
    // veri nehri
    const yR = rowY(11);
    x.fillStyle = "#061430"; x.fillRect(0, yR, ARC_W, ROW * 5);
    for (let r = 7; r <= 11; r++) {
      const ln = lanes[r], y = rowY(r);
      x.fillStyle = r & 1 ? BIT : BIT2;
      for (let i = 0; i < 7; i++) x.fillRect(mod(i * 41 + r * 17 + ln.s * 0.6, 272) - 8, y + 1 + ((i * 5 + r) % 10), 2 + (i % 3) * 2, 1);
    }
    for (let r = 7; r <= 11; r++) {
      const ln = lanes[r], y = rowY(r);
      for (const o of ln.objs) {
        const X = ox(ln, o) | 0;
        if (X > ARC_W || X + o.w < 0) continue;
        drawPlat(x, o, X, y, t);
        if (o.coffee) drawCup(x, X + (o.w >> 1), y, t);
        if (o.bug) drawSprite(x, BUG[((t * 6) | 0) % 2], BUG_PAL, (X + o.bug.p) | 0, y + 2, o.bug.d < 0);
      }
    }
    // orta refüj
    drawGround(x, rowY(6), "#2a2a3e", "#333349", "#55557a");
    x.fillStyle = "#8a8aa8"; x.fillRect(0, rowY(6) + ROW - 1, ARC_W, 1);
    // yol
    const yT = rowY(5);
    x.fillStyle = "#14141c"; x.fillRect(0, yT, ARC_W, ROW * 5);
    x.fillStyle = "#4a4a66";
    for (let r = 1; r <= 4; r++) { const by = rowY(r); for (let i = 0; i < ARC_W; i += 16) x.fillRect(i + 4, by, 8, 1); }
    x.fillStyle = "#ffd23f"; x.fillRect(0, yT, ARC_W, 1); x.fillRect(0, rowY(0) - 1, ARC_W, 1);
    for (let r = 1; r <= 5; r++) {
      const ln = lanes[r], y = rowY(r);
      for (const o of ln.objs) {
        const X = ox(ln, o) | 0;
        if (X > ARC_W || X + o.w < 0) continue;
        drawVeh(x, o, X, y, ln.dir);
      }
    }
    // başlangıç kaldırımı + durak
    const yS = rowY(0);
    drawGround(x, yS, "#30304a", "#3a3a56", "#8a8aa8");
    x.fillStyle = "#55557a"; x.fillRect(6, yS + 3, 1, 10);
    x.fillStyle = "#3f7bff"; x.fillRect(2, yS + 1, 9, 6);
    x.fillStyle = "#ffffff"; x.fillRect(4, yS + 2, 1, 4); x.fillRect(8, yS + 2, 1, 4); x.fillRect(5, yS + 3, 1, 1); x.fillRect(7, yS + 3, 1, 1); x.fillRect(6, yS + 4, 1, 1);
    // refüjdeki bug
    if (mbug) drawSprite(x, BUG[((t * 6) | 0) % 2], BUG_PAL, (mbug.x - 7) | 0, rowY(6) + 2, mbug.d < 0);

    // kahraman
    if (state === "dead") {
      const k = 1.5 - deadT, y = rowY(deadR) - 3, X = clamp(deadX, 4, 252);
      if (deadKind === "car") {
        const sy = Math.max(0.25, 1 - k * 4);
        drawSprite(x, HERO.stand, HURT_PAL, (X - 6) | 0, (y + 16 * (1 - sy)) | 0, false, sy);
      } else if (deadKind === "water" || deadKind === "drift") {
        const wy = rowY(deadR);
        x.save(); x.beginPath(); x.rect(0, 0, ARC_W, wy + 9); x.clip();
        drawSprite(x, HERO.jump, HERO_PAL, (X - 6) | 0, (y + Math.min(14, k * 22)) | 0, face < 0);
        x.restore();
        x.fillStyle = RIPPLE;
        const rw = 6 + ((k * 40) | 0);
        if (k < 1) { x.fillRect((X - rw / 2) | 0, wy + 9, rw, 1); x.fillRect((X - rw / 4) | 0, wy + 11, rw >> 1, 1); }
      } else if (((t * 12) | 0) % 2) {
        drawSprite(x, HERO.stand, HURT_PAL, (X - 6) | 0, y, face < 0);
      }
    } else if (state !== "title" && state !== "over" && state !== "clear") {
      const f = hopT > 0 ? hopT / 0.1 : 0;
      const X = hx + hopDX * f, Y = rowY(hr) - 3 + hopDY * f - Math.sin(Math.PI * f) * 3;
      const fr = hopT > 0 ? HERO.jump : ((gt * 2) | 0) % 6 === 0 ? HERO.walk1 : HERO.stand;
      if (!(state === "enter" && enterT < 0.25)) heroAt(x, X, Y, fr, face < 0);
    }
    efx.draw(x);
    // yağmur
    if (lvl === 6 || lvl >= 8) {
      x.fillStyle = RAIN;
      for (let i = 0; i < 36; i++) x.fillRect(mod(i * 53 - gt * 50, 270) - 8, mod(i * 31 + gt * 230, 190) + 6, 1, 4);
    }
    x.restore();
    if (flashT > 0) { x.fillStyle = "rgba(255,255,255,.45)"; x.fillRect(0, 0, ARC_W, ARC_H); }

    // HUD
    x.fillStyle = "#05050c"; x.fillRect(0, 0, ARC_W, TOPY);
    x.fillStyle = "#ff3fa4"; x.fillRect(0, TOPY - 1, ARC_W, 1);
    pxText(x, "SKOR", 3, 3, "#8a8aa8", 6); pxText(x, pad6(score), 30, 3, "#ffffff", 6);
    pxText(x, "REKOR", 72, 3, "#8a8aa8", 6); pxText(x, pad6(Math.max(hi, score)), 104, 3, "#ffd23f", 6);
    pxText(x, "SEVİYE", 148, 3, "#8a8aa8", 6); pxText(x, String(lvl), 186, 3, "#3dff7a", 6);
    for (let i = 0; i < Math.min(lives, 4); i++) drawSprite(x, HEAD, HERO_PAL, 214 + i * 10, 3);
    // süre çubuğu
    x.fillStyle = "#05050c"; x.fillRect(0, BARY - 1, ARC_W, ARC_H - BARY + 1);
    x.fillStyle = "#ff3fa4"; x.fillRect(0, BARY - 1, ARC_W, 1);
    pxText(x, "SÜRE", 3, BARY + 2, "#8a8aa8", 6);
    x.fillStyle = "#2a2a55"; x.fillRect(32, BARY + 1, 186, 7);
    x.fillStyle = "#04040a"; x.fillRect(33, BARY + 2, 184, 5);
    const tr = clamp(timeLeft / timeMax, 0, 1);
    if (tr > 0.2 || ((t * 4) | 0) % 2) { x.fillStyle = tr < 0.2 ? "#ff4d6d" : tr < 0.45 ? "#ffd23f" : "#3dff7a"; x.fillRect(33, BARY + 2, (184 * tr) | 0, 5); }
    const clock = Math.min(59, Math.floor((1 - tr) * 59));
    pxText(x, "08:" + String(clock).padStart(2, "0"), 253, BARY + 2, tr < 0.2 ? "#ff4d6d" : "#18e0ff", 6, "right");

    // katmanlar
    if (state === "title") {
      x.fillStyle = "rgba(0,0,0,.74)"; x.fillRect(0, 34, ARC_W, 118);
      pxText(x, "OFİSE", 128, 42, "#ffd23f", 16, "center");
      pxText(x, "YETİŞ!", 128, 62, "#ff3fa4", 16, "center");
      heroAt(x, 128, 84 - Math.abs(Math.sin(t * 8)) * 3, ((t * 8) | 0) % 2 ? HERO.walk1 : HERO.walk2, false);
      pxText(x, "SAAT 08:59, TOPLANTI 09:00!", 128, 106, "#8a8aa8", 6, "center");
      pxText(x, "YOLU GEÇ, VERİ NEHRİNE DÜŞME", 128, 116, "#8a8aa8", 6, "center");
      if (((t * 2) | 0) % 2) pxText(x, "A: BAŞLA", 128, 130, "#ffd23f", 8, "center");
      pxText(x, "REKOR " + pad6(hi), 128, 143, "#18e0ff", 6, "center");
    } else if (g.over) {
      arcGameOver(x, t, 56, 80, [["MESAİ BİTTİ", 64, "#ff4d6d", 16], ["SKOR " + pad6(score), 88], ["SEVİYE " + lvl, 100, "#18e0ff"]], 118, 0.8);
    } else if (state === "dead") {
      x.fillStyle = "rgba(0,0,0,.7)"; x.fillRect(0, 86, ARC_W, 22);
      pxText(x, DEATH_MSG[deadKind], 128, 89, "#ff4d6d", 8, "center");
      pxText(x, lives > 0 ? "KALAN CAN " + lives : "SON CAN GİTTİ", 128, 99, "#8a8aa8", 6, "center");
    } else if (state === "clear") {
      x.fillStyle = "rgba(0,0,0,.78)"; x.fillRect(0, 74, ARC_W, 44);
      pxText(x, "HERKES OFİSTE!", 128, 80, "#3dff7a", 12, "center");
      pxText(x, "BONUS +" + 1000 * lvl, 128, 102, "#ffd23f", 8, "center");
    } else if (bannerT > 0 && ((t * 4) | 0) % 4) {
      const li = Math.min(lvl, CROSS_NAMES.length) - 1;
      x.fillStyle = "rgba(0,0,0,.66)"; x.fillRect(0, 70, ARC_W, 44);
      pxText(x, "SEVİYE " + lvl, 128, 74, "#18e0ff", 16, "center");
      pxText(x, lvl > CROSS_NAMES.length ? "FAZLA MESAİ " + (lvl - CROSS_NAMES.length) : CROSS_NAMES[li], 128, 93, "#ffd23f", 8, "center");
      pxText(x, CROSS_TIPS[li], 128, 104, "#8a8aa8", 6, "center");
    } else if (state === "play" && timeLeft < 6 && ((t * 3) | 0) % 2) {
      pxText(x, "ACELE ET!", 128, rowY(6) + 3, "#ff4d6d", 8, "center");
    }
  };
  return g;
}

/* ── Yıldız Pilotu (pinball) ── */
// Pinball makine ekranına sığmadığı için tam ekranda açılır (oyunlar/yildiz-pilotu.js).
// Bu küçük oyun yalnızca giriş ekranıdır: açılınca tam ekranı başlatır, kapanınca "tekrar aç" bekler.
function PinballGame() {
  const g = { over: false, hint: "Yıldız Pilotu tam ekranda · A tekrar aç · Esc menü" };
  let open = false;
  const launch = () => {
    if (!window.YildizPilotu) return;
    open = true;
    window.YildizPilotu.open({ muted: !Sound.on, onClose() { open = false; for (const k in pad) pad[k] = false; padHit.clear(); } });
  };
  launch();
  g.update = () => { if (!open && (hit("a") || hit("start"))) launch(); };
  g.draw = (x, t) => {
    arcadeBackdrop(x, t);
    x.fillStyle = "rgba(0,0,0,.7)"; x.fillRect(0, 40, ARC_W, 112);
    pxText(x, "YILDIZ", 128, 52, "#b26bff", 16, "center");
    pxText(x, "PİLOTU", 128, 72, "#ffd23f", 16, "center");
    pxText(x, open ? "TAM EKRANDA OYNANIYOR" : "A: TAM EKRAN AÇ", 128, 102, ((t * 2) | 0) % 2 ? "#ffffff" : "#18e0ff", 8, "center");
    pxText(x, "REKOR " + pad6(hiGet("pinbal")), 128, 122, "#8a8aa8", 8, "center");
    pxText(x, "ESC: MENÜ", 128, 136, "#55557a", 6, "center");
  };
  return g;
}

/* ── menü, bekleme ekranı ve makine kontrolü ── */
const ARC_GAMES = [
  { name: "BLOK YAĞMURU", make: BlockGame, hi: "blok" },
  { name: "BUG AVCISI", make: BugGame, hi: "bug" },
  { name: "GECE SÜRÜŞÜ", make: RaceGame, hi: "yaris" },
  { name: "BUG İSTİLASI", make: ShooterGame, hi: "istila" },
  { name: "DUVAR KIRICI", make: BreakoutGame, hi: "duvar" },
  { name: "KABLO YILANI", make: SnakeGame, hi: "yilan" },
  { name: "OFİSE YETİŞ", make: CrossGame, hi: "ofis" },
  { name: "YILDIZ PİLOTU", make: PinballGame, hi: "pinbal" },
];
function Arcade() {
  const a = { sel: 0, game: null, t: 0 };
  a.hint = () => (a.game ? a.game.hint : "↑ ↓ oyun seç · Enter / Boşluk başla · Esc çık");
  a.update = (dt) => {
    a.t += dt;
    if (a.game) { a.game.update(dt); return; }
    const n = ARC_GAMES.length;
    if (hit("up") || hit("left")) { a.sel = (a.sel + n - 1) % n; Sound.blip(); }
    if (hit("down") || hit("right")) { a.sel = (a.sel + 1) % n; Sound.blip(); }
    if (hit("a") || hit("start")) { a.game = ARC_GAMES[a.sel].make(ARC_GAMES[a.sel].hi); Sound.credit(); updateGameHint(); }
  };
  a.draw = (x) => (a.game ? a.game.draw(x, a.t) : arcadeMenu(x, a.t, a.sel));
  a.back = () => { if (!a.game) return false; a.game = null; updateGameHint(); return true; };
  return a;
}
function arcadeBackdrop(x, t) {
  x.fillStyle = "#06061a"; x.fillRect(0, 0, ARC_W, ARC_H);
  const cols = ["#18e0ff", "#ffd23f", "#b26bff", "#3dff7a", "#ff4d6d", "#3f7bff", "#ff8a3d"];
  for (let i = 0; i < 16; i++) {
    const y = ((t * (14 + (i % 5) * 6) + i * 37) % (ARC_H + 20)) - 20;
    x.fillStyle = hexA(cols[i % cols.length], 0.35); x.fillRect(i * 16 + 4, y | 0, 7, 7); x.fillRect(i * 16 + 4, (y + 8) | 0, 7, 7);
  }
}
// Menü ve bekleme ekranında ortak: başlık (y1) + "N OYUN 1 ARADA" (y2)
function arcadeTitle(x, y1, y2) {
  pxText(x, "OYUN KÖŞESİ", 128, y1, "#ffd23f", 16, "center");
  pxText(x, ARC_GAMES.length + " OYUN 1 ARADA", 128, y2, "#ff3fa4", 8, "center");
}
// Ortak: yürüyen kahraman ve alt şerit (by: şeridin y'si, bh: yüksekliği; kahraman şeridin hemen üstünde)
function arcadeFloor(x, t, by, bh) {
  drawSprite(x, ((t * 8) | 0) % 2 ? HERO.walk1 : HERO.walk2, HERO_PAL, ((t * 40) % (ARC_W + 24)) - 12, by - 16);
  x.fillStyle = "#2b1d4a"; x.fillRect(0, by, ARC_W, bh); x.fillStyle = "#ff3fa4"; x.fillRect(0, by, ARC_W, 2);
}
// Jeton sonrası yükleme yazıları: yanıp sönen "KREDİ 01" (cx, ky) ve "YÜKLENİYOR..." (lx, ly, align)
function loadingText(x, t, cx, ky, lx, ly, align) {
  if (((t * 3) | 0) % 2) pxText(x, "KREDİ 01", cx, ky, "#ffb000", 8, "center");
  pxText(x, "YÜKLENİYOR" + ".".repeat(((t * 4) | 0) % 4), lx, ly, "#fff", 8, align);
}
function arcadeMenu(x, t, sel) {
  arcadeBackdrop(x, t);
  arcadeTitle(x, 18, 40);
  const gap = Math.min(30, 112 / ARC_GAMES.length);
  ARC_GAMES.forEach((gm, i) => {
    const y = 60 + i * gap, on = i === sel;
    x.fillStyle = on ? "rgba(255,210,63,.18)" : "rgba(0,0,0,.45)"; x.fillRect(40, y - 4, 176, gap - 4);
    if (on && ((t * 3) | 0) % 2) pxText(x, ">", 46, y, "#ffd23f", 8);
    pxText(x, gm.name, 60, y, on ? "#ffffff" : "#8a8aa8", 8);
    pxText(x, pad6(hiGet(gm.hi)), 212, y + 2, "#55557a", 6, "right");
  });
  arcadeFloor(x, t, 174, 18);
  pxText(x, "^v SEÇ  ·  A BAŞLA", 128, 180, "#fff", 6, "center");
}
function drawArcadeScreen(m, t) {
  const x = m.sCtx; x.imageSmoothingEnabled = false;
  if (m.mode === "game" && m.game) { m.game.draw(x); return; }
  arcadeBackdrop(x, t);
  if (m.mode === "loading") {
    x.fillStyle = "rgba(0,0,0,.8)"; x.fillRect(0, 0, ARC_W, ARC_H);
    loadingText(x, t, 128, 70, 128, 96, "center");
    return;
  }
  arcadeTitle(x, 34, 58);
  ARC_GAMES.forEach((gm, i) => pxText(x, gm.name, 128, 76 + i * Math.min(16, 64 / ARC_GAMES.length), "#e9e7f2", ARC_GAMES.length > 3 ? 6 : 8, "center"));
  arcadeFloor(x, t, 166, 26);
  if (((t * 2) | 0) % 2) pxText(x, "JETON AT", 128, 175, "#fff", 8, "center");
}

const arcadeActive = () => cam.focus >= 0 && machines[cam.focus] && machines[cam.focus].mode === "game";
function playPose(m) {
  const c = m.scrGroup.getWorldPosition(new V3());
  const n = new V3(0, 0, 1).applyQuaternion(m.scrGroup.getWorldQuaternion(new THREE.Quaternion()));
  const vf = THREE.MathUtils.degToRad(camera.fov), hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect);
  const portrait = camera.aspect < 0.85;
  const d = Math.max((SCREEN.h / (portrait ? 0.5 : 0.66)) / (2 * Math.tan(vf / 2)), (SCREEN.w / 0.94) / (2 * Math.tan(hf / 2)));
  const look = c.clone(); if (portrait && isTouch) look.y -= SCREEN.h * 0.42; // telefonda ekran üstte, tuşlar altta
  return { pos: c.clone().addScaledVector(n, d), look };
}
function updateGameHint() {
  const m = cam.focus >= 0 ? machines[cam.focus] : null;
  $("#gameHint").textContent = m && m.game ? m.game.hint() : "";
}
function showGameUI(on) {
  document.body.classList.toggle("gaming", on);
  $("#gameBar").classList.toggle("hidden", !on);
  $("#gamepad").classList.toggle("on", on);
  $("#focusBar").classList.toggle("hidden", on);
  for (const k in pad) pad[k] = false;
  padHit.clear();
}
function startArcade(m) {
  m.game = Arcade(); m.mode = "game";
  showGameUI(true); updateGameHint();
  const pp = playPose(m); tweenTo(pp.pos, pp.look, 0.9);
}
function exitArcade() {
  const m = machines[cam.focus]; if (!m) return;
  m.mode = "attract"; m.game = null;
  showGameUI(false);
  const f = focusPose(cam.focus); tweenTo(f.pos, f.look, 0.7);
}

/* ─────────────────────────── ekran çizimi ─────────────────────────── */
function drawScreen(m, t, dt) {
  if (m.p.arcade) { drawArcadeScreen(m, t); return; }
  const x = m.sCtx, p = m.p;
  x.imageSmoothingEnabled = false;
  if (m.mode === "loading") {
    x.fillStyle = "#000"; x.fillRect(0, 0, SW, SH);
    loadingText(x, t, 80, 34, 24, 62, "left");
    x.strokeStyle = "#444"; x.strokeRect(24.5, 82.5, 111, 7);
    x.fillStyle = p.c1; x.fillRect(26, 84, 108 * clamp(m.modeT / 1.4, 0, 1), 4);
    return;
  }
  if (m.mode === "info") {
    x.fillStyle = "#05050a"; x.fillRect(0, 0, SW, SH);
    x.fillStyle = p.c1; x.fillRect(0, 0, SW, 18);
    const nm = p.name.toUpperCase(); let fs = 8; x.font = `${fs}px "Press Start 2P"`;
    if (x.measureText(nm).width > 150) fs = 6;
    pxText(x, nm, 80, fs === 8 ? 5 : 6, "#08080c", fs, "center");
    pxText(x, p.secret ? "ARIZA GİDERİLDİ" : "OYUN BAŞLADI", 6, 24, p.c2, 6);
    x.fillStyle = "#33334a"; x.fillRect(6, 34, 148, 1);
    p.tags.slice(0, 5).forEach((tg, k) => pxText(x, "> " + tg.toUpperCase().slice(0, 17), 6, 40 + k * 11, "#e8e8f0", 6));
    if ((t * 2.5 | 0) % 2) {
      pxText(x, "AYRINTILAR", 70, 106, "#ffb000", 8, "center");
      x.fillStyle = "#ffb000"; x.beginPath(); x.moveTo(122, 107); x.lineTo(130, 107); x.lineTo(126, 113); x.fill();
    }
    return;
  }
  m.draw(x, t + m.i * 3.7, dt);
  // bekleme modu katmanı
  x.fillStyle = "rgba(0,0,0,.55)"; x.fillRect(0, 0, SW, 12);
  pxText(x, "1P 00000", 3, 2, "#fff", 6);
  pxText(x, "HI 25000", SW - 3, 2, "#ffb000", 6, "right");
  const ph = (t * 0.33 + m.i * 0.17) % 1;
  if (ph < 0.55 && !p.secret) {
    x.fillStyle = "rgba(0,0,0,.72)"; x.fillRect(0, 50, SW, 20);
    x.fillStyle = p.c1; x.fillRect(0, 50, SW, 1); x.fillRect(0, 69, SW, 1);
    const nm = p.name.toUpperCase(); x.font = '8px "Press Start 2P"';
    const big = x.measureText(nm).width + (nm.length - 1) * 2 <= 152;
    spacedText(x, nm, 80, big ? 56 : 57, "#fff", big ? 8 : 6, big ? 2 : 1);
  }
  if ((t * 2 | 0) % 2) { x.fillStyle = "rgba(0,0,0,.55)"; x.fillRect(40, 104, 80, 12); pxText(x, "JETON AT", 80, 106, "#fff", 8, "center"); }
}

/* ─────────────────────────── kamera ─────────────────────────── */
const EYE_Y = 1.62; // yürürken göz yüksekliği
const cam = {
  mode: "paper", // paper | intro | walk | focus
  pos: new V3(), look: new V3(), yaw: 0, pitch: 0,
  tween: null, focus: -1, eyeY: EYE_Y, speed: 0, walked: 0, zPrev: 0, seat: null,
};
const SPAWN = { pos: new V3(-0.6, EYE_Y, FRONT_Z - 1.0), look: new V3(2.6, 1.25, 1.6) }; // giriş kapısının hemen içi
cam.walkPose = null; // makineye geçmeden önceki yürüme konumu

function layout() {
  const w = window.innerWidth, h = window.innerHeight, a = w / h;
  quality.resize(w, h);
  camera.aspect = a; camera.fov = a < 0.85 ? 60 : 50; camera.updateProjectionMatrix();
  if (cam.mode === "focus" && !cam.tween) { const f = arcadeActive() ? playPose(machines[cam.focus]) : focusPose(cam.focus); cam.pos.copy(f.pos); cam.look.copy(f.look); }
}

function focusPose(i) {
  const g = machines[i].group, a = camera.aspect;
  const hfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * a);
  const dist = Math.max(1.6, 0.5 / Math.tan(hfov / 2));
  let ox = 0, oy = 0;
  if (ui.panelOpen) { if (window.innerWidth > 720) ox = Math.min(0.5, 0.26 * dist); else oy = -0.3 * dist; }
  return { pos: g.localToWorld(new V3(ox, 1.5 + 0.08 * (dist - 1.6), 0.2 + dist)), look: g.localToWorld(new V3(ox, 1.3 + oy, 0.16)) };
}

function setLookFromYawPitch() {
  cam.look.set(cam.pos.x + Math.sin(cam.yaw) * Math.cos(cam.pitch), cam.pos.y + Math.sin(cam.pitch), cam.pos.z - Math.cos(cam.yaw) * Math.cos(cam.pitch));
}
function yawPitchFromLook() {
  const d = cam.look.clone().sub(cam.pos).normalize();
  cam.yaw = Math.atan2(d.x, -d.z); cam.pitch = Math.asin(clamp(d.y, -1, 1));
}
function tweenTo(pos, look, dur, done, ease = easeInOut) {
  if (cam.mode === "walk") { cam.look.copy(cam.pos).add(cam.look.clone().sub(cam.pos).normalize().multiplyScalar(4)); }
  if (reduceMotion) dur = 0;
  cam.tween = { fp: cam.pos.clone(), fl: cam.look.clone(), tp: pos.clone(), tl: look.clone(), t: 0, dur, done, ease };
}

/* ─────────────────────────── arayüz ─────────────────────────── */
const ui = { panelOpen: false, secretOpen: false, hover: -1, hoverDoor: false, hoverBadge: null, busy: false };
const chipsEl = $("#chips");
PROJECTS.forEach((p, i) => {
  const b = document.createElement("button"); b.className = "chip"; b.type = "button"; b.lang = "en";
  b.innerHTML = `<b style="color:${p.c1};background:${p.c1}"></b>`;
  b.append(p.name);
  b.addEventListener("click", () => focusMachine(i));
  chipsEl.append(b);
});
const outChip = document.createElement("button"); outChip.className = "chip"; outChip.type = "button"; outChip.innerHTML = '<b style="color:#ffb347;background:#ffb347"></b>';
const outLabel = document.createTextNode("Sokağa çık"); outChip.append(outLabel); chipsEl.prepend(outChip);
outChip.addEventListener("click", () => {
  if (cam.mode !== "walk" || cam.tween || ui.busy) return;
  Sound.init(); cam.seat = null; const go = (x, z, lx, lz, dur, done) => tweenTo(new V3(x, EYE_Y, z), new V3(lx, 1.6, lz), dur, done), end = () => { cam.zPrev = cam.pos.z; yawPitchFromLook(); };
  if (isOutside()) go(0, 13.2, 0, 8, 1.1, () => go(0, 9.6, 1.5, 1, 1.3, end)); else go(0, 10.2, 0, 16, 1.1, () => go(0, 13.1, 0, 30, 1.3, end));
});
$("#ctlText").innerHTML = isTouch
  ? "Sol çubuk: yürü (sonuna kadar it: koş) · Ekranı sürükle: etrafa bak · Makineye, kediye, eşyaya dokun · Altın buton: jeton at"
  : "<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> yürü · <kbd>Shift</kbd> koş · Boşluğa tıkla: fareyle bak (GTA gibi) · <kbd>E</kbd> etkileşim · Makineye tıkla: yaklaş · <kbd>←</kbd><kbd>→</kbd> makine · <kbd>Enter</kbd> jeton at · <kbd>Esc</kbd> geri";
function updateHelp() {
  $("#help").innerHTML = isTouch ? "Çubuk: yürü · sürükle: bak · dokun: yaklaş"
    : document.pointerLockElement ? "<kbd>WASD</kbd> yürü · <kbd>Shift</kbd> koş · fare: bak · tıkla / <kbd>E</kbd>: seç · <kbd>Esc</kbd> imleci bırak"
    : "<kbd>WASD</kbd> yürü · boşluğa tıkla: fareyle bak · makineye tıkla: yaklaş · <kbd>←</kbd><kbd>→</kbd> makine";
}
updateHelp();

const SVG_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/></svg>';
const SVG_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
function renderSoundBtn() { const b = $("#soundBtn"); b.innerHTML = Sound.on ? SVG_ON : SVG_OFF; b.setAttribute("aria-pressed", String(Sound.on)); b.setAttribute("aria-label", Sound.on ? "Sesi kapat" : "Sesi aç"); }
renderSoundBtn();
$("#soundBtn").addEventListener("click", () => { Sound.init(); Sound.set(!Sound.on); renderSoundBtn(); if (Sound.on) Sound.blip(); });

function showOverviewUI(on) {
  chipsEl.classList.toggle("hidden", !on);
  $("#help").classList.toggle("hidden", !on);
  $("#stick").classList.toggle("hidden", !on);
  $("#focusBar").classList.toggle("hidden", on);
}
function setBadgeHover(b) {
  if (ui.hoverBadge === b) return;
  ui.hoverBadge = b;
  if (!b) { if (ui.hover < 0) { $("#hoverLabel").classList.remove("show"); renderer.domElement.style.cursor = ""; } return; }
  Sound.blip();
  const el = $("#hoverLabel"); el.lang = b.lang || "en";
  el.innerHTML = `<i style="color:${b.color}">★</i>`; el.append(b.name + (b.tier ? " " + b.tier : ""));
  el.classList.add("show"); renderer.domElement.style.cursor = "pointer";
}
// sokaktaki eşya ve hayvanlar: etiketi rozetlerle aynı kutuda gösterilir
const actBadge = { name: "", color: "", lang: "tr", act: true };
function setActHover(h) {
  const name = typeof h.act.label === "function" ? h.act.label(h.hit) : h.act.label;
  if (ui.hoverBadge === actBadge && actBadge.name === name) return;
  const quiet = ui.hoverBadge === actBadge && h.act.type === "contributions";
  actBadge.name = name; actBadge.color = h.act.color; if (quiet) { $("#hoverLabel").lastChild.textContent = name; return; }
  ui.hoverBadge = null; setBadgeHover(actBadge);
}
let toastT = 0;
function toast(text) { const el = $("#toast"); el.textContent = text; el.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("show"), 2800); }
/** Proje dışı bilgi paneli (profil panosu, telefon kulübesi, Katkı Apartmanı). */
function openInfo({ kicker, title, color, desc, tags = [], links }) {
  if (document.pointerLockElement) document.exitPointerLock();
  $("#pStrip").style.background = color; $("#pKicker").textContent = kicker; $("#pName").textContent = title; $("#pName").lang = "tr"; $("#pName").style.color = color; $("#pDesc").textContent = desc;
  const T = $("#pTags"); T.innerHTML = ""; tags.forEach((t) => { const e = document.createElement("span"); e.className = "tag"; e.textContent = t; T.append(e); });
  const A = $("#pActions"); A.innerHTML = "";
  links.forEach(([label, href], i) => { const a = document.createElement("a"); a.className = "btn" + (i ? "" : " primary"); a.textContent = label; a.href = href; a.target = "_blank"; a.rel = "noopener noreferrer"; A.append(a); });
  ui.panelOpen = true; $("#panel").classList.add("show"); Sound.blip();
}
const fmtDate = (d) => new Date(d).toLocaleDateString("tr-TR", { day: "numeric", month: "long" });
function runAct({ act }) {
  const gh = `https://github.com/${GITHUB_USER}`;
  if (act.type === "animal") life.pet(act.creature);
  else if (act.type === "bowl") life.fillBowl();
  else if (act.type === "vending") { Sound.clink(); setTimeout(() => life.vend(act.drop), 350); }
  else if (act.type === "car") { street.honkCar(act.car); life.sfx.horn(); }
  else if (act.type === "ball") { const b = street.ball, d = cam.look.clone().sub(cam.pos).normalize(); b.v.set(d.x * 9, 2.2 + Math.max(0, d.y) * 5, d.z * 9); b.cool = 0.4; life.sfx.kick(5); }
  else if (act.type === "bench") { cam.seat = act; tweenTo(act.pos, act.look, 0.9, () => { yawPitchFromLook(); toast("Oturdun. Kalkmak için yürü"); }); }
  else if (act.type === "phone") openInfo({ kicker: "Telefon kulübesi", title: "Bana ulaş", color: "#ff7a7a", desc: "Yeni projelere açığım. Hangi hattı çevirmek istersin?", links: [["LinkedIn", "https://www.linkedin.com/in/erkangcmn/"], ["GitHub", gh], ["X", "https://x.com/erkangcmn"], ["Instagram", "https://www.instagram.com/erkangcmn"]] });
  else if (act.type === "profile" && profile) openInfo({ kicker: "GitHub panosu · " + fmtDate(profile.updatedAt), title: profile.name, color: "#8fd8ff", desc: profile.bio, tags: [`${profile.contributions.total} yıllık katkı`, `${profile.publicRepos} açık depo`, `${profile.followers} takipçi`, ...BADGES.map((b) => b.name + (b.tier ? " " + b.tier : ""))], links: [["GitHub profili ↗", gh], ...profile.repos.slice(0, 2).map((q) => [q.name + " ↗", q.url])] });
  else if (act.type === "contributions" && profile) { const best = profile.contributions.days.reduce((a, b) => (b[1] > a[1] ? b : a)); openInfo({ kicker: "Her pencere bir gün", title: "Katkı Apartmanı", color: "#5dff8f", desc: `Son 26 haftanın GitHub katkıları bu binanın pencerelerinde yanıyor. Ne kadar parlaksa o gün o kadar çok kod yazılmış. Yılın en parlak günü ${fmtDate(best[0])}: ${best[1]} katkı.`, tags: [`Yıllık toplam ${profile.contributions.total}`], links: [["Katkı grafiği ↗", gh]] }); }
}
function setHover(i, door = false) {
  if (i >= 0) setBadgeHover(null);
  if (ui.hover === i && ui.hoverDoor === door) return;
  if (i >= 0 && i !== ui.hover) Sound.blip();
  ui.hover = i; ui.hoverDoor = door;
  const el = $("#hoverLabel");
  renderer.domElement.style.cursor = i >= 0 ? "pointer" : "";
  if (i < 0) { el.classList.remove("show"); return; }
  const p = PROJECTS[i];
  el.innerHTML = door ? "<i>●</i>Jeton kapısı · jeton at" : `<i style="color:${p.c1}">●</i>`;
  el.lang = door ? "tr" : "en";
  if (!door) el.append(p.name);
  el.classList.add("show");
}
function updateChips() { [...chipsEl.children].slice(1).forEach((c, k) => c.classList.toggle("on", k === cam.focus)); }

function openPanel(i) {
  const p = PROJECTS[i];
  $("#pStrip").style.background = `linear-gradient(90deg, ${p.c1}, ${p.c2})`;
  $("#pKicker").textContent = "Kredi 01 · oyun başladı";
  $("#pName").textContent = p.name; $("#pName").lang = "en"; $("#pName").style.color = p.c1;
  $("#pDesc").textContent = p.desc;
  const tags = $("#pTags"); tags.innerHTML = "";
  p.tags.forEach((t) => { const s = document.createElement("span"); s.className = "tag"; s.textContent = t; tags.append(s); });
  if (p.note) { const s = document.createElement("span"); s.className = "tag note"; s.textContent = p.note; tags.append(s); }
  const act = $("#pActions"); act.innerHTML = "";
  const link = (label, href, primary) => {
    const a = document.createElement(href ? "a" : "span"); a.className = "btn" + (primary && href ? " primary" : ""); a.textContent = label;
    if (href) { a.href = href; a.target = "_blank"; a.rel = "noopener noreferrer"; } else { a.setAttribute("aria-disabled", "true"); a.title = p.note || "Bağlantı yok"; }
    act.append(a);
  };
  link(p.demo ? "Canlı demo ↗" : "Canlı demo yok", p.demo, true);
  link(p.github ? "GitHub ↗" : "GitHub · özel", p.github, false);
  act.lastChild.lang = "en";
  const tagEls = tags.querySelectorAll(".tag:not(.note)"); tagEls.forEach((el) => (el.lang = "en"));
  const leave = document.createElement("button"); leave.className = "btn"; leave.type = "button"; leave.textContent = "Makineden kalk";
  leave.addEventListener("click", backToHall); act.append(leave);
  ui.panelOpen = true;
  $("#panel").classList.add("show"); $("#focusBar").classList.add("panelOpen");
  refocus();
}
// Panel(ler)i gizle; soft: sadece gizle (makine modu sıfırlanmaz, kamera yeniden odaklanmaz)
function hidePanels(sels, { soft = false } = {}) {
  ui.panelOpen = false;
  sels.forEach((s) => $(s).classList.remove("show")); $("#focusBar").classList.remove("panelOpen");
  if (soft) return;
  if (cam.focus >= 0) machines[cam.focus].mode = "attract";
  refocus();
}
function closePanel() { if (ui.panelOpen) hidePanels(["#panel"]); }
function openSecret() { ui.secretOpen = true; ui.panelOpen = true; $("#secret").classList.add("show"); $("#focusBar").classList.add("panelOpen"); refocus(); }
function closeSecret() { if (ui.secretOpen) { ui.secretOpen = false; hidePanels(["#secret"]); } }
function refocus() { if (cam.mode === "focus" && cam.focus >= 0) { const f = focusPose(cam.focus); tweenTo(f.pos, f.look, 0.6); } }

/* ─────────────────────────── akışlar ─────────────────────────── */
function focusMachine(i) {
  if (ui.busy || cam.mode === "paper" || cam.mode === "intro") return;
  if (document.pointerLockElement) document.exitPointerLock();
  i = (i + machines.length) % machines.length;
  if (cam.focus >= 0 && cam.focus !== i) machines[cam.focus].mode = "attract";
  if (ui.panelOpen) { ui.secretOpen = false; hidePanels(["#panel", "#secret"], { soft: true }); }
  if (cam.focus !== i || cam.mode !== "focus") Sound.whoosh();
  if (cam.mode === "walk" && !cam.tween) cam.walkPose = { pos: cam.pos.clone(), look: cam.look.clone() };
  cam.mode = "focus"; cam.focus = i;
  const f = focusPose(i);
  tweenTo(f.pos, f.look, 1.3);
  showOverviewUI(false); setHover(-1); updateChips();
}
function backToHall() {
  if (ui.busy) return;
  lockMouse();
  if (ui.panelOpen) { closePanel(); closeSecret(); }
  if (cam.focus >= 0) machines[cam.focus].mode = "attract";
  cam.mode = "focus"; // tween boyunca odakta say
  Sound.whoosh();
  const back = cam.walkPose || SPAWN;
  tweenTo(back.pos, back.look, 1.3, () => { cam.mode = "walk"; cam.focus = -1; yawPitchFromLook(); updateChips(); });
  showOverviewUI(true); $("#focusBar").classList.add("hidden");
}

const coins = [];
function insertCoin() {
  if (cam.mode !== "focus" || cam.focus < 0 || ui.busy || cam.tween) return;
  const m = machines[cam.focus];
  if (ui.panelOpen) { ui.secretOpen ? closeSecret() : closePanel(); }
  ui.busy = true;
  const coin = new THREE.Mesh(shared.coinGeo, shared.coinMat);
  const fwd = new V3(); camera.getWorldDirection(fwd);
  const right = new V3().crossVectors(fwd, camera.up).normalize();
  const start = camera.position.clone().addScaledVector(fwd, 0.35).addScaledVector(right, 0.12).add(new V3(0, -0.2, 0));
  const slot = m.door.localToWorld(new V3(0.07, 0.09, 0.0));
  const normal = new V3(0, 0, 1).applyQuaternion(m.group.quaternion);
  scene.add(coin);
  coins.push({ mesh: coin, start, slot, normal, t: 0, dur: reduceMotion ? 0.01 : 0.95, m, entered: false });
  Sound.tone(220, 0, 0.08, "triangle", 0.03);
}
function coinEntered(m) {
  Sound.clink(); Sound.credit();
  m.blink = 1.4;
  m.mode = "loading"; m.modeT = 0;
  if (m.p.secret && m.note && !m.noteFall) dropNote(m);
  setTimeout(() => {
    Sound.arp();
    if (m.p.arcade) { ui.busy = false; if (cam.mode === "focus" && cam.focus === m.i) startArcade(m); else m.mode = "attract"; return; }
    m.mode = "info"; m.modeT = 0; ui.busy = false;
    if (cam.mode !== "focus" || cam.focus !== m.i) { m.mode = "attract"; return; }
    if (m.p.secret) { unlockSecret(); openSecret(); }
    else openPanel(m.i);
  }, reduceMotion ? 300 : 1500);
}
function dropNote(m) {
  const n = m.note;
  const wp = n.getWorldPosition(new V3()), wq = n.getWorldQuaternion(new THREE.Quaternion());
  scene.attach(n);
  n.position.copy(wp); n.quaternion.copy(wq);
  const end = m.group.localToWorld(new V3(0.12, 0.004, 0.78));
  const endQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0.5));
  m.noteFall = { from: wp, fromQ: wq, to: end, toQ: endQ, t: 0, dur: reduceMotion ? 0.01 : 1.3 };
  setTimeout(() => Sound.fall(), 120);
}
function unlockSecret() {
  if (room.secret.on) return;
  room.secret.on = true; room.secret.t = 0;
  setTimeout(() => Sound.fanfare(), 300);
}

/* ─────────────────────────── giriş: kurallar kâğıdı ─────────────────────────── */
function closeRules() {
  const el = $("#rules");
  if (el.classList.contains("out") || $("#okBtn").disabled) return;
  el.classList.add("out");
  Sound.init(); Sound.tone(660, 0, 0.08, "square", 0.05); Sound.tone(990, 0.08, 0.14, "square", 0.05);
  if (cam.mode === "paper") {
    cam.mode = "intro";
    tweenTo(SPAWN.pos, SPAWN.look, reduceMotion ? 0 : 3.6, () => {
      cam.mode = "walk"; yawPitchFromLook(); showOverviewUI(true);
    }, (t) => 1 - Math.pow(1 - t, 2.4));
  }
  renderer.domElement.focus({ preventScroll: true });
  lockMouse();
}
// masaüstünde GTA tarzı fareyle bakış: imleç kilitlenir, Esc bırakır (yalnızca tıklama/tuş anında çalışır)
function lockMouse() {
  if (isTouch || document.pointerLockElement || !renderer.domElement.requestPointerLock) return;
  try { const pr = renderer.domElement.requestPointerLock(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {}
}
function openRules() { if (document.pointerLockElement) document.exitPointerLock(); const el = $("#rules"); el.classList.remove("out"); $("#okBtn").focus(); }
$("#okBtn").addEventListener("click", closeRules);
$("#rulesBtn").addEventListener("click", openRules);

/* ─────────────────────────── girdiler ─────────────────────────── */
const keys = new Set();
const ray = new THREE.Raycaster(); ray.layers.enable(1);
const ndc = new THREE.Vector2();
let actInside = [], actOutside = []; // dünya kurulunca dolar
let drag = null;
const stick = { x: 0, y: 0, id: null };

function pick3D(cx, cy) {
  ndc.set((cx / window.innerWidth) * 2 - 1, -(cy / window.innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  if (cam.mode === "focus" && cam.focus >= 0) {
    const d = ray.intersectObject(doorMeshes[cam.focus]);
    if (d.length) return { i: cam.focus, door: true };
  }
  const out = cam.mode === "walk" && isOutside(); // duvarın öbür tarafındaki şeyler seçilmez
  const h = ray.intersectObjects(cam.mode === "focus" ? hitBoxes : out ? actOutside : actInside, true);
  if (!h.length) return null;
  const o = h[0].object, act = o.userData.act;
  if (act) return h[0].distance <= act.range ? { act, hit: h[0], i: -1 } : null;
  if (h[0].distance > 14) return null;
  if (o.userData.badge) return { badge: o.userData.badge, i: -1 };
  return { i: o.userData.machine, door: false };
}
const cv = renderer.domElement;
// Fareyle bakış GTA gibi: masaüstünde salona bir kez tıklayınca imleç kilitlenir, fare bakışı
// doğrudan döndürür (sağa = sağa), tıklama nişangâhın gösterdiği şeyi seçer, Esc imleci bırakır.
// Dokunmatikte ve kilit yokken sürükleyerek bakılır (yine sağa sürükle = sağa bak).
const LOOK_K = 0.0024;
const mouseLocked = () => document.pointerLockElement === cv;
function lookBy(dx, dy) { cam.yaw += dx; cam.pitch = clamp(cam.pitch - dy, -0.7, 0.55); }
function hoverAt(cx, cy) {
  const h = pick3D(cx, cy);
  if (h && h.badge) { setHover(-1); setBadgeHover(h.badge); return; }
  if (h && h.act) { setHover(-1); setActHover(h); return; }
  setBadgeHover(null);
  if (h && cam.mode === "focus" && h.i === cam.focus && !h.door) setHover(-1);
  else setHover(h ? h.i : -1, h ? h.door : false);
}
function activateAt(cx, cy) {
  Sound.init();
  const h = pick3D(cx, cy);
  if (!h) return;
  if (h.act) { runAct(h); return; }
  if (h.badge && h.badge.jukebox) { Jukebox.toggle(); return; }
  if (h.badge) { Sound.blip(); if (mouseLocked()) document.exitPointerLock(); window.open(badgeUrl(h.badge), "_blank", "noopener"); return; }
  if (h.door) insertCoin();
  else if (cam.mode !== "focus" || h.i !== cam.focus) focusMachine(h.i);
}
const center = () => [window.innerWidth / 2, window.innerHeight / 2];
document.addEventListener("pointerlockchange", () => {
  const on = mouseLocked();
  document.body.classList.toggle("locked", on);
  if (!on) { setHover(-1); setBadgeHover(null); }
  updateHelp();
});
cv.addEventListener("pointerdown", (e) => {
  if (e.pointerType === "mouse" && e.button !== 0) return;
  if (mouseLocked()) return; // kilitliyken tıklama pointerup'ta işlenir
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false };
  cv.setPointerCapture(e.pointerId);
});
cv.addEventListener("pointermove", (e) => {
  if (mouseLocked()) {
    if (cam.mode === "walk" && !cam.tween) lookBy(e.movementX * LOOK_K, e.movementY * LOOK_K);
    return;
  }
  if (drag && drag.id === e.pointerId) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) drag.moved = true;
    // dokunmatik: sağa kaydır = sağa bak · fareyle sürükleme: sahneyi tutup çeker gibi (sağa sürükle = sola dön)
    if (drag.moved && cam.mode === "walk" && !cam.tween) { const k = isTouch ? 0.006 : 0.004; lookBy((e.pointerType === "mouse" ? -dx : dx) * k, dy * k * 0.8); }
    drag.x = e.clientX; drag.y = e.clientY;
    return;
  }
  if (e.pointerType !== "mouse" || cam.mode === "paper" || cam.mode === "intro") return;
  lastMouse.x = e.clientX; lastMouse.y = e.clientY;
  hoverAt(e.clientX, e.clientY);
});
cv.addEventListener("pointerup", (e) => {
  if (mouseLocked()) { if (e.button === 0 && cam.mode === "walk" && !cam.tween) activateAt(...center()); return; }
  if (!drag || drag.id !== e.pointerId) return;
  const wasDrag = drag.moved; drag = null;
  if (wasDrag || cam.mode === "paper" || cam.mode === "intro" || arcadeActive()) return;
  // masaüstünde salonda boşluğa tıklamak fareyle bakışı açar
  if (!isTouch && cam.mode === "walk" && !pick3D(e.clientX, e.clientY) && cv.requestPointerLock) { cv.requestPointerLock(); return; }
  activateAt(e.clientX, e.clientY);
});
cv.addEventListener("pointercancel", () => (drag = null));
cv.addEventListener("pointerleave", () => { if (!drag && !mouseLocked()) { setHover(-1); setBadgeHover(null); } });
cv.addEventListener("wheel", (e) => {
  if (cam.mode !== "walk" || cam.tween) return;
  e.preventDefault();
  moveBy(-Math.sign(e.deltaY) * 0.35, 0);
}, { passive: false });

const stickEl = $("#stick"), knob = stickEl.querySelector("i");
stickEl.addEventListener("pointerdown", (e) => { stick.id = e.pointerId; stickEl.setPointerCapture(e.pointerId); stickMove(e); e.stopPropagation(); });
stickEl.addEventListener("pointermove", (e) => { if (e.pointerId === stick.id) stickMove(e); });
const stickEnd = (e) => { if (e.pointerId !== stick.id) return; stick.id = null; stick.x = stick.y = 0; knob.style.transform = ""; };
stickEl.addEventListener("pointerup", stickEnd); stickEl.addEventListener("pointercancel", stickEnd);
function stickMove(e) {
  const r = stickEl.getBoundingClientRect(), R = r.width / 2;
  let dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R); const l = Math.hypot(dx, dy);
  if (l > R * 0.7) { dx *= R * 0.7 / l; dy *= R * 0.7 / l; }
  stick.x = dx / (R * 0.7); stick.y = dy / (R * 0.7);
  knob.style.transform = `translate(${dx}px, ${dy}px)`;
}

window.addEventListener("keydown", (e) => {
  const rulesOpen = !$("#rules").classList.contains("out");
  if (rulesOpen) { if (e.key === "Escape") { closeRules(); e.preventDefault(); } return; }
  if (arcadeActive()) { // oyun oynanırken tuşlar sadece oyuna gider
    if (e.key === "Escape") { if (!machines[cam.focus].game.back()) exitArcade(); e.preventDefault(); return; }
    const k = KEYMAP[e.code]; if (k) { padPress(k); e.preventDefault(); }
    return;
  }
  if (e.target.closest && e.target.closest("a, button") && e.key === "Enter") return;
  if (e.key === "Escape") {
    if (ui.secretOpen) closeSecret();
    else if (ui.panelOpen) closePanel();
    else if (cam.mode === "focus") backToHall();
    e.preventDefault(); return;
  }
  if (cam.mode === "paper" || cam.mode === "intro") return;
  if (e.code === "KeyE" && cam.mode === "walk" && !cam.tween) { mouseLocked() || ui.hoverBadge !== actBadge ? activateNear() : activateAt(lastMouse.x, lastMouse.y); e.preventDefault(); return; }
  if (e.code === "ShiftLeft" || e.code === "ShiftRight") { keys.add(e.code); return; }
  if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && cam.mode === "walk" && isOutside()) { keys.add(e.code); e.preventDefault(); return; } // sokakta oklar bakışı döndürür
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    const dir = e.key === "ArrowLeft" ? LEFT_STEP : -LEFT_STEP;
    if (cam.mode === "focus" && cam.focus >= 0) focusMachine(cam.focus + dir);
    else focusMachine(ui.hover >= 0 ? ui.hover : nearestMachine());
    e.preventDefault(); return;
  }
  if (e.key === "Enter") {
    if (cam.mode === "focus") insertCoin();
    else if (ui.hover >= 0) focusMachine(ui.hover);
    else if (isOutside()) activateNear();
    else focusMachine(nearestMachine());
    e.preventDefault(); return;
  }
  const k = e.code;
  if (["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown"].includes(k)) { keys.add(k); e.preventDefault(); }
});
window.addEventListener("keyup", (e) => { keys.delete(e.code); const k = KEYMAP[e.code]; if (k) padRelease(k); });
window.addEventListener("blur", () => keys.clear());
document.addEventListener("visibilitychange", () => { keys.clear(); if (Sound.ctx) document.hidden ? Sound.ctx.suspend() : Sound.ctx.resume(); });
const lastMouse = { x: 0, y: 0 };
/** E: nişangâhtaki şey, yoksa bakış yönündeki en yakın sokak nesnesi. */
function activateNear() {
  Sound.init(); if (pick3D(...center())) { activateAt(...center()); return; }
  const p = new V3(); let best = null, bd = 2.6;
  for (const o of isOutside() ? actOutside : actInside) { const a = o.userData.act; if (!a || a.contribution) continue; o.getWorldPosition(p); const dx = p.x - cam.pos.x, dz = p.z - cam.pos.z, d = Math.hypot(dx, dz); if (d < bd && (dx * Math.sin(cam.yaw) - dz * Math.cos(cam.yaw)) / (d || 1) > 0.3) { bd = d; best = a; } }
  if (best) runAct({ act: best });
}
function nearestMachine() {
  let best = 0, bd = Infinity;
  machines.forEach((m, i) => { const d = m.group.position.distanceTo(new V3(cam.pos.x, 0, cam.pos.z)); if (d < bd) { bd = d; best = i; } });
  return best;
}
$("#prevBtn").addEventListener("click", () => focusMachine(cam.focus + LEFT_STEP));
$("#nextBtn").addEventListener("click", () => focusMachine(cam.focus - LEFT_STEP));
$("#coinBtn").addEventListener("click", () => { Sound.init(); insertCoin(); });
$("#backBtn").addEventListener("click", backToHall);
$("#gameExit").addEventListener("click", () => { Sound.blip(); exitArcade(); });
document.querySelectorAll("#gamepad button").forEach((b) => {
  const k = b.dataset.k;
  const up = (e) => { e.preventDefault(); padRelease(k); b.classList.remove("on"); };
  b.addEventListener("pointerdown", (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); padPress(k); b.classList.add("on"); });
  b.addEventListener("pointerup", up); b.addEventListener("pointercancel", up); b.addEventListener("lostpointercapture", up);
  b.addEventListener("contextmenu", (e) => e.preventDefault());
});
$("#pClose").addEventListener("click", closePanel);
$("#sClose").addEventListener("click", closeSecret);

const tmpV = new V3(), PR = 0.3; // PR: oyuncunun yarıçapı
const isOutside = () => cam.pos.z > FACE;
/** Salon duvarları ve sokaktaki engeller; tek geçiş kapıdan. */
function collideWalls(p) {
  const halfDoor = 0.6 - PR + 0.05;
  if (p.z < FRONT_Z - 0.4) { p.x = clamp(p.x, -ROOM_X + 0.4, ROOM_X - 0.4); p.z = Math.max(p.z, -0.35); }
  else if (p.z < FACE + PR) { // cephe duvarının içi: kapı açıklığı dışında geri it
    if (Math.abs(p.x) > 0.75) p.z = cam.zPrev > FACE ? FACE + PR : FRONT_Z - 0.4;
    else p.x = clamp(p.x, -halfDoor, halfDoor);
  } else {
    p.x = clamp(p.x, -street.LIMIT_X, street.LIMIT_X);
    for (const [x0, x1, z0, z1] of street.boxes) if (p.x > x0 - PR && p.x < x1 + PR && p.z > z0 - PR && p.z < z1 + PR) {
      const d = [p.x - x0 + PR, x1 + PR - p.x, p.z - z0 + PR, z1 + PR - p.z], m = Math.min(...d), k = d.indexOf(m);
      if (k === 0) p.x = x0 - PR; else if (k === 1) p.x = x1 + PR; else if (k === 2) p.z = z0 - PR; else p.z = z1 + PR;
    }
    for (const [x, z, r] of street.circles) { const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), m = r + 0.12; if (d < m && d > 1e-4) { p.x = x + dx / d * m; p.z = z + dz / d * m; } }
  }
  cam.zPrev = p.z;
}
function moveBy(fwd, side) {
  const fx = Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);
  cam.pos.x += fx * fwd + Math.cos(cam.yaw) * side;
  cam.pos.z += fz * fwd + Math.sin(cam.yaw) * side;
  collideWalls(cam.pos);
  if (cam.pos.z > FACE) return;
  for (const m of machines) {
    const lp = m.group.worldToLocal(tmpV.copy(cam.pos));
    if (Math.abs(lp.x) < 0.62 && lp.z > -0.6 && lp.z < 0.9) { // ön tarafa ya da yana it
      const pushZ = 0.9 - lp.z, pushX = 0.62 - Math.abs(lp.x);
      if (pushZ < pushX) lp.z = 0.9; else lp.x = Math.sign(lp.x || 1) * 0.62;
      const y = cam.pos.y; cam.pos.copy(m.group.localToWorld(lp)); cam.pos.y = y;
    }
  }
  for (const o of obstacles) {
    const dx = cam.pos.x - o.x, dz = cam.pos.z - o.z, d = Math.hypot(dx, dz);
    if (d < o.r && d > 1e-4) { cam.pos.x = o.x + dx / d * o.r; cam.pos.z = o.z + dz / d * o.r; }
  }
}

/* ─────────────────────────── döngü ─────────────────────────── */
const clock = new THREE.Clock();
let elapsed = 0, rr = 0, perfAcc = 0, perfFrames = 0, perfChecks = 0;
const frustum = new THREE.Frustum(), projM = new THREE.Matrix4(), mSphere = new THREE.Sphere(new V3(), 1.1);
function frame() {
  requestAnimationFrame(frame); // en başta: bir karedeki hata döngüyü durdurup ekranı dondurmasın
  if (window.YildizPilotu && YildizPilotu.isOpen()) { clock.getDelta(); return; } // tam ekran pinball açıkken salonu çizme
  const rawDt = Math.min(clock.getDelta(), 0.5), dt = Math.min(rawDt, 0.05);
  elapsed += dt;

  // yürüme
  if (cam.mode === "walk" && !cam.tween) {
    let f = 0, s = 0;
    if (keys.has("KeyW") || keys.has("ArrowUp")) f += 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) f -= 1;
    if (keys.has("KeyD")) s += 1;
    if (keys.has("KeyA")) s -= 1;
    if (keys.has("ArrowLeft")) cam.yaw -= dt * 1.9; if (keys.has("ArrowRight")) cam.yaw += dt * 1.9;
    if (stick.id !== null) { f -= stick.y; s += stick.x; }
    if (f || s) {
      const l = Math.max(1, Math.hypot(f, s));
      const run = keys.has("ShiftLeft") || keys.has("ShiftRight") || (stick.id !== null && Math.hypot(stick.x, stick.y) > 0.96 && isOutside()), v = (isOutside() ? 2.8 : 2.3) * (run ? 1.9 : 1);
      const px = cam.pos.x, pz = cam.pos.z; if (cam.seat) cam.seat = null;
      moveBy((f / l) * v * dt, (s / l) * v * dt);
      const gone = Math.hypot(cam.pos.x - px, cam.pos.z - pz); cam.speed = lerp(cam.speed, gone / Math.max(dt, 1e-3), 0.3);
      cam.walked += gone; if (cam.walked > (run ? 1.15 : 0.78)) { cam.walked = 0; life.sfx.step(street.ground(cam.pos.x, cam.pos.z) < 0 || !isOutside()); }
    } else cam.speed = 0;
    if (!cam.seat) cam.pos.y = lerp(cam.pos.y, cam.eyeY + (isOutside() ? street.ground(cam.pos.x, cam.pos.z) : 0), 1 - Math.exp(-dt * 7));
    setLookFromYawPitch();
  }

  // kamera geçişi
  if (cam.tween) {
    const tw = cam.tween;
    tw.t += rawDt;
    const k = tw.dur > 0 ? tw.ease(clamp(tw.t / tw.dur, 0, 1)) : 1;
    cam.pos.lerpVectors(tw.fp, tw.tp, k); cam.look.lerpVectors(tw.fl, tw.tl, k);
    if (k >= 1) { cam.tween = null; tw.done && tw.done(); }
  }
  camera.position.copy(cam.pos);
  if (!reduceMotion && cam.mode !== "paper" && !arcadeActive()) { // nefes alma
    const a = cam.mode === "focus" ? 0.35 : 1;
    camera.position.y += Math.sin(elapsed * 0.7) * 0.015 * a + (cam.mode === "walk" && cam.speed > 0.3 ? Math.sin(cam.walked / 0.78 * Math.PI * 2) * 0.018 : 0);
    camera.position.x += Math.sin(elapsed * 0.37) * 0.012 * a;
  }
  camera.lookAt(cam.look);

  // jetonlar
  for (let k = coins.length - 1; k >= 0; k--) {
    const c = coins[k]; c.t += rawDt; const u = clamp(c.t / c.dur, 0, 1);
    const pre = c.slot.clone().addScaledVector(c.normal, 0.05);
    if (u < 0.78) {
      const v = easeInOut(u / 0.78);
      c.mesh.position.lerpVectors(c.start, pre, v); c.mesh.position.y += Math.sin(Math.PI * v) * 0.16;
      c.mesh.rotation.set(0, (1 - v) * Math.PI * 6, Math.PI / 2);
    } else {
      const v = (u - 0.78) / 0.22;
      c.mesh.position.lerpVectors(pre, c.slot.clone().addScaledVector(c.normal, -0.03), v);
      c.mesh.rotation.set(0, 0, Math.PI / 2);
    }
    if (u >= 1) { scene.remove(c.mesh); coins.splice(k, 1); coinEntered(c.m); }
  }

  if (mouseLocked() && cam.mode === "walk" && ((elapsed * 12) | 0) !== ((elapsed - dt) * 12 | 0)) hoverAt(...center());

  // oyun makinesi: girdiyi işle (her kare)
  if (arcadeActive()) machines[cam.focus].game.update(dt);
  padHit.clear();

  // makineler: ekranlar ~25 fps (odaktaki) ya da sırayla (diğerleri); görünmeyenler hiç çizilmez
  projM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(projM);
  const street1 = camera.position.z > FACE + 1.5; // sokaktan bakarken ekranlar küçük: daha seyrek yenilenir, ince parçalar gizlenir
  const budget = cam.mode === "focus" || street1 ? 1 : 3;
  let drawn = 0;
  for (let k = 0; k < machines.length && drawn < budget; k++) {
    const m = machines[(rr + k) % machines.length];
    if (m.i === cam.focus) continue;
    mSphere.center.set(m.group.position.x, 1.2, m.group.position.z);
    if (!frustum.intersectsSphere(mSphere)) continue;
    if (elapsed - (m.lastDraw || 0) < (street1 ? 0.3 : 0.06)) continue;
    drawScreen(m, elapsed, Math.min(0.08, elapsed - (m.lastDraw || elapsed))); m.sTex.needsUpdate = true; m.lastDraw = elapsed; drawn++;
  }
  rr = (rr + Math.max(1, drawn)) % machines.length;
  if (cam.focus >= 0) { const m = machines[cam.focus]; if (m.mode === "game" || elapsed - (m.lastDraw || 0) >= 0.04) { drawScreen(m, elapsed, Math.min(0.08, elapsed - (m.lastDraw || elapsed))); m.sTex.needsUpdate = true; m.lastDraw = elapsed; } }
  room.fine.forEach((o) => (o.visible = !street1));
  for (const m of machines) {
    const fine = !street1; if (fine !== m.fineOn) { m.fineOn = fine; m.pool.visible = m.sGlow.visible = fine; m.fine.forEach((o) => (o.visible = fine)); }
    m.modeT += dt;
    const hov = (ui.hover === m.i && !ui.hoverDoor) || cam.focus === m.i;
    const target = hov ? 1.35 : 0.92;
    const cur = m.marqMat.color.r; m.marqMat.color.setScalar(lerp(cur, target + Math.sin(elapsed * 7 + m.i) * 0.015, 1 - Math.exp(-dt * 8)));
    m.mGlow.material.opacity = lerp(m.mGlow.material.opacity, (hov ? 0.85 : 0.42) * (cam.focus === m.i ? 0.6 : 1), 1 - Math.exp(-dt * 8));
    m.pool.material.opacity = 0.3 + Math.sin(elapsed * 9 + m.i * 2) * 0.03;
    const near = clamp((camera.position.distanceTo(m.group.position) - 1.6) / 1.6, 0.12, 1);
    m.sGlow.material.opacity = (0.26 + Math.sin(elapsed * 11 + m.i) * 0.03) * near;
    if (m.blink > 0) {
      m.blink -= dt; const on = (m.blink * 10 | 0) % 2 === 0;
      m.lamps.forEach((l) => { l.mat.color.set(on ? LAMP_FLASH : LAMP_OFF); l.glow.material.opacity = on ? 1 : 0.05; });
      if (m.blink <= 0) m.lamps.forEach((l) => { l.mat.color.set(LAMP_ON); l.glow.material.opacity = 0.6; });
    }
    if (m.noteFall && m.noteFall.t < m.noteFall.dur) {
      const nf = m.noteFall; nf.t += rawDt; const u = clamp(nf.t / nf.dur, 0, 1);
      m.note.position.lerpVectors(nf.from, nf.to, u * u);
      m.note.position.x += Math.sin(u * Math.PI * 3) * 0.08 * (1 - u);
      m.note.position.z += Math.sin(u * Math.PI) * 0.25;
      m.note.quaternion.slerpQuaternions(nf.fromQ, nf.toQ, easeOut(u));
    }
    if (cam.focus === m.i && m.stick) m.stick.position.x = CTRL.stick[0] + Math.sin(elapsed * 3) * 0.003;
  }

  // neon titremesi
  const flick = Math.random() < 0.012 ? 0.55 : 1;
  room.pink.intensity = 5 * flick;
  room.neon[0].opacity = flick; room.neon[1].material.opacity = 0.35 * flick;
  const s = room.secret;
  if (s.on && s.t < 2) {
    s.t += rawDt; const on = s.t > 1.6 || Math.random() < s.t / 1.8 ? 1 : 0.1;
    s.sec.material.opacity = on; s.secGlow.material.opacity = 0.45 * on; s.secPool.material.opacity = 0.3 * on;
  }

  room2.arches.forEach((a, k) => { const on = Jukebox.playing ? 0.55 + 0.45 * Math.sin(elapsed * 8 + k * 2.1) : 0.75; a.mat.color.copy(a.base).multiplyScalar(on); });
  if (room2.jbGlow) room2.jbGlow.material.opacity = Jukebox.playing ? 0.35 + Math.sin(elapsed * 8) * 0.12 : 0.3;
  if (m_noteDone()) renderer.shadowMap.needsUpdate = true;

  // sokak: kapı, canlılar, arabalar
  const outside = isOutside(), door = room2.door, nearDoor = Math.hypot(cam.pos.x, (cam.pos.z - FACE) * 0.8) < 1.9;
  if (nearDoor && !door.open) life.sfx.bell(); door.open = nearDoor;
  door.a = lerp(door.a, nearDoor ? -1.75 : 0, 1 - Math.exp(-dt * (nearDoor ? 6 : 3))); door.g.rotation.y = door.a;
  if (!arcadeActive()) {
    life.update(dt, elapsed, cam.pos, outside);
    street.update(dt, elapsed, cam.mode === "walk" ? { x: cam.pos.x, z: cam.pos.z, speed: cam.speed } : null, { walkers: life.walkers, horn: (p) => { life.sfx.horn(clamp(1.2 - cam.pos.distanceTo(p) / 25, 0, 1)); }, kick: life.sfx.kick, goal: (n) => { life.sfx.goal(); toast(n === 1 ? "GOOOL!" : `GOOOL! Skor: ${n}`); } });
  }
  if (outside !== room.wasOut) { room.wasOut = outside; life.sfx.outdoor(outside ? 1 : 0.25); outLabel.textContent = outside ? "Salona gir" : "Sokağa çık"; setHover(-1); setBadgeHover(null); }
  room.inside.visible = !(outside && (cam.pos.z > 40 || Math.abs(cam.pos.x) > 9 + (cam.pos.z - FACE) * 2.2));
  const deep = !outside && cam.look.z < cam.pos.z && Math.abs(cam.look.z - cam.pos.z) > Math.abs(cam.look.x - cam.pos.x) * 1.4; // salonun içine bakarken sokak görünmez
  street.root.visible = !deep && cam.mode !== "focus" || cam.tween !== null;
  if (street.mirror) street.mirror.visible = quality.set.mirror && (outside ? cam.pos.z < 31 : cam.pos.z > 5); // parkın dibinden su birikintileri görünmez

  quality.render();

  // yavaş cihazda kalite kendiliğinden düşer (yalnızca gezinirken ölçülür)
  if ((cam.mode === "walk" || cam.mode === "focus") && !cam.tween) quality.sample(rawDt);
}

// not yere düştüğü karede gölgesini bir kez güncelle
function m_noteDone() {
  for (const m of machines) if (m.noteFall && !m.noteFall.shadowed && m.noteFall.t >= m.noteFall.dur) { m.noteFall.shadowed = true; return true; }
  return false;
}

// İlk kez görünen nesnenin dokusu/shader'ı o karede yüklenir ve donma yaratır (ör. vitrine dönünce).
// Bu yüzden açılışta her şeyi kamera dışında olsa da bir kez çizdiriyoruz.
async function warmUp() {
  const culled = [];
  scene.traverse((o) => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
  const coin = new THREE.Mesh(shared.coinGeo, shared.coinMat);
  coin.position.copy(cam.look); scene.add(coin);
  machines.forEach((m) => { drawScreen(m, 0, 0); m.sTex.needsUpdate = true; });
  camera.position.copy(cam.pos); camera.lookAt(cam.look);
  await quality.compile(); // sürücü paralel derlerken sayfa donmaz
  renderer.shadowMap.needsUpdate = true;
  quality.render();
  scene.remove(coin);
  culled.forEach((o) => (o.frustumCulled = true));
}

/* ─────────────────────────── sokak ve profil ─────────────────────────── */
let street, life, profile = null;
/** data/profile.json her gün GitHub'dan güncellenir; okunamazsa site-data.js'teki rozetlerle devam edilir. */
async function loadProfile() {
  try {
    const res = await fetch("data/profile.json", { cache: "no-cache", signal: AbortSignal.timeout(3000) });
    if (res.ok) { profile = await res.json(); mergeBadges(profile.badges); }
  } catch (e) { /* çevrimdışı ya da dosya yok */ }
}
function buildWorld() {
  street = buildStreet({ scene, quality, envMap: ENV_OUT, glowSprite, isTouch, profile, reduceMotion });
  life = buildLife({ scene, street, quality, Sound, std, toast, reduceMotion });
  // iki yüzlü saydam malzemeler tek geçişte çizilsin (varsayılan yol her karede shader hazırlığını tekrarlatıyor)
  scene.traverse((o) => { for (const m of [].concat(o.material || [])) if (m.transparent && m.side === THREE.DoubleSide) m.forceSinglePass = true; });
  street.root.updateMatrixWorld(true);
  quality.onDrop = (s) => { street.applyQuality(s); life.list.forEach((c) => (c.noFur = !s.fur)); layout(); };
  actInside = [...hitBoxes, ...frameMeshes, ...life.list.filter((c) => c.indoor).map((c) => c.hit)];
  actOutside = [...street.interactives, ...life.list.filter((c) => !c.indoor).map((c) => c.hit)];
}

/* ─────────────────────────── başlat ─────────────────────────── */
(async function boot() {
  const g = mkCanvas(160, 160);
  const gi = g[1].createImageData(160, 160);
  for (let i = 0; i < gi.data.length; i += 4) { const v = Math.random() * 255; gi.data[i] = gi.data[i + 1] = gi.data[i + 2] = v; gi.data[i + 3] = 255; }
  g[1].putImageData(gi, 0, 0);
  $("#grain").style.backgroundImage = `url(${g[0].toDataURL()})`;

  try {
    await Promise.race([
      Promise.all(['80px Bungee', '8px "Press Start 2P"', '40px "Permanent Marker"', '600 20px "Chakra Petch"', '700 22px "Chakra Petch"', '16px Karla'].map((f) => document.fonts.load(f, "AĞİŞÖÜÇ ağışöüç 0123"))),
      new Promise((r) => setTimeout(r, 3500)),
    ]);
  } catch (e) { /* font yüklenemezse yedek fontlarla devam */ }

  await loadProfile();
  try {
    buildShared();
    PROJECTS.forEach((p, i) => buildMachine(p, i));
    buildRoom();
    buildWorld();
  } catch (e) {
    console.error(e);
    fail("Salon kurulurken bir hata oluştu: " + e.message);
    return;
  }

  layout();
  // açılış: kamera kaldırımda, kapının dışında başlar
  cam.pos.set(0, 1.75, FRONT_Z + 3.2);
  cam.look.set(0, 1.5, 0);
  window.addEventListener("resize", layout);
  // gölgelendiriciler arkada derlenirken kurallar kâğıdı okunabilir; düğme hazır olunca açılır
  const ok = $("#okBtn"), okText = ok.textContent; ok.disabled = true; ok.textContent = "Salon hazırlanıyor…"; $("#boot").classList.add("out");
  await warmUp();
  ok.disabled = false; ok.textContent = okText; document.body.classList.add("ready");
  requestAnimationFrame(frame);
  ok.focus();
})();
// yalnızca ?debug=1 ile: test betikleri kamerayı elle konumlandırır
if (new URLSearchParams(location.search).has("debug")) window.__dbg = {
  cam, camera, scene, renderer, THREE, machines, quality, keys, runAct, pick3D, get street() { return street; }, get life() { return life; },
  view(x, y, z, lx, ly, lz) { cam.tween = null; cam.mode = "walk"; cam.pos.set(x, y, z); cam.look.set(lx, ly, lz); yawPitchFromLook(); },
};
