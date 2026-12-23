/** District layout in metres. +x east (sunrise), -x west (sunset), -z north (open playa, dance camp). Shared by server and clients. */
export interface Box { x: number; z: number; w: number; d: number; ry?: number; h?: number; only?: 'h' | 'b' } // only: blocks just humans / just bikes
export interface Circ { x: number; z: number; r: number }
export const BOUNDS = { x0: -110, x1: 128, z0: -150, z1: 70 };
export const DANCE = { x: 0, z: -80, w: 20, d: 15 };          // east side opens on the playa
export const YARD = { x: -36, z: 2, w: 13, d: 9 };            // repair yard, opens east onto the curved street
export const TALK = { x: 25, z: -14.5, w: 11, d: 8 };         // talk tent, opens south onto the radial street
export const RACK = { x: 11, z: -13 };
export const COMMITTEE = { x: 9, z: -29 };
export const GARY = { x: -36, z: 27 };
export const QUIET = { x: -74, z: -46 };
export const BARB_BACK = { x: -1, z: -90.1, yaw: Math.PI / 2 }, BARB_FRONT = { x: 11.2, z: -80, yaw: Math.PI / 2 };
export const RING = { x: 0, z: -80, r0: 18, r1: 33 };
export const TRUCK = { x: 30, z: -66 };
export const NEIGHBOUR = { x: 21, z: -47 };
export const START = { x: 101, z: 0, yaw: -Math.PI / 2 };
export const BAYS = [{ x: -36.6, z: .1, yaw: Math.PI / 2 }, { x: -36.6, z: 3.4, yaw: Math.PI / 2 }];
export const REFLECTORS = [[4, -5], [-5, 3.5], [-13, 10], [-20, 9], [-27, 5.5]] as const;
export const POSTS = [0, 1, 2, 3].map((i) => { const a = -.5 + i * Math.PI / 2 * .95; return { x: RING.x + Math.sin(a) * 25, z: RING.z + Math.cos(a) * 25, side: [1, -1, 1, -1][i] }; });

export interface Struct { t: string; x: number; z: number; ry: number; w: number; d: number; h: number; seed: number; label?: string }
const S = (t: string, x: number, z: number, ry: number, w: number, d: number, h: number, seed: number, label?: string): Struct => ({ t, x, z, ry, w, d, h, seed, label });
export const STRUCTS: Struct[] = [
  // --- radial street, south side (z>0) ---
  S('rv', 90, 10.5, 0, 7.6, 2.5, 3, 1), S('tent', 80, 12, .3, 3.2, 3.2, 1.9, 2), S('carport', 67.5, 11.5, 0, 6.5, 5, 2.7, 3, 'BRING YOUR OWN APOLOGY'), S('van', 58, 12, .12, 5.2, 2.1, 2.5, 4),
  S('carport', 48, 10.6, 0, 6, 4.6, 2.6, 5, 'DEPT. OF LOST CAUSES'), S('dome', 36, 14.5, 0, 7, 7, 3.4, 6), S('truck', 23, 13, .04, 8.2, 2.5, 3.4, 7), S('tent', 14.5, 11.5, -.4, 3, 3, 1.8, 8), S('rv', 7, 15, .5, 6.6, 2.4, 2.9, 9), S('tent', 73, 17, .9, 3, 3, 1.8, 40), S('tent', 41, 22, .2, 3.4, 3, 1.9, 41), S('carport', 28, 21, .1, 5, 5, 2.6, 42),
  // --- radial street, north side ---
  S('carport', 73, -11, 0, 7.5, 5.4, 2.7, 10, 'THE LONG WAY HOME'), S('rv', 85, -11.5, .03, 8.4, 2.6, 3.1, 11), S('van', 61.5, -11, -.1, 5, 2, 2.4, 12), S('tent', 54, -11.5, .5, 3.2, 3, 1.9, 13), S('dome', 44.5, -15, 0, 8, 8, 3.8, 14, 'NAPS, RELUCTANTLY'), S('tent', 36.5, -20, .3, 3, 3, 1.8, 15), S('truck', 52, -20, 1.5, 7.5, 2.4, 3.2, 16),
  // --- curved street ---
  S('van', 1, -34, 1.3, 5, 2, 2.4, 17), S('carport', -28, -22, Math.PI / 2 + .25, 6, 5, 2.6, 18, 'LUKEWARM TAKES'), S('rv', -34, -33, 1.2, 7, 2.4, 2.9, 19), S('tent', -45, -12, .6, 3.2, 3.2, 1.9, 20), S('tent', -47, 11, .2, 3, 3, 1.8, 21), S('dome', -4, 27, 0, 7, 7, 3.4, 22), S('rv', -30, 41, -.35, 7.4, 2.5, 3, 23), S('van', -14, 47, .9, 5, 2, 2.4, 24), S('truck', -52, 22, 1.4, 8, 2.4, 3.3, 25), S('tent', 10, 27, .7, 3, 3, 1.8, 43),
  // --- round the dance camp ---
  S('carport', NEIGHBOUR.x, NEIGHBOUR.z, Math.PI, 7, 5, 2.6, 26, 'QUIET NEIGHBOURS (MOSTLY)'), S('truck', TRUCK.x + 4, TRUCK.z + 4, .5, 8, 2.5, 3.3, 27),
];
export const boxes: Box[] = [], circs: Circ[] = [];
const B = (x: number, z: number, w: number, d: number, ry = 0, only?: 'h' | 'b', h?: number) => boxes.push({ x, z, w, d, ry, only, h });
const loc = (s: { x: number; z: number; ry: number }, lx: number, lz: number) => ({ x: s.x + Math.cos(s.ry) * lx + Math.sin(s.ry) * lz, z: s.z - Math.sin(s.ry) * lx + Math.cos(s.ry) * lz });
for (const s of STRUCTS) {
  if (s.t === 'rv' || s.t === 'van' || s.t === 'truck') B(s.x, s.z, s.w, s.d, s.ry); if (s.t === 'tent' || s.t === 'dome') circs.push({ x: s.x, z: s.z, r: s.w * .48 });
  if (s.t === 'carport') { for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const p = loc(s, a * s.w / 2, b * s.d / 2); circs.push({ ...p, r: .12 }); } const back = loc(s, 0, (s.z < 0 && Math.abs(s.ry) < 1 ? -1 : 1) * s.d * .5); B(back.x, back.z, s.w, .2, s.ry); const tb = loc(s, -s.w * .22, (s.z < 0 && Math.abs(s.ry) < 1 ? -1 : 1) * s.d * .18); B(tb.x, tb.z, 1.8, .75, s.ry); }
}
{ const t = TALK; B(t.x, t.z - t.d / 2, t.w, .2); B(t.x + t.w / 2, t.z, .2, t.d); B(t.x - t.w / 2, t.z - 2.9, .2, 2.2); B(t.x - t.w / 2, t.z + 2.6, .2, 2.6); for (const r of [0, 1, 2]) B(t.x - .6, t.z - .2 + r * 1.35, 5.8, .34); }
{ const y = YARD; B(y.x - y.w / 2, y.z, .2, y.d); B(y.x, y.z - y.d / 2, y.w, .2); B(y.x, y.z + y.d / 2, y.w, .2); B(y.x - 4.9, y.z, 1, 5.4); B(y.x + 4.2, y.z - 3.7, 2.2, .8); }
export const DANCE_EAST: Box = { x: DANCE.x + DANCE.w / 2, z: DANCE.z, w: .25, d: DANCE.d };
{ const d = DANCE, hw = d.w / 2, hd = d.d / 2; B(d.x - hw, d.z, .25, d.d); B(d.x - hw / 2 - .8, d.z + hd, hw - 1.6, .25); B(d.x + hw / 2 + .8, d.z + hd, hw - 1.6, .25); B(d.x - hw / 2 - 1.1, d.z - hd, hw - 2.2, .25); B(d.x + hw / 2 + .1, d.z - hd, hw - .2, .25); B(d.x - hw + 2.4, d.z, 1.2, 3.4); B(d.x - 5, d.z - hd - 2.6, .2, 5.2); B(d.x + 3, d.z - hd - 2.6, .2, 5.2); B(d.x - 1, d.z - hd - 5.2, 8, .2); }
B(RACK.x - .2, RACK.z - 8.2, 4.4, 1.6, 0, 'h', 1.15);        // a low tunnel: bikes roll under, people do not fit
B(RACK.x - 6.2, RACK.z - 8.2, 7.6, 1.2); B(RACK.x + 6.4, RACK.z - 8.2, 8.8, 1.2); circs.push({ x: QUIET.x, z: QUIET.z, r: 1.1 });
for (const [x, z] of [[-60, 5], [-62, -20], [62, -40], [70, 34]]) circs.push({ x, z, r: .5 });

export interface Shelter { id: string; x: number; z: number; w: number; d: number; ry: number; h: number; keep: number; open: string } // keep: how much dust gets in
export const SHELTERS: Shelter[] = [
  { id: 'dance', x: DANCE.x, z: DANCE.z - 1.4, w: DANCE.w, d: DANCE.d + 8, ry: 0, h: 6, keep: .06, open: 'e' }, { id: 'yard', x: YARD.x, z: YARD.z, w: YARD.w, d: YARD.d, ry: 0, h: 3.6, keep: .16, open: 'e' },
  { id: 'talk', x: TALK.x, z: TALK.z, w: TALK.w, d: TALK.d, ry: 0, h: 3.6, keep: .22, open: 's' },
];
export const inBox = (s: { x: number; z: number; w: number; d: number; ry?: number }, x: number, z: number, pad = 0) => { const c = Math.cos(s.ry ?? 0), n = Math.sin(s.ry ?? 0), dx = x - s.x, dz = z - s.z, lx = c * dx - n * dz, lz = n * dx + c * dz; return Math.abs(lx) < s.w / 2 + pad && Math.abs(lz) < s.d / 2 + pad; };
export const shelterAt = (x: number, z: number) => SHELTERS.find((s) => inBox(s, x, z)) ?? null;

export interface Mover { x: number; z: number }
export function collide(m: Mover, r: number, kind: 'h' | 'b', dyn: Box[] = []) {
  let hit = 0;
  const one = (b: Box) => { if (b.only && b.only !== kind) return; const dx0 = m.x - b.x, dz0 = m.z - b.z, R = (b.w + b.d) * .5 + r; if (dx0 * dx0 + dz0 * dz0 > R * R) return; const c = Math.cos(b.ry ?? 0), n = Math.sin(b.ry ?? 0), lx = c * dx0 - n * dz0, lz = n * dx0 + c * dz0, hx = b.w / 2, hz = b.d / 2; const px = Math.max(-hx, Math.min(hx, lx)), pz = Math.max(-hz, Math.min(hz, lz)); let ox = lx - px, oz = lz - pz; const d = Math.hypot(ox, oz); if (d >= r) return; hit = 1; let nx: number, nz: number; if (d > 1e-5) { nx = px + ox / d * r; nz = pz + oz / d * r; } else { const ax = hx - Math.abs(lx), az = hz - Math.abs(lz); if (ax < az) { nx = Math.sign(lx || 1) * (hx + r); nz = lz; } else { nx = lx; nz = Math.sign(lz || 1) * (hz + r); } } m.x = b.x + c * nx + n * nz; m.z = b.z - n * nx + c * nz; };
  for (const b of boxes) one(b); for (const b of dyn) one(b);
  for (const c of circs) { const dx = m.x - c.x, dz = m.z - c.z, d = Math.hypot(dx, dz), R = c.r + r; if (d < R && d > 1e-5) { m.x = c.x + dx / d * R; m.z = c.z + dz / d * R; hit = 1; } }
  m.x = Math.max(BOUNDS.x0, Math.min(BOUNDS.x1, m.x)); m.z = Math.max(BOUNDS.z0, Math.min(BOUNDS.z1, m.z)); return hit;
}

// ---- navigation for anyone the players are not steering ----
const NW = BOUNDS.x1 - BOUNDS.x0 + 1, NH = BOUNDS.z1 - BOUNDS.z0 + 1; const grids: Record<string, Uint8Array> = {};
export function grid(kind: 'h' | 'b', eastOpen: boolean) { const k = kind + eastOpen; if (!grids[k]) { const g = new Uint8Array(NW * NH); for (let j = 0; j < NH; j++) for (let i = 0; i < NW; i++) { const m = { x: BOUNDS.x0 + i, z: BOUNDS.z0 + j }; const ox = m.x, oz = m.z; collide(m, .55, kind, eastOpen ? [] : [DANCE_EAST]); if (Math.hypot(m.x - ox, m.z - oz) > .02 && i && j && i < NW - 1 && j < NH - 1) g[j * NW + i] = 1; } grids[k] = g; } return grids[k]; }
export function findPath(ax: number, az: number, bx: number, bz: number, kind: 'h' | 'b', eastOpen: boolean): [number, number][] {
  const g = grid(kind, eastOpen); const ci = (x: number) => Math.max(1, Math.min(NW - 2, Math.round(x - BOUNDS.x0))), cj = (z: number) => Math.max(1, Math.min(NH - 2, Math.round(z - BOUNDS.z0)));
  const near = (i: number, j: number) => { for (let r = 0; r < 6; r++) for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (Math.max(Math.abs(x), Math.abs(y)) === r && !g[(j + y) * NW + i + x]) return (j + y) * NW + i + x; return j * NW + i; };
  const s = near(ci(ax), cj(az)), e = near(ci(bx), cj(bz)); const clear = (x0: number, z0: number, x1: number, z1: number) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L * 2); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; if (g[cj(z) * NW + ci(x)]) return false; } return true; };
  if (clear(ax, az, bx, bz)) return [[bx, bz]]; const G = new Float32Array(NW * NH).fill(1e9), from = new Int32Array(NW * NH).fill(-1); G[s] = 0; const ex = e % NW, ez = e / NW | 0; const h = (q: number) => { const dx = Math.abs(q % NW - ex), dz = Math.abs((q / NW | 0) - ez); return Math.max(dx, dz) + .414 * Math.min(dx, dz); };
  const heap: [number, number][] = [[h(s), s]]; const up = (i: number) => { while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, dn = () => { let i = 0; for (;;) { let l = i * 2 + 1; if (l >= heap.length) break; if (l + 1 < heap.length && heap[l + 1][0] < heap[l][0]) l++; if (heap[i][0] <= heap[l][0]) break; [heap[l], heap[i]] = [heap[i], heap[l]]; i = l; } };
  while (heap.length) { const q = heap[0][1]; const last = heap.pop()!; if (heap.length) { heap[0] = last; dn(); } if (q === e) break; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { if (!x && !y) continue; const n = q + y * NW + x; if (n < 0 || n >= G.length || g[n] || (x && y && (g[q + x] || g[q + y * NW]))) continue; const c = G[q] + (x && y ? 1.414 : 1); if (c < G[n]) { G[n] = c; from[n] = q; heap.push([c + h(n), n]); up(heap.length - 1); } } }
  if (from[e] < 0) return [[bx, bz]]; const p: [number, number][] = []; for (let q = e; q !== s && q >= 0; q = from[q]) p.push([BOUNDS.x0 + q % NW, BOUNDS.z0 + (q / NW | 0)]); p.reverse(); p.push([bx, bz]); const out: [number, number][] = []; let cx = ax, cz = az, i = 0; while (i < p.length) { let j = Math.min(p.length - 1, i + 24); while (j > i && !clear(cx, cz, p[j][0], p[j][1])) j--; out.push(p[j]); [cx, cz] = p[j]; i = j + 1; } return out;
}
