/** Scripted players: they only send what a client can send (inputs and requests), and follow the on-demand objective. */
import { Game, type Player } from '../sim/game';
import { findPath, RING, STRUCTS } from '../sim/world';
import { DT, idleCmd, wrap } from '../sim/step';
void STRUCTS;
export interface Style { lock?: boolean; preferBike?: boolean; cover?: boolean; keep?: number; quick?: boolean }
export class Pilot {
  seq = 1; path: [number, number][] = []; pt = 0; cool = 0; key = ''; log: string[] = []; stuck = 0; lx = 0; lz = 0; tabu: Record<string, number> = {}; hold = 0;
  constructor(public g: Game, public slot: number, public st: Style = {}) {}
  get p(): Player { return this.g.players[this.slot]; }
  tick() {
    const g = this.g, p = this.p, s = g.s, f = s.f, me = g.act(p), body = g.ctrl(p); const c = idleCmd(); c.s = this.seq++; c.yaw = body.yaw; this.cool -= DT; const req = (a: string, o = {}) => g.request(this.slot, { a, ...o }); const send = () => g.input(this.slot, c); if (s.ch >= 7) return;
    if (s.choice && s.choice.to === this.slot && this.cool <= 0) { const id = s.choice.id; req('choose', { id, i: id.startsWith('ask') ? s.choice.o.findIndex((x) => x.startsWith('How')) : id.startsWith('page') ? this.st.keep ?? 0 : 0 }); this.cool = .5; return send(); }
    if (p.hold) return send();
    if (p.brush) { const id = p.brush, i = +id[1]; const t = Math.floor(g.time * 10); const part = !f['badge' + i] ? 5 : i === 1 && !f.route && f.badge0 ? 0 : -1; if (part < 0) { req('unbrush'); return send(); } const pts: number[][] = []; for (let k = 0; k < 4; k++) { const n = t * 4 + k; pts.push([(part + .1 + .8 * ((n * .137) % 1)) / 6, ((n >> 6) % 2 + .1 + .8 * ((n % 13) / 13)) / 2]); } req('brush', { id, pts }); return send(); }
    // role wishes
    const want = this.wish(); if (want && want !== p.active && f.canSwitch && !p.pending && this.cool <= 0) { req('switch'); this.cool = 2; return send(); }
    const pr = p.prompt; if (pr && this.cool <= 0) { const id = pr.id; const skip = ['off', 'ride', 'ride:loaner', 'fen', 'offerride', 'quiet', 'rest', 'uncover', 'unlock', 'stopride', 'page', 'margot', 'margotB', 'sticker'].includes(id) || id.startsWith('brush') && !!f['badge' + id[id.length - 1]] && !(id.endsWith('b1') && !f.route && f.badge0); const okMargot = id.startsWith('margot') && !f.door; const okPage = id === 'page' && !p.keep; const okCover = !id.startsWith('cover') || this.st.cover; if ((!skip || okMargot || okPage) && okCover && !(id === 'go' && this.g.s.chT < 45) && !(id === 'thanks' && !f.lastlap) && !((this.tabu[id] ?? 0) > g.time)) { if (this.st.lock && id === 'flyer') { /* keep riding */ } this.log.push(`${g.time.toFixed(0)}s ch${s.ch} ${p.active} ${id}`); req('use', { id }); this.tabu[id] = g.time + 6; this.cool = pr.hold ? pr.hold + .3 : .6; return send(); } }
    const o = g.story.objective(p); if (!o) return send(); let tx = o.x, tz = o.z;
    if (s.ch === 5) { const a = s.barb.lampA; const r = 21 + this.slot * 1.6; tx = RING.x + Math.sin(a + .25) * r; tz = RING.z + Math.cos(a + .25) * r; }
    const h = g.H(this.slot), k = g.K(this.slot); const d = Math.hypot(tx - me.x, tz - me.z);
    if (p.active === 'h') { if (h.on) { if (d < 7 && s.ch !== 5 && Math.abs(body.speed) < 9) { if (this.st.lock && s.f.greet && s.f.hr) { if (Math.abs(body.speed) < 1) { req('lock'); this.cool = 1; } else c.brake = true; } else if (pr?.id === 'off') { req('use', { id: 'off' }); this.cool = 1; } else c.brake = true; return send(); } } else if ((d > 26 || s.ch === 5) && !k.locked && !k.rider && Math.hypot(k.x - h.x, k.z - h.z) < 30) { if (Math.hypot(k.x - h.x, k.z - h.z) < 1.7) { if (this.cool <= 0) { const id = k.covered && pr?.id === 'uncover' ? 'uncover' : pr?.id === 'ride' ? 'ride' : pr?.alt?.find((x) => x.id === 'ride')?.id; if (id) { req('use', { id }); this.cool = 1; } } } tx = k.x; tz = k.z; } else if (d > 26 && k.locked && Math.hypot(k.x - h.x, k.z - h.z) < 2 && this.cool <= 0 && s.ch !== 2) { req('lock'); this.cool = 1; } }
    if (d < 1.0 && s.ch !== 5) return send();
    const key = `${tx.toFixed(0)},${tz.toFixed(0)}`; if (key !== this.key || (this.pt -= DT) < 0) { this.key = key; this.pt = 3; this.path = findPath(body.x, body.z, tx, tz, body.kind, s.east > .5); } while (this.path.length > 1 && Math.hypot(this.path[0][0] - body.x, this.path[0][1] - body.z) < 1.3) this.path.shift(); const n = this.path[0] ?? [tx, tz]; const dx = n[0] - body.x, dz = n[1] - body.z, L = Math.hypot(dx, dz) || 1;
    if (body.kind === 'h') { const sd = this.stuck > .5 ? 1 : 0; c.x = (dx + dz * sd * 1.4) / L; c.z = (dz - dx * sd * 1.4) / L; c.run = d > 6; } else { const e = wrap(Math.atan2(dx, dz) - body.yaw); c.st = Math.max(-1, Math.min(1, e * 2)); c.t = Math.abs(e) > 1.4 && body.speed > 1.6 ? -1 : Math.abs(e) > 1 ? .4 : d < 4 ? .4 : 1; if (this.stuck > 1.2) { c.t = -1; c.st = -c.st; if (this.stuck > 2.6) this.stuck = 0; } }
    if (Math.hypot(body.x - this.lx, body.z - this.lz) < .01) this.stuck += DT; else this.stuck = Math.max(0, this.stuck - DT * .5); this.lx = body.x; this.lz = body.z; send();
  }
  wish(): 'h' | 'b' | null { const f = this.g.s.f, ch = this.g.s.ch, p = this.p; const B = this.st.preferBike;
    if (ch === 0) { if (f.canSwitch && !f['sb' + this.slot]) return 'b'; const n = ['doreen', 'stretch', 'skid', 'we', 'fold'].filter((k) => f['i_' + k]).length; return n < 2 ? 'b' : B ? 'b' : 'h'; } if (ch === 1) return B ? 'b' : 'h'; if (ch === 2) return this.g.live().length > 1 ? (B ? 'b' : 'h') : (f.curtain ? null : 'h'); if (ch === 3) return this.g.live().length > 1 && this.slot === 1 && f.badge1 === undefined ? null : 'h'; if (ch === 4) return p.active; return null; }
}
export function playthrough(o: { solo: boolean; seed: number; a: Style; b?: Style; max?: number; each?: (g: Game, t: number) => void }) {
  const g = new Game({ solo: o.solo, seed: o.seed }); g.join(0, 'Ana', null, 'a'); if (o.solo) g.join(1, 'Assist', null, '', true); else g.join(1, 'Ben', null, 'b'); const P = [new Pilot(g, 0, o.a)]; if (!o.solo) P.push(new Pilot(g, 1, o.b ?? {})); const marks: string[] = [], lines: string[] = []; const N = (o.max ?? 2400) / DT; let i = 0;
  for (; i < N && g.s.ch < 7; i++) { for (const p of P) p.tick(); g.step(); o.each?.(g, i * DT); for (const e of g.events.splice(0)) { if (e.e === 'chapter') marks.push(`ch${e.n}@${g.time.toFixed(0)}s`); if (e.e === 'line') lines.push(`${g.time.toFixed(0)} ${(e.l as { name: string }).name}: ${(e.l as { t: string }).t}`); } }
  return { g, marks, lines, P, secs: i * DT };
}
