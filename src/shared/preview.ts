// Tek modülü ana sitenin ışığı ve kamerasıyla açan önizleme sahnesi. window.__pv üzerinden denetlenir.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { PALETTE, SUN_DIR, type FrameCtx } from "./world";
import { loadSky } from "./assets";

export async function startPreview(eye: [number, number, number], look: [number, number, number]) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setSize(innerWidth, innerHeight); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.style.margin = "0"; document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 2600);
  scene.fog = new THREE.FogExp2(PALETTE.fog, 0.0011);
  const sky = await loadSky(), pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromEquirectangular(sky).texture; scene.background = sky;
  const sun = new THREE.DirectionalLight(PALETTE.sun, 3.2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -25, right: 25, top: 25, bottom: -25, near: 1, far: 140 }); sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target, new THREE.HemisphereLight(PALETTE.ambientSky, PALETTE.ambientGround, 0.9));
  camera.position.set(...eye); const controls = new OrbitControls(camera, renderer.domElement); controls.target.set(...look); controls.update();
  const updates: ((c: FrameCtx) => void)[] = [], clock = new THREE.Clock();
  const ctx: FrameCtx = { dt: 0, t: 0, camera, player: camera.position, reduceMotion: false };
  const pv = { renderer, scene, camera, controls, sun, updates, ctx, ready: false,
    view(e: number[], l: number[]) { camera.position.fromArray(e); controls.target.fromArray(l); controls.update(); },
    info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, programs: renderer.info.programs?.length }) };
  (window as unknown as { __pv: typeof pv }).__pv = pv;
  addEventListener("resize", () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
  let n = 0;
  renderer.setAnimationLoop(() => {
    ctx.dt = Math.min(clock.getDelta(), 0.05); ctx.t += ctx.dt;
    sun.target.position.copy(controls.target); sun.position.copy(controls.target).addScaledVector(SUN_DIR, 70);
    for (const u of updates) u(ctx); renderer.render(scene, camera); if (++n > 20) pv.ready = true;
  });
  return pv;
}
