// 黄鱼漂：没下水时吊在竿尖上晃，甩出去就飞，落了水立着随浪晃，鱼一碰就点头，咬实了整个没下去。只读规则。
// 漂、瞄准时海面上的影子和小点（aim.ts）都由 Dabs 一次画完：每样一张小片，样子在片元里现算，画在输出分辨率那一层，六十米外边也利落。
import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '../src/core/math';
import type { Stage } from '../src/game/stage';
import type { FrameInfo } from '../src/render/engine';
import { GLSL_CRISP, LAYER, U } from '../src/render/shared';
import { AQUA, P, WHITE, row } from '../ride/splash';
import type { SeaEvent, SeaState } from './api';
import type { Fx } from './fx';
import { Wakes } from './wakes';

/** 漂真有多高、屏幕上最矮多少点、水线在漂身几成处（下面还沉着一截） */
export const TALL = 0.68, LEAST = 20, LINE = 0.24;
/** 0 漂，1 半透明的影子漂，2 平贴在水上的小点 */
export const D = { float: 0, ghost: 1, dot: 2 } as const;
const CAP = 20, F = 12;
const VS = /* glsl */ `
attribute vec4 a0, a1, a2; uniform vec3 uCam; uniform vec2 uRes; varying vec2 vQ; varying vec4 vA; varying vec4 vB; varying vec3 vS; varying vec3 vU; varying vec3 vF;
void main() {
  vec3 o = a0.xyz, A = a1.xyz, f = uCam - o, w, S; float H = a0.w, k = a1.w, D = length(f); f /= D; vec4 c = projectionMatrix * viewMatrix * vec4(o, 1.0); float px = 2.0 * c.w / (projectionMatrix[1][1] * uRes.y), fs = max(0.4, length(A - f * dot(A, f)));
  if (k > 1.5) { S = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0])); vQ = position.xy * 1.6; w = o + (S * vQ.x + vec3(-S.z, 0.0, S.x) * vQ.y) * H; /* 横边总顺着画面：镜头转过去了，边还是利落的 */ vB = vec4(px / H, px / (H * max(0.2, f.y)), 0.0, 0.0); }
  else { S = normalize(cross(A, f) + vec3(1e-5, 0.0, 0.0)); vQ = vec2(position.x * 0.44, mix(-0.2, 1.1, position.y * 0.5 + 0.5)); w = o + (A * (vQ.y - ${LINE} - a2.w) + S * vQ.x) * H; vB = vec4(px / H, px / (H * fs), ${LINE} + a2.w, f.y / fs); }
  vA = vec4(k, a2.x, (w.y - a2.y) / H, A.y); vS = S; vU = normalize(A - f * dot(A, f)); vF = f; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  vec4 n = projectionMatrix * viewMatrix * vec4(w + f * min(1.4, D * 0.2), 1.0); gl_Position.z = n.z / n.w * gl_Position.w; // 往镜头这边让一点再比深浅，别叫浪尖切掉半个
}`, FS = /* glsl */ `
${GLSL_CRISP}
uniform vec3 uSunDir, uSunCol, uSkyAmb; varying vec2 vQ; varying vec4 vA; varying vec4 vB; varying vec3 vS; varying vec3 vU; varying vec3 vF;
void main() {
  float k = vA.x, a = 0.0, ex = vB.x, ey = vB.y; vec3 E = uSkyAmb + uSunCol * 0.2, col = vec3(0.0);
  if (k > 1.5) { float r = length(vQ), e = length(vec2(vQ.x * ex, vQ.y * ey)) / max(r, 1e-3); a = clamp((1.0 - r) / e + 0.5, 0.0, 1.0) * vA.y; col = vec3(1.0) * E; }
  else {
    float x = vQ.x, y = vQ.y, gh = step(0.5, k); vec2 b = vec2(x / 0.185, (y - 0.37) / 0.27); float r2 = dot(b, b), r = sqrt(r2), er = length(vec2(b.x / 0.185 * ex, b.y / 0.27 * ey)) / max(r, 1e-3);
    float body = clamp((1.0 - r) / max(er, 1e-3) + 0.5, 0.0, 1.0), sw = max(0.02, 0.62 * ex), stem = clamp((sw - abs(x)) / ex + 0.5, 0.0, 1.0) * step(0.02, y) * clamp((0.98 - y) / ey + 0.5, 0.0, 1.0), tw = max(0.045, 1.15 * ex), tip = clamp((1.0 - length(vec2(x / tw, (y - 0.92) / 0.09))) * min(tw / ex, 0.09 / ey) + 0.5, 0.0, 1.0);
    // 圆滚滚的漂身：上黄下白，当中一道深色的腰线，太阳照着一边亮一边暗，黄顶上一粒高光。细杆是白的，尖上一点红，隔老远也找得到
    vec3 n = normalize(vS * b.x + vU * b.y + vF * sqrt(max(1.0 - r2, 0.02))), yel = vec3(1.0, 0.58, 0.012), red = vec3(0.95, 0.09, 0.03), wh = vec3(0.98, 0.98, 0.95); float m = smoothstep(-ey, ey, y - 0.36), belt = clamp((0.022 - abs(y - 0.36)) / ey + 0.5, 0.0, 1.0) * smoothstep(0.02, 0.008, ey), dif = clamp(dot(n, uSunDir) * 0.72 + 0.28, 0.0, 1.0), sp = pow(max(dot(n, normalize(uSunDir + vF)), 0.0), 38.0);
    vec3 al = mix(mix(wh, yel, m), vec3(0.03, 0.05, 0.12), belt), cb = al * (uSkyAmb * (0.62 + 0.3 * n.y) + uSunCol * 0.42 * dif) + uSunCol * 0.4 * sp; vec3 cs = mix(wh, red, tip) * (uSkyAmb * 0.8 + uSunCol * 0.3); col = mix(cs, cb, body); a = max(body, max(stem, tip));
    if (gh > 0.5) { // 影子漂：透的，边上亮、肚里淡，一看就是「会落在这儿」，不是真漂
      col = mix(vec3(1.0), vec3(1.0, 0.66, 0.08), max(m * body, tip) * 0.9) * E * 1.2; a = max(body * (0.55 + 0.4 * smoothstep(0.6, 0.95, r)), max(stem, tip) * 0.9) * vA.y; }
    else {
      float dp = -vA.z, wet = smoothstep(0.0, 0.03 + ey, dp), q = length(vec2(x / 0.31, (y - vB.z) / max(0.06, 0.31 * vB.w))), rg = exp(-pow((q - 0.92) / 0.2, 2.0)) * 0.55 * smoothstep(1.0, 0.5, vB.z) * step(vA.z, 9.0) * smoothstep(0.8, 0.97, vA.w); // 水面以下：发青、往下越来越看不清。贴水处一圈亮的水边，漂才是坐在水里的；仰着被拖着走时没有这一圈
      col = mix(col, mix(col * vec3(0.4, 0.75, 0.85), vec3(0.03, 0.22, 0.4) * E, smoothstep(0.0, 1.1, dp)), wet); a *= mix(1.0, 0.72 * exp(-1.9 * max(dp, 0.0)), wet); float rr_ = rg * (1.0 - a); col = (col * a + vec3(0.95, 1.0, 1.0) * E * rr_) / max(a + rr_, 1e-3); a = (a + rr_) * vA.y; }
  }
  a *= mix(crispVis(gl_FragCoord.z, 0.25), 1.0, k > 0.5 ? 0.6 : 0.0); /* 记号被石柱挡住也得看得见 */ if (a < 0.004) discard; gl_FragColor = vec4(col * a, a);
}`;

/** 一次画完的一把小片。每帧从头报一遍，没报的就没有 */
export class Dabs {
  private a = new Float32Array(CAP * F); private buf = new THREE.InstancedInterleavedBuffer(this.a, F); private g = new THREE.InstancedBufferGeometry(); readonly mesh: THREE.Mesh; private n = 0;
  constructor(private st: Stage) {
    this.buf.setUsage(THREE.DynamicDrawUsage); this.g.setIndex([0, 1, 2, 0, 2, 3]); this.g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); for (let i = 0; i < 3; i++) this.g.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)); this.g.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({ uniforms: { ...(U as unknown as Record<string, THREE.IUniform>) }, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.layers.set(LAYER.CRISP); this.mesh.renderOrder = 5; st.engine.scene.add(this.mesh);
  }
  /** 在这儿一个网页像素合几米 */
  per(x: number, y: number, z: number) { const c = this.st.engine.camera, e = c.matrixWorld.elements, q = c.position, d = Math.max(0.5, -((x - q.x) * e[8]! + (y - q.y) * e[9]! + (z - q.z) * e[10]!)), h = this.h; return (2 * d) / (c.projectionMatrix.elements[5]! * h); }
  private h = 820; private k = 0;
  begin() { this.n = 0; if (this.k++ % 30 === 0) this.h = this.st.engine.renderer.domElement.clientHeight || innerHeight; }
  /** ax ay az 朝上的方向；al 浓淡；sea 这儿海面多高；sink 沉下去几个漂高（负的是冒出来） */
  add(kind: number, x: number, y: number, z: number, H: number, ax: number, ay: number, az: number, al: number, sea: number, sink = 0) { if (this.n >= CAP || al < 0.01) return; const a = this.a, o = this.n++ * F; a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = H; a[o + 4] = ax; a[o + 5] = ay; a[o + 6] = az; a[o + 7] = kind; a[o + 8] = al; a[o + 9] = sea; a[o + 11] = sink; }
  flush() { this.mesh.visible = this.n > 0; this.g.instanceCount = this.n; if (this.n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * F); this.buf.needsUpdate = true; } }
}

const V = new THREE.Vector3(), R = row();
/** 吊在竿尖下多长 */
const CORD = 0.7;
export class Float {
  /** 线拴在漂的哪一点（世界坐标） */ readonly knot = new THREE.Vector3(); /** 正吊在竿尖上 */ hung = false; /** 漂此刻画多高、浓几成 */ size = TALL; show = 0;
  /** 水线那一点、上一刻、朝上的方向 */ readonly at = new THREE.Vector3(); private was = new THREE.Vector3(); private up = new THREE.Vector3(0, 1, 0); private from = new THREE.Vector3(); private cord = CORD; /** 沉浮：一根弹簧，单位是漂高 */ private dip = { x: 0, v: 0 }; /** 蹦多高 */ private hop = 0; private hopV = 0; private spin = 0; /** 线拴在杆尖 1，还是贴水处 0 */ private top = 1; private mode = ''; private vt = 0; private n4 = 0; private t = 0;
  /** 拖着走时身后留在水上的那道 V 形浪 */ private wakes: Wakes; private wake = false; private wakeN = 0;
  constructor(private st: Stage, private fx: Fx, readonly dabs: Dabs) { this.wakes = new Wakes(st.engine, Array.from({ length: 7 }, () => new THREE.Vector3(1, 1, 1))); }
  reset() { this.wakes.reset(); this.show = this.dip.x = this.dip.v = this.hop = this.hopV = 0; this.mode = ''; this.hung = false; }
  /** 竿尖定了以后叫。rest 为假（举着鱼、线刚断）时不吊着 */
  place(s: SeaState, f: FrameInfo, tip: THREE.Vector3, rest: boolean) {
    const dt = f.dt, st = this.st, q = s.bait, fly = s.cast.phase === 'fly', wet = s.rope.tail === 'bait' && !fly, mode = fly ? 'fly' : wet ? 'wet' : s.rope.tail === 'none' && rest ? 'hang' : '', P0 = this.at, A = this.up; this.t += dt; const fresh = mode !== this.mode; this.mode = mode; this.hung = mode === 'hang';
    if (mode !== 'wet') this.wake = false; if (mode === 'hang') { // 吊着：一个小摆，竿一动它就荡
      if (fresh) { if (this.show < 0.05) { P0.set(tip.x, tip.y - CORD, tip.z); this.cord = CORD; } else this.cord = Math.max(CORD, P0.distanceTo(tip)); this.was.copy(P0); } this.cord = Math.max(CORD, this.cord - 26 * dt);
      const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n, e = Math.exp(-7 * h); for (let i = 0; i < n; i++) { V.copy(P0).sub(this.was).multiplyScalar(e).clampLength(0, 13 * h); this.was.copy(P0); P0.add(V); P0.y -= 30 * h * h; V.copy(P0).sub(tip); const l = V.length(); if (l > this.cord) P0.copy(tip).addScaledVector(V, this.cord / l); }
      V.copy(tip).sub(P0); if (V.lengthSq() > 1e-4) A.lerp(V.normalize(), 1 - Math.exp(-20 * dt)).normalize(); this.dip.x = this.dip.v = this.hop = 0; this.top = damp(this.top, 1, 12, dt);
    } else if (mode === 'fly') { // 出手那一下还跟着竿尖，抽出去就归弧线。身子重，头朝前，细杆拖在后头
      if (fresh) { this.from.copy(this.show < 0.05 ? tip : P0); if (this.show < 0.05) P0.copy(tip); this.spin = 0; } const e = smooth(0, 0.3, s.cast.t), y = this.fx.y(q.x, q.z, q.y * 0.76) /* 弧画得比规则里矮一点：最高处也别钻到上头的牌子后面去 */; this.from.lerp(tip, 1 - Math.exp(-30 * dt)); V.set(lerp(this.from.x, q.x, e), lerp(this.from.y, y, e), lerp(this.from.z, q.z, e)); this.was.copy(P0); P0.copy(V); V.sub(this.was).negate(); if (V.lengthSq() > 1e-4) { V.normalize(); this.spin += dt * 15; V.x += 0.22 * Math.cos(this.spin); V.z += 0.22 * Math.sin(this.spin); A.lerp(V, 1 - Math.exp(-18 * dt)).normalize(); } this.top = 1; this.dip.x = this.dip.v = 0; this.hop = this.hopV = 0;
      if ((this.vt += dt) > 0.03) { this.vt = 0; this.fx.spray.drip(P0.x, P0.y, P0.z, 0.5, q.vx * 0.3, 0.5, q.vz * 0.3, 1, true); }
    } else if (mode === 'wet') this.float(s, dt);
    this.wakes.flush();
    this.show = damp(this.show, mode ? 1 : 0, mode ? 16 : 30, dt); if (this.show < 0.02) return;
    const sea = mode === 'hang' || mode === 'fly' ? -99 : st.seaAt(P0.x, P0.z), H = (this.size = Math.max(TALL, LEAST * this.dabs.per(P0.x, P0.y, P0.z) / Math.max(0.5, Math.sqrt(1 - this.lie(P0, A) ** 2)))), k = lerp(0, 0.72, this.top); this.dabs.add(D.float, P0.x, P0.y, P0.z, H * (0.6 + 0.4 * smooth(0, 1, this.show)), A.x, A.y, A.z, smooth(0, 0.6, this.show), sea, this.dip.x); this.knot.copy(P0).addScaledVector(A, (k - this.dip.x) * H); if (mode === 'wet') this.knot.y = Math.max(this.knot.y, sea + 0.05);
  }
  /** 细杆有几成是正对着镜头的（那样看着短） */
  private lie(p: THREE.Vector3, A: THREE.Vector3) { const c = this.st.engine.camera.position, x = c.x - p.x, y = c.y - p.y, z = c.z - p.z; return (A.x * x + A.y * y + A.z * z) / (Math.hypot(x, y, z) || 1); }
  /** 在水里：立着随浪晃；拖着走往后仰，两边推起小浪；蹦的时候跳起来；鱼一碰就点头 */
  private float(s: SeaState, dt: number) {
    const st = this.st, q = s.bait, o = s.float, P0 = this.at, A = this.up, d = this.dip, sp = Math.hypot(q.vx, q.vz), sc = clamp(this.size / TALL, 1, 2.4), n = Math.max(1, Math.ceil(dt * 90)), h = dt / n, to = o.dip * 1.25 + (o.sunk ? 0.75 : 0), w = o.sunk ? 24 : 30;
    for (let i = 0; i < n; i++) { d.v += ((to - d.x) * w * w - 2 * (o.sunk ? 0.8 : 0.3) * w * d.v) * h; d.x += d.v * h; } d.x = clamp(d.x, -0.3, 2.4);
    if (this.hop > 0 || this.hopV > 0) { this.hopV -= 12 * dt; this.hop += this.hopV * dt; this.spin += dt * 9; if (this.hop <= 0 && this.hopV < 0) { this.hop = this.hopV = 0; d.v += 7; st.ocean.disturb(P0.x, P0.z, 0.5, 0.35); } }
    const sea = st.seaAt(q.x, q.z), e = 0.45; P0.set(q.x, sea + this.hop, q.z); const sx = (st.seaAt(q.x + e, q.z) - sea) / e, sz = (st.seaAt(q.x, q.z + e) - sea) / e, b = s.boat, tow = smooth(1.2, 9, sp) * 0.95 + 0.25 * d.x, bx = b.x - q.x, bz = b.z - q.z, bl = Math.hypot(bx, bz) || 1, air = this.hop > 0 ? 0.55 : 0;
    V.set(-sx * 1.1 + 0.1 * Math.sin(this.t * 1.9) - (bx / bl) * tow + air * Math.sin(this.spin), 1, -sz * 1.1 + 0.1 * Math.cos(this.t * 1.5 + 1) - (bz / bl) * tow + air * Math.cos(this.spin)).normalize(); A.lerp(V, 1 - Math.exp(-9 * dt)).normalize(); this.top = damp(this.top, this.hop > 0 ? 0.5 : 0, 9, dt);
    { const k = this.hop > 0.05 || o.sunk ? 0 : 0.85 * smooth(1.4, 6, sp); if (k <= 0.03) this.wake = false; else { if (!this.wake) { this.wake = true; this.wakeN = (this.wakeN % 60) + 1; } this.wakes.step(this.wakeN, q.x, q.z, q.vx, q.vz, k, 0.11 * sc); } } // 每断开一回就换一条带子，不然会从上回断的地方拉一道直线过来
    if (sp < 2 || this.hop > 0.05 || o.sunk || (this.vt += dt) < 0.036) return; this.vt = 0; const k = smooth(2, 11, sp), dx = q.vx / sp, dz = q.vz / sp, up = (0.7 + 1.5 * k) * sc; // 拖着走：两撇小浪，身后一溜白
    for (const m of [-1, 1]) { R.ox = q.x - dz * m * 0.1; R.oz = q.z + dx * m * 0.1; R.oy = sea - 0.03; R.sx = -dz * m * 0.05; R.sz = dx * m * 0.05; R.sy = 0.03; R.vx = dx * sp * 0.3; R.vz = dz * sp * 0.3; R.vy = up * 0.1; R.wx = -dz * m * (0.8 + 1.3 * k) * sc; R.wz = dx * m * (0.8 + 1.3 * k) * sc; R.wy = up; R.k = 0.35 + 0.4 * k; this.fx.veil.add(m < 0 ? 'fl' : 'fr', R, 0.42 + 0.1 * k, { white: 0.35 }); }
    st.ocean.foam(q.x - dx * 0.3, q.z - dz * 0.3, 0.45 + 0.3 * k, 0.16 + 0.34 * k); if ((++this.n4 & 3) === 0) st.ocean.disturb(q.x, q.z, 0.45, 0.1 + 0.14 * k);
  }
  /** 一圈贴着水面漾开的水纹 */
  private ripple(x: number, z: number, r: number, life: number, w: number, t0 = 0) { this.fx.pops.add({ x, y: this.st.seaAt(x, z) + 0.08, z, kind: P.ring, flat: true, r0: r * 0.2, r1: r, life, a: WHITE, b: AQUA, al: 0.9, w, up: 0.5, t0 }); }
  event(e: SeaEvent, s: SeaState) {
    const st = this.st, q = s.bait, fx = this.fx, sc = clamp(this.size / TALL, 1, 2.2);
    if (e.k === 'hopbait') { this.hopV = 5; this.hop = 0.001; this.spin = 0; this.ripple(e.x, e.z, 1.2 * sc, 0.5, 0.12); }
    else if (e.k === 'splash') { const v = 1.1 + 0.9 * smooth(8, 60, e.far); this.dip.v = 30; fx.spray.hit(e.x, e.z, v * Math.sqrt(sc), { tall: 1.15, n: 12 }); fx.pops.add({ x: e.x, y: st.seaAt(e.x, e.z) + 0.06, z: e.z, kind: P.shock, flat: true, r0: 0.4 * sc, r1: 2.4 * sc, life: 0.7, w: 0.3, al: 0.9, up: 0.5 }); this.ripple(e.x, e.z, 2.9 * sc, 0.8, 0.1, 0.08); st.ocean.foam(e.x, e.z, 1.1, 0.7); }
    else if (e.k === 'nibble') { this.ripple(q.x, q.z, 1.5 * sc, 0.55, 0.15); fx.spray.toss(q.x, q.z, 5, { R: 0.12, out: 1, up: 1.8 * sc, r: 0.07 * sc }); st.ocean.disturb(q.x, q.z, 0.6, 0.5); }
    else if (e.k === 'gulp') { this.dip.v += 16; this.ripple(q.x, q.z, 1.9 * sc, 0.4, 0.22); this.ripple(q.x, q.z, 3 * sc, 0.62, 0.13, 0.06); fx.spray.hit(q.x, q.z, 1.05 * sc, { tall: 1.1, n: 12 }); st.ocean.disturb(q.x, q.z, 1.1, 1); for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; st.ocean.foam(q.x + Math.cos(a) * 0.8 * sc, q.z + Math.sin(a) * 0.8 * sc, 0.6 * sc, 0.75); } }
  }
}
