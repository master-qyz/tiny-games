// 空气里会动的东西（高画质起）：贴地的雾、风里的落叶与纸片，以及一盏"掠过的灯"——车每经过一盏路灯或隧道灯，车身就被照亮一下。
import * as THREE from 'three';
import { ROAD_VIEW } from '../data/tune/escape.js';
import { AIR } from '../art/sky.js';
import { makeRng } from '../core/util.js';
import { airUniforms } from './atmos.js';

const _p = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
/** 风里飘的东西：[颜色…]，尺寸，数量，亮度 */
const DEBRIS = { suburb: [['#e08a34', '#c4552c', '#9aa648'], 0.17, 46, 1], downtown: [['#f3e4c4', '#e8b060', '#d9c9a4'], 0.16, 40, 1], market: [['#ffb45a', '#ff7a3a', '#ffd98a'], 0.05, 60, 5], highway: [['#fffaf0', '#fff0c8'], 0.07, 70, 1.6], canyon: [['#ffd9a0', '#ffb870', '#f3e4c4'], 0.09, 60, 1.6] };

export class Ambient {
  constructor(g) {
    this.g = g; this.t = 0; const T = g.pal.T, key = g.route.key; this.T = T; this.gap = g.surf.uLamp.value.y; this.lampK = T.night ? 1 : T.wet ? 0.8 : T.time === 'dusk' ? 0.35 : 0;
    this.lamp = new THREE.PointLight(T.wet ? '#ffd9a0' : '#ffc07a', 0, 24, 2); g.scene.add(this.lamp);
    this._mist(T); if (DEBRIS[key]) this._debris(...DEBRIS[key]);
  }
  _mist(T) {
    // 镜头贴近雾片时，一片就能铺满屏幕，但原来的距离衰减已把它压到了透明。
    const cut=this.g.engine.fastPath && this.g.engine.tier===3 ? ROAD_VIEW.haze.toFixed(5) : null;
    const n = (this.n = 22), r = makeRng(9); this.list = Array.from({ length: n }, (_, i) => ({ s: i * 7, x: r.range(-1, 1), w: r.range(12, 24), h: r.range(1.8, 3.6), v: r.range(-0.6, 0.6), ph: r() * 9 }));
    const m = (this.mist = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
      uniforms: { t: { value: 0 }, k: { value: { night: 0.12, rain: 0.13, dawn: 0.09, dusk: 0.07, sunset: 0.06 }[T.time] ?? 0.08 }, away: { value: new THREE.Color(T.fog[0]) }, glow: { value: new THREE.Color(T.night ? '#ff9a50' : T.wet ? '#ffcf90' : '#000000').multiplyScalar(T.night ? 0.16 : 0.1) }, ...airUniforms() },
      vertexShader: 'varying vec2 vU; varying vec3 vD; varying float vS; void main(){ vU = uv; vec4 w = instanceMatrix * vec4(position, 1.); vS = instanceMatrix[3].x * .13 + instanceMatrix[3].z * .17; vD = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec2 vU; varying vec3 vD; varying float vS; uniform float t, k; uniform vec3 away, glow; uniform vec4 uAirSun, uAirLit;${AIR}
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
        void main(){ vec2 q = vU * 2. - 1.; float e = smoothstep(1., .25, abs(q.x)) * smoothstep(0., .3, vU.y) * smoothstep(1., .3, vU.y), d = length(vD);
          float w = e * k * smoothstep(5., 20., d) * smoothstep(130., 60., d);
          ${cut?`if(w<${cut})discard;`:''}
          vec2 p = vec2(vU.x * 5. + vS * 9. + t * .22, vU.y * 1.7 - t * .05); float c = n(p) * .6 + n(p * 2.3) * .4;
          float a = w * smoothstep(.28, .75, c); ${cut?'if(a==0.)discard;':''} gl_FragColor = vec4(airColor(vD / d, away, uAirSun, uAirLit) * 1.06 + glow, a); }`,
    }), n)); m.frustumCulled = false; m.renderOrder = 4; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.name = 'mist'; this.g.scene.add(m);
  }
  /** 全在顶点着色器里算：绕着镜头循环的一团碎片，零 CPU 开销 */
  _debris(cols, size, n, glow) {
    const r = makeRng(21), A = new Float32Array(n * 4), C = new Float32Array(n * 3), c = new THREE.Color(); for (let i = 0; i < n; i++) { A.set([r(), r(), r(), r()], i * 4); c.set(cols[i % cols.length]).multiplyScalar(glow).toArray(C, i * 3); }
    const b = new THREE.PlaneGeometry(1, 0.55, 2, 1), g = new THREE.InstancedBufferGeometry(); g.index = b.index; g.setAttribute('position', b.attributes.position); g.setAttribute('uv', b.attributes.uv); g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(C, 3)); g.instanceCount = n;
    const T = this.T, m = (this.bits = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: false, uniforms: { t: { value: 0 }, y0: { value: 0 }, size: { value: size }, lit: { value: new THREE.Color(T.key[0]).multiplyScalar(T.night ? 1 : 0.9) }, amb: { value: new THREE.Color(T.hemi[0]).multiplyScalar(T.night ? 1 : 0.55) }, k: { value: 1 } },
      vertexShader: `attribute vec4 iA; attribute vec3 iC; varying vec3 vC; varying vec2 vU; uniform float t, y0, size, k; uniform vec3 lit, amb;
        void main(){ vU = uv; vec3 B = vec3(44., 9., 56.), w = iA.xyz * B + vec3(t * (2.2 + iA.w * 1.6) + sin(t * .9 + iA.w * 40.) * 1.2, -t * (.35 + iA.w * .4) + sin(t * 1.7 + iA.x * 30.) * .5, t * 1.1 + cos(t * .7 + iA.y * 20.) * 1.1);
          vec3 o = vec3(cameraPosition.x, y0 + 4.6, cameraPosition.z); w = mod(w - o + B * .5, B) - B * .5 + o; float a = t * (3. + iA.w * 4.) + iA.x * 50., s = sin(a), c = cos(a); vec3 p = position * size; p.z += abs(position.x) * size * .35; p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); float a2 = a * .6; p = vec3(p.x * cos(a2) + p.z * sin(a2), p.y, -p.x * sin(a2) + p.z * cos(a2));
          vec3 e = abs(w - o) / B * 2.; p *= smoothstep(1., .8, max(e.x, max(e.y, e.z))) * smoothstep(1.6, 4., length(w - cameraPosition)) * k; vC = iC * (amb + lit * (.35 + .65 * abs(c))); gl_Position = projectionMatrix * viewMatrix * vec4(w + p, 1.); }`,
      fragmentShader: 'varying vec3 vC; varying vec2 vU; void main(){ vec2 q = vU * 2. - 1.; if (abs(q.y) > 1. - q.x * q.x) discard; gl_FragColor = vec4(vC, 1.); }',
    }))); m.frustumCulled = false; m.name = 'debris'; this.g.scene.add(m);
  }
  /** 降到中低画质时收起（灯留着、强度归零，灯的数量不变） */
  show(on) { this.off = !on; if (!on) { this.mist.visible = false; if (this.bits) this.bits.visible = false; this.lamp.intensity = 0; } }
  update(dt) {
    if (this.off) return;
    const g = this.g, T = g.track, v = g.van, z = g.zoneAt(v.s), L = this.lamp; this.t = (this.t + dt) % 600;
    // 掠过的灯：移到最近的那盏，走到两盏中间时恰好暗下来，换灯看不出跳变
    let s = v.s, x = 0, y = 5, I = 0, gap = 8;
    if (z === 'tunnel') { s = Math.floor(v.s / 8) * 8 + 4; I = 34; y = 5; } else if (z === 'alley') { gap = 13; const k = Math.round((v.s - 7) / 13); s = 7 + k * 13; I = 26 * this.lampK; } else if (z === 'containers') { gap = 20; s = Math.floor(v.s / 20) * 20 + 10; I = 50 * this.lampK; }
    else if (z !== 'sea' || g.route.key === 'canyon') { gap = this.gap; const k = Math.round((v.s + 80) / gap); s = -80 + k * gap; const sd = Math.round(s / gap) & 1 ? 1 : -1; x = sd * (T.half(s) - g.surf.uLamp.value.z - 0.4); y = 5.2; I = 85 * this.lampK; }
    L.intensity = I * (1 - Math.max(0, Math.min(1, (Math.abs(v.s - s) / gap - 0.3) / 0.19))); T.pos(s, x, y, L.position);
    // 贴地雾：循环铺在车前 10~140 米
    const c = g.camera.position, M = this.mist; M.visible = z !== 'tunnel'; M.material.uniforms.t.value = this.t;
    if (M.visible) { const span = this.n * 7; for (let i = 0; i < this.n; i++) { const q = this.list[i]; while (q.s < v.s - 4) q.s += span; while (q.s > v.s + span) q.s -= span; const w = T.half(q.s); T.pos(q.s, q.x * (w + 9) + Math.sin(this.t * 0.3 + q.ph) * 2, q.h * 0.42 - (Math.abs(q.x * (w + 9)) > w + 6 && g.R.edge !== 'street' ? 1.4 : 0), _p); _q.setFromAxisAngle(Y, Math.atan2(c.x - _p.x, c.z - _p.z)); _m.compose(_p, _q, _s.set(q.w, q.h, 1)); _m.toArray(M.instanceMatrix.array, i * 16); } M.instanceMatrix.needsUpdate = true; }
    if (this.bits) { const u = this.bits.material.uniforms; u.t.value = this.t; u.y0.value = T.elev(v.s); this.bits.visible = z !== 'tunnel'; }
  }
}
