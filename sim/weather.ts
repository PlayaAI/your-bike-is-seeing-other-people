/** One storm, one set of numbers. Server and clients both evaluate these functions. */
export interface Storm { on: boolean; dir: number; t: number; speed: number; start: number; length: number; strength: number; doneAt?: number }
export const STORM_START = 520, STORM_SPEED = 24;
export const newStorm = (dir: number): Storm => ({ on: false, dir, t: 0, speed: STORM_SPEED, start: STORM_START, length: STORM_SPEED * 74, strength: 1 });
const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** leading edge distance along wind, relative to the district centre */
export const frontPos = (s: Storm) => -s.start + s.t * s.speed;
/** 0..1 airborne dust at a ground position */
export function dustAt(s: Storm, x: number, z: number) {
  if (!s.on) return 0; const d = x * Math.sin(s.dir) + z * Math.cos(s.dir), f = frontPos(s) - d;
  return s.strength * ss(-25, 45, f) * (1 - ss(s.length - 150, s.length + 160, f));
}
/** wind strength rises before the dust does */
export function gustAt(s: Storm, x: number, z: number, time: number) {
  const base = .10 + .06 * Math.sin(time * .31) + .04 * Math.sin(time * .83 + x * .02); if (!s.on) return base; const d = x * Math.sin(s.dir) + z * Math.cos(s.dir), f = frontPos(s) - d;
  return base + .95 * ss(-420, 20, f) * (1 - ss(s.length - 250, s.length + 260, f));
}
