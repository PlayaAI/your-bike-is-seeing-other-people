import { collide, type Box } from './world';
/** Fixed-step movement. The server runs this; the owning client runs the same code to predict itself. */
export const DT = 1 / 30;
export interface Cmd { s: number; x: number; z: number; t: number; st: number; run: boolean; yaw: number; pitch: number; brake?: boolean }
export interface Kin { x: number; z: number; yaw: number; speed: number; steer: number; lean: number; vx: number; vz: number }
export const idleCmd = (): Cmd => ({ s: 0, x: 0, z: 0, t: 0, st: 0, run: false, yaw: 0, pitch: 0 });
export const wrap = (a: number) => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };
export function stepHuman(b: Kin, c: Cmd, dust: number, dyn: Box[]) {
  let l = Math.hypot(c.x, c.z); const nx = l > 1 ? c.x / l : c.x, nz = l > 1 ? c.z / l : c.z; l = Math.min(1, l); const mx = (c.run ? 4.3 : 1.95) * (1 - .55 * dust); const k = 1 - Math.exp(-9 * DT);
  b.vx += (nx * mx - b.vx) * k; b.vz += (nz * mx - b.vz) * k; const ox = b.x, oz = b.z; b.x += b.vx * DT; b.z += b.vz * DT; if (collide(b, .32, 'h', dyn)) { b.vx = (b.x - ox) / DT; b.vz = (b.z - oz) / DT; }
  b.speed = Math.hypot(b.vx, b.vz); if (l > .05) { const d = wrap(Math.atan2(nx, nz) - b.yaw); b.yaw = wrap(b.yaw + d * (1 - Math.exp(-11 * DT))); } b.steer = 0; b.lean = 0;
}
export function stepBike(b: Kin, c: Cmd, dust: number, dyn: Box[], ridden: boolean) {
  const top = (ridden ? (c.run ? 8.4 : 6) : (c.run ? 6.6 : 4.4)) * (1 - .62 * dust); const t = c.brake ? -1 : c.t;
  if (t > 0) b.speed += (top * t - b.speed) * (1 - Math.exp(-(b.speed < 1.5 ? 1.9 : 1.05) * DT)); else if (t < 0) { if (b.speed > .15) b.speed = Math.max(0, b.speed - (c.brake ? 9 : 6.5) * DT); else if (!c.brake) b.speed += (-1.1 - b.speed) * (1 - Math.exp(-4 * DT)); else b.speed = 0; } else { b.speed *= Math.exp(-(Math.abs(b.speed) < .8 ? 2.6 : .42) * DT); if (Math.abs(b.speed) < .04) b.speed = 0; }
  const lim = .72 / (1 + Math.abs(b.speed) * .30); b.steer += (c.st * lim - b.steer) * (1 - Math.exp(-7.5 * DT)); const w = b.speed * Math.tan(b.steer) / 1.14; b.yaw = wrap(b.yaw + w * DT); b.lean += (Math.max(-.5, Math.min(.5, -w * b.speed / 9.8 * 1.0)) - b.lean) * (1 - Math.exp(-6 * DT));
  const ox = b.x, oz = b.z; b.x += Math.sin(b.yaw) * b.speed * DT; b.z += Math.cos(b.yaw) * b.speed * DT; if (collide(b, .42, 'b', dyn)) { const mv = ((b.x - ox) * Math.sin(b.yaw) + (b.z - oz) * Math.cos(b.yaw)) / DT; if (Math.abs(mv) < Math.abs(b.speed)) b.speed += (mv - b.speed) * .5; }
  b.vx = Math.sin(b.yaw) * b.speed; b.vz = Math.cos(b.yaw) * b.speed;
}
