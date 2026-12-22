// Salonun dışındaki mahalle: Üsküdar'dan denize inen kısa bir sokak, park, Katkı Apartmanı ve arkadaki çatılar.
// Durağan her şey malzeme başına tek geometridir. Lamba ışığı köşeye, alçak güneşin gölgesi dokuya pişirilir (core.js).
import * as THREE from "three";
import { Batch, clamp, lerp, damp, lin, rng, mkCanvas, mkTex, fitText, noiseCanvas, streetStd, flatMat, buildSunMap, SUN, TAU } from "./core.js";
import { STREET_RECT } from "../shared/world";
import { surface } from "../shared/assets";
import { Builder, Face, faceOf, railTexture, signAtlas, signGeometry, windowMesh } from "./facades.js";
import { makeCar } from "./cars.js";
import { Traffic, BallSim, groundAt, roadHeight, ROAD0, ROAD1, ROAD_Y, TURN, GARAGE, GOAL, CROSSING, STOP_X } from "./traffic.js";
import { resolveCircle, isFree } from "./collision";

export const FACE = 11.36;                       // salon cephesinin dış yüzü (z)
export const SKY = 0x0c1430;
const FAR = 25.4, PARK_X = 13, PARK_Z = 46, PLAZA_X = 20, WEST = -47.2, EAST = STREET_RECT.x1;
const LIMIT_X = 31.5;                            // eski sınır; yeni kod bounds kullanır
const NEAR_LAMPS = [-43, -31, -18, -4.5, 5.5, 17.6], FAR_LAMPS = [-37, -25, -11.5, 11.5, 19.2];
const PARK_LAMPS = [[-6.6, 30.5], [6.6, 30.5], [-6.6, 39], [6.6, 39]];

/* ── pişmiş ışık ── */
function makeBaker() {
  const lights = [], grid = new Map(), C = 4;
  const add = (x, y, z, hex, I, R) => { const c = lin(hex), l = [x, y, z, c.r * I, c.g * I, c.b * I, R * R]; lights.push(l); for (let i = Math.floor((x - R) / C); i <= Math.floor((x + R) / C); i++) for (let j = Math.floor((z - R) / C); j <= Math.floor((z + R) / C); j++) { const k = i * 1000 + j; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(l); } };
  const bake = (x, y, z, nx, ny, nz, out) => {
    let r = 0, g = 0, b = 0; const list = grid.get(Math.floor(x / C) * 1000 + Math.floor(z / C));
    if (list && y < 14) for (const l of list) { const dx = l[0] - x, dy = l[1] - y, dz = l[2] - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > l[6]) continue; const d = Math.sqrt(d2) + 1e-4, c = Math.max(0.05, (dx * nx + dy * ny + dz * nz) / d), w = 1 - d2 / l[6], k = c * w * w / (1 + d2 * 0.35); r += l[3] * k; g += l[4] * k; b += l[5] * k; }
    // ortam gölgesi: sokağın dibi göğün az bir kısmını görür, duvar dibi daha da az
    let a = 1; if (x < 27 && z > FACE - 2 && z < 60) { const open = z > FAR + 1 && Math.abs(x) < PARK_X ? 0.72 : 0.5; a = ny > 0.6 ? open + (1 - open) * clamp(y / 11, 0, 1) : open * 0.82 + (1 - open * 0.82) * clamp(y / 12, 0, 1); if (ny > 0.6 && y < 0.3) { const wall = Math.min(Math.abs(z - FACE), Math.abs(x) > PARK_X ? Math.abs(z - FAR) : 9); a *= 0.6 + 0.4 * clamp(wall / 1.4, 0, 1); } else if (y < 1) a *= 0.72 + 0.28 * clamp(y, 0, 1); }
    out[0] = r; out[1] = g; out[2] = b; out[3] = a;
  };
  return { add, bake };
}
/* ── dokular ── */
function pavingTexture() { // kaldırım karosu: derz, renk farkı, leke
  const [c, x] = mkCanvas(512, 512), r = rng(8); x.fillStyle = "#57534e"; x.fillRect(0, 0, 512, 512);
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const v = r.range(0.84, 1.06) * 205 | 0; x.fillStyle = `rgb(${v},${v - 5},${v - 13})`; x.beginPath(); x.roundRect(i * 64 + 2, j * 64 + 2, 60, 60, 4); x.fill(); x.fillStyle = "rgba(255,255,255,.13)"; x.fillRect(i * 64 + 4, j * 64 + 3, 56, 2); x.fillStyle = "rgba(0,0,0,.16)"; x.fillRect(i * 64 + 4, j * 64 + 59, 56, 2); }
  x.globalAlpha = 0.55; x.globalCompositeOperation = "multiply"; x.drawImage(noiseCanvas(128, { cells: 6, octaves: 4, lo: 90, hi: 255, seed: 14, gain: 0.7 }), 0, 0, 512, 512); return mkTex(c, { repeat: true });
}
function leafTexture() { // dal ucu: gövdeden çıkan sık yapraklar
  const [c, x] = mkCanvas(256, 256), r = rng(6); x.strokeStyle = "#5a4a32"; x.lineWidth = 3; for (let k = 0; k < 7; k++) { x.beginPath(); x.moveTo(128, 128); x.lineTo(128 + Math.cos(k * 0.9) * 90, 128 + Math.sin(k * 0.9) * 90); x.stroke(); }
  for (let i = 0; i < 120; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 106; x.save(); x.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); x.rotate(r() * TAU); const v = r.range(0.62, 1.12); x.fillStyle = `rgb(${190 * v | 0},${208 * v | 0},${140 * v | 0})`; x.beginPath(); x.moveTo(0, -15); x.quadraticCurveTo(11, -3, 0, 16); x.quadraticCurveTo(-11, -3, 0, -15); x.fill(); x.strokeStyle = "rgba(240,250,200,.35)"; x.lineWidth = 1; x.beginPath(); x.moveTo(0, -12); x.lineTo(0, 13); x.stroke(); x.restore(); }
  return mkTex(c, { aniso: 4 });
}
/** Kameraya dönük ışık haleleri: hepsi tek çizim. Sabitler başta, arabalarınki sonda. */
class Glows {
  constructor(max) {
    this.n = 0; const g = new THREE.InstancedBufferGeometry(), P = new THREE.PlaneGeometry(1, 1); g.index = P.index; g.setAttribute("position", P.attributes.position); this.P = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.C = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.P.setUsage(THREE.DynamicDrawUsage); this.C.setUsage(THREE.DynamicDrawUsage); g.setAttribute("aP", this.P); g.setAttribute("aC", this.C); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: "attribute vec4 aP,aC; varying vec2 q; varying vec3 c; void main(){ q=position.xy*2.; c=aC.rgb; vec4 v=modelViewMatrix*vec4(aP.xyz,1.); float d=-v.z; v.xy+=position.xy*vec2(aP.w,aC.w); v.z+=min(.35,d*.2); c*=smoothstep(.15,1.2,d)*exp(-d*.006); gl_Position=projectionMatrix*v; }", fragmentShader: "varying vec2 q; varying vec3 c; void main(){ float d=dot(q,q); if(d>1.) discard; float a=1.-sqrt(d); gl_FragColor=vec4(c*(a*a*.55+pow(a,7.)*1.2),1.); }" })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.name = "glows";
  }
  set(i, x, y, z, w, h, r, g, b) { this.P.setXYZW(i, x, y, z, w); this.C.setXYZW(i, r, g, b, h); }
  add(x, y, z, w, h, hex, k) { const c = lin(hex); this.set(this.n++, x, y, z, w, h, c.r * k, c.g * k, c.b * k); this.mesh.geometry.instanceCount = this.n; }
}
/** Yere yatık, örnekli yumuşak lekeler: araba gölgesi ya da far ışığı. */
function groundDecals(n, light) {
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: light ? THREE.AdditiveBlending : THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, vertexShader: "varying vec2 q; varying float k; void main(){ q=position.xz*2.; k=instanceColor.r; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }", fragmentShader: light ? "varying vec2 q; varying float k; void main(){ float u=q.x*.5+.5, w=abs(q.y)/(.25+.75*u); float a=smoothstep(1.,.0,w)*smoothstep(0.,.12,u)*pow(1.-u,1.6); gl_FragColor=vec4(vec3(1.,.8,.52)*a*k,1.); }" : "varying vec2 q; varying float k; void main(){ vec2 d=max(abs(q)-vec2(.62,.45),0.)/vec2(.38,.55); float a=smoothstep(1.,.0,length(d)); gl_FragColor=vec4(0.,0.,0.,a*k); }" }), n);
  for (let i = 0; i < n; i++) m.setColorAt(i, new THREE.Color(light ? 0.5 : 0.8, 0, 0)); m.frustumCulled = false; m.renderOrder = light ? 1 : 0.5; m.name = light ? "beams" : "carShadows"; return m;
}

export function buildStreet({ scene, quality, envMap, profile, reduceMotion }) {
  const root = new THREE.Group(); root.name = "street"; scene.add(root);
  const solid = new THREE.Group(); root.add(solid);
  const Q = quality.set, r = rng(2024), boxes = [], circles = [], interactives = [], light = makeBaker();
  const block = (x0, x1, z0, z1, h = 30) => boxes.push([x0, x1, z0, z1, h]), post2 = (x, z, rad, h) => circles.push([x, z, rad + 0.18, h]); // rad: gerçek yarıçap
  const world = { boxes, circles, cars: [], extra: [], bounds: { x0: WEST, x1: 400, z0: -60, z1: 200 } };

  /* ── malzemeler ── dokunun ortalama rengi beyaza yaklaştırılır; asıl renk köşeden gelir */
  const std = (o, extra, key) => streetStd(envMap, o, extra, key), tint = (a, b, c) => new THREE.Color(a, b, c), srf = (name, col, o = {}, extra, key) => std(Object.assign({ vertexColors: true, color: col, roughness: 1, ...surface(name) }, o), extra, key);
  const damp1 = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n float wetK=smoothstep(.35,.7,sin(vWp.x*.9+sin(vWp.z*1.3)*1.2)*sin(vWp.z*1.1+vWp.x*.23)*.5+.5)*step(-.3,vWp.y)*step(vWp.y,.1); roughnessFactor*=1.-.72*wetK; diffuseColor.rgb*=1.-.4*wetK;"); };
  const paveT = pavingTexture(), leafT = leafTexture();
  const mats = {
    wall: srf("plaster", tint(2.7, 3.2, 4.6), { matte: true, normalScale: new THREE.Vector2(0.7, 0.7) }), brick: srf("brick", tint(1.5, 1.6, 1.9), { matte: true }), wood: srf("planks", tint(5.6, 7.4, 9.2), { roughness: 0.85 }), roof: srf("roof", tint(1.25, 1.5, 1.7), { matte: true, normalScale: new THREE.Vector2(1.5, 1.5) }),
    stone: srf("concrete", tint(2.1, 2.5, 3.5), { roughness: 1 }, damp1, "damp"), pave: std({ vertexColors: true, map: paveT, bumpMap: paveT, bumpScale: 0.7, roughness: 0.62 }, damp1, "damp"),
    metal: std({ vertexColors: true, metalness: 0.75, roughness: 0.42 }), prop: std({ vertexColors: true, roughness: 0.38 }), emit: flatMat({}), line: srf("concrete", tint(2.6, 3, 4), { transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    grass: srf("grass", tint(0.72, 1.15, 0.8), { matte: true }), canvas: std({ matte: true, vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, normalMap: surface("concrete").normalMap, normalScale: new THREE.Vector2(0.35, 0.35) }),
    net: std({ vertexColors: true, map: railTexture(), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.5 }), leafy: std({ matte: true, vertexColors: true, map: leafT, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8 }), bark: srf("rock", tint(1.6, 1.8, 2), { matte: true }),
  };
  const B = new Batch(light.bake), G = new Batch(light.bake); B.mirror = true; // B: yansıyan ön yüzler · G: gerisi
  const wins = [], signs = [], blockers = [], glows = new Glows(260);
  const mk = (batch) => new Builder({ B: batch, wins, signs, r, blockers }), near = mk(B), aux = mk(G);

  /* ── bina listesi ── ışıklar köşelere pişirildiği için önce dükkân ve sokak lambaları kaydedilir */
  const CREAM = "#e9dfcb", WHITE = "#f1ebdf", GREY = "#b9b4aa", N = { z0: 0.36, z1: FACE, front: "n" }, S = { z0: FAR, z1: 36.4, front: "s" };
  const shop = (name, col, cell, body, awning, style = 0, ink) => ({ name, col, cell, body, awning, style, ink });
  const list = [
    { x0: -49, x1: -43.4, ...N, floors: 3, kind: "plaster", tone: "#c9a27c", trim: CREAM, roof: "gable", party: true, shop: shop("DEPO", "#ffcf8a", 4, "#3d4a44", null), hood: 1 },
    { x0: -43.4, x1: -37.4, ...N, floors: 2, kind: "wood", tone: "#a8b8a4", trim: WHITE, roof: "hip", cumba: [0, 1], cols: 3, shop: shop("FIRIN", "#ffb14a", 6, "#5a3a22", "#a05a28", 2, "#8a3a10") },
    { x0: -37.4, x1: -31.2, ...N, floors: 4, kind: "plaster", tone: "#b98a78", trim: CREAM, roof: "flat", balcony: [1], hood: 2, quoins: true, shop: shop("ÇEYİZCİ", "#ffc9a0", 9, "#4a2f3a", "#7a3a4a") },
    { x0: -31.2, x1: -25, ...N, floors: 3, kind: "brick", tone: "#c69a84", trim: "#d8cfbe", roof: "gable", party: true, hood: 1, balcony: [0], shop: shop("KIRTASİYE", "#ffd8a0", 8, "#28424a", "#2a5a6a", 2, "#1d4a5a") },
    { x0: -25, x1: -19.2, ...N, floors: 2, kind: "wood", tone: "#b7734f", trim: WHITE, roof: "hip", cumba: [1, 1], cols: 3, shop: shop("TERZİ", "#ffd0a0", 9, "#4a3524", "#5a3a5a") },
    { x0: -19.2, x1: -13.2, ...N, floors: 4, kind: "plaster", tone: "#cdb98e", trim: WHITE, roof: "gable", party: true, balcony: [1], hood: 1, shop: shop("ÇİNİCİ", "#a0d8ff", 10, "#1f4458", "#2a5a7a") },
    { x0: -13.2, x1: -6.95, ...N, floors: 3, kind: "wood", tone: "#8d9fae", trim: WHITE, roof: "hip", cumba: [1, 1], cols: 3, shop: shop("ÇAY OCAĞI", "#ffb347", 6, "#5a2f1e", "#8a2a26", 2, "#8a2414") },
    { x0: 6.95, x1: 13, ...N, floors: 3, kind: "plaster", tone: "#c98f7c", trim: CREAM, roof: "gable", party: true, balcony: [1], hood: 2, quoins: true, shop: shop("BÖREKÇİ", "#ffd23f", 6, "#5b3a20", "#a87a28", 2, "#7a3a10") },
    { x0: 13, x1: 19, ...N, floors: 2, kind: "wood", tone: "#c2a55e", trim: WHITE, roof: "hip", cumba: [0, 1], cols: 3, shop: shop("PLAKÇI", "#ff6a6a", 10, "#2a2030", "#4a2a4a", 1) },
    { x0: 19, x1: 25, ...N, floors: 3, kind: "plaster", tone: "#d3bfa6", trim: WHITE, roof: "hip", balcony: [1], hood: 1, sides: { e: "full" }, shop: shop("ÇİÇEKÇİ", "#ffd9a0", 11, "#2f4a38", "#3a6a48") },
    { x0: -49, x1: -43.5, ...S, floors: 3, kind: "brick", tone: "#b98a76", trim: "#d8cfbe", roof: "gable", party: true, hood: 1, shop: shop("NALBUR", "#ffb347", 4, "#4a4036", null) },
    { x0: -43.5, x1: -37.6, ...S, floors: 3, kind: "plaster", tone: "#9fa893", trim: CREAM, roof: "gable", party: true, balcony: [0], shop: shop("OTO TAMİR", "#ffcf8a", 4, "#33404a", null, 2, "#24465a") },
    { x0: -37.6, x1: -31.4, ...S, floors: 2, kind: "wood", tone: "#7f5a48", trim: "#e2d6bf", roof: "hip", cumba: [0, 1], cols: 3, shop: shop("SAHAF", "#ffcf6b", 8, "#3a2a1e", "#4a5a3a") },
    { x0: -31.4, x1: -25.2, ...S, floors: 4, kind: "plaster", tone: "#d8c49a", trim: WHITE, roof: "flat", balcony: [1], hood: 2, quoins: true, shop: shop("MANAV", "#ffe0a0", 11, "#33533a", "#3a7a4a", 2, "#2a5a30") },
    { x0: -25.2, x1: -19, ...S, floors: 3, kind: "plaster", tone: "#b9786a", trim: CREAM, roof: "gable", party: true, balcony: [2], shop: shop("BAKKAL", "#ffe2b0", 4, "#5a2420", "#2a5a4a", 2, "#8a1c1c") },
    { x0: -19, x1: -13, ...S, floors: 3, kind: "wood", tone: "#c8cbb8", trim: WHITE, roof: "hip", cumba: [1, 1], cols: 3, sides: { e: "full" }, shop: shop("BERBER", "#a8e4ff", 5, "#2a3f5a", "#8a6a1e") },
    { x0: 13, x1: 19.4, ...S, floors: 2, kind: "wood", tone: "#a65a44", trim: WHITE, roof: "hip", cumba: [0, 1], cols: 3, sides: { w: "full" }, shop: shop("LOKANTA", "#ffb84a", 6, "#4a2a1c", "#8f2a2a") },
    { x0: 19.4, x1: 26.6, ...S, floors: 4, kind: "plaster", tone: "#e0d2b4", trim: WHITE, roof: "flat", balcony: [1, 2], cols: 4, hood: 1, quoins: true, shop: shop("ECZANE", "#ff5a5a", 7, "#d8d4c8", null, 1) },
    { x0: 26.6, x1: EAST, ...S, floors: 3, kind: "wood", tone: "#b9c4c8", trim: WHITE, roof: "hip", cumba: [1, 2], cols: 4, sides: { e: "full" }, shop: shop("SAHİL KAHVESİ", "#ffc27a", 6, "#4a3222", "#2a4a6a", 2, "#1f3f5a"), sideShop: shop("BALIKÇI", "#ffe2b0", 4, "#2a4a5a", "#2a5a7a", 2, "#1a4a6a") },
  ];
  NEAR_LAMPS.forEach((x) => light.add(x, 4.75, FACE + 2.0, "#ffb869", 8.5, 10)); FAR_LAMPS.forEach((x) => light.add(x, 4.75, 23.5, "#ffb869", 8.5, 10)); PARK_LAMPS.forEach(([x, z]) => light.add(x, 3.0, z, "#ffd9a0", 8, 8));
  for (const b of list) { const s = b.front === "n" ? 1 : -1, zf = b.front === "n" ? b.z1 : b.z0, cx = (b.x0 + b.x1) / 2; light.add(cx, 1.9, zf + s * 1.0, "#ffcf90", 5.5, 5.5); light.add(cx - 1.4, 3.5, zf + s * 0.75, "#ffc27a", 2.2, 3.2); light.add(cx + 1.4, 3.5, zf + s * 0.75, "#ffc27a", 2.2, 3.2); if (b.shop.style === 1) light.add(cx, 3.2, zf + s * 0.9, b.shop.col, 5, 4.5); if (b.sideShop) light.add(b.x1 + 1, 2, (b.z0 + b.z1) / 2, "#ffcf90", 6, 6.5); }
  light.add(-3, 3.2, FACE + 1.2, "#ff3fa4", 4.5, 6.5); light.add(3, 3.2, FACE + 1.2, "#ff3fa4", 4.5, 6.5); light.add(0, 1.6, FACE + 0.9, "#ffc9a8", 5, 5.5); light.add(-52, 3.2, 18.4, "#ffd9a0", 9, 7); light.add(0, 2.6, PARK_Z - 1.4, "#8dffb0", 4, 7);
  for (const b of list) near.building(b);
  // salonun üst katları: alçak ve düz çatılı, tabela ışığı altında
  { near.building({ x0: -6.95, x1: 6.95, z0: -1.7, z1: FACE, front: "n", floors: 2, base: 4.6, kind: "brick", tone: "#c48f78", trim: "#ddd2bf", roof: "flat", cols: 7, hood: 1, balcony: [1, 5], wash: false, ground(F, base) { near.wall(F, 0, F.w, 0, base, "brick", "#c48f78", [[1.35, 12.55, 0.72, 3.32], [6.3, 7.6, 0, 0.72]], 0.1, "#3a3230"); } }); }
  B.bev("metal", 11.5, 1.26, 0.3, 0, 3.94, FACE + 0.16, "#241c2c", 0.05); signs.push({ F: faceOf(-6.95, 6.95, 0, FACE, "n"), u: 6.95, y: 3.93, o: 0.33, w: 10.6, h: 1.02, text: "PROJE SALONU", col: "#ff4fae", style: 1, bg: "#120a18" }); glows.add(0, 3.95, FACE + 0.5, 15, 3.6, "#ff4fae", 0.16);

  /* ── otopark: sokağın batı ucu ── arabalar burada görünmez olur */
  {
    const F = new Face(GARAGE.x, 34, 1, 0, 31), a = 34 - ROAD1, b = 34 - ROAD0, H = 12.2, holes = [[a, b, ROAD_Y, 3.7]], tone = "#a99f8e"; for (let f = 0; f < 3; f++) for (let k = 0; k < 9; k++) { const u = 1.9 + k * 3.4; holes.push([u - 0.6, u + 0.6, 5 + f * 2.5, 6.5 + f * 2.5]); near.win(F, u, 5.75 + f * 2.5, 1.2, 1.5, -0.15, near.home("#4a5158", 2, 0.4)); near.trimWin(F, u, 5 + f * 2.5, 6.5 + f * 2.5, 1.2, "#cfc6b4", 1); }
    near.wall(F, 0, F.w, ROAD_Y, H, "wall", tone, holes, 0.35, "#6a645a"); near.ledge(F, 0, F.w, 4.3, 4.5, 0.1, "#cfc6b4"); near.cornice(F, 0, F.w, H - 0.42, [[0.05, 0], [0.2, 0.2], [0.34, 0.42]], "#cfc6b4"); near.ledge(F, a - 0.4, b + 0.4, 3.7, 4.0, 0.16, "#8f8a80", "stone"); for (const u of [a - 0.4, b]) near.ledge(F, u, u + 0.4, ROAD_Y, 3.7, 0.12, "#8f8a80", "stone");
    signs.push({ F, u: (a + b) / 2, y: 4.86, o: 0.14, w: 5.2, h: 0.65, text: "OTOPARK", col: "#9fd0ff", style: 1, bg: "#0c1a30" }); near.ledge(F, (a + b) / 2 - 2.7, (a + b) / 2 + 2.7, 4.5, 5.22, 0.13, "#1a2438", "metal"); glows.add(GARAGE.x + 0.4, 4.86, 18.4, 7, 2.4, "#6fb0ff", 0.12);
    // içi: loş duvarlar, iki sıra lamba
    const D = "#4c4942", X = GARAGE.x, E = STREET_RECT.x0; G.quad("wall", [E, ROAD_Y, ROAD0], [X, ROAD_Y, ROAD0], [X, 3.7, ROAD0], [E, 3.7, ROAD0], D, 0.3); G.quad("wall", [X, ROAD_Y, ROAD1], [E, ROAD_Y, ROAD1], [E, 3.7, ROAD1], [X, 3.7, ROAD1], D, 0.3); G.quad("wall", [E, 3.7, ROAD0], [X, 3.7, ROAD0], [X, 3.7, ROAD1], [E, 3.7, ROAD1], "#2c2a27", 0.3); G.quad("wall", [E, ROAD_Y, ROAD1], [E, ROAD_Y, ROAD0], [E, 3.7, ROAD0], [E, 3.7, ROAD1], "#15140f", 0.3, { lit: false });
    for (const z of [16.4, 20.4]) for (const x of [-51, -54.5]) G.box("emit", 1.1, 0.05, 0.16, x, 3.62, z, "#ffe2b0", { lit: false });
    near.filler(E, X - 0.36, 3, 34, H, { tone, roof: "flat", faces: "nsw", open: "e" });
    block(-70, GARAGE.x, -20, 80);
  }

  /* ── arka sıralar: yalnız yukarıdan ve denizden görünür ── */
  {
    const T = ["#c9a27c", "#b98a78", "#a8b8a4", "#d8c49a", "#8d9fae", "#cdb98e", "#b9786a", "#c8cbb8", "#a99f8e", "#d3bfa6"], TILE = ["#ffffff", "#e6d2c8", "#ffe8d8", "#d8c4bc"]; let k = 0;
    const row = (x0, x1, z0, z1, axis, lo = 7, hi = 13) => { let x = x0; while (x < x1 - 1) { let w = r.range(5.6, 8); if (x1 - x - w < 4.5) w = x1 - x; const q = r(); aux.filler(x, x + w, z0 + r.range(0, 0.5), z1 - r.range(0, 0.5), r.range(lo, hi), { tone: T[k % 10], key: k % 4 === 3 ? "brick" : "wall", roof: q < 0.24 ? "flat" : q < 0.62 ? "hip" : "gable", axis: r() < 0.7 ? axis : axis === "x" ? "z" : "x", tile: TILE[k % 4] }); k++; x += w; } };
    row(-62, 25, STREET_RECT.z0, -5.2, "x", 7, 12); row(-62, -49.2, -5, 2.6, "z", 7, 10); row(-62, -PARK_X - 0.4, 44, 55, "x"); row(-62, EAST, 62.5, STREET_RECT.z1, "x", 7, 14); row(-62, -49.2, 34.4, 43, "z");
    row(13.4, 26.6, 44, 55, "x", 8, 12); near.B = G; near.building({ x0: 26.6, x1: EAST, z0: 44, z1: 55, front: "s", floors: 3, kind: "plaster", tone: "#c98f7c", trim: CREAM, roof: "gable", balcony: [1], hood: 1, sides: { e: "full" }, base: 3.2 }); near.B = B;
    // bahçeler ve arka sokak
    const gnd = (key, x0, x1, z0, z1, y, c, uv) => G.quad(key, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], c, uv); gnd("grass", -62, -PARK_X, 36.4, 44, -0.05, "#c4c8a8", 0.3); gnd("grass", PARK_X, EAST, 36.4, 44, -0.05, "#c4c8a8", 0.3); gnd("stone", -62, EAST, 55, 62.6, -0.05, "#7c7870", 0.3); gnd("stone", -62, 25, -5.4, 0.4, -0.05, "#8c867c", 0.3); gnd("grass", 25, EAST, STREET_RECT.z0, FACE, -0.03, "#cfd0a8", 0.3); gnd("stone", -62, EAST, STREET_RECT.z0, FACE, -0.5, "#6a665e", 0.3); gnd("stone", -62, EAST, FAR, STREET_RECT.z1, -0.5, "#6a665e", 0.3); // sokağın altı açık: yansıma oradan görünür
    const wallL = (x0, x1, z0, z1, h, key = "stone", c = "#b8b0a2") => { G.box(key, x1 - x0, h, z1 - z0, (x0 + x1) / 2, h / 2 - 0.02, (z0 + z1) / 2, c, { uv: key === "brick" ? 0.6 : 0.4 }); G.box("stone", x1 - x0 + 0.1, 0.09, z1 - z0 + 0.1, (x0 + x1) / 2, h, (z0 + z1) / 2, "#cfc8ba", { uv: 0.4 }); };
    for (const s of [-1, 1]) wallL(s < 0 ? -PARK_X - 0.3 : PARK_X, s < 0 ? -PARK_X : PARK_X + 0.3, 36.4, PARK_Z, 2.5, "brick", "#c0998a"); wallL(EAST - 0.3, EAST, 36.4, 44, 2.3); wallL(EAST - 0.3, EAST, 55, 62.6, 2.3); wallL(-49, 25, -5.35, -5.15, 1.6);
    // köşedeki çay bahçesi: alçak taş duvar ve korkuluk, güneş ve deniz görünür kalır
    wallL(25, EAST, FACE - 0.3, FACE, 0.62); wallL(EAST - 0.3, EAST, STREET_RECT.z0, FACE - 0.3, 0.62); aux.rail(new Face(25, FACE - 0.15, 0, 1, 9), 0, 9, 0.64, 0.62, 0); aux.rail(new Face(EAST - 0.15, FACE - 0.15, 1, 0, 25), 0, 25, 0.64, 0.62, 0);
    for (const [x, z] of [[27.4, 8.2], [30.8, 6.4], [28.4, 3.2], [31.6, 1.4]]) { G.cyl("prop", 0.42, 0.42, 0.035, x, 0.74, z, "#e8e0d0", 16); G.cyl("metal", 0.03, 0.03, 0.72, x, 0.37, z, "#2a2c30", 6); G.cyl("metal", 0.24, 0.26, 0.04, x, 0.02, z, "#2a2c30", 12); for (const a of [0.4, 2.5, 4.6]) { const cx = x + Math.cos(a) * 0.78, cz = z + Math.sin(a) * 0.78; G.bev("wood", 0.4, 0.05, 0.4, cx, 0.45, cz, "#8a5a34", 0.015, { uv: 0.6 }); G.add("wood", BX, { p: [cx + Math.cos(a) * 0.19, 0.7, cz + Math.sin(a) * 0.19], r: [0, -a, 0], s: [0.04, 0.46, 0.4], c: "#8a5a34", uv: 0.6 }); for (const [dx, dz] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]]) G.box("wood", 0.035, 0.44, 0.035, cx + dx, 0.22, cz + dz, "#7a4e2c"); } for (const a of [0.6, 2.9]) { G.cyl("prop", 0.03, 0.022, 0.085, x + Math.cos(a) * 0.2, 0.8, z + Math.sin(a) * 0.2, "#a8481c", 8); G.cyl("prop", 0.055, 0.045, 0.01, x + Math.cos(a) * 0.2, 0.762, z + Math.sin(a) * 0.2, "#f0ece2", 10); } }
  }

  /* ── Katkı Apartmanı: son 26 haftanın her günü bir pencere ── */
  const WEEKS = 26, cal = (profile && profile.contributions) || { total: 0, days: [] }, AZ = PARK_Z, AH = 19.5, KF = new Face(PARK_X, AZ, 0, -1, PARK_X * 2);
  // takvim bugünün haftasında biter: son sütunda bu haftanın geçen günleri durur
  const lastDow = cal.days.length ? new Date(cal.days[cal.days.length - 1][0] + "T00:00:00Z").getUTCDay() : 6, days = cal.days.slice(-(7 * (WEEKS - 1) + lastDow + 1));
  const cmat = new THREE.MeshBasicMaterial(), cells = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.66, 1.3), cmat, WEEKS * 7), o = new THREE.Object3D(), LV = ["#232833", "#1d6b3a", "#29a352", "#48d36a", "#9dffb0"].map((h, i) => lin(h).multiplyScalar(i ? 1 + i * 0.12 : 1)), info = [];
  {
    const holes = [[11.8, 14.2, 0, 2.85]], put = (k, u, y) => { const p = KF.at(u, y, -0.14); o.position.set(...p); o.rotation.y = Math.PI; o.updateMatrix(); cells.setMatrixAt(k, o.matrix); };
    for (let k = 0; k < WEEKS * 7; k++) { const week = k / 7 | 0, dow = k % 7, d = days[k] || null, u = 0.8 + week * 0.976, y = 17.55 - dow * 2.02; info.push(d); put(k, u, y); cells.setColorAt(k, LV[d ? d[2] : 0]); holes.push([u - 0.33, u + 0.33, y - 0.65, y + 0.65]); G.quad("wall", KF.at(u - 0.4, y - 0.67, 0.11), KF.at(u + 0.4, y - 0.67, 0.11), KF.at(u + 0.4, y - 0.65, 0), KF.at(u - 0.4, y - 0.65, 0), "#d8d0c4", 0.3); near.q("wall", KF, u - 0.4, u + 0.4, y - 0.74, y - 0.67, 0.11, "#d8d0c4", 0.3); }
    near.wall(KF, 0, KF.w, 0, AH, "brick", "#a48a8c", holes, 0.15, "#cfc6bc"); near.cornice(KF, 0, KF.w, AH - 0.4, [[0.05, 0], [0.12, 0.12], [0.3, 0.24], [0.4, 0.42]], "#cfc6bc"); near.ledge(KF, 0, KF.w, 3.5, 3.7, 0.12, "#cfc6bc");
    near.win(KF, 13, 1.4, 2.4, 2.8, -0.12, { cell: 1, lit: 0.8, fr: "#2e2126", style: 12, depth: 3.2, col: "#ffd9a0" }); for (const u of [9.6, 7.4, 5.2, 3, 16.4, 18.6, 20.8, 23]) near.win(KF, u, 1.75, 1.3, 1.7, 0.01, near.home("#e0d8ca", 2, 0.5)); for (const s of [-1, 1]) { near.ledge(KF, 13 + s * 1.45 - 0.17, 13 + s * 1.45 + 0.17, 0, 2.95, 0.16, "#cfc6bc", "stone"); G.box("emit", 0.16, 0.34, 0.12, s * 1.45, 2.3, AZ - 0.24, "#ffd28a", { lit: false }); glows.add(s * 1.45, 2.3, AZ - 0.35, 1.2, 1.2, "#ffc070", 0.35); }
    near.ledge(KF, 11.2, 14.8, 2.95, 3.12, 0.95, "#8f8a82", "stone"); G.box("stone", 3.4, 0.14, 0.8, 0, 0.05, AZ - 0.4, "#b8b0a2", { uv: 0.4 });
    signs.push({ F: KF, u: 13, y: 3.62, o: 0.2, w: 7, h: 0.88, text: cal.total ? `${cal.total} KATKI` : "GITHUB", col: "#5dff8f", style: 1 }, { F: KF, u: 13, y: AH + 1.45, o: 0.1, w: 13, h: 1.62, text: "KATKI APARTMANI", col: "#5dff8f", style: 1, bg: "#07110b" }); near.ledge(KF, 9.4, 16.6, 3.12, 4.12, 0.18, "#15181c", "metal"); near.ledge(KF, 6.4, 19.6, AH + 0.58, AH + 2.32, 0.08, "#15181c", "metal", -0.2); for (const u of [8, 13, 18]) G.box("metal", 0.1, 1.2, 0.1, KF.at(u, 0)[0], AH + 0.4, AZ + 0.2, "#30333a"); glows.add(0, AH + 1.45, AZ - 0.4, 18, 5, "#5dff8f", 0.1);
    aux.filler(-PARK_X, PARK_X, AZ + 0.001, 57, AH, { tone: "#a48a8c", key: "brick", roof: "flat", faces: "new", open: "s" });
  }
  cells.computeBoundingSphere(); cells.userData.act = { range: 80, contribution: true, label: (h) => { const d = info[h.instanceId]; if (!d) return "Katkı Apartmanı"; const t = new Date(d[0] + "T00:00:00Z").toLocaleDateString("tr-TR", { day: "numeric", month: "long", timeZone: "UTC" }); return d[1] ? `${t} · ${d[1]} katkı` : `${t} · ışıklar kapalı`; }, color: "#5dff8f", type: "contributions" };
  root.add(cells); interactives.push(cells);

  /* ── zemin ── */
  const plane = (key, x0, x1, z0, z1, y, c, uv, seg = 1.6) => { const n = Math.max(1, Math.ceil((x1 - x0) / seg)), m = Math.max(1, Math.ceil((z1 - z0) / seg)), Y = typeof y === "function" ? y : () => y; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = lerp(x0, x1, i / n), b = lerp(x0, x1, (i + 1) / n), e = lerp(z0, z1, j / m), f = lerp(z0, z1, (j + 1) / m); G.quad(key, [a, Y(a), f], [b, Y(b), f], [b, Y(b), e], [a, Y(a), e], c, uv); } };
  plane("pave", GARAGE.x, PLAZA_X, FACE, ROAD0 - 0.12, 0, "#a39d94", 0.42); plane("pave", GARAGE.x, PLAZA_X, ROAD1 + 0.12, FAR, 0, "#a39d94", 0.42);
  for (const [z, s] of [[ROAD0, 1], [ROAD1, -1]]) for (let x = GARAGE.x, k = 0; x < PLAZA_X - 0.01; x += 1.2, k++) { const w = Math.min(1.18, PLAZA_X - x), c = k % 3 ? "#b9b2a6" : "#a8a197"; G.quad("stone", ...(s > 0 ? [[x, 0.012, z + 0.02], [x + w, 0.012, z + 0.02], [x + w, 0.012, z - 0.14], [x, 0.012, z - 0.14]] : [[x, 0.012, z + 0.14], [x + w, 0.012, z + 0.14], [x + w, 0.012, z - 0.02], [x, 0.012, z - 0.02]]), c, 0.4); const p = [[x, ROAD_Y - 0.02, z + s * 0.06], [x + w, ROAD_Y - 0.02, z + s * 0.06], [x + w, 0.012, z + s * 0.02], [x, 0.012, z + s * 0.02]]; if (s < 0) p.reverse(); G.quad("stone", ...p, c, 0.4); }
  // ıslak yol: su birikintisi yarı saydamdır, altından ters çizilmiş sokak ve gökyüzü görünür
  const pN = mkTex(noiseCanvas(256, { cells: 5, octaves: 4, seed: 31 }), { repeat: true, srgb: false }), uMir = { value: Q.mirror ? 1 : 0 };
  const wet = (s) => {
    s.uniforms.uP = { value: pN }; s.uniforms.uMir = uMir;
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uP; uniform float uMir;")
      .replace("#include <map_fragment>", "#include <map_fragment>\n float pn=texture2D(uP,vWp.xz*vec2(.05,.1)).r*.72+texture2D(uP,vWp.xz*.23).r*.28; pn+=.05*(exp(-pow((vWp.z-14.7)*2.,2.))+exp(-pow((vWp.z-22.1)*2.,2.)))*step(vWp.x,20.); float pud=smoothstep(.535,.6,pn+(texture2D(map,vWp.xz*.9).g-.5)*-.16), dmp=smoothstep(.3,.53,pn); vec3 vv=normalize(cameraPosition-vWp); float fre=pow(1.-vv.y,3.2); diffuseColor.rgb*=mix(mix(1.,.62,dmp),.3,pud); diffuseColor.a=1.-uMir*mix(.3*fre*dmp,.2+.66*fre,pud);")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=mix(mix(.72,.34,dmp),.07,pud);").replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n normal=normalize(mix(normal,nonPerturbedNormal,.35*dmp+.6*pud));")
      .replace("radiance*=.25+.75*vLit.a;", "radiance*=(.2+.6*vLit.a)*(1.-pud*uMir);");
  };
  const RG = new Batch(light.bake), roadPlane = (key, x0, x1, z0, z1, y, c, uv) => { const n = Math.ceil((x1 - x0) / 1.1), m = Math.ceil((z1 - z0) / 1.1); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = lerp(x0, x1, i / n), b = lerp(x0, x1, (i + 1) / n), e = lerp(z0, z1, j / m), f = lerp(z0, z1, (j + 1) / m); RG.quad(key, [a, y(a), f], [b, y(b), f], [b, y(b), e], [a, y(a), e], c, uv); } };
  roadPlane("asphalt", STREET_RECT.x0, PLAZA_X, ROAD0, ROAD1, roadHeight, "#c4c4c8", 0.28); roadPlane("cobble", PLAZA_X, EAST, FACE, FAR, () => 0, "#c0b8ac", 0.36);
  const wetO = { transparent: true, envMapIntensity: 1 }, roadMs = RG.build({ asphalt: srf("asphalt", tint(1.5, 1.5, 1.62), wetO, wet, "road"), cobble: srf("cobble", tint(1.35, 1.5, 2.1), wetO, wet, "road") }, root); for (const k in roadMs) roadMs[k].renderOrder = -1;
  const skyPool = new THREE.Mesh(new THREE.PlaneGeometry(EAST - GARAGE.x, FAR - FACE).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ envMap, metalness: 1, roughness: 0.04, color: new THREE.Color(0.42, 0.45, 0.56), depthWrite: false })); skyPool.position.set((EAST + GARAGE.x) / 2, -0.32, (FAR + FACE) / 2); skyPool.renderOrder = -4; skyPool.name = "skyPool"; if (Q.mirror) root.add(skyPool);
  const ln = (x0, x1, z0, z1, y = 0.004, c = "#d8d4c4") => plane("line", x0, x1, z0, z1, y, c, 0.6, 2);
  for (let x = GARAGE.x + 1; x < 15; x += 4.4) if (Math.abs(x + 1 - CROSSING.x) > 3) ln(x, x + 2.2, 19.18, 19.31, ROAD_Y + 0.004); for (let k = 0; k < 9; k++) ln(CROSSING.x - 1.4, CROSSING.x + 1.4, 14.75 + k * 0.84, 15.2 + k * 0.84, ROAD_Y + 0.004); for (const [x, z0, z1] of [[-2.5, 19.5, 22.2], [2.5, 16.6, 19]]) ln(x - 0.15, x + 0.15, z0, z1, ROAD_Y + 0.004);
  for (let x = -30.6; x < 13.5; x += 5.3) if (x < -3 || x > 4) ln(x, x + 0.1, 14.5, 16.5, ROAD_Y + 0.004); // park yerleri
  for (const [x, z] of [[-6.5, 19.9], [8.6, 18.6], [-27, 17.2]]) { G.add("metal", new THREE.CylinderGeometry(0.34, 0.34, 0.012, 20), { p: [x, ROAD_Y + 0.004, z], c: "#5a5652" }); G.add("metal", new THREE.TorusGeometry(0.35, 0.02, 4, 22), { p: [x, ROAD_Y + 0.006, z], r: [Math.PI / 2, 0, 0], c: "#3a3836" }); for (let k = -3; k <= 3; k++) G.box("metal", 0.5 * Math.sqrt(1 - (k / 4) ** 2), 0.008, 0.03, x, ROAD_Y + 0.012, z + k * 0.08, "#45423f"); } // rögar kapağı
  for (const [x, z] of [[-9, 14.6], [6.6, 14.6], [-22, 22.2], [4.2, 22.2], [-34, 14.6]]) { G.box("metal", 0.62, 0.02, 0.34, x, ROAD_Y + 0.003, z, "#1c1b1a"); for (let k = 0; k < 7; k++) G.box("metal", 0.035, 0.026, 0.32, x - 0.26 + k * 0.087, ROAD_Y + 0.008, z, "#6a6661"); } // ızgara
  // dönüş alanı: taş çember, göbek, babalar
  G.add("stone", new THREE.RingGeometry(TURN.apron - 0.18, TURN.apron, 56).rotateX(-Math.PI / 2), { p: [TURN.x, 0.006, TURN.z], c: "#cfc8ba", uv: 0.4 }); G.cyl("stone", TURN.island, TURN.island + 0.04, 0.16, TURN.x, 0.08, TURN.z, "#c0b8aa", 30, { uv: 0.4 }); G.cyl("grass", TURN.island - 0.2, TURN.island - 0.2, 0.02, TURN.x, 0.165, TURN.z, "#b8c090", 24, { uv: 0.4 }); post2(TURN.x, TURN.z, TURN.island, 0.2);
  for (let k = 0; k < 16; k++) { const a = k * 2.4, d = 0.25 + (k % 5) * 0.26; aux.pot([TURN.x + Math.cos(a) * d, 0.02, TURN.z + Math.sin(a) * d], 1.1); }
  G.cyl("metal", 0.035, 0.045, 2.5, TURN.x, 1.3, TURN.z, "#3a3d44", 8); G.cyl("prop", 0.32, 0.32, 0.03, TURN.x - 0.03, 2.3, TURN.z, "#1d4fa0", 22, { r: [0, 0, Math.PI / 2] }); G.add("prop", new THREE.TorusGeometry(0.19, 0.022, 5, 20, 4.6), { p: [TURN.x - 0.055, 2.3, TURN.z], r: [0, -Math.PI / 2, 0], c: "#f4f4f0" }); // zorunlu dönüş levhası
  const bollard = (x, z) => { G.cyl("metal", 0.07, 0.085, 0.82, x, 0.41, z, "#2b2f36", 8); G.add("metal", new THREE.SphereGeometry(0.085, 8, 3, 0, TAU, 0, 1.6), { p: [x, 0.84, z], c: "#2b2f36" }); G.cyl("prop", 0.078, 0.078, 0.07, x, 0.66, z, "#d8d2c2", 8); post2(x, z, 0.085, 0.95); };
  for (let z = FACE + 1.1; z < FAR - 0.6; z += 1.62) bollard(33.1, z); for (const s of [-1, 1]) for (let k = 1; k < 5; k++) { const a = s * (0.86 + k * 0.17); bollard(TURN.x + Math.cos(a) * (TURN.apron + 0.35), TURN.z + Math.sin(a) * (TURN.apron + 0.35)); }

  /* ── park ── */
  const PIT = { x: 4.6, z0: 30.9, z1: 43.2 };
  plane("grass", -PARK_X, PARK_X, FAR, PARK_Z, -0.03, "#b4bc90", 0.3); plane("pave", -1.3, 1.3, FAR, 29, -0.012, "#a59c8c", 0.42); plane("pave", -7.7, 7.7, 28.6, 30.2, -0.012, "#a59c8c", 0.42); for (const s of [-1, 1]) plane("pave", s > 0 ? 6.1 : -7.7, s > 0 ? 7.7 : -6.1, 30.2, 43.4, -0.012, "#a59c8c", 0.42);
  plane("grass", -PIT.x, PIT.x, PIT.z0, PIT.z1, -0.008, "#8fb060", 0.42); { const c = "#e8e8e0", x = PIT.x - 0.1; for (const z of [PIT.z0 + 0.1, 37.05, PIT.z1 - 0.1]) ln(-x, x, z - 0.04, z + 0.04, 0.001, c); for (const s of [-1, 1]) ln(s * x - 0.04, s * x + 0.04, PIT.z0, PIT.z1, 0.001, c); G.add("line", new THREE.RingGeometry(1.2, 1.28, 40).rotateX(-Math.PI / 2), { p: [0, 0.001, 37.05], c }); ln(-2.4, 2.4, 41.2, 41.28, 0.001, c); for (const s of [-1, 1]) ln(s * 2.4 - 0.04, s * 2.4 + 0.04, 41.2, PIT.z1 - 0.1, 0.001, c); }
  for (const s of [-1, 1]) { G.cyl("prop", 0.045, 0.045, GOAL.h, s * GOAL.w, GOAL.h / 2, GOAL.z, "#f0f0ea", 10); G.add("metal", new THREE.CylinderGeometry(0.018, 0.018, 1.74, 6), { p: [s * GOAL.w, GOAL.h / 2, GOAL.z + GOAL.depth * 0.72], r: [-0.27, 0, 0], c: "#9a9da3" }); G.box("metal", 0.03, 0.03, GOAL.depth * 0.45, s * GOAL.w, GOAL.h, GOAL.z + GOAL.depth * 0.22, "#9a9da3"); post2(s * GOAL.w, GOAL.z, 0.06, GOAL.h); }
  G.cyl("prop", 0.045, 0.045, GOAL.w * 2 + 0.09, 0, GOAL.h, GOAL.z, "#f0f0ea", 10, { r: [0, 0, Math.PI / 2] });
  { const [c, x] = mkCanvas(64, 64); x.strokeStyle = "#fff"; x.lineWidth = 5; x.strokeRect(0, 0, 64, 64); const t = mkTex(c, { repeat: true }), N0 = new Batch(light.bake), w = GOAL.w, z0 = GOAL.z, z1 = GOAL.z + GOAL.depth * 0.45, z2 = GOAL.z + GOAL.depth, h = GOAL.h, q = (a, b, e, f, uv) => N0.quad("mesh", a, b, e, f, "#c8c8c4", uv); q([-w, 0, z2], [w, 0, z2], [w, h, z1], [-w, h, z1], [0, 0, 24, 0, 24, 14, 0, 14]); q([-w, h, z0], [w, h, z0], [w, h, z1], [-w, h, z1], [0, 0, 24, 0, 24, 3, 0, 3]); for (const s of [-1, 1]) q([s * w, 0, z0], [s * w, 0, z2], [s * w, h, z1], [s * w, h, z0], [0, 0, 7, 0, 3, 14, 0, 14]); N0.build({ mesh: std({ vertexColors: true, map: t, transparent: true, alphaTest: 0.12, opacity: 0.85, side: THREE.DoubleSide, roughness: 1, depthWrite: false }) }, root); }
  // çit: budanmış gövde, üstünde yaprak kartları
  const cards = [];
  const hedge = (x0, x1, z) => { const w = x1 - x0; G.bev("grass", w, 0.74, 0.5, (x0 + x1) / 2, 0.37, z, "#5a6a38", 0.1, { uv: 0.9 }); for (let k = 0; k < w * 26; k++) { const u = r(), a = r.range(-0.2, Math.PI + 0.2), n = [0, Math.max(0.1, Math.sin(a)), Math.cos(a)]; cards.push([[lerp(x0, x1, u), 0.34 + Math.max(0, Math.sin(a)) * 0.42, z + Math.cos(a) * 0.27], n, r.range(0.28, 0.42), [0.1, 0.16, 0.06]]); } for (const s of [-1, 1]) for (let k = 0; k < 16; k++) cards.push([[(s < 0 ? x0 : x1) + s * 0.03, r.range(0.1, 0.74), z + r.range(-0.24, 0.24)], [s * 0.9, 0.4, 0], r.range(0.28, 0.4), [0.1, 0.16, 0.06]]); block(x0 - 0.05, x1 + 0.05, z - 0.3, z + 0.3, 0.8); };
  hedge(-12.9, -2.3, FAR + 0.5); hedge(2.3, 12.9, FAR + 0.5);
  // bank: ayağı döküm, oturma tahtaları pahlı
  const bench = (x, z, ry) => { const c = Math.cos(ry), s = Math.sin(ry), post = new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z); for (let k = 0; k < 4; k++) G.bev("wood", 1.75, 0.04, 0.1, 0, 0.45, -0.17 + k * 0.122, "#9a6236", 0.012, { post, uv: 0.7, rot: true }); for (let k = 0; k < 3; k++) G.bev("wood", 1.75, 0.105, 0.032, 0, 0.6 + k * 0.135, -0.255 - k * 0.032, "#9a6236", 0.012, { post, r: [-0.22, 0, 0], uv: 0.7 }); for (const q of [-0.72, 0.72]) { G.box("metal", 0.06, 0.05, 0.5, q, 0.41, 0, "#25282e", { post }); G.box("metal", 0.06, 0.42, 0.06, q, 0.2, 0.19, "#25282e", { post, r: [0.12, 0, 0] }); G.box("metal", 0.06, 0.42, 0.06, q, 0.2, -0.2, "#25282e", { post, r: [-0.2, 0, 0] }); G.box("metal", 0.06, 0.55, 0.05, q, 0.68, -0.28, "#25282e", { post, r: [-0.22, 0, 0] }); G.box("metal", 0.07, 0.035, 0.42, q, 0.66, 0.0, "#25282e", { post }); G.box("metal", 0.05, 0.22, 0.04, q, 0.55, 0.18, "#25282e", { post }); }
    const hx = Math.abs(c) > 0.5 ? 0.9 : 0.34, hz = Math.abs(c) > 0.5 ? 0.34 : 0.9; block(x - hx, x + hx, z - hz, z + hz, 0.9);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1, 0.7), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(x, 0.5, z); hit.rotation.y = ry; hit.userData.act = { type: "bench", range: 3.5, label: "Bank · otur", color: "#ffb347", pos: new THREE.Vector3(x + s * 0.05, 1.12, z + c * 0.05), look: new THREE.Vector3(x + s * 6, 1.3, z + c * 6) }; root.add(hit); interactives.push(hit); };
  bench(-8.6, 32.6, Math.PI / 2); bench(8.6, 32.6, -Math.PI / 2); bench(-8.6, 37, Math.PI / 2); bench(8.6, 37, -Math.PI / 2); bench(-10.6, FACE + 0.42, 0); bench(31.6, FACE + 0.75, Math.PI / 2); bench(31.6, FAR - 0.95, Math.PI / 2); // son ikisi denize bakar

  /* ── lambalar ── */
  const lamp = (x, z, dir) => { B.cyl("metal", 0.05, 0.08, 4.4, x, 2.4, z, "#2a2e36", 9); B.cyl("metal", 0.1, 0.15, 0.45, x, 0.22, z, "#2a2e36", 10); B.cyl("metal", 0.11, 0.11, 0.05, x, 0.5, z, "#2a2e36", 10); B.add("metal", new THREE.TorusGeometry(0.55, 0.03, 5, 9, Math.PI / 2), { p: [x, 4.35, z + dir * 0.55], r: [0, dir > 0 ? Math.PI / 2 : -Math.PI / 2, 0], c: "#2a2e36" }); B.cyl("metal", 0.05, 0.24, 0.16, x, 4.93, z + dir * 0.75, "#2a2e36", 12); B.add("emit", new THREE.SphereGeometry(0.15, 10, 6, 0, TAU, Math.PI / 2, Math.PI / 2), { p: [x, 4.86, z + dir * 0.75], c: "#ffd9a0", lit: false }); G.box("metal", 0.04, 0.03, 0.7, x, 3.7, z + dir * 0.28, "#2a2e36"); glows.add(x, 4.8, z + dir * 0.75, 2.6, 2.6, "#ffb766", 0.75); post2(x, z, 0.15, 5); };
  NEAR_LAMPS.forEach((x) => lamp(x, 14.0, -1)); FAR_LAMPS.forEach((x) => lamp(x, 22.8, 1));
  PARK_LAMPS.forEach(([x, z]) => { B.cyl("metal", 0.035, 0.06, 2.8, x, 1.42, z, "#26302a", 8); B.cyl("metal", 0.09, 0.13, 0.3, x, 0.15, z, "#26302a", 9); B.add("emit", new THREE.CylinderGeometry(0.14, 0.09, 0.34, 6), { p: [x, 3.0, z], c: "#ffe0ae", lit: false }); B.cyl("metal", 0.03, 0.21, 0.16, x, 3.25, z, "#26302a", 6); B.cyl("metal", 0.1, 0.05, 0.08, x, 2.8, z, "#26302a", 6); glows.add(x, 3, z, 2, 2, "#ffc27a", 0.7); post2(x, z, 0.12, 3); });

  /* ── ağaçlar ── */
  const tree = (x, z, h, R, tone, solidT = true, k = 1) => {
    const lean = r.range(-0.2, 0.2), top = new THREE.Vector3(x + lean, h * 0.6, z + r.range(-0.2, 0.2)), BT = solidT ? B : G;
    const tub = (cv, r0, r1, seg, side = 6) => { const g = new THREE.TubeGeometry(cv, seg, 1, side), P = g.attributes.position, c = new THREE.Vector3(); for (let i = 0; i <= seg; i++) { cv.getPointAt(i / seg, c); const q0 = lerp(r0, r1, i / seg) * (i === 0 && r0 > 0.08 ? 1.7 : 1); for (let j = 0; j <= side; j++) { const q = i * (side + 1) + j; P.setXYZ(q, c.x + (P.getX(q) - c.x) * q0, c.y + (P.getY(q) - c.y) * q0, c.z + (P.getZ(q) - c.z) * q0); } } g.computeVertexNormals(); const U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getY(i) * 0.5, U.getX(i) * h * 0.4); return g; };
    BT.add("bark", tub(new THREE.CatmullRomCurve3([new THREE.Vector3(x, -0.1, z), new THREE.Vector3(x + lean * 0.2, h * 0.12, z), new THREE.Vector3(x + lean * 0.4 + 0.07, h * 0.36, z), top]), h * 0.034, h * 0.018, k < 1 ? 3 : 7, k < 1 ? 5 : 8), { c: "#8a7460" });
    const blobs = [], nb = k < 1 ? 5 : 8; for (let i = 0; i < nb; i++) { const a = i / nb * TAU + r() * 0.6, up = r.range(0.66, 0.95), e = new THREE.Vector3(top.x + Math.cos(a) * R * 0.62, h * up, top.z + Math.sin(a) * R * 0.62); if (k >= 1) BT.add("bark", tub(new THREE.QuadraticBezierCurve3(top.clone().setY(h * r.range(0.42, 0.58)), new THREE.Vector3(lerp(top.x, e.x, 0.4), e.y * 0.85, lerp(top.z, e.z, 0.4)), e), h * 0.012, h * 0.003, 3, 4), { c: "#7a6652" }); blobs.push([e, R * r.range(0.4, 0.56)]); } blobs.push([new THREE.Vector3(top.x, h * 0.95, top.z), R * 0.62]);
    const n = Math.round(R * (k < 1 ? 40 : 98) * (0.5 + 0.5 * Q.leaves)), cy = h * 0.74; for (let i = 0; i < n; i++) { const [c, br] = blobs[i % blobs.length], u = r() * 2 - 1, a = r() * TAU, q = Math.cbrt(r.range(0.35, 1)) * br, s = Math.sqrt(1 - u * u), p = [c.x + Math.cos(a) * s * q, c.y + u * q * 0.8, c.z + Math.sin(a) * s * q], nn = [p[0] - top.x, (p[1] - cy) * 1.2 + 0.25, p[2] - top.z], l = Math.hypot(...nn), inner = clamp(l / R, 0.25, 1), v = r.range(0.7, 1.15) * (0.4 + 0.6 * inner); cards.push([p, nn.map((q1) => q1 / l), r.range(0.62, 0.95) * (R / 2.1) * (k < 1 ? 1.5 : 1), tone.map((t) => t * v)]); }
    if (solidT) post2(x, z, 0.2, 9);
  };
  const GREEN = [0.13, 0.2, 0.07], OLIVE = [0.17, 0.2, 0.1], GOLD = [0.42, 0.25, 0.06], RUST = [0.4, 0.15, 0.05];
  tree(-10.8, 34.8, 6.6, 2.5, GREEN); tree(10.9, 34.8, 6.2, 2.4, GOLD); tree(-10.4, 41, 7.4, 2.8, RUST); tree(10.4, 41.2, 7.2, 2.8, GREEN); tree(-10.8, 28.1, 5.2, 1.9, GOLD); tree(10.9, 27.9, 5.4, 1.9, GREEN);
  for (const [x, z, c] of [[-37, 13.65, GREEN], [-24.4, 13.65, GOLD], [-8.4, 13.65, GREEN], [11.4, 13.65, GOLD], [-31, 23.1, RUST], [-16.5, 23.1, GREEN], [15, 23.1, GOLD]]) { tree(x, z, 4.9, 1.5, c); G.bev("stone", 1.1, 0.05, 1.1, x, 0.015, z, "#8a8278", 0.02, { uv: 0.4 }); G.box("grass", 0.86, 0.02, 0.86, x, 0.045, z, "#5a4a38", { uv: 0.5 }); }
  for (const [x, z] of [[-58, 40], [-45, 40.2], [-34, 39.8], [-24, 40.6], [-17, 39.6], [18, 40], [28, 40.4], [-40, -2.6], [-20, -2.4], [12, -2.6]]) tree(x, z, r.range(5, 7), 2.3, r.pick([GREEN, OLIVE, GREEN, RUST]), false, 0.5); tree(32.2, -5, 3.4, 1.4, OLIVE, false, 0.5); tree(27, -9, 3.6, 1.5, OLIVE, false, 0.5);
  const wind = { value: 0 };
  const leafM = std({ map: leafT, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.75 }, (s) => {
    s.uniforms.uT = wind; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT; attribute vec3 aN;").replace("#include <begin_vertex>", "vec3 transformed=position; vec3 ip=vec3(instanceMatrix[3]); transformed.xy+=vec2(sin(uT*1.3+ip.x*1.7+ip.y),cos(uT*1.1+ip.z*2.))*.05;").replace("#include <defaultnormal_vertex>", "#include <defaultnormal_vertex>\n transformedNormal=normalMatrix*aN;");
    s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n normal*=faceDirection; nonPerturbedNormal=normal;").replace("/*EXTRA*/", "reflectedLight.directDiffuse+=uSunCol*sVis*material.diffuseColor*vec3(1.,1.05,.6)*(.1+1.5*pow(max(dot(-geometryViewDir,directLight.direction),0.),5.))*.6;");
  }, "leaf");
  const leafN = cards.length, leafG = new THREE.PlaneGeometry(1, 1), aN = new Float32Array(leafN * 3), aL = new Uint8Array(leafN * 4), leafMesh = new THREE.InstancedMesh(leafG, leafM, leafN), tc = new THREE.Color(), Lc = [0, 0, 0, 1];
  for (let i = leafN - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [cards[i], cards[j]] = [cards[j], cards[i]]; } // sayı azaltılınca her ağaç eşit seyrelsin
  cards.forEach(([p, n, s, c], i) => { o.position.set(...p); o.rotation.set(r() * TAU, r() * TAU, r() * TAU); o.scale.setScalar(s); o.updateMatrix(); leafMesh.setMatrixAt(i, o.matrix); leafMesh.setColorAt(i, tc.setRGB(c[0] * 1.6, c[1] * 1.6, c[2] * 1.6)); aN.set(n, i * 3); light.bake(...p, 0, -0.5, 0, Lc); for (let k = 0; k < 3; k++) aL[i * 4 + k] = Math.min(255, Math.sqrt(Lc[k] / 3) * 255 * 0.8); aL[i * 4 + 3] = 150 + 90 * clamp(n[1], 0, 1); });
  o.scale.setScalar(1); leafG.setAttribute("aN", new THREE.InstancedBufferAttribute(aN, 3)); leafG.setAttribute("aLit", new THREE.InstancedBufferAttribute(aL, 4, true)); leafMesh.frustumCulled = false; leafMesh.name = "leaves"; solid.add(leafMesh);
  // çimen tutamları
  let grass = null;
  if (Q.grass) {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-0.013, 0, 0, 0.013, 0, 0, 0, 0.17, 0.03], 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    const gm = std({ side: THREE.DoubleSide, roughness: 0.9 }, (s) => { s.uniforms.uT = wind; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT;").replace("#include <begin_vertex>", "vec3 transformed=position; vec3 ip=vec3(instanceMatrix[3]); transformed.x+=position.y*position.y*6.*sin(uT*1.6+ip.x*.9+ip.z*.7)*.35;"); s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n normal*=faceDirection;"); }, "blade");
    grass = new THREE.InstancedMesh(g, gm, Q.grass); const gl = new Uint8Array(Q.grass * 4); let i = 0;
    while (i < Q.grass) { const x = r.range(-12.8, 12.8), z = r.range(FAR + 0.9, PARK_Z - 0.2); if ((Math.abs(x) < PIT.x + 0.1 && z > PIT.z0 - 0.1 && z < PIT.z1) || (Math.abs(x) < 1.4 && z < 30) || (z > 28.5 && z < 30.3 && Math.abs(x) < 7.8) || (Math.abs(Math.abs(x) - 6.9) < 0.9 && z > 28.5 && z < 43.5)) continue; o.position.set(x, -0.03, z); o.rotation.set(r.range(-0.4, 0.4), r() * TAU, 0); o.scale.set(1.3, r.range(0.5, 1.2), 1); o.updateMatrix(); grass.setMatrixAt(i, o.matrix); light.bake(x, 0, z, 0, 1, 0, Lc); const v = r.range(0.7, 1.25); grass.setColorAt(i, tc.setRGB(0.2 * v, 0.25 * v, 0.08 * v)); for (let k = 0; k < 3; k++) gl[i * 4 + k] = Math.min(255, Math.sqrt(Lc[k] / 3) * 255); gl[i * 4 + 3] = Lc[3] * 255; i++; }
    g.setAttribute("aLit", new THREE.InstancedBufferAttribute(gl, 4, true)); o.scale.set(1, 1, 1); grass.computeBoundingSphere(); grass.name = "grassBlades"; root.add(grass);
  }

  /* ── kaldırımdaki eşyalar ── */
  const act = (w, h, d, x, y, z, a) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false })); m.position.set(x, y, z); m.userData.act = Object.assign({ range: 4.5 }, a); root.add(m); interactives.push(m); return m; };
  const poster = (w, h, W, H, draw, x, y, z, ry, glow = 1) => { const [c, q] = mkCanvas(W, H), t = mkTex(c); draw(q, W, H); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t })); m.material.color.setScalar(glow); m.position.set(x, y, z); m.rotation.y = ry; root.add(m); return { m, redraw(d) { d(q, W, H); t.needsUpdate = true; } }; };
  // gazoz otomatı
  const VX = 6.3, VZ = FACE + 0.4;
  G.bev("prop", 0.98, 1.86, 0.72, VX, 0.96, VZ, "#b3202a", 0.05); G.bev("prop", 0.9, 0.06, 0.62, VX, 0.04, VZ, "#1a1b1f", 0.01); G.bev("metal", 0.9, 0.05, 0.05, VX, 1.83, VZ + 0.35, "#c8ccd2", 0.015); G.bev("prop", 0.58, 0.16, 0.05, VX - 0.12, 0.26, VZ + 0.355, "#0c0d10", 0.02); G.bev("metal", 0.6, 0.02, 0.07, VX - 0.12, 0.35, VZ + 0.37, "#9a9ea6", 0.008); block(VX - 0.5, VX + 0.5, FACE, VZ + 0.38, 1.9);
  poster(0.84, 1.66, 420, 830, VEND_DRAW, VX, 0.98, VZ + 0.363, 0, 0.85); glows.add(VX, 1.2, VZ + 0.6, 2.2, 2.6, "#ffb0a0", 0.12); act(1, 1.9, 0.8, VX, 0.95, VZ, { type: "vending", label: "Gazoz otomatı · jeton at", color: "#ff5c5c", drop: new THREE.Vector3(VX - 0.05, 0.2, VZ + 0.44) });
  // profil panosu
  const BXX = -6.26; G.bev("metal", 1.18, 1.78, 0.12, BXX, 1.62, FACE + 0.06, "#3a3e48", 0.03); const board = poster(1.02, 1.6, 640, 1004, () => {}, BXX, 1.62, FACE + 0.126, 0, 0.85); act(1.2, 1.8, 0.3, BXX, 1.62, FACE + 0.15, { type: "profile", label: "Erkan Göçmen · GitHub panosu", color: "#8fd8ff" });
  // telefon kulübesi
  const PX = 9.4, PZ = FACE + 0.66, red = "#b01c22";
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) G.bev("prop", 0.1, 2.3, 0.1, PX + a * 0.42, 1.17, PZ + b * 0.42, red, 0.02); G.bev("prop", 1.04, 0.26, 1.04, PX, 2.42, PZ, red, 0.04); G.add("prop", new THREE.SphereGeometry(0.72, 16, 5, 0, TAU, 0, 0.72), { p: [PX, 2.01, PZ], c: red }); G.bev("prop", 1.0, 0.09, 1.0, PX, 0.045, PZ, "#8a161b", 0.02); G.box("prop", 0.8, 2.2, 0.04, PX, 1.17, PZ - 0.43, red); for (const s of [-1, 1]) { for (let k = 0; k < 5; k++) G.bev("prop", 0.03, 0.035, 0.78, PX + s * 0.43, 0.42 + k * 0.42, PZ, red, 0.008); G.bev("prop", 0.03, 2, 0.03, PX + s * 0.43, 1.2, PZ, red, 0.008); }
  G.box("emit", 0.6, 0.03, 0.6, PX, 2.28, PZ, "#ffe8c0", { lit: false }); G.bev("metal", 0.36, 0.52, 0.16, PX, 1.4, PZ - 0.32, "#4a4e58", 0.03); for (let k = 0; k < 9; k++) G.bev("prop", 0.035, 0.03, 0.02, PX + 0.04 + (k % 3) * 0.05, 1.5 - (k / 3 | 0) * 0.045, PZ - 0.235, "#d8d8d4", 0.005); G.add("prop", new THREE.TorusGeometry(0.085, 0.026, 7, 12, Math.PI), { p: [PX - 0.1, 1.42, PZ - 0.2], r: [0, 0, Math.PI / 2], c: "#141416" }); G.add("metal", new THREE.TorusGeometry(0.1, 0.009, 4, 12, Math.PI), { p: [PX - 0.06, 1.28, PZ - 0.2], r: [0, 0, Math.PI], c: "#8a8e96" });
  signs.push({ F: new Face(PX - 0.5, PZ + 0.52, 0, 1, 1), u: 0.5, y: 2.42, o: 0.006, w: 0.9, h: 0.15, text: "TELEFON", col: "#fff", style: 2, ink: "#8a161b" }, { F: new Face(PX - 0.52, PZ - 0.5, -1, 0, 1), u: 0.5, y: 2.42, o: 0.006, w: 0.9, h: 0.15, text: "TELEFON", col: "#fff", style: 2, ink: "#8a161b" });
  { const gl = new THREE.Mesh(new THREE.BoxGeometry(0.84, 2, 0.8), std({ color: 0x9fc4d8, transparent: true, opacity: 0.14, roughness: 0.05, depthWrite: false })); gl.position.set(PX, 1.2, PZ); root.add(gl); glows.add(PX, 1.7, PZ, 2, 2.4, "#ffd9a0", 0.2); }
  block(PX - 0.5, PX + 0.5, PZ - 0.5, PZ + 0.5, 2.7); act(1.05, 2.4, 1.05, PX, 1.2, PZ, { type: "phone", label: "Telefon kulübesi · bana ulaş", color: "#ff7a7a" });
  // kedi evi ve mama kabı
  const HX = -8.2, HZ = FACE + 0.45;
  G.bev("wood", 0.72, 0.42, 0.52, HX, 0.27, HZ, "#b98148", 0.02, { uv: 0.9 }); for (const s of [-1, 1]) { G.bev("wood", 0.5, 0.035, 0.68, HX + s * 0.19, 0.58, HZ, "#a03a32", 0.01, { r: [0, 0, -s * 0.52], uv: 0.8 }); } for (const s of [1, -1]) G.tri("wood", ...(s > 0 ? [[HX - 0.36, 0.48, HZ + 0.255], [HX + 0.36, 0.48, HZ + 0.255], [HX, 0.69, HZ + 0.255]] : [[HX + 0.36, 0.48, HZ - 0.255], [HX - 0.36, 0.48, HZ - 0.255], [HX, 0.69, HZ - 0.255]]), "#b98148", 0.9); G.add("emit", new THREE.CircleGeometry(0.14, 20), { p: [HX, 0.25, HZ + 0.262], c: "#0a0705", lit: false }); G.add("wood", new THREE.TorusGeometry(0.145, 0.018, 5, 20), { p: [HX, 0.25, HZ + 0.262], c: "#8a5a30" }); for (const a of [-0.28, 0.28]) G.box("wood", 0.06, 0.06, 0.46, HX + a, 0.03, HZ, "#6a4526"); block(HX - 0.4, HX + 0.4, FACE, HZ + 0.27, 0.7);
  const bowl = new THREE.Vector3(HX + 0.75, 0, HZ + 0.35), bowlG = new THREE.LatheGeometry([[0.11, 0], [0.125, 0.006], [0.112, 0.05], [0.104, 0.052], [0.088, 0.018], [0.001, 0.014]].map(([a, b]) => new THREE.Vector2(a, b)), 20); for (const [d, c] of [[0, "#c8ccd2"], [0.34, "#5a86b0"]]) G.add(d ? "prop" : "metal", bowlG, { p: [bowl.x + d, 0.004, bowl.z], c }); G.add("prop", new THREE.CircleGeometry(0.1, 16), { p: [bowl.x + 0.34, 0.042, bowl.z], r: [-Math.PI / 2, 0, 0], c: "#7fa8c0" });
  const food = new THREE.Mesh(new THREE.SphereGeometry(0.096, 14, 6, 0, TAU, 0, Math.PI / 2), std({ color: lin("#8a5528"), roughness: 1 })); food.scale.y = 0.001; food.position.set(bowl.x, 0.03, bowl.z); root.add(food);
  act(1.5, 0.7, 0.8, HX + 0.45, 0.3, HZ + 0.15, { type: "bowl", label: "Mama kabı · doldur", color: "#ffb347" });
  // çöp kutuları, yangın musluğu, saksılar, manav kasaları
  const binG = new THREE.LatheGeometry([[0.001, 0.02], [0.19, 0.02], [0.2, 0.05], [0.235, 0.72], [0.25, 0.74], [0.25, 0.79], [0.21, 0.79], [0.2, 0.6], [0.001, 0.56]].map(([a, b]) => new THREE.Vector2(a, b)), 16); for (const [x, z] of [[-14.2, 13.7], [13.4, 13.7], [3.4, 27.6], [-3.4, 27.6], [30.2, FAR - 0.6]]) { G.add("metal", binG, { p: [x, 0, z], c: "#3a5c48" }); for (const y of [0.25, 0.5]) G.add("metal", new THREE.TorusGeometry(0.205 + y * 0.045, 0.012, 4, 16), { p: [x, y, z], r: [Math.PI / 2, 0, 0], c: "#22382c" }); post2(x, z, 0.25, 0.8); }
  G.add("prop", new THREE.LatheGeometry([[0.001, 0], [0.16, 0], [0.16, 0.05], [0.11, 0.08], [0.105, 0.45], [0.14, 0.47], [0.14, 0.51], [0.1, 0.6], [0.04, 0.66], [0.001, 0.68]].map(([a, b]) => new THREE.Vector2(a, b)), 14), { p: [-1.9 + 0, 0, 13.75], c: "#b3261e" }); for (const s of [-1, 1]) G.cyl("prop", 0.05, 0.05, 0.12, -1.9 + s * 0.13, 0.36, 13.75, "#c8b05a", 8, { r: [0, 0, Math.PI / 2] }); post2(-1.9, 13.75, 0.17, 0.7);
  for (const x of [-1.2, 1.2]) { G.add("wall", new THREE.LatheGeometry([[0.001, 0], [0.17, 0], [0.24, 0.36], [0.26, 0.37], [0.26, 0.42], [0.22, 0.42], [0.21, 0.36], [0.001, 0.35]].map(([a, b]) => new THREE.Vector2(a, b)), 16), { p: [x, 0, FACE + 0.36], c: "#b0633f" }); for (let k = 0; k < 14; k++) { const a = k * 2.4, d = 0.05 + (k % 3) * 0.05; G.quad("leafy", [x + Math.cos(a) * d - 0.12, 0.36, FACE + 0.36 + Math.sin(a) * d], [x + Math.cos(a) * d + 0.12, 0.36, FACE + 0.36 + Math.sin(a) * d], [x + Math.cos(a) * d * 3 + 0.14, 0.75 + (k % 4) * 0.08, FACE + 0.36 + Math.sin(a) * d * 3], [x + Math.cos(a) * d * 3 - 0.14, 0.75 + (k % 4) * 0.08, FACE + 0.36 + Math.sin(a) * d * 3], k % 4 ? "#6d9a4c" : "#86ac58", [0, 0, 1, 0, 1, 1, 0, 1]); } post2(x, FACE + 0.36, 0.24, 1); }
  const crate = (x, y, z, ry, col) => { const post = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z); for (const s of [-1, 1]) { G.box("wood", 0.56, 0.1, 0.016, 0, 0.06, s * 0.19, "#b98a54", { post, uv: 0.9 }); G.box("wood", 0.56, 0.05, 0.016, 0, 0.17, s * 0.19, "#b98a54", { post, uv: 0.9 }); G.box("wood", 0.016, 0.2, 0.38, s * 0.28, 0.1, 0, "#a87a48", { post, uv: 0.9 }); } for (let k = 0; k < 15; k++) G.add("prop", FRUIT, { p: [-0.21 + (k % 5) * 0.105, 0.17 + r() * 0.03, -0.11 + (k / 5 | 0) * 0.11], c: r() < 0.8 ? col : "#7a9a3a", post }); };
  for (const [k, c] of ["#d8541c", "#c8321e", "#e0b020", "#5a8a2a"].entries()) { const x = -30.4 + k * 0.72; G.bev("wood", 0.68, 0.34, 0.5, x, 0.17, FAR - 0.42, "#8a6238", 0.01, { uv: 0.8 }); crate(x, 0.35, FAR - 0.4, 0, c); } block(-30.8, -27.8, FAR - 0.68, FAR, 0.6); for (const [k, c] of ["#c8324a", "#e0a020", "#b04ab0"].entries()) { const x = 21 + k * 0.6; for (let j = 0; j < 5; j++) aux.pot([x + (j % 3) * 0.17, j > 2 ? 0.26 : 0.03, FACE + 0.3 + (j > 2 ? -0.1 : 0.12)], 0.9); } block(20.8, 22.7, FACE, FACE + 0.6, 0.6);
  // iki tabure ve sehpa: çay ocağının önü
  for (const [x, z] of [[-11.9, FACE + 0.7]]) { G.cyl("wood", 0.2, 0.2, 0.03, x, 0.46, z, "#8a5a34", 12, { uv: 0.6 }); G.cyl("metal", 0.02, 0.02, 0.44, x, 0.23, z, "#2a2c30", 6); for (const s of [-1, 1]) { G.bev("canvas", 0.3, 0.06, 0.3, x + s * 0.48, 0.36, z, "#a83a2a", 0.02, { uv: 0.6 }); for (const [a, b] of [[-0.11, -0.11], [0.11, -0.11], [-0.11, 0.11], [0.11, 0.11]]) G.box("wood", 0.025, 0.34, 0.025, x + s * 0.48 + a, 0.17, z + b, "#7a4e2c"); } block(x - 0.62, x + 0.62, z - 0.2, z + 0.2, 0.5); }
  // dolmuş durağı levhası
  { const x = STOP_X + 2.9, z = ROAD1 + 0.4; G.cyl("metal", 0.035, 0.04, 2.6, x, 1.3, z, "#4a4e56", 8); G.bev("prop", 0.05, 0.56, 0.56, x, 2.35, z, "#e0b020", 0.02); post2(x, z, 0.05, 2.7); signs.push({ F: new Face(x + 0.03, z + 0.27, 1, 0, 0.54), u: 0.27, y: 2.35, o: 0.004, w: 0.5, h: 0.2, text: "DOLMUŞ", col: "#fff", style: 2, ink: "#1a1a1a" }, { F: new Face(x - 0.03, z - 0.27, -1, 0, 0.54), u: 0.27, y: 2.35, o: 0.004, w: 0.5, h: 0.2, text: "DOLMUŞ", col: "#fff", style: 2, ink: "#1a1a1a" }); }
  // otopark bariyerleri: araba yaklaşınca kalkar
  const armM = std({ vertexColors: true, roughness: 0.4 }), AB = new Batch(); AB.bev("arm", 3.3, 0.09, 0.05, 1.65, 0, 0, "#f0ece2", 0.02); for (let k = 0; k < 4; k++) AB.box("arm", 0.4, 0.094, 0.054, 0.5 + k * 0.8, 0, 0, "#c22a20"); const armTmp = new THREE.Group(), armG = AB.build({ arm: armM }, armTmp).arm.geometry, arms = new THREE.InstancedMesh(armG, armM, 2); arms.frustumCulled = false; arms.name = "barriers"; root.add(arms);
  const armD = [{ z: ROAD0 - 0.35, ry: -Math.PI / 2, a: 0, lane: 17.9 }, { z: ROAD1 + 0.35, ry: Math.PI / 2, a: 0, lane: 20.6 }]; for (const d of armD) { G.bev("prop", 0.3, 1.05, 0.3, WEST - 0.5, 0.52, d.z, "#d8a020", 0.03); G.cyl("emit", 0.05, 0.05, 0.06, WEST - 0.5, 1.09, d.z, "#ff7a30", 8, { lit: false }); block(WEST - 0.7, WEST - 0.3, d.z - 0.17, d.z + 0.17, 1.1); }
  for (const z of [FACE + 1.5, FAR - 1.5]) { for (const s of [-0.8, 0.8]) G.bev("prop", 0.06, 1, 0.06, WEST - 0.2, 0.5, z + s, "#c9c4b8", 0.015); for (const y of [0.55, 0.9]) for (let k = 0; k < 5; k++) G.box("prop", 0.03, 0.16, 0.36, WEST - 0.2, y, z - 0.72 + k * 0.36, k % 2 ? "#e8e4da" : "#c22a20"); }

  /* ── arabalar ── */
  const CARV = quality.level > 1 ? 2 : quality.level === 0 ? 0 : 1, fleet = [
    ["modern", "#f0b400", { taxi: true, driver: true }, 6.6], ["minibus", "#e8dcc0", { driver: true }, 5.6, true], ["classic", "#2c5a88", { driver: true }, 7]].map(([k, c, op, vmax, dolmus]) => ({ ...makeCar(k, c, envMap, { ...op, detail: CARV }), vmax, dolmus }));
  const parkedD = [["classic", "#e6e0d0", -12.4], ["modern", "#5e1218", 9.5], ["classic", "#8a2a22", -21.6], ["modern", "#6f7c86", -34.6]].map(([k, c, x]) => Object.assign(makeCar(k, c, envMap, { detail: CARV }), { px: x, pz: 15.56 }));
  const shadows = groundDecals(fleet.length + parkedD.length, false), beams = groundDecals(fleet.length, true); root.add(shadows, beams);
  const traffic = new Traffic(fleet.map((f) => ({ length: f.length, width: f.width, wheelbase: f.wheelbase, wheelR: f.wheelR, vmax: f.vmax, dolmus: f.dolmus })), world, rng(77)), gBase = glows.n; glows.n += (fleet.length + parkedD.length) * 6; glows.mesh.geometry.instanceCount = glows.n;
  const decal = (m, i, x, y, z, yaw, l, w) => { o.position.set(x, y, z); o.rotation.set(0, yaw, 0); o.scale.set(l, 1, w); o.updateMatrix(); m.setMatrixAt(i, o.matrix); o.scale.setScalar(1); };
  const cars = traffic.cars.map((c, i) => { const f = fleet[i]; root.add(f.root); f.root.rotation.order = "YXZ"; return Object.assign(c, { g: f.root, look: f, dir: 1, flash: 0, lit: true, i }); });
  const parked = parkedD.map((f, i) => { f.root.position.set(f.px, ROAD_Y, f.pz); f.root.rotation.y = Math.PI + (i % 2 ? 0.02 : -0.015); root.add(f.root); decal(shadows, fleet.length + i, f.px, ROAD_Y + 0.01, f.pz, 0, f.length + 0.9, f.width + 0.9); const c = { g: f.root, look: f, flash: 0, lit: false, i: fleet.length + i, x: f.px, z: f.pz, yaw: Math.PI, v: 0, hl: f.length / 2, hw: f.width / 2 }; block(f.px - c.hl, f.px + c.hl, f.pz - c.hw - 0.03, f.pz + c.hw + 0.03, 1.4); act(f.length, 1.5, f.width, f.px, 0.6, f.pz, { type: "car", label: "Park etmiş araba · dokun", color: "#ffd23f", car: c }); return c; });
  const LG = { classic: [[2.2, 0.65, 0.53], [-2.2, 0.68, 0.56], [2.12, 0.65, 0.77]], modern: [[2.2, 0.64, 0.62], [-2.26, 0.81, 0.6], [2.08, 0.66, 0.82]], minibus: [[2.76, 0.78, 0.74], [-2.72, 0.86, 0.86], [2.74, 0.97, 0.74]] };
  function carGlows(c, head, tail, left, right) { // altı hale: iki far, iki stop, iki sinyal
    const L3 = LG[c.look.model.key], co = Math.cos(c.yaw), si = Math.sin(c.yaw), y = c.g.position.y, k0 = gBase + c.i * 6, at = (k, lx, ly, lz, s, cr, cg, cb) => glows.set(k, c.x + lx * co + lz * si, y + ly, c.z - lx * si + lz * co, s, s * 0.8, cr, cg, cb);
    for (let j = 0; j < 2; j++) { const s = j ? -1 : 1; at(k0 + j, L3[0][0], L3[0][1], L3[0][2] * s, 1.7, head * 0.9, head * 0.72, head * 0.45); at(k0 + 2 + j, L3[1][0], L3[1][1], L3[1][2] * s, 1.0, tail * 0.75, tail * 0.05, tail * 0.02); const i = j ? left : right; at(k0 + 4 + j, L3[2][0], L3[2][1], L3[2][2] * s, 0.8, i * 0.9, i * 0.38, i * 0.05); }
  }
  parked.forEach((c) => carGlows(c, 0, 0, 0, 0));

  /* ── top ── */
  const ballT = (() => { const [c, x] = mkCanvas(512, 256); x.fillStyle = "#f2f2ee"; x.fillRect(0, 0, 512, 256); x.fillStyle = "#15161a"; for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { const X = i * 85 + (j % 2) * 42 + 20, Y = 32 + j * 64; x.beginPath(); for (let k = 0; k < 5; k++) x.lineTo(X + Math.cos(k / 5 * TAU) * 17 / Math.sin(Math.max(0.35, Y / 256 * Math.PI)), Y + Math.sin(k / 5 * TAU) * 17); x.fill(); } return mkTex(c); })();
  const ball = new BallSim(world, 0.4, 33.2); ball.mesh = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 14), std({ map: ballT, roughness: 0.4 })); ball.mesh.position.set(0.4, 0.115, 33.2); ball.p = ball.mesh.position; ball.v = new THREE.Vector3(); ball.sh = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: (() => { const [c, x] = mkCanvas(64, 64), g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, "rgba(0,0,0,.9)"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return mkTex(c); })(), transparent: true, depthWrite: false })); root.add(ball.mesh, ball.sh); ball.mesh.userData.act = { type: "ball", range: 3.2, label: "Top · şut çek", color: "#ffffff" };
  { const h = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); h.userData.act = ball.mesh.userData.act; ball.mesh.add(h); interactives.push(h); }

  /* ── hepsini kur ── */
  signs.sort((a, b) => a.text.localeCompare(b.text)); { const SB = new Batch(); SB.mirror = true; signGeometry(SB, signs); SB.build({ sign: flatMat({ map: signAtlas(signs) }) }, solid); }
  const built = B.build(mats, solid), builtG = G.build(mats, root), wmesh = windowMesh(wins); solid.add(wmesh); solid.add(glows.mesh);
  const sunHeight = buildSunMap(blockers);
  const bulbs = []; for (let k = 0; k <= 44; k++) for (const y of [3.36, 4.5]) bulbs.push([-5.5 + k * 0.25, y]); // tabelanın koşan ampulleri
  const bm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.034, 6, 4), new THREE.MeshBasicMaterial({ toneMapped: false }), bulbs.length); bulbs.forEach(([x, y], i) => { o.position.set(x, y, FACE + 0.33); o.rotation.set(0, 0, 0); o.updateMatrix(); bm.setMatrixAt(i, o.matrix); bm.setColorAt(i, tc.setRGB(1, 0.75, 0.3)); }); root.add(bm); let bulbStep = -1;

  // sudaki yansıma: aynı geometrilerin yalnız sokağa bakan yüzleri ters çevrilip yolun altına konur
  let mirror = null, mirrorIn = null;
  if (Q.mirror) {
    mirror = new THREE.Group(); mirrorIn = new THREE.Group(); mirror.add(mirrorIn); mirrorIn.scale.y = -1; mirrorIn.position.y = 2 * ROAD_Y;
    for (const c of solid.children) { let geo = c.geometry; if (geo.userData.mirrorCount !== undefined && !c.isInstancedMesh) { const g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index); g.setDrawRange(0, geo.userData.mirrorCount); g.boundingSphere = geo.boundingSphere; geo = g; if (!geo.drawRange.count) continue; } if (["bark", "stone", "net"].includes(c.name)) continue; const m = c.isInstancedMesh ? new THREE.InstancedMesh(geo, c.material, c.name === "leaves" ? c.count >> 1 : c.count) : new THREE.Mesh(geo, c.material); if (c.isInstancedMesh) { m.instanceMatrix = c.instanceMatrix; m.instanceColor = c.instanceColor; } m.frustumCulled = c.frustumCulled; m.renderOrder = -3; m.name = "mirror:" + c.name; m.raycast = () => {}; mirrorIn.add(m); } root.add(mirror);
    mirrorIn.traverse((m) => { m.matrixAutoUpdate = false; }); mirrorIn.updateMatrix();
    { // salonun içi yansıtılmaz: vitrin boşluğunu neonlu karanlık bir yüzey kapatır
      const [c, q] = mkCanvas(256, 64), g = q.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, "#1a1424"); g.addColorStop(1, "#0a0810"); q.fillStyle = g; q.fillRect(0, 0, 256, 64);
      for (let k = 0; k < 9; k++) { const x = 34 + k * 22; q.fillStyle = "#08070c"; q.fillRect(x, 20, 13, 44); q.fillStyle = ["#ff4fae", "#49c6ff", "#6fe39a", "#b48bff"][k % 4]; q.fillRect(x + 2, 25, 9, 9); q.fillRect(x, 18, 13, 3); }
      const m = new THREE.Mesh(new THREE.PlaneGeometry(13.6, 3.5), new THREE.MeshBasicMaterial({ map: mkTex(c), side: THREE.DoubleSide })); m.position.set(0, 1.75, FACE - 0.35); m.name = "mirror:hall"; m.raycast = () => {}; m.renderOrder = -3; m.updateMatrix(); m.matrixAutoUpdate = false; mirrorIn.add(m);
    }
    for (const c of cars) { const lod = c.look.root.children[0], src = lod.levels[lod.levels.length - 1].object.children[0], m = new THREE.Mesh(src.geometry, src.material); m.renderOrder = -3; m.name = "mirror:car"; m.raycast = () => {}; m.matrixAutoUpdate = false; m.matrix = c.look.root.matrix; c.mir = m; mirrorIn.add(m); } // aynı matrisi paylaşır
  }

  /* ── pano ── */
  const cut = (x, s, w) => { if (x.measureText(s).width <= w) return s; while (s.length > 1 && x.measureText(s + "…").width > w) s = s.slice(0, -1); return s.trimEnd() + "…"; };
  function drawBoard(p) {
    board.redraw((x, W, H) => {
      const fam = '"Chakra Petch"'; x.fillStyle = "#0d1117"; x.fillRect(0, 0, W, H); x.textBaseline = "alphabetic"; x.textAlign = "left"; x.fillStyle = "#21262d"; x.fillRect(0, 0, W, 150); x.fillStyle = "#58a6ff"; fitText(x, "ERKAN GÖÇMEN", 44, W - 68); x.fillText("ERKAN GÖÇMEN", 34, 74); x.fillStyle = "#8b949e"; x.font = `600 26px ${fam}`; x.fillText("github.com/erkangcmn", 34, 118);
      [[p.contributions.total, "yıllık katkı"], [p.publicRepos, "açık depo"], [p.followers, "takipçi"]].forEach(([n, l], i) => { const X = 34 + i * 196; x.fillStyle = "#161b22"; x.fillRect(X, 180, 180, 130); x.fillStyle = "#e6edf3"; fitText(x, String(n), 50, 148); x.fillText(String(n), X + 16, 244); x.fillStyle = "#8b949e"; x.font = `600 21px ${fam}`; x.fillText(cut(x, l, 150), X + 16, 288); });
      // tanıtım: en çok beş satır, sığmayan üç noktayla biter
      x.fillStyle = "#e6edf3"; x.font = `600 25px ${fam}`; const max = W - 68, lines = [""]; for (const w of String(p.bio || "").split(/\s+/)) { const k = lines.length - 1, t = lines[k] ? lines[k] + " " + w : w; if (x.measureText(t).width > max && lines[k]) lines.push(w); else lines[k] = t; } if (lines.length > 5) { lines[4] += " " + lines[5]; lines.length = 5; } let y = 362; lines.forEach((t) => { x.fillText(cut(x, t, max), 34, y); y += 35; });
      y = Math.max(y + 24, 570); x.fillStyle = "#58a6ff"; x.font = "26px Bungee"; x.fillText("SON ÇALIŞILANLAR", 34, y); y += 24;
      (p.repos || []).slice(0, 3).forEach((q) => { x.fillStyle = "#161b22"; x.fillRect(34, y, max, 82); x.fillStyle = "#e6edf3"; x.font = `700 25px ${fam}`; x.fillText(cut(x, q.name, max - 36), 52, y + 36); x.fillStyle = "#8b949e"; x.font = `600 20px ${fam}`; x.fillText(cut(x, [q.language, new Date(q.pushedAt).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" })].filter(Boolean).join(" · "), max - 36), 52, y + 66); y += 94; });
      x.fillStyle = "#6e7681"; x.font = `600 19px ${fam}`; x.fillText("Güncellendi: " + new Date(p.updatedAt).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" }), 34, H - 26);
    });
  }
  if (profile) setTimeout(() => drawBoard(profile), 0); // yazı ölçümü kurulumu uzatmasın

  // yürünemeyen yerler: binalar, bahçe, salon cephesi (kapı aralığı açık)
  block(-60, -7.05, -14, FACE); block(7.05, EAST, -14, FACE); block(-60, -PARK_X, FAR, 74); block(PARK_X, EAST, FAR, 74); block(-PARK_X, PARK_X, PARK_Z - 0.05, 74); block(-7.05, -0.65, 11.1, FACE); block(0.65, 7.05, 11.1, FACE);

  const ax = new THREE.Vector3(), flags = { near: true }, applied = { mirror: !!Q.mirror };
  let clockT = 0, hornCb = null; const rOpt = { world, dt: 0, prev: undefined }, ballView = { x: 0, y: 0, z: 0, moving: false }, honk = (c) => { if (hornCb) hornCb(c.g.position); };
  function syncCar(c, dt) {
    const f = c.look; f.root.visible = !c.inside && c.active; if (c.mir) c.mir.visible = f.root.visible; if (!f.root.visible) { carGlows(c, 0, 0, 0, 0); decal(shadows, c.i, 0, -50, 0, 0, 0.01, 0.01); decal(beams, c.i, 0, -50, 0, 0, 0.01, 0.01); return; }
    f.root.position.set(c.x, c.y, c.z); f.root.rotation.set(0, c.yaw, c.pitch - c.acc * 0.006); f.u.uSpin.value = c.spin % (Math.PI * 200); f.u.uSteer.value = damp(f.u.uSteer.value, c.steer, 8, dt); f.u.uDim.value = 0.12 + 0.88 * c.dim;
    const bl = (clockT * 1.5) % 1 < 0.55 ? 1 : 0, tail = c.brake ? 1 : 0.32, l = c.ind < 0 ? bl : 0, ri = c.ind > 0 ? bl : 0; f.state.set(1, tail, l, ri); carGlows(c, 0.85, tail, l, ri); decal(shadows, c.i, c.x, c.y + 0.012, c.z, c.yaw, f.length + 0.9, f.width + 0.9);
    const co = Math.cos(c.yaw), si = Math.sin(c.yaw), q = c.hl + 3.6; decal(beams, c.i, c.x + co * q, c.y + 0.02, c.z - si * q, c.yaw, 7.4, 4.4);
  }
  const streetApi = {
    root, solid, mirror, boxes, circles, interactives, cars, parked, ball, bowl, food, GOAL, mats, built, builtG, LIMIT_X, grass, traffic, world, bounds: world.bounds, sun: SUN, sunHeight, leaves: leafMesh, windows: wmesh, stats: { wins: wins.length, leaves: leafN },
    /** Oyuncunun ya da hayvanın dairesini engellerin ve arabaların dışına taşır (p yerinde değişir). prev: son boş nokta. */
    resolve(p, rad = 0.3, dt = 0.016, prev) { rOpt.dt = dt; rOpt.prev = prev; return resolveCircle(p, rad, rOpt); },
    isFree: (x, z, rad = 0.3) => isFree(x, z, rad, world),
    /** Sahil ve iskele engelleri: world.ts'teki Collider listesi. */
    addColliders(l) { world.extra.push(...l); },
    ground: groundAt,
    applyQuality(s) {
      if (applied.mirror && !s.mirror) { applied.mirror = false; uMir.value = 0; if (mirrorIn) mirrorIn.visible = false; skyPool.visible = false; }
      if (grass) { grass.count = Math.min(grass.count, s.grass); grass.visible = s.grass > 0; }
      if (s.leaves !== undefined && s.leaves < Q.leaves0) leafMesh.count = Math.round(leafN * s.leaves / Q.leaves0);
    },
    honkCar(c) { c.flash = 1.6; },
    update(dt, t, player, cb) {
      clockT = t; wind.value = reduceMotion ? 0 : t;
      if (cb.camera) { const y = cb.camera.position.y; flags.near = y < 9; bm.visible = y < 25; if (mirrorIn) { mirrorIn.visible = skyPool.visible = applied.mirror && flags.near; uMir.value = mirrorIn.visible ? 1 : 0; } } // yukarıdan yansıma seçilmez
      const bs = (t * 6) | 0; if (bs !== bulbStep && !reduceMotion && bm.visible) { bulbStep = bs; for (let i = 0; i < bulbs.length; i++) { const on = ((i >> 1) + bs) % 3 === 0 ? 1.5 : 0.32; bm.setColorAt(i, tc.setRGB(on, on * 0.72, on * 0.3)); } bm.instanceColor.needsUpdate = true; }
      ballView.x = ball.p.x; ballView.y = ball.p.y; ballView.z = ball.p.z; ballView.moving = ball.v.lengthSq() > 0.05; hornCb = cb.horn; traffic.update(dt, player, cb.walkers, ballView, honk);
      for (const c of cars) syncCar(c, dt); shadows.instanceMatrix.needsUpdate = beams.instanceMatrix.needsUpdate = true;
      for (const c of parked) if (c.flash > 0) { c.flash -= dt; const on = c.flash > 0 && (c.flash * 5 | 0) % 2 === 0 ? 1 : 0; c.look.state.set(on * 0.8, on * 0.6, on, on); carGlows(c, on * 0.7, on * 0.5, on, on); }
      for (let i = 0; i < 2; i++) { const d = armD[i]; let open = false; for (const c of cars) if (!c.sleep || c.sleep <= 0) { const e = c.x - WEST; if (Math.abs(c.z - d.lane) < 1.5 && e > -9 && e < (i ? 3.2 : 9)) open = true; } d.a = damp(d.a, open ? 1.35 : 0, 4, dt); o.position.set(WEST - 0.5, 0.98, d.z); o.rotation.set(0, d.ry, d.a, "YXZ"); o.updateMatrix(); arms.setMatrixAt(i, o.matrix); } arms.instanceMatrix.needsUpdate = true; o.rotation.order = "XYZ";
      glows.P.needsUpdate = glows.C.needsUpdate = true;
      const px = ball.p.x, pz = ball.p.z; ball.update(dt, player, cb.goal, cb.kick); const dx = ball.p.x - px, dz = ball.p.z - pz, d = Math.hypot(dx, dz); if (d > 1e-4 && d < 2) ball.mesh.rotateOnWorldAxis(ax.set(dz / d, 0, -dx / d), d / ball.r);
      ball.sh.position.set(ball.p.x, groundAt(ball.p.x, ball.p.z) + 0.014, ball.p.z); ball.sh.material.opacity = 0.8 * clamp(1 - ball.p.y * 0.5, 0.15, 1);
    },
  };
  Q.leaves0 = Q.leaves; return streetApi;
}
const BX = new THREE.BoxGeometry(1, 1, 1), FRUIT = new THREE.IcosahedronGeometry(0.052, 0);
const VEND_DRAW = (x, W, H) => { x.fillStyle = "#c4202b"; x.fillRect(0, 0, W, H); x.fillStyle = "#fff6e0"; x.fillRect(20, 20, W - 40, 110); x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#c4202b"; fitText(x, "GAZOZ", 78, 340); x.fillText("GAZOZ", W / 2, 80); x.fillStyle = "#eaf6ff"; x.fillRect(24, 150, 270, 470); const cs = ["#2ea043", "#f0b429", "#e5484d", "#3e8ed0"]; for (let a = 0; a < 4; a++) { for (let b = 0; b < 5; b++) { const X = 42 + b * 50, Y = 172 + a * 114; x.fillStyle = cs[a]; x.fillRect(X, Y, 36, 78); x.fillStyle = "rgba(255,255,255,.5)"; x.fillRect(X + 5, Y, 6, 78); x.fillStyle = "#c9ced6"; x.fillRect(X, Y - 5, 36, 7); } x.fillStyle = "#8a94a3"; x.fillRect(28, 254 + a * 114, 262, 8); } x.fillStyle = "#23262e"; x.fillRect(312, 150, 84, 470); x.fillStyle = "#5dff8f"; x.font = '22px "Press Start 2P"'; x.fillText("1 J", 354, 200); for (let k = 0; k < 4; k++) { x.fillStyle = cs[k]; x.beginPath(); x.arc(354, 290 + k * 70, 22, 0, TAU); x.fill(); } x.fillStyle = "#0b0c10"; x.fillRect(40, 660, 340, 120); };
