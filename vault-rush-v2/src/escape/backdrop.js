// 远景：海面 / 大地平面、天际线（skyline.js）。跟随玩家移动，永远铺到地平线，颜色和雾同出一源。
import * as THREE from 'three';
import { AIR } from '../art/sky.js';
import { airUniforms } from './atmos.js';
import { skyline } from './skyline.js';

const _p = new THREE.Vector3();

/** 海面：长涌浪 + 细碎波纹，掠射角映出地平线的天色，朝太阳方向铺一条碎金光带；远处融进同一种空气 */
function seaMaterial(T, tier) {
  const C = (c) => ({ value: new THREE.Color(c) }), sun = T.wet ? '#8fb0a0' : T.disc[0];
  return new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, away: C(T.fog[0]), deep: { value: new THREE.Color('#0f5f66').lerp(new THREE.Color(T.top), 0.35).multiplyScalar(T.night ? 0.35 : T.wet ? 0.55 : 0.8) }, lite: C(T.mid), low: C(T.bottom), sunC: { value: new THREE.Color(sun).multiplyScalar(T.wet ? 0.25 : T.night ? 0.8 : 2.6) }, sunD: { value: new THREE.Vector3(...T.discDir) }, cam: { value: new THREE.Vector3() }, rain: { value: T.wet ? 1 : 0 }, dens: { value: T.fog[3] }, ...airUniforms() },
    vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position,1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `varying vec3 w; uniform float t, rain, dens; uniform vec3 away, deep, lite, low, sunC, sunD, cam; uniform vec4 uAirSun, uAirLit, uAirLow;${AIR}
      // 几组方向互不平行的正弦波叠加并互相扰动，避免出现网格感
      float n(vec2 p){ p += .7*vec2(sin(p.y*.43+t*.3), cos(p.x*.37-t*.25)); float a = 0.; a += sin(dot(p, vec2(.83,.56))+t*.9); a += .7*sin(dot(p, vec2(-.71,1.23))-t*1.2+a); a += .45*sin(dot(p, vec2(2.1,.93))+t*1.7+a*.8); a += .3*sin(dot(p, vec2(-1.7,2.9))-t*2.1); return a; }
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        vec3 v = normalize(cam - w); float d = length(cam - w), e = .25; vec2 p = w.xz * .32;
        float a = n(p), dx = n(p+vec2(e,0.))-a, dz = n(p+vec2(0.,e))-a; ${tier > 1 ? 'vec2 q = p * 3.7 + 5.; float b = n(q), bx = n(q+vec2(e,0.))-b, bz = n(q+vec2(0.,e))-b; float fine = 1. / (1. + d * .035); dx += bx * .34 * fine; dz += bz * .34 * fine; a += b * .22 * fine;' : ''}
        float amp = .1 / (1. + d * .014); vec3 N = normalize(vec3(-dx*amp*4., 1., -dz*amp*4.));
        float f = pow(1. - max(0., dot(N, v)), 4.); vec3 r = reflect(-v, N), air = airColor(-v, away, uAirSun, uAirLit);
        vec3 sky = mix(mix(low, air, .5), lite, smoothstep(.02, .4, r.y)); // 反射的天
        vec3 c = mix(deep * (.85 + .16 * a), sky, clamp(.06 + f * .94, 0., 1.));
        float rs = max(0., dot(r, sunD)); c += sunC * (pow(rs, 240.) * 2.2 + pow(rs, 28.) * .16) * smoothstep(-.6, 1.4, a);
        c = mix(c, vec3(1.,.97,.9) * (.5 + .5 * lite), smoothstep(1.45, 2.05, a) * .34 * max(0., 1. - d/150.)); // 浪尖白沫
        if (rain > 0.) { vec2 g = w.xz * 1.3, i = floor(g); float k = fract(h2(i) + t * 1.4), o = length(fract(g) - .5); c += vec3(.5,.6,.56) * smoothstep(.07, .0, abs(o - k * .42)) * (1. - k) * max(0., 1. - d / 55.) * .5; }
        float x = d * dens * 1.25; gl_FragColor = vec4(mix(air, c, exp(-x * sqrt(x)) * (1. - smoothstep(uAirLow.w, uAirLit.w + 60., d))), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
export function makeBackdrop(g) {
  const { pal, scene, route } = g, coast = route.key === 'harbor' || route.key === 'canyon', bridge = route.finale === 'bridge';
  const line = skyline(pal.T, route.key, 11 + route.length); scene.add(line);
  const geo = new THREE.PlaneGeometry(1400, 1400, 1, 1).rotateX(-Math.PI / 2);
  const land = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: pal.ground, roughness: 1 })); land.position.y = -9.5; land.renderOrder = 90; scene.add(land); land.visible = !coast; // 天、天际线、大地与海最后画：被挡住的像素不白算
  let sea = null;
  if (coast || bridge) { sea = new THREE.Mesh(geo, seaMaterial(pal.T, g.engine.tier)); sea.position.y = -8.4; sea.renderOrder = 90; scene.add(sea); sea.visible = coast; }
  const lvl = route.key === 'canyon' ? -13 : -7.6;
  return {
    meshes: [line, land],
    update(dt, s) {
      const c = s.camera.position; line.position.set(c.x, 0, c.z); line.material.uniforms.t.value += dt;
      land.position.set(c.x, -8.6, c.z);
      if (!sea) return;
      sea.material.uniforms.t.value += dt; sea.material.uniforms.cam.value.copy(c);
      if (coast) { sea.position.set(c.x, bridgeNear(s) ? damp1(sea.position.y, -8.4, dt) : lvl, c.z); }
      else { const f = s.fin; sea.visible = s.van.s > f.h1 - 420; s.track.pos(f.h1 + 60, 0, -8.35, _p); sea.position.set(_p.x, _p.y, _p.z); land.visible = !sea.visible; }
    },
  };
}
const bridgeNear = (s) => s.fin.h1 && s.van.s > s.fin.h1 - 700;
const damp1 = (a, b, dt) => a + (b - a) * (1 - Math.exp(-0.8 * dt));
