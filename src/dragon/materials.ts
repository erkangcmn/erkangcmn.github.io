// Ejderha malzemeleri: pullu ıslak deri, ışığı geçiren zar, boynuz, göz, eyer.
import * as THREE from "three";
import { SUN_DIR } from "../shared/world";
import { blobTexture, saddleTexture, scaleTexture, veinTexture } from "./textures";

export const uniforms = () => ({
  uScale: { value: null as THREE.Texture | null }, uVein: { value: null as THREE.Texture | null }, uMicro: { value: 1 },
  /** Kapalı kanat kıvrımı, uçuşta şişme, çırpınma fazı. */
  uFold: { value: 1 }, uChest: { value: new THREE.Matrix3() }, uBillow: { value: 0 }, uTime: { value: 0 }, uFlutter: { value: 0 }, uOpen: { value: 1 },
  uSun: { value: SUN_DIR.clone() }, uFirePos: { value: new THREE.Vector3() }, uFire: { value: 0 }, uPupil: { value: 0.16 },
});
export type Uniforms = ReturnType<typeof uniforms>;

const FIRE_PARS = "uniform vec3 uFirePos; uniform float uFire;";
const FIRE = "if(uFire>.001){ vec3 fd=(viewMatrix*vec4(uFirePos,1.)).xyz+vViewPosition; float fq=dot(fd,fd); totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.42,.12)*uFire*(max(dot(normal,fd*inversesqrt(fq)),0.)*.85+.15)*14./(1.+fq*1.2); }";

function patch(m: THREE.MeshStandardMaterial, key: string, u: Uniforms, v: [string, string][], f: [string, string][]) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    for (const [a, b] of v) s.vertexShader = s.vertexShader.replace(a, b);
    for (const [a, b] of f) s.fragmentShader = s.fragmentShader.replace(a, b);
  };
  m.customProgramCacheKey = () => "dragon-" + key; return m;
}
const inc = (n: string, s: string): [string, string] => [`#include <${n}>`, `#include <${n}>\n${s}`];

export function createMaterials(u: Uniforms, level: number) {
  u.uScale.value = scaleTexture(level === 0 ? 256 : 512); u.uVein.value = veinTexture(level === 0 ? 256 : 512);
  const skin = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, envMapIntensity: 1 }), "skin", u,
    [inc("common", "attribute vec4 aUv; attribute vec4 aMask; varying vec4 vUvS; varying vec4 vMk; varying vec3 vBind;"), inc("begin_vertex", "vBind=position; vUvS=aUv; vMk=aMask;")],
    [inc("common", `varying vec4 vUvS; varying vec4 vMk; varying vec3 vBind; float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); } float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); } uniform sampler2D uScale; uniform float uMicro; ${FIRE_PARS}
vec3 pertT(vec3 N, vec3 px, vec3 py, vec2 dx, vec2 dy, vec2 m){ vec3 a=cross(py,N), b=cross(N,px); vec3 T=a*dx.x+b*dy.x, B=a*dx.y+b*dy.y; float d=max(dot(T,T),dot(B,B)); return d<=0.?vec3(0.):(T*m.x+B*m.y)*inversesqrt(d); }`),
    inc("normal_fragment_maps", `
      vec3 px=dFdx(-vViewPosition), py=dFdy(-vViewPosition); vec2 tx=dFdx(vUvS.xy)/8., ty=dFdy(vUvS.xy)/8., lx=dFdx(vUvS.zw)/8., ly=dFdy(vUvS.zw)/8.;
      float wl=vMk.x, bel=vMk.y, det=vMk.z; vec3 off=vec3(0.); vec2 hi=vec2(0.);
      if(wl<.99){ vec4 s=textureGrad(uScale,vUvS.xy/8.,tx,ty); vec2 n=(s.rg*2.-1.)*(1.-bel);
        float sc=vUvS.y*.62, f=fract(sc), fw=max(fwidth(sc),.02), cr=smoothstep(0.,.05+fw,f)*smoothstep(1.,1.-fw,f); n.y+=bel*mix(-1.1,.30-.2*f,cr); float hs=mix(s.b,mix(.12,.92-.35*f,cr),bel);
        if(uMicro>.5) n+=(textureGrad(uScale,vUvS.xy*.43,tx*3.44,ty*3.44).rg*2.-1.)*.38;
        off+=pertT(normal,px,py,tx,ty,n)*(1.-wl); hi+=vec2(hs,mix(s.a,.5,bel))*(1.-wl); }
      if(wl>.01){ vec4 s=textureGrad(uScale,vUvS.zw/8.,lx,ly); vec2 n=s.rg*2.-1.; if(uMicro>.5) n+=(textureGrad(uScale,vUvS.zw*.43,lx*3.44,ly*3.44).rg*2.-1.)*.38; off+=pertT(normal,px,py,lx,ly,n)*wl; hi+=vec2(s.b,s.a)*wl; }
      normal=normalize(normal+off*1.15*det); float hh=mix(.55,hi.x,det);
      diffuseColor.rgb*=mix(.3,1.35,smoothstep(.04,.8,hh))*mix(1.,.62+.76*hi.y,det);
      diffuseColor.rgb+=vec3(.05,.03,.016)*smoothstep(.62,.95,hh)*det*(1.-bel);
      float mot=n3(vBind*3.1+7.)*.65+n3(vBind*9.7)*.35; diffuseColor.rgb*=mix(.45,1.35,smoothstep(.28,.72,mot));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.032,.03,.028),(1.-smoothstep(.1,.42,hh))*det*.35);
      roughnessFactor=clamp((mot-.5)*.25+mix(.8,.42,smoothstep(.05,.7,hh))+(hi.y-.5)*.14+bel*.06,.2,1.);`),
    inc("emissivemap_fragment", FIRE),
    inc("aomap_fragment", "float dao=vMk.w; reflectedLight.indirectDiffuse*=dao; reflectedLight.indirectSpecular*=dao*mix(.35,1.,smoothstep(.05,.5,hh)); reflectedLight.directDiffuse*=mix(.6,1.,dao);")]);
  const MEM = "attribute vec4 aMem; attribute vec2 aMat; varying vec2 vMat; varying vec2 vMuv; attribute vec3 aFoldD; attribute vec3 aFoldN; uniform mat3 uChest; uniform float uFold,uBillow,uTime,uFlutter;\nfloat memAmp(){ return uBillow + uFlutter*sin(uTime*9.+uv.y*7.+uv.x*4.+position.z*1.3); }";
  const membrane = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, envMapIntensity: 0.55, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }), "membrane", u,
    [inc("common", MEM), inc("beginnormal_vertex", "objectNormal=normalize(objectNormal-aMem.xyz*memAmp());"), inc("skinnormal_vertex", "objectNormal=normalize(mix(objectNormal,uChest*aFoldN,uFold*aMat.y));"), inc("begin_vertex", "transformed+=normal*aMem.w*memAmp(); vMat=aMat; vMuv=uv;"), inc("skinning_vertex", "transformed+=uChest*aFoldD*uFold*uFold;")],
    [inc("common", `varying vec2 vMat; varying vec2 vMuv; uniform sampler2D uVein; uniform vec3 uSun; uniform float uOpen; ${FIRE_PARS}`),
    inc("normal_fragment_maps", `vec4 vn=texture2D(uVein,vMuv); vec2 e=vec2(1./512.,0.); float g0=vn.g*1.+vn.r*.5; vec4 vx=texture2D(uVein,vMuv+e.xy), vy=texture2D(uVein,vMuv+e.yx);
      vec2 gr=vec2(vx.g+vx.r*.5-g0, vy.g+vy.r*.5-g0); vec3 mpx=dFdx(-vViewPosition), mpy=dFdy(-vViewPosition); vec2 ux=dFdx(vMuv), uy=dFdy(vMuv); vec3 a=cross(mpy,normal), b=cross(normal,mpx); vec3 T=a*ux.x+b*uy.x, B=a*ux.y+b*uy.y; float md=max(dot(T,T),dot(B,B)); if(md>0.) normal=normalize(normal-(T*gr.x+B*gr.y)*inversesqrt(md)*1.3);
      diffuseColor.rgb*=.55+vn.b*.9; diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.45,vn.r*.7); roughnessFactor=.66+.16*vn.b;`),
    inc("emissivemap_fragment", `{ vec3 L=normalize((viewMatrix*vec4(uSun,0.)).xyz), V=normalize(vViewPosition); float bk=max((.22-dot(normal,L))/1.22,0.), fw=pow(max(dot(-V,L),0.),5.);
      vec3 tr=mix(vec3(1.,.27,.075),vec3(.52,.06,.022),clamp(vn.r*.95,0.,1.))*(.35+vn.b*1.05); totalEmissiveRadiance+=tr*vec3(1.,.72,.5)*vMat.x*uOpen*(bk*.85+fw*bk*1.6); }\n${FIRE}`)]);
  const memDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); // gölge de aynı kıvrımı kullansın
  memDepth.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 aFoldD; uniform mat3 uChest; uniform float uFold;").replace("#include <skinning_vertex>", "#include <skinning_vertex>\ntransformed+=uChest*aFoldD*uFold*uFold;"); };
  memDepth.customProgramCacheKey = () => "dragon-membrane-depth";
  const hard = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), "hard", u,
    [inc("common", "attribute vec2 aGloss; varying float vGl;"), inc("begin_vertex", "vGl=aGloss.x;")], [inc("common", `varying float vGl; ${FIRE_PARS}`), inc("roughnessmap_fragment", "roughnessFactor=vGl;"), inc("emissivemap_fragment", FIRE)]);
  const eye = patch(new THREE.MeshStandardMaterial({ roughness: 0.04, envMapIntensity: 1.4 }), "eye", u,
    [inc("common", "attribute vec2 aEye; varying vec2 vE;"), inc("begin_vertex", "vE=aEye;")],
    [inc("common", "varying vec2 vE; uniform float uPupil; vec3 irisC; float hE(float n){ return fract(sin(n)*43758.5453); }"),
    inc("color_fragment", `{ float r=length(vE), a=atan(vE.y,vE.x); float fi=a*14., fb=mix(hE(floor(fi)),hE(floor(fi)+1.),smoothstep(0.,1.,fract(fi)));
      irisC=mix(vec3(1.,.5,.05),vec3(.62,.09,.006),smoothstep(.12,.72,r+.16*(fb-.5)))*(.62+.55*fb); irisC*=smoothstep(.86,.7,r); float yy=vE.y/.7, w=uPupil*sqrt(max(1.-yy*yy,0.)); irisC*=smoothstep(w,w+.05,abs(vE.x)); diffuseColor.rgb=irisC*.8+vec3(.012); }`),
    inc("emissivemap_fragment", "totalEmissiveRadiance+=irisC*.17; { vec3 hv=normalize(vec3(-.35,.62,.7)); totalEmissiveRadiance+=vec3(1.,.9,.8)*smoothstep(.965,.985,dot(normal,hv))*.9; }")]);
  const saddle = patch(new THREE.MeshStandardMaterial({ map: saddleTexture(), bumpMap: null, roughness: 0.78, side: THREE.DoubleSide }), "saddle", u, [], [inc("common", FIRE_PARS), inc("emissivemap_fragment", FIRE)]);
  const shadow = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: null, map: blobTexture(), transparent: true, opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  return { skin, membrane, memDepth, hard, eye, saddle, shadow };
}
