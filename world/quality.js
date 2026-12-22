// Kalite kademesi ve ekran sonrası efekt. Kademe cihaza göre seçilir; kare süresi uzarsa kendiliğinden düşer.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

const LEVELS = [
  { name: "Düşük", dpr: 1, bloom: false, grass: 0, leaves: 0.55, mirror: false, fur: 0 },
  { name: "Orta", dpr: 1.1, bloom: false, grass: 5000, leaves: 0.8, mirror: true, fur: 3 },
  { name: "Yüksek", dpr: 1.5, bloom: true, grass: 14000, leaves: 1, mirror: true, fur: 7 },
];

export function detectLevel(renderer, isTouch) {
  const q = new URLSearchParams(location.search).get("q");
  if (q !== null && LEVELS[+q]) return +q;
  const gl = renderer.getContext(), ext = gl.getExtension("WEBGL_debug_renderer_info");
  const gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).toLowerCase();
  if (/swiftshader|llvmpipe|basic render|software/.test(gpu)) return 0;
  if (isTouch) return (navigator.hardwareConcurrency || 4) >= 8 && (navigator.deviceMemory || 4) >= 6 ? 1 : 0;
  if (/intel/.test(gpu) && !/arc/.test(gpu)) return 1;
  if (/radeon\(tm\) graphics|radeon graphics|vega \d+ /.test(gpu)) return 1; // işlemciye tümleşik AMD
  return (navigator.hardwareConcurrency || 4) >= 4 ? 2 : 1;
}

export class Quality {
  constructor(renderer, scene, camera, isTouch) {
    Object.assign(this, { renderer, scene, camera });
    this.level = detectLevel(renderer, isTouch);
    this.set = { ...LEVELS[this.level] };
    this.dpr = Math.min(window.devicePixelRatio || 1, this.set.dpr);
    this.onDrop = () => {};
    this.acc = 0; this.frames = 0; this.slow = 0;
    renderer.setPixelRatio(this.dpr);
    if (this.set.bloom) this.initBloom();
  }
  initBloom() {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.24, 0.5, 0.85);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }
  resize(w, h) {
    this.renderer.setSize(w, h);
    if (this.composer) { this.composer.setPixelRatio(this.dpr); this.composer.setSize(w, h); this.bloom.setSize(w * this.dpr / 2, h * this.dpr / 2); }
  }
  /** Bütün gölgelendiricileri paralel derletir; gerçekte çizilecek hedefin renk ayarıyla. */
  async compile() {
    const r = this.renderer; r.debug.checkShaderErrors = new URLSearchParams(location.search).has("debug");
    if (this.composer) r.setRenderTarget(this.composer.renderTarget1);
    const done = r.compileAsync(this.scene, this.camera); r.setRenderTarget(null);
    await Promise.race([done, new Promise((q) => setTimeout(q, 20000))]);
  }
  render() { if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera); }
  /** Üst üste iki yavaş ölçümde bir basamak iner; yukarı çıkmaz (gidip gelme takılma yaratır). */
  sample(dt) {
    if (dt > 0.25) return;
    this.acc += dt; this.frames++;
    if (this.acc < 1.5) return;
    const ms = this.acc / this.frames * 1000; this.acc = 0; this.frames = 0;
    this.slow = ms > 23 ? this.slow + 1 : 0;
    if (this.slow >= 2) { this.slow = 0; this.drop(); }
  }
  drop() {
    const s = this.set;
    if (this.composer && this.bloom.enabled) this.bloom.enabled = s.bloom = false; // composer kalır: kaldırmak her şeyi yeniden derletir
    else if (s.grass > 3000 || s.fur) { s.grass = Math.min(s.grass, 3000); s.fur = 0; }
    else if (this.dpr > 1) { this.dpr = Math.max(1, this.dpr - 0.25); this.renderer.setPixelRatio(this.dpr); }
    else if (s.mirror) s.mirror = false;
    else if (s.grass) s.grass = 0;
    else if (this.dpr > 0.7) { this.dpr -= 0.15; this.renderer.setPixelRatio(this.dpr); }
    else return;
    this.onDrop(s);
  }
}
