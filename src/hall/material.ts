// Salonun malzemeleri: köşeye pişmiş ışık + odanın gerçek yansıması (kutu izdüşümlü ortam haritası) + ince pus.
import * as THREE from "three";
import { surface, type Surface } from "../shared/assets";

/** Tabelalar, lambalar ve neonlar tek çizimde; parlaklıkları bu diziden gelir (numaralar: SIG). */
export const signals = Array.from({ length: 48 }, () => new THREE.Color(1, 1, 1));
export const SIG = { marquee: 0, lamp: 16, sign: 32, secret: 33, arch: 34, open: 38, on: 40 };
export const REFLECT = { center: new THREE.Vector3(0, 1.35, 5.2), min: new THREE.Vector3(-6.88, 0, 0.26), max: new THREE.Vector3(6.17, 4, 11.18) };
const uniforms = { uSig: { value: signals }, uC: { value: REFLECT.center }, uB0: { value: REFLECT.min }, uB1: { value: REFLECT.max }, uHaze: { value: new THREE.Color(0.030, 0.026, 0.052) } };

const chunk = THREE.ShaderChunk as Record<string, string>;
const swap = (s: string, a: string, b: string) => { if (!s.includes(a)) throw new Error("gölgelendirici parçası bulunamadı: " + a); return s.replace(a, b); };
const VERT_PARS = "attribute vec4 aBake; attribute vec3 aSurf; varying vec4 vBake; varying vec3 vSurf; varying vec3 vHall;\n";
const VERT_BODY = "#include <begin_vertex>\nvBake=aBake; vSurf=aSurf; { vec4 hp=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nhp=instanceMatrix*hp;\n#endif\nvHall=(modelMatrix*hp).xyz; }\n";

/** MeshStandardMaterial'i salonun pişmiş ışığına bağlar. Sahnedeki ortam ve güneş ışığı içeriyi etkilemez. */
export function hallMaterial<T extends THREE.MeshStandardMaterial>(m: T, extra?: (fs: string) => string, key = ""): T {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = VERT_PARS + swap(s.vertexShader, "#include <begin_vertex>", VERT_BODY);
    let f = "uniform vec3 uC,uB0,uB1,uHaze; varying vec4 vBake; varying vec3 vSurf; varying vec3 vHall;\n" + s.fragmentShader;
    f = swap(f, "#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor*vSurf.x,.03,1.);");
    f = swap(f, "#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor*=vSurf.y;");
    f = swap(f, "#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vSurf.z;");
    f = swap(f, "#include <envmap_physical_pars_fragment>", swap(chunk.envmap_physical_pars_fragment, "reflectVec = inverseTransformDirection( reflectVec, viewMatrix );",
      "reflectVec = inverseTransformDirection( reflectVec, viewMatrix ); { vec3 hp=clamp(vHall,uB0+.01,uB1-.01), rv=reflectVec+vec3(1e-5), t3=max((uB1-hp)/rv,(uB0-hp)/rv); reflectVec=normalize(hp+rv*min(min(t3.x,t3.y),t3.z)-uC); }"));
    f = swap(f, "#include <lights_fragment_begin>", swap(chunk.lights_fragment_begin, "#if ( NUM_DIR_LIGHTS > 0 )", "#if ( 0 > 1 )"));
    f = swap(f, "#include <lights_fragment_maps>", "irradiance=vBake.rgb;\n#include <lights_fragment_maps>\niblIrradiance*=vBake.a; radiance*=mix(.3,1.,vBake.a)*(1.+1.1*vSurf.y);");
    f = swap(f, "#include <tonemapping_fragment>", "{ float hd=min(length(vViewPosition),15.); gl_FragColor.rgb=mix(gl_FragColor.rgb,uHaze,1.-exp(-hd*.022)); }\n#include <tonemapping_fragment>");
    f = f.replace("#include <fog_fragment>", "");
    s.fragmentShader = extra ? extra(f) : f;
  };
  m.customProgramCacheKey = () => "hall" + key; return m;
}
/** Kendi ışığıyla parlayan yüzeyler; aSurf.x sinyal numarası, aSurf.y=1 ise neon tüp gibi ortası beyazlaşır. */
function signalMaterial(o: THREE.MeshBasicMaterialParameters, tubeShade: boolean) {
  const m = new THREE.MeshBasicMaterial({ toneMapped: false, fog: false, vertexColors: true, ...o });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = "attribute vec3 aSurf; uniform vec3 uSig[48]; varying vec3 vSig; varying float vTube; varying vec3 vNv,vVv;\n" + swap(s.vertexShader, "#include <begin_vertex>", "#include <begin_vertex>\nvSig=uSig[int(aSurf.x+.5)]; vTube=aSurf.y; if(vSig.r+vSig.g+vSig.b<.002) transformed*=0.; vNv=normalMatrix*normal; vVv=-(modelViewMatrix*vec4(position,1.)).xyz;");
    s.fragmentShader = "varying vec3 vSig; varying float vTube; varying vec3 vNv,vVv;\n" + swap(s.fragmentShader, "#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb*=vSig;" +
      (tubeShade ? "if(vTube>.5){ float nv=max(dot(normalize(vNv),normalize(vVv)),0.), l=max(vSig.r,max(vSig.g,vSig.b)); diffuseColor.rgb=mix(diffuseColor.rgb*(.55+.75*nv),vec3(1.)*l,smoothstep(vTube>1.5?.12:.35,vTube>1.5?.8:.95,nv)*(vTube>1.5?.9:.42)); if(vTube>1.5) diffuseColor.rgb*=1.45; }" : ""));
  };
  m.customProgramCacheKey = () => "hall-signal" + tubeShade; return m;
}

export interface HallTextures { art: THREE.Texture; pan: THREE.Texture; marq: THREE.Texture; halo: THREE.Texture; contact: THREE.Texture; floor: THREE.Texture; floorRough: THREE.Texture; carpet: THREE.Texture }
export function makeMaterials(env: THREE.Texture, T: HallTextures) {
  const std = (o: THREE.MeshStandardMaterialParameters, extra?: (fs: string) => string, key?: string) => hallMaterial(new THREE.MeshStandardMaterial({ envMap: env, envMapIntensity: 1, roughness: 1, metalness: 1, vertexColors: true, ...o }), extra, key);
  const maps = (n: Surface, ns = 1) => { const s = surface(n); return { map: s.map, normalMap: s.normalMap, roughnessMap: s.roughnessMap, normalScale: new THREE.Vector2(ns, ns) }; };
  const cs = surface("carpet");
  return {
    plain: std({}), art: std({ map: T.art }), pan: std({ map: T.pan }),
    plaster: std(maps("plaster", 0.35), (f) => swap(f, "#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb=mix(vec3(.17,.165,.155),diffuseColor.rgb,.34);"), "-paint"), /* boyalı sıva: leke azaltılır */ planks: std(maps("planks", 0.7)), leather: std(maps("leather", 0.8)), concrete: std(maps("concrete", 0.6)),
    carpet: std({ map: T.carpet, normalMap: cs.normalMap }),
    floor: std({ map: T.floor, roughnessMap: T.floorRough }, (f) => swap(f, "#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.directSpecular*=0.;"), "-floor"), // parlama odanın yansımasından gelir
    glass: std({ envMapIntensity: 0.5, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }, (f) => swap(f, "#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.directSpecular*=0.; reflectedLight.indirectDiffuse*=0.; if(vSurf.z>0.) reflectedLight.indirectSpecular*=vSurf.z;"), "-glass"), // spot parlaması ekranı kapatmasın
    marq: signalMaterial({ map: T.marq }, false), lit: signalMaterial({}, true),
    halo: signalMaterial({ map: T.halo, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }, false),
    contact: contactMaterial(T.contact),
  } satisfies Record<string, THREE.Material>;
}
function contactMaterial(t: THREE.Texture) {
  const m = new THREE.MeshBasicMaterial({ map: t, color: 0x000000, transparent: true, depthWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = "attribute vec3 aSurf; varying float vA;\n" + swap(s.vertexShader, "#include <begin_vertex>", "#include <begin_vertex>\nvA=aSurf.x;");
    s.fragmentShader = "varying float vA;\n" + swap(s.fragmentShader, "#include <map_fragment>", "diffuseColor.a=texture2D(map,vMapUv).r*vA;");
  };
  m.customProgramCacheKey = () => "hall-contact"; return m;
}
