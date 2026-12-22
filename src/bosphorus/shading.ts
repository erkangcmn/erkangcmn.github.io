// Ortak gökyüzü, sis ve malzeme gölgelendiricileri. Gök, sis ve su yansıması aynı renk kaynağını kullanır, ufukta dikiş kalmaz.
import * as THREE from "three";
import { PALETTE, SUN_DIR } from "../shared/world";
import { buildAtlas, buildLeaves, buildWaves } from "./textures";

export const LAMP_COUNT = 8;
/** HDR içindeki güneşin yatay açısı; gök, bu nokta SUN_DIR yönüne gelecek kadar döndürülür. */
const HDR_SUN_AZ = 0.66;
const TURN = HDR_SUN_AZ - Math.atan2(SUN_DIR.z, SUN_DIR.x);

export const U = {
  uTime: { value: 0 }, uSky: { value: null as THREE.Texture | null }, uSkyLow: { value: null as THREE.Texture | null },
  uAtlas: { value: null as THREE.Texture | null }, uLeaves: { value: null as THREE.Texture | null }, uWaves: { value: null as THREE.Texture | null },
  uSun: { value: SUN_DIR.clone() }, uSunCol: { value: new THREE.Color(1.55, 0.72, 0.3) },
  uFogCol: { value: new THREE.Color(PALETTE.fog) }, uFogDens: { value: 0.0011 },
  uLamps: { value: Array.from({ length: LAMP_COUNT }, () => new THREE.Vector3(0, -999, 0)) },
};

const GRADE = /* glsl */`
vec3 gradeSky(vec3 s, vec3 d){
  float el=max(d.y,0.), sd=max(dot(d,uSun),0.);
  vec3 c=s*.30; c/=1.+dot(c,vec3(.34))*.8;
  float l=dot(c,vec3(.3,.5,.2)); c=mix(vec3(l),c,1.35);
  c*=mix(vec3(1.12,.70,.70),vec3(.30,.43,.86),smoothstep(0.,.5,el));
  c+=vec3(1.,.36,.13)*(.34*pow(sd,7.)+.55*pow(sd,48.))*exp(-el*2.2);
  return max(c,0.);
}`;
function grade(s: number[], d: THREE.Vector3) {
  const el = Math.max(d.y, 0), sd = Math.max(d.dot(SUN_DIR), 0), m = Math.min(1, el / 0.5), k = m * m * (3 - 2 * m);
  let c = s.map((v) => v * 0.3); const q = 1 + (c[0] + c[1] + c[2]) * 0.34 * 0.8; c = c.map((v) => v / q);
  const l = c[0] * 0.3 + c[1] * 0.5 + c[2] * 0.2, a = [1.12, 0.7, 0.7], b = [0.3, 0.43, 0.86], w = [1, 0.36, 0.13], g = (0.34 * sd ** 7 + 0.55 * sd ** 48) * Math.exp(-el * 2.2);
  return c.map((v, i) => Math.max(0, (l + (v - l) * 1.35) * (a[i] + (b[i] - a[i]) * k) + w[i] * g));
}

/** Düşük çözünürlüklü, renklendirilmiş gök: u = yatay açı, v = karekök(yükseklik). */
function buildLowSky(sky: THREE.Texture) {
  const W = 128, H = 48, out = new Uint16Array(W * H * 4), img = sky.image as { data?: Uint16Array | Float32Array; width: number; height: number } | null, half = THREE.DataUtils, d = new THREE.Vector3();
  const src = img?.data, ch = src ? src.length / (img!.width * img!.height) : 4, conv = src instanceof Uint16Array ? half.fromHalfFloat : (v: number) => v;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const el = ((y + 0.5) / H) ** 2 * Math.PI / 2, az = ((x + 0.5) / W - 0.5) * Math.PI * 2; d.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
    const s = [0, 0, 0];
    if (src) { // birkaç örneğin ortalaması: yansımada bulut var ama titreme yok
      for (let j = -1; j <= 1; j++) for (let i = -2; i <= 2; i++) { const px = Math.floor((((az + TURN) / (Math.PI * 2) + 0.5 + i * 0.004 + 2) % 1) * img!.width), py = Math.min(img!.height - 1, Math.max(0, Math.floor((0.5 - (el + 0.03 + j * 0.014) / Math.PI) * img!.height))), k = (py * img!.width + px) * ch; for (let c = 0; c < 3; c++) s[c] += conv(src[k + c]) / 15; }
    } else { s[0] = 1.1; s[1] = 1; s[2] = 1.3; }
    const g = grade(s, d), k = (y * W + x) * 4; for (let c = 0; c < 3; c++) out[k + c] = half.toHalfFloat(g[c]); out[k + 3] = half.toHalfFloat(1);
  }
  const t = new THREE.DataTexture(out, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.wrapS = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

export function initShared(sky: THREE.Texture) {
  U.uSky.value = sky; U.uSkyLow.value = buildLowSky(sky); U.uAtlas.value = buildAtlas(); U.uLeaves.value = buildLeaves(); U.uWaves.value = buildWaves();
}

export const COMMON = /* glsl */`
uniform sampler2D uSkyLow; uniform vec3 uSun, uSunCol, uFogCol; uniform float uFogDens, uTime;
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 skyLow(vec3 d){ return textureLod(uSkyLow, vec2(atan(d.z,d.x)*.15915494+.5, sqrt(asin(clamp(d.y,.0005,1.))*.63661977)), 0.).rgb; }
/** Uzak sisin rengi: o yöndeki ufkun rengi, sahnenin sis rengine doğru çekilir. */
vec3 hazeCol(vec3 d){ vec3 h=skyLow(vec3(d.x,.035,d.z)); float s=max(dot(normalize(d.xz),normalize(uSun.xz)),0.); return mix(h*mix(.80,.62,s*s*s), uFogCol*1.05, .42*(1.-s*s*s*.75)); }
float fogAmt(vec3 wp){
  vec3 v=wp-cameraPosition; float dist=length(v), H=85., a=max(cameraPosition.y,0.)/H, b=max(wp.y,0.)/H, k=abs(b-a)<.01?exp(-a):(exp(-a)-exp(-b))/(b-a);
  float t=dist*uFogDens*mix(.42,.94,k); return 1.-exp(-t*t-t*.07);
}
vec3 bosFog(vec3 c, vec3 wp){ return mix(c, hazeCol(normalize(wp-cameraPosition)), fogAmt(wp)); }
`;

/** Atlas örnekleme + cephe mantığı. Çıktı: taban renk, ışıma, cam oranı, yükseklik. */
const SURF = /* glsl */`
uniform highp sampler2DArray uAtlas;
void surf(vec3 wp, vec3 N, vec3 V, out vec3 alb, out vec3 emi, out float gl, out float ht){
  float layer=floor(vMat.x+.5), kind=floor(vMat.w+.5), sd=vMat.z; vec2 uv=vUv2, fw=fwidth(uv); float lod=clamp(max(fw.x,fw.y)*2.2-.35,0.,1.);
  gl=0.; emi=vec3(0.); vec3 tint=vCol.rgb*vCol.rgb;
  if(kind==1.||kind==2.){
    vec2 cell=floor(uv);
    if(cell.y<-.5){ vec4 q=texture(uAtlas,vec3(uv,10.)); alb=q.rgb*vec3(.26,.23,.21); ht=q.a; return; }
    if(kind==1. && cell.y<.5 && layer<5.) layer = sd>150. ? 5. : 6.;
    vec4 t=texture(uAtlas, vec3(uv,layer)); gl=t.a; ht=.5;
    float h=hash(cell+sd*7.31), on=mix(step(kind==2.?.12:.60,h), kind==2.?.85:.36, lod);
    if(layer==5.) on=mix(step(.25,h),.7,lod);
    float hh=hash(cell.yx+sd*3.17+5.); vec2 f=fract(uv);
    vec3 warm=mix(vec3(1.,.50,.17), vec3(1.,.74,.42), hh); if(hh>.93) warm=vec3(.45,.68,1.);
    float curt=mix(.55+.75*smoothstep(.1,.8,f.y)+.35*step(.5,fract(f.x*2.+hh)), 1., lod);
    vec3 trim=mix(tint, vec3(.80,.76,.70), smoothstep(.80,.92,t.r)*.75);
    alb=t.rgb*trim*(1.-gl*.6);
    vec3 R=reflect(-V,N);
    emi=gl*(on*warm*curt*(.55+hh*.75) + (1.-on)*mix(skyLow(vec3(R.x,abs(R.y)+.06,R.z)),vec3(.10,.10,.13),.5)*.30);
    // batan güneşin camlarda yanması
    emi+=gl*uSunCol*pow(max(dot(R,uSun),0.),10.)*2.2*step(.35,hash(cell+sd));
  } else if(kind==3.){ alb=vec3(0.); emi=tint*(vGlow*9.); ht=.5; return; }
  else if(kind==4.){ alb=vec3(.02); float p=wp.x*.011+uTime*.12; emi=mix(vec3(1.,.05,.12),vec3(.35,.10,1.),.5+.5*sin(p))*(.5+.5*vGlow)*1.25; ht=.5; return; }
  else { vec4 t=texture(uAtlas, vec3(uv,layer)); ht=t.a; alb=t.rgb*tint*1.1; }
  // büyük ölçekli kirlenme, düz yüzey kalmasın
  float n=texture(uAtlas, vec3(wp.xz*.021+wp.y*vec2(.037,.029),18.)).r; alb*=.72+.56*n;
  emi+=alb*vec3(1.,.55,.22)*(vGlow*2.3);
}`;
const VDECL = /* glsl */`attribute vec4 aCol, aMat; varying vec4 vCol; varying vec2 vUv2; varying float vGlow; varying vec3 vWP; flat varying vec4 vMat;`;
const FDECL = /* glsl */`varying vec4 vCol; varying vec2 vUv2; varying float vGlow; varying vec3 vWP; flat varying vec4 vMat;`;

/** Işık sayısından bağımsız, ucuz malzeme: şehir, köprü, anıtlar, tekneler. */
export function farMaterial(o: { moving?: boolean } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: U, defines: o.moving ? { MOVING: 1 } : {},
    vertexShader: /* glsl */`${VDECL} varying vec3 vN; uniform float uTime;
    #ifdef MOVING
    attribute vec4 aMove;
    #endif
    void main(){ vCol=aCol; vUv2=uv; vMat=aMat; vGlow=aMat.y/255.; vec4 p=vec4(position,1.); vec3 n=normal;
      #ifdef USE_INSTANCING
        p=instanceMatrix*p; n=mat3(instanceMatrix)*n;
      #endif
      #ifdef MOVING
        p.x=aMove.z+mod(p.x+uTime*aMove.x-aMove.z, aMove.y);
      #endif
      p=modelMatrix*p; vWP=p.xyz; vN=normalize(mat3(modelMatrix)*n); gl_Position=projectionMatrix*viewMatrix*p; }`,
    fragmentShader: /* glsl */`${COMMON}${FDECL} varying vec3 vN; ${SURF}
    void main(){ vec3 N=normalize(vN), V=normalize(cameraPosition-vWP), a,e; float g,h; surf(vWP,N,V,a,e,g,h);
      float ao=vCol.a*vCol.a, sun=max(dot(N,uSun),0.)*smoothstep(.15,.75,vCol.a);
      vec3 amb=mix(vec3(.15,.11,.12), vec3(.27,.31,.47), N.y*.5+.5); amb+=vec3(.42,.17,.08)*pow(max(dot(N,normalize(vec3(uSun.x,.12,uSun.z)))*.5+.5,0.),2.)*.55;
      float rim=pow(1.-max(dot(N,V),0.),4.)*max(dot(-V,uSun),0.);
      vec3 c=a*(amb*ao+uSunCol*sun)+e+uSunCol*rim*.18*ao;
      gl_FragColor=vec4(bosFog(c,vWP),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
}

/** three malzemesine ortak sis, dünya konumu ve lamba havuzları ekler. */
function patch(m: THREE.MeshStandardMaterial, kit: boolean, extra: { color?: string; rough?: string } = {}) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\n${kit ? VDECL : "varying vec3 vWP;"}`)
      .replace("#include <project_vertex>", `#include <project_vertex>\n vWP=(modelMatrix*vec4(transformed,1.)).xyz;${kit ? "vCol=aCol; vUv2=uv; vMat=aMat; vGlow=aMat.y/255.;" : ""}`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\n${COMMON}\nuniform vec3 uLamps[${LAMP_COUNT}];\n${kit ? FDECL + SURF + "vec3 kEmi; float kGl,kHt;" : "varying vec3 vWP; uniform highp sampler2DArray uAtlas;"}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${kit ? "{ vec3 a; vec3 wn=normalize(cross(dFdx(vWP),dFdy(vWP))); surf(vWP,wn,normalize(cameraPosition-vWP),a,kEmi,kGl,kHt); diffuseColor.rgb=a*vCol.a; }" : ""}${extra.color ?? ""}`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\n${kit ? "{ float ly=floor(vMat.x+.5); roughnessFactor=ly==15.?.42:(ly==14.?.5:.82); roughnessFactor=mix(roughnessFactor,.12,kGl); }" : ""}${extra.rough ?? ""}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${kit ? "{ vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition), r1=cross(sy,normal), r2=cross(normal,sx); float dt=dot(sx,r1); vec3 gr=sign(dt)*(dFdx(kHt)*r1+dFdy(kHt)*r2)*.012; normal=normalize(abs(dt)*normal-gr); }" : ""}`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n${kit ? "totalEmissiveRadiance+=kEmi;" : ""}
        for(int i=0;i<${LAMP_COUNT};i++){ vec3 l=uLamps[i]-vWP; float d2=dot(l,l); vec3 vn=normalize((viewMatrix*vec4(l,0.)).xyz); totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.56,.24)*(3.4*max(dot(normal,vn),0.)/(1.2+d2*.55))*smoothstep(170.,60.,d2); }`)
      .replace("#include <opaque_fragment>", "#include <opaque_fragment>\n gl_FragColor.rgb=bosFog(gl_FragColor.rgb,vWP);").replace("#include <fog_fragment>", "");
  };
  m.customProgramCacheKey = () => `bos-${kit}-${extra.color ?? ""}${extra.rough ?? ""}`;
  m.envMapIntensity = 1; return m;
}
export const nearMaterial = () => patch(new THREE.MeshStandardMaterial({ roughness: 0.8 }), true);
export const groundMaterial = (p: THREE.MeshStandardMaterialParameters, extra?: { color?: string; rough?: string }) => patch(new THREE.MeshStandardMaterial(p), false, extra);

/** Gök kubbesi: HDR bulutları alacakaranlık tonuna çevirir, ufukta sisle birleşir, yumuşak güneş kursu ekler. */
export function buildSkyDome() {
  const m = new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false,
    vertexShader: "varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position.z=gl_Position.w*.99999; }",
    fragmentShader: /* glsl */`${COMMON} uniform sampler2D uSky; varying vec3 vD; ${GRADE}
    void main(){ vec3 d=normalize(vD); float az=atan(d.z,d.x)+${TURN.toFixed(5)}, el=asin(clamp(d.y,-1.,1.));
      vec3 s=textureLod(uSky, vec2(fract(az*.15915494+.5), .5+(max(el,0.)+.03)*.31830989),0.).rgb;
      vec3 c=gradeSky(s,d); vec3 hz=hazeCol(d);
      c=mix(c,hz,exp(-max(d.y,0.)*15.)*.92); if(d.y<0.) c=hz;
      float sd=dot(d,uSun); vec3 disk=vec3(3.4,1.35,.42)*smoothstep(.99958,.99992,sd); c+=disk+vec3(1.2,.42,.13)*pow(max(sd,0.),900.)*.8;
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(hash(gl_FragCoord.xy)-.5)/255.;
    }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), m); dome.name = "bosphorus-sky"; dome.frustumCulled = false; dome.renderOrder = 900; return dome;
}

/** Işık noktaları: uzakta en az bir piksel kalır ama sönükleşir, böylece titremez. */
export function buildLights(d: number[]) {
  const n = d.length / 8, p = new Float32Array(n * 3), c = new Float32Array(n * 3), s = new Float32Array(n * 2), g = new THREE.BufferGeometry();
  for (let i = 0; i < n; i++) { const k = i * 8; p.set([d[k], d[k + 1], d[k + 2]], i * 3); s.set([d[k + 3], d[k + 7]], i * 2); c.set([d[k + 4], d[k + 5], d[k + 6]], i * 3); }
  g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("aC", new THREE.BufferAttribute(c, 3)); g.setAttribute("aS", new THREE.BufferAttribute(s, 2));
  const m = new THREE.ShaderMaterial({
    uniforms: { ...U, uPx: { value: 720 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`${COMMON} attribute vec3 aC; attribute vec2 aS; uniform float uPx; varying vec3 vC;
    void main(){ vec3 p=position; if(aS.y!=0.) p.x=-228.+mod(p.x+228.+uTime*aS.y,1016.);
      vec4 mv=viewMatrix*vec4(p,1.); float dist=length(mv.xyz); mv.xyz*=1.-min(.6/dist,.3); gl_Position=projectionMatrix*mv;
      float px=uPx*aS.x*projectionMatrix[1][1]/dist; float q=clamp(px,2.6,70.); gl_PointSize=q; float k=min(1.,px/q); vC=aC*mix(k,sqrt(k),.5)*(1.-fogAmt(p)*.72); }`,
    fragmentShader: /* glsl */`varying vec3 vC; void main(){ vec2 q=gl_PointCoord*2.-1.; float r=dot(q,q); if(r>1.) discard; float a=pow(1.-r,2.)*exp(-r*4.5)*.30+exp(-r*42.)*1.5; gl_FragColor=vec4(vC*a,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 950; return o;
}
