import * as THREE from 'three';
import { U, tileNoise, tileVoronoi, normalFromHeight, mulberry } from './shared';

/** Surface kinds: layers in the detail array. */
export const K = { paint: 0, canvas: 1, wood: 2, rust: 3, rubber: 4, rug: 5, knit: 6, crust: 7 } as const;
export type Kind = keyof typeof K;

export function makeDetail(renderer: THREE.WebGLRenderer) {
  const n = 512, L = 8, data = new Uint8Array(n * n * 4 * L);
  const layer = (k: number, alb: (i: number, x: number, y: number) => number, rough: (i: number, x: number, y: number) => number, h: Float32Array, str: number) => {
    const o = k * n * n * 4;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; data[o + i * 4] = Math.min(255, alb(i, x, y) * 255); data[o + i * 4 + 1] = Math.min(255, rough(i, x, y) * 255); }
    normalFromHeight(h, n, str, (i, nx, ny) => { data[o + i * 4 + 2] = (nx * .5 + .5) * 255; data[o + i * 4 + 3] = (ny * .5 + .5) * 255; });
  };
  const A = tileNoise(n, 4, 6, 1), B = tileNoise(n, 16, 5, 2), C = tileNoise(n, 64, 3, 3), R = mulberry(5);
  // paint: chips, long scratches
  const scr = new Float32Array(n * n);
  for (let s = 0; s < 260; s++) { let x = R() * n, y = R() * n; const a = R() * 6.28, l = 10 + R() * 90, w = R(); for (let i = 0; i < l; i++) { scr[((y | 0) & 511) * n + ((x | 0) & 511)] = w; x += Math.cos(a + i * .004) + 512; y += Math.sin(a + i * .004) + 512; x %= 512; y %= 512; } }
  const chip = new Float32Array(n * n).map((_, i) => B[i] > .665 && A[i] > .47 ? 1 : 0), ph = new Float32Array(n * n).map((_, i) => C[i] * .25 - chip[i] * .8 - scr[i] * .3);
  layer(0, (i) => .86 + A[i] * .22 - scr[i] * .16 - chip[i] * .34, (i) => .42 + A[i] * .3 + scr[i] * .2 + chip[i] * .3, ph, 1.1);
  // canvas: plain weave + soft wrinkles + stains
  const wv = new Float32Array(n * n).map((_, i) => { const x = i % n, y = i / n | 0; const a = Math.sin(x / n * 6.283 * 80), b = Math.sin(y / n * 6.283 * 80); return (Math.max(a * (Math.sin(y / n * 6.283 * 40) > 0 ? 1 : .4), b * (Math.sin(x / n * 6.283 * 40) > 0 ? .4 : 1))) * .14 + A[i] * 5 + C[i] * .2; });
  layer(1, (i) => .72 + A[i] * .4 - (B[i] > .6 ? (B[i] - .6) * .8 : 0) + (C[i] - .5) * .1, () => .5, wv, 1.2);
  // wood
  const G = tileNoise(n, 3, 6, 11, 14, .7), pl = new Float32Array(n * n).map((_, i) => { const x = i % 128; return (x < 3 || x > 125 ? -1.2 : 0) + G[i] * 2.2; });
  layer(2, (i, x) => (.55 + G[i] * .75) * (.86 + .28 * mulberry((x >> 7) + 40)()) * (x % 128 < 3 ? .35 : 1), (i) => .45 + G[i] * .2, pl, 1.4);
  // rust / galvanised
  layer(3, (i) => .55 + A[i] * .7 - (B[i] > .55 ? .22 : 0), (i) => .4 + B[i] * .5, new Float32Array(n * n).map((_, i) => B[i] * 2.5 + C[i]), 1.6);
  // rubber / plastic grain
  layer(4, (i) => .9 + (C[i] - .5) * .2, (i) => .45 + C[i] * .2, C.map((v) => v * .8), 1.2);
  // woven rug: bands and diamonds
  layer(5, (i, x, y) => { const d = (Math.abs((x % 64) - 32) + Math.abs((y % 64) - 32)); return (d < 14 ? 1.0 : d < 24 ? .45 : .75) * (.8 + C[i] * .35) * ((y % 256) < 26 ? .55 : 1); }, () => .55, new Float32Array(n * n).map((_, i) => Math.sin((i % n) * .78) * .5 + C[i]), 1.5);
  // knit
  layer(6, (i) => .8 + (C[i] - .5) * .3, () => .55, new Float32Array(n * n).map((_, i) => { const x = i % n, y = i / n | 0; return Math.abs(Math.sin(x / n * 6.283 * 32 + Math.sin(y / n * 6.283 * 64) * .9)) * 1.6 + C[i] * .5; }), 1.1);
  const V = tileVoronoi(n, 9, 9);
  layer(7, (i) => .84 + A[i] * .25 - (V.edge[i] < .03 ? .22 : 0), () => .55, new Float32Array(n * n).map((_, i) => Math.min(V.edge[i], .12) * 22 + B[i]), 1.5);
  const t = new THREE.DataArrayTexture(data, n, n, L); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true;
  U.uDetail.value = t;
}

export const WIND_GLSL = /* glsl */`
uniform float uTime; uniform vec3 uWind; uniform float uGust;
vec3 windSway(vec3 wp, float k){ // k: how free this bit of cloth is
  float s = uGust; vec2 d = uWind.xz; float ph = dot(wp.xz, d);
  float a = sin(ph*1.7 - uTime*(3.+5.*s)) + .5*sin(ph*4.1 - uTime*(7.+8.*s) + wp.y*2.) + .3*sin(wp.x*7.+wp.z*5.-uTime*13.);
  float push = s*(.55+.45*sin(uTime*1.3+ph*.2));
  return vec3(d.x*push + a*.10*s*d.x, a*.09*(.25+s), d.y*push + a*.10*s*d.y)*k;
}`;

export interface UberOpts { dustMask?: THREE.Texture; dustLevel?: { value: number }; clear?: boolean; skinned?: 'cloth' | 'skin' | 'boots'; dustK?: number; side?: THREE.Side; transparent?: boolean; world?: boolean; emissive?: boolean }

/** One physically based material for nearly everything built in code. Vertex attributes carry colour, roughness/metalness and
 *  surface kind; dust settles on what faces the sky, and on hero bikes it is a real, wipeable layer (dustMask). */
export function uber(o: UberOpts = {}) {
  const m = o.clear ? new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 1, metalness: 1 }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  m.side = o.side ?? THREE.FrontSide; if (o.transparent) m.transparent = true;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: U.uTime, uWind: U.uWind, uGust: U.uGust, uDetail: U.uDetail, uAmbDust: U.uAmbDust });
    if (o.dustMask) { s.uniforms.uMask = { value: o.dustMask }; s.uniforms.uDustLvl = o.dustLevel!; }
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aSurf; varying vec4 vSurf; varying vec3 vOP; varying vec3 vON; varying vec3 vWP2; ${WIND_GLSL}
      ${o.dustMask ? 'attribute vec3 aMask; varying vec3 vMask;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vSurf = aSurf; vOP = position; vON = normal; ${o.dustMask ? 'vMask = aMask;' : ''}
      mat4 iM_ = modelMatrix;
      #ifdef USE_INSTANCING
        iM_ = modelMatrix * instanceMatrix;
      #endif
      vec3 wp0 = (iM_ * vec4(transformed,1.)).xyz;
      if (aSurf.w > 0.) { vec3 sw = windSway(wp0, aSurf.w); transformed += (inverse(mat3(iM_)) * sw); }
      vWP2 = wp0; vON = normalize(mat3(iM_)*normal);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray; uniform sampler2DArray uDetail; uniform float uAmbDust; varying vec4 vSurf; varying vec3 vOP; varying vec3 vON; varying vec3 vWP2;
      ${o.dustMask ? 'uniform sampler2D uMask; uniform float uDustLvl; varying vec3 vMask;' : ''}
      vec4 det; vec3 detN; float dustA;
      vec4 tri(float layer, float sc, vec3 p, vec3 n, out vec3 nn){ vec3 w = pow(abs(n), vec3(4.)); w /= (w.x+w.y+w.z);
        vec4 a = texture(uDetail, vec3(p.zy*sc, layer)), b = texture(uDetail, vec3(p.xz*sc, layer)), c = texture(uDetail, vec3(p.xy*sc, layer));
        vec2 ta = a.ba*2.-1., tb = b.ba*2.-1., tc = c.ba*2.-1.;
        nn = vec3(0., ta.y, ta.x)*w.x + vec3(tb.x, 0., tb.y)*w.y + vec3(tc.x, tc.y, 0.)*w.z; return a*w.x + b*w.y + c*w.z; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float layer = floor(vSurf.z + .5); vec3 gn = normalize(vON);
        float sc = layer < .5 ? 1.6 : layer < 1.5 ? .9 : layer < 2.5 ? .9 : layer < 3.5 ? .7 : layer < 4.5 ? 4. : layer < 5.5 ? .8 : layer < 6.5 ? 3. : 1.;
        det = tri(layer, sc, ${o.world ? 'vWP2' : 'vOP'}, ${o.world ? 'gn' : 'normalize(cross(dFdx(vOP),dFdy(vOP)))'}, detN);
        diffuseColor.rgb *= det.r;
        vec3 q = vWP2; float up = smoothstep(.05,.95,gn.y); vec3 dn; float nz = tri(7., .35, vOP*1.7, vec3(.5,.7,.5), dn).r; float nz2 = texture(uDetail, vec3(vOP.xz*2.3+vOP.y, 0.)).r;
        dustA = uAmbDust*(up*.85 + .28*smoothstep(.9,.0,q.y) + .16) * smoothstep(.55,1.05,nz + uAmbDust*.45);
        ${o.dustMask ? `// hero bikes: a shared, server-owned dust map; seams keep a little powder
          float md = texture(uMask, vMask.xy).r; float seam = smoothstep(.82,.62,nz2)*.25 + (nz-.8)*.5; float fine = det.r*.4+nz2*.3;
          dustA = clamp(smoothstep(.10,.92, md*1.12 + seam*smoothstep(.02,.25,md) - .12*fine), 0., 1.) * (.80+.2*nz) ; dustA = mix(dustA*.94, 1., .0); dustA = max(dustA, uDustLvl*.10*nz);` : ''}
        ${o.dustK !== undefined ? `dustA *= ${o.dustK.toFixed(2)};` : ''}
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.60,.51,.415)*(.82+.25*nz2), dustA*step(vSurf.y, 1.5)); }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(vSurf.x*(det.g*2.), .06, 1.); roughnessFactor = mix(roughnessFactor, .96, dustA);`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = min(vSurf.y,1.)*(1.-dustA);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 wn = detN * ${'(vSurf.z>.5&&vSurf.z<1.5?.9:.75)'} * (1.-.6*dustA); normal = normalize(normal + (viewMatrix*vec4(${o.world ? 'wn' : 'wn'},0.)).xyz); }`);
    if (o.clear) s.fragmentShader = s.fragmentShader.replace('material.clearcoat = saturate( material.clearcoat );', 'material.clearcoat = saturate( material.clearcoat*(1.-dustA)*step(vSurf.z,.5)*step(vSurf.y,.6) );');
    if (o.side === THREE.DoubleSide) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        // sun through cloth
        #if NUM_DIR_LIGHTS > 0
        { float k = step(.5,vSurf.z)*step(vSurf.z,1.5); vec3 L = directionalLights[0].direction; float b = saturate(-dot(normal, L)); reflectedLight.directDiffuse += k*b*directionalLights[0].color*diffuseColor.rgb*.16*(${'getTransShadow()'}); }
        #endif`).replace('void main() {', `float getTransShadow(){
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          return .8;
        #else
          return 1.;
        #endif
        }
        void main() {`);
  };
  if (o.clear) { (m as THREE.MeshPhysicalMaterial).clearcoat = 0.7; (m as THREE.MeshPhysicalMaterial).clearcoatRoughness = 0.18; }
  m.customProgramCacheKey = () => JSON.stringify({ a: !!o.dustMask, b: o.clear, c: o.dustK, d: o.side, e: o.world });
  return m;
}

/** Cloth/boots on skinned people: uv in metres, detail layer chosen per garment. */
export function clothMat(color: THREE.ColorRepresentation, layer: number, o: { rough?: number; metal?: number; pattern?: number; color2?: THREE.ColorRepresentation; dust?: { value: number }; side?: THREE.Side } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? .92, metalness: o.metal ?? 0, vertexColors: true, side: o.side ?? THREE.DoubleSide });
  const c2 = { value: new THREE.Color(o.color2 ?? color) }, dust = o.dust ?? { value: .3 };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uDetail: U.uDetail, uC2: c2, uBodyDust: dust });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vU; varying vec3 vRest; varying vec3 vGN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvU = uv; vRest = position; vGN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray; uniform sampler2DArray uDetail; uniform vec3 uC2; uniform float uBodyDust; varying vec2 vU; varying vec3 vRest; varying vec3 vGN; float cd; vec4 dt;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      dt = texture(uDetail, vec3(vU*${layer === 6 ? '3.' : '3.2'}, ${layer.toFixed(1)})); vec4 big = texture(uDetail, vec3(vU*.9+.3, 7.)); vec4 mot = texture(uDetail, vec3(vU*.5, 0.));
      ${o.pattern === 1 ? 'diffuseColor.rgb = mix(diffuseColor.rgb, uC2*vColor.rgb, step(.5, fract(vRest.y*11.)));' : ''}
      ${o.pattern === 2 ? 'diffuseColor.rgb = mix(diffuseColor.rgb, uC2*vColor.rgb, clamp(step(.62,fract(vRest.y*9.))*.6+step(.62,fract(vRest.x*9.))*.6,0.,1.));' : ''}
      ${o.pattern === 3 ? 'diffuseColor.rgb = mix(diffuseColor.rgb, uC2*vColor.rgb, smoothstep(.44,.56, texture(uDetail, vec3(vRest.xy*1.3,3.)).r-.25));' : ''}
      ${o.pattern === 4 ? '{ vec2 g=fract(vRest.xy*13.+vec2(0.,floor(vRest.x*13.)*.5))-.5; diffuseColor.rgb = mix(diffuseColor.rgb, uC2*vColor.rgb, 1.-smoothstep(.2,.24,length(g))); }' : ''}
      diffuseColor.rgb *= .78+.34*dt.r; cd = uBodyDust*clamp(.25+.6*smoothstep(1.1,.1,vRest.y)+.35*smoothstep(.2,.9,vGN.y),0.,1.)*smoothstep(.45,1.,mot.r+.1*big.r+uBodyDust*.2);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.60,.51,.415), cd);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor*(.7+.6*dt.g), .97, cd);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + vec3((dt.ba*2.-1.)*.55, 0.));');
  };
  m.customProgramCacheKey = () => `cloth${layer}${o.pattern ?? 0}`;
  return m;
}
export function skinMat(tone: THREE.ColorRepresentation, hair: THREE.ColorRepresentation, dust: { value: number }) {
  const m = new THREE.MeshPhysicalMaterial({ color: tone, roughness: .55, vertexColors: true, sheen: .35, sheenRoughness: .5, sheenColor: new THREE.Color(1, .55, .42) });
  const h = { value: new THREE.Color(hair) };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uDetail: U.uDetail, uHair: h, uBodyDust: dust });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vU; varying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvU = uv; vRest = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray; uniform sampler2DArray uDetail; uniform vec3 uHair; uniform float uBodyDust; varying vec2 vU; varying vec3 vRest; vec4 dt;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      dt = texture(uDetail, vec3(vRest.xy*9.+vRest.z*6., 4.)); vec4 mot = texture(uDetail, vec3(vRest.xy*1.5+vRest.z, 0.));
      diffuseColor.rgb *= .93+.14*mot.r; float sc = 1.-vU.y; diffuseColor.rgb = mix(diffuseColor.rgb, uHair*.55, smoothstep(.15,.8,sc));
      float cd = uBodyDust*.55*smoothstep(.55,1.,mot.r); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62,.53,.44), cd);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor*(.75+.5*dt.g)+cd*.4,0.,1.);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + vec3((dt.ba*2.-1.)*.16, 0.));')
      // cheap subsurface: let the terminator glow a little red
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      { float ndl = dot(normal, directionalLights[0].direction); reflectedLight.directDiffuse += directionalLights[0].color*diffuseColor.rgb*vec3(.10,.028,.012)*smoothstep(-.35,.1,ndl)*smoothstep(.5,.0,ndl); }
      #endif`);
  };
  m.customProgramCacheKey = () => 'skin';
  return m;
}
let hairTex: THREE.CanvasTexture | null = null;
export function hairMat(color: THREE.ColorRepresentation) {
  if (!hairTex) { const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d')!; const R = mulberry(3);
    for (let k = 0; k < 4; k++) for (let i = 0; i < 26; i++) { const x = k * 64 + 6 + R() * 52, s = 150 + R() * 105; g.strokeStyle = `rgb(${s},${s},${s})`; g.lineWidth = 1.2 + R() * 2.2; g.beginPath(); g.moveTo(x, 256); g.quadraticCurveTo(x + (R() - .5) * 10, 128, x + (R() - .5) * 16, R() * 60); g.stroke(); }
    hairTex = new THREE.CanvasTexture(c); hairTex.colorSpace = THREE.SRGBColorSpace; hairTex.anisotropy = 4; }
  const m = new THREE.MeshStandardMaterial({ color, map: hairTex, alphaTest: .35, side: THREE.DoubleSide, vertexColors: true, roughness: .55, metalness: 0 }); m.alphaToCoverage = true; return m;
}
export function eyeMat() { return new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .25, clearcoat: 1, clearcoatRoughness: .03 }); }
