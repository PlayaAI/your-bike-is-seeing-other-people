import { DT, idleCmd, stepBike, stepHuman, wrap, type Cmd, type Kin } from '../sim/step';
import { dustIn, type Prompt, type State as Sim, MASK_H, MASK_W } from '../sim/game';
import { DANCE_EAST } from '../sim/world';
import type { Out } from '../sim/room';
import { damp } from './render/shared';
export interface Sample { t: number; x: number; z: number; yaw: number; speed: number; steer: number; lean: number; ly: number; lp: number }
export interface Bod { id: string; kind: 'h' | 'b'; name: string; look: string; buf: Sample[]; anim: string; fl: number; on: string | null; dust: number; ring: number; pedal: number; talk: number; prop: string; cur: Sample }
export interface Priv { a: number; act: 'h' | 'b'; ctl: string; k: number[]; pend: number; pr: Prompt | null; hd: number; br: string | null; rec: number; still: number; sw: number; tr: number }
export interface PlayerPub { name: string; on: boolean; bot: boolean; joined: boolean; act: 'h' | 'b'; pend: boolean; look: unknown; off: boolean; gone: boolean }
export type Pub = Omit<Sim, 'moments'> & { obj: ({ t: string; x: number; z: number } | null)[]; pl: PlayerPub[]; names: Record<string, [string, 'h' | 'b', string]> };
export const F = { locked: 1, covered: 2, parked: 4, torch: 8, lamp: 16, goggles: 32 };
/** Everything this client knows, plus a prediction of the one body it is steering. */
export class State {
  slot = 0; room = ''; solo = false; pub = { f: {}, ch: 0, tod: 0, east: 0, pl: [], names: {} } as unknown as Pub; priv: Priv | null = null; bodies = new Map<string, Bod>(); masks: Record<string, Uint8Array> = { b0: new Uint8Array(MASK_W * MASK_H), b1: new Uint8Array(MASK_W * MASK_H) }; maskNew = new Set<string>(); evs: Out[] = [];
  clock = 0; latest = 0; stormT = 0; ready = false; seq = 1; private pend: Cmd[] = []; kin: Kin = { x: 0, z: 0, yaw: 0, speed: 0, steer: 0, lean: 0, vx: 0, vz: 0 }; private prev: Kin = { ...this.kin }; err = { x: 0, z: 0, yaw: 0 }; frac = 0; ctl = ''; corrections = 0; outbox: Cmd[] = []; bytes = 0;
  on(m: Out) {
    if (m.t === 'joined') { this.slot = m.slot as number; this.room = m.room as string; this.solo = m.solo as boolean; this.pend = []; this.bodies.clear(); this.ready = false; }
    else if (m.t === 'pub') { const st = this.pub.storm?.t; Object.assign(this.pub, m.s); if (this.pub.storm && (st === undefined || Math.abs(this.pub.storm.t - this.stormT) > .4)) this.stormT = this.pub.storm.t; this.name(); }
    else if (m.t === 'mask') { const id = m.id as string, s = atob(m.d as string), a = this.masks[id]; const keep = this.priv?.br === id; for (let i = 0; i < a.length; i++) { const v = s.charCodeAt(i); a[i] = keep ? Math.min(a[i], v) : v; } this.maskNew.add(id); }
    else if (m.t === 'ev') this.evs.push(m);
    else if (m.t === 'snap') this.snap(m);
  }
  private name() { for (const id in this.pub.names) { const b = this.bodies.get(id); if (b) [b.name, b.kind, b.look] = this.pub.names[id]; } }
  private snap(m: Out) {
    const t = m.tm as number; if (!this.ready || Math.abs(t - .1 - this.clock) > 1.2) this.clock = t - .1; this.latest = t;
    for (const r of m.b as [string, number, number, number, number, number, number, string, number, string | 0, number, number, number, number, number, number, string | 0][]) {
      const id = r[0]; let b = this.bodies.get(id); const s: Sample = { t, x: r[1], z: r[2], yaw: r[3], speed: r[4], steer: r[5], lean: r[6], ly: r[13], lp: r[14] }; if (!b) { b = { id, kind: id === 'h0' || id === 'h1' ? 'h' : 'b', name: '', look: '', buf: [s], anim: 'idle', fl: 0, on: null, dust: 0, ring: r[11], pedal: 0, talk: 0, prop: '', cur: { ...s } }; this.bodies.set(id, b); }
      const l = b.buf[b.buf.length - 1]; if (t - l.t > .11) b.buf.push({ ...l, t: t - 1 / 15 }); b.buf.push(s); if (b.buf.length > 14) b.buf.shift(); b.anim = r[7]; b.fl = r[8]; b.on = r[9] || null; b.dust = r[10]; b.ring = r[11]; b.pedal = r[12]; b.talk = r[15]; b.prop = r[16] || '';
    }
    if (m.full) this.name(); for (const id of (m.gone as string[]) ?? []) this.bodies.delete(id); this.priv = m.p as Priv; this.reconcile(); this.ready = true;
  }
  get coride() { const c = this.pub.coride; return !!c && (c.h === this.slot || c.b === this.slot); }
  private predicts() { return !!this.priv && !this.priv.still && !this.coride && !this.pub.paused; }
  private run(k: Kin, c: Cmd) {
    const id = this.priv!.ctl, b = this.bodies.get(id); if (!b) return; const dyn = this.pub.east > .5 ? [] : [DANCE_EAST], d = dustIn(this.pub, k.x, k.z);
    if (id[0] === 'h') { const cc = (b.anim === 'sit' || b.anim === 'crouch') && Math.hypot(c.x, c.z) <= .3 ? { ...c, x: 0, z: 0 } : c; stepHuman(k, cc, d, dyn); }
    else if (b.fl & F.locked || this.pub.pl.some((_, i) => this.brushOf(i) === id)) { k.steer += (c.st * .7 - k.steer) * .2; k.speed = 0; } else stepBike(k, id === 'b0' && this.pub.f.hugging ? { ...c, brake: true } : c, d, dyn, this.priv!.act === 'h');
  }
  brushOf(p: number) { const h = this.bodies.get('h' + p); if (!h || h.anim !== 'brush') return null; let best: string | null = null, bd = 3.4; for (const id of ['b0', 'b1']) { const b = this.bodies.get(id); if (!b) continue; const d = Math.hypot(b.cur.x - h.cur.x, b.cur.z - h.cur.z); if (d < bd) { bd = d; best = id; } } return best; }
  private reconcile() {
    const p = this.priv!, [x, z, yaw, speed, steer, lean, vx, vz] = p.k; this.pend = this.pend.filter((c) => c.s > p.a); const before = { ...this.kin }; const k: Kin = { x, z, yaw, speed, steer, lean, vx, vz }; const jump = this.ctl !== p.ctl; this.ctl = p.ctl;
    if (this.predicts()) for (const c of this.pend) this.run(k, c); else this.pend.length = 0;
    const dx = before.x - k.x, dz = before.z - k.z, d = Math.hypot(dx, dz); if (jump || d > 2.5) { this.err = { x: 0, z: 0, yaw: 0 }; this.prev = { ...k }; } else if (d > 1e-4) { if (d > .05) this.corrections++; this.err.x += dx; this.err.z += dz; this.err.yaw = wrap(this.err.yaw + wrap(before.yaw - k.yaw)); this.prev.x -= dx; this.prev.z -= dz; this.prev.yaw = wrap(this.prev.yaw - wrap(before.yaw - k.yaw)); } this.kin = k;
  }
  /** one 30 Hz input step */
  tick(c: Cmd) { if (!this.priv) return; c.s = this.seq++; this.outbox.push(c); this.prev = { ...this.kin }; if (this.predicts()) { this.pend.push(c); if (this.pend.length > 60) this.pend.shift(); this.run(this.kin, c); } }
  frame(dt: number, frac: number) {
    if (!this.ready) return; if (!this.pub.paused) { this.clock += dt; if (this.pub.storm?.on) { this.stormT += dt; this.stormT += (this.pub.storm.t - this.stormT) * Math.min(1, dt * .5); } } const target = this.latest - .1; this.clock += (target - this.clock) * Math.min(1, dt * 2); if (this.clock > this.latest + .25) this.clock = this.latest + .25;
    for (const b of this.bodies.values()) { const q = b.buf; while (q.length > 2 && q[1].t <= this.clock) q.shift(); const a = q[0], n = q[1]; const o = b.cur; if (!n || this.clock <= a.t) Object.assign(o, a); else { const k = Math.min(1, (this.clock - a.t) / Math.max(1e-3, n.t - a.t)); const far = Math.hypot(n.x - a.x, n.z - a.z) > 4; const m = far ? (k < 1 ? 0 : 1) : k; o.x = a.x + (n.x - a.x) * m; o.z = a.z + (n.z - a.z) * m; o.yaw = wrap(a.yaw + wrap(n.yaw - a.yaw) * m); o.speed = a.speed + (n.speed - a.speed) * m; o.steer = a.steer + (n.steer - a.steer) * m; o.lean = a.lean + (n.lean - a.lean) * m; o.ly = a.ly + wrap(n.ly - a.ly) * m; o.lp = a.lp + (n.lp - a.lp) * m; } }
    if (this.predicts()) { this.err.x = damp(this.err.x, 0, 9, dt); this.err.z = damp(this.err.z, 0, 9, dt); this.err.yaw = damp(this.err.yaw, 0, 9, dt); const b = this.bodies.get(this.ctl); if (b) { const p = this.prev, k = this.kin, o = b.cur; o.x = p.x + (k.x - p.x) * frac + this.err.x; o.z = p.z + (k.z - p.z) * frac + this.err.z; o.yaw = wrap(p.yaw + wrap(k.yaw - p.yaw) * frac + this.err.yaw); o.speed = k.speed; o.steer = p.steer + (k.steer - p.steer) * frac; o.lean = p.lean + (k.lean - p.lean) * frac; const h = this.priv!.act === 'h' && this.ctl[0] === 'b' ? this.bodies.get('h' + this.slot) : null; if (h) { h.cur.x = o.x; h.cur.z = o.z; h.cur.yaw = o.yaw; } } }
  }
  me() { return this.bodies.get((this.priv?.act ?? 'h') + this.slot); } ctlB() { return this.bodies.get(this.ctl); } my(k: 'h' | 'b') { return this.bodies.get(k + this.slot); }
  dust(x: number, z: number) { return this.pub.storm ? dustIn({ ...this.pub, storm: { ...this.pub.storm, t: this.stormT } }, x, z) : 0; }
}
export { DT, idleCmd };
