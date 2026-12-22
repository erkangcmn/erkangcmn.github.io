// Salonun dışındaki mahalle: iki sıra bina, dükkânlar, ıslak yol, park, Katkı Apartmanı ve sokaktaki eşyalar.
// Durağan her şey malzeme başına tek geometriye birleştirilir; sokak lambalarının ışığı köşe rengine pişirilir.
import * as THREE from "three";
import { Batch, clamp, lerp, damp, lin, rng, mkCanvas, mkTex, fitText, noiseCanvas, streetStd, bakedLight, TAU } from "./core.js";
import { blobShadow } from "./animals.js";

export const FACE = 11.36;                       // salon cephesinin dış yüzü (z)
const ROAD0 = 14.4, ROAD1 = 22.4, FAR = 25.4;    // yol ve karşı kaldırımın bittiği çizgi
const PARK_X = 13, PARK_Z = 46, ROAD_Y = -0.14;
const LIMIT_X = 31.5;
export const SKY = 0x0c1430;

const NEAR_LAMPS = [-27, -15.5, -4.5, 5.5, 16.5, 28], FAR_LAMPS = [-22, -11.5, 11.5, 22];
const PARK_LAMPS = [[-6.6, 30.5], [6.6, 30.5], [-6.6, 39], [6.6, 39]];
const SHOPS_NEAR = [["ÇAY OCAĞI", "#ffb347"], ["TERZİ", "#9b8cff"], ["KIRTASİYE", "#ff7ad9"], null, ["BÖREKÇİ", "#ffd23f"], ["PLAKÇI", "#ff5c5c"], ["ÇİÇEKÇİ", "#7dff9b"]];
const SHOPS_FAR = [["BAKKAL", "#3dff7a"], ["BERBER", "#18e0ff"], ["LOKANTA", "#ffb000"], ["ECZANE", "#ff3355"]];

/* ── pişmiş ışık: lambalar, dükkân vitrinleri, salon tabelası ── */
const LIGHTS = [];
const L = (x, y, z, hex, I, R) => { const c = lin(hex); LIGHTS.push([x, y, z, c.r * I, c.g * I, c.b * I, R * R]); };
NEAR_LAMPS.forEach((x) => L(x, 4.7, FACE + 1.7, "#ffbf78", 62, 11));
FAR_LAMPS.forEach((x) => L(x, 4.7, 23.6, "#ffbf78", 62, 11));
PARK_LAMPS.forEach(([x, z]) => L(x, 3.0, z, "#ffe0ae", 34, 10));
L(-3, 3, FACE + 1.1, "#ff3fa4", 10, 6); L(3, 3, FACE + 1.1, "#ff3fa4", 10, 6); L(0, 1.4, FACE + 0.7, "#9fb4ff", 5, 5);
function bakeLight(x, y, z, nx, ny, nz, out) {
  let r = 1, g = 1, b = 1;
  for (const l of LIGHTS) {
    const dx = l[0] - x, dy = l[1] - y, dz = l[2] - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > l[6]) continue;
    const d = Math.sqrt(d2) + 1e-4, c = Math.max(0.06, (dx * nx + dy * ny + dz * nz) / d), w = 1 - d2 / l[6], k = c * w * w / (1 + d2 * 0.35);
    r += l[3] * k; g += l[4] * k; b += l[5] * k;
  }
  const ao = ny > 0.5 ? 1 : 0.55 + 0.45 * clamp(y / 1.2, 0, 1); // duvar dibi karartısı
  out[0] = r * ao; out[1] = g * ao; out[2] = b * ao;
}

/* ── pencereler: içi varmış gibi görünen (interior mapping) tek çizimlik örnekli yüzey ── */
function roomAtlas() { // 4x3 hücre: 0-3 ev odası, 4-11 dükkân arka duvarı
  const S = 256, [c, x] = mkCanvas(S * 4, S * 3), r = rng(42);
  const cell = (i, f) => { x.save(); x.beginPath(); x.rect((i % 4) * S, (i / 4 | 0) * S, S, S); x.clip(); x.translate((i % 4) * S, (i / 4 | 0) * S); f(); x.restore(); };
  const wall = (col) => { x.fillStyle = col; x.fillRect(0, 0, S, S); };
  const rect = (col, a, b, w, h) => { x.fillStyle = col; x.fillRect(a, b, w, h); };
  ["#b98a55", "#8f9a86", "#a8785f", "#7f89a3"].forEach((w, i) => cell(i, () => {
    wall(w); rect("#5b4230", 20 + i * 20, 170, 120, 86); rect("#c9a26b", 150, 60, 60, 46); rect("#40576a", 156, 66, 48, 34);
    if (i % 2) { rect("#4a3323", 30, 60, 70, 110); for (let k = 0; k < 18; k++) rect(r.pick(["#c44", "#48a", "#db6", "#6a5", "#eee"]), 34 + (k % 6) * 11, 66 + (k / 6 | 0) * 34, 9, 27); }
    else { rect("#e8d9b0", 60, 40, 44, 40); rect("#2f6d3f", 200, 130, 40, 60); }
  }));
  const shelves = (i, bg, cols, rows, n) => cell(i, () => { wall(bg); for (let q = 0; q < rows; q++) { const y = 20 + q * (220 / rows), h = 220 / rows - 14; for (let k = 0; k < n; k++) { const w = 240 / n; rect(r.pick(cols), 8 + k * w, y + h * r.range(0.05, 0.35), w - 2, h); } rect("#3b2a1c", 4, y + h, 248, 7); } });
  shelves(4, "#d8d2be", ["#d33", "#2a7", "#fc3", "#37c", "#eee", "#e73"], 5, 20);           // bakkal
  cell(5, () => { wall("#cfe3ea"); for (const a of [20, 100, 180]) { rect("#555", a, 40, 60, 90); rect("#dff4ff", a + 4, 44, 52, 82); rect("#a01c1c", a + 8, 165, 44, 60); rect("#ccc", a + 24, 225, 12, 30); } }); // berber
  cell(6, () => { wall("#c98a4b"); rect("#7a3b1c", 0, 190, 256, 66); for (const a of [20, 100, 180]) { rect("#fff3d8", a, 160, 60, 10); rect("#6a4a2f", a + 26, 170, 8, 60); } rect("#f5e6c4", 60, 30, 136, 60); x.fillStyle = "#7a1c10"; x.font = "26px Bungee"; x.textAlign = "center"; x.fillText("MENÜ", 128, 68); }); // lokanta
  shelves(7, "#f2f7f5", ["#fff", "#cfe9e2", "#e33", "#7bb", "#9cf"], 6, 16);                 // eczane
  shelves(8, "#e9dcc6", ["#e55", "#59d", "#fb4", "#8c6", "#a6d", "#fff"], 4, 34);            // kırtasiye
  cell(9, () => { wall("#7c5a3b"); for (let k = 0; k < 11; k++) { rect(r.pick(["#7a2d2d", "#2d4a7a", "#3b3b3b", "#c9b27a", "#4e6b45", "#8a7a9a"]), 12 + k * 21, 50, 17, 130); } rect("#3a2817", 4, 42, 248, 8); rect("#54371f", 0, 200, 256, 56); }); // terzi
  cell(10, () => { wall("#3a2436"); for (let q = 0; q < 3; q++) for (let k = 0; k < 6; k++) { const a = 10 + k * 41, b = 16 + q * 60; rect(r.pick(["#e64", "#4ad", "#fc5", "#a4e", "#5d8", "#eee"]), a, b, 36, 42); x.fillStyle = "rgba(0,0,0,.6)"; x.beginPath(); x.arc(a + 18, b + 21, 11, 0, TAU); x.fill(); } rect("#20141c", 0, 200, 256, 56); }); // plakçı
  cell(11, () => { wall("#5c4a34"); for (let k = 0; k < 90; k++) { x.fillStyle = r.pick(["#2f7a3a", "#3f9a4a", "#e64a6a", "#ffd24a", "#fff", "#c77adf"]); x.beginPath(); x.arc(r() * 256, r.range(60, 250), r.range(6, 15), 0, TAU); x.fill(); } }); // çiçekçi
  return mkTex(c, { aniso: 4 });
}
const WIN_VS = `
attribute vec4 aInfo; attribute vec3 aCol; varying vec2 vUv; varying vec3 vP,vD,vSz; varying vec4 vI; varying vec3 vC;
#include <fog_pars_vertex>
void main(){ mat4 M=modelMatrix*instanceMatrix; vec3 S=vec3(length(M[0].xyz),length(M[1].xyz),length(M[2].xyz)); vec3 c=(inverse(M)*vec4(cameraPosition,1.)).xyz;
 vUv=uv; vI=aInfo; vC=aCol; vSz=S; vP=position*S; vD=(position-c)*S; vec4 mvPosition=viewMatrix*M*vec4(position,1.); gl_Position=projectionMatrix*mvPosition;
 #include <fog_vertex>
}`;
const WIN_FS = `
uniform sampler2D uAtlas; varying vec2 vUv; varying vec3 vP,vD,vSz; varying vec4 vI; varying vec3 vC;
#include <common>
#include <fog_pars_fragment>
void main(){ // vI: x=hücre, y=ışık, z=derinlik, w=perde
 vec3 d=normalize(vD), H=vec3(vSz.xy*.5+vec2(.25,.12),0.); vec3 q=1./d;
 float tx=((d.x>0.?H.x:-H.x)-vP.x)*q.x, ty=((d.y>0.?H.y:-H.y)-vP.y)*q.y, tz=-vI.z*q.z; if(tz<0.) tz=1e3; float t=min(tx,min(ty,tz));
 vec3 h=vP+d*t; vec2 u=h.xy/(2.*H.xy)+.5; vec3 col; float dep=clamp(-h.z/vI.z,0.,1.);
 vec2 cell=vec2(mod(vI.x,4.),floor(vI.x/4.));
 if(t==tz){ col=texture2D(uAtlas,(vec2(cell.x,2.-cell.y)+clamp(u,.02,.98))/vec2(4.,3.)).rgb; }
 else if(t==ty){ if(d.y>0.){ col=vec3(.62); vec2 g=abs(vec2(h.x/H.x,dep*2.-1.)); col+=smoothstep(.45,.2,max(g.x,g.y))*3.; } else col=vec3(.2,.11,.06)*(.7+.3*step(.5,fract(h.x*2.5))); }
 else if(vI.x>3.5){ col=texture2D(uAtlas,(vec2(cell.x,2.-cell.y)+clamp(vec2(fract(dep*1.3),u.y),.02,.98))/vec2(4.,3.)).rgb*.62; }
 else col=vec3(.42,.32,.23);
 col*=vC*vI.y*mix(1.05,.55,dep*.6+.4*abs(u.y-.8));
 float cur=smoothstep(vI.w,vI.w-.02,min(vUv.x,1.-vUv.x)); vec3 fab=vC*(.45+.22*sin(vUv.x*95.))*(vI.y*.5+.02); col=mix(col,fab,cur);
 float fr=pow(1.-abs(d.z),3.); col+=vec3(.05,.075,.15)*(.25+fr*2.2)+vec3(.05)*smoothstep(.02,.0,abs(vUv.x-vUv.y*.35-.32))*.5;
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 #include <fog_fragment>
}`;

/* ── küçük dokular ── */
function facadeTexture() { // sıva: leke, akıntı izi, ince çatlak
  const c = noiseCanvas(512, { cells: 6, octaves: 6, lo: 150, hi: 255, seed: 7, gain: 0.6 }), x = c.getContext("2d"), r = rng(9);
  for (let i = 0; i < 40; i++) { const X = r() * 512, Y = r() * 400, h = r.range(40, 160), g = x.createLinearGradient(0, Y, 0, Y + h); g.addColorStop(0, "rgba(40,35,30,.16)"); g.addColorStop(1, "rgba(40,35,30,0)"); x.fillStyle = g; x.fillRect(X, Y, r.range(3, 14), h); }
  return mkTex(c, { repeat: true });
}
function brickTexture() {
  const [c, x] = mkCanvas(512, 512), r = rng(3); x.fillStyle = "#6d655c"; x.fillRect(0, 0, 512, 512);
  for (let j = 0; j < 16; j++) for (let i = -1; i < 8; i++) { const v = r.range(0.75, 1.1); x.fillStyle = `rgb(${170 * v | 0},${150 * v | 0},${140 * v | 0})`; x.fillRect(i * 64 + (j % 2) * 32 + 2, j * 32 + 2, 60, 28); }
  x.globalAlpha = 0.35; x.globalCompositeOperation = "multiply"; x.drawImage(noiseCanvas(512, { cells: 8, octaves: 6, lo: 60, hi: 255, seed: 4, gain: 0.7 }), 0, 0);
  return mkTex(c, { repeat: true });
}
function pavingTexture() { // kilit taşı kaldırım
  const [c, x] = mkCanvas(512, 512), r = rng(8); x.fillStyle = "#4c4a48"; x.fillRect(0, 0, 512, 512);
  for (let j = 0; j < 8; j++) for (let i = -1; i < 4; i++) { const v = r.range(0.82, 1.08) * 175 | 0; x.fillStyle = `rgb(${v},${v - 3},${v - 9})`; x.fillRect(i * 128 + (j % 2) * 64 + 3, j * 64 + 3, 122, 58); x.fillStyle = "rgba(255,255,255,.12)"; x.fillRect(i * 128 + (j % 2) * 64 + 3, j * 64 + 3, 122, 3); }
  x.globalAlpha = 0.5; x.globalCompositeOperation = "multiply"; x.drawImage(noiseCanvas(512, { cells: 10, octaves: 6, lo: 90, hi: 255, seed: 14, gain: 0.7 }), 0, 0);
  return mkTex(c, { repeat: true });
}
function grassTexture() {
  const [c, x] = mkCanvas(512, 512), r = rng(12); x.fillStyle = "#3c4f22"; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 15000; i++) { x.strokeStyle = r.pick(["#55702c", "#48611f", "#647f38", "#2e3f18", "#6f7a3c"]); x.globalAlpha = 0.6; const a = r() * 512, b = r() * 512; x.beginPath(); x.moveTo(a, b); x.lineTo(a + r.range(-3, 3), b - r.range(4, 10)); x.stroke(); }
  return mkTex(c, { repeat: true });
}
function leafTexture() {
  const [c, x] = mkCanvas(256, 256), r = rng(6);
  for (let i = 0; i < 46; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 92; x.save(); x.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); x.rotate(r() * TAU); const v = r.range(0.6, 1.15); x.fillStyle = `rgb(${110 * v | 0},${150 * v | 0},${62 * v | 0})`; x.beginPath(); x.moveTo(0, -24); x.quadraticCurveTo(15, -4, 0, 24); x.quadraticCurveTo(-15, -4, 0, -24); x.fill(); x.strokeStyle = "rgba(210,230,150,.35)"; x.beginPath(); x.moveTo(0, -20); x.lineTo(0, 20); x.stroke(); x.restore(); }
  return mkTex(c, { aniso: 4 });
}
/** Neon tabelalar tek atlasta: satır başına bir yazı. */
function signAtlas(list) {
  const H = 128, n = list.length, [c, x] = mkCanvas(1024, H * n); x.textAlign = "center"; x.textBaseline = "middle";
  list.forEach(([text, col, bg], i) => {
    const y = i * H; x.fillStyle = bg || "#0b0b12"; x.fillRect(0, y, 1024, H); x.strokeStyle = col; x.lineWidth = 5; x.globalAlpha = 0.7; x.strokeRect(12, y + 11, 1000, H - 22); x.globalAlpha = 1;
    fitText(x, text, 84, 900); x.shadowColor = col; x.shadowBlur = 26; x.fillStyle = col; x.fillText(text, 512, y + 68); x.shadowBlur = 8; x.lineWidth = 2; x.strokeStyle = "#fff"; x.globalAlpha = 0.8; x.strokeText(text, 512, y + 68); x.globalAlpha = 1; x.shadowBlur = 0;
  });
  const t = mkTex(c); t.userData = { n }; return t;
}
function atlasPlane(w, h, i, n) { const g = new THREE.PlaneGeometry(w, h), U = g.attributes.uv; for (let k = 0; k < U.count; k++) U.setY(k, (n - 1 - i + U.getY(k)) / n); return g; }

/* ── gökyüzü ── */
function buildSky(group) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: "varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `varying vec3 d; float h(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(vec3(i,1.)),h(vec3(i+vec2(1,0),1.)),f.x),mix(h(vec3(i+vec2(0,1),1.)),h(vec3(i+1.,1.)),f.x),f.y);}
      void main(){ vec3 v=normalize(d); float y=max(v.y,0.);
        vec3 c=mix(vec3(.075,.05,.09),vec3(.012,.018,.055),smoothstep(0.,.32,y)); c=mix(c,vec3(.003,.005,.018),smoothstep(.3,.9,y));
        vec3 s=floor(v*170.); float r=h(s); c+=step(.9972,r)*smoothstep(.75,.0,length(fract(v*170.)-.5)*1.4)*(.4+.9*fract(r*97.))*smoothstep(.06,.3,y);
        vec2 p=v.xz/(y+.22)*1.6; float k=n(p)*.5+n(p*2.3)*.3+n(p*5.)*.2; c=mix(c,vec3(.045,.04,.07),smoothstep(.48,.85,k)*.6*smoothstep(.02,.25,y));
        vec3 md=normalize(vec3(-.42,.5,.76)); float a=acos(clamp(dot(v,md),-1.,1.)); float disc=smoothstep(.034,.0325,a); vec2 q=(v.xy-md.xy)*70.; c=mix(c,vec3(1.,.95,.82)*(.82+.25*n(q)),disc); c+=vec3(.25,.24,.3)*exp(-a*13.)+vec3(.05,.05,.08)*exp(-a*3.);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const s = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 20), m); s.renderOrder = -10; s.frustumCulled = false; group.add(s);
  // uzaktaki şehir silueti
  const [c, x] = mkCanvas(2048, 256), r = rng(77);
  for (const [col, lo, hi, lit] of [["#141930", 90, 200, 0.12], ["#0b0f20", 40, 130, 0.22]]) for (let X = 0; X < 2048;) { const w = r.range(26, 80) | 0, h = r.range(lo, hi) | 0; x.fillStyle = col; x.fillRect(X, 256 - h, w, h); for (let a = X + 4; a < X + w - 5; a += 8) for (let b = 262 - h; b < 250; b += 11) if (r() < lit) { x.fillStyle = r.pick(["#ffcf8a", "#ffe6b8", "#9fc4ff"]); x.globalAlpha = r.range(0.35, 0.9); x.fillRect(a, b, 4, 5); x.globalAlpha = 1; } X += w; }
  const t = mkTex(c, { repeat: true }); t.repeat.set(2, 1);
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(120, 120, 34, 48, 1, true), new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.BackSide, fog: false, depthWrite: false })); cyl.position.y = 15; cyl.renderOrder = -9; cyl.frustumCulled = false; group.add(cyl);
}

/* ── araba ── */
function carParts(b, color, taxi) { // b: Batch · ileri = +x
  const side = (pts, w, bevel) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); const g = new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 6 }); g.translate(0, 0, -w / 2 + bevel); return g; };
  const arch = (cx) => Array.from({ length: 9 }, (_, i) => { const a = Math.PI - i / 8 * Math.PI; return [cx + Math.cos(a) * 0.37, 0.3 + Math.sin(a) * 0.36]; });
  b.add("paint", side([[-2.02, 0.3], ...arch(-1.28), ...arch(1.3), [2.02, 0.3], [2.06, 0.62], [1.98, 0.8], [0.98, 0.9], [-1.35, 0.92], [-2.04, 0.86]], 1.64, 0.05), { c: color });
  b.add("glass", side([[0.92, 0.9], [0.36, 1.36], [-0.95, 1.38], [-1.42, 0.92]], 1.42, 0.05), { c: "#0a0d12" });
  b.box("paint", 1.28, 0.05, 1.36, -0.3, 1.41, 0, color);
  for (const z of [-0.725, 0.725]) { b.add("paint", new THREE.BoxGeometry(0.72, 0.05, 0.04), { p: [0.65, 1.14, z], r: [0, 0, -0.69], c: color }); b.box("paint", 0.06, 0.5, 0.04, -0.22, 1.14, z, color); b.add("paint", new THREE.BoxGeometry(0.64, 0.09, 0.04), { p: [-1.17, 1.15, z], r: [0, 0, 0.78], c: color }); b.box("chrome", 2.9, 0.025, 0.02, 0, 0.68, z * 1.135, "#dddddd"); b.box("dark", 0.16, 0.03, 0.03, 0.05, 0.8, z * 1.135, "#111111"); b.box("dark", 0.12, 0.1, 0.14, 0.78, 0.98, z * 1.14, "#111111"); }
  b.box("dark", 0.12, 0.13, 1.66, 2.06, 0.4, 0, "#15151a"); b.box("dark", 0.12, 0.13, 1.66, -2.06, 0.42, 0, "#15151a"); b.box("dark", 0.03, 0.17, 0.82, 2.075, 0.68, 0, "#08080a");
  for (const x of [2.13, -2.13]) b.box("plate", 0.015, 0.1, 0.46, x, 0.42, 0, "#e8e8e8");
  for (const z of [-0.6, 0.6]) { b.box("head", 0.04, 0.17, 0.3, 2.07, 0.68, z, "#ffffff"); b.box("tail", 0.04, 0.15, 0.34, -2.09, 0.7, z, "#ff2020"); }
  for (const x of [-1.28, 1.3]) for (const z of [-0.72, 0.72]) { b.cyl("dark", 0.31, 0.31, 0.2, x, 0.31, z, "#0c0c0e", 20, { r: [Math.PI / 2, 0, 0] }); b.cyl("chrome", 0.19, 0.19, 0.22, x, 0.31, z, "#d0d4da", 10, { r: [Math.PI / 2, 0, 0] }); b.cyl("dark", 0.06, 0.06, 0.24, x, 0.31, z, "#222222", 8, { r: [Math.PI / 2, 0, 0] }); }
  if (taxi) b.box("taxi", 0.2, 0.14, 0.5, -0.25, 1.51, 0, "#ffd84a");
}

export function buildStreet({ scene, quality, envMap, glowSprite, isTouch, profile, reduceMotion }) {
  const std = (o) => streetStd(envMap, o);
  const root = new THREE.Group(); scene.add(root);
  const solid = new THREE.Group(); root.add(solid);          // yansıması da çizilecek olanlar
  const Q = quality.set, r = rng(2024);
  const boxes = [], circles = [], interactives = [], updates = [];
  const block = (x0, x1, z0, z1) => boxes.push([x0, x1, z0, z1]);
  buildSky(root);

  const plaster = facadeTexture(), brick = brickTexture(), pave = pavingTexture(), asphN = noiseCanvas(512, { cells: 5, octaves: 4, seed: 31 });
  const V = (o) => std(Object.assign({ vertexColors: true, envMapIntensity: 0.35 }, o));
  const mats = {
    wall: V({ map: plaster, bumpMap: plaster, bumpScale: 0.8, roughness: 0.93 }), brick: V({ map: brick, bumpMap: brick, bumpScale: 1.5, roughness: 0.88 }),
    trim: V({ roughness: 0.7 }), metal: V({ metalness: 0.75, roughness: 0.42, envMapIntensity: 0.9 }), pave: V({ map: pave, bumpMap: pave, bumpScale: 1.2, roughness: 0.62, envMapIntensity: 0.5 }),
    wood: V({ map: plaster, roughness: 0.6 }), emit: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), line: V({ roughness: 0.7, transparent: true, opacity: 0.72, polygonOffset: true, polygonOffsetFactor: -2 }),
    grass: V({ map: grassTexture(), roughness: 1, envMapIntensity: 0.1 }), canvas: V({ roughness: 0.85, side: THREE.DoubleSide }), bark: V({ map: plaster, bumpMap: plaster, bumpScale: 3, roughness: 1 }),
  };
  const B = new Batch(bakeLight), G = new Batch(bakeLight); // B: yansıyan binalar · G: zemin ve küçük eşya
  const wins = [];                                         // {x,y,z,ry,w,h,cell,lit,depth,curtain,col}
  const signs = [], signList = [];
  const sign = (text, col, w, h, x, y, z, ry, bg) => { signs.push([w, h, signList.length, x, y, z, ry]); signList.push([text, col, bg]); };

  /* bina: face = +1 cephe +z'ye, -1 cephe -z'ye bakar */
  const TONES = ["#a8937a", "#8d6f5e", "#7c8a8c", "#a39a86", "#94655a", "#8a8470", "#6f7f8f", "#b09a72"];
  function building(x0, x1, zf, face, floors, tone, shop, cell, opt = {}) {
    const w = x1 - x0, cx = (x0 + x1) / 2, D = opt.depth || 11, base = opt.base || 3.7, FH = 3, H = base + floors * FH, z = (o) => zf + face * o, ry = face > 0 ? 0 : Math.PI, key = opt.brick ? "brick" : "wall";
    const P = (pw, ph, px, py, off, col, k = key, uv = opt.brick ? 0.5 : 0.22) => B.add(k, new THREE.PlaneGeometry(pw, ph, Math.max(1, pw / 0.9 | 0), Math.max(1, ph / 0.9 | 0)), { p: [px, py, z(off)], r: [0, ry, 0], c: col, uv });
    P(w, H - base, cx, (H + base) / 2, 0, tone);
    for (const s of [-1, 1]) B.add(key, new THREE.PlaneGeometry(D, H, 6, 5), { p: [cx + s * w / 2, H / 2, z(-D / 2)], r: [0, s * Math.PI / 2, 0], c: tone, uv: 0.22 });
    B.box("trim", w, 0.2, D, cx, H, z(-D / 2), "#3c3a3a"); B.box("trim", w + 0.12, 0.34, 0.3, cx, H + 0.1, z(0.06), "#b5ab99"); B.box("trim", w + 0.06, 0.2, 0.18, cx, base, z(0.06), "#b5ab99");
    const n = Math.max(2, Math.round(w / 2.3)), step = w / n;
    for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) {
      const wx = x0 + step * (i + 0.5), balcony = opt.balcony !== false && (i + (opt.shift || 0)) % 3 === 1, ww = balcony ? 1.5 : 1.15, wh = balcony ? 2.1 : 1.5, wy = base + f * FH + (balcony ? 1.2 : 1.55), lit = r() < 0.52;
      wins.push({ x: wx, y: wy, z: z(0.02), ry, w: ww, h: wh, cell: r() * 4 | 0, lit: lit ? r.range(0.55, 1.15) : 0.015, depth: r.range(2.2, 3.4), cur: r() < 0.7 ? r.range(0.06, 0.34) : 0, col: lit ? r.pick(["#ffd9a0", "#ffcf8c", "#ffe8c8", "#cfe0ff", "#ffc27a"]) : "#8090b0" });
      const fr = "#d5cdbd", t = 0.07;
      B.box("trim", ww + 0.2, t, 0.14, wx, wy + wh / 2 + t / 2, z(0.07), fr); B.box("trim", ww + 0.32, t, 0.24, wx, wy - wh / 2 - t / 2, z(0.1), fr);
      for (const s of [-1, 1]) B.box("trim", t, wh, 0.12, wx + s * (ww / 2 + t / 2), wy, z(0.06), fr);
      B.box("trim", 0.045, wh, 0.07, wx, wy, z(0.045), fr);
      if (balcony) {
        const by = base + f * FH + 0.1, bw = Math.min(step - 0.1, 2.3); B.box("trim", bw, 0.13, 1.0, wx, by, z(0.5), "#a79e8e");
        B.box("metal", bw, 0.05, 0.05, wx, by + 0.98, z(0.98), "#25272d"); for (const s of [-1, 1]) B.box("metal", 0.05, 0.05, 1, wx + s * (bw / 2 - 0.02), by + 0.98, z(0.5), "#25272d");
        for (let k = 0; k <= 12; k++) B.box("metal", 0.022, 0.92, 0.022, wx - bw / 2 + 0.02 + k * (bw - 0.04) / 12, by + 0.5, z(0.98), "#25272d");
        if (r() < 0.55) for (let k = 0; k < 4; k++) { const px = wx - bw / 2 + 0.3 + k * (bw - 0.6) / 3; B.cyl("trim", 0.1, 0.075, 0.17, px, by + 0.16, z(0.82), "#a4532f", 8); B.add("trim", new THREE.IcosahedronGeometry(0.17, 0), { p: [px, by + 0.36, z(0.82)], c: r.pick(["#3f6d30", "#4c7a36", "#b0455c"]) }); }
        else if (r() < 0.7) for (let k = 0; k < 5; k++) B.add("canvas", new THREE.PlaneGeometry(0.3, r.range(0.45, 0.72)), { p: [wx - bw / 2 + 0.3 + k * 0.4, by + 0.78, z(1.06)], r: [0, ry, r.range(-0.03, 0.03)], c: r.pick(["#c9d4e0", "#c46a5a", "#5d84a8", "#dbc98a", "#8fae88"]) }); // çamaşır
      } else if (r() < 0.22) { B.box("trim", 0.78, 0.52, 0.3, wx + step * 0.12, wy - wh / 2 - 0.42, z(0.2), "#c9c9c4"); B.cyl("metal", 0.19, 0.19, 0.02, wx + step * 0.12, wy - wh / 2 - 0.42, z(0.36), "#3a3d42", 16, { r: [Math.PI / 2, 0, 0] }); } // klima
    }
    B.cyl("metal", 0.05, 0.05, H, x0 + 0.16, H / 2, z(0.08), "#54565c", 8);
    // çatı: su deposu, güneş paneli, çanak anten
    for (let k = 0; k < 2; k++) { const px = r.range(x0 + 1.4, x1 - 1.4); B.cyl("trim", 0.45, 0.45, 1.3, px, H + 1.25, z(-2.6), "#8f959c", 14, { r: [0, 0, Math.PI / 2] }); B.add("metal", new THREE.BoxGeometry(1.7, 0.06, 1.3), { p: [px, H + 0.7, z(-1.5)], r: [face * 0.7, 0, 0], c: "#18233c" }); B.add("trim", new THREE.SphereGeometry(0.42, 12, 6, 0, TAU, 0, 0.9), { p: [px + 1.2, H + 0.9, z(-0.6)], r: [face * -0.9 + Math.PI, 0, 0], c: "#c5c8cc" }); }
    // zemin kat
    if (shop) {
      const [name, col] = shop, inner = w - 0.7, dw = 1.05, sw = inner - dw - 0.25;
      P(w, 0.5, cx, 0.25, 0, "#4c4844", "brick", 0.5); P(w, base - 2.75, cx, (base + 2.75) / 2, 0, "#3a3734"); for (const s of [-1, 1]) P(0.38, 2.3, cx + s * (w / 2 - 0.19), 1.62, 0, "#4c4844");
      const sx = x0 + 0.35 + sw / 2, dx = x1 - 0.35 - dw / 2;
      wins.push({ x: sx, y: 1.62, z: z(0.02), ry, w: sw, h: 2.25, cell, lit: 1.35, depth: 2.8, cur: 0, col: "#ffe9c8" }, { x: dx, y: 1.38, z: z(0.02), ry, w: dw, h: 2.73, cell, lit: 1.0, depth: 2.8, cur: 0, col: "#ffe9c8" });
      const fr = "#23262c"; B.box("metal", inner, 0.09, 0.16, cx, 2.78, z(0.08), fr); for (const px of [x0 + 0.35, sx, sx + sw / 2 + 0.12, x1 - 0.35]) B.box("metal", 0.08, 2.76, 0.14, px, 1.39, z(0.07), fr); B.box("metal", 0.04, 0.5, 0.05, dx - 0.36, 1.1, z(0.12), "#b8bcc2");
      B.box("metal", w - 0.5, 0.86, 0.14, cx, 3.27, z(0.1), "#14151a"); sign(name, col, w - 0.7, 0.72, cx, 3.27, z(0.18), ry);
      const aw = 7, len = 1.25; for (let k = 0; k < aw; k++) B.add("canvas", new THREE.PlaneGeometry(inner / aw, len), { p: [cx - inner / 2 + inner / aw * (k + 0.5), 2.62, z(0.62)], r: [face * -1.17, 0, 0], c: k % 2 ? "#d9d2c0" : opt.awning || "#8f2a2a" });
      L(cx, 2.3, z(0.8), col, 7, 5.5); L(sx, 1.6, z(0.7), "#ffd9a0", 6, 5);
    } else if (!opt.noGround) P(w, base, cx, base / 2, 0, tone);
    return H;
  }
  const near = [[-45, -38.4], [-38.4, -31.6], [-31.6, -25], [-25, -19.4], [-19.4, -13.2], [-13.2, -6.92], null, [6.92, 13], [13, 19.2], [19.2, 25], [25, 31.6], [31.6, 38.2], [38.2, 45]];
  const nShop = { 3: [0, 9], 4: [1, 9], 5: [2, 8], 7: [4, 6], 8: [5, 10], 9: [6, 11] };
  // ışıklar köşelere pişirildiği için dükkân ışıkları önce eklenmeli: iki geçiş
  const specs = [];
  near.forEach((q, i) => q && specs.push([q[0], q[1], FACE, 1, 2 + ((i * 7) % 3), TONES[i % 8], nShop[i] ? SHOPS_NEAR[nShop[i][0]] : i === 2 ? ["FIRIN", "#ffb000"] : i === 10 ? ["KAFE", "#ff9a5c"] : ["DEPO", "#8fa3c4"], nShop[i] ? nShop[i][1] : 4 + i % 8, { shift: i, brick: i % 4 === 1, awning: ["#8f2a2a", "#2a5a4a", "#2a3f7a", "#8a6a1e"][i % 4] }]));
  const farX = [[-45, -38], [-38, -32], [-32, -25.6], [-25.6, -19.2], [-19.2, -13], [13, 19.4], [19.4, 25.6], [25.6, 32], [32, 38.4], [38.4, 45]], fShop = [["MANAV", "#7dff9b", 11], ["OTO TAMİR", "#ff8a3d", 4], ["SAHAF", "#ffcf6b", 9], [...SHOPS_FAR[0], 4], [...SHOPS_FAR[1], 5], [...SHOPS_FAR[2], 6], [...SHOPS_FAR[3], 7], ["NALBUR", "#ffb347", 4], ["PASTANE", "#ff9ad0", 6], ["DEPO", "#8fa3c4", 8]];
  farX.forEach((q, i) => specs.push([q[0], q[1], FAR, -1, 3 + ((i * 5) % 3), TONES[(i * 3 + 2) % 8], fShop[i].slice(0, 2), fShop[i][2], { shift: i + 1, brick: i % 3 === 2, depth: 16, awning: ["#2a5a4a", "#8a6a1e", "#8f2a2a", "#2a3f7a"][i % 4] }]));
  specs.forEach(([x0, x1, zf, face, , , shop]) => { const cx = (x0 + x1) / 2; L(cx, 2.3, zf + face * 0.8, shop[1], 7, 5.5); L(cx - 0.6, 1.6, zf + face * 0.7, "#ffd9a0", 6, 5); });
  const nl = LIGHTS.length; specs.forEach((s) => building(...s)); LIGHTS.length = nl;
  // salonun üst katları ve dış cephesi
  building(-6.92, 6.92, FACE, 1, 3, "#8a6250", null, 0, { base: 4.55, brick: true, noGround: true, shift: 2 });
  for (const s of [-1, 1]) B.add("brick", new THREE.PlaneGeometry(1.32, 4.55, 3, 8), { p: [s * 6.26, 2.27, FACE + 0.012], c: "#8a6250", uv: 0.5 });
  B.add("brick", new THREE.PlaneGeometry(4.95, 0.72, 8, 2), { p: [-3.125, 0.36, FACE + 0.012], c: "#8a6250", uv: 0.5 }).add("brick", new THREE.PlaneGeometry(4.95, 0.72, 8, 2), { p: [3.125, 0.36, FACE + 0.012], c: "#8a6250", uv: 0.5 });
  B.box("metal", 11.4, 1.24, 0.3, 0, 3.92, FACE + 0.15, "#15101c");
  signs.push([10.6, 1.02, signList.length, 0, 3.92, FACE + 0.31, 0]); signList.push(["PROJE SALONU", "#ff4fae", "#120a18"]);
  // Yol sonunu kapatan binalar
  for (const s of [-1, 1]) { B.add("wall", new THREE.PlaneGeometry(22, 16, 4, 4), { p: [s * 66, 8, 18], r: [0, -s * Math.PI / 2, 0], c: "#77706a", uv: 0.22 }); for (let f = 0; f < 4; f++) for (let k = 0; k < 7; k++) wins.push({ x: s * 65.95, y: 3 + f * 3, z: 9.6 + k * 2.8, ry: -s * Math.PI / 2, w: 1.2, h: 1.5, cell: k % 4, lit: r() < 0.6 ? 1 : 0.02, depth: 2.5, cur: 0.15, col: "#ffd9a0" }); }

  /* ── Katkı Apartmanı: son 26 haftanın her günü bir pencere ── */
  const WEEKS = 26, cal = (profile && profile.contributions) || { total: 0, days: [] };
  const AZ = PARK_Z, AH = 19.5, dark = "#77727e";
  B.add("brick", new THREE.PlaneGeometry(26, AH, 22, 16), { p: [0, AH / 2, AZ], r: [0, Math.PI, 0], c: dark, uv: 0.4 }); B.box("trim", 26.3, 0.4, 0.5, 0, AH, AZ, "#8a8590"); B.box("trim", 26.2, 0.18, 0.3, 0, 3.55, AZ, "#8a8590");
  B.box("metal", 2.2, 2.7, 0.14, 0, 1.35, AZ - 0.07, "#2b2024"); for (const s of [-1, 1]) B.box("emit", 0.3, 0.42, 0.12, s * 1.6, 2.2, AZ - 0.1, "#ffd28a", { lit: false });
  sign(cal.total ? `${cal.total} KATKI` : "GITHUB", "#5dff8f", 7, 1.0, 0, 3.02 + 0.02, AZ - 0.2, Math.PI);
  sign("KATKI APARTMANI", "#5dff8f", 13, 1.7, 0, AH + 1.35, AZ - 0.1, Math.PI, "#07110b"); for (const s of [-5, 0, 5]) B.box("metal", 0.1, 1.2, 0.1, s, AH + 0.6, AZ + 0.1, "#30333a");
  const days = cal.days.slice(-WEEKS * 7), first = days.length ? new Date(days[0][0] + "T00:00:00Z").getUTCDay() : 0;
  const cg = new THREE.PlaneGeometry(0.72, 1.35), cmat = new THREE.MeshBasicMaterial({ toneMapped: false }), cells = new THREE.InstancedMesh(cg, cmat, WEEKS * 7), o = new THREE.Object3D(), LV = ["#161a22", "#1d6b3a", "#29a352", "#48d36a", "#9dffb0"].map((h, i) => lin(h).multiplyScalar(i ? 1 + i * 0.12 : 1)), info = [];
  for (let k = 0; k < WEEKS * 7; k++) {
    const week = k / 7 | 0, dow = k % 7, d = days[k - first] || null; info.push(d);
    o.position.set(12.2 - week * 0.976, 17.6 - dow * 2.02, AZ - 0.06); o.rotation.y = Math.PI; o.updateMatrix(); cells.setMatrixAt(k, o.matrix); cells.setColorAt(k, LV[d ? d[2] : 0]);
    B.box("trim", 0.9, 0.07, 0.16, o.position.x, o.position.y - 0.71, AZ - 0.08, "#8a8590");
  }
  cells.computeBoundingSphere(); cells.userData.act = { range: 80, contribution: true, label: (h) => { const d = info[h.instanceId]; if (!d) return "Katkı Apartmanı"; const t = new Date(d[0] + "T00:00:00Z").toLocaleDateString("tr-TR", { day: "numeric", month: "long", timeZone: "UTC" }); return d[1] ? `${t} · ${d[1]} katkı` : `${t} · ışıklar kapalı`; }, color: "#5dff8f", type: "contributions" };
  solid.add(cells); interactives.push(cells);

  /* ── zemin ── */
  const plane = (key, w, d, x, y, z, c, uv, seg = 0.8) => G.add(key, new THREE.PlaneGeometry(w, d, Math.ceil(w / seg), Math.ceil(d / seg)), { p: [x, y, z], r: [-Math.PI / 2, 0, 0], c, uv });
  plane("pave", 132, 3.1, 0, -0.02, FACE + 1.45, "#8f8c88", 0.5); plane("pave", 132, 3.0, 0, -0.02, 23.95, "#8f8c88", 0.5);
  for (const z of [ROAD0, ROAD1]) G.add("trim", new THREE.BoxGeometry(132, 0.16, 0.24, 150, 1, 1), { p: [0, -0.095, z], c: "#a9a59c" });
  // ıslak yol: su birikintileri yarı saydam, altından baş aşağı çizilmiş sokak görünür
  const roadG = new Batch(bakeLight); roadG.add("road", new THREE.PlaneGeometry(132, 7.8, 165, 11), { p: [0, ROAD_Y, 18.4], r: [-Math.PI / 2, 0, 0], c: "#4a4b50", uv: 0.3 });
  const aN = mkTex(noiseCanvas(256, { cells: 32, octaves: 3, lo: 120, hi: 255, seed: 21, gain: 0.8 }), { repeat: true }), pN = mkTex(asphN, { repeat: true, srgb: false });
  const road = V({ map: aN, bumpMap: aN, bumpScale: 1.2, roughness: 0.6, envMapIntensity: 0.6, transparent: true });
  bakedLight(road, (s) => {
    s.uniforms.uP = { value: pN }; s.uniforms.uMir = road.userData.mirror = { value: Q.mirror ? 1 : 0 };
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vW; uniform sampler2D uP; uniform float uMir;")
      .replace("#include <map_fragment>", "#include <map_fragment>\nfloat pud=smoothstep(.5,.66,texture2D(uP,vW.xz*vec2(.045,.09)).r*.75+texture2D(uP,vW.xz*.21).r*.25+.02); vec3 vv=normalize(cameraPosition-vW); float fre=pow(1.-vv.y,2.2); diffuseColor.rgb*=mix(1.,.38,pud); diffuseColor.a=1.-uMir*mix(.13*fre,.22+.62*fre,pud);")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=mix(roughness,.08,pud);");
  }, "road");
  const roadMesh = roadG.build({ road }, root).road; roadMesh.renderOrder = -1;
  for (let x = -62; x < 62; x += 4.4) plane("line", 2.2, 0.13, x, ROAD_Y + 0.004, 19.4, "#d8d4c4", 0, 3);
  for (let k = 0; k < 10; k++) plane("line", 2.6, 0.42, 0, ROAD_Y + 0.004, 14.95 + k * 0.77, "#d8d4c4", 0, 3); // yaya geçidi
  // yolun altında kalan boşluk
  G.add("trim", new THREE.PlaneGeometry(132, 8), { p: [0, ROAD_Y - 40, 18.4], r: [-Math.PI / 2, 0, 0], c: "#000000", lit: false });

  /* ── park ── */
  plane("grass", PARK_X * 2, PARK_Z - FAR, 0, -0.03, (PARK_Z + FAR) / 2, "#d4e0c4", 0.35);
  plane("pave", 2.6, 4.4, 0, -0.012, FAR + 2.2, "#a59c8c", 0.5); plane("pave", 15.4, 1.6, 0, -0.012, 29.4, "#a59c8c", 0.5); for (const s of [-1, 1]) plane("pave", 1.6, 14, s * 6.9, -0.011, 36.4, "#a59c8c", 0.5);
  // mini saha
  const PIT = { x: 4.6, z0: 30.9, z1: 43.2 };
  plane("grass", PIT.x * 2, PIT.z1 - PIT.z0, 0, -0.008, (PIT.z0 + PIT.z1) / 2, "#cdf0a4", 0.5);
  const ln = (w, d, x, z) => plane("line", w, d, x, 0.0, z, "#e8e8e0", 0, 1.5);
  ln(PIT.x * 2, 0.08, 0, PIT.z0 + 0.1); ln(PIT.x * 2, 0.08, 0, PIT.z1 - 0.1); ln(0.08, PIT.z1 - PIT.z0, -PIT.x + 0.1, 37.05); ln(0.08, PIT.z1 - PIT.z0, PIT.x - 0.1, 37.05); ln(PIT.x * 2, 0.08, 0, 37.05);
  G.add("line", new THREE.RingGeometry(1.2, 1.28, 40), { p: [0, 0.0, 37.05], r: [-Math.PI / 2, 0, 0], c: "#e8e8e0" });
  // kale
  const GOAL = { z: 43.0, w: 1.5, h: 1.7 };
  for (const s of [-1, 1]) { G.cyl("trim", 0.045, 0.045, GOAL.h, s * GOAL.w, GOAL.h / 2, GOAL.z, "#f0f0ea", 10); G.add("metal", new THREE.CylinderGeometry(0.02, 0.02, 1.9, 6), { p: [s * GOAL.w, GOAL.h / 2, GOAL.z + 0.42], r: [-0.46, 0, 0], c: "#9a9da3" }); circles.push([s * GOAL.w, GOAL.z, 0.3]); }
  G.cyl("trim", 0.045, 0.045, GOAL.w * 2 + 0.09, 0, GOAL.h, GOAL.z, "#f0f0ea", 10, { r: [0, 0, Math.PI / 2] });
  { const [c, x] = mkCanvas(64, 64); x.strokeStyle = "#fff"; x.lineWidth = 4; x.strokeRect(0, 0, 64, 64); const t = mkTex(c, { repeat: true }); t.repeat.set(24, 14); const net = new THREE.Mesh(new THREE.PlaneGeometry(GOAL.w * 2, 1.9), new THREE.MeshBasicMaterial({ map: t, color: 0x9a9a9a, transparent: true, alphaTest: 0.2, side: THREE.DoubleSide })); net.position.set(0, GOAL.h / 2, GOAL.z + 0.42); net.rotation.x = -0.46; root.add(net); }
  // çit: girişin iki yanı
  const hedge = (w, d, x, z) => { const n = Math.ceil(Math.max(w, d) / 0.34); for (let k = 0; k < n; k++) for (let j = 0; j < 2; j++) G.add("grass", new THREE.IcosahedronGeometry(0.36, 1), { p: [x + (w > d ? -w / 2 + (k + 0.5) * w / n : r.range(-0.06, 0.06)), 0.22 + j * 0.32, z + (d >= w ? -d / 2 + (k + 0.5) * d / n : r.range(-0.06, 0.06))], r: [r() * 3, r() * 3, 0], s: [1, 0.85, 0.8], c: r.pick(["#6f8a4c", "#5d7a3e", "#7b9455"]), uv: 0.9 }); block(x - w / 2 - 0.1, x + w / 2 + 0.1, z - d / 2 - 0.15, z + d / 2 + 0.15); };
  hedge(10.6, 0.6, -7.6, FAR + 0.5); hedge(10.6, 0.6, 7.6, FAR + 0.5);
  // bank
  const benches = [];
  const bench = (x, z, ry) => { const c = Math.cos(ry), s = Math.sin(ry), post = new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z); for (let k = 0; k < 4; k++) G.box("wood", 1.7, 0.035, 0.1, 0, 0.45, -0.17 + k * 0.12, "#9a6232", { post }); for (let k = 0; k < 3; k++) G.add("wood", new THREE.BoxGeometry(1.7, 0.1, 0.03), { p: [0, 0.6 + k * 0.13, -0.26 - k * 0.03], r: [-0.2, 0, 0], c: "#9a6232", post }); for (const q of [-0.7, 0.7]) { G.box("metal", 0.05, 0.44, 0.42, q, 0.22, 0, "#1d1f24", { post }); G.add("metal", new THREE.BoxGeometry(0.05, 0.5, 0.05), { p: [q, 0.68, -0.29], r: [-0.2, 0, 0], c: "#1d1f24", post }); } circles.push([x, z, 0.62]);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1, 0.6), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(x, 0.5, z); hit.rotation.y = ry; hit.userData.act = { type: "bench", range: 3.5, label: "Bank · otur", color: "#ffb347", pos: new THREE.Vector3(x + s * 0.05, 1.12, z + c * 0.05), look: new THREE.Vector3(x + s * 6, 1.35, z + c * 6) }; root.add(hit); interactives.push(hit); benches.push(hit); };
  bench(-9.3, 30.6, Math.PI); bench(9.3, 30.6, Math.PI); bench(-8.2, 35.5, Math.PI / 2); bench(8.2, 35.5, -Math.PI / 2); bench(-10.2, FACE + 0.85, 0);

  /* ── lambalar ── */
  const lampGlow = (x, y, z, s, op) => { const g = glowSprite(0xffb766, s, s, op); g.position.set(x, y, z); solid.add(g); return g; };
  const post = (x, z, dir) => { B.cyl("metal", 0.05, 0.085, 5, x, 2.5, z, "#24272e", 10); B.cyl("metal", 0.12, 0.15, 0.5, x, 0.25, z, "#24272e", 10); B.add("metal", new THREE.TorusGeometry(0.6, 0.035, 6, 12, Math.PI / 2), { p: [x, 4.4, z + dir * 0.6], r: [0, dir > 0 ? Math.PI / 2 : -Math.PI / 2, 0], c: "#24272e" }); B.box("metal", 0.26, 0.1, 0.62, x, 5.0, z + dir * 0.85, "#24272e"); B.box("emit", 0.2, 0.03, 0.5, x, 4.94, z + dir * 0.85, "#ffe0b0", { lit: false }); lampGlow(x, 4.85, z + dir * 0.85, 2.1, 0.5); circles.push([x, z, 0.32]); };
  NEAR_LAMPS.forEach((x) => post(x, 14.0, -1)); FAR_LAMPS.forEach((x) => post(x, 22.9, 1));
  PARK_LAMPS.forEach(([x, z]) => { G.cyl("metal", 0.035, 0.06, 2.9, x, 1.45, z, "#1f2420", 8); G.add("emit", new THREE.SphereGeometry(0.17, 14, 10), { p: [x, 3.02, z], c: "#ffedcc", lit: false }); G.cyl("metal", 0.05, 0.19, 0.1, x, 3.2, z, "#1f2420", 10); lampGlow(x, 3.02, z, 1.5, 0.5); circles.push([x, z, 0.3]); });

  /* ── ağaçlar ── */
  const leaves = [];
  const tree = (x, z, h, R, tone) => {
    const lean = r.range(-0.15, 0.15), top = new THREE.Vector3(x + lean, h * 0.62, z + r.range(-0.15, 0.15)), curve = new THREE.CatmullRomCurve3([new THREE.Vector3(x, -0.1, z), new THREE.Vector3(x + lean * 0.3 + 0.05, h * 0.3, z), top]);
    const tub = (cv, r0, r1, seg) => { const g = new THREE.TubeGeometry(cv, seg, 1, 7), P = g.attributes.position, c = new THREE.Vector3(); for (let i = 0; i <= seg; i++) { cv.getPointAt(i / seg, c); const k = lerp(r0, r1, i / seg) * (i === 0 ? 1.5 : 1); for (let j = 0; j <= 7; j++) { const q = i * 8 + j; P.setXYZ(q, c.x + (P.getX(q) - c.x) * k, c.y + (P.getY(q) - c.y) * k, c.z + (P.getZ(q) - c.z) * k); } } return g; };
    B.add("bark", tub(curve, h * 0.032, h * 0.02, 6), { c: "#6d5a48", uv: 0.8 });
    const blobs = []; for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + r(), e = new THREE.Vector3(top.x + Math.cos(a) * R * 0.62, h * r.range(0.68, 0.95), top.z + Math.sin(a) * R * 0.62); B.add("bark", tub(new THREE.QuadraticBezierCurve3(top.clone().setY(h * r.range(0.45, 0.6)), new THREE.Vector3(lerp(top.x, e.x, 0.4), e.y * 0.85, lerp(top.z, e.z, 0.4)), e), h * 0.013, h * 0.004, 4), { c: "#6d5a48", uv: 0.8 }); blobs.push([e, R * r.range(0.42, 0.6)]); } blobs.push([new THREE.Vector3(top.x, h * 0.95, top.z), R * 0.6]);
    const n = Math.round(R * 78 * Q.leaves), Lc = [1, 1, 1];
    for (let k = 0; k < n; k++) { const [c, br] = blobs[k % 7], u = r() * 2 - 1, a = r() * TAU, q = Math.cbrt(r.range(0.25, 1)) * br, s = Math.sqrt(1 - u * u), p = [c.x + Math.cos(a) * s * q, c.y + u * q * 0.75, c.z + Math.sin(a) * s * q]; bakeLight(...p, 0, -0.4, 0.6, Lc); const v = r.range(0.55, 1) * (0.62 + 0.38 * (u * 0.5 + 0.5)); leaves.push([p, [r() * TAU, r() * TAU, r() * TAU], r.range(0.5, 0.85) * (R / 1.9), [tone[0] * v * Lc[0], tone[1] * v * Lc[1], tone[2] * v * Lc[2]]]); }
    circles.push([x, z, 0.4]);
  };
  const GREEN = [0.85, 1, 0.75], GOLD = [1.5, 1.05, 0.4], RUST = [1.55, 0.75, 0.35];
  tree(-10.8, 34, 6.2, 2.4, GREEN); tree(10.9, 33.6, 5.8, 2.3, GOLD); tree(-10.4, 41, 7, 2.6, RUST); tree(10.4, 41.2, 6.8, 2.6, GREEN); tree(-10.8, 28.1, 4.8, 1.8, GOLD); tree(10.9, 27.9, 5, 1.8, GREEN);
  for (const [x, z, c] of [[-21, 13.7, GREEN], [-9.6, 13.7, GOLD], [11, 13.7, GREEN], [22, 13.7, RUST], [-16.5, 23.1, GREEN], [17, 23.1, GOLD]]) { tree(x, z, 4.7, 1.45, c); G.box("trim", 1, 0.06, 1, x, 0.0, z, "#5a4a3a"); }
  const wind = { value: 0 };
  const leafT = leafTexture(), leafM = std({ map: leafT, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8, envMapIntensity: 0.2 });
  const sway = (amp) => (s) => { s.uniforms.uT = wind; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT;").replace("#include <begin_vertex>", `vec3 transformed=position; vec3 ip=vec3(instanceMatrix[3]); ${amp}`); };
  bakedLight(leafM, sway("transformed.xy+=vec2(sin(uT*1.3+ip.x*1.7+ip.y),cos(uT*1.1+ip.z*2.))*.06;"), "leaf");
  const leafMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), leafM, leaves.length), tc = new THREE.Color();
  leaves.forEach(([p, e, s, c], i) => { o.position.set(...p); o.rotation.set(...e); o.scale.setScalar(s); o.updateMatrix(); leafMesh.setMatrixAt(i, o.matrix); leafMesh.setColorAt(i, tc.setRGB(...c)); }); o.scale.setScalar(1);
  leafMesh.frustumCulled = false; solid.add(leafMesh);
  // çimen
  let grass = null;
  if (Q.grass) {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-0.011, 0, 0, 0.011, 0, 0, 0, 0.17, 0.02], 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    const gm = std({ side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.1 }); bakedLight(gm, sway("transformed.x+=position.y*position.y*6.*sin(uT*1.6+ip.x*.9+ip.z*.7)*.35;"), "blade");
    grass = new THREE.InstancedMesh(g, gm, Q.grass); const Lc = [1, 1, 1]; let i = 0;
    while (i < Q.grass) { const x = r.range(-12.8, 12.8), z = r.range(FAR + 0.9, PARK_Z - 0.2); if ((Math.abs(x) < PIT.x + 0.1 && z > PIT.z0 - 0.1 && z < PIT.z1) || (Math.abs(x) < 1.4 && z < 30) || (z > 28.5 && z < 30.3 && Math.abs(x) < 7.8) || (Math.abs(Math.abs(x) - 6.9) < 0.9 && z > 28.5 && z < 43.5)) continue; o.position.set(x, -0.03, z); o.rotation.set(r.range(-0.35, 0.35), r() * TAU, 0); o.scale.set(1, r.range(0.5, 1.15), 1); o.updateMatrix(); grass.setMatrixAt(i, o.matrix); bakeLight(x, 0, z, 0, 1, 0, Lc); const v = r.range(0.05, 0.11); grass.setColorAt(i, tc.setRGB(v * 0.75 * Lc[0], v * 1.05 * Lc[1], v * 0.35 * Lc[2])); i++; }
    o.scale.set(1, 1, 1); grass.computeBoundingSphere(); root.add(grass);
  }

  /* ── kaldırımdaki eşyalar ── */
  const act = (w, h, d, x, y, z, a) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false })); m.position.set(x, y, z); m.userData.act = Object.assign({ range: 4.5 }, a); root.add(m); interactives.push(m); return m; };
  const poster = (w, h, W, H, draw, x, y, z, ry, glow = 1) => { const [c, q] = mkCanvas(W, H), t = mkTex(c); draw(q, W, H); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })); m.material.color.setScalar(glow); m.position.set(x, y, z); m.rotation.y = ry; root.add(m); return { m, redraw(d) { d(q, W, H); t.needsUpdate = true; } }; };
  // gazoz otomatı
  const VX = 6.26, VZ = FACE + 0.38;
  G.box("trim", 0.95, 1.85, 0.7, VX, 0.925, VZ, "#a81c24"); block(VX - 0.48, VX + 0.48, FACE, VZ + 0.35);
  poster(0.84, 1.66, 420, 830, (x, W, H) => { x.fillStyle = "#c4202b"; x.fillRect(0, 0, W, H); x.fillStyle = "#fff6e0"; x.fillRect(20, 20, W - 40, 110); x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#c4202b"; fitText(x, "GAZOZ", 78, 340); x.fillText("GAZOZ", W / 2, 80); x.fillStyle = "#eaf6ff"; x.fillRect(24, 150, 270, 470); const cs = ["#2ea043", "#f0b429", "#e5484d", "#3e8ed0"]; for (let a = 0; a < 4; a++) { for (let b = 0; b < 5; b++) { const X = 42 + b * 50, Y = 172 + a * 114; x.fillStyle = cs[a]; x.fillRect(X, Y, 36, 78); x.fillStyle = "rgba(255,255,255,.5)"; x.fillRect(X + 5, Y, 6, 78); x.fillStyle = "#c9ced6"; x.fillRect(X, Y - 5, 36, 7); } x.fillStyle = "#8a94a3"; x.fillRect(28, 254 + a * 114, 262, 8); } x.fillStyle = "#23262e"; x.fillRect(312, 150, 84, 470); x.fillStyle = "#5dff8f"; x.font = '22px "Press Start 2P"'; x.fillText("1 J", 354, 200); for (let k = 0; k < 4; k++) { x.fillStyle = cs[k]; x.beginPath(); x.arc(354, 290 + k * 70, 22, 0, TAU); x.fill(); } x.fillStyle = "#0b0c10"; x.fillRect(40, 660, 340, 120); }, VX, 0.94, VZ + 0.352, 0, 0.95);
  act(1, 1.9, 0.8, VX, 0.95, VZ, { type: "vending", label: "Gazoz otomatı · jeton at", color: "#ff5c5c", drop: new THREE.Vector3(VX - 0.05, 0.2, VZ + 0.42) });
  // profil panosu
  const BX = -6.26; G.box("metal", 1.14, 1.72, 0.1, BX, 1.62, FACE + 0.06, "#2b2e36");
  const board = poster(1.02, 1.6, 640, 1004, () => {}, BX, 1.62, FACE + 0.115, 0, 0.92); act(1.2, 1.8, 0.3, BX, 1.62, FACE + 0.15, { type: "profile", label: "Erkan Göçmen · GitHub panosu", color: "#8fd8ff" });
  // telefon kulübesi
  const PX = 9.4, PZ = FACE + 0.62, red = "#a3161d";
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) G.box("trim", 0.09, 2.3, 0.09, PX + a * 0.42, 1.15, PZ + b * 0.42, red); G.box("trim", 1.02, 0.24, 1.02, PX, 2.4, PZ, red); G.box("trim", 0.94, 0.08, 0.94, PX, 0.04, PZ, red); G.box("trim", 0.86, 2.2, 0.04, PX, 1.15, PZ - 0.42, red);
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) G.box("trim", 0.03, 0.04, 0.8, PX + s * 0.42, 0.5 + k * 0.5, PZ, red); G.box("emit", 0.7, 0.03, 0.7, PX, 2.27, PZ, "#fff0d0", { lit: false }); G.box("metal", 0.34, 0.5, 0.16, PX, 1.4, PZ - 0.32, "#30343c"); G.add("trim", new THREE.TorusGeometry(0.09, 0.028, 8, 14, Math.PI), { p: [PX - 0.09, 1.42, PZ - 0.21], r: [0, 0, Math.PI / 2], c: "#0c0c0e" });
  for (const f of [0, 1]) sign("İLETİŞİM", "#ffe9c0", 0.92, 0.19, PX + (f ? -0.52 : 0), 2.4, PZ + (f ? 0 : 0.52), f ? -Math.PI / 2 : 0, red);
  { const gl = new THREE.Mesh(new THREE.BoxGeometry(0.84, 2, 0.8), std({ color: 0x9fc4d8, transparent: true, opacity: 0.12, roughness: 0.05, envMapIntensity: 1.4, depthWrite: false })); gl.position.set(PX, 1.2, PZ); root.add(gl); const pg = glowSprite(0xffe0b0, 1.6, 1.9, 0.22); pg.position.set(PX, 1.7, PZ); root.add(pg); }
  block(PX - 0.5, PX + 0.5, PZ - 0.5, PZ + 0.5); act(1.05, 2.4, 1.05, PX, 1.2, PZ, { type: "phone", label: "Telefon kulübesi · bana ulaş", color: "#ff7a7a" });
  // kedi evi ve mama kabı
  const HX = -8.2, HZ = FACE + 0.45;
  G.box("wood", 0.7, 0.42, 0.5, HX, 0.25, HZ, "#b0793f"); for (const s of [-1, 1]) G.add("wood", new THREE.BoxGeometry(0.5, 0.03, 0.62), { p: [HX + s * 0.2, 0.56, HZ], r: [0, 0, -s * 0.5], c: "#8f2a2a" }); G.add("emit", new THREE.CircleGeometry(0.14, 18), { p: [HX, 0.24, HZ + 0.253], c: "#0a0705", lit: false }); block(HX - 0.4, HX + 0.4, FACE, HZ + 0.27);
  const bowl = new THREE.Vector3(HX + 0.75, 0, HZ + 0.35); G.cyl("metal", 0.13, 0.1, 0.055, bowl.x, 0.01, bowl.z, "#c4c8ce", 18); G.cyl("metal", 0.13, 0.1, 0.055, bowl.x + 0.34, 0.01, bowl.z, "#c4c8ce", 18); G.add("trim", new THREE.CircleGeometry(0.115, 16), { p: [bowl.x + 0.34, 0.039, bowl.z], r: [-Math.PI / 2, 0, 0], c: "#7fa8c0" });
  const food = new THREE.Mesh(new THREE.SphereGeometry(0.108, 14, 6, 0, TAU, 0, Math.PI / 2), std({ color: lin("#8a5528"), roughness: 1 })); food.scale.y = 0.001; food.position.set(bowl.x, 0.03, bowl.z); root.add(food);
  act(1.5, 0.7, 0.8, HX + 0.45, 0.3, HZ + 0.15, { type: "bowl", label: "Mama kabı · doldur", color: "#ffb347" });
  // çöp kutuları, yangın musluğu, saksılar
  for (const [x, z] of [[-13.6, 13.7], [14.2, 13.7], [3.4, 27.9], [-3.4, 27.9]]) { G.cyl("metal", 0.23, 0.2, 0.75, x, 0.4, z, "#2c4a38", 14); G.add("metal", new THREE.TorusGeometry(0.23, 0.02, 6, 18), { p: [x, 0.78, z], r: [Math.PI / 2, 0, 0], c: "#1a2a20" }); circles.push([x, z, 0.42]); }
  G.cyl("trim", 0.1, 0.12, 0.55, 14.9, 0.27, 13.8, "#b3261e", 12).add("trim", new THREE.SphereGeometry(0.11, 12, 8), { p: [14.9, 0.56, 13.8], c: "#b3261e" }).cyl("trim", 0.045, 0.045, 0.34, 14.9, 0.4, 13.8, "#b3261e", 8, { r: [0, 0, Math.PI / 2] }); circles.push([14.9, 13.8, 0.35]);
  for (const x of [-1.15, 1.15]) { G.cyl("trim", 0.24, 0.17, 0.42, x, 0.2, FACE + 0.35, "#8d4a2c", 14); for (let k = 0; k < 9; k++) G.add("trim", new THREE.ConeGeometry(0.05, 0.62, 4), { p: [x + Math.cos(k) * 0.09, 0.66, FACE + 0.35 + Math.sin(k) * 0.09], r: [Math.sin(k) * 0.4, k, -Math.cos(k) * 0.4], c: k % 2 ? "#4d7a3a" : "#3c6630" }); circles.push([x, FACE + 0.35, 0.36]); }
  // bariyerler: gezilebilir alanın sonu
  for (const s of [-1, 1]) for (const z of [12.9, 23.9]) { for (let k = 0; k < 6; k++) G.box("trim", 0.05, 0.2, 0.42, s * (LIMIT_X + 0.5), 0.9, z - 1.05 + k * 0.42, k % 2 ? "#e8e4da" : "#d4581c"); for (const q of [-0.9, 0.9]) G.box("trim", 0.5, 1, 0.06, s * (LIMIT_X + 0.5), 0.5, z + q, "#d9d4c8"); sign("YOL ÇALIŞMASI", "#ffb347", 1.9, 0.24, s * (LIMIT_X + 0.46), 1.18, z, -s * Math.PI / 2); }

  /* ── arabalar ── */
  const carM = { paint: V({ metalness: 0.35, roughness: 0.28, envMapIntensity: 1.6 }), glass: V({ metalness: 0.2, roughness: 0.06, envMapIntensity: 2 }), chrome: V({ metalness: 1, roughness: 0.25, envMapIntensity: 1.4 }), dark: V({ roughness: 0.6 }), plate: V({ roughness: 0.6 }), taxi: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }) };
  const makeCar = (color, x, z, dir, { taxi = false, lit = true } = {}) => {
    const g = new THREE.Group(), b = new Batch(); carParts(b, color, taxi);
    const head = new THREE.MeshBasicMaterial({ color: lit ? 0xfff2d0 : 0x55585c, toneMapped: false }), tail = new THREE.MeshBasicMaterial({ color: lit ? 0xff2818 : 0x3a0806, toneMapped: false });
    b.build({ ...carM, head, tail }, g); g.children.forEach((m) => (m.matrixAutoUpdate = true));
    const sh = blobShadow(5, 2.5, 0.95); sh.position.y = 0.008; g.add(sh);
    const glows = [[2.15, 0.6, 0xfff0d0, 1.3], [2.15, -0.6, 0xfff0d0, 1.3], [-2.15, 0.6, 0xff2010, 0.7], [-2.15, -0.6, 0xff2010, 0.7]].map(([a, c, col, s]) => { const q = glowSprite(col, s, s * 0.7, lit ? 0.42 : 0); q.position.set(a, 0.68, c); g.add(q); return q; });
    g.position.set(x, ROAD_Y, z); g.rotation.y = dir > 0 ? 0 : Math.PI; root.add(g);
    return { g, dir, head, tail, glows, lit, v: 0 };
  };
  const parked = [makeCar("#d9d6cc", -12.4, 15.55, -1, { lit: false }), makeCar("#5c1420", 11.8, 15.55, -1, { lit: false }), makeCar("#24405f", -20.5, 21.35, 1, { lit: false }), makeCar("#3d4a3c", 23, 15.55, -1, { lit: false })];
  parked.forEach((c) => { block(c.g.position.x - 2.15, c.g.position.x + 2.15, c.g.position.z - 0.85, c.g.position.z + 0.85); act(4.3, 1.5, 1.75, c.g.position.x, 0.6, c.g.position.z, { type: "car", label: "Park etmiş araba · dokun", color: "#ffd23f", car: c }); });
  const cars = [Object.assign(makeCar("#e0a400", -40, 17.7, -1, { taxi: true }), { vmax: 7 }), Object.assign(makeCar("#8f9aa8", 20, 17.7, -1), { vmax: 6 }), Object.assign(makeCar("#1f3f74", -10, 20.6, 1), { vmax: 7.5 })];

  /* ── top ── */
  const ballT = (() => { const [c, x] = mkCanvas(512, 256); x.fillStyle = "#f2f2ee"; x.fillRect(0, 0, 512, 256); x.fillStyle = "#15161a"; for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { const X = i * 85 + (j % 2) * 42 + 20, Y = 32 + j * 64; x.beginPath(); for (let k = 0; k < 5; k++) x.lineTo(X + Math.cos(k / 5 * TAU) * 17 / Math.sin(Math.max(0.35, Y / 256 * Math.PI)), Y + Math.sin(k / 5 * TAU) * 17); x.fill(); } return mkTex(c); })();
  const ball = { mesh: new THREE.Mesh(new THREE.SphereGeometry(0.115, 24, 16), std({ map: ballT, roughness: 0.4, envMapIntensity: 0.6 })), v: new THREE.Vector3(), r: 0.115, sh: blobShadow(0.34, 0.34, 0.8), goals: 0, cool: 0 };
  ball.mesh.position.set(0.4, 0.115, 33.2); root.add(ball.mesh, ball.sh); ball.mesh.userData.act = { type: "ball", range: 3.2, label: "Top · şut çek", color: "#ffffff" };
  { const h = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); h.userData.act = ball.mesh.userData.act; ball.mesh.add(h); interactives.push(h); }
  const ax = new THREE.Vector3();
  function updateBall(dt, player, onGoal, onKick) {
    const p = ball.mesh.position, v = ball.v; ball.cool -= dt;
    if (player) { const dx = p.x - player.x, dz = p.z - player.z, d = Math.hypot(dx, dz); if (d < 0.5 && p.y < 0.8 && ball.cool <= 0) { const s = 2 + player.speed * 1.7; v.x = dx / (d || 1) * s; v.z = dz / (d || 1) * s; v.y = 0.4 + player.speed * 0.3; ball.cool = 0.25; onKick(s); } }
    if (v.lengthSq() < 0.0004 && p.y <= ball.r + 0.001) { v.set(0, 0, 0); return; }
    v.y -= 9.8 * dt; const zPrev = p.z; p.addScaledVector(v, dt);
    const road = p.z > ROAD0 && p.z < ROAD1 ? ROAD_Y : 0;
    if (p.y < ball.r + road) { p.y = ball.r + road; v.y = v.y < -0.9 ? -v.y * 0.55 : 0; const f = Math.exp(-dt * 0.9); v.x *= f; v.z *= f; }
    if (zPrev < GOAL.z && p.z >= GOAL.z && Math.abs(p.x) < GOAL.w - 0.05 && p.y < GOAL.h) { ball.goals++; onGoal(ball.goals); ball.reset = 1.6; }
    if (p.z > GOAL.z + 0.5 && Math.abs(p.x) < GOAL.w) { v.z *= -0.1; v.x *= 0.3; p.z = GOAL.z + 0.5; }
    // sınırlar: park duvarları ve cepheler; yola kaçarsa geri gelir
    const lim = p.z > FAR ? PARK_X - 0.3 : LIMIT_X; if (Math.abs(p.x) > lim) { p.x = Math.sign(p.x) * lim; v.x *= -0.6; } if (p.z > PARK_Z - 0.2) { p.z = PARK_Z - 0.2; v.z *= -0.6; } if (p.z < FACE + 0.15) { p.z = FACE + 0.15; v.z *= -0.6; }
    for (const [x, z, R] of circles) { const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), m = Math.min(R, 0.35) + ball.r - 0.12; if (d < m && d > 1e-4) { const nx = dx / d, nz = dz / d, vn = v.x * nx + v.z * nz; p.x = x + nx * m; p.z = z + nz * m; if (vn < 0) { v.x -= 1.6 * vn * nx; v.z -= 1.6 * vn * nz; } } }
    for (const [a, b, c, d] of boxes) if (p.y < 1.1 && p.x > a && p.x < b && p.z > c && p.z < d) { const q = [p.x - a, b - p.x, p.z - c, d - p.z], m = Math.min(...q), k = q.indexOf(m); if (k < 2) { p.x = k ? b : a; v.x *= -0.6; } else { p.z = k === 3 ? d : c; v.z *= -0.6; } }
    const s = Math.hypot(v.x, v.z); if (s > 0.02) ball.mesh.rotateOnWorldAxis(ax.set(v.z / s, 0, -v.x / s), s * dt / ball.r);
    if (ball.reset > 0) { ball.reset -= dt; if (ball.reset <= 0) { p.set(0, 1.5, 37); v.set(0, 0, 0); } }
  }

  /* ── hepsini kur ── */
  const built = B.build(mats, solid); G.build(mats, root);
  const wm = new THREE.ShaderMaterial({ vertexShader: WIN_VS, fragmentShader: WIN_FS, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uAtlas: { value: null } }]) }); wm.uniforms.uAtlas.value = roomAtlas();
  const wg = new THREE.PlaneGeometry(1, 1), aI = new Float32Array(wins.length * 4), aC = new Float32Array(wins.length * 3), wmesh = new THREE.InstancedMesh(wg, wm, wins.length);
  wins.forEach((w, i) => { o.position.set(w.x, w.y, w.z); o.rotation.set(0, w.ry, 0); o.scale.set(w.w, w.h, 1); o.updateMatrix(); wmesh.setMatrixAt(i, o.matrix); aI.set([w.cell, w.lit, w.depth, w.cur], i * 4); aC.set(lin(w.col).toArray(), i * 3); }); o.scale.setScalar(1);
  wg.setAttribute("aInfo", new THREE.InstancedBufferAttribute(aI, 4)); wg.setAttribute("aCol", new THREE.InstancedBufferAttribute(aC, 3)); wmesh.frustumCulled = false; solid.add(wmesh);
  const sTex = signAtlas(signList), sB = new Batch(); signs.forEach(([w, h, i, x, y, z, ry]) => sB.add("sign", atlasPlane(w, h, i, signList.length), { p: [x, y, z], r: [0, ry, 0] }));
  sB.build({ sign: new THREE.MeshBasicMaterial({ map: sTex, toneMapped: false }) }, solid);
  signs.filter((s) => s[0] > 3).forEach(([w, h, i, x, y, z, ry]) => { const g = glowSprite(lin(signList[i][1]), w * 1.25, h * 3, 0.16); g.position.set(x, y, z + Math.cos(ry) * 0.2); solid.add(g); });
  // salon tabelasının koşan ampulleri
  const bulbs = []; for (let k = 0; k <= 44; k++) for (const y of [3.36, 4.48]) bulbs.push([-5.5 + k * 0.25, y]);
  const bm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.034, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), bulbs.length); bulbs.forEach(([x, y], i) => { o.position.set(x, y, FACE + 0.32); o.rotation.set(0, 0, 0); o.updateMatrix(); bm.setMatrixAt(i, o.matrix); bm.setColorAt(i, tc.setRGB(1, 0.75, 0.3)); }); solid.add(bm); let bulbStep = -1;

  // sudaki yansıma: aynı geometriler y ekseninde ters çevrilip yolun altına konur
  let mirror = null;
  if (Q.mirror) {
    mirror = new THREE.Group(); mirror.scale.y = -1; mirror.position.y = 2 * ROAD_Y;
    solid.children.forEach((c) => { const m = c.clone(false); m.renderOrder = -3; if (c.isInstancedMesh) { m.instanceMatrix = c.instanceMatrix; m.instanceColor = c.instanceColor; } m.raycast = () => {}; mirror.add(m); }); root.add(mirror);
  }

  function drawBoard(p) {
    board.redraw((x, W, H) => {
      x.fillStyle = "#0d1117"; x.fillRect(0, 0, W, H); x.textBaseline = "alphabetic"; x.textAlign = "left";
      x.fillStyle = "#21262d"; x.fillRect(0, 0, W, 150); x.fillStyle = "#58a6ff"; x.font = "44px Bungee"; x.fillText("ERKAN GÖÇMEN", 34, 74); x.fillStyle = "#8b949e"; x.font = '600 26px "Chakra Petch"'; x.fillText("github.com/erkangcmn", 34, 118);
      const st = [[p.contributions.total, "yıllık katkı"], [p.publicRepos, "açık depo"], [p.followers, "takipçi"]]; st.forEach(([n, l], i) => { const X = 34 + i * 196; x.fillStyle = "#161b22"; x.fillRect(X, 180, 180, 130); x.fillStyle = "#e6edf3"; fitText(x, String(n), 50, 160); x.fillText(String(n), X + 16, 244); x.fillStyle = "#8b949e"; x.font = '600 21px "Chakra Petch"'; x.fillText(l, X + 16, 288); });
      let y = 366; x.fillStyle = "#e6edf3"; x.font = '600 25px "Chakra Petch"'; const words = p.bio.split(/\s+/); let ln = ""; for (const w of words) { if (x.measureText(ln + " " + w).width > W - 68) { x.fillText(ln, 34, y); y += 35; ln = w; } else ln = ln ? ln + " " + w : w; if (y > 510) break; } x.fillText(ln, 34, y);
      y = Math.max(y + 60, 570); x.fillStyle = "#58a6ff"; x.font = "26px Bungee"; x.fillText("SON ÇALIŞILANLAR", 34, y); y += 24;
      p.repos.slice(0, 3).forEach((q) => { x.fillStyle = "#161b22"; x.fillRect(34, y, W - 68, 82); x.fillStyle = "#e6edf3"; x.font = '700 25px "Chakra Petch"'; x.fillText(q.name.slice(0, 34), 52, y + 36); x.fillStyle = "#8b949e"; x.font = '600 20px "Chakra Petch"'; x.fillText([q.language, new Date(q.pushedAt).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" })].filter(Boolean).join(" · "), 52, y + 66); y += 94; });
      x.fillStyle = "#6e7681"; x.font = '600 19px "Chakra Petch"'; x.fillText("Güncellendi: " + new Date(p.updatedAt).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" }), 34, H - 26);
    });
  }
  if (profile) drawBoard(profile);

  // oyuncunun giremediği yerler
  block(-60, -7.05, -10, FACE); block(7.05, 60, -10, FACE); block(-60, -PARK_X, FAR, 70); block(PARK_X, 60, FAR, 70); block(-20, 20, PARK_Z - 0.05, 70);

  return {
    root, solid, mirror, boxes, circles, interactives, cars, ball, bowl, food, GOAL, mats, built, LIMIT_X, grass,
    ground: (x, z) => (z > ROAD0 && z < ROAD1 ? ROAD_Y : 0),
    applyQuality(s) { if (mirror && !s.mirror) { mirror.visible = false; if (road.userData.mirror) road.userData.mirror.value = 0; } if (grass) { grass.count = Math.min(grass.count, s.grass); grass.visible = s.grass > 0; } },
    honkCar(c) { c.flash = 1.6; },
    update(dt, t, player, cb) {
      wind.value = reduceMotion ? 0 : t;
      const bs = (t * 6) | 0; if (bs !== bulbStep && !reduceMotion) { bulbStep = bs; bulbs.forEach((_, i) => { const on = ((i >> 1) + bs) % 3 === 0 ? 1.5 : 0.32; bm.setColorAt(i, tc.setRGB(on, on * 0.72, on * 0.3)); }); bm.instanceColor.needsUpdate = true; }
      for (const c of cars) { // önündeki yaya, hayvan ya da araba için durur
        const g = c.g; let gap = 99, who = null;
        for (const q of cb.walkers) { const ahead = (q.x - g.position.x) * c.dir - 2.2; if (ahead > -1.5 && ahead < 14 && Math.abs(q.z - g.position.z) < 1.5 && ahead < gap) { gap = ahead; who = q; } }
        for (const d of cars) if (d !== c && d.dir === c.dir) { const ahead = (d.g.position.x - g.position.x) * c.dir - 4.6; if (ahead > -4 && ahead < gap) { gap = ahead; who = null; } }
        const want = gap < 1.2 ? 0 : Math.min(c.vmax, gap * 1.1); c.v = damp(c.v, want, want < c.v ? 5 : 0.9, dt); if (c.v < 0.05 && want === 0) c.v = 0;
        c.wait = c.v < 0.2 && who && who.player ? (c.wait || 0) + dt : 0; if (c.wait > 2.2) { c.wait = -3; cb.horn(g.position); }
        g.position.x += c.dir * c.v * dt; if (g.position.x * c.dir > 60) g.position.x = -60 * c.dir;
        const brake = want < c.v - 0.3 || c.v < 0.3; c.tail.color.setHex(brake ? 0xff4030 : 0xa01008); c.glows[2].material.opacity = c.glows[3].material.opacity = brake ? 0.95 : 0.4;
      }
      for (const c of parked) if (c.flash > 0) { c.flash -= dt; const on = c.flash > 0 && (c.flash * 5 | 0) % 2 === 0; c.head.color.setHex(on ? 0xfff2d0 : 0x55585c); c.tail.color.setHex(on ? 0xff2818 : 0x3a0806); c.glows.forEach((g) => (g.material.opacity = on ? 0.7 : 0)); }
      updateBall(dt, player, cb.goal, cb.kick); ball.sh.position.set(ball.mesh.position.x, (ball.mesh.position.z > ROAD0 && ball.mesh.position.z < ROAD1 ? ROAD_Y : 0) + 0.012, ball.mesh.position.z); ball.sh.material.opacity = 0.8 * clamp(1 - ball.mesh.position.y * 0.5, 0.15, 1);
    },
  };
}
