// Hayvanların karar ve hareket benzetimi: ihtiyaçlar, planlar (generator), yönlendirme ve güvercin sürüsü.
// Çizim bilmez; life.js sonucu iskeletlere aktarır, sınama betiği Node'da tek başına çalıştırır.
import type { NavGrid, PathTicket, Waypoint } from "./nav";

export interface PlayerState { x: number; z: number; vx: number; vz: number; speed: number; still: number; active: boolean }
export interface CarState { x: number; z: number; dir: number; v: number; vmax: number }
export interface BallState { x: number; y: number; z: number; speed: number; busy: boolean; holder: Agent | null }
export interface Threat { x: number; y: number; z: number }
export type LifeEvent = { type: "meow" | "purr" | "bark" | "whine" | "hiss" | "flap" | "crunch"; x: number; z: number; who: Agent | null };
export interface World {
  t: number; rnd: () => number; calm: boolean;
  nav: NavGrid; road: { z0: number; z1: number } | null;
  player: PlayerState; cars: CarState[]; ball: BallState | null;
  bowl: { x: number; z: number; food: number; eater: Agent | null } | null;
  flock: Flock | null; dragon: Threat | null; agents: Agent[]; events: LifeEvent[];
}
export type Pose = "stand" | "sit" | "lie" | "sleep" | "eat" | "stretch" | "groom" | "stalk" | "sniff" | "bow" | "scratch" | "beg" | "carry";
type Step = Generator<void, boolean, void>;
type Pt = { x: number; z: number };
interface Layer { gen: Step; prio: number; name: string; t: number }

const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const wrap = (a: number) => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
const toward = (v: number, to: number, step: number) => (v < to ? Math.min(to, v + step) : Math.max(to, v - step));
/** Ayakta sayılan pozlar: yürümeye hemen başlanabilir. */
const UPRIGHT: Record<Pose, number> = { stand: 1, eat: 1, stretch: 1, stalk: 1, sniff: 1, bow: 1, carry: 1, sit: 0.45, groom: 0.45, scratch: 0.45, beg: 0.45, lie: 0, sleep: 0 };

const GAIT = {
  cat: { walk: 0.72, trot: 1.5, run: 3.3, acc: 3.2, dec: 5, turn: 4.6, turnRun: 3.1 },
  dog: { walk: 0.95, trot: 2.1, run: 4.6, acc: 3.4, dec: 5.5, turn: 3.6, turnRun: 2.5 },
};
/** Bir saniyede izin verilen en büyük dönüş (rad); sınama da bunu kullanır. */
export const MAX_TURN = 4.7;

export interface AgentInit { name: string; kind: "cat" | "dog"; x: number; z: number; yaw: number; r: number; pose?: Pose; indoor?: boolean; spots: Pt[]; naps: Pt[] }

export class Agent {
  name: string; kind: "cat" | "dog"; indoor: boolean; x: number; z: number; yaw: number; r: number; spots: Pt[]; naps: Pt[];
  speed = 0; yawRate = 0; pose: Pose; height = 1;
  /** Bakış hedefi (dünya), yoksa null. */
  look: { x: number; y: number; z: number } | null = null;
  tail = 0; wag = 0; ears = 0; happy = 0; mouth = 0; lick = 0;
  need = { hunger: 0.3, sleep: 0.3, play: 0.4, love: 0.5, groom: 0.3 };
  layers: Layer[] = []; act = ""; crossing = false; pets = 0; stuck = 0; holding = false;
  W!: World;
  private drive: { x: number; z: number; v: number; left: number } | null = null;
  private faceYaw: number | null = null; private avoidSide = 0; private avoidT = 0;
  private last: Record<string, number> = {}; private cool: Record<string, number> = {};
  private glance: { x: number; y: number; z: number } = { x: 0, y: 0, z: 0 }; private glanceT = 0; private glanceOn = false;
  touching = false;

  constructor(o: AgentInit) {
    this.name = o.name; this.kind = o.kind; this.x = o.x; this.z = o.z; this.yaw = o.yaw; this.r = o.r; this.pose = o.pose ?? "sit"; this.indoor = !!o.indoor; this.spots = o.spots; this.naps = o.naps;
    this.height = UPRIGHT[this.pose];
  }
  get cat() { return this.kind === "cat"; }
  get gait() { return GAIT[this.kind]; }
  dist(p: Pt) { return Math.hypot(p.x - this.x, p.z - this.z); }
  yawTo(p: Pt) { return Math.atan2(p.x - this.x, p.z - this.z); }
  emit(type: LifeEvent["type"]) { this.W.events.push({ type, x: this.x, z: this.z, who: this }); }
  private ready(key: string, every: number) { if (this.W.t < (this.cool[key] ?? -1)) return false; this.cool[key] = this.W.t + every; return true; }
  say(type: "meow" | "bark" | "whine", every: number) { if (!this.ready("say", every)) return; this.mouth = type === "bark" ? 0.5 : 0.7; this.emit(type); }

  /* ── hareket ── */
  private go2(x: number, z: number, v: number, left: number) { const d = this.drive ?? { x: 0, z: 0, v: 0, left: 0 }; d.x = x; d.z = z; d.v = v; d.left = left; this.drive = d; this.driven = true; }
  private driven = false; private exit: Pt | null = null; private halt = 0; private rush = false;
  private move(dt: number) {
    const G = this.gait, W = this.W, nav = W.nav;
    let want = 0, e = 0, turning = false, acc = G.acc;
    const onRoad = W.road !== null && nav.road(this.x, this.z); this.halt = onRoad && this.speed < 0.15 ? this.halt + dt : Math.max(0, this.halt - (onRoad ? dt * 0.5 : 9)); this.rush = false;
    if (W.road && onRoad && (!this.driven || this.halt > 0.6)) { this.rush = true; // hangi plan kesilirse kesilsin yolda durulmaz
      if (!this.exit || this.dist(this.exit) < 0.15) { // iki kaldırımdan görüş hattı açık olanı seç; koşuyorsa yönünü koru
        const mid = (W.road.z0 + W.road.z1) / 2, s = this.speed > 0.5 ? Math.sign(Math.cos(this.yaw)) || 1 : this.z > mid ? 1 : -1; this.exit = null;
        for (const k of [s, -s]) for (const o of [0, 1.5, -1.5, 3.5, -3.5]) { if (this.exit) break; const f = nav.nearest(this.x + o, k > 0 ? W.road.z1 + 0.4 : W.road.z0 - 0.4, this.r, true); if (f && nav.line(this.x, this.z, f.x, f.z, this.r * 0.8, true)) this.exit = f; }
        this.exit ??= nav.nearest(this.x, this.z, this.r, true);
      }
      this.pose = "stand"; if (this.exit) this.cross(this.exit, G.run * 0.95);
    } else this.exit = null;
    const up = UPRIGHT[this.pose]; this.height = toward(this.height, up, dt / (up > this.height ? 0.65 : 0.5));
    if (this.driven && this.drive) {
      const D = this.drive, dx = D.x - this.x, dz = D.z - this.z, d = Math.hypot(dx, dz);
      let a = Math.atan2(dx, dz); if (!this.crossing && !this.rush && !this.touching) a = this.avoid(a, d, dt);
      e = wrap(a - this.yaw); turning = true; want = this.height > 0.9 ? D.v : 0;
      const ae = Math.abs(e); if (ae > 1.15 && !this.crossing && !this.rush) want = Math.min(want, 0.07); else want *= 0.35 + 0.65 * Math.cos(Math.min(ae, 1.5));
      if (d > 0.02) want = Math.min(want, G.turnRun * 0.85 * d / (2 * Math.max(0.06, Math.abs(Math.sin(e))))); // hedefin çevresinde dolanma
      want = Math.min(want, Math.sqrt(2 * G.dec * 0.6 * Math.max(0, D.left)) + 0.04); if (D.v > G.trot) acc *= 2.2;
    } else if (this.faceYaw !== null) { e = wrap(this.faceYaw - this.yaw); turning = Math.abs(e) > 0.05; }
    this.speed = toward(this.speed, want, dt * (want > this.speed ? acc : G.dec)); if (want === 0 && this.speed < 0.02) this.speed = 0;
    // dönüş: hız arttıkça yavaşlar; açısal ivme sınırlı olduğu için titremez
    const k = clamp(this.speed / G.run, 0, 1), wm = G.turn + (G.turnRun - G.turn) * k, wt = turning && this.height > 0.85 ? clamp(e * 5, -wm, wm) : 0;
    this.yawRate = toward(this.yawRate, wt, dt * 26); if (turning && Math.abs(this.yawRate) * dt > Math.abs(e)) this.yawRate = e / Math.max(dt, 1e-4);
    this.yawRate = clamp(this.yawRate, -wm, wm); this.yaw = wrap(this.yaw + this.yawRate * dt);
    let nx = this.x + Math.sin(this.yaw) * this.speed * dt, nz = this.z + Math.cos(this.yaw) * this.speed * dt;
    // gövdeler üst üste binmesin: yavaşça ayrıl
    if (!this.touching && !this.crossing && !this.rush) {
      const part = (ox: number, oz: number, m: number) => { const ax = nx - ox, az = nz - oz, d = Math.hypot(ax, az); if (d < m && d > 1e-4) { const s = Math.min(m - d, 0.8 * dt); nx += ax / d * s; nz += az / d * s; } };
      if (W.player.active) part(W.player.x, W.player.z, this.r + 0.24);
      for (const o of W.agents) if (o !== this && o.indoor === this.indoor) part(o.x, o.z, (this.r + o.r) * 0.95);
    }
    // katı cisimler: açıklık haritasının eğimi boyunca dışarı kay
    const c = nav.clear(nx, nz), min = this.r * 0.85;
    if (c < min) {
      const h = 0.06, gx = nav.clear(nx + h, nz) - nav.clear(nx - h, nz), gz = nav.clear(nx, nz + h) - nav.clear(nx, nz - h), gl = Math.hypot(gx, gz);
      if (gl > 1e-5) { const s = Math.min(min - c, Math.max(1.4 * dt, this.r * 0.6 - c)); nx += gx / gl * s; nz += gz / gl * s; }
      if (nav.clear(nx, nz) <= 0.02) { if (nav.clear(this.x, this.z) > 0.02) { nx = this.x; nz = this.z; this.speed = 0; } else { const q = nav.nearest(nx, nz, this.r); if (q) { nx = q.x; nz = q.z; } } }
    }
    this.x = nx; this.z = nz; this.driven = false; this.faceYaw = null;
  }
  /** Oyuncu ve öteki hayvanların çevresinden dolaş; taraf seçimi kısa süre korunur ki titremesin. */
  private avoid(a: number, d: number, dt: number) {
    const W = this.W, s = Math.sin(a), c = Math.cos(a), R = 0.75 + this.speed * 0.45; let off = 0;
    this.avoidT -= dt; if (this.avoidT <= 0) this.avoidSide = 0;
    const test = (ox: number, oz: number, m: number) => {
      const dx = ox - this.x, dz = oz - this.z, ahead = dx * s + dz * c, lat = dx * c - dz * s; // lat > 0: engel sağ açı yönünde
      if (ahead <= 0 || ahead > R || ahead > d + 0.05 || Math.abs(lat) > m) return;
      if (!this.avoidSide) { this.avoidSide = lat > 0 ? -1 : 1; const p = a + this.avoidSide * 0.9; if (W.nav.clear(this.x + Math.sin(p) * 0.5, this.z + Math.cos(p) * 0.5) < this.r) this.avoidSide *= -1; }
      this.avoidT = 0.6; const q = (1 - ahead / R) * 0.8 + 0.35 * (1 - Math.abs(lat) / m); if (q > Math.abs(off)) off = this.avoidSide * Math.min(1.15, q);
    };
    if (W.player.active) test(W.player.x, W.player.z, this.r + 0.42);
    for (const o of W.agents) if (o !== this && o.indoor === this.indoor) test(o.x, o.z, this.r + o.r + (o.kind !== this.kind ? 0.35 : 0.1));
    return a + off;
  }
  /** Karşı kaldırıma koş; önünde duran bir araba varsa ucundan dolan. */
  private cross(w: Pt, v: number) {
    let ax = w.x, az = w.z; const up = w.z > this.z ? 1 : -1;
    for (const c of this.W.cars) { const dz = (c.z - this.z) * up; if (c.v < 1.2 && dz > -0.6 && dz < 2.6 && Math.abs(this.x - c.x) < 3.1) { ax = c.x + (this.x > c.x ? 3.6 : -3.6); az = this.z + up * 0.35 * Math.max(0, dz - 1.2); } }
    this.go2(ax, az, v, 9);
  }
  private carsClear() { // karşıya geçiş süresi boyunca hiçbir araba bu x'e varmamalı
    const W = this.W; if (!W.road) return true; const T = (W.road.z1 - W.road.z0 + 1) / (this.gait.run * 0.95) + 0.5;
    for (const c of W.cars) { const back = c.dir > 0 && c.x > this.x ? c.x < 36 ? Math.max(4, 60 - c.x - this.x) : 99 : 99; if (back < c.vmax * 0.9 * T) return false; // yolun sonundan dönüp gelen araba
      const gap = (this.x - c.x) * c.dir; if (gap > -3.4 && gap - 2.8 < Math.max(c.v, c.vmax * 0.9) * T) return false; }
    return true;
  }

  /* ── plan parçaları ── */
  /** Hedefe yol bularak git. at() verilirse hedef hareketlidir. Ulaşırsa true. */
  *go(to: Pt | (() => Pt | null), v: number, stop = 0.12, pose: Pose = "stand"): Step {
    const nav = this.W.nav, get = typeof to === "function" ? to : () => to; let ticket: PathTicket | null = null, path: Waypoint[] = [], i = 0, tx = 1e9, tz = 1e9, fails = 0, waited = 0, sx = this.x, sz = this.z, st = this.W.t, age = this.W.t, began = this.W.t, tick = this.W.t;
    for (;;) {
      const g = get(), W = this.W;
      if (W.t - tick > 0.2) { began += W.t - tick; if (ticket) ticket.cancelled = true; ticket = null; path = []; i = 0; tx = 1e9; st = W.t; sx = this.x; sz = this.z; } tick = W.t; if (this.crossing && !path.length) this.crossing = false; // araya başka plan girdi: eski yol geçersiz
      if (!g || W.t - began > 60) { if (ticket) ticket.cancelled = true; if (!nav.road(this.x, this.z)) this.crossing = false; return false; }
      if (this.dist(g) < stop && !this.crossing) return true;
      const moved = Math.hypot(g.x - tx, g.z - tz);
      if (!ticket && !this.crossing && (!path.length || (moved > 0.5 && W.t - age > 0.35) || i >= path.length)) { if (i >= path.length && path.length && moved < 0.1 && ++fails > 2) return this.dist(g) < stop + 0.35; ticket = nav.request(this.x, this.z, g.x, g.z, this.r); tx = g.x; tz = g.z; age = W.t; }
      if (ticket && ticket.state !== "wait") { if (ticket.state === "ok") { path = ticket.path; i = 0; waited = 0; } else if (++fails > 1) return false; ticket = null; }
      if (i < path.length) {
        const w = path[i], prev = i > 0 && path[i - 1].kerb, lastPt = i === path.length - 1, d = this.dist(w);
        this.pose = pose;
        if (prev && !this.crossing) { // kaldırım kenarı: karşıya dön, arabaları bekle
          if (nav.road(this.x, this.z) || this.carsClear()) { if (nav.road(this.x, this.z) || Math.abs(wrap(this.yawTo(w) - this.yaw)) < 0.35) { this.crossing = true; waited = 0; } else this.faceYaw = this.yawTo(w); }
          else {
            waited += this.dt; this.faceYaw = this.yawTo(w); if (waited > 1.6) this.pose = "sit"; const s = Math.sin(W.t * 1.1) > 0 ? 1 : -1; this.see(this.x + s * 7, 0.7, this.z + (w.z > this.z ? 3 : -3));
            if (waited > 25) return false; st = W.t; sx = this.x; sz = this.z;
          }
          if (!this.crossing) { yield; continue; }
        }
        if (nav.road(this.x, this.z)) this.crossing = true;
        if (this.crossing && lastPt && nav.road(w.x, w.z) && d < Math.max(stop, 0.35)) { this.crossing = false; return true; } // hedef yolun üstünde (kaçan top)
        if (this.crossing) {
          this.cross(w, this.gait.run * 0.97); if (d < 0.35 && !nav.road(this.x, this.z)) { this.crossing = false; i++; }
        } else {
          let left = d; if (lastPt || w.kerb) left = Math.max(0, d - (lastPt ? stop * 0.5 : 0.05)); else for (let q = i; q < path.length - 1 && left < 3; q++) left += Math.hypot(path[q + 1].x - path[q].x, path[q + 1].z - path[q].z);
          let vv = v; if (!lastPt && d < 1.1) { const n = path[i + 1], turn = Math.abs(wrap(Math.atan2(n.x - w.x, n.z - w.z) - this.yawTo(w))); vv = Math.min(v, Math.max(0.6, v * (1 - 0.4 * turn))); } // viraja yavaş gir
          this.go2(w.x, w.z, vv, left); if (d < (w.kerb ? 0.14 : lastPt ? Math.min(stop, 0.12) : 0.24)) i++;
        }
        if (W.t - st > 1.8) { const m = Math.hypot(this.x - sx, this.z - sz); if (m < 0.12 && this.height > 0.9 && !this.crossing) { path = []; if (++fails > 3) return false; } st = W.t; sx = this.x; sz = this.z; }
      }
      yield;
    }
  }
  dt = 1 / 60;
  /** Bir bakış hedefi belirle (bu kare için). */
  see(x: number, y: number, z: number) { this.look = this.glance; this.glance.x = x; this.glance.y = y; this.glance.z = z; this.glanceOn = true; }
  *face(yaw: number, max = 1.6): Step { for (let t = 0; t < max && Math.abs(wrap(yaw - this.yaw)) > 0.12; t += this.dt) { this.pose = "stand"; this.faceYaw = yaw; yield; } return true; }
  /** Bir süre aynı yerde aynı pozda kal; araya giren biri yerinden ettiyse geri dön. */
  *stay(pose: Pose, dur: number, each?: () => boolean | void): Step {
    while (this.W.nav.road(this.x, this.z)) yield;
    const home = { x: this.x, z: this.z };
    for (let t = 0; t < dur; t += this.dt) {
      if (this.dist(home) > 0.7) { if (!(yield* this.go(home, this.gait.walk, 0.2))) return false; }
      if (this.W.nav.road(this.x, this.z)) { yield; continue; }
      this.pose = pose; if (each && each() === false) return false; yield;
    }
    return true;
  }
  private pick<T>(a: T[]): T { return a[Math.min(a.length - 1, (this.W.rnd() * a.length) | 0)]; }
  /** Hedef listesinden boş, tehlikesiz ve olabildiğince aynı kaldırımda bir yer. */
  private spot(list: Pt[], minD = 1): Pt | null {
    const W = this.W; let best: Pt | null = null, bs = -1e9;
    for (const s of list) {
      const j = { x: s.x + (W.rnd() - 0.5) * 0.7, z: s.z + (W.rnd() - 0.5) * 0.7 }, p = W.nav.walkable(j.x, j.z, this.r) && !W.nav.road(j.x, j.z) ? j : W.nav.nearest(s.x, s.z, this.r, true); if (!p) continue;
      let v = W.rnd() * 6 - this.dist(p) * 0.18; if (this.dist(p) < minD) v -= 8; if (this.side(p) !== this.side(this)) v -= 4;
      for (const o of W.agents) if (o !== this && o.indoor === this.indoor) { const d = o.dist(p); if (d < 0.9) v -= 20; if (this.cat && !o.cat && d < 3) v -= 10; }
      if (W.player.active && Math.hypot(p.x - W.player.x, p.z - W.player.z) < 1) v -= 10; if (W.dragon && Math.hypot(p.x - W.dragon.x, p.z - W.dragon.z) < 10) v -= 12;
      if (v > bs) { bs = v; best = p; }
    }
    return best;
  }
  side(p: Pt) { const r = this.W.road; return r && !this.indoor && p.z > (r.z0 + r.z1) / 2 ? 1 : 0; }

  /* ── etkinlikler ── */
  private *nap(): Step {
    const p = this.spot(this.naps, 0); if (p && !(yield* this.go(p, this.gait.walk))) return false;
    yield* this.face(this.yaw + (this.W.rnd() - 0.5) * 2.4, 1); // yatmadan önce yerini bul
    yield* this.stay("sit", 1.5 + this.W.rnd() * 2); yield* this.stay("lie", 3 + this.W.rnd() * 3);
    const limit = 45 + this.W.rnd() * 60;
    for (let t = 0; t < limit && this.need.sleep > 0.05; t += 4) { yield* this.stay("sleep", 4); this.need.sleep = Math.max(0, this.need.sleep - 0.05); }
    yield* this.stay("lie", 2); yield* this.stay("stretch", 2.4); if (this.cat && this.W.rnd() < 0.6) return yield* this.groom();
    return true;
  }
  private *groom(): Step { yield* this.stay("sit", 1); const n = 4 + this.W.rnd() * 7; yield* this.stay("groom", n, () => { this.look = null; }); this.need.groom = 0; return yield* this.stay("sit", 1.5); }
  private *sitAround(): Step { yield* this.stay("sit", 5 + this.W.rnd() * 8); if (this.W.rnd() < 0.5) yield* this.stay("lie", 6 + this.W.rnd() * 10); return true; }
  private *wander(): Step { const p = this.spot(this.spots, 2); if (!p) return false; const ok = yield* this.go(p, this.gait.walk * (0.85 + this.W.rnd() * 0.3)); if (ok) yield* this.stay(this.W.rnd() < 0.6 ? "sit" : "stand", 2 + this.W.rnd() * 5); return ok; }
  private *zoomies(): Step { this.need.play *= 0.3; for (let k = 0; k < 3; k++) { const p = this.spot(this.spots.filter((s) => this.side(s) === this.side(this)), 2); if (!p) return false; if (!(yield* this.go(p, this.gait.run * 0.8, 0.4))) return false; yield* this.stay("stand", 0.3 + this.W.rnd() * 0.6); } return yield* this.stay("sit", 3); }
  /** Oyuncunun bacaklarına sürtün: önce yanaş, sonra çevresinden dokunarak geç. */
  private *rub(): Step {
    const P = this.W.player, calm = () => P.active && P.speed < 0.6;
    if (!(yield* this.go(() => (P.active && this.dist(P) < 7 ? P : null), this.gait.walk, 0.75))) return false;
    this.need.love *= 0.25; this.emit("purr"); let a = Math.atan2(this.x - P.x, this.z - P.z); const dir = this.W.rnd() < 0.5 ? 1 : -1, cx = P.x, cz = P.z;
    for (let t = 0, sum = 0; sum < 4.4 && t < 9 && calm(); t += this.dt) {
      const n = a + dir * 0.75, x = cx + Math.sin(n) * 0.33, z = cz + Math.cos(n) * 0.33; if (this.W.nav.clear(x, z) < this.r * 0.8) break;
      this.pose = "stand"; this.touching = true; this.tail = 1; this.happy = 0.5; this.go2(x, z, 0.42, 1); yield;
      const b = Math.atan2(this.x - cx, this.z - cz); sum += Math.max(0, wrap(b - a) * dir); a = b;
    }
    this.touching = false; const q = this.W.nav.nearest(P.x + Math.sin(a) * 1.05, P.z + Math.cos(a) * 1.05, this.r, true); if (q) yield* this.go(q, this.gait.walk, 0.15);
    yield* this.face(this.yawTo(P)); return yield* this.stay("sit", 3 + this.W.rnd() * 3, () => { this.see(P.x, 1.5, P.z); });
  }
  /** Mama: sıra bekle, ye, yalan. */
  private *eat(): Step {
    const W = this.W, B = W.bowl; if (!B) return false; const spot = { x: B.x, z: B.z + 0.3 }, turn = { x: B.x + (this.name.length % 2 ? 1.05 : 0.75), z: B.z + 0.95 }; let waits = 0;
    for (;;) {
      if (B.food <= 0.01) return false;
      if (B.eater && B.eater !== this) {
        if (this.dist(turn) > 0.45) { if (!(yield* this.go(() => (B.eater ? turn : null), this.gait.run * 0.95, 0.2)) && B.eater) { if (++waits > 6) return false; yield* this.stay("sit", 2); } continue; }
        yield* this.face(this.yawTo(B)); yield* this.stay("sit", 1.2, () => { this.see(B.x, 0.1, B.z); return B.eater !== null; }); if (W.rnd() < 0.1) this.say("meow", 9); continue;
      }
      if (this.dist(spot) > 0.13) {
        const ok = yield* this.go(() => ((B.eater && B.eater !== this) || B.food <= 0.01 ? null : spot), this.gait.run * 0.97, 0.11); if (!ok) { if (B.eater && B.eater !== this) continue; if (++waits > 4) return false; yield* this.stay("sit", 1); continue; }
      }
      B.eater = this; yield* this.face(this.yawTo(B), 1.2); let bite = 0;
      while (B.food > 0.01 && this.need.hunger > 0.02 && B.eater === this && this.dist(spot) < 0.4) { this.pose = "eat"; this.look = null; B.food = Math.max(0, B.food - this.dt * 0.055); this.need.hunger = Math.max(0, this.need.hunger - this.dt * 0.1); if ((bite -= this.dt) < 0) { bite = 0.8; this.emit("crunch"); } yield; }
      if (this.dist(spot) >= 0.4 && B.food > 0.01 && this.need.hunger > 0.1) continue;
      if (B.eater === this) B.eater = null; this.happy = 2;
      const out = W.nav.nearest(B.x - 0.2 + W.rnd() * 2.4, B.z + 1.4 + W.rnd() * 0.3, this.r, true); if (out) yield* this.go(out, this.gait.walk, 0.2); return yield* this.groom();
    }
  }
  /** Aç ve kap boş: kabın yanında oturup ziyaretçiye miyavla. */
  private *beg(): Step {
    const B = this.W.bowl, P = this.W.player; if (!B) return false; const s = this.spot([{ x: B.x + 0.5, z: B.z + 0.75 }, { x: B.x - 0.4, z: B.z + 0.9 }], 0); if (!s || !(yield* this.go(s, this.gait.walk * 1.2, 0.25))) return false;
    yield* this.face(P.active && this.dist(P) < 9 ? this.yawTo(P) : 0);
    return yield* this.stay("sit", 12 + this.W.rnd() * 10, () => { if (B.food > 0.01) return false; if (P.active && this.dist(P) < 7) { if (Math.sin(this.W.t * 0.9) > -0.3) this.see(P.x, 1.5, P.z); else this.see(B.x, 0.05, B.z); this.say("meow", 7 + this.W.rnd() * 6); } });
  }
  /** Güvercin izle; canı oyun çekiyorsa sürün, kıçını sallayıp atıl. */
  private *hunt(): Step {
    const W = this.W, F = W.flock; if (!F) return false; const near = () => F.nearest(this.x, this.z), at = near(); if (!at) return false;
    const gone = () => { const b = near(); return !b || this.dist(b) > 9; };
    if (!(yield* this.go(() => (gone() ? null : near()), this.gait.walk, 3.4))) return false;
    yield* this.face(this.yawTo(near() ?? at)); const fine = yield* this.stay("sit", 4 + W.rnd() * 6, () => { const b = near(); if (!b) return false; this.see(b.x, 0.12, b.z); this.tail = 0.5; });
    if (!fine || W.calm || this.need.play < 0.35 || gone()) return true;
    let freeze = 0; const t0 = W.t;
    for (;;) { // sürünerek yaklaş, arada donup kal
      const b = near(); if (!b || W.t - t0 > 26 || this.side(b) !== this.side(this)) return yield* this.stay("sit", 3); const d = this.dist(b); if (d < 1.35) break;
      this.pose = "stalk"; this.see(b.x, 0.12, b.z); this.ears = 0; if ((freeze -= this.dt) < -1.6) freeze = 0.5 + W.rnd() * 0.9;
      if (freeze < 0 && W.nav.line(this.x, this.z, b.x, b.z, this.r * 0.8)) this.go2(b.x, b.z, 0.34, d); else if (freeze < 0) return true; yield;
    }
    const aim = near(); if (!aim) return true; for (let t = 0; t < 1; t += this.dt) { this.pose = "stalk"; this.lick = 1; this.see(aim.x, 0.1, aim.z); this.faceYaw = this.yawTo(aim); yield; }
    const px = aim.x, pz = aim.z; F.scare(px, pz, 6, this.W); for (let t = 0; t < 0.75; t += this.dt) { this.pose = "stand"; this.go2(px, pz, this.gait.run, Math.max(0, this.dist({ x: px, z: pz }) - 0.1)); if (this.dist({ x: px, z: pz }) < 0.15) break; yield; }
    this.need.play *= 0.2; yield* this.stay("stand", 1.4, () => { this.see(F.cx, F.cy, F.cz); }); yield* this.stay("sit", 2.5, () => { this.see(F.cx, F.cy, F.cz); }); return yield* this.groom(); // hiçbir şey olmamış gibi yalan
  }
  /** Sevildikten sonra peşine takıl; durduğunda önüne geçmeden otur. */
  private *follow(dur: number): Step {
    const W = this.W, P = W.player, dog = !this.cat, ring = dog ? 1.25 : 0.95, t0 = W.t, ok = () => P.active && this.dist(P) < 24 && W.t - t0 < dur;
    while (ok()) {
      if (this.dist(P) > ring + (P.speed > 0.4 ? 0.55 : 0.9)) {
        const heel = () => { // yürürken yan-arkada, dururken en yakın noktada
          if (!ok()) return null; let hx = this.x - P.x, hz = this.z - P.z; const l = Math.hypot(hx, hz) || 1; hx /= l; hz /= l;
          if (P.speed > 0.4) { const s = P.vz * hx - P.vx * hz > 0 ? 1 : -1, vx = P.vx / P.speed, vz = P.vz / P.speed; hx = -vx * 0.75 + vz * s * 0.65; hz = -vz * 0.75 - vx * s * 0.65; }
          const x = P.x + hx * ring, z = P.z + hz * ring; if (W.nav.road(x, z) || !W.nav.walkable(x, z, this.r)) return W.nav.nearest(x, this.offRoad(x, z), this.r, true); return this.hp(x, z);
        };
        const far = this.dist(P), v = far > 5 ? this.gait.run * 0.85 : far > 2.6 || P.speed > 1.2 ? Math.max(this.gait.trot, Math.min(this.gait.run, P.speed * 1.12)) : this.gait.walk * 1.25;
        this.wag = dog ? 0.7 : 0; this.tail = 1; const wasT = W.t; yield* this.step(this.go(heel, v, 0.28), () => W.t - wasT < 1.3); if (W.t === wasT) yield;
      } else {
        if (P.speed < 0.3 && Math.abs(wrap(this.yawTo(P) - this.yaw)) > 0.7) yield* this.face(this.yawTo(P));
        const c = W.t; yield* this.stay(P.still > 1.2 ? "sit" : "stand", 1.2, () => { this.see(P.x, 1.5, P.z); this.wag = dog ? 0.6 : 0; return this.dist(P) < ring + 1 && ok(); }); if (W.t === c) yield;
        if (this.cat && P.still > 3 && this.need.love > 0.3 && W.rnd() < 0.15) yield* this.rub();
      }
    }
    return true;
  }
  private heelPt = { x: 0, z: 0 }; private hp(x: number, z: number) { this.heelPt.x = x; this.heelPt.z = z; return this.heelPt; }
  /** Yolun üstündeki bir noktayı hayvanın bulunduğu kaldırıma taşı. */
  private offRoad(_x: number, z: number) { const r = this.W.road; if (!r || z < r.z0 - 0.1 || z > r.z1 + 0.1) return z; const p = this.W.player.z; if (p < r.z0) return r.z0 - 0.3; if (p > r.z1) return r.z1 + 0.3; return this.side(this) ? r.z1 + 0.3 : r.z0 - 0.3; }
  /** Alt planı koşul sürdükçe yürüt (yolun ortasında asla kesme). */
  private *step(g: Step, ok: () => boolean): Step { for (;;) { const n = g.next(); if (n.done) return n.value; yield; if (!ok() && !this.crossing) return false; } }

  // köpek
  private *sniffRound(): Step {
    for (let k = 0; k < 2 + this.W.rnd() * 3; k++) { const p = this.spot(this.spots, 1.5); if (!p || !(yield* this.go(p, this.gait.walk))) return false; yield* this.stay("sniff", 1.6 + this.W.rnd() * 2.4, () => { this.look = null; this.wag = 0.25; }); }
    return true;
  }
  private *dogRest(): Step { const p = this.spot(this.naps, 0); if (p && this.dist(p) > 1.5 && !(yield* this.go(p, this.gait.walk))) return false; if (this.W.rnd() < 0.35) { yield* this.stay("sit", 1); yield* this.stay("scratch", 2.4, () => { this.look = null; }); } return yield* this.stay("lie", 10 + this.W.rnd() * 14); }
  private *greet(): Step {
    const P = this.W.player; yield* this.stay("stand", 0.8, () => { this.see(P.x, 1.5, P.z); this.wag = 1; }); if (this.ready("greetBark", 90)) this.say("bark", 25);
    this.wag = 1; if (!(yield* this.go(() => (P.active && this.dist(P) < 12 && P.speed < 3.5 ? P : null), this.gait.trot, 1.35))) return false; yield* this.face(this.yawTo(P)); if (this.W.rnd() < 0.5) yield* this.stay("bow", 1.6, () => { this.wag = 1; });
    return yield* this.stay("sit", 5, () => { this.wag = 0.8; this.see(P.x, 1.5, P.z); return this.dist(P) < 4; });
  }
  /** Topu kovala, ağzına al, sahibine getir. */
  private *fetch(): Step {
    const W = this.W, B = W.ball, P = W.player; if (!B) return false; const t0 = W.t; let tries = 0; this.last.ball = W.t; let wasN = 0;
    while (this.dist(B) > 0.5 || B.y > 0.55) {
      if (B.busy || W.t - t0 > 30 || (B.holder && B.holder !== this) || (this.dist(B) > 26 && tries)) return yield* this.stay("sit", 2, () => { this.see(B.x, B.y, B.z); });
      this.wag = 1; if (this.dist(B) < 1.4 && W.nav.line(this.x, this.z, B.x, B.z, this.r * 0.8, true)) { this.pose = "stand"; this.go2(B.x, B.z, this.gait.run * 0.8, this.dist(B)); yield; continue; }
      const c = W.t; const ok = yield* this.go(() => (B.busy ? null : B), this.gait.run, 0.9); if (!ok && ++tries > 2) { yield* this.stay("sit", 3, () => { this.see(B.x, B.y, B.z); }); this.say("whine", 12); return false; } if (W.t === c && ++wasN > 40) return false; if (W.t === c) yield;
    }
    B.holder = this; this.holding = true; if (!W.nav.road(this.x, this.z)) yield* this.stay("sniff", 0.35);
    const bring = P.active && this.dist(P) < 26, den = this.naps[0]; this.wag = 1;
    if (bring) yield* this.go(() => { if (!P.active || !this.holding) return null; const p = this.offRoad(P.x, P.z); return p === P.z ? P : W.nav.nearest(P.x, p, this.r, true); }, this.gait.trot * 1.25, 1.3, "carry"); else yield* this.go(den, this.gait.trot, 0.6, "carry");
    while (W.nav.road(this.x, this.z)) { const c = W.t, q = W.nav.nearest(this.x, this.z, this.r, true); if (!q) break; yield* this.go(q, this.gait.run, 0.3, "carry"); if (W.t === c) yield; }
    if (P.active && this.dist(P) < 3) yield* this.face(this.yawTo(P), 0.8); if (!this.holding) return true;
    yield* this.stay("sniff", 0.45); this.drop(); this.need.play *= 0.6; yield* this.go(this.back(0.55), 0.6, 0.12);
    if (!P.active || this.dist(P) > 4) return yield* this.stay("lie", 8);
    yield* this.face(this.yawTo(P), 0.8); if (W.rnd() < 0.5) this.say("bark", 25);
    return yield* this.stay("sit", 7, () => { this.wag = 1; if (Math.sin(W.t * 1.7) > 0) this.see(P.x, 1.5, P.z); else this.see(B.x, 0.1, B.z); return this.dist(P) < 5; });
  }
  private back(d: number): Pt { const x = this.x - Math.sin(this.yaw + 0.6) * d, z = this.z - Math.cos(this.yaw + 0.6) * d; return this.W.nav.walkable(x, z, this.r) && !this.W.nav.road(x, z) ? { x, z } : { x: this.x, z: this.z }; }
  drop() { if (this.W.ball?.holder === this) this.W.ball.holder = null; this.holding = false; }

  /* ── araya girenler ── */
  private *flee(tx: number, tz: number, far: number): Step {
    const W = this.W; let best: Pt | null = null, bs = -1e9;
    const rate = (x: number, z: number) => { const p = W.nav.nearest(x, z, this.r, true, 12); if (!p || this.side(p) !== this.side(this)) return; const d = Math.hypot(p.x - tx, p.z - tz), a = Math.abs(wrap(Math.atan2(p.x - this.x, p.z - this.z) - Math.atan2(tx - this.x, tz - this.z))), s = Math.min(d, far) - (a < 0.9 ? 5 : 0) - this.dist(p) * 0.15 + W.rnd() * 0.5; if (s > bs) { bs = s; best = p; } };
    for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; rate(this.x + Math.sin(a) * far * 0.8, this.z + Math.cos(a) * far * 0.8); } for (const n of this.naps) if (this.dist(n) < 14) rate(n.x, n.z);
    this.ears = 1; if (best) yield* this.go(best, this.gait.run, 0.3);
    yield* this.face(Math.atan2(tx - this.x, tz - this.z)); return yield* this.stay("sit", this.layers.some((l) => l.name === "eat") ? 0.8 : 3 + W.rnd() * 3, () => { this.ears = 0.7; this.see(tx, 0.6, tz); });
  }
  private *makeWay(): Step {
    const P = this.W.player, s = Math.max(P.speed, 0.01), vx = P.vx / s, vz = P.vz / s, l = (this.x - P.x) * vz - (this.z - P.z) * vx > 0 ? 1 : -1;
    for (const k of [l, -l]) for (const d of [1.1, 0.8]) { const x = this.x + vz * k * d, z = this.z - vx * k * d; if (this.W.nav.walkable(x, z, this.r) && !this.W.nav.road(x, z) && this.W.nav.line(this.x, this.z, x, z, this.r * 0.8)) { yield* this.go({ x, z }, this.gait.trot, 0.2); return yield* this.stay("stand", 0.8, () => { this.see(P.x, 1.5, P.z); }); } }
    return false;
  }
  private *watchDragon(): Step { const D = () => this.W.dragon, d = D(); if (!d) return false; if (this.cat) this.ears = 0.6; yield* this.face(Math.atan2(d.x - this.x, d.z - this.z)); if (!this.cat) this.say("bark", 20); return yield* this.stay(this.cat ? "sit" : "stand", 5, () => { const q = D(); if (!q) return false; this.see(q.x, q.y + 1.5, q.z); this.ears = 0.5; }); }
  private *petted(bored: boolean): Step {
    const W = this.W, P = W.player, wasAsleep = this.height < 0.3; this.need.love = Math.max(0, this.need.love - 0.35);
    if (bored) { // sevgiden bıktı: birkaç adım uzaklaşıp sırtını döner
      this.ears = 1; const a = Math.atan2(this.x - P.x, this.z - P.z); let q: Pt | null = null; for (const o of [0, 0.7, -0.7, 1.4, -1.4]) { const x = this.x + Math.sin(a + o) * 2.6, z = this.z + Math.cos(a + o) * 2.6; if (W.nav.walkable(x, z, this.r) && !W.nav.road(x, z)) { q = { x, z }; break; } }
      yield* this.stay("stand", 0.4, () => { this.ears = 1; }); if (q) yield* this.go(q, this.gait.walk * 1.3, 0.2); yield* this.face(Math.atan2(this.x - P.x, this.z - P.z)); yield* this.groom(); return true;
    }
    if (!wasAsleep) yield* this.face(this.yawTo(P), 0.9);
    yield* this.stay(wasAsleep ? "lie" : "sit", 2.8, () => { this.happy = 0.4; this.wag = 1; this.tail = 0.6; this.see(P.x, 1.5, P.z); });
    if (wasAsleep && this.cat) return yield* this.stay("lie", 2);
    return yield* this.follow(this.cat ? 20 : 30);
  }
  private interrupt(name: string, prio: number, gen: Step) { const top = this.layers[this.layers.length - 1]; if (top && top.prio >= prio) return false; if (this.layers.length > 4) this.layers.splice(1, 1); this.touching = false; if (this.holding && prio >= 3) this.drop(); this.layers.push({ gen, prio, name, t: this.W.t }); return true; }
  /** Ziyaretçi sevdi. "busy": yolun ortasında durmaz. */
  pet(): "happy" | "bored" | "busy" {
    this.happy = 3; if (this.crossing || this.W.nav.road(this.x, this.z)) return "busy";
    this.pets++; const bored = this.cat && this.pets > 5; if (bored) this.pets = 3;
    const top = this.layers[this.layers.length - 1]; if (top && top.name === "petted") this.layers.pop(); if (this.W.bowl && this.W.bowl.eater === this) this.W.bowl.eater = null;
    this.interrupt("petted", 4, this.petted(bored)); return bored ? "bored" : "happy";
  }
  callToBowl() { if (this.cat && this.need.hunger > 0.08 && !this.layers.some((l) => l.name === "eat")) this.interrupt("eat", 1.5, this.eat()); }
  startle(x: number, z: number, r: number) { if (this.dist({ x, z }) < r && this.cat) this.scared(x, z, 6); else if (!this.cat && this.dist({ x, z }) < r) this.say("bark", 25); }
  private scared(x: number, z: number, far: number) { if (this.ready("scare", 5)) this.interrupt("flee", 3, this.flee(x, z, far)); }
  private react() {
    const W = this.W, P = W.player;
    if (this.cat) for (const o of W.agents) if (!o.cat && o.indoor === this.indoor) { const d = this.dist(o), to = Math.cos(wrap(o.yawTo(this) - o.yaw)); if ((d < 2.3 && o.speed > 1.5 && to > 0.3) || d < 0.8) this.scared(o.x, o.z, 5); else if (d < 1.5 && this.ready("shy", 6)) this.interrupt("shy", 1, this.away(o)); }
    if (P.active) {
      const d = this.dist(P), to = P.speed > 0.05 ? ((this.x - P.x) * P.vx + (this.z - P.z) * P.vz) / (P.speed * (d || 1)) : 0;
      if (this.cat && P.speed > 4 && d < 1.8 && to > 0.6) this.scared(P.x, P.z, 4); else if (!this.touching && P.speed > 0.3 && to > 0.75 && d < 0.55 + P.speed * 0.22 && this.speed < 1 && this.ready("way", 1.5)) this.interrupt("makeWay", 2, this.makeWay());
      if (!this.cat && d < 7 && d > 1.5 && this.layers.length === 1 && this.ready("greet", 110)) this.interrupt("greet", 1, this.greet());
    }
    const D = W.dragon; if (D && !this.indoor) { const d = this.dist(D); if (d < 11 && D.y < 14 && this.ready("dragon", 14)) { if (this.cat) this.interrupt("flee", 3, this.flee(D.x, D.z, 12)); else this.interrupt("dragon", 2, this.flee(D.x, D.z, 9)); } else if (d < 45 && this.ready("dragonLook", 40)) this.interrupt("dragonLook", 1, this.watchDragon()); }
    const B = W.ball; if (!this.cat && B && !B.busy && !B.holder && B.speed > 1.2 && this.dist(B) < 15 && !this.layers.some((l) => l.name === "fetch") && !(this.layers[this.layers.length - 1]?.name === "petted" && W.t - this.layers[this.layers.length - 1].t < 2.8)) { const top = this.layers[this.layers.length - 1]; if (top && top.name === "petted") this.layers.pop(); this.interrupt("fetch", 1.5, this.fetch()); }
    if (this.cat && W.bowl && W.bowl.food > 0.01 && this.need.hunger > 0.35 && !this.indoor && this.dist(W.bowl) < 18 && this.ready("smell", 5)) this.callToBowl();
  }
  private *away(o: Agent): Step { const a = Math.atan2(this.x - o.x, this.z - o.z); for (const k of [0, 0.6, -0.6, 1.2, -1.2]) { const x = this.x + Math.sin(a + k) * 2.4, z = this.z + Math.cos(a + k) * 2.4; if (this.W.nav.walkable(x, z, this.r) && !this.W.nav.road(x, z)) { this.ears = 0.6; yield* this.go({ x, z }, this.gait.trot, 0.25); return yield* this.stay("stand", 1.2, () => { this.see(o.x, 0.6, o.z); this.ears = 0.5; }); } } return false; }

  private choose(): Layer {
    const W = this.W, P = W.player, N = this.need, opt: [string, number, () => Step][] = [], near = P.active && this.dist(P) < 5.5 && P.still > 1.2;
    if (W.nav.road(this.x, this.z)) { const q = W.nav.nearest(this.x, this.z, this.r, true); if (q) return { gen: this.go(q, this.gait.run, 0.3), prio: 0, name: "leaveRoad", t: W.t }; }
    if (this.cat) {
      opt.push(["nap", N.sleep > 0.4 ? N.sleep * 1.25 : 0, () => this.nap()], ["groom", N.groom * 0.75, () => this.groom()], ["sit", 0.32, () => this.sitAround()], ["wander", W.calm ? 0.2 : 0.46, () => this.wander()]);
      if (near) opt.push(["rub", 0.35 + N.love * 0.9, () => this.rub()]);
      if (!this.indoor && W.bowl) opt.push(W.bowl.food > 0.01 ? ["eat", N.hunger > 0.3 ? 1.6 : 0, () => this.eat()] : ["beg", N.hunger > 0.62 ? N.hunger * 0.95 : 0, () => this.beg()]);
      const b = !this.indoor && W.flock ? W.flock.nearest(this.x, this.z) : null; if (b && this.dist(b) < 16 && this.side(b) === this.side(this)) opt.push(["hunt", 0.3 + N.play * 0.7, () => this.hunt()]);
      if (!W.calm && N.play > 0.75) opt.push(["zoomies", N.play * 0.6, () => this.zoomies()]);
    } else opt.push(["sniff", 0.6, () => this.sniffRound()], ["rest", 0.45, () => this.dogRest()], ["nap", N.sleep > 0.5 ? N.sleep : 0, () => this.nap()], ["sit", 0.25, () => this.sitAround()]);
    let best = opt[0], bs = -1; for (const o of opt) { const s = o[1] <= 0 ? 0 : o[1] * (1 - 0.75 * Math.exp(-(W.t - (this.last[o[0]] ?? -999)) / 45)) + W.rnd() * 0.22; if (s > bs) { bs = s; best = o; } }
    this.last[best[0]] = W.t; return { gen: best[2](), prio: 0, name: best[0], t: W.t };
  }
  /** Yakındaki ilginç bir şeye bak; ilgi 1.5-4 saniyede bir değişir. */
  private attention() {
    const W = this.W, P = W.player; if (this.glanceOn) { this.glanceOn = false; this.glanceT = 0.6; return; }
    this.glanceT -= this.dt; if (this.glanceT <= 0) {
      this.glanceT = 1.5 + W.rnd() * 2.5; this.look = null; const r = W.rnd(), g = this.glance;
      if (P.active && this.dist(P) < 5 && r < 0.65) this.gaze = 1; else { this.gaze = 0; const o = r < 0.8 ? W.agents.find((q) => q !== this && q.indoor === this.indoor && this.dist(q) < 7) : null; if (o) { g.x = o.x; g.y = 0.35; g.z = o.z; this.look = g; } else if (r < 0.95) { const a = this.yaw + (W.rnd() - 0.5) * 2; g.x = this.x + Math.sin(a) * 4; g.z = this.z + Math.cos(a) * 4; g.y = W.rnd() * 0.8; this.look = g; } }
    }
    if (this.gaze && P.active) { this.glance.x = P.x; this.glance.y = 1.5; this.glance.z = P.z; this.look = this.glance; }
  }
  private gaze = 0;
  update(dt: number, W: World) {
    this.W = W; this.dt = dt; const N = this.need, asleep = this.pose === "sleep";
    N.hunger = Math.min(1, N.hunger + dt / 420); N.play = Math.min(1, N.play + dt / 190); N.love = Math.min(1, N.love + dt / 240); N.groom = Math.min(1, N.groom + dt / 170); if (!asleep) N.sleep = Math.min(1, N.sleep + dt / 380);
    this.pets = Math.max(0, this.pets - dt / 9); this.happy = Math.max(0, this.happy - dt); this.mouth = Math.max(0, this.mouth - dt); this.ears = Math.max(0, this.ears - dt * 0.8); this.wag = Math.max(0, this.wag - dt * 0.7); this.tail = Math.max(0, this.tail - dt * 0.8); this.lick = Math.max(0, this.lick - dt * 3);
    if (!this.crossing && !W.nav.road(this.x, this.z)) this.react();
    if (!this.layers.length) this.layers.push(this.choose());
    const L = this.layers[this.layers.length - 1]; this.act = L.name; this.dt = dt;
    if (L.gen.next().done || (W.t - L.t > 240 && !this.crossing)) { const i = this.layers.indexOf(L); if (i >= 0) this.layers.splice(i, 1); this.touching = false; if (L.name === "eat" && W.bowl?.eater === this) W.bowl.eater = null; if (L.name === "fetch" && this.holding) this.drop(); if (!W.nav.road(this.x, this.z)) this.crossing = false; }
    this.attention(); this.move(dt);
  }
}

/* ── güvercin sürüsü ── */
export interface Bird { x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; pitch: number; roll: number; st: "ground" | "fly"; t: number; mode: 0 | 1 | 2; walk: number; peck: number; flap: number; fly: number; delay: number; ox: number; oy: number; oz: number; sx: number; sz: number; ph: number; goalYaw: number; bob: number }
export class Flock {
  birds: Bird[] = []; cx = 0; cy = 0; cz = 0; state: "ground" | "circle" | "land" = "ground"; private t = 0; private dur = 8; private ang = 0; private gx: number; private gz: number; private hx = 0; private hz = 0;
  private nav: NavGrid; private spots: Pt[]; private area: { x0: number; x1: number; z0: number; z1: number };
  /** area: sürünün inebileceği ve üstünde uçabileceği açık alan. */
  constructor(n: number, nav: NavGrid, x: number, z: number, area: { x0: number; x1: number; z0: number; z1: number }, rnd: () => number) {
    this.nav = nav; this.area = area; this.gx = x; this.gz = z; this.spots = [];
    for (let a = area.x0; a <= area.x1; a += 1.5) for (let b = area.z0; b <= area.z1; b += 1.5) if (nav.clear(a, b) > 1.1 && !nav.road(a, b) && !nav.road(a, b - 1.4) && !nav.road(a, b + 1.4)) this.spots.push({ x: a, z: b });
    for (let i = 0; i < n; i++) { const p = this.slot(x, z, rnd); this.birds.push({ x: p.x, y: 0, z: p.z, vx: 0, vy: 0, vz: 0, yaw: rnd() * TAU, pitch: 0, roll: 0, st: "ground", t: rnd() * 2, mode: 0, walk: 0, peck: 0, flap: 0, fly: 0, delay: 0, ox: 0, oy: 0, oz: 0, sx: p.x, sz: p.z, ph: rnd() * 9, goalYaw: rnd() * TAU, bob: 0 }); }
    this.cx = x; this.cz = z;
  }
  private slot(x: number, z: number, rnd: () => number): Pt { for (let k = 0; k < 12; k++) { const a = rnd() * TAU, r = 0.25 + Math.sqrt(rnd()) * 1.5, p = { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r }; if (this.nav.clear(p.x, p.z) > 0.18 && !this.nav.road(p.x, p.z) && !this.birds.some((b) => Math.hypot(b.sx - p.x, b.sz - p.z) < 0.22)) return p; } return { x: x + (rnd() - 0.5) * 0.8, z: z + (rnd() - 0.5) * 0.8 }; }
  /** Yerdeki en yakın kuş (kediler için). */
  nearest(x: number, z: number): Bird | null { let r: Bird | null = null, d = 1e9; for (const b of this.birds) if (b.st === "ground") { const q = Math.hypot(b.x - x, b.z - z); if (q < d) { d = q; r = b; } } return r; }
  scare(x: number, z: number, r: number, W: World) {
    if (!this.birds.some((b) => b.st === "ground" && Math.hypot(b.x - x, b.z - z) < r)) return false;
    for (const b of this.birds) if (b.st === "ground" && b.delay <= 0) b.delay = 0.02 + Math.hypot(b.x - x, b.z - z) * 0.07 + W.rnd() * 0.12; // panik dalga dalga yayılır
    if (this.state === "ground") { this.state = "circle"; this.t = 0; this.dur = 6 + W.rnd() * 6; this.ang = W.rnd() * TAU; this.hx = this.gx; this.hz = this.gz; W.events.push({ type: "flap", x: this.gx, z: this.gz, who: null }); }
    return true;
  }
  private threat(b: Bird, W: World): number { // 1 üstü: kaç, 0-1: huzursuz
    let m = 0; const f = (x: number, z: number, r: number) => { const d = Math.hypot(b.x - x, b.z - z); m = Math.max(m, d < r ? 2 : 1 - (d - r) / 1.1); };
    if (W.player.active) f(W.player.x, W.player.z, 1.2 + W.player.speed * 0.35); for (const a of W.agents) if (!a.indoor) f(a.x, a.z, a.cat ? (a.pose === "stalk" ? 0.5 : 0.7 + a.speed * 0.5) : 1.1 + a.speed * 0.35); if (W.dragon && W.dragon.y < 18) f(W.dragon.x, W.dragon.z, 13); return m;
  }
  update(dt: number, W: World) {
    const A = this.area; this.t += dt; if (this.state !== "ground") {
      if (this.state === "circle" && this.t > this.dur) { // yeni iniş yeri: herkesten uzak, boş bir düzlük
        let best: Pt | null = null, bs = -1e9; for (let k = 0; k < 24; k++) { const s = this.spots[(W.rnd() * this.spots.length) | 0]; if (!s) break; let d = W.player.active ? Math.hypot(s.x - W.player.x, s.z - W.player.z) : 20; for (const a of W.agents) if (!a.indoor) d = Math.min(d, a.dist(s) * 1.3); if (W.dragon) d = Math.min(d, Math.hypot(s.x - W.dragon.x, s.z - W.dragon.z) - 8); const v = Math.min(d, 7) + Math.min(4, Math.hypot(s.x - this.gx, s.z - this.gz) * 0.4) + W.rnd() * 2; if (v > bs) { bs = v; best = s; } }
        if (best && bs > 5) { this.gx = best.x; this.gz = best.z; this.state = "land"; for (const b of this.birds) { b.sx = b.sz = 1e6; } for (const b of this.birds) { const p = this.slot(this.gx, this.gz, W.rnd); b.sx = p.x; b.sz = p.z; } } else this.t = this.dur - 3;
      }
      this.ang += dt * 0.95; const mx = clamp(this.hx, A.x0 + 5, A.x1 - 5), mz = clamp(this.hz, A.z0 + 6, A.z1 - 5), k = Math.min(1, this.t / 2.5);
      this.cx = mx + Math.cos(this.ang) * 5.2 * k; this.cz = mz + Math.sin(this.ang) * 5.2 * k; this.cy = 1 + 5.8 * k + Math.sin(this.ang * 0.7) * 0.8;
      if (this.birds.every((b) => b.st === "ground" && b.delay <= 0)) this.state = "ground";
    } else { this.cx = this.gx; this.cz = this.gz; this.cy = 0.1; }
    for (const b of this.birds) {
      b.t -= dt; if (b.delay > 0) { b.delay -= dt; if (b.delay <= 0) { b.st = "fly"; b.fly = 0; b.vy = 2.4; const a = W.rnd() * TAU; b.vx = Math.cos(a) * 1.5; b.vz = Math.sin(a) * 1.5; b.ox = (W.rnd() - 0.5) * 2.6; b.oy = (W.rnd() - 0.5) * 1.6; b.oz = (W.rnd() - 0.5) * 2.6; b.t = 0; } }
      if (b.st === "ground") this.onGround(b, dt, W); else this.inAir(b, dt);
    }
  }
  private onGround(b: Bird, dt: number, W: World) {
    b.fly = Math.max(0, b.fly - dt * 4); b.pitch *= Math.exp(-dt * 8); b.roll *= Math.exp(-dt * 8); b.y = 0; b.flap = 0;
    const th = this.threat(b, W); if (th > 1) { this.scare(b.x, b.z, 3, W); return; }
    if (b.t <= 0) { const r = W.rnd(); b.mode = r < 0.45 ? 1 : r < 0.8 ? 0 : 2; b.t = b.mode === 1 ? 1 + W.rnd() * 2 : 0.8 + W.rnd() * 1.6; if (b.mode === 0) b.goalYaw = b.yaw + (W.rnd() - 0.5) * 2.4; }
    let v = b.mode === 0 ? 0.24 : 0; if (th > 0) { v = 0.3 + th * 0.35; let ax = 0, az = 0; const add = (x: number, z: number) => { const dx = b.x - x, dz = b.z - z, d = Math.hypot(dx, dz) || 1; if (d < 5) { ax += dx / (d * d); az += dz / (d * d); } }; if (W.player.active) add(W.player.x, W.player.z); for (const a of W.agents) if (!a.indoor) add(a.x, a.z); b.goalYaw = Math.atan2(ax, az); b.mode = 0; }
    if (v > 0) { const out = Math.hypot(b.x - this.gx, b.z - this.gz); if (out > 2.4 && th <= 0) b.goalYaw = Math.atan2(this.gx - b.x, this.gz - b.z); for (const o of this.birds) if (o !== b && o.st === "ground") { const dx = b.x - o.x, dz = b.z - o.z, d = Math.hypot(dx, dz); if (d < 0.2 && d > 1e-3) { b.goalYaw = Math.atan2(dx, dz); break; } } }
    b.yaw = wrap(b.yaw + clamp(wrap(b.goalYaw - b.yaw) * 6, -4, 4) * dt); b.walk += (v - b.walk) * Math.min(1, dt * 8);
    const nx = b.x + Math.sin(b.yaw) * b.walk * dt, nz = b.z + Math.cos(b.yaw) * b.walk * dt; if (this.nav.clear(nx, nz) > 0.12 && !this.nav.road(nx, nz)) { b.x = nx; b.z = nz; b.bob += b.walk * dt / 0.085; } else b.goalYaw = Math.atan2(this.gx - b.x, this.gz - b.z);
    const pk = b.mode === 1 && b.walk < 0.05 ? Math.max(0, Math.sin((W.t + b.ph) * 7.5)) ** 0.6 : 0; b.peck += (pk - b.peck) * Math.min(1, dt * 16);
  }
  private inAir(b: Bird, dt: number) {
    b.t += dt * 2; b.fly = Math.min(1, b.fly + dt * 7); b.peck = 0; const land = this.state === "land", tx = land ? b.sx : this.cx + b.ox, tz = land ? b.sz : this.cz + b.oz; const hd = Math.hypot(tx - b.x, tz - b.z), ty = land ? Math.min(6, Math.max(0, (hd - 0.15) * 0.55)) : this.cy + b.oy;
    const vmax = land ? Math.min(6.5, 0.5 + hd * 1.3) : 7; let wx = (tx - b.x) * 1.6, wy = (ty - b.y) * 2, wz = (tz - b.z) * 1.6; const l = Math.hypot(wx, wz); if (l > vmax) { wx *= vmax / l; wz *= vmax / l; } wy = clamp(wy, -2.6, 3.4);
    const k = Math.min(1, dt * 3.4); b.vx += (wx - b.vx) * k; b.vy += (wy - b.vy) * k; b.vz += (wz - b.vz) * k; b.x += b.vx * dt; b.y = Math.max(0, b.y + b.vy * dt); b.z += b.vz * dt;
    const sp = Math.hypot(b.vx, b.vz), old = b.yaw; if (sp > 0.25) b.yaw = wrap(b.yaw + clamp(wrap(Math.atan2(b.vx, b.vz) - b.yaw) * 5, -5, 5) * dt); const w = wrap(b.yaw - old) / Math.max(dt, 1e-3);
    b.roll += (clamp(-w * sp * 0.07, -0.8, 0.8) - b.roll) * Math.min(1, dt * 5); b.pitch += (clamp(-b.vy * 0.16, -0.75, 0.35) - (land && hd < 1.2 ? 0.5 : 0) - b.pitch) * Math.min(1, dt * 6);
    b.ph += dt * (b.vy > 0.2 || (land && hd < 2) ? 46 : b.vy < -0.8 ? 12 : 34); b.flap = Math.sin(b.ph) * (b.vy < -0.8 && hd > 2.5 ? 0.25 : 1);
    if (land && hd < 0.16 && b.y < 0.1) { b.st = "ground"; b.x = b.sx; b.z = b.sz; b.y = 0; b.t = 0.5; b.mode = 2; b.goalYaw = b.yaw; b.walk = 0; }
  }
}
