// Ejderha: iskelede uyuyan, okşanan, binilen ve uçan ana karakter. Bütün modeller ve dokular kodla üretilir.
import * as THREE from "three";
import type { Dragon, FlightPose, FrameCtx, QualitySet } from "../shared/world";
import { HS, ID } from "./anatomy";
import { LID_FWD, buildBody } from "./body";
import { Breath } from "./breath";
import { buildMembrane } from "./membrane";
import { createMaterials, uniforms } from "./materials";
import { buildEyes, buildHard, buildSaddle } from "./parts";
import { Rig } from "./rig";

/** Binici gözünün bağlanma pozundaki yeri (kök uzayı). */
const RIDER_EYE = new THREE.Vector3(0, 3.92, 0.62);
const FIRE_TIME = 1.7;

export function createDragon(opts: { quality: QualitySet }): Dragon {
  const t0 = performance.now(), level = opts.quality.level, u = uniforms(), mat = createMaterials(u, level), rig = new Rig(), root = new THREE.Group(); root.name = "dragon";
  const skeleton = new THREE.Skeleton(rig.bones); root.add(rig.bones[0]); root.updateMatrixWorld(true); skeleton.calculateInverses();
  const sphere = new THREE.Sphere(new THREE.Vector3(0, 2, -1), 12), skinned = (g: THREE.BufferGeometry, m: THREE.Material, cast: boolean) => { const s = new THREE.SkinnedMesh(g, m); s.bind(skeleton, new THREE.Matrix4()); s.boundingSphere = sphere; s.castShadow = cast; s.receiveShadow = true; root.add(s); return s; };
  const body = skinned(buildBody(level), mat.skin, true), membrane = skinned(buildMembrane(level), mat.membrane, true), hard = skinned(buildHard(level), mat.hard, true), eyes = skinned(buildEyes(LID_FWD), mat.eye, false), saddleMesh = skinned(buildSaddle(), mat.saddle, false);
  body.name = "body"; membrane.name = "membrane"; hard.name = "hard"; eyes.name = "eyes"; saddleMesh.name = "saddle"; membrane.receiveShadow = false; membrane.customDepthMaterial = mat.memDepth;
  const breath = new Breath(); root.add(breath.mesh);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat.shadow); shadow.rotation.x = -Math.PI / 2; shadow.position.set(0, 0.012, -0.5); shadow.scale.set(4.2, 7.4, 1); shadow.renderOrder = 1; root.add(shadow);
  const saddle = new THREE.Object3D(); saddle.name = "dragon-saddle"; saddle.position.copy(RIDER_EYE).sub(new THREE.Vector3(0, 2.02, 0.15)); rig.bones[ID.chest].add(saddle);
  // ışın testi için görünmez basit gövde ve baş
  const ghost = new THREE.MeshBasicMaterial({ visible: false }), hit = new THREE.Mesh(new THREE.CapsuleGeometry(1.15, 3.4, 4, 10).rotateX(Math.PI / 2), ghost), hitHead = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8), ghost), hitNeck = new THREE.Mesh(new THREE.SphereGeometry(0.75, 8, 6), ghost); hit.name = "dragon-hit"; hit.add(hitHead, hitNeck); root.add(hit);

  let pettedT = 0, back: Dragon["state"] = "idle", fireT = 0, fireAcc = 0, vapAcc = 0, micro = level > 0;
  const m4 = new THREE.Matrix4(), local = new THREE.Vector3(), mouth = new THREE.Vector3(), dir = new THREE.Vector3(), prev = new THREE.Vector3(), vel = new THREE.Vector3(), tmp = new THREE.Vector3(), q = new THREE.Quaternion(); let first = true;

  const dragon: Dragon = {
    root, saddle, hit, state: "sleep",
    pet() { if (this.state === "mounted" || this.state === "flying" || this.state === "landing") return; if (this.state !== "petted") back = this.state === "curious" ? "curious" : "idle"; this.state = "petted"; pettedT = 5; },
    setState(s) { if (s === this.state) return; if (s === "mounted") rig.mount(); rig.stateT = 0; this.state = s; if (s === "petted") { pettedT = Infinity; } },
    setPose(p: FlightPose) { Object.assign(rig.pose, p); },
    breatheFire() { if (fireT <= 0.25) fireT = FIRE_TIME; },
    setQuality(s) { micro = s.level > 0; u.uMicro.value = micro ? 1 : 0; membrane.castShadow = s.level > 0; hard.castShadow = s.level > 0; },
    update(ctx: FrameCtx) {
      const dt = Math.min(ctx.dt, 0.05); root.updateWorldMatrix(true, false); root.worldToLocal(local.copy(ctx.player));
      if (this.state === "petted" && (pettedT -= dt) <= 0) this.state = back;
      if (fireT > 0) fireT -= dt; const k = fireT > 0 ? Math.min(1, (FIRE_TIME - fireT) / 0.28, fireT / 0.35) : 0; rig.fire += (k - rig.fire) * (1 - Math.exp(-dt * 12));
      rig.update(ctx, this.state, local); const P = rig.cur;
      // zar: kapalıyken kıvrılır, çırparken şişer
      const fold = rig.foldNow, amp = rig.up; u.uFold.value = fold; u.uChest.value.setFromMatrix4(m4.makeRotationFromQuaternion(rig.mq[ID.chest])); u.uBillow.value = (1 - fold) * (0.2 + 0.34 * amp * rig.stroke); u.uFlutter.value = (1 - fold) * 0.018 * (0.4 + rig.pose.speed * 0.03); u.uOpen.value = 1 - fold * 0.93; u.uTime.value = ctx.t; u.uPupil.value = this.state === "petted" ? 0.24 : this.state === "curious" ? 0.2 : 0.13;
      mat.shadow.opacity = (0.34 + 0.4 * rig.lieNow) * rig.groundNow; shadow.visible = rig.groundNow > 0.02; shadow.scale.x = 3.6 + 0.9 * rig.lieNow;
      // kök hızı (parçacıklar geride kalmasın)
      tmp.setFromMatrixPosition(root.matrixWorld); if (first || dt <= 0) { vel.set(0, 0, 0); first = false; } else vel.subVectors(tmp, prev).divideScalar(dt); if (vel.lengthSq() > 6400) vel.set(0, 0, 0); prev.copy(tmp);
      const H = ID.head, hq = rig.mq[H]; q.setFromRotationMatrix(root.matrixWorld).multiply(hq); dir.set(0, -0.06, 1).applyQuaternion(q);
      if (rig.fire > 0.02 || breath.mesh.visible) mouth.set(0, -0.12 * HS, 1.22 * HS).applyQuaternion(hq).add(rig.mp[H]).applyMatrix4(root.matrixWorld);
      const flick = 0.78 + 0.22 * Math.sin(ctx.t * 43) * Math.sin(ctx.t * 27 + 1); u.uFire.value = rig.fire * flick; u.uFirePos.value.copy(mouth).addScaledVector(dir, 0.75);
      if (rig.fire > 0.35) { fireAcc += dt * 78; while (fireAcc > 1) { fireAcc--; const s = 11 + Math.random() * 4, j = 1.5; breath.emit(1, mouth, dir.x * s + vel.x + (Math.random() - 0.5) * j, dir.y * s + vel.y + (Math.random() - 0.5) * j, dir.z * s + vel.z + (Math.random() - 0.5) * j, 0.55 + Math.random() * 0.45, 0.1, 0.8 + Math.random() * 0.6); if (Math.random() < 0.13) { tmp.copy(mouth).addScaledVector(dir, 0.6); breath.emit(2, tmp, vel.x, vel.y, vel.z, 0.16, 1.7, 2.2); } } }
      if (rig.exhale && P && this.state !== "flying" && this.state !== "landing") { vapAcc += dt * (this.state === "sleep" ? 9 : 4); while (vapAcc > 1) { vapAcc--; const g = Math.random() < 0.5 ? 1 : -1; tmp.set(g * 0.13 * HS, 0.055 * HS, 1.24 * HS).applyQuaternion(hq).add(rig.mp[H]).applyMatrix4(root.matrixWorld); mouth.set(g * 0.45, 0.02, 0.6).applyQuaternion(q); breath.emit(0, tmp, mouth.x, mouth.y, mouth.z, 1.5 + Math.random(), 0.03, 0.3 + Math.random() * 0.15); } }
      breath.update(dt);
      const c = rig.mp[ID.chest]; hit.position.set(c.x, c.y - 0.15, -0.6); hitHead.position.set(0, 0, 0.5).applyQuaternion(hq).add(rig.mp[H]).sub(hit.position); hitNeck.position.copy(rig.mp[ID.n0 + 2]).sub(hit.position);
    },
  };
  dragon.setQuality(opts.quality); rig.update({ dt: 0, t: 0, reduceMotion: false } as FrameCtx, "sleep", local.set(0, 1.6, 8));
  root.userData.buildMs = performance.now() - t0; return dragon;
}
