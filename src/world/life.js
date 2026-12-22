// Dünyadaki canlılık: hayvan benzetimini (behaviour.ts) bedenlere (animals.js) bağlar; mama kabı, gazoz otomatı, sesler.
import * as THREE from "three";
import { Creature, Pigeons } from "./animals.js";
import { Agent, Flock } from "./behaviour";
import { HOMES, hallNav, streetNav } from "./habitat";
import { clamp, damp, lin, mkCanvas, mkTex } from "./core.js";

/** Sound: ana sayfadaki WebAudio nesnesi (tone / noise / ctx / master). Uzaklığa göre kısılır. */
function sounds(Sound) {
  const S = {
    meow(v = 1, p = 1) { Sound.tone(520 * p, 0, 0.18, "sawtooth", 0.018 * v, 820 * p); Sound.tone(820 * p, 0.17, 0.34, "sawtooth", 0.02 * v, 430 * p); Sound.tone(1640 * p, 0.17, 0.3, "sine", 0.012 * v, 880 * p); },
    purr(v = 1) { for (let i = 0; i < 34; i++) Sound.noise(i * 0.043 + (i > 16 ? 0.12 : 0), 0.035, 0.11 * v, i > 16 ? 150 : 190, 1.2, "lowpass"); },
    bark(v = 1) { for (const a of [0, 0.24]) { Sound.tone(310, a, 0.13, "sawtooth", 0.05 * v, 130); Sound.noise(a, 0.1, 0.07 * v, 700, 0.8); } },
    whine(v = 1) { Sound.tone(880, 0, 0.22, "sine", 0.02 * v, 1180); Sound.tone(1100, 0.2, 0.34, "sine", 0.018 * v, 700); },
    crunch(v = 1) { for (const a of [0, 0.09]) Sound.noise(a, 0.03, 0.03 * v, 2600 + Math.random() * 900, 2); },
    flap(v = 1) { for (let i = 0; i < 12; i++) Sound.noise(i * 0.06, 0.045, 0.045 * v * (1 - i / 14), 900, 0.8); },
    horn(v = 1) { for (const f of [392, 494]) { Sound.tone(f, 0, 0.16, "sawtooth", 0.03 * v); Sound.tone(f, 0.24, 0.42, "sawtooth", 0.03 * v); } },
    kick(s = 3) { Sound.tone(170, 0, 0.09, "sine", Math.min(0.16, 0.03 * s), 60); Sound.noise(0, 0.04, 0.05, 900, 0.7, "lowpass"); },
    goal() { [523, 659, 784, 1047].forEach((f, i) => Sound.tone(f, i * 0.09, 0.2, "square", 0.04)); Sound.noise(0.1, 1.4, 0.06, 1100, 0.5); },
    kibble() { for (let i = 0; i < 16; i++) Sound.noise(i * 0.035, 0.02, 0.05, 3200 + Math.random() * 2500, 3); },
    can() { Sound.noise(0.25, 0.08, 0.14, 420, 1, "lowpass"); Sound.tone(1250, 0.5, 0.08, "triangle", 0.05, 700); Sound.tone(980, 0.66, 0.06, "triangle", 0.03, 600); },
    step(road) { Sound.noise(0, 0.05, road ? 0.02 : 0.026, road ? 500 : 760, 0.8, "lowpass"); },
    bell() { Sound.tone(2093, 0, 0.5, "sine", 0.03); Sound.tone(2637, 0.09, 0.6, "sine", 0.025); },
    outdoor(k) { // şehir uğultusu ve cırcır böceği; ses bağlamı açılınca bir kez kurulur
      if (!Sound.ctx) return;
      if (!S.amb) {
        const c = Sound.ctx, n = c.sampleRate * 3, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { l = l * 0.985 + (Math.random() * 2 - 1) * 0.015; d[i] = l * 6 * Math.min(1, i / 4000, (n - i) / 4000); }
        const s = c.createBufferSource(); s.buffer = b; s.loop = true; const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 420; const g = c.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(Sound.master); s.start(); S.amb = g;
      }
      S.amb.gain.setTargetAtTime(k * 0.11, Sound.ctx.currentTime, 0.4);
    },
  };
  return S;
}

/** hall: { obstacles, machines } verilirse salon kedisi gerçek dolap ve masaların çevresinden dolaşır. */
export function buildLife({ scene, street, quality, Sound, std, toast, reduceMotion, hall }) {
  const sfx = sounds(Sound), fur = quality.set.fur, list = [], agents = HOMES.map((h) => new Agent(h));
  const LOOKS = { Tekir: { coatName: "tekir", voice: 1 }, Pamuk: { coatName: "pamuk", eye: "amber", scale: 0.96, voice: 1.15 }, Sarman: { coatName: "sarman", eye: "amber", scale: 1.06, voice: 0.88 }, "Çomar": { coatName: "comar" } };
  for (const a of agents) {
    const c = new Creature({ fur, kind: a.kind, name: a.name, ...LOOKS[a.name] }); c.agent = a; c.indoor = a.indoor; c.voice = LOOKS[a.name].voice || 1; c.sync(a, 0); scene.add(c.group);
    c.hit.userData.act = { type: "animal", range: 3.4, label: `${c.name} · sev`, color: "#ffb0c8", creature: c }; list.push(c);
  }
  const [tekir, pamuk] = list, rnd = Math.random, nav = streetNav(street);
  const player = { x: 0, z: 0, vx: 0, vz: 0, speed: 0, still: 0, active: false }, ballS = { x: 0, y: 0, z: 0, speed: 0, busy: false, holder: null }, events = [];
  const base = { t: 0, rnd, calm: !!reduceMotion, agents, events, dragon: null };
  const out = { ...base, nav, road: nav.roadZ, player: { ...player }, cars: street.cars.map(() => ({ x: 0, z: 0, dir: 1, v: 0, vmax: 7 })), ball: ballS, bowl: { x: street.bowl.x, z: street.bowl.z, food: 0, eater: null }, flock: null };
  const inn = { ...base, nav: hallNav(hall), road: null, player: { ...player }, cars: [], ball: null, bowl: null, flock: null };
  out.flock = new Flock(quality.level ? 14 : 8, nav, 5.2, 24, { x0: -11, x1: 11, z0: 22.9, z1: 44 }, rnd);
  const pigeons = new Pigeons(out.flock.birds.length); scene.add(pigeons.group);

  // kalpler
  const [hc, hx] = mkCanvas(64, 64); hx.fillStyle = "#ff4f7a"; hx.beginPath(); hx.moveTo(32, 56); hx.bezierCurveTo(-8, 28, 10, 2, 32, 20); hx.bezierCurveTo(54, 2, 72, 28, 32, 56); hx.fill();
  const heartT = mkTex(hc), hearts = Array.from({ length: 10 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartT, transparent: true, depthWrite: false, toneMapped: false })); s.visible = false; scene.add(s); return { s, t: 9 }; }); let hi = 0;
  const heart = (p) => { const h = hearts[hi++ % hearts.length]; h.t = 0; h.p = p.clone().add(new THREE.Vector3(Math.random() * 0.24 - 0.12, 0, Math.random() * 0.24 - 0.12)); h.s.visible = true; };

  // gazoz kutuları
  const canG = new THREE.CylinderGeometry(0.033, 0.033, 0.115, 16), cans = [], CC = ["#2ea043", "#f0b429", "#e5484d", "#3e8ed0"];
  const volume = (p, cam) => clamp(1.3 - Math.hypot(p.x - cam.x, p.z - cam.z) / 16, 0, 1), lastCam = new THREE.Vector3(), headPos = new THREE.Vector3(), mouth = new THREE.Vector3();
  const world = (c) => (c.indoor ? inn : out);

  function pet(c) {
    const a = c.agent; a.W ??= world(c); const mood = a.pet(), dog = c.kind === "dog";
    if (mood === "bored") { sfx.meow(0.7, c.voice * 0.72); toast(`${c.name} bu kadar sevgi yeter dedi`); return; }
    c.b.head.getWorldPosition(headPos); headPos.y += dog ? 0.2 : 0.12; for (let i = 0; i < 4; i++) setTimeout(() => heart(headPos), i * 220);
    if (mood === "busy") { toast(`${c.name} karşıya geçiyor, birazdan`); return; }
    if (dog) { sfx.bark(0.7); toast(`${c.name} kuyruk sallıyor, peşinden gelecek`); } else { sfx.meow(1, c.voice); setTimeout(() => sfx.purr(), 500); toast(a.height < 0.3 ? `${c.name} uykusunda mırlıyor` : c.indoor ? `${c.name} mırlıyor` : `${c.name} mırlıyor, peşine takıldı`); }
  }
  function fillBowl() {
    const full = out.bowl.food > 0.3; if (!full) { out.bowl.food = 1; sfx.kibble(); } toast(full ? "Kap zaten dolu, kedileri çağırdın" : "Mama kabı doldu, kediler kokuyu aldı");
    [tekir, pamuk].forEach((c, i) => { c.agent.W ??= out; c.agent.need.hunger = Math.max(c.agent.need.hunger, 0.4); c.agent.callToBowl(); setTimeout(() => sfx.meow(volume(c.group.position, lastCam), c.voice), 400 + i * 600); });
  }
  function vend(drop) {
    sfx.can(); toast("Buz gibi gazoz, afiyet olsun");
    const col = CC[(Math.random() * 4) | 0], m = cans.length >= 6 ? cans.shift().m : new THREE.Mesh(canG, std({ metalness: 0.55, roughness: 0.3, envMapIntensity: 1.2 })); m.material.color.copy(lin(col)); scene.add(m); m.visible = false;
    cans.push({ m, t: -0.45, p: drop.clone(), v: new THREE.Vector3(Math.random() * 0.8 - 0.7, 0.4, 0.75 + Math.random() * 0.4), roll: 0, a: 0 });
  }

  const horn0 = sfx.horn; sfx.horn = (v = 1) => { horn0(v); if (out.player.active) for (const a of agents) if (!a.indoor && a.W) a.startle(out.player.x, out.player.z, 8); }; // korna kedileri ürkütür

  const walkers = []; let foodY = -1, px = 0, pz = 0, still = 0, seen = false;
  /** Kameradan oyuncunun hızını çıkar; ejderhanın sırtındayken ya da kamera kayarken hayvanlar onu yok sayar. */
  function track(dt, cam, outside) {
    const k = Math.max(dt, 1e-3), vx = (cam.x - px) / k, vz = (cam.z - pz) / k, jump = !seen || Math.hypot(vx, vz) > 9, s = 1 - Math.exp(-dt * 10); px = cam.x; pz = cam.z; seen = true;
    player.vx += ((jump ? 0 : vx) - player.vx) * s; player.vz += ((jump ? 0 : vz) - player.vz) * s; const sp = Math.hypot(player.vx, player.vz); still = sp < 0.2 ? still + dt : 0;
    for (const [w, on] of [[out, outside], [inn, !outside]]) { const p = w.player; p.x = cam.x; p.z = cam.z; p.vx = player.vx; p.vz = player.vz; p.speed = sp; p.still = still; p.active = on && cam.y < 3.4; }
  }
  const api = {
    list, sfx, pigeons, flock: out.flock, agents, pet, fillBowl, vend, hits: list.map((c) => c.hit), walkers,
    /** İsteğe bağlı: ejderhanın konumu ({ x, y, z }); yaklaşınca kediler kaçar, köpek havlar, kuşlar havalanır. */
    dragon: null,
    update(dt, t, cam, outside) {
      lastCam.copy(cam); track(dt, cam, outside); out.t = inn.t = t; out.dragon = api.dragon;
      street.cars.forEach((c, i) => { const q = out.cars[i]; if (!q) return; const g = c.g?.position; q.x = c.inside ? -999 : c.x ?? g.x; q.z = c.z ?? g.z; q.v = c.v; q.vmax = Math.max(6, c.vmax || 0); q.dir = c.yaw === undefined ? c.dir : Math.cos(c.yaw) >= 0 ? 1 : -1; });
      const ball = street.ball, bp = ball.mesh.position; ballS.x = bp.x; ballS.y = bp.y; ballS.z = bp.z; ballS.speed = ball.v.length(); ballS.busy = ball.reset > 0;
      nav.tick(1200); inn.nav.tick(400);
      walkers.length = 0; walkers.push({ x: cam.x, z: cam.z, player: true });
      for (const c of list) {
        const a = c.agent, far = c.indoor ? outside && cam.z > 22 : !outside && cam.z < 4; a.update(dt, world(c));
        if (!c.indoor) walkers.push({ x: a.x, z: a.z }); c.sync(a, c.indoor ? 0 : damp(c.group.position.y, street.ground(a.x, a.z), 14, dt)); c.group.visible = !far; if (!far) c.update(dt, cam);
        if (ballS.holder === a) { // top köpeğin ağzında
          c.group.updateMatrixWorld(true); c.b.head.localToWorld(mouth.set(0, -0.075, 0.17)); bp.copy(mouth); ball.v.set(0, 0, 0); ball.cool = 0.4; ball.held = true;
        }
      }
      if (ball.held && !ballS.holder) { ball.held = false; const c = list.find((q) => q.kind === "dog").agent; bp.y = Math.max(bp.y, street.ground(bp.x, bp.z) + ball.r); ball.v.set(Math.sin(c.yaw) * 0.5, -0.4, Math.cos(c.yaw) * 0.5); }
      out.flock.update(dt, out); pigeons.sync(out.flock.birds, street.ground);
      for (const e of events) { const v = volume(e, cam) * (e.who && e.who.indoor === outside ? 0.25 : 1); if (v > 0.03 && sfx[e.type]) sfx[e.type](v, e.who ? LOOKS[e.who.name].voice : 1); } events.length = 0;
      const food = out.bowl.food, fy = Math.max(0.001, food * 0.42); if (fy !== foodY) { street.food.scale.y = foodY = fy; street.food.visible = food > 0.01; }
      for (const h of hearts) if (h.t < 1.5) { h.t += dt; h.s.position.set(h.p.x + Math.sin(h.t * 5) * 0.03, h.p.y + h.t * 0.32, h.p.z); h.s.scale.setScalar(0.085 * Math.min(1, h.t * 6)); h.s.material.opacity = clamp((1.5 - h.t) * 1.6, 0, 1); if (h.t >= 1.5) h.s.visible = false; }
      for (const c of cans) { c.t += dt; if (c.t < 0) continue; c.m.visible = true; const floor = street.ground(c.p.x, c.p.z) + 0.033; c.v.y -= 9.8 * dt; c.p.addScaledVector(c.v, dt); if (c.p.y < floor) { c.p.y = floor; c.v.y = c.v.y < -0.7 ? -c.v.y * 0.35 : 0; c.v.x *= Math.exp(-dt * 1.6); c.v.z *= Math.exp(-dt * 1.6); } c.roll += Math.hypot(c.v.x, c.v.z) * dt / 0.033; c.a = Math.atan2(c.v.x, c.v.z); c.m.position.copy(c.p); c.m.rotation.set(c.roll, c.a, Math.PI / 2, "YXZ"); if (c.p.z > 14.1) { c.p.z = 14.1; c.v.z = 0; } }
    },
  };
  return api;
}
