// Uçuş kamerası: arkadan izleyen ve binicinin gözünden bakan iki görünüm, aralarında yumuşak geçiş.
import * as THREE from "three";
import { clamp, damp, lerp, penetration, smooth, wrap, type Contact, type FlightState, type FlightWorld } from "./physics";

export type View = "chase" | "rider" | "stand";
export function createFlightCamera(camera: THREE.PerspectiveCamera, w: FlightWorld, calm: boolean) {
  const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), look = new THREE.Vector3(), fromPos = new THREE.Vector3(), fromQuat = new THREE.Quaternion(), body = new THREE.Vector3(), m = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0), e = new THREE.Euler(0, 0, 0, "YXZ"), saddle = new THREE.Vector3(), sum = new THREE.Vector3(), hit: Contact = { nx: 0, ny: 0, nz: 0, depth: 0 };
  const standPos = new THREE.Vector3(), standLook = new THREE.Vector3(), zq = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
  let view: View = "chase", yaw = 0, pitch = 0, roll = 0, t = 1, dur = 1, fromFov = 60, baseFov = 60, dist = 12, high = 4, shake = 0, clockT = 0, pull = 1, gap = 0;
  const clear = (x: number, y: number, z: number) => { for (let i = 0; i < w.colliders.length; i++) if (penetration(w.colliders[i], x, y, z, 0.7, hit) > 0) return false; return true; };
  return {
    get view() { return view; },
    /** size: ejderhanın boyu; kamera uzaklığı buna göre seçilir. */
    begin(size: number, s: FlightState) { baseFov = camera.fov; fromFov = camera.fov; dist = clamp(size * 1.05 + 3, 10, 21); high = clamp(size * 0.3 + 1, 3, 6.2); yaw = s.yaw; pitch = 0; roll = 0; body.set(s.x, s.y, s.z); },
    get baseFov() { return baseFov; },
    setStand(p: THREE.Vector3, l: THREE.Vector3) { standPos.copy(p); standLook.copy(l); },
    to(v: View, seconds: number) { view = v; t = 0; dur = Math.max(0.001, seconds); fromPos.copy(camera.position).sub(body); fromQuat.copy(camera.quaternion); fromFov = camera.fov; if (v === "chase") { yaw = Math.atan2(body.x - camera.position.x, body.z - camera.position.z); } },
    kick(k: number) { if (!calm) shake = Math.min(1, shake + k); },
    update(dt: number, s: FlightState, seat: THREE.Object3D, aspect: number) {
      clockT += dt; body.set(s.x, s.y, s.z); t = Math.min(1, t + dt / dur); const k = smooth(t), fast = clamp((s.speed - 24) / 40, 0, 1);
      yaw += wrap(s.yaw - yaw) * damp(3.4, dt); pitch += (s.pitch - pitch) * damp(3, dt); roll += (s.roll - roll) * damp(3.6, dt);
      let fov = aspect < 0.85 ? 72 : aspect > 1.9 ? 56 : 62;
      if (view === "chase") {
        gap += (fast * (calm ? 1 : 3) - gap) * damp(2, dt);
        const cp = Math.cos(pitch * 0.75), sp = Math.sin(pitch * 0.75), d = (dist + gap) * (aspect < 0.85 ? 1.28 : 1), dx = -Math.sin(yaw) * cp * d, dz = -Math.cos(yaw) * cp * d, dy = -sp * d + high;
        // gövdeden kameraya doğru ilerle, engele değmeden dur
        let free = 1; for (let i = 3; i <= 10; i++) { const q = i / 10; if (!clear(s.x + dx * q, s.y + dy * q, s.z + dz * q)) { free = Math.max(0.42, (i - 1) / 10); break; } }
        pull += (free - pull) * damp(free < pull ? 14 : 2.5, dt);
        pos.set(s.x + dx * pull, s.y + dy * pull, s.z + dz * pull);
        const g = w.ground(pos.x, pos.z), floor = Math.max(g.y, w.waterY) + 1.5; if (pos.y < floor) pos.y = floor;
        const lead = clamp(wrap(s.aimYaw - s.yaw), -1, 1) * 0.3, ly = s.yaw + lead, lp = Math.cos(s.pitch) * 14;
        look.set(s.x + Math.sin(ly) * lp, s.y + high * 0.42 + Math.sin(s.pitch) * 14, s.z + Math.cos(ly) * lp);
        m.lookAt(pos, look, up); quat.setFromRotationMatrix(m); if (!calm) quat.multiply(zq.setFromAxisAngle(Z, -roll * 0.28));
        fov += calm ? 0 : fast * 13 + (s.boosting ? 4 : 0);
      } else if (view === "rider") {
        seat.updateWorldMatrix(true, false); saddle.setFromMatrixPosition(seat.matrixWorld); pos.copy(saddle);
        // three kamerası -z'ye bakar: +z ileri için yarım tur
        e.set(s.pitch * 0.85 - 0.05, s.yaw + Math.PI + clamp(wrap(s.aimYaw - s.yaw), -1, 1) * 0.35, calm ? 0 : -s.roll * 0.62); quat.setFromEuler(e);
        fov += 8 + (calm ? 0 : fast * 10);
      } else { pos.copy(standPos); m.lookAt(pos, standLook, up); quat.setFromRotationMatrix(m); fov = baseFov; }
      if (k < 1) { pos.lerp(sum.copy(fromPos).add(body), 1 - k); quat.slerp(fromQuat, 1 - k); fov = lerp(fov, fromFov, 1 - k); }
      camera.position.copy(pos); camera.quaternion.copy(quat);
      shake *= Math.exp(-4 * dt); const a = calm ? 0 : shake * 0.55 + (s.boosting ? fast * 0.035 : 0);
      if (a > 0.001) { camera.position.x += Math.sin(clockT * 41) * a; camera.position.y += Math.sin(clockT * 53 + 1) * a; camera.position.z += Math.sin(clockT * 47 + 2) * a; }
      const next = lerp(camera.fov, fov, k < 1 ? 1 : damp(4, dt)); if (Math.abs(next - camera.fov) > 0.01) { camera.fov = next; camera.updateProjectionMatrix(); }
      camera.updateMatrixWorld();
    },
    end() { camera.fov = baseFov; camera.updateProjectionMatrix(); },
  };
}
