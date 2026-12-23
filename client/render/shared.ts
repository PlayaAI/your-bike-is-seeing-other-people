import * as THREE from 'three';
/** Uniforms every material and pass reads, so cloth, dust, light and fog agree about one world. */
export const U = {
  uTime: { value: 0 },
  uWind: { value: new THREE.Vector3(1, 0, 0) },      // xz direction, z component = strength in .y
  uGust: { value: 0.2 },
  uDetail: { value: null as THREE.Texture | null },
  uAmbDust: { value: 0.35 },                          // how much powder sits on everything
  uStormHere: { value: 0 },
  uSunDir: { value: new THREE.Vector3(-1, 0.1, 0) },
  uSunCol: { value: new THREE.Color(1, 0.6, 0.3) },
  uSkyZen: { value: new THREE.Color() }, uSkyMid: { value: new THREE.Color() }, uSkyHor: { value: new THREE.Color() }, uSkySun: { value: new THREE.Color() },
  uNight: { value: 0 },
};
export const DUST_COL = new THREE.Color(0.62, 0.535, 0.44);

export function mulberry(a: number) { return () => { a |= 0; a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt));
export const dampAng = (a: number, b: number, k: number, dt: number) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * (1 - Math.exp(-k * dt)); };

/** tileable value-noise fbm, returns Float32Array n*n in 0..1 */
export function tileNoise(n: number, base: number, oct: number, seed: number, sx = 1, sy = 1) {
  const out = new Float32Array(n * n); let amp = 1, tot = 0; const R = mulberry(seed);
  for (let o = 0; o < oct; o++) {
    const fx = Math.max(1, Math.round(base * sx * 2 ** o)), fy = Math.max(1, Math.round(base * sy * 2 ** o)); const g = new Float32Array(fx * fy).map(() => R());
    for (let y = 0; y < n; y++) { const v = y / n * fy, y0 = v | 0, ty = v - y0, wy = ty * ty * (3 - 2 * ty), a = (y0 % fy) * fx, b = ((y0 + 1) % fy) * fx;
      for (let x = 0; x < n; x++) { const u = x / n * fx, x0 = u | 0, tx = u - x0, wx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % fx, xx = x0 % fx;
        out[y * n + x] += amp * ((g[a + xx] * (1 - wx) + g[a + x1] * wx) * (1 - wy) + (g[b + xx] * (1 - wx) + g[b + x1] * wx) * wy); } }
    tot += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot; return out;
}
/** tileable voronoi: distance to cell edge (0 at the crack) and a random id per cell */
export function tileVoronoi(n: number, cells: number, seed: number) {
  const R = mulberry(seed), px = new Float32Array(cells * cells), py = new Float32Array(cells * cells), id = new Float32Array(cells * cells);
  for (let i = 0; i < px.length; i++) { px[i] = 0.12 + R() * 0.76; py[i] = 0.12 + R() * 0.76; id[i] = R(); }
  const edge = new Float32Array(n * n), ids = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n * cells, v = y / n * cells, cx = u | 0, cy = v | 0; let d1 = 9, bx = 0, by = 0, bi = 0; const cand: number[] = [];
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const gx = cx + i, gy = cy + j, k = ((gy + cells) % cells) * cells + (gx + cells) % cells; const dx = gx + px[k] - u, dy = gy + py[k] - v, d = dx * dx + dy * dy; cand.push(dx, dy); if (d < d1) { d1 = d; bx = dx; by = dy; bi = id[k]; } }
    let e = 9; for (let c = 0; c < cand.length; c += 2) { const dx = cand[c] - bx, dy = cand[c + 1] - by, l = Math.hypot(dx, dy); if (l > 1e-4) e = Math.min(e, ((cand[c] + bx) * 0.5 * dx + (cand[c + 1] + by) * 0.5 * dy) / l); }
    edge[y * n + x] = e; ids[y * n + x] = bi;
  }
  return { edge, ids };
}
export function normalFromHeight(h: Float32Array, n: number, k: number, put: (i: number, nx: number, ny: number) => void) {
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; const dx = (h[y * n + (x + 1) % n] - h[y * n + (x + n - 1) % n]) * k, dy = (h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x]) * k; const l = 1 / Math.hypot(dx, dy, 1); put(i, -dx * l, -dy * l); }
}
