import { Game, type Line } from './game';
import type { Cmd } from './step';
/** One room: a Game plus the messages that leave it. The Node server and the in-page solo route both drive this class. */
export type Out = { t: string; [k: string]: unknown };
export type In = { t: 'in'; c: Cmd[] } | { t: 'req'; r: { a: string; [k: string]: unknown } } | { t: 'look'; look: unknown; name: string } | { t: 'echo'; n: number };
export interface Member { slot: number; send: (m: Out) => void; full: boolean }
const PRIVATE = new Set(['teach', 'nolock', 'notrade', 'stale', 'cancel', 'switched']);
export class Room {
  members: Member[] = []; private lastB = new Map<string, string>(); private lastS = new Map<string, string>(); private maskT = 0;
  constructor(public g: Game) {}
  enter(slot: number, send: (m: Out) => void) { this.members = this.members.filter((m) => m.slot !== slot); const m: Member = { slot, send, full: true }; this.members.push(m); return m; }
  exit(m: Member) { this.members = this.members.filter((q) => q !== m); }
  receive(m: Member, d: In) {
    if (d.t === 'in' && Array.isArray(d.c)) for (const c of d.c.slice(0, 12)) this.g.input(m.slot, c);
    else if (d.t === 'req' && d.r && typeof d.r.a === 'string') this.g.request(m.slot, d.r);
    else if (d.t === 'look') { const p = this.g.players[m.slot]; p.look = d.look; if (typeof d.name === 'string') { p.name = d.name.replace(/[<>\u0000-\u001f]/g, '').slice(0, 18) || p.name; this.g.H(m.slot).name = p.name; } }
    else if (d.t === 'echo') m.send({ t: 'echo', n: d.n });
  }
  step() {
    const g = this.g; g.step();
    const evs = g.events.splice(0); for (const e of evs) for (const m of this.members) { if (PRIVATE.has(e.e) && e.p !== undefined && e.p !== m.slot) continue; if (e.e === 'line') { const l = e.l as Line; if (l.to !== undefined && l.to !== m.slot) continue; } m.send({ t: 'ev', ...e }); }
    if (g.tick % 2 === 0) this.snap(); if (g.tick % 4 === 0 || evs.length) this.pub();
    if (g.maskDirty.size && g.tick - this.maskT >= 3) { this.maskT = g.tick; for (const id of g.maskDirty) { const d = b64(g.masks[id]); for (const m of this.members) if (!m.full) m.send({ t: 'mask', id, d }); } g.maskDirty.clear(); }
  }
  private snap() {
    const s = this.g.snapshot() as { k: number; t: number; b: unknown[][] }; const ch: unknown[][] = []; const seen = new Set<string>(); for (const b of s.b) { const id = b[0] as string, j = JSON.stringify(b); seen.add(id); if (this.lastB.get(id) !== j) { this.lastB.set(id, j); ch.push(b); } } const gone = [...this.lastB.keys()].filter((k) => !seen.has(k)); for (const k of gone) this.lastB.delete(k);
    for (const m of this.members) { if (m.full) { m.full = false; m.send({ t: 'pub', s: this.g.pub() }); for (const id in this.g.masks) m.send({ t: 'mask', id, d: b64(this.g.masks[id]) }); m.send({ t: 'snap', k: s.k, tm: s.t, b: s.b, full: 1, p: this.g.priv(m.slot) }); } else m.send({ t: 'snap', k: s.k, tm: s.t, b: ch, gone: gone.length ? gone : undefined, p: this.g.priv(m.slot) }); }
  }
  private pub() { const p = this.g.pub() as Record<string, unknown>; const d: Record<string, unknown> = {}; let n = 0; for (const k in p) { const j = JSON.stringify(p[k]); if (this.lastS.get(k) !== j) { this.lastS.set(k, j); d[k] = p[k]; n++; } } if (n) for (const m of this.members) if (!m.full) m.send({ t: 'pub', s: d }); }
}
function b64(a: Uint8Array) { let s = ''; for (let i = 0; i < a.length; i += 4096) s += String.fromCharCode(...a.subarray(i, i + 4096)); return btoa(s); }
