// Sitenin Sound nesnesini (tone/noise) uçuş seslerine bağlar.
export interface FlightSound { wing(k: number): void; ring(n: number): void; win(): void; fail(): void; wind(k: number): void }
interface Synth { tone(freq: number, at: number, dur: number, type?: OscillatorType, vol?: number, slideTo?: number): void; noise(at: number, dur: number, vol?: number, freq?: number, q?: number, type?: BiquadFilterType, sweepTo?: number): void }
const SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319];
export function flightSound(S: Synth): FlightSound {
  return {
    wing: (k) => S.noise(0, 0.32, 0.05 + 0.09 * k, 420 + 160 * k, 0.8, "lowpass", 130),
    ring: (n) => { const f = SCALE[n % SCALE.length] * (n >= SCALE.length ? 1.5 : 1); S.tone(f, 0, 0.12, "triangle", 0.07); S.tone(f * 1.5, 0.07, 0.3, "triangle", 0.05); S.tone(f * 2, 0.14, 0.4, "sine", 0.03); },
    win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => S.tone(f, i * 0.09, i === 4 ? 0.6 : 0.16, "triangle", 0.06)),
    fail: () => S.tone(240, 0, 0.35, "triangle", 0.05, 130),
    wind: (k) => S.noise(0, 0.55, 0.012 + 0.05 * k * k, 380 + 900 * k, 0.6, "lowpass"),
  };
}
