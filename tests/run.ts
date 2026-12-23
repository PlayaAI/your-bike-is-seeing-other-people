/** Acceptance tests for the shared simulation and the room server. No browser, no graphics.  npm test [name filter] */
import { spawn } from 'node:child_process'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import WebSocket from 'ws';
import { Game } from '../sim/game'; import { Room, type Out } from '../sim/room'; import { idleCmd, type Cmd } from '../sim/step'; import { dustAt, frontPos } from '../sim/weather'; import { playthrough } from './drive';
type T = { name: string; f: () => void | Promise<void> }; const tests: T[] = []; const test = (name: string, f: T['f']) => tests.push({ name, f });
const ok = (c: unknown, m: string) => { if (!c) throw new Error(m); }; const near = (a: number, b: number, e: number, m: string) => ok(Math.abs(a - b) <= e, `${m}: ${a} vs ${b}`);
let seq = 1; const cmd = (c: Partial<Cmd> = {}): Cmd => ({ ...idleCmd(), ...c, s: seq++ });
/** two people on open playa, story past the first lesson, everyone off their bikes */
function duo() {
  const g = new Game({ solo: false, seed: 3 }); g.join(0, 'Ana', null, 'a'); g.join(1, 'Ben', null, 'b'); run(g, .1); for (const i of [0, 1]) { g.dismount(g.H(i)); g.players[i].pending = null; const x = 120 + i * 2, z = 40; Object.assign(g.K(i), { x, z, yaw: 0, speed: 0 }); Object.assign(g.H(i), { x: x + .9, z, yaw: 0 }); }
  g.s.f.canSwitch = 1; g.events.length = 0; return g;
}
function run(g: Game, secs: number, a: Partial<Cmd> = {}, b: Partial<Cmd> = {}) { for (let i = 0; i < Math.round(secs * 30); i++) { g.input(0, cmd(a)); g.input(1, cmd(b)); g.step(); } }
const at = (b: { x: number; z: number }) => [b.x, b.z] as const; const moved = (b: { x: number; z: number }, p: readonly [number, number]) => Math.hypot(b.x - p[0], b.z - p[1]);
const evs = (g: Game, e: string) => g.events.filter((x) => x.e === e).length; const sw = (g: Game, i: number) => g.request(i, { a: 'switch' });

test('all four human/bike combinations: each input moves only the body it should', () => {
  for (const [a, b] of [['h', 'h'], ['h', 'b'], ['b', 'h'], ['b', 'b']] as const) {
    const g = duo(); if (a === 'b') sw(g, 0); if (b === 'b') sw(g, 1); run(g, .5); ok(g.players[0].active === a && g.players[1].active === b, `wanted ${a}${b}`);
    const go = (k: string) => (k === 'h' ? { z: 1 } : { t: 1 }); const P = ['h0', 'b0', 'h1', 'b1'].map((id) => at(g.b(id))); run(g, 2, go(a)); ok(moved(g.act(g.players[0]), P[a === 'h' ? 0 : 1]) > 1.5, `${a}${b}: player 1 did not move`); ok(moved(g.b('h1'), P[2]) < .6 && moved(g.b('b1'), P[3]) < .6, `${a}${b}: player 1 moved player 2`);
    const q = at(g.act(g.players[1])); run(g, 2, {}, go(b)); ok(moved(g.act(g.players[1]), q) > 1.5, `${a}${b}: player 2 did not move`);
  }
});
test('paired swap refused: nobody changes body', () => { const g = duo(); sw(g, 1); run(g, .5); g.request(0, { a: 'trade' }); ok(g.s.offer?.to === 1, 'no offer made'); g.request(1, { a: 'offer-no', id: g.s.offer!.id }); run(g, .5); ok(!g.s.offer && g.players[0].active === 'h' && g.players[1].active === 'b', 'bodies changed'); ok(evs(g, 'declined') === 1, 'nobody was told'); });
test('paired swap ignored: the offer lapses, and an old yes does nothing', () => { const g = duo(); sw(g, 1); run(g, .5); g.request(0, { a: 'trade' }); const id = g.s.offer!.id; run(g, 15); ok(!g.s.offer, 'offer still open'); g.request(1, { a: 'offer-yes', id }); run(g, .2); ok(g.players[0].active === 'h' && evs(g, 'traded') === 0, 'a stale yes was honoured'); });
test('paired swap: the person asking cannot answer for the other', () => { const g = duo(); sw(g, 1); run(g, .5); g.request(0, { a: 'trade' }); g.request(0, { a: 'offer-yes', id: g.s.offer!.id }); ok(g.players[0].active === 'h' && g.s.offer, 'self-accepted'); });
test('paired swap accepted: both change in the same tick', () => { const g = duo(); sw(g, 1); run(g, .5); g.request(0, { a: 'trade' }); g.request(1, { a: 'offer-yes', id: g.s.offer!.id }); ok(g.players[0].active === 'b' && g.players[1].active === 'h', 'did not trade together'); });
test('both switch on the same tick', () => { const g = duo(); sw(g, 0); sw(g, 1); g.step(); ok(g.players[0].active === 'b' && g.players[1].active === 'b', 'one was lost'); sw(g, 1); sw(g, 0); g.step(); ok(g.players[0].active === 'h' && g.players[1].active === 'h', 'did not come back'); });
test('switch while mounted: rolls to a stop, steps off, then switches', () => {
  const g = duo(); ok(g.mount(g.players[0], 'b0'), 'could not mount'); run(g, 3, { t: 1 }); ok(g.b('b0').speed > 3, 'not riding'); sw(g, 0); ok(g.players[0].active === 'h', 'switched at speed'); run(g, 3, { t: 1 }); ok(g.players[0].active === 'b' && !g.b('h0').on && !g.b('b0').rider, 'still mounted'); ok(moved(g.b('h0'), at(g.b('b0'))) > .4, 'human left inside the bike');
  const h = duo(); h.mount(h.players[0], 'b0'); run(h, 3, { t: 1 }); sw(h, 0); run(h, .1); sw(h, 0); run(h, 1.5, { t: 1 }); ok(h.players[0].active === 'h' && h.b('h0').on === 'b0', 'changing your mind did not cancel');
});
test('switch during a shared ride: stops the ride, both land safe', () => {
  for (const who of [0, 1]) { const g = duo(); sw(g, 1); run(g, .5); Object.assign(g.H(0), { x: g.K(1).x + 1, z: g.K(1).z }); g.offerRide(g.players[0]); g.request(1, { a: 'offer-yes', id: g.s.offer!.id }); ok(g.s.coride, 'ride did not start'); const p = at(g.K(1)); run(g, 3, { t: 1 }, {}); ok(moved(g.K(1), p) > 4, 'ride did not move'); sw(g, who); run(g, 2); ok(!g.s.coride && !g.H(0).on && !g.K(1).rider, 'still riding'); ok(g.players[who].active === (who ? 'h' : 'b'), 'switch lost'); }
});
test('either rider can stop a shared ride at once', () => { for (const who of [0, 1]) { const g = duo(); sw(g, 1); run(g, .5); Object.assign(g.H(0), { x: g.K(1).x + 1, z: g.K(1).z }); g.offerRide(g.players[0]); g.request(1, { a: 'offer-yes', id: g.s.offer!.id }); run(g, 1, { t: 1 }); g.request(who, { a: 'stop' }); ok(!g.s.coride && !g.H(0).on, 'stop ignored'); } });
test('disconnect during service: work kept, bodies kept, seat given back', () => {
  const g = duo(); g.s.f.badge0 = 0; g.request(0, { a: 'brush', id: 'b0', pts: [[.1, .2], [.12, .2]] }); ok(g.players[0].brush === 'b0', 'not brushing'); const m = Uint8Array.from(g.masks.b0), h = at(g.H(0)); g.leave(0); run(g, 3); ok(!g.players[0].brush, 'brush still held'); ok(m.every((v, i) => v === g.masks.b0[i]), 'cleaned surface changed'); near(moved(g.H(0), h), 0, .3, 'body drifted');
  g.request(1, { a: 'assist' }); ok(g.players[0].bot, 'Assist did not sit in'); g.rejoin(0); ok(!g.players[0].bot && g.players[0].connected, 'seat not returned'); seq = 1; const z = g.H(0).z; run(g, 1, { z: 1 }); ok(Math.abs(g.H(0).z - z) > .5, 'returning player with a fresh page cannot move');
});
test('lock is honoured by everyone', () => {
  const g = duo(); g.request(0, { a: 'lock' }); ok(g.K(0).locked, 'not locked'); const p = at(g.K(0)); ok(!g.mount(g.players[1], 'b0') && !g.mount(g.players[0], 'b0'), 'someone rode a locked bike'); g.request(0, { a: 'whistle' }); run(g, 3); sw(g, 0); run(g, 3, { t: 1, st: 1 }); ok(moved(g.K(0), p) < .05, 'a locked bike moved'); g.request(0, { a: 'lock' }); ok(g.K(0).locked, 'a bike unlocked itself');
});
test('off the record means nothing is written down', () => { const g = duo(); g.request(0, { a: 'offrec' }); g.moment('x', [0], 'h', 'b', 9); ok(!g.s.moments.some((m) => m.k === 'x'), 'it was written down'); g.moment('y', [1], 'h', 'b', 9); ok(g.s.moments.some((m) => m.k === 'y'), 'the other player lost theirs'); });
test('same storm, covered bike comes out cleaner than the exposed one', () => {
  const g = duo(); g.masks.b0.fill(26); g.masks.b1.fill(26); g.K(0).covered = true; g.s.storm.on = true; g.s.storm.t = 0; for (let i = 0; i < 130 * 30; i++) { g.s.storm.t += 1 / 30; (g as unknown as { tick: number }).tick++; for (const id of ['b0', 'b1']) (g as unknown as { expose(b: unknown): void }).expose(g.b(id)); }
  const c = g.meanDust('b0'), e = g.meanDust('b1'); console.log(`      covered ${(c * 100).toFixed(0)}% dust, exposed ${(e * 100).toFixed(0)}%`); ok(e > .8 && c < .45, 'cover makes no real difference');
});
test('one storm: same front for every place it is asked', () => { const g = duo(); g.s.storm.on = true; g.s.storm.t = 0; ok(dustAt(g.s.storm, 0, 0) < .01, 'arrived early'); let first = -1, last = -1; for (let t = 0; t < 140; t += .5) { g.s.storm.t = t; if (dustAt(g.s.storm, 0, 0) > .5) { if (first < 0) first = t; last = t; } } ok(first > 15 && last - first > 40, `storm timing ${first}..${last}`); ok(frontPos(g.s.storm) > 0, 'never passed'); });

test('badge found without a perfect clean', () => {
  const seen: number[] = []; playthrough({ solo: true, seed: 5, a: {}, max: 1500, each: (g) => { for (const i of [0, 1]) if (g.s.f['badge' + i] && seen[i] === undefined) seen[i] = g.meanDust('b' + i); } }); console.log(`      dust left when badges appeared: ${seen.map((x) => (x * 100).toFixed(0) + '%').join(', ')}`); ok(seen.length === 2 && seen.every((x) => x > .3), 'needed a near-spotless bike');
});
test('quick service still reveals the clue', () => {
  const g = duo(); g.s.ch = 3; g.masks.b0.fill(220); Object.assign(g.H(0), { x: g.K(0).x + 1, z: g.K(0).z }); g.request(0, { a: 'brush', id: 'b0' }); g.request(0, { a: 'quick', on: true }); let t = 0; for (; t < 12 && !g.s.f.badge0; t += .1) run(g, .1); console.log(`      badge after ${t.toFixed(1)} s of holding one button, ${(g.meanDust('b0') * 100).toFixed(0)}% dust left`); ok(g.s.f.badge0, 'badge never showed');
});
test('both clients are told the same weather, surface and pace', () => {
  const g = duo(), r = new Room(g), S = [{} as Record<string, unknown>, {} as Record<string, unknown>]; [0, 1].forEach((i) => r.enter(i, (m: Out) => { if (m.t === 'pub') Object.assign(S[i], m.s); if (m.t === 'mask') S[i]['mask' + m.id] = m.d; })); g.s.storm.on = true; g.s.ch = 3; r.receive(r.members[0], { t: 'req', r: { a: 'brush', id: 'b0', pts: [[.1, .2], [.3, .7]] } }); for (let i = 0; i < 300; i++) r.step(); for (const k of ['storm', 'barb', 'maskb0', 'maskb1']) ok(S[0][k] && JSON.stringify(S[0][k]) === JSON.stringify(S[1][k]), `${k} differs`);
});
test('save and load keep the ride', () => { const g = duo(); sw(g, 1); g.masks.b0[50] = 7; run(g, 1); const h = Game.load(JSON.parse(JSON.stringify(g.save()))); ok(h.players[1].active === 'b' && h.masks.b0[50] === 7 && h.b('juno'), 'state lost'); near(h.b('b0').x, g.b('b0').x, .01, 'bike moved'); });
const R: [string, Parameters<typeof playthrough>[0]][] = [['solo', { solo: true, seed: 0, a: {} }], ['solo, bike locked and covered', { solo: true, seed: 4, a: { lock: true, cover: true } }], ['both locked', { solo: false, seed: 1, a: { lock: true, cover: true }, b: { lock: true } }], ['one locked, one wandering', { solo: false, seed: 2, a: { lock: true }, b: {} }], ['one stays a bike', { solo: false, seed: 6, a: {}, b: { preferBike: true } }], ['both pages burned', { solo: false, seed: 7, a: { keep: 1 }, b: { keep: 1 } }]];
for (const [n, o] of R) test(`whole story: ${n}`, () => { const r = playthrough({ ...o, max: 1800 }); ok(r.g.s.ch === 7, `stuck in chapter ${r.g.s.ch}`); ok(r.lines.some((l) => /expecting you/.test(l)), 'Kevin never got his badge'); ok(r.g.s.journals, 'no journals'); console.log(`      ${(r.secs / 60).toFixed(1)} min for a script that never stops to look`); });
test('server: codes, seats, strangers, reconnects, over real sockets on localhost', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ybisop-')), PORT = '4631'; const sv = spawn(process.execPath, ['--import', 'tsx', 'server/main.ts', '--dev'], { env: { ...process.env, PORT, HOST: '127.0.0.1', YBISOP_SAVES: dir }, stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    await new Promise<void>((r) => sv.stdout.on('data', (d) => /localhost/.test(String(d)) && r()));
    const join = (h: object) => new Promise<{ m: Out; ws: WebSocket; log: Out[] }>((res) => { const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`), log: Out[] = []; ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', name: 'x', look: null, ...h }))); ws.on('message', (d) => { const m = JSON.parse(String(d)); log.push(m); if (m.t === 'joined' || m.t === 'err') res({ m, ws, log }); }); }); const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const a = await join({ create: true }); ok(/^[A-Z]{5}$/.test(String(a.m.room)), 'bad code'); const b = await join({ room: a.m.room }); ok(b.m.slot === 1, 'second seat'); const c = await join({ room: a.m.room }); ok(c.m.t === 'err', 'a third person got in'); const d = await join({ room: 'ZZZZZ' }); ok(d.m.t === 'err', 'made-up code worked'); b.ws.close(); await wait(200); const e = await join({ room: a.m.room, token: 'guess' }); ok(e.m.t === 'err', 'a stranger took the empty seat'); const f = await join({ room: a.m.room, token: b.m.token }); ok(f.m.slot === 1, 'reconnect lost the seat');
    a.ws.send('not json'); a.ws.send(JSON.stringify({ t: 'req', r: { a: 'brush', id: '__proto__', pts: [['x']] } })); a.ws.send(JSON.stringify({ t: 'in', c: [{ s: 1e99, x: 'NaN' }] })); await wait(300); const n = a.log.length; await wait(300); ok(a.log.length > n, 'server stopped after junk'); for (const w of [a, c, d, e, f]) w.ws.close(); await wait(200);
  } finally { sv.kill(); await new Promise((r) => sv.on('exit', r)); rmSync(dir, { recursive: true, force: true }); }
});
test('server: behind a proxy each player has their own wrong-code allowance; without TRUST_PROXY the header is ignored', async () => {
  for (const trust of ['1', '']) { const dir = mkdtempSync(join(tmpdir(), 'ybisop-')), PORT = trust ? '4635' : '4636'; const sv = spawn(process.execPath, ['--import', 'tsx', 'server/main.ts', '--dev'], { env: { ...process.env, PORT, HOST: '127.0.0.1', YBISOP_SAVES: dir, TRUST_PROXY: trust }, stdio: ['ignore', 'pipe', 'inherit'] });
    try { await new Promise<void>((r) => sv.stdout.on('data', (d) => /localhost/.test(String(d)) && r())); const ask = (who: string) => new Promise<string>((res) => { const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, { headers: { 'x-forwarded-for': `9.9.9.9, ${who}` } }); ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', room: 'ZZZZZ' }))); ws.on('message', (d) => { res(JSON.parse(String(d)).m); ws.close(); }); });
      for (let i = 0; i < 25; i++) await ask('10.0.0.1'); ok(/Too many/.test(await ask('10.0.0.1')), 'no limit'); const b = await ask('10.0.0.2'); ok(trust ? /No ride/.test(b) : /Too many/.test(b), `trust=${trust}: ${b}`);
    } finally { sv.kill(); await new Promise((r) => sv.on('exit', r)); rmSync(dir, { recursive: true, force: true }); } }
});
test('server: a ride survives a restart, even one that lands as the last player leaves', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ybisop-')), PORT = '4637'; const up = async () => { const sv = spawn(process.execPath, ['--import', 'tsx', 'server/main.ts', '--dev'], { env: { ...process.env, PORT, HOST: '127.0.0.1', YBISOP_SAVES: dir }, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise<void>((r) => sv.stdout.on('data', (d) => /localhost/.test(String(d)) && r())); return sv; }; const down = async (sv: Awaited<ReturnType<typeof up>>) => { const e = new Promise((r) => sv.on('exit', r)); sv.kill('SIGTERM'); await e; };
  const hi = (h: object) => new Promise<{ m: Out; ws: WebSocket }>((res) => { const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`); ws.on('error', () => {}); ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', ...h }))); ws.on('message', (d) => { const m = JSON.parse(String(d)); if (m.t === 'joined' || m.t === 'err') res({ m, ws }); }); });
  try { for (const gap of [0, 20]) { let sv = await up(); const a = await hi({ create: true }); a.ws.close(); await new Promise((r) => setTimeout(r, gap)); await down(sv); sv = await up(); const b = await hi({ room: a.m.room, token: a.m.token }); b.ws.close(); await down(sv); ok(b.m.t === 'joined' && b.m.slot === 0, `gap ${gap} ms: ${b.m.m}`); } } finally { rmSync(dir, { recursive: true, force: true }); }
});
let bad = 0; const want = process.argv[2]; for (const t of tests) { if (want && !t.name.includes(want)) continue; const n = performance.now(); try { await t.f(); console.log(`  ok   ${t.name} (${(performance.now() - n).toFixed(0)} ms)`); } catch (e) { bad++; console.log(`  FAIL ${t.name}\n       ${(e as Error).message}`); } }
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
