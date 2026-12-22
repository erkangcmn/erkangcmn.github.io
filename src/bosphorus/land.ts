// Kıyı çizgileri, yükseklik fonksiyonu ve arazi ağı.
import * as THREE from "three";
import { BRIDGE, MAIDEN_TOWER, QUAY, STREET_RECT, WATER_Y } from "../shared/world";
import { Geo, K, L, Lights, lerp, smooth, hyp } from "./kit";
import { COMMON, U } from "./shading";

type P2 = [number, number];
/** Catmull-Rom ile yumuşatılmış, sık örneklenmiş çizgi. */
function curve(p: P2[], step: number): P2[] {
  const o: P2[] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)], n = Math.max(1, Math.round(hyp(c[0] - b[0], c[1] - b[1]) / step));
    for (let j = 0; j < n; j++) { const t = j / n, t2 = t * t, t3 = t2 * t; o.push([0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3)) as P2); }
  }
  o.push(p[p.length - 1]); return o;
}
const X1 = QUAY.x1;
/** Kıyılar kara sağda kalacak yönde gezilir (yakın: güneyden kuzeye). */
export const NEAR_COAST: P2[] = [
  ...curve([[-320, -2400], [-230, -1000], [-120, -720], [-10, -585], [6, -470], [-36, -372], [-14, -262], [24, -168], [47, -92], [X1, -44], [X1, STREET_RECT.z0]], 30),
  [X1, 0], [X1, 26], [X1, QUAY.z1],
  ...curve([[X1, STREET_RECT.z1], [X1, 112], [54, 160], [50, 240], [63, 330], [58, 392], [46, 470], [70, 640], [60, 900], [100, 1500], [140, 2600]], 30),
];
const FAR_NORTH: P2[] = curve([[760, 2600], [660, 1500], [640, 900], [610, 640], [630, 500], [612, 390], [609, 330], [622, 250], [617, 150], [620, 60], [640, 2], [704, -27], [810, -40], [960, -22], [1200, 40], [1500, 70], [2800, 100]], 17);
const FAR_SOUTH: P2[] = curve([[2800, -30], [1500, -60], [1200, -90], [960, -140], [810, -152], [704, -143], [640, -152], [598, -200], [594, -270], [612, -330], [650, -400], [706, -460], [800, -545], [1000, -640], [1400, -760], [2800, -1000]], 17);
export const COASTS = [NEAR_COAST, FAR_NORTH, FAR_SOUTH];
const POLYS: P2[][] = [[...NEAR_COAST, [-2800, 2600], [-2800, -2400]], [...FAR_NORTH, [2800, 2600]], [...FAR_SOUTH]];
const BOX = POLYS.map((p) => p.reduce((b, [x, z]) => [Math.min(b[0], x), Math.max(b[1], x), Math.min(b[2], z), Math.max(b[3], z)], [1e9, -1e9, 1e9, -1e9]));

/** Kıyı parçaları sekizerli kümelerde sınır çemberiyle tutulur; uzaktaki kümeler hiç taranmaz. */
const CHUNK = 8, CHUNKS = COASTS.map((c) => { const o: number[] = []; for (let i = 0; i < c.length - 1; i += CHUNK) { const e = Math.min(c.length - 1, i + CHUNK); let x = 0, z = 0, r = 0; for (let j = i; j <= e; j++) { x += c[j][0]; z += c[j][1]; } x /= e - i + 1; z /= e - i + 1; for (let j = i; j <= e; j++) r = Math.max(r, hyp(c[j][0] - x, c[j][1] - z)); o.push(x, z, r); } return o; });
/** Aynı z satırındaki ardışık sorgular kesişimleri yeniden hesaplamaz. */
const ROW = POLYS.map(() => ({ z: NaN, n: 0, x: new Float64Array(16) }));
/** İşaretli uzaklık: karada artı. Çokgenin yalnız kıyı kısmına bakar. */
function sd(k: number, x: number, z: number) {
  const c = COASTS[k], ch = CHUNKS[k], cr = ROW[k]; let m = 1e12, inside = false;
  if (cr.z !== z) { cr.z = z; cr.n = 0; const p = POLYS[k]; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[j], b = p[i]; if (a[1] > z !== b[1] > z) cr.x[cr.n++] = ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]; } }
  for (let i = 0; i < cr.n; i++) if (x < cr.x[i]) inside = !inside;
  for (let q = 0; q < ch.length; q += 3) {
    const lo = hyp(ch[q] - x, ch[q + 1] - z) - ch[q + 2]; if (lo > 0 && lo * lo > m) continue;
    for (let i = (q / 3) * CHUNK + 1, e = Math.min(c.length - 1, i + CHUNK - 1); i <= e; i++) { const a = c[i - 1], b = c[i], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))), ex = a[0] + dx * t - x, ez = a[1] + dz * t - z, d = ex * ex + ez * ez; if (d < m) m = d; }
  }
  m = Math.sqrt(m); return inside ? m : -m;
}
const ISLET_R = 21;
export const isletR = (a: number) => ISLET_R + 1.6 * Math.sin(a * 2 + 0.6) + 0.9 * Math.sin(a * 5 + 1);
/** En yakın kıyıya uzaklık (karada artı); hangi kara parçası olduğu .k içinde. */
export function shore(x: number, z: number): number {
  if (x < 330) return sd(0, x, z);
  let m = -1e9; for (let k = 1; k < 3; k++) { const b = BOX[k]; if (x < b[0] - 420) continue; m = Math.max(m, sd(k, x, z)); } return m;
}
export function shoreAll(x: number, z: number) { return Math.max(shore(x, z), isletR(Math.atan2(z - MAIDEN_TOWER.z, x - MAIDEN_TOWER.x)) - hyp(x - MAIDEN_TOWER.x, z - MAIDEN_TOWER.z)); }

const wave = (x: number, z: number) => 0.5 * Math.sin(x * 0.0083 + 1.3 * Math.sin(z * 0.0061 + 0.7)) + 0.32 * Math.sin(z * 0.0127 + x * 0.0054 + 2.1) + 0.18 * Math.sin(x * 0.021 - z * 0.017);
const bump = (x: number, z: number, cx: number, cz: number, r: number) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (r * r));
/** Anıtların oturduğu düzlükler. */
export const PADS: { x: number; z: number; r: number; y: number }[] = [];
const rectDist = (x: number, z: number) => hyp(Math.max(STREET_RECT.x0 - x, 0, x - X1), Math.max(STREET_RECT.z0 - z, 0, z - STREET_RECT.z1));
/** Sahil yolunun yüksekliği; meydanın yanında sıfıra iner. */
export const coastY = (x: number, z: number) => (x < 330 ? 0.04 + 0.6 * smooth(STREET_RECT.z1 + 6, STREET_RECT.z1 + 60, Math.abs(z - 30) + 30) : 0.7);

export function landHeight(x: number, z: number, d = shore(x, z)): number {
  if (d < 0) return -5;
  const base = coastY(x, z) - 0.12; let h: number;
  if (x < 330) {
    h = 34 + 22 * wave(x, z) + 78 * bump(x, z, -560, 170, 230) + 26 * bump(x, z, -330, -330, 170) + 22 * bump(x, z, -230, 420, 170);
    h = Math.max(4, h) * smooth(26, 270, d) * smooth(7, 190, rectDist(x, z)); const br = smooth(-40, -150, x) * (1 - smooth(14, 80, Math.abs(z - BRIDGE.z))); h = lerp(h, BRIDGE.deckY - 0.7, br);
    if (rectDist(x, z) < 6) return 0;
  } else if (z > -90) {
    h = 38 + 20 * wave(x + 400, z) + 20 * bump(x, z, 740, 80, 120) + 40 * bump(x, z, 1150, 420, 330); h = Math.max(5, h) * smooth(24, 150, d); h = lerp(h, BRIDGE.deckY - 0.7, smooth(700, 775, x) * (1 - smooth(14, 80, Math.abs(z - BRIDGE.z))));
  } else h = Math.max(4, 25 + 9 * wave(x, z) + 26 * bump(x, z, 880, -270, 150)) * smooth(20, 125, d);
  for (const p of PADS) { const q = hyp(x - p.x, z - p.z); if (q < p.r * 1.9) h = lerp(p.y, h, smooth(p.r, p.r * 1.9, q)); }
  return base + h;
}

/** Sokak dokusu ile bina yerleşimi aynı eğik ızgarayı paylaşır. */
export const BLOCK = { u: 74, v: 41, street: 8 };
export const warp = (x: number, z: number): P2 => [x + 17 * Math.sin(z * 0.0105), z + 15 * Math.sin(x * 0.0125 + 0.8)];
export function unwarp(u: number, v: number): P2 { let x = u, z = v; for (let i = 0; i < 4; i++) { const nx = u - 17 * Math.sin(z * 0.0105); z = v - 15 * Math.sin(x * 0.0125 + 0.8); x = nx; } return [x, z]; }
/** 1'e yakınsa koru: bina yerine ağaç. */
export const parkness = (x: number, z: number) => smooth(0.5, 0.62, 0.5 + 0.5 * Math.sin(x * 0.0171 + 2.2 * Math.sin(z * 0.0093 + 1)) * Math.sin(z * 0.0149 + 0.4 + 1.1 * Math.sin(x * 0.0067)));

export function terrainMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: "attribute float aPark; varying float vPark; varying vec3 vWP, vN; void main(){ vPark=aPark; vec4 p=modelMatrix*vec4(position,1.); vWP=p.xyz; vN=normal; gl_Position=projectionMatrix*viewMatrix*p; }",
    fragmentShader: /* glsl */`${COMMON} uniform highp sampler2DArray uAtlas; varying float vPark; varying vec3 vWP, vN;
    void main(){ vec2 p=vWP.xz; float dist=length(vWP-cameraPosition);
      float n1=texture(uAtlas,vec3(p*.009,18.)).r, n2=texture(uAtlas,vec3(p*.061,18.)).r, n3=texture(uAtlas,vec3(p*.35,18.)).r;
      float n=n1*.4+n2*.35+n3*.25;
      vec3 grass=mix(vec3(.028,.042,.020),vec3(.105,.105,.044),smoothstep(.32,.68,n))*(.65+.7*n3), yard=mix(vec3(.12,.095,.075),vec3(.20,.17,.14),n);
      float park=smoothstep(.35,.65,vPark+(n-.5)*.8); vec3 a=mix(mix(yard,grass,smoothstep(.45,.62,n2)),grass,park);
      vec2 w=vec2(p.x+17.*sin(p.y*.0105), p.y+15.*sin(p.x*.0125+.8)), q=abs(fract(w/vec2(${BLOCK.u}.,${BLOCK.v}.))-.5)*vec2(${BLOCK.u}.,${BLOCK.v}.);
      vec2 e=vec2(${BLOCK.u / 2}.,${BLOCK.v / 2})-q; float aa=.3+dist*.0012, half_=${BLOCK.street / 2}.;
      float m=min(e.x,e.y), road=(1.-smoothstep(half_-1.3-aa,half_-1.3+aa,m))*(1.-park*.75), walk=(1.-smoothstep(half_-aa,half_+aa,m))*(1.-park);
      // binaların bittiği yerde çatı ve pencere dokusu sürer
      float out_=max(max(smoothstep(790.,830.,p.y),smoothstep(-740.,-780.,p.y)),max(smoothstep(-620.,-660.,p.x),smoothstep(1110.,1150.,p.x)))*(1.-park); vec3 glow_=vec3(0.);
      if(out_>.01){ vec2 cq=w/vec2(12.3,13.6), ci=floor(cq), cf=fract(cq); float ch=hash(ci), edge=smoothstep(.02,.14,min(min(cf.x,1.-cf.x),min(cf.y,1.-cf.y))); vec3 roof=mix(vec3(.24,.085,.05),vec3(.30,.24,.19),step(.55,ch))*(.55+.7*step(.5,cf.y)); a=mix(a,mix(vec3(.05),roof,edge),out_*(1.-smoothstep(500.,1500.,dist)*.4)); glow_=vec3(1.,.55,.22)*step(.62,hash(ci+7.))*exp(-dot(cf-.5,cf-.5)*26.)*out_*.55; }
      a=mix(a,vec3(.17,.16,.16)*(.8+.4*n3),walk*smoothstep(1300.,300.,dist)); a=mix(a,vec3(.050,.050,.060)*(.7+.6*n2),road);
      vec3 N=normalize(vN); vec3 amb=mix(vec3(.15,.11,.12),vec3(.27,.31,.47),N.y*.5+.5);
      vec3 c=a*(amb*1.15+uSunCol*max(dot(N,uSun),0.)*.75);
      // sokak lambalarının yerdeki ışık havuzları
      vec2 lc; float across; if(e.y<e.x){ lc=vec2(mod(w.x,24.)-12., e.y); } else { lc=vec2(e.x, mod(w.y,24.)-12.); }
      c+=glow_; float pool=mix(exp(-dot(lc,lc)*.020),.10,smoothstep(220.,700.,dist))*(1.-park*.8)*smoothstep(1500.,700.,dist)*smoothstep(.80,.96,N.y); c+=(a+.03)*vec3(1.,.50,.18)*pool*2.6;
      gl_FragColor=vec4(bosFog(c,vWP),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
}

function axis(core0: number, core1: number, step: number, lo: number, hi: number, keep: number[]) {
  const a: number[] = []; for (let v = core0; v < core1; v += step) a.push(v); a.push(core1);
  for (let v = core0, s = step; v > lo; ) { s *= 1.35; v -= s; a.push(Math.max(v, lo)); } for (let v = core1, s = step; v < hi; ) { s *= 1.35; v += s; a.push(Math.min(v, hi)); }
  const r = a.filter((v) => keep.every((k) => Math.abs(k - v) > step * 0.45)).concat(keep); r.sort((p, q) => p - q); return r;
}
export function buildTerrain(mat: THREE.Material, root: THREE.Group) {
  const grid = (xs: number[], zs: number[], hole: boolean) => {
    const W = xs.length, H = zs.length, pos = new Float32Array(W * H * 3), park = new Float32Array(W * H), idx: number[] = [], sdv = new Float32Array(W * H);
    for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) { const x = xs[i], z = zs[j], d = shore(x, z); sdv[k] = d; pos[k * 3] = x; pos[k * 3 + 1] = d < 13 && !(hole && rectDist(x, z) <= 0) ? -5 : landHeight(x, z, d); pos[k * 3 + 2] = z; park[k] = parkness(x, z); }
    for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) {
      const a = j * W + i, b = a + 1, c = a + W, d = c + 1; if (sdv[a] < 13 && sdv[b] < 13 && sdv[c] < 13 && sdv[d] < 13 && !hole) continue;
      const mx = (xs[i] + xs[i + 1]) / 2, mz = (zs[j] + zs[j + 1]) / 2; if (hole && ((mx > STREET_RECT.x0 && mx < X1 && mz > STREET_RECT.z0 && mz < STREET_RECT.z1) || Math.max(sdv[a], sdv[b], sdv[c], sdv[d]) < 13)) continue;
      if ((i + j) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aPark", new THREE.BufferAttribute(park, 1)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.name = "terrain"; root.add(m);
  };
  const zs = axis(-660, 700, 14.5, -2300, 2500, [STREET_RECT.z0, STREET_RECT.z1]);
  grid(axis(-300, 74, 14.5, -2700, 74, [STREET_RECT.x0, X1]), zs, true); grid(axis(604, 800, 13, 604, 2700, []), zs, false);
}

/** Kıyı boyunca rıhtım duvarı, sahil yolu ve lambalar. */
export function buildPromenade(g: Geo, lights: Lights, pick: number) {
  const W = 34, c = COASTS[pick]; let acc = 0; g.at(0, 0, 0).shade(0, 1, 1, 1).flood(0, 1, 0, 0); g.seed = 0;
  const n = c.map((_, i) => { const a = c[Math.max(0, i - 1)], b = c[Math.min(c.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = hyp(dx, dz); return [-dz / l, dx / l] as P2; });
  const sgn = shore(c[4][0] + n[4][0] * 5, c[4][1] + n[4][1] * 5) > 0 ? 1 : -1;
  for (let i = 0; i < c.length - 1; i++) {
    const a = c[i], b = c[i + 1], len = hyp(b[0] - a[0], b[1] - a[1]);
    if (pick === 0 && a[1] >= STREET_RECT.z0 - 0.1 && b[1] <= STREET_RECT.z1 + 0.1) { acc += len; continue; }
    const ya = coastY(a[0], a[1]), yb = coastY(b[0], b[1]);
    const P = (p: P2, q: P2, d: number, y: number): [number, number, number] => [p[0] + q[0] * d * sgn, y, p[1] + q[1] * d * sgn];
    const strip = (d0: number, d1: number, y0: number, y1: number, hex: number, layer: number, s: number) => {
      g.paint(hex, layer); const A = P(a, n[i], d0, ya + y0), B = P(b, n[i + 1], d0, yb + y0), C = P(b, n[i + 1], d1, yb + y1), D = P(a, n[i], d1, ya + y1), w = hyp(d1 - d0, y1 - y0) * s;
      if (sgn < 0) g.quad(A, B, C, D, acc * s, 0, (acc + len) * s, w); else g.quad(B, A, D, C, (acc + len) * s, 0, acc * s, w);
    };
    strip(0, 0.02, -5, 0.35, 0x8d857c, L.stone, 0.4); strip(0.02, 0.9, 0.35, 0.35, 0xb5aca0, L.plaster, 0.4); strip(0.9, 0.92, 0.35, 0, 0x9a9087, L.stone, 0.5); strip(0.92, 9, 0, 0, 0xa59a90, L.stone, 0.5); strip(9, 17, -0.05, -0.05, 0x5a5862, L.road, 0.25); strip(17, W, 0, 0, 0x8c8478, L.stone, 0.4);
    if (Math.abs(a[1]) < 760 && a[0] < 1100 && (pick === 0 || i % 2 === 0)) { const [lx, ly, lz] = P(a, n[i], 8.2, ya); g.paint(0x3c3c40, L.metal); g.cyl(lx, ly, lz, 0.1, 0.06, 6, 4, false); g.paint(0xffc27a, L.metal, K.light).flood(0, 1, 1, 1); g.box(lx, ly + 6, lz, 0.4, 0.35, 0.4); g.flood(0, 1, 0, 0); lights.add(lx, ly + 6.1, lz, 0xffa95c, 2.6); }
    acc += len;
  }
}
/** Kıyı üstünde z'ye en yakın nokta, karaya bakan birim vektörle. */
export function coastAt(pick: number, z: number): { x: number; z: number; nx: number; nz: number } {
  const c = COASTS[pick]; let bi = 1, bm = 1e9; for (let i = 1; i < c.length - 1; i++) { if (pick > 0 && c[i][0] > 706) continue; const m = Math.abs(c[i][1] - z); if (m < bm) { bm = m; bi = i; } }
  const a = c[bi - 1], b = c[bi + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = hyp(dx, dz), t = Math.min(1, Math.max(0, (z - a[1]) / (dz || 1))), x = a[0] + dx * t; let nx = -dz / l, nz = dx / l; if (pick === 0 ? nx > 0 : nx < 0) { nx = -nx; nz = -nz; } return { x, z: a[1] + dz * t, nx, nz };
}
export const SEA_FLOOR = WATER_Y - 3;
