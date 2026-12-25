// 远景：海面 / 大地平面、远处城市剪影。跟随玩家移动，永远铺到地平线。
import * as THREE from 'three';
import { makeRng } from '../core/util.js';

const _p = new THREE.Vector3();

/** 海面：两层滚动波纹 + 朝太阳方向的碎金反光，自带雾 */
function seaMaterial(pal) {
  const sun = new THREE.Vector3(...pal.sun.dir).normalize();
  return new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, fog: { value: new THREE.Color(pal.fog) }, deep: { value: new THREE.Color('#1c6a6c').lerp(new THREE.Color(pal.sky.top), 0.35).multiplyScalar(0.8) }, lite: { value: new THREE.Color(pal.sky.bottom) }, sunC: { value: new THREE.Color(pal.sun.color) }, sunD: { value: sun }, cam: { value: new THREE.Vector3() }, near: { value: 70 }, far: { value: 330 } },
    vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position,1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `varying vec3 w; uniform float t, near, far; uniform vec3 fog, deep, lite, sunC, sunD, cam;
      // 几组方向互不平行的正弦波叠加并互相扰动，避免出现网格感
      float n(vec2 p){ p += .7*vec2(sin(p.y*.43+t*.3), cos(p.x*.37-t*.25)); float a = 0.; a += sin(dot(p, vec2(.83,.56))+t*.9); a += .7*sin(dot(p, vec2(-.71,1.23))-t*1.2+a); a += .45*sin(dot(p, vec2(2.1,.93))+t*1.7+a*.8); a += .3*sin(dot(p, vec2(-1.7,2.9))-t*2.1); return a; }
      void main(){
        vec3 v = normalize(cam - w); float d = length(cam - w);
        float e = .25; vec2 p = w.xz * .32;
        float a = n(p), dx = n(p+vec2(e,0.))-a, dz = n(p+vec2(0.,e))-a;
        float amp = .1 / (1. + d * .02);
        vec3 N = normalize(vec3(-dx*amp*4., 1., -dz*amp*4.));
        float f = pow(1. - max(0., dot(N, v)), 3.);
        vec3 c = mix(deep*(.9+.12*a), lite, clamp(f*.5 + .03, 0., .62));
        float s = pow(max(0., dot(reflect(-v, N), sunD)), 90.);
        c += sunC * s * 1.5; c = mix(c, vec3(1.,.97,.9), smoothstep(1.35, 1.9, a) * .4 * max(0., 1. - d/160.));
        gl_FragColor = vec4(mix(c, fog, smoothstep(near, far, d)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
/** 远处天际线剪影环：一圈雾色渐深的方块楼 / 山 */
function skyline(pal, key, seed) {
  const rng = makeRng(seed), P = [], C = [], I = [], hill = key === 'canyon' || key === 'highway';
  const fog = new THREE.Color(pal.fog), dark = new THREE.Color(pal.sky.top), c = new THREE.Color();
  for (const [R, k, hs] of [[300, 0.16, 1], [270, 0.3, 0.62]]) {
    c.copy(fog).lerp(dark, k);
    let a = 0;
    while (a < 6.283) {
      const w = hill ? rng.range(0.12, 0.3) : rng.range(0.03, 0.085), h = (hill ? rng.range(12, 40) : rng.pick([14, 20, 26, 38, 52, 64]) * rng.range(0.8, 1.15)) * hs * (key === 'suburb' ? 0.55 : 1);
      const b = P.length / 3, q = (an, y) => { P.push(Math.sin(an) * R, y, Math.cos(an) * R); C.push(c.r, c.g, c.b); };
      if (hill) { const n = 5; for (let i = 0; i <= n; i++) { const t = i / n; q(a + (t - 0.15) * w * 1.3, -30); q(a + (t - 0.15) * w * 1.3, Math.sin(t * Math.PI) * h); } for (let i = 0; i < n; i++) I.push(b + i * 2, b + i * 2 + 1, b + i * 2 + 2, b + i * 2 + 2, b + i * 2 + 1, b + i * 2 + 3); }
      else { q(a, -30); q(a, h); q(a + w, -30); q(a + w, h); I.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }
      a += w * (hill ? 0.8 : rng.range(0.9, 1.5));
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, depthWrite: false }));
  m.frustumCulled = false; m.renderOrder = -9;
  return m;
}
export function makeBackdrop(g) {
  const { pal, scene, route } = g, coast = route.key === 'harbor' || route.key === 'canyon', bridge = route.finale === 'bridge';
  const line = skyline(pal, route.key, 11 + route.length); scene.add(line);
  const geo = new THREE.PlaneGeometry(1400, 1400, 1, 1).rotateX(-Math.PI / 2);
  const land = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: pal.ground, roughness: 1 })); land.position.y = -9.5; scene.add(land); land.visible = !coast;
  let sea = null;
  if (coast || bridge) { sea = new THREE.Mesh(geo, seaMaterial(pal)); sea.position.y = -8.4; scene.add(sea); sea.visible = coast; }
  const lvl = route.key === 'canyon' ? -13 : -7.6;
  return {
    meshes: [line, land],
    update(dt, s) {
      const c = s.camera.position; line.position.set(c.x, 0, c.z);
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
