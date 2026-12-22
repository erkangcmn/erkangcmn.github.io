// Hareketli yaşam: vapurlar, tekneler, izleri ve martılar. Kare başına bellek ayrılmaz.
import * as THREE from "three";
import { PIER, WATER_Y, type Collider, type FrameCtx, type SolidCircle } from "../shared/world";
import { ferry, fishingBoat, rowboat } from "./boats";
import { Geo, rng, hyp } from "./kit";
import { COMMON, farMaterial, nearMaterial, U } from "./shading";
import { swell, WAKES } from "./water";

/** Kapalı rota: elips; pinch verilirse z = pz çevresinde daralır (köprü altındaki halkaların arasından geçiş). */
interface Route { cx: number; cz: number; rx: number; rz: number; v: number; ph: number; half: number; pinch?: number; pz?: number }
/** Rotalar halka parkurundan, fenerlerden, iskeleden, adacıktan, köprü ayaklarından ve birbirinden ayrıdır (src/flight/quests.ts). İlk üçü vapur. */
const ROUTES: Route[] = [
  { cx: 362, cz: 300, rx: 105, rz: 240, v: 7, ph: 4.2, half: 5.6, pinch: 0.62, pz: 345 }, { cx: 460, cz: -290, rx: 95, rz: 80, v: 6, ph: 2.6, half: 5.6 }, { cx: 250, cz: -420, rx: 120, rz: 60, v: 6.5, ph: 1, half: 5.6 },
  { cx: 110, cz: 180, rx: 40, rz: 35, v: 5, ph: 0.4, half: 1.6 }, { cx: 330, cz: -30, rx: 45, rz: 25, v: 4.5, ph: 3, half: 1.6 },
];
const routeZ = (r: Route, a: number) => r.cz + Math.sin(a) * r.rz;
const routeX = (r: Route, a: number) => { const q = r.pinch ? (routeZ(r, a) - r.pz!) / 100 : 0; return r.cx + Math.cos(a) * r.rx * (r.pinch ? 1 - r.pinch * Math.exp(-q * q) : 1); };
const ANCHORED: [number, number, number][] = [[104, 46, 0.7], [101, -40, 2.3], [128, 74, -0.6], [84, -62, 1.4]];
/** Vapur boyunca çarpışma çemberleri: gövde ekseninde konum ve üst sınır (baca, direk). */
const HULL: [number, number][] = [[-25, 7], [-12.5, 9.5], [0, 13], [12.5, 15.8], [25, 4]], HULL_R = 6.8, BOAT_R = 5, BOAT_TOP = 3.5;
const GULLS = 44;

export function buildLife(root: THREE.Group, wakes: THREE.Vector4[], wakeW: Float32Array, fly: Collider[]) {
  const far = farMaterial(), gf = new Geo(), gb = new Geo(), gr = new Geo(); ferry(gf); fishingBoat(gb); rowboat(gr);
  const ferries = new THREE.InstancedMesh(gf.build(), far, 3), boats = new THREE.InstancedMesh(gb.build(), far, 2 + ANCHORED.length), row = new THREE.Mesh(gr.build(), nearMaterial());
  ferries.name = "ferries"; boats.name = "boats"; row.name = "rowboat"; ferries.frustumCulled = boats.frustumCulled = false; row.castShadow = true; root.add(ferries, boats, row);
  // martı: gövde + iki parçalı kanat
  const p: number[] = [], ix: number[] = [], sh: number[] = []; const V = (x: number, y: number, z: number, s: number) => { p.push(x, y, z); sh.push(s); return p.length / 3 - 1; }, T = (a: number, b: number, c: number) => ix.push(a, b, c);
  { const n = 6, st: [number, number, number][] = [[0.42, 0.02, 0.005], [0.34, 0.03, 0.05], [0.12, 0.01, 0.085], [-0.18, 0.01, 0.06], [-0.42, 0.03, 0.03]]; let pr = -1; for (const [x, y, r] of st) { const b = p.length / 3; for (let i = 0; i <= n; i++) { const a = (i / n) * 6.2832; V(x, y + Math.sin(a) * r, Math.cos(a) * r * (x < -0.3 ? 2.4 : 1), x > 0.38 ? 0.3 : 0.75 + 0.25 * Math.sin(a)); } if (pr >= 0) for (let i = 0; i < n; i++) { T(pr + i, b + i, pr + i + 1); T(pr + i + 1, b + i, b + i + 1); } pr = b; }
    for (const s of [-1, 1]) { const a = V(0.17, 0.04, s * 0.05, 0.8), b = V(-0.1, 0.04, s * 0.05, 0.7), c = V(0.22, 0.05, s * 0.42, 0.75), d = V(0, 0.05, s * 0.44, 0.65), e = V(0.02, 0.05, s * 0.86, 0.16); T(a, b, c); T(b, d, c); T(c, d, e); } }
  const gg = new THREE.BufferGeometry(); gg.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); gg.setAttribute("aSh", new THREE.Float32BufferAttribute(sh, 1)); gg.setIndex(ix);
  const ph = new Float32Array(GULLS), R = rng(55), O = new Float32Array(GULLS * 6); for (let i = 0; i < GULLS; i++) { ph[i] = R() * 6.28; const f = i % 4; O.set([f, 7 + R() * 22, 5 + R() * 13, (0.2 + R() * 0.22) * (R() < 0.5 ? -1 : 1), R() * 6.28, R() * 24 - 12], i * 6); } gg.setAttribute("aPh", new THREE.InstancedBufferAttribute(ph, 1));
  const gulls = new THREE.InstancedMesh(gg, new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide,
    vertexShader: `attribute float aSh,aPh; uniform float uTime; varying float vS; varying vec3 vWP; void main(){ vec3 q=position; float w=abs(q.z), g=smoothstep(-.3,.5,sin(uTime*.45+aPh*3.)), f=sin(uTime*8.5+aPh)*g+.25*(1.-g); q.y+=max(w-.05,0.)*f*.75+max(w-.42,0.)*(f*.5-.35); vec4 p=modelMatrix*instanceMatrix*vec4(q,1.); vS=aSh; vWP=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }`,
    fragmentShader: `${COMMON} varying float vS; varying vec3 vWP; void main(){ vec3 V=normalize(cameraPosition-vWP); vec3 c=vS*vS*(vec3(.36,.37,.48)+uSunCol*(.30+.5*pow(max(dot(-V,uSun),0.),3.))); gl_FragColor=vec4(bosFog(c,vWP),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }), GULLS); gulls.frustumCulled = false; gulls.name = "gulls"; root.add(gulls);

  const M = new THREE.Matrix4(), E = new THREE.Euler(0, 0, 0, "YXZ"), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), fx = new Float32Array(3), fz = new Float32Array(3); let clock = 0;
  const angle = new Float32Array(WAKES); ROUTES.forEach((r, i) => { angle[i] = r.ph; wakeW[i] = r.half; });
  // Hareketli çarpışma: nesneler burada bir kez oluşur, update() yalnız x ve z'yi yazar (uçuş modülü referansları tutar)
  const solid = (r: number, y1: number): SolidCircle => { const c: SolidCircle = { kind: "circle", x: 0, z: 0, r, y0: -5, y1 }; fly.push(c); return c; };
  const hullC = [0, 1, 2].flatMap(() => HULL.map(([, y1]) => solid(HULL_R, y1))), boatC = Array.from({ length: 2 + ANCHORED.length }, () => solid(BOAT_R, BOAT_TOP));
  /** Tekneyi dalgaya oturtur. */
  const float = (x: number, z: number, yaw: number, len: number, k: number, t: number) => { const c = Math.cos(yaw) * len, s = -Math.sin(yaw) * len, a = swell(x + c, z + s, t), b = swell(x - c, z - s, t), e = swell(x - s * 0.4, z + c * 0.4, t), f = swell(x + s * 0.4, z - c * 0.4, t); P.set(x, WATER_Y + ((a + b) / 2) * k, z); E.set(((f - e) / (len * 0.8)) * k, yaw, ((a - b) / (2 * len)) * k); M.compose(P, Q.setFromEuler(E), S); };
  function update(ctx: FrameCtx) {
    clock += ctx.dt; const k = ctx.reduceMotion ? 0.3 : 1;
    for (let i = 0; i < WAKES; i++) {
      const r = ROUTES[i]; let a = angle[i], dx = (routeX(r, a + 1e-3) - routeX(r, a)) * 1e3, dz = Math.cos(a) * r.rz, sp = hyp(dx, dz); a = angle[i] = (a + (r.v * ctx.dt) / sp) % 6.283185307;
      const x = routeX(r, a), z = routeZ(r, a); dx = (routeX(r, a + 1e-3) - x) * 1e3; dz = Math.cos(a) * r.rz; sp = hyp(dx, dz); const yaw = Math.atan2(-dz, dx);
      if (i < 3) for (let k = 0; k < HULL.length; k++) { const c = hullC[i * HULL.length + k]; c.x = x + (dx / sp) * HULL[k][0]; c.z = z + (dz / sp) * HULL[k][0]; } else { boatC[i - 3].x = x; boatC[i - 3].z = z; }
      wakes[i].set(x, z, dx / sp, dz / sp); if (i < 3) { fx[i] = x; fz[i] = z; float(x, z, yaw, 22, 0.8 * k, U.uTime.value); ferries.setMatrixAt(i, M); } else { float(x, z, yaw, 4, 1.2 * k, U.uTime.value); boats.setMatrixAt(i - 3, M); }
    }
    for (let i = 0; i < ANCHORED.length; i++) { const q = ANCHORED[i], c = boatC[2 + i]; c.x = q[0]; c.z = q[1]; float(q[0], q[1], q[2] + Math.sin(clock * 0.07 + i) * 0.25, 4, 1.3 * k, U.uTime.value); boats.setMatrixAt(2 + i, M); }
    float(74.5, PIER.z1 + 1.55, 0.05 + Math.sin(clock * 0.35) * 0.04, 2, 1 * k, U.uTime.value); row.position.copy(P); row.quaternion.copy(Q);
    ferries.instanceMatrix.needsUpdate = boats.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < gulls.count; i++) { const j = i * 6, f = O[j], r = O[j + 1], w = O[j + 3], a = O[j + 4] + clock * w, e = O[j + 5], cx = f === 0 ? 74 + e : fx[f - 1], cz = f === 0 ? 24 + e * 1.4 : fz[f - 1], rr = f ? r * 0.75 : r, y = O[j + 2] + Math.sin(clock * 0.5 + e) * 1.6 + (f ? 4 : 0); P.set(cx + Math.cos(a) * rr + (f ? 0 : 0), y, cz + Math.sin(a) * rr * 0.8 + (f ? e * 0.6 : 0)); E.set(-Math.sign(w) * 0.35, Math.atan2(-Math.cos(a) * w * 0.8, -Math.sin(a) * w), Math.cos(clock * 0.5 + e) * 0.12); M.compose(P, Q.setFromEuler(E), S); gulls.setMatrixAt(i, M); }
    gulls.instanceMatrix.needsUpdate = true;
  }
  update({ dt: 0, t: 0, reduceMotion: false } as FrameCtx); // başlangıç konumları görevler kurulmadan yazılmış olur
  return { update, setLevel(l: number) { gulls.count = l ? GULLS : GULLS >> 1; } };
}
