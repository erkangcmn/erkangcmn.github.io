// Kalite kademesi ve ekran sonrası efekt. Kademe cihaza göre seçilir; kare süresi uzarsa kendiliğinden düşer.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

// detail: açık havadaki görüş mesafesi çarpanı (şehir, ağaçlar, anıtlar ve trafik ne kadar uzaktan çizilir).
const LEVELS = [
  { name: "Düşük", dpr: 1, bloom: false, grass: 0, leaves: 0.55, mirror: false, fur: 0, detail: 0.5 },
  { name: "Orta", dpr: 1.1, bloom: false, grass: 5000, leaves: 0.8, mirror: true, fur: 3, detail: 0.78 },
  { name: "Yüksek", dpr: 1.4, bloom: true, grass: 14000, leaves: 1, mirror: true, fur: 7, detail: 1 },
];

// Tarayıcının ekran kartı yerine işlemciyle çizdiği durumlar: her şey on kat yavaş olur.
const SOFT = /swiftshader|llvmpipe|basic render|software|warp/;
let soft;
/** Renderer kurulmadan da sorulabilir: küçük bir deneme bağlamı açıp kapatır, sonucu saklar. */
export function isSoftwareGPU() {
  if (soft !== undefined) return soft;
  try {
    const c = document.createElement("canvas"), gl = c.getContext("webgl2") || c.getContext("webgl");
    if (!gl) return (soft = true);
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).toLowerCase();
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return (soft = SOFT.test(name));
  } catch { return (soft = false); }
}

export function detectLevel(renderer, isTouch) {
  const q = new URLSearchParams(location.search).get("q");
  if (q !== null && LEVELS[+q]) return +q;
  const gl = renderer.getContext(), ext = gl.getExtension("WEBGL_debug_renderer_info");
  const gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).toLowerCase();
  if (SOFT.test(gpu)) return 0;
  if (isTouch) return (navigator.hardwareConcurrency || 4) >= 8 && (navigator.deviceMemory || 4) >= 6 ? 1 : 0;
  if (/intel/.test(gpu) && !/arc/.test(gpu)) return 1;
  if (/radeon\(tm\) graphics|radeon graphics|vega \d+ /.test(gpu)) return 1; // işlemciye tümleşik AMD
  if (/ (mx\d{3}|gtx 10[56]0|gtx 9\d{2}|uhd|iris)/.test(gpu)) return 1;      // giriş seviyesi ayrık ve tümleşik
  return (navigator.hardwareConcurrency || 4) >= 8 ? 2 : 1;
}

export class Quality {
  constructor(renderer, scene, camera, isTouch) {
    Object.assign(this, { renderer, scene, camera });
    this.level = detectLevel(renderer, isTouch);
    this.set = { ...LEVELS[this.level] };
    this.soft = isSoftwareGPU();
    // işlemciyle çizimde yükün neredeyse tamamı piksel sayısı: en baştan yarıya iner
    if (this.soft) { this.set.detail = 0.12; this.set.bloom = false; this.set.mirror = false; this.set.grass = 0; this.set.fur = 0; this.set.dpr = 0.5; }
    this.dpr = Math.min(window.devicePixelRatio || 1, this.set.dpr);
    this.onDrop = () => {};
    this.acc = 0; this.frames = 0; this.slow = 0; this.late = 0; this.zone = ""; this.zones = {};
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
    if (this.composer) { const d = this.renderer.getPixelRatio(); this.composer.setPixelRatio(d); this.composer.setSize(w, h); this.bloom.setSize(w * d / 2, h * d / 2); }
  }
  /** Bütün gölgelendiricileri paralel derletir; gerçekte çizilecek hedefin renk ayarıyla. */
  async compile() {
    const r = this.renderer; r.debug.checkShaderErrors = new URLSearchParams(location.search).has("debug");
    if (this.composer) r.setRenderTarget(this.composer.renderTarget1);
    const done = r.compileAsync(this.scene, this.camera); r.setRenderTarget(null);
    await Promise.race([done, new Promise((q) => setTimeout(q, 20000))]);
  }
  /** Sonradan sahneye girecek nesneleri, sahnenin ışıklarıyla arkada derletir. */
  async compileExtra(root) {
    const r = this.renderer; if (this.composer) r.setRenderTarget(this.composer.renderTarget1);
    const done = r.compileAsync(root, this.camera, this.scene); r.setRenderTarget(null);
    await Promise.race([done, new Promise((q) => setTimeout(q, 20000))]);
  }
  render() { if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera); }
  /** Salon, sokak, sahil ve uçuşun yükü farklıdır: çözünürlük yalnız zorlanan bölgede iner, çıkınca geri gelir. */
  setZone(name) {
    if (this.zone === name) return; this.zone = name; this.acc = this.frames = this.slow = 0; this.late = -1; this.applyDpr(); // geçişten sonraki ilk ölçüm sayılmaz
  }
  applyDpr() {
    const d = Math.max(this.soft ? 0.34 : 0.7, Math.min(this.dpr, this.zones[this.zone] ?? 9)); if (Math.abs(d - this.renderer.getPixelRatio()) < 0.01) return;
    this.renderer.setPixelRatio(d); if (this.composer) this.composer.setPixelRatio(d);
  }
  /** Üst üste iki yavaş ölçümde bir basamak iner; yukarı çıkmaz (gidip gelme takılma yaratır). */
  sample(dt) {
    if (dt > 0.25) return;
    this.acc += dt; this.frames++;
    if (this.acc < 1) return;
    const ms = this.acc / this.frames * 1000; this.acc = 0; this.frames = 0;
    const now = this.renderer.getPixelRatio();
    this.late = this.late < 0 ? 0 : ms > 19.4 ? this.late + 1 : 0;
    const floor = this.soft ? 0.34 : 0.8;
    if (this.late >= 2 && now > floor + 0.01) { this.late = 0; this.zones[this.zone] = Math.max(floor, now - (ms > 24 ? 0.2 : 0.1)); this.applyDpr(); return; }
    if (ms > 34) { this.slow = 0; this.drop(); this.drop(); return; } // 30 fps'nin altı: beklemeden iki basamak
    this.slow = ms > 23 ? this.slow + 1 : 0;
    if (this.slow >= 2) { this.slow = 0; this.drop(); }
  }
  drop() {
    const s = this.set, air = this.zone === "air";
    if (this.composer && this.bloom.enabled) this.bloom.enabled = s.bloom = false; // composer kalır: kaldırmak her şeyi yeniden derletir
    else if (air && s.detail > 0.74) s.detail = 0.68;                              // uçarken yük uzaktaki şehirde: önce görüş mesafesi iner
    else if (s.grass > 3000 || s.fur) { s.grass = Math.min(s.grass, 3000); s.fur = 0; }
    else if (s.detail > 0.52) s.detail = 0.46;
    else if (this.dpr > 1) { this.dpr = Math.max(1, this.dpr - 0.25); this.applyDpr(); }
    else if (s.mirror) s.mirror = false;
    else if (s.detail > 0.3) s.detail = 0.3;
    else if (s.grass) s.grass = 0;
    else if (this.dpr > (this.soft ? 0.34 : 0.7)) { const f = this.soft ? 0.34 : 0.7; this.dpr = Math.max(f, Math.min(this.dpr, 0.8) - 0.1); this.applyDpr(); }
    else return;
    this.onDrop(s);
  }
}
