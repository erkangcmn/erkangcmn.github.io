// Dünyanın ortak sözleşmesi: koordinatlar, ışık ve parçalar arası arayüzler. Birim metre, y yukarı.
// Salon Üsküdar kıyısında: +x Boğaz'a (batı, gün batımı), +z kuzeye bakar.
import * as THREE from "three";

export const WATER_Y = -1.2;
/** Sokak ajanının alanı; Boğaz ajanı bu dikdörtgenin içine hiçbir şey koymaz. */
export const STREET_RECT = { x0: -62, x1: 34, z0: -14, z1: 74 };
/** Sahil meydanı: zemin y=0. Sokağın doğu-batı yolu (z 14.4–22.4) x=34'te buraya açılır. */
export const QUAY = { x0: 34, x1: 56, z0: 0, z1: 52 };
/** Ahşap iskele: üst yüzey y=0.35. */
export const PIER = { x0: 56, x1: 92, z0: 15, z1: 21, y: 0.35 };
/** Ejderhanın yattığı yer; burnu sokağa (-x) ve hafif güneye bakar. */
export const DRAGON_HOME = { x: 45, y: 0, z: 37, yaw: -Math.PI / 2 - 0.35 };
export const FAR_SHORE_X = 620;
export const MAIDEN_TOWER = { x: 190, z: -130 };
/** Köprü x ekseni boyunca uzanır; uçarken altından geçilir. */
export const BRIDGE = { z: 330, deckY: 46, towerH: 105 };
export const HALL_BEACON = { x: 0, y: 14, z: 6 };
export const FLIGHT_BOUNDS = { x0: -260, x1: 760, z0: -620, z1: 620, yMax: 230 };

/** Güneşe doğru birim vektör: Boğaz'ın üstünde, karşı kıyının hemen üzerinde. */
export const SUN_DIR = new THREE.Vector3(0.93, 0.15, -0.33).normalize();
export const PALETTE = { sun: 0xffa463, skyTop: 0x27345f, horizon: 0xf0926a, fog: 0x8a6f86, ambientSky: 0x7788c4, ambientGround: 0x3a2b30 };

export interface FrameCtx { dt: number; t: number; camera: THREE.PerspectiveCamera; player: THREE.Vector3; reduceMotion: boolean }
export interface QualitySet { level: 0 | 1 | 2; /** Görüş mesafesi çarpanı 0..1; verilmezse 1. */ detail?: number }
/** x,z noktasındaki zemin yüksekliği ve suyun üstünde olup olmadığı. */
export type GroundFn = (x: number, z: number) => { y: number; water: boolean };
export interface Solid { kind: "box"; x0: number; x1: number; z0: number; z1: number; y0?: number; y1?: number }
export interface SolidCircle { kind: "circle"; x: number; z: number; r: number; y0?: number; y1?: number }
export type Collider = Solid | SolidCircle;

export interface Bosphorus {
  root: THREE.Group;
  /** Yürüyen oyuncu için sahil ve iskeledeki engeller. */
  colliders: Collider[];
  /** Uçarken çarpılacak yüksek yapılar (köprü ayakları, kuleler, tepeler). */
  flightColliders: Collider[];
  ground: GroundFn;
  update(ctx: FrameCtx): void;
  setQuality(q: QualitySet): void;
}
export interface FlightPose { speed: number; pitch: number; roll: number; yawRate: number; flap: number; boost: boolean }
export interface Dragon {
  root: THREE.Group;
  /** Binicinin göz noktası (sırt, boynun gerisi). */
  saddle: THREE.Object3D;
  hit: THREE.Object3D;
  state: "sleep" | "idle" | "curious" | "petted" | "mounted" | "flying" | "landing";
  pet(): void;
  setState(s: Dragon["state"]): void;
  /** Uçuş sırasında kanat, kuyruk ve boyun buna göre canlanır; konum ve dönüşü uçuş modülü verir. */
  setPose(p: FlightPose): void;
  breatheFire(): void;
  update(ctx: FrameCtx): void;
  setQuality(q: QualitySet): void;
}
