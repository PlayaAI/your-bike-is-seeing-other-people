import * as THREE from 'three';
import { Geo, type Surf } from './geo';
import { uber } from './uber';
import { clamp, damp, mulberry } from './shared';
type V3 = [number, number, number];
export type BikeKind = 'melissa' | 'kevin' | 'loaner' | 'cruiser' | 'recumbent' | 'unicycle' | 'tall' | 'tandem' | 'folder' | 'bmx';
export interface BikeLook { kind: BikeKind; paint: string; trim?: string; seed?: number }
export const PARTS = ['frame', 'fork', 'mudguards', 'basket', 'lamp', 'badge'] as const;
const CH: Surf = { c: '#c9c6c0', r: .2, m: 1 }, ST: Surf = { c: '#8b8a88', r: .38, m: 1 }, BK: Surf = { c: '#17171a', r: .72, k: 'rubber' }, LE: Surf = { c: '#4a2c1a', r: .55, k: 'rubber' };
const TYRE: Surf = { c: '#26241f', r: .9, k: 'rubber' };

function wheelGeo(R: number, o: { tyre?: number; rim?: Surf; wall?: string; spokes?: number; deco?: string[] } = {}) {
  const g = new Geo(), t = o.tyre ?? .026, n = o.spokes ?? 32;
  g.torus(R - t, t, TYRE, 56, 12); if (o.wall) for (const s of [-1, 1]) g.torus(R - t * 1.55, t * .5, { c: o.wall, r: .8, k: 'rubber' }, 56, 8, s * t * .62);
  if (Geo.q > .5) for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2; for (const s of [-.5, .5]) g.box(.011, .006, .012, TYRE, s * t * .8, Math.cos(a + s * .04) * (R - .003), Math.sin(a + s * .04) * (R - .003), .001, 0, -a); }
  g.lathe([[R - t * 2.3, -.014], [R - t * 1.7, -.017], [R - t * 1.5, 0], [R - t * 1.7, .017], [R - t * 2.3, .014], [R - t * 2.55, 0], [R - t * 2.3, -.014]], o.rim ?? CH, 56, 0, 0, 0, 0, Math.PI / 2);
  g.cyl(.017, .017, .09, ST, 0, 0, 0, 0, Math.PI / 2); for (const s of [-1, 1]) { g.cyl(.028, .028, .005, ST, s * .032, 0, 0, 0, Math.PI / 2, 18); g.cyl(.010, .008, .03, CH, s * .058, 0, 0, 0, Math.PI / 2, 8); }
  for (let i = 0; i < n; i += Geo.q > .5 ? 1 : 2) { const a = i / n * Math.PI * 2, s = (Geo.q > .5 ? i : i >> 1) % 2 ? 1 : -1, b = a + (i % 4 < 2 ? .42 : -.42), rr = R - t * 2.4; g.tube([[s * .032, Math.cos(b) * .026, Math.sin(b) * .026], [s * .003, Math.cos(a) * rr, Math.sin(a) * rr]], .0013, CH, { rad: 4, cap: false }); }
  for (const a of [.6, 2.7, 4.8]) g.box(.012, .06, .022, { c: '#ff7a1e', r: .25 }, .008, Math.cos(a) * R * .62, Math.sin(a) * R * .62, .003, 0, -a);
  if (o.deco) o.deco.forEach((c, i) => { const a = i / o.deco!.length * 6.283 + .3, r = R * (.45 + .3 * ((i * 7) % 3) / 2); g.cyl(.016, .016, .01, { c, r: .4 }, .006, Math.cos(a) * r, Math.sin(a) * r, 0, Math.PI / 2, 10); });
  g.tube([[0, R - t * 2.4, 0], [0, R - t * 2.4 - .035, 0]], .003, BK, { rad: 5 });
  return g;
}
function saddle(g: Geo, y: number, z: number, s: Surf = LE, wide = 1) {
  g.push((m) => m.multiply(new THREE.Matrix4().makeTranslation(0, y, z)));
  const P: number[] = [], I: number[] = []; const nu = 14, nv = 16;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const t = j / nv, a = (i / nu - .5) * Math.PI * 1.15; const w = (.022 + .098 * Math.pow(clamp((.62 - t) / .62), .7) + .012 * (1 - t)) * wide * (t < .06 ? .72 + t * 4.6 : 1); const zz = -.12 + t * .28; const crown = .036 + .012 * Math.cos((t - .2) * 5); P.push(Math.sin(a) * w, Math.cos(a) * crown + .012 * (t < .25 ? 1 - t * 4 : 0) - .012, zz); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = j * (nu + 1) + i; I.push(q, q + nu + 1, q + 1, q + 1, q + nu + 1, q + nu + 2); }
  const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); b.setIndex(I); b.computeVertexNormals(); g.add(b, s);
  g.box(.1, .02, .2, BK, 0, -.018, -.02, .008); for (const x of [-.05, .05]) for (let k = 0; k < 1; k++) { const pts: V3[] = []; for (let i = 0; i <= 40; i++) pts.push([x + Math.cos(i * .95) * .016, -.02 - i * .0014, -.075 + Math.sin(i * .95) * .016]); g.tube(pts, .0032, CH, { rad: 5 }); }
  for (const x of [-.022, .022]) g.tube([[x, -.03, .12], [x, -.055, .05], [x, -.055, -.05], [x * 1.6, -.03, -.09]], .0035, CH, { curve: true, rad: 5 }); g.pop();
}
function fender(g: Geo, cy: number, cz: number, R: number, a0: number, a1: number, s: Surf, w = .062) {
  const P: number[] = [], I: number[] = []; const nu = 8, nv = 36;
  for (const o of [0, 1]) for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = a0 + (a1 - a0) * j / nv, b = (i / nu - .5) * 2.5, r = R - .02 + Math.cos(b) * .022 - o * .0025; P.push(Math.sin(b) * w * .56, cy + Math.cos(a) * r, cz + Math.sin(a) * r); }
  const N = (nu + 1) * (nv + 1); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = j * (nu + 1) + i; I.push(q, q + nu + 1, q + 1, q + 1, q + nu + 1, q + nu + 2); const p = q + N; I.push(p, p + 1, p + nu + 1, p + 1, p + nu + 2, p + nu + 1); }
  const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); b.setIndex(I); b.computeVertexNormals(); g.add(b, s);
  for (const a of [a0 + .35, a1 - .25]) for (const x of [-.036, .036]) g.tube([[x, cy + Math.cos(a) * (R - .012), cz + Math.sin(a) * (R - .012)], [x * 1.25, cy, cz]], .0028, CH, { rad: 5 });
}
function chain(g: Geo, z0: number, y0: number, r0: number, z1: number, y1: number, r1: number, x: number) {
  const pts: V3[] = []; const n = 14; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI; pts.push([x, y0 + Math.cos(a) * r0, z0 + Math.sin(a) * r0]); } for (let i = 0; i <= n; i++) { const a = Math.PI + i / n * Math.PI; pts.push([x, y1 + Math.cos(a) * r1, z1 + Math.sin(a) * r1]); }
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), true, 'catmullrom', .05), N = Geo.q > .5 ? 92 : 24; for (let i = 0; i < N; i++) { const p = c.getPointAt(i / N), t = c.getTangentAt(i / N); g.box(i % 2 ? .0085 : .005, .0065, .0125, { c: i % 2 ? '#5d5750' : '#8a8378', r: .45, m: .9 }, p.x, p.y, p.z, .001, 0, Math.atan2(-t.y, t.z)); }
}
export interface BikeRig { wheelbase: number; R: number; rear: V3; front: V3; bb: V3; seat: V3; headTop: V3; headBot: V3; tilt: number; crank: number }
const RIG: BikeRig = { wheelbase: 1.14, R: .345, rear: [0, .345, -.56], front: [0, .345, .60], bb: [0, .29, -.06], seat: [0, .90, -.30], headTop: [0, .86, .345], headBot: [0, .70, .405], tilt: .36, crank: .165 };

const matHero = () => uber({ clear: true });
let npcMat: THREE.MeshPhysicalMaterial | null = null;
export const glowMat = (c: THREE.ColorRepresentation, k: number) => { const m = new THREE.MeshBasicMaterial(); m.color.set(c).multiplyScalar(k); return m; };

export class BikeModel {
  root = new THREE.Group(); lean = new THREE.Group(); steer = new THREE.Group(); wheelF: THREE.Object3D; wheelR: THREE.Object3D; crank = new THREE.Group(); pedals: THREE.Object3D[] = [];
  rig: BikeRig; look: BikeLook; spin = 0; crankA = 0; steerA = 0; leanA = 0; lampOn = 0; lampMesh: THREE.Mesh; lampMat: THREE.MeshBasicMaterial; tail: THREE.MeshBasicMaterial; stand: THREE.Object3D; standA = 0;
  gripL = new THREE.Object3D(); gripR = new THREE.Object3D(); lampAim = new THREE.Object3D(); mask?: THREE.DataTexture; dustLevel = { value: 0 }; targets: THREE.Mesh[] = []; bob = 0; bellT = 0; bell = new THREE.Group(); pennant?: THREE.Mesh; mats: THREE.Material[] = []; lockMesh: THREE.Object3D; cover: THREE.Mesh; badges: THREE.Object3D[] = [];
  constructor(look: BikeLook, hero = false) {
    this.look = look; const R = mulberry(look.seed ?? 1); const k = look.kind; const rig: BikeRig = this.rig = JSON.parse(JSON.stringify(RIG));
    if (k === 'tall') { rig.bb[1] = .95; rig.seat[1] = 1.55; rig.headTop[1] = 1.5; rig.headBot[1] = 1.32; rig.headTop[2] = .29; rig.headBot[2] = .33; }
    if (k === 'folder' || k === 'bmx') { rig.R = .235; rig.rear = [0, .235, -.44]; rig.front = [0, .235, .50]; rig.bb = [0, .27, -.04]; if (k === 'bmx') { rig.seat[1] = .62; rig.headTop = [0, .68, .33]; rig.headBot = [0, .56, .37]; } else rig.headBot = [0, .52, .40]; }
    if (k === 'recumbent') { rig.rear = [0, .3, -.75]; rig.front = [0, .23, .55]; rig.seat = [0, .36, -.22]; rig.bb = [0, .46, .95]; rig.headTop = [0, .52, .40]; rig.headBot = [0, .38, .46]; }
    if (k === 'tandem') { rig.rear[2] = -.95; rig.seat[2] = -.12; rig.front[2] = .95; rig.headTop[2] = .70; rig.headBot[2] = .755; rig.bb[2] = .28; rig.seat[2] = .08; }
    if (k === 'unicycle') { rig.R = .30; rig.rear = [0, .30, 0]; rig.front = [0, .30, 0]; rig.bb = [0, .30, 0]; rig.seat = [0, .80, 0]; }
    if (hero) { const n = 192 * 64, d = new Uint8Array(n); this.mask = new THREE.DataTexture(d, 192, 64, THREE.RedFormat); this.mask.minFilter = this.mask.magFilter = THREE.LinearFilter; this.mask.needsUpdate = true; }
    const mat = hero ? uber({ clear: true, dustMask: this.mask, dustLevel: this.dustLevel }) : (npcMat ??= uber({ clear: true }) as THREE.MeshPhysicalMaterial); const matW = hero ? uber({ dustK: .8 }) : mat; this.mats.push(mat, matW);
    const P: Surf = { c: look.paint, r: .34, m: .12 }, T: Surf = { c: look.trim ?? '#e9dcc0', r: .4, m: .05 }; const f = new Geo(), s = new Geo(), uni = k === 'unicycle';
    const [, ry, rz] = rig.rear, [, by, bz] = rig.bb, [, sy, sz] = rig.seat, ht = rig.headTop, hb = rig.headBot; const t = .0165;
    // ------- frame -------
    f.curPart = 0;
    if (!uni) {
      const st: V3 = [0, sy - .17, sz + .06]; f.tube([[0, by, bz], st], t, P); f.tube([st, [0, sy - .04, sz]], .013, CH); f.cyl(.021, .021, .03, ST, st[0], st[1], st[2]);
      f.tube([[0, hb[1] - .012, hb[2] + .004], [0, ht[1] + .012, ht[2] - .004]], .023, P); f.cyl(.027, .027, .014, CH, 0, ht[1] + .012, ht[2] - .004, -.3); f.cyl(.027, .027, .014, CH, 0, hb[1] - .012, hb[2] + .004, -.3);
      if (k === 'melissa' || k === 'cruiser' && R() < .5) { // swooping step-through
        f.tube([[0, hb[1] + .10, hb[2] - .03], [0, .58, .20], [0, .44, .02], [0, by + .08, bz - .012]], t, P, { curve: true, seg: 26 }); f.tube([[0, hb[1] + .01, hb[2]], [0, .50, .22], [0, .34, .03], [0, by, bz]], t * 1.15, P, { curve: true, seg: 26 });
      } else if (k === 'recumbent') { f.tube([[0, .42, .95], [0, .44, .5], [0, .30, .1], [0, .24, -.25], [0, ry, rz]], .026, P, { curve: true, seg: 40 }); f.tube([[0, .27, -.1], [0, .36, -.32], [0, .80, -.62]], .014, P, { curve: true }); }
      else { f.tube([[0, ht[1] - .025, ht[2]], [0, ht[1] + .015, (ht[2] + sz) / 2 + .05], [0, st[1] - .04, st[2] + .01]], t, P, { curve: true, seg: 24 }); f.tube([[0, hb[1] + .035, hb[2]], [0, hb[1] + .02, .16], [0, st[1] - .20, st[2] + .02]], t * .8, P, { curve: true, seg: 24 }); f.tube([[0, hb[1], hb[2]], [0, hb[1] * .72, (hb[2] + bz) / 2 + .08], [0, by, bz]], t * 1.12, P, { curve: true, seg: 24 }); }
      for (const x of [-1, 1]) { f.tube([[x * .012, by, bz - .02], [x * .038, by + .008, bz - .16], [x * .058, ry, rz]], .0105, P, { curve: true, seg: 12 }); if (k !== 'recumbent') f.tube([[x * .012, st[1] - .03, st[2]], [x * .034, (st[1] + ry) / 2 + .04, (st[2] + rz) / 2 - .02], [x * .058, ry, rz]], .009, P, { curve: true, seg: 14 }); f.box(.006, .05, .06, ST, x * .058, ry, rz + .012, .002); }
      f.cyl(.026, .026, .075, P, 0, by, bz, 0, Math.PI / 2); if (k !== 'recumbent') chain(f, bz, by, .072, rz, ry, .034, .052); f.cyl(.036, .036, .004, ST, .052, ry, rz, 0, Math.PI / 2, 18);
      if (k !== 'recumbent' && k !== 'bmx') { const cg: V3[] = [[.066, by + .092, bz + .06], [.066, by + .10, bz - .05], [.066, ry + .055, rz + .05], [.066, ry + .02, rz - .04], [.066, ry - .03, rz], [.066, by - .085, bz - .06], [.066, by - .07, bz + .07]]; f.tube(cg, .006, T, { curve: true, closed: true, seg: 46, rad: 6 }); }
      if (k === 'tandem') { f.tube([[0, by, bz], [0, .29, -.45]], t, P); f.tube([[0, .29, -.45], [0, .74, -.60]], t, P); f.tube([[0, sy - .17, sz + .05], [0, .74, -.60], [0, ry + .1, rz + .05]], t * .8, P, { curve: true }); saddle(f, .92, -.62); f.tube([[0, .74, -.6], [0, .88, -.62]], .013, CH); f.tube([[-.24, 1.0, -.28], [-.1, .93, -.02], [0, .92, .05], [.1, .93, -.02], [.24, 1.0, -.28]], .011, CH, { curve: true }); }
      if (k === 'recumbent') { f.push((m) => m.multiply(new THREE.Matrix4().makeTranslation(0, .36, -.30))); f.cloth([-.17, 0, .22], [.17, 0, .22], [.17, .02, -.05], [-.17, .02, -.05], { c: look.trim ?? '#d8b24a', r: .9, k: 'knit' }, { sag: .03, free: 0 }); f.cloth([-.17, .02, -.05], [.17, .02, -.05], [.15, .52, -.34], [-.15, .52, -.34], { c: look.trim ?? '#d8b24a', r: .9, k: 'knit' }, { sag: .0, free: 0 }); for (const x of [-.17, .17]) f.tube([[x, 0, .22], [x, .01, -.05], [x * .9, .52, -.34]], .011, ST, { curve: true }); f.pop(); }
      else saddle(f, sy, sz, look.kind === 'kevin' ? { c: '#241c18', r: .45, k: 'rubber' } : look.kind === 'melissa' ? { c: '#f0e2c8', r: .55, k: 'rubber' } : LE, k === 'bmx' ? .7 : 1);
      // pump, bottle, worn tape: evidence of an owner
      if (k !== 'recumbent' && R() < .75) { f.tube([[.03, .42, bz + .035], [.03, .60, sz + .12]], .012, { c: ['#2b2b2b', '#c8b28a', '#7a2f2a'][R() * 3 | 0], r: .5 }); }
      for (let i = 0; i < 3; i++) f.tube([[0, st[1] - .22 + i * .018, st[2] + .05 - i * .006], [0, st[1] - .208 + i * .018, st[2] + .045 - i * .006]], t * 1.16, { c: '#b9b4a8', r: .6, k: 'canvas' });
    } else { for (const x of [-1, 1]) f.tube([[x * .055, ry, 0], [x * .055, .64, 0], [0, .66, 0]], .014, P, { curve: true }); f.tube([[0, .65, 0], [0, .77, 0]], .014, CH); saddle(f, sy, -.02, { c: look.trim ?? '#333', r: .5, k: 'rubber' }, .8); }
    // ------- mudguards -------
    if (!uni && !['bmx', 'recumbent', 'folder', 'tall'].includes(k)) { f.curPart = 2; fender(f, ry, rz, rig.R + .045, -2.0, .35, T); }
    // ------- rear luggage -------
    f.curPart = 0;
    if (k === 'kevin') {
      f.curPart = 3; const y = rig.R * 2 + .07; for (const x of [-.055, 0, .055]) f.tube([[x, y, sz + .02], [x, y, rz - .26]], .005, ST); for (const z of [-.45, -.62, -.8]) f.tube([[-.06, y, z], [.06, y, z]], .004, ST); for (const x of [-1, 1]) f.tube([[x * .055, y, rz - .16], [x * .06, ry, rz]], .005, ST);
      // milk crate of responsibilities
      f.at(0, y + .012, rz - .06); const C: Surf = { c: '#c0392b', r: .6, k: 'rubber' }; const w = .33, d = .33, h = .24; for (const yy of [0, .08, .16, .235]) { for (const s2 of [-1, 1]) { f.box(w, .018, .010, C, 0, yy + .01, s2 * d / 2); f.box(.010, .018, d, C, s2 * w / 2, yy + .01, 0); } } for (let i = -3; i <= 3; i++) for (const s2 of [-1, 1]) { f.box(.010, h, .008, C, i * w / 6.1, h / 2, s2 * d / 2); f.box(.008, h, .010, C, s2 * w / 2, h / 2, i * d / 6.1); } f.box(w, .006, d, C, 0, .004, 0);
      f.box(.22, .30, .012, { c: '#8a6a43', r: .7, k: 'wood' }, -.02, .2, .09, .003, 0, -.12); f.box(.19, .25, .004, { c: '#efe8d6', r: .9 }, -.02, .21, .078, .001, 0, -.12); f.box(.08, .02, .02, ST, -.02, .345, .062); for (let i = 0; i < 3; i++) f.box(.24, .012 + i * .004, .2, { c: ['#d6c9a8', '#7d8f86', '#c98f3c'][i], r: .9 }, .01, .02 + i * .022, -.05, .003, i * .12); f.cyl(.035, .035, .12, { c: '#d8d4c8', r: .5 }, .11, .08, .1); f.tube([[.1, .14, .1], [.115, .27, .09]], .005, { c: '#d1a12a', r: .5 }); f.tube([[.12, .14, .1], [.10, .25, .12]], .004, { c: '#2f4f8f', r: .5 }); f.pop();
      // whip pole for the pennant
      f.curPart = 0; f.tube([[.065, ry, rz], [.09, .9, rz - .10], [.10, 1.62, rz - .13], [.10, 1.95, rz - .13]], .005, ST, { curve: true, rad: 6 });
    } else if (k === 'melissa') {
      f.curPart = 3; const y = rig.R * 2 + .07; for (const x of [-.05, .05]) f.tube([[x, y, sz + .02], [x, y, rz - .22]], .005, CH); for (const z of [-.45, -.6, -.76]) f.tube([[-.05, y, z], [.05, y, z]], .004, CH); f.at(0, y + .055, rz + .02, 0, 0, Math.PI / 2); f.cyl(.055, .055, .34, { c: '#5a7f86', r: .95, k: 'rug' }, 0, 0, 0, 0, 0, 20); f.pop(); for (const x of [-.09, .09]) f.torus(.057, .006, LE, 20, 6, x, y + .055, rz + .02);
    } else if (R() < .4 && !uni && k !== 'recumbent') { const y = rig.R * 2 + .1; f.box(.3, .2, .28, { c: ['#486b8a', '#87613b', '#5c6b3e'][R() * 3 | 0], r: .7, k: R() < .5 ? 'rubber' : 'wood' }, 0, y + .1, rz - .02, .01); }
    // decorations clamped on with whatever was to hand
    if (k === 'cruiser' || k === 'tandem' || k === 'tall') { const d = R() * 4 | 0, col = ['#ff5fa2', '#4fd0e0', '#ffd23f', '#b46cff', '#7bd15a']; if (d === 0) for (let i = 0; i < (Geo.q > .5 ? 40 : 0); i++) f.tube([[0, sy - .2, sz + .05], [(R() - .5) * .06, sy - .25, sz - .02]], .001, { c: '#000' }, { rad: 3 }); if (d === 1) for (let i = 0; i < 26; i++) { const a = R(); f.sphere(.02 + R() * .012, { c: col[R() * 5 | 0], r: .95, k: 'knit' }, (R() - .5) * .04, hb[1] - .1 * a - .06 + .02, hb[2] - .34 * a - .02, 1, 1, 1, 8); } if (d === 2) { f.tube([[.03, ry, rz], [.05, 1.0, rz - .1], [.06, 1.9, rz - .15]], .005, { c: '#e8e4da', r: .5 }, { curve: true }); f.sphere(.05, { c: '#ff6a3c', r: .9, k: 'knit' }, .06, 1.93, rz - .15); } if (d === 3) f.box(.02, .22, .34, { c: col[R() * 5 | 0], r: .8, k: 'wood' }, 0, .52, .10, .004); }

    // ------- steering assembly (built around the steering axis) -------
    s.push((m) => m.makeTranslation(-hb[0], -hb[1], -hb[2]));
    if (!uni) {
      s.curPart = 1; const [, fy, fz] = rig.front; const cr = hb[1] - .03; const legTop = Math.min(cr, fy + rig.R + .07);
      if (cr - legTop > .1) for (const x of [-1, 1]) s.tube([[x * .045, legTop, hb[2] + .02], [0, cr, hb[2] + .01]], .012, P); 
      s.box(.11, .022, .035, P, 0, legTop + .006, hb[2] + .03 + (fz - hb[2]) * .1); for (const x of [-1, 1]) s.tube([[x * .048, legTop, hb[2] + .02 + (fz - hb[2]) * .1], [x * .052, (legTop + fy) / 2, hb[2] + (fz - hb[2]) * .42], [x * .054, fy + .06, fz - .035], [x * .054, fy, fz]], (q) => .0135 - q * .005, P, { curve: true, seg: 18 }); for (const x of [-1, 1]) s.cyl(.012, .012, .012, CH, x * .064, fy, fz, 0, Math.PI / 2, 6);
      s.curPart = 0; const stem = ht[1] + .075, sz2 = ht[2] - .02; s.tube([[0, ht[1], ht[2] - .002], [0, stem, sz2], [0, stem + .012, sz2 + .05]], .0125, CH, { curve: true });
      const wide = k === 'kevin' ? .35 : k === 'bmx' ? .30 : k === 'recumbent' ? .22 : .32, rise = k === 'recumbent' ? .28 : k === 'bmx' ? .2 : .11, back = k === 'bmx' ? .05 : k === 'recumbent' ? .2 : .27; const hy = stem + .012, hz = sz2 + .05;
      for (const x of [-1, 1]) { const g0: V3 = [x * wide, hy + rise, hz - back - .10], g1: V3 = [x * (wide - .012), hy + rise + .006, hz - back + .03]; s.tube([[0, hy, hz], [x * .09, hy + .004, hz + .015], [x * wide * .72, hy + rise * .86, hz - back * .22], g1, g0], .011, CH, { curve: true, seg: 26 }); s.tube([g1, g0], .017, { c: k === 'melissa' ? '#f0e2c8' : k === 'kevin' ? '#3a2417' : '#1c1c1e', r: .7, k: 'rubber' }); (x < 0 ? this.gripR : this.gripL).position.set((g0[0] + g1[0]) / 2, (g0[1] + g1[1]) / 2 + .012 - hb[1], (g0[2] + g1[2]) / 2 - hb[2]); 
        s.tube([[g1[0], g1[1] - .008, g1[2] + .02], [g1[0] - x * .006, g1[1] - .02, g1[2] - .02], [g0[0] - x * .012, g0[1] - .035, g0[2] + .02]], .004, CH, { curve: true, rad: 6 }); s.tube([[g1[0], g1[1] - .01, g1[2] + .02], [x * .14, hy + .02, hz + .09], [x * .02, hb[1] + .02, hb[2] + .05], [x * .02, legTop, hb[2] + .06]], .0028, BK, { curve: true, rad: 5 });
        if (k === 'melissa') for (let i = 0; i < 9; i++) { const c = ['#ff9bb0', '#ffe08a', '#8ee0d8', '#ffffff'][i % 4]; const a = i / 9 * 6.28; s.add(ribbon(.18 + (i % 3) * .03, .004), { c, r: .5, sway: 0 }, new THREE.Matrix4().makeTranslation(g0[0] + Math.cos(a) * .008, g0[1] + Math.sin(a) * .008, g0[2] - .01), (v) => clamp(-v.y / .2) * .16); } }
      if (!['bmx', 'recumbent', 'folder', 'tall'].includes(k)) { s.curPart = 2; fender(s, fy, fz, rig.R + .045, -1.15, .75, T); }
      // ------- basket -------
      if (k === 'melissa' || k === 'loaner' || k === 'cruiser' && R() < .45) {
        s.curPart = 3; const bx = 0, y0 = hb[1] + .035, z0 = hb[2] + .13; const wire: Surf = k === 'melissa' ? { c: '#b98d58', r: .8, k: 'knit' } : ST; const w0 = .125, w1 = .175, d0 = .09, d1 = .125, h = .21; const bend = k === 'melissa' ? .028 : 0;
        const ring = (q: number, n = 28) => { const pts: V3[] = []; for (let i = 0; i < n; i++) { const a = i / n * 6.283, c = Math.cos(a), si = Math.sin(a), e = .55; const w = w0 + (w1 - w0) * q, d = d0 + (d1 - d0) * q; const x = Math.sign(c) * Math.pow(Math.abs(c), e) * w, z = Math.sign(si) * Math.pow(Math.abs(si), e) * d; const dent = bend * Math.exp(-(((x - .12) / .07) ** 2 + ((z - .09) / .07) ** 2)) * 2.2 * q; pts.push([bx + x - dent, y0 + q * h - dent * 1.1 + x * bend * 1.3 * q, z0 + .05 + z - dent]); } return pts; };
        const rows = k === 'melissa' ? 15 : Geo.q > .5 ? 7 : 4; for (let i = 0; i < rows; i++) s.tube(ring(i / (rows - 1)), i === rows - 1 ? .0085 : k === 'melissa' ? .0058 : .0026, wire, { closed: true, rad: 6 }); const lo = ring(0, 36), hi = ring(1, 36); for (let i = 0; i < 36; i += Geo.q > .5 ? 1 : 3) s.tube([lo[i], hi[i]], k === 'melissa' ? .0036 : .002, wire, { rad: 4, cap: false }); s.box(w0 * 2, .008, d0 * 2, wire, bx, y0, z0 + .05, .003);
        for (const x of [-.05, .05]) s.tube([[x, y0 + .02, z0 - .04], [x * .6, y0 + .05, z0 - .10], [x * .4, stem, sz2 + .02]], .005, ST, { curve: true });
        if (k === 'melissa') { // felt flowers, a folded scarf, things she is minding for people
          for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28 + .3, x = Math.cos(a) * .15, z = z0 + .05 + Math.sin(a) * .11, y = y0 + h + .012 + x * bend * 1.3; const c = ['#f6d04d', '#f3efe6', '#e85d75', '#f2a65a'][i % 4]; for (let q = 0; q < 6; q++) { const b = q / 6 * 6.28; s.sphere(.016, { c, r: .95, k: 'knit' }, x + Math.cos(b) * .018, y, z + Math.sin(b) * .018, 1, .4, 1, 8); } s.sphere(.011, { c: '#7a4b1f', r: .9, k: 'knit' }, x, y + .006, z, 1, .7, 1, 8); }
          s.box(.2, .09, .13, { c: '#7fa8a3', r: .95, k: 'canvas' }, -.01, y0 + .06, z0 + .05, .03, .2); s.box(.09, .05, .09, { c: '#d9b45b', r: .9, k: 'knit' }, .05, y0 + .13, z0 + .04, .02, .6); }
        s.curPart = 5; if (k === 'melissa') { s.box(.15, .06, .006, { c: '#efe4cc', r: .7, k: 'wood' }, 0, y0 - .038, z0 + .135, .002, 0, .25); }
      }
      if (k === 'kevin') { // three clip-on badges, one half hidden behind the mudguard stay
        s.curPart = 5; for (const [x, y, z, r] of [[.0, hb[1] + .045, hb[2] + .062, 0], [.066, fy + .21, fz - .16, .5]] as const) { s.box(.092, .062, .004, { c: '#f2efe6', r: .22 }, x, y, z, .0015, r, -.12); s.box(.03, .012, .008, ST, x, y + .034, z, .002, r); } }
      // ------- lamp & bell -------
      s.curPart = 4; const lz = k === 'melissa' ? fz + .02 : hb[2] + .11, ly = k === 'melissa' ? rig.R * 2 + .10 : k === 'recumbent' ? .62 : hb[1] + .16 - (k === 'kevin' ? 0 : .01); const L: Surf = k === 'kevin' ? { c: '#b58a3a', r: .28, m: 1 } : CH; const ls = k === 'kevin' ? 1.25 : 1;
      s.lathe([[0, -.07 * ls], [.018 * ls, -.066 * ls], [.034 * ls, -.045 * ls], [.045 * ls, -.012 * ls], [.049 * ls, .012 * ls], [.052 * ls, .014 * ls], [.052 * ls, .022 * ls], [.046 * ls, .022 * ls]], L, 26, 0, ly, lz, Math.PI / 2); s.tube([[0, ly - .03, lz - .02], [0, ly - .06, lz - .05], [0, k === 'melissa' ? rig.R * 2 + .045 : hb[1] + .05, lz - (k === 'melissa' ? .02 : .10)]], .006, ST, { curve: true });
      this.lampAim.position.set(0, ly - hb[1], lz + .03 - hb[2]);
    } else { this.lampAim.position.set(0, .7, .05); }
    s.pop();
    const mask = (g: THREE.BufferGeometry, part: number[]) => hero ? addMask(g, part) : g;
    const fm = new THREE.Mesh(mask(f.build(), f.part), mat); fm.castShadow = fm.receiveShadow = true; this.lean.add(fm); this.targets.push(fm);
    this.steer.position.set(...hb); const axis = new THREE.Group(); axis.position.set(0, 0, 0); this.steer.rotation.order = 'YXZ';
    if (s.p.length) { const sm = new THREE.Mesh(mask(s.build(), s.part), mat); sm.castShadow = sm.receiveShadow = true; this.steer.add(sm); this.targets.push(sm); }
    // wheels
    const deco = k === 'melissa' ? ['#ff8b7b', '#ffe08a', '#fff', '#8ee0d8', '#ff8b7b', '#ffe08a'] : k === 'kevin' ? undefined : R() < .5 ? ['#e44', '#4ad', '#fc3', '#7c5'] : undefined; const wg = wheelGeo(rig.R, { wall: k === 'melissa' ? '#efe3c9' : k === 'kevin' ? undefined : R() < .4 ? '#cdb48a' : undefined, deco, spokes: hero ? 36 : 24, tyre: k === 'bmx' ? .03 : .027 }).build(); if (hero) addMask(wg, new Array(wg.attributes.position.count).fill(0));
    const mk = () => { const m = new THREE.Mesh(wg, matW); m.castShadow = true; m.receiveShadow = true; return m; }; this.wheelR = mk(); this.wheelR.position.set(...rig.rear); this.lean.add(this.wheelR); this.wheelF = mk(); if (uni) this.wheelF.visible = false; this.wheelF.position.set(0, rig.front[1] - hb[1], rig.front[2] - hb[2]); this.steer.add(this.wheelF);
    // crank
    const cg = new Geo(); for (let i = 0; i < 1; i++) { cg.torus(.068, .0045, CH, 40, 6, .052); if (Geo.q > .5) for (let j = 0; j < 40; j++) { const a = j / 40 * 6.283; cg.box(.004, .008, .005, CH, .052, Math.cos(a) * .073, Math.sin(a) * .073, .001, 0, -a); } for (let j = 0; j < 5; j++) { const a = j / 5 * 6.283; cg.tube([[.052, Math.cos(a) * .015, Math.sin(a) * .015], [.052, Math.cos(a) * .066, Math.sin(a) * .066]], .005, CH, { rad: 5 }); } } const cl = uni ? .13 : rig.crank; for (const x of [-1, 1]) cg.tube([[x * .06, 0, 0], [x * .072, x * cl * .5, 0], [x * .078, x * cl, 0]], .0095, CH, { curve: true, flat: .6 });
    const cm = new THREE.Mesh(cg.build(), matW); if (hero) { addMask(cm.geometry, new Array(cm.geometry.attributes.position.count).fill(0)); } cm.castShadow = true; this.crank.add(cm); this.crank.position.set(...rig.bb); this.lean.add(this.crank);
    const pg = new Geo(); pg.box(.09, .016, .07, BK, .05, 0, 0, .004); pg.box(.08, .012, .008, { c: '#ff9a3a', r: .3 }, .05, 0, .037); pg.box(.08, .012, .008, { c: '#ff9a3a', r: .3 }, .05, 0, -.037); const pgb = pg.build(); if (hero) addMask(pgb, new Array(pgb.attributes.position.count).fill(0)); for (const x of [-1, 1]) { const m = new THREE.Mesh(pgb, matW); m.scale.x = x; if (x < 0) { m.scale.x = 1; m.rotation.y = Math.PI; } m.position.set(x * .078, x * cl, 0); m.castShadow = true; this.crank.add(m); this.pedals.push(m); }
    // lamp glass, tail light
    this.lampMat = glowMat('#ffdca8', .2); const lr = (k === 'kevin' ? .056 : .045); this.lampMesh = new THREE.Mesh(new THREE.SphereGeometry(lr, 18, 8, 0, 6.283, 0, 1.0).rotateX(Math.PI / 2).scale(1, 1, .45).translate(0, 0, -.018), this.lampMat); this.lampMesh.position.copy(this.lampAim.position).add(new THREE.Vector3(0, 0, -.008)); if (!uni) { this.steer.add(this.lampMesh); } this.steer.add(this.lampAim); this.steer.add(this.gripL, this.gripR);
    this.tail = glowMat('#ff2a12', .4); if (!uni) { const tm = new THREE.Mesh(new THREE.SphereGeometry(.018, 10, 8), this.tail); tm.position.set(0, rig.R * 2 + .02, rig.rear[2] - rig.R * .62); this.lean.add(tm); }
    // bell
    if (!uni) { const b = new Geo(); b.lathe([[0, .026], [.012, .0245], [.022, .017], [.027, .004], [.0275, 0]], { ...(k === 'kevin' ? { c: '#c79a45' } : { c: '#dcdad6' }), r: .12, m: 1 }, 24); b.cyl(.004, .004, .012, ST, 0, .028, 0, 0, 0, 8); b.cyl(.012, .012, .02, BK, 0, -.012, 0); b.box(.006, .004, .04, CH, .024, 0, .012); const bm = new THREE.Mesh(b.build(), uber({ dustK: .5 })); this.bell.add(bm); const gp = this.gripL.position; this.bell.position.set(gp.x * .72, gp.y + .01, gp.z + .13); this.steer.add(this.bell); }
    if (k === 'kevin') { const g = new Geo(), P2: number[] = [], I2: number[] = []; const n = 12; for (let i = 0; i <= n; i++) { const t2 = i / n; P2.push(0, .075 * (1 - t2), -t2 * .3, 0, -.075 * (1 - t2), -t2 * .3); if (i < n) { const a = i * 2; I2.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } } const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); b.setIndex(I2); b.computeVertexNormals(); g.add(b, { c: '#c99a3d', r: .24, m: 1 }, undefined, (v) => clamp(-v.z / .3) * .10); this.pennant = new THREE.Mesh(g.build(), uber({ side: THREE.DoubleSide, dustK: .3 })); this.pennant.position.set(.10, 1.86, rig.rear[2] - .13); this.lean.add(this.pennant); }
    // kickstand
    const kg = new Geo(); kg.tube([[-.03, 0, 0], [-.05, -.12, .02], [-.13, -rig.bb[1] + .02, .03]], .007, ST, { curve: true, rad: 6 }); const km = new THREE.Mesh(kg.build(), uber({})); km.castShadow = true; this.stand = new THREE.Group(); this.stand.add(km); this.stand.position.set(0, k === 'recumbent' ? .27 : Math.min(rig.bb[1], .3), uni ? 0 : -.16); if (!uni) this.lean.add(this.stand);
    // lock (visible when locked) and storm cover
    const lg = new Geo(); lg.tube([[-.05, .30, 0], [-.05, .52, .0], [.05, .52, 0], [.05, .30, 0]], .009, BK, { curve: true }); lg.cyl(.016, .016, .15, { c: '#d8a021', r: .5 }, 0, .29, 0, 0, Math.PI / 2); this.lockMesh = new THREE.Mesh(lg.build(), uber({})); this.lockMesh.position.set(0, .06, rig.rear[2] + .16); this.lockMesh.visible = false; this.lean.add(this.lockMesh);
    this.cover = new THREE.Mesh(); if (hero || k === 'loaner') this.cover = coverMesh(); this.cover.visible = false; this.root.add(this.cover);
    this.root.add(this.lean); this.lean.add(this.steer); if (uni) this.steer.visible = true;
  }
  /** animate from simulated state */
  update(dt: number, st: { speed: number; steer: number; lean: number; parked: boolean; lamp: number; ring: number; mood: number; pedal: number; locked: boolean; covered: boolean }, time: number) {
    this.spin += st.speed * dt / this.rig.R; this.wheelR.rotation.x = this.spin; this.wheelF.rotation.x = this.spin;
    this.steerA = damp(this.steerA, st.steer, 14, dt); const w = Math.abs(st.speed) < .1 ? Math.sin(time * 1.7 + (this.look.seed ?? 0)) * .02 * st.mood : 0;
    // turn about the raked head tube
    const ax = new THREE.Vector3(0, this.rig.headTop[1] - this.rig.headBot[1], this.rig.headTop[2] - this.rig.headBot[2]).normalize(); this.steer.quaternion.setFromAxisAngle(ax, this.steerA + w);
    this.standA = damp(this.standA, st.parked ? 1 : 0, 9, dt); this.stand.rotation.x = (1 - this.standA) * 1.45; this.leanA = damp(this.leanA, st.parked ? .075 : st.lean, 10, dt); this.lean.rotation.z = this.leanA;
    this.crankA += Math.abs(st.pedal) * dt; this.crank.rotation.x = this.crankA; for (const p of this.pedals) p.rotation.x = -this.crankA;
    this.lampOn = damp(this.lampOn, st.lamp, 8, dt); this.lampMat.color.set('#ffdca8').multiplyScalar(.12 + this.lampOn * 14 * (1 - this.dustLevel.value * .5)); this.tail.color.setRGB(.25 + this.lampOn * 5, .03 + this.lampOn * .2, .01);
    if (st.ring) this.bellT = .7; if (this.bellT > 0) { this.bellT -= dt; this.bell.rotation.z = Math.sin(this.bellT * 90) * .16 * this.bellT; }
    this.lockMesh.visible = st.locked; this.cover.visible = st.covered;
  }
}
function ribbon(l: number, w: number) { const P: number[] = [], I: number[] = []; const n = 8; for (let i = 0; i <= n; i++) { const t = i / n; P.push(-w / 2, -t * l * .95, -t * l * .3 - Math.sin(t * 6) * .008, w / 2, -t * l * .95, -t * l * .3); if (i < n) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2, a, a + 2, a + 1, a + 1, a + 2, a + 3); } } const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); b.setIndex(I); b.computeVertexNormals(); return b; }
function coverMesh() {
  const nu = 40, nv = 16, P: number[] = [], I: number[] = [], sw: number[] = []; const g = new Geo(); const prof = (z: number) => z < -.75 ? .55 : z < -.2 ? .55 + (z + .75) / .55 * .43 : z < .25 ? .96 : z < .4 ? 1.06 : z < .8 ? 1.06 - (z - .4) * 1.0 : .5;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const z = -.98 + i / nu * 2.04, v = (j / nv - .5) * 2, h = prof(z) + .02 + .02 * Math.sin(z * 19); const t = Math.abs(v), x = Math.sign(v) * (Math.min(1, t * 2.2) * (.12 + .24 * Math.exp(-(((z - .22) / .2) ** 2))) + Math.max(0, t - .4) * .16), y = h * (1 - Math.pow(Math.max(0, (t - .22) / .78), 1.1) * .90); P.push(x + .012 * Math.sin(z * 31 + v * 9), y + .01 * Math.sin(z * 23 + v * 5), z); sw.push(Math.pow(t, 3) * .10); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = j * (nu + 1) + i; I.push(q, q + nu + 1, q + 1, q + 1, q + nu + 1, q + nu + 2); } const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); b.setIndex(I); b.computeVertexNormals(); let q = 0; g.add(b, { c: '#8b8a72', r: .9, k: 'canvas' }, undefined, () => sw[q++]); const m = new THREE.Mesh(g.build(), uber({ side: THREE.DoubleSide })); m.castShadow = true; return m;
}
/** gives every vertex a home in the 6 x 2 dust atlas; triangles that straddle the centreline get their own copies */
function addMask(g: THREE.BufferGeometry, part: number[]) {
  const p = g.attributes.position; const box = [0, 1, 2, 3, 4, 5].map(() => [1e9, -1e9, 1e9, -1e9]); for (let i = 0; i < p.count; i++) { const b = box[part[i]]; b[0] = Math.min(b[0], p.getZ(i)); b[1] = Math.max(b[1], p.getZ(i)); b[2] = Math.min(b[2], p.getY(i)); b[3] = Math.max(b[3], p.getY(i)); }
  const n = g.index!.count, out = new Float32Array(n * 3); const ng = g.toNonIndexed(); const q = ng.attributes.position; const idx = g.index!;
  for (let i = 0; i < n; i += 3) { const side = q.getX(i) + q.getX(i + 1) + q.getX(i + 2) > 0 ? 1 : 0; for (let k = 0; k < 3; k++) { const pt = part[idx.getX(i + k)], b = box[pt]; const u = (q.getZ(i + k) - b[0]) / (b[1] - b[0] + 1e-6), v = (q.getY(i + k) - b[2]) / (b[3] - b[2] + 1e-6); out[(i + k) * 3] = (pt + .04 + u * .92) / 6; out[(i + k) * 3 + 1] = (side + .04 + v * .92) / 2; out[(i + k) * 3 + 2] = pt; } }
  g.setIndex(null); for (const a of Object.keys(ng.attributes)) g.setAttribute(a, ng.attributes[a]); g.setAttribute('aMask', new THREE.BufferAttribute(out, 3)); return g;
}

/** Barbara. Heavy, patient, bolted together from three other machines. */
export class BarbaraModel {
  root = new THREE.Group(); fly: THREE.Mesh; crank = new THREE.Group(); bulbs: THREE.MeshBasicMaterial; head = new THREE.Group(); a = 0;
  constructor() {
    const g = new Geo(), E: Surf = { c: '#c9b48c', r: .42, m: .1 }, D: Surf = { c: '#3b3a38', r: .5, k: 'rubber' };
    for (const z of [-.52, .52]) { g.tube([[-.27, .045, z], [.27, .045, z]], .032, E); for (const x of [-.27, .27]) g.cyl(.045, .045, .05, D, x, .04, z, 0, Math.PI / 2); }
    g.tube([[0, .06, -.52], [0, .10, -.2], [0, .12, .2], [0, .06, .52]], .03, E, { curve: true }); g.tube([[0, .10, -.22], [0, .78, -.38]], .028, E); g.tube([[0, .6, -.35], [0, .98, -.42]], .018, CH); saddle(g, 1.02, -.42, { c: '#7c2f33', r: .5, k: 'rubber' }, 1.35);
    for (const x of [-.10, .10]) g.tube([[x, .10, .34], [x, .5, .40], [x * .6, 1.02, .30]], .02, E, { curve: true }); g.tube([[0, .95, .32], [0, 1.12, .27]], .022, E); g.box(.26, .16, .07, { c: '#a88f63', r: .5 }, 0, 1.20, .28, .02, 0, -.5); g.box(.19, .085, .01, { c: '#1a2a24', r: .15 }, 0, 1.215, .243, .003, 0, -.5);
    for (const x of [-1, 1]) { g.tube([[0, 1.05, .27], [x * .16, 1.12, .25], [x * .24, 1.16, .08], [x * .25, 1.12, -.06]], .014, CH, { curve: true }); g.tube([[x * .245, 1.15, .06], [x * .25, 1.12, -.06]], .021, D); }
    g.box(.05, .22, .62, { c: '#a88f63', r: .5 }, .12, .36, .1, .02); g.tube([[-.14, .2, .5], [-.3, .02, .6], [-.6, .012, .7], [-1.1, .012, .6], [-1.6, .012, .9]], .012, D, { curve: true, seg: 40 }); g.box(.2, .14, .16, { c: '#5a4632', r: .7, k: 'wood' }, -.28, .09, .36, .01);
    for (let i = 0; i < 5; i++) g.box(.05, .03, .003, { c: ['#f1e9d2', '#e8c95a', '#f1e9d2', '#d98c7a', '#cfe0d8'][i], r: .8 }, .148, .42 - (i % 2) * .05, -.1 + i * .1, .001, Math.PI / 2, 0, (i - 2) * .06); g.box(.30, .012, .22, { c: '#c36a4a', r: .95, k: 'rug' }, 0, .99, -.44, .005, 0, .0);
    const m = uber({ clear: true }); const b = new THREE.Mesh(g.build(), m); b.castShadow = b.receiveShadow = true; this.root.add(b);
    const f = new Geo(); f.lathe([[.0, -.02], [.20, -.02], [.215, -.045], [.275, -.045], [.275, .045], [.215, .045], [.2, .02], [0, .02]], { c: '#77736c', r: .3, m: 1, k: 'rust' }, 48, 0, 0, 0, 0, Math.PI / 2); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; f.cyl(.03, .03, .044, { c: '#1a1a1a', r: .9 }, 0, Math.cos(a) * .13, Math.sin(a) * .13, 0, Math.PI / 2); } f.box(.095, .03, .05, { c: '#e8b84b', r: .5 }, 0, .262, 0); this.fly = new THREE.Mesh(f.build(), m); this.fly.castShadow = true; this.fly.position.set(0, .44, .40); this.root.add(this.fly);
    const c = new Geo(); for (const x of [-1, 1]) { c.tube([[x * .12, 0, 0], [x * .13, x * .15, 0]], .012, CH); c.box(.1, .02, .08, D, x * .19, x * .15, 0); } this.crank.add(new THREE.Mesh(c.build(), m)); this.crank.position.set(0, .34, -.10); this.root.add(this.crank);
    this.bulbs = glowMat('#ffb14a', 3); const L = new THREE.InstancedMesh(new THREE.SphereGeometry(.013, 8, 6), this.bulbs, 26); const mt = new THREE.Matrix4(); for (let i = 0; i < 26; i++) { const t = i / 26; const a = t * 6.283 * 2; mt.makeTranslation(Math.cos(a) * .055, .14 + t * .62, -.24 - t * .13 + Math.sin(a) * .05); L.setMatrixAt(i, mt); } this.root.add(L);
  }
  update(dt: number, rpm: number, glow: number) { this.a += rpm * dt; this.fly.rotation.x = this.a * 2.6; this.crank.rotation.x = this.a; this.bulbs.color.set('#ffb14a').multiplyScalar(.15 + glow * 5); }
}
/** Merges a parked bike into one instanceable geometry for crowds of rims. */
export function mergedBike(look: BikeLook) {
  const q0 = Geo.q; Geo.q = .32; const b = new BikeModel(look); Geo.q = q0; b.lean.rotation.z = .07; b.stand.rotation.x = 0; b.root.updateMatrixWorld(true); const out: Record<string, number[]> = { position: [], normal: [], color: [], aSurf: [] };
  b.root.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh || !m.geometry.attributes.aSurf || !m.visible || (m as unknown as THREE.InstancedMesh).isInstancedMesh) return; const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry; const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, s = g.attributes.aSurf; const nm = new THREE.Matrix3().getNormalMatrix(m.matrixWorld), v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); out.position.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); out.normal.push(v.x, v.y, v.z); out.color.push(c.getX(i), c.getY(i), c.getZ(i)); out.aSurf.push(s.getX(i), s.getY(i), s.getZ(i), 0); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out.position, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(out.normal, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(out.color, 3)); g.setAttribute('aSurf', new THREE.Float32BufferAttribute(out.aSurf, 4)); return g;
}
