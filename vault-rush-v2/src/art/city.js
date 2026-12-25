// 城市与天空：天空穹顶、调色板、路灯、树、广告牌、集装箱、门吊；楼房在 buildings.js。
import * as THREE from 'three';
import { box, cyl, sphere, hexa, quad, tube, cachedGeo, cachedMesh, deform } from './kit.js';
import { texMat, textTex, fitText } from './materials.js';
import { buildingGeo, cityMat, CityKit, VARIANTS } from './buildings.js';
import { makeRng } from '../core/util.js';

const PI = Math.PI, INK = '#2f2430', CREAM = '#f6e6c4', STEEL = '#93a4a9', GOLD = '#ffc23a', RED = '#dd4a2c';

// ---------------------------------------------------------------- 色板
// disc：天上太阳/月亮的位置（总在车头前方）；sun.dir：主光方向（从车尾一侧照来，保证面包车尾部和追兵受光）
const PAL = {
  dusk: { top: '#1f7480', mid: '#e8a07a', bottom: '#ffc48a', cloud: ['#f28a63', '#ffd9a6'], disc: ['#ffedb5', 0.075, [0.34, 0.2, 1]], fog: '#efaa7c', sun: '#ffcf9c', dir: [7, 11, -6], i: 2.1, hs: '#ffdcbc', hg: '#7a5550', hi: 0.95, road: '#62595c', ground: '#8f9058' },
  sunset: { top: '#c43a2c', mid: '#f7853c', bottom: '#ffd27a', cloud: ['#a83a3c', '#ffb35c'], disc: ['#fff0b0', 0.13, [-0.2, 0.17, 1]], fog: '#f8a562', sun: '#ffbe78', dir: [8, 9, -6], i: 2.3, hs: '#ffcfa0', hg: '#7f4840', hi: 0.95, road: '#65525a', ground: '#b5834f' },
  night: { top: '#17224e', mid: '#45316f', bottom: '#b0506e', cloud: ['#2b2a5c', '#7d4478'], disc: ['#fff2d0', 0.055, [-0.42, 0.42, 1]], fog: '#7c4068', sun: '#ffc0a8', dir: [6, 12, -6], i: 1.35, hs: '#d39ab8', hg: '#3f5a62', hi: 1.15, road: '#54476a', ground: '#4a5a58' },
  dawn: { top: '#2f9fac', mid: '#a5d8c4', bottom: '#ffe8b4', cloud: ['#ffffff', '#ffd9a8'], disc: ['#ffffff', 0.06, [0.5, 0.26, 1]], fog: '#f8dcb4', sun: '#fff0cc', dir: [7, 12, -6], i: 2.3, hs: '#fff4dc', hg: '#8a7a60', hi: 0.95, road: '#736d6a', ground: '#93a85f' },
  rain: { top: '#235250', mid: '#5f8f84', bottom: '#a3c2a6', cloud: ['#2f5f5c', '#6f9d90'], disc: ['#e8f4d8', 0, [0.3, 0.3, 1]], fog: '#76a093', sun: '#e4f0dc', dir: [6, 13, -5], i: 1.45, hs: '#c6e2d4', hg: '#4a5f56', hi: 1.1, road: '#46545a', ground: '#54705f' },
};
/** → {sky:{top,mid,bottom}, fog, sun:{color,dir,intensity,disc:[x,y,z]}, hemi:{sky,ground,intensity}, road, ground}，颜色均为 '#rrggbb' */
export function palette(time = 'dusk') {
  const p = PAL[time] || PAL.dusk;
  return { sky: { top: p.top, mid: p.mid, bottom: p.bottom }, fog: p.fog, sun: { color: p.sun, dir: [...p.dir], intensity: p.i, disc: [...p.disc[2]] }, hemi: { sky: p.hs, ground: p.hg, intensity: p.hi }, road: p.road, ground: p.ground };
}

// ---------------------------------------------------------------- 天空
const skyMats = new Map();
function skyMat(time) {
  let m = skyMats.get(time); if (m) return m;
  const p = PAL[time] || PAL.dusk, C = (c) => ({ value: new THREE.Color(c) });
  m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: C(p.top), mid: C(p.mid), bot: C(p.bottom), fogc: C(p.fog), c1: C(p.cloud[0]), c2: C(p.cloud[1]), sunc: C(p.disc[0]), sunr: { value: p.disc[1] }, sund: { value: new THREE.Vector3(...p.disc[2]).normalize() }, night: { value: time === 'night' ? 1 : 0 }, wet: { value: time === 'rain' ? 1 : 0 } },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform vec3 top, mid, bot, fogc, c1, c2, sunc, sund; uniform float sunr, night, wet;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float n(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); vec2 e = vec2(0,1);
        return mix(mix(mix(h3(i), h3(i+e.yxx), f.x), mix(h3(i+e.xyx), h3(i+e.yyx), f.x), f.y), mix(mix(h3(i+e.xxy), h3(i+e.yxy), f.x), mix(h3(i+e.xyy), h3(i+e.yyy), f.x), f.y), f.z); }
      float cl(vec3 p){ return n(p)*.55 + n(p*2.1+7.)*.3 + n(p*4.3+3.)*.15; }
      void main(){
        vec3 v = normalize(d); float y = v.y;
        vec3 c = mix(bot, mid, smoothstep(.02, .24, y)); c = mix(c, top, smoothstep(.17, .62, y));
        float az = atan(v.x, v.z), s = acos(clamp(dot(v, sund), -1., 1.));
        c += sunc * (1. - wet) * (1. - night*.6) * (.34 * exp(-s*3.4) + .3 * exp(-s*11.));
        // 星星
        vec2 g = vec2(az*26., y*34.), gi = floor(g), gf = fract(g) - .5; float r = h(gi);
        c += night * step(.86, r) * smoothstep(.13*r, .02, length(gf + .5*(vec2(h(gi+3.), h(gi+9.))-.5))) * smoothstep(.12, .4, y) * vec3(1.,.9,.75);
        // 太阳：海报式硬边圆盘，下半有横条切口
        if (sunr > 0.) { float e = fwidth(s)*1.2, k = 1. - smoothstep(sunr - e, sunr + e, s); float q = (y - sund.y) / sunr; float cut = step(q, .1) * step(1. - .2 - max(0., -q)*.35, fract(q*4.2)); k *= mix(1., 1. - cut, 1. - night); c = mix(c, sunc * mix(1.35, 1.05, night), k); }
        // 云：两层横向拉伸的色带，边缘硬
        vec2 hz = normalize(v.xz)*2.2; vec3 u = vec3(hz.x, y*13., hz.y); float w = smoothstep(.03, .1, y) * (1. - smoothstep(mix(.34, .8, wet), mix(.6, 1.1, wet), y));
        float a = cl(u + vec3(2., 0., 5.)), b = cl(u*vec3(.8, 1.15, .8) + vec3(9., 4., 3.)), t = mix(.58, .44, wet);
        float ea = fwidth(a)*1.5, eb = fwidth(b)*1.5;
        c = mix(c, mix(c, c2, .75), smoothstep(t, t + eb + .012, b) * w * .75);
        c = mix(c, mix(c, c1, .8), smoothstep(t + .04, t + .04 + ea + .012, a) * w * .8);
        c = mix(fogc, c, smoothstep(-.02, .085, y));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  m.userData.shared = true; skyMats.set(time, m); return m;
}
/** 天空穹顶。每帧 position.copy(camera.position) 跟随相机 */
export function skyDome(time = 'dusk') {
  const m = new THREE.Mesh(cachedGeo('skydome', () => new THREE.SphereGeometry(380, 32, 20)), skyMat(PAL[time] ? time : 'dusk'));
  m.renderOrder = -10; m.frustumCulled = false; m.name = 'sky'; return m;
}

// ---------------------------------------------------------------- 楼房工厂
/** 单栋楼，正面朝 +Z，userData.size={x,y,z}。theme: {key, time} */
export function buildingMesh(seed = 0, theme = {}) { const { geometry, size } = buildingGeo(seed, theme), m = new THREE.Mesh(geometry, cityMat()); m.castShadow = m.receiveShadow = true; m.userData.size = { ...size }; return m; }
/** 供撤离路线用：buildings(n) → [{geometry, material, size}]，可直接 InstancedMesh */
export function makeCity(theme = {}, rng = Math.random) {
  const off = Math.floor((typeof rng === 'function' ? rng() : 0) * 8) || 0, total = VARIANTS[theme.key] || 8;
  return { palette: palette(theme.time), sky: () => skyDome(theme.time), material: cityMat(), variants: total, buildings: (n = total) => Array.from({ length: Math.min(n, total) }, (_, i) => { const b = buildingGeo((i + off) % total, theme); return { geometry: b.geometry, material: cityMat(), size: { ...b.size } }; }) };
}

// ---------------------------------------------------------------- 街道小品
/** 路灯：灯臂伸向 +Z */
export const streetLamp = () => cachedMesh('ct_lamp', (k) => {
  const c = '#2a5552'; k.add(cyl(0.2, 0.16, 0.5, 8, 0.02), c, 'satin', { y: 0.25 }); k.add(cyl(0.085, 0.06, 4.6, 7, 0), c, 'satin', { y: 2.7 }); k.add(tube([[0, 4.9, 0], [0, 5.45, 0.12], [0, 5.62, 0.6], [0, 5.5, 1.15]], 0.05, 7, 5), c, 'satin'); k.add(cyl(0.1, 0.1, 0.12, 7, 0.02), GOLD, 'satin', { y: 4.6 });
  k.add(cyl(0.36, 0.12, 0.24, 10, 0.02), c, 'satin', { y: 5.42, z: 1.2 }); k.add(sphere(0.25, 9, 5), '#ffc878', 'glow', { y: 5.3, z: 1.2, sy: 0.6 });
});
const leaf = (r, d, seed) => { const n = makeRng(seed), a = n.range(0, 9); return deform(new THREE.IcosahedronGeometry(r, d), (v) => { const l = 1 + 0.12 * Math.sin(v.x * 4.1 / r + a) * Math.cos(v.z * 3.7 / r + a * 2) + 0.07 * Math.sin(v.y * 6 / r + a); v.multiplyScalar(l); return v; }); };
const shadeY = (a, b, y0, y1) => { const A = new THREE.Color(a), B = new THREE.Color(b), c = new THREE.Color(); return (x, y) => c.copy(A).lerp(B, Math.min(1, Math.max(0, (y - y0) / (y1 - y0)))); };
/** 树：0 圆冠绿树，1 松树，2 秋叶树；约 4.5m 高 */
export function tree(seed = 0) {
  const i = Math.abs(Math.floor(seed)) % 3;
  return cachedMesh('ct_tree' + i, (k) => {
    if (i === 1) { k.add(cyl(0.2, 0.14, 1.2, 6, 0), '#7a4a34', 'matte', { y: 0.6 }); for (let j = 0; j < 4; j++) { const r = 1.55 - j * 0.33, y = 1.35 + j * 0.92; k.add(cyl(r, 0.08, 1.55, 9, 0), shadeY('#1f5f50', '#4f9a6c', y - 0.7, y + 0.9), 'matte', { y: y + 0.4, ry: j * 0.35, rz: (j & 1 ? 1 : -1) * 0.03 }); } return; }
    const [a, b, tk] = i ? ['#c4502c', '#ffb03c', '#6a4038'] : ['#3f7a48', '#a3c45a', '#80523a']; k.add(cyl(0.22, 0.13, 2.2, 7, 0), tk, 'matte', { y: 1.1 }); k.add(tube([[0, 1.5, 0], [0.5, 2.2, 0.15], [0.75, 2.8, 0.2]], 0.08, 3, 5), tk, 'matte');
    for (const [x, y, z, r, d] of i ? [[0, 3.5, 0, 1.35, 2], [0.85, 2.9, 0.35, 0.85, 1], [-0.75, 2.85, -0.3, 0.9, 1]] : [[0, 3.1, 0, 1.5, 2], [0.9, 2.65, 0.45, 0.95, 1], [-0.95, 2.6, 0.1, 0.95, 1], [0.1, 4.1, -0.25, 0.95, 1]]) k.add(leaf(r, d, i * 7 + r * 10 + x), shadeY(a, b, 1.8, 4.6), 'matte', { x, y, z, sy: 0.9, ao: 0.4 });
  });
}
/** 立柱广告牌：画面朝 +Z，8×3.6m，底边离地 3.6m */
export function billboard(text = '金库快搬') {
  const g = new THREE.Group(); g.add(cachedMesh('ct_bill', (k) => {
    for (const s of [1, -1]) { k.add(cyl(0.2, 0.2, 4.2, 9, 0), '#4a5a5c', 'satin', { x: 2.5 * s, y: 2.1, z: -0.1 }); k.add(box(0.55, 0.4, 0.55, 0.05), '#6a6460', 'matte', { x: 2.5 * s, y: 0.2, z: -0.1 }); } k.add(box(8.4, 4.0, 0.34, 0.06), RED, 'satin', { y: 5.4 }); k.add(box(8.16, 3.76, 0.06, 0), CREAM, 'satin', { y: 5.4, z: 0.16 }); k.add(box(8.6, 0.12, 0.8, 0.02), '#4a5a5c', 'satin', { y: 3.32, z: 0.4 });
    for (const x of [-2.6, 0, 2.6]) { k.add(tube([[x, 7.35, 0], [x, 7.75, 0.35], [x, 7.6, 0.85]], 0.045, 5, 5), '#4a5a5c', 'satin'); k.add(cyl(0.2, 0.09, 0.24, 8, 0), '#4a5a5c', 'satin', { x, y: 7.52, z: 0.9, rx: 0.5 }); k.add(sphere(0.14, 7, 5), '#ffd48a', 'glow', { x, y: 7.42, z: 0.86 }); } for (let i = 0; i < 5; i++) k.add(box(0.12, 3.6, 0.12, 0), '#4a5a5c', 'satin', { x: -3.4 + i * 1.7, y: 5.4, z: -0.22 });
  }));
  const h = [...text].reduce((a, c) => a + c.charCodeAt(0), 0) % 3, q = new THREE.Mesh(cachedGeo('ct_billq', () => quad(7.9, 3.5)), texMat('bb|' + text, () => textTex(768, 340, (c, w, H) => {
    const [bg, ray, ink, acc] = [['#ffc23d', '#ffd36b', '#c8321a', '#1f7a74'], ['#1f7a74', '#2b8a83', '#fff0cc', '#ffc23d'], ['#dd4a2c', '#e85f3c', '#fff0cc', '#ffc23d']][h];
    c.fillStyle = bg; c.fillRect(0, 0, w, H); c.fillStyle = ray; for (let i = 0; i < 12; i++) { c.beginPath(); c.moveTo(w * 0.86, H * 0.62); c.arc(w * 0.86, H * 0.62, w * 1.2, (i * PI) / 6, (i * PI) / 6 + PI / 12); c.fill(); }
    // 右侧小插画：金条堆与钞票捆
    c.save(); c.translate(w * 0.86, H * 0.66); c.fillStyle = '#7fcf86'; c.strokeStyle = '#2b5a3a'; c.lineWidth = 5; for (let i = 0; i < 3; i++) { c.beginPath(); c.roundRect(-70, 34 - i * 30, 140, 26, 5); c.fill(); c.stroke(); c.fillStyle = '#fff0cc'; c.fillRect(-16, 37 - i * 30, 32, 20); c.fillStyle = '#7fcf86'; } c.fillStyle = '#ffd34a'; c.strokeStyle = '#8a4a14'; for (const x of [-34, 34, 0]) { const y = x ? -52 : -86; c.beginPath(); c.moveTo(x - 34, y + 26); c.lineTo(x - 23, y); c.lineTo(x + 23, y); c.lineTo(x + 34, y + 26); c.closePath(); c.fill(); c.stroke(); } c.restore();
    c.fillStyle = acc; c.fillRect(0, H - 34, w, 34); fitText(c, text, w * 0.375 + 5, H * 0.46 + 6, w * 0.68, 150, { color: 'rgba(42,29,26,.35)', spacing: 2 }); fitText(c, text, w * 0.375, H * 0.46, w * 0.68, 150, { color: ink, stroke: ink, sw: 4, spacing: 2 });
  }), { emissive: 0.32 })); q.position.set(0, 5.4, 0.195); g.add(q); return g;
}
const CONT = [['#c9472f', '#a8351f'], ['#2a7f7a', '#1f6460'], ['#e3a03a', '#bf7f22'], ['#5a7f94', '#456678']];
/** 瓦楞条：只留朝外的三面，贴墙面和上下端面看不见 */
const rib = (c) => { const g = hexa(c, 0), I = [...g.index.array]; g.setIndex([...I.slice(0, 12), ...I.slice(24, 30)]); return g; };
/** 集装箱：宽 2.44（X）、高 2.6、长 6.06（Z），箱门在 +Z */
export function container(seed = 0) {
  const i = Math.abs(Math.floor(seed)) % 4, [c, d] = CONT[i];
  const g = cachedGeo('ct_cont' + i, () => {
    const k = new CityKit({ ao: 0.2 }), n = 11, L = 5.86, e = L / n; k.add(box(2.36, 2.44, 5.98, 0), d, 'satin', { y: 1.3 });
    for (const s of [1, -1]) { // 瓦楞侧壁
      for (let j = 0; j < n; j++) { const z = -L / 2 + e * (j + 0.5); k.add(rib([[-e * 0.34, -1.12, 0], [e * 0.34, -1.12, 0], [-e * 0.34, 1.12, 0], [e * 0.34, 1.12, 0], [-e * 0.2, -1.12, 0.05], [e * 0.2, -1.12, 0.05], [-e * 0.2, 1.12, 0.05], [e * 0.2, 1.12, 0.05]]), c, 'satin', { x: s * 1.17, y: 1.3, z, ry: (s * PI) / 2 }); }
      k.add(box(0.12, 0.16, 6.06, 0), d, 'satin', { x: s * 1.17, y: 0.1 }); k.add(box(0.12, 0.14, 6.06, 0), d, 'satin', { x: s * 1.17, y: 2.52 }); for (const z of [1, -1]) k.add(box(0.14, 2.58, 0.14, 0), d, 'satin', { x: s * 1.16, y: 1.3, z: z * 2.97 });
      k.hsign(i & 1 ? 13 : 12, 3, 'satin', { x: s * 1.235, y: 1.55, ry: (s * PI) / 2 }); for (let j = 0; j < 2; j++) k.add(box(0.05, 2.3, 0.05, 0), STEEL, 'satin', { x: s * (0.28 + j * 0.42), y: 1.3, z: 3.04, ao: 0 }); k.add(quad(1.08, 2.28), c, 'satin', { x: s * 0.565, y: 1.3, z: 3.0 });
    }
    k.add(box(2.3, 0.05, 5.9, 0), c, 'satin', { y: 2.56 }); return k.geometry();
  });
  const m = new THREE.Mesh(g, cityMat()); m.castShadow = m.receiveShadow = true; return m;
}
/** 港口门吊：约 27m 高，吊臂沿 ±Z 伸出 */
export const crane = () => cachedMesh('ct_crane', (k) => {
  const Y = '#f0a52c', D = '#c97f1c';
  const seg = (a, b, w, c = Y) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), l = A.distanceTo(B), m = new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()), new THREE.Vector3(1, 1, 1)); k.at(m, () => k.add(box(w, l, w, 0), c, 'satin')); };
  for (const x of [1, -1]) { for (const z of [1, -1]) { seg([x * 3.4, 0.7, z * 2.8], [x * 2.8, 17, z * 2.3], 0.6); k.add(box(0.9, 0.8, 1.8, 0.06), INK, 'satin', { x: x * 3.4, y: 0.4, z: z * 2.8 }); } seg([x * 3.25, 5, -2.7], [x * 3.25, 5, 2.7], 0.4); seg([x * 3.2, 5, -2.7], [x * 2.9, 16.5, 2.4], 0.26, D); seg([x * 1.1, 17.6, -14], [x * 1.1, 17.6, 17], 0.45); seg([x * 1.1, 19.4, -14], [x * 1.1, 19.4, 17], 0.24, D); for (let j = 0; j < 9; j++) seg([x * 1.1, 17.6, -13 + j * 3.4], [x * 1.1, 19.4, -11.3 + j * 3.4], 0.16, D); seg([x * 1.8, 17, -1.5], [x * 0.4, 26, -0.6], 0.42); }
  for (const z of [1, -1]) seg([-3, 16.4, z * 2.35], [3, 16.4, z * 2.35], 0.55); for (const z of [-13, -5, 5, 16]) seg([-1.1, 17.6, z], [1.1, 17.6, z], 0.3, D); seg([0, 26, -0.6], [0, 19.4, 15.5], 0.13, INK); seg([0, 26, -0.6], [0, 19.4, -12.5], 0.13, INK);
  k.add(box(2.6, 2.2, 3.4, 0.08), RED, 'satin', { y: 20.6, z: -10 }); k.add(box(1.5, 1.6, 1.8, 0.06), CREAM, 'satin', { x: 2.2, y: 16.3, z: 5 }); k.add(quad(1.3, 0.9), '#ffd48a', 'warm', { x: 2.2, y: 16.4, z: 5.92 }); k.add(box(2.4, 0.4, 2.4, 0.04), INK, 'satin', { y: 17.2, z: 11 }); for (const x of [0.8, -0.8]) seg([x, 17, 11], [x, 10.6, 11], 0.08, INK); k.add(box(2.4, 0.3, 5.6, 0.04), RED, 'satin', { y: 10.4, z: 11 });
  k.add(sphere(0.28, 7, 5), '#ff1c06', [0.6, 0, 0.55], { y: 26.2, z: -0.6 }); k.add(sphere(0.22, 7, 5), '#ff1c06', [0.6, 0, 0.55], { y: 19.8, z: 17 });
});
