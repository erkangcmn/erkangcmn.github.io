// Salonun ölçüleri ve makinelerin ortak profili. Birim metre; makinenin yerel ekseni: x genişlik, y yukarı, z öne.
import * as THREE from "three";

export const ROOM_X = 6.9;      // salonun yarı genişliği (yan duvarlar x = ±ROOM_X)
export const ROOM_H = 4;
export const BACK_Z = -0.8;     // arka duvar
export const FRONT_Z = 11.2;    // ön cephe (vitrin) duvarı
export const RIGHT_RUN = 4;     // sağ duvara dizilen makine sayısı; kalanlar arka duvara
export const SPACING = 1.35;

/** Gövdenin yan kesiti [z, y]; ön kenarlar F çerçevelerini verir (jeton kapısı, panel, ekran, tabela). */
export const PROFILE: [number, number][] = [[-0.42, 0], [0.24, 0], [0.24, 0.86], [0.50, 0.94], [0.50, 1.03], [0.26, 1.10], [0.12, 1.56], [0.22, 1.58], [0.22, 1.84], [-0.28, 1.84], [-0.42, 1.62]];
export const BODY_W = 0.70, SIDE_T = 0.035, INNER_W = BODY_W - 2 * SIDE_T;
export const SCREEN = { w: 0.46, h: 0.345, cy: 0.03 };
// Kontrol panelinin yerel ölçüleri: x −0,315…0,315, y −0,125…0,125
export const CTRL = {
  stick: [-0.17, 0.0], start: [0.245, 0.075],
  buttons: [[-0.02, 0.03], [0.055, 0.042], [0.13, 0.042], [-0.02, -0.04], [0.055, -0.028], [0.13, -0.028]],
};

/** i. makinenin yeri: sağ duvarda önden arkaya, köşeden sonra arka duvarda sağdan sola. */
export function slotFor(i: number) {
  if (i < RIGHT_RUN) return { x: ROOM_X - 0.47, z: 1.25 + (RIGHT_RUN - 1 - i) * SPACING, ry: -Math.PI / 2 };
  return { x: 4.85 - (i - RIGHT_RUN) * SPACING, z: 0, ry: 0 };
}

export interface EdgeFrame { L: number; q: THREE.Quaternion; n: THREE.Vector3; at(t: number, off?: number): THREE.Vector3; mat(t: number, off?: number): THREE.Matrix4 }
/** Profil kenarına (P[i]→P[i+1]) hizalı çerçeve: yerel x = genişlik, y = kenar yönü, z = dış normal. */
export function edgeFrame(i: number): EdgeFrame {
  const p1 = PROFILE[i], p2 = PROFILE[i + 1], dz = p2[0] - p1[0], dy = p2[1] - p1[1], L = Math.hypot(dz, dy);
  const V = THREE.Vector3, yA = new V(0, dy / L, dz / L), n = new V(0, -dz / L, dy / L);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V(1, 0, 0), yA, n));
  const at = (t: number, off = 0) => new V(0, p1[1] + dy * t, p1[0] + dz * t).addScaledVector(n, off);
  return { L, q, n, at, mat: (t, off = 0) => new THREE.Matrix4().compose(at(t, off), q, new V(1, 1, 1)) };
}
export const F = { front: edgeFrame(1), under: edgeFrame(2), lip: edgeFrame(3), panel: edgeFrame(4), screen: edgeFrame(5), marquee: edgeFrame(7) };

/** main.js'teki PROJECTS kaydının salonu ilgilendiren alanları. */
export interface Project { name: string; scene: string; paint: string; trim: "chrome" | "yellow" | "black"; c1: string; c2: string; scr: string; secret?: boolean; arcade?: boolean; corner?: string }
