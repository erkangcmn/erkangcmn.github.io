// Salonun dışındaki geniş dünya: gökyüzü ve güneş ışığı, Boğaz, ejderha ve uçuş. main.js yalnızca bu yüzeyi görür.
import * as THREE from "three";
import { DRAGON_HOME, PALETTE, SUN_DIR } from "./shared/world";
import { loadSky } from "./shared/assets";
import { createBosphorus } from "./bosphorus/index";
import { createDragon } from "./dragon/index";
import { createFlight, flightSound } from "./flight/index";

// Bu modüller renk yönetimi açıkken yazıldı, main.js ise kapalı çalışır: kurulumları kendi düzeninde yapılır.
function managed(fn) { const was = THREE.ColorManagement.enabled; THREE.ColorManagement.enabled = true; try { return fn(); } finally { THREE.ColorManagement.enabled = was; } }
const linear = (hex) => managed(() => new THREE.Color(hex));
/** Salonun lambaları açık havaya ulaşmaz: dışarıdaki malzemelerden o ışık döngüleri çıkarılır (derleme de çizim de hızlanır). */
const OPEN_AIR = THREE.ShaderChunk.lights_fragment_begin.replace(/#if \( NUM_(POINT|SPOT)_LIGHTS > 0 \)/g, "#if 0");
function dropHallLights(root) {
  const seen = new Set();
  root.traverse((o) => { for (const m of [].concat(o.material || [])) if (m.isMeshStandardMaterial && !seen.has(m)) {
    seen.add(m); const own = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = (s, r) => { own.call(m, s, r); s.fragmentShader = s.fragmentShader.replace("#include <lights_fragment_begin>", OPEN_AIR); };
    m.customProgramCacheKey = () => key + "|open";
  } });
}

/** HDR göğün güneşi +38° yönünde; SUN_DIR'e (-20°) çevrilir. */
const SKY_TURN = new THREE.Euler(0, THREE.MathUtils.degToRad(58), 0);

export const skyReady = loadSky().catch((e) => { console.warn("Gökyüzü yüklenemedi", e); return null; });

export function setupAtmosphere(scene, renderer, sky) {
  scene.background = linear(PALETTE.skyTop);
  scene.fog = new THREE.FogExp2(0, 0.0011); scene.fog.color.copy(linear(PALETTE.fog));
  let env = null;
  if (sky) {
    const pm = new THREE.PMREMGenerator(renderer), s = new THREE.Scene(); s.background = sky; s.backgroundRotation.copy(SKY_TURN);
    env = pm.fromScene(s, 0, 0.1, 10).texture; pm.dispose();
    scene.environment = env; scene.environmentIntensity = 0.3;
  }
  // Güneş yalnızca sahili, ejderhayı ve hayvanları aydınlatır; sokak ve salon ışığını kendi içinde taşır.
  const sun = managed(() => new THREE.DirectionalLight(PALETTE.sun, 3.2)); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 120 }); sun.shadow.normalBias = 0.06; sun.shadow.autoUpdate = false;
  const hemi = managed(() => new THREE.HemisphereLight(PALETTE.ambientSky, PALETTE.ambientGround, 0.9));
  scene.add(sun, sun.target, hemi);
  return { env, sun, hemi };
}

export function createOutdoors({ scene, camera, renderer, quality, sky, sun, compile, Sound, toast, isTouch, reduceMotion }) {
  const q = { level: quality.level, detail: quality.set.detail ?? 1 }, before = new Set(scene.children);
  const bos = managed(() => createBosphorus({ quality: q, sky })), dragon = managed(() => createDragon({ quality: q }));
  scene.add(bos.root, dragon.root);
  dragon.root.position.set(DRAGON_HOME.x, DRAGON_HOME.y, DRAGON_HOME.z); dragon.root.rotation.y = DRAGON_HOME.yaw; dragon.root.updateMatrixWorld(true);
  // yatan gövde boyunca engeller (uçarken kimse yürümediği için kalmaları sorun olmaz)
  const fx = Math.sin(DRAGON_HOME.yaw), fz = Math.cos(DRAGON_HOME.yaw);
  const body = [[2.2, 1.3], [0.6, 1.7], [-1.2, 1.7], [-3, 1.3], [-4.6, 0.9]].map(([d, r]) => ({ kind: "circle", x: DRAGON_HOME.x + fx * d, z: DRAGON_HOME.z + fz * d, r }));
  const flight = managed(() => createFlight({ scene, camera, dom: document.body, dragon, colliders: bos.flightColliders, ground: bos.ground, isTouch, reduceMotion, sound: flightSound(Sound), toast }));
  // bütün parçalar derlenene kadar sahnenin dışında bekler: salon onları beklemeden açılır
  const parts = scene.children.filter((o) => !before.has(o)); scene.remove(...parts); let ready = false;
  let tame = false, still = 0;
  const act = {
    type: "dragon", range: 11, near: 11, color: "#ffb26b",
    label: () => (tame ? "Ejderha · bin ve uç" : "Ejderha · sev"),
  };
  dragon.hit.traverse((o) => { o.userData.act = act; });
  const ctx = { dt: 0, t: 0, camera, player: new THREE.Vector3(), reduceMotion }, dist = () => Math.hypot(ctx.player.x - DRAGON_HOME.x, ctx.player.z - DRAGON_HOME.z);
  return {
    bos, dragon, flight, act, colliders: [...bos.colliders, ...body],
    get ready() { return ready; },
    async load() {
      const hold = new THREE.Group(); hold.add(...parts); dropHallLights(hold); await compile(hold);
      scene.add(...parts); scene.background = null; ready = true;
    },
    get flying() { return flight.active; },
    setQuality(level) { q.level = level; bos.setQuality({ level, detail: q.detail }); dragon.setQuality({ level }); },
    /** Görüş mesafesi: kalite kademesi düşünce uzaktaki şehir ve ağaçlar seyrelir. */
    setDetail(detail) { if (detail === q.detail) return; q.detail = detail; bos.setQuality({ level: q.level, detail }); },
    /** İlk etkileşim alıştırır, sonraki biniş başlatır. Dönüş: biniş başladı mı? */
    touch() {
      if (!ready) return false;
      if (!tame) { tame = true; dragon.pet(); Sound.tone(70, 0, 0.9, "sawtooth", 0.05, 45); toast("Ejderha sana alıştı. Binmek için bir daha dokun"); return false; }
      flight.mount(); return true;
    },
    update(dt, t, eye, { outside, visible }) {
      if (!ready) return;
      ctx.dt = dt; ctx.t = t; const flying = flight.active;
      if (flying) { flight.update(ctx); ctx.player.copy(flight.position); } else ctx.player.copy(eye);
      const d = dist(), near = flying || (outside && d < 70);
      if (!flying) { // yaklaşınca uyanır, uzaklaşınca bir süre sonra yine uyur
        if (outside && d < 15) { still = 0; if (dragon.state === "sleep" || dragon.state === "idle") dragon.setState("curious"); }
        else if (dragon.state !== "sleep") { still += dt; if (still > 1 && dragon.state === "curious") dragon.setState("idle"); if (still > 25 && dragon.state === "idle") dragon.setState("sleep"); }
      }
      bos.root.visible = flying || visible; dragon.root.visible = flying || (outside && visible);
      sun.intensity = outside || flying ? 3.2 : 0;
      if (near) dragon.update(ctx);
      if (bos.root.visible) bos.update(ctx);
      if (flying || (outside && eye.x > 22)) { // gölge kutusu ejderhayı ya da yürüyeni izler
        const p = flying ? flight.position : ctx.player; sun.target.position.set(Math.round(p.x), flying ? p.y : 0, Math.round(p.z)); sun.position.copy(sun.target.position).addScaledVector(SUN_DIR, 60);
        sun.shadow.needsUpdate = true; renderer.shadowMap.needsUpdate = true;
      }
    },
  };
}
