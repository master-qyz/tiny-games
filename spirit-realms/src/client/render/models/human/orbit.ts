/**
 * 绕身的四件小法器：甲、遁、器，还有坐骑令。
 * 每件在世界里自己飘(drift.ts)，家是一圈绕着人慢慢转的环；人走了它们慢一拍追过来，不跟人的朝向、骨架走。
 * 用到哪件，哪件拖着光飞进身体、闪一下化开；用完从身体里闪一下飞出来，再被弹簧接回环上。
 * 网格挂在人物底下(外发光按人取景)，但顶点全是世界坐标：root 的世界矩阵锁成单位阵。
 */
import * as THREE from 'three';
import { getSpecies } from '../../../../shared/data';
import { ELEMENT_INFO } from '../../../../shared/data/elements';
import type { AnimState, OrbitView } from '../../../contract';
import type { GearModel } from '../gear';
import { beamColor, beamMat, beamMesh, BEAM_GOLD } from '../../glow';
import { atlas, charms, EDGE_UV, GOLD_UV, inkUv, type Charm } from '../gear/orbit-ink';
import { Drift, TRAIL } from './drift';
import { BEATS, beatOf, FLY, riseY } from './rise';
import flashUrl from './orbit-flash.png';

const V = THREE.Vector3, { smoothstep: smooth, clamp, lerp } = THREE.MathUtils;
type Vec = THREE.Vector3;
type Mode = OrbitView['mode'];
export interface Level { k: number; up: boolean }
export type Levels = Record<Exclude<Charm, 'core'>, Level>;
export function orbitLimit(mode: Mode, nearest: number[], id: number, distance: number): Mode {
  return distance > 30 ? 'off' : mode === 'all' && !nearest.includes(id) ? 'relic' : mode;
}
export function nearestThree(players: Iterable<{ id: number; d: number }>) {
  const a = [];
  for (const p of players) if (p.d <= 30) a.push(p);
  return a.sort((x, y) => x.d - y.d || x.id - y.id).slice(0, 3).map(x => x.id);
}
export function orbitMode(s: AnimState): Mode {
  return !s.orbit || s.downed || s.anim === 'swim' || s.anim === 'dead' || s.anim === 'sleep' ? 'off' : s.orbit.mode;
}

/** 环：转一圈约 14 秒；离人中轴多远；各件平时多高 */
const TURN = .45, RADIUS = 1.12, HIGH = [1.55, 1.3, 1.42, 1.26];
/** 环朝镜头一侧压低、背镜头一侧抬高：转到人和镜头之间时从胯边过，不盖住后背和头 */
const TILT = .34;
/** 立绘里不转，分在人两边 */
const POSE = [[1, 1.52], [-1.02, 1.6], [-.98, .92], [.98, .86]];
/** 凝甲的进度走到几成时法器正好飞到：先飞进身体、闪一下，甲才从光里化开(human.ts 照它错开) */
export const ARRIVE = .66;
/** 飞进身体要多久(坐骑令自己计时)；飞出来那一段拖尾亮多久 */
const FUSE = .3, BURST = .7;

interface Flash { t: number; dur: number; kind: 'in' | 'out' | 'pop'; at: Vec; /** 跟着身上哪儿走；空着就留在原地 */ on?: Charm; size: number; spin: number; col: THREE.Color }
/** 一件法器：飘着、正飞进去、在身上 */
class Item extends Drift {
  state: 'free' | 'in' | 'body' = 'free'; t = 9; k = 0; from = new V(); push = new V();
  color = new THREE.Color(); cold = false; flash = 0; size = 1; light = 1; clock: number; /** 这回闪多大：四件一起变身时只有甲闪得大，免得叠成一片白 */ big = 1; home = new V(); last = new V(); fresh = true; /** 上回是从身体里甩出来的 */ thrown = false;
  constructor(readonly i: number) { super([1, .84, 1.12, .74][i]); this.clock = i * 2.3; }
  /** 冷却时缩小变暗，好了闪一下 */
  mood(dt: number, cd: boolean, quiet: number) {
    this.clock += dt * (cd ? .4 : 1); this.t += dt; this.flash = this.cold && !cd ? 1 : Math.max(0, this.flash - dt * 3.8); this.cold = cd;
    this.size = (cd ? .7 : 1 + .23 * this.flash) * (1 - .35 * quiet); this.light = (cd ? .4 : 1 + this.flash) * (1 - .5 * quiet);
  }
}

const vertexShader = `
attribute vec3 aOffset; attribute vec4 aLight; varying vec2 vUv; varying vec4 vLight; varying float vNear;
uniform vec3 uMid;
void main(){
  vec4 p = modelViewMatrix * vec4(position, 1.);
  p.xyz += aOffset;
  vLight = aLight; vLight.a *= smoothstep(.72, 1.45, -p.z);
  vUv = uv;
  vNear = 1. - smoothstep(1.2, 1.75, distance(position, uMid));
  gl_Position = projectionMatrix * p;
}`;
/** uv.x：0~1 图集里的法器；1~2 闪光贴图；2~3 拖尾；3~4 软光斑 */
const fragment = (beam: boolean) => `
uniform sampler2D uTex, uFlash; varying vec2 vUv; varying vec4 vLight; varying float vNear;
void main(){
  vec2 w = fwidth(vUv), q = fract(vUv); vec3 ink = texture2D(uTex, vUv).rgb; float spark = texture2D(uFlash, q).r, kind = floor(vUv.x + .0001), k = vLight.a, small = 0.;
  if(kind < 1.){
    small = smoothstep(.005, .024, length(w)); vec2 d = .68 * w;
    float edge = max(max(texture2D(uTex, vUv + vec2(d.x, 0.)).g, texture2D(uTex, vUv - vec2(d.x, 0.)).g), max(texture2D(uTex, vUv + vec2(0., d.y)).g, texture2D(uTex, vUv - vec2(0., d.y)).g));
    ink.g = max(ink.g, edge * small * .72);
  } else if(kind < 2.) ink = vec3(spark * .85, smoothstep(.45, .95, spark), 0.);
  else if(kind < 3.){ float y = abs(q.y * 2. - 1.), f = 1. - q.x; ink = vec3(exp(-y * y * 4.5) * (1. - smoothstep(.75, 1., y)) * .95, exp(-y * y * 46.) * f, 0.); }
  else { float r = length(q * 2. - 1.); ink = vec3(pow(max(0., 1. - r), 2.2) * .8, 0., 0.); }
  float rim = min(1., mix(1.15, 2.85, small) * ink.g), gold = kind < 1. ? min(1., mix(1.15, 2.4, small) * ink.b) : 0.;
  float a = max(mix(kind < 1. ? .55 : 1., 1.1, small) * ink.r, max(rim, gold));
  if(a * k < .008) discard;
  ${beam ? `float b = k * vNear * ((kind < 1. ? .175 : .3) * ink.r + .64 * ink.g + ink.b);
  if(b < .004) discard;
  gl_FragColor = vec4(mix(vLight.rgb, ${BEAM_GOLD}, gold) * b, gold * b);` : `
  vec3 c = mix(vLight.rgb * mix(kind < 1. ? .64 : 1.05, .31, small), vec3(1.36), (kind < 1. ? .76 : .92) * rim);
  c = mix(c, vec3(1.42, .79, .18), gold);
  gl_FragColor = vec4(c * min(1.6, .5 + .62 * k), min(1., a * k));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`}
}`;
/** 闪光贴图四格：星芒、光环、向心旋流、四散碎光。全场共用一张 */
const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true;
let burst: THREE.Texture | null = null;
const flashTex = { get value() {
  if (!burst) { burst = blank; if (typeof Image !== 'undefined') new THREE.TextureLoader().load(flashUrl, t => { t.flipY = false; t.colorSpace = THREE.NoColorSpace; burst = t; }); }
  return burst;
} };
const CELLS = { star: [0, 0], ring: [1, 0], swirl: [0, 1], bits: [1, 1] };

const MAX = 760, D = 12;
const foot = new V(), foot0 = new V(), mid = new V(), pt = new V(), pq = new V(), eye = new V(), head = new V(), body = new V(), dir = new V(), home0 = new V(), away = new V(), tint = new THREE.Color();
export class Orbit {
  readonly items = charms.map((_, i) => new Item(i));
  readonly root = new THREE.Group();
  /** 刚融进去、刚飞出来时身上亮几成，什么颜色：外发光与身体受光照它走 */ flare = 0; readonly tint = new THREE.Color(1, 1, 1);
  /** 有一件融进身体了，k=身上亮几成 */ onFuse?: (c: THREE.Color, k: number) => void;
  private data = new THREE.InterleavedBuffer(new Float32Array(MAX * 4 * D), D).setUsage(THREE.DynamicDrawUsage);
  private geo = new THREE.BufferGeometry(); private tex = { value: blank as THREE.Texture };
  private mid = { value: new V() };
  private flashes: Flash[] = []; private origin = new V(); private vel = new V(); private spin = Math.random() * 6.28; private quiet = 0; private known = false; private rode = 9; private sit = 0; private mount?: string;
  private n = 0; private light = 1; private col = new THREE.Color(); private size = 1;
  constructor() {
    const geo = this.geo, idx = [];
    for (let i = 0; i < MAX * 4; i += 4) idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    geo.setIndex(idx);
    for (const [k, size, offset] of [['position', 3, 0], ['aOffset', 3, 3], ['uv', 2, 6], ['aLight', 4, 8]] as const) geo.setAttribute(k, new THREE.InterleavedBufferAttribute(this.data, size, offset));
    const mat = (beam: boolean) => new THREE.ShaderMaterial({ uniforms: { uTex: this.tex, uFlash: flashTex, uMid: this.mid }, vertexShader, fragmentShader: fragment(beam), transparent: true, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false });
    const m = new THREE.Mesh(geo, mat(false)); m.frustumCulled = false; m.renderOrder = 2.4;
    this.root.name = 'orbit'; this.root.userData.orbit = this; this.root.add(m, beamMesh(m, beamMat(mat(true)))); this.root.matrixWorldAutoUpdate = false; this.root.visible = false;
  }
  /** 换了灵兽：重画图集、改颜色，飘着的位置不动 */
  dress(gear: (sl: Charm) => GearModel | undefined, mount?: string) {
    if (this.tex.value !== blank) this.tex.value.dispose(); this.mount = mount && getSpecies(mount) ? mount : undefined; this.tex.value = atlas(gear, this.mount);
    for (const q of this.items) { const g = gear(charms[q.i]), c = g?.shell?.u.uBeam.value ?? g?.pieces[0]?.inst.soul?.uBeam.value; q.color.copy(c ?? beamColor(this.mount && q.i === 3 ? ELEMENT_INFO[getSpecies(this.mount)!.element].color : '#ffbf55')); }
  }
  /** 人不见了(隐身、下水、倒地)：收走，再出现时直接就位 */
  reset() { this.root.visible = false; this.known = false; this.flashes.length = 0; this.flare = 0; }

  // ───────── 画 ─────────
  private vertex(p: Vec, x: number, y: number, z: number, u: number, v: number, k: number) {
    if (this.n >= MAX * 4 * D) return; const b = this.data.array, c = this.col; let n = this.n;
    b[n++] = p.x; b[n++] = p.y; b[n++] = p.z; b[n++] = x; b[n++] = y; b[n++] = z;
    b[n++] = u; b[n++] = v; b[n++] = c.r; b[n++] = c.g; b[n++] = c.b; b[n++] = k * this.light; this.n = n;
  }
  /** 对着镜头的方片。a=转角；z=往镜头挪多少；u0、v0、w=在贴图里的位置 */
  private card(p: Vec, rx: number, ry: number, a: number, z: number, u0: number, v0: number, w: number, k: number) {
    const c = Math.cos(a), s = Math.sin(a);
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) this.vertex(p, x * rx * c - y * ry * s, x * rx * s + y * ry * c, z, u0 + (x + 1) / 2 * w, v0 + (1 - y) / 2 * w, k);
  }
  /** 法器本体：四瓣合成一片，带一圈细光环 */
  private emblem(q: Item, r: number, tilt: number, k: number) {
    const uv = (x: number, y: number) => inkUv(q.i, x * .97, y * .97), c = Math.cos(tilt), s = Math.sin(tilt);
    this.card(q.p, r * 1.9, r * 1.9, 0, -.02, 3, 0, 1, .42 * k);
    for (const sx of [-1, 1]) for (const [x, y] of [[0, -1], [sx, -1], [sx, 1], [0, 1]]) { const [u, v] = uv(x, y), X = x * r, Y = y * r; this.vertex(q.p, X * c - Y * s, X * s + Y * c, -.16 * Math.abs(X), u, v, k); }
    const R = r * 1.27, a = tilt * .6 + .12, ca = Math.cos(a), sa = Math.sin(a), ring = (j: number, w: number, dy: number, uv: readonly number[], g: number) => {
      const t = j * Math.PI / 14 + q.clock * .22, x = Math.cos(t) * (R + w) - Math.sin(t) * dy, y = Math.sin(t) * (R + w) * .7 + Math.cos(t) * dy; this.vertex(q.p, x * ca - y * sa, x * sa + y * ca, Math.sin(t) * R * .6, uv[0], uv[1], k * g); };
    for (let j = 0; j < 28; j++) { const g = (n: number) => .36 + .4 * Math.cos(n * .67); ring(j, -.0022 * this.size, 0, EDGE_UV, g(j)); ring(j, .0022 * this.size, 0, EDGE_UV, g(j)); ring(j + 1, .0022 * this.size, 0, EDGE_UV, g(j + 1)); ring(j + 1, -.0022 * this.size, 0, EDGE_UV, g(j + 1)); if (!(j % 7)) { const h = .07 * R; ring(j, -h, 0, GOLD_UV, 1); ring(j, 0, h * 1.4, GOLD_UV, 1); ring(j, h, 0, GOLD_UV, 1); ring(j, 0, -h * 1.4, GOLD_UV, 1); } }
  }
  /** 拖尾：照着走过的路铺一条光带，头宽尾尖 */
  private ribbon(q: Item, view: THREE.Matrix4, wide: number, k: number, len: number) {
    const N = Math.min(TRAIL - 1, len), P = q.path; let px = 0, py = 1; pt.copy(q.p); eye.copy(pt).applyMatrix4(view);
    for (let j = 0; j < N; j++) {
      pq.fromArray(P, j * 3); dir.copy(pq).applyMatrix4(view); let dx = eye.x - dir.x, dy = eye.y - dir.y; const l = Math.hypot(dx, dy); let sx = px, sy = py; if (l > 1e-4) { sx = -dy / l; sy = dx / l; if (sx * px + sy * py < 0) { sx = -sx; sy = -sy; } }
      const f0 = j / N, f1 = (j + 1) / N, w0 = wide * (1 - f0) ** .8, w1 = wide * (1 - f1) ** .8, a0 = k * (1 - f0) ** 1.4, a1 = k * (1 - f1) ** 1.4;
      this.vertex(pt, -px * w0, -py * w0, 0, 2 + f0 * .998, 0, a0); this.vertex(pt, px * w0, py * w0, 0, 2 + f0 * .998, 1, a0); this.vertex(pq, sx * w1, sy * w1, 0, 2 + f1 * .998, 1, a1); this.vertex(pq, -sx * w1, -sy * w1, 0, 2 + f1 * .998, 0, a1);
      px = sx; py = sy; pt.copy(pq); eye.copy(dir);
    }
  }
  private blaze(f: Flash) {
    const u = f.t / f.dur, R = f.size * this.size, out = 1 - (1 - u) ** 3, cell = (c: number[], r: number, a: number, k: number) => k > .01 && this.card(f.at, r, r, a, .42 * this.size, 1 + c[0] * .5, c[1] * .5, .4999, k);
    this.col.copy(f.col); this.light = 1; const gold = tint.setRGB(1, .8, .36);
    // 星芒一下打到最亮，三成时间里就退；吸进去的向里旋着收，飞出来的往外散
    cell(CELLS.star, R * (.42 + .6 * out), f.spin, 1.35 * (1 - smooth(u, .08, .5)));
    if (f.kind === 'in') cell(CELLS.swirl, R * (1.25 - .95 * smooth(u, 0, .7)), f.spin - 2.6 * u, 1.3 * (1 - smooth(u, .4, .8)));
    else cell(CELLS.bits, R * (.35 + 1.15 * out), f.spin * .5, 1.3 * (1 - smooth(u, .35, 1)));
    this.col.lerp(gold, .75); cell(CELLS.ring, R * (.35 + (f.kind === 'in' ? .8 : 1) * out), f.spin * 2, 1.15 * (1 - smooth(u, .3, 1)));
  }

  // ───────── 每帧 ─────────
  private spark(kind: Flash['kind'], at: Vec, on: Charm | undefined, size: number, col: THREE.Color) {
    this.flashes.push({ t: 0, dur: kind === 'in' ? .42 : .46, kind, at: at.clone(), on, size, spin: Math.random() * 6.28, col: col.clone() }); if (this.flashes.length > 8) this.flashes.shift();
    if (kind !== 'pop') { this.flare = 1; this.tint.copy(col); if (kind === 'in') this.onFuse?.(col, size < .8 ? .12 : .34); }
  }
  /**
   * anchor 给出某一位融进身体的落点(世界坐标)。rise 是变身动作的秒数(没在变身给 null)。
   * 骑着、刚下来：人快得法器追不上，不飞，原地闪一下、身上闪一下就到位。
   */
  update(dt: number, s: AnimState, face: Vec, gear: (sl: Charm) => GearModel | undefined, levels: Levels, anchor: (s: Charm, v: Vec) => Vec, rise: number | null, fade: number) {
    const mode = orbitMode(s), o = s.orbit, cam = o?.camera, parent = this.root.parent!, riding = !!s.ride; this.n = 0;
    parent.updateWorldMatrix(true, false); const m = parent.matrixWorld.elements, scale = this.size = Math.max(.01, Math.hypot(m[0], m[1], m[2]));
    this.rode = riding ? 0 : this.rode + dt; this.quiet += (+(!!o?.quiet || s.anim === 'work' || !!s.cast?.tool) - this.quiet) * (1 - Math.exp(-dt * 6));
    foot.setFromMatrixPosition(parent.matrixWorld); const jump = !this.known || foot.distanceTo(this.origin) > 24; if (jump) this.origin.copy(foot); foot0.copy(this.origin); this.origin.copy(foot);
    if (dt > 0) this.vel.subVectors(foot, foot0).divideScalar(dt); mid.copy(foot); mid.y += 1.05 * scale; this.mid.value.copy(mid); const quick = this.rode < .6;
    // 准星与脸：法器转到它们前面就整件淡下去，不挖缺口
    const focal = cam?.projectionMatrix.elements[5] ?? 0; head.copy(face);
    let aimX = 0, aimY = 0; if (o?.cursor) { aimX = (2 * o.cursor[0] - innerWidth) / innerHeight; aimY = 1 - 2 * o.cursor[1] / innerHeight; }
    const view = cam?.matrixWorldInverse; let depth = 1, far = 0; if (cam && view) { head.applyMatrix4(view); depth = Math.max(.1, -head.z); far = smooth(depth, 2.8, 4.6); }
    // 环朝镜头那侧是哪边
    let tx = 0, tz = 0; if (cam) { const e = cam.matrixWorld.elements; tx = e[12] - foot.x; tz = e[14] - foot.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; this.spin += TURN * dt; }
    const air = rise === null ? 0 : riseY(rise), /* 骑着时环放大、降到坐骑身侧 */ sit = this.sit += (+riding - this.sit) * (1 - Math.exp(-dt * 4)), R = RADIUS * scale * (1 - .16 * this.quiet + .45 * sit), low = .72 * sit * scale;
    for (const q of this.items) {
      const sl = charms[q.i], g = gear(sl), have = sl === 'core' ? !!this.mount : !!g; if (!have) { q.fresh = true; continue; }
      q.mood(dt, sl !== 'core' && (o?.cd?.[sl]?.[0] ?? 0) > 0, this.quiet);
      // 家：环上的一点，自己再悠悠地浮
      const t = q.clock, i = q.i; if (cam) { const a = this.spin + i * Math.PI / 2 + .16 * Math.sin(t * .43 + i), r = R * (1 + .1 * Math.sin(t * .37 + i * 1.7)), cx = Math.cos(a), cz = Math.sin(a), near = cx * tx + cz * tz; q.home.set(foot.x + cx * r, foot.y + scale * (HIGH[i] + (1 - this.quiet) * .11 * Math.sin(t * (.9 + .13 * i)) + .25 * this.quiet - TILT * near) + .5 * air - low, foot.z + cz * r); }
      else q.home.set(foot.x + POSE[i][0] * scale, foot.y + scale * (POSE[i][1] + .05 * Math.sin(t * 1.1)), foot.z - .12 * scale);
      const anew = jump || q.fresh; if (anew) { q.last.copy(q.home); q.place(q.home); q.state = 'free'; q.t = 9; q.fresh = false; } home0.copy(q.last); q.last.copy(q.home);
      // 该不该在身上
      const lv = sl === 'core' ? null : levels[sl], want = rise !== null || (lv ? lv.up : riding); let k = lv?.k ?? 0;
      if (rise !== null && rise < BEATS[3] + FLY) { const beat = sl === 'armor' ? 1 : sl === 'relic' || sl === 'core' ? 3 : beatOf(g!.wing ? ({ back: 1.4, head: 1.7, hips: .95, board: 0, feet: 0 })[g!.wing.style] : 0); k = smooth(rise, BEATS[0] - .16, BEATS[beat] + FLY * .62); } else if (rise !== null) k = 1; else if (lv) k = Math.min(1, k / ARRIVE);
      else if (sl === 'core') k = q.state === 'in' ? Math.min(1, q.t / FUSE) : +(q.state === 'body');
      const to = sl === 'relic' ? 'armor' : sl, seat = () => sl === 'core' && riding ? body.copy(foot).setY(foot.y - .1 * scale) : anchor(to, body);
      if (want && q.state === 'free') q.big = sl === 'core' && riding ? 1.7 : rise !== null ? sl === 'armor' ? 1.15 : .62 : 1;
      if (want && q.state === 'free') {
        if (anew) { q.state = 'body'; q.t = 9; q.place(seat()); }
        else if (quick || sl === 'core' && riding) { this.spark('pop', q.p, undefined, .55, q.color); q.state = 'body'; q.t = 9; q.place(seat()); this.spark('in', q.p, to, q.big, q.color); }
        else if (k < 1 || dt === 0) { q.state = 'in'; q.t = 0; q.from.copy(q.p); q.push.copy(q.v); }
        else { q.state = 'body'; q.t = 0; seat(); q.p.copy(body); this.spark('in', body, to, q.big, q.color); }
      } else if (!want && q.state !== 'free') {
        // 从身体里弹出来：带着人的速度，往画面左右、离家近的那侧斜着往上甩(往深处飞看不见拖尾)，冲过了环再被弹簧收回来，划一道弧
        if (q.state === 'body') { seat(); this.spark('out', body, to, q.big, q.color); q.place(body); q.thrown = true; away.subVectors(q.home, body); away.y = 0; away.multiplyScalar(2.5 / (away.length() || 1));
          if (cam) { const side = away.x * tz - away.z * tx || i - 1.5, k = 8.5 * Math.sign(side); away.x += tz * k; away.z -= tx * k; } else away.multiplyScalar(3);
          q.v.copy(this.vel).addScaledVector(away, scale); q.v.y += 3 * scale; q.t = 0; }
        q.state = 'free';
      }
      if (q.state === 'free') q.chase(dt, home0, q.home, foot0, foot, scale, q.thrown ? lerp(.22, 1, smooth(q.t, .06, .5)) : 1);
      else {
        pt.copy(q.p); seat();
        if (q.state === 'in') {
          // 先顺着原来的势头滑一点，再越来越快地扎进来，路上带一点弧
          const e = k ** 2.1, slip = k * (1 - k) ** 2 * FUSE * 1.6, bow = Math.sin(Math.PI * k) * (1 - .45 * k) * .85; away.subVectors(body, q.from); const l = Math.min(1.4, away.length());
          q.p.lerpVectors(q.from, body, e).addScaledVector(q.push, slip); const w = bow * .5 * Math.max(1, 1.25 * scale / (away.length() || 1)) * (i & 1 ? 1 : -1); q.p.x -= away.z * w; q.p.z += away.x * w; q.p.y += bow * .42 * l;
          if (dt > 0) q.v.subVectors(q.p, pt).divideScalar(dt); if (k >= 1) { q.state = 'body'; q.t = 0; q.p.copy(body); this.spark('in', body, to, q.big, q.color); /* 器在身前展开的地方也亮一下 */ if (sl === 'relic' && rise === null) this.spark('pop', anchor(sl, pt), undefined, .5, q.color); }
        } else { q.p.copy(body); q.v.copy(this.vel); }
        q.mark(dt, pt);
      }
      if (mode === 'off' || mode === 'relic' && sl !== 'relic') continue;
      // ── 画这一件 ──
      this.col.copy(q.color); this.light = fade; const speed = q.v.length(), fly = q.state === 'in' ? smooth(q.t, 0, .05) : q.state === 'body' ? 1 - smooth(q.t, .02, .24) : 1 - smooth(q.t, .3, BURST), cruise = q.state === 'free' ? .8 * smooth(speed, 1.4, 6) * (1 - .6 * this.quiet) : 0;
      if (view && Math.max(fly, cruise) > .01) this.ribbon(q, view, scale * lerp(.07, .17, fly), Math.max(1.35 * fly, cruise), fly > .05 ? TRAIL : 13);
      if (q.state === 'body') continue;
      const grow = q.state === 'in' ? lerp(1, .62, k * k) : smooth(q.t, 0, .16); let r = .121 * q.size * scale * grow; this.light = fade * q.light * (q.state === 'in' ? 1 + .6 * k : 1);
      if (view) { eye.copy(q.p).applyMatrix4(view); const z = -eye.z; r *= lerp(1, 1.94 * clamp(z / depth, .7, 1.24), far); /* 从人身前挡过去时让一让 */ if (z < depth && q.state === 'free') { const f = z / depth; this.light *= lerp(.35, 1, smooth(Math.hypot(eye.x - head.x * f, (eye.y - head.y * f) * .8), .2 * scale, .42 * scale)); } if (z > .1 && q.state === 'free') this.light *= lerp(.16, 1, smooth(Math.hypot(eye.x * focal / z - aimX, eye.y * focal / z - aimY), .06, .17)); }
      if (this.light > .01 && r > .002) this.emblem(q, r, .15 * Math.sin(t * .8 + i) + clamp((q.v.x * tz - q.v.z * tx) * .045, -.5, .5), 1);
    }
    // 闪光
    this.known = true; this.flare = Math.max(0, this.flare - dt / .38);
    for (let i = this.flashes.length - 1; i >= 0; i--) { const f = this.flashes[i]; if (f.t >= f.dur) { this.flashes.splice(i, 1); continue; } if (f.on) { if (f.on === 'core') { if (riding) f.at.copy(foot).setY(foot.y - .1 * scale); else anchor('core', f.at); } else anchor(f.on, f.at); } if (mode !== 'off') this.blaze(f); f.t += dt; }
    this.root.visible = !!this.n; this.geo.setDrawRange(0, this.n / D * 1.5);
    if (this.n) { this.data.clearUpdateRanges(); this.data.addUpdateRange(0, this.n); this.data.needsUpdate = true; }
  }
  dispose() { this.root.removeFromParent(); this.geo.dispose(); if (this.tex.value !== blank) this.tex.value.dispose(); for (const m of this.root.children) ((m as THREE.Mesh).material as THREE.Material).dispose(); }
}
