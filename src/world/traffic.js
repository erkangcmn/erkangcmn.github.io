// Trafik ve top benzetimi. Çizimden bağımsızdır (three yok), Node'da sınanır.
// Bütün arabalar tek bir yolu izler: otoparktan çıkıp doğuya iner, deniz kıyısındaki dönel kavşaktan dönüp
// otoparka geri girer. Görünüp kaybolma yalnız otoparkın içinde olur.
import { isFree, resolveCircle, carsOverlap, CIRCLE_PAD } from "./collision.ts";

export const ROAD0 = 14.4, ROAD1 = 22.4, ROAD_Y = -0.14;
/** Otopark kapısı ve arabaların görünmez olduğu derinlik. */
export const GARAGE = { x: -49, hide: -57.5, end: -66 };
/** Yol sonundaki dönüş alanı: merkez, araba merkezinin yarıçapı, ortadaki göbek. */
export const TURN = { x: 26.4, z: 18.35, r: 4.1, island: 1.7, apron: 5.6 };
export const LANE_E = 20.6, LANE_W = 17.9;
export const CROSSING = { x: 0, half: 1.5 };
export const STOP_X = -7.5; // dolmuş durağı

const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Yol doğuya doğru kaldırım seviyesine yükselir. */
export const roadHeight = (x) => ROAD_Y * (1 - smooth(14, 20, x));
export const inTurn = (x, z) => x > 20 && x < 33 && Math.hypot((x - TURN.x) / 1.0, z - TURN.z) < TURN.apron;
export const groundAt = (x, z) => (z > ROAD0 && z < ROAD1 && x < 20 && x > GARAGE.end - 4 ? roadHeight(x) : 0);

/* ── yol ── */
const STEP = 0.25;
export class Path {
  constructor(pts) { // eşit aralıklı örnekle
    const out = [pts[0]]; let [px, pz] = pts[0], need = STEP;
    for (let i = 1; i < pts.length; i++) {
      let [x, z] = pts[i], d = Math.hypot(x - px, z - pz);
      while (d >= need) { px += (x - px) / d * need; pz += (z - pz) / d * need; out.push([px, pz]); d = Math.hypot(x - px, z - pz); need = STEP; }
      need -= d; px = x; pz = z;
    }
    this.n = out.length; this.len = (this.n - 1) * STEP;
    this.xs = Float32Array.from(out, (q) => q[0]); this.zs = Float32Array.from(out, (q) => q[1]);
    this.k = new Float32Array(this.n); this.vmax = new Float32Array(this.n);
    for (let i = 4; i < this.n - 4; i++) { const a = Math.atan2(this.zs[i] - this.zs[i - 4], this.xs[i] - this.xs[i - 4]), b = Math.atan2(this.zs[i + 4] - this.zs[i], this.xs[i + 4] - this.xs[i]); this.k[i] = Math.atan2(Math.sin(b - a), Math.cos(b - a)) / (4 * STEP); }
    for (let i = 0; i < this.n; i++) this.vmax[i] = Math.min(9, Math.sqrt(2.6 / Math.max(0.02, Math.abs(this.k[i]))));
    for (let i = this.n - 2; i >= 0; i--) this.vmax[i] = Math.min(this.vmax[i], Math.sqrt(this.vmax[i + 1] ** 2 + 2 * 1.5 * STEP)); // viraja yavaşlayarak girer
  }
  at(s, out) { const f = Math.min(this.n - 1.001, Math.max(0, s / STEP)), i = f | 0, t = f - i; out.x = this.xs[i] + (this.xs[i + 1] - this.xs[i]) * t; out.z = this.zs[i] + (this.zs[i + 1] - this.zs[i]) * t; return out; }
  idx(s) { return Math.min(this.n - 1, Math.max(0, Math.round(s / STEP))); }
  /** z şeridi üzerinde x'e karşılık gelen s (doğu ya da batı kolu). */
  sAt(x, east) { let best = 0, bd = 1e9; const mid = this.n >> 1; for (let i = east ? 0 : mid; i < (east ? mid : this.n); i++) { const d = Math.abs(this.xs[i] - x); if (d < bd) { bd = d; best = i; } } return best * STEP; }
}
export function buildPath() {
  const p = [], T = TURN, zOut = T.z + T.r, zIn = T.z - T.r;
  for (let x = GARAGE.end; x < T.x; x += 0.2) p.push([x, LANE_E + (zOut - LANE_E) * smooth(T.x - 9.5, T.x, x)]);
  for (let k = 0; k <= 90; k++) { const a = Math.PI / 2 - k / 90 * Math.PI; p.push([T.x + Math.cos(a) * T.r, T.z + Math.sin(a) * T.r]); }
  for (let x = T.x - 0.2; x > GARAGE.end; x -= 0.2) p.push([x, LANE_W + (zIn - LANE_W) * smooth(T.x - 10.5, T.x, x)]);
  return new Path(p);
}

const A_MAX = 1.7, B_COMF = 2.6, B_HARD = 8.5, GAP0 = 1.7, HORIZON = 22;
const _p = { x: 0, z: 0 }, _f = { x: 0, z: 0 }, _b = { x: 0, z: 0 };

export class Traffic {
  /** defs: { length, width, wheelbase, wheelR, vmax, dolmus? }[] */
  constructor(defs, world, rand = Math.random) {
    this.path = buildPath(); this.world = world; this.rand = rand; this.hornCool = 0; this.t = 0; this.near = { gap: 99, dv: 0, who: null, v: 0 }; this.opts = { world, dt: 0 };
    this.sStop = this.path.sAt(STOP_X, true); this.sTurn0 = this.path.sAt(6, true); this.sTurn1 = this.path.sAt(20, false);
    this.sCross = [this.path.sAt(CROSSING.x - CROSSING.half - 1, true), this.path.sAt(CROSSING.x + CROSSING.half + 1, false)];
    this.lastPlayer = { x: 0, z: 0, vx: 0, vz: 0, on: false }; this.crossWait = 0; this.ballWait = 0;
    const n = defs.length;
    this.cars = defs.map((d, i) => ({ ...d, hl: d.length / 2, hw: d.width / 2, s: this.path.len * (0.14 + 0.72 * i / Math.max(1, n)), v: 3, acc: 0, x: 0, z: 0, y: ROAD_Y, yaw: 0, pitch: 0, spin: 0, steer: 0, brake: false, ind: 0, active: true, inside: false, sleep: 0, blocked: 0, honks: 0, dwell: 0, served: false, dim: 1 }));
    this.cars.forEach((c) => this.pose(c));
    for (const c of this.cars) world.cars.push(c);
  }
  pose(c) { // ön ve arka aks yolun üstünde: gövde viraja doğal girer
    const h = c.wheelbase / 2, P = this.path; P.at(c.s + h, _f); P.at(c.s - h, _b);
    c.x = (_f.x + _b.x) / 2; c.z = (_f.z + _b.z) / 2; c.yaw = Math.atan2(-(_f.z - _b.z), _f.x - _b.x); c.dir = _f.x >= _b.x ? 1 : -1;
    const yf = groundAt(_f.x, _f.z), yb = groundAt(_b.x, _b.z); c.y = (yf + yb) / 2; c.pitch = Math.atan2(yf - yb, c.wheelbase);
    c.steer = -Math.atan(P.k[P.idx(c.s + h)] * c.wheelbase);
    c.inside = c.x < GARAGE.hide; c.active = c.x > GARAGE.end + 1; c.dim = smooth(GARAGE.x - 6, GARAGE.x + 1.5, c.x);
  }
  see(g, vObs, w) { const N = this.near; if (g < N.gap) { N.gap = g; N.dv = N.v - vObs; N.who = w; } }
  /** Engel (x, z, r) arabanın yolunda mı? Tampondan uzaklığı döndürür, değilse 99. */
  ahead(c, x, z, r, reach) {
    const dx = x - c.x, dz = z - c.z; if (dx * dx + dz * dz > (reach + c.hl + 2) ** 2) return 99;
    const lim = (c.hw + r) ** 2;
    for (let d = c.hl - 0.3; d < c.hl + reach; d += 0.35) { this.path.at(c.s + d, _p); const ex = x - _p.x, ez = z - _p.z; if (ex * ex + ez * ez < lim) return Math.max(0, d - c.hl - r * 0.5); }
    return 99;
  }
  /** Araba s konumundayken oyuncuya (ya da hayvana) değer mi? */
  touches(c, x, z, r) { const co = Math.cos(c.yaw), si = Math.sin(c.yaw), dx = x - c.x, dz = z - c.z, lx = Math.abs(dx * co - dz * si) - c.hl, lz = Math.abs(dx * si + dz * co) - c.hw; return Math.hypot(Math.max(0, lx), Math.max(0, lz)) < r - 1e-3; }
  update(dt, player, walkers, ball, horn) {
    if (!(dt > 0)) return;
    this.t += dt; this.hornCool -= dt; const L = this.lastPlayer, P = this.path;
    if (player) { const k = 1 - Math.exp(-dt * 10); if (L.on && Math.hypot(player.x - L.x, player.z - L.z) < 2) { L.vx += ((player.x - L.x) / dt - L.vx) * k; L.vz += ((player.z - L.z) / dt - L.vz) * k; } else L.vx = L.vz = 0; L.x = player.x; L.z = player.z; L.on = true; } else { L.on = false; L.vx = L.vz = 0; }
    // yaya geçidi: kaldırım kenarında bekleyen ya da geçitte yürüyen oyuncuya yol verilir (kıpırdamadan durursa 6 sn)
    const nearX = player && Math.abs(player.x - CROSSING.x) < CROSSING.half + 0.5, onRoad = nearX && player.z > ROAD0 - 0.1 && player.z < ROAD1 + 0.1, atKerb = nearX && !onRoad && player.z > ROAD0 - 1.3 && player.z < ROAD1 + 1.3;
    if (!atKerb && !onRoad) this.crossWait = 0; else if (Math.hypot(L.vx, L.vz) < 0.2) this.crossWait += dt; const yieldNow = (atKerb || onRoad) && this.crossWait < 6;
    let ballBlocked = false;
    for (const c of this.cars) {
      if (c.sleep > 0) { // otoparkta: çıkışı boşsa yeniden yola çıkar
        c.sleep -= dt; if (c.sleep > 0) continue;
        if (this.cars.some((o) => o !== c && o.sleep <= 0 && o.s < c.hl + o.hl + 5)) { c.sleep = 0.5; continue; }
        c.s = c.hl; c.v = 2.5; c.served = false; c.honks = 0;
      }
      const N = this.near; N.gap = 99; N.dv = 0; N.who = null; N.v = c.v;
      for (const o of this.cars) if (o !== c && o.sleep <= 0 && o.s > c.s) { const g = o.s - c.s - o.hl - c.hl; if (g < HORIZON) this.see(Math.max(0, g), o.v, "car"); }
      const reach = Math.min(HORIZON, 4 + c.v * 2.4);
      if (player && !c.inside) {
        this.see(this.ahead(c, player.x, player.z, 0.62, reach), 0, "player");
        this.see(this.ahead(c, player.x + L.vx * 0.75, player.z + L.vz * 0.75, 0.45, reach), 0, "player");
        const line = this.sCross[c.s < P.len / 2 ? 0 : 1] - c.s - c.hl; // yalnız durabilecek uzaklıktaysa
        if (yieldNow && line > -0.3 && line < 16 && c.v * c.v / (2 * Math.max(0.3, line + GAP0)) < 4) this.see(Math.max(0, line) + GAP0 - 0.4, 0, "crossing");
      }
      for (const q of walkers) if (!q.player) this.see(this.ahead(c, q.x, q.z, 0.5, reach), 0, "animal");
      if (ball && ball.y < 1) { const g = this.ahead(c, ball.x, ball.z, 0.3, reach); if (g < 3 && c.v < 0.4) ballBlocked = true; if (this.ballWait < 2) this.see(g, 0, "ball"); }
      // dolmuş durağı
      if (c.dolmus && !c.served) { const d = this.sStop - c.s; if (d > -0.5 && d < HORIZON) { this.see(Math.max(0, d) + GAP0 - 0.1, 0, "stop"); if (d < 0.6 && c.v < 0.25) { c.dwell += dt; if (c.dwell > 4.5) { c.served = true; c.dwell = 0; } } } }
      const { gap, dv, who } = N;
      // akıllı sürücü modeli: boş yolda hızlanır, yaklaştıkça yumuşak frenler
      const v0 = Math.max(0.5, Math.min(c.vmax, P.vmax[P.idx(c.s + c.wheelbase / 2)])), want = GAP0 + Math.max(0, c.v * 0.9 + c.v * dv / (2 * Math.sqrt(A_MAX * B_COMF)));
      let a = A_MAX * (1 - Math.min(4, (c.v / v0) ** 4) - (gap < 90 ? (want / Math.max(0.15, gap)) ** 2 : 0));
      if (gap < 90 && dv > 0) a = Math.min(a, gap < 0.4 ? -B_HARD : -(c.v * c.v) / (2 * Math.max(0.2, gap - 0.5)) > -2 ? a : -(c.v * c.v) / (2 * Math.max(0.2, gap - 0.5)));
      a = Math.max(-B_HARD, Math.min(A_MAX, a)); if (gap < GAP0 && c.v < 0.3 && a > -0.5) a = Math.min(a, -0.5);
      const soft = a < c.acc ? 26 : 5; c.acc += Math.max(-soft * dt, Math.min(soft * dt, a - c.acc)); // sarsıntı sınırı
      const v1 = Math.max(0, c.v + c.acc * dt); if (v1 === 0 && c.acc < 0) c.acc = Math.max(c.acc, -0.6);
      let ds = (c.v + v1) / 2 * dt; if (who === "car") ds = Math.min(ds, Math.max(0, gap - 0.35));
      const s0 = c.s; c.v = v1; c.s += ds; this.pose(c);
      // değme güvencesi: oyuncu yana kaçabiliyorsa itilir, kaçamıyorsa araba o anda durur; hayvana hiç binmez
      let stop = false;
      if (!c.inside && player && this.touches(c, player.x, player.z, 0.3)) { _p.x = player.x; _p.z = player.z; resolveCircle(_p, 0.3, this.opts); stop = Math.hypot(_p.x - player.x, _p.z - player.z) > 0.5 || !isFree(_p.x, _p.z, 0.3, this.world); }
      if (!stop) for (const q of walkers) if (!q.player && this.touches(c, q.x, q.z, 0.22)) { stop = true; break; }
      if (stop) { c.s = s0; c.v = 0; c.acc = Math.min(0, c.acc); ds = 0; this.pose(c); }
      c.spin += ds / c.wheelR; if (c.spin > 1e4) c.spin -= Math.PI * 2 * 1500;
      c.brake = c.acc < -0.45 || c.v < 0.15;
      c.ind = c.dolmus && !c.served && this.sStop - c.s < 16 && this.sStop - c.s > -1 ? 1 : c.dolmus && c.served && c.s < this.sStop + 5 ? -1 : c.s > this.sTurn0 && c.s < this.sTurn1 ? -1 : 0; // -1 sol, 1 sağ
      // korna: önünde oyuncu dikilince bir kez, sonra seyrek; en çok üç
      if (who === "player" && gap < 3.2 && c.v < 0.2) { c.blocked += dt; if (c.blocked > 2.6 + c.honks * 7 && c.honks < 3 && this.hornCool <= 0) { c.honks++; this.hornCool = 4; if (horn) horn(c); } } else if (c.v > 1) c.blocked = c.honks = 0;
      if (c.s > P.len - c.hl) { c.sleep = 2 + this.rand() * 7; c.v = 0; c.x = GARAGE.end - 20; c.active = false; c.inside = true; }
    }
    this.ballWait = ballBlocked ? this.ballWait + dt : this.ballWait > 2 && ball && ball.moving ? 0 : ballBlocked ? this.ballWait : Math.max(0, this.ballWait - dt * 0.3);
  }
  overlapAny(pad = 0) { const C = this.cars; for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) if (C[i].active && C[j].active && carsOverlap(C[i], C[j], pad)) return true; return false; }
}

/* ── top ── */
export const GOAL = { z: 43.0, w: 1.5, h: 1.7, depth: 0.85 };
const HOME = { x: 0, y: 1.2, z: 37 };
export class BallSim {
  constructor(world, x, z) { this.world = world; this.r = 0.115; this.p = { x, y: this.r, z }; this.v = { x: 0, y: 0, z: 0 }; this.cool = 0; this.goals = 0; this.reset = 0; this.rest = 0; this.hitSpeed = 0; }
  home() { Object.assign(this.p, HOME); this.v.x = this.v.y = this.v.z = 0; this.reset = 0; this.rest = 0; }
  /** Yatay düzlemde (nx, nz) yüzeyine çarpma; ux, uz: yüzeyin hızı. */
  bounce(nx, nz, e, ux = 0, uz = 0) { const v = this.v, vn = (v.x - ux) * nx + (v.z - uz) * nz; if (vn < 0) { v.x -= (1 + e) * vn * nx; v.z -= (1 + e) * vn * nz; this.hitSpeed = Math.max(this.hitSpeed, -vn); } }
  rect(lx, lz, x0, x1, z0, z1, out) { // topun en kısa çıkışı
    const r = this.r, cx = Math.max(x0, Math.min(x1, lx)), cz = Math.max(z0, Math.min(z1, lz)), dx = lx - cx, dz = lz - cz, d2 = dx * dx + dz * dz; if (d2 >= r * r) return false;
    if (d2 > 1e-10) { const d = Math.sqrt(d2); out.nx = dx / d; out.nz = dz / d; out.d = r - d; return true; }
    const q = [lx - x0, x1 - lx, lz - z0, z1 - lz], m = Math.min(q[0], q[1], q[2], q[3]); out.nx = m === q[0] ? -1 : m === q[1] ? 1 : 0; out.nz = out.nx ? 0 : m === q[2] ? -1 : 1; out.d = m + r; return true;
  }
  update(dt, player, onGoal, onKick) {
    const p = this.p, v = this.v, W = this.world, r = this.r; this.cool -= dt; this.hitSpeed = 0;
    if (this.reset > 0) { this.reset -= dt; if (this.reset <= 0) { this.home(); return; } }
    if (player && this.cool <= 0 && p.y < 0.8) { const dx = p.x - player.x, dz = p.z - player.z, d = Math.hypot(dx, dz); if (d < 0.46) { const s = 1.6 + player.speed * 1.7; v.x = dx / (d || 1) * s; v.z = dz / (d || 1) * s; v.y = 0.4 + player.speed * 0.3; this.cool = 0.25; onKick(s); } }
    if (!this.live(dt)) return;
    const sp = Math.hypot(v.x, v.y, v.z); if (sp > 16) { v.x *= 16 / sp; v.y *= 16 / sp; v.z *= 16 / sp; }
    const n = Math.max(1, Math.ceil(Math.min(sp, 16) * dt / 0.08)), h = dt / n;
    for (let k = 0; k < n; k++) this.step(h, onGoal);
    // erişilen alanın dışına kaçtıysa kısa süre sonra sahaya döner
    const B = W.bounds; if (!Number.isFinite(p.x + p.y + p.z + v.x + v.y + v.z)) this.home(); else if ((p.x > 34.6 || p.x < B.x0 || p.y < -1 || p.y > 40) && !this.reset) this.reset = 1.2;
  }
  live(dt) { // duruyorsa ve üstüne araba gelmiyorsa hesap yok; ulaşılmaz yere sıkıştıysa sahaya döner
    const p = this.p, v = this.v, g = groundAt(p.x, p.z), still = v.x * v.x + v.y * v.y + v.z * v.z < 0.0025 && p.y <= g + this.r + 0.004;
    if (!still) { this.rest = 0; return true; }
    v.x = v.y = v.z = 0;
    if (this.rest >= 0) { this.rest += dt; if (this.rest > 1.2) { this.rest = -1; let ok = false; for (let k = 0; k < 12 && !ok; k++) ok = isFree(p.x + Math.cos(k / 6 * Math.PI) * 0.6, p.z + Math.sin(k / 6 * Math.PI) * 0.6, 0.3, this.world, true); if (!ok) this.reset = 0.6; } }
    for (const c of this.world.cars) if (c.active && Math.abs(c.x - p.x) < c.hl + 0.5 && Math.abs(c.z - p.z) < c.hl + 0.5) return true;
    return false;
  }
  step(h, onGoal) {
    const p = this.p, v = this.v, r = this.r, W = this.world, G = GOAL, o = _hit, zp = p.z, yp = p.y;
    v.y -= 9.8 * h; p.x += v.x * h; p.y += v.y * h; p.z += v.z * h;
    const g = groundAt(p.x, p.z);
    if (p.y < g + r) { p.y = g + r; v.y = v.y < -0.9 ? -v.y * 0.55 : 0; const f = Math.exp(-h * 0.9), s = Math.hypot(v.x, v.z), k = s > 0 ? Math.max(0, s * f - 0.12 * h) / s : 0; v.x *= k; v.z *= k; }
    for (const q of W.circles) { const dx = p.x - q[0], dz = p.z - q[1], m = Math.max(0.03, q[2] - CIRCLE_PAD) + r, d2 = dx * dx + dz * dz; if (d2 < m * m && p.y < (q[3] || 2.4)) { const d = Math.sqrt(d2) || 1e-4, nx = d2 ? dx / d : 1, nz = dz / d; p.x = q[0] + nx * m; p.z = q[1] + nz * m; this.bounce(nx, nz, 0.6); } }
    for (const q of W.boxes) if (p.x > q[0] - r && p.x < q[1] + r && p.z > q[2] - r && p.z < q[3] + r) {
      const top = q[4] || 30; if (p.y > top + r) continue;
      if (yp >= top + r * 0.5 && v.y <= 0 && p.x > q[0] && p.x < q[1] && p.z > q[2] && p.z < q[3]) { p.y = top + r; v.y = Math.max(1.2, -v.y * 0.5); const a = Math.abs(p.x - (q[0] + q[1]) / 2) > Math.abs(p.z - (q[2] + q[3]) / 2); if (Math.hypot(v.x, v.z) < 0.8) { if (a) v.x += Math.sign(p.x - (q[0] + q[1]) / 2 || 1) * 0.8; else v.z += Math.sign(p.z - (q[2] + q[3]) / 2 || 1) * 0.8; } continue; } // üstünde durmaz, seker
      if (this.rect(p.x, p.z, q[0], q[1], q[2], q[3], o)) { p.x += o.nx * o.d; p.z += o.nz * o.d; this.bounce(o.nx, o.nz, 0.6); }
    }
    for (const c of W.cars) if (c.active && p.y < 1.55) { // hareketli arabalar
      const co = Math.cos(c.yaw), si = Math.sin(c.yaw), dx = p.x - c.x, dz = p.z - c.z; if (Math.abs(dx) + Math.abs(dz) > c.hl + c.hw + 1) continue;
      if (this.rect(dx * co - dz * si, dx * si + dz * co, -c.hl, c.hl, -c.hw, c.hw, o)) { const nx = o.nx * co + o.nz * si, nz = -o.nx * si + o.nz * co; p.x += nx * o.d; p.z += nz * o.d; this.bounce(nx, nz, 0.45, co * c.v, -si * c.v); }
    }
    // kale: üst direk, ağ
    { const dy = p.y - G.h, dz = p.z - G.z, d = Math.hypot(dy, dz), m = r + 0.045; if (Math.abs(p.x) < G.w && d < m && d > 1e-5) { const ny = dy / d, nz = dz / d, vn = v.y * ny + v.z * nz; p.y = G.h + ny * m; p.z = G.z + nz * m; if (vn < 0) { v.y -= 1.6 * vn * ny; v.z -= 1.6 * vn * nz; } } }
    if (p.y < G.h && p.z > G.z && p.z < G.z + G.depth + r) {
      const back = G.z + G.depth * (1 - 0.55 * p.y / G.h), inside = Math.abs(p.x) < G.w && zp < back;
      if (inside) { // ağ topu içeride tutar
        if (p.z > back - r) { p.z = back - r; if (v.z > 0) v.z *= -0.12; v.x *= 0.5; }
        if (Math.abs(p.x) > G.w - r) { p.x = Math.sign(p.x) * (G.w - r); v.x *= -0.15; }
      } else if (this.rect(p.x, p.z, -G.w, G.w, G.z + 0.05, back, o)) { p.x += o.nx * o.d; p.z += o.nz * o.d; this.bounce(o.nx, o.nz, 0.15); }
    }
    const line = G.z + r; // topun tamamı çizgiyi önden geçmeli
    if (!(this.reset > 0) && zp < line && p.z >= line && Math.abs(p.x) < G.w - r * 0.5 && p.y < G.h - r * 0.5) { this.goals++; this.reset = 1.8; onGoal(this.goals); }
  }
}
const _hit = { nx: 0, nz: 0, d: 0 };
