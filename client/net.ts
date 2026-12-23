import type { Cmd } from '../sim/step';
import { Game } from '../sim/game';
import { Room, type In, type Member, type Out } from '../sim/room';
/** The game talks to a Link and cannot tell a server from the in-page world used for solo. */
export interface Link { send(m: In): void; close(): void; solo: boolean; ping: number }
export interface Hello { name: string; look: unknown; create?: boolean; room?: string; token?: string }
export const SPACE = 'ybisop:'; // this game's own save namespace
const mem = new Map<string, string>();
export const store = { get(k: string) { try { return localStorage.getItem(SPACE + k) ?? mem.get(k) ?? null; } catch { return mem.get(k) ?? null; } }, set(k: string, v: string) { mem.set(k, v); try { localStorage.setItem(SPACE + k, v); } catch { /* private mode: keep it for this visit */ } }, del(k: string) { mem.delete(k); try { localStorage.removeItem(SPACE + k); } catch { /* fine */ } } };
export class Remote implements Link {
  solo = false; ping = 0; ws!: WebSocket; tries = 0; dead = false; joined = false; lag = Number(new URLSearchParams(location.search).get('lag') ?? 0); private iv = 0;
  constructor(public url: string, public hello: Hello, public on: (m: Out) => void, public state: (s: 'open' | 'lost' | 'back' | 'failed', why?: string) => void) { this.open(); }
  private open() {
    const ws = this.ws = new WebSocket(this.url); ws.onopen = () => { ws.send(JSON.stringify({ t: 'hello', ...this.hello })); }; ws.onmessage = (e) => { const f = () => { const m = JSON.parse(e.data) as Out; if (m.t === 'joined') { const back = this.joined; this.joined = true; this.tries = 0; this.hello = { ...this.hello, create: false, room: m.room as string, token: m.token as string }; clearInterval(this.iv); this.iv = window.setInterval(() => this.send({ t: 'echo', n: performance.now() }), 2000); this.state(back ? 'back' : 'open'); } if (m.t === 'echo') { this.ping = performance.now() - (m.n as number); return; } if (m.t === 'err' && !this.joined) { this.dead = true; this.state('failed', m.m as string); ws.close(); return; } this.on(m); }; this.lag ? setTimeout(f, this.lag / 2) : f(); };
    ws.onclose = () => { if (this.dead) return; clearInterval(this.iv); if (!this.joined && this.tries > 1) { this.dead = true; this.state('failed', 'The room server isn’t answering. Is it running?'); return; } this.state('lost'); setTimeout(() => { if (!this.dead) this.open(); }, Math.min(6000, 500 * 1.7 ** this.tries++)); };
  }
  send(m: In) { const f = () => { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }; this.lag ? setTimeout(f, this.lag / 2) : f(); }
  close() { this.dead = true; clearInterval(this.iv); this.ws.close(); }
}
export class Local implements Link {
  solo = true; ping = 0; room: Room; me: Member; private iv = 0; private last = performance.now(); private acc = 0; private savedAt = 0; manual = false;
  constructor(hello: Hello, public on: (m: Out) => void, resume: boolean, seed = Math.floor(Math.random() * 999)) {
    let g: Game | null = null; if (resume) { try { g = Game.load(store.get('solo')!); g.rejoin(0); } catch { g = null; } } if (!g) { g = new Game({ solo: true, seed }); g.join(0, hello.name, hello.look, 'solo'); g.join(1, 'Assist', null, '', true); } else { g.players[1].bot = true; g.players[1].connected = true; g.players[0].look = hello.look; g.players[0].name = hello.name; }
    this.room = new Room(g); this.me = this.room.enter(0, (m) => this.on(m)); queueMicrotask(() => this.on({ t: 'joined', room: '', slot: 0, token: '', solo: true })); this.iv = window.setInterval(() => { if (this.manual) return; const n = performance.now(); this.acc = Math.min(.2, this.acc + (n - this.last) / 1000); this.last = n; while (this.acc >= 1 / 30) { this.acc -= 1 / 30; this.room.step(); } if (n - this.savedAt > 8000 && g!.s.ch < 7) { this.savedAt = n; this.save(); } if (g!.s.ch === 7) store.del('solo'); }, 1000 / 60);
  }
  save() { store.set('solo', this.room.g.save()); }
  send(m: In) { if (m.t === 'echo') return; this.room.receive(this.me, m); }
  close() { clearInterval(this.iv); if (this.room.g.s.ch < 7) this.save(); }
}
export type { Cmd };
