import * as THREE from 'three';
import { clamp, damp, dampAng, lerp } from './render/shared';
import { boxes, inBox } from '../sim/world';
import { wrap } from '../sim/step';
import type { State } from './state';
import type { Stage } from './stage';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
interface Pose { p: THREE.Vector3; l: THREE.Vector3; fov: number }
/** Four viewpoints: walking, riding, bicycle, and the service bench. Never flies through scenery. */
export class Rig {
  yaw = -Math.PI / 2; pitch = -.05; idle = 9; arm = 3; private pos = V(); private look = V(); private fov = 55; high = false; reduced = false; still = false; fovBase = 0; tr: { k: 'blend' | 'match' | 'cut'; t: number; d: number; from: Pose; to?: Pose } | null = null; sens = 1; invert = false; shake = 0; auto = true; orbit = 0; first = true; brushSide = 1; private lastBody = '';
  constructor(public cam: THREE.PerspectiveCamera) {}
  turn(dx: number, dy: number) { this.yaw = wrap(this.yaw - dx * this.sens); this.pitch = clamp(this.pitch - dy * this.sens * (this.invert ? -1 : 1), -1.1, .8); if (dx || dy) this.idle = 0; }
  private solid(p: THREE.Vector3) { for (const b of boxes) if (b.w * b.d > .5 && p.y < (b.h ?? 3.1) && inBox(b, p.x, p.z, .18)) return true; return p.y < .16; }
  private armOut(t: THREE.Vector3, dir: THREE.Vector3, L: number) { for (let s = .3; s <= L; s += .12) { if (this.solid(t.clone().addScaledVector(dir, s))) return Math.max(.35, s - .3); } return L; }
  private dirOf(y: number, p: number) { return V(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)); }
  switchTo(st: State, stage: Stage, reduced: boolean) {
    const a = this.cam.position.clone(); const to = st.me()!.cur; const far = Math.hypot(to.x - a.x, to.z - a.z); let clear = far < 16; if (clear) for (let i = 1; i < 14; i++) { const q = a.clone().lerp(V(to.x, 1.1, to.z), i / 14); if (this.solid(q)) { clear = false; break; } } void stage;
    const from: Pose = { p: a, l: this.look.clone(), fov: this.fov }; this.tr = { k: reduced ? 'cut' : clear ? 'blend' : 'match', t: 0, d: reduced ? .16 : clear ? .4 : .46, from }; this.first = true; this.yaw = to.yaw; this.pitch = -.06;
  }
  /** desired pose for whatever the player is being right now */
  private want(st: State, stage: Stage, dt: number): Pose {
    const me = st.me()!, act = st.priv!.act, o = me.cur; this.idle += dt; const cr = st.coride ? st.pub.coride! : null; const riding = act === 'h' && !!me.on; const bikeId = cr ? 'b' + cr.b : riding ? me.on! : act === 'b' ? me.id : null; const b = bikeId ? st.bodies.get(bikeId)!.cur : null;
    if (st.priv!.br) { const k = st.bodies.get(st.priv!.br)!.cur, h = st.my('h')!.cur; const rx = Math.cos(k.yaw), rz = -Math.sin(k.yaw); const s = (h.x - k.x) * rx + (h.z - k.z) * rz > 0 ? 1 : -1; this.brushSide = s; const a = k.yaw + s * (Math.PI / 2 + this.orbit); let L = 1.95; const t = V(k.x, .56, k.z), d = V(Math.sin(a) * Math.cos(.2), Math.sin(.2), Math.cos(a) * Math.cos(.2)); L = this.armOut(t, d, L); this.yaw = wrap(a + Math.PI); return { p: t.clone().addScaledVector(d, L), l: t, fov: 46 }; }
    if (b) { const mv = Math.abs(b.speed) > .5; if (this.idle > (mv ? 1.1 : 1e9) && this.auto) { this.yaw = dampAng(this.yaw, b.yaw, act === 'b' ? 3.2 : 2.4, dt); this.pitch = damp(this.pitch, -.05, 1.5, dt); } }
    else if (this.auto && this.idle > 2.2 && o.speed > .6) { const e = wrap(o.yaw - this.yaw); if (Math.abs(e) < 2.3) this.yaw = wrap(this.yaw + e * (1 - Math.exp(-.85 * dt))); }
    const asBike = act === 'b' && !this.high; const fwd = this.dirOf(this.yaw, 0), right = V(-Math.cos(this.yaw), 0, Math.sin(this.yaw)); let t: THREE.Vector3, L: number, fov: number, pit = this.pitch;
    if (asBike && b) { t = V(b.x, .66, b.z).addScaledVector(fwd, .55).addScaledVector(right, .52); L = 1.95 + Math.abs(b.speed) * .06; fov = 63; pit = clamp(pit, -.6, .22) - .015; }
    else if (b) { t = V(b.x, 1.38, b.z).addScaledVector(fwd, .5 + Math.abs(b.speed) * .09).addScaledVector(right, .62); L = 3.7 + Math.abs(b.speed) * .12; fov = 55 + Math.abs(b.speed) * .6; pit -= .05; }
    else { const sit = me.anim === 'sit'; t = V(o.x, sit ? 1.12 : 1.5, o.z).addScaledVector(right, .42); L = sit ? 1.9 : stage.indoor ? 2.3 : 2.75; fov = 53; }
    const d = this.dirOf(this.yaw, pit).negate(); const s0 = V(t.x, t.y, t.z); if (this.solid(s0)) { s0.addScaledVector(right, -.42); t.copy(s0); } const max = this.armOut(t, d, L); this.arm = max < this.arm ? max : damp(this.arm, max, 3, dt); const p = t.clone().addScaledVector(d, this.arm); p.y = Math.max(p.y, .2); return { p, l: t.clone().addScaledVector(d, -4), fov: fov + this.fovBase };
  }
  update(st: State, stage: Stage, dt: number) {
    if (!st.me() || !st.priv) return; const w = this.want(st, stage, dt); const key = st.priv.act + (st.priv.br ?? ''); if (this.first || Math.hypot(w.p.x - this.pos.x, w.p.z - this.pos.z) > 12) { this.pos.copy(w.p); this.look.copy(w.l); this.fov = w.fov; this.first = false; } if (key !== this.lastBody) { this.arm = 3; this.lastBody = key; } const kP = this.still ? 30 : 16; this.pos.set(damp(this.pos.x, w.p.x, kP, dt), damp(this.pos.y, w.p.y, 11, dt), damp(this.pos.z, w.p.z, kP, dt)); this.look.set(damp(this.look.x, w.l.x, 20, dt), damp(this.look.y, w.l.y, 14, dt), damp(this.look.z, w.l.z, 20, dt)); this.fov = damp(this.fov, w.fov, 5, dt);
    let p = this.pos.clone(), l = this.look.clone(), f = this.fov, fade = 0; const T = this.tr; if (T) { T.t += dt; const k = clamp(T.t / T.d), e = k * k * (3 - 2 * k); if (T.k === 'blend') { p = T.from.p.clone().lerp(p, e); l = T.from.l.clone().lerp(l, e); f = lerp(T.from.fov, f, e); } else if (T.k === 'cut') { fade = 1 - Math.abs(k * 2 - 1); if (k < .5) { p = T.from.p; l = T.from.l; f = T.from.fov; } } else { // match cut: tighten on one reflector, open on the other
          const n = Math.abs(k * 2 - 1); if (k < .5) { p = T.from.p; const c = p.clone().lerp(T.from.l, .7); c.y -= .5 * (1 - n); l = c; f = lerp(20, T.from.fov, n); } else { const c = l.clone(); c.y -= .5 * (1 - n); l = c; f = lerp(20, f, n); } fade = (1 - n) ** 3 * .92; } if (k >= 1) this.tr = null; }
    if (this.shake > 0 && !this.reduced) { this.shake = Math.max(0, this.shake - dt * 2); p.y += Math.sin(st.clock * 47) * .012 * this.shake; }
    this.cam.position.copy(p); this.cam.up.set(0, 1, 0); this.cam.lookAt(l); if (this.cam.aspect < 1) f = 2 * Math.atan(Math.tan(f * Math.PI / 360) * Math.min(1.5, this.cam.aspect ** -.6)) * 180 / Math.PI; if (Math.abs(this.cam.fov - f) > .02) { this.cam.fov = f; this.cam.updateProjectionMatrix(); } stage.e.fx.fade = Math.max(fade, 0);
  }
}
