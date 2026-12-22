// Ejderhanın canlandırması: durum başına hedef değerler kritik sönümlü yaylarla karışır (sıçrama olmaz);
// bacaklar iki kemikli IK ile yere basar, boyun ve kuyruk parça parça mutlak açıyla çözülür.
import * as THREE from "three";
import type { Dragon, FlightPose, FrameCtx } from "../shared/world";
import { BONES, FRONT, HEAD, HIND, ID, MIRROR, NECK, NECK_N, TAIL_LEN, TAIL_N } from "./anatomy";
import { LID_AXIS } from "./body";
import { FOLD, align } from "./fold";
import { type V3, clamp, lerp, sstep } from "./field";

export type State = Dragon["state"];
const NAMES = ["y", "z", "pitch", "roll", "e0", "e1", "e2", "e3", "e4", "e5", "h0", "h1", "h2", "h3", "h4", "h5", "he", "hh", "hr", "jaw", "lid", "fold", "raise", "sweep", "neckG", "tailG", "curl", "sway", "track", "near", "flap", "air", "ground", "rate", "vol",
  "Fx", "Fy", "Fz", "Fp", "Gx", "Gy", "Gz", "Gp", "Hx", "Hy", "Hz", "Hp", "Ix", "Iy", "Iz", "Ip", "toe"] as const;
type Name = (typeof NAMES)[number];
const K = Object.fromEntries(NAMES.map((n, i) => [n, i])) as Record<Name, number>, NP = NAMES.length, D = Math.PI / 180;
type Pose = Partial<Record<Name, number>> & { E?: number[]; Hd?: number[] };
const make = (p: Pose, base?: Float64Array): Float64Array => {
  const o = base ? base.slice() : new Float64Array(NP); if (p.E) p.E.forEach((v, i) => (o[K.e0 + i] = v * D)); if (p.Hd) p.Hd.forEach((v, i) => (o[K.h0 + i] = v * D));
  for (const n of NAMES) { const v = p[n]; if (v !== undefined) o[K[n]] = v; } return o;
};
const [fw, hw] = [FRONT.w, HIND.w];
const STAND = make({ E: [30, 42, 48, 38, 18, 0], fold: 1, tailG: 1, curl: 0.05, sway: 0.1, ground: 1, rate: 1.5, vol: 1, Fx: fw[0], Fy: fw[1], Fz: fw[2], Gx: fw[0], Gy: fw[1], Gz: fw[2], Hx: hw[0], Hy: hw[1], Hz: hw[2], Ix: hw[0], Iy: hw[1], Iz: hw[2] });
const LIE = make({ y: -1.05, pitch: -0.22, E: [44, 62, 72, 60, 32, 6], he: -0.05, curl: 0.13, sway: 0.13, rate: 1.1, Fx: 0.92, Fy: 0.17, Fz: 1.95, Fp: -0.62, Gx: 0.8, Gy: 0.17, Gz: 1.75, Gp: -0.62, Hx: 1.05, Hy: 0.17, Hz: -1.72, Hp: -0.86, Ix: 1.05, Iy: 0.17, Iz: -1.6, Ip: -0.86 }, STAND);
const FLY = make({ E: [14, 18, 15, 8, 0, -4], he: -0.03, fold: 0, tailG: 0, curl: 0, sway: 0.05, flap: 1, air: 1, ground: 0, rate: 2.2, Fx: 0.6, Fy: 1.42, Fz: 1.2, Fp: 1.35, Gx: 0.6, Gy: 1.42, Gz: 1.2, Gp: 1.35, Hx: 0.44, Hy: 1.5, Hz: -3.62, Hp: 2.05, Ix: 0.44, Iy: 1.5, Iz: -3.62, Ip: 2.05, toe: 0.55 }, STAND);
const POSES: Record<State, Float64Array> = {
  idle: LIE,
  curious: make({ track: 1, near: 0, sway: 0.18, curl: 0.1, rate: 1.4 }, LIE),
  petted: make({ track: 1, near: 1, lid: 0.74, hr: 0.2, sway: 0.09, rate: 0.9, vol: 1.3, jaw: 0.03 }, LIE),
  sleep: make({ y: -1.09, neckG: 1, Hd: [-20, 6, 42, 84, 122, 150], he: 0.02, hh: 0.35, hr: 0.05, lid: 1, sway: 0.012, curl: 0.24, rate: 0.62, vol: 1.7, Fz: 2.05, Fx: 1.0 }, LIE),
  mounted: STAND,
  flying: FLY,
  landing: make({ E: [34, 40, 30, 8, -14, -24], he: -0.35, pitch: -0.34, raise: 0.3, sweep: 0.12, flap: 0.75, Fx: 0.8, Fy: 0.95, Fz: 1.55, Fp: -0.1, Gx: 0.8, Gy: 0.95, Gz: 1.55, Gp: -0.1, Hx: 0.8, Hy: 0.75, Hz: -1.15, Hp: 0.1, Ix: 0.8, Iy: 0.75, Iz: -1.15, Ip: 0.1, toe: -0.35 }, FLY),
};
const FREQ = new Float64Array(NP).fill(3.4); for (const n of ["fold", "raise", "sweep"] as const) FREQ[K[n]] = 3; FREQ[K.lid] = 6; FREQ[K.jaw] = 7; FREQ[K.track] = 2.6; FREQ[K.flap] = 2.5;

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const v = (p: V3) => new THREE.Vector3(...p), sub = (a: V3, b: V3) => v(a).sub(v(b));

interface Leg { u: number; l: number; p: number; t: number; dU: THREE.Vector3; dL: THREE.Vector3; n: THREE.Vector3; a: number; b: number; pole: THREE.Vector3; poleLie: THREE.Vector3; side: number; k: number }
const leg = (f: { s: V3; e: V3; w: V3 }, pre: string, side: number, k: number, pole: V3, poleLie: V3): Leg => {
  const m = (q: V3): V3 => [q[0] * side, q[1], q[2]], S = side > 0 ? "L" : "R", dU = sub(m(f.e), m(f.s)), dL = sub(m(f.w), m(f.e));
  return { u: ID[pre + "u" + S], l: ID[pre + "l" + S], p: ID[pre + "p" + S], t: ID[pre + "t" + S], a: dU.length(), b: dL.length(), n: new THREE.Vector3().crossVectors(dU, dL).normalize(), dU, dL, pole: v(m(pole)), poleLie: v(m(poleLie)), side, k };
};

export class Rig {
  readonly bones: THREE.Bone[];
  /** Kök uzayında kemik dönüş ve konumları (son kare). */
  readonly mq = BONES.map(() => new THREE.Quaternion());
  readonly mp = BONES.map((b) => v(b.p));
  readonly cur = POSES.sleep.slice();
  private vel = new Float64Array(NP);
  private off = BONES.map((b) => (b.parent < 0 ? v(b.p) : sub(b.p, BONES[b.parent].p)));
  private legs = [leg(FRONT, "f", 1, K.Fx, [0.25, -0.1, -1], [0.75, -0.25, -1]), leg(FRONT, "f", -1, K.Gx, [0.25, -0.1, -1], [0.75, -0.25, -1]), leg(HIND, "h", 1, K.Hx, [0.25, 0, 1], [0.7, 0.45, 1]), leg(HIND, "h", -1, K.Ix, [0.25, 0, 1], [0.7, 0.45, 1])];
  private neckE = NECK.map((p, i) => { const q = i + 1 < NECK_N ? NECK[i + 1] : HEAD; return Math.atan2(q[1] - p[1], q[2] - p[2]); });
  private neckL = NECK.map((p, i) => { const q = i + 1 < NECK_N ? NECK[i + 1] : HEAD; return Math.hypot(q[1] - p[1], q[2] - p[2]); });
  private look = new THREE.Vector3(0, 1.6, 8); private lookV = new THREE.Vector3();
  private phase = 0; private breathP = 0; private blinkT = 2; private twitchT = 3; private twitch = 0; private yawLag = 0; private pitchLag = 0; private boost = 0; private dip = 0; private dipNow = 0; private tailP = 0;
  /** Dışarıdan okunanlar. */
  breath = 0; exhale = false; up = 0; stroke = 0; fire = 0; blink = 0; stateT = 0;
  pose: FlightPose = { speed: 0, pitch: 0, roll: 0, yawRate: 0, flap: 1, boost: false };
  private q1 = new THREE.Quaternion(); private q2 = new THREE.Quaternion(); private q3 = new THREE.Quaternion(); private a = new THREE.Vector3(); private b = new THREE.Vector3(); private c = new THREE.Vector3(); private d = new THREE.Vector3(); private n = new THREE.Vector3();

  constructor() {
    this.bones = BONES.map((b, i) => { const o = new THREE.Bone(); o.name = b.name; o.position.copy(this.off[i]); return o; });
    BONES.forEach((b, i) => { if (b.parent >= 0) this.bones[b.parent].add(this.bones[i]); });
  }
  get foldNow() { return clamp(this.cur[K.fold], 0, 1); }
  get groundNow() { return clamp(this.cur[K.ground], 0, 1); }
  get lieNow() { return clamp(-this.cur[K.y], 0, 1); }
  private abs(i: number, q: THREE.Quaternion) { const p = BONES[i].parent; this.mq[i].copy(q); if (p < 0) { this.bones[i].quaternion.copy(q); return; } this.mp[i].copy(this.off[i]).applyQuaternion(this.mq[p]).add(this.mp[p]); this.bones[i].quaternion.copy(this.mq[p]).invert().multiply(q); }
  private loc(i: number, q: THREE.Quaternion) { const p = BONES[i].parent; this.bones[i].quaternion.copy(q); this.mq[i].multiplyQuaternions(this.mq[p], q); this.mp[i].copy(this.off[i]).applyQuaternion(this.mq[p]).add(this.mp[p]); }
  mount() { this.dip = 0; }

  update(ctx: FrameCtx, state: State, playerLocal: THREE.Vector3) {
    const { dt, t } = ctx, P = this.cur, T = POSES[state], calm = ctx.reduceMotion ? 0.35 : 1; this.stateT += dt;
    for (let i = 0; i < NP; i++) { const w = FREQ[i], x = P[i] - T[i], q = (this.vel[i] + w * x) * dt, e = Math.exp(-w * dt); this.vel[i] = (this.vel[i] - w * q) * e; P[i] = T[i] + (x + q) * e; }
    const air = P[K.air], F = this.pose; this.tailP += dt * lerp(0.75, 1.15, air); const ease = 1 - Math.exp(-dt * 3); this.yawLag += (F.yawRate * air - this.yawLag) * ease; this.pitchLag += (F.pitch * air - this.pitchLag) * ease; this.boost += ((F.boost ? 1 : 0) - this.boost) * ease;
    // bakış hedefi: ivmeli yumuşatma
    { const w = 4.5, L = this.look, q = this.lookV, e = Math.exp(-w * dt); for (const k of AXES) { const x = L[k] - playerLocal[k], m = (q[k] + w * x) * dt; q[k] = (q[k] - w * m) * e; L[k] = playerLocal[k] + (x + m) * e; } }
    // soluk
    this.breathP += dt * P[K.rate]; const bp = this.breathP % (Math.PI * 2), br = 0.5 - 0.5 * Math.cos(bp + 0.45 * Math.sin(bp)); this.breath = br; this.exhale = bp > Math.PI * 0.95 && bp < Math.PI * 1.5;
    const purr = P[K.near] * P[K.track] * Math.sin(t * 46) * 0.0035 * calm;
    // kanat çırpma
    const flapT = P[K.flap] * clamp(state === "flying" ? F.flap : 1, 0, 1) * air; this.up += (flapT - this.up) * (1 - Math.exp(-dt * 2.6)); const amp = this.up; this.phase += dt * (4.1 + this.boost * 1.6 + (state === "landing" ? 0.9 : 0)) * (0.55 + 0.45 * amp);
    const ph = this.phase + 0.3 * Math.sin(this.phase), cs = Math.cos(ph), sn = Math.sin(ph); this.stroke = sn;
    // omuz indirme: binerken sol omuz alçalır
    this.dip = state === "mounted" ? clamp(this.dip + dt / 2.4, 0, 1) : 0; this.dipNow += (Math.sin(Math.PI * Math.pow(this.dip, 0.8)) - this.dipNow) * (1 - Math.exp(-dt * 7)); const dip = this.dipNow;
    // gövde
    const bob = -cs * 0.0 + sn * 0.13 * amp - 0.02 * (1 - amp) * air * Math.sin(t * 1.3), hips = this.bones[0], q1 = this.q1, q2 = this.q2, q3 = this.q3;
    const pitch = P[K.pitch] + amp * cs * 0.045 + dip * 0.1, roll = P[K.roll] - dip * 0.11;
    q1.setFromAxisAngle(X, pitch); q2.setFromAxisAngle(Z, roll); q1.multiply(q2); this.mp[0].copy(this.off[0]); this.a.set(0, 2, 0.15).sub(this.off[0]); this.b.copy(this.a).applyQuaternion(q1); this.mp[0].add(this.a).sub(this.b); // göğüs etrafında dön
    this.mp[0].y += P[K.y] + bob + br * 0.012 * P[K.vol] + purr - dip * 0.24; this.mp[0].x += dip * 0.1; this.mp[0].z += P[K.z]; hips.position.copy(this.mp[0]); this.abs(0, q1);
    const flex = amp * sn * 0.035 + (1 - air) * 0.012 * Math.sin(t * 0.5); q1.setFromAxisAngle(X, flex - this.pitchLag * 0.06 - P[K.pitch] * P[K.ground] * 0.5); q2.setFromAxisAngle(Y, this.yawLag * 0.05); q1.multiply(q2); this.loc(ID.spine, q1); this.loc(ID.chest, q1);
    this.loc(ID.breath, q1.identity()); const bs = this.bones[ID.breath].scale, bv = br * 0.05 * P[K.vol] + purr * 2; bs.set(1 + bv * 1.15, 1 + bv * 0.7, 1 + bv * 0.35);
    this.neck(t, P, air, amp, cs, calm, dt); this.tail(t, P, air, amp, ph, calm); for (const L of this.legs) this.leg(L, P); this.wings(P, amp, cs, sn, t, air);
  }

  private neck(t: number, P: Float64Array, air: number, amp: number, cs: number, calm: number, dt: number) {
    const chest = this.mq[ID.chest], q1 = this.q1, q2 = this.q2, base = this.mp[ID.n0].copy(this.off[ID.n0]).applyQuaternion(chest).add(this.mp[ID.chest]), L = this.look;
    // oyuncuya uzanma: yakınsa boyun S çizip geri çekilir, uzaksa uzanır
    const dx = L.x - base.x, dz = L.z - base.z, dist = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz), front = sstep(2.75, 2.05, Math.abs(yaw)) * sstep(30, 18, dist), track = P[K.track] * front, near = P[K.near];
    const hy = clamp(yaw, -1.75, 1.75), reach = clamp((dist - lerp(2.6, 2.05, near) - 1.7) / 1.75, 0, 1), fire = this.fire;
    let sway = Math.sin(t * 0.43) * 0.1 + Math.sin(t * 0.19 + 1) * 0.12; sway *= (1 - P[K.neckG]) * (1 - air) * (1 - track * 0.75) * calm;
    let E = 0, H = 0;
    for (let i = 0; i < NECK_N; i++) {
      const f = (i + 1) / NECK_N, id = ID.n0 + i, j = this.mp[id].copy(this.off[id]).applyQuaternion(this.mq[BONES[id].parent]).add(this.mp[BONES[id].parent]);
      const eTrack = lerp(TR_NEAR[i], lerp(TR_FAR[i], TR_LOW[i], near), reach) - near * 0.1; E = lerp(P[K.e0 + i], eTrack, track);
      if (P[K.neckG] > 0.001) { const yT = NECK_REST[i]; E = lerp(E, Math.asin(clamp((yT - j.y) / this.neckL[i], -0.78, 0.6)), P[K.neckG]); }
      E += air * (this.pitchLag * -0.12 * f - amp * cs * 0.05 * f) + Math.sin(t * 0.7 - i * 0.5) * 0.02 * (1 - P[K.neckG]) * calm - fire * 0.1 * Math.sin(Math.PI * f) + this.breath * 0.014 * (1 - P[K.neckG]);
      H = lerp(P[K.h0 + i], hy * Math.pow(f, 0.85) + Math.sin(Math.PI * f * 1.0) * (1 - reach) * 0.12, track) + sway * f + air * this.yawLag * 0.3 * f;
      q1.setFromAxisAngle(Y, H); q2.setFromAxisAngle(X, this.neckE[i] - E); q1.multiply(q2); if (air > 0.001) { q2.copy(this.mq[0]).slerp(ID_Q, 1 - air * (0.75 - 0.6 * f)); q1.premultiply(q2); } this.abs(id, q1);
    }
    // baş
    const id = ID.head, p = this.mp[id].copy(this.off[id]).applyQuaternion(this.mq[ID.n5]).add(this.mp[ID.n5]); let he = P[K.he], hh = P[K.hh] + H, hr = P[K.hr] * Math.sin(t * 0.5 + 0.8);
    if (track > 0.001) { const lx = L.x - p.x, ly = L.y - 0.12 - p.y, lz = L.z - p.z, dy = wrap(Math.atan2(lx, lz) - H), y = H + clamp(dy, -0.95, 0.95) * sstep(3.1, 2.1, Math.abs(dy)), e = clamp(Math.atan2(ly, Math.hypot(lx, lz)), -0.95, 0.75); he = lerp(he, e, track); hh = lerp(hh, y, track); hr += Math.sin(t * 0.31) * 0.14 * track * (1 - near) * calm; }
    he += air * (Math.sin(t * 1.1) * 0.02 - this.pitchLag * 0.25) - fire * 0.12; hh += air * this.yawLag * 0.12;
    q1.setFromAxisAngle(Y, hh); q2.setFromAxisAngle(X, -he); q1.multiply(q2); q2.setFromAxisAngle(Z, hr - air * this.yawLag * 0.12); q1.multiply(q2); this.abs(id, q1);
    q1.setFromAxisAngle(X, P[K.jaw] + fire * 0.52 + this.breath * 0.012 + 0.012); this.loc(ID.jaw, q1);
    // göz kapağı, bakış ve yele
    this.blinkT -= dt; if (this.blinkT < 0) this.blinkT = 2.2 + ((t * 7.13) % 1) * 4.5; this.blink = Math.max(sstep(0.16, 0.06, Math.abs(this.blinkT - 0.16)), 0);
    const lid = clamp(Math.max(P[K.lid] + near * this.breath * 0.08, this.blink) + fire * 0.25, 0, 1); this.twitchT -= dt; if (this.twitchT < 0) { this.twitchT = 1.6 + ((t * 3.77) % 1) * 5; } this.twitch = sstep(0.35, 0, Math.abs(this.twitchT - 0.35)) * Math.sin(this.twitchT * 26) * calm;
    const flare = -0.12 * track * (1 - near) + near * 0.2 + P[K.neckG] * 0.24 - fire * 0.3 + air * 0.32 + Math.sin(t * 0.9) * 0.03;
    for (const g of SIDES) {
      const ax = this.a.copy(LID_AXIS); if (g < 0) { ax.y = -ax.y; ax.z = -ax.z; }
      this.loc(g > 0 ? ID.luL : ID.luR, q1.setFromAxisAngle(ax, lerp(-0.62, 0.12, lid))); this.loc(g > 0 ? ID.llL : ID.llR, q1.setFromAxisAngle(ax, lerp(0.78, 0.14, lid)));
      this.loc(g > 0 ? ID.eyeL : ID.eyeR, q1.setFromAxisAngle(Y, Math.sin(Math.floor(t * 0.7) * 12.9) * 0.05 * (1 - P[K.lid])));
      this.loc(g > 0 ? ID.frL : ID.frR, q1.setFromAxisAngle(Y, g * (flare + this.twitch * (g > 0 ? 0.16 : 0.07))));
    }
  }

  private tail(t: number, P: Float64Array, air: number, amp: number, ph: number, calm: number) {
    const q1 = this.q1, q2 = this.q2, g = P[K.tailG], sway = P[K.sway] * calm;
    for (let i = 0; i < TAIL_N; i++) {
      const id = ID.t0 + i, par = BONES[id].parent, j = this.mp[id].copy(this.off[id]).applyQuaternion(this.mq[par]).add(this.mp[par]), f = (i + 1) / TAIL_N, r = 0.42 * Math.pow(1 - f, 1.1) + 0.085;
      const Eg = Math.asin(clamp((r - j.y) / TAIL_LEN, -Math.sin(0.2 + i * 0.17), 0.5)) , Ea = 0.02 + amp * Math.sin(ph - 0.9 - i * 0.42) * 0.17 * f + Math.sin(t * 0.8 - i * 0.4) * 0.05 * f + this.pitchLag * 0.3 * f + P[K.pitch] * 0.4;
      const Ht = P[K.curl] * i * lerp(1.25, 0.75, f) + Math.sin(this.tailP - i * 0.42) * sway * (0.3 + i * 0.32) - air * this.yawLag * 1.05 * f * (1 + f);
      q1.setFromAxisAngle(Y, Ht); q2.setFromAxisAngle(X, lerp(Ea, Eg, g)); q1.multiply(q2); this.abs(id, q1);
    }
  }

  private leg(L: Leg, P: Float64Array) {
    const { a, b, c, d, n, q1, q2 } = this, k = L.k, par = this.mq[BONES[L.u].parent], S = this.mp[L.u].copy(this.off[L.u]).applyQuaternion(par).add(this.mp[BONES[L.u].parent]), air = P[K.air], lie = clamp(-P[K.y], 0, 1);
    // ayak konumu değişirken yerden kalksın
    const lift = Math.min(0.3, Math.hypot(this.vel[k], this.vel[k + 2]) * 0.16) * P[K.ground]; a.set(P[k] * L.side, P[k + 1] + lift + air * this.stroke * 0.05 * this.up, P[k + 2]);
    if (air > 0.001) { b.copy(a).sub(CHEST).applyQuaternion(this.mq[0]).add(CHEST); a.lerp(b, air); }
    d.copy(a).sub(S); const max = (L.a + L.b) * 0.992, D0 = clamp(d.length(), 0.35, max); d.normalize(); c.copy(L.pole).lerp(L.poleLie, lie); c.x *= 1 - air * 0.8; n.crossVectors(d, c).normalize(); c.crossVectors(n, d); // c: kutup yönü, d'ye dik
    const x = (L.a * L.a - L.b * L.b + D0 * D0) / (2 * D0), h = Math.sqrt(Math.max(0, L.a * L.a - x * x)); a.copy(d).multiplyScalar(x).addScaledVector(c, h); b.copy(d).multiplyScalar(D0).sub(a); // a: üst kemik, b: alt kemik
    n.crossVectors(a, b).normalize(); this.abs(L.u, align(q1, L.dU, L.n, a, n)); this.abs(L.l, align(q1, L.dL, L.n, b, n));
    q1.setFromAxisAngle(X, P[k + 3] + lift * 1.4); q2.setFromAxisAngle(Y, L.side * 0.12 * lie); q1.premultiply(q2); if (air > 0.001) { q2.copy(this.mq[0]).slerp(ID_Q, 1 - air); q1.premultiply(q2); } this.abs(L.p, q1);
    // parmaklar: yerdeyken düz basar, havada kıvrılır
    q2.setFromAxisAngle(X, P[K.toe] + lift * 1.2 - P[k + 3] * P[K.ground] * 1.0); this.loc(L.t, q2);
  }

  private wings(P: Float64Array, amp: number, cs: number, sn: number, t: number, air: number) {
    const { q1, q2, q3 } = this, fold = clamp(P[K.fold], 0, 1), upFold = amp * Math.max(0, -sn) * 0.34, spread = 1 - fold, lag = Math.cos(this.phase - 0.75), lag2 = Math.cos(this.phase - 1.35), glide = (1 - amp) * air;
    for (const w of FOLD) for (const g of SIDES) {
      const rl = clamp(-this.yawLag * g * 0.12, -0.12, 0.12) * spread, f = clamp(fold + upFold * UPFOLD[w.kind] + (w.kind ? glide * 0.03 + this.boost * glide * 0.12 : 0), 0, 1); q1.identity().slerp(w.fold, f);
      if (w.kind === 0) { q2.setFromAxisAngle(Z, (amp * (0.1 + cs * 0.62) + glide * (0.1 + Math.sin(t * 1.1) * 0.025) + P[K.raise]) * spread + rl); q3.setFromAxisAngle(Y, (amp * sn * -0.12 + P[K.sweep]) * spread); q1.premultiply(q3).premultiply(q2); const br = this.breath * 0.014 * fold; q2.setFromAxisAngle(Z, -br); q1.premultiply(q2); }
      else { const k = w.kind === 1 ? amp * lag * 0.2 - glide * 0.05 : w.kind === 2 ? amp * lag2 * 0.17 - glide * 0.03 : amp * lag2 * 0.2 + glide * 0.07; q2.setFromAxisAngle(Z, (k - (w.kind === 1 ? P[K.raise] * 0.3 : 0)) * spread); q1.multiply(q2); if (w.kind === 2) { q3.setFromAxisAngle(Y, (w.finger - 1.5) * -0.05 * amp * sn); q1.multiply(q3); } }
      if (g < 0) { q1.y = -q1.y; q1.z = -q1.z; this.loc(MIRROR[w.bone], q1); } else this.loc(w.bone, q1);
    }
  }
}
const CHEST = new THREE.Vector3(0, 2, 0.15), ID_Q = new THREE.Quaternion();
const TR_NEAR = [70, 98, 88, 42, -12, -40].map((x) => x * D), TR_FAR = [34, 48, 44, 26, 2, -20].map((x) => x * D), TR_LOW = [18, 28, 24, 6, -14, -26].map((x) => x * D);
/** Uykuda boyun eklemlerinin yerden yüksekliği (n1..baş). */
const NECK_REST = [0.72, 0.46, 0.36, 0.33, 0.34, 0.4];
const AXES = ["x", "y", "z"] as const, SIDES = [1, -1], UPFOLD = [0.12, 0.42, 0.34, 0.3];
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
