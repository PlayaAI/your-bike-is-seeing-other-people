import * as THREE from 'three';
import { K, type Kind } from './uber';
import { mulberry } from './shared';
export interface Surf { c: THREE.ColorRepresentation; r?: number; m?: number; k?: Kind; sway?: number }
type V3 = [number, number, number];
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Color(), _nm = new THREE.Matrix3();
/** Accumulates hand-modelled parts into a single vertex-coloured mesh. */
export class Geo {
  /** detail multiplier for everything built while it is set (far bikes are built at .3) */
  static q = 1;
  p: number[] = []; n: number[] = []; c: number[] = []; s: number[] = []; part: number[] = []; i: number[] = [];
  m = new THREE.Matrix4(); private st: THREE.Matrix4[] = []; curPart = 0;
  push(f?: (m: THREE.Matrix4) => void) { this.st.push(this.m.clone()); if (f) f(this.m); return this; }
  pop() { this.m = this.st.pop()!; return this; }
  at(x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, sc = 1) { this.st.push(this.m.clone()); this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sc, sc, sc))); return this; }
  add(g: THREE.BufferGeometry, s: Surf, local?: THREE.Matrix4, swayFn?: (v: THREE.Vector3) => number) {
    const M = local ? this.m.clone().multiply(local) : this.m; _nm.getNormalMatrix(M); const P = g.attributes.position, N = g.attributes.normal, o = this.p.length / 3; _c.set(s.c); const flip = M.determinant() < 0;
    for (let i = 0; i < P.count; i++) { _v.fromBufferAttribute(P, i); const sw = swayFn ? swayFn(_v) : s.sway ?? 0; _v.applyMatrix4(M); _n.fromBufferAttribute(N, i).applyMatrix3(_nm).normalize(); this.p.push(_v.x, _v.y, _v.z); this.n.push(_n.x, _n.y, _n.z); this.c.push(_c.r, _c.g, _c.b); this.s.push(s.r ?? .6, s.m ?? 0, K[s.k ?? 'paint'], sw); this.part.push(this.curPart); }
    const I = g.index; const cnt = I ? I.count : P.count; for (let i = 0; i < cnt; i += 3) { const a = I ? I.getX(i) : i, b = I ? I.getX(i + 1) : i + 1, c = I ? I.getX(i + 2) : i + 2; if (flip) this.i.push(o + a, o + c, o + b); else this.i.push(o + a, o + b, o + c); }
    return this;
  }
  box(w: number, h: number, d: number, s: Surf, x = 0, y = 0, z = 0, bev = Math.min(w, h, d) * .12, ry = 0, rx = 0, rz = 0) { return this.add(Geo.q < .5 ? new THREE.BoxGeometry(w, h, d) : bevBox(w, h, d, bev), s, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1))); }
  /** round tube through points */
  tube(pts: V3[], r: number | ((t: number) => number), s: Surf, o: { seg?: number; rad?: number; curve?: boolean; closed?: boolean; cap?: boolean; flat?: number } = {}) {
    const v = pts.map((p) => new THREE.Vector3(...p)), rf = typeof r === 'number' ? () => r : r, rad = Math.max(3, Math.round((o.rad ?? 8) * Geo.q)); let path: THREE.Vector3[];
    if (o.curve) { const c = new THREE.CatmullRomCurve3(v, o.closed, 'centripetal'); path = c.getPoints(Math.max(3, Math.round((o.seg ?? pts.length * 6) * Math.min(1, Geo.q * 1.4)))); if (o.closed) path.pop(); } else path = v;
    const P: number[] = [], N: number[] = [], I: number[] = [], n = path.length; const nr = new THREE.Vector3(), T = new THREE.Vector3(), B = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      if (o.closed) T.subVectors(path[(i + 1) % n], path[(i + n - 1) % n]); else T.subVectors(path[Math.min(i + 1, n - 1)], path[Math.max(i - 1, 0)]); T.normalize();
      if (i === 0) { nr.set(Math.abs(T.y) > .9 ? 1 : 0, Math.abs(T.y) > .9 ? 0 : 1, 0); } nr.addScaledVector(T, -nr.dot(T)).normalize(); B.crossVectors(T, nr);
      const R = rf(i / (n - 1)); for (let k = 0; k <= rad; k++) { const a = k / rad * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a) * (o.flat ?? 1); const x = nr.x * ca + B.x * sa, y = nr.y * ca + B.y * sa, z = nr.z * ca + B.z * sa; P.push(path[i].x + x * R, path[i].y + y * R, path[i].z + z * R); N.push(x, y, z); }
    }
    const m = o.closed ? n : n - 1; for (let i = 0; i < m; i++) for (let k = 0; k < rad; k++) { const a = i * (rad + 1) + k, b = ((i + 1) % n) * (rad + 1) + k; I.push(a, a + 1, b, a + 1, b + 1, b); }
    if (!o.closed && o.cap !== false) for (const e of [0, n - 1]) { T.subVectors(path[e], path[e ? n - 2 : 1]).normalize(); const c = P.length / 3; P.push(path[e].x, path[e].y, path[e].z); N.push(T.x, T.y, T.z); for (let k = 0; k <= rad; k++) { const j = e * (rad + 1) + k; P.push(P[j * 3], P[j * 3 + 1], P[j * 3 + 2]); N.push(T.x, T.y, T.z); } for (let k = 0; k < rad; k++) e ? I.push(c, c + 1 + k, c + 2 + k) : I.push(c, c + 2 + k, c + 1 + k); }
    return this.add(raw(P, N, I), s);
  }
  cyl(r0: number, r1: number, h: number, s: Surf, x = 0, y = 0, z = 0, rx = 0, rz = 0, seg = 16) { seg = Math.max(5, Math.round(seg * Geo.q)); return this.add(new THREE.CylinderGeometry(r1, r0, h, seg), s, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), new THREE.Vector3(1, 1, 1))); }
  lathe(prof: [number, number][], s: Surf, seg = 24, x = 0, y = 0, z = 0, rx = 0, rz = 0) { seg = Math.max(6, Math.round(seg * Geo.q)); return this.add(new THREE.LatheGeometry(prof.map((p) => new THREE.Vector2(...p)), seg), s, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), new THREE.Vector3(1, 1, 1))); }
  sphere(r: number, s: Surf, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, seg = 14) { seg = Math.max(5, Math.round(seg * Geo.q)); return this.add(new THREE.SphereGeometry(r, seg, Math.max(6, seg * .6 | 0)), s, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz))); }
  torus(R: number, r: number, s: Surf, seg = 48, rad = 10, x = 0, y = 0, z = 0, axis: 'x' | 'y' | 'z' = 'x') { seg = Math.max(10, Math.round(seg * Math.min(1, Geo.q * 1.3))); rad = Math.max(3, Math.round(rad * Geo.q)); const e = axis === 'x' ? new THREE.Euler(0, Math.PI / 2, 0) : axis === 'y' ? new THREE.Euler(Math.PI / 2, 0, 0) : new THREE.Euler(); return this.add(new THREE.TorusGeometry(R, r, rad, seg), s, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(e), new THREE.Vector3(1, 1, 1))); }
  /** cloth quad patch between four corners with sag; free = how much the middle/edge moves in wind */
  cloth(a: V3, b: V3, c: V3, d: V3, s: Surf, o: { nu?: number; nv?: number; sag?: number; free?: number; pin?: (u: number, v: number) => number; seed?: number; wr?: number } = {}) {
    const nu = o.nu ?? 14, nv = o.nv ?? 14, A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), C = new THREE.Vector3(...c), D = new THREE.Vector3(...d), P: number[] = [], I: number[] = [], sw: number[] = []; const R = mulberry(o.seed ?? 1), f = [R() * 6, R() * 6, R() * 6];
    const nrm = new THREE.Vector3().subVectors(B, A).cross(new THREE.Vector3().subVectors(D, A)).normalize();
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv; const p = A.clone().lerp(B, u).lerp(D.clone().lerp(C, u), v); const k = Math.sin(Math.PI * u) * Math.sin(Math.PI * v); p.y -= (o.sag ?? 0) * (k * .8 + .2 * (Math.sin(Math.PI * u) + Math.sin(Math.PI * v)) * .5); p.addScaledVector(nrm, (o.wr ?? .03) * (Math.sin(u * 17 + v * 5 + f[0]) + Math.sin(v * 21 - u * 7 + f[1]) * .6 + Math.sin((u + v) * 31 + f[2]) * .3) * Math.min(1, k * 4)); P.push(p.x, p.y, p.z); sw.push((o.free ?? .15) * (o.pin ? o.pin(u, v) : k)); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = j * (nu + 1) + i; I.push(q, q + 1, q + nu + 1, q + 1, q + nu + 2, q + nu + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); let q = 0; return this.add(g, s, undefined, () => sw[q++]);
  }
  build(lit = true) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); if (lit) g.setAttribute('aSurf', new THREE.Float32BufferAttribute(this.s, 4)); g.setIndex(this.i); return g;
  }
  get tris() { return this.i.length / 3; }
}
function raw(P: number[], N: number[], I: number[]) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g; }
const boxCache = new Map<string, THREE.BufferGeometry>();
/** box with one chamfer ring and smooth-ish normals, so edges catch light */
export function bevBox(w: number, h: number, d: number, b: number) {
  const key = [w, h, d, b].map((x) => x.toFixed(4)).join(); const hit = boxCache.get(key); if (hit) return hit; b = Math.min(b, w / 2.01, h / 2.01, d / 2.01);
  const P: number[] = [], N: number[] = [], I: number[] = []; const X = w / 2, Y = h / 2, Z = d / 2;
  const quad = (a: V3, bb: V3, c: V3, dd: V3) => { const u = new THREE.Vector3(bb[0] - a[0], bb[1] - a[1], bb[2] - a[2]).cross(new THREE.Vector3(dd[0] - a[0], dd[1] - a[1], dd[2] - a[2])).normalize(); const mid = new THREE.Vector3(a[0] + c[0], a[1] + c[1], a[2] + c[2]); const o = P.length / 3; const f = u.dot(mid) < 0; if (f) u.negate(); for (const p of [a, bb, c, dd]) { P.push(...p); N.push(u.x, u.y, u.z); } f ? I.push(o, o + 2, o + 1, o, o + 3, o + 2) : I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  for (const s of [-1, 1]) { quad([-X + b, -Y + b, s * Z], [X - b, -Y + b, s * Z], [X - b, Y - b, s * Z], [-X + b, Y - b, s * Z]); quad([s * X, -Y + b, -Z + b], [s * X, -Y + b, Z - b], [s * X, Y - b, Z - b], [s * X, Y - b, -Z + b]); quad([-X + b, s * Y, -Z + b], [X - b, s * Y, -Z + b], [X - b, s * Y, Z - b], [-X + b, s * Y, Z - b]); }
  for (const s of [-1, 1]) for (const t of [-1, 1]) {
    quad([s * X, t * (Y - b), -Z + b], [s * X, t * (Y - b), Z - b], [s * (X - b), t * Y, Z - b], [s * (X - b), t * Y, -Z + b]); quad([-X + b, s * Y, t * (Z - b)], [X - b, s * Y, t * (Z - b)], [X - b, s * (Y - b), t * Z], [-X + b, s * (Y - b), t * Z]); quad([s * X, -Y + b, t * (Z - b)], [s * X, Y - b, t * (Z - b)], [s * (X - b), Y - b, t * Z], [s * (X - b), -Y + b, t * Z]);
    for (const q of [-1, 1]) { const a: V3 = [s * X, t * (Y - b), q * (Z - b)], bb: V3 = [s * (X - b), t * Y, q * (Z - b)], c: V3 = [s * (X - b), t * (Y - b), q * Z]; quad(a, bb, c, c); }
  }
  const g = raw(P, N, I); boxCache.set(key, g); return g;
}
