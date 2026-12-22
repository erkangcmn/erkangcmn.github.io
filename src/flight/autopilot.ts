// Otomatik iniş: her yerden iskele önündeki yaklaşma noktasına uçar, sonra eğri üzerinde süzülüp konar.
import type { Collider } from "../shared/world";
import { clamp, lerp, smooth, wrap, stepFlight, type FlightInput, type FlightState, type FlightWorld } from "./physics";

export interface LandingSpot { x: number; y: number; z: number; yaw: number }
export interface Landing { phase: "glide" | "final" | "done"; t: number; dur: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number }
/** Kök noktası ile gövde merkezi arasındaki yükseklik. */
export const ROOT_DROP = 1.6;
const AWAY = 98, HIGH = 26, GLIDE_MAX = 45;
const inp: FlightInput = { turn: 0, pitch: 0, aimX: 0, aimY: 0, flap: false, boost: false, hover: false };

export const startLanding = (): Landing => ({ phase: "glide", t: 0, dur: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0 });

/** Burnu hedefe çevirir; yoldaki engelin yanından ya da üstünden geçer. */
export function steerTo(s: FlightState, w: FlightWorld, tx: number, ty: number, tz: number, boost: boolean, out: FlightInput): void {
  let gx = tx, gz = tz, gy = ty; const dx = tx - s.x, dz = tz - s.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, reach = Math.min(d, 150);
  for (let i = 0; i < w.colliders.length; i++) {
    const c: Collider = w.colliders[i], box = c.kind === "box", cx = box ? (c.x0 + c.x1) / 2 : c.x, cz = box ? (c.z0 + c.z1) / 2 : c.z, hx = (box ? (c.x1 - c.x0) / 2 : c.r) + 7, hz = (box ? (c.z1 - c.z0) / 2 : c.r) + 7;
    // doğru parçası ile genişletilmiş dikdörtgenin kesişimi
    let a = 0, b = reach;
    for (let k = 0; k < 2; k++) { const p = k ? s.z - cz : s.x - cx, u = k ? uz : ux, e = k ? hz : hx; if (Math.abs(u) < 1e-6) { if (Math.abs(p) > e) b = -1; } else { const q0 = (-e - p) / u, q1 = (e - p) / u; a = Math.max(a, Math.min(q0, q1)); b = Math.min(b, Math.max(q0, q1)); } }
    if (a >= b) continue;
    const at = lerp(s.y, ty, clamp(a / d, 0, 1)); if (at < (c.y0 ?? -1e4) - 5 || at > (c.y1 ?? 1e4) + 6) continue;
    if (Math.hypot(hx, hz) < 48) { const side = (cx - s.x) * uz - (cz - s.z) * ux > 0 ? -1 : 1, m = Math.hypot(hx, hz) + 6; gx = cx + uz * side * m; gz = cz - ux * side * m; }
    else if ((c.y0 ?? -1e4) > 24 && s.y < (c.y0 as number)) gy = Math.min(gy, (c.y0 as number) - 12);
    else gy = Math.max(gy, Math.min((c.y1 ?? 1e4) + 16, w.bounds.yMax - 20));
  }
  s.aimYaw = s.yaw + clamp(wrap(Math.atan2(gx - s.x, gz - s.z) - s.yaw), -1.1, 1.1);
  s.aimPitch = clamp((gy - s.y) / clamp(d * 0.6, 24, 90), -0.6, 0.75); s.idle = 0;
  out.turn = out.pitch = out.aimX = out.aimY = 0; out.flap = gy - s.y > 14; out.boost = boost;
}

/** Bir kare iniş; bitince phase "done" olur ve durum tam iniş noktasındadır. */
export function stepLanding(l: Landing, s: FlightState, w: FlightWorld, home: LandingSpot, dtIn: number): void {
  const dt = clamp(dtIn, 0, 0.1); if (l.phase === "done" || dt <= 0) return;
  l.t += dt;
  if (l.phase === "glide") {
    const tx = home.x + AWAY, tz = home.z, d = Math.hypot(tx - s.x, tz - s.z); s.auto = true;
    steerTo(s, w, tx, Math.max(HIGH, Math.min(70, d * 0.14)), tz, d > 170, inp);
    // köprünün kuzeyinden dönerken tabliyenin altında kal
    stepFlight(s, inp, w, dt);
    const near = Math.hypot(tx - s.x, tz - s.z) < 48 && s.y < 62;
    if (!near && l.t < GLIDE_MAX) return;
    s.auto = false; l.phase = "final"; l.t = 0; l.x = s.x; l.y = s.y - ROOT_DROP; l.z = s.z; l.yaw = s.yaw;
    l.dur = clamp(Math.hypot(home.x - s.x, home.z - s.z) / 19, 4.2, 14);
    const cp = Math.cos(s.pitch) * s.speed * l.dur * 0.75; l.vx = Math.sin(s.yaw) * cp; l.vz = Math.cos(s.yaw) * cp;
    l.vy = clamp((Math.sin(s.pitch) * s.speed + s.lift) * l.dur, -2.6 * Math.max(0.5, l.y - home.y), 12);
    return;
  }
  const u = Math.min(1, l.t / l.dur), u2 = u * u, u3 = u2 * u, a = 2 * u3 - 3 * u2 + 1, b = u3 - 2 * u2 + u, c = 1 - a, e = u3 - u2, ex = Math.sin(home.yaw) * 14, ez = Math.cos(home.yaw) * 14;
  const nx = a * l.x + b * l.vx + c * home.x + e * ex, nz = a * l.z + b * l.vz + c * home.z + e * ez, g = w.ground(nx, nz);
  const ny = Math.max(a * l.y + b * l.vy + c * home.y, Math.max(w.waterY, g.y) + (1 - u) * 1.2, u < 1 ? -1e4 : home.y);
  const mx = nx - s.x, mz = nz - s.z, v = Math.hypot(mx, mz) / dt, yaw = v > 2 ? Math.atan2(mx, mz) : s.yaw, py = s.yaw;
  s.yaw = wrap(s.yaw + wrap(yaw - s.yaw) * (1 - Math.exp(-5 * dt)) * (1 - smooth((u - 0.7) / 0.2)));
  s.yaw = wrap(s.yaw + wrap(home.yaw - s.yaw) * smooth((u - 0.72) / 0.28));
  s.yawRate += (wrap(s.yaw - py) / dt - s.yawRate) * (1 - Math.exp(-6 * dt));
  const flare = smooth((u - 0.6) / 0.24) * (1 - smooth((u - 0.86) / 0.14));
  s.pitch += (flare * 0.42 - 0.08 * (1 - smooth((u - 0.5) / 0.2)) - s.pitch) * (1 - Math.exp(-6 * dt)); s.roll += (clamp(-s.yawRate * 0.6, -0.7, 0.7) * (1 - u) - s.roll) * (1 - Math.exp(-5 * dt));
  s.flap += (clamp(0.15 + flare * 1.1, 0, 1) * (1 - smooth((u - 0.93) / 0.07)) - s.flap) * (1 - Math.exp(-7 * dt));
  s.x = nx; s.y = ny + ROOT_DROP; s.z = nz; s.speed = v; s.lift = 0; s.kx = s.ky = s.kz = 0; s.skim = 0; s.hit = 0;
  if (u >= 1) { l.phase = "done"; s.x = home.x; s.y = home.y + ROOT_DROP; s.z = home.z; s.yaw = home.yaw; s.pitch = s.roll = s.speed = s.flap = s.yawRate = 0; }
}
