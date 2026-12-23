import { stepBike, stepHuman, idleCmd, wrap, DT, type Cmd, type Kin } from './step';
import { BARB_BACK, BARB_FRONT, DANCE_EAST, RACK, RING, START, YARD, findPath, shelterAt, collide, type Box } from './world';
import { dustAt, gustAt, newStorm, type Storm } from './weather';
import { Story } from './story';

/** The authoritative world. Runs in the Node room server, and in the page itself for solo play. */
export type Kind = 'h' | 'b';
export const PARTS = 6, CELL = 32, MASK_W = PARTS * CELL, MASK_H = CELL * 2;
export interface Body extends Kin { id: string; kind: Kind; name: string; owner: number; anim: string; lamp: number; locked: boolean; covered: boolean; parked: boolean; rider: string | null; on: string | null; dust: number; ring: number; pedal: number; goal: { x: number; z: number; yaw?: number; speed: number; then?: string; path?: [number, number][]; follow?: string; off?: number } | null; mode: string; look: string; face: number | null; hidden?: boolean; talkT: number; lookYaw: number; lookPitch: number; goggles?: boolean; torch: boolean; prop?: string }
export interface Player { slot: number; token: string; name: string; connected: boolean; bot: boolean; joined: boolean; active: Kind; queue: Cmd[]; last: Cmd; ack: number; pending: { to: Kind; t: number; pair?: boolean; then?: string } | null; hold: { id: string; t: number } | null; brush: string | null; prompt: Prompt | null; offRec: boolean; swaps: number; look: unknown; starve: number; seq: number; quick: number; keep: string | null; ready: boolean; gone: number }
export interface Prompt { id: string; label: string; hold?: number; alt?: { id: string; label: string; key: string }[] }
export interface Line { who: string; name: string; t: string; b?: string | null; h?: string | null; kind?: 'bell' | 'sys' | 'think'; dur?: number; to?: number }
export interface Offer { kind: 'trade' | 'ride'; from: number; to: number; t: number; id: number }
export interface Ev { e: string; [k: string]: unknown }
export interface State {
  ch: number; chT: number; tod: number; f: Record<string, number>; storm: Storm; barb: { x: number; z: number; yaw: number; rpm: number; glow: number; pace: number; phase: string; t: number; lampA: number }; music: number; east: number; curtain: number; offer: Offer | null; coride: { h: number; b: number } | null; choice: { id: string; to: number; q: string; o: string[] } | null; scraps: { id: number; x: number; z: number; k: number; got: number; lit: number; tiny: boolean }[]; posts: number[]; service: number; stakes: number[]; journals: { h: string; b: string; who: string }[][]; end: number; moments: { k: string; p: number[]; h: string; b: string; w: number }[]; ping: { p: number; x: number; z: number; t: number }[]; paused: boolean; seed: number;
}
const other = (s: number) => 1 - s;
/** how much dust reaches a spot, after whatever shelter is standing there */
export function dustIn(s: { storm: Storm; f: Record<string, number>; east: number }, x: number, z: number) { const sh = shelterAt(x, z); let keep = sh ? sh.keep : 1; if (sh?.id === 'dance' && s.east > .5) keep = .3; if (sh?.id === 'yard' && s.f.flap) keep = .08; if (sh?.id === 'dance' && !s.f.panel) keep = Math.max(keep, .10); return dustAt(s.storm, x, z) * keep; }
export class Game {
  time = 0; tick = 0; bodies = new Map<string, Body>(); players: Player[] = []; s: State; events: Ev[] = []; masks: Record<string, Uint8Array> = {}; maskDirty = new Set<string>(); story: Story; offerId = 1; solo: boolean; paceMul = 1; private seq = 0; settle = 0;
  constructor(opts: { solo: boolean; seed: number }) {
    this.solo = opts.solo; const dir = [Math.PI / 2 * .72, Math.PI * 1.22, Math.PI * .12][opts.seed % 3];
    this.s = { ch: 0, chT: 0, tod: 0, f: {}, storm: newStorm(dir), barb: { ...BARB_BACK, rpm: 1, glow: 1, pace: 1, phase: 'dynamo', t: 0, lampA: 0 }, music: .5, east: 0, curtain: 0, offer: null, coride: null, choice: null, scraps: [], posts: [0, 0, 0, 0], service: 0, stakes: [0, 0, 0], journals: [], end: 0, moments: [], ping: [], paused: false, seed: opts.seed };
    for (const i of [0, 1]) { this.players.push({ slot: i, token: '', name: i ? 'Friend' : 'You', connected: false, bot: false, joined: false, active: 'h', queue: [], last: idleCmd(), ack: 0, pending: null, hold: null, brush: null, prompt: null, offRec: false, swaps: 0, look: null, starve: 0, seq: 0, quick: 0, keep: null, ready: false, gone: 0 });
      const b = this.add('b' + i, 'b', i ? 'Kevin' : 'Melissa', START.x, START.z + (i ? -1.5 : 1.5), START.yaw, i, i ? 'kevin' : 'melissa'), h = this.add('h' + i, 'h', i ? 'Friend' : 'You', b.x, b.z, b.yaw, i, 'player' + i); b.parked = false; h.on = b.id; b.rider = h.id; this.masks[b.id] = new Uint8Array(MASK_W * MASK_H).fill(26); }
    this.story = new Story(this); this.story.populate();
  }
  add(id: string, kind: Kind, name: string, x: number, z: number, yaw: number, owner = -1, look = ''): Body { const b: Body = { id, kind, name, x, z, yaw, speed: 0, steer: 0, lean: 0, vx: 0, vz: 0, owner, anim: 'idle', lamp: 0, locked: false, covered: false, parked: kind === 'b', rider: null, on: null, dust: .12, ring: 0, pedal: 0, goal: null, mode: 'hold', look, face: null, talkT: 0, lookYaw: 0, lookPitch: 0, torch: false }; this.bodies.set(id, b); return b; }
  b(id: string) { return this.bodies.get(id)!; } H(p: number) { return this.b('h' + p); } K(p: number) { return this.b('b' + p); }
  act(p: Player) { return this.b(p.active + p.slot); }
  /** the body this player's input moves right now */
  ctrl(p: Player): Body { if (this.s.coride && (this.s.coride.h === p.slot || this.s.coride.b === p.slot)) return this.K(this.s.coride.b); const a = this.act(p); return a.on ? this.b(a.on) : a; }
  ev(e: string, d: Record<string, unknown> = {}) { this.events.push({ e, ...d }); }
  dyn(): Box[] { return this.s.east > .5 ? [] : [DANCE_EAST]; }
  dustHere(x: number, z: number) { return dustIn(this.s, x, z); }
  human(p: number) { const q = this.players[p]; return q.joined && q.connected && !q.bot; }
  live() { return this.players.filter((p) => p.joined && !p.bot); }

  // ---------- joining ----------
  join(slot: number, name: string, look: unknown, token: string, bot = false) { const p = this.players[slot]; Object.assign(p, { joined: true, connected: true, bot, token, gone: 0, look, name: (name || p.name).replace(/[<>\u0000-\u001f]/g, '').slice(0, 18) || (slot ? 'Friend' : 'You') }); this.H(slot).name = p.name; p.last = { ...idleCmd(), yaw: this.act(p).yaw }; p.queue = []; }
  leave(slot: number) { const p = this.players[slot]; if (!p.joined) return; p.connected = false; p.gone = 0; p.queue = []; p.last = { ...idleCmd(), yaw: p.last.yaw }; p.brush = null; p.hold = null; if (this.s.offer) this.s.offer = null; const c = this.s.coride; if (c && (c.h === slot || c.b === slot)) this.endRide('stopped'); this.story.say([{ who: 'sys', name: '', t: `${p.name} dropped out. Their bodies are safe where they stand.`, kind: 'sys' }]); }
  rejoin(slot: number) { const p = this.players[slot]; p.connected = true; p.bot = false; p.gone = 0; p.queue = []; p.seq = 0; p.ack = 0; }

  // ---------- requests from clients (validated here, never trusted) ----------
  input(slot: number, c: Cmd) { const p = this.players[slot]; if (!p.joined || p.bot) return; const n = (v: unknown, a: number, b: number) => (typeof v === 'number' && isFinite(v) ? Math.max(a, Math.min(b, v)) : 0); const k: Cmd = { s: n(c.s, 0, 1e9), x: n(c.x, -1, 1), z: n(c.z, -1, 1), t: n(c.t, -1, 1), st: n(c.st, -1, 1), run: !!c.run, yaw: n(c.yaw, -1e4, 1e4), pitch: n(c.pitch, -2, 2), brake: !!c.brake }; if (k.s <= p.seq) return; p.seq = k.s; p.queue.push(k); if (p.queue.length > 9) p.queue.splice(0, p.queue.length - 9); }
  request(slot: number, r: { a: string; [k: string]: unknown }) {
    const p = this.players[slot]; if (!p?.joined || (!p.connected && !p.bot)) return; const s = this.s, me = this.act(p);
    switch (r.a) {
      case 'switch': this.wantSwitch(p); break;
      case 'use': { if (r.id !== p.prompt?.id && !p.prompt?.alt?.some((x) => x.id === r.id)) return; if (p.pending) return; const id = String(r.id); if (id === p.prompt?.id && p.prompt?.hold) p.hold = { id, t: 0 }; else this.story.use(p, id); break; }
      case 'unuse': p.hold = null; break;
      case 'lock': this.lock(p); break;
      case 'lamp': { const b = p.active === 'h' ? (this.H(slot).on ? this.K(slot) : null) : this.K(slot); if (b) { b.lamp = b.lamp ? 0 : 1; this.ev('click', { x: b.x, z: b.z }); } else { me.torch = !me.torch; this.ev('click', { x: me.x, z: me.z }); } break; }
      case 'bell': { const b = p.active === 'b' ? this.K(slot) : me.on ? this.b(me.on) : null; if (b) { b.ring++; this.ev('bell', { id: b.id, x: b.x, z: b.z }); this.story.bell(p, b); } else { me.anim = 'wave'; me.talkT = 1.4; } break; }
      case 'whistle': this.whistle(p); break;
      case 'trade': this.offerTrade(p); break;
      case 'offer-yes': this.accept(p, Number(r.id)); break;
      case 'offer-no': if (s.offer && s.offer.id === r.id && s.offer.to === slot) { this.ev('declined', { by: slot, kind: s.offer.kind }); s.offer = null; } break;
      case 'stop': if (s.coride && (s.coride.h === slot || s.coride.b === slot)) this.endRide('stop'); break;
      case 'choose': if (s.choice && s.choice.id === r.id && (s.choice.to === slot || s.choice.to < 0 || !this.human(s.choice.to))) { const i = Number(r.i); if (i >= 0 && i < s.choice.o.length) { const c = s.choice; s.choice = null; this.story.chose(p, c.id, i); } } break;
      case 'ping': s.ping = s.ping.filter((q) => q.p !== slot); s.ping.push({ p: slot, x: Number(r.x) || 0, z: Number(r.z) || 0, t: 9 }); break;
      case 'offrec': p.offRec = !p.offRec; this.ev('offrec', { p: slot, on: p.offRec }); break;
      case 'brush': this.brush(p, r); break;
      case 'quick': p.quick = r.on && p.brush ? Math.max(p.quick, 1) : 0; break;
      case 'unbrush': p.brush = null; p.quick = 0; me.anim = 'idle'; break;
      case 'assist': { const q = this.players[other(slot)]; if (q.joined && !q.connected && !q.bot) { q.bot = true; this.story.say([{ who: 'sys', name: '', t: `Assist is minding ${q.name}'s seat. It is a helper, not a person, and it leaves the moment ${q.name} is back.`, kind: 'sys' }]); } break; }
      case 'pause': if (this.solo) s.paused = !!r.on; break;
      case 'skip': this.story.skip(slot); break;
    }
  }
  wantSwitch(p: Player, pair = false) {
    if (p.pending && !pair) { p.pending = null; this.ev('cancel', { p: p.slot }); return false; } if (!this.s.f.canSwitch) return false; p.brush = null; p.hold = null; const h = this.H(p.slot), to: Kind = p.active === 'h' ? 'b' : 'h'; const c = this.s.coride;
    if (c && (c.h === p.slot || c.b === p.slot)) { this.endRide('switch'); p.pending = { to, t: 0, pair }; return true; }
    if (p.active === 'h' && h.on) { p.pending = { to, t: 0, pair }; return true; } this.flip(p, to); return true;
  }
  flip(p: Player, to: Kind) { p.active = to; p.pending = null; p.swaps++; p.queue = []; const n = this.act(p), o = this.b((to === 'h' ? 'b' : 'h') + p.slot); p.last = { ...idleCmd(), yaw: n.yaw }; if (to === 'b') { n.goal = null; n.mode = 'hold'; o.mode = 'linger'; } else { if (o.mode !== 'follow') o.mode = 'hold'; if (n.anim !== 'sit') n.anim = 'idle'; } this.ev('switched', { p: p.slot, to }); this.story.flag('sw' + p.slot); if (to === 'b') this.story.flag('sb' + p.slot); }
  mount(p: Player, id: string) { const h = this.H(p.slot), b = this.b(id); if (h.on || b.rider || b.locked) return false; if (Math.hypot(h.x - b.x, h.z - b.z) > 2.4) return false; if (b.covered) { b.covered = false; } h.on = id; b.rider = h.id; b.parked = false; b.goal = null; b.mode = 'hold'; h.anim = 'idle'; h.x = b.x; h.z = b.z; p.last = { ...idleCmd(), yaw: b.yaw }; this.ev('mount', { x: b.x, z: b.z }); return true; }
  dismount(h: Body) { if (!h.on) return; const b = this.b(h.on); b.rider = null; h.on = null; b.speed = 0; b.steer = 0; b.lean = 0; b.parked = true; b.pedal = 0; h.yaw = b.yaw; for (const s of [.72, -.72]) { const m = { x: b.x + Math.cos(b.yaw) * s, z: b.z - Math.sin(b.yaw) * s }; const ox = m.x, oz = m.z; collide(m, .32, 'h', this.dyn()); h.x = m.x; h.z = m.z; if (Math.hypot(m.x - ox, m.z - oz) < .1) break; } h.vx = h.vz = h.speed = 0; this.ev('dismount', { x: b.x, z: b.z }); }
  lock(p: Player) { const h = this.H(p.slot), b = this.K(p.slot); if (p.active !== 'h') { this.ev('nolock', { p: p.slot }); return; } if (h.on === b.id) { if (Math.abs(b.speed) > 1) return; this.dismount(h); } if (Math.hypot(h.x - b.x, h.z - b.z) > 2.6 || b.rider) return; b.locked = !b.locked; b.goal = null; b.mode = 'hold'; b.speed = 0; this.ev('lock', { on: b.locked, x: b.x, z: b.z, id: b.id }); this.story.flag(b.locked ? 'locked' + p.slot : 'unlocked' + p.slot); this.story.flag('lockChoice' + p.slot); }
  whistle(p: Player) { const h = this.H(p.slot), b = this.K(p.slot); if (p.active !== 'h' || h.on) return; this.ev('whistle', { x: h.x, z: h.z }); if (b.locked) { this.story.say([{ who: b.id, name: b.name, t: '(a bell, from far off, and the sound of a lock holding)', b: 'Locked, love. Come and get me.', to: p.slot }]); return; } if (b.rider || Math.hypot(b.x - h.x, b.z - h.z) < 3) return; b.goal = { x: h.x + 1.2, z: h.z + 1.2, speed: 5 }; b.mode = 'errand'; b.parked = false; }
  // ---------- trade places & ride together ----------
  tradeOk(): boolean { const [a, b] = this.players; if (!a.joined || !b.joined || !this.s.f.canSwitch) return false; if (a.pending || b.pending || this.s.coride || a.active === b.active) return false; const near = (p: Player, q: Player) => { const h = this.H(p.slot), k = this.K(q.slot); return Math.hypot(h.x - k.x, h.z - k.z) < 9; }; return near(a, a) && near(b, b) && !this.H(0).on && !this.H(1).on || (near(a, b) && near(b, a) && !this.H(0).on && !this.H(1).on); }
  offerTrade(p: Player) { const o = this.s.offer; if (o && o.to === p.slot && o.kind === 'trade') return this.accept(p, o.id); if (!this.tradeOk()) { this.ev('notrade', { p: p.slot }); return; } if (o) return; this.s.offer = { kind: 'trade', from: p.slot, to: other(p.slot), t: 14, id: this.offerId++ }; this.ev('offer', { p: p.slot, kind: 'trade' }); }
  offerRide(p: Player) { if (this.s.offer) return; this.s.offer = { kind: 'ride', from: p.slot, to: other(p.slot), t: 14, id: this.offerId++ }; this.ev('offer', { p: p.slot, kind: 'ride' }); }
  accept(p: Player, id: number) {
    const o = this.s.offer; if (!o || o.id !== id || o.to !== p.slot) { this.ev('stale', { p: p.slot }); return; } this.s.offer = null; const a = this.players[0], b = this.players[1];
    if (o.kind === 'trade') { if (!this.tradeOk()) { this.ev('stale', { p: p.slot }); return; } a.brush = b.brush = null; this.flip(a, a.active === 'h' ? 'b' : 'h'); this.flip(b, b.active === 'h' ? 'b' : 'h'); this.ev('traded'); this.story.flag('traded'); }
    else { const rider = this.players[o.from].active === 'h' ? o.from : o.to, bk = other(rider); if (!this.rideOk(rider, bk)) { this.ev('stale', { p: p.slot }); return; } const h = this.H(rider), k = this.K(bk); if (h.on) this.dismount(h); h.on = k.id; k.rider = h.id; k.parked = false; k.goal = null; k.covered = false; this.s.coride = { h: rider, b: bk }; for (const q of this.players) { q.queue = []; q.last = { ...idleCmd(), yaw: k.yaw }; q.brush = null; } this.ev('coride'); this.story.flag('coride'); this.moment('coride', [0, 1], `Rode ${k.name}. ${k.name} steered. We are not discussing it.`, `Took ${h.name} for a spin. Heavier than advertised. Good torch work.`, 6); }
  }
  rideOk(r: number, b: number) { const h = this.H(r), k = this.K(b); return this.players[r].active === 'h' && this.players[b].active === 'b' && !h.on && !k.rider && !k.locked && Math.hypot(h.x - k.x, h.z - k.z) < 3.2; }
  endRide(why: string) { const c = this.s.coride; if (!c) return; const h = this.H(c.h), k = this.K(c.b); k.speed *= .2; this.dismount(h); this.s.coride = null; for (const q of this.players) { q.queue = []; q.last = { ...idleCmd(), yaw: k.yaw }; } this.ev('rideend', { why }); }
  // ---------- dust you can wipe ----------
  brush(p: Player, r: { [k: string]: unknown }) {
    const id = String(r.id); if (id !== 'b0' && id !== 'b1') return; const h = this.H(p.slot), k = this.b(id); if (p.active !== 'h' || h.on || Math.hypot(h.x - k.x, h.z - k.z) > 3.4) return; p.brush = id; h.anim = 'brush'; h.face = Math.atan2(k.x - h.x, k.z - h.z);
    if (Array.isArray(r.pts)) for (const q of (r.pts as number[][]).slice(0, 24)) this.wipe(id, q[0], q[1], r.big ? 4.6 : 3.1, .30);
  }
  /** u,v are atlas coordinates; a wipe never crosses into another part's tile */
  wipe(id: string, u: number, v: number, rad: number, k: number) {
    if (!(u >= 0 && u < 1 && v >= 0 && v < 1)) return; const m = this.masks[id], cx = u * MASK_W, cy = v * MASK_H, tx = Math.floor(cx / CELL) * CELL, ty = Math.floor(cy / CELL) * CELL; let ch = false; const R = Math.ceil(rad);
    for (let y = Math.max(ty, Math.floor(cy) - R); y < Math.min(ty + CELL, cy + R + 1); y++) for (let x = Math.max(tx, Math.floor(cx) - R); x < Math.min(tx + CELL, cx + R + 1); x++) { const d = Math.hypot(x + .5 - cx, y + .5 - cy) / rad; if (d > 1) continue; const i = y * MASK_W + x, o = m[i]; m[i] = Math.max(0, o - 255 * k * (1 - d * d)); if (m[i] !== o) ch = true; } if (ch) { this.maskDirty.add(id); this.s.f['wiped' + id] = 1; }
  }
  /** one held button does the whole job, badge first, seams left alone */
  private quickService(p: Player) { const id = p.brush!, n = p.quick++; const order = [5, 4, 0, 3, 1, 2]; const part = order[Math.min(5, Math.floor(n / 38))]; const k = n % 38, side = k & 1, j = k >> 1; const u = (part + .13 + .247 * (j % 4)) / PARTS, v = (side + .1 + .2 * Math.floor(j / 4)) / 2; this.wipe(id, u, v, 7, .6); if (n % 8 === 0) this.ev('scrub', { x: this.b(id).x, z: this.b(id).z }); if (n > 38 * 6) p.quick = 0; }
  /** mean dust 0..1 on a part (both sides, or the cleaner side for things with a face) */
  partDust(id: string, part: number, best = false) { const m = this.masks[id]; const s = [0, 0]; for (let side = 0; side < 2; side++) for (let y = 3; y < CELL - 3; y++) for (let x = 3; x < CELL - 3; x++) s[side] += m[(side * CELL + y) * MASK_W + part * CELL + x]; const n = (CELL - 6) ** 2 * 255; return best ? Math.min(s[0], s[1]) / n : (s[0] + s[1]) / (2 * n); }
  meanDust(id: string) { let s = 0; for (let p = 0; p < PARTS; p++) s += this.partDust(id, p); return s / PARTS; }
  scrub(id: string, k: number) { const m = this.masks[id]; for (let i = 0; i < m.length; i++) m[i] = Math.max(18, m[i] - k); this.maskDirty.add(id); }
  moment(k: string, p: number[], h: string, b: string, w: number) { if (p.some((i) => this.players[i].offRec)) return; if (this.s.moments.some((m) => m.k === k)) return; this.s.moments.push({ k, p, h, b, w }); }

  // ---------- one tick ----------
  step() {
    const s = this.s; if (s.paused) return; this.tick++; this.time += DT; s.chT += DT; const dyn = this.dyn();
    if (s.storm.on) { s.storm.t += DT; }
    for (const p of this.players) {
      if (!p.joined) continue; if (!p.connected && !p.bot) { p.gone += DT; } if (p.bot) this.story.botThink(p);
      let c: Cmd | undefined = p.queue.shift(); if (c) { p.last = c; p.ack = c.s; p.starve = 0; } else if (++p.starve > 10 && !p.bot) p.last = { ...p.last, x: 0, z: 0, t: 0, st: 0 }; c = p.last; const ride = s.coride && (s.coride.h === p.slot || s.coride.b === p.slot);
      const a = this.act(p); a.lookYaw = wrap(c.yaw - a.yaw); a.lookPitch = c.pitch;
      if (ride) { if (s.coride!.h === p.slot) { const bk = this.players[s.coride!.b].last; const k = this.K(s.coride!.b); const cc: Cmd = { ...c, st: bk.st, t: bk.t < -.3 ? -1 : c.t, brake: c.brake || bk.brake }; stepBike(k, cc, this.dustHere(k.x, k.z), dyn, true); k.pedal = c.t > 0 ? 3 + k.speed : 0; const h = this.H(p.slot); h.x = k.x; h.z = k.z; h.yaw = k.yaw; h.lookYaw = wrap(c.yaw - k.yaw); } }
      else {
        if (!p.brush) p.quick = 0; if (p.brush) { const q = this.b(p.brush), w = this.H(p.slot); if (p.active !== 'h' || Math.hypot(q.x - w.x, q.z - w.z) > 3.4 || q.rider) { p.brush = null; w.anim = 'idle'; } }
        const still = !!p.pending || !!p.brush || !!p.hold; const b = this.ctrl(p); const cc = still ? { ...idleCmd(), brake: true, yaw: c.yaw } : { ...c };
        if (p.bot && b.goal && !still) { /* Assist walks to its own mark, below, like any neighbour */ }
        else if (b.kind === 'h') { if (b.anim === 'sit' || b.anim === 'crouch') { if (Math.hypot(cc.x, cc.z) > .3) b.anim = 'idle'; else { cc.x = cc.z = 0; } } if (Math.hypot(cc.x, cc.z) > .1 && b.talkT <= 0) b.anim = 'idle'; stepHuman(b, cc, this.dustHere(b.x, b.z), dyn); if (p.brush) { const k = this.b(p.brush); b.yaw = Math.atan2(k.x - b.x, k.z - b.z); } }
        else if (b.locked || this.players.some((o) => o.brush === b.id)) { b.goal = null; b.steer += (cc.st * .7 - b.steer) * .2; b.speed = 0; b.lean += (cc.st * .13 - b.lean) * .1; b.pedal = cc.t > 0 ? 2.2 : 0; b.parked = !cc.st; } else { if (b.covered && Math.abs(cc.t) > .1) b.covered = false; if (b.id === 'b0' && s.f.hugging) cc.brake = true; stepBike(b, cc, this.dustHere(b.x, b.z), dyn, !!b.rider); b.parked = !b.rider && Math.abs(b.speed) < .05 && cc.t === 0; b.pedal = b.rider ? (cc.t > 0 ? 2.5 + b.speed * .9 : 0) : 0; if (b.rider) { const h = this.b(b.rider); h.x = b.x; h.z = b.z; h.yaw = b.yaw; } }
        if (p.pending) { p.pending.t += DT; const h = this.H(p.slot); if (h.on) { const k = this.b(h.on); if (Math.abs(k.speed) < .25 && p.pending.t > .25) { this.dismount(h); p.pending.t = 0; if (p.pending.then === 'off') p.pending = null; } } else if (p.pending.t > .35) this.flip(p, p.pending.to); }
      }
      if (p.brush && p.quick) this.quickService(p);
      if (p.hold) { const pr = p.prompt; if (!pr || pr.id !== p.hold.id) p.hold = null; else { p.hold.t += DT; this.story.holding(p, p.hold.id, p.hold.t); if (p.hold && p.hold.t >= (pr.hold ?? 1)) { const id = p.hold.id; p.hold = null; this.story.use(p, id); } } }
      if (p.connected && !p.bot && this.tick % 3 === p.slot) { p.prompt = this.story.prompt(p); }
    }
    if (s.offer) { s.offer.t -= DT; if (s.offer.t <= 0) s.offer = null; else if (this.players[s.offer.to].bot && s.offer.t < 12.6) { this.accept(this.players[s.offer.to], s.offer.id); } }
    for (const q of s.ping) q.t -= DT; s.ping = s.ping.filter((q) => q.t > 0);
    // everyone else
    for (const b of this.bodies.values()) {
      if (b.talkT > 0) { b.talkT -= DT; if (b.talkT <= 0 && b.anim === 'wave') b.anim = 'idle'; }
      const mine = b.owner >= 0 && b.owner < 2; const driven = mine && this.players[b.owner].joined && this.ctrl(this.players[b.owner]) === b && !(this.players[b.owner].bot && b.goal); if (driven || b.rider || b.on) { this.expose(b); continue; }
      if (b.goal && !b.locked) this.walkGoal(b, dyn); else if (b.kind === 'b') { if (Math.abs(b.speed) > .02) stepBike(b, { ...idleCmd(), brake: true }, 0, dyn, false); else { b.speed = 0; b.parked = b.id !== 'uno' || b.mode === 'hold'; b.lean *= .9; } } else { b.vx *= .8; b.vz *= .8; b.speed = 0; if (b.face !== null) b.yaw = wrap(b.yaw + wrap(b.face - b.yaw) * .12); }
      this.expose(b);
    }
    this.separate(); this.story.tick();
  }
  private walkGoal(b: Body, dyn: Box[]) {
    const g = b.goal!; let gx = g.x, gz = g.z; if (g.follow) { const t = this.b(g.follow); gx = t.x - Math.sin(t.yaw) * (g.off ?? 2) + Math.cos(t.yaw) * .9; gz = t.z - Math.cos(t.yaw) * (g.off ?? 2) - Math.sin(t.yaw) * .9; }
    if (!g.path || (g.follow && this.tick % 20 === 0)) g.path = findPath(b.x, b.z, gx, gz, b.kind, this.s.east > .5); const n = g.path[0]; const dx = n[0] - b.x, dz = n[1] - b.z, d = Math.hypot(dx, dz); const last = g.path.length === 1;
    if (d < (last ? (b.kind === 'b' ? .55 : .25) : 1.0)) { if (!last) { g.path.shift(); return; } if (!g.follow) { b.goal = null; if (g.yaw !== undefined) b.face = g.yaw; if (b.kind === 'b') { b.speed = 0; b.parked = true; if (g.yaw !== undefined) b.yaw = g.yaw; } if (g.then) this.story.arrived(b, g.then); return; } }
    const sp = g.speed * (1 - .5 * this.dustHere(b.x, b.z)) * (last ? Math.min(1, .25 + d / (b.kind === 'b' ? 3 : 1)) : 1);
    if (b.kind === 'h') { const c = idleCmd(); const k = sp / 1.95; c.x = dx / Math.max(d, .01) * Math.min(1, k); c.z = dz / Math.max(d, .01) * Math.min(1, k); if (k > 1.1) { c.run = true; const q = sp / 4.3; c.x = dx / d * q; c.z = dz / d * q; } if (b.anim !== 'wave') b.anim = 'idle'; b.face = null; stepHuman(b, c, 0, dyn); }
    else { const err = wrap(Math.atan2(dx, dz) - b.yaw); const c = idleCmd(); b.parked = false; if (Math.abs(err) > 1.9 && d < 3.5) { b.yaw = wrap(b.yaw + Math.sign(err) * 2.4 * DT); b.speed *= .9; return; } c.st = Math.max(-1, Math.min(1, err * 2.2)); const want = sp * (Math.abs(err) > .8 ? .45 : 1); c.t = b.speed < want ? Math.min(1, want / 4.4 + .1) : 0; if (b.speed > want + 1) c.t = -1; if (Math.abs(err) > 1) b.yaw = wrap(b.yaw + Math.sign(err) * 1.1 * DT); stepBike(b, c, 0, dyn, false); b.speed = Math.min(b.speed, Math.max(want, 0)); }
  }
  private expose(b: Body) { const d = this.dustHere(b.x, b.z); if (d < .02) return; if (b.kind === 'h') { b.dust = Math.min(.95, b.dust + d * DT * .012); return; } const cov = b.covered ? .14 : 1; b.dust = Math.min(.96, b.dust + d * cov * DT * .022); const m = this.masks[b.id]; if (m && this.tick % 15 === b.owner) { const k = Math.ceil(d * cov * 15 * DT * 255 * .0225); const cap = b.covered ? 92 : 246; for (let i = 0; i < m.length; i++) if (m[i] < cap) m[i] = Math.min(cap, m[i] + k); this.maskDirty.add(b.id); } }
  private separate() { // people and parked bikes politely nudge apart
    const L = [...this.bodies.values()].filter((b) => !b.on && !b.hidden); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j]; const dx = b.x - a.x, dz = b.z - a.z; if (Math.abs(dx) > 1.2 || Math.abs(dz) > 1.2) continue; const d = Math.hypot(dx, dz), R = a.kind === 'h' && b.kind === 'h' ? .55 : a.kind === 'b' && b.kind === 'b' ? .8 : .5; if (d >= R || d < 1e-4) continue; const moving = (q: Body) => !q.locked && (q.speed > .3 && !q.goal) && q.owner >= 0; const mv = [moving(a), moving(b)]; if (!mv[0] && !mv[1]) continue; const k = (R - d) / d * .5; if (mv[0]) { a.x -= dx * k; a.z -= dz * k; } if (mv[1]) { b.x += dx * k; b.z += dz * k; } } }
  gust(x: number, z: number) { return gustAt(this.s.storm, x, z, this.time); }

  // ---------- wire ----------
  snapshot() { const r = (v: number, k = 100) => Math.round(v * k) / k; const B: unknown[] = []; for (const b of this.bodies.values()) if (!b.hidden) B.push([b.id, r(b.x, 1000), r(b.z, 1000), r(b.yaw, 1000), r(b.speed), r(b.steer), r(b.lean), b.anim, (b.locked ? 1 : 0) | (b.covered ? 2 : 0) | (b.parked ? 4 : 0) | (b.torch ? 8 : 0) | (b.lamp ? 16 : 0) | (b.goggles ? 32 : 0), b.on ?? 0, r(b.dust), b.ring, r(b.pedal, 10), r(b.lookYaw), r(b.lookPitch), b.talkT > 0 && b.anim !== 'wave' ? 1 : 0, b.prop ?? 0]); return { k: this.tick, t: r(this.time, 1000), b: B }; }
  priv(slot: number) { const p = this.players[slot], b = this.ctrl(p); return { a: p.ack, act: p.active, ctl: b.id, k: [b.x, b.z, b.yaw, b.speed, b.steer, b.lean, b.vx, b.vz], pend: p.pending ? 1 : 0, pr: p.prompt, hd: p.hold ? p.hold.t : 0, br: p.brush, rec: p.offRec ? 1 : 0, still: p.pending || p.brush || p.hold ? 1 : 0, sw: p.swaps, tr: this.tradeOk() ? 1 : 0 }; }
  pub() { const { moments: _m, ...s } = this.s; return { ...s, obj: this.players.map((p) => (p.joined ? this.story.objective(p) : null)), pl: this.players.map((p) => ({ name: p.name, on: p.connected, bot: p.bot, joined: p.joined, act: p.active, pend: !!p.pending, look: p.look, off: p.offRec, gone: p.gone > 4 && !p.bot })), names: Object.fromEntries([...this.bodies.values()].map((b) => [b.id, [b.name, b.kind, b.look]])) }; }
  save() { return JSON.stringify({ v: 1, solo: this.solo, time: this.time, tick: this.tick, s: this.s, bodies: [...this.bodies.values()], players: this.players.map((p) => ({ ...p, queue: [], prompt: null, brush: null, hold: null, pending: null, connected: false })), masks: Object.fromEntries(Object.entries(this.masks).map(([k, m]) => [k, Array.from(m)])), story: this.story.save() }); }
  static load(j: string) { const d = JSON.parse(j); if (d.v !== 1) throw new Error('save version'); const g = new Game({ solo: d.solo, seed: d.s.seed }); g.time = d.time; g.tick = d.tick; g.s = d.s; g.bodies = new Map(d.bodies.map((b: Body) => [b.id, b])); d.players.forEach((p: Player, i: number) => { Object.assign(g.players[i], p, { seq: 0, ack: 0 }); }); for (const k in d.masks) g.masks[k] = Uint8Array.from(d.masks[k]); g.story.load(d.story); return g; }
}
export { RACK, RING, YARD, BARB_FRONT };
