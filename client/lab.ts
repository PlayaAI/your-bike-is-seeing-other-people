import * as THREE from 'three';
import '@fontsource/knewave'; import '@fontsource/permanent-marker'; import '@fontsource/atkinson-hyperlegible';
import { Engine } from './render/engine';
import { BikeModel, BarbaraModel } from './render/bike';
import { Human, setModelBase, type Look } from './render/human';
import { World } from './render/camps';
import { RACK } from '../sim/world';
import { makeGround } from './render/ground';
setModelBase('/models/');
const e = new Engine(document.getElementById('c') as HTMLCanvasElement, 'high'); e.resize(1280, 720); e.scene.add(makeGround());
const looks: Look[] = [
 { body: 'f1', skin: '#b98262', hair: '#3a2416', hairStyle: 'curly', tops: ['tank', 'vest'], topCols: ['#d9c7a2', '#8a4b2e'], bottom: 'shorts', bottomCol: '#58614a', boots: '#4a3324', goggles: true, scarf: '#b5533a', extra: ['fannypack'] },
 { body: 'm1', skin: '#d9a689', hair: '#6b4a2e', hairStyle: 'short', beard: true, tops: ['long'], topCols: ['#3f5a66', '#d8c9a6'], topPat: 1, bottom: 'pants', bottomCol: '#6e5c48', boots: '#2e2622', hat: 'wide', hatCol: '#7a5a38' },
 { body: 'm2', skin: '#cf9a7c', hair: '#c9c4bb', hairStyle: 'short', beard: true, tops: ['tee', 'coat'], topCols: ['#e6dfcf', '#6d3f52'], bottom: 'kilt', bottomCol: '#6b3a2c', bottomPat: 2, boots: '#3a2c22', goggles: true, hat: 'topper', hatCol: '#2b2630' },
 { body: 'f2', skin: '#c99878', hair: '#d8d4cc', hairStyle: 'bob', tops: ['long'], topCols: ['#c98a2e', '#e9e0c8'], topPat: 4, bottom: 'skirt', bottomCol: '#5a6f78', boots: '#5a3d2a', scarf: '#e4d8bd' },
 { body: 'm3', skin: '#c08f68', hair: '#17120f', hairStyle: 'hawk', tops: ['tank'], topCols: ['#d8553a'], bottom: 'pants', bottomCol: '#2f3440', boots: '#1f1c1a', extra: ['headphones'] },
 { body: 'f3', skin: '#6b442f', hair: '#1a1210', hairStyle: 'long', tops: ['tee'], topCols: ['#e6b94a', '#fff'], topPat: 3, bottom: 'shorts', bottomCol: '#3c5560', boots: '#6a4a30', hat: 'crown', extra: ['lanyard'] }];
const mel = new BikeModel({ kind: 'melissa', paint: '#ef6a55', trim: '#f0e2c8', seed: 3 }, true), kev = new BikeModel({ kind: 'kevin', paint: '#1f4d3a', trim: '#26382f', seed: 4 }, true); const bar = new BarbaraModel();
const hs = looks.map((l) => new Human(l)); hs.forEach((h, i) => { h.root.position.set(-3 + i * 1.15, 0, -3); e.scene.add(h.root); });
e.scene.add(mel.root, kev.root, bar.root); mel.root.position.set(0, 0, 0); kev.root.position.set(1.7, 0, .3); bar.root.position.set(-2, 0, .3);
let world: World | null = null; void RACK;
(window as any).lab = { e, mel, kev, bar, hs, THREE, async go(o: any) {
  await Promise.all(hs.map((h) => h.promise)); e.tod = o.tod ?? 0; e.focus.set(0, 0, 0); const st = { speed: 0, steer: o.steer ?? 0, lean: 0, parked: !o.ride, lamp: o.lamp ?? 0, ring: 0, mood: 0, pedal: 0, locked: false, covered: !!o.cover };
  if (o.dust !== undefined) for (const b of [mel, kev]) { (b.mask!.image.data as Uint8Array).fill(o.dust * 255); b.mask!.needsUpdate = true; }
  for (let i = 0; i < 40; i++) { mel.update(.05, st, i * .05); kev.update(.05, st, i * .05); bar.update(.05, 1, 1); hs.forEach((h, q) => { if (o.ride && q < 2) { const b = q ? kev : mel; h.root.position.copy(b.root.position); h.root.rotation.copy(b.root.rotation); h.root.updateMatrixWorld(true); h.update(.05, { speed: 0, anim: 'idle', turn: 0, bike: b, pedal: 3, coast: false }); } else { h.root.updateMatrixWorld(true); h.update(.05, { speed: o.walk ?? 0, anim: o.anims?.[q] ?? 'idle', turn: 0 }); } }); }
  e.cam.position.set(...(o.cam as [number, number, number])); e.cam.fov = o.fov ?? 40; e.cam.updateProjectionMatrix(); e.cam.lookAt(...(o.at as [number, number, number])); if (o.world) { if (!world) { await Promise.all(['Knewave', 'Permanent Marker', 'Atkinson Hyperlegible'].map((f) => document.fonts.load('20px "' + f + '"'))); world = new World({ racks: 1 }); e.scene.add(world.root); for (const x of [mel, kev, bar]) x.root.position.x += o.off?.[0] ?? 0; } const out: any[] = []; e.focus.set(...(o.at as [number, number, number])).lerp(e.cam.position, .4); e.update(.016); for (let i = 0; i < 40; i++) { out.length = 0; world.update(.1, i * .1, { night: Math.min(1, Math.max(0, o.night ?? (o.tod > .2 && o.tod < .9 ? 1 : .25))), power: 1, beat: .7, ch: o.ch ?? 1, f: {}, east: o.east ?? 0, curtain: o.curtain ?? 0, storm: 0, lampA: 1, rpm: 1, posts: [0, 0, 0, 0], scraps: [], refs: [[4, -5], [-5, 3.5], [-13, 10], [-20, 9], [-27, 5.5]], barb: { x: 0, z: 0 } }, out); } e.lights(out); } e.update(.016); e.render(); if (o.info) console.log(JSON.stringify(e.r.info.render), JSON.stringify(e.r.info.memory)); } };
(window as any).tris = () => { const r: [string, number, number][] = []; e.scene.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh || !m.geometry) return; const n = (m.geometry.index?.count ?? m.geometry.attributes.position?.count ?? 0) / 3 * ((m as any).count ?? 1); if (n > 20000) r.push([m.name || (m as any).isInstancedMesh ? 'inst' + (m as any).count : m.type, Math.round(n), Math.round(m.geometry.boundingSphere?.radius ?? 0)]); }); return r.sort((a, b) => b[1] - a[1]).slice(0, 40); };
(window as any).ready = true;
