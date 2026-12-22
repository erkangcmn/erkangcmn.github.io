// Kapalı kanat pozu: dirsek geride, bilek omzun üstünde, parmaklar gövde boyunca geriye toplanır.
// Zar bu pozda ayrıca biçimlendirildiği için kemik matrisleri burada bir kez çözülür.
import * as THREE from "three";
import { BONES, ID, WING } from "./anatomy";
import type { V3 } from "./field";

const vec = (p: ArrayLike<number>) => new THREE.Vector3(p[0], p[1], p[2]), sub = (a: V3, b: V3) => vec(a).sub(vec(b));
const mA = new THREE.Matrix4(), mB = new THREE.Matrix4(), bx = new THREE.Vector3(), by = new THREE.Vector3(), bz = new THREE.Vector3();
const basis = (m: THREE.Matrix4, d: THREE.Vector3, n: THREE.Vector3) => { bx.copy(d).normalize(); bz.crossVectors(bx, n).normalize(); by.crossVectors(bz, bx); return m.makeBasis(bx, by, bz); };
/** (d0,n0) çiftini (d1,n1) çiftine götüren dönüş. */
export const align = (out: THREE.Quaternion, d0: THREE.Vector3, n0: THREE.Vector3, d1: THREE.Vector3, n1: THREE.Vector3) => out.setFromRotationMatrix(basis(mB, d1, n1).multiply(basis(mA, d0, n0).transpose()));

export interface FoldJoint { bone: number; fold: THREE.Quaternion; kind: number; finger: number }
export const FOLD: FoldJoint[] = [];
const Q = new Map<number, THREE.Quaternion>(), O = new Map<number, THREE.Vector3>(), id = new THREE.Quaternion();
const put = (name: string, d0: THREE.Vector3, d1: V3, n1: V3, kind: number, finger: number) => {
  const b = ID[name + "L"], p = BONES[b].parent, pq = Q.get(p) ?? id, q = align(new THREE.Quaternion(), d0, new THREE.Vector3(0, 1, 0), vec(d1), vec(n1));
  const o = vec(BONES[b].p).sub(vec(BONES[p].p)).applyQuaternion(pq).add(O.get(p) ?? vec(BONES[p].p)); Q.set(b, q); O.set(b, o); FOLD.push({ bone: b, fold: pq.clone().invert().multiply(q), kind, finger });
};
put("wu", sub(WING.e, WING.s), [0.34, 0.12, -1], [1, 0.5, 0.35], 0, 0); put("wl", sub(WING.w, WING.e), [0.03, 0.3, 1], [1, 0.05, -0.05], 1, 0);
WING.f.forEach((f, i) => { put(`w${i}a`, sub(f.m, WING.w), [0.035 - i * 0.025, -0.36 + i * 0.04, -1], [1, 0.1, 0], 2, i); put(`w${i}b`, sub(f.t, f.m), [-0.1 - i * 0.015, -0.52 + i * 0.05, -1], [1, 0.12, -0.1], 3, i); });

const t = new THREE.Vector3(), s = new THREE.Vector3();
/** Bağlanma pozundaki noktayı, kanat kapalıyken deri bağının götüreceği yere taşır (göğüs sabit). */
export function skinFolded(p: V3, w: number[]): V3 {
  let sum = 0; s.set(0, 0, 0);
  for (let i = 0; i < w.length; i += 2) { const k = w[i + 1]; if (k <= 0) continue; sum += k; const q = Q.get(w[i]); t.set(p[0], p[1], p[2]); if (q) { const b = BONES[w[i]].p, o = O.get(w[i])!; t.x -= b[0]; t.y -= b[1]; t.z -= b[2]; t.applyQuaternion(q).add(o); } s.addScaledVector(t, k); }
  s.divideScalar(sum || 1); return [s.x, s.y, s.z];
}
