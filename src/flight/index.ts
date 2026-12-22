// Ejderha uçuşu: biniş, uçuş, görevler, iniş. Site yalnızca createFlight ile konuşur.
import * as THREE from "three";
import { BRIDGE, DRAGON_HOME, FLIGHT_BOUNDS, HALL_BEACON, MAIDEN_TOWER, QUAY, STREET_RECT, WATER_Y, type Collider, type Dragon, type FlightPose, type FrameCtx, type GroundFn } from "../shared/world";
import { ROOT_DROP, startLanding, stepLanding, type Landing, type LandingSpot } from "./autopilot";
import { createFlightCamera } from "./camera";
import { buildRider, createEffects } from "./effects";
import { createHud } from "./hud";
import { createInput, type Action, type Hold } from "./input";
import { clamp, createFlightState, damp, smooth, stepFlight, wrap, type FlightWorld } from "./physics";
import { QUESTS, bridgeSpan, buildCourse, createQuestState, loadBest, placeLanterns, questDef, questTarget, saveBest, startQuest, stepQuest, type QuestId, type QuestWorld } from "./quests";
import type { FlightSound } from "./sound";
export { flightSound, type FlightSound } from "./sound";
export type { QuestId } from "./quests";

export interface FlightOptions { scene: THREE.Scene; camera: THREE.PerspectiveCamera; dom: HTMLElement; dragon: Dragon; colliders: Collider[]; ground: GroundFn; isTouch: boolean; reduceMotion: boolean; sound?: FlightSound; toast(text: string): void }
type Mode = "off" | "mount" | "fly" | "land" | "dismount";
/** Biniş aşamalarının süreleri (sn): eyere geç, denize dön, koş. */
const SEAT = 1.35, TURN = 1.25, RUN = 0.95, TAKEOFF_YAW = Math.PI / 2, EYE = 1.62;
/** Sokak binaları: içlerinden uçulmasın diye tek kutu; üstünden geçilir. */
const STREET_BOX: Collider = { kind: "box", x0: STREET_RECT.x0, x1: STREET_RECT.x1, z0: STREET_RECT.z0, z1: STREET_RECT.z1, y0: -5, y1: 22 };

export function createFlight(opts: FlightOptions) {
  const { scene, camera, dragon, reduceMotion: calm, isTouch, sound, toast } = opts, colliders = [...opts.colliders, STREET_BOX];
  const w: FlightWorld = { colliders, ground: opts.ground, waterY: WATER_Y, bounds: FLIGHT_BOUNDS }, span = bridgeSpan(opts.colliders, BRIDGE.z, BRIDGE.deckY);
  const qw: QuestWorld = { rings: buildCourse(opts.colliders, opts.ground, WATER_Y), lanterns: placeLanterns(opts.colliders, opts.ground, WATER_Y), tower: MAIDEN_TOWER, bridge: { z: BRIDGE.z, deckY: BRIDGE.deckY, x0: span[0], x1: span[1] }, waterY: WATER_Y };
  const s = createFlightState(DRAGON_HOME.x, DRAGON_HOME.y + ROOT_DROP, DRAGON_HOME.z, DRAGON_HOME.yaw), q = createQuestState(), best = loadBest(), fx = createEffects(scene, qw), cam = createFlightCamera(camera, w, calm), rider = buildRider();
  const home: LandingSpot = { x: DRAGON_HOME.x, y: DRAGON_HOME.y, z: DRAGON_HOME.z, yaw: DRAGON_HOME.yaw }, pose: FlightPose = { speed: 0, pitch: 0, roll: 0, yawRate: 0, flap: 0, boost: false };
  const position = new THREE.Vector3(), hallPos = new THREE.Vector3(HALL_BEACON.x, HALL_BEACON.y + 10, HALL_BEACON.z), goalPos = new THREE.Vector3(), aimPos = new THREE.Vector3(), up = new THREE.Vector3(), stand = new THREE.Vector3(), standEye = new THREE.Vector3(), standLook = new THREE.Vector3(), scl = new THREE.Vector3(), spot = { x: 0, y: 0, z: 0 };
  let mode: Mode = "off", t = 0, clock = 0, landing: Landing = startLanding(), done: (() => void) | null = null, fireT = 0, fireOn = 0, beat = 0, windT = 0, bumpT = 0, edgeSaid = false, autoFlap = 0, size = 9, firstRide = true, order = "YXZ" as THREE.EulerOrder;

  const hud = createHud(opts.dom, isTouch, best, { quest: pick, list: openList, camera: toggleCamera, land: requestLanding, hover: toggleHover });
  const input = createInput(hud.pad, hud.stick, hud.knob, isTouch, act, () => hud.listOpen);
  const press = (k: Hold) => (e: PointerEvent) => { e.preventDefault(); input.held[k] = true; hud.buttons[k].classList.add("on"); try { hud.buttons[k].setPointerCapture(e.pointerId); } catch { /* sentetik olay */ } };
  const release = (k: Hold) => () => { input.held[k] = false; hud.buttons[k].classList.remove("on"); };
  for (const k of ["flap", "boost", "fire"] as Hold[]) { const b = hud.buttons[k]; b.addEventListener("pointerdown", press(k)); for (const n of ["pointerup", "pointercancel", "lostpointercapture"] as const) b.addEventListener(n, release(k)); b.addEventListener("contextmenu", (e) => e.preventDefault()); b.addEventListener("click", (e) => { if (e.detail === 0) { input.held[k] = true; setTimeout(release(k), 450); } }); }
  const trap = (e: KeyboardEvent) => hud.trap(e);

  function act(a: Action) {
    if (a === "escape") { if (hud.listOpen) openList(false); return; }
    if (mode !== "fly" && mode !== "land") return;
    if (a === "quests") openList(!hud.listOpen);
    else if (a === "hover") toggleHover();
    else if (a === "land") { if (!hud.listOpen) requestLanding(); }
    else if (a === "camera") toggleCamera();
    else if (a === "restart") { if (q.id && mode === "fly") pick(q.id); }
    else if (a === "free") pick(null);
    else if (a !== "fire") pick(QUESTS[+a[1]].id);
  }
  function openList(open: boolean) { if (mode !== "fly" && open) return; if (open) { input.clear(); input.unlock(); } hud.openList(open, q.id); if (!open && !isTouch && mode === "fly") input.lock(); }
  function pick(id: QuestId | null) {
    startQuest(q, id); hud.hideCard(); if (hud.listOpen) openList(false); if (mode === "land") cancelLanding();
    hud.setGoalName(id === "tour" ? "Halka" : id === "tower" ? "Kız Kulesi" : id === "bridge" ? "Köprü altı" : id === "lanterns" ? "Fener" : ""); hud.say(id ? questDef(id).text : "Serbest uçuş", id ? 5 : 2.5);
  }
  function toggleCamera() { if (mode !== "fly") return; cam.to(cam.view === "chase" ? "rider" : "chase", calm ? 0.01 : 0.7); }
  /** Askıda durma: ileri hız söner, yükseklik korunur. Hızlanma, iniş ve sınır kendiliğinden kapatır. */
  function setHover(on: boolean, say = true) {
    if (input.hover === on) return;
    input.hover = on; hud.hover(on);
    if (say) hud.say(on ? (isTouch ? "Askıda · yükselmek için Kanat" : "Askıda · yükselmek için Boşluk") : "Askıdan çıkıldı", 2.4);
  }
  function toggleHover() { if (mode !== "fly") return; setHover(!input.hover); }
  function cancelLanding() { if (landing.phase !== "glide") return; mode = "fly"; s.auto = false; s.aimPitch = 0; hud.landing(false); dragon.setState("flying"); hud.say("İniş iptal", 1.6); }
  function requestLanding() {
    if (mode === "land") { cancelLanding(); return; } if (mode !== "fly") return;
    mode = "land"; setHover(false, false); landing = startLanding(); if (cam.view !== "chase") cam.to("chase", calm ? 0.01 : 0.8); hud.landing(true); hud.say("Ejderha sahile dönüyor", 4);
  }
  function mount(): Promise<void> {
    if (mode !== "off") return Promise.resolve();
    const r = dragon.root; home.x = r.position.x; home.y = r.position.y; home.z = r.position.z; order = r.rotation.order; r.updateWorldMatrix(true, true);
    home.yaw = new THREE.Euler().setFromQuaternion(r.quaternion, "YXZ").y; r.rotation.order = "YXZ";
    Object.assign(s, createFlightState(home.x, home.y + ROOT_DROP, home.z, home.yaw)); s.speed = 0; flight.active = true; mode = "mount"; t = 0; input.hover = false; hud.hover(false);
    new THREE.Box3().setFromObject(r).getSize(scl); size = Math.max(scl.x, scl.z); cam.begin(size, s); cam.to("rider", calm ? 0.01 : SEAT);
    dragon.setState("mounted"); hud.cover(true); fx.show(true); startQuest(q, null); input.attach(); window.addEventListener("keydown", trap, true); if (!isTouch) input.lock();
    return new Promise((res) => (done = res));
  }
  /** Rıhtımda, ejderhanın yanında, suya ve engele denk gelmeyen ayak noktası. */
  function findStand() {
    const near = clamp(size * 0.5, 5, 7); let bestD = 1e9; stand.set(home.x - 5, home.y, home.z - 6);
    for (let r = near; r < near + 5; r += 0.8) for (let k = 0; k < 24; k++) {
      const a = k / 24 * Math.PI * 2, x = home.x + Math.sin(a) * r, z = home.z + Math.cos(a) * r, side = Math.abs(Math.sin(a - home.yaw)); if (side < 0.75) continue;
      if (x < QUAY.x0 + 1 || x > QUAY.x1 - 1.5 || z < QUAY.z0 + 1.5 || z > QUAY.z1 - 1.5) continue; const g = opts.ground(x, z); if (g.water) continue; let ok = true;
      for (const c of opts.colliders) { if ((c.y0 ?? -1) > g.y + 1.8 || (c.y1 ?? 9) < g.y + 0.2) continue; const d = c.kind === "circle" ? Math.hypot(x - c.x, z - c.z) - c.r : Math.hypot(Math.max(c.x0 - x, 0, x - c.x1), Math.max(c.z0 - z, 0, z - c.z1)); if (d < 0.7) { ok = false; break; } }
      const score = r + (z - home.z) * 0.12; if (ok && score < bestD) { bestD = score; stand.set(x, g.y, z); }
    }
    standEye.set(stand.x, stand.y + EYE, stand.z); standLook.set(home.x + Math.sin(home.yaw) * 2.5, home.y + 1.5, home.z + Math.cos(home.yaw) * 2.5);
  }
  function finish() {
    mode = "off"; flight.active = false; cam.end(); rider.removeFromParent(); fx.show(false); hud.show(false); hud.cover(false); input.detach(); window.removeEventListener("keydown", trap, true);
    const r = dragon.root; r.position.set(home.x, home.y, home.z); r.rotation.set(0, home.yaw, 0); r.rotation.order = order; dragon.setState("idle"); flight.onExit(stand.clone());
  }
  function placeRoot() {
    const r = dragon.root; r.rotation.set(-s.pitch, s.yaw, s.roll, "YXZ"); up.set(0, 1, 0).applyEuler(r.rotation); r.position.set(s.x - up.x * ROOT_DROP, s.y - up.y * ROOT_DROP, s.z - up.z * ROOT_DROP); position.set(s.x, s.y, s.z);
    pose.speed = s.speed; pose.pitch = s.pitch; pose.roll = s.roll; pose.yawRate = s.yawRate; pose.flap = s.flap; pose.boost = s.boosting; dragon.setPose(pose);
  }
  function stepMount(dt: number) {
    t += dt; const turnEnd = SEAT + TURN, end = turnEnd + RUN;
    if (t < SEAT) return;
    if (rider.parent !== dragon.saddle) { dragon.saddle.getWorldScale(scl); rider.scale.set(1 / (scl.x || 1), 1 / (scl.y || 1), 1 / (scl.z || 1)); dragon.saddle.add(rider); rider.visible = false; }
    const k = smooth((t - SEAT) / TURN), before = s.yaw; s.yaw = wrap(home.yaw + wrap(TAKEOFF_YAW - home.yaw) * k); s.yawRate = wrap(s.yaw - before) / dt; s.flap += (0.35 * k - s.flap) * damp(4, dt);
    if (t > turnEnd) {
      const u = clamp((t - turnEnd) / RUN, 0, 1); s.speed = 4 + 14 * u; s.flap += (0.95 - s.flap) * damp(7, dt); s.x += Math.sin(s.yaw) * s.speed * dt * 0.8; s.z += Math.cos(s.yaw) * s.speed * dt * 0.8;
      s.y = home.y + ROOT_DROP + Math.abs(Math.sin(u * Math.PI * 1.5)) * 0.28 + u * u * 0.9; s.pitch = u * u * 0.32;
    }
    if (t < end) return;
    s.speed = 19; s.lift = 8; s.aimYaw = s.yaw; s.aimPitch = 0.42; s.idle = 0; s.yawRate = 0; s.clear = 1.2; autoFlap = 1.3; mode = "fly"; dragon.setState("flying"); cam.to("chase", calm ? 0.01 : 1.5); hud.show(true); hud.landing(false); sound?.wing(1); cam.kick(0.25);
    if (firstRide) { firstRide = false; hud.say(isTouch ? "Görev seçmek için Görevler'e dokun" : "Görev seçmek için Q", 6); }
    done?.(); done = null;
  }
  function onQuest(e: ReturnType<typeof stepQuest>) {
    if (!e) return;
    if (e === "ring") { fx.ringBurst(q.index, Math.sin(s.yaw) * s.speed, 0, Math.cos(s.yaw) * s.speed, calm); sound?.ring(q.index); if (q.index === 0) hud.say("Süre başladı", 1.8); else if (q.count % 5 === 0) hud.say(`${q.count} halka geçildi`, 1.8); }
    else if (e === "clockStart") hud.say("Tur başladı, kuleyi yanına al ve dön", 3);
    else if (e === "lit") { fx.lanternBurst(q.index); sound?.ring(q.index * 2); hud.say(`${q.count} fener yandı`, 2); }
    else if (e === "high") { hud.say(q.id === "tower" ? "Çok yüksek, 40 metrenin altına in" : "Üstünden geçtin, tabliyenin altından geçmelisin", 3); sound?.fail(); }
    else if (e === "far") { hud.say("Kuleden uzaklaştın, tur baştan", 3); sound?.fail(); }
    else if (e === "done" && q.id) {
      if (q.id === "tour") fx.ringBurst(q.index, Math.sin(s.yaw) * s.speed, 0, Math.cos(s.yaw) * s.speed, calm); if (q.id === "lanterns") fx.lanternBurst(q.index);
      const old = best[q.id], record = saveBest(best, q.id, q.value); hud.result(q.id, q.value, record, old); sound?.win();
    }
  }

  const flight = {
    active: false, onExit: (_pos: THREE.Vector3): void => {}, beacon: fx.beacon as THREE.Object3D, position, state: s,
    mount, requestLanding,
    quests: { list: QUESTS, state: q, best, start: (id: QuestId) => { if (mode === "fly" || mode === "land") pick(id); }, stop: () => { if (mode === "fly" || mode === "land") pick(null); }, restart: () => { if (q.id && mode === "fly") pick(q.id); } },
    update(ctx: FrameCtx) {
      if (mode === "off") return;
      const dt = clamp(ctx.dt, 0, 0.1); if (dt <= 0) return; clock += dt; const ax = s.x, ay = s.y, az = s.z, inp = input.read();
      if (hud.listOpen) { s.flap += (0.55 - s.flap) * damp(4, dt); s.skim = 0; } // liste açıkken ejderha havada asılı bekler
      else if (mode === "mount") stepMount(dt);
      else if (mode === "fly") {
        if (autoFlap > 0) { autoFlap -= dt; inp.flap = true; }
        if (input.hover && (inp.boost || s.edge > 0.5)) setHover(false, false); // hızlanınca ve Boğaz'ın ucunda kendiliğinden çözülür
        stepFlight(s, inp, w, dt);
        if (s.edge > 0.2 && !edgeSaid) { edgeSaid = true; toast("Boğaz burada bitiyor, ejderha geri dönüyor"); } else if (s.edge === 0) edgeSaid = false;
        fireT -= dt; fireOn -= dt; if (input.fire && fireT <= 0) { fireT = 1.5; fireOn = 1.6; dragon.breatheFire(); cam.kick(0.12); }
        const cp = Math.cos(s.pitch); onQuest(stepQuest(q, qw, ax, ay, az, s.x, s.y, s.z, dt, fireOn > 0.1 && fireOn < 1.35, Math.sin(s.yaw) * cp, Math.sin(s.pitch), Math.cos(s.yaw) * cp));
        bumpT -= dt; if (s.hit > 0.12 && bumpT <= 0) { bumpT = 0.5; cam.kick(0.3 + s.hit * 0.7); fx.bump(s.x + Math.sin(s.yaw) * 2, s.y, s.z + Math.cos(s.yaw) * 2, s.hit); sound?.fail(); }
      } else if (mode === "land") {
        const was = landing.phase; stepLanding(landing, s, w, home, dt); if (was === "glide" && landing.phase === "final") { dragon.setState("landing"); hud.landing(true, true); hud.say("Sıkı tutun, iniyoruz", 2.5); }
        if (landing.phase === "done") { mode = "dismount"; t = 0; findStand(); cam.setStand(standEye, standLook); cam.to("stand", calm ? 0.01 : 1.5); cam.kick(0.35); fx.bump(s.x, home.y + 0.3, s.z, 0.6); sound?.wing(1); hud.show(false); }
      } else if (mode === "dismount") { t += dt; if (t > (calm ? 0.1 : 1.6)) { cam.update(dt, s, dragon.saddle, camera.aspect); finish(); return; } }

      placeRoot(); cam.update(dt, s, dragon.saddle, camera.aspect);
      if (rider.parent) rider.visible = camera.position.distanceToSquared(rider.getWorldPosition(scl)) > 6 && mode !== "dismount";
      if (s.skim > 0.05) for (let n = s.skim * dt * 110 + Math.random(); n >= 1; n--) fx.spray(s.x - Math.sin(s.yaw) * 2, WATER_Y, s.z - Math.cos(s.yaw) * 2, -Math.cos(s.yaw), Math.sin(s.yaw), Math.sin(s.yaw) * s.speed, Math.cos(s.yaw) * s.speed, s.skim);
      if (mode === "fly" || mode === "land") {
        beat += dt * (0.7 + 1.3 * s.flap); if (beat > 1) { beat -= 1; if (s.flap > 0.22) sound?.wing(s.flap); }
        windT -= dt; if (windT <= 0) { windT = 0.4; sound?.wind(clamp((s.speed - 10) / 55, 0, 1)); }
        const goal = questTarget(q, qw, s.x, s.z, spot); if (goal) goalPos.set(spot.x, spot.y, spot.z); const cp = Math.cos(s.aimPitch);
        aimPos.set(s.x + Math.sin(s.aimYaw) * cp * 90, s.y + Math.sin(s.aimPitch) * 90, s.z + Math.cos(s.aimYaw) * cp * 90);
        hud.update(dt, camera, s, s.y - ROOT_DROP - WATER_Y, q, hallPos, position.distanceTo(hallPos), goal ? goalPos : null, position.distanceTo(goalPos), mode === "fly" ? aimPos : null);
      }
      fx.update(dt, clock, q, camera, window.innerHeight);
    },
    dispose() { if (mode !== "off") { findStand(); finish(); } input.detach(); fx.dispose(); hud.dispose(); rider.geometry.dispose(); (rider.material as THREE.Material).dispose(); },
  };
  return flight;
}
