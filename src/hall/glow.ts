// Bütün ışık haleleri tek çizimde: her biri örneklenmiş bir kare. Tutamaçlar Sprite gibi kullanılır (material.opacity, visible).
import * as THREE from "three";

export interface Glow { material: { opacity: number; color: THREE.Color }; visible: boolean; position: THREE.Vector3 }
const VS = `attribute vec3 iPos; attribute vec3 iSize; attribute vec3 iCol; varying vec2 vU; varying vec3 vC;
void main(){ vU=position.xy*2.; vC=iCol; vec4 mv;
 if(iSize.z>.5) mv=viewMatrix*vec4(iPos+vec3(position.x*iSize.x,0.,-position.y*iSize.y),1.);
 else { mv=viewMatrix*vec4(iPos,1.); float l=length(mv.xyz); vC*=clamp((l-.7)/2.1,.1,1.); mv.xyz*=1.-min(.22,l*.3)/l; mv.xy+=position.xy*iSize.xy; }
 gl_Position=projectionMatrix*mv; if(iCol.r+iCol.g+iCol.b<.0005) gl_Position=vec4(2.,2.,2.,1.); }`;
const FS = `varying vec2 vU; varying vec3 vC;
void main(){ float d=1.-min(1.,length(vU)); gl_FragColor=vec4(vC*(d*d*.55+d*d*d*d*.45),1.);
#include <colorspace_fragment>
}`;
export class GlowField {
  mesh: THREE.Mesh; private n = 0; private col: THREE.InstancedBufferAttribute; private pos: THREE.InstancedBufferAttribute; private size: THREE.InstancedBufferAttribute; private g: THREE.InstancedBufferGeometry;
  constructor(max = 96) {
    const q = new THREE.PlaneGeometry(1, 1), g = (this.g = new THREE.InstancedBufferGeometry()); g.index = q.index; g.setAttribute("position", q.attributes.position);
    const A = () => new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); this.pos = A(); this.size = A(); this.col = A(); this.col.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("iPos", this.pos); g.setAttribute("iSize", this.size); g.setAttribute("iCol", this.col); g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.name = "hall:glow";
  }
  /** flat: yere yatık leke; değilse kameraya bakan hale. Renk doğrusaldır. */
  add(color: THREE.Color, p: THREE.Vector3, w: number, h: number, opacity: number, flat = false): Glow {
    const i = this.n++, C = this.col, c = color.clone(); if (i >= C.count) throw new Error("hale sınırı aşıldı"); this.g.instanceCount = this.n; this.pos.setXYZ(i, p.x, p.y, p.z); this.size.setXYZ(i, w, h, flat ? 1 : 0);
    let op = opacity, vis = true; const put = () => { const k = vis ? op : 0; C.setXYZ(i, c.r * k, c.g * k, c.b * k); C.needsUpdate = true; }; put();
    return { position: p, material: { color: c, get opacity() { return op; }, set opacity(v) { if (Math.abs(v - op) > 0.002 || (v === 0) !== (op === 0)) { op = v; put(); } } }, get visible() { return vis; }, set visible(v) { if (v !== vis) { vis = v; put(); } } };
  }
}
