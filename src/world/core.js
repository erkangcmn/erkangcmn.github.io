// Dünya modüllerinin ortak yardımcıları: renk, doku, tekrarlanabilir rastgelelik ve geometri birleştirme.
import * as THREE from "three";
import { SUN_DIR, STREET_RECT } from "../shared/world";

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const TAU = Math.PI * 2;

/** Web renk kodunu doğrusal THREE.Color'a çevirir (ColorManagement sayfa genelinde kapalı). */
export const lin = (hex) => new THREE.Color(hex).convertSRGBToLinear();

/** Tohumlu rastgelelik: sokak her açılışta aynı kurulur. */
export function rng(seed) {
  let s = seed >>> 0;
  const f = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (a, b) => a + f() * (b - a);
  f.pick = (arr) => arr[(f() * arr.length) | 0];
  return f;
}

export function mkCanvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; }
export function mkTex(c, { srgb = true, repeat = false, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}
export function fitText(x, text, px, maxW, family = "Bungee") {
  do { x.font = `${px}px ${family}`; px -= 2; } while (x.measureText(text).width > maxW && px > 8);
}

/** Döşenebilir gri gürültü (değer gürültüsü, birkaç oktav). */
export function noiseCanvas(size, { cells = 8, octaves = 4, lo = 0, hi = 255, seed = 1, gain = 0.5 } = {}) {
  const r = rng(seed), out = new Float32Array(size * size); let amp = 1, sum = 0;
  for (let o = 0; o < octaves; o++) {
    const n = cells << o, g = Float32Array.from({ length: n * n }, r);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const fx = x / size * n, fy = y / size * n, ix = fx | 0, iy = fy | 0;
      let u = fx - ix, v = fy - iy; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
      const a = g[iy * n + ix], b = g[iy * n + (ix + 1) % n], c = g[((iy + 1) % n) * n + ix], d = g[((iy + 1) % n) * n + (ix + 1) % n];
      out[y * size + x] += amp * lerp(lerp(a, b, u), lerp(c, d, u), v);
    }
    sum += amp; amp *= gain;
  }
  const [c, x] = mkCanvas(size, size), img = x.createImageData(size, size);
  for (let i = 0; i < out.length; i++) { const v = lerp(lo, hi, out[i] / sum); img.data.set([v, v, v, 255], i * 4); }
  x.putImageData(img, 0, 0);
  return c;
}

/* ── geometri biriktirici ── */
const LIT_SCALE = 3; // aLit renginin üst sınırı; karekökle 8 bite sığar
class Chunk { // büyüyen dizi: konum, normal, uv, renk, pişmiş ışık, dizin
  constructor() { this.n = 0; this.m = 0; this.cap = 512; this.icap = 1024; this.P = new Float32Array(1536); this.N = new Int8Array(2048); this.U = new Float32Array(1024); this.C = new Uint8Array(2048); this.L = new Uint8Array(2048); this.I = new Uint32Array(1024); }
  need(v, i) {
    if (this.n + v > this.cap) { while (this.n + v > this.cap) this.cap *= 2; const g = (a, k) => { const b = new a.constructor(this.cap * k); b.set(a); return b; }; this.P = g(this.P, 3); this.N = g(this.N, 4); this.U = g(this.U, 2); this.C = g(this.C, 4); this.L = g(this.L, 4); }
    if (this.m + i > this.icap) { while (this.m + i > this.icap) this.icap *= 2; const b = new Uint32Array(this.icap); b.set(this.I); this.I = b; }
  }
}
const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _L = [0, 0, 0, 1], _col = new Map();
const rgb = (c) => { if (c === undefined) return WHITE; let a = _col.get(c); if (!a) { a = lin(c).toArray(); _col.set(c, a); } return a; }, WHITE = [1, 1, 1];
const enc = (v) => Math.min(255, Math.sqrt(Math.max(0, v)) * 255 + 0.5);
/**
 * Malzeme başına tek çizim çağrısı için durağan geometrileri biriktirir. light(x,y,z,nx,ny,nz,out) lamba ışığını
 * (rgb) ve ortam gölgesini (a) köşeye pişirir. mirror açıkken eklenenler dizinin başına yazılır; yansıma yalnız onları çizer.
 */
export class Batch {
  constructor(light = null) { this.parts = new Map(); this.light = light; this.mirror = false; }
  chunk(key) { let p = this.parts.get(key); if (!p) this.parts.set(key, (p = [null, null])); const i = this.mirror ? 0 : 1; return p[i] || (p[i] = new Chunk()); }
  vert(k, x, y, z, nx, ny, nz, u, v, c, lit) {
    const i = k.n++, a = i * 3, b = i * 2, d = i * 4;
    k.P[a] = x; k.P[a + 1] = y; k.P[a + 2] = z; k.N[d] = nx * 127; k.N[d + 1] = ny * 127; k.N[d + 2] = nz * 127; k.U[b] = u; k.U[b + 1] = v;
    k.C[d] = enc(c[0]); k.C[d + 1] = enc(c[1]); k.C[d + 2] = enc(c[2]); k.C[d + 3] = 255;
    _L[0] = _L[1] = _L[2] = 0; _L[3] = 1; if (lit) this.light(x, y, z, nx, ny, nz, _L);
    k.L[d] = enc(_L[0] / LIT_SCALE); k.L[d + 1] = enc(_L[1] / LIT_SCALE); k.L[d + 2] = enc(_L[2] / LIT_SCALE); k.L[d + 3] = Math.max(0, Math.min(1, _L[3])) * 255;
  }
  /** o: { p, r, s, c:renk kodu, uv:dünya uv ölçeği (m başına), rot:uv'yi 90° çevir, lit:false → ışık pişirme yok, pre/post: Matrix4 } */
  add(key, geo, o = {}) {
    _m.compose(_p.fromArray(o.p || [0, 0, 0]), _q.setFromEuler(_e.set(...(o.r || [0, 0, 0]))), _s.fromArray(o.s || [1, 1, 1]));
    if (o.pre) _m.multiply(o.pre); if (o.post) _m.premultiply(o.post); _n.getNormalMatrix(_m);
    const k = this.chunk(key), P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, n = P.count, I = geo.index, m = I ? I.count : n, base = k.n, c = rgb(o.c), lit = !!this.light && o.lit !== false, w = o.uv;
    k.need(n, m); const flip = _m.determinant() < 0;
    for (let i = 0; i < n; i++) {
      _v.fromBufferAttribute(N, i).applyMatrix3(_n).normalize(); const nx = _v.x, ny = _v.y, nz = _v.z; _v.fromBufferAttribute(P, i).applyMatrix4(_m);
      let u = U ? U.getX(i) : 0, v = U ? U.getY(i) : 0;
      if (w) { const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz); if (ay > ax && ay > az) { u = _v.x * w; v = _v.z * w; } else { u = (ax > az ? _v.z : _v.x) * w; v = _v.y * w; } if (o.rot) { const t = u; u = v; v = t; } }
      this.vert(k, _v.x, _v.y, _v.z, nx, ny, nz, u, v, c, lit);
    }
    for (let i = 0; i < m; i += 3) { const a = base + (I ? I.getX(i) : i), b = base + (I ? I.getX(i + 1) : i + 1), d = base + (I ? I.getX(i + 2) : i + 2); k.I[k.m++] = a; k.I[k.m++] = flip ? d : b; k.I[k.m++] = flip ? b : d; }
    return this;
  }
  /** Dışarıdan bakınca saat yönünün tersine dört köşe. uv: ölçek ya da köşe uv'leri. */
  quad(key, a, b, c, d, col, uv = 0, o) {
    const k = this.chunk(key); k.need(4, 6); const base = k.n, C = rgb(col), lit = !!this.light && !(o && o.lit === false), rot = o && o.rot;
    const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], fx = d[0] - a[0], fy = d[1] - a[1], fz = d[2] - a[2]; let nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), Q = [a, b, c, d];
    for (let i = 0; i < 4; i++) {
      const p = Q[i]; let u = 0, v = 0;
      if (Array.isArray(uv)) { u = uv[i * 2]; v = uv[i * 2 + 1]; } else if (uv) { if (ay > ax && ay > az) { u = p[0] * uv; v = p[2] * uv; } else { u = (ax > az ? p[2] : p[0]) * uv; v = p[1] * uv; } if (rot) { const t = u; u = v; v = t; } }
      this.vert(k, p[0], p[1], p[2], nx, ny, nz, u, v, C, lit);
    }
    const I = k.I; I[k.m++] = base; I[k.m++] = base + 1; I[k.m++] = base + 2; I[k.m++] = base; I[k.m++] = base + 2; I[k.m++] = base + 3; return this;
  }
  tri(key, a, b, c, col, uv, o) { return this.quad(key, a, b, c, c, col, uv, o); }
  box(key, w, h, d, x, y, z, c, extra) { return this.add(key, boxGeo(w, h, d), Object.assign({ p: [x, y, z], c }, extra)); }
  /** Kenarları yuvarlatılmış kutu (44 üçgen). */
  bev(key, w, h, d, x, y, z, c, b = 0.02, extra) { return this.add(key, bevelBox(w, h, d, b), Object.assign({ p: [x, y, z], c }, extra)); }
  cyl(key, r1, r2, h, x, y, z, c, seg = 10, extra) { return this.add(key, new THREE.CylinderGeometry(r1, r2, h, seg), Object.assign({ p: [x, y, z], c }, extra)); }
  build(mats, parent) {
    const out = {};
    for (const [key, [a, b]] of this.parts) {
      const list = [a, b].filter(Boolean), n = list.reduce((q, c) => q + c.n, 0), m = list.reduce((q, c) => q + c.m, 0), g = new THREE.BufferGeometry(), I = new (n > 65535 ? Uint32Array : Uint16Array)(m);
      const cat = (f, T, w) => { const r = new T(n * w); let at = 0; for (const c of list) { r.set(c[f].subarray(0, c.n * w), at); at += c.n * w; } return r; };
      g.setAttribute("position", new THREE.BufferAttribute(cat("P", Float32Array, 3), 3)); g.setAttribute("normal", new THREE.BufferAttribute(cat("N", Int8Array, 4), 4, true)); g.setAttribute("uv", new THREE.BufferAttribute(cat("U", Float32Array, 2), 2));
      g.setAttribute("color", new THREE.BufferAttribute(cat("C", Uint8Array, 4), 4, true)); g.setAttribute("aLit", new THREE.BufferAttribute(cat("L", Uint8Array, 4), 4, true));
      let at = 0, base = 0; for (const c of list) { for (let i = 0; i < c.m; i++) I[at++] = c.I[i] + base; base += c.n; } g.setIndex(new THREE.BufferAttribute(I, 1));
      g.userData.mirrorCount = a ? a.m : 0; g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, mats[key]); if (!mats[key]) throw new Error("Eksik malzeme: " + key); mesh.matrixAutoUpdate = false; mesh.name = key; parent.add(mesh); out[key] = mesh;
    }
    this.parts.clear(); return out;
  }
}
const GEO = new Map();
const cached = (k, f) => { let g = GEO.get(k); if (!g) GEO.set(k, (g = f())); return g; };
const boxGeo = (w, h, d) => cached(`b${w.toFixed(3)},${h.toFixed(3)},${d.toFixed(3)}`, () => new THREE.BoxGeometry(w, h, d));
/** Pahlı kutu: yüz normalleri düz kalır, kenar şeritleri iki yüz arasında yumuşak döner. */
export function bevelBox(w, h, d, b = 0.02) {
  b = Math.min(b, w / 2.01, h / 2.01, d / 2.01);
  return cached(`v${w.toFixed(3)},${h.toFixed(3)},${d.toFixed(3)},${b.toFixed(3)}`, () => {
    const H = [w / 2, h / 2, d / 2], P = [], N = [], I = [], id = {};
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) for (const a of [-1, 1]) for (const c of [-1, 1]) { const u = (ax + 1) % 3, v = (ax + 2) % 3, p = [0, 0, 0], n = [0, 0, 0], g = [0, 0, 0]; p[ax] = s * H[ax]; p[u] = a * (H[u] - b); p[v] = c * (H[v] - b); n[ax] = s; g[ax] = s; g[u] = a; g[v] = c; id[ax + ":" + g.join()] = P.length / 3; P.push(...p); N.push(...n); }
    const V = (ax, ...g) => id[ax + ":" + g.join()], tri = (a, b, c) => { // yön: yüz normali dışarı baksın
      const q = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], A = q(a), B = q(b), C = q(c), e = B.map((x, i) => x - A[i]), f = C.map((x, i) => x - A[i]), k = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], o = k[0] * (A[0] + B[0] + C[0]) + k[1] * (A[1] + B[1] + C[1]) + k[2] * (A[2] + B[2] + C[2]); o > 0 ? I.push(a, b, c) : I.push(a, c, b); }, quad = (a, b, c, e) => { tri(a, b, c); tri(a, c, e); };
    const G = (ax, s, a, c) => { const g = [0, 0, 0]; g[ax] = s; g[(ax + 1) % 3] = a; g[(ax + 2) % 3] = c; return g; };
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) { quad(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, c]) => V(ax, ...G(ax, s, a, c)))); for (const a of [-1, 1]) { const g1 = G(ax, s, a, -1), g2 = G(ax, s, a, 1), o = (ax + 1) % 3; quad(V(ax, ...g1), V(ax, ...g2), V(o, ...g2), V(o, ...g1)); } }
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(V(0, x, y, z), V(1, x, y, z), V(2, x, y, z));
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(I); return g;
  });
}

/* ── alçak güneş ──
   Binaların güneşe göre gölge yüksekliği bir kez hesaplanıp dokuya yazılır: bir nokta, dokudaki yükseklikten
   yukarıdaysa güneş alır. Böylece gölge haritası ve ışık döngüsü olmadan keskin gün batımı ışığı elde edilir. */
const R = STREET_RECT, RES = 4, SW = (R.x1 - R.x0) * RES, SD = (R.z1 - R.z0) * RES;
export const SUN = {
  uSunMap: { value: null }, uSunRect: { value: new THREE.Vector4(R.x0, R.z0, 1 / (R.x1 - R.x0), 1 / (R.z1 - R.z0)) },
  uSunDir: { value: SUN_DIR.clone() }, uSunCol: { value: new THREE.Color(1, 0.5, 0.235).multiplyScalar(4.6) }, uLamp: { value: 1 }, uAmb: { value: new THREE.Color(0.40, 0.44, 0.58) },
};
/** blockers: { x0, x1, z0, z1, h, slope? } – slope verilirse yükseklik kenardan içeri doğru artar (kırma çatı). */
export function buildSunMap(blockers) {
  const H = new Float32Array(SW * SD), out = new Uint16Array(SW * SD);
  for (const b of blockers) for (let j = Math.max(0, (b.z0 - R.z0) * RES | 0); j < Math.min(SD, (b.z1 - R.z0) * RES); j++) for (let i = Math.max(0, (b.x0 - R.x0) * RES | 0); i < Math.min(SW, (b.x1 - R.x0) * RES); i++) {
    const x = R.x0 + (i + 0.5) / RES, z = R.z0 + (j + 0.5) / RES, e = b.slope ? Math.min(b.axis === "x" ? 99 : x - b.x0, b.axis === "x" ? 99 : b.x1 - x, z - b.z0, b.z1 - z) * b.slope : 0, h = b.h + Math.min(e, b.rise ?? 9); if (h > H[j * SW + i]) H[j * SW + i] = h;
  }
  const d = SUN.uSunDir.value, tan = d.y / Math.abs(d.x), slip = d.z / d.x, drop = tan / RES; // sütun sütun, güneş tarafından (doğu) başlayarak
  for (let i = SW - 1; i >= 0; i--) for (let j = 0; j < SD; j++) {
    let h = H[j * SW + i]; if (i < SW - 1) { const f = Math.max(0, Math.min(SD - 1.001, j + slip)), a = f | 0, t = f - a; h = Math.max(h, H[a * SW + i + 1] * (1 - t) + H[(a + 1) * SW + i + 1] * t - drop); }
    H[j * SW + i] = h; out[j * SW + i] = THREE.DataUtils.toHalfFloat(h);
  }
  const t = new THREE.DataTexture(out, SW, SD, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; if (SUN.uSunMap.value) SUN.uSunMap.value.dispose(); SUN.uSunMap.value = t;
  return (x, z) => { const i = Math.round((x - R.x0) * RES), j = Math.round((z - R.z0) * RES); return i < 0 || j < 0 || i >= SW || j >= SD ? 0 : H[j * SW + i]; };
}
export const SUN_GLSL = `uniform sampler2D uSunMap; uniform vec4 uSunRect; uniform vec3 uSunDir,uSunCol;
float sunVis(vec3 p, vec3 n){ vec2 u=(p.xz+n.xz*.34-uSunRect.xy)*uSunRect.zw; if(u.x<0.||u.y<0.||u.x>.998||u.y>1.) return 1.; if(p.y<-.22) p.y=-.28-p.y; /* sudaki yansıma */ return smoothstep(-.3,.4,p.y+max(n.y,0.)*.3-texture2D(uSunMap,u).r); }`;

// Sokak malzemesi: lambalar köşeye, güneş gölgesi dokuya pişirilir; bu yüzden gölgelendiriciden salonun
// spot/nokta ışık döngüleri çıkarılır ve yerine tek güneş terimi konur (çizim de ilk derleme de hızlanır).
const FLAT_LIGHTS = THREE.ShaderChunk.lights_fragment_begin.replace(/#if \( NUM_(POINT|SPOT|DIR|RECT_AREA)_LIGHTS > 0 \)/g, "#if 0") + `
 vec3 wN=inverseTransformDirection(normal,viewMatrix); float sVis=sunVis(vWp,wN);
 directLight.direction=normalize((viewMatrix*vec4(uSunDir,0.)).xyz); directLight.color=uSunCol*sVis; directLight.visible=true;
 RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
 reflectedLight.directDiffuse+=vLit.rgb*vLit.rgb*${LIT_SCALE.toFixed(1)}*uLamp*material.diffuseColor;
 /*EXTRA*/`;
// Pürüzlü yüzeyde keskin yansıma zaten görünmez: ortam haritası ikinci kez örneklenmez.
const ROUGH_MAPS = THREE.ShaderChunk.lights_fragment_maps.replace("radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );", "radiance += iblIrradiance * RECIPROCAL_PI;");
/** o.matte: yüzey baştan sona pürüzlü (kuru sıva, tuğla, çim). */
export function streetStd(envMap, { matte, ...o } = {}, extra, key) {
  const m = new (o && o.clearcoat ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)(Object.assign({ envMap, envMapIntensity: 1 }, o));
  bakedLight(m, extra, key, matte); return m;
}
/** Işıksız malzeme: köşe rengi karekökle saklandığı için burada açılır. */
export function flatMat(o) {
  const m = new THREE.MeshBasicMaterial(Object.assign({ vertexColors: true }, o)); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <color_vertex>", "#include <color_vertex>\n#ifdef USE_COLOR_ALPHA\n vColor.rgb*=color.rgb;\n#endif"); }; m.customProgramCacheKey = () => "flat2"; return m;
}
/** Var olan bir malzemeyi pişmiş ışık kipine alır; extra kendi shader eklemelerini yapar. */
export function bakedLight(m, extra, key = "", matte = false) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, SUN);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aLit; varying vec4 vLit; varying vec3 vWp;")
      .replace("#include <color_vertex>", "#include <color_vertex>\n#if defined(USE_COLOR_ALPHA)\n vColor.rgb*=color.rgb;\n#endif") // köşe rengi karekökle saklanır
      .replace("#include <fog_vertex>", "#include <fog_vertex>\nvLit=aLit; { vec4 q=vec4(transformed,1.);\n#ifdef USE_INSTANCING\n q=instanceMatrix*q;\n#endif\n vWp=(modelMatrix*q).xyz; }");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec4 vLit; varying vec3 vWp; uniform float uLamp; uniform vec3 uAmb;\n" + SUN_GLSL)
      .replace("#include <lights_fragment_begin>", FLAT_LIGHTS)
      .replace("#include <lights_fragment_maps>", (matte ? ROUGH_MAPS : "#include <lights_fragment_maps>") + "\n iblIrradiance*=vLit.a*uAmb; radiance*=uAmb; radiance*=.25+.75*vLit.a;\n#ifdef USE_CLEARCOAT\n clearcoatRadiance*=uAmb; clearcoatRadiance*=.25+.75*vLit.a;\n#endif");
    if (extra) extra(s);
  };
  m.customProgramCacheKey = () => "baked3" + key + (matte ? "|matte" : "");
  return m;
}
