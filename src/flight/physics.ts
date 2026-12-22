// Uçuşun saf hesabı: DOM ve three yok, Node'da sınanır. Açılar radyan, +z ileri, sağ taraf -x.
// yaw artınca sola dönülür; roll > 0 sağa yatış; pitch > 0 burun yukarı.
import type { Collider, GroundFn } from "../shared/world";

export interface FlightWorld { colliders: Collider[]; ground: GroundFn; waterY: number; bounds: { x0: number; x1: number; z0: number; z1: number; yMax: number } }
/** turn/pitch tuş ve çubuk (-1..1, sağ/yukarı artı); aimX/aimY bu karedeki fare hareketi (radyan). */
export interface FlightInput { turn: number; pitch: number; aimX: number; aimY: number; flap: boolean; boost: boolean; hover: boolean }
export interface FlightState {
  x: number; y: number; z: number; yaw: number; pitch: number; roll: number; speed: number; yawRate: number;
  /** Kanat çırpmanın verdiği dikey hız ve çarpmanın ittiği hız. */
  lift: number; kx: number; ky: number; kz: number;
  stamina: number; tired: boolean; boosting: boolean; aimYaw: number; aimPitch: number; idle: number;
  /** Askıda kalma payı 0..1: 1 iken ejderha havada çakılı durur. */
  hover: number;
  /** Çıktılar: kanat gücü 0..1, bu karedeki çarpma şiddeti 0..1, su serpintisi 0..1, sınır baskısı 0..1. */
  flap: number; hit: number; skim: number; edge: number;
  stuck: number; deflect: number; deflectYaw: number;
  /** Gövde merkezinin zeminden en az yüksekliği; kalkışta kısa, sonra tam. */
  clear: number;
  /** Otomatik iniş uçuyor: güç bitmez. */
  auto: boolean;
  /** Burnu en son tuş ya da çubuk mu yönetti. */
  byKey: boolean;
}

export const BODY_R = 2.4;          // gövde küresi (kanat uçları yapılara sürtebilir)
export const CLEAR_MIN = 1.6, CLEAR_AIR = 2.6;
export const CRUISE = 27, MIN_SPEED = 11, MAX_SPEED = 68;
const EDGE = 95, G = 9.81, INF = 1e4, SUB = 0.8;

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
export const smooth = (k: number) => { const u = clamp(k, 0, 1); return u * u * (3 - 2 * u); };
export const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

export function createFlightState(x: number, y: number, z: number, yaw: number): FlightState {
  return { x, y, z, yaw, pitch: 0, roll: 0, speed: 16, yawRate: 0, lift: 0, kx: 0, ky: 0, kz: 0, stamina: 1, tired: false, boosting: false, aimYaw: yaw, aimPitch: 0, idle: 0,
    hover: 0, flap: 0, hit: 0, skim: 0, edge: 0, stuck: 0, deflect: 0, deflectYaw: yaw, clear: CLEAR_MIN, auto: false, byKey: true };
}

export interface Contact { nx: number; ny: number; nz: number; depth: number }
/** Kürenin engele giriş derinliği (yoksa 0) ve dışarı normali. */
export function penetration(c: Collider, x: number, y: number, z: number, r: number, out: Contact): number {
  const y0 = c.y0 ?? -INF, y1 = c.y1 ?? INF; out.depth = 0;
  if (y > y1 + r || y < y0 - r) return 0;
  const vy = y > y1 ? y - y1 : y < y0 ? y - y0 : 0;
  if (c.kind === "box") {
    if (x > c.x1 + r || x < c.x0 - r || z > c.z1 + r || z < c.z0 - r) return 0;
    const dx = x > c.x1 ? x - c.x1 : x < c.x0 ? x - c.x0 : 0, dz = z > c.z1 ? z - c.z1 : z < c.z0 ? z - c.z0 : 0, d = Math.sqrt(dx * dx + vy * vy + dz * dz);
    if (d > 1e-9) { if (d >= r) return 0; out.nx = dx / d; out.ny = vy / d; out.nz = dz / d; return (out.depth = r - d); }
    const a = x - c.x0, b = c.x1 - x, e = z - c.z0, f = c.z1 - z, g = y - y0, h = y1 - y, m = Math.min(a, b, e, f, g, h);
    out.nx = m === a ? -1 : m === b ? 1 : 0; out.nz = out.nx ? 0 : m === e ? -1 : m === f ? 1 : 0; out.ny = out.nx || out.nz ? 0 : m === g ? -1 : 1;
    return (out.depth = m + r);
  }
  const dx = x - c.x, dz = z - c.z, d = Math.sqrt(dx * dx + dz * dz);
  if (d >= c.r + r) return 0;
  const ux = d > 1e-9 ? dx / d : 1, uz = d > 1e-9 ? dz / d : 0, ro = Math.max(0, d - c.r), l = Math.sqrt(ro * ro + vy * vy);
  if (l > 1e-9) { if (l >= r) return 0; out.nx = ux * ro / l; out.ny = vy / l; out.nz = uz * ro / l; return (out.depth = r - l); }
  const m = Math.min(c.r - d, y - y0, y1 - y);
  if (m === c.r - d) { out.nx = ux; out.ny = 0; out.nz = uz; } else { out.nx = out.nz = 0; out.ny = m === y - y0 ? -1 : 1; }
  return (out.depth = m + r);
}
const tmp: Contact = { nx: 0, ny: 0, nz: 0, depth: 0 }, best: Contact = { nx: 0, ny: 0, nz: 0, depth: 0 };
let bestTop = INF;
/** En derin temas; `best` içine yazılır. */
function deepest(list: Collider[], x: number, y: number, z: number): number {
  best.depth = 0;
  for (let i = 0; i < list.length; i++) if (penetration(list[i], x, y, z, BODY_R, tmp) > best.depth) { best.depth = tmp.depth; best.nx = tmp.nx; best.ny = tmp.ny; best.nz = tmp.nz; bestTop = list[i].y1 ?? INF; }
  return best.depth;
}
export const isFree = (w: FlightWorld, x: number, y: number, z: number) => deepest(w.colliders, x, y, z) < 1e-3;

function floorAt(s: FlightState, w: FlightWorld, x: number, z: number) {
  const g = w.ground(x, z);
  return Math.max(w.waterY, g.y) + s.clear;
}

export function stepFlight(s: FlightState, inp: FlightInput, w: FlightWorld, dtIn: number): void {
  const dt = clamp(dtIn, 0, 0.1), b = w.bounds;
  s.hit = 0; if (dt <= 0) return;
  s.clear = Math.min(CLEAR_AIR, s.clear + dt * 0.5);
  // bitmemiş sayı gelirse oyunu bozma
  const turn = clamp(inp.turn || 0, -1, 1), pk = clamp(inp.pitch || 0, -1, 1), ax = clamp(inp.aimX || 0, -0.6, 0.6), ay = clamp(inp.aimY || 0, -0.6, 0.6);
  // — askıda kalma: kanatlar çırpar, ileri hız sönümlenir, yükseklik korunur
  const wantHover = !!inp.hover && !inp.boost && !s.auto && s.edge < 0.5;
  s.hover += ((wantHover ? 1 : 0) - s.hover) * damp(wantHover ? 2.6 : 6, dt);
  if (s.hover < 0.004) s.hover = 0;

  // — hedef yön: fare ve tuşlar
  const lookX = turn !== 0;
  s.aimYaw = s.yaw + clamp(wrap(s.aimYaw - ax - s.yaw), -1.15, 1.15);
  if (lookX) s.aimYaw += (s.yaw - s.aimYaw) * damp(8, dt);
  s.idle = pk !== 0 || ay !== 0 ? 0 : s.idle + dt;
  s.aimPitch += ay; if (pk) s.byKey = true; else if (ay) s.byKey = false;
  if (pk) s.aimPitch = clamp(s.aimPitch + pk * 1.9 * dt, s.pitch - 0.5, s.pitch + 0.5);
  if (s.idle > 0.4 && !s.auto) s.aimPitch -= s.aimPitch * damp(s.byKey ? 1.2 : 0.45, dt); // kendiliğinden düzelir; tuş ve çubukta daha çabuk
  // yavaşken burun fazla kalkmaz: düşme yerine süzülme
  let top = 0.16 + 0.92 * clamp((s.speed - 12) / 9, 0, 1);
  top = Math.min(top, clamp((b.yMax - s.y) / 45, -0.35, 1.1));
  s.aimPitch = clamp(s.aimPitch, -1.15, top);

  // — dönüş
  const maxRate = 1.28 - 0.5 * clamp((s.speed - 20) / 40, 0, 1);
  let want = clamp(wrap(s.aimYaw - s.yaw) * 2.5, -maxRate, maxRate);
  if (lookX) want = -turn * maxRate;
  // sınır: dışarı uçarken burun yumuşakça içeri döner
  const ox = s.x < b.x0 + EDGE ? s.x - b.x0 - EDGE : s.x > b.x1 - EDGE ? s.x - b.x1 + EDGE : 0, oz = s.z < b.z0 + EDGE ? s.z - b.z0 - EDGE : s.z > b.z1 - EDGE ? s.z - b.z1 + EDGE : 0;
  s.edge = clamp(Math.hypot(ox, oz) / EDGE, 0, 1);
  if (s.edge > 0) {
    const off = wrap(Math.atan2(-ox, -oz) - s.yaw), k = smooth(s.edge * 1.6) * smooth((Math.abs(off) - 0.7) / 0.6);
    if (k > 0) { want = lerp(want, clamp(off * 2.5, -maxRate, maxRate), k); s.aimYaw += (s.yaw - s.aimYaw) * k * damp(8, dt); }
  }
  if (s.deflect > 0) { // çarpmadan sonra yüzey boyunca dön
    s.deflect -= dt; want = clamp(wrap(s.deflectYaw - s.yaw) * 5, -2.4, 2.4); s.aimYaw = s.yaw;
  }
  s.yawRate += (want - s.yawRate) * damp(s.deflect > 0 ? 9 : 4.2, dt);
  s.yaw = wrap(s.yaw + s.yawRate * dt);
  s.aimYaw = s.yaw + wrap(s.aimYaw - s.yaw);
  s.pitch += clamp((s.aimPitch - s.pitch) * 3.4, -1.7, 1.7) * dt;
  s.roll += (clamp(-s.yawRate * 0.82, -1.05, 1.05) - s.roll) * damp(4.5, dt);

  // — hız: alçalınca kazan, tırmanınca harca
  s.boosting = inp.boost && !s.tired && s.edge < 0.75;
  if (!s.auto) {
    s.stamina = clamp(s.stamina + (s.boosting ? -dt / 5 : dt / 7), 0, 1);
    if (s.stamina <= 0) s.tired = true; else if (s.tired && s.stamina > 0.3) s.tired = false;
  }
  let acc = -G * Math.sin(s.pitch) + (s.speed < CRUISE ? 0.42 : -0.16) * Math.abs(CRUISE - s.speed) - Math.abs(s.yawRate) * 1.4;
  if (s.boosting) acc += Math.max(0, 15 * (1 - s.speed / 66));
  if (inp.flap) acc += 3.2;
  if (s.edge > 0.5 && s.speed > CRUISE) acc -= 12;
  if (s.hover > 0) acc = lerp(acc, -s.speed * 2.6, s.hover);
  s.speed = clamp(s.speed + acc * dt, MIN_SPEED * (1 - s.hover), MAX_SPEED);
  let liftTo = inp.flap ? 9 * clamp((b.yMax - s.y) / 15, 0, 1) : -Math.max(0, 16 - s.speed) * 0.4;
  if (s.hover > 0) { // askıdayken yükseklik kendiliğinden korunur; kanat ve burun yukarı kaldırır
    const climb = clamp((inp.flap ? 1 : 0) + pk, -1, 1);
    liftTo = lerp(liftTo, climb > 0 ? climb * 7 * clamp((b.yMax - s.y) / 15, 0, 1) : climb * 6, s.hover);
  }
  s.lift += (liftTo - s.lift) * damp(3, dt);
  const flapTo = Math.max(inp.flap ? 1 : clamp(0.1 + (s.boosting ? 0.75 : 0) + Math.max(0, s.pitch) * 1.1 + Math.max(0, 19 - s.speed) * 0.09, 0, 1) * (s.pitch < -0.25 ? 0.2 : 1), s.hover * 0.85);
  s.flap += (flapTo - s.flap) * damp(4, dt);

  const cp = Math.cos(s.pitch); let vx = Math.sin(s.yaw) * cp * s.speed, vz = Math.cos(s.yaw) * cp * s.speed, vy = Math.sin(s.pitch) * s.speed + s.lift;
  // yükselen araziyi önceden gör
  const gx = s.x + vx * 0.7, gz = s.z + vz * 0.7, ahead = w.ground(gx, gz);
  if (!ahead.water) { const need = ahead.y + s.clear + 2.5 - (s.y + vy * 0.7); if (need > 0 && s.y < b.yMax) { s.lift += Math.min(need * 5, 60) * dt; vy = Math.sin(s.pitch) * s.speed + s.lift; } }
  const kd = Math.exp(-2.4 * dt); s.kx *= kd; s.ky *= kd; s.kz *= kd;
  vx += s.kx; vy += s.ky; vz += s.kz;

  // — küçük adımlarla ilerle: hızlıyken de engelin içinden geçilmez
  const n = Math.max(1, Math.ceil(Math.hypot(vx, vy, vz) * dt / SUB)), h = dt / n;
  let blocked = false;
  for (let i = 0; i < n; i++) {
    const px = s.x, py = s.y, pz = s.z;
    s.x += vx * h; s.y += vy * h; s.z += vz * h;
    let floor = floorAt(s, w, s.x, s.z), ok = false;
    if (s.y < floor) {
      s.y = floor;
      if (vy < 0) { vy = 0; s.lift = Math.max(0, s.lift); s.ky = Math.max(0, s.ky); }
      if (s.pitch < 0.04) { s.pitch += (0.05 - s.pitch) * damp(12, h); s.aimPitch = Math.max(s.aimPitch, 0.04); }
    }
    for (let it = 0; it < 5; it++) {
      if (deepest(w.colliders, s.x, s.y, s.z) < 1e-4) { ok = true; break; }
      const c = best, vn = vx * c.nx + vy * c.ny + vz * c.nz;
      s.x += c.nx * (c.depth + 1e-3); s.y += c.ny * (c.depth + 1e-3); s.z += c.nz * (c.depth + 1e-3);
      if (vn < 0) {
        const hard = clamp(-vn / 30, 0, 1); s.hit = Math.max(s.hit, hard);
        vx -= c.nx * vn; vy -= c.ny * vn; vz -= c.nz * vn;                 // yüzey boyunca kay
        s.kx += c.nx * (1.5 + 6 * hard); s.ky += c.ny * (1.5 + 4 * hard); s.kz += c.nz * (1.5 + 6 * hard);
        s.speed = Math.max(MIN_SPEED, s.speed * (1 - 0.35 * hard));
        const hn = Math.hypot(c.nx, c.nz);
        if (hn > 0.5) {
          const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), into = Math.min(0, (fx * c.nx + fz * c.nz) / hn), ux = c.nx / hn, uz = c.nz / hn;
          let tx = fx - ux * into, tz = fz - uz * into; if (Math.hypot(tx, tz) < 0.15) { tx = -uz; tz = ux; }
          s.deflectYaw = Math.atan2(tx + ux * 0.45, tz + uz * 0.45); s.deflect = 0.45;
          if (bestTop - s.y < 14) s.lift = Math.max(s.lift, 9); // üstü yakınsa aş
        } else if (c.ny > 0) { s.pitch = Math.max(s.pitch, 0); s.aimPitch = Math.max(s.aimPitch, 0.05); s.lift = Math.max(s.lift, 0); }
        else { s.aimPitch = Math.min(s.aimPitch, -0.08); s.lift = Math.min(s.lift, 0); }
      }
    }
    floor = floorAt(s, w, s.x, s.z);
    if (s.y < floor) { s.y = floor; ok = false; }
    if (!ok && !isFree(w, s.x, s.y, s.z)) {
      // sıkışan adım geri alınır; önceki konum zaten boştu
      if (isFree(w, px, py, pz)) { s.x = px; s.y = py; s.z = pz; }
      blocked = true; break;
    }
  }
  s.stuck = blocked ? s.stuck + dt : Math.max(0, s.stuck - dt * 2);
  if (s.stuck > 0.35) { s.deflectYaw = wrap(s.yaw + Math.PI * (0.7 + ((s.stuck * 3) | 0) * 0.382)); s.deflect = 0.6; s.lift = 9; s.kx = s.ky = s.kz = 0; }

  const over = w.ground(s.x, s.z).water ? s.y - w.waterY - CLEAR_AIR : 9;
  s.skim = clamp(1 - over / 2.6, 0, 1) * clamp(s.speed / 34, 0, 1);
}
