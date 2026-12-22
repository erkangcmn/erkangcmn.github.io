// Ağaçlar: yaprak kartlarından taçlar, serviler ve erguvanlar. Arkadan gelen güneş yapraktan geçer.
import * as THREE from "three";
import { rng } from "./kit";
import { COMMON, U } from "./shading";

function card(p: number[], n: number[], u: number[], idx: number[], c: THREE.Vector3, ax: THREE.Vector3, ay: THREE.Vector3, w: number, h: number, nrm: THREE.Vector3, uv: [number, number, number, number]) {
  const b = p.length / 3; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(c.x + ax.x * i * w + ay.x * j * h, c.y + ax.y * i * w + ay.y * j * h, c.z + ax.z * i * w + ay.z * j * h); n.push(nrm.x + ax.x * i * 0.5 + ay.x * j * 0.5, nrm.y + ax.y * i * 0.5 + ay.y * j * 0.5, nrm.z + ax.z * i * 0.5 + ay.z * j * 0.5); u.push(i < 0 ? uv[0] : uv[2], j < 0 ? uv[1] : uv[3]); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
}
/** Yakın ağacın tacını oluşturan öbekler: x, y, z, yarıçap. */
const LOBES = [[0.05, 1.72, 0, 0.5], [0.52, 1.36, 0.18, 0.42], [-0.46, 1.42, 0.3, 0.44], [0.05, 1.45, -0.52, 0.44], [0.3, 1.2, 0.55, 0.34], [-0.55, 1.18, -0.28, 0.33], [0.6, 1.62, -0.3, 0.3], [-0.2, 1.95, 0.12, 0.34]];
/** Taç 1 birim yarıçaplı; örnek matrisi ölçekler. */
function broadleaf(cards: number, trunkSeg: number, size: number) {
  const R = rng(13), p: number[] = [], n: number[] = [], u: number[] = [], idx: number[] = [], c = new THREE.Vector3(), d = new THREE.Vector3(), ax = new THREE.Vector3(), ay = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const limb = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number) => { const base = p.length / 3; d.subVectors(b, a).normalize(); ax.set(d.y, -d.x, 0.01).normalize(); ay.crossVectors(d, ax); for (const [q, r, v] of [[a, r0, 0], [b, r1, 1]] as const) for (let i = 0; i <= trunkSeg; i++) { const t = (i / trunkSeg) * 6.2832, x = Math.cos(t), y = Math.sin(t); p.push(q.x + (ax.x * x + ay.x * y) * r, q.y + (ax.y * x + ay.y * y) * r, q.z + (ax.z * x + ay.z * y) * r); n.push(ax.x * x + ay.x * y, ax.y * x + ay.y * y, ax.z * x + ay.z * y); u.push(0.89 + (i / trunkSeg) * 0.09, v); } for (let i = 0; i < trunkSeg; i++) idx.push(base + i, base + i + 1 + trunkSeg, base + i + 1, base + i + 1, base + i + 1 + trunkSeg, base + i + 2 + trunkSeg); };
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z); limb(V(0, -0.4, 0), V(0.03, 0.75, 0.02), 0.085, 0.06); if (cards > 30) { limb(V(0.03, 0.72, 0.02), V(0.42, 1.35, 0.15), 0.05, 0.02); limb(V(0.03, 0.7, 0.02), V(-0.36, 1.4, 0.24), 0.05, 0.02); limb(V(0.03, 0.72, 0.02), V(0.02, 1.6, -0.36), 0.05, 0.02); }
  const cen = V(0, 1.42, 0); for (let i = 0; i < cards; i++) { const y = 1 - (2 * (i + 0.5)) / cards, a = i * 2.39996, q = Math.sqrt(1 - y * y), rr = 0.62 + R() * 0.24; d.set(Math.cos(a) * q, y, Math.sin(a) * q); c.copy(cen).add(V(d.x * rr, d.y * rr * 0.78, d.z * rr)); if (cards > 30) { const L = LOBES[i % LOBES.length], k = L[3] * (0.75 + R() * 0.35); c.set(L[0] + d.x * k, L[1] + d.y * k * 0.8, L[2] + d.z * k); if (c.y < 0.95) c.y = 0.95 + R() * 0.2; } const f = V(d.x + (R() - 0.5) * 1.3, d.y * 0.6 + (R() - 0.5) * 0.9, d.z + (R() - 0.5) * 1.3).normalize(); ax.crossVectors(up, f).normalize(); ay.crossVectors(f, ax); card(p, n, u, idx, c, ax, ay, size, size, d, [0.02, 0.05, 0.48, 0.95]); }
  return finish(p, n, u, idx);
}
function cypress() {
  const p: number[] = [], n: number[] = [], u: number[] = [], idx: number[] = [], up = new THREE.Vector3(0, 1, 0); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 4, ax = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)); card(p, n, u, idx, new THREE.Vector3(0, 1.45, 0), ax, up, 0.36, 1.55, new THREE.Vector3(-ax.z * 0.6, 0.25, ax.x * 0.6), [0.5, 0, 0.75, 1]); } return finish(p, n, u, idx);
}
function finish(p: number[], n: number[], u: number[], idx: number[]) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(u, 2)); g.setIndex(idx); return g; }

function leafMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: U, side: THREE.DoubleSide,
    vertexShader: /* glsl */`uniform float uTime; varying vec2 vU; varying vec3 vN,vWP,vC; varying float vH;
      void main(){ vU=uv; vec4 p=instanceMatrix*vec4(position,1.); float leaf=step(uv.x,.86); p.xz+=leaf*sin(uTime*1.1+p.xz*.35+position.yx*3.)*.05*position.y; vWP=p.xyz; vN=mat3(instanceMatrix)*normal; vC=instanceColor; vH=clamp((position.y-.5)*.62,0.,1.); gl_Position=projectionMatrix*viewMatrix*p; }`,
    fragmentShader: /* glsl */`${COMMON} uniform sampler2D uLeaves; varying vec2 vU; varying vec3 vN,vWP,vC; varying float vH;
      void main(){ vec4 t=texture2D(uLeaves,vU); float raw=t.a; vec2 fw=fwidth(vU)*vec2(512.,256.); t.a*=1.+clamp(max(fw.x,fw.y)*.22,0.,1.6); if(t.a<.45) discard; t.rgb/=clamp(raw,.05,1.); bool bark=vU.x>.86;
        vec3 N=normalize(vN), V=normalize(cameraPosition-vWP), a=bark?t.rgb*t.rgb*.55:t.rgb*vC*1.05;
        float ao=bark?.7:mix(.30,1.,vH), s=max(dot(N,uSun)*.8+.2,0.), tr=bark?0.:pow(max(dot(-V,uSun),0.),3.);
        vec3 c=a*(mix(vec3(.13,.10,.10),vec3(.27,.31,.45),N.y*.5+.5)*ao+uSunCol*(s*1.05*ao+tr*.42*(.35+.65*vH)));
        gl_FragColor=vec4(bosFog(c,vWP),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
export interface TreeSpec { x: number; y: number; z: number; s: number; kind: "near" | "broad" | "cypress"; hue?: number }
export function buildTrees(specs: TreeSpec[], group: THREE.Group) {
  const mat = leafMaterial(), R = rng(8), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), C = new THREE.Color(), out: THREE.InstancedMesh[] = [];
  const geos = { near: broadleaf(156, 5, 0.26), broad: broadleaf(8, 2, 0.7), cypress: cypress() }, greens = [0x55703c, 0x47633e, 0x647544, 0x6d7a4a, 0x3f5a3c];
  for (const kind of ["near", "broad", "cypress"] as const) for (const zone of [0, 1, 2]) {
    const l = specs.filter((t) => t.kind === kind && (t.x > 330 ? 2 : t.z > 30 ? 1 : 0) === (kind === "near" ? 0 : zone) && (kind !== "near" || zone === 0)).concat(kind === "near" && zone === 0 ? specs.filter((t) => t.kind === "near" && t.z > 30) : []); if (!l.length) continue; for (let i = l.length - 1; i > 0; i--) { const j = (R() * (i + 1)) | 0; [l[i], l[j]] = [l[j], l[i]]; } const m = new THREE.InstancedMesh(geos[kind], mat, l.length);
    l.forEach((t, i) => { const w = kind === "cypress" ? 0.85 + R() * 0.5 : 0.9 + R() * 0.3; M.compose(new THREE.Vector3(t.x, t.y, t.z), q.setFromAxisAngle(up, R() * 6.28), new THREE.Vector3(t.s * w, t.s * (0.85 + R() * 0.35), t.s * w)); m.setMatrixAt(i, M); C.set(t.hue ?? (kind === "cypress" ? 0x3a5236 : greens[(R() * greens.length) | 0])).multiplyScalar(0.85 + R() * 0.35); m.setColorAt(i, C); });
    const b = new THREE.Box3(), v = new THREE.Vector3(); for (const t of l) { b.expandByPoint(v.set(t.x - t.s, t.y - 1, t.z - t.s)); b.expandByPoint(v.set(t.x + t.s, t.y + t.s * 3.6, t.z + t.s)); } m.boundingBox = b; m.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); m.name = `trees-${kind}`; group.add(m); out.push(m);
  }
  return out;
}
