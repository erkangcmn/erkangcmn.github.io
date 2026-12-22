// Bina üreticisi: girintili pencere, söve, cumba, balkon, dükkân önü, silme, kiremit çatı ve çatı eşyaları.
// Her cephe kendi düzleminde (u: sola→sağa, y: yukarı, o: dışarı) kurulur; aynı kod dört yöne de çalışır.
import * as THREE from "three";
import { lin, rng, mkCanvas, mkTex, fitText, SUN, SUN_GLSL, TAU } from "./core.js";

/** Cephe düzlemi: (x, z) sol alt köşe (dışarıdan bakınca), (nx, nz) dış normal. */
export class Face {
  constructor(x, z, nx, nz, w) { Object.assign(this, { x, z, nx, nz, w, ux: nz, uz: -nx, ry: Math.atan2(nx, nz) }); }
  at(u, y, o = 0) { return [this.x + this.ux * u + this.nx * o, y, this.z + this.uz * u + this.nz * o]; }
  /** Bu düzlemden öne taşan paralel düzlem. */
  sub(u, o, w) { return new Face(...this.at(u, 0, o).filter((_, i) => i !== 1), this.nx, this.nz, w); }
}
export const faceOf = (x0, x1, z0, z1, side) => side === "n" ? new Face(x0, z1, 0, 1, x1 - x0) : side === "s" ? new Face(x1, z0, 0, -1, x1 - x0) : side === "e" ? new Face(x1, z1, 1, 0, z1 - z0) : new Face(x0, z0, -1, 0, z1 - z0);

const WALL_UV = 0.3, BRICK_UV = 0.62, WOOD_UV = 0.55, ROOF_UV = 0.42;
export class Builder {
  /** ctx: { B: Batch, wins, signs, r, blockers, light } */
  constructor(ctx) { Object.assign(this, ctx); }
  /** İnce parçalar sudaki yansımada görünmez; f içinde eklenenler yalnız asıl sahneye gider. */
  fine(f) { const m = this.B.mirror; this.B.mirror = false; f(); this.B.mirror = m; }
  q(key, F, u0, u1, y0, y1, o, col, uv, ex) { this.B.quad(key, F.at(u0, y0, o), F.at(u1, y0, o), F.at(u1, y1, o), F.at(u0, y1, o), col, uv, ex); }
  uvOf(key) { return key === "brick" ? BRICK_UV : key === "wood" ? WOOD_UV : key === "stone" ? 0.4 : key === "wall" ? WALL_UV : 0; }
  /** Duvardan taşan silme: ön, üst, alt ve yan yüzler. */
  ledge(F, u0, u1, y0, y1, o, col, key = "wall", from = 0) {
    const uv = this.uvOf(key), B = this.B; this.q(key, F, u0, u1, y0, y1, o, col, uv);
    B.quad(key, F.at(u0, y1, o), F.at(u1, y1, o), F.at(u1, y1, from), F.at(u0, y1, from), col, uv); B.quad(key, F.at(u0, y0, from), F.at(u1, y0, from), F.at(u1, y0, o), F.at(u0, y0, o), col, uv);
    B.quad(key, F.at(u0, y0, from), F.at(u0, y0, o), F.at(u0, y1, o), F.at(u0, y1, from), col, uv); B.quad(key, F.at(u1, y0, o), F.at(u1, y0, from), F.at(u1, y1, from), F.at(u1, y1, o), col, uv);
  }
  /** Profilli korniş: [o, y] noktaları alttan üste. */
  cornice(F, u0, u1, y, pts, col) { this.fine(() => this.cornice0(F, u0, u1, y, pts, col)); }
  cornice0(F, u0, u1, y, pts, col) {
    const B = this.B; for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = pts[i], [c, d] = pts[i + 1]; B.quad("wall", F.at(u0 - a, y + b, a), F.at(u1 + a, y + b, a), F.at(u1 + c, y + d, c), F.at(u0 - c, y + d, c), col, WALL_UV); }
    const L = pts[pts.length - 1]; for (const [u, s] of [[u0, -1], [u1, 1]]) for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = pts[i], [c, d] = pts[i + 1], p = [F.at(u + s * a, y + b, a), F.at(u + s * a, y + b, 0), F.at(u + s * c, y + d, 0), F.at(u + s * c, y + d, c)]; if (s < 0) p.reverse(); B.quad("wall", ...p, col, WALL_UV); }
    B.quad("wall", F.at(u0 - L[0], y + L[1], L[0]), F.at(u1 + L[0], y + L[1], L[0]), F.at(u1 + L[0], y + L[1], 0), F.at(u0 - L[0], y + L[1], 0), col, WALL_UV);
  }
  win(F, u, y, w, h, o, s = {}) { const p = F.at(u, y, o); this.wins.push({ p, ry: F.ry, w, h, cell: s.cell ?? (this.r() * 4 | 0), lit: s.lit ?? 0.02, depth: s.depth ?? 2.8, cur: s.cur ?? 0, col: s.col || "#ffd9a0", fr: s.fr || "#e6dfd0", style: s.style ?? 1 }); }
  /** Ev penceresinin rastgele hâli: yanık/sönük, perde. */
  home(fr, style, lit = 0.42) { const r = this.r, on = r() < lit; return { lit: on ? r.range(0.45, 1) : 0.012, col: on ? r.pick(["#ffd9a0", "#ffcf8c", "#ffe8c8", "#ffc27a", "#cfe0ff"]) : "#8090b0", cur: r() < 0.72 ? r.range(0.08, 0.36) : 0, depth: r.range(2.2, 3.4), fr, style }; }
  /** Açıklıklı duvar: açıklıklar [u0,u1,y0,y1]; kalan alan dikdörtgenlere bölünür, açıklığın içi girinti olur. */
  wall(F, u0, u1, y0, y1, key, col, holes = [], depth = 0.17, reveal = "#d9d0c0", ex) {
    const uv = this.uvOf(key), us = [u0, u1], ys = [y0, y1]; for (const h of holes) { us.push(h[0], h[1]); ys.push(h[2], h[3]); }
    const uniq = (a) => [...new Set(a.map((v) => +v.toFixed(3)))].sort((p, q) => p - q), U = uniq(us), Y = uniq(ys);
    for (let j = 0; j + 1 < Y.length; j++) { // yan yana boşluksuz parçalar birleşir
      const ym = (Y[j] + Y[j + 1]) / 2; let s = null; const flush = (e) => { if (s === null) return; const n = Math.max(1, Math.round((e - s) / (ym < 6 ? 1.7 : 5))); for (let k = 0; k < n; k++) this.q(key, F, s + (e - s) * k / n, s + (e - s) * (k + 1) / n, Y[j], Y[j + 1], 0, col, uv, ex); s = null; };
      for (let i = 0; i + 1 < U.length; i++) { const um = (U[i] + U[i + 1]) / 2, open = holes.some((h) => um > h[0] && um < h[1] && ym > h[2] && ym < h[3]); if (open) flush(U[i]); else if (s === null) s = U[i]; }
      flush(U[U.length - 1]);
    }
    const B = this.B; this.fine(() => { for (const [a, b, c, d] of holes) {
      B.quad("wall", F.at(a, c, 0), F.at(a, c, -depth), F.at(a, d, -depth), F.at(a, d, 0), reveal, WALL_UV); B.quad("wall", F.at(b, c, -depth), F.at(b, c, 0), F.at(b, d, 0), F.at(b, d, -depth), reveal, WALL_UV);
      B.quad("wall", F.at(a, d, -depth), F.at(b, d, -depth), F.at(b, d, 0), F.at(a, d, 0), reveal, WALL_UV); B.quad("wall", F.at(a, c, 0), F.at(b, c, 0), F.at(b, c, -depth), F.at(a, c, -depth), reveal, WALL_UV);
    } });
  }
  /** Söve, denizlik, saçak silmesi. */
  trimWin(F, u, y0, y1, w, col, hood) { this.fine(() => this.trimWin0(F, u, y0, y1, w, col, hood)); }
  trimWin0(F, u, y0, y1, w, col, hood) {
    const a = u - w / 2, b = u + w / 2, t = 0.1; this.ledge(F, a - 0.16, b + 0.16, y0 - 0.09, y0, 0.13, col);
    this.ledge(F, a - t, a, y0, y1 + t, 0.035, col); this.ledge(F, b, b + t, y0, y1 + t, 0.035, col); this.q("wall", F, a, b, y1, y1 + t, 0.035, col, WALL_UV);
    if (hood === 1) this.ledge(F, a - 0.2, b + 0.2, y1 + t + 0.06, y1 + t + 0.15, 0.16, col);
    else if (hood === 2) { const m = y1 + t; this.ledge(F, a - 0.18, b + 0.18, m, m + 0.07, 0.13, col); this.B.tri("wall", F.at(a - 0.18, m + 0.07, 0.1), F.at(b + 0.18, m + 0.07, 0.1), F.at(u, m + 0.33, 0.1), col, WALL_UV); }
  }
  rail(F, u0, u1, y, h, o) { // dövme demir korkuluk: delikli doku + küpeşte
    this.B.quad("net", F.at(u0, y, o), F.at(u1, y, o), F.at(u1, y + h, o), F.at(u0, y + h, o), "#30333a", [0, 0, (u1 - u0) / 0.9, 0, (u1 - u0) / 0.9, 1, 0, 1]);
    this.fine(() => this.ledge(F, u0, u1, y + h, y + h + 0.045, o + 0.03, "#23262c", "metal", o - 0.03));
  }
  balcony(F, u, y, w, d, col, items) {
    const a = u - w / 2, b = u + w / 2, r = this.r; this.ledge(F, a, b, y - 0.14, y, d, col); this.ledge(F, a + 0.1, b - 0.1, y - 0.24, y - 0.14, d - 0.12, col);
    this.rail(F, a + 0.03, b - 0.03, y, 0.95, d - 0.05); for (const [k, s] of [[a + 0.03, -1], [b - 0.03, 1]]) { const p = s < 0 ? [F.at(k, y, 0), F.at(k, y, d - 0.05), F.at(k, y + 0.95, d - 0.05), F.at(k, y + 0.95, 0)] : [F.at(k, y, d - 0.05), F.at(k, y, 0), F.at(k, y + 0.95, 0), F.at(k, y + 0.95, d - 0.05)]; this.B.quad("net", ...p, "#30333a", [0, 0, d / 0.9, 0, d / 0.9, 1, 0, 1]); }
    if (items === "pots") for (let k = 0; k < 3; k++) this.pot(F.at(a + 0.3 + k * (w - 0.6) / 2, y, d - 0.22), r.range(0.8, 1.1)); else if (items === "wash") this.wash(F, a + 0.1, b - 0.1, y + 1.05, d + 0.12);
  }
  pot([x, y, z], s = 1) { this.fine(() => this.pot0([x, y, z], s)); }
  pot0([x, y, z], s = 1) { const r = this.r; this.B.cyl("wall", 0.13 * s, 0.09 * s, 0.2 * s, x, y + 0.1 * s, z, "#b0633f", 6); const c = r.pick(["#5f8a42", "#6d9a4c", "#4f7a3c"]); for (let k = 0; k < 6; k++) { const a = k * 2.4, t = 0.14 * s; this.B.quad("leafy", [x - Math.cos(a) * t, y + 0.14 * s, z - Math.sin(a) * t], [x + Math.cos(a) * t, y + 0.14 * s, z + Math.sin(a) * t], [x + Math.cos(a) * t * 1.3 + 0.03, y + 0.46 * s, z + Math.sin(a) * t * 1.3], [x - Math.cos(a) * t * 1.3, y + 0.46 * s, z - Math.sin(a) * t * 1.3], k % 3 ? c : r.pick(["#d8607a", "#e0b04a", c]), [0, 0, 1, 0, 1, 1, 0, 1]); } }
  /** İpte çamaşır. */
  wash(F, u0, u1, y, o) {
    const r = this.r, B = this.B; this.ledge(F, u0, u1, y, y + 0.012, o + 0.006, "#cfcfca", "metal", o - 0.006); let u = u0 + 0.05;
    while (u < u1 - 0.25) { const w = r.range(0.24, 0.5), h = r.range(0.4, 0.75), c = r.pick(["#e4e2da", "#c25a4a", "#5d84a8", "#dcc88a", "#86a88a", "#d9d3e2", "#39465e"]), s = r.range(-0.03, 0.03); if (u + w > u1) break; const m = u + w / 2, k = r.range(0.02, 0.07); B.quad("canvas", F.at(u, y - h, o + k), F.at(m, y - h + 0.03, o - k), F.at(m, y, o), F.at(u, y, o), c, 0.6); B.quad("canvas", F.at(m, y - h + 0.03, o - k), F.at(u + w, y - h + s, o + k), F.at(u + w, y, o), F.at(m, y, o), c, 0.6); u += w + r.range(0.03, 0.16); }
  }
  dish(p, ry, s = 1) { this.fine(() => this.dish0(p, ry, s)); }
  dish0(p, ry, s = 1) { const m = new THREE.Matrix4().makeRotationY(ry).setPosition(...p), B = this.B; B.add("prop", DISH, { p: [0, 0.35 * s, 0.05], r: [1.0, 0, 0], s: [s, s, s], c: "#c9ccd0", post: m }); B.box("metal", 0.04, 0.4 * s, 0.04, 0, 0.18 * s, -0.05, "#777b82", { post: m }); B.box("metal", 0.03, 0.03, 0.4 * s, 0, 0.38 * s, 0.25 * s, "#777b82", { post: m, r: undefined }); }
  ac(F, u, y) { this.fine(() => this.ac0(F, u, y)); }
  ac0(F, u, y) { this.B.bev("prop", 0.78, 0.54, 0.3, ...F.at(u, y, 0.19), "#cfccc2", 0.03, { r: [0, F.ry, 0] }); this.B.add("metal", FAN, { p: F.at(u - 0.12, y, 0.345), r: [0, F.ry, 0], c: "#3a3d42" }); this.ledge(F, u - 0.3, u + 0.3, y - 0.33, y - 0.28, 0.34, "#55585e", "metal"); }
  pipe(F, u, y0, y1, o = 0.07) { this.fine(() => this.pipe0(F, u, y0, y1, o)); }
  pipe0(F, u, y0, y1, o = 0.07) { this.B.cyl("metal", 0.05, 0.05, y1 - y0, ...F.at(u, (y0 + y1) / 2, o), "#6a6660", 6); for (let y = y0 + 1; y < y1; y += 3) this.ledge(F, u - 0.07, u + 0.07, y, y + 0.05, o + 0.065, "#4c4a47", "metal"); this.B.cyl("metal", 0.05, 0.05, 0.26, ...F.at(u, y0 + 0.02, o + 0.08), "#6a6660", 6, { r: [F.nz * 1.0, 0, -F.nx * 1.0] }); }

  /* ── çatılar ── */
  slope(a, b, c, d, col) { // eğim yönünde kiremit uv'si; a-b saçak, c-d mahya
    const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), W = dist(a, b), ux = (b[0] - a[0]) / W, uy = (b[1] - a[1]) / W, uz = (b[2] - a[2]) / W, U = (p) => (p[0] - a[0]) * ux + (p[1] - a[1]) * uy + (p[2] - a[2]) * uz, uv = [];
    const o = (a[0] * 0.37 + a[2] * 0.53) % 1; for (const p of [a, b, c, d]) { const u = U(p), v = Math.sqrt(Math.max(0, dist(p, a) ** 2 - u * u)); uv.push(u * ROOF_UV + o, v * ROOF_UV); }
    this.B.quad("roof", a, b, c, d, col, uv);
  }
  ridge(a, b, col) { this.fine(() => this.ridge0(a, b, col)); }
  ridge0(a, b, col) { const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()), m = new THREE.Matrix4().compose(new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, new THREE.Vector3(1, L, 1)); this.B.add("roof", RIDGE, { post: m, c: col }); }
  /** type: "hip" | "gable" (mahya sokağa paralel) | "flat" */
  roof(x0, x1, z0, z1, y, type, axis, o = {}) {
    const over = o.over ?? 0.45, tone = o.tone || "#ffffff", B = this.B, r = this.r, wall = o.wall || "#cfc6b6", key = o.key || "wall", uv = this.uvOf(key);
    if (type === "flat") {
      const t = 0.22, ph = o.parapet ?? 0.75; this.blockers.push({ x0, x1, z0, z1, h: y + 0.4 }); B.quad("stone", [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], "#a39c92", 0.4);
      for (const s of ["n", "s", "e", "w"]) { const F = faceOf(x0, x1, z0, z1, s), I = faceOf(x0 + t, x1 - t, z0 + t, z1 - t, s); this.q(key, F, 0, F.w, y, y + ph, 0, wall, uv); B.quad(key, I.at(I.w, y, 0), I.at(0, y, 0), I.at(0, y + ph, 0), I.at(I.w, y + ph, 0), wall, uv); this.ledge(F, -0.05, F.w + 0.05, y + ph, y + ph + 0.09, 0.07, "#c9c1b2", "wall", -t - 0.05); }
      this.flatStuff(x0 + 0.8, x1 - 0.8, z0 + 0.8, z1 - 0.8, y, o); return y + ph;
    }
    const X0 = x0 - (o.party ? 0.02 : over), X1 = x1 + (o.party ? 0.02 : over), Z0 = z0 - over, Z1 = z1 + over, pitch = o.pitch ?? 0.5, ye = y, along = axis === "x", span = along ? Z1 - Z0 : X1 - X0, rise = span / 2 * pitch, yr = ye + rise, h = type === "hip" ? Math.min(span / 2, (along ? X1 - X0 : Z1 - Z0) / 2 - 0.05) : 0;
    this.blockers.push({ x0, x1, z0, z1, h: y + 0.15, slope: pitch, rise, axis: type === "gable" ? (along ? "x" : undefined) : undefined });
    const P = (x, yy, z) => [x, yy, z];
    if (along) { const zc = (Z0 + Z1) / 2, a = X0 + h, b = X1 - h; this.slope(P(X0, ye, Z1), P(X1, ye, Z1), P(b, yr, zc), P(a, yr, zc), tone); this.slope(P(X1, ye, Z0), P(X0, ye, Z0), P(a, yr, zc), P(b, yr, zc), tone); this.ridge(P(a, yr, zc), P(b, yr, zc), tone);
      if (h) { this.slope(P(X1, ye, Z1), P(X1, ye, Z0), P(b, yr, zc), P(b, yr, zc), tone); this.slope(P(X0, ye, Z0), P(X0, ye, Z1), P(a, yr, zc), P(a, yr, zc), tone); for (const [x, z, e] of [[X0, Z0, a], [X0, Z1, a], [X1, Z0, b], [X1, Z1, b]]) this.ridge(P(x, ye, z), P(e, yr, zc), tone); }
      else for (const [x, s] of [[x0, -1], [x1, 1]]) { const p = [P(x, ye, z0), P(x, ye, z1), P(x, yr - 0.02, zc)]; if (s > 0) p.reverse(); B.tri(key, ...p, wall, uv); } }
    else { const xc = (X0 + X1) / 2, a = Z0 + h, b = Z1 - h; this.slope(P(X1, ye, Z1), P(X1, ye, Z0), P(xc, yr, a), P(xc, yr, b), tone); this.slope(P(X0, ye, Z0), P(X0, ye, Z1), P(xc, yr, b), P(xc, yr, a), tone); this.ridge(P(xc, yr, a), P(xc, yr, b), tone);
      if (h) { this.slope(P(X0, ye, Z1), P(X1, ye, Z1), P(xc, yr, b), P(xc, yr, b), tone); this.slope(P(X1, ye, Z0), P(X0, ye, Z0), P(xc, yr, a), P(xc, yr, a), tone); for (const [x, z, e] of [[X0, Z0, a], [X1, Z0, a], [X0, Z1, b], [X1, Z1, b]]) this.ridge(P(x, ye, z), P(xc, yr, e), tone); }
      else for (const [z, s] of [[z0, -1], [z1, 1]]) { const p = [P(x1, ye, z), P(x0, ye, z), P(xc, yr - 0.02, z)]; if (s > 0) p.reverse(); B.tri(key, ...p, wall, uv); } }
    // saçak altı, alın tahtası, oluk
    const wc = o.eave || "#d8cfbe"; B.quad("wall", P(X0, ye - 0.02, Z0), P(X1, ye - 0.02, Z0), P(X1, ye - 0.02, Z1), P(X0, ye - 0.02, Z1), wc, WALL_UV);
    for (const s of ["n", "s", "e", "w"]) { if (type === "gable" && (along ? s === "e" || s === "w" : s === "n" || s === "s")) continue; const F = faceOf(X0, X1, Z0, Z1, s); this.q("wall", F, 0, F.w, ye - 0.16, ye + 0.03, 0, wc, WALL_UV); if (o.gutter !== false) this.ledge(F, 0, F.w, ye - 0.05, ye + 0.05, 0.11, "#5d5a55", "metal"); }
    if (type === "gable" && !o.party) for (const [e, s] of along ? [[X0, -1], [X1, 1]] : [[Z0, -1], [Z1, 1]]) for (const k of [-1, 1]) { // kalkan duvarı üstünde alın tahtası
      const mid = along ? (Z0 + Z1) / 2 : (X0 + X1) / 2, far = along ? (k < 0 ? Z0 : Z1) : (k < 0 ? X0 : X1), M = (v, yy) => (along ? P(e, yy, v) : P(v, yy, e)), p = [M(far, ye - 0.17), M(mid, yr - 0.17), M(mid, yr), M(far, ye)]; if ((along ? s * k : -s * k) < 0) p.reverse(); B.quad("wall", ...p, wc, WALL_UV); B.quad("wall", ...p.slice().reverse(), wc, WALL_UV); }
    const n = o.chimneys ?? 2; for (let k = 0; k < n; k++) { const x = r.range(x0 + 0.8, x1 - 0.8), z = r.range(z0 + 1.2, z1 - 1.2), d = along ? Math.min(z - Z0, Z1 - z, h ? Math.min(x - X0, X1 - x) : 99) : Math.min(x - X0, X1 - x, h ? Math.min(z - Z0, Z1 - z) : 99); this.chimney(x, ye + d * pitch - 0.35, z, r.range(1.1, 1.6)); }
    return yr;
  }
  chimney(x, y, z, h) { this.fine(() => this.chimney0(x, y, z, h)); }
  chimney0(x, y, z, h) { const B = this.B, w = this.r.range(0.5, 0.9); B.box("brick", w, h, 0.5, x, y + h / 2, z, "#e6c8b4", { uv: BRICK_UV }); B.box("stone", w + 0.16, 0.09, 0.66, x, y + h, z, "#cfc8bc", { uv: 0.4 }); for (const s of w > 0.65 ? [-1, 1] : [0]) B.cyl("roof", 0.09, 0.12, 0.34, x + s * w * 0.25, y + h + 0.2, z, "#ffffff", 7); }
  tank(x, y, z) { this.fine(() => this.tank0(x, y, z)); }
  tank0(x, y, z) { const B = this.B; for (const a of [-0.5, 0.5]) B.box("metal", 0.06, 0.5, 0.8, x + a, y + 0.25, z, "#5a5d63"); B.cyl("prop", 0.48, 0.48, 1.35, x, y + 0.95, z, "#b9bdc0", 14, { r: [0, 0, Math.PI / 2] }); B.add("metal", BOX, { p: [x, y + 0.62, z + 1.05], r: [0.6, 0, 0], s: [1.7, 0.06, 1.25], c: "#1d2a48" }); }
  flatStuff(x0, x1, z0, z1, y, o) {
    const r = this.r, B = this.B, hx = r.range(x0 + 1, x1 - 1.2), hz = z0 + (z1 - z0) * 0.3; B.box("wall", 2.2, 2.2, 2.2, hx, y + 1.1, hz, "#c9bfae", { uv: WALL_UV }); B.box("stone", 2.5, 0.14, 2.5, hx, y + 2.25, hz, "#aaa397", { uv: 0.4 }); B.box("prop", 0.9, 1.8, 0.05, hx, y + 0.9, hz + 1.11, "#59626b");
    this.tank(hx > (x0 + x1) / 2 ? x0 + 1 : x1 - 1, y, z1 - 2.6); for (let k = 0; k < 2; k++) this.dish([r.range(x0, x1), y, r.range(z0 + (z1 - z0) * 0.55, z1)], r.range(-0.4, 0.4) + Math.PI, r.range(0.8, 1.1)); if (o.wash !== false) { const F = new Face(x0 + 0.4, (z0 + z1) / 2 + 0.6, 0, 1, x1 - x0); for (const u of [0, Math.min(3.4, x1 - x0 - 0.8)]) B.box("metal", 0.05, 1.7, 0.05, x0 + 0.4 + u, y + 0.85, F.z, "#6d7076"); this.wash(F, 0.05, Math.min(3.4, x1 - x0 - 0.8), y + 1.65, 0); }
  }

  /* ── dükkân önü ── */
  shop(F, base, s) {
    const { name, col, cell, body = "#4a4038", awning = "#8f2a2a", style = 0, wallKey = "wall", tone } = s, w = F.w, B = this.B, p = 0.42, a = p, b = w - p, dw = 1.1, left = s.doorLeft, du0 = left ? a + 0.12 : b - 0.12 - dw, du1 = du0 + dw, su0 = left ? du1 + 0.2 : a + 0.12, su1 = left ? b - 0.12 : du0 - 0.2, D = 0.3, top = 2.82;
    this.wall(F, 0, w, 0, base, wallKey, tone, [[a, b, 0, top]], D, body);
    this.ledge(F, 0, a, 0, 0.42, 0.05, "#8f8a82", "stone"); this.ledge(F, b, w, 0, 0.42, 0.05, "#8f8a82", "stone");
    // girintinin içi: doğrama, vitrin, kapı
    this.q("prop", F, a, b, 0, top, -D, body, 0); const S = this.r.range(0.42, 0.62); this.ledge(F, su0 - 0.06, su1 + 0.06, 0.06, S, -D + 0.09, body, "wood", -D); this.ledge(F, su0 + 0.12, su1 - 0.12, 0.16, S - 0.1, -D + 0.12, body, "wood", -D + 0.08);
    const n = Math.max(1, Math.round((su1 - su0) / 1.7)); this.win(F, (su0 + su1) / 2, (S + 2.3) / 2 + 0.04, su1 - su0, 2.3 - S, -D + 0.03, { cell, lit: 0.72, col: "#ffe2b4", fr: body, style: 10 + n, depth: 2.8 }); this.win(F, (su0 + su1) / 2, 2.56, su1 - su0, 0.34, -D + 0.03, { cell, lit: 0.6, col: "#ffe2b4", fr: body, style: 10 + n, depth: 2.8 });
    this.win(F, (du0 + du1) / 2, 1.42, dw, 2.55, -D + 0.03, { cell, lit: 0.62, col: "#ffe2b4", fr: body, style: 5, depth: 2.8 }); this.q("wood", F, du0 + 0.1, du1 - 0.1, 0.16, 0.62, -D + 0.05, body, WOOD_UV); B.cyl("metal", 0.016, 0.016, 0.42, ...F.at(left ? du1 - 0.13 : du0 + 0.13, 1.15, -D + 0.1), "#d8c08a", 7);
    this.ledge(F, a, b, -0.02, 0.05, 0.12, "#a09a90", "stone", -D);
    // tabela, konsol silmesi
    this.ledge(F, 0.12, w - 0.12, 2.92, 3.6, 0.13, body, "wood"); this.signs.push({ F, u: w / 2, y: 3.26, o: 0.137, w: Math.min(w - 0.5, 5), h: Math.min(w - 0.5, 5) / 8, text: name, col, style }); this.cornice(F, 0.05, w - 0.05, 3.6, [[0.13, 0], [0.2, 0.05], [0.24, 0.13]], "#d9d0c0");
    if (style !== 1) for (let k = 0; k < 2; k++) { const u = w * (0.3 + 0.4 * k); this.ledge(F, u - 0.012, u + 0.012, 3.9, 3.92, 0.52, "#8a7440", "metal"); B.add("metal", CONE, { p: F.at(u, 3.86, 0.5), c: "#b89a58" }); B.add("emit", CONE_IN, { p: F.at(u, 3.808, 0.5), c: "#ffdca0", lit: false }); }
    // tente: dalgalı etekli
    if (awning) { const m = Math.max(5, Math.round((b - a) / 0.62)), st = (b - a) / m, y0 = 2.88, o0 = 0.08, y1 = 2.5, o1 = 1.2; for (let k = 0; k < m; k++) { const u = a + k * st, c = k % 2 ? "#e2d9c6" : awning; B.quad("canvas", F.at(u, y1, o1), F.at(u + st, y1, o1), F.at(u + st, y0, o0), F.at(u, y0, o0), c, 0.5); B.quad("canvas", F.at(u + st * 0.5, y1 - 0.24, o1 + 0.01), F.at(u + st, y1 - 0.17, o1), F.at(u + st, y1, o1), F.at(u, y1, o1), c, 0.5); B.tri("canvas", F.at(u, y1 - 0.17, o1), F.at(u + st * 0.5, y1 - 0.24, o1 + 0.01), F.at(u, y1, o1), c, 0.5); } this.ledge(F, a, b, y1 - 0.015, y1 + 0.02, o1 + 0.015, "#3a3a3c", "metal", o1 - 0.02); for (const u of [a + 0.06, b - 0.06]) B.quad("canvas", F.at(u, y1, o1), F.at(u, y0 - 0.05, o0), F.at(u, y0, o0), F.at(u, y1 + 0.02, o1), "#3a3a3c", 0); }
  }

  /**
   * Tam ayrıntılı sokak binası. s: { x0,x1,z0,z1, front:"n"|"s", floors, base, kind:"wood"|"plaster"|"brick", tone, trim, roof, cumba, shop, sides:{e,w} }
   */
  building(s) {
    const { x0, x1, z0, z1, front, floors, kind, tone, trim } = s, base = s.base ?? 3.85, FH = s.fh ?? 2.95, H = base + floors * FH, r = this.r, key = kind === "wood" ? "wood" : kind === "brick" ? "brick" : "wall", ex = kind === "wood" ? { rot: true } : undefined;
    const F = faceOf(x0, x1, z0, z1, front), w = F.w, n = s.cols ?? Math.max(2, Math.round(w / 2.05)), ww = s.ww ?? (kind === "wood" ? 0.92 : 1.05), wh = s.wh ?? (kind === "wood" ? 1.72 : 1.62), sill = 0.78, fr = s.frame || (kind === "wood" ? "#efe8da" : r.pick(["#e9e2d4", "#5b4632", "#dcd6ca", "#3f4b46"])), st = kind === "wood" ? 3 : 2, col = (i) => w * (i + 0.5) / n;
    const cb = s.cumba ? { a: col(s.cumba[0]) - w / n * 0.5 + 0.12, b: col(s.cumba[1]) + w / n * 0.5 - 0.12, d: s.cumbaD ?? 0.85, i0: s.cumba[0], i1: s.cumba[1] } : null, holes = [], balc = [];
    for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) {
      if (cb && i >= cb.i0 && i <= cb.i1 && f < (s.cumbaTop ?? floors)) continue;
      const y = base + f * FH, bal = s.balcony && s.balcony.includes(i) && f < floors, y0 = bal ? y + 0.06 : y + sill, y1 = y + sill + wh; holes.push([col(i) - ww / 2, col(i) + ww / 2, y0, y1]);
      this.win(F, col(i), (y0 + y1) / 2, ww, y1 - y0, -0.15, this.home(fr, bal ? 5 : st)); this.trimWin(F, col(i), y0, y1, ww, trim, s.hood ?? 0);
      if (bal) balc.push([col(i), y]); else if (r() < 0.1 && kind !== "wood") this.ac(F, col(i) + ww * 0.2, y + 0.38); else if (r() < 0.16) for (const q of [-0.25, 0.2]) this.pot(F.at(col(i) + q, y0, 0.1), 0.6);
    }
    this.wall(F, 0, w, base, H, key, tone, holes, 0.17, trim, ex);
    balc.forEach(([u, y]) => this.balcony(F, u, y + 0.04, Math.min(w / n - 0.12, 1.9), 0.85, trim, r.pick(["pots", "wash", "pots", null])));
    // cumba
    if (cb) {
      const top = base + (s.cumbaTop ?? floors) * FH, C = F.sub(cb.a, cb.d, cb.b - cb.a), m = cb.i1 - cb.i0 + 1, hh = []; for (let f = 0; f < (s.cumbaTop ?? floors); f++) for (let i = 0; i < m; i++) { const u = C.w * (i + 0.5) / m, y = base + f * FH + sill; hh.push([u - ww / 2, u + ww / 2, y, y + wh]); this.win(C, u, y + wh / 2, ww, wh, -0.15, this.home(fr, st, 0.6)); this.trimWin(C, u, y, y + wh, ww, trim, s.hood ?? 0); }
      this.wall(C, 0, C.w, base, top, key, tone, hh, 0.17, trim, ex);
      const L = new Face(...F.at(cb.a, 0, 0).filter((_, i) => i !== 1), -F.ux, -F.uz, cb.d), R = new Face(...F.at(cb.b, 0, cb.d).filter((_, i) => i !== 1), F.ux, F.uz, cb.d); // yan yüzler
      for (const S of [L, R]) { const sh = []; for (let f = 0; f < (s.cumbaTop ?? floors); f++) { const y = base + f * FH + sill; sh.push([cb.d / 2 - 0.24, cb.d / 2 + 0.24, y, y + wh]); this.win(S, cb.d / 2, y + wh / 2, 0.48, wh, -0.12, this.home(fr, 4, 0.6)); this.trimWin(S, cb.d / 2, y, y + wh, 0.48, trim, 0); } this.wall(S, 0, cb.d, base, top, key, tone, sh, 0.14, trim, ex); }
      this.B.quad("wall", F.at(cb.a, base, 0), F.at(cb.b, base, 0), F.at(cb.b, base, cb.d), F.at(cb.a, base, cb.d), trim, WALL_UV); this.ledge(C, -0.06, C.w + 0.06, base - 0.02, base + 0.14, 0.06, trim, "wall", -cb.d);
      for (let k = 0; k <= m; k++) { const u = cb.a + 0.08 + (cb.b - cb.a - 0.16) * k / m, t = 0.07, arc = s.shop ? [[0, -0.13], [0.3, -0.12], [0.55, -0.08], [cb.d - 0.06, -0.02]] : [[0, -0.62], [0.12, -0.42], [0.34, -0.22], [cb.d - 0.06, -0.02]]; for (let q = 0; q < 3; q++) { const [oa, ya] = arc[q], [ob, yb] = arc[q + 1]; this.B.quad("wall", F.at(u - t, base + ya, oa), F.at(u + t, base + ya, oa), F.at(u + t, base + yb, ob), F.at(u - t, base + yb, ob), trim, WALL_UV); for (const e of [-1, 1]) { const g = [F.at(u + e * t, base + ya, oa), F.at(u + e * t, base - 0.02, oa), F.at(u + e * t, base - 0.02, ob), F.at(u + e * t, base + yb, ob)]; if (e > 0) g.reverse(); this.B.quad("wall", ...g, trim, WALL_UV); } } } // eli böğründe
      if ((s.cumbaTop ?? floors) < floors || s.roof === "flat") { this.ledge(C, -0.08, C.w + 0.08, top, top + 0.12, 0.08, trim, "wall", -cb.d); if ((s.cumbaTop ?? floors) < floors) this.rail(C, 0, C.w, top + 0.12, 0.8, -0.04); }
    }
    // kat silmeleri, köşe taşları, korniş
    for (let f = s.shop ? 0 : 1; f < floors; f++) if (kind !== "wood" || f === 0) this.ledge(F, 0, w, base + f * FH - 0.08, base + f * FH + 0.06, 0.07, trim);
    if (kind === "wood") for (const u of [0, w - 0.16]) this.ledge(F, u, u + 0.16, base, H, 0.045, trim); else if (s.quoins) for (let y = base + 0.1, k = 0; y < H - 0.4; y += 0.42, k++) for (const e of [0, 1]) { const q = k % 2 ? 0.42 : 0.28; this.ledge(F, e ? w - q : 0, e ? w : q, y, y + 0.38, 0.045, trim); }
    this.cornice(F, 0, w, H - 0.42, [[0.05, 0], [0.08, 0.12], [0.2, 0.2], [0.24, 0.34], [0.34, 0.42]], trim);
    this.pipe(F, 0.16, 0.1, H - 0.4, 0.09); if (r() < 0.5) this.dish(F.at(w - 0.5, H - 1.4, 0.2), F.ry, 0.8);
    if (s.shop) this.shop(F, base, { ...s.shop, wallKey: kind === "brick" ? "brick" : "wall", tone: kind === "wood" ? trim : tone }); else if (s.ground) s.ground(F, base); else this.wall(F, 0, w, 0, base, key === "wood" ? "wall" : key, tone);
    // arka ve yan cepheler: sade ama pencereli
    const back = faceOf(x0, x1, z0, z1, front === "n" ? "s" : "n"); this.plain(back, H, key, tone, fr, trim, ex);
    for (const e of ["e", "w"]) { const S = faceOf(x0, x1, z0, z1, e), m = s.sides && s.sides[e]; if (m === "full") this.sideFull(S, base, floors, FH, key, tone, trim, fr, st, ww, wh, ex, s); else if (m === "win") this.plain(S, H, key, tone, fr, trim, ex, true); else this.q(key === "wood" ? "wall" : key, S, 0, S.w, 0, H, 0, key === "wood" ? "#a89c8a" : tone, this.uvOf(key === "wood" ? "wall" : key)); }
    this.roof(x0, x1, z0, z1, H, s.roof, s.axis || "x", { party: s.party, over: s.over, key: key === "wood" ? "wall" : key, wall: tone, eave: trim, tone: s.tile, chimneys: s.chimneys, pitch: s.pitch, wash: s.wash });
    return H;
  }
  sideFull(S, base, floors, FH, key, tone, trim, fr, st, ww, wh, ex, s) { const m = Math.max(2, Math.round(S.w / 2.4)), holes = []; for (let f = 0; f < floors; f++) for (let i = 0; i < m; i++) { const u = S.w * (i + 0.5) / m, y = base + f * FH + 0.78; holes.push([u - ww / 2, u + ww / 2, y, y + wh]); this.win(S, u, y + wh / 2, ww, wh, -0.15, this.home(fr, st)); this.trimWin(S, u, y, y + wh, ww, trim, s.hood ?? 0); } this.wall(S, 0, S.w, base, base + floors * FH, key, tone, holes, 0.17, trim, ex); this.ledge(S, 0, S.w, base - 0.08, base + 0.06, 0.07, trim); this.cornice(S, 0, S.w, base + floors * FH - 0.42, [[0.05, 0], [0.08, 0.12], [0.2, 0.2], [0.24, 0.34], [0.34, 0.42]], trim); if (s.sideShop) this.shop(S, base, s.sideShop); else { this.wall(S, 0, S.w, 0, base, key === "wood" ? "wall" : key, tone); for (let i = 0; i < m; i++) this.win(S, S.w * (i + 0.5) / m, 1.9, ww, 1.4, 0.02, this.home(fr, st)); } }
  /** Uzaktan görülen cephe: düz duvar, pencereler gölgelendiricide. */
  plain(F, H, key, tone, fr, trim, ex, few) {
    this.q(key, F, 0, F.w, 0, H, 0, tone, this.uvOf(key), ex); const n = Math.max(1, Math.round(F.w / (few ? 3.4 : 2.5))); for (let y = 1.0; y + 1.6 < H; y += 2.95) for (let i = 0; i < n; i++) if (this.r() < (few ? 0.75 : 0.92)) { const u = F.w * (i + 0.5) / n; this.win(F, u, y + 0.75, 0.95, 1.4, 0.015, this.home(fr, 2, 0.4)); }
  }
  /** Yalnız çatısı ve üst katları görülen mahalle dolgusu. */
  filler(x0, x1, z0, z1, H, o) {
    const { tone, key = "wall", roof = "gable", axis = "x", tile, faces = "nsew" } = o, fr = this.r.pick(["#e9e2d4", "#6b5540", "#dcd6ca"]);
    for (const s of "nsew") { if (o.open === s) continue; const F = faceOf(x0, x1, z0, z1, s); if (faces.includes(s)) this.plain(F, H, key, tone, fr); else this.q(key, F, 0, F.w, 0, H, 0, tone, this.uvOf(key)); }
    this.roof(x0, x1, z0, z1, H, roof, axis, { over: 0.35, key, wall: tone, tone: tile, gutter: false, chimneys: 1 + (this.r() * 2 | 0), wash: this.r() < 0.6 });
  }
}
const DISH = new THREE.SphereGeometry(0.42, 12, 4, 0, TAU, 0, 0.85), FAN = new THREE.CircleGeometry(0.2, 14), RIDGE = new THREE.CylinderGeometry(0.11, 0.11, 1, 6, 1, true), BOX = new THREE.BoxGeometry(1, 1, 1), CONE = new THREE.CylinderGeometry(0.025, 0.1, 0.11, 10, 1, true), CONE_IN = new THREE.CircleGeometry(0.095, 10).rotateX(Math.PI / 2);
DISH.translate(0, -0.42, 0); DISH.scale(1, -1, 1); DISH.index.array.reverse(); DISH.computeVertexNormals();

/* ── dokular ── */
export function railTexture() {
  const [c, x] = mkCanvas(256, 256); x.strokeStyle = "#fff"; x.lineCap = "round"; x.lineWidth = 9; x.beginPath(); x.moveTo(0, 246); x.lineTo(256, 246); x.moveTo(0, 60); x.lineTo(256, 60); x.stroke(); x.lineWidth = 8;
  for (let k = 0; k < 6; k++) { const X = 21 + k * 42.67; x.beginPath(); x.moveTo(X, 0); x.lineTo(X, 256); x.stroke(); } x.lineWidth = 6; for (let k = 0; k < 3; k++) { const X = 42.6 + k * 85.3; for (const s of [-1, 1]) { x.beginPath(); x.arc(X + s * 9, 118, 9, 0, 5); x.stroke(); x.beginPath(); x.arc(X + s * 9, 188, 9, 1, 6); x.stroke(); } x.beginPath(); x.arc(X, 30, 13, 0, 7); x.stroke(); }
  return mkTex(c, { repeat: true });
}
/** Tabela atlası. style 0: boyalı ahşap, 1: neon, 2: ışıklı kutu. */
export function signAtlas(list) {
  const W = 1024, H = 128, rows = Math.ceil(list.length / 2), [c, x] = mkCanvas(W * 2, H * rows), G = ["#123a2c", "#4a1518", "#152a4a", "#3a2412", "#2b2b2b"]; x.textAlign = "center"; x.textBaseline = "middle";
  list.forEach((s, i) => {
    const X = (i % 2) * W, Y = (i >> 1) * H; x.save(); x.beginPath(); x.rect(X, Y, W, H); x.clip(); x.translate(X, Y);
    if (s.style === 1) { x.fillStyle = s.bg || "#0d0c14"; x.fillRect(0, 0, W, H); x.strokeStyle = s.col; x.lineWidth = 5; x.globalAlpha = 0.7; x.strokeRect(12, 11, W - 24, H - 22); x.globalAlpha = 1; fitText(x, s.text, 84, 900); x.shadowColor = s.col; x.shadowBlur = 24; x.fillStyle = s.col; x.fillText(s.text, W / 2, 68); x.shadowBlur = 0; x.lineWidth = 2; x.strokeStyle = "#fff"; x.globalAlpha = 0.75; x.strokeText(s.text, W / 2, 68); }
    else if (s.style === 2) { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#d9ccb0"); g.addColorStop(0.5, "#f4e8cc"); g.addColorStop(1, "#cdbd9c"); x.fillStyle = g; x.fillRect(0, 0, W, H); x.fillStyle = s.ink || "#7a1c1c"; x.fillRect(0, 0, W, 12); x.fillRect(0, H - 12, W, 12); fitText(x, s.text, 80, 900); x.fillText(s.text, W / 2, 68); }
    else { x.fillStyle = G[i % G.length]; x.fillRect(0, 0, W, H); x.strokeStyle = "#a8843e"; x.lineWidth = 4; x.strokeRect(14, 12, W - 28, H - 24); x.lineWidth = 1.5; x.strokeRect(22, 20, W - 44, H - 40); fitText(x, s.text, 72, 860); x.fillStyle = "#1a1208"; x.fillText(s.text, W / 2 + 3, 70); const g = x.createLinearGradient(0, 34, 0, 100); g.addColorStop(0, "#e8c878"); g.addColorStop(1, "#b98f48"); x.fillStyle = g; x.fillText(s.text, W / 2, 66); }
    x.restore();
  });
  const t = mkTex(c); t.userData = { rows }; return t;
}
export function signGeometry(B, signs) { const rows = Math.ceil(signs.length / 2), e = 0.004; signs.forEach((s, i) => { const u0 = (i % 2) / 2 + e / 2, u1 = u0 + 0.5 - e, v1 = 1 - (i >> 1) / rows - e, v0 = v1 - 1 / rows + 2 * e, F = s.F, a = s.u - s.w / 2, b = s.u + s.w / 2, y = s.y - s.h / 2, k = s.style === 1 ? "#ffffff" : s.style === 2 ? "#c8c8c8" : "#a9a9a9"; B.quad("sign", F.at(a, y, s.o), F.at(b, y, s.o), F.at(b, y + s.h, s.o), F.at(a, y + s.h, s.o), k, [u0, v0, u1, v0, u1, v1, u0, v1], { lit: false }); }); }

/** 4x3 hücre: 0-3 ev odası, 4-11 dükkân arka duvarı. */
function roomAtlas() {
  const S = 256, [c, x] = mkCanvas(S * 4, S * 3), r = rng(42);
  const cell = (i, f) => { x.save(); x.beginPath(); x.rect((i % 4) * S, (i / 4 | 0) * S, S, S); x.clip(); x.translate((i % 4) * S, (i / 4 | 0) * S); f(); x.restore(); };
  const wall = (col) => { x.fillStyle = col; x.fillRect(0, 0, S, S); }, rect = (col, a, b, w, h) => { x.fillStyle = col; x.fillRect(a, b, w, h); };
  ["#b98a55", "#8f9a86", "#a8785f", "#7f89a3"].forEach((w, i) => cell(i, () => { wall(w); rect("#5b4230", 20 + i * 20, 170, 120, 86); rect("#c9a26b", 150, 60, 60, 46); rect("#40576a", 156, 66, 48, 34); if (i % 2) { rect("#4a3323", 30, 60, 70, 110); for (let k = 0; k < 18; k++) rect(r.pick(["#c44", "#48a", "#db6", "#6a5", "#eee"]), 34 + (k % 6) * 11, 66 + (k / 6 | 0) * 34, 9, 27); } else { rect("#e8d9b0", 60, 40, 44, 40); rect("#2f6d3f", 200, 130, 40, 60); } }));
  const shelves = (i, bg, cols, rows, n) => cell(i, () => { wall(bg); for (let q = 0; q < rows; q++) { const y = 20 + q * (220 / rows), h = 220 / rows - 14; for (let k = 0; k < n; k++) { const w = 240 / n; rect(r.pick(cols), 8 + k * w, y + h * r.range(0.05, 0.35), w - 2, h); } rect("#3b2a1c", 4, y + h, 248, 7); } });
  shelves(4, "#d8d2be", ["#c33", "#2a7", "#eb3", "#37c", "#ddd", "#d73"], 5, 20);
  cell(5, () => { wall("#cfe3ea"); for (const a of [20, 100, 180]) { rect("#555", a, 40, 60, 90); rect("#dff4ff", a + 4, 44, 52, 82); rect("#a01c1c", a + 8, 165, 44, 60); rect("#ccc", a + 24, 225, 12, 30); } });
  cell(6, () => { wall("#c98a4b"); rect("#7a3b1c", 0, 190, 256, 66); for (const a of [20, 100, 180]) { rect("#fff3d8", a, 160, 60, 10); rect("#6a4a2f", a + 26, 170, 8, 60); } rect("#f5e6c4", 60, 30, 136, 60); for (let k = 0; k < 4; k++) { rect("#8a4a2a", 72, 38 + k * 12, 70, 4); rect("#8a4a2a", 160, 38 + k * 12, 22, 4); } });
  shelves(7, "#f2f7f5", ["#fff", "#cfe9e2", "#e33", "#7bb", "#9cf"], 6, 16); shelves(8, "#e9dcc6", ["#e55", "#59d", "#fb4", "#8c6", "#a6d", "#fff"], 4, 34);
  cell(9, () => { wall("#7c5a3b"); for (let k = 0; k < 11; k++) rect(r.pick(["#7a2d2d", "#2d4a7a", "#3b3b3b", "#c9b27a", "#4e6b45", "#8a7a9a"]), 12 + k * 21, 50, 17, 130); rect("#3a2817", 4, 42, 248, 8); rect("#54371f", 0, 200, 256, 56); });
  cell(10, () => { wall("#3a2436"); for (let q = 0; q < 3; q++) for (let k = 0; k < 6; k++) { const a = 10 + k * 41, b = 16 + q * 60; rect(r.pick(["#e64", "#4ad", "#fc5", "#a4e", "#5d8", "#eee"]), a, b, 36, 42); x.fillStyle = "rgba(0,0,0,.6)"; x.beginPath(); x.arc(a + 18, b + 21, 11, 0, TAU); x.fill(); } rect("#20141c", 0, 200, 256, 56); });
  cell(11, () => { wall("#5c4a34"); for (let q = 0; q < 3; q++) for (let j = 0; j < 7; j++) { const X = 18 + j * 37, Y = 78 + q * 74, c = r.pick(["#c8405a", "#d8a830", "#d8d0c8", "#9a5ab0", "#c86a30"]); for (let k = 0; k < 26; k++) { x.fillStyle = r.pick(["#2f5a30", "#3f7040", "#26482a"]); x.beginPath(); x.ellipse(X + r.range(-17, 17), Y - 14 + r.range(-20, 12), 3, 8, r() * 3, 0, TAU); x.fill(); } for (let k = 0; k < 16; k++) { x.fillStyle = c; x.globalAlpha = r.range(0.7, 1); x.beginPath(); x.arc(X + r.range(-15, 15), Y - 24 + r.range(-14, 10), r.range(2.5, 4.5), 0, TAU); x.fill(); } x.globalAlpha = 1; rect("#4a4f55", X - 12, Y, 24, 22); rect("#3b2a1c", 0, Y + 22, 256, 6); } });
  return mkTex(c, { aniso: 4 });
}
/* ── pencereler: içi varmış gibi görünen (interior mapping), doğraması ve gökyüzü yansıması olan tek çizim ── */
const WIN_VS = `
attribute vec4 aInfo; attribute vec3 aCol; attribute vec4 aFr; varying vec2 vUv; varying vec3 vP,vD,vW,vNw; flat varying vec3 vSz,vC; flat varying vec4 vI,vF;
#include <fog_pars_vertex>
void main(){ mat4 M=modelMatrix*instanceMatrix; vec3 S=vec3(length(M[0].xyz),length(M[1].xyz),length(M[2].xyz)); vec3 c=(inverse(M)*vec4(cameraPosition,1.)).xyz;
 vUv=uv; vI=aInfo; vC=aCol; vF=aFr; vSz=S; vP=position*S; vD=(position-c)*S; vW=(M*vec4(position,1.)).xyz; vNw=normalize(M[2].xyz); vec4 mvPosition=viewMatrix*vec4(vW,1.); gl_Position=projectionMatrix*mvPosition;
 #include <fog_vertex>
}`;
const WIN_FS = `
uniform sampler2D uAtlas; varying vec2 vUv; varying vec3 vP,vD,vW,vNw; flat varying vec3 vSz,vC; flat varying vec4 vI,vF;
#include <common>
#include <fog_pars_fragment>
${SUN_GLSL}
vec3 sky(vec3 r){ float s=max(dot(normalize(r.xz+1e-4),normalize(uSunDir.xz)),0.); vec3 h=mix(vec3(.17,.14,.22),vec3(.95,.42,.2),s*s*s); return mix(h,vec3(.035,.05,.13),smoothstep(0.,.55,r.y))*smoothstep(-.12,.3,r.y); }
void main(){ // vI: x=hücre, y=ışık, z=derinlik, w=perde · vF: doğrama rengi, w=biçim
 vec3 d=normalize(vD), H=vec3(vSz.xy*.5+vec2(.25,.12),0.); vec3 q=1./d;
 float tx=((d.x>0.?H.x:-H.x)-vP.x)*q.x, ty=((d.y>0.?H.y:-H.y)-vP.y)*q.y, tz=-vI.z*q.z; if(tz<0.) tz=1e3; float t=min(tx,min(ty,tz));
 vec3 h=vP+d*t; vec2 u=h.xy/(2.*H.xy)+.5; vec3 col; float dep=clamp(-h.z/vI.z,0.,1.); vec2 cell=vec2(mod(vI.x,4.),floor(vI.x/4.));
 if(t==tz) col=texture2D(uAtlas,(vec2(cell.x,2.-cell.y)+clamp(u,.02,.98))/vec2(4.,3.)).rgb;
 else if(t==ty){ if(d.y>0.){ col=vec3(.62); vec2 g=abs(vec2(h.x/H.x,dep*2.-1.)); col+=smoothstep(.45,.2,max(g.x,g.y))*2.4; } else col=vec3(.2,.11,.06)*(.7+.3*step(.5,fract(h.x*2.5))); }
 else if(vI.x>3.5) col=texture2D(uAtlas,(vec2(cell.x,2.-cell.y)+clamp(vec2(fract(dep*1.3),u.y),.02,.98))/vec2(4.,3.)).rgb*.62;
 else col=vec3(.42,.32,.23);
 col*=vC*vI.y*mix(1.05,.5,dep*.6+.4*abs(u.y-.8));
 float cur=smoothstep(vI.w,vI.w-.02,min(vUv.x,1.-vUv.x)); vec3 fab=vC*(.45+.22*sin(vUv.x*95.))*(vI.y*.5+.02); col=mix(col,fab,cur);
 vec3 rd=normalize(vW-cameraPosition), rf=reflect(rd,vNw); rf=normalize(rf+vec3(sin(vW.y*3.+vW.x),0.,cos(vW.x*2.+vW.z))*.012); float vis=sunVis(vW,vNw), fr=.09+.91*pow(1.-clamp(dot(-rd,vNw),0.,1.),5.);
 col+=sky(rf)*(fr*1.5+.05)+vec3(.012,.015,.026); float g=max(dot(rf,uSunDir),0.); col+=uSunCol*vis*(pow(g,900.)*6.+pow(g,60.)*.22)*(fr+.12);
 // doğrama: kenar çerçevesi, orta kayıtlar
 vec2 m=min(vUv,1.-vUv)*vSz.xy, aw=fwidth(vUv*vSz.xy); float st=vF.w, e=min(m.x,m.y)-.055, X=vUv.x*vSz.x, Y=vUv.y*vSz.y;
 if(st>9.5){ float n=st-10.; float k=vSz.x/n; e=min(e,abs(mod(X+k*.5,k)-k*.5)-.028); }
 else if(st>4.5) e=min(e+(-.03),abs(Y-vSz.y*.78)-.025);
 else if(st>3.5) e=min(e,abs(Y-vSz.y*.62)-.022);
 else if(st>1.5){ e=min(e,abs(X-vSz.x*.5)-.03); e=min(e,abs(Y-vSz.y*(st>2.5?.66:.74))-.022); if(st>2.5&&Y<vSz.y*.66) e=min(e,abs(Y-vSz.y*.33)-.013); }
 float fm=1.-smoothstep(-aw.x,aw.x,e); float nd=max(dot(vNw,uSunDir),0.);
 vec3 fc=vF.rgb*(vec3(.16,.17,.25)+uSunCol*vis*nd*.32+vC*vI.y*.05); fc*=.75+.25*smoothstep(-.04,.0,e+.03); col=mix(col,fc,fm);
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 #include <fog_fragment>
}`;
export function windowMesh(wins) {
  const m = new THREE.ShaderMaterial({ vertexShader: WIN_VS, fragmentShader: WIN_FS, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uAtlas: { value: roomAtlas() }, uSunMap: SUN.uSunMap, uSunRect: SUN.uSunRect, uSunDir: SUN.uSunDir, uSunCol: SUN.uSunCol } });
  const n = wins.length, g = new THREE.PlaneGeometry(1, 1), I = new Float32Array(n * 4), C = new Float32Array(n * 3), F = new Float32Array(n * 4), mesh = new THREE.InstancedMesh(g, m, n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3();
  wins.forEach((w, i) => { M.compose(p.fromArray(w.p), q.setFromAxisAngle(Y, w.ry), s.set(w.w, w.h, 1)); mesh.setMatrixAt(i, M); I.set([w.cell, w.lit, w.depth, w.cur], i * 4); C.set(lin(w.col).toArray(), i * 3); F.set([...lin(w.fr).toArray(), w.style], i * 4); });
  g.setAttribute("aInfo", new THREE.InstancedBufferAttribute(I, 4)); g.setAttribute("aCol", new THREE.InstancedBufferAttribute(C, 3)); g.setAttribute("aFr", new THREE.InstancedBufferAttribute(F, 4)); mesh.frustumCulled = false; mesh.name = "windows"; return mesh;
}
