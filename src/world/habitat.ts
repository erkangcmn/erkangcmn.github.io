// Hayvanların yaşadığı yerler: sokak ve salon için yol ızgaraları, sevdikleri köşeler.
import { NavGrid, type Obb } from "./nav";
import type { AgentInit } from "./behaviour";

const CAT_R = 0.16, DOG_R = 0.27;
type Block = { kind: "box"; x0: number; x1: number; z0: number; z1: number } | { kind: "circle"; x: number; z: number; r: number };
interface StreetLike {
  boxes: number[][]; circles: number[][]; LIMIT_X: number; ground: (x: number, z: number) => number;
  /** Yeni sokak: daire yarıçapları 0,18 pay içerir, başka modüllerin engelleri extra'dadır. */
  world?: { extra: Block[] };
}
export type StreetNav = NavGrid & { roadZ: { z0: number; z1: number } | null };
/** Kaldırımlar, yol ve park. Yolun yeri zemin yüksekliğinden okunur (asfalt kaldırımdan alçaktır). */
export function streetNav(street: StreetLike): StreetNav {
  const road = (x: number, z: number) => street.ground(x, z) < -0.02, pad = street.world ? 0.16 : 0, extra = street.world?.extra ?? [];
  const boxes = [...street.boxes, ...extra.flatMap((e) => (e.kind === "box" ? [[e.x0, e.x1, e.z0, e.z1]] : []))], circles = [...street.circles.map((c) => [c[0], c[1], Math.max(0.06, c[2] - pad)]), ...extra.flatMap((e) => (e.kind === "circle" ? [[e.x, e.z, e.r]] : []))];
  let z0 = 0, z1 = 0; for (let z = 11.5; z < 40; z += 0.05) if (road(0, z)) { z0 ||= z; z1 = z; }
  const nav = new NavGrid({ bounds: { x0: -30, x1: 18.6, z0: 11.42, z1: 45.9 }, boxes, circles, road, zebra: { x0: -1.5, x1: 1.5 }, radii: [CAT_R, DOG_R] }) as StreetNav;
  nav.roadZ = z0 ? { z0, z1 } : null; return nav;
}
export interface HallInput { obstacles?: { x: number; z: number; r: number }[]; machines?: { group: { position: { x: number; z: number }; rotation: { y: number } } }[] }
const SPACING = 1.35;
const HALL_OBSTACLES = [[-5.6, 3.1, 0.75], [-5.6, 5.6, 0.75], [-6.28, 10.4, 0.75], ...[8.05, 8.45, 8.85, 9.25, 9.65, 10.05, 10.45].map((z) => [5.8, z, 0.72]), ...[8.2, 9, 9.8, 10.6].map((z) => [6.5, z, 0.75]), [5.05, 7.45, 0.52], [6.63, 6.42, 0.6], [-5.85, 7.9, 0.72], [-5.85, 8.6, 0.72], [-3.05, 10.7, 0.46], [4.55, 10.72, 0.46], [6.35, 0.15, 0.35]];
/** Salon: makineler dönük kutu, masa ve müzik kutusu daire. Liste verilmezse bilinen yerleşim kullanılır. */
export function hallNav(hall?: HallInput): NavGrid {
  const at = hall?.machines?.length ? hall.machines.map((m) => ({ x: m.group.position.x, z: m.group.position.z, ry: m.group.rotation.y }))
    : [...[0, 1, 2, 3].map((k) => ({ x: 6.43, z: 1.25 + k * SPACING, ry: -Math.PI / 2 })), ...[0, 1, 2, 3, 4, 5].map((k) => ({ x: 4.85 - k * SPACING, z: 0, ry: 0 })), { x: -6.1, z: 0, ry: 0.45 }];
  const obbs: Obb[] = at.map((m) => ({ ...m, x0: -0.52, x1: 0.52, z0: -0.8, z1: 0.62 }));
  // yarıçaplar oyuncunun gövde payını içerir; kedi için azaltılır, masanın dairesi ise tabureleri de kapsar
  const circles = (hall?.obstacles?.length ? hall.obstacles.map((o) => [o.x, o.z, o.r]) : HALL_OBSTACLES).map(([x, z, r]) => [x, z, x < -5 && z < 7 ? 0.92 : r - 0.12]);
  return new NavGrid({ bounds: { x0: -6.75, x1: 6.75, z0: -0.7, z1: 10.95 }, boxes: [], circles, obbs, radii: [CAT_R] });
}

const p = (x: number, z: number) => ({ x, z });
export const HOMES: AgentInit[] = [
  { name: "Tekir", kind: "cat", x: -6.6, z: 13, yaw: 0.5, r: CAT_R, pose: "sit", spots: [p(-6.6, 13), p(-2.6, 12.6), p(2.7, 13), p(7.9, 13.2), p(-11.8, 12.6), p(12.2, 12.6), p(0, 13.6), p(4.4, 12.2)], naps: [p(-9.0, 12.5), p(-5.2, 11.9), p(4.6, 11.9), p(-11.6, 11.9)] },
  { name: "Pamuk", kind: "cat", x: 1.7, z: 26.6, yaw: Math.PI, r: CAT_R, pose: "sit", spots: [p(1.4, 27), p(1.2, 30.4), p(7.4, 29.4), p(9.6, 38), p(5, 41.5), p(-5.5, 33), p(0.5, 24.2), p(-9.4, 38.5)], naps: [p(9.4, 32), p(11.8, 36.5), p(-11.8, 31.5), p(2.4, 27)] },
  { name: "Sarman", kind: "cat", x: -2.9, z: 9.2, yaw: 0.7, r: CAT_R, pose: "sleep", indoor: true, spots: [p(-2.9, 9.2), p(-1.4, 6.8), p(1.6, 7.6), p(2.6, 9.6), p(-3.3, 5), p(4.4, 7.2), p(0.4, 3), p(-3.2, 2)], naps: [p(-2.9, 9.4), p(-4.5, 9.6), p(4.4, 9.6), p(-4.2, 4.4)] },
  { name: "Çomar", kind: "dog", x: -2.6, z: 28.6, yaw: 2.6, r: DOG_R, pose: "lie", spots: [p(-2.4, 28.6), p(-5.4, 29.2), p(-7.4, 31.4), p(-7.4, 41), p(4.4, 28.8), p(9, 40), p(3, 38), p(-9.5, 34), p(0, 26.9), p(6, 34)], naps: [p(-4.6, 28.8), p(-7, 33.4), p(7.2, 36.8)] },
];
