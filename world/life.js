// Dünyadaki canlılık: kedilerin ve köpeğin davranışları, güvercinler, mama kabı, gazoz otomatı, sesler.
import * as THREE from "three";
import { Creature, Pigeons } from "./animals.js";
import { clamp, damp, lin, mkCanvas, mkTex, TAU } from "./core.js";
import { FACE } from "./street.js";

/** Sound: ana sayfadaki WebAudio nesnesi (tone / noise / ctx / master). Uzaklığa göre kısılır. */
function sounds(Sound) {
  const S = {
    meow(v = 1, p = 1) { Sound.tone(520 * p, 0, 0.18, "sawtooth", 0.018 * v, 820 * p); Sound.tone(820 * p, 0.17, 0.34, "sawtooth", 0.02 * v, 430 * p); Sound.tone(1640 * p, 0.17, 0.3, "sine", 0.012 * v, 880 * p); },
    purr(v = 1) { for (let i = 0; i < 34; i++) Sound.noise(i * 0.043 + (i > 16 ? 0.12 : 0), 0.035, 0.11 * v, i > 16 ? 150 : 190, 1.2, "lowpass"); },
    bark(v = 1) { for (const a of [0, 0.24]) { Sound.tone(310, a, 0.13, "sawtooth", 0.05 * v, 130); Sound.noise(a, 0.1, 0.07 * v, 700, 0.8); } },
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

export function buildLife({ scene, street, quality, Sound, std, toast, reduceMotion }) {
  const sfx = sounds(Sound), fur = quality.set.fur, list = [];
  const spawn = (o, home) => {
    const c = new Creature({ fur, ...o }); c.home = home; c.at = 0; c.state = "rest"; c.timer = 2 + Math.random() * 5; c.follow = 0; c.indoor = !!o.indoor; c.pose = o.pose || "sit";
    c.group.position.set(home[0][0], 0, home[0][1]); c.group.rotation.y = o.ry || 0; scene.add(c.group);
    c.hit.userData.act = { type: "animal", range: 3.4, label: `${c.name} · sev`, color: "#ffb0c8", creature: c }; list.push(c); return c;
  };
  const tekir = spawn({ name: "Tekir", coatName: "tekir", ry: 0.5 }, [[-6.6, 13], [-2.6, 12.9], [2.7, 13], [7.6, 13.1], [-7.2, 12.7]]);
  const pamuk = spawn({ name: "Pamuk", coatName: "pamuk", eye: "amber", ry: Math.PI, scale: 0.96 }, [[1.7, 26.2], [1.2, 29.4], [7.4, 29.4], [7.4, 41.5], [7.4, 29.4], [1.2, 29.4]]);
  const sarman = spawn({ name: "Sarman", coatName: "sarman", eye: "amber", ry: 0.7, scale: 1.05, indoor: true, pose: "sleep" }, [[-2.9, 9.2], [-1.4, 6.8], [1.6, 7.6], [2.6, 9.3], [-3.3, 7.6]]);
  const comar = spawn({ kind: "dog", name: "Çomar", coatName: "comar", ry: 2.6, pose: "lie" }, [[-2.6, 28.3], [-5.4, 28.2], [-7.4, 29.4], [-7.4, 41.5], [-7.4, 29.4]]);
  const pigeons = new Pigeons(quality.level ? 14 : 8, 5.2, 24, 1.6, -0.02); scene.add(pigeons.group);

  // kalpler
  const [hc, hx] = mkCanvas(64, 64); hx.fillStyle = "#ff4f7a"; hx.beginPath(); hx.moveTo(32, 56); hx.bezierCurveTo(-8, 28, 10, 2, 32, 20); hx.bezierCurveTo(54, 2, 72, 28, 32, 56); hx.fill();
  const heartT = mkTex(hc), hearts = Array.from({ length: 10 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartT, transparent: true, depthWrite: false, toneMapped: false })); s.visible = false; scene.add(s); return { s, t: 9 }; }); let hi = 0;
  const heart = (p) => { const h = hearts[hi++ % hearts.length]; h.t = 0; h.p = p.clone().add(new THREE.Vector3(Math.random() * 0.24 - 0.12, 0, Math.random() * 0.24 - 0.12)); h.s.visible = true; };

  // gazoz kutuları
  const canG = new THREE.CylinderGeometry(0.033, 0.033, 0.115, 16), cans = [], CC = ["#2ea043", "#f0b429", "#e5484d", "#3e8ed0"];
  let food = 0;
  const volume = (p, cam) => clamp(1.3 - Math.hypot(p.x - cam.x, p.z - cam.z) / 16, 0, 1);
  const headPos = new THREE.Vector3();

  function pet(c) {
    c.follow = c.kind === "dog" ? 26 : 18; c.happy = 3; c.state = "petted"; c.timer = 2.8; c.wag = 1; c.speed = 0; c.pose = c.kind === "dog" ? "sit" : c.pose === "sleep" ? "lie" : "sit";
    c.b.head.getWorldPosition(headPos); headPos.y += 0.12 * (c.kind === "dog" ? 1.6 : 1); for (let i = 0; i < 4; i++) setTimeout(() => heart(headPos), i * 220);
    if (c.kind === "dog") { sfx.bark(0.7); toast(`${c.name} kuyruk sallıyor, peşinden gelecek`); }
    else { sfx.meow(1, c === pamuk ? 1.15 : c === sarman ? 0.9 : 1); setTimeout(() => sfx.purr(), 500); toast(c.indoor ? `${c.name} mırlıyor` : `${c.name} mırlıyor, peşine takıldı`); }
  }
  function fillBowl() {
    const full = food > 0.3; if (!full) { food = 1; sfx.kibble(); }
    toast(full ? "Kap zaten dolu, kedileri çağırdın" : "Mama kabı doldu, kediler kokuyu aldı");
    [tekir, pamuk].forEach((c, i) => { c.state = "toBowl"; c.side = i ? 0.42 : -0.36; c.follow = 0; c.route = c === pamuk && c.group.position.z > 26 ? [[1, 26], [0.3, 21], [0.3, 13.4]] : []; setTimeout(() => sfx.meow(volume(c.group.position, lastCam), i ? 1.15 : 1), 400 + i * 600); });
  }
  function vend(drop) {
    sfx.can(); toast("Buz gibi gazoz, afiyet olsun");
    const col = CC[(Math.random() * 4) | 0], m = cans.length >= 6 ? cans.shift().m : new THREE.Mesh(canG, std({ metalness: 0.55, roughness: 0.3, envMapIntensity: 1.2 })); m.material.color.copy(lin(col)); scene.add(m); m.visible = false;
    cans.push({ m, t: -0.45, p: drop.clone(), v: new THREE.Vector3(Math.random() * 0.8 - 0.7, 0.4, 0.75 + Math.random() * 0.4), roll: 0, a: 0 });
  }

  /* davranış */
  const push = (c) => { // engellerin içine girmesin
    const p = c.group.position, R = c.kind === "dog" ? 0.25 : 0.12;
    if (c.indoor) { p.x = clamp(p.x, -4.6, 5); p.z = clamp(p.z, 1.8, 10.6); return; }
    p.z = clamp(p.z, FACE + 0.25, 45.6); p.x = clamp(p.x, -31, 31);
    for (const [x, z, r] of street.circles) { const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), m = r * 0.75 + R; if (d < m && d > 1e-4) { p.x = x + dx / d * m; p.z = z + dz / d * m; } }
    for (const [a, b, e, f] of street.boxes) if (p.x > a - R && p.x < b + R && p.z > e - R && p.z < f + R) { const q = [p.x - a + R, b + R - p.x, p.z - e + R, f + R - p.z], m = Math.min(...q), k = q.indexOf(m); if (k === 0) p.x = a - R; else if (k === 1) p.x = b + R; else if (k === 2) p.z = e - R; else p.z = f + R; }
  };
  function think(c, dt, cam, outside) {
    const p = c.group.position, dog = c.kind === "dog", v = dog ? 0.95 : 0.55; c.timer -= dt;
    const dx = cam.x - p.x, dz = cam.z - p.z, d = Math.hypot(dx, dz);
    if (c.follow > 0) c.follow -= dt;
    if (c.state === "petted") { c.speed = damp(c.speed, 0, 8, dt); if (c.timer < 0) { c.state = c.side && food > 0 ? "toBowl" : "rest"; c.timer = 1; c.wag = dog ? 0.5 : 0; } return; }
    if (c.state === "toBowl") {
      if (food <= 0) { c.state = "rest"; c.timer = 1; return; }
      if (c.route.length) { if (c.goTo(...c.route[0], 1.5, dt, 0.5)) c.route.shift(); return; }
      const bx = street.bowl.x + c.side, bz = street.bowl.z + 0.12;
      if (c.goTo(bx, bz, 1.1, dt, 0.09)) { c.state = "eat"; c.timer = 9; } return;
    }
    if (c.state === "eat") {
      c.speed = 0; c.pose = "eat"; const a = Math.atan2(street.bowl.x - p.x, street.bowl.z - p.z); c.group.rotation.y += Math.atan2(Math.sin(a - c.group.rotation.y), Math.cos(a - c.group.rotation.y)) * Math.min(1, dt * 5);
      food = Math.max(0, food - dt * 0.055); if (food <= 0 || c.timer < 0) { c.state = "rest"; c.pose = "sit"; c.timer = 6; c.happy = 3; } return;
    }
    // köpek topu kovalar
    if (dog && c.state !== "petted") { const b = street.ball, q = b.mesh.position; if (b.v.lengthSq() > 1.5 && Math.hypot(q.x - p.x, q.z - p.z) < 13) c.chase = 4; if (c.chase > 0) { c.chase -= dt; c.wag = 1; if (c.goTo(q.x, q.z, 3, dt, 0.75)) c.chase = 0; if (c.chase <= 0) { c.timer = 3; c.state = "rest"; c.pose = "sit"; if (Math.random() < 0.7) sfx.bark(volume(p, cam)); } return; } }
    if (c.follow > 0 && (c.indoor ? !outside : outside)) { // sevilen hayvan bir süre peşinden gelir
      if (d > (dog ? 1.9 : 1.3)) { c.goTo(cam.x, cam.z, d > 4 ? (dog ? 3.2 : 2.4) : dog ? 1.5 : 1.05, dt, dog ? 1.5 : 1); c.state = "rest"; c.timer = 2.5; }
      else { c.speed = damp(c.speed, 0, 8, dt); if (c.speed < 0.03) { c.speed = 0; c.pose = "sit"; } }
      return;
    }
    if (c.state === "rest") {
      c.speed = damp(c.speed, 0, 8, dt); if (c.speed < 0.03) c.speed = 0;
      if (c.timer < 0) { const r = Math.random(); if (r < 0.45 && !reduceMotion) { c.state = "walk"; c.at = (c.at + 1) % c.home.length; } else { c.pose = r < 0.6 ? "stretch" : r < 0.8 ? "sit" : c.indoor || r > 0.93 ? "sleep" : "lie"; c.timer = c.pose === "stretch" ? 2 : 6 + Math.random() * 9; } }
    } else if (c.goTo(...c.home[c.at], v, dt, 0.25)) { c.state = "rest"; c.pose = Math.random() < 0.7 ? "sit" : "lie"; c.timer = 5 + Math.random() * 8; c.wag = 0; }
  }
  const lastCam = new THREE.Vector3(), near = [], walkers = []; let foodY = -1;
  return {
    list, sfx, pigeons, pet, fillBowl, vend, hits: list.map((c) => c.hit), walkers,
    update(dt, t, cam, outside, playerZ) {
      lastCam.copy(cam); walkers.length = 0; walkers.push({ x: cam.x, z: cam.z, player: true }); near.length = 0; near.push({ x: cam.x, z: cam.z, r: 2.1 });
      for (const c of list) {
        const far = c.indoor ? outside && cam.z > 22 : !outside && cam.z < 4;
        think(c, dt, cam, outside); push(c); const p = c.group.position; if (!c.indoor) { walkers.push({ x: p.x, z: p.z }); near.push({ x: p.x, z: p.z, r: 0.9 }); p.y = damp(p.y, street.ground(p.x, p.z) - (c.kind === "dog" ? 0.02 : 0.01), 14, dt); }
        c.group.visible = !far; if (!far) c.update(dt, cam);
      }
      if (pigeons.update(dt, t, near)) sfx.flap(volume({ x: pigeons.cx, z: pigeons.cz }, cam));
      const fy = Math.max(0.001, food * 0.42); if (fy !== foodY) { street.food.scale.y = foodY = fy; street.food.visible = food > 0.01; }
      for (const h of hearts) if (h.t < 1.5) { h.t += dt; h.s.position.set(h.p.x + Math.sin(h.t * 5) * 0.03, h.p.y + h.t * 0.32, h.p.z); h.s.scale.setScalar(0.085 * Math.min(1, h.t * 6)); h.s.material.opacity = clamp((1.5 - h.t) * 1.6, 0, 1); if (h.t >= 1.5) h.s.visible = false; }
      for (const c of cans) { c.t += dt; if (c.t < 0) continue; c.m.visible = true; const floor = street.ground(c.p.x, c.p.z) + 0.033; c.v.y -= 9.8 * dt; c.p.addScaledVector(c.v, dt); if (c.p.y < floor) { c.p.y = floor; c.v.y = c.v.y < -0.7 ? -c.v.y * 0.35 : 0; c.v.x *= Math.exp(-dt * 1.6); c.v.z *= Math.exp(-dt * 1.6); } c.roll += Math.hypot(c.v.x, c.v.z) * dt / 0.033; c.a = Math.atan2(c.v.x, c.v.z); c.m.position.copy(c.p); c.m.rotation.set(c.roll, c.a, Math.PI / 2, "YXZ"); if (c.p.z > 14.1) { c.p.z = 14.1; c.v.z = 0; } }
    },
  };
}
