// Uçuş girdisi: tuşlar, fare (kilitli ya da sürükleyerek), dokunmatik çubuk ve düğmeler. attach/detach ile hepsi bağlanır, bırakılır.
import type { FlightInput } from "./physics";

export type Action = "fire" | "camera" | "land" | "quests" | "restart" | "free" | "hover" | "q0" | "q1" | "q2" | "q3" | "escape";
export type Hold = "flap" | "boost" | "fire";
const HOLD_KEYS = new Set(["KeyW", "KeyS", "KeyA", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "ShiftLeft", "ShiftRight", "KeyF"]);
const TAPS: Record<string, Action> = { KeyC: "camera", KeyE: "land", KeyQ: "quests", KeyR: "restart", KeyX: "hover", Digit0: "free", Digit1: "q0", Digit2: "q1", Digit3: "q2", Digit4: "q3", Escape: "escape" };
const LOCK_K = 0.0023, DRAG_K = 0.0048, TOUCH_K = 0.0062;

export function createInput(pad: HTMLElement, stickEl: HTMLElement, knob: HTMLElement, isTouch: boolean, act: (a: Action) => void, menuOpen: () => boolean) {
  const keys = new Set<string>(), held: Record<Hold, boolean> = { flap: false, boost: false, fire: false }, out: FlightInput = { turn: 0, pitch: 0, aimX: 0, aimY: 0, flap: false, boost: false, hover: false };
  let hover = false;
  let ax = 0, ay = 0, sx = 0, sy = 0, stickId = -1, dragId = -1, px = 0, py = 0, moved = 0, on = false;
  const locked = () => document.pointerLockElement !== null;
  const onButton = (e: Event) => e.target instanceof Element && e.target.closest("button, a, input, textarea") !== null;
  function lock() {
    if (isTouch || locked() || !pad.requestPointerLock) return;
    try { const p = pad.requestPointerLock() as unknown as Promise<void> | undefined; p?.catch?.(() => { /* izin yok: sürükleyerek uçulur */ }); } catch { /* desteklenmiyor */ }
  }
  function clear() { keys.clear(); held.flap = held.boost = held.fire = false; ax = ay = sx = sy = 0; stickId = dragId = -1; knob.style.transform = ""; }
  const keydown = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (onButton(e) && (e.code === "Space" || e.code === "Enter")) { e.stopPropagation(); return; } // odaktaki düğme çalışsın
    const tap = TAPS[e.code];
    if (tap) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) act(tap); return; }
    if (HOLD_KEYS.has(e.code)) { e.preventDefault(); e.stopPropagation(); if (!menuOpen()) keys.add(e.code); }
  };
  // keyup yayılmaya devam eder: site kendi tuş kümesinde takılı tuş bırakmasın
  const keyup = (e: KeyboardEvent) => { keys.delete(e.code); if (e.code === "Space" && !onButton(e)) e.preventDefault(); };
  const move = (e: PointerEvent) => {
    if (menuOpen()) return;
    if (locked()) { ax += e.movementX * LOCK_K; ay -= e.movementY * LOCK_K; e.stopPropagation(); return; }
    if (e.pointerId !== dragId) return;
    const dx = e.clientX - px, dy = e.clientY - py, k = e.pointerType === "mouse" ? DRAG_K : TOUCH_K; px = e.clientX; py = e.clientY; moved += Math.abs(dx) + Math.abs(dy); ax += dx * k; ay -= dy * k;
  };
  const down = (e: PointerEvent) => { if (locked() || dragId >= 0) return; dragId = e.pointerId; px = e.clientX; py = e.clientY; moved = 0; try { pad.setPointerCapture(e.pointerId); } catch { /* sentetik olay */ } };
  const up = (e: PointerEvent) => { if (e.pointerId !== dragId) return; dragId = -1; if (e.type === "pointerup" && moved < 6 && e.pointerType === "mouse") lock(); };
  const stickMove = (e: PointerEvent) => {
    if (e.pointerId !== stickId) return; const r = stickEl.getBoundingClientRect(), R = r.width * 0.36; let dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2; const l = Math.hypot(dx, dy); if (l > R) { dx *= R / l; dy *= R / l; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`; const c = (v: number) => { const a = Math.max(0, Math.abs(v) - 0.12) / 0.88; return Math.sign(v) * a * (0.45 + 0.55 * a); }; sx = c(dx / R); sy = c(-dy / R);
  };
  const stickDown = (e: PointerEvent) => { if (stickId >= 0) return; stickId = e.pointerId; try { stickEl.setPointerCapture(e.pointerId); } catch { /* sentetik olay */ } stickMove(e); e.preventDefault(); };
  const stickUp = (e: PointerEvent) => { if (e.pointerId !== stickId) return; stickId = -1; sx = sy = 0; knob.style.transform = ""; };
  const hidden = () => { if (document.hidden) clear(); }, noMenu = (e: Event) => e.preventDefault();
  const list: [EventTarget, string, (e: never) => void, boolean][] = [[window, "keydown", keydown, true], [window, "keyup", keyup, true], [window, "pointermove", move, true], [window, "blur", clear, false], [document, "visibilitychange", hidden, false],
    [pad, "pointerdown", down, false], [pad, "pointerup", up, false], [pad, "pointercancel", up, false], [pad, "contextmenu", noMenu, false], [stickEl, "pointerdown", stickDown, false], [stickEl, "pointermove", stickMove, false], [stickEl, "pointerup", stickUp, false], [stickEl, "pointercancel", stickUp, false], [stickEl, "lostpointercapture", stickUp, false], [stickEl, "contextmenu", noMenu, false]];
  const K = (a: string, b: string) => (keys.has(a) || keys.has(b) ? 1 : 0);
  return {
    held, clear, lock,
    get hover() { return hover; },
    set hover(v: boolean) { hover = v; },
    attach() { if (on) return; on = true; clear(); for (const [t, n, f, c] of list) t.addEventListener(n, f as EventListener, c); },
    detach() { if (!on) return; on = false; clear(); for (const [t, n, f, c] of list) t.removeEventListener(n, f as EventListener, c); if (document.pointerLockElement === pad) document.exitPointerLock(); },
    unlock() { if (document.pointerLockElement) document.exitPointerLock(); },
    get fire() { return held.fire || keys.has("KeyF"); },
    /** Bu karenin girdisi; fare hareketi okununca sıfırlanır. */
    read(): FlightInput {
      out.turn = Math.max(-1, Math.min(1, K("KeyD", "ArrowRight") - K("KeyA", "ArrowLeft") + sx)); out.pitch = Math.max(-1, Math.min(1, K("KeyW", "ArrowUp") - K("KeyS", "ArrowDown") + sy));
      out.aimX = ax; out.aimY = ay; ax = ay = 0; out.flap = keys.has("Space") || held.flap; out.boost = K("ShiftLeft", "ShiftRight") === 1 || held.boost; out.hover = hover; return out;
    },
  };
}
