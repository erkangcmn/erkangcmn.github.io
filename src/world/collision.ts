// Yürüyen daire (oyuncu, hayvan, top) ile sabit kutu, sabit daire ve hareketli araba arasındaki çarpışma.
// three'ye bağlı değildir; Node'da doğrudan sınanır.
import type { Collider } from "../shared/world";

/** [x0, x1, z0, z1, yükseklik?] */
export type BoxTuple = [number, number, number, number, number?];
/** [x, z, r]: r, oyuncunun yarıçapının 0,18'ini içeren eski sokak ölçüsüdür; gerçek yarıçap r - 0,18. */
export type CircleTuple = [number, number, number];
export const CIRCLE_PAD = 0.18;
/** Yönlü araba kutusu: yaw = 0 iken burun +x'e bakar. */
export interface CarBox { x: number; z: number; yaw: number; hl: number; hw: number; v: number; active: boolean }
export interface Bounds { x0: number; x1: number; z0: number; z1: number }
export interface Point { x: number; z: number }

export interface CollisionWorld {
  boxes: BoxTuple[];
  circles: CircleTuple[];
  cars: CarBox[];
  /** Başka modüllerin (sahil, ejderha) eklediği engeller. */
  extra: Collider[];
  bounds: Bounds;
}
export interface ResolveOptions {
  world: CollisionWorld;
  dt?: number;
  /** Bilinen son boş nokta: sıkışırsa buraya dönülür. */
  prev?: Point;
  ignoreCars?: boolean;
}

const EPS = 1e-4, hit = { x: 0, z: 0 };

/** Daire kutuya giriyorsa hit'e en kısa itmeyi yazar. */
function pushBox(px: number, pz: number, r: number, x0: number, x1: number, z0: number, z1: number): boolean {
  const cx = px < x0 ? x0 : px > x1 ? x1 : px, cz = pz < z0 ? z0 : pz > z1 ? z1 : pz, dx = px - cx, dz = pz - cz, d2 = dx * dx + dz * dz;
  if (d2 >= (r - EPS) * (r - EPS)) return false;
  if (d2 > 1e-10) { const d = Math.sqrt(d2), k = (r - d) / d; hit.x = dx * k; hit.z = dz * k; return true; }
  const a = px - x0 + r, b = x1 - px + r, c = pz - z0 + r, e = z1 - pz + r, m = Math.min(a, b, c, e);
  hit.x = hit.z = 0;
  if (m === a) hit.x = -a; else if (m === b) hit.x = b; else if (m === c) hit.z = -c; else hit.z = e;
  return true;
}
function pushCircle(px: number, pz: number, r: number, x: number, z: number, R: number): boolean {
  const dx = px - x, dz = pz - z, m = R + r, d2 = dx * dx + dz * dz;
  if (d2 >= (m - EPS) * (m - EPS)) return false;
  const d = Math.sqrt(d2);
  if (d < 1e-5) { hit.x = m; hit.z = 0; } else { const k = (m - d) / d; hit.x = dx * k; hit.z = dz * k; }
  return true;
}
/** Araba kutusu: slide > 0 ise hareketli arabanın önündeki nokta yana da kaydırılır. */
function pushCar(px: number, pz: number, r: number, c: CarBox, slide: number): boolean {
  const co = Math.cos(c.yaw), si = Math.sin(c.yaw), dx = px - c.x, dz = pz - c.z, lx = dx * co - dz * si, lz = dx * si + dz * co;
  if (!pushBox(lx, lz, r, -c.hl, c.hl, -c.hw, c.hw)) return false;
  let hx = hit.x, hz = hit.z;
  if (slide > 0 && c.v > 0.2 && lx > c.hl - 0.4) hz += (lz >= 0 ? 1 : -1) * slide;
  hit.x = hx * co + hz * si; hit.z = -hx * si + hz * co;
  return true;
}
const isBoxCollider = (c: Collider): c is Extract<Collider, { kind: "box" }> => c.kind === "box";
/** Yerden yüksekte kalan engel (ör. köprü tablası) yürüyeni durdurmaz. */
const onGround = (c: Collider) => (c.y0 ?? 0) < 1.6 && (c.y1 ?? 9) > 0.4;

/** (x, z) noktasındaki r yarıçaplı daire hiçbir engele değmiyor mu? */
export function isFree(x: number, z: number, r: number, world: CollisionWorld, ignoreCars = false): boolean {
  const b = world.bounds, m = r - 2 * EPS;
  if (!(x >= b.x0 + m && x <= b.x1 - m && z >= b.z0 + m && z <= b.z1 - m)) return false;
  for (const q of world.boxes) if (pushBox(x, z, m, q[0], q[1], q[2], q[3])) return false;
  for (const q of world.circles) if (pushCircle(x, z, m, q[0], q[1], Math.max(0.02, q[2] - CIRCLE_PAD))) return false;
  for (const q of world.extra) if (onGround(q) && (isBoxCollider(q) ? pushBox(x, z, m, q.x0, q.x1, q.z0, q.z1) : pushCircle(x, z, m, q.x, q.z, q.r))) return false;
  if (!ignoreCars) for (const c of world.cars) if (c.active && pushCar(x, z, m, c, 0)) return false;
  return true;
}

/**
 * p'yi engellerin dışına taşır (yerinde değiştirir). Köşede ve dar aralıkta itmeler sırayla yinelenir;
 * çözülmezse prev'e, o da doluysa en yakın boş noktaya gider. Dönüş: p kıpırdadı mı?
 */
export function resolveCircle(p: Point, r: number, opts: ResolveOptions): boolean {
  const w = opts.world, b = w.bounds, slide = Math.min(0.12, (opts.dt ?? 0) * 2.6);
  if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) { p.x = opts.prev?.x ?? 0; p.z = opts.prev?.z ?? 13; }
  const sx = p.x, sz = p.z;
  for (let it = 0; it < 14; it++) {
    let moved = false;
    const cx = Math.min(b.x1 - r, Math.max(b.x0 + r, p.x)), cz = Math.min(b.z1 - r, Math.max(b.z0 + r, p.z));
    if (cx !== p.x || cz !== p.z) { p.x = cx; p.z = cz; moved = true; }
    if (!opts.ignoreCars) for (const c of w.cars) if (c.active && pushCar(p.x, p.z, r, c, it === 0 ? slide : 0)) { p.x += hit.x; p.z += hit.z; moved = true; }
    for (const q of w.boxes) if (pushBox(p.x, p.z, r, q[0], q[1], q[2], q[3])) { p.x += hit.x; p.z += hit.z; moved = true; }
    for (const q of w.circles) if (pushCircle(p.x, p.z, r, q[0], q[1], Math.max(0.02, q[2] - CIRCLE_PAD))) { p.x += hit.x; p.z += hit.z; moved = true; }
    for (const q of w.extra) if (onGround(q) && (isBoxCollider(q) ? pushBox(p.x, p.z, r, q.x0, q.x1, q.z0, q.z1) : pushCircle(p.x, p.z, r, q.x, q.z, q.r))) { p.x += hit.x; p.z += hit.z; moved = true; }
    if (!moved) return it > 0;
  }
  if (isFree(p.x, p.z, r, w, opts.ignoreCars)) return true;
  if (opts.prev && isFree(opts.prev.x, opts.prev.z, r, w, opts.ignoreCars)) { p.x = opts.prev.x; p.z = opts.prev.z; return true; }
  for (let d = 0.08; d < 14; d *= 1.18) for (let k = 0; k < 24; k++) {
    const a = k / 24 * Math.PI * 2, x = sx + Math.cos(a) * d, z = sz + Math.sin(a) * d;
    if (isFree(x, z, r, w, opts.ignoreCars)) { p.x = x; p.z = z; return true; }
  }
  return true;
}
/** İki yönlü kutu çakışıyor mu (ayıran eksen sınaması)? pad: istenen en az boşluk. */
export function carsOverlap(a: CarBox, b: CarBox, pad = 0): boolean {
  const dx = b.x - a.x, dz = b.z - a.z;
  for (let k = 0; k < 4; k++) {
    const y = (k < 2 ? a.yaw : b.yaw) + (k & 1 ? Math.PI / 2 : 0), ux = Math.cos(y), uz = -Math.sin(y);
    const ra = a.hl * Math.abs(Math.cos(a.yaw - y)) + a.hw * Math.abs(Math.sin(a.yaw - y)), rb = b.hl * Math.abs(Math.cos(b.yaw - y)) + b.hw * Math.abs(Math.sin(b.yaw - y));
    if (Math.abs(dx * ux + dz * uz) >= ra + rb + pad) return false;
  }
  return true;
}
