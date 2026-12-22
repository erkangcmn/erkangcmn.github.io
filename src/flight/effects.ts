// Uçuşta görünen her şey: halkalar, salon işaretçisi, fenerler, parçacıklar ve binici. En çok 8 çizim çağrısı.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { HALL_BEACON } from "../shared/world";
import { FIRE_RANGE, LANTERN_N, type QuestState, type QuestWorld } from "./quests";

const SLOTS = 6, PN = 320, LEVEL = [0, 1, 0.42, 0.22, 0.13, 0.08];
const END = "\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n";
const srgb = (h: number) => new THREE.Color(h);

/** Geometriyi tek renge boyar; birleştirilince tek çizim olur. */
function tint(g: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const o = g.index ? g.toNonIndexed() : g, n = o.attributes.position.count, a = new Float32Array(n * 3), c = srgb(color);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  o.setAttribute("color", new THREE.BufferAttribute(a, 3)); o.deleteAttribute("uv"); return o;
}
function merged(parts: THREE.BufferGeometry[]): THREE.BufferGeometry { const g = mergeGeometries(parts) as THREE.BufferGeometry; parts.forEach((p) => p.dispose()); return g; }

/** Uçuş gözlüklü, deri ceketli binici. Köken göz noktası, +z ileri. */
export function buildRider(): THREE.Mesh {
  const COAT = 0x3b2a22, PANTS = 0x23283a, SKIN = 0x9a6448, HELM = 0x4a3021, SCARF = 0xd0246f, BOOT = 0x17120f, parts: THREE.BufferGeometry[] = [];
  const limb = (a: number[], b: number[], r: number, col: number) => {
    const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), d = q.clone().sub(p), g = new THREE.CapsuleGeometry(r, d.length(), 4, 10);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2); parts.push(tint(g, col));
  };
  const ball = (x: number, y: number, z: number, sx: number, sy: number, sz: number, col: number) => { const g = new THREE.SphereGeometry(1, 16, 12); g.scale(sx, sy, sz); g.translate(x, y, z); parts.push(tint(g, col)); };
  ball(0, -0.01, -0.09, 0.098, 0.125, 0.112, SKIN); ball(0, 0.03, -0.105, 0.112, 0.118, 0.122, HELM); ball(0, 0.035, 0.0, 0.085, 0.03, 0.035, 0x0c0d12);
  const collar = new THREE.TorusGeometry(0.085, 0.042, 8, 18); collar.rotateX(Math.PI / 2 - 0.25); collar.translate(0, -0.155, -0.1); parts.push(tint(collar, SCARF));
  ball(0, -0.025, 0.02, 0.016, 0.026, 0.022, SKIN);
  for (const s of [-1, 1]) { // rüzgârda dalgalanan iki atkı ucu
    const tail = new THREE.PlaneGeometry(0.1, 0.62, 2, 14), a = tail.attributes.position;
    for (let i = 0; i < a.count; i++) { const u = 0.5 - a.getY(i) / 0.62, x = a.getX(i) * (1 - u * 0.3); a.setXYZ(i, s * (0.05 + u * 0.07) + x, -0.15 + Math.sin(u * 7 + s) * 0.045 * u + x * Math.sin(u * 5) * 0.5, -0.2 - u * 0.6); }
    tail.computeVertexNormals(); parts.push(tint(tail, SCARF));
  }
  limb([0, -0.3, -0.12], [0, -0.62, -0.2], 0.155, COAT); limb([-0.12, -0.25, -0.12], [0.12, -0.25, -0.12], 0.085, COAT);
  for (const s of [-1, 1]) {
    limb([s * 0.2, -0.27, -0.11], [s * 0.25, -0.47, 0.06], 0.056, COAT); limb([s * 0.25, -0.47, 0.06], [s * 0.1, -0.5, 0.3], 0.046, COAT); ball(s * 0.09, -0.5, 0.35, 0.045, 0.045, 0.055, BOOT);
    limb([s * 0.1, -0.7, -0.17], [s * 0.33, -0.76, 0.18], 0.085, PANTS); limb([s * 0.33, -0.76, 0.18], [s * 0.42, -1.12, 0.02], 0.062, PANTS); limb([s * 0.42, -1.14, 0.0], [s * 0.43, -1.2, 0.14], 0.058, BOOT);
  }
  const m = new THREE.Mesh(merged(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0, side: THREE.DoubleSide })); m.castShadow = true; m.name = "rider"; return m;
}

function buildToken(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], AMBER = 0xffb000, DARK = 0x24123a, PINK = 0xff3fa4;
  const coin = new THREE.CylinderGeometry(3, 3, 0.42, 48); coin.rotateX(Math.PI / 2); parts.push(tint(coin, DARK));
  const rim = new THREE.TorusGeometry(3, 0.3, 10, 48); parts.push(tint(rim, AMBER)); parts.push(tint(new THREE.TorusGeometry(2.45, 0.09, 6, 40), AMBER));
  for (const s of [-1, 1]) { // kabartma oyun kolu, iki yüzde de
    const base = new THREE.CapsuleGeometry(0.5, 1.9, 6, 14); base.rotateZ(Math.PI / 2); base.scale(1, 1, 0.6); base.scale(1.25, 1.25, 1); base.translate(0, -1.2, s * 0.3); parts.push(tint(base, 0xfff0d8));
    const rod = new THREE.CylinderGeometry(0.2, 0.26, 1.7, 12); rod.rotateZ(-0.16 * s); rod.scale(1.25, 1.2, 1); rod.translate(0.14 * s, -0.1, s * 0.36); parts.push(tint(rod, 0xfff0d8));
    const ball = new THREE.SphereGeometry(0.78, 18, 14); ball.scale(1.25, 1.25, 1); ball.translate(0.32 * s, 1.15, s * 0.36); parts.push(tint(ball, PINK));
  }
  return merged(parts);
}

export type Effects = ReturnType<typeof createEffects>;
export function createEffects(scene: THREE.Scene, world: QuestWorld) {
  const root = new THREE.Group(); root.name = "flight"; root.visible = false; scene.add(root);
  const uT = { value: 0 }, uFog = { value: new THREE.Color(0x8a6f86) }, uDen = { value: 0.0011 }, junk: { dispose(): void }[] = [];
  const add = <T extends THREE.Object3D & { geometry: THREE.BufferGeometry; material: THREE.Material }>(o: T, order: number, parent: THREE.Object3D = root): T => { o.frustumCulled = false; o.renderOrder = order; o.raycast = () => {}; parent.add(o); junk.push(o.geometry, o.material); return o; };
  const glowMat = (vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform> = {}, side: THREE.Side = THREE.DoubleSide) => {
    const m = new THREE.ShaderMaterial({ vertexShader, fragmentShader: fragmentShader.replace("END", END), uniforms: { uT, ...uniforms }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side }); m.forceSinglePass = true; return m;
  };

  // — halkalar: aS.x parlaklık, aS.y geçiş patlaması (0..1)
  const aS = new THREE.InstancedBufferAttribute(new Float32Array(SLOTS * 2), 2).setUsage(THREE.DynamicDrawUsage), ringM = new THREE.InstancedBufferAttribute(new Float32Array(SLOTS * 16), 16);
  const ringMesh = (g: THREE.BufferGeometry, m: THREE.Material, order: number) => { g.setAttribute("aS", aS); const o = new THREE.InstancedMesh(g, m, SLOTS); o.instanceMatrix = ringM; return add(o, order); };
  const COLS = "const vec3 C1=vec3(.02,.68,1.),C2=vec3(1.,.5,.06),PK=vec3(1.,.05,.36);";
  const torus = ringMesh(new THREE.TorusGeometry(1, 0.026, 10, 72), glowMat(
    `attribute vec2 aS; varying vec2 vS; varying float vF; varying float vA; varying float vN;
     void main(){ vS=aS; vec4 c=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.); vec3 p=position*(1.+aS.y*.55); vA=atan(position.y,position.x);
       vec4 mv=modelViewMatrix*instanceMatrix*vec4(p,1.); vec3 n=normalize(mat3(modelViewMatrix)*mat3(instanceMatrix)*normal);
       mv.xyz+=n*(-c.z)*.0011; vF=abs(dot(n,normalize(-mv.xyz))); vN=smoothstep(4.,26.,length(mv.xyz)); gl_Position=projectionMatrix*mv; }`,
    `uniform float uT; varying vec2 vS; varying float vF; varying float vA; varying float vN; ${COLS}
     void main(){ if(vS.x<.004) discard; float core=pow(vF,2.2), run=.75+.25*sin(vA*3.-uT*4.);
       vec3 c=mix(C1,C2,vS.y); gl_FragColor=vec4((c*(.32+.6*run)+vec3(.55)*core*run)*vS.x*(1.-vS.y)*mix(.3,1.25,vN),1.); END }`, {}, THREE.FrontSide), 4);
  const disc = ringMesh(new THREE.PlaneGeometry(3.2, 3.2), glowMat(
    `attribute vec2 aS; varying vec2 vS; varying vec2 vP; varying float vN; void main(){ vS=aS; vP=position.xy; vec4 mv=modelViewMatrix*instanceMatrix*vec4(position.xy*(1.+aS.y*.55),0.,1.); vN=smoothstep(3.,30.,length((modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz)); gl_Position=projectionMatrix*mv; }`,
    `uniform float uT; varying vec2 vS; varying vec2 vP; varying float vN; ${COLS}
     void main(){ if(vS.x<.004) discard; float r=length(vP), a=atan(vP.y,vP.x), d=abs(r-1.);
       float halo=exp(-d*9.)*.42+exp(-d*28.)*.35; halo*=smoothstep(1.6,1.15,r);
       float s=fract(a*24./6.28318+uT*.5), tick=smoothstep(.12,.2,s)*smoothstep(.62,.54,s)*smoothstep(.835,.85,r)*smoothstep(.9,.885,r);
       float wave=smoothstep(.16,0.,abs(r-fract(-uT*.55)*.9))*(1.-r)*.16*step(r,1.);
       vec3 c=mix(C1,C2,vS.y); float veil=vS.y*(1.-vS.y)*smoothstep(.45,1.,r)*step(r,1.)*.35;
       gl_FragColor=vec4((c*(halo*.6+tick*.55+wave)+mix(C2,PK,r)*veil*.7)*vS.x*(1.-vS.y*.9)*mix(.3,1.,vN),1.); END }`), 3);

  // — salon işaretçisi
  const beacon = new THREE.Group(); beacon.name = "hallBeacon"; beacon.position.set(HALL_BEACON.x, HALL_BEACON.y, HALL_BEACON.z); beacon.visible = false; scene.add(beacon);
  const colG = new THREE.CylinderGeometry(1, 1, 1, 32, 1, true); colG.translate(0, 0.5, 0);
  add(new THREE.Mesh(colG, glowMat(
    `varying float vH; varying vec3 vN; varying vec3 vV; varying vec3 vP; varying float vD;
     void main(){ vH=uv.y; vec4 o=modelViewMatrix*vec4(0.,0.,0.,1.); vD=-o.z; float w=3.2+uv.y*3.4+max(0.,length(o.xyz)-80.)*.014; vec3 p=vec3(position.x*w,position.y*170.,position.z*w); vP=position;
       vec4 mv=modelViewMatrix*vec4(p,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
    `uniform float uT; varying float vH; varying vec3 vN; varying vec3 vV; varying vec3 vP;
     void main(){ float f=abs(dot(normalize(vN),normalize(vec3(vV.x,0.,vV.z)+1e-5))); f=min(1.,f); float a=atan(vP.z,vP.x);
       float up=.82+.18*sin(vH*46.-uT*2.4+sin(a*2.)*1.2), k=(pow(f,2.4)*.3+pow(f,16.)*.3)*pow(1.-vH,1.3)*smoothstep(0.,.03,vH);
       gl_FragColor=vec4(mix(vec3(1.,.04,.34),vec3(1.15,.3,.6),pow(f,16.)),k*up); END }`, {}, THREE.FrontSide)), 2, beacon);
  (beacon.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>).material.blending = THREE.NormalBlending;
  const tokenM = new THREE.ShaderMaterial({ vertexShader: `varying vec3 vC; varying vec3 vN; varying vec3 vV; void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-mv.xyz; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vC; varying vec3 vN; varying vec3 vV; void main(){ vec3 n=normalize(vN),v=normalize(vV); float d=.5+.5*dot(n,normalize(vec3(-.4,.75,.55))), s=pow(max(0.,dot(reflect(-v,n),normalize(vec3(-.4,.75,.55)))),24.); gl_FragColor=vec4(vC*(.4+.95*d)+vec3(1.,.12,.45)*pow(1.-max(0.,dot(n,v)),3.)*.35+s*.6,1.); ${END} }`, vertexColors: true });
  const token = add(new THREE.Mesh(buildToken(), tokenM), 0, beacon); token.position.y = 11;

  // — suda yüzen fenerler
  const lit = new THREE.InstancedBufferAttribute(new Float32Array(LANTERN_N), 1).setUsage(THREE.DynamicDrawUsage), at = new THREE.InstancedBufferAttribute(new Float32Array(world.lanterns.flatMap((l) => [l.x, l.y, l.z])), 3);
  const prof = [[0.02, 2.95], [0.5, 2.95], [0.56, 2.85], [0.95, 2.5], [1.16, 1.95], [1.2, 1.5], [1.08, 0.95], [0.78, 0.5], [0.72, 0.42]].map(([r, y]) => new THREE.Vector2(r, y));
  const shell = tint(new THREE.LatheGeometry(prof, 20), 0xffffff), raft = tint(new THREE.CylinderGeometry(1.5, 1.32, 0.3, 20).translate(0, 0.2, 0), 0x2c1a10), lip = tint(new THREE.TorusGeometry(1.42, 0.13, 8, 24).rotateX(Math.PI / 2).translate(0, 0.38, 0), 0x3d2415), cap = tint(new THREE.CylinderGeometry(0.62, 0.62, 0.12, 16).translate(0, 2.96, 0), 0x2c1a10);
  const lanternG = new THREE.InstancedBufferGeometry().copy(merged([shell, raft, lip, cap]) as THREE.InstancedBufferGeometry); lanternG.instanceCount = LANTERN_N; lanternG.setAttribute("aL", lit); lanternG.setAttribute("aP", at);
  const BOB = "float bob(vec3 p){ return sin(uT*.9+p.x*.31)*.16+sin(uT*1.37+p.z*.23)*.1; }";
  const lanterns = add(new THREE.Mesh(lanternG, new THREE.ShaderMaterial({ uniforms: { uT, uFog, uDen }, vertexColors: true, side: THREE.DoubleSide,
    vertexShader: `uniform float uT; attribute float aL; attribute vec3 aP; varying vec3 vC; varying vec3 vN; varying vec3 vV; varying vec3 vL; varying float vK; ${BOB}
      void main(){ vC=color; vL=position; vK=aL; float t=sin(uT*.8+aP.x)*.06; vec3 p=position; p.xy=mat2(cos(t),sin(t),-sin(t),cos(t))*p.xy; p+=aP; p.y+=bob(aP); vec4 mv=viewMatrix*vec4(p,1.); vN=normal; vV=-mv.xyz; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform float uT,uDen; uniform vec3 uFog; varying vec3 vC; varying vec3 vN; varying vec3 vV; varying vec3 vL; varying float vK;
      void main(){ vec3 n=normalize(vN); float paper=step(.9,vC.r), sun=.5+.5*dot(n,normalize(vec3(.93,.25,-.33))), rib=.8+.2*smoothstep(.0,.16,abs(fract(vL.y*4.4)-.5)), sk=.55+.45*n.y;
        vec3 c=vC*(vec3(.2,.24,.42)*sk+vec3(1.,.5,.24)*sun*sun*.9); c=mix(c,vec3(.5,.13,.17)*(.3+.3*sk+sun*.75)*rib,paper);
        float hot=exp(-pow((vL.y-1.3)*1.1,2.)); float fl=.92+.08*sin(uT*9.+vL.y*2.); c+=paper*vK*fl*rib*mix(vec3(1.,.2,.03),vec3(1.,.62,.2),hot)*(.55+1.5*hot); c+=(1.-paper)*vK*vec3(.5,.2,.05)*smoothstep(1.2,.2,vL.y);
        float d=length(vV)*uDen; gl_FragColor=vec4(mix(uFog,c,exp(-d*d)),1.); ${END} }` })), 0);
  const quad = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2, 1, 2) as unknown as THREE.InstancedBufferGeometry); quad.instanceCount = LANTERN_N; quad.setAttribute("aL", lit); quad.setAttribute("aP", at);
  const halos = add(new THREE.Mesh(quad, glowMat(
    `uniform float uT; attribute float aL; attribute vec3 aP; varying vec2 vP; varying float vK; varying float vD; ${BOB}
     void main(){ vP=position.xy; vK=aL; vec3 to=cameraPosition-aP; float d=length(to); vD=smoothstep(3.,45.,d)*.75+.25; vec2 f=normalize(to.xz+1e-4); float k=1.+d*.004; vec3 p=aP+vec3(f.y,0.,-f.x)*position.x*4.2*k; if(position.y>0.) p.y+=6.6*k; else p+=vec3(f.x,0.,f.y)*(-position.y*13.*k+1.2); p.y+=.28; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    `uniform float uT; varying vec2 vP; varying float vK; varying float vD; void main(){ vec2 q=(vP-vec2(0.,.16))*vec2(1.,vP.y>.16?1.2:.95); float r=length(q); float g=pow(max(0.,1.-r),2.4);
       float refl=smoothstep(.0,-.12,vP.y)*smoothstep(-1.,-.2,vP.y)*exp(-abs(vP.x)*13.)*(.7+.3*sin(vP.y*60.+uT*3.));
       gl_FragColor=vec4((vec3(1.,.36,.08)*g*.42+vec3(1.,.42,.12)*refl*.5)*vK*vD+vec3(.1,.7,1.)*g*.09*(1.-vK),1.); END }`)), 2);

  // — parçacıklar: serpinti, kıvılcım, köz
  const pp = new Float32Array(PN * 3), pc = new Float32Array(PN * 4), pv = new Float32Array(PN * 3), life = new Float32Array(PN), span = new Float32Array(PN), grav = new Float32Array(PN), size = new Float32Array(PN);
  const pg = new THREE.BufferGeometry(), aPos = new THREE.BufferAttribute(pp, 3).setUsage(THREE.DynamicDrawUsage), aCol = new THREE.BufferAttribute(pc, 4).setUsage(THREE.DynamicDrawUsage), aSize = new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage);
  pg.setAttribute("position", aPos); pg.setAttribute("aC", aCol); pg.setAttribute("aZ", aSize);
  const points = add(new THREE.Points(pg, glowMat(`attribute vec4 aC; attribute float aZ; uniform float uPx; varying vec4 vC; void main(){ vC=aC; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=aC.a>0.?min(42.,aZ*uPx/max(1.,-mv.z)):0.; }`,
    `varying vec4 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=pow(max(0.,1.-r),1.6); gl_FragColor=vec4(vC.rgb*a*vC.a,1.); END }`, { uPx: { value: 500 } })), 5);
  let head = 0, alive = 0;
  function emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, r: number, g: number, b: number, s: number, t: number, gr: number) {
    const i = head; head = (head + 1) % PN; pp[i * 3] = x; pp[i * 3 + 1] = y; pp[i * 3 + 2] = z; pv[i * 3] = vx; pv[i * 3 + 1] = vy; pv[i * 3 + 2] = vz; pc[i * 4] = r; pc[i * 4 + 1] = g; pc[i * 4 + 2] = b; pc[i * 4 + 3] = 1; size[i] = s; life[i] = span[i] = t; grav[i] = gr; alive = Math.max(alive, t);
  }

  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1); let flash = 0, shown = -2, showRings = false, reveal = 0;
  function placeRings(count: number) {
    for (let i = 0; i < SLOTS; i++) { const r = world.rings[count - 1 + i]; if (r) { q4.setFromUnitVectors(Z, v2.set(r.nx, r.ny, r.nz)); m4.compose(v1.set(r.x, r.y, r.z), q4, v2.setScalar(r.r)); m4.toArray(ringM.array, i * 16); } }
    ringM.needsUpdate = true; shown = count; reveal = 0;
  }
  return {
    root, beacon,
    show(on: boolean) { root.visible = beacon.visible = on; if (!on) { life.fill(0); for (let i = 0; i < PN; i++) pc[i * 4 + 3] = 0; aCol.needsUpdate = true; } },
    /** Geçilen halkadan dışa saçılan kıvılcımlar. */
    ringBurst(i: number, sx: number, sy: number, sz: number, calm: boolean) {
      const r = world.rings[i]; flash = 1; v1.set(-r.nz, 0, r.nx).normalize(); v2.set(r.nx, r.ny, r.nz).cross(v1);
      for (let k = 0; k < (calm ? 16 : 72); k++) { const a = k / (calm ? 16 : 72) * 6.283, c = Math.cos(a), s = Math.sin(a), ux = v1.x * c + v2.x * s, uy = v2.y * s, uz = v1.z * c + v2.z * s, o = 5 + Math.random() * 9, w = Math.random(); emit(r.x + ux * r.r, r.y + uy * r.r, r.z + uz * r.r, ux * o + sx * 0.45, uy * o + sy * 0.45, uz * o + sz * 0.45, 0.75, 0.36 + w * 0.26, 0.07 + w * 0.16, 0.28 + w * 0.34, 0.6 + w * 0.7, 5); }
    },
    lanternBurst(i: number) { const l = world.lanterns[i]; for (let k = 0; k < 34; k++) { const a = Math.random() * 6.283, o = Math.random() * 3; emit(l.x + Math.cos(a) * 0.6, l.y + 2, l.z + Math.sin(a) * 0.6, Math.cos(a) * o, 3 + Math.random() * 6, Math.sin(a) * o, 1, 0.4 + Math.random() * 0.3, 0.08, 0.5 + Math.random() * 0.6, 0.9 + Math.random() * 1.2, -1); } },
    spray(x: number, y: number, z: number, rx: number, rz: number, vx: number, vz: number, k: number) {
      for (let s = -1; s < 2; s += 2) { const o = 0.6 + Math.random() * 2.2, w = Math.random(); const back = Math.random() * 0.09; emit(x + rx * s * o - vx * back, y + 0.1, z + rz * s * o - vz * back, vx * 0.45 + rx * s * (1.5 + w * 6), 2 + w * 6 * k, vz * 0.45 + rz * s * (1.5 + w * 6), 0.46, 0.45, 0.5, 0.45 + w * 0.95, 0.4 + w * 0.6, 12); }
    },
    bump(x: number, y: number, z: number, k: number) { for (let i = 0; i < 10 + k * 20; i++) emit(x, y, z, (Math.random() - 0.5) * 14, (Math.random() - 0.3) * 9, (Math.random() - 0.5) * 14, 0.9, 0.55, 0.3, 0.5, 0.5 + Math.random() * 0.4, 9); },
    update(dt: number, t: number, q: QuestState, camera: THREE.PerspectiveCamera, viewH: number) {
      uT.value = t; const fog = scene.fog as THREE.FogExp2 | null; if (fog) { uFog.value.copy(fog.color); uDen.value = fog.density ?? 0; }
      flash = Math.max(0, flash - dt * 1.7); const tour = q.id === "tour";
      if (tour && shown !== q.count) placeRings(q.count);
      if (!tour && showRings && flash <= 0) shown = -2; showRings = tour && (!q.done || flash > 0); torus.visible = disc.visible = showRings;
      if (showRings) { reveal = Math.min(1, reveal + dt * 3); const a = aS.array as Float32Array; for (let i = 0; i < SLOTS; i++) { const on = !!world.rings[q.count - 1 + i]; a[i * 2] = !on ? 0 : i === 0 ? (flash > 0 ? 0.75 : 0) : LEVEL[i + 1 < SLOTS ? i + 1 : i] + (LEVEL[i] - LEVEL[i + 1 < SLOTS ? i + 1 : i]) * reveal; a[i * 2 + 1] = i === 0 ? 1 - flash : 0; } aS.needsUpdate = true; }
      lanterns.visible = halos.visible = q.id === "lanterns";
      if (lanterns.visible) { const a = lit.array as Float32Array; for (let i = 0; i < LANTERN_N; i++) a[i] += ((q.lit[i] ? 1 : 0) - a[i]) * Math.min(1, dt * 3.5); lit.needsUpdate = true; }
      const d = camera.position.distanceTo(beacon.position); token.scale.setScalar(THREE.MathUtils.clamp(d / 75, 0.9, 6)); token.position.y = 6 + token.scale.x * 4.2 + Math.sin(t * 1.1) * 0.5; token.rotation.y = t * 0.7;
      points.visible = alive > 0;
      if (alive > 0) {
        alive -= dt; const drag = Math.exp(-1.3 * dt);
        for (let i = 0; i < PN; i++) if (life[i] > 0) { life[i] -= dt; const j = i * 3; pv[j] *= drag; pv[j + 1] = pv[j + 1] * drag - grav[i] * dt; pv[j + 2] *= drag; pp[j] += pv[j] * dt; pp[j + 1] += pv[j + 1] * dt; pp[j + 2] += pv[j + 2] * dt; const k = Math.max(0, life[i] / span[i]); pc[i * 4 + 3] = k > 0.85 ? (1 - k) / 0.15 : k / 0.85; if (life[i] <= 0) pc[i * 4 + 3] = 0; }
        aPos.needsUpdate = aCol.needsUpdate = aSize.needsUpdate = true; (points.material as THREE.ShaderMaterial).uniforms.uPx.value = viewH / (2 * Math.tan(camera.fov * Math.PI / 360));
      }
    },
    fireRange: FIRE_RANGE,
    dispose() { scene.remove(root, beacon); junk.forEach((j) => j.dispose()); },
  };
}
