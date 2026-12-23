import * as THREE from 'three';
import { U } from './shared';
export function makeGround() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .97 }); m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uDetail: U.uDetail, uTime: U.uTime, uWind: U.uWind, uGust: U.uGust, uStormHere: U.uStormHere });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray; uniform sampler2DArray uDetail; uniform float uTime, uGust, uStormHere; uniform vec3 uWind; varying vec3 vW; vec3 gN; float gR;
      vec4 T(vec2 p, float l){ return texture(uDetail, vec3(p,l)); }`)
      .replace('#include <color_fragment>', `{ vec2 p = vW.xz; float dist = length(vW-cameraPosition); float nf = 1.-smoothstep(6.,42.,dist);
        float road = (1.-smoothstep(3.6,5.6,abs(p.y + sin(p.x*.05)*.4)))*smoothstep(-16.,-8.,p.x)*(1.-smoothstep(118.,140.,p.x)); float cd = length(p-vec2(-150.,0.)); road = max(road, (1.-smoothstep(3.2,5.4,abs(cd-140.)))*(1.-smoothstep(52.,70.,abs(p.y))));
        mat2 r = mat2(.8,-.6,.6,.8); vec4 a = T(p*.95,7.), b = T(r*p*.31+.37,7.), c = T(p*.031,0.), d = T(r*p*.009,3.), pw = T(p*vec2(.05,.05)+.13, 0.); float powder = smoothstep(.93,1.10,c.r + (d.r-.95)*.35 + road*.10);
        vec2 dir = abs(cd-140.)<6. && p.x>-14. && p.x<2. && abs(p.y)>6. ? vec2(p.y,cd) : p; vec4 sc = T(vec2(dir.x*.012, dir.y*.55), 0.), sc2 = T(vec2(dir.x*.02+.4, dir.y*1.7), 0.); float scuff = road*smoothstep(.93,1.04, sc.r*.55+sc2.r*.5);
        float crack = mix(a.r, b.r, .35); vec3 alb = mix(vec3(.455,.385,.305), vec3(.53,.455,.365), smoothstep(.85,1.1,c.r)); alb *= mix(1., crack*1.02, .85*nf*(1.-powder*.85)*(1.-road*.75)); alb = mix(alb, vec3(.60,.525,.43), powder*.65); alb *= .90+.16*(d.r); alb = mix(alb, alb*vec3(.86,.84,.82), road*.6); alb = mix(alb, vec3(.62,.545,.45), scuff*.55);
        vec2 w = uWind.xz; vec2 q = vec2(dot(p,w), dot(p,vec2(-w.y,w.x))); float snake = T(vec2(q.x*.018-uTime*.16, q.y*.11 + .02*sin(q.x*.3)), 0.).r; alb = mix(alb, vec3(.64,.56,.46), smoothstep(.98,1.08,snake)*clamp(uGust*1.3-.2,0.,.8)); 
        diffuseColor.rgb = alb; vec2 n1 = (a.ba*2.-1.)*(1.-powder*.8)*(1.-road*.8), n2 = r*(b.ba*2.-1.)*(1.-road*.7), n3 = (T(p*1.3,7.).ba*2.-1.)*.35, n4=(sc2.ba*2.-1.)*road; vec2 nn = (n1*.42 + n2*.30 + n3*.6 + n4*.4)*nf + (T(p*.006,0.).ba*2.-1.)*.25; gN = normalize(vec3(nn.x, 1.9, nn.y)); }`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix*vec4(gN,0.)).xyz);');
  };
  const g = new THREE.Mesh(new THREE.CircleGeometry(5200, 96).rotateX(-Math.PI / 2), m); g.receiveShadow = true; g.frustumCulled = false; return g;
}
