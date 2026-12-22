// Poly Haven (CC0) dokuları: public/assets3d. Her doku bir kez yüklenir.
import * as THREE from "three";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";

export type Surface = "brick" | "plaster" | "asphalt" | "cobble" | "planks" | "roof" | "rock" | "leather" | "carpet" | "concrete" | "grass";
export interface SurfaceMaps { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture; aoMap: THREE.Texture }
const loader = new THREE.TextureLoader(), cache = new Map<string, THREE.Texture>();
function tex(name: string, srgb: boolean) {
  let t = cache.get(name);
  if (!t) {
    t = loader.load(`${import.meta.env.BASE_URL}assets3d/${name}.webp`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    cache.set(name, t);
  }
  return t;
}
/** ARM dokusu: R = ortam gölgesi, G = pürüz, B = metal (three aynı kanalları okur). Tekrar için geometri uv'sini ölçekleyin. */
export function surface(name: Surface): SurfaceMaps {
  const arm = tex(`${name}_arm`, false);
  return { map: tex(`${name}_color`, true), normalMap: tex(`${name}_normal`, false), roughnessMap: arm, aoMap: arm };
}
export async function loadSky(): Promise<THREE.DataTexture> {
  const t = await new RGBELoader().loadAsync(`${import.meta.env.BASE_URL}assets3d/sky_1k.hdr`);
  t.mapping = THREE.EquirectangularReflectionMapping; return t;
}
