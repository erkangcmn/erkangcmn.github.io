// Boğaz suyu: katmanlı dalga normalleri, gök ve kıyı yansıması, güneş yolu, köpük ve gemi izleri.
import * as THREE from "three";
import { MAIDEN_TOWER, PIER, QUAY, WATER_Y } from "../shared/world";
import { shoreAll } from "./land";
import { COMMON, U } from "./shading";

export const WAKES = 5;
const AREA = { x0: -120, z0: -700, w: 1100, h: 1440 }, MW = 104, MH = 136;
/** Su yüksekliği (gölgelendiriciyle aynı); tekneler bununla sallanır. */
export function swell(x: number, z: number, t: number) { return 0.13 * Math.sin(x * 0.19 + z * 0.07 + t * 1.05) + 0.09 * Math.sin(-x * 0.11 + z * 0.23 + t * 0.83) + 0.05 * Math.sin(x * 0.43 - z * 0.37 + t * 1.7); }

export function buildWater() {
  const sdf = new Uint8Array(MW * MH); for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) { const d = -shoreAll(AREA.x0 + ((i + 0.5) / MW) * AREA.w, AREA.z0 + ((j + 0.5) / MH) * AREA.h); sdf[j * MW + i] = Math.min(255, Math.max(0, 64 + d * 3)); }
  const tex = new THREE.DataTexture(sdf, MW, MH, THREE.RedFormat); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.unpackAlignment = 1; tex.needsUpdate = true;
  const seg = 88, rings = 40, pos: number[] = [0, 0, 0], idx: number[] = []; for (let r = 0; r < rings; r++) { const R = 0.8 * Math.pow(3000 / 0.8, r / (rings - 1)); for (let s = 0; s < seg; s++) { const a = (s / seg) * Math.PI * 2; pos.push(Math.cos(a) * R, 0, Math.sin(a) * R); if (r === 0) idx.push(0, 1 + ((s + 1) % seg), 1 + s); else { const p = 1 + (r - 1) * seg, q = p + seg, n = (s + 1) % seg; idx.push(p + s, p + n, q + s, q + s, p + n, q + n); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const u = { ...U, uShore: { value: tex }, uWakes: { value: Array.from({ length: WAKES }, () => new THREE.Vector4(0, 0, 1, 0)) }, uWakeW: { value: new Float32Array(WAKES) } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, defines: { FULL: 1 },
    vertexShader: /* glsl */`uniform float uTime; varying vec3 vWP; varying float vS;
      void main(){ vec3 p=position; p.xz+=cameraPosition.xz; p.y=${WATER_Y.toFixed(2)}; float d=length(position.xz), k=exp(-d*.006);
        vS=(.13*sin(p.x*.19+p.z*.07+uTime*1.05)+.09*sin(-p.x*.11+p.z*.23+uTime*.83)+.05*sin(p.x*.43-p.z*.37+uTime*1.7))*k; p.y+=vS; vWP=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: /* glsl */`${COMMON}
    uniform sampler2D uWaves, uShore; uniform vec4 uWakes[${WAKES}]; uniform float uWakeW[${WAKES}]; varying vec3 vWP; varying float vS;
    vec3 W(vec2 p){ vec3 t=texture2D(uWaves,p).xyz; return vec3(t.xy*2.-1.,t.z); }
    /** Yansıyan ışın karşı (ya da yakın) kıyıya çarpıyorsa kıyının karanlığı ve ışıkları görünür. */
    vec3 shoreRefl(vec3 sky, vec3 P, vec3 R, vec3 V){
      float sx=R.x>0.?638.:36.; float t=(sx-P.x)/R.x; if(t<0.||t>2600.) return sky; float nearFade=smoothstep(0.,70.,abs(sx-P.x)); vec3 h=P+R*t; float side=step(0.,R.x);
      float H=(side>.5?26.:17.)+10.*sin(h.z*.021)+6.*sin(h.z*.057+1.)+3.*sin(h.z*.19); H*=mix(1.,smoothstep(-440.,-330.,h.z),side); H*=1.-.85*smoothstep(-160.,-140.,h.z)*(1.-smoothstep(-50.,-30.,h.z))*side;
      float m=smoothstep(H*1.5,H*.35,h.y)*step(2.,H)*nearFade; vec3 c=mix(vec3(.055,.050,.075), vec3(.16,.09,.08), (1.-side)*.8);
      float cell=h.z/9., id=floor(cell), r=hash(vec2(id,side*7.+3.)), f=fract(cell)-.5, w=clamp(t*.0016,.10,.6);
      c+=mix(vec3(1.,.48,.16),vec3(1.,.75,.45),fract(r*7.))*step(.45,r)*exp(-f*f/(w*w*.5))*exp(-max(h.y,0.)*.055)*1.5*smoothstep(.34,.06,V.y)*smoothstep(1700.,300.,t);
      return mix(sky, mix(c,hazeCol(R),1.-exp(-t*t*uFogDens*uFogDens*.9)), m);
    }
    /** Yansıyan ışının dik bir kutuya çarptığı uzaklık; ıskalarsa -1. */
    float boxHit(vec3 P, vec3 R, vec2 c, vec2 dir, vec3 h, out float cov){ vec2 q=P.xz-c; vec3 o=vec3(dot(q,dir),P.y-h.y,dot(q,vec2(-dir.y,dir.x))), d=vec3(dot(R.xz,dir),R.y,dot(R.xz,vec2(-dir.y,dir.x))); d+=vec3(1e-5); vec3 n=-o/d, k=abs(h/d), a=n-k, b=n+k; float t0=max(max(a.x,a.y),a.z), t1=min(min(b.x,b.y),b.z); cov=t1>0.?smoothstep(-h.z*.5,h.z*1.1,t1-t0):0.; return t1>0.?t0:-1e4; }
    void main(){
      vec2 p=vWP.xz; vec3 vv=cameraPosition-vWP; float dist=length(vv); vec3 V=vv/dist; float T=uTime;
      // uzaklaştıkça küçük dalgalar söner, büyükleri kalır: titreme ve döşeme görünmez
      mat2 A=mat2(.82,.57,-.57,.82), B=mat2(.42,-.91,.91,.42);
      vec3 w1=W(p*.0117+vec2(T*.006,T*.004)), w2=W(A*p*.0373+vec2(-T*.010,T*.013)), w3=W(B*(p+w1.yx*1.3+w2.xy*.5)*.119+vec2(T*.027,-T*.015));
      float f3=1./(1.+dist*.010), f2=1./(1.+dist*.0028);
      vec2 s=w1.xy*.09+w2.xy*.14*f2+w3.xy*.23*f3; float hgt=(w1.z-.5)*.8+(w2.z-.5)*.6+vS*1.5;
      #ifdef FULL
        float f4=1./(1.+dist*.075); vec3 w4=W(A*(p+w2.yx*.7+w3.xy*.12)*.37+vec2(-T*.06,T*.045)); s+=w4.xy*.27*f4+(texture2D(uWaves,B*p*1.31+vec2(T*.11,T*.07),-.6).xy*2.-1.)*.30/(1.+dist*.13); hgt+=(w3.z-.5)*.35;
        vec3 w0=W(B*p*.0031+vec2(T*.0012,-T*.0017)); s*=.62+.9*w0.z; float calm=w0.z;
      #else
        float calm=.5;
      #endif
      float d=(texture2D(uShore,(p-vec2(${AREA.x0}.,${AREA.z0}.))/vec2(${AREA.w}.,${AREA.h}.)).r*255.-64.)/3.;
      if(p.x<${AREA.x0}.||p.x>${AREA.x0 + AREA.w}.||abs(p.y-20.)>700.) d=40.;
      // meydan kenarı kesin çizgi, iskele ayakları
      if(p.y>-14.&&p.y<74.) d=p.x-${QUAY.x1}.;
      float foam=0., noise=w3.z*.6+w2.z*.4;
      for(int i=0;i<${WAKES};i++){ vec4 k=uWakes[i]; vec2 r=p-k.xy; float al=-dot(r,k.zw), ac=dot(r,vec2(-k.w,k.z)), L=uWakeW[i]; if(al<-L*7.||al>L*34.) continue; float a=max(al,0.), ex=exp(-a/(L*11.));
        float aa=abs(ac), arm=L*.55+a*.26, core=smoothstep(L*(.8+a*.004/L*3.)+a*.02,0.,aa)*ex*step(0.,al+L*5.);
        float v=exp(-pow((aa-arm)/(L*.22+a*.035),2.))*ex*step(-L*3.,al); float hull=smoothstep(L*.95,L*.55,aa)*smoothstep(-L*6.6,-L*5.6,al)*step(al,0.);
        foam=max(foam, core*(.02+noise*.75)+v*(.12+.45*smoothstep(.30,.80,noise))+hull*.55); s+=vec2(-k.w,k.z)*sign(ac)*v*.16+vec2(w3.y,w3.x)*core*.25; }
      float lap=sin(T*.9+p.y*.21+p.x*.17+noise*4.)*.35; foam=max(foam, smoothstep(2.6+lap,.0,d+(.5-noise)*3.2)*(.30+noise*.75));
      if(p.x>${PIER.x0}.-1.&&p.x<${PIER.x1}.+1.5&&p.y>${PIER.z0 - 1.5}&&p.y<${PIER.z1 + 1.5}){ vec2 q=vec2(mod(p.x-${PIER.x0}.+1.5,6.)-3., min(abs(p.y-${PIER.z0}.6),abs(p.y-${PIER.z1 - 1}.4))); q.x=abs(q.x)-1.5; float r=length(q); foam=max(foam,smoothstep(.75,.25,r+(noise-.5)*.7)*.6); }
      vec3 N=normalize(vec3(-s.x,1.,-s.y)); float nv=max(dot(N,V),.0);
      float graz=smoothstep(.30,.0,V.y); nv=max(nv,mix(.02,.14,graz));
      float F=.02+.98*pow(1.-nv,5.);
      vec3 R=reflect(-V,N); R.y=sqrt(R.y*R.y+.0010)+.02*graz; R=normalize(R);
      vec3 sky=skyLow(R); vec3 refl=shoreRefl(sky,vWP,R,V);
      #ifdef FULL
        vec3 Nc=normalize(vec3(-s.x*.55,1.,-s.y*.55)), Rc=reflect(-V,Nc); Rc.y=abs(Rc.y)+.01; Rc=normalize(Rc);
        // yalnız yakındaki nesneler: vapurlar ve Kız Kulesi
        for(int i=0;i<3;i++){ vec2 q=uWakes[i].xy-p; if(dot(q,q)>40000.) continue; float cv, t=max(boxHit(vWP,Rc,uWakes[i].xy,uWakes[i].zw,vec3(30.,5.2,5.2),cv),0.); if(cv>0.){ float y=vWP.y+Rc.y*t; vec3 k=y<1.6?vec3(.02,.025,.04):vec3(.26,.24,.30)+vec3(.7,.42,.16)*smoothstep(.3,.6,fract(y*.36))*.35; refl=mix(refl,k,.80*cv); } }
        { vec2 q=vec2(${MAIDEN_TOWER.x}.,${MAIDEN_TOWER.z}.)-p; float qd=dot(q,q); if(qd<62500.){ float c1,c2,k=.75*smoothstep(62500.,30000.,qd); boxHit(vWP,Rc,vec2(${MAIDEN_TOWER.x}.,${MAIDEN_TOWER.z}.),vec2(1.,0.),vec3(3.9,12.,3.9),c1); boxHit(vWP,Rc,vec2(${MAIDEN_TOWER.x}.,${MAIDEN_TOWER.z}.),vec2(1.,0.),vec3(13.,3.8,9.),c2); refl=mix(refl,vec3(.42,.29,.20),k*max(c1,c2)); } }
      #endif
      float shallow=smoothstep(9.,0.,d), crest=smoothstep(-.1,.42,(w3.z-.5)*.55*f3+vS*1.6);
      vec3 body=mix(vec3(.005,.016,.026),vec3(.010,.040,.046),crest*.42+shallow*.18);
      body+=vec3(.05,.085,.065)*crest*pow(max(dot(-V,uSun)*.5+.5,0.),3.)*.40;
      vec3 c=mix(body,refl,F); c*=.80+.30*crest;
      // güneş yolu: eğim dağılımı uzaklıkla genişler, yakında pırıltıya ayrılır
      vec3 Hh=normalize(V+uSun); float hn=max(dot(N,Hh),0.), rough=mix(.0035,.020,1.-f3), t2=(1.-hn*hn)/max(hn*hn,1e-4), D=exp(-t2/rough)/(rough*14.);
      float Fs=.02+.98*pow(1.-max(dot(V,Hh),0.),5.); float sp=mix(1.,smoothstep(.35,.85,w3.z*.5+w2.z*.5)*1.9,.65);
      c+=uSunCol*vec3(1.15,.95,.8)*min(D*Fs*sp*1.9,7.)*smoothstep(-5.,30.,vWP.x);
      foam=clamp(foam,0.,1.); foam+=smoothstep(.72,.95,hgt+w3.z*.35)*.12*f2; c=mix(c,vec3(.42,.40,.46)+skyLow(vec3(N.x,.8,N.z))*.35,foam*.72);
      gl_FragColor=vec4(bosFog(c,vWP),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 10; mesh.name = "water";
  return { mesh, mat, wakes: u.uWakes.value, wakeW: u.uWakeW.value };
}
