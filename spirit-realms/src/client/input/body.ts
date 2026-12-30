/** 角色运动学（本地预测）。碰撞与地面判定与服务器共用 shared/physics，另加坡度限制、贴地、顶头、游泳、滑翔、骑乘、崖边刹车与各种强制位移。 */
import { PLAYER } from '../../shared/constants';
import { ashore, groundAt, pushOut, type Col, type ColliderSet } from '../../shared/physics';
import { angDiff, clamp, lerp } from '../../shared/math';
import type { Terrain } from '../../shared/terrain';
import type { MoveAnim } from '../../shared/protocol';
import { RIDE, type RideDef, rideMul } from '../../shared/ride';

export interface Intent {
  airStep?: boolean; stepOn?: boolean;
  /** 期望水平方向（世界坐标，长度 0..1） */ mx: number; mz: number; run: boolean; jumpHeld: boolean;
  /** 移速倍率（0=不能移动） */ mul: number; /** 可滑翔 */ feather: boolean; /** 体力可用 */ breath: boolean;
  /** 面朝角度；缺省朝移动方向 */ face?: number; dead?: boolean; /** 身不由己（恐惧、魅惑）：再怎么往外冲也不算自己要跳 */ led?: boolean;
  /** 骑着（已坐稳）：快慢、跳高、离地、滑翔都照坐骑的来 */ ride?: RideDef;
}
const R = PLAYER.radius, H = PLAYER.height, SUB = 1 / 60, CLIMB = 1.15, STEEP = 1.4, SINK = 1.12, SWIM_AT = 1.15;
/** 泅水时够得着的台面：高出水面不到 0.3 米的浮冰、木台都能翻上去；否则结冰渡水时人会被自己的冰面压在底下 */
const CLAMBER = SINK + 0.3;
const COYOTE = 0.13, BUFFER = 0.16, HOP = 6.6;
/** 崖边刹车：脚尖前探多远 / 朝外到这个程度算正对着虚空 / 顶住多久才迈出去 / 顶过之后放行多久 */
const TOE = 0.3, FACING = 0.6, LEAN = 0.55, PASS = 0.45;
export class Body {
  x = 0; y = 0; z = 0; vx = 0; vy = 0; vz = 0; rot = 0;
  grounded = true; swimming = false; gliding = false; sliding = 0; airT = 0; anim: MoveAnim = 'idle'; speed = 0;
  /** 台阶/校正造成的视觉偏移，逐帧衰减到 0 */
  ox = 0; oy = 0; oz = 0;
  gravity = PLAYER.gravity;
  /** 本帧刚落地的下落速度（供镜头/音效） */ landed = 0; jumped = false;
  private acc = 0; private coyote = 0; private buffer = 0; private hops = 0; private peak = 0; private base = 0; private jumpT = 0; private waterT = 0; private featherT = 0; private soar = 0; private boosted = false;
  /** 自己跳起来或滑翔着：可以越过岛缘 */ private free = false; private lean = 0; private pass = 0; /** 顶够时朝着哪边：松手或转向就收回放行 */ private px = 0; private pz = 0; /** 正被岛缘拦着 */ curbed = false;
  private dash: { vx: number; vz: number; t: number; /** 对岸接得住，飞越缺口 */ over?: boolean } | null = null; private knock: { vx: number; vz: number; t: number } | null = null; private ballistic = false; private rx = 0; private rz = 0; private stuck = false; private out = 0;
  constructor(public t: Terrain, public cols: ColliderSet) {}
  set(x: number, y: number, z: number, smooth = false) {
    if (smooth) { const c = (v: number) => clamp(v, -4, 4); this.ox = c(this.ox + this.x - x); this.oy = c(this.oy + this.y - y); this.oz = c(this.oz + this.z - z); } else this.ox = this.oy = this.oz = 0;
    this.x = x; this.y = y; this.z = z; if (!smooth) { this.vx = this.vy = this.vz = 0; this.dash = this.knock = null; this.ballistic = false; this.boosted = false; this.soar = this.hops = 0; this.sliding = 0; this.free = false; this.lean = this.pass = 0; } this.base = y;
  }
  get dashing() { return !!this.dash; }
  /** 收住：没走完的冲刺、击退与地上的余速一并停下(变身那一刻站定)；空中照旧按惯性落 */
  halt() { this.dash = this.knock = null; if (this.grounded || this.swimming) this.vx = this.vz = 0; }
  pressJump() { this.buffer = BUFFER; }
  impulse(kind: 'boost' | 'dash' | 'launch' | 'knock' | 'blink', x: number, y: number, z: number, time: number, glide = 0, hop = false) {
    if (kind === 'boost') { if (this.grounded || this.swimming || this.sheer(this.x, this.z)) return; this.boosted = true; this.vy = Math.max(this.vy, y); this.jumpT = 0.65; this.peak = 99; this.soar = glide; return; }
    // 服务器按它所知的位置裁过一遍；本地走得更靠前，再按脚下位置裁一遍，落点不出岛缘
    const air = kind === 'launch' ? 2 * y / this.gravity : 1, { k } = glide > 0 ? { k: 1 } : ashore(this.t, this.cols, this.x, this.z, this.y, x * air, z * air, hop || kind === 'blink'); x *= k; z *= k;
    if (kind === 'blink') { this.set(this.x + x, this.y + y, this.z + z); this.grounded = false; return; }
    if (kind === 'dash') { const t = Math.max(0.05, time); this.dash = { vx: x / t, vz: z / t, t, over: hop }; this.gliding = false; if (this.vy > 0) this.vy *= 0.3; return; }
    if (kind === 'knock') { const t = Math.max(0.08, time); this.knock = { vx: x / t, vz: z / t, t }; return; }
    this.dash = null; this.vx = x; this.vy = Math.max(y, 0.1); this.vz = z; this.grounded = false; this.coyote = 0; this.ballistic = true; this.airT = 0; this.jumpT = 0.2; this.hops = 0; this.featherT = glide; this.peak = 99; this.free = hop || glide > 0;
  }
  update(dt: number, i: Intent) {
    this.landed = 0; this.jumped = false; this.acc += dt; let n = 0; while (this.acc > 1e-4 && n++ < 8) { const h = Math.min(SUB, this.acc); this.acc -= h; this.step(h, i); }
    const k = Math.exp(-14 * dt); this.ox *= k; this.oy *= k; this.oz *= k; if (Math.abs(this.ox) + Math.abs(this.oy) + Math.abs(this.oz) < 1e-3) this.ox = this.oy = this.oz = 0;
  }
  /** 这一步按哪只坐骑走；离地多高 */ private ride: RideDef | undefined; private hov = 0;
  /** 站得住的高度：浮、飞、游的坐骑悬在地面或水面之上 */
  private floor(x: number, z: number, y: number, step = PLAYER.step) { const g = this.ground(x, z, y, step); return !this.hov || g < -1e5 ? g : Math.max(g, this.t.water ?? -1e6) + this.hov; }
  private void(h: number) { return this.t.void !== null && h <= this.t.void; }
  ground(x: number, z: number, y: number, step = PLAYER.step) { const g = groundAt(this.t, this.cols, x, z, y, step); return this.void(g) ? -1e6 : g; }
  /** 脚下是虚空（桥、平台上不算） */
  private sheer(x: number, z: number) { return this.void(this.t.height(x, z)) && this.ground(x, z, this.y) < -1e5; }
  /** 供求坡度用的高度：虚空不是坡，采到虚空时按脚下高度算，否则站在浮岛边沿的平地上会被当成陡坡推下去 */
  private rim(x: number, z: number, cx: number, cz: number) { const h = this.t.height(x, z); return this.void(h) ? this.t.height(cx, cz) : h; }
  /** 地形梯度（上坡方向） */
  private grad(x: number, z: number): [number, number, number] { const e = 0.55, gx = (this.rim(x + e, z, x, z) - this.rim(x - e, z, x, z)) / (2 * e), gz = (this.rim(x, z + e, x, z) - this.rim(x, z - e, x, z)) / (2 * e), l = Math.hypot(gx, gz); G[0] = l > 1e-5 ? gx / l : 0; G[1] = l > 1e-5 ? gz / l : 0; G[2] = l; return G; }

  private step(dt: number, i: Intent) {
    const wt = this.t.water, live = !i.dead && i.mul > 0.01, r = this.ride = i.dead ? undefined : i.ride, hov = this.hov = r?.hover ?? 0, off = !!r && !this.grounded && this.sheer(this.x, this.z), light = i.feather || this.featherT > 0 || this.soar > 0 && !this.sheer(this.x, this.z), feather = light || (!!r?.glide && !off);   // 坐骑的滑翔离了岸就不管用：暂时飞不到别的岛
    if (this.grounded || this.swimming || i.dead || i.stepOn === false) this.soar = 0; else this.soar -= dt;
    this.featherT -= dt; this.buffer -= dt; this.jumpT -= dt; this.waterT -= dt; this.pass -= dt; if (this.grounded || this.swimming) this.boosted = this.free = false;
    // ── 水平期望 ──
    const il = Math.min(1, Math.hypot(i.mx, i.mz)); if (this.pass > 0 && (il <= 0.5 || i.mx * this.px + i.mz * this.pz < il * 0.7)) this.pass = 0;
    const g0 = this.ground(this.x, this.z, this.y), depth = wt === null || g0 < -1e5 ? 0 : wt - g0;
    let max = (i.run ? PLAYER.sprint : PLAYER.walk) * i.mul; if (this.swimming) max = PLAYER.swim * (i.run ? 1.5 : 1) * Math.max(0.6, i.mul); else if (this.gliding) max = PLAYER.glideSpeed * Math.max(0.7, i.mul); else if (this.grounded && depth > 0.25) max *= 1 - 0.38 * clamp(depth / SWIM_AT, 0, 1);
    if (r) max = PLAYER.sprint * rideMul(i.mul) * (off ? Math.min(1, 1 / r.jump) : lerp(r.speed, r.water, clamp(depth / SWIM_AT, 0, 1)) * (this.gliding ? RIDE.glide : 1));   // 离岸后横着走得出的距离与徒手一跳相当
    let tx = live ? i.mx * max : 0, tz = live ? i.mz * max : 0;
    if (this.gliding && il < 0.1) { tx = Math.sin(this.rot) * max * 0.62; tz = Math.cos(this.rot) * max * 0.62; }
    const a = this.gliding ? 13 : this.swimming ? 14 : this.grounded ? (il > 0.05 ? 62 : 48) : this.ballistic ? (il > 0.05 ? 9 : 0) : il > 0.05 ? 26 : 5;
    if (r && !this.ballistic) this.rein(tx, tz, dt, r, off); else { const ax = tx - this.vx, az = tz - this.vz, al = Math.hypot(ax, az), am = a * dt; if (al <= am || al < 1e-5) { this.vx = tx; this.vz = tz; } else { this.vx += ax / al * am; this.vz += az / al * am; } }
    let hx = this.vx, hz = this.vz;
    if (this.dash) { hx = this.dash.vx; hz = this.dash.vz; if ((this.dash.t -= dt) <= 0) { this.dash = null; const l = Math.hypot(hx, hz) || 1, k = Math.min(l, il > 0.1 ? max : 2.5) / l; this.vx = hx * k; this.vz = hz * k; } }
    if (this.knock) { hx = hx * 0.35 + this.knock.vx; hz = hz * 0.35 + this.knock.vz; if ((this.knock.t -= dt) <= 0) this.knock = null; }
    // ── 陡坡滑落 ──
    if (this.grounded && !this.dash && Math.abs(this.y - hov - this.t.height(this.x, this.z)) < 0.05) { const s = this.grad(this.x, this.z); if (s[2] > STEEP) { this.sliding += dt; const v = Math.min(6, 2 + this.sliding * 8); hx = hx * 0.4 - s[0] * v; hz = hz * 0.4 - s[1] * v; } else this.sliding = 0; } else if (!this.grounded) this.sliding = 0;
    // ── 起跳：土狼时间 + 预输入；轻身时可空中踏云一次 ──
    if (this.grounded || this.swimming) this.coyote = COYOTE; else this.coyote -= dt;
    if (live && this.buffer > 0 && !this.dash) {
      if (this.coyote > 0 && (this.sliding === 0 || this.sliding > 0.7)) { this.vy = (this.swimming ? 7 : PLAYER.jump) * (r?.jump ?? 1); this.base = this.y; this.peak = this.y + this.vy * this.vy / 2 / this.gravity; this.begin(); this.waterT = 0.35; this.hops = 0; }
      else if (i.airStep && !this.hops && this.airT > .15 && this.vy < 4 && !this.sheer(this.x, this.z)) { this.hops = 1; this.vy = HOP; this.begin(); }
      else if (light && !this.hops && this.airT > 0.12 && !this.gliding && this.vy < 4) { const v = this.peak > 90 ? HOP : Math.min(HOP, Math.sqrt(Math.max(0, 2 * this.gravity * (this.base + 2.6 - this.y)))); this.hops = 1; if (v > 1.5) { this.vy = v; this.begin(); } }
    }
    // ── 竖直 ──
    const oy = this.y; this.gliding = false;
    if (this.swimming) { this.vy += ((wt! - SINK - this.y) * 26 - this.vy * 7) * dt; }
    else if (!this.grounded) {
      this.vy -= this.gravity * (this.vy > 0 && !i.jumpHeld && this.jumpT < 0 && !this.ballistic ? 1.5 : 1) * dt; this.airT += dt;
      if (feather && !i.dead) { if ((i.jumpHeld || this.soar > 0) && (i.breath || r) && this.vy < 1 && this.airT > 0.18) { this.gliding = this.free = true; this.vy = Math.max(this.vy, this.vy + ((r && !light ? this.gravity / 9 - RIDE.sink : -PLAYER.glideFall) - this.vy) * Math.min(1, dt * 9)); } else if (light) this.vy = Math.max(this.vy, -7.5); }
      this.vy = Math.max(this.vy, -32);
    } else this.vy = 0;
    // ── 水平推进 ──
    if (this.dash?.over && this.vy < 0 && this.sheer(this.x, this.z)) this.vy = 0;   // 冲过缺口时不往下掉
    this.curbed = false; this.slide(hx * dt, hz * dt); if (this.curbed && !this.dash && !this.knock && il > 0.5 && !i.led && this.out >= FACING) { if ((this.lean += dt) >= LEAN) { this.lean = 0; this.pass = PASS; this.px = i.mx / il; this.pz = i.mz / il; } } else if (this.pass <= 0) this.lean = Math.max(0, this.lean - dt * (il > 0.5 ? 1 : 4));
    const halt = this.curbed && this.stuck; const y1 = this.y + this.vy * dt;
    if (this.vy > 0) { const c = this.ceiling(this.x, this.z, this.y, y1); if (c < y1) { this.y = Math.max(this.y, c); this.vy = 0; } else this.y = y1; } else this.y = y1;
    // ── 落地 / 贴地 / 入水 ──
    if (this.swimming && this.vy < 3) { const up = this.ground(this.x, this.z, this.y, CLAMBER); if (up > this.y + PLAYER.step && up > wt! - SWIM_AT) { this.lift(up - this.y, 0.05); this.y = up; this.vy = 0; this.swimming = false; this.grounded = true; this.base = up; this.airT = 0; } }
    const g = this.floor(this.x, this.z, Math.max(oy, this.y), this.grounded || this.vy <= 0 ? PLAYER.step : 0.1), was = this.grounded, fall = this.vy, wet = wt !== null && !hov && g < wt - SWIM_AT && g > -1e5;   // 岛外没有水
    if (wet && this.y <= wt! - SINK + (this.swimming ? 0.5 : 0.05) && this.waterT <= 0) { if (!this.swimming) { this.swimming = true; if (fall < -5) this.landed = -fall; this.vy *= 0.35; this.ballistic = false; } this.grounded = false; this.airT = 0; }
    else {
      this.swimming = false;
      if (this.y <= g + 1e-3 && this.vy <= 0.01) { if (hov && was) this.lift(g - this.y, 0.02); this.y = g; this.grounded = true; if (!was) { this.landed = -fall; } this.vy = 0; this.airT = 0; this.ballistic = false; this.base = g; }
      else if (was && this.vy <= 0 && this.y - g < (this.dash ? 1.15 : 0.62)) { this.lift(g - this.y, hov ? 0.02 : 0.3); this.y = g; }
      else { if (was && this.vy <= 0) { this.base = this.y; this.peak = this.y; this.vy = Math.max(this.vy, -1); } this.grounded = false; }
    }
    if (this.y < -400) this.y = -400;
    // ── 朝向与动作 ──
    const sp = this.speed = halt ? 0 : this.knock ? Math.hypot(this.vx, this.vz) : Math.hypot(hx, hz), want = this.dash && sp > 2 ? Math.atan2(hx, hz) : i.face ?? (r && sp > 1.5 ? Math.atan2(this.vx, this.vz) : il > 0.05 && live ? Math.atan2(i.mx, i.mz) : this.rot); if (!i.dead) this.rot += angDiff(this.rot, want) * (1 - Math.exp(-(i.face !== undefined || this.dash ? 24 : this.gliding ? 5 : 13) * dt)); this.rot = Math.atan2(Math.sin(this.rot), Math.cos(this.rot));
    this.anim = this.dash ? 'dodge' : this.swimming ? 'swim' : this.gliding ? 'glide' : this.grounded ? (sp > 5.9 * Math.max(0.6, i.mul) && (i.run || r) ? 'run' : sp > 0.4 ? 'walk' : 'idle') : this.vy > 0.5 ? 'jump' : this.airT > 0.12 || this.vy < -3 ? 'fall' : this.anim === 'jump' ? 'jump' : 'walk';
    if (!this.grounded && !this.gliding && !this.swimming && !this.dash && this.anim === 'walk' && this.airT > 0.12) this.anim = 'fall';
  }
  /** 骑乘的手感：起步略沉、越跑越开；转向时速度拐着弯跟过去，急弯掉些速，掉头先刹住 */
  private rein(tx: number, tz: number, dt: number, r: RideDef, off: boolean) {
    const k = r.gait === 'heavy' ? 0.8 : 1, air = this.grounded || this.swimming ? 1 : 0.55, t = Math.hypot(tx, tz); let v = Math.hypot(this.vx, this.vz), h = v > 0.1 ? Math.atan2(this.vx, this.vz) : t > 0.05 ? Math.atan2(tx, tz) : this.rot, goal = t;
    if (t > 0.05) { const d = angDiff(h, Math.atan2(tx, tz)), a = Math.abs(d); if (v < 1.5) h += d; else if (a > 2.2) goal = 0; else { h += Math.sign(d) * Math.min(a, (7.5 - 3 * Math.min(1, v / 14)) * k * air * dt); goal = t * (1 - 0.3 * Math.min(1, a / 1.57)); } }
    v = v < goal ? Math.min(goal, v + (15 + 13 * Math.min(1, v / 6)) * k * air * dt) : Math.max(goal, v - (off ? 90 : t > 0.05 && goal > 0 ? 18 : 34 * air) * dt); this.vx = Math.sin(h) * v; this.vz = Math.cos(h) * v;
  }
  private begin() { this.free = true; this.grounded = false; this.swimming = false; this.coyote = 0; this.buffer = 0; this.airT = 0; this.jumpT = 0.09; this.jumped = true; this.ballistic = false; }
  /** 台阶高差转为视觉偏移，画面平滑上下 */
  private lift(d: number, min: number) { if (Math.abs(d) > min) this.oy = clamp(this.oy - d, -1.2, 1.2); }
  /** 水平位移：分段推进，处理墙体、台阶、过陡地形与世界边界 */
  private slide(dx: number, dz: number) {
    const len = Math.hypot(dx, dz); if (len < 1e-7) { const o = pushOut(this.cols, this.x, this.z, this.y, R, H, this.swimming ? CLAMBER : PLAYER.step); if (o.hit && Math.hypot(o.x - this.x, o.z - this.z) < 1 && !this.over(o.x, o.z)) { this.x = o.x; this.z = o.z; } return; }
    const n = Math.ceil(len / 0.28), lim = this.t.half - 1; dx /= n; dz /= n;
    for (let k = 0; k < n; k++) {
      if (!this.curb(dx, dz)) { this.vx = this.vz = 0; this.stuck = true; break; } dx = this.rx; dz = this.rz; this.stuck = false;
      if (!this.tryStep(dx, dz)) {   // 去掉上坡分量后沿坡脚滑动
        const g = this.grad(this.x + dx, this.z + dz), d = dx * g[0] + dz * g[1]; this.rx = dx - g[0] * Math.max(0, d); this.rz = dz - g[1] * Math.max(0, d);
        const go = (a: number, b: number) => this.curb(a, b) && this.tryStep(this.rx, this.rz); if (!go(this.rx, this.rz) && !go(dx, 0) && !go(0, dz)) { this.vx *= 0.4; this.vz *= 0.4; break; }
      }
    }
    this.x = clamp(this.x, -lim, lim); this.z = clamp(this.z, -lim, lim);
  }
  /** 此刻可以越过岛缘：跳着、滑翔着、顶够了、冲向对岸；挨了击退、闪避途中一律不行 */
  private get loose() { return !this.boosted && !this.knock && (this.dash ? !!this.dash.over : this.free || this.pass > 0); }
  /** 被墙体、构件挤到岛外去 */
  private over(x: number, z: number) { return this.t.void !== null && !this.loose && this.sheer(x, z) && !this.sheer(this.x, this.z); }
  /** 崖边刹车：自己跳出去、滑翔、顶够了时放行；否则这一步若踏空，正对着外面就站住，斜着走就沿岸边滑（写进 rx/rz）。站住时返回 false */
  private curb(dx: number, dz: number): boolean {
    this.rx = dx; this.rz = dz; const l = Math.hypot(dx, dz); if (this.t.void === null || l < 1e-7 || this.loose) return true;   // 秘境没有虚空
    const a = Math.atan2(dx, dz), off = (r: number, q: number) => { const s = Math.sin(r), c = Math.cos(r); return this.sheer(this.x + s * (q + TOE), this.z + c * (q + TOE)) || this.sheer(this.x + s * q, this.z + c * q); }; if (!off(a, l) || this.sheer(this.x, this.z)) return true;
    this.curbed = true; this.out = this.outward(dx / l, dz / l); if (this.out < FACING) for (const t of ASIDE) { const q = l * Math.cos(t); if (!off(a + t, q)) { this.rx = Math.sin(a + t) * q; this.rz = Math.cos(a + t) * q; return true; } } return false;
  }
  /** (ux,uz) 朝外的程度：1 正对虚空，-1 正对岛内 */
  private outward(ux: number, uz: number) { let nx = 0, nz = 0; for (let i = 0; i < 16; i++) { const s = Math.sin(i * Math.PI / 8), c = Math.cos(i * Math.PI / 8); if (this.sheer(this.x + s * 1.5, this.z + c * 1.5)) { nx += s; nz += c; } } const l = Math.hypot(nx, nz); return l > 1e-3 ? (nx * ux + nz * uz) / l : 1; }
  private tryStep(dx: number, dz: number): boolean {
    const step = this.grounded && this.onRamp() ? 0.85 : this.swimming ? CLAMBER : this.grounded ? PLAYER.step : 0.32, o = pushOut(this.cols, this.x + dx, this.z + dz, this.y, R, H, step), nx = o.x, nz = o.z, mv = Math.hypot(nx - this.x, nz - this.z); if (mv > 1.2 || (o.hit && this.over(nx, nz))) return false;
    const th = this.t.height(nx, nz), rise = th - this.y + (this.grounded ? this.hov : 0);   // 悬着走也按脚下的坡度算，不会贴着绝壁飘上去
    if (!this.void(th) && rise > 0.02) { // 地形高过脚底：仅允许可行走坡度，水中允许上岸
      const s = this.grad(nx, nz)[2], cap = this.swimming ? 0.7 : Math.max(0.03, mv * CLIMB * 1.25) + (this.grounded ? 0.05 : 0.02); if ((s > CLIMB && rise > (this.swimming ? 0.9 : 0.05)) || (rise > cap && s > CLIMB) || rise > 1.4) return false;
    }
    this.x = nx; this.z = nz; if (this.grounded || rise > 0) { const g = this.floor(nx, nz, this.y); if (g > this.y) { if (this.grounded) this.lift(g - this.y, this.hov ? 0.02 : mv * 1.7 + 0.05); this.y = g; } } return true;
  }
  /** 站在楼梯上：楼梯很陡，身体半径会先碰到上层楼板边缘，需放宽台阶高度才能走上去 */
  private onRamp(): boolean { RAMP.on = false; RAMP.x = this.x; RAMP.z = this.z; RAMP.y = this.y; this.cols.query(this.x, this.z, 0.1, rampTest); return RAMP.on; }
  private ceiling(x: number, z: number, y0: number, y1: number): number { CEIL.v = 1e9; CEIL.x = x; CEIL.z = z; CEIL.y = y0; CEIL.y1 = y1; this.cols.query(x, z, R, ceilTest); return CEIL.v; }
}
const ASIDE = [0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.35, -1.35];
const G: [number, number, number] = [0, 0, 0], CEIL = { v: 1e9, x: 0, z: 0, y: 0, y1: 0 };
const ceilTest = (c: Col) => { if (c.t !== 'box' || c.y0 < CEIL.y + 1 || CEIL.y1 + H < c.y0 || Math.abs(CEIL.x - c.x) > c.hx + 0.2 || Math.abs(CEIL.z - c.z) > c.hz + 0.2) return; const v = c.y0 - H - 0.01; if (v < CEIL.v) CEIL.v = v; };
const RAMP = { on: false, x: 0, y: 0, z: 0 };
const rampTest = (c: Col) => { if (c.t === 'box' && c.ramp !== undefined && Math.abs(RAMP.x - c.x) <= c.hx + 0.12 && Math.abs(RAMP.z - c.z) <= c.hz + 0.12 && RAMP.y > c.y0 + 0.2 && RAMP.y <= c.y1 + 0.1) RAMP.on = true; };
