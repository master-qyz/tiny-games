// 海面这一块的总装：浪墙（近处画在海面里，见 set-sea.ts；远处是这里的一条带子）、第二道浪外头的雾、掀船那一大片白花花的、水花、小银鱼、礁石和内湾。
// 每帧排在最前头：先把浪报给海面，后头摆船、摆鱼才踩得准。只读 Game，不改 show。
// 没有搁浅小船和红烟：正式游戏用这个类，不用 set.ts 的 SeaSet，那两样就根本没造出来。
import * as THREE from 'three';
import type { Stage } from '../../src/game/stage';
import type { FrameInfo } from '../../src/render/engine';
import { damp } from '../../src/core/math';
import { GLSL_LIGHT, fxMaterial, rnd } from '../../src/render/fx/core';
import { LAYER } from '../../src/render/shared';
import { P, WHITE } from '../../ride/splash';
import type { SeaState } from '../api';
import { BAYMAP } from '../chart';
import type { Fx } from '../fx';
import { Rocks } from '../set-rock';
import { FAR, GLASS, NOISE, Surf, WALL } from '../set-sea';
import type { Game } from '../story/game';
import { SilverFish } from './silver';

// ───── 浪墙的带子 ─────
/** 最多几段（头道两段、第二道三段，往后雾里还要添）；沿浪脊分多少格；墙身前后取哪几处（几个浪厚，正的朝湾里）；浪唇从根到顶几行 */
const COUNT = 12, NU = 104, BODY = [2.5, 1.75, 1.25, 0.88, 0.58, 0.3, 0.04, -0.3, -0.8, -1.6], LIP = [0, 0.2, 0.5, 0.78, 1];
/** x 沿浪脊 -1..1（平方着铺：镜头正对着的那一截密，越往两头越疏），y 是墙身的前后位置、浪唇的高低，z 0 墙身 1 浪唇 */
const RV = /* glsl */ `
precision highp float; in float iK; uniform float uTime; uniform sampler2D uFoamT; uniform vec4 uW[${COUNT}], uWB[${COUNT}]; uniform vec2 uBoat; out vec4 vU; out vec4 vK; out vec3 vL; out vec4 vFog; out vec3 vW;
${GLSL_LIGHT}
${NOISE}
void main() {
  vec4 q = uW[int(iK + 0.5)], B = uWB[int(iK + 0.5)]; vec2 f = vec2(-sin(q.z), -cos(q.z)), sd = vec2(f.y, -f.x); float uc = clamp(dot(uCam.xz - q.xy, sd), -B.x, B.x), x = position.x, u = mix(uc, sign(x) * (B.x + 1.7 * B.y), x * x), e = max(abs(u) - B.x, 0.0) / B.y, b = smoothstep(3.5, 6.0, q.w);
  e = exp(-e * e); vec2 p = q.xy + sd * u; float D = distance(p, uCam.xz) / B.y, far = B.z > 0.5 ? smoothstep(${FAR.on}.0, ${FAR.full}.0, D) : 1.0, dim = smoothstep(18.0, 50.0, D) /* 远得只剩几个点高：白边画厚，墙身画亮，不然就是一道黑线 */; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vU = vK = vFog = vec4(0.0); vL = vW = vec3(0.0); if (q.w < 0.1) return; // 近处墙身归海面自己画，这儿只留浪唇
  float n1 = n2_(vec2(u * 0.09 + 3.0, uTime * 0.5)), n3 = n2_(vec2(u * 0.42, uTime * 1.3 + 7.0)), br = smoothstep(0.43, 0.6, textureLod(uFoamT, vec2(u * 0.0105 + uTime * 0.007, uTime * 0.0045), 0.0).b), s = position.y, y, a; vec3 w;
  if (position.z < 0.5) { if (far < 0.01) return; y = q.w * exp(-s * s) * e * (1.0 + 0.1 * (n1 - 0.5)) + 0.12; a = far * smoothstep(2.5, 1.5, s) * smoothstep(-1.6, -0.9, s); w = vec3(p.x + f.x * s * B.y, y, p.y + f.y * s * B.y); w += normalize(uCam - w) * 0.5; vU = vec4(u, s, dim, 0.0); }
  else { vec2 bt = uBoat - q.xy; float gap = max(smoothstep(1.5, 4.6, abs(u - dot(bt, sd))), smoothstep(5.0, 10.0, abs(dot(bt, f)))), r = s, h = q.w * (0.07 + (0.06 + 0.17 * br) * n1 + 0.08 * n3 + 0.05 * far + 0.12 * dim) * mix(1.0, 0.8, b) * gap * e; // 骑在浪头上的船跟前让开一个口子，别把人盖住
    s = -0.2 + 0.08 * (n1 - 0.5) + (0.08 + 0.34 * br) * r * sqrt(r); y = q.w * exp(-min(s, 0.0) * min(s, 0.0)) * e - 0.3 * h + 1.35 * h * (1.0 - (1.0 - r) * (1.0 - r)); w = vec3(p.x + f.x * s * B.y, y, p.y + f.y * s * B.y); a = smoothstep(0.02, 0.2, h) * smoothstep(3.0, 7.0, distance(w, uCam)); vU = vec4(u, r, far, 1.0 + smoothstep(0.34, 0.6, normalize(uCam - w).y)); } // 一过 1 就是浪唇，多出来的是看得有多俯
  a *= smoothstep(0.05, 0.25, e) * (1.0 - smoothstep(1050.0, 1350.0, abs(p.x))); // 第二道浪两头伸进雾里：带子画在雾后头，遮不住，自己淡掉
  vK = vec4(a, b, B.y, br); vL = fxLight(w, 1.3); vFog = fxFog(w); vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`, RF = /* glsl */ `
precision highp float; in vec4 vU; in vec4 vK; in vec3 vL; in vec4 vFog; in vec3 vW; uniform float uTime; uniform sampler2D uFoamT; uniform vec3 uDeep;
uniform vec3 uCam, uSunCol, uSunDir, uSkyAmb;
${NOISE}
${WALL}
void main() {
  vec3 c, white = vec3(0.93, 0.97, 0.98) * vL; float al = vK.x;
  if (vU.w < 0.5) { // 墙身：跟海面近处那一段同一个算法
    vec4 k; float ft = wallAt(vU.x, vU.y, vK.z, vK.y, k), n = texture2D(uFoamT, vec2(vU.x * 0.09, vU.y * vK.z * 0.07 + uTime * 0.2)).r; vec3 Lt = (uSunCol * max(uSunDir.y, 0.05) * 0.318 + uSkyAmb) * 0.9, Lw = mix(Lt, vec3(dot(Lt, vec3(0.3, 0.5, 0.2))), 0.35);
    c = wallTone(uDeep * Lw, ${GLASS} * Lw, k, vU.y, vK.y); c = mix(mix(c, ${GLASS} * Lw * 1.15, vU.z * 0.5 * smoothstep(0.1, 0.5, k.w)), white, max(clamp(smoothstep(0.62, 1.15, ft * (0.55 + 0.9 * n)), 0.0, 1.0) * 0.94, vU.z * 0.9 * smoothstep(0.6, 0.88, k.w))); }
  else { float r = vU.y, x = vU.x, a = n2_(vec2(x * 0.8, r * 2.0 - uTime * 2.3)), b = n2_(vec2(x * 2.6 + 5.0, r * 4.6 - uTime * 4.0)), n = mix(a * 0.6 + b * 0.4, 0.56, vU.z * 0.7); // 浪唇：根上厚、顶上撕碎
    float up = vU.w - 1.0; al *= smoothstep(r * 0.86 - 0.16, r * 0.86 + 0.14, n) * smoothstep(0.12 * up, 0.16 + 0.6 * up, r + (n - 0.5) * 0.7 * up) * (1.0 - 0.3 * r); // 根上扎在水里的那条线得虚掉，越俯着看虚得越多，不然浪顶上贴着一条白纸边
    c = mix(vec3(0.3, 0.88, 0.86) * vL, white, smoothstep(0.16, 0.6, r * 0.8 + n * 0.6)); }
  if (al < 0.01) discard; gl_FragColor = vec4((c * vFog.w + vFog.rgb) * al, al);
}`;
class Ridge {
  private w = Array.from({ length: COUNT }, () => new THREE.Vector4()); /** 半长、浪厚、这一段有没有画进海面 */ private b = Array.from({ length: COUNT }, () => new THREE.Vector4()); readonly boat = { value: new THREE.Vector2() }; readonly mesh: THREE.Mesh; private geo: THREE.InstancedBufferGeometry;
  constructor(st: Stage, private surf: Surf) {
    const g = new THREE.InstancedBufferGeometry(), pos: number[] = [], idx: number[] = []; for (const [rows, z] of [[BODY, 0], [LIP, 1]] as const) for (let j = 0; j < rows.length; j++) for (let i = 0; i <= NU; i++) { if (j && i) { const a = pos.length / 3, d = a - NU - 1; idx.push(d - 1, d, a, d - 1, a, a - 1); } pos.push((i / NU) * 2 - 1, rows[j]!, z); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('iK', new THREE.InstancedBufferAttribute(Float32Array.from({ length: COUNT }, (_, i) => i), 1)); g.setIndex(idx); this.geo = g;
    const m = (this.mesh = new THREE.Mesh(g, fxMaterial(false, false, RV, RF, { uFoamT: surf.foam, uDeep: surf.deep, uW: { value: this.w }, uWB: { value: this.b }, uBoat: this.boat }))); m.frustumCulled = false; m.renderOrder = 38; m.layers.set(LAYER.FX); st.engine.scene.add(m);
  }
  place(s: SeaState) { let n = 0; for (const q of s.swells) { if (!q.wall || n >= COUNT) continue; this.w[n]!.set(q.x, q.z, q.yaw, q.h); this.b[n++]!.set(q.half, q.w, this.surf.near.includes(q) ? 1 : 0, 0); } this.geo.instanceCount = n; this.mesh.visible = n > 0; this.boat.value.set(s.boat.x, s.boat.z); }
}

// ───── 雾 ─────
/** 雾。[x, z] 一路连过去，两头自己淡掉。
 * 头一圈：从第二道浪的东头起，往北绕过东边远岛跟前、家岛背后、西北西边远岛跟前，到第二道浪的西头，岛全挡在外头，只留西南和南边的第二道浪给人看。
 * 第二条：第二道浪外头两百多米，翻过去是什么，先不让看清。哪座岛做好了，就把头一圈在它跟前那几个点往外挪、或者断开 */
export const HAZE: [number, number][][] = [
  [[1500, 900], [1150, 720], [820, 560], [560, 420], [400, 250], [345, 60], [338, -120], [315, -300], [235, -450], [90, -540], [-60, -556], [-180, -500], [-300, -400], [-440, -320], [-590, -240], [-740, -180], [-860, -80], [-940, 80], [-1050, 260], [-1230, 420], [-1420, 540]],
  [[-1700, 740], [-1150, 690], [-760, 660], [-570, 740], [-340, 930], [-60, 1010], [400, 1040], [1000, 1075], [1750, 1110]],
];
const HV = /* glsl */ `
precision highp float; in vec3 aH; out vec3 vH; out vec3 vW; out float vZ;
void main() { vH = aH; vW = position; vec4 v = viewMatrix * vec4(position, 1.0); vZ = -v.z; gl_Position = projectionMatrix * v; }`, HF = /* glsl */ `
precision highp float; in vec3 vH; in vec3 vW; in float vZ; uniform sampler2D uFoamT; uniform float uTime;
${GLSL_LIGHT}
uniform highp sampler2D uSceneDepth; uniform vec2 uRes; uniform float uNear, uFar;
void main() {
  float y = vW.y, u = vH.x, n = texture2D(uFoamT, vec2(u * 0.0016 + uTime * 0.0009, y * 0.0022 + vH.z * 0.4)).b, n2 = texture2D(uFoamT, vec2(u * 0.0052 - uTime * 0.0013, y * 0.0075 + vH.z * 0.7)).b, m = n * 0.65 + n2 * 0.35;
  float top = mix(58.0, 128.0, smoothstep(0.34, 0.66, m)), a = smoothstep(-4.5, 4.0, y + (n2 - 0.5) * 6.0) * (1.0 - smoothstep(top * 0.42, top, y)) * vH.y * smoothstep(6.0, 60.0, vZ); if (a < 0.004) discard; // 顶上一团一团高低不齐，底下贴着水面化开
  float d = texture2D(uSceneDepth, gl_FragCoord.xy / uRes).r; a *= clamp((uNear * uFar / (uFar - d * (uFar - uNear)) - vZ) / 40.0, 0.0, 1.0); // 碰着岛的地方慢慢化进去，不切一刀
  vec3 c = atmosCol(normalize(vW - uCam)) * (1.0 + 0.1 * (m - 0.5) + 0.05 * smoothstep(20.0, 90.0, y)); gl_FragColor = vec4(c, 1.0) * (a * 0.8);
}`;
class Haze {
  readonly mesh: THREE.Mesh;
  constructor(st: Stage, surf: Surf) {
    const pos: number[] = [], aH: number[] = [], idx: number[] = [], ROW = [-3, 2, 8, 24, 52, 88, 132]; for (const line of HAZE) for (const out of [0, 1]) { // 两层，里外错开四十五米：水面是一点一点没进雾里的，不是一刀切
      const c = new THREE.CatmullRomCurve3(line.map(([x, z]) => new THREE.Vector3(x, 0, z))), L = c.getLength(), n = Math.round(L / 42); for (let i = 0; i <= n; i++) { const p = c.getPointAt(i / n), t = c.getTangentAt(i / n), cx = p.x + 40, cz = p.z + 60, sg = Math.sign(-t.z * cx + t.x * cz) || 1, e = Math.min(1, (i / n) * 9, (1 - i / n) * 9), k = pos.length / 3; for (let j = 0; j < ROW.length; j++) { pos.push(p.x - t.z * sg * out * 45, ROW[j]!, p.z + t.x * sg * out * 45); aH.push((i / n) * L, e * e * (3 - 2 * e), out); if (i && j) idx.push(k + j - 1 - ROW.length, k + j - 1, k + j, k + j - 1 - ROW.length, k + j, k + j - ROW.length); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aH', new THREE.Float32BufferAttribute(aH, 3)); g.setIndex(idx); const m = (this.mesh = new THREE.Mesh(g, fxMaterial(false, false, HV, HF, { uFoamT: surf.foam }))); m.frustumCulled = false; m.renderOrder = 20; m.layers.set(LAYER.FX); m.matrixAutoUpdate = false; st.engine.scene.add(m);
  }
}

// ───── 总装 ─────
export class Sea {
  readonly rocks: Rocks; readonly surf: Surf; readonly ridge: Ridge; readonly haze: Haze; readonly fish: SilverFish;
  /** 掀起来以后还在往下掉水珠的那几秒 */ private rain = { t: 9, x: 0, z: 0, r: 1, n: 0 }; private bub = 0;
  constructor(private st: Stage, private g: Game, private fx: Fx) { this.rocks = new Rocks(st, BAYMAP.ROCKS, BAYMAP.REEFS); this.surf = new Surf(st, fx, BAYMAP.REEFS); this.ridge = new Ridge(st, this.surf); this.haze = new Haze(st, this.surf); this.fish = new SilverFish(st); }
  /** 排在 fx.begin 后头、别的画面前头 */
  place(f: FrameInfo) {
    const g = this.g, s = g.sea.s, S = g.show, dt = f.dt; this.surf.place(s, dt); this.ridge.place(s); this.fish.place(S.silver, s.swells, dt); this.rocks.melt.value = S.cam.mode === 'sea' ? 1 : 3; this.rocks.look(s, dt); this.boil(S.boil, dt);
    for (const c of g.cues) switch (c.k) {
      case 'splash': this.splash(c.x, c.z, c.size); break; case 'bang': this.bang(c.x, c.z, c.v); break; case 'gulp': this.gulp(c.x, c.z); break;
      case 'heave': { const q = S.boil, on = q.r > 0.5; this.heave(on ? q.x : s.boat.x, on ? q.z : s.boat.z); } break;
    }
    this.drip(dt);
  }
  /** 东西掉进水里。size 大约是它几米长：一条小鱼 0.4，一筐沙丁 1，船 4 往上 */
  splash(x: number, z: number, size: number) { const fx = this.fx; fx.spray.hit(x, z, size, size > 3 ? { tall: 1.25, n: 26 } : {}); if (size > 3) { fx.spray.toss(x, z, 34, { R: size * 0.35, out: 4.2, up: 7.5, r: 0.2 }); fx.swells.ring(x, z, Math.min(0.6, size * 0.1), 6, 1.5, 1.8); } }
  /** 船撞石头：水从石头根上横着泼开，不往天上窜 */
  private bang(x: number, z: number, v: number) { const sp = this.fx.spray, b = this.g.sea.s.boat, d = Math.hypot(b.x - x, b.z - z) || 1, nx = (b.x - x) / d, nz = (b.z - z) / d, dir = Math.atan2(nz, nx); sp.hit(x + nx * 0.7, z + nz * 0.7, 1.8 + 2.2 * v, { tall: 1.5, vx: nx * 1.5, vz: nz * 1.5 }); sp.toss(x, z, 16 + 20 * v, { out: 4 + 3 * v, up: 3.5 + 4 * v, r: 0.16, dir, arc: 2.6 }); this.fx.swells.ring(x, z, 0.14 + 0.2 * v, 4, 1.1, 1.1); }
  /** 水底下一口叼走：水面只往下一陷、荡开一小圈。没有东西出水 */
  private gulp(x: number, z: number) { const o = this.st.ocean; this.fx.swells.ring(x, z, 0.13, 2.4, 1, 0.8); o.disturb(x, z, 0.8, -0.5); o.foam(x, z, 0.55, 0.4); }
  /** 船底下的水翻白：show.boil 一路往上加，水跟着鼓起来，乱冒泡 */
  private boil(q: { x: number; z: number; r: number; k: number }, dt: number) {
    const B = this.surf.boil, k = damp(B.w, q.r > 0.5 ? q.k : 0, 7, dt); if (q.r > 0.5) { B.x = q.x; B.y = q.z; B.z = q.r; } B.w = k < 0.01 ? 0 : k; if (k < 0.05 || q.r < 0.5) return; const { spray, swells } = this.fx; swells.hold('白花', 'bulge', q.x, q.z, q.r * 0.62, 0.5 * k, dt, 6);
    for (this.bub = Math.min(3, this.bub + dt * 34 * k); this.bub > 1; this.bub--) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * q.r * 0.8, x = q.x + Math.cos(a) * r, z = q.z + Math.sin(a) * r; spray.toss(x, z, 3, { R: 0.4, out: 1.1, up: 1.4 + 2.6 * k * rnd(), r: 0.13 }); this.st.ocean.foam(x, z, 0.9 + rnd(), 0.5 * k); }
  }
  /** 掀起来那一下：一圈水冠往外翻，中间一根水柱直窜上去，跟着噼里啪啦往下掉 */
  private heave(x: number, z: number) {
    const { spray, pops, swells } = this.fx, o = this.st.ocean; spray.hit(x, z, 13, { tall: 1.35, n: 34 }); spray.hit(x, z, 6.5, { tall: 2.7, n: 18, quiet: true }); spray.toss(x, z, 64, { R: 3.2, out: 9, up: 12, r: 0.36, long: 0.05 }); spray.toss(x, z, 48, { R: 1, out: 3, up: 19, r: 0.32, long: 0.06 });
    for (let i = 0; i < 9; i++) { const a = i * 2.4, d = i < 4 ? 0.5 : 2.2 + 0.3 * i; pops.add({ x: x + Math.cos(a) * d, y: 0.8 + (i < 4 ? i * 1.3 : 0.3), z: z + Math.sin(a) * d, kind: P.soft, r0: 1, r1: i < 4 ? 2.6 - i * 0.3 : 2.4, life: 0.7 + 0.05 * i, t0: 0.03 * i, a: WHITE, b: [0.78, 0.96, 1], al: 0.5, vy: i < 4 ? 6.5 - i : 2.2, up: 1.4 }); }
    swells.ring(x, z, 0.75, 8, 1.9, 2.6); swells.ring(x, z, 0.4, 4.5, 2.2, 1.8); for (let i = 0; i < 10; i++) { const a = i * 0.628, d = 3.5 + 2.4 * rnd(); o.foam(x + Math.cos(a) * d, z + Math.sin(a) * d, 2.6, 0.9); } Object.assign(this.rain, { t: 0, x, z, r: Math.max(5, this.surf.boil.z), n: 0 });
  }
  private drip(dt: number) { const q = this.rain; if (q.t > 2.6) return; q.t += dt; if (q.t < 0.5) return; for (q.n += dt * 26 * (1 - q.t / 2.8); q.n > 1; q.n--) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * q.r * 1.1, x = q.x + Math.cos(a) * d, z = q.z + Math.sin(a) * d; this.fx.spray.toss(x, z, 3, { R: 0.1, out: 1, up: 2.2, r: 0.1 }); this.st.ocean.disturb(x, z, 0.5, 0.35); if (rnd() < 0.3) this.st.ocean.foam(x, z, 0.9, 0.5); } }
}
