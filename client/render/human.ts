import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { clothMat, skinMat, hairMat, eyeMat, uber } from './uber';
import { Geo } from './geo';
import { clamp, damp, dampAng, lerp, mulberry, smooth } from './shared';
import type { BikeModel } from './bike';
export type Body = 'f1' | 'f2' | 'f3' | 'm1' | 'm2' | 'm3';
export interface Look {
  body: Body; skin: string; hair: string; hairStyle: 'short' | 'bob' | 'long' | 'curly' | 'hawk' | 'none'; beard?: boolean;
  tops: ('tee' | 'long' | 'tank' | 'vest' | 'coat')[]; topCols: string[]; topPat?: number; bottom: 'pants' | 'shorts' | 'kilt' | 'skirt'; bottomCol: string; bottomPat?: number; boots: string;
  hat?: 'wide' | 'bandana' | 'cap' | 'beanie' | 'topper' | 'crown'; hatCol?: string; goggles?: boolean; scarf?: string; extra?: ('fannypack' | 'lanyard' | 'headlamp' | 'wings' | 'clipboard' | 'headphones')[]; scale?: number;
}
export type Anim = 'idle' | 'talk' | 'wave' | 'hug' | 'dance' | 'sit' | 'brush' | 'crouch' | 'hold' | 'phone' | 'meditate' | 'shield' | 'present' | 'sleep' | 'carry';
const cache = new Map<string, Promise<{ scene: THREE.Group; lods: Map<string, THREE.BufferAttribute[]>; tips: Record<string, number[]> }>>();
let base = './models/'; export const setModelBase = (b: string) => { base = b; };
/** the one-file build carries the bodies inside the page as gzipped base64, so it never touches the network */
const packed = (globalThis as { YBISOP_MODELS?: Record<string, string> }).YBISOP_MODELS;
const open = async (b: Body) => { const L = new GLTFLoader(); if (!packed) return L.loadAsync(`${base}${b}.glb`); const bin = Uint8Array.from(atob(packed[b]), (c) => c.charCodeAt(0)); const buf = await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); return L.parseAsync(buf, ''); };
export function loadBody(b: Body) {
  if (!cache.has(b)) cache.set(b, open(b).then(async (g) => {
    const lods = new Map<string, THREE.BufferAttribute[]>(); const js = g.parser.json; for (const m of js.meshes) { const l = m.primitives[0].extras?.lods; if (l) lods.set(m.name, await Promise.all(l.map((i: number) => g.parser.getDependency('accessor', i)))); }
    return { scene: g.scene as unknown as THREE.Group, lods, tips: js.scenes[0].extras.tips };
  })); return cache.get(b)!;
}
const Q = () => new THREE.Quaternion(), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _q1 = Q(), _q2 = Q(), _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _x = V(), _y = V(), _z = V();
function basis(dir: THREE.Vector3, pole: THREE.Vector3, m: THREE.Matrix4) { _y.copy(dir).normalize(); _x.crossVectors(_y, pole).normalize(); if (_x.lengthSq() < .5) _x.set(1, 0, 0); _z.crossVectors(_x, _y); return m.makeBasis(_x, _y, _z); }

export class Human {
  root = new THREE.Group(); bones: Record<string, THREE.Bone> = {}; rest: Record<string, THREE.Vector3> = {}; ready = false; look: Look; meshes: { m: THREE.SkinnedMesh; full: THREE.BufferAttribute; lods: THREE.BufferAttribute[] }[] = []; lod = -1; dust = { value: .3 };
  height = 1.7; phase = Math.random() * 9; blink = 2; t = Math.random() * 20; headLook = { yaw: 0, pitch: 0 }; tmp = { hipY: 0 }; walk = 0; ride = 0; attach = new THREE.Group(); prop?: THREE.Object3D; torch: THREE.Object3D; sway = 0; cur: Record<string, number> = {}; handT: { L?: THREE.Vector3; R?: THREE.Vector3 } = {}; footDown = 0; blendA = 1; prevAnim: Anim = 'idle';
  constructor(look: Look) { this.look = look; this.torch = new THREE.Object3D(); this.load(); }
  promise!: Promise<void>;
  private load() { this.promise = loadBody(this.look.body).then((src) => {
    const L = this.look, sc = skClone(src.scene as unknown as THREE.Object3D) as THREE.Group; const vis = new Map<string, THREE.Material>();
    const skin = skinMat(L.skin, L.hair, this.dust), hair = hairMat(L.hair), low = L.bottom === 'shorts' || L.bottom === 'kilt' || L.bottom === 'skirt';
    vis.set('skin_head', skin); vis.set('skin_arms_lo', skin); vis.set('orbL', eyeMat()); vis.set('orbR', vis.get('orbL')!); vis.set('brows', hairMat(new THREE.Color(L.hair).multiplyScalar(.6))); if (L.hairStyle !== 'none') vis.set('hair_' + L.hairStyle, hair); if (L.beard) vis.set('beard', hair);
    if (low) vis.set('skin_legs_lo', skin); const cover = L.tops.some((t) => t === 'tee' || t === 'long'); if (!cover) vis.set('skin_chest', skin);
    L.tops.forEach((t, i) => vis.set('top_' + t, clothMat(L.topCols[i], t === 'coat' || t === 'vest' ? 1 : t === 'tank' ? 6 : 1, { dust: this.dust, pattern: i === 0 ? L.topPat : 0, color2: L.topCols[L.topCols.length - 1], rough: .95 })));
    for (const [n, m] of vis) if (n.startsWith('top_')) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -90; } // shirts win over waistbands at the hem
    vis.set('bot_' + L.bottom, clothMat(L.bottomCol, 1, { dust: this.dust, pattern: L.bottomPat, color2: '#22201d' })); vis.set('boots', clothMat(L.boots, 4, { dust: this.dust, rough: .7 }));
    const drop: THREE.Object3D[] = []; sc.traverse((o) => { if ((o as THREE.Bone).isBone) { this.bones[o.name] = o as THREE.Bone; } const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) { const mt = vis.get(m.name); if (!mt) { drop.push(m); return; } m.material = mt; m.castShadow = !/orb|brow/.test(m.name); m.receiveShadow = true; m.frustumCulled = false; const g = m.geometry.clone(); m.geometry = g; this.meshes.push({ m, full: g.index!, lods: src.lods.get(m.name) ?? [] }); } }); drop.forEach((d) => d.removeFromParent());
    // rest positions in body space (all rest rotations are identity)
    for (const n in this.bones) { let p = V(), b: THREE.Object3D | null = this.bones[n]; while (b && (b as THREE.Bone).isBone) { p.add(b.position); b = b.parent; } this.rest[n] = p; }
    for (const s of ['L', 'R']) this.rest['tip' + s] = V(...(src.tips[s] as [number, number, number]));
    this.root.add(sc); this.root.scale.setScalar(L.scale ?? 1); this.dress(); this.ready = true; this.setLod(0);
  }); }
  setLod(l: number) { if (l === this.lod || !this.ready) return; this.lod = l; for (const m of this.meshes) { m.m.geometry.setIndex(l === 0 ? m.full : m.lods[l - 1] ?? m.full); m.m.visible = l < 2 || !/orb|brow/.test(m.m.name); } }
  private dress() {
    const L = this.look, head = this.bones.head, r = this.rest, ey = r.eyeL.y - r.head.y, ez = r.eyeL.z - r.head.z; const g = new Geo(); const hc = L.hatCol ?? '#6b4a2c'; const top = ey + .125, cz = ez - .095;
    if (L.hat === 'wide') { g.at(0, ey + .062, cz, 0, -.08); g.lathe([[.0, .13], [.05, .128], [.085, .115], [.098, .07], [.106, .012], [.125, .004], [.17, .008], [.205, .026], [.21, .03], [.205, .022], [.17, .002], [.12, -.004], [.10, .0]], { c: hc, r: .95, k: 'canvas' }, 36); g.torus(.106, .009, { c: '#2a1a12', r: .8 }, 32, 6, 0, .018, 0, 'y'); g.pop(); }
    if (L.hat === 'cap') { g.at(0, ey + .045, cz, 0, -.06); g.lathe([[0, .098], [.05, .09], [.088, .055], [.102, .0]], { c: hc, r: .95, k: 'canvas' }, 28); g.sphere(.1, { c: hc, r: .95, k: 'canvas' }, 0, .002, .10, .85, .06, .85); g.pop(); }
    if (L.hat === 'beanie') { g.at(0, ey + .035, cz, 0, -.12); g.lathe([[0, .125], [.04, .12], [.082, .085], [.104, .03], [.108, -.005], [.11, -.03], [.103, -.032]], { c: hc, r: 1, k: 'knit' }, 28); g.pop(); }
    if (L.hat === 'bandana') { g.at(0, ey + .035, cz, 0, -.18); g.lathe([[0, .10], [.05, .095], [.086, .065], [.105, .01], [.106, -.012]], { c: hc, r: .95, k: 'canvas' }, 28); g.cloth([-.03, .0, -.10], [.03, .0, -.10], [.05, -.13, -.13], [-.05, -.13, -.13], { c: hc, r: .95, k: 'canvas' }, { free: .1, pin: (u, v) => v, nu: 5, nv: 6 }); g.pop(); }
    if (L.hat === 'topper') { g.at(.01, ey + .068, cz, 0, -.05, .06); g.lathe([[0, .21], [.10, .21], [.104, .20], [.096, .1], [.10, .01], [.13, .0], [.165, .012], [.13, -.006], [.09, -.006]], { c: hc, r: .8, k: 'canvas' }, 36); g.torus(.1, .012, { c: '#c0392b', r: .6 }, 32, 6, 0, .03, 0, 'y'); g.sphere(.02, { c: '#e8b84b', r: .4 }, .07, .05, .07); g.pop(); }
    if (L.hat === 'crown') { g.at(0, ey + .06, cz, 0, -.1); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; g.tube([[Math.sin(a) * .1, 0, Math.cos(a) * .1], [Math.sin(a) * .125, .09 + (i % 3) * .035, Math.cos(a) * .125]], .003, { c: '#c99a3d', r: .3, m: 1 }, { rad: 5 }); g.sphere(.009, { c: ['#ff7a59', '#7fd6d0', '#ffd66b'][i % 3], r: .3 }, Math.sin(a) * .125, .095 + (i % 3) * .035, Math.cos(a) * .125, 1, 1, 1, 8); } g.torus(.101, .006, { c: '#c99a3d', r: .3, m: 1 }, 32, 6, 0, 0, 0, 'y'); g.pop(); }
    if (L.goggles) { const up = L.hat ? .078 : .062, gy = ey + up + (L.hat === 'wide' ? -.0 : 0), gz = ez + .016; for (const s of [-1, 1]) { g.at(s * .034, gy, gz - .002, s * .28, -.35); g.cyl(.031, .028, .026, { c: '#2a2522', r: .6, k: 'rubber' }, 0, 0, 0, Math.PI / 2, 0, 20); g.torus(.028, .0035, { c: '#b0894a', r: .3, m: 1 }, 24, 6, 0, 0, .014, 'z'); g.cyl(.026, .026, .004, { c: '#3c2a12', r: .06, m: .3 }, 0, 0, .012, Math.PI / 2, 0, 20); g.pop(); } const st: [number, number, number][] = []; for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283; st.push([Math.sin(a) * .089, gy + .004 - Math.cos(a) * .012 + .012, cz + Math.cos(a) * .108]); } g.tube(st, .009, { c: '#3a322c', r: .9, k: 'canvas' }, { closed: true, flat: .35 }); }
    if (L.extra?.includes('headlamp')) { g.box(.045, .034, .03, { c: '#26272a', r: .4 }, 0, ey + .07, ez + .034, .006); }
    if (L.extra?.includes('headphones')) { for (const s of [-1, 1]) g.cyl(.036, .036, .03, { c: '#1d1d20', r: .5, k: 'rubber' }, s * .088, ey - .012, cz + .012, 0, Math.PI / 2, 20); g.tube([[-.09, ey, cz + .01], [-.08, ey + .09, cz], [0, ey + .145, cz - .005], [.08, ey + .09, cz], [.09, ey, cz + .01]], .008, { c: '#1d1d20', r: .5 }, { curve: true }); }
    const add = (g0: Geo, to: THREE.Object3D) => { if (!g0.p.length) return; const m = new THREE.Mesh(g0.build(), uber({ side: THREE.DoubleSide, dustK: .7 })); m.castShadow = true; to.add(m); };
    add(g, head);
    const c = new Geo(), ch = r.chest, ny = r.neck.y - ch.y, nz = r.neck.z - ch.z;
    if (L.scarf) { for (let q = 0; q < 3; q++) { const pts: [number, number, number][] = []; for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283; pts.push([Math.sin(a) * (.073 + q * .010), ny + .018 + q * .020 - Math.cos(a) * .020 + Math.sin(a * 3 + q) * .006 - (q === 0 ? .012 : 0), nz + .008 + Math.cos(a) * (.078 + q * .007)]); } c.tube(pts, .018, { c: L.scarf, r: 1, k: 'canvas' }, { closed: true, rad: 8 }); } c.cloth([-.05, ny + .02, nz + .085], [.05, ny + .02, nz + .085], [.05, ny - .17, nz + .115], [-.07, ny - .15, nz + .11], { c: L.scarf, r: 1, k: 'canvas' }, { free: .06, pin: (u, v) => v, wr: .008 }); }
    const fz = .13 + (L.body === 'm2' || L.body === 'f3' ? .035 : 0);
    if (L.extra?.includes('lanyard')) { for (const s of [-1, 1]) c.tube([[s * .06, ny, nz + .03], [s * .055, ny - .08, nz + fz - .03], [0, ny - .30, nz + fz + .02]], .004, { c: '#c0392b', r: .8 }, { curve: true, rad: 5 }); c.box(.075, .105, .004, { c: '#f2efe6', r: .25 }, 0, ny - .355, nz + fz + .028, .001); }
    if (L.extra?.includes('wings')) for (const s of [-1, 1]) { c.cloth([s * .02, .1, -.14], [s * .55, .32, -.24], [s * .48, -.2, -.24], [s * .03, -.12, -.14], { c: '#e9dcc0', r: .8, k: 'canvas' }, { free: .08, wr: .01 }); c.tube([[s * .02, .1, -.14], [s * .3, .28, -.2], [s * .55, .32, -.24]], .005, { c: '#8b8a88', r: .4, m: 1 }, { curve: true }); }
    add(c, this.bones.chest);
    if (L.extra?.includes('fannypack')) { const f = new Geo(), z = .10 + (L.body === 'm2' ? .05 : .015); f.box(.17, .085, .06, { c: '#b2443a', r: .8, k: 'canvas' }, .02, .045, z + .03, .025, .15); f.box(.13, .006, .062, { c: '#e8c04a', r: .5 }, .02, .072, z + .032, .002, .15); add(f, this.bones.hips); }
  }
  // ---- posing helpers (body space: root's local frame) ----
  private wp: Record<string, THREE.Vector3> = {}; private wq: Record<string, THREE.Quaternion> = {};
  private setW(n: string, q: THREE.Quaternion) { // set a bone's body-space rotation
    const b = this.bones[n], p = b.parent!; const pq = this.wq[p.name]; b.quaternion.copy(pq ? _q1.copy(pq).invert().multiply(q) : q); (this.wq[n] ??= Q()).copy(q); this.posOf(n);
  }
  private posOf(n: string) { const b = this.bones[n], pn = b.parent!.name; const pp = this.wp[pn], pq = this.wq[pn]; const v = (this.wp[n] ??= V()).copy(b.position); if (pq) v.applyQuaternion(pq).add(pp); return v; }
  private E(x: number, y: number, z: number, parent?: string) { const q = Q().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')); return parent ? this.wq[parent].clone().multiply(q) : q; }
  /** two-bone IK from a to target; pole is the direction the joint bends towards */
  private ik(a: string, b: string, c: string, target: THREE.Vector3, pole: THREE.Vector3, restPole: THREE.Vector3) {
    const A = this.posOf(a), r = this.rest, l1 = r[a].distanceTo(r[b]), l2 = r[b].distanceTo(r[c]); const d = V().subVectors(target, A); let L = d.length(); const mx = (l1 + l2) * .999; if (L > mx) { d.multiplyScalar(mx / L); L = mx; } if (L < .12) L = .12; const dir = d.clone().normalize(); const ca = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), h = l1 * Math.sqrt(1 - ca * ca); const pp = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize(); const mid = A.clone().addScaledVector(dir, l1 * ca).addScaledVector(pp, h); const end = A.clone().addScaledVector(dir, L);
    const aim = (n: string, m: string, from: THREE.Vector3, to: THREE.Vector3) => { basis(V().subVectors(r[m], r[n]), restPole, _m1); basis(V().subVectors(to, from), pp, _m2); _q1.setFromRotationMatrix(_m1).invert(); _q2.setFromRotationMatrix(_m2); this.setW(n, Q().copy(_q2).multiply(_q1)); };
    aim(a, b, A, mid); aim(b, c, mid, end); this.posOf(c);
  }
  private fingers(s: string, curl: number, th = curl * .6) { const k = s === 'L' ? 1 : -1; this.setW('finA' + s, this.wq['hand' + s].clone().multiply(Q().setFromAxisAngle(this.curlAxis(s), curl * k))); this.setW('finB' + s, this.wq['finA' + s].clone().multiply(Q().setFromAxisAngle(this.curlAxis(s), curl * 1.25 * k))); this.setW('thA' + s, this.wq['hand' + s].clone().multiply(Q().setFromAxisAngle(this.curlAxis(s), th * .5 * k))); this.setW('thB' + s, this.wq['thA' + s].clone().multiply(Q().setFromAxisAngle(this.curlAxis(s), th * k))); }
  private ca: Record<string, THREE.Vector3> = {}; private pn: Record<string, THREE.Vector3> = {};
  /** axis across the knuckles, from hand direction and palm normal at rest (MakeHuman palms face down-ish in the A pose) */
  private curlAxis(s: string) { if (!this.ca[s]) { const r = this.rest, f = V().subVectors(r['tip' + s], r['hand' + s]).normalize(), th = V().subVectors(r['thB' + s], r['hand' + s]).normalize(); const pal = V().crossVectors(f, th).normalize(); if (s === 'R') pal.negate(); /* palm normal, out of the palm */ this.pn[s] = pal; this.ca[s] = V().crossVectors(f, pal).normalize().multiplyScalar(s === 'L' ? 1 : -1); } return this.ca[s]; }
  /** orient a hand: fingers along f, palm facing p (body space) */
  private hand(s: string, f: THREE.Vector3, p: THREE.Vector3) { this.curlAxis(s); const r = this.rest; basis(V().subVectors(r['tip' + s], r['hand' + s]), this.pn[s], _m1); basis(f, p, _m2); _q1.setFromRotationMatrix(_m1).invert(); _q2.setFromRotationMatrix(_m2); this.setW('hand' + s, Q().copy(_q2).multiply(_q1)); }
  /** clearance used to stand on the ground regardless of body */
  update(dt: number, st: { speed: number; anim: Anim; turn: number; lookYaw?: number; lookPitch?: number; bike?: BikeModel | null; pedal?: number; talk?: boolean; exposed?: number; fwd?: number; side?: number; reach?: THREE.Vector3 | null; coast?: boolean; torch?: boolean; brake?: number }) {
    if (!this.ready) return; this.t += dt; const t = this.t, r = this.rest, leg = r.thighL.y - r.footL.y; const hipR = r.hips.y; const ex = st.exposed ?? 0;
    this.blink -= dt; if (this.blink < -.16) this.blink = 1.5 + Math.random() * 4; const bl = this.blink < 0 ? Math.sin(clamp(-this.blink / .16) * Math.PI) : 0;
    this.headLook.yaw = damp(this.headLook.yaw, clamp(st.lookYaw ?? Math.sin(t * .23) * .25, -1.1, 1.1), 5, dt); this.headLook.pitch = damp(this.headLook.pitch, clamp(st.lookPitch ?? 0, -.6, .6), 5, dt);
    const A = st.anim, breathe = Math.sin(t * 1.5) * .012; const hips = V(0, hipR, 0); let hq = Q(), sp = [0, 0, 0], sy = 0, sr = 0; const T: Record<string, THREE.Vector3> = {}, pole: Record<string, THREE.Vector3> = {}, hf: Record<string, THREE.Vector3> = {}, hp: Record<string, THREE.Vector3> = {}, curl: Record<string, number> = { L: .35, R: .35 }; const footQ: Record<string, THREE.Quaternion> = { L: Q(), R: Q() }, F: Record<string, THREE.Vector3> = {};
    const S = { L: 1, R: -1 } as Record<string, number>; const spd = this.walk = damp(this.walk, st.speed, 9, dt); const ankle = r.footL.y; const toeOut = .12;
    const inv = this.root.matrixWorld.clone().invert(); const loc = (o: THREE.Object3D) => o.getWorldPosition(V()).applyMatrix4(inv);
    if (st.bike) { // -------------- riding --------------
      const b = st.bike; b.root.updateMatrixWorld(true); const seat = b.lean.localToWorld(V(...b.rig.seat)).applyMatrix4(inv); const lean = b.leanA; const push = Math.sin(b.crankA); const work = clamp(Math.abs(st.pedal ?? 0) / 6);
      hips.copy(seat).add(V(push * .012 * work, .092 * (this.look.body === 'f2' ? .92 : 1), .015)); if (st.bike.look.kind === 'recumbent') hips.add(V(0, .06, .02)); hq = Q().setFromEuler(new THREE.Euler(.16, 0, lean * .7 + push * .035 * work, 'YXZ')); const f = .14 + work * .07 + ex * .15; sp = [f * .6, f, f]; sr = -lean * .45 - push * .03 * work;
      this.footDown = damp(this.footDown, st.coast === undefined ? 0 : st.coast ? 1 : 0, 8, dt);
      for (const s of ['L', 'R']) { const i = s === 'L' ? 1 : 0; const p = loc(b.pedals[i]); const an = b.crankA + (i ? 0 : Math.PI); F[s] = V(p.x + S[s] * .052, p.y + ankle + .008, p.z - .075); footQ[s] = Q().setFromAxisAngle(V(1, 0, 0), .16 + Math.sin(an) * .2); if (s === 'L' && this.footDown > .01) { const g = V(.34, ankle, seat.z + .28); F.L.lerp(g, this.footDown); footQ.L.slerp(Q(), this.footDown); hips.x += .045 * this.footDown; hips.z += .06 * this.footDown; } pole[s + 'k'] = V(S[s] * .16, .1, 1); }
      for (const s of ['L', 'R']) { const g = loc(s === 'L' ? b.gripL : b.gripR); const fw = V(S[s] * -.25, -.22, .95).normalize(); hf[s] = fw; hp[s] = V(S[s] * -.1, -1, -.2).normalize(); T[s] = g.addScaledVector(fw, -.096).add(V(0, .021, 0)); pole[s] = V(S[s] * .8, -.7, -.35); curl[s] = 1.4; }
      if (st.torch) { T.R = V(-.18, seat.y + .42, seat.z + .52); hf.R = V(0, .25, 1).normalize(); hp.R = V(1, 0, 0); curl.R = 1.2; }
    } else {
      const mv = smooth(.05, .5, spd), run = smooth(2.2, 4, spd); const step = .32 + .20 * clamp(spd / 1.6) + .42 * run; this.phase += dt * (spd > .05 ? Math.max(.9, spd / (step * 2)) * Math.PI * 2 : 0) * (st.fwd !== undefined && st.fwd < -.2 ? -1 : 1); const ph = this.phase;
      const sf = st.fwd ?? 1, ss = st.side ?? 0;
      for (const s of ['L', 'R']) { const q = ph + (s === 'L' ? 0 : Math.PI), c = Math.cos(q), l = Math.max(0, -Math.sin(q)); const lift = l * (.085 + .13 * run) * mv; const z = c * step * .5 * mv * Math.abs(sf); F[s] = V(S[s] * (.095 - .02 * mv) + c * step * .4 * ss * mv, ankle + lift, z + .01); const heel = Math.max(0, c) * -.32 + Math.max(0, -c) * .55 * (l > .0 ? 1 : .6); footQ[s] = Q().setFromEuler(new THREE.Euler(heel * mv, S[s] * toeOut, 0, 'YXZ')); F[s].y += Math.max(0, heel) * .10 * mv; pole[s + 'k'] = V(S[s] * .12, 0, 1); }
      const bob = Math.abs(Math.sin(ph)) * .03 * mv; hips.y += -.022 - .035 * mv - .03 * run + bob - .0; hips.x = Math.sin(ph) * -.02 * mv + Math.sin(t * .45) * .012 * (1 - mv); hq = Q().setFromEuler(new THREE.Euler(.03 + .12 * run, Math.cos(ph) * -.12 * mv, Math.sin(ph) * .035 * mv + Math.sin(t * .45) * .02 * (1 - mv), 'YXZ')); sp = [.02 + .05 * run + ex * .12, .02 + .04 * run + ex * .12, breathe + ex * .08]; sy = Math.cos(ph) * .16 * mv; sr = -Math.sin(t * .45) * .02 * (1 - mv);
      const sw = (s: string) => { const c = Math.cos(ph + (s === 'L' ? Math.PI : 0)) * mv; const ub = r['uarm' + s], ln = r.uarmL.distanceTo(r.farmL) + r.farmL.distanceTo(r.handL); const bend = .05 + .18 * run; T[s] = V(ub.x + S[s] * (.045 + .02 * (1 - mv)), ub.y - ln * (.965 - bend) + Math.abs(c) * .05, ub.z + .03 + c * (.17 + .14 * run) + bend * .55); hf[s] = V(0, -1 + run * .8, .25 + c * .3 + run).normalize(); hp[s] = V(-S[s], 0, -.25).normalize(); pole[s] = V(S[s] * .35, -.1, -1); }; sw('L'); sw('R');
      const ch = r.chest, sh = r.uarmL.y; const g = (s: string, x: number, y: number, z: number, f: [number, number, number], p: [number, number, number], cu = .25) => { T[s] = V(S[s] * x, sh + y, ch.z + z); hf[s] = V(S[s] * f[0], f[1], f[2]).normalize(); hp[s] = V(S[s] * p[0], p[1], p[2]).normalize(); curl[s] = cu; };
      const still = 1 - mv; if (still > .3) switch (A) {
        case 'talk': { const a = Math.sin(t * 2.1), b = Math.sin(t * 1.37 + 1); g('L', .20 + a * .05, -.24 + b * .07, .30, [-.3, .35 + a * .2, 1], [-.6, .7, .1]); if (Math.sin(t * .4) > -.2) g('R', .22 + b * .05, -.26 + a * .06, .28, [-.3, .3 - b * .2, 1], [-.6, .7, .1]); sy = b * .08; break; }
        case 'wave': for (const s of ['L', 'R']) { const w = Math.sin(t * 9 + (s === 'L' ? 0 : 1)); g(s, .30 + w * .10, .48, .08, [w * .45, 1, .1], [0, .1, 1], .1); } hips.y += Math.abs(Math.sin(t * 5)) * .03; break;
        case 'hug': hips.y -= .34; hips.z -= .12; F.L.z += .22; F.R.z -= .24; footQ.R = Q().setFromAxisAngle(V(1, 0, 0), .6); F.R.y += .05; sp = [.3, .25, .2]; g('L', .10, -.30, .52, [-.9, -.2, .8], [-.3, -.4, -1], .5); g('R', .12, -.12, .52, [-.9, .1, .8], [-.3, -.4, -1], .5); break;
        case 'crouch': hips.y -= .42; hips.z -= .16; F.L.z += .2; F.R.z -= .2; footQ.R = Q().setFromAxisAngle(V(1, 0, 0), .75); F.R.y += .07; sp = [.28, .2, .15]; g('L', .16, -.36, .46, [-.2, -.4, 1], [0, -1, 0], .3); g('R', .14, -.42, .50, [-.2, -.5, 1], [0, -1, 0], .3); break;
        case 'brush': { const a = Math.sin(t * 5); sp = [.14, .12, .1]; g('R', .10 + a * .06, -.28, .44, [-.2, -.3, 1], [-.2, -.5, 1], .5); g('L', .24, -.25, .36, [-.2, .1, 1], [-1, 0, .3], .6); break; }
        case 'dance': { const bt = t * 6.6, k = this.look.body.charCodeAt(1) % 3; hips.y += -.055 + Math.abs(Math.sin(bt * .5)) * .055; hips.x += Math.sin(bt * .5) * .05; hq = Q().setFromEuler(new THREE.Euler(.05, Math.sin(bt * .25) * .35, Math.sin(bt * .5) * .08, 'YXZ')); sy = -Math.sin(bt * .25) * .3; sp = [.06, .05 + Math.sin(bt) * .04, .05]; for (const s of ['L', 'R']) { const o = s === 'L' ? 0 : Math.PI; if (k === 0) g(s, .24, .28 + Math.sin(bt * .5 + o) * .12, .22, [.1, 1, .3], [-.3, 0, 1], .4); else if (k === 1) g(s, .26, -.18 + Math.sin(bt * .5 + o) * .1, .32, [-.2, .3, 1], [-1, 0, .2], .8); else g(s, .42, .02 + Math.sin(bt * .5 + o) * .16, .12, [1, .4, .2], [0, -1, 0], .2); } F.L.y += Math.max(0, Math.sin(bt * .5)) * .05; F.R.y += Math.max(0, -Math.sin(bt * .5)) * .05; break; }
        case 'sit': hips.y = .50; hips.z = -.10; F.L.z += .34; F.R.z += .30; F.L.x += .03; F.R.x -= .03; sp = [.05, .06, .03]; g('L', .14, -.42, .30, [-.3, -.4, 1], [0, -1, .1], .3); g('R', .13, -.42, .32, [-.3, -.4, 1], [0, -1, .1], .3); break;
        case 'meditate': hips.y = .13; for (const s of ['L', 'R']) { F[s] = V(S[s] * -.10, .06, .28 + (s === 'L' ? .08 : 0)); footQ[s] = Q().setFromEuler(new THREE.Euler(0, S[s] * -1.2, S[s] * 1.2)); pole[s + 'k'] = V(S[s], .05, .35); g(s, .27, -.42, .26, [.1, -.1, 1], [0, 1, 0], .3); } break;
        case 'sleep': hips.y = .30; hq = Q().setFromEuler(new THREE.Euler(-1.05, 0, 0)); F.L.z += .75; F.R.z += .72; F.L.y = F.R.y = .2; g('L', .1, -.3, .16, [-1, -.2, .2], [0, -.4, -1], .3); g('R', .1, -.28, .18, [-1, -.2, .2], [0, -.4, -1], .3); break;
        case 'hold': g('L', .16, .34, .30, [0, 1, .3], [0, 0, 1], .9); g('R', .16, .38, .30, [0, 1, .3], [0, 0, 1], .9); hq = Q().setFromEuler(new THREE.Euler(.12, 0, 0)); F.R.z -= .25; F.L.z += .15; hips.y -= .05; break;
        case 'shield': g('L', .02, .06, .30, [-1, .2, .1], [0, -.2, -1], .3); sp = [.2, .15, .1]; break;
        case 'present': g('L', .30, -.02 + Math.sin(t * 1.1) * .08, .36, [.2, .5, 1], [-.2, .8, .3]); g('R', .16, -.24, .30, [-.4, .2, 1], [-1, 0, 0], .9); sy = Math.sin(t * .6) * .2; break;
        case 'phone': case 'carry': g('L', .13, -.22, .32, [-.2, .1, 1], [-1, .2, 0], .7); g('R', .13, -.22, .32, [-.2, .1, 1], [-1, .2, 0], .7); break;
      }
      if (ex > .35 && A !== 'hold') { g('L', .06, .10, .28, [-1, .35, 0], [0, -.2, -1], .3); }
      if (st.torch) { g('R', .20, -.10, .42, [-.1, .1, 1], [-1, 0, 0], 1.2); }
      if (st.reach) { const p = st.reach.clone().applyMatrix4(inv); const s = 'R'; const d = p.clone().sub(r.uarmR).normalize(); T[s] = p.addScaledVector(d, -.15); hf[s] = d; hp[s] = V(0, -.6, .8); curl[s] = .3; sp = [.12, .12, .1]; }
    }
    // ---- solve ----
    this.bones.hips.position.copy(hips); this.wp.hips = hips; this.bones.hips.quaternion.copy(hq); this.wq.hips = hq.clone();
    const pq = this.wq; delete this.wq['']; this.setW('spine1', this.E(sp[0], sy * .3, sr * .3, 'hips')); this.setW('spine2', this.E(sp[1], sy * .4, sr * .4, 'spine1')); this.setW('chest', this.E(sp[2] + breathe, sy * .4, sr * .4, 'spine2'));
    const cu = V(0, 0, 1).applyQuaternion(pq.chest); const pitchUp = Math.asin(clamp(-cu.y, -1, 1)), chestYaw = Math.atan2(cu.x, cu.z); const hy = clamp(this.headLook.yaw - chestYaw, -1.2, 1.2), hx = -pitchUp * .85 + this.headLook.pitch + (ex > .3 ? .2 : 0); const nod = st.talk ? Math.sin(t * 5.3) * .035 : 0; this.setW('neck', this.E(hx * .4, hy * .4, 0, 'chest')); this.setW('head', this.E(hx * .6 + nod, hy * .6, (st.talk ? Math.sin(t * 1.9) * .05 : 0) + Math.sin(t * .5) * .02, 'neck')); this.setW('jaw', this.E(st.talk ? .05 + Math.abs(Math.sin(t * 11) * Math.sin(t * 3.1)) * .13 : 0, 0, 0, 'head'));
    for (const s of ['L', 'R']) { this.setW('eye' + s, this.E(Math.sin(t * .7) * .03, clamp(this.headLook.yaw * .15 + (Math.sin(t * .9) > .8 ? .18 : 0), -.35, .35), 0, 'head')); this.setW('lid' + s, this.E(bl * .62 + (ex > .3 ? .28 : .04), 0, 0, 'head')); }
    for (const s of ['L', 'R']) { const raise = clamp((T[s].y - r.uarmL.y) * .7, 0, .5); this.setW('clav' + s, this.E(0, 0, S[s] * raise, 'chest')); const c = this.cur; for (const [a, i] of [['x', 0], ['y', 1], ['z', 2]] as const) { const k = s + a; const v = T[s].getComponent(i); c[k] = c[k] === undefined || dt === 0 ? v : damp(c[k], v, st.bike ? 40 : 13, dt); T[s].setComponent(i, c[k]); } this.ik('uarm' + s, 'farm' + s, 'hand' + s, T[s], pole[s] ?? V(S[s] * .5, -.6, -.6), V(S[s] * .2, 0, -1)); if (hf[s]) this.hand(s, hf[s], hp[s]); else this.setW('hand' + s, this.wq['farm' + s]); this.fingers(s, curl[s]); }
    for (const s of ['L', 'R']) { this.ik('thigh' + s, 'shin' + s, 'foot' + s, F[s], pole[s + 'k'], V(0, 0, 1)); this.setW('foot' + s, footQ[s]); this.setW('toe' + s, footQ[s]); }
  }
}
