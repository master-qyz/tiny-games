import { CROSS, PARCEL } from '../data/tune.js';
import { PACE } from '../data/tune/quality.js';
import { fxRand } from '../core/util.js';
// 撤离场景的画面特效：粒子封装、速度线、雨、轮胎印、车底接触阴影、过往车辆的灯、事件光
import * as THREE from 'three';
import { Particles, Sprites, SP } from '../art/fx.js';
import { clamp, damp } from '../core/util.js';
import { Pool } from './pool.js';
import { lightPool } from './setpieces.js';

const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _m = new THREE.Matrix4();
const NONE = { meshes: [], begin() {}, end() {}, push() {} }; // 警灯的光晕与地面扫光由警车模型自己画
/** 各车型灯的位置 [前灯 x, y, 尾灯 x, y] */
const LAMP = { fire: [.84,1,.95,.93], icecream: [.7,1,.74,.74], sedan: [0.64, 0.62, 0.71, 0.69], taxi: [0.65, 0.62, 0.72, 0.69], pickup: [0.67, 0.77, 0.74, 0.82], bus: [0.84, 0.96, 0.94, 0.94], van: [0.7, 0.84, 0.77, 0.94] };
const NIGHT = { night: 1, rain: 0.85, dusk: 0.5, sunset: 0.25, dawn: 0.12 };
const HEAD = new THREE.Color('#ffe2a8'), TAIL = new THREE.Color('#ff2410'), FIRE = new THREE.Color('#ff8a30'), RED = new THREE.Color('#ff5a40'), BLUE = new THREE.Color('#5c86ff');

export class Effects {
  constructor(g) {
    this.g = g;
    const tier = g.engine.tier ?? (g.engine.quality === 'low' ? 0 : 2), low = tier < 1;
    this.track = g.track; this.tier = tier; this.t = 0;
    this.parts = new Particles(low ? 260 : 520); this.parts.eye = g.camera.position;
    g.scene.add(this.parts.object);
    this._opt = { vel: [0, 0, 0] };
    this._streaks(g, tier); this._rain(g, tier); this._skids(g);
    // 车底接触阴影：中间实、四轮处最黑、边缘虚，跟着路面坡度俯仰
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, opacity: low ? 0.72 : 0.62, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    this.blobs = new Pool(g.scene, sh, 48, { cast: false, receive: false });
    this.red = this.blue = NONE;
    this.warm = new Pool(g.scene, lightPool('#ffcf8a', 1, 0.3), 30, { cast: false, receive: false });
    // 过往车辆的灯晕 + 雨点溅起的水圈，一次绘制
    this.lamps = new Sprites(low ? 90 : 220); this.lamps.mesh.renderOrder = 8; g.scene.add(this.lamps.mesh);
    const u = g.scene.userData; u.blobs = true; this.night0 = u.night = NIGHT[g.route.time] ?? 0.3;
    // 高画质留一盏机动的点光：平时替最近那辆警车打红蓝光，爆炸时借去照亮四周。数量始终不变，不触发重编译
    if (tier > 1) { this.lamp = new THREE.PointLight('#ff2a12', 0, 26, 1.8); this.lamp.position.set(0, -50, 0); g.scene.add(this.lamp); }
    this.boom = { t: 9, k: 0, x: 0, y: 0, z: 0 }; this.vel = new THREE.Vector3(); this.cam0 = new THREE.Vector3(1e9, 0, 0);
  }
  beginFrame() { this.blobs.begin(); this.warm.begin(); }
  endFrame() { this.blobs.end(); this.warm.end(); }
  blob(s, x, y, yaw, w, l) {
    const k = clamp(1 - y * 0.12, 0.3, 1), o = this.track.at(s);
    this.track.matrix(_m, s, x, 0.035 + (this.g.groundExtra?.(s, x) || 0), yaw, Math.atan(o.slope) * Math.cos(yaw), 0, w * 1.42 * k, 1, l * 1.17 * k); this.blobs.push(_m);
  }
  glow(which, s, x, size, yaw = 0, stretch = 1) { if (which !== 'warm') return; this.track.matrix(_m, s, x, 0.05, yaw, Math.atan(this.track.at(s).slope) * Math.cos(yaw), 0, size, 1, size * stretch); this.warm.push(_m); }

  /** 在逻辑坐标处喷粒子；drag 为随车速度比例（1 = 与面包车同速） */
  emit(kind, s, x, y, n, { drag = 0.5, side = 0, up, ...o } = {}) {
    const T = this.track, V0 = this.g.van, v = V0?.v || 0, dx = x - (V0?.x ?? x);
    if (!side && (kind === 'spark' || kind === 'glass') && s > V0?.s - 0.5 && s < V0.s + 2.5 && Math.abs(dx) > 0.9 && Math.abs(dx) < 1.4) { side = Math.sign(dx) * 5; x += Math.sign(dx) * 0.3; up = (up ?? 3) + 1.5; } // 车侧挨撞：碎屑往外崩，别全让敞开的尾门挡住
    T.pos(s, x, y, _p);
    const h = T.o.h, f = v * drag, V = this._opt.vel;
    V[0] = Math.sin(h) * f - Math.cos(h) * side; V[1] = o.vy || 0; V[2] = Math.cos(h) * f + Math.sin(h) * side;
    if (kind === 'glass' && (o.color === '#cfeeea' || o.color === '#dff3ec')) { kind = 'water'; n = Math.min(60, n * 2); } // 消防栓、落水：真的水花
    if (kind === 'fire' && n === 10 && drag === 0.75) { o.size *= 0.5; o.life = 0.32; o.alpha = 0.8; } // 氮气点火：短促一喷，不让火团糊住车尾
    this.parts.emit(kind, _p, n, { floor: T.o.y + 0.02, up, ...o, vel: V });
    if (kind === 'fire' && n >= 12 && (o.size || 0) >= 0.75) this._boom(s, x, y, o.size);
  }
  /** 爆炸的余波：全屏一闪、贴地尘环、机动点光 */
  _boom(s, x, y, k) {
    const b = this.boom, T = this.track; T.pos(s, x, y + 1.6, _p); b.x = _p.x; b.y = _p.y; b.z = _p.z; b.t = 0; b.k = k;
    const near = clamp(1 - Math.abs(s - (this.g.van?.s ?? s)) / 60, 0, 1); if (near > 0) { this.g.engine.pulse?.('flash', 0.3 * near * Math.min(1.2, k)); this.g.engine.pulse?.('chroma', 0.16 * near); }
    this.emit('dust', s, x, 0.25, 12, { drag: 0.35, speed: 11 * k, up: 0.6, size: 0.7 * k, life: 0.7 }); this.emit('spark', s, x, 0.8, 12, { drag: 0.45, speed: 12 * k, up: 8 });
  }

  // ---------- 速度线：镜头四周的渐隐光丝，位置全在着色器里算 ----------
  _streaks(g, tier) {
    const n = tier < 1 ? 46 : 84, geo = ribbons(n, 4, (i, a) => { a[0] = fxRand() * 6.2832; a[1] = 2.6 + fxRand() * 6.6; a[2] = fxRand(); a[3] = fxRand(); }); // 粒子
    const m = (this.streak = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uZ: { value: 0 }, uK: { value: 0 }, uB: { value: 0 } },
      vertexShader: `attribute vec4 iA; uniform float uZ, uK; varying vec2 q; varying float vA; void main(){ q = position.xy; float z = mod(iA.z * 62. + uZ * (1.2 + iA.w * .7), 62.) - 66., len = 1.6 + uK * 9. * (.5 + iA.w); vec3 c = vec3(cos(iA.x) * iA.y, sin(iA.x) * iA.y * .8 + .6, z + (q.y - .5) * len); vec4 a = modelViewMatrix * vec4(c, 1.); vec2 r = normalize(c.xy - vec2(0., .3)); a.xy += vec2(-r.y, r.x) * q.x * (.012 + .0011 * -a.z); vA = smoothstep(-66., -44., z) * smoothstep(-3., -9., z) * (.35 + .65 * iA.w); gl_Position = projectionMatrix * a; }`,
      fragmentShader: `uniform float uK, uB; varying vec2 q; varying float vA; void main(){ float x = 1. - q.x * q.x, a = x * x * q.y * q.y * smoothstep(1., .9, q.y) * vA * uK; gl_FragColor = vec4(mix(vec3(1., .9, .72), vec3(.55, .95, 1.15), uB) * a * .85, 1.); }`,
    }))); m.frustumCulled = false; m.renderOrder = 12; m.visible = false; g.camera.add(m); this.speedK = 0; this.boostK = 0;
  }
  // ---------- 雨：以镜头为中心、在世界空间里循环的雨幕，雨丝沿"相对镜头的速度"拉长 ----------
  _rain(g, tier) {
    if (g.route.time !== 'rain') return;
    const n = [240, 420, 760, 1000][tier] || 420, geo = ribbons(n, 4, (i, a) => { a[0] = fxRand(); a[1] = fxRand(); a[2] = fxRand(); a[3] = fxRand(); }); // 粒子
    const m = (this.rain = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uT: { value: 0 }, uV: { value: new THREE.Vector3(0, -19, 0) }, uVan: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(0, 0, 1) }, uIn: { value: new THREE.Vector4(0, 0, 1, 1e9) } }, // uIn：门的朝向和位置，门里头不下雨
      vertexShader: `attribute vec4 iA; uniform vec4 uIn; uniform float uT; uniform vec3 uV, uVan, uDir; varying vec2 q; varying float vA, vL;
        void main(){ q = position.xy; vec3 B = vec3(38., 17., 38.), c = mod(iA.xyz * B + vec3(uT * 1.6, -uT * (17. + iA.w * 6.), 0.) - cameraPosition, B) - B * .5; c.y += 2.; vec3 w = cameraPosition + c, r = uV * .026;
          vec4 a = viewMatrix * vec4(w, 1.), b = viewMatrix * vec4(w - r, 1.); float near = smoothstep(1.2, 3.2, -a.z); vec4 v = mix(a, b, q.y); vec2 d = b.xy / max(.1, -b.z) - a.xy / max(.1, -a.z); d = length(d) > 1e-5 ? normalize(d) : vec2(0., 1.); float px = -v.z * .0013; v.xy += vec2(-d.y, d.x) * q.x * max(.0065, px);
          vA = near * min(1., .0065 / px + .3) * smoothstep(20., 12., length(c)); vec3 f = w - uVan; float ds = max(0., dot(f, uDir)), dx = length(f - uDir * ds); vL = smoothstep(1., 5., ds) * exp(-ds * .07) * exp(-dx * dx / (1.5 + ds * .7)); gl_Position = a.z > -.6 || dot(w, uIn.xyz) > uIn.w ? vec4(2., 2., 2., 1.) : projectionMatrix * v; }`,
      fragmentShader: `varying vec2 q; varying float vA, vL; void main(){ float a = (1. - q.x * q.x) * smoothstep(0., .25, q.y) * smoothstep(1., .5, q.y) * vA; gl_FragColor = vec4((vec3(.5, .64, .62) + vec3(2.2, 1.75, 1.1) * vL) * a * .72, a * .2); }`,
    }))); m.frustumCulled = false; m.renderOrder = 7; g.scene.add(m);
    this.drops = Array.from({ length: tier < 1 ? 0 : tier < 2 ? 26 : 54 }, () => ({ s: -1e4, x: 0, t: fxRand() * 0.34, r: 0.1 + fxRand() * 0.14 })); // 粒子
  }
  _air(dt) {
    const g = this.g, van = g.van, v = van.v, k = clamp((v / van.top0 - 0.86) * 1.5, 0, 0.55) + (van.boosting ? 0.5 : 0), m = this.streak, u = m.material.uniforms;
    this.speedK = damp(this.speedK, k, 7, dt); this.boostK = damp(this.boostK, van.boosting ? 1 : 0, 8, dt); if ((m.visible = this.speedK > 0.03)) { u.uZ.value += v * dt; u.uK.value = this.speedK; u.uB.value = this.boostK; }
    // 镜头速度（雨丝方向用），突变时当作切镜头忽略
    const cam = g.camera.getWorldPosition(_p); _q.subVectors(cam, this.cam0).divideScalar(Math.max(dt, 1e-3)); this.cam0.copy(cam); if (_q.lengthSq() < 8000) this.vel.lerp(_q, 1 - Math.exp(-9 * dt));
    if (!this.rain) return; this.rain.visible = !g.inTunnel; if (g.inTunnel) return; const r = this.rain.material.uniforms, o = this.track.at(van.s); r.uT.value = this.t; r.uV.value.set(1.6 - this.vel.x, -19 - this.vel.y, -this.vel.z); r.uDir.value.set(Math.sin(o.h), 0, Math.cos(o.h)); this.track.pos(van.s + 2, van.x, 0.8 + van.h, r.uVan.value);
    const door = g.fin?.roof ?? 1e9; if (door < 1e8 && !this.indoor) { this.indoor = true; const p = this.track.pos(door, 0, 0, _p), h = this.track.at(door).h; r.uIn.value.set(Math.sin(h), 0, Math.cos(h), p.x * Math.sin(h) + p.z * Math.cos(h)); } // 车库里没有雨
    for (const d of this.drops) { d.t += dt; if (d.t > 0.34) { d.t -= 0.34; if (d.t > 0.34) d.t = 0; d.s = Math.min(van.s + v * 0.2 + 1 + fxRand() ** 1.5 * 34, door - fxRand() * 20); const w = this.track.half(d.s); d.x = (fxRand() * 2 - 1) * w; if(g.ways?.has(d.s)) d.x=g.ways.clip(d.s,d.x,0); } this.track.pos(d.s, d.x, 0.04, _p); const u0 = d.t / 0.34; this.lamps.push(SP.ring, _p.x, _p.y, _p.z, d.r * (0.5 + u0), 0.95, 1.1, 1.05, 0.75, u0, 0); } // 粒子
  }

  // ---------- 过往车辆的灯晕 ----------
  _lamps(night) {
    const g = this.g, L = this.lamps, T = this.track, cam = g.camera.getWorldPosition(_q), list = g.traffic?.list; if (!list) return; const day = 0.22 + 0.78 * night, lo = this.tier < 1; if (lo && night < 0.4) return;
    // 磁铁扯掉车件和吸到车尾时的闪光，搭警灯的顺风车。
    const a = g.api?.parcel, v = g.van;
    if(a?.magnet) for(let i=0;i<a.pieces;i++) {
      const q = a.metal[i], u = 1-(g.t-q.flash)/PARCEL.magnet.glint; if(u<=0) continue;
      if(q.stuck) T.pos(v.s-v.hl,v.x,v.h+1.2,_p); else T.pos(q.s,q.x,.55,_p);
      L.push(SP.glow,_p.x,_p.y,_p.z,2*u,4,2.7,.65,u,0,0);
    }
    for (const c of list) {
      if(c.gone || c.t.dark) continue; const P = LAMP[c.t.kind] || LAMP.sedan, o = T.at(c.s), a = o.h - c.yaw, fx = Math.sin(a), fz = Math.cos(a), x = o.x - Math.cos(o.h) * c.x, z = o.z + Math.sin(o.h) * c.x, dx = cam.x - x, dz = cam.z - z, D = Math.hypot(dx, dz); if (D > 210 || c.y > 1.5 || c.mode === 'wreck') continue;
      if(c.toy==='fire') { const a = CROSS.art, [at,y] = a.lamp; L.push(SP.glow,x+fx*at,o.y+c.y+y,z+fz*at,2+D*.024,3.5,.12,.04,.55+.45*Math.sin(g.t*a.flash),0,0); }
      const f = (dx * fx + dz * fz) / (D || 1), front = f > 0, e = clamp((Math.abs(f) - 0.08) * 2.2, 0, 1); if (e <= 0) continue; const hl = (c.t.hl - 0.02) * (front ? 1 : -1), lx = front ? P[0] : P[2], ly = o.y + c.y + (front ? P[1] : P[3]), C = front ? HEAD : TAIL, slow = !front && !c.cross && c.v < c.v0 * 0.72 ? 2.4 : 1;
      const sz = (front ? 0.62 : 0.34) * (0.7 + night * 0.7) * (1 + D * 0.009) * (slow > 1 ? 1.5 : 1), k = (front ? 1.35 : 0.85 * slow) * day; for (let i = -1; i < 2; i += 2) L.push(SP.glow, x + fx * hl + fz * lx * i, ly + o.slope * hl * Math.cos(c.yaw), z + fz * hl - fx * lx * i, sz, C.r * k, C.g * k, C.b * k, e, 0, 0);
    }
  }
  /** 机动点光：爆炸优先，其次最近的警车 */
  _light(dt, night) {
    const b = this.boom; b.t += dt; const l = this.lamp; if (!l) return; if (b.t < 0.55) { l.position.set(b.x, b.y, b.z); l.color.copy(FIRE); l.intensity = 170 * b.k * (1 - b.t / 0.55) ** 2; return; }
    const g = this.g, van = g.van; let best = null, bd = 30; for (const p of g.police?.list || []) { if (p.away || p.mode === 'wreck') continue; const d = Math.abs(p.s - van.s) + Math.abs(p.x - van.x) * 0.5; if (d < bd) { bd = d; best = p; } } if (!best) { l.intensity = 0; return; }
    const w = Math.sin(this.t * 7 * (best.flash > 0 ? 1.8 : 1)), a = Math.abs(w) ** 1.5; this.track.pos(best.s + 0.4, best.x, best.y + 2.1, l.position); l.color.copy(w > 0 ? RED : BLUE); l.intensity = a * (5 + 12 * night) * clamp((30 - bd) / 8, 0, 1) * (0.3 + 0.7 * clamp((bd - 2) / 5, 0, 1)); // 贴身时收一收：奶油白的车身不能被染成粉紫
  }

  // ---------- 轮胎印：带胎纹，起头收尾渐隐 ----------
  _skids(g) {
    const N = (this.skN = 130), geo = new THREE.BufferGeometry(), idx = [], uv = new Float32Array(N * 8), col = new Float32Array(N * 16).fill(1);
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 12), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
    for (let i = 0; i < N; i++) { const b = i * 4; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); for (let j = 0; j < 4; j++) { uv[(b + j) * 2] = j & 1; } }
    geo.setIndex(idx);
    this.sk = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: treadTex(), vertexColors: true, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    this.sk.frustumCulled = false; this.skI = 0; this.skPrev = [null, null]; this._sk = [{ s: 0, x: 0, a: 0 }, { s: 0, x: 0, a: 0 }];
    g.scene.add(this.sk);
  }
  /** 每帧调用：wheel 0/1 为左右后轮；on 为 false 时断开 */
  skid(wheel, s, x, on) {
    const pv = this.skPrev[wheel];
    if (!on && !pv) return;
    if (!pv) { const q = (this.skPrev[wheel] = this._sk[wheel]); q.s = s; q.x = x; q.a = 0; return; }
    if (on && s - pv.s < 0.8) return;
    const G = this.sk.geometry.attributes, b = (this.skI++ % this.skN) * 4, w = 0.14, a1 = on ? Math.min(1, pv.a + 0.4) : 0;
    for (let i = 0; i < 4; i++) { const e = i > 1, S = e ? s : pv.s; this.track.pos(S, (e ? x : pv.x) + (i & 1 ? w : -w), 0.03, _p); G.position.setXYZ(b + i, _p.x, _p.y, _p.z); G.uv.array[(b + i) * 2 + 1] = S / 0.56; G.color.array[(b + i) * 4 + 3] = e ? a1 : pv.a; }
    for (const [A, n] of [[G.position, 3], [G.uv, 2], [G.color, 4]]) { A.addUpdateRange(b * n, 4 * n); A.needsUpdate = true; }
    if (!on) { this.skPrev[wheel] = null; return; } pv.s = s; pv.x = x; pv.a = a1;
  }
  update(dt) {
    this.t += dt; const n = (this.g.scene.userData.night = Math.max(this.night0, (this.g.tunnelK || 0) * 0.85));
    this.lamps.begin(); this._air(dt); this._lamps(n); this.lamps.end(); this._light(dt, n); this.partDt = (this.partDt || 0) + dt;
    if (!this.g.engine?.mobile || this.partDt >= PACE.hud) { this.parts.update(this.partDt); this.partDt = 0; }
  }
}

/** n 条面片（x −1~1 横向，y 0~1 沿长度），每条带一个 vec4 随机种子 */
function ribbons(n, w, fill) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = new Float32Array(n * w), t = [0, 0, 0, 0]; for (let i = 0; i < n; i++) { fill(i, t); A.set(t, i * w); } g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, w)); g.instanceCount = n; return g;
}
/** 车底阴影：圆角长方形，四个轮子处再压深 */
function blobTex() {
  const W = 64, H = 128, d = new Uint8Array(W * H * 4), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = Math.abs((x + 0.5) / W * 2 - 1), v = Math.abs((y + 0.5) / H * 2 - 1), qx = Math.max(0, u - 0.42), qy = Math.max(0, v - 0.66), r = Math.hypot(qx, qy * 1.55), wheel = Math.exp(-(((u - 0.6) / 0.13) ** 2) - ((v - 0.52) / 0.1) ** 2);
    const i = (y * W + x) * 4; d[i] = 12; d[i + 1] = 6; d[i + 2] = 10; d[i + 3] = Math.round(255 * clamp((1 - ss(0, 0.56, r)) * 0.92 + wheel * 0.35, 0, 1) * ss(1, 0.9, Math.max(u, v)));
  }
  const t = new THREE.DataTexture(d, W, H); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
/** 胎纹：两道直沟 + 斜花纹，边缘毛糙 */
function treadTex() {
  const W = 32, H = 64, d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = (x + 0.5) / W * 2 - 1, e = Math.min(1, (1 - Math.abs(u)) * 5), g = Math.abs(Math.abs(u) - 0.34) < 0.075 ? 0.35 : 1, z = ((y / H) * 4 + Math.abs(u) * 1.1) % 1, n = 0.78 + 0.22 * Math.abs(Math.sin(x * 127.1 + y * 311.7) * 43758.5 % 1);
    const i = (y * W + x) * 4; d[i] = 26; d[i + 1] = 16; d[i + 2] = 19; d[i + 3] = Math.round(255 * e * g * (z < 0.2 && Math.abs(u) > 0.42 ? 0.45 : 1) * n);
  }
  const t = new THREE.DataTexture(d, W, H); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
