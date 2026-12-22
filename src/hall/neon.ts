// Neon yazı: tek çizgili harfler, köşeleri bükülmüş gerçek cam tüpler, ayaklar ve elektrotlar.
import { roundPath, tube, cyl, type Part, type Pt } from "./kit";

type Stroke = { p: number[][]; r?: number; closed?: boolean };
const O: Stroke = { p: [[0, 0], [0, 1], [0.64, 1], [0.64, 0]], r: 0.3, closed: true };
const S: Stroke = { p: [[0.6, 0.8], [0.6, 1], [0, 1], [0, 0.52], [0.6, 0.52], [0.6, 0], [0, 0], [0, 0.2]], r: 0.24 };
const dot = (x: number, y: number): Stroke => ({ p: [[x - 0.03, y], [x + 0.03, y]] });
const P: Stroke = { p: [[0, 0], [0, 1], [0.6, 1], [0.6, 0.46], [0.03, 0.46]], r: 0.26 }, tail: Stroke = { p: [[0.3, -0.06], [0.3, -0.2], [0.16, -0.25]], r: 0.06 };
const FONT: Record<string, [number, Stroke[]]> = {
  P: [0.6, [P]], R: [0.62, [P, { p: [[0.26, 0.46], [0.62, 0]] }]], O: [0.64, [O]], "Ö": [0.64, [O, dot(0.18, 1.18), dot(0.46, 1.18)]],
  J: [0.5, [{ p: [[0.5, 1], [0.5, 0], [0, 0], [0, 0.26]], r: 0.25 }]], E: [0.54, [{ p: [[0.54, 1], [0, 1], [0, 0], [0.54, 0]], r: 0.09 }, { p: [[0.05, 0.52], [0.44, 0.52]] }]],
  S: [0.6, [S]], "Ş": [0.6, [S, tail]], A: [0.68, [{ p: [[0, 0], [0.34, 1], [0.68, 0]], r: 0.1 }, { p: [[0.15, 0.33], [0.53, 0.33]] }]],
  L: [0.5, [{ p: [[0, 1], [0, 0], [0.5, 0]], r: 0.09 }]], N: [0.62, [{ p: [[0, 0], [0, 1], [0.62, 0], [0.62, 1]], r: 0.06 }]], U: [0.62, [{ p: [[0, 1], [0, 0], [0.62, 0], [0.62, 1]], r: 0.3 }]],
  I: [0, [{ p: [[0, 0], [0, 1]] }]], "İ": [0, [{ p: [[0, 0], [0, 0.98]] }, dot(0, 1.18)]], G: [0.64, [{ p: [[0.62, 0.8], [0.62, 1], [0, 1], [0, 0], [0.64, 0], [0.64, 0.46], [0.36, 0.46]], r: 0.28 }]],
  Z: [0.58, [{ p: [[0, 1], [0.58, 1], [0, 0], [0.58, 0]], r: 0.05 }]], K: [0.56, [{ p: [[0, 0], [0, 1]] }, { p: [[0.54, 1], [0.05, 0.5], [0.56, 0]], r: 0.03 }]],
  "Ç": [0.6, [{ p: [[0.6, 0.78], [0.6, 1], [0, 1], [0, 0], [0.6, 0], [0.6, 0.22]], r: 0.28 }, tail]], T: [0.6, [{ p: [[0, 1], [0.6, 1]] }, { p: [[0.3, 0.95], [0.3, 0]] }]],
};
const GAP = 0.3;
export function neonStrokes(text: string, h: number) {
  const out: { pts: Pt[]; closed: boolean }[] = []; let x = 0;
  for (const ch of text) { if (ch === " ") { x += 0.5; continue; } const [w, ss] = FONT[ch]; for (const s of ss) out.push({ closed: !!s.closed, pts: roundPath(s.p.map((q) => [q[0] + x, q[1], ...(q[2] ? [q[2]] : [])]), s.r ?? 0.02, s.closed, 6).map(([a, b]) => [a * h, b * h]) }); x += w + GAP; }
  const w = (x - GAP) * h; out.forEach((s) => s.pts.forEach((p) => { p[0] -= w / 2; p[1] -= h / 2; })); return { strokes: out, w };
}
/** Yazıyı kurar: z=0 duvar düzlemi, tüpler `off` önde. core 2: ortası beyaz parlar, 1: renk ağır basar. */
export function neonText(k: Part, text: string, h: number, color: string, sig: number, r = 0.011, off = 0.055, feet = true, core = 2) {
  const { strokes, w } = neonStrokes(text, h);
  for (const { pts, closed } of strokes) {
    k.add("lit", tube(pts.map(([x, y]) => [x, y, off]), r, 0, 7, closed), { c: color, r: sig, m: core });
    const ends = !feet ? [] : closed ? [pts[0]] : [pts[0], pts[pts.length - 1]];
    for (const [x, y] of ends) { k.add("plain", cyl(0.006, 0.006, off, 6), { c: "#9aa3b0", r: 0.2, m: 0.2, fine: true }, x, y, off / 2, Math.PI / 2); k.add("plain", cyl(r * 1.35, r * 1.35, 0.03, 8), { c: "#0c0c10", r: 0.5, fine: true }, x, y, off, Math.PI / 2); }
  }
  return w;
}
/** Tüplerin duvara vurduğu yakın hale (bulanık çizgi dokusu). */
export function neonHalo(x: CanvasRenderingContext2D, text: string, cx: number, cy: number, pxH: number) {
  const { strokes } = neonStrokes(text, pxH); x.save(); x.translate(cx, cy); x.lineCap = x.lineJoin = "round";
  for (const [blur, lw, a] of [[52, 16, 0.32], [22, 10, 0.5], [9, 6, 0.8]]) {
    x.shadowBlur = blur; x.strokeStyle = x.shadowColor = `rgba(255,255,255,${a})`; x.lineWidth = lw; x.shadowOffsetX = 4000;
    for (const s of strokes) { x.beginPath(); s.pts.forEach(([a1, b], i) => (i ? x.lineTo(a1 - 4000, -b) : x.moveTo(a1 - 4000, -b))); if (s.closed) x.closePath(); x.stroke(); }
  }
  x.restore();
}
