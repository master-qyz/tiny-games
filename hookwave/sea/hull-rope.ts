// 一根绳画到底：从轮子贴着竿到竿尖，绕过每根柱子，一直到鱼嘴、饵或小船，一次绘制，粗细颜色一个样。
// 绕着哪几根柱子听规则的；切点按真正的竿尖与鱼嘴重算，所以两头总是接着的。换了走法（绕上、松开、换了尾巴）旧形状用一根弹簧绷过去，不跳。
import * as THREE from 'three';
import { clamp, damp, lerp, smooth, wrapPi } from '../src/core/math';
import type { Stage } from '../src/game/stage';
import type { FrameInfo } from '../src/render/engine';
import { GLSL_CRISP, LAYER, U } from '../src/render/shared';
import type { Rock, SeaState } from './api';
import { K } from './map';

/** 竿上、竿尖以外各多少个点；绳子离石面多远；绕在柱子上离水多高 */
const NR = 48, NM = 112, N = NR + NM, SKIN = 0.24, HUG = 1.2, NS = 14, PI = Math.PI;
const VS = /* glsl */ `
attribute vec4 aT; attribute vec4 aU; uniform vec3 uCam; uniform vec2 uRes; uniform float uTime, uTen, uFray, uPluck, uHug, uMad, uGold, uRun, uRunP; varying vec4 vX; varying vec4 vK;
void main() {
  vec3 f = uCam - position; float D = length(f); f /= D; vec3 S = normalize(cross(normalize(aT.xyz), f) + vec3(0.0, 1e-5, 0.0)); vec4 c = projectionMatrix * viewMatrix * vec4(position, 1.0);
  float hi = min(uRes.x, uRes.y) / 800.0, px = 2.0 * max(c.w, 0.05) / (projectionMatrix[1][1] * uRes.y), u = max(aU.x, 0.0), rod = smoothstep(0.0, -0.12, aU.x), t = min(uTen, 1.0), hug = max(aU.z, 0.0), L = aU.y;
  float core = hi * clamp(30.0 / D, 0.85, 1.5) * (1.05 + 0.75 * max(t, 0.8 * uGold) + uMad * (0.75 - 1.15 * uFray) + (0.7 + 1.6 * uHug) * hug) * (1.0 - 0.4 * rod), halo = hi * (3.0 + 6.0 * t + uMad * (5.0 + 5.0 * uFray) + 3.0 * uGold + 9.0 * uHug * hug) * (1.0 - 0.5 * rod);
  core *= 1.0 + 0.6 * uGold * pow(0.5 + 0.5 * sin(L * 1.9 + uRunP), 5.0) * (1.0 - 0.7 * rod); // 往回收时一节一节鼓起来，往轮子上卷；硬拽着时越磨越细
  // 绷直那一下像拨了琴弦；快断的时候整根发抖
  float s1 = sin(3.14159 * u), d = hi * (uPluck * 10.0 * (s1 * sin(uTime * 47.0) + 0.4 * sin(6.28318 * u) * sin(uTime * 81.0)) + uMad * (0.7 + 2.6 * uFray * uFray) * min(s1 * 4.0, 1.0) * sin(L * 9.0 + uTime * 83.0) * (0.6 + 0.4 * sin(L * 2.3 - uTime * 47.0))) * (1.0 - hug) * (1.0 - rod);
  float w = core + halo + abs(d) + 1.0; vX = vec4(aT.w * w, d, core, halo); vK = vec4(aU.x, L, aU.z, rod); vec3 p = position + S * aT.w * w * px; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vec4 n = projectionMatrix * viewMatrix * vec4(p + f * aU.w, 1.0); gl_Position.z = n.z / n.w * gl_Position.w; // 往镜头这边让一点再比深浅：贴着柱子、贴着水的地方才不会一截有一截无
}`;
const FS = /* glsl */ `
${GLSL_CRISP}
uniform float uTime, uTen, uFray, uMad, uGold, uRun, uRunP, uHug, uAl, uDive; varying vec4 vX; varying vec4 vK;
void main() {
  float ax = abs(vX.x - vX.y), core = vX.z, L = vK.y, hug = max(vK.z, 0.0), wet = max(-vK.z, 0.0) /* 在水下多深 */, rod = vK.w, t = clamp(uTen, 0.0, 1.0), a = 1.0 - smoothstep(core - 0.7, core + 0.7, ax);
  // 松着是一根素白的细绳；吃上劲转成亮青，越紧越亮；该收又收着的时候是金的；它使劲时还硬拽着就是红的，快断了红里闪白
  float k1 = smoothstep(0.08, 0.36, t), k2 = smoothstep(0.62, 1.0, t), k3 = uMad; vec3 c = mix(vec3(0.86, 0.93, 0.98), vec3(0.03, 0.96, 0.78), k1); c = mix(c, vec3(1.0, 0.62, 0.05), k2); c = mix(c, vec3(1.0, 0.66, 0.06), uGold); c = mix(c, vec3(1.0, 0.03, 0.05) + vec3(0.0, 0.75, 0.6) * smoothstep(0.55, 1.0, uFray) * (0.5 + 0.5 * sin(uTime * 46.0 + L * 0.6)), k3); k1 = max(k1, max(uGold, uMad)); c = mix(c, vec3(1.0, 0.86, 0.45), hug * uHug * 0.8); c = mix(c, vec3(0.05, 0.62, 0.72), 0.75 * smoothstep(0.0, 1.6, wet));
  float pw = 0.95 + 0.85 * k1 + 0.9 * k2 + 0.8 * k3 + 0.3 * uGold + 0.35 * hug * k1 + 1.4 * uHug * hug, hot = exp(-pow(ax / max(core * 0.62, 0.4), 2.0)) * (0.25 + 0.6 * k1);
  hot *= 1.0 - 0.75 * uMad; float run = pow(0.5 + 0.5 * sin(L * mix(2.6, 1.9, uGold) + uRunP), 7.0) * min(abs(uRun), 1.8) * (1.0 - 0.6 * rod); // 收线时一节节亮光往船这边跑，放线时往外跑
  float zp = clamp((abs(uRun) - 1.0) * 1.25, 0.0, 1.0), rn = min(run, 1.0); c *= 1.0 - 0.5 * zp * (1.0 - rn); hot = mix(hot, rn, 0.8 * zp); // 哗哗放线时：一节暗一节亮，看得出在往外飞
  float h = exp(-max(ax - core, 0.0) / max(vX.w * 0.3, 0.6)) * smoothstep(vX.w + core, core, ax) * (0.05 + 0.3 * k1 + 0.16 * k2 + (0.25 + 0.3 * uFray) * k3 + 0.12 * uGold + 0.5 * uHug * hug), ink = (1.0 - smoothstep(core + 0.3, core + 2.2, ax)) * (1.0 - a) * 0.34;
  vec3 col = (mix(c, vec3(1.0), hot) * pw + vec3(1.0) * run * 0.9) * a + c * h * (0.8 + 0.5 * run + 1.6 * zp * rn) * (1.0 - a); float al = max(a, ink * (1.0 - rod * 0.7)), v = crispVis(gl_FragCoord.z, 0.12) * uAl * exp(-0.3 * wet) * (1.0 - uDive * smoothstep(0.62, 1.0, vK.x)); if (v < 0.01) discard;
  gl_FragColor = vec4(col * v, al * v); if (al + dot(col, vec3(1.0)) < 0.004) discard;
}`;

/** 画面上绕着的一根柱子：a 船那头切点的角度，arc 顺着 side 贴了多少弧度 */
interface Via { rock: Rock; side: number; arc: number; a: number; ax: number; az: number; bx: number; bz: number }
/** 一截绳：arc 为 0 是直的（中间垂下 sag），否则贴着柱子走 */
interface Piece { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; cx: number; cz: number; r: number; a: number; side: number; arc: number; sag: number; len: number; /** 有多顺着镜头往里去 */ deep: number }
const tangent = (px: number, pz: number, c: Rock, side: number, dir: number) => { const dx = px - c.x, dz = pz - c.z, d = Math.hypot(dx, dz), R = c.r + SKIN; return Math.atan2(dz, dx) + dir * side * Math.acos(Math.min(1, R / Math.max(R, d))); };

export class RopeView {
  /** 竿尖出去绳子先奔哪儿：竿往那边弯 */ readonly lead = new THREE.Vector3(); /** 这一帧绳子在不在（断了、收了以后还要飞快地缩回竿尖） */ on = false;
  /** 每根柱子上贴得最实的那一点（世界坐标），n 为有几根：溅水珠用 */ readonly touch = Array.from({ length: 8 }, () => ({ x: 0, y: 0, z: 0, ox: 0, oz: 0 })); touched = 0;
  /** 鱼在船底下时绳子直直扎进水里：dive 0..1，entry 是入水那一点。reel 为轮子在哪，zip 0..1 线正哗哗往外跑 */ readonly entry = new THREE.Vector3(); readonly reel = new THREE.Vector3(); dive = 0; zip = 0; /** 硬拽着几成、正往回收几成；收线一泵一泵的，这会儿卷得多快（人那边报过来） */ mad = 0; gold = 0; stroke = 1;
  readonly mesh: THREE.Mesh; private g = new THREE.BufferGeometry(); private u = { ...(U as unknown as Record<string, THREE.IUniform>), uTen: { value: 0 }, uFray: { value: 0 }, uPluck: { value: 0 }, uMad: { value: 0 }, uGold: { value: 0 }, uRun: { value: 0 }, uRunP: { value: 0 }, uDive: { value: 0 }, uHug: { value: 0 }, uAl: { value: 1 } };
  private pos: Float32Array; private tan: Float32Array; private inf: Float32Array; private p = new Float32Array(N * 3); private hug = new Float32Array(N); private bias = new Float32Array(N); private uu = new Float32Array(N);
  /** 上一帧的样子、还没消掉的错位与它的速度（只管竿尖以外） */ private last = new Float32Array(NM * 3); private off = new Float32Array(NM * 3); private vel = new Float32Array(NM * 3); private sea = new Float32Array(NS);
  private via: Via[] = []; private pool: Via[] = []; private pieces: Piece[] = []; private np = 0; private sig = -1; private k = 0; private had = false; private ten = 0; private slack = 0; private run = 0; private len0 = 0; private span0 = 0; private sunk = new THREE.Vector3(); private wild = 0; /** 猛地一松：绳子甩起一道波，过了多久、多大 */ private lashT = 9; private lash = 0; /** 嘣地绷直了：这一会儿不许它垂 */ private tight = 0; /** 松松垂着的那几米（规则里没有，画出来叫人看见它没绷着） */ private droop = 0; /** 刚松开、线正哗地吐出去：还剩几秒，这一会儿按着也不画红 */ free = 0; private snapT = 9; private slow = 1; private lit = 0; private string: THREE.Object3D[] = []; private rod: THREE.Mesh | null = null; private tip0 = new THREE.Vector3(); private idx = new Map<Rock, number>(); /** 每根柱子上此刻勒在多高：刚搭上时照原来的高度，再滑到 HUG */ private high = new Map<Rock, { y: number; seen: number }>(); private n = 0; private dt = 0;
  constructor(private st: Stage) {
    const at = (n: string, s: number) => { const a = new THREE.BufferAttribute(new Float32Array(N * 2 * s), s).setUsage(THREE.DynamicDrawUsage); this.g.setAttribute(n, a); return a.array as Float32Array; }, ix: number[] = []; this.pos = at('position', 3); this.tan = at('aT', 4); this.inf = at('aU', 4); for (let i = 0; i < N - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); this.g.setIndex(ix);
    const m = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.mesh = new THREE.Mesh(this.g, m); this.mesh.frustumCulled = false; this.mesh.layers.set(LAYER.CRISP); this.mesh.renderOrder = 6; this.mesh.visible = false; st.engine.scene.add(this.mesh);
  }
  reset() { this.k = this.dive = this.zip = this.mad = this.gold = this.droop = this.free = 0; this.lashT = 9; this.had = this.on = false; this.sig = -1; this.off.fill(0); this.vel.fill(0); this.snapT = 9; this.lit = 0; }
  /** 猛地绷直 */ pluck(v: number) { this.u.uPluck.value = Math.max(this.u.uPluck.value, v); }
  /** 刚绕上去：贴着柱子那一段亮一下 */ flash() { this.lit = 1; }
  /** 松了手，救回来了：红色一下褪掉，绳子软下来甩出一道波，线哗地往外吐 */ ease(v: number, hold = 0) { this.lash = v; this.lashT = 0; this.free = hold; }
  /** 落水那一下接住了劲：一下绷得笔直 */ catch() { this.tight = 1; this.pluck(1); }
  /** 断了 */ snap() { this.snapT = 0; this.wild = 1; this.slow = 1; }
  /** 那头松了手：没断，软软地甩着弹回来 */ loose() { this.wild = 1.3; this.slow = 0.55; }
  /** 离竿尖 k 成处（0..1）那一点，水珠从这儿崩出来 */ point(k: number, o: THREE.Vector3) { const i = clamp(Math.round(k * (NM - 1)), 0, NM - 1) * 3; return o.set(this.last[i]!, this.last[i + 1]!, this.last[i + 2]!); }

  /** 船上原来那根弦：竿上那一段照抄它的走法，它自己不画 */
  private take(): number {
    if (!this.rod?.parent) { this.string = this.st.boat.object.children.filter((o) => ((o as THREE.Mesh).material as THREE.ShaderMaterial | undefined)?.uniforms?.uSweet); this.rod = (this.string.find((o) => o.layers.mask === 1 << LAYER.CRISP) as THREE.Mesh) ?? null; }
    for (const o of this.string) o.visible = false; if (!this.rod) return 0; const P = this.rod.geometry.getAttribute('position').array, W = this.rod.geometry.getAttribute('aU').array; let n = 0; for (; n < NR && W[n * 4]! < 0; n++) { this.p[n * 3] = P[n * 6]!; this.p[n * 3 + 1] = P[n * 6 + 1]!; this.p[n * 3 + 2] = P[n * 6 + 2]!; } if (n) this.reel.set(P[0]!, P[1]!, P[2]!); return n;
  }
  private hook(rock: Rock, side: number, arc: number) { const v = this.pool.pop() ?? ({} as Via); v.rock = rock; v.side = side; v.arc = arc; v.a = 0; v.ax = v.bx = rock.x; v.az = v.bz = rock.z; return v; }
  /** 该绕哪几根：规则说绕着的，加上竿尖伸出去、鱼嘴伸出去才会蹭到的 */
  private around(s: SeaState, A: THREE.Vector3, B: THREE.Vector3) {
    const V = this.via, W = s.rope.wraps; while (V.length) this.pool.push(V.pop()!); for (const w of W) V.push(this.hook(w.rock, w.side, w.arc));
    this.settle(A, B); const b = s.boat, q = s.rope.tail === 'fish' && s.hooked ? s.hooked : s.rope.tail === 'skiff' ? s.skiff : s.bait;
    for (let end = 0; end < 2; end++) {
      if (end && !V.length) break; const i = end ? V.length : 0, p = V[i - 1], n = V[i], x0 = p ? p.bx : A.x, z0 = p ? p.bz : A.z, x1 = n ? n.ax : B.x, z1 = n ? n.az : B.z, dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz; if (l2 < 0.01) continue; const sx = p ? p.bx : b.x, sz = p ? p.bz : b.z, ex = n ? n.ax : q.x, ez = n ? n.az : q.z; // 从哪边过，照规则那根线（船心到鱼身）算
      for (const c of s.rocks) { if (!c.tall || c === p?.rock || c === n?.rock) continue; const t = ((c.x - x0) * dx + (c.z - z0) * dz) / l2; if (t <= 0.01 || t >= 0.99) continue; const ox = x0 + dx * t - c.x, oz = z0 + dz * t - c.z; if (ox * ox + oz * oz >= (c.r + SKIN) ** 2) continue; V.splice(i, 0, this.hook(c, (ex - sx) * (c.z - sz) - (ez - sz) * (c.x - sx) > 0 ? 1 : -1, 0)); this.settle(A, B); break; }
    }
    for (let i = V.length - 1; i >= 0; i--) if (V[i]!.arc <= 0) { this.pool.push(V[i]!); V.splice(i, 1); this.settle(A, B); }
  }
  private settle(A: THREE.Vector3, B: THREE.Vector3) {
    const V = this.via; for (let n = V.length > 1 ? 5 : 1; n > 0; n--) for (let i = 0; i < V.length; i++) { const v = V[i]!, p = V[i - 1], q = V[i + 1], c = v.rock, R = c.r + SKIN, a = tangent(p ? p.bx : A.x, p ? p.bz : A.z, c, v.side, 1), e = tangent(q ? q.ax : B.x, q ? q.az : B.z, c, v.side, -1); v.arc += wrapPi(v.side * (e - a) - v.arc); v.a = a; v.ax = c.x + Math.cos(a) * R; v.az = c.z + Math.sin(a) * R; v.bx = c.x + Math.cos(e) * R; v.bz = c.z + Math.sin(e) * R; }
  }
  private piece(): Piece { return (this.pieces[this.np++] ??= { x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, cx: 0, cz: 0, r: 0, a: 0, side: 1, arc: 0, sag: 0, len: 0, deep: 0 }); }
  /** 把整条走法切成一截截，返回总长 */
  private lay(A: THREE.Vector3, B: THREE.Vector3): number {
    const V = this.via; this.np = 0; let x = A.x, y = A.y, z = A.z, L = 0, flat = 0; for (let i = 0; i <= V.length; i++) {
      const v = V[i], d = v ? 0.024 * v.arc : 0, q = this.piece(); let hug = HUG; if (v) { let g = this.high.get(v.rock); if (!g) this.high.set(v.rock, (g = { y: HUG, seen: -9 })); if (g.seen < this.n - 1) { const n = V[i + 1], a = Math.hypot(v.ax - x, v.az - z), e = Math.hypot((n ? n.ax : B.x) - v.bx, (n ? n.az : B.z) - v.bz); g.y = clamp(lerp(y, n ? HUG : B.y, a / Math.max(0.1, a + e)), 0.5, 3.2); } else g.y = damp(g.y, HUG, 5, this.dt); g.seen = this.n; hug = g.y; }
      q.arc = 0; q.x0 = x; q.y0 = y; q.z0 = z; q.x1 = v ? v.ax : B.x; q.y1 = v ? hug + d : B.y; q.z1 = v ? v.az : B.z; q.len = Math.hypot(q.x1 - x, q.y1 - y, q.z1 - z); L += q.len; flat += q.len; if (!v) break;
      const c = this.piece(); c.cx = v.rock.x; c.cz = v.rock.z; c.r = v.rock.r + SKIN; c.a = v.a; c.side = v.side; c.arc = v.arc; c.y0 = hug + d; c.y1 = hug - d; c.len = c.r * v.arc; c.sag = 0; L += c.len; x = v.bx; z = v.bz; y = c.y1; // 绕上好几圈时一圈压着一圈往下走，不叠在一起
    }
    for (let i = 0; i < this.np; i++) { const q = this.pieces[i]!; if (q.arc) continue; const e = this.slack * (q.len / Math.max(0.1, flat)); q.sag = Math.min(q.len * 0.22, Math.sqrt(0.2 * q.len * Math.min(e, 3)) + q.len * 0.022 * (1 - smooth(0.05, 0.5, this.ten))); const c = Math.abs((q.x1 - q.x0) * Math.sin(K) + (q.z1 - q.z0) * Math.cos(K)) / Math.max(0.1, Math.hypot(q.x1 - q.x0, q.z1 - q.z0)); q.deep = smooth(0.45, 0.92, c); q.sag = lerp(q.sag, Math.min(q.sag, 0.055 * q.len), q.deep); } /* 顺着镜头往里去的绳子垂得太陡，画面上会自己绕成个疙瘩：少垂一点，改成左右弯 */ return L;
  }

  /** 摆好船、人、竿之后叫：这时竿尖才是这一帧的 */
  frame(s: SeaState, f: FrameInfo, tail: THREE.Vector3) {
    const dt = (this.dt = f.dt), r = s.rope, on = r.tail !== 'none', tip = this.st.tip, u = this.u; this.n++; let nr = this.take(); if (this.st.angler.rig && this.st.angler.rig.p.st! > 0.5) nr = 0; /* 竿插在架上时轮子不在手里，只画竿尖以外 */
    // 鱼在船底下：不等它的嘴真沉下去，规则说它在底下就让绳子往水里扎。猛地外窜时规则里的绳长是一节一节放的，画面照两头拉开得多快来
    const q = r.tail === 'fish' ? s.hooked : null, on2 = !!q && q.mood === 'hooked', deep = on2 && (q.deed === 'sink' || q.deed === 'lurk' || q.deed === 'rise'), tug = s.tug, give = tug.mode === 'give', take = tug.mode === 'take', held = r.reeling && !!q && s.boat.stun <= 0, loose = (this.free = Math.max(0, this.free - dt)) > 0 && !!q, zip = on2 && dt > 0 && (loose || (q.deed === 'burst' && (r.span - this.span0) / dt > 3) || (give && !held && (r.len - this.len0) / dt > 1.5)); this.span0 = r.span;
    const hard = loose ? 0 : give && held ? 1 : r.reeling && !take ? smooth(0.12, 0.7, r.fray) : 0; this.mad = damp(this.mad, hard, hard > this.mad ? 26 : 13, dt); this.gold = damp(this.gold, held && take && !loose ? 0.45 + 0.55 * tug.k : 0, 14, dt); this.droop = damp(this.droop, loose ? 2.4 * Math.min(1, this.lash) : !q || held ? 0 : q.mood === 'leap' ? 1.5 : take && !deep ? (tug.k > 0.6 ? 1.7 : 0.5) : 0, loose ? 11 : held ? 16 : 5, dt); this.lashT += dt;
    this.dive = damp(this.dive, q ? Math.max(deep ? smooth(0.8, 2.2, -q.y) : 0, smooth(0.9, 2, this.st.seaAt(tail.x, tail.z) - tail.y)) : 0, 12, dt); const dive = this.dive < 0.004 ? 0 : this.dive; u.uDive.value = dive;
    if (dive) tail = this.sunk.set(lerp(tail.x, tip.x + (tail.x - tip.x) * 0.16, dive), lerp(tail.y, Math.min(tail.y, this.st.seaAt(tip.x, tip.z) - 3), dive), lerp(tail.z, tip.z + (tail.z - tip.z) * 0.16, dive)); // 照着鱼嘴连，绳子会从船这边横到那边去：改成从竿尖底下扎进水里，越深越看不见
    const pull = on && dt > 0 ? (r.len - this.len0) / dt : 0; this.len0 = r.len; this.zip = damp(this.zip, zip ? 1 : 0, zip ? 14 : 6, dt); this.ten = damp(this.ten, !on ? 0.1 : q ? Math.min(0.58, Math.max(this.mad, take && !held ? 0.12 : r.tension, 0.5 * this.zip)) : r.tension, 13, dt); this.slack = damp(this.slack, on ? (Math.max(0, r.len - r.span) + this.droop) * (1 - Math.max(dive, loose ? 0 : this.zip, this.mad, this.tight)) : 0, this.tight > 0.5 ? 30 : dive || zip || held ? 12 : 7, dt); this.tight = Math.max(0, this.tight - 1.6 * dt);
    this.run = damp(this.run, !on ? 0 : q && held && take && !loose ? 1 + clamp(tug.gain / 9, 0, 0.7) : pull < -0.6 && r.reeling && !this.mad ? 1 : this.mad > 0.3 ? 0 : pull > 1.5 || zip ? -1 - 0.8 * this.zip : q && give && !held ? -0.7 : 0, 9, dt); u.uRunP.value = (u.uRunP.value + dt * (this.run > 0 && this.gold > 0.1 ? 4 + 17 * this.stroke : 15 * Math.sign(this.run) * (1 + 2.4 * this.zip))) % (2 * PI); u.uMad.value = this.snapT < 0.4 ? 1 : this.mad; u.uGold.value = this.gold * (1 - this.mad); this.snapT += dt; this.wild *= Math.exp(-5 * dt); this.lit = Math.max(0, this.lit - dt * 2.4);
    u.uTen.value = this.ten; u.uFray.value = damp(u.uFray.value as number, this.snapT < 0.4 ? 1 : on ? r.fray : 0, 16, dt); u.uPluck.value *= Math.exp(-6 * dt); u.uRun.value = this.run; u.uHug.value = this.lit * this.lit;
    // 有了就从竿尖甩出去，没了就飞快地缩回竿尖
    if (on && !this.had) { this.k = 0; this.sig = -1; } this.had = on; this.k = on ? Math.min(1, this.k + dt * 5) : Math.max(0, this.k - dt * 3.4 * this.slow); if (on) this.slow = 1; this.on = this.mesh.visible = this.k > 0.002; this.touched = 0; if (!this.on) { this.off.fill(0); this.vel.fill(0); return; }
    const p = this.p, last = this.last, ex = tip.x - this.tip0.x, ey = tip.y - this.tip0.y, ez = tip.z - this.tip0.z; this.tip0.copy(tip);
    if (on) {
      this.around(s, tip, tail); let sig = r.tail === 'bait' ? 1 : r.tail === 'fish' ? 2 + (s.hooked?.id ?? 0) : 99; for (const v of this.via) { let n = this.idx.get(v.rock); if (n === undefined) this.idx.set(v.rock, (n = this.idx.size)); sig = (sig * 67 + n * 2 + (v.side > 0 ? 1 : 0)) % 1e9; } const L = this.lay(tip, tail), fresh = this.sig < 0, swap = !fresh && sig !== this.sig; this.sig = sig;
      const way = this.slack > 0.2 ? Math.min(0.55, this.slack * 0.14) : 0; let j = 0, at = 0; for (let i = 0; i < NM; i++) {
        const g = i / (NM - 1), d = L * g; while (j < this.np - 1 && d > at + this.pieces[j]!.len) at += this.pieces[j++]!.len; const q = this.pieces[j]!, t = q.len > 1e-4 ? clamp((d - at) / q.len) : 0, o = (nr + i) * 3; let x: number, y: number, z: number;
        if (q.arc) { const a = q.a + q.side * q.arc * t; x = q.cx + Math.cos(a) * q.r; z = q.cz + Math.sin(a) * q.r; y = lerp(q.y0, q.y1, t); this.hug[nr + i] = 1; } else { const w = way * (1 + 1.4 * q.deep) * Math.sin(PI * t) * Math.sin(t * 8 + f.t * 1.5), l = Math.max(0.1, Math.hypot(q.x1 - q.x0, q.z1 - q.z0)); x = lerp(q.x0, q.x1, t) - ((q.z1 - q.z0) / l) * w; z = lerp(q.z0, q.z1, t) + ((q.x1 - q.x0) / l) * w; y = lerp(q.y0, q.y1, t) - q.sag * 4 * t * (1 - t); this.hug[nr + i] = 0; }
        p[o] = x; p[o + 1] = y; p[o + 2] = z; this.uu[nr + i] = g;
      }
      // 走法一变：旧样子与新样子差多少记下来，再用弹簧绷过去
      if (swap) for (let i = 0; i < NM; i++) { const o = (nr + i) * 3, h = i * 3, e = 1 - i / (NM - 1); this.off[h] = last[h]! + ex * e - p[o]!; this.off[h + 1] = last[h + 1]! + ey * e - p[o + 1]!; this.off[h + 2] = last[h + 2]! + ez * e - p[o + 2]!; } if (fresh) { this.off.fill(0); this.vel.fill(0); }
      const n = Math.max(1, Math.ceil(dt * 60)), h = dt / n; for (let c = 0; c < n; c++) for (let i = 0; i < NM * 3; i++) { const x = this.off[i]!, v = this.vel[i]! + (-x * 520 - this.vel[i]! * 30) * h; this.vel[i] = v; this.off[i] = x + v * h; }
      for (let i = 0; i < NM * 3; i++) p[nr * 3 + i]! += this.off[i]!;
      if (this.lashT < 1.4) { const e = this.lash * Math.min(1, this.lashT / 0.07) * Math.exp(-3.6 * this.lashT), l = Math.max(0.1, Math.hypot(tail.x - tip.x, tail.z - tip.z)), nx = -(tail.z - tip.z) / l, nz = (tail.x - tip.x) / l; for (let i = 0; i < NM; i++) { const g = i / (NM - 1), o = (nr + i) * 3, a = e * Math.sin(PI * g), c = Math.sin(g * 15 - this.lashT * 24) * a; p[o] += nx * c * 0.55; p[o + 2] += nz * c * 0.55; p[o + 1] += (c * 0.5 + 0.5 * a) * 0.9; } } // 猛地一松，一道波从竿尖甩到鱼嘴
      // 水面以上：海面隔几个点查一次；快到尾巴才许往水里去（鱼嘴在水下一点）
      let under = false; for (let i = 0; i < NS; i++) { const o = (nr + Math.round((i / (NS - 1)) * (NM - 1))) * 3; this.sea[i] = this.st.seaAt(p[o]!, p[o + 2]!); } for (let i = 0; i < NM; i++) { const g = (i / (NM - 1)) * (NS - 1), a = Math.min(NS - 2, g | 0), sea = lerp(this.sea[a]!, this.sea[a + 1]!, g - a), left = L * (1 - i / (NM - 1)), o = (nr + i) * 3 + 1, k = smooth(0, 1.3, left), lo = lerp(Math.min(tail.y, sea) - 0.05, sea + 0.07, k), raw = p[o]!, e = raw - lo; if (e < 0.6) p[o] = lerp(lo + 0.5 * (e + Math.sqrt(e * e + 0.05 * k)), raw, dive); /* 软着碰水，搭在水面上那一下不折成死角 */ this.bias[nr + i] = this.hug[nr + i] ? 0.55 : 0.3 + 0.45 * smooth(2.5, 0, left); const w = dive ? sea - p[o]! : 0; if (w > 0) { if (!under) { under = true; this.entry.set(p[o - 1]!, sea, p[o + 1]!); } this.hug[nr + i] = -w; this.bias[nr + i] = 0.6 + 2.6 * w; } }
      if (this.k < 1) { const e = smooth(0, 1, this.k); for (let i = 0; i < NM; i++) { const o = (nr + i) * 3; for (let c = 0; c < 3; c++) p[o + c] = lerp(tip.getComponent(c), p[o + c]!, e); } } // 整条往外伸
      for (let i = 0; i < this.np; i++) { const q = this.pieces[i]!; if (!q.arc || this.touched >= this.touch.length) continue; const m = this.touch[this.touched++]!, a = q.a + q.side * Math.min(q.arc, PI) * 0.5; m.ox = Math.cos(a); m.oz = Math.sin(a); m.x = q.cx + m.ox * q.r; m.z = q.cz + m.oz * q.r; m.y = (q.y0 + q.y1) / 2; }
      const f0 = this.pieces[0]!; this.lead.set(f0.x1, f0.y1, f0.z1);
      for (let i = 0; i < NM * 3; i++) last[i] = p[nr * 3 + i]!;
    } else { // 缩回去：样子留着，朝竿尖收，甩着一道波
      const e = Math.pow(this.k, 0.8), w = (0.25 + 1.5 * this.wild) * (1 - this.k); for (let i = 0; i < NM; i++) { const g = i / (NM - 1), h = i * 3, o = (nr + i) * 3, c = Math.sin(g * (this.slow < 1 ? 4.2 : 9) - f.t * (this.slow < 1 ? 17 : 26)) * w * g; last[h]! += ex; last[h + 1]! += ey; last[h + 2]! += ez; p[o] = lerp(tip.x, last[h]!, e) + c * 0.6; p[o + 1] = Math.max(lerp(tip.y, last[h + 1]!, e) + c + w * g * 0.8, 0.1); p[o + 2] = lerp(tip.z, last[h + 2]!, e) - c * 0.4; this.hug[nr + i] = 0; this.uu[nr + i] = g; this.bias[nr + i] = 0.4; } this.lead.set(p[(nr + NM - 1) * 3]!, p[(nr + NM - 1) * 3 + 1]!, p[(nr + NM - 1) * 3 + 2]!);
    }
    u.uAl.value = on ? 1 : smooth(0, 0.35, this.k); for (let i = 0; i < nr; i++) { this.uu[i] = (i - nr) / nr; this.hug[i] = 0; this.bias[i] = 0.06; } this.write(nr + NM);
  }
  private write(n: number) {
    const p = this.p, P = this.pos, T = this.tan, W = this.inf; let l = 0; for (let i = 0; i < n; i++) {
      const o = i * 3, a = Math.max(0, i - 1) * 3, b = Math.min(n - 1, i + 1) * 3; let x = p[b]! - p[o]!, y = p[b + 1]! - p[o + 1]!, z = p[b + 2]! - p[o + 2]!; if (x * (p[o]! - p[a]!) + y * (p[o + 1]! - p[a + 1]!) + z * (p[o + 2]! - p[a + 2]!) >= 0) { x = p[b]! - p[a]!; y = p[b + 1]! - p[a + 1]!; z = p[b + 2]! - p[a + 2]!; } /* 折回去的死角（松绳从竿尖垂下来）只认后一截，不然那儿会横着凸出一块 */ if (i) l += Math.hypot(p[o]! - p[a]!, p[o + 1]! - p[a + 1]!, p[o + 2]! - p[a + 2]!); if (x * x + y * y + z * z < 1e-9) { x = 0; y = -1; z = 0; }
      for (let s = 0; s < 2; s++) { const v = i * 2 + s, j = v * 3, q = v * 4; P[j] = p[o]!; P[j + 1] = p[o + 1]!; P[j + 2] = p[o + 2]!; T[q] = x; T[q + 1] = y; T[q + 2] = z; T[q + 3] = s ? 1 : -1; W[q] = this.uu[i]!; W[q + 1] = l; W[q + 2] = this.hug[i]!; W[q + 3] = this.bias[i]!; }
    }
    this.g.setDrawRange(0, (n - 1) * 6); for (const k of ['position', 'aT', 'aU']) this.g.getAttribute(k).needsUpdate = true;
  }
}
