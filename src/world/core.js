// Dünya modüllerinin ortak yardımcıları: renk, doku, tekrarlanabilir rastgelelik ve geometri birleştirme.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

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

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
/** Malzeme başına tek çizim çağrısı için durağan geometrileri biriktirir. Işık (light) köşe rengine pişirilir. */
export class Batch {
  constructor(light = null) { this.parts = new Map(); this.light = light; }
  /** o: { p:[x,y,z], r:[rx,ry,rz], s:[sx,sy,sz], c:renk kodu, uv:dünya uv ölçeği (m başına), lit:false → ışık pişirme yok } */
  add(key, geo, o = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const n of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(n)) g.deleteAttribute(n);
    g.clearGroups();
    if (o.pre) g.applyMatrix4(o.pre);
    _m.compose(_p.fromArray(o.p || [0, 0, 0]), _q.setFromEuler(_e.set(...(o.r || [0, 0, 0]))), _s.fromArray(o.s || [1, 1, 1]));
    g.applyMatrix4(_m);
    if (o.post) g.applyMatrix4(o.post);
    const P = g.attributes.position, N = g.attributes.normal, n = P.count;
    if (o.uv) {
      const U = g.attributes.uv || new THREE.BufferAttribute(new Float32Array(n * 2), 2), k = o.uv;
      for (let i = 0; i < n; i++) {
        const ax = Math.abs(N.getX(i)), ay = Math.abs(N.getY(i)), az = Math.abs(N.getZ(i));
        if (ay > ax && ay > az) U.setXY(i, P.getX(i) * k, P.getZ(i) * k);
        else if (ax > az) U.setXY(i, P.getZ(i) * k, P.getY(i) * k);
        else U.setXY(i, P.getX(i) * k, P.getY(i) * k);
      }
      g.setAttribute("uv", U);
    } else if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    const col = o.c === undefined ? [1, 1, 1] : lin(o.c).toArray(), C = new Float32Array(n * 3), L = [1, 1, 1];
    for (let i = 0; i < n; i++) {
      if (this.light && o.lit !== false) this.light(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i), L);
      C[i * 3] = col[0] * L[0]; C[i * 3 + 1] = col[1] * L[1]; C[i * 3 + 2] = col[2] * L[2];
    }
    g.setAttribute("color", new THREE.BufferAttribute(C, 3));
    if (!this.parts.has(key)) this.parts.set(key, []);
    this.parts.get(key).push(g);
    return this;
  }
  box(key, w, h, d, x, y, z, c, extra) { return this.add(key, new THREE.BoxGeometry(w, h, d), Object.assign({ p: [x, y, z], c }, extra)); }
  cyl(key, r1, r2, h, x, y, z, c, seg = 10, extra) { return this.add(key, new THREE.CylinderGeometry(r1, r2, h, seg), Object.assign({ p: [x, y, z], c }, extra)); }
  build(mats, parent) {
    const out = {};
    for (const [key, list] of this.parts) {
      const g = mergeGeometries(list, false); list.forEach((q) => q.dispose());
      const mesh = new THREE.Mesh(g, mats[key]); mesh.matrixAutoUpdate = false; mesh.name = key;
      parent.add(mesh); out[key] = mesh;
    }
    this.parts.clear();
    return out;
  }
}

// Sokak malzemesi: doğrudan ışıklar köşe rengine pişirildiği için gölgelendiriciden salonun spot/nokta ışık
// döngüleri çıkarılır (hem çizim hem ilk derleme belirgin hızlanır).
const FLAT_LIGHTS = THREE.ShaderChunk.lights_fragment_begin.replace(/#if \( NUM_(POINT|SPOT|DIR|RECT_AREA)_LIGHTS > 0 \)/g, "#if 0");
export function streetStd(envMap, o) {
  const m = new THREE.MeshStandardMaterial(Object.assign({ envMap, envMapIntensity: 0.35 }, o));
  bakedLight(m); return m;
}
/** Var olan bir malzemeyi pişmiş ışık kipine alır; extra kendi shader eklemelerini yapar. */
export function bakedLight(m, extra, key = "") {
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <lights_fragment_begin>", FLAT_LIGHTS); if (extra) extra(s); };
  m.customProgramCacheKey = () => "baked" + key;
  return m;
}
