// Salonu kurar: makineler, oda, eşyalar; ışığı pişirir, yansıma haritasını odanın kendisinden çeker.
import * as THREE from "three";
import { Batch, Part, box, grid, plane, rbox, type Surf } from "./kit";
import { BACK_Z, FRONT_Z, ROOM_X, type Project } from "./layout";
import { drawAll } from "./art";
import { hallMaterial, makeMaterials, REFLECT, SIG, signals } from "./material";
import { Baker, type Lamp } from "./bake";
import { GlowField } from "./glow";
import { CabinetMaker, type Machine, type ScreenSource } from "./cabinet";
import { buildFront, buildShell } from "./room";
import { buildDecor } from "./decor";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Bag = Record<string, any>;
export interface HallOptions {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; projects: Project[]; lite: boolean; reduceMotion: boolean;
  makeScreen(p: Project): ScreenSource; noteTexture: THREE.Texture; glassTexture: THREE.Texture;
  /** Başarımlar panosu: çizim dokusu ve tıklanınca açılacak kayıt. */
  pano: { texture: THREE.Texture; badge: unknown };
  machines: Bag[]; hitBoxes: THREE.Object3D[]; doorMeshes: THREE.Object3D[]; frameMeshes: THREE.Object3D[]; obstacles: { x: number; z: number; r: number }[]; room: Bag; room2: Bag;
}
const tex = (c: HTMLCanvasElement, r: THREE.WebGLRenderer, o: { srgb?: boolean; repeat?: boolean; aniso?: number } = {}) => { const t = new THREE.CanvasTexture(c); if (o.srgb !== false) t.colorSpace = THREE.SRGBColorSpace; if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(o.aniso ?? 8, r.capabilities.getMaxAnisotropy()); return t; };
/** Yansıma haritası hazır olana kadar aynı boyda, karanlık bir yer tutucu (gölgelendirici yeniden derlenmesin). */
function placeholder(r: THREE.WebGLRenderer, size: number) { const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), new THREE.MeshBasicMaterial({ color: 0x0a0a12, side: THREE.BackSide }))); const p = new THREE.PMREMGenerator(r), t = p.fromScene(s, 0, 0.1, 100, { size }); p.dispose(); return t; }

export function createHall(o: HallOptions) {
  const { renderer, scene, room, room2 } = o, size = o.lite ? 256 : 512, inside = new THREE.Group(); inside.name = "hall";
  for (let i = 0; i < 16; i++) { signals[SIG.marquee + i].setScalar(0.92); signals[SIG.lamp + i].set(0xff2a2a); }
  const C = drawAll(o.projects, o.lite ? 0.5 : 1), flat = { srgb: false };
  let envRT = placeholder(renderer, size);
  const mats = makeMaterials(envRT.texture, { art: tex(C.art, renderer), pan: tex(C.pan, renderer), marq: tex(C.marq, renderer), halo: tex(C.halo, renderer, flat), contact: tex(C.contact, renderer, flat), floor: tex(C.floor, renderer, { repeat: true, aniso: 16 }), floorRough: tex(C.floorRough, renderer, { srgb: false, repeat: true }), carpet: tex(C.carpet, renderer, { repeat: true, aniso: 16 }) });
  const t0 = performance.now(), batch = new Batch(), glow = new GlowField(), lamps: Lamp[] = [], cabs = new CabinetMaker(batch, glow, o);
  o.projects.forEach((p, i) => { const m: Machine = cabs.build(p, i); inside.add(m.group); o.machines.push(m); }); lamps.push(...cabs.lamps);

  const back = o.machines.filter((m) => m.group.rotation.y === 0).map((m) => m.group.position.x), signX = back.length ? (Math.min(...back) + Math.max(...back)) / 2 : 0;
  const sm = o.machines.find((m) => m.p.secret) ?? o.machines[o.machines.length - 1], ry = sm.group.rotation.y, sp = sm.group.localToWorld(new THREE.Vector3(0, 2.34, ry === 0 ? BACK_Z : -0.47)); if (ry === 0) sp.z = BACK_Z;
  const shell = buildShell(batch, glow, lamps, signX, { x: sp.x, y: sp.y, z: sp.z, ry }), front = buildFront(batch, glow, lamps);
  const decor = buildDecor(batch, glow, lamps, o.obstacles, o.machines.map((m) => ({ x: m.group.position.x, z: m.group.position.z, ry: m.group.rotation.y })));
  inside.add(decor.hit); o.frameMeshes.push(decor.hit); panoFrame();

  // sabit parçalar malzeme başına tek ağ; ışık köşelere pişer
  const baker = new Baker(lamps, batch.occ, { x: ROOM_X, z0: BACK_Z, z1: FRONT_Z }), M = mats as Record<string, THREE.Material>, unlit = new Set(["lit", "marq", "halo", "contact"]), caster = new Set(["plain", "art", "planks", "leather"]);
  const put = (b: Batch, parent: THREE.Object3D, W?: THREE.Matrix4) => b.finish(M).map(({ name, fine, mesh }) => { if (!unlit.has(name)) { baker.bake(mesh.geometry, W); mesh.receiveShadow = name !== "glass"; mesh.castShadow = caster.has(name) && !fine && !W; } mesh.renderOrder = name === "contact" ? -1 : name === "glass" ? 2 : name === "halo" ? 1 : 0; mesh.updateMatrix(); parent.add(mesh); return { fine, mesh }; });
  room.fine = put(batch, inside).filter((q) => q.fine).map((q) => q.mesh);
  inside.add(cabs.finishSticks(new Batch(), mats.plain, (p, n) => { const a = [0, 0, 0, 1]; baker.sample(p.x, p.y, p.z, n.x, n.y, n.z, a, 0); return a; }), glow.mesh);

  // kapı ve vitrin camı
  const glassMat = new THREE.MeshBasicMaterial({ map: o.glassTexture, color: 0xaecbff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const dw = front.door.matrixWorld.clone(); inside.add(front.door); put(front.doorBatch, front.door, dw); room2.door = { g: front.door, a: 0 };
  const [gw, gh, gx, gy] = front.doorGlass, dg = new THREE.Mesh(new THREE.PlaneGeometry(gw, gh), glassMat); dg.position.set(gx, gy, 0); front.door.add(dg);
  for (const [w, h, x, y] of front.glassRects.slice(0, 1)) { const g = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat); g.position.set(x, y, FRONT_Z + 0.05); inside.add(g); }

  panoCanvas();
  // vantilatör ve saat
  const fans = decor.fan.batch.finish(M).map(({ mesh }) => { baker.bake(mesh.geometry, new THREE.Matrix4().setPosition(decor.fan.at[0])); const m = new THREE.InstancedMesh(mesh.geometry, mesh.material, decor.fan.at.length); m.frustumCulled = false; inside.add(m); return m; });
  const hands = [decor.clock.hour, decor.clock.minute].map((b) => { const q = b.finish(M)[0].mesh; baker.bake(q.geometry, decor.clock.M); inside.add(q); return q; });
  const TM = new THREE.Matrix4(), RM = new THREE.Matrix4(); let clockAt = -9, fanA = 0.4;
  function update(dt: number, t: number) {
    if (!o.reduceMotion || clockAt < 0) { fanA = (fanA + (o.reduceMotion ? 0 : dt) * 1.9) % (Math.PI * 2); decor.fan.at.forEach((p, i) => { TM.makeRotationY(fanA * (i ? -1 : 1) + i).setPosition(p); for (const f of fans) f.setMatrixAt(i, TM); }); for (const f of fans) f.instanceMatrix.needsUpdate = true; }
    if (t - clockAt > 5 || clockAt < 0) { clockAt = Math.max(0, t); const d = new Date(), mi = d.getMinutes() + d.getSeconds() / 60, a = [(d.getHours() % 12 + mi / 60) / 12, mi / 60]; hands.forEach((h, i) => { h.matrix.multiplyMatrices(decor.clock.M, RM.makeRotationZ(-a[i] * Math.PI * 2)); h.matrixWorldNeedsUpdate = true; }); }
  }

  let noteMesh: THREE.Mesh | undefined;
  // main.js'in oynattığı tutamaçlar
  const sig = (i: number) => { let op = 1; return { get opacity() { return op; }, set opacity(v: number) { op = v; signals[i].setScalar(v); } }; };
  room.neon = [sig(SIG.sign), shell.signGlow]; const sec = sig(SIG.secret); sec.opacity = 0; room.secret = { sec: { material: sec }, secGlow: shell.secGlow, secPool: shell.secPool, on: false, t: 0 };
  room2.arches = decor.arches.map((a) => ({ mat: { color: signals[a.sig] }, base: a.base })); decor.arches.forEach((a) => signals[a.sig].copy(a.base)); room2.jbGlow = decor.jbGlow;
  note();

  // gerçek ışıklar: gölgeli sıcak ana spot, soğuk dolgu, titreyen pembe neon (geri kalanı köşelerde pişmiş)
  const key = new THREE.SpotLight(0xffb878, 3.4, 22, 0.85, 0.7, 0); key.position.set(-1.6, 3.3, 6.6); key.target.position.set(2.8, 0.8, 1.6); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -0.0006; key.shadow.camera.near = 0.9; key.shadow.camera.far = 14;
  const fill = new THREE.SpotLight(0x8aa8ff, 1.2, 20, 0.95, 0.8, 0); fill.position.set(1.5, 3.6, 9); fill.target.position.set(3, 1, 1.5);
  const pink = new THREE.PointLight(0x8a2058, 5, 7, 1.2); pink.position.set(signX, 2.5, -0.35); room.pink = pink;
  scene.add(key, key.target, fill, fill.target, pink); inside.traverse((q) => { q.updateMatrixWorld(); }); room.inside = inside; scene.add(inside); update(0, 0);

  function solo(m: THREE.Mesh, s: Surf) { const g = m.geometry, n = g.attributes.position.count; g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setAttribute("aSurf", new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => [s.r ?? 0.6, s.m ?? 0, s.e ?? 0]).flat()), 3)); m.updateWorldMatrix(true, false); baker.bake(g, m.matrixWorld); m.receiveShadow = true; }
  function panoFrame() {
    const w = 2.2, h = 1.1, k = new Part(batch, new THREE.Matrix4().makeTranslation(-4.15, 2.3, BACK_Z)), gold: Surf = { c: "#b98a3c", r: 0.3, m: 1 }, t = 0.07;
    k.add("plain", box(w + 0.1, h + 0.1, 0.02), { c: "#141016", r: 0.6 }, 0, 0, 0.01);
    for (const s of [-1, 1]) { k.add("plain", rbox(w + 2 * t, t, 0.055, 0.014, 2), gold, 0, s * (h / 2 + t / 2), 0.03); k.add("plain", rbox(t, h, 0.055, 0.014, 2), gold, s * (w / 2 + t / 2), 0, 0.03); k.add("plain", rbox(w, 0.012, 0.03, 0.004), { c: "#5a3d18", r: 0.4, m: 1 }, 0, s * (h / 2 - 0.004), 0.035); k.add("plain", box(0.012, 0.012, 0.18), gold, s * 0.45, h / 2 + 0.13, 0.09); }
    k.add("plain", rbox(1.35, 0.04, 0.07, 0.015, 2), gold, 0, h / 2 + 0.13, 0.19, 0.5); k.add("lit", box(1.25, 0.008, 0.03), { c: "#fff1cf", r: SIG.on, m: 0 }, 0, h / 2 + 0.108, 0.185); k.add("glass", plane(w, h), { c: "#000000", r: 0.07 }, 0, 0, 0.036);
    for (const x of [-0.7, 0, 0.7]) lamps.push({ p: k.pos(x, h / 2 + 0.06, 0.24).toArray(), n: [0, -0.96, -0.28], k: 0.7, c: [0.9, 0.66, 0.36], R: 2.6, s: 0.05, free: true }); glow.add(new THREE.Color(1, 0.75, 0.45), k.pos(0, h / 2 + 0.08, 0.2), 2.2, 0.5, 0.22);
  }
  function panoCanvas() {
    const w = 2.2, h = 1.1, m = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 12, 6), hallMaterial(new THREE.MeshStandardMaterial({ map: o.pano.texture, envMap: envRT.texture, roughness: 1, metalness: 1, vertexColors: true }))); m.position.set(-4.15, 2.3, BACK_Z + 0.03); m.userData.badge = o.pano.badge; inside.add(m); solo(m, { r: 0.7, e: 0.3 }); o.frameMeshes.push(m);
  }
  function note() { // ARIZALI kâğıdı: camın üstüne bantlı, jeton atınca düşer
    const m = o.machines.find((q) => q.p.secret); if (!m) return; const n = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.28, 6, 4), hallMaterial(new THREE.MeshStandardMaterial({ map: o.noteTexture, transparent: true, side: THREE.DoubleSide, envMap: envRT.texture, envMapIntensity: 0.3, vertexColors: true })));
    const p = n.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.006 * Math.sin(p.getX(i) * 14) * (0.14 - p.getY(i)) / 0.28); n.geometry.computeVertexNormals(); n.position.set(0.01, 0, 0.042); n.rotation.z = 0.07; n.castShadow = true; n.renderOrder = 4; m.scrGroup.add(n); m.note = n; noteMesh = n; solo(n, { r: 0.9, e: 0.22 });
  }

  /** Yansıma çekiminin gölgelendiricilerini (ton eşlemesiz, doğrusal hedef) arkada derletir. */
  function compileCapture(camera: THREE.Camera) {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }), tm = renderer.toneMapping, cur = renderer.getRenderTarget();
    renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(rt); const done = renderer.compileAsync(inside, camera, scene); renderer.setRenderTarget(cur); renderer.toneMapping = tm;
    return done.then(() => rt.dispose());
  }
  /** Yüklenen dokuları bekler, odayı ortadan çeker ve bütün malzemelere yansıma olarak verir. */
  async function capture() {
    const need = [mats.plaster, mats.planks, mats.concrete, mats.leather, mats.carpet].flatMap((m) => [m.map, m.normalMap, m.roughnessMap]).filter(Boolean) as THREE.Texture[], t0 = performance.now();
    while (need.some((t) => !t.image || (t.image as HTMLImageElement).complete === false) && performance.now() - t0 < 5000) await new Promise((r) => setTimeout(r, 40));
    const hidden = scene.children.filter((c) => c !== inside && !(c as THREE.Light).isLight && c.visible); hidden.forEach((c) => (c.visible = false)); const hide = [glow.mesh, ...inside.children.filter((c) => (c as THREE.Mesh).material === mats.glass)], was = hide.map((c) => c.visible); hide.forEach((c) => (c.visible = false));
    const bg = scene.background; scene.background = null; const seen = inside.visible; inside.visible = true;
    // vitrinin dışı: alacakaranlık gök ve ıslak sokak ışıkları
    const card = new THREE.Mesh(grid(8, 8, (u, v) => [(u - 0.5) * 16, v * 5, 0]), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false })), cp = card.geometry.attributes.position, cc: number[] = []; for (let i = 0; i < cp.count; i++) { const v = cp.getY(i) / 5, a = Math.max(0, 1 - Math.abs(v - 0.42) * 3); cc.push(0.10 + 0.9 * a, 0.10 + 0.42 * a, 0.22 + 0.34 * a); } card.geometry.setAttribute("color", new THREE.Float32BufferAttribute(cc, 3)); card.position.z = FRONT_Z + 1.4; scene.add(card);
    const keep = signals.map((s) => s.clone()); signals.forEach((s) => s.multiplyScalar(2.6)); const scr: THREE.MeshBasicMaterial[] = []; inside.traverse((q) => { if (q.name === "hall:screen") scr.push((q as THREE.Mesh).material as THREE.MeshBasicMaterial); }); scr.forEach((m) => m.color.setScalar(2.2));
    const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(scene, 0, 0.1, 60, { size, position: REFLECT.center }); pm.dispose();
    signals.forEach((s, i) => s.copy(keep[i])); scr.forEach((m) => m.color.setScalar(1)); scene.remove(card); card.geometry.dispose(); card.material.dispose(); scene.background = bg; inside.visible = seen; hidden.forEach((c) => (c.visible = true)); hide.forEach((c, i) => (c.visible = was[i]));
    const old = envRT; envRT = rt; inside.traverse((q) => { const m = (q as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m && m.envMap === old.texture) m.envMap = rt.texture; }); if (noteMesh) (noteMesh.material as THREE.MeshStandardMaterial).envMap = rt.texture; old.dispose();
  }
  return { buildMs: Math.round(performance.now() - t0), update, compileCapture, capture, materials: mats };
}
