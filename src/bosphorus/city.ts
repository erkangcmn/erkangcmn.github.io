// Yoğun şehir dokusu ve sahil yalıları. Binalar sokak ızgarasına dizilir, bölge başına tek ağda birleşir.
import { BRIDGE, FAR_SHORE_X, FLIGHT_BOUNDS, QUAY, STREET_RECT, type Collider } from "../shared/world";
import { Geo, K, L, Lights, rng, hyp } from "./kit";
import { BLOCK, PADS, coastAt, landHeight, parkness, shore, unwarp } from "./land";

const WALLS = [0xe8d3ae, 0xdcb98a, 0xd9a07c, 0xc98468, 0xe6dccb, 0xc7c4b4, 0xb9c0b4, 0xd8c3a0, 0xcfa892, 0xe9e0d2, 0xb4a89a, 0xa9b3bb, 0xdfae6c, 0xb8705a];
const WOODS = [0xf2ebdd, 0xb9574a, 0xe9cfa0, 0x8fa89c, 0xd98f76, 0xf0e2c4, 0x9a5a48, 0x7f98a8, 0xc9b27c];
const ROOFS = [0xb4603f, 0xa65238, 0xc0714a, 0x95493a, 0xa9674c, 0x8d5644];
const pickOf = <T,>(R: () => number, a: readonly T[]) => a[(R() * a.length) | 0];

/** detail: 0 uzak, 1 orta, 2 yakın. Ön cephe yerel +z. */
export function house(g: Geo, R: () => number, w: number, d: number, floors: number, detail: number, wood: boolean) {
  const fh = 3.1, h = floors * fh, wallC = pickOf(R, wood ? WOODS : WALLS), layer = wood ? L.timber : [L.window, L.window, L.balcony, L.modern, L.arch][(R() * 5) | 0];
  g.seed = (R() * 255) | 0; g.shade(0, h * 0.75, 0.62, 1).flood(0, 1, 0, 0);
  g.paint(wallC, layer, K.facade); const bay = wood ? 2.7 : 3.1, bump = detail > 0 && floors > 2 && R() < (wood ? 0.85 : 0.42);
  const sk = detail === 0 ? 2 : 3; g.box(0, -sk * fh, 0, w, h + sk * fh, d, { bayW: bay, floors: floors + sk, v0: -sk });
  if (bump) { // cumba
    const bw = w * (0.42 + R() * 0.2), bh = (floors - 1) * fh; g.paint(wallC, layer, K.facade); const z = d / 2 + 0.55;
    const x0 = -bw / 2, x1 = bw / 2, n = Math.max(1, Math.round(bw / bay)); g.quad([x0, fh, z + 0.55], [x1, fh, z + 0.55], [x1, fh + bh, z + 0.55], [x0, fh + bh, z + 0.55], 3, 1, 3 + n, floors);
    g.quad([x1, fh, z + 0.55], [x1, fh, d / 2], [x1, fh + bh, d / 2], [x1, fh + bh, z + 0.55], 0.1, 1, 0.45, floors); g.quad([x0, fh, d / 2], [x0, fh, z + 0.55], [x0, fh + bh, z + 0.55], [x0, fh + bh, d / 2], 0.1, 1, 0.45, floors);
    g.shade(0, 1, 0.35, 0.35); g.paint(wallC, L.plaster); g.quad([x0, fh, d / 2], [x1, fh, d / 2], [x1, fh, z + 0.55], [x0, fh, z + 0.55]);
  }
  const terrace = !wood && R() < 0.2, rc = pickOf(R, ROOFS); g.shade(0, 1, 1, 1);
  if (terrace) {
    g.paint(0xa39a90, L.plaster); g.quad([-w / 2, h - 0.05, d / 2], [w / 2, h - 0.05, d / 2], [w / 2, h - 0.05, -d / 2], [-w / 2, h - 0.05, -d / 2], 0, 0, w / 3, d / 3);
    if (detail > 0) { g.paint(wallC, L.plaster); for (const s of [-1, 1]) { g.box(0, h - 0.1, s * (d / 2), w + 0.3, 0.9, 0.25); g.box(s * (w / 2), h - 0.1, 0, 0.25, 0.9, d); } }
    g.paint(0xc9c0b4, L.modern, K.facade); g.box(w * 0.15, h, -d * 0.12, w * 0.4, 2.6, d * 0.4, { bayW: 3, floors: 1, v0: 1 }); g.paint(rc, L.tile); g.hip(w * 0.15, h + 2.6, -d * 0.12, w * 0.4, d * 0.4, 1, 0.3, false);
  } else {
    const rh = Math.min(w, d) * (0.2 + R() * 0.09), ov = wood ? 0.85 : 0.5;
    if (detail > 0) { g.paint(wood ? 0xf0e8da : 0xd9cdbb, L.plaster); g.shade(0, 1, 0.55, 0.55); const X = w / 2 + ov, Z = d / 2 + ov; g.quad([-X, h, -Z], [X, h, -Z], [X, h, Z], [-X, h, Z]); g.shade(0, 1, 1, 1); if (detail > 1) { g.box(0, h, 0, X * 2, 0.24, Z * 2, { top: false }); } }
    g.paint(rc, L.tile); g.hip(0, h + (detail > 1 ? 0.24 : 0), 0, w, d, rh, ov, false);
    if (bump && detail > 1) g.hip(0, h + 0.24, d / 2 + 0.4, w * 0.5, 3, 1, 0.4, false);
    if (detail > 0 && R() < 0.6) { const cx = (R() - 0.5) * w * 0.5; g.paint(0xb08a74, L.stone); g.box(cx, h, d * 0.18, 0.9, rh + 0.9, 0.7); }
  }
  g.shade(0, 1, 1, 1); return h;
}

const free = (x: number, z: number, m: number) => {
  if (x > STREET_RECT.x0 - m && x < QUAY.x1 + 4 && z > STREET_RECT.z0 - m && z < STREET_RECT.z1 + m) return false;
  if (Math.abs(z - BRIDGE.z) < 26 && (x < 90 ? x > -190 : x < 815)) return false;
  for (const p of PADS) if (hyp(x - p.x, z - p.z) < p.r + m * 0.6) return false;
  return true;
};
export interface Sector { x0: number; x1: number; z0: number; z1: number; geo: Geo }

/** Koru ağaçları ve sokak ağaçları için uygun noktaları da döndürür. */
export function buildCity(sectors: Sector[], trees: number[], roofs: Map<string, number>) {
  const R = rng(4242); type H = [number, number, number, number, number, number, number, boolean]; const lists: H[][] = sectors.map(() => []);
  const run = (x0: number, x1: number, z0: number, z1: number) => {
    for (let bu = Math.floor(x0 / BLOCK.u); bu < x1 / BLOCK.u; bu++) for (let bv = Math.floor(z0 / BLOCK.v); bv < z1 / BLOCK.v; bv++) {
      const [bx, bz] = unwarp((bu + 0.5) * BLOCK.u, (bv + 0.5) * BLOCK.v), out = bx < -330 || bx > 850 || Math.abs(bz) > 660, far = out ? 1.65 : 1;
      for (const side of [-1, 1]) for (let u = BLOCK.street / 2 + 0.6; u < BLOCK.u - BLOCK.street / 2 - 5; ) {
        let w = (9 + R() * 7.5) * far; const room = BLOCK.u - BLOCK.street / 2 - 0.6 - u; if (room - w < 7) w = room; const d = 12.5 + R() * 3, v = side < 0 ? BLOCK.street / 2 + 0.5 + d / 2 : BLOCK.v - BLOCK.street / 2 - 0.5 - d / 2, gap = R() < 0.18 ? 3 : 0.25;
        const [x, z] = unwarp(bu * BLOCK.u + u + w / 2, bv * BLOCK.v + v); u += w;
        if (x < x0 || x > x1 || z < z0 || z > z1) continue; const s = shore(x, z); if (s < 38 || !free(x, z, 14)) continue;
        const pk = parkness(x, z); if (pk > 0.62) { trees.push(x, z); if (R() < 0.7) trees.push(x + 4 + R() * 7, z + (R() - 0.5) * 11); continue; } if (R() < 0.06 + (out ? 0.12 : 0)) { trees.push(x, z); continue; }
        if (R() < 0.05) trees.push(x + (R() - 0.5) * 6, z + side * (d / 2 + 2));
        const [ax, az] = unwarp(bu * BLOCK.u + u, bv * BLOCK.v + v), yaw = Math.atan2(-(az - z), ax - x) + (side < 0 ? Math.PI : 0), c = Math.cos(yaw) * w * 0.4, q = Math.sin(yaw) * w * 0.4;
        const y = (landHeight(x + c, z - q, s) + landHeight(x - c, z + q, s)) / 2, k = sectors.findIndex((e) => x >= e.x0 && x < e.x1 && z >= e.z0 && z < e.z1); if (k < 0) continue;
        const fl = 2 + ((R() * R() * 4.4 + (s > 90 ? 0.9 : 0)) | 0); lists[k].push([x, y + 0.3, z, yaw, w - gap, d, fl, R() < (s < 90 ? 0.4 : 0.12)]);
        if (!out) { const key = `${Math.floor(x / 48)},${Math.floor(z / 48)}`; roofs.set(key, Math.max(roofs.get(key) ?? -9, y + fl * 3.1 + 1)); }
      }
    }
  };
  run(-640, 60, -760, 800); run(FAR_SHORE_X, 1130, -640, 800);
  lists.forEach((l, k) => { for (let i = l.length - 1; i > 0; i--) { const j = (R() * (i + 1)) | 0; [l[i], l[j]] = [l[j], l[i]]; }
    const g = sectors[k].geo; l.forEach((h) => { const out = h[0] < -330 || h[0] > 850; g.at(h[0], h[1], h[2], h[3]); house(g, R, h[4], h[5], h[6], out ? 0 : hyp(h[0] - 0, h[2] - 30) < 170 ? 2 : 1, h[7]); }); });
}
export function cityColliders(roofs: Map<string, number>, out: Collider[]) {
  for (const [k, y1] of roofs) { const [a, b] = k.split(",").map(Number), x0 = a * 48, z0 = b * 48; if (x0 > FLIGHT_BOUNDS.x0 - 48 && x0 < FLIGHT_BOUNDS.x1 && Math.abs(z0) < 640) out.push({ kind: "box", x0, x1: x0 + 48, z0, z1: z0 + 48, y0: -5, y1 }); }
}

/** Tek bir yalı; ön cephe yerel -z tarafında suya bakar. */
function yali(g: Geo, lights: Lights, R: () => number, w: number, d: number, fl: number, color: number, px: number, py: number, pz: number, yaw: number) {
  g.at(px, py, pz, yaw); g.seed = (R() * 255) | 0; const fh = 3.7, h = fl * fh, trim = 0xf6efe2, F = -d / 2;
  g.shade(-1, 2, 0.5, 1).flood(-1, 5, 0.12, 0); g.paint(0x9a9088, L.stone); g.box(0, -3, 0, w + 2.4, 3.3, d + 2.2); // kayıkhane rıhtımı
  g.paint(0x15171c, L.metal); for (let i = -1; i <= 1; i += 2) g.box(i * w * 0.26, -1.4, F - 1.12, 2.6, 1.3, 0.05);
  g.shade(0, h, 0.7, 1).paint(color, L.timber, K.facade); g.box(0, 0.3, 0, w, h, d, { bayW: 2.8, floors: fl, v0: 1 });
  const wing = w * 0.3, sofa = R() < 0.5;
  const bay = (cx: number, bw: number, dep: number, y0: number, y1: number) => { // çıkma ve eliböğründe
    g.shade(0, h, 0.75, 1).paint(color, L.timber, K.facade); const n = Math.max(1, Math.round(bw / 2.5)), f = Math.round((y1 - y0) / fh); g.box(cx, y0, F - dep / 2, bw, y1 - y0, dep, { floors: f, bayW: bw / n, v0: 1 });
    g.shade(0, 1, 0.4, 0.4).paint(trim, L.plaster); g.quad([cx - bw / 2, y0, F - dep], [cx + bw / 2, y0, F - dep], [cx + bw / 2, y0, F], [cx - bw / 2, y0, F]); g.shade(0, 1, 1, 1);
    for (let i = 0; i <= n; i++) { const x = cx - bw / 2 + 0.12 + ((bw - 0.24) * i) / n; g.tube([[x, y0 - 1.3, F - 0.05], [x, y0 - 0.5, F - dep * 0.45], [x, y0, F - dep + 0.12]], 0.09, 4); }
    g.paint(trim, L.plaster); g.box(cx, y0 - 0.12, F - dep / 2, bw + 0.2, 0.24, dep + 0.2); g.box(cx, y1, F - dep / 2 - 0.1, bw + 0.7, 0.2, dep + 0.5, { bottom: true });
  };
  if (sofa) bay(0, w * 0.4, 1.7, 0.3 + fh, 0.3 + h); else { bay(-w / 2 + wing / 2 + 0.3, wing, 1.4, 0.3 + fh, 0.3 + h); bay(w / 2 - wing / 2 - 0.3, wing, 1.4, 0.3 + fh, 0.3 + h); }
  g.paint(trim, L.plaster); for (let f = 1; f < fl; f++) g.box(0, 0.2 + f * fh, 0, w + 0.24, 0.2, d + 0.24); for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box((sx * w) / 2, 0.3, (sz * d) / 2, 0.36, h, 0.36);
  g.box(0, 0.3 + h, 0, w + 2.1, 0.28, d + 2.1, { bottom: true }); const rh = d * 0.26, roof = pickOf(R, ROOFS); g.paint(roof, L.tile); g.hip(0, 0.58 + h, 0, w, d, rh, 1.05, false);
  // üçgen alınlık ya da cihannüma
  if (sofa) { const t = w * 0.21, y = 0.58 + h; g.paint(color, L.siding); g.tri([-t, y, F - 1.95], [t, y, F - 1.95], [0, y + 2.6, F - 1.95], 0, 0, t, 0, t / 2, 1.3); g.tri([t, y, F - 1.95], [-t, y, F - 1.95], [0, y + 2.6, F - 1.95], 0, 0, t, 0, t / 2, 1.3); g.paint(roof, L.tile); g.quad([-t - 0.3, y - 0.1, F + 3], [-t - 0.3, y - 0.1, F - 2.2], [0, y + 2.9, F - 2.2], [0, y + 2.9, F + 6], 0, 0, 3, 2); g.quad([t + 0.3, y - 0.1, F - 2.2], [t + 0.3, y - 0.1, F + 3], [0, y + 2.9, F + 6], [0, y + 2.9, F - 2.2], 0, 0, 3, 2); }
  else { const y = 0.58 + h + rh * 0.5; g.paint(color, L.timber, K.facade); g.box(0, y, 0, w * 0.22, 3, w * 0.22, { bayW: 2, floors: 1, v0: 1 }); g.paint(roof, L.tile); g.hip(0, y + 3, 0, w * 0.22, w * 0.22, 1.3, 0.6); }
  g.paint(0xb59a86, L.stone); g.box(w * 0.3, h, d * 0.2, 1, rh + 1.6, 0.8); g.box(-w * 0.32, h, d * 0.1, 0.8, rh + 1.8, 0.8);
  // rıhtım korkuluğu ve fenerler
  g.paint(trim, L.metal); g.box(0, 1.15, F - 1, w + 2, 0.08, 0.08); for (let i = 0; i <= 10; i++) g.box(-w / 2 - 1 + ((w + 2) * i) / 10, 0.3, F - 1, 0.07, 0.85, 0.07);
  g.flood(0, 1, 1, 1).paint(0xffc88a, L.metal, K.light); for (const sx of [-1, 1]) { const lx = sx * w * 0.36; g.box(lx, 2.9, F - 0.22, 0.24, 0.34, 0.24); lights.add(px + lx * Math.cos(yaw) + (F - 0.4) * Math.sin(yaw), py + 3.05, pz - lx * Math.sin(yaw) + (F - 0.4) * Math.cos(yaw), 0xffa550, 1.7); }
  g.flood(0, 1, 0, 0);
}
export function buildYalis(near: Geo, far: Geo, lights: Lights, col: Collider[], trees: number[]) {
  const R = rng(77), C = [0xf4eee0, 0xa8402f, 0xe8c886, 0xf0d9c0, 0x7c9688, 0xd9826c, 0xf3e6c4, 0x8f3b30, 0xa9bcc4, 0xe9b87c]; let ci = 0;
  const place = (g: Geo, pick: number, z0: number, z1: number) => { for (let z = z0; z < z1; ) { const w = 15 + R() * 10, d = 11 + R() * 3, p = coastAt(pick, z + w / 2), yaw = Math.atan2(p.nx, p.nz), off = d / 2 + 1.2, x = p.x + p.nx * off, zz = p.z + p.nz * off, fl = R() < 0.35 ? 3 : 2; yali(g, lights, R, w, d, fl, C[ci++ % C.length], x, 0.7, zz, yaw); col.push({ kind: "box", x0: x - d * 0.7, x1: x + d * 0.7, z0: zz - w / 2 - 1, z1: zz + w / 2 + 1, y0: -5, y1: 1 + fl * 3.7 + 4 }); z += w + 5 + R() * 9; trees.push(p.x + p.nx * 6, z - 4); } };
  place(far, 1, 372, 590); place(far, 1, 30, 92); place(near, 0, 150, 300); place(near, 0, 372, 500);
}
