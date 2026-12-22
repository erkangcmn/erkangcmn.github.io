// Alev ve burun buharı: tek çizim çağrılı, eklemeli parçacıklar. Konumlar dünya uzayında tutulur.
import * as THREE from "three";

const MAX = 150;
export class Breath {
  readonly mesh: THREE.Mesh;
  private pos = new Float32Array(MAX * 3); private data = new Float32Array(MAX * 4); private vel = new Float32Array(MAX * 3); private life = new Float32Array(MAX); private max = new Float32Array(MAX); private size0 = new Float32Array(MAX); private size1 = new Float32Array(MAX);
  private aPos: THREE.InstancedBufferAttribute; private aData: THREE.InstancedBufferAttribute; private head = 0; private alive = 0;
  constructor() {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = MAX;
    this.aPos = new THREE.InstancedBufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute; this.aData = new THREE.InstancedBufferAttribute(this.data, 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    g.setAttribute("iPos", this.aPos); g.setAttribute("iData", this.aData); // iData: boyut, yaş 0..1, tür (0 buhar, 1 alev, 2 parıltı), tohum
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: true,
      vertexShader: "attribute vec3 iPos; attribute vec4 iData; varying vec2 vQ; varying vec3 vD; void main(){ float a=iData.w*6.28+iData.y*2.; vec2 q=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy; vQ=position.xy; vD=iData.yzw; vec4 mv=viewMatrix*vec4(iPos,1.); mv.xy+=q*iData.x; mv.z+=iData.z>1.5?.8:0.; gl_Position=projectionMatrix*mv; if(iData.x<=0.) gl_Position=vec4(2.,2.,2.,1.); }",
      fragmentShader: `varying vec2 vQ; varying vec3 vD;
        float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
        void main(){ float r=length(vQ), t=vD.x; if(r>1.) discard; vec3 c; float a;
          if(vD.y>1.5){ a=pow(1.-r,2.6); c=vec3(1.,.36,.08)*a*(1.-t)*.5; }
          else { float n=ns(vQ*2.6+vD.z*40.)*.62+ns(vQ*6.+vD.z*90.-t*3.)*.38; a=smoothstep(1.,.15,r+(n-.5)*1.15);
            if(vD.y>.5){ float e=clamp(a*1.25-t*.95,0.,1.); c=mix(vec3(.55,.05,.01),mix(vec3(1.4,.38,.05),vec3(1.5,.85,.26),smoothstep(.4,.95,e)),smoothstep(0.,.45,e))*e*(1.-t*t)*.42; }
            else c=vec3(.5,.52,.6)*a*.03*sin(3.14159*min(1.,t*1.1+.05)); }
          gl_FragColor=vec4(c,1.); #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`.replace("gl_FragColor=vec4(c,1.); #include", "gl_FragColor=vec4(c,1.);\n#include"),
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 5;
  }
  emit(kind: number, p: THREE.Vector3, vx: number, vy: number, vz: number, life: number, s0: number, s1: number) {
    const i = this.head; this.head = (i + 1) % MAX; this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z; this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = this.max[i] = life; this.size0[i] = s0; this.size1[i] = s1; this.data[i * 4 + 2] = kind; this.data[i * 4 + 3] = Math.random(); this.alive = Math.max(this.alive, life); this.mesh.visible = true;
  }
  update(dt: number) {
    if (!this.mesh.visible) return; this.alive -= dt;
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) { this.data[i * 4] = 0; continue; }
      this.life[i] -= dt; const t = Math.min(1, 1 - this.life[i] / this.max[i]), fire = this.data[i * 4 + 2] > 0.5, drag = Math.exp(-dt * (fire ? 1.5 : 1.1));
      for (let q = 0; q < 3; q++) { this.vel[i * 3 + q] *= drag; this.pos[i * 3 + q] += this.vel[i * 3 + q] * dt; }
      this.vel[i * 3 + 1] += dt * (fire ? 2.6 * t : 0.12); this.data[i * 4] = this.life[i] <= 0 ? 0 : this.size0[i] + (this.size1[i] - this.size0[i]) * Math.sqrt(t); this.data[i * 4 + 1] = t;
    }
    this.aPos.needsUpdate = this.aData.needsUpdate = true; if (this.alive <= 0) this.mesh.visible = false;
  }
}
