// İstanbul Boğazı: Üsküdar meydanı ve iskele, su, köprü, karşı kıyı ve şehir dokusu.
import * as THREE from "three";
import { BRIDGE, FAR_SHORE_X, MAIDEN_TOWER, PIER, QUAY, STREET_RECT, WATER_Y, type Bosphorus, type Collider, type FrameCtx, type QualitySet } from "../shared/world";
import { buildBridge, buildTraffic } from "./bridge";
import { buildCity, buildYalis, cityColliders, type Sector } from "./city";
import { Geo, Lights, rng, hyp } from "./kit";
import { buildPromenade, buildTerrain, coastY, landHeight, PADS, shore, terrainMaterial, coastAt } from "./land";
import { buildFarLandmarks, buildMaidensTower, buildNearMosques, buildShoreMosque } from "./landmarks";
import { buildLife } from "./life";
import { buildQuay } from "./quay";
import { buildLights, buildSkyDome, farMaterial, initShared, nearMaterial, U } from "./shading";
import { buildTrees, type TreeSpec } from "./trees";
import { buildWater } from "./water";

/** Anıtların tepedeki düzlükleri: x, z, yarıçap, taban yüksekliği. */
const PAD_LIST: [number, number, number, number][] = [
  [742, -345, 52, 27], [716, -236, 42, 24], [884, -262, 54, 44], [764, -186, 24, 3], [FAR_SHORE_X + 20, 296, 24, 1], [706, 82, 15, 34], [664, -188, 38, 11], [646, 196, 52, 0.5], [-118, 128, 28, 13], [-545, 170, 70, 96], [-150, -210, 22, 24],
];

export function createBosphorus(opts: { quality: QualitySet; sky: THREE.Texture }): Bosphorus {
  const t0 = performance.now(), marks: [string, number][] = [], mark = (n: string) => marks.push([n, Math.round(performance.now() - t0)]), root = new THREE.Group(), colliders: Collider[] = [], flightColliders: Collider[] = [], lights = new Lights(); root.name = "bosphorus";
  initShared(opts.sky); mark("tex");
  PADS.length = 0; for (const [x, z, r, y] of PAD_LIST) PADS.push({ x, z, r, y }); const pad = (x: number, z: number) => landHeight(x, z);
  root.add(buildSkyDome()); const water = buildWater(); root.add(water.mesh); mark("water"); buildTerrain(terrainMaterial(), root); mark("terrain");

  const far = farMaterial(), add = (g: Geo, name: string, m: THREE.Material = far, fine = 0) => { const o = new THREE.Mesh(g.build(fine), m); o.name = name; root.add(o); return o; };
  const sectors: Sector[] = ([[-190, 330, 74, 2700], [-190, 330, -2500, 74], [-2800, -190, 74, 2700], [-2800, -190, -2500, 74], [330, 2800, 180, 2700], [330, 2800, -90, 180], [330, 2800, -2500, -90]] as const).map(([x0, x1, z0, z1]) => ({ x0, x1, z0, z1, geo: new Geo() }));
  const parkPts: number[] = [], waterTrees: number[] = [], roofs = new Map<string, number>(); buildCity(sectors, parkPts, roofs); cityColliders(roofs, flightColliders);
  const city = sectors.map((s, i) => add(s.geo, `city-${i}`));
  mark("city");
  const farLm = new Geo(), farSouth = new Geo(), nearLm = new Geo(), hills = new Geo(), shoreMosque = new Geo(), props = new Geo(), pier = new Geo(), bridge = new Geo(), tower = new Geo(), quay = new Geo();
  buildPromenade(nearLm, lights, 0); buildPromenade(farLm, lights, 1); buildPromenade(farSouth, lights, 2); buildFarLandmarks(farLm, farSouth, lights, flightColliders, pad); buildNearMosques(hills, lights, flightColliders, pad); buildYalis(nearLm, farLm, lights, flightColliders, waterTrees); buildBridge(bridge, lights, colliders, flightColliders); buildMaidensTower(tower, lights, flightColliders);

  mark("landmarks");
  const specs: TreeSpec[] = [], R = rng(17), paving: THREE.Material[] = []; buildQuay(quay, props, pier, lights, colliders, specs, root, paving); buildShoreMosque(shoreMosque, lights, flightColliders, colliders);
  const plant = (x: number, z: number, s: number, hue?: number) => { if (shore(x, z) < 5) return; const cy = hue === undefined && (R() < 0.24 || (x > 640 && x < 760 && z < -150 && R() < 0.4)); specs.push({ x, y: landHeight(x, z) - 0.2, z, s: cy ? s * 1.25 : s, kind: cy ? "cypress" : "broad", hue }); };
  for (let i = 0; i < parkPts.length; i += 2) if (Math.abs(parkPts[i + 1]) < 720 && parkPts[i] > -480) plant(parkPts[i], parkPts[i + 1], 3.6 + R() * 2.4, R() < 0.1 ? 0xc46a90 : undefined);
  for (let i = 0; i < waterTrees.length; i += 2) plant(waterTrees[i], waterTrees[i + 1], 3.4 + R() * 1.6, R() < 0.3 ? 0xc46a90 : undefined);
  for (const p of PADS) { if (p.y < 2) continue; for (let i = 0; i < 9; i++) { const a = i * 0.698 + p.x; plant(p.x + Math.cos(a) * p.r * 1.02, p.z + Math.sin(a) * p.r * 1.02, 4 + R() * 2); } }
  for (const pick of [0, 1, 2]) for (let z = pick === 2 ? -360 : pick ? 40 : -480; z < (pick === 2 ? -170 : 620); z += 17) { const c = coastAt(pick, z), x = c.x + c.nx * 20, zz = c.z + c.nz * 20; if (pick === 0 && zz > STREET_RECT.z0 - 6 && zz < STREET_RECT.z1 + 6) continue; if (pick === 1 && zz > 124 && zz < 330) continue; if (R() < 0.8) plant(x, zz, 3 + R() * 1.4, R() < 0.18 ? 0xc46a90 : undefined); }
  const trees = buildTrees(specs, root), treeCount = trees.map((t) => t.count);

  const coarse = [add(farLm, "landmarks-north", far, 2.4), add(farSouth, "landmarks-south", far, 2.4), add(hills, "mosques-near", far, 2.4), add(nearLm, "shore-near", far, 1.8), add(tower, "maiden-tower", far, 1.5)]; add(bridge, "bridge"); const std = nearMaterial(), near = [add(quay, "quay", std, 1), add(pier, "pier", std, 1), add(props, "quay-props", std), add(shoreMosque, "shore-mosque", std)]; for (const m of near) m.receiveShadow = true;
  const traffic = buildTraffic(lights); root.add(traffic); root.add(buildLights(lights.d)); const life = buildLife(root, water.wakes, water.wakeW, flightColliders);

  function setQuality(q: QualitySet) {
    const low = q.level === 0; level = q.level; det = q.detail ?? det; life.setLevel(q.level);
    if (!!water.mat.defines.FULL === low) { if (low) delete water.mat.defines.FULL; else water.mat.defines.FULL = 1; water.mat.needsUpdate = true; }
  }
  // Karıştırılmış sıradan çizilen kısım uzaklıkla azalır: sisin içindeki binalar tek tek eksilir, göze çarpmaz
  const cityBox = sectors.map((_, i) => { const b = new THREE.Box3(); city[i].geometry.computeBoundingBox(); return b.copy(city[i].geometry.boundingBox!); }), treeBox = trees.map((t) => t.boundingBox!);
  let level = opts.quality.level, det = opts.quality.detail ?? 1;
  // Büyük parçaların sınır küresi izleyiciyi içine alır; sıkı kutuyla elemek arkadaki kıyıyı hiç çizdirmez
  const cull = root.children.filter((o): o is THREE.Mesh => (o as THREE.Mesh).isMesh && /^(city|terrain|landmarks|shore-near|mosques|trees-[bc]|bridge)/.test(o.name)).map((o) => { const im = o as THREE.InstancedMesh; o.frustumCulled = false; if (im.isInstancedMesh) return { o, b: im.boundingBox! }; o.geometry.computeBoundingBox(); return { o, b: o.geometry.boundingBox! }; });
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4();
  const coarseBox = coarse.map((m) => (m.geometry.computeBoundingBox(), m.geometry.boundingBox!));
  function detail(p: THREE.Vector3, camera: THREE.PerspectiveCamera) {
    camera.updateMatrixWorld(); frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); for (let i = 0; i < cull.length; i++) cull[i].o.visible = frustum.intersectsBox(cull[i].b);
    for (let i = 0; i < coarse.length; i++) { const g = coarse[i].geometry; g.drawRange.count = coarseBox[i].distanceToPoint(p) > 300 * det ? g.userData.coarse : Infinity; }
    // det küçülünce yalnız uzak taraf seyrelir: yakındaki binalar ve ağaçlar olduğu gibi kalır
    for (let i = 0; i < city.length; i++) { const f = THREE.MathUtils.clamp(1.2 - cityBox[i].distanceToPoint(p) / (760 * det), 0.38 * det, 1) * (level === 0 ? 0.5 : 1), g = city[i].geometry; g.drawRange.count = Math.floor((g.index!.count * f) / 3) * 3; }
    for (let i = 0; i < trees.length; i++) if (trees[i].name !== "trees-near") trees[i].count = Math.floor(treeCount[i] * THREE.MathUtils.clamp(1.15 - treeBox[i].distanceToPoint(p) / (580 * det), 0.3 * det, 1) * (level === 0 ? 0.5 : 1));
  }
  setQuality(opts.quality); mark("rest"); root.userData.buildMs = performance.now() - t0; root.userData.marks = marks;

  const hit = { y: 0, water: false };
  /** Dönen nesne her çağrıda yeniden kullanılır; saklanacaksa kopyalanmalı. */
  function ground(x: number, z: number) {
    hit.water = false;
    if (x >= PIER.x0 && x <= PIER.x1 && z >= PIER.z0 && z <= PIER.z1) { hit.y = PIER.y; return hit; }
    if (x > 54.4 && x < PIER.x0 && z > PIER.z0 && z < PIER.z1) { hit.y = (PIER.y * (x - 54.4)) / (PIER.x0 - 54.4); return hit; }
    if (x >= STREET_RECT.x0 && x <= QUAY.x1 && z >= STREET_RECT.z0 && z <= STREET_RECT.z1) { hit.y = 0; return hit; }
    if (hyp(x - MAIDEN_TOWER.x, z - MAIDEN_TOWER.z) < 21) { hit.y = 0.45; return hit; }
    const d = shore(x, z); if (d < 0) { hit.y = WATER_Y; hit.water = true; } else hit.y = d < 28 ? coastY(x, z) : landHeight(x, z, d); return hit;
  }
  let scene: THREE.Scene | null = null;
  return {
    root, colliders, flightColliders, ground, setQuality,
    update(ctx: FrameCtx) {
      if (!scene) { let o: THREE.Object3D | null = root; while (o && !(o as THREE.Scene).isScene) o = o.parent; scene = o as THREE.Scene | null; }
      const f = scene?.fog; if (f) { U.uFogCol.value.copy(f.color); if ((f as THREE.FogExp2).isFogExp2) U.uFogDens.value = (f as THREE.FogExp2).density; }
      U.uTime.value += ctx.dt * (ctx.reduceMotion ? 0.5 : 1); life.update(ctx);
      // meydan uzaktan küçücük: gölge geçişi ve yakın ağaçlar yalnız yaklaşınca
      const p = ctx.camera.position, close = hyp(p.x - 50, p.y, p.z - 26); for (let i = 0; i < 4; i++) { near[i].castShadow = i < 3 && close < 70 && (i !== 1 || p.x > 50); near[i].visible = close < (i === 2 ? 170 : 600) * det; const g = near[i].geometry; g.drawRange.count = close > 130 * det ? g.userData.coarse : Infinity; }
      traffic.visible = Math.abs(p.z - BRIDGE.z) < 420 * det; detail(p, ctx.camera);
    },
  };
}
