// Görevlerin saf durumu: halka geçişi, kule turu, köprü altı ve fenerler. DOM ve three yok.
import type { Collider, GroundFn } from "../shared/world";
import { clamp, wrap } from "./physics";

export type QuestId = "tour" | "tower" | "bridge" | "lanterns";
export type Medal = "gold" | "silver" | "bronze";
/** limits: altın ve gümüş sınırı; ikisi de "küçük olan iyi". Köprüde süre yerine sudan yükseklik (m) ölçülür. */
export interface QuestDef { id: QuestId; title: string; text: string; goal: number; unit: "s" | "m"; limits: [number, number] }
export const QUESTS: QuestDef[] = [
  { id: "tour", title: "Boğaz Turu", text: "14 halkadan sırayla geç. Süre ilk halkada başlar.", goal: 14, unit: "s", limits: [48, 65] },
  { id: "tower", title: "Kız Kulesi", text: "Kulenin çevresinde 40 metrenin altında tam tur at.", goal: 1, unit: "s", limits: [11, 17] },
  { id: "bridge", title: "Köprü Altı", text: "İki kulenin arasından, tabliyenin altından geç. Alçaldıkça madalya büyür.", goal: 1, unit: "m", limits: [9, 20] },
  { id: "lanterns", title: "Fener Yak", text: "Suda yüzen 6 feneri ejderhanın ateşiyle yak.", goal: 6, unit: "s", limits: [22, 35] },
];
export interface Ring { x: number; y: number; z: number; nx: number; ny: number; nz: number; r: number }
export interface Spot { x: number; y: number; z: number }
export const RING_R = 9, LANTERN_N = 6, FIRE_RANGE = 40;
/** İskele → Kız Kulesi → karşı kıyı → köprünün altı → ev. */
const COURSE: [number, number, number][] = [
  [130, 17, 14], [146, 21, -62], [152, 27, -158], [222, 33, -190], [312, 27, -118], [420, 18, -34], [520, 28, 50],
  [548, 36, 152], [510, 25, 250], [440, 18, 330], [362, 40, 402], [286, 18, 330], [206, 21, 226], [136, 15, 112]];
const LANTERNS: [number, number][] = [[128, -28], [158, 34], [196, 84], [238, 38], [226, -30], [178, -52]];

/** Halkaları eğrinin yönüne çevirir; engele ya da araziye denk geleni kaydırır. */
export function buildCourse(colliders: Collider[], ground: GroundFn, waterY: number): Ring[] {
  const n = COURSE.length, rings: Ring[] = [];
  for (let i = 0; i < n; i++) {
    const p = COURSE[i], a = COURSE[Math.max(0, i - 1)], b = COURSE[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0], dy = (b[1] - a[1]) * 0.5, dz = b[2] - a[2]; const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
    const r: Ring = { x: p[0], y: p[1], z: p[2], nx: dx, ny: dy, nz: dz, r: RING_R };
    for (let k = 0; k < 8; k++) if (!nudge(r, r.r + 3, colliders)) break;
    r.y = Math.max(r.y, Math.max(waterY, ground(r.x, r.z).y) + r.r + 4); rings.push(r);
  }
  return rings;
}
/** Yatayda engelden uzaklaştırır; kaydırdıysa true. */
function nudge(p: Spot, pad: number, colliders: Collider[]): boolean {
  for (const c of colliders) {
    if (p.y - pad > (c.y1 ?? 1e4) || p.y + pad < (c.y0 ?? -1e4)) continue;
    if (c.kind === "circle") { const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz) || 1, m = c.r + pad; if (d < m) { p.x = c.x + dx / d * (m + 0.5); p.z = c.z + dz / d * (m + 0.5); return true; } }
    else {
      const a = p.x - c.x0 + pad, b = c.x1 + pad - p.x, e = p.z - c.z0 + pad, f = c.z1 + pad - p.z; if (a <= 0 || b <= 0 || e <= 0 || f <= 0) continue;
      const m = Math.min(a, b, e, f); if (m > 60) continue; // köprü tabliyesi gibi uzun engel: yükseklik zaten seçili
      if (m === a) p.x -= a + 0.5; else if (m === b) p.x += b + 0.5; else if (m === e) p.z -= e + 0.5; else p.z += f + 0.5; return true;
    }
  }
  return false;
}
export function placeLanterns(colliders: Collider[], ground: GroundFn, waterY: number): Spot[] {
  return LANTERNS.map(([x, z]) => {
    const p = { x, y: waterY, z }; for (let k = 0; k < 6; k++) if (!nudge(p, 7, colliders)) break;
    for (let k = 0; k < 20 && !ground(p.x, p.z).water; k++) p.x += 6;
    return p;
  });
}
/** Köprü ayaklarının x aralığı: köprü çizgisindeki uzun engellerden okunur. */
export function bridgeSpan(colliders: Collider[], bridgeZ: number, deckY: number): [number, number] {
  let lo = -1e9, hi = 1e9; const mid = 340;
  for (const c of colliders) {
    if ((c.y1 ?? 1e4) < deckY + 15 || (c.y0 ?? -1e4) > deckY - 20) continue;
    const x0 = c.kind === "box" ? c.x0 : c.x - c.r, x1 = c.kind === "box" ? c.x1 : c.x + c.r, z0 = c.kind === "box" ? c.z0 : c.z - c.r, z1 = c.kind === "box" ? c.z1 : c.z + c.r;
    if (z1 < bridgeZ - 25 || z0 > bridgeZ + 25 || x1 - x0 > 60) continue;
    if (x1 < mid) lo = Math.max(lo, x1); else if (x0 > mid) hi = Math.min(hi, x0);
  }
  return [lo < -1e8 ? 60 : lo, hi > 1e8 ? 620 : hi];
}

/** a→b hareketinin halka diskini kesip kesmediği (yarıçapa küçük bir hoşgörü eklenir). */
export function ringPass(r: Ring, ax: number, ay: number, az: number, bx: number, by: number, bz: number, slack = 1.2): boolean {
  const da = (ax - r.x) * r.nx + (ay - r.y) * r.ny + (az - r.z) * r.nz, db = (bx - r.x) * r.nx + (by - r.y) * r.ny + (bz - r.z) * r.nz;
  if ((da > 0) === (db > 0) || da === db) return false;
  const k = da / (da - db), x = ax + (bx - ax) * k - r.x, y = ay + (by - ay) * k - r.y, z = az + (bz - az) * k - r.z;
  return x * x + y * y + z * z <= (r.r + slack) * (r.r + slack);
}

export interface QuestWorld { rings: Ring[]; lanterns: Spot[]; tower: { x: number; z: number }; bridge: { z: number; deckY: number; x0: number; x1: number }; waterY: number }
export type QuestEvent = "" | "ring" | "clockStart" | "lit" | "high" | "far" | "done";
export interface QuestState { id: QuestId | null; time: number; running: boolean; count: number; angle: number; prev: number; away: number; lit: boolean[]; done: boolean; value: number; low: number; warned: boolean; index: number }
export const createQuestState = (): QuestState => ({ id: null, time: 0, running: false, count: 0, angle: 0, prev: NaN, away: 0, lit: new Array(LANTERN_N).fill(false), done: false, value: 0, low: 1e9, warned: false, index: -1 });
export function startQuest(q: QuestState, id: QuestId | null): void {
  q.id = id; q.time = q.count = q.angle = q.away = q.value = 0; q.running = q.done = q.warned = false; q.prev = NaN; q.low = 1e9; q.index = -1; q.lit.fill(false);
}
/** Kule turunun geçerli olduğu yatay uzaklık ve tavan. */
export const TOWER_NEAR = 95, TOWER_TOP = 40;

/** a→b bu karedeki hareket; fire: ateş açıkken burun yönü. En çok bir olay döner, konusu q.index'tedir. */
export function stepQuest(q: QuestState, w: QuestWorld, ax: number, ay: number, az: number, bx: number, by: number, bz: number, dt: number, firing: boolean, fx: number, fy: number, fz: number): QuestEvent {
  if (!q.id || q.done) return "";
  if (q.running) q.time += dt;
  if (q.id === "tour") {
    const r = w.rings[q.count];
    if (r && ringPass(r, ax, ay, az, bx, by, bz)) { q.index = q.count++; q.running = true; if (q.count >= w.rings.length) return finish(q, q.time); return "ring"; }
  } else if (q.id === "tower") {
    const dx = bx - w.tower.x, dz = bz - w.tower.z, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz);
    if (d < TOWER_NEAR && by < TOWER_TOP) {
      const first = !q.running; q.running = true; q.away = 0; q.warned = false;
      if (q.prev === q.prev) q.angle += wrap(a - q.prev);
      q.prev = a; q.count = Math.abs(q.angle) / (Math.PI * 2);
      if (q.count >= 1) { q.count = 1; return finish(q, q.time); }
      if (first) return "clockStart";
    } else if (q.running) {
      q.prev = NaN; q.away += dt;
      if (q.away > 5) { startQuest(q, "tower"); return "far"; }
      if (!q.warned) { q.warned = true; return by >= TOWER_TOP ? "high" : ""; }
    }
  } else if (q.id === "bridge") {
    const b = w.bridge;
    if ((az - b.z) * (bz - b.z) <= 0 && az !== bz) {
      const k = (b.z - az) / (bz - az), x = ax + (bx - ax) * k, y = ay + (by - ay) * k;
      if (y < b.deckY - 1 && x > b.x0 && x < b.x1) { q.count = 1; return finish(q, Math.max(0, y - w.waterY)); }
      if (y >= b.deckY - 1) return "high";
    }
  } else if (firing) {
    for (let i = 0; i < w.lanterns.length; i++) {
      if (q.lit[i]) continue;
      const l = w.lanterns[i], dx = l.x - bx, dy = l.y + 1.4 - by, dz = l.z - bz, d = Math.hypot(dx, dy, dz);
      if (d > FIRE_RANGE || (d > 7 && (dx * fx + dy * fy + dz * fz) / d < 0.84)) continue;
      q.lit[i] = true; q.index = i; q.count++; q.running = true;
      return q.count >= w.lanterns.length ? finish(q, q.time) : "lit";
    }
  }
  return "";
}
function finish(q: QuestState, value: number): QuestEvent { q.done = true; q.running = false; q.value = value; return "done"; }
/** Sıradaki hedef; görev yoksa ya da bittiyse false. */
export function questTarget(q: QuestState, w: QuestWorld, x: number, z: number, out: Spot): boolean {
  if (!q.id || q.done) return false;
  if (q.id === "tour") { const r = w.rings[q.count]; if (!r) return false; out.x = r.x; out.y = r.y; out.z = r.z; return true; }
  if (q.id === "tower") { out.x = w.tower.x; out.y = 22; out.z = w.tower.z; return true; }
  if (q.id === "bridge") { out.x = clamp(x, w.bridge.x0 + 40, w.bridge.x1 - 40); out.y = 18; out.z = w.bridge.z; return true; }
  let bd = 1e18;
  for (let i = 0; i < w.lanterns.length; i++) { const l = w.lanterns[i], d = (l.x - x) ** 2 + (l.z - z) ** 2; if (!q.lit[i] && d < bd) { bd = d; out.x = l.x; out.y = l.y + 3; out.z = l.z; } }
  return bd < 1e18;
}
export const questDef = (id: QuestId) => QUESTS.find((d) => d.id === id) as QuestDef;
export function medalFor(id: QuestId, value: number): Medal { const l = questDef(id).limits; return value <= l[0] ? "gold" : value <= l[1] ? "silver" : "bronze"; }
export const MEDAL_TR: Record<Medal, string> = { gold: "Altın", silver: "Gümüş", bronze: "Bronz" };
export function formatValue(id: QuestId, v: number): string {
  if (questDef(id).unit === "m") return `${v.toFixed(1).replace(".", ",")} m`;
  const m = Math.floor(v / 60), s = v - m * 60; return `${m}:${s < 10 ? "0" : ""}${(Math.floor(s * 10) / 10).toFixed(1).replace(".", ",")}`;
}

const KEY = "ps-flight-best";
export type Best = Partial<Record<QuestId, number>>;
export function loadBest(): Best {
  try { const o = JSON.parse(localStorage.getItem(KEY) || "{}"), r: Best = {}; for (const d of QUESTS) if (Number.isFinite(o?.[d.id])) r[d.id] = o[d.id]; return r; } catch { return {}; }
}
/** Yeni rekor ise kaydeder ve true döner. */
export function saveBest(b: Best, id: QuestId, v: number): boolean {
  const old = b[id]; if (old !== undefined && old <= v) return false;
  b[id] = v; try { localStorage.setItem(KEY, JSON.stringify(b)); } catch { /* depolama kapalı: rekor bu oturumda kalır */ }
  return true;
}
