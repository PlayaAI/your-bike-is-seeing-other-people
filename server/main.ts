import { createServer } from 'node:http';
import { readFile, stat, mkdir, writeFile, rename, readdir, unlink } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { WebSocketServer, type WebSocket } from 'ws';
import { Game } from '../sim/game';
import { Room, type In, type Member } from '../sim/room';
/** Room server. Own port, own room codes, own save folder. Nothing here reaches outside this project. */
const PORT = Number(process.env.PORT ?? 4517), HOST = process.env.HOST ?? '0.0.0.0', DEV = process.argv.includes('--dev');
const ROOT = resolve(process.env.YBISOP_ROOT ?? 'dist'), SAVES = resolve(process.env.YBISOP_SAVES ?? '.saves/your-bike-is-seeing-other-people');
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ', KEEP_MS = 6 * 3600e3, MAX_LIVE = Number(process.env.MAX_RIDES ?? 60), MAX_KEPT = 400;
// Behind a reverse proxy: BASE_PATH if the proxy forwards the prefix (leave empty if it strips it), TRUST_PROXY=1 to read the player's address from X-Forwarded-For.
const BASE = '/' + (process.env.BASE_PATH ?? '').replace(/^\/+|\/+$/g, ''), TRUST = process.env.TRUST_PROXY === '1';
const inside = (p: string) => (BASE === '/' ? p : p === BASE ? '' : p.startsWith(BASE + '/') ? p.slice(BASE.length) : p);
/** too many of something from one address in a window */
const limiter = (max: number, ms: number) => { const m = new Map<string, number[]>(); setInterval(() => { const n = Date.now(); for (const [k, v] of m) if (n - v[v.length - 1] > ms) m.delete(k); }, 60000).unref(); return { full: (k: string) => (m.get(k) ?? []).filter((t) => Date.now() - t < ms).length >= max, hit: (k: string) => { m.set(k, [...(m.get(k) ?? []).filter((t) => Date.now() - t < ms), Date.now()]); } }; };
interface Live { code: string; key: string; room: Room; tokens: [string, string]; timer: NodeJS.Timeout | null; idleAt: number; acc: number; last: number; saved: number; worst: number }
const rooms = new Map<string, Live>();
const same = (a: string, b: string) => a.length === b.length && a.length > 0 && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const code = () => { for (;;) { const c = Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); if (!rooms.has(c)) return c; } };
const running = () => [...rooms.values()].filter((l) => l.timer).length;
/** forget the longest-parked rides first when too many are kept */
function trim() { const idle = [...rooms.values()].filter((l) => !l.timer).sort((a, b) => a.idleAt - b.idleAt); while (rooms.size >= MAX_KEPT && idle.length) { const l = idle.shift()!; rooms.delete(l.code); void unlink(join(SAVES, `${l.code}.json`)).catch(() => {}); } }
function open(l: Live) { if (l.timer) return; l.last = performance.now(); l.acc = 0; l.timer = setInterval(() => { const n = performance.now(); l.acc = Math.min(.25, l.acc + (n - l.last) / 1000); l.last = n; const t = performance.now(); while (l.acc >= 1 / 30) { l.acc -= 1 / 30; l.room.step(); } l.worst = Math.max(l.worst, performance.now() - t); if (n - l.saved > 10000) { l.saved = n; void save(l); } }, 1000 / 60); }
function pause(l: Live) { if (l.timer) clearInterval(l.timer); l.timer = null; l.idleAt = Date.now(); void save(l); }
const saving = new Map<string, Promise<void>>();
/** one write at a time per ride; shutdown waits for every write in flight */
function save(l: Live) { const p = (saving.get(l.code) ?? Promise.resolve()).then(() => write(l)).finally(() => { if (saving.get(l.code) === p) saving.delete(l.code); }); saving.set(l.code, p); return p; }
async function write(l: Live) { try { await mkdir(SAVES, { recursive: true }); const f = join(SAVES, `${l.code}.json`); await writeFile(f + '.tmp', JSON.stringify({ code: l.code, key: l.key, tokens: l.tokens, at: Date.now(), game: l.room.g.save() }), { mode: 0o600 }); await rename(f + '.tmp', f); } catch (e) { console.error('save failed', (e as Error).message); } }
async function restore() { let n = 0; for (const f of await readdir(SAVES).catch(() => [] as string[])) { if (!/^[A-Z]{5}\.json$/.test(f)) continue; try { const d = JSON.parse(await readFile(join(SAVES, f), 'utf8')); if (Date.now() - d.at > KEEP_MS) { await unlink(join(SAVES, f)); continue; } rooms.set(d.code, { code: d.code, key: d.key, tokens: d.tokens, room: new Room(Game.load(d.game)), timer: null, idleAt: Date.now(), acc: 0, last: 0, saved: 0, worst: 0 }); n++; } catch { /* a damaged save is left alone */ } } return n; }
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
const http = createServer(async (q, s) => {
  s.setHeader('X-Content-Type-Options', 'nosniff'); s.setHeader('Referrer-Policy', 'no-referrer'); s.setHeader('X-Robots-Tag', 'noindex'); const u = new URL(q.url ?? '/', 'http://x'), path = inside(u.pathname);
  if (path === '') { s.statusCode = 308; s.setHeader('location', BASE + '/' + u.search); s.end(); return; }
  if (path === '/health') { s.setHeader('content-type', 'application/json'); s.end(JSON.stringify({ ok: true, rooms: rooms.size, live: running(), commit: process.env.COMMIT ?? 'dev' })); return; }
  if (q.method !== 'GET' && q.method !== 'HEAD') { s.statusCode = 405; s.end(); return; }
  try { let p = normalize(decodeURIComponent(path)); if (p === sep || !extname(p)) p = '/index.html'; const f = resolve(join(ROOT, p)); if (!f.startsWith(ROOT + sep)) throw 0; await stat(f); /* smaller copies are made at build time */ const takes = String(q.headers['accept-encoding'] ?? ''), enc = (e: string) => new RegExp(`\\b${e}\\b(?!\\s*;\\s*q=0(\\.0*)?\\s*(,|$))`, 'i').test(takes); let g = f; for (const [e, x] of [['br', '.br'], ['gzip', '.gz']]) if (enc(e) && await stat(f + x).then(() => true, () => false)) { g = f + x; s.setHeader('content-encoding', e); break; } s.setHeader('vary', 'Accept-Encoding'); s.setHeader('content-type', TYPES[extname(f)] ?? 'application/octet-stream'); s.setHeader('cache-control', /assets/.test(p) ? 'public, max-age=31536000, immutable' : /\.glb$/.test(p) ? 'public, max-age=86400' : 'no-cache'); s.end(q.method === 'HEAD' ? undefined : await readFile(g)); } catch { s.statusCode = 404; s.removeHeader('content-encoding'); s.end(DEV ? 'Run the client with: npx vite' : 'Not here'); }
});
const wss = new WebSocketServer({ noServer: true, maxPayload: 32 * 1024 }); const wrong = limiter(25, 60000), made = limiter(12, 600000);
http.on('upgrade', (q, sock, head) => { if (inside(new URL(q.url ?? '/', 'http://x').pathname) !== '/ws') { sock.destroy(); return; } wss.handleUpgrade(q, sock, head, (ws) => wss.emit('connection', ws, q)); });
wss.on('connection', (ws: WebSocket, req) => {
  const ip = (TRUST && String(req.headers['x-forwarded-for'] ?? '').split(',').pop()!.trim()) || req.socket.remoteAddress || '?'; let live: Live | null = null, mem: Member | null = null, budget = 240; const tell = (m: unknown) => { if (ws.readyState === 1 && ws.bufferedAmount < 4e6) ws.send(JSON.stringify(m)); }; const refill = setInterval(() => { budget = Math.min(240, budget + 120); }, 1000); const hi = setTimeout(() => { if (!mem) ws.close(4000, 'no hello'); }, 15000);
  ws.on('message', (raw) => {
    if (--budget < 0) return; let d: Record<string, unknown>; try { d = JSON.parse(String(raw)); } catch { return; } if (!d || typeof d !== 'object') return;
    if (mem && live) { live.room.receive(mem, d as unknown as In); return; } if (d.t !== 'hello') return;
    const name = typeof d.name === 'string' ? d.name : '', look = JSON.stringify(d.look ?? null).length < 3000 ? d.look : null; let slot = -1;
    if (d.create) { if (running() >= MAX_LIVE) { tell({ t: 'err', m: 'The server is full of bikes. Try again shortly.' }); return; } if (made.full(ip)) { tell({ t: 'err', m: 'That is a lot of new rides. Give it a few minutes.' }); return; } made.hit(ip); trim(); const c = code(); live = { code: c, key: randomBytes(9).toString('base64url'), tokens: ['', ''], room: new Room(new Game({ solo: false, seed: randomInt(1000) })), timer: null, idleAt: 0, acc: 0, last: 0, saved: performance.now(), worst: 0 }; rooms.set(c, live); slot = 0; }
    else {
      if (wrong.full(ip)) { tell({ t: 'err', m: 'Too many tries. Give it a minute.' }); return; } const l = rooms.get(String(d.room ?? '').toUpperCase()); if (!l) { wrong.hit(ip); tell({ t: 'err', m: 'No ride with that code. Check it with your friend.' }); return; } const tok = typeof d.token === 'string' ? d.token : ''; slot = l.tokens.findIndex((x) => x && same(x, tok));
      if (slot < 0) { slot = l.tokens.findIndex((x) => !x); if (slot < 0) { wrong.hit(ip); tell({ t: 'err', m: 'That ride already has two people on it.' }); return; } } live = l; }
    const g = live.room.g, p = g.players[slot]; if (!live.tokens[slot]) { live.tokens[slot] = randomBytes(18).toString('base64url'); g.join(slot, name, look, live.tokens[slot]); } else { g.rejoin(slot); if (look) p.look = look; }
    const L = live, me = live.room.enter(slot, tell); mem = me; tell({ t: 'joined', room: L.code, slot, token: L.tokens[slot], solo: false }); open(L);
    ws.on('close', () => { clearInterval(refill); if (L.room.members.includes(me)) { L.room.exit(me); g.leave(slot); } if (!L.room.members.length) pause(L); });
  });
  ws.on('close', () => { clearInterval(refill); clearTimeout(hi); }); ws.on('error', () => ws.terminate());
});
setInterval(() => { for (const [c, l] of rooms) if (!l.timer && Date.now() - l.idleAt > KEEP_MS) { rooms.delete(c); void unlink(join(SAVES, `${c}.json`)).catch(() => {}); } }, 60000).unref();
const stop = async () => { await Promise.all([...rooms.values()].filter((l) => l.timer).map((l) => save(l))); await Promise.all(saving.values()); process.exit(0); }; process.on('SIGINT', stop); process.on('SIGTERM', stop);
const back = await restore(); http.listen(PORT, HOST, () => { console.log(`Your Bike Is Seeing Other People · http://localhost:${PORT}${back ? ` · ${back} saved ride(s) kept` : ''}`); if (!DEV) for (const a of Object.values(networkInterfaces()).flat()) if (a && a.family === 'IPv4' && !a.internal) console.log(`  second device on the same network · http://${a.address}:${PORT}`); });
