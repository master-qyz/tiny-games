// 鲯鳅、鲨鱼，以及它们掀起来的水。沙丁群在 fishes-shoal.ts，贴水的影子与落点圈在 fishes-marks.ts，每种脾气每档花色在 fishes-coat.ts，抢食开锅在 fishes-boil.ts。只读规则的状态。
// 平时只是水下一团影子；上了钩看得见身形，但整条是深海蓝的剪影；到它自己的时候才亮出花色。要冲了、在喘、要顶上来，一直都看得出：只藏花色，不藏脾气。
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, smooth, wrapPi } from '../src/core/math';
import type { Stage } from '../src/game/stage';
import { SPECIES_MAP } from '../src/data/species';
import type { FishPose, FishView } from '../src/render/api';
import type { FrameInfo } from '../src/render/engine';
import { createFish } from '../src/render/fish/index';
import { TEX } from '../src/render/fx/atlas';
import { ORI } from '../src/render/fx/parts';
import { U } from '../src/render/shared';
import { AQUA, GOLD, HOT, KEEP, P, PINK, TOP, Vee, WHITE, clock, dress, rnd, row, rr, type C3, type Skin } from '../ride/splash';
import type { FishState, Kind, RevealHow, SeaEvent, SeaState } from './api';
import { Boil } from './fishes-boil';
import { COAT_HUE, Hide, LOOK, tintOf } from './fishes-coat';
import { HUE, M, Marks, SHAPE, TRAIL } from './fishes-marks';
import { ragged } from './hull-water';
import { Wakes } from './wakes';
import { Shoal } from './fishes-shoal';
import type { Fx } from './fx';
import type { HullView } from './hull';
import { K, MAHI, MAKO } from './map';
import { G as RULE } from './spec';

const EDGE = new THREE.Vector3(1, 1, 1), RICH = new THREE.Vector3(1.5, 1.05, 0.25), FLASH = new THREE.Vector3(1.6, 1.7, 1.75), /** 剪影的描边：在天上、在水里 */ DARK_AIR = new THREE.Vector3(0.5, 0.86, 1.05), DARK_SEA = new THREE.Vector3(0.05, 0.2, 0.32), PALE: C3 = [0.62, 0.95, 1];
/** 画面右、画面里各是世界哪边 */ const RX = Math.cos(K), RZ = -Math.sin(K), IX = -Math.sin(K), IZ = -Math.cos(K);
/** 揭晓的钟点照 spec 的 show（真实秒，慢动作里也照走）。这里只定怎么亮：四档花色从头走到尾各要几秒；星辰的星点从第几秒到第几秒一颗颗亮齐；滑头装普通货几秒、一抖几秒（加起来就是 show.fool） */
const SHOW = RULE.show, LEN = [0.13, 0.46, 0.42, 0.34], STARS = [0.45, 0.98] as const, SHAM = SHOW.fool * 0.55, SHAKE = SHOW.fool - SHAM;
/** 滑头整张表往后推几秒；一条鱼从报揭晓到亮全要几秒 */
const late = (d: Doll) => (d.how === 'trick' && d.real > 0 ? SHOW.fool : 0), full = (d: Doll) => late(d) + SHOW.open[d.real as 0];

/** 上一刻画成什么样：在哪、朝哪、多大、每秒挪多少；p r s 是还没化掉的差，rate 为化得多快；t* 是上一刻「该画成的样子」 */
interface Trail { live: boolean; key: string; at: THREE.Vector3; q: THREE.Quaternion; L: number; v: THREE.Vector3; p: THREE.Vector3; r: THREE.Quaternion; s: number; rate: number; tp: THREE.Vector3; tv: THREE.Vector3; tq: THREE.Quaternion; st: number; /** 上一帧刚判过一次突变：这一帧的「该在哪」还没有可信的速度，先不判 */ hot: boolean }
const trail = (): Trail => ({ live: false, key: '', at: new THREE.Vector3(), q: new THREE.Quaternion(), L: 1, v: new THREE.Vector3(), p: new THREE.Vector3(), r: new THREE.Quaternion(), s: 0, rate: 12, tp: new THREE.Vector3(), tv: new THREE.Vector3(), tq: new THREE.Quaternion(), st: 1, hot: false });
/** 身姿：各动作只定目标，再一起平滑过去，动作之间就有余势。lift 抬高几成体长；plow 掀多大的水，tail 尾后水柱；jaw 张嘴；fin 立鳍 0..1；red 发怒；fold 见 pose() */
interface Gait { lift: number; pitch: number; roll: number; yaw: number; st: number; plow: number; tail: number; jaw: number; fin: number; red: number; lit: number; /** 肚皮翻亮 */ bel: number; /** 花纹亮几成、暗几成 */ lamp: number; dull: number; /** 鳍耷拉几成 */ sag: number; /** 身子往哪边软软地弯 */ sway: number }
const gait = (): Gait => ({ lift: 0, pitch: 0, roll: 0, yaw: 0, st: 1, plow: 0, tail: 0, jaw: 0.05, fin: 0, red: 0, lit: 0, bel: 0, lamp: 0, dull: 0, sag: 0, sway: 0 }), REST = gait(), KEYS = Object.keys(gait()) as (keyof Gait)[];
interface Doll {
  v: FishView; kind: Kind; big: boolean; len: number; skin: Skin; /** 颜色与花纹 */ hide: Hide | null; /** 张嘴、鳃、鼓、收鳍：每帧在动作之后改收鳍那一格 */ mo: THREE.Vector4 | null; m: Trail; o: Gait; f: FishPose; of: FishState | null; id: number;
  /** 沉浮：0 在深处看不见，1 浮上来了 */ up: number; /** 翻白的程度，跟动作模块里那份同一个式子 */ limp: number; /** 转得多快 */ turn: number; yaw0: number; /** 离水多久 */ flown: number; /** 出水帘的钟 */ vt: number; wt: number; n4: number; /** 吞了一大口：身子一鼓 */ gulp: number; /** 被拽歪时往哪边倒：总把肚皮亮给镜头 */ lean: number; /** 退场：收进舱里 / 被吞掉，已过多久 */ out: 'box' | 'eat' | null; outT: number; from: THREE.Vector3; fromL: number; vk: number; /** 喘气那一口的上一拍 */ pb: number; /** 沉在水下几成；沉下去那处的漩已过多久、在哪；尾巴摆到哪 */ under: number; sinkT: number; sx: number; sz: number; wag: number; /** 从水底顶上来那一下的余势 */ breach: number; /** 歪过一半，已经报过信了 */ tipped: boolean; ht: number; /** 起步蹿那一下的余势；喘气、憋劲的相位；眼里的亮点、嘴边晃的钩子还剩几成 */ kick: number; gasp: number; coil: number; wink: number; wob: number; /** 尾巴梢抽一下 */ flick: number; /** 没劲时往哪边横过来：把身子侧面亮给镜头 */ turnTo: number;
  /** 真身现出来几成（0 只有水下那团影子）；影子的尾巴摆多大、吓得多厉害、深几成 */ vis: number; amp: number; jolt: number; deep: number;
  /** 花色亮到身长几成、刚亮的那截从哪儿起、还闪多亮、此刻穿的是哪档皮、真的是哪档、上一帧画的是哪档；揭晓过了几秒（负数是还没有）、怎么揭的、从哪儿接着亮、走到第几步；水下那一闪、身上甩出的光点 */ front: number; lo: number; flash: number; coat: number; real: number; worn: number; rv: number; how: RevealHow; rv0: number; step: number; glint: number; mote: number; /** 剪影的描边退了几成 */ lit: number; /** 起跳了、鼻尖还没出水：等着炸开的水花多大 */ exit: number; /** 举着时让开石头：往画面右挪了几米 */ du: number; /** 跳到高处把身子横过来几成 */ broad: number;
  /** 提起来那一刻在哪、最后头朝画面哪边 */ hx: number; hy: number; hz: number; side: number;
  readonly body: THREE.Vector3; readonly mouth: THREE.Vector3; readonly nose: THREE.Vector3; readonly tail: THREE.Vector3; readonly dir: THREE.Vector3;
}
const ID = new THREE.Quaternion(), TA = new THREE.Vector3(), TB = new THREE.Vector3(), TQ = new THREE.Quaternion(), TR = new THREE.Quaternion(), V = new THREE.Vector3(), AX = new THREE.Vector3(), AY = new THREE.Vector3(), AZ = new THREE.Vector3(), R = row();

export class FishesView {
  /** 绳子尾巴该连到哪儿（世界坐标）：鱼嘴、饵的嘴、小船上那只手 */ readonly tail = new THREE.Vector3();
  /** 小船上那人两手正中（世界坐标）：主控把 set.skiff.grip 接过来，绳子就正好拴在他手里；没接时按规则位置估一个 */ mate: THREE.Vector3 | null = null;
  private dolls: Doll[] = []; private marks: Marks; private shoal: Shoal; private boil: Boil; private vee: Vee; private wakes: Wakes; private g = gait();
  /** 世界走了多久、真实走了多久 */ private dw = 0; private dr = 0; /** 绳尾换了东西时，还差多少没顺过去 */ private slip = new THREE.Vector3(); private tailKey = 'none'; private tailWas = new THREE.Vector3(); private tailV = new THREE.Vector3();
  /** 此刻的主角（钩上那条、扑上来那条）：界面拿它画出来的鼻尖尾梢摆体力条 */ get star() { return this.lead; }
  /** 举在手里的是哪条、手离船心多远、举了多久 */ private held: Doll | null = null; private heldT = 0; /** 举着时头朝画面哪边：到手那一刻它朝哪边就哪边 */ private side = 1; private grip = new THREE.Vector3(0, 2.2, 0); /** 鱼认的那只手：手一帧之内换了地方，鱼也得慢慢跟过去 */ private grab = new THREE.Vector3(0, 2.2, 0); private hookId = 0; private eater: Doll | null = null; private lead: Doll | null = null; /** 落点圈亮几成、在哪、多大、填了几成、锁定几成 */ private rg = { k: 0, x: 0, z: 0, r: 3.5, fill: 0, lock: 0 }; /** 揭晓时映在海面上的光：最多三处，钉在原地慢慢淡掉 */ private glows = Array.from({ length: 3 }, () => ({ x: 0, z: 0, t: 9, T: 1, r: 1, star: 0, tint: 0, seed: 0, from: 0, of: null as Doll | null })); private glowN = 0;
  constructor(private st: Stage, private fx: Fx) { this.marks = new Marks(st.engine); this.wakes = new Wakes(st.engine, TRAIL); this.shoal = new Shoal(st, fx, this.marks); this.boil = new Boil(st, fx, this.marks, this.wakes); ragged(fx.pops); this.vee = new Vee(st.engine.scene, st.seaAt); }
  /** 先把鱼都做好，玩的时候不卡 */
  warm() { if (this.dolls.length) return; for (let i = 0; i < MAHI.length; i++) this.make('mahi', 3.3); this.make('mahi', 5.6, true); for (let i = 0; i < MAKO.length; i++) this.make('mako', 5.2); }
  reset() { for (const d of this.dolls) this.free(d); for (const g of this.glows) { g.t = 9; g.of = null; } this.rg.k = 0; this.shoal.reset(); this.boil.reset(); this.wakes.reset(); this.vee.step(false, 0, 0, 0, 1, 0, 0); this.gloom = 0; this.spouts.length = 0; for (const n of this.path) n.t = -9; this.held = this.eater = this.lead = null; this.tailKey = 'none'; this.slip.set(0, 0, 0); this.hookId = 0; }
  private make(kind: 'mahi' | 'mako', len: number, big = false): Doll {
    const sp = SPECIES_MAP.get(kind)!, v = createFish({ id: sp.id, tier: sp.tier, clan: sp.clan, look: { ...sp.look, ...LOOK[kind] } }, len, { detail: 2, seed: 3 + this.dolls.length }), skin = dress(v.object); let mo: THREE.Vector4 | null = null, hide: Hide | null = null;
    v.object.traverse((o) => { const q = o as THREE.Mesh; o.castShadow = o.frustumCulled = false; if (q.customDepthMaterial) { const fake = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: '', fragmentShader: '' }, u = (n: string) => (fake.uniforms[n]?.value as THREE.Vector4 | undefined) ?? null; q.customDepthMaterial.onBeforeCompile(fake as unknown as THREE.WebGLProgramParametersWithUniforms, null!); mo = u('uMo'); hide = new Hide(q.material as THREE.Material, skin.line, kind, u('uNe'), u('uNeC'), u('uGlowA')); hide.step(kind === 'mako' ? 'plain' : 'high', 0, 0, true); } }); // 影子由水面上的记号画：落在正下方才看得出它在哪儿，跟着太阳斜过去的反倒骗人
    v.object.visible = false; this.st.engine.scene.add(v.object); const z = () => new THREE.Vector3(), d: Doll = { v, kind, big, len, skin, hide, mo, m: trail(), o: gait(), f: { speed: 0, turn: 0 }, of: null, id: 0, up: 0, limp: 0, turn: 0, yaw0: 0, flown: 0, vt: 0, wt: 0, n4: 0, gulp: 0, lean: 1, out: null, outT: 0, from: z(), fromL: 1, vk: 0, pb: 0, under: 0, sinkT: 9, sx: 0, sz: 0, wag: rnd() * 6, breach: 0, tipped: false, ht: 0, kick: 0, gasp: 0, coil: 0, wink: 0, wob: 0, flick: 0, turnTo: 0, vis: 0, amp: 0.1, jolt: 0, deep: 1, front: 0, lo: 0, flash: 0, coat: 0, real: 0, worn: 0, rv: -1, how: 'hoist', rv0: 0, step: 0, glint: 0, mote: 0, lit: 0, exit: 0, du: 0, broad: 0, hx: 0, hy: 0, hz: 0, side: 1, body: z(), mouth: z(), nose: z(), tail: z(), dir: z() };
    this.dolls.push(d); return d;
  }
  private free(d: Doll) { d.v.object.visible = false; d.m.live = false; d.m.p.set(0, 0, 0); d.m.r.identity(); d.m.s = 0; d.out = null; d.of = null; d.up = d.limp = d.flown = d.gulp = d.vk = d.under = d.breach = d.kick = d.wob = d.flick = d.vis = d.jolt = d.front = d.lo = d.flash = d.glint = d.lit = d.exit = d.du = d.broad = 0; d.rv = -1; d.sinkT = 9; d.tipped = false; Object.assign(d.o, gait()); }
  /** 规则里的那条鱼由谁演：头一回见就挑一条合适的 */
  private cast(q: FishState): Doll { let d = this.dolls.find((x) => x.id === q.id); if (!d) { d = this.dolls.find((x) => !x.id && x.kind === q.kind && x.big === q.big) ?? this.dolls.find((x) => !x.id && x.kind === q.kind) ?? this.make(q.kind as 'mahi', q.draw, q.big); d.id = q.id; } return d; }

  // ───── 摆 ─────
  /** 所有的鱼都从这儿摆上去。key 是它此刻在做什么：一换，就从上一刻的位置、朝向、大小出发，把差的那一截在约五分之一秒里化掉。规则怎么换状态，画面都不会一帧之内跳到别处、掉个头 */
  private put(d: Doll, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, size: number, st: number, key: string, rate = 12) {
    const o = d.v.object, m = d.m, dw = this.dw; o.rotation.set(pitch, yaw, roll, 'YXZ'); TA.set(x, y, z); TQ.copy(o.quaternion);
    if (m.live) {
      const e = Math.exp(-m.rate * this.dr); m.p.multiplyScalar(e); m.r.slerp(ID, 1 - e); m.s *= e; const leap = key !== 'lift' && !m.hot && (V.copy(m.tp).addScaledVector(m.tv, dw).distanceTo(TA) > 0.12 + 0.02 * size + 8 * dw || m.tq.angleTo(TQ) > 0.4 + 16 * dw);
      if (key !== m.key || leap) { m.p.copy(m.at).addScaledVector(m.v, dw).sub(TA); m.r.copy(m.q).multiply(TR.copy(TQ).invert()); if (m.r.w < 0) m.r.set(-m.r.x, -m.r.y, -m.r.z, -m.r.w); m.s = Math.log(Math.max(0.02, m.L) / Math.max(0.02, size)); m.rate = rate; }
      if (dw > 1e-5) { if (!leap) m.tv.copy(TA).sub(m.tp).divideScalar(dw).clampLength(0, 45); m.hot = leap; } m.tp.copy(TA); m.tq.copy(TQ); TA.add(m.p); TQ.premultiply(m.r); size *= Math.exp(m.s); st = damp(m.st, st, 16, this.dr);
      if (dw > 1e-5) { V.copy(TA).sub(m.at).divideScalar(dw); if (V.length() > 45) V.setLength(45); m.v.copy(V); }
    } else { m.tp.copy(TA); m.tq.copy(TQ); m.tv.set(0, 0, 0); m.v.set(0, 0, 0); m.p.set(0, 0, 0); m.r.identity(); m.s = 0; m.hot = false; }
    m.st = st; m.live = true; m.key = key; m.at.copy(TA); m.q.copy(TQ); m.L = size; const k = size / d.len, w = (k / Math.sqrt(st)) * (d.hide?.fat ?? 1); o.position.copy(TA); o.quaternion.copy(TQ); o.scale.set(w, w, k * st); o.visible = true; o.updateMatrixWorld(true);
    d.dir.set(0, 0, -1).applyQuaternion(TQ); d.body.copy(TA); d.nose.copy(TA).addScaledVector(d.dir, size * 0.5 * st); d.tail.copy(TA).addScaledVector(d.dir, -size * 0.5 * st);
  }
  /** 动作推进一帧，立不立鳍，嘴在哪儿 */
  private move(d: Doll, f: FrameInfo, limp = 0) {
    d.limp += (limp - d.limp) * (1 - Math.exp(-3.2 * Math.min(f.dt, 0.1))); d.f.limp = limp; d.f.roll = -d.limp * Math.PI * 0.94; /* 动作模块翻白时会自己翻过来，规则里已经翻了，抵掉 */ d.f.turn = clamp(d.turn * 0.32 + d.o.sway, -1.6, 1.6); d.f.jaw = d.o.jaw; d.v.update(f, d.f); if (d.mo) d.mo.w = clamp(lerp(lerp(d.mo.w, -0.45, d.o.fin), 1, d.o.sag), -0.45, 1); d.v.mouth(d.mouth);
  }
  /** 描边的颜色与粗细：屏幕上总有两三个像素宽，没揭晓时只是一线水光。flash 闪光；fill 提亮；clear 水下看得多清 */
  private tint(d: Doll, edge: THREE.Vector3, flash: number, fill: number, clear: number, red = 0) {
    const s = d.skin, c = this.st.engine.camera, H = Math.max(1, U.uRes.value.y), o = d.v.object, L = o.scale.z * d.len, px = (L * c.projectionMatrix.elements[5]! * H * 0.5) / Math.max(1, o.position.distanceTo(c.position)); d.hide?.mood(d.o.bel, 0.95 * red, 0, d.o.lamp, d.o.dull); s.sea.value = this.st.seaAt(o.position.x, o.position.z); s.edge.copy(edge).lerp(V.copy(d.hide?.hot ?? EDGE).multiplyScalar(1.4), red).lerp(FLASH, clamp(flash - red)); if (d.lit < 1) s.edge.lerp(V.copy(DARK_AIR).lerp(DARK_SEA, smooth(0, 0.18 * L, s.sea.value - o.position.y)), 1 - d.lit); s.k.set(fill, flash * (1 - red), clear, 0); s.w.value = (2 * clamp(px * 0.014, d.kind === 'mahi' ? 0.36 : 0.5, 3) * (H / 450) * (0.62 + 0.9 * Math.max(flash, red * 0.7))) / H; s.back.value = L * 0.12; s.show(clear > 0.45);
  }

  // ───── 一帧 ─────
  /** 在船定好之后、人和绳子之前 */
  place(s: SeaState, f: FrameInfo, hull: HullView) {
    this.warm(); this.dw = f.dt; this.dr = f.dt / Math.max(0.05, s.slow); this.hand(hull); this.lead = null; let best = 0;
    for (const q of s.fish) { const d = this.cast(q), w = q === s.hooked ? 9 : q.mood === 'strike' ? 5 : q.mood === 'keen' ? 2 + q.appetite : q.mood === 'flip' || q.mood === 'belly' ? 3 : 0; if (w > best && !d.out) { best = w; this.lead = d; } }
    for (const q of s.fish) this.one(this.cast(q), q, s, f); this.dim(); this.ring(s, f.dt); this.shine(); this.wake(s); this.boil.place(s, f); this.pillars(f.dt); this.prime(); this.end(s); this.guard(); this.shoal.place(s, f); this.marks.flush(); this.wakes.flush(); if (s.hooked) this.hookId = s.hooked.id;
  }
  /** 手离船心多远：船身那边已经按这一帧的船位报过来了 */
  private hand(hull: HullView) { const b = this.st.pose, h = hull.hold; if (h.lengthSq() > 1) { V.set(h.x - b.x, h.y - b.y, h.z - b.z); if (V.length() < 6) this.grip.copy(V); } }
  /** 头几帧不管在不在画里都真画一遍（烘图、编着色器都在黑幕里做完），之后才按视野剔 */ private boot = 0;
  private prime() { if (this.boot > 6) return; const on = ++this.boot > 6; for (const d of this.dolls) { const o = d.v.object; if (on) { o.traverse((q) => { q.frustumCulled = true; }); if (!d.of) o.visible = false; } else if (!o.visible) { o.visible = true; o.position.set(this.st.pose.x, -40, this.st.pose.z); o.updateMatrixWorld(true); } } }
  private one(d: Doll, q: FishState, s: SeaState, f: FrameInfo) {
    if (d.of !== q && d !== this.held && !d.out) { d.m.live = false; d.of = q; d.up = d.vis = d.front = d.flash = d.glint = 0; d.rv = -1; } // 换了一条新的（从远处回来）：不许从老地方滑过来
    if (d === this.held) { if (s.held) return this.lifted(d, s, f); this.held = null; this.leave(d, 'box'); } if (d.out) { this.leaving(d, f); return; } if (q.mood === 'gone' && q.show < 0.02 && d.vis < 0.02) { d.v.object.visible = false; d.m.live = false; return; }
    const jump = (d.broad = damp(d.broad, s.hooked === q && q.mood === 'leap' ? this.broad(d, q) : 0, 14, f.dt)), dt = f.dt, air = q.mood === 'leap' || q.mood === 'flip', belly = q.mood === 'belly', hooked = s.hooked === q, up = q.mood === 'flip' && q.dur > 0 /* 正被一竿挑过来 */, dive = hooked && q.mood === 'hooked' && (q.deed === 'sink' || q.deed === 'lurk' || q.deed === 'rise'), away = Math.hypot(q.x - s.boat.x, q.z - s.boat.z), /* 远处的鲯鳅太小，画大一点才认得出 */ L = q.draw * (1 + 0.22 * d.gulp + 0.24 * d.o.red * (1 - d.under)) * (q.kind === 'mahi' && !d.big ? 1 + 0.32 * smooth(12, 30, away) : 1) * (up ? 1 + 0.26 * Math.sin(Math.PI * smooth(0.08, 1, q.t / q.dur)) : 1 + 0.3 * jump), sea = this.st.seaAt(q.x, q.z), sp = Math.hypot(q.vx, q.vz);
    const w = wrapPi(q.yaw - d.yaw0) / Math.max(dt, 1e-4); d.yaw0 = q.yaw; d.turn = damp(d.turn, clamp(w, -5, 5), 7, dt); d.up = d.m.live ? Math.min(1, d.up + dt * 0.8) : 0; const real = hooked || air || belly; d.vis = real ? Math.min(1, Math.max(0.25, d.vis + this.dr * 5)) : Math.max(0, d.vis - this.dr * 1.8); if (real) d.up = 1; this.bare(d, q, hooked);
    if (d.vis < 1 || dive) this.shade(d, q, L, sea, sp, dive, dt); if (d.vis < 0.02) { this.put(d, q.x, this.fx.y(q.x, q.z, q.y), q.z, q.yaw, 0, 0, L, 1, 'sub'); d.v.object.visible = false; return; } // 没上钩的只有水下那团影子
    d.gulp = damp(d.gulp, 0, 2.6, dt); d.breach = damp(d.breach, 0, 2.4, dt); d.kick = damp(d.kick, 0, 4.2, dt); d.wob = damp(d.wob, 0, 1.6, dt); d.under = damp(d.under, dive ? 1 : 0, dive ? 7 : 12, dt); d.f.speed = sp; d.f.animT = undefined; d.f.hurt = 0;
    const g = this.pose(d, q, s, hooked), o = d.o; this.ease(d, g, hooked && q.mood === 'hooked' && q.tilt > 0.02 ? 26 : hooked && (q.deed === 'turn' || q.deed === 'veer' || q.deed === 'burst' || (q.mood === 'hooked' && (q.surge || q.brew > 0))) ? 16 : 10); let x = q.x, y = this.fx.y(q.x, q.z, q.y) + o.lift * L, z = q.z, yaw = q.yaw + o.yaw + (hooked && q.mood === 'hooked' && s.tug.lax ? Math.sin(s.t * (15 + 8 * q.loose)) * (0.1 + 0.3 * q.loose) : 0) /* 线松着：它左右甩头，想把钩子甩掉 */, pitch = q.pitch + o.pitch, roll = (hooked && q.mood === 'hooked' ? -d.turn * 0.12 : q.roll) + o.roll;
    if (up) { // 一竿挑过来：头先被扯向竿尖顿一下，破水，飞快翻一圈，到顶时整个侧身横着亮给你看，再落进手里
      const u = clamp(q.t / q.dur), e = smooth(0.015, 0.14, u), t = this.st.tip, y0 = Math.atan2(q.x - t.x, q.z - t.z); x = lerp(d.hx, x, e); y = lerp(d.hy, this.fx.y(q.x, q.z, q.y), e); z = lerp(d.hz, z, e); yaw = y0 + wrapPi(K + (d.side * Math.PI) / 2 - y0) * smooth(0.04, 0.32, u); pitch = 0.95 * smooth(0, 0.06, u) + (TAU - 0.72) * smooth(0.1, 0.46, u) - 0.36 * smooth(0.55, 1, u); roll = -d.side * 0.35 * smooth(0.3, 0.5, u) + o.roll * 0.3;
    } else if (air) { y = Math.max(y, sea - 0.25 * L); if (jump > 0.01) { yaw += wrapPi(K + (d.side * Math.PI) / 2 - yaw) * jump; roll = lerp(roll, -d.side * 0.4, jump); } // 跳到高处把身子横过来：不管往哪边跳，都是整个侧面给你看
      if (q.mood === 'flip') yaw += TAU * smooth(0, 1, q.t / Math.max(0.2, q.t + q.landT)) * (q.id & 1 ? 1 : -1); } // 打着滚还翻着个儿，落水时正好翻完整圈
    else { const h = L * 0.3, a = this.st.seaAt(q.x - Math.sin(q.yaw) * h, q.z - Math.cos(q.yaw) * h), b = this.st.seaAt(q.x + Math.sin(q.yaw) * h, q.z + Math.cos(q.yaw) * h); pitch += Math.atan2(a - b, 2 * h) * 0.75; } // 顺着浪坡抬头低头
    y -= (1 - d.vis) * 1.5; this.put(d, x, y, z, yaw, pitch, roll, L, o.st, up ? 'lift' : `${q.mood}/${hooked ? q.deed : ''}`, up ? 30 : q.mood === 'belly' ? 8 : 11); this.move(d, f, belly ? 1 : 0); if (d.exit > 0) { if (!air) d.exit = 0; else if (d.nose.y > this.st.seaAt(d.nose.x, d.nose.z)) { this.spring(d.nose.x, d.nose.z, d.exit); d.exit = 0; } } x = d.body.x; y = d.body.y; z = d.body.z;
    const deep = smooth(0.12, 0.7, (sea - y) / L + 0.1), red = o.red, rich = d.big ? 1 : 0; d.v.setFx('shadow', 1 - d.vis); d.v.setFx('glow', 0.12 * deep * (1 - red)); d.v.setFx('gold', rich * (0.7 + 0.14 * Math.sin(s.t * 3))); this.tint(d, AZ.copy(rich ? RICH : d.hide?.edge ?? EDGE).multiplyScalar(1 - 0.35 * deep), o.lit, 1.05 + 0.25 * rich, 0.95 * d.vis * (1 - 0.92 * (q.kind === 'mako' && dive ? smooth(0.9, 3.2, sea - y) : 0)), red); if (dive && sea - y > (q.deed === 'rise' ? 2 : 3.3)) d.v.object.visible = false; // 沉到底下就只留水面上那团影子，不然画面里像有两条鱼
    this.water(d, q, s, f, L, sea, sp, air, belly); this.wear(d, q, f, L, air, belly, up); this.below(d, L, sea, air); this.deep(d, q, L, sea, dive, dt); if (hooked) this.hook(d, q, air, belly, dt); this.motes(d, dt, q.vx, q.vy * (air ? 1 : 0), q.vz);
    if (hooked && q.mood === 'hooked' && q.kind === 'mako') { if (q.tilt > 0.5 && !d.tipped) { d.tipped = true; this.tip(d, L, sea); } else if (q.tilt < 0.25) d.tipped = false; }
    // 钩着但没在猛冲时，身后留一道淡淡的 V 形浪：游过哪儿留在哪儿；猛冲时另有一道更猛的
    d.vk = damp(d.vk, air || belly || dive || !hooked || o.plow > 0.3 ? 0 : 0.6 * smooth(1.5, 5, sp) * (1 - smooth(1.2, 2.8, Math.abs(d.turn))), 6, dt); if (d.vk > 0.03) this.wakes.step(q.id, x + (q.vx / (sp || 1)) * L * 0.2, z + (q.vz / (sp || 1)) * L * 0.2, q.vx, q.vz, d.vk, 0.1 + L * 0.05, this.tone(d));
  }

  // ───── 水下的影子 ─────
  /** 一条鱼在水下只是一团影子：深蓝绿、边发虚，越深越淡；尾巴怎么摆、身子怎么弯，看得出怎么游。朝饵去的时候慢慢浮上来变浓；被船吓着了先一缩、一抖。潜水艇躲在船底、要往上顶的时候也是它，越来越大越来越黑 */
  private shade(d: Doll, q: FishState, L: number, sea: number, sp: number, dive: boolean, dt: number) {
    const D = Math.max(0, sea - this.fx.y(q.x, q.z, q.y)), b = q.mood === 'roam' ? q.brew : 0, near = q.mood === 'keen' ? q.appetite : q.mood === 'strike' ? 1 : 0, k = dive ? (q.deed === 'sink' ? 0.35 * smooth(0.2, 0.9, q.t) : q.deed === 'lurk' ? 0.35 + 0.4 * smooth(0, Math.max(0.4, q.dur), q.t) + 0.25 * smooth(0, 0.6, q.t) : 1) : 0; d.jolt = damp(d.jolt, 0, 1.6, dt); d.deep = damp(d.deep, clamp((D - 0.5) / 5), 5, dt); d.amp = damp(d.amp, 0.1 + 0.012 * Math.min(12, sp) + 0.16 * d.jolt + 0.1 * near, 6, dt);
    d.wag = (d.wag + (dt * (2.2 + 1.15 * Math.min(15, sp) + 10 * d.jolt + 26 * b + 5 * near)) / Math.sqrt(Math.max(0.5, L / 3.5))) % TAU; const v = dive ? 0.3 * k : d.deep, al = dive ? smooth(0.6, 2.4, D) * (0.55 + 0.37 * k) * (q.deed === 'rise' ? smooth(0.02, 0.2, q.landT) : 1) : ((q.temper === 'dive' ? 0.86 : lerp(0.86, 0.6, v)) + 0.08 * b + 0.08 * near) * smooth(0, 1, d.up) * (1 - d.vis) * (q.mood === 'gone' ? q.show : 1); if (al < 0.02) return; const far = smooth(18, 55, Math.hypot(q.x - this.st.pose.x, q.z - this.st.pose.z)); // 远处的又小又扁，画大些、浓些才看得见
    const big = q.temper === 'dive', S = L * (1 + 0.35 * far) * (dive ? 0.74 + 0.16 * k + (q.deed === 'rise' ? 0.42 * (1 - clamp(q.landT / RULE.mako.rise)) : 0) : 0.76 * (1 - 0.1 * b)) * (big ? (dive ? 1.15 : 1.4) : 1), cam = this.st.engine.camera, D3 = Math.max(1, cam.position.distanceTo(V.set(q.x, sea, q.z))), px = (0.215 * S * cam.projectionMatrix.elements[5]! * cam.position.y) / (D3 * D3), side = Math.sin(q.yaw - K) ** 2, wide = 1 + (clamp(0.022 / px, 1, 1.85) - 1) * side, long = 1 + (clamp(0.03 / (px * 3.7), 1, 1.6) - 1) * (1 - side) /* 远处斜着看过去，影子压成一条细线：朝镜头这个方向撑厚些，才看得出是条鱼 */, j = b > 0 ? Math.sin(d.wag * 3) * 0.13 * b : 0, c = Math.cos(q.yaw), n = Math.sin(q.yaw); this.marks.add(M.shade, q.x + c * j, q.z - n * j, S * wide, S * long, q.yaw + j * 0.7, Math.min(0.96, al * (1 + 0.22 * far)), v * (1 - 0.5 * far), d.wag + 10 * SHAPE[q.temper], clamp(-d.turn * 0.3, -0.8, 0.8), lerp(0.1, 0.2 * S, smooth(0.8 * S + 1.5, 1.4 * S + 3, Math.hypot(q.x - this.st.pose.x, q.z - this.st.pose.z))) /* 大的跨着好几道浪，得往上提一点才不被浪尖切掉；在船底下就贴着水，别盖到船上来 */, Math.min(0.45, d.amp + 0.12 * b));
    if (d.big && rnd() < dt * 1.6) this.fx.pops.add({ x: q.x + rr(-0.3, 0.3) * L, y: sea + 0.15, z: q.z + rr(-0.3, 0.3) * L, kind: P.spark, r0: 0.5, r1: 0.08, life: 0.4, a: WHITE, b: AQUA, up: 0.6 }); // 内湾那条大的：身上偶尔漏一点亮
  }

  // ───── 花色 ─────
  /** 此刻该用什么颜色：亮全了用它自己的（金的橙的换成冷色，见 fishes-marks），没亮之前一律是水色 */
  private hue(d: Doll | null | undefined): C3 { const q = d?.of; return !d || !q || (d.front < 1 && !d.big) ? PALE : HUE[tintOf(q.temper, d.big ? 0 : d.coat)]!; }
  private tone(d: Doll) { const q = d.of; return !q || (d.front < 1 && !d.big) ? 0 : tintOf(q.temper, d.big ? 0 : d.coat); }
  /** 花色亮到哪儿。没揭晓时规则说亮几截就亮几截；揭晓了按档次走自己的钟点：常见的水一甩就亮，少见的从头亮到尾，稀有的顿一下才自己亮起来，星辰的先一颗颗亮星点、再连成花纹。滑头先装成普通货，一抖才露真身 */
  private bare(d: Doll, q: FishState | null, mine: boolean) {
    const h = d.hide, r = this.dr, t0 = q?.temper ?? this.wore; if (!h) return; h.dusk = 0.5 * this.gloom; if (d.big) { h.step(t0, 0, this.dw, d.up <= 0.02); h.veil(2, 0, 0, 0, 0, 0, 0); d.lit = 1; return; }
    let line = 0, stars = 0; d.flash = Math.max(0, d.flash - r * (d.rv >= 0 ? 0.9 : 2)); d.glint = Math.max(0, d.glint - r * 1.5); if (d.rv < 0 && q && mine && d.front < 0.02) d.coat = d.real = q.coat; if (!mine && d.rv >= 0) { d.rv = -1; d.front = Math.min(d.front, 1.1); } // 跑掉了：沉回水里，颜色跟着暗下去
    if (d.rv >= 0) {
      const t = (d.rv += r), sham = late(d);
      if (t < sham) { if (t < SHAM) d.front = 2 * clamp(t / 0.05); else { if (d.step < 1) { d.step = 1; this.shed(d, 0.6); } d.front = 1.15 * clamp(1 - ((t - SHAM) / SHAKE) * 1.7); if (d.front <= 0) d.coat = d.real; } }
      else { d.coat = d.real; const c = d.coat, u = t - sham, len = LEN[c]!, at = SHOW.open[c as 0] - len, k = clamp((u - at) / len), e = k * k * (3 - 2 * k); if (d.step < 2 && u >= STARS[0]) { d.step = 2; if (c === 3) this.glow(d, 5, 1); } if (d.step < 3 && u >= at) { d.step = 3; if (c === 2) this.glow(d, 2.6, 0); } if (d.step < 4 && k >= 1) { d.step = 4; d.flash = c === 0 ? 0.35 : c === 1 ? 0.6 : 1; this.bloom(d, c); } d.front = k >= 1 ? 2 : lerp(sham ? 0 : d.rv0, 1.12, e); line = k > 0 && k < 1 ? (c ? 1 : 0.35) : 0; if (c === 3) stars = clamp((u - STARS[0]) / (STARS[1] - STARS[0])); }
    } else if (q && mine) { const to = q.bared ? 2 : q.seen; if (d.front < to) { d.front = Math.min(to, d.front + r * 2.6); line = 1; } } else d.front = Math.max(0, d.front - r * 2.4);
    d.lit = damp(d.lit, d.front > 1 ? 1 : 0.5 * d.front, 12, r); h.step(t0, d.coat, this.dw, d.front < 0.02 || d.worn !== d.coat); d.worn = d.coat; h.veil(d.front >= 1.5 ? 2 : d.front, line, d.flash, d.lo, stars, Math.sin(Math.PI * d.glint), 1.05 - 1.1 * d.glint, q && d.m.live ? 1 - 0.62 * smooth(0, 0.16 * d.m.L, this.st.seaAt(d.body.x, d.body.z) - d.body.y) : 1);
  }
  /** 举在手里那条是哪种脾气 */ private wore: FishState['temper'] = 'plain';
  /** 跳到高处把身子横过来几成：头一跳正要亮花色，整个横过来、也大一圈；往后的只横一半 */
  private broad(d: Doll, q: FishState) { if (q.temper !== 'high') return 0; const u = q.t / Math.max(0.2, q.t + q.landT); return smooth(0.08, 0.4, u) * (1 - smooth(0.84, 1, u)) * (d.rv < 3 ? 1 : 0.5); }
  /** 又亮出来一截：那一截闪一下，蹦几粒光 */
  private show(d: Doll, seen: number) { d.lo = d.front; d.flash = 1; const p = d.body, L = d.m.L; this.burst(p.x + d.dir.x * L * (0.5 - seen), Math.max(p.y, this.st.seaAt(p.x, p.z)) + 0.3, p.z + d.dir.z * L * (0.5 - seen), 0.5 + L * 0.08, d.of ? HUE[tintOf(d.of.temper, d.real)]! : PALE, WHITE, 6, d.m.v.x * 0.8, d.m.v.z * 0.8, 'dots'); }
  /** 天暗下来几成：星辰亮出来的那一小会儿，海和天都退下去，只有它亮着（稀有只略微一暗）。主控拿它压曝光 */
  get dusk() { return this.gloom; } private gloom = 0;
  private dim() { let k = 0; for (const d of this.dolls) if (d.rv >= 0 && !d.big && d.real > 1 && d.rv > late(d) && d.rv < full(d) + 0.35) k = Math.max(k, d.real === 3 ? 1 : 0.3); this.gloom = damp(this.gloom, k, k > this.gloom ? 8 : 4, this.dr); if (this.gloom < 0.004) this.gloom = 0; }
  /** 贴着石头举鱼：身子往外侧挪，尾巴别插在石头里 */
  private shy(d: Doll, s: SeaState, half: number) { let u = 0; const p = this.st.pose; for (const c of s.rocks) { const dx = p.x - c.x, dz = p.z - c.z, a = RX * dx + RZ * dz, gap = Math.abs(a) - c.r - 0.3; if (c.h > 1.5 && Math.abs(IX * dx + IZ * dz) < c.r + 0.7 && gap < half) u = (a < 0 ? -1 : 1) * Math.min(half - gap, half * 0.8); } d.du = damp(d.du, u, 9, this.dr); }
  /** 身上的水一下全甩出去 */
  private shed(d: Doll, k: number) { const b = d.body, L = d.m.L, v = d.m.v; for (let i = -2; i <= 2; i++) this.fx.spray.toss(b.x + d.dir.x * L * 0.18 * i, b.z + d.dir.z * L * 0.18 * i, Math.round(5 * k), { R: L * 0.06, out: 4.6 * k, up: 3.6 * k, r: 0.13, y: b.y + d.dir.y * L * 0.18 * i, vx: v.x * 0.4, vz: v.z * 0.4, long: 0.05, free: true }); }
  /** 亮全的那一刻：光点从身上蹦出来，档次越高越多越散得开。背后不放光 */
  private bloom(d: Doll, c: number) {
    const b = d.body, L = d.m.L, v = d.m.v, h = this.fx.pops, hue = this.hue(d), n = [0, 5, 10, 18][c]!, e = this.st.engine.camera.matrixWorld.elements; for (let i = 0; i < n; i++) { const a = (i / n) * TAU + rnd(), s = rr(1.2, 2.6) * (0.7 + 0.35 * c), p = rr(-0.45, 0.45) * L, cx = Math.cos(a) * s, sy = Math.sin(a) * s; h.add({ x: b.x + d.dir.x * p, y: b.y + d.dir.y * p, z: b.z + d.dir.z * p, vx: v.x * 0.7 + e[0]! * cx + e[4]! * sy, vy: v.y * 0.3 + e[1]! * cx + e[5]! * sy + 0.6, vz: v.z * 0.7 + e[2]! * cx + e[6]! * sy, g: c === 3 ? 0.6 : 3, kind: P.spark, r0: rr(0.22, 0.4) * (1 + 0.25 * c), r1: 0.03, life: rr(0.45, 0.8) + 0.25 * (c - 1), t0: rnd() * 0.12, a: WHITE, b: i & 1 ? hue : WHITE, rot: rnd() * 0.6, up: L * 0.3, free: true }); }
  }
  /** 稀有的偶尔掉一粒光，星辰的身边一直有星星在闪 */
  private motes(d: Doll, dt: number, vx: number, vy: number, vz: number) {
    if (d.big || d.coat < 2 || d.front < 1.5) return; if ((d.mote -= dt) > 0) return; const star = d.coat === 3; d.mote = star ? rr(0.05, 0.13) : rr(0.2, 0.4); const b = d.body, L = d.m.L, a = rr(-0.5, 0.5) * L, e = this.st.engine.camera.matrixWorld.elements, w = (rnd() < 0.5 ? -1 : 1) * rr(0.1, 0.2) * L; this.fx.pops.add({ x: b.x + d.dir.x * a + e[4]! * w, y: b.y + d.dir.y * a + e[5]! * w, z: b.z + d.dir.z * a + e[6]! * w, vx: vx * 0.75, vy: vy * 0.75, vz: vz * 0.75, kind: P.spark, r0: star ? rr(0.18, 0.42) : 0.2, r1: 0.03, life: rr(0.3, 0.6), a: WHITE, b: this.hue(d), rot: rnd() * 0.5, up: L * 0.25, free: true });
  }
  /** 在它身下的海面上点一片光，star 为倒映着星星的那种 */
  private glow(d: Doll, T: number, star: number) { const g = this.glows[(this.glowN = (this.glowN + 1) % this.glows.length)]!; g.of = d; g.x = d.body.x; g.z = d.body.z; g.t = 0; g.T = T; g.star = star; g.r = star ? 9 : 3.2 + d.m.L * 0.6; g.from = star ? 1.5 : 1; g.seed = rnd() * 5; g.tint = d.of ? tintOf(d.of.temper, d.real) : 0; }
  private shine() { for (const g of this.glows) { if (g.t >= g.T) continue; g.t += this.dr; if (g.of && g.t < g.from) { const b = g.of.body; g.x = b.x; g.z = b.z; } const al = smooth(0, g.star ? 1.1 : 0.45, g.t) * (1 - smooth(0.4, 1, g.t / g.T)); this.marks.add(M.gleam, g.x, g.z, g.r, g.r, 0, al, g.star, g.seed, 0, 0.45, g.tint); } }

  /** 落点圈：规则说有才画，画多大接多大；船一碰到就变金、套在船上跟着走 */
  private ring(s: SeaState, dt: number) {
    const r = s.ring, o = this.rg, q = s.hooked; if (r) { const x = r.lock ? s.boat.x : r.x, z = r.lock ? s.boat.z : r.z, e = o.k < 0.03 ? 1 : 1 - Math.exp(-18 * dt); o.x += (x - o.x) * e; o.z += (z - o.z) * e; o.r = r.r; o.fill = r.lock && q ? Math.max(o.fill, clamp(q.t / Math.max(0.1, q.dur))) : 1 - r.k; } o.lock = damp(o.lock, r?.lock ? 1 : r ? 0 : o.lock, 22, dt); o.k = damp(o.k, r ? 1 : 0, r ? 20 : 9, dt); if (!r && o.k < 0.03) { o.k = o.lock = 0; return; } const S = o.r + 0.5; this.marks.add(M.ring, o.x, o.z, S, S, 0, o.k, o.fill, o.r, o.lock, 0.5);
  }
  private zero() { return Object.assign(this.g, REST); }
  private ease(d: Doll, g: Gait, k: number) { const e = 1 - Math.exp(-k * this.dw), o = d.o; for (const n of KEYS) o[n] += (g[n] - o[n]) * e; }

  // ───── 身姿 ─────
  private pose(d: Doll, q: FishState, s: SeaState, hooked: boolean): Gait {
    const g = this.zero(), t = q.t, T = s.t + q.id * 1.7, mako = q.kind === 'mako', p = d.f, sh = mako ? 1 : 1.35; p.anim = 'swim';
    if (hooked && q.mood === 'hooked') {
      p.anim = 'dash'; p.animT = 0.8; const flee = !mako || q.deed === 'flee', rest = flee && !q.surge, over = rest && mako && !s.tug.gold && q.tired > 0.6 ? 0.6 * (1 - smooth(q.dur - 0.45, q.dur, t)) : 0;
      if (rest && s.tug.gold) this.meek(d, q, g, T); else if (rest) this.weary(d, q, g, T, over);
      else if (flee) { // 使劲往外冲：绷得笔直，尾巴狂甩，鳍全立起来，花纹一道道往后窜。蹿出去那一下先昂头再砸下来
        const k = d.kick, w = mako ? 1 : 1.25; p.animT = 1.2; p.speed *= 1.35; Object.assign(g, { lift: (0.1 + 0.05 * k) * w, pitch: -0.05 + 0.52 * k, yaw: (mako ? 0.07 : 0.15) * Math.sin(T * (mako ? 25 : 14)), roll: (mako ? 0.13 : 0.34) * Math.sin(T * (mako ? 19 : 14) + 1), st: 1.13 + 0.16 * k, plow: mako ? 1.9 : 1.35, tail: mako ? 2 : 1.3, jaw: 0.12 + 0.5 * k, fin: 1, lamp: 1, lit: 0.35 * k });
      }
      else if (!mako) { Object.assign(g, { lift: 0.09, pitch: 0.06 + 0.08 * Math.sin(T * 9), yaw: 0.34 * Math.sin(T * 8.5), roll: 0.62 * Math.sin(T * 8.5 + 1.1), st: 1.04, plow: 0.85, tail: 0.5, jaw: 0.4, fin: 0.6 }); } // 乱窜：左一下右一下，两侧轮着亮出来
      else if (q.deed === 'turn' && q.dur < 0.4) { const u = smooth(0, 0.08, t); p.anim = 'charge'; p.animT = 0.7; Object.assign(g, { lift: 0.16 * u, pitch: 0.42 * u, yaw: 0.2 * Math.sin(T * 22) * u, roll: clamp(d.turn * 0.24, -1.1, 1.1), plow: 1.7, tail: 1.6, jaw: 1, fin: 1, red: 1 }); } // 回马枪：贴着水急刹，身子横过来就掉头
      else if (q.deed === 'turn') { const u = smooth(0, 0.28, t); p.anim = 'open'; p.animT = 0.6; Object.assign(g, { lift: 0.23 * u, pitch: 1.02 * u, yaw: 0.16 * Math.sin(T * 15) * u, roll: 0.14 * Math.sin(T * 15 + 1), st: 1, plow: 0.2, tail: 0, jaw: 1, fin: 1, red: 1 }); } // 直起上半身冲着你张嘴
      else if (q.deed === 'veer') { p.anim = 'dash'; p.animT = 0.85; Object.assign(g, { lift: 0.13, pitch: 0.06, yaw: clamp(d.turn * 0.09, -0.4, 0.4), roll: clamp(d.turn * 0.3, -1.15, 1.15), st: 1.12, plow: 1.7, tail: 1.5, jaw: 0.5, fin: 1, red: 0.25 }); } // 滑头：身子往里一压，贴着水拐出去
      else if (q.deed === 'burst') { p.anim = 'dash'; p.animT = 0.95; Object.assign(g, { lift: 0.07, pitch: -0.05, yaw: 0.1 * Math.sin(T * 26), roll: 0.22 * Math.sin(T * 19), st: 1.26, plow: 1.9, tail: 2, jaw: 0.25, fin: 1, lamp: 1, red: 0.25 }); } // 猛地一窜
      else if (q.deed === 'sink') { const u = smooth(0.02, 0.3, t); p.anim = 'dash'; Object.assign(g, { lift: 0.1 * (1 - u), pitch: -1.02 * u, yaw: 0.12 * Math.sin(T * 14), roll: 0.25 * Math.sin(T * 9), plow: 0.9 * (1 - u), tail: 1.4 * (1 - smooth(0.2, 0.5, t)), jaw: 0.2, fin: 1, lamp: 1 - u, dull: u, red: 0.3 * (1 - u) }); return g; } // 一头扎下去
      else if (q.deed === 'lurk') { const h = s.tug.lift; Object.assign(g, { pitch: 0.75 * smooth(0.1, 0.8, h), yaw: 0.14 * Math.sin(T * 5) + 0.3 * h * Math.sin(T * 16), roll: 0.1 * Math.sin(T * 3) + 0.3 * h * Math.sin(T * 13), jaw: 0.1 + 0.9 * h, dull: 1 - h, sag: 0.8 * (1 - h), bel: 0.5 * h }); return g; } // 歇在船底下；硬拽上来时头先被提起来，一路扑腾
      else if (q.deed === 'rise') { const u = smooth(0, 0.3, t); p.anim = 'charge'; p.animT = 0.9; Object.assign(g, { lift: -0.46 * u, pitch: 1.3 * u, yaw: 0.2 * Math.sin(T * 9), st: 1 + 0.14 * u, jaw: 1.1 * u, fin: 0.3, red: u }); return g; } // 竖起来往上顶
      else if (q.deed === 'charge') { p.anim = 'charge'; p.animT = 0.9; Object.assign(g, { lift: 0.1, pitch: 0.1, yaw: 0, roll: 0.1 * Math.sin(T * 12), st: 1.15, plow: 1.9, tail: 1.3, jaw: 0.95, fin: 1, red: 0.85 }); } // 拉直了，像一枚贴着水的鱼雷
      else Object.assign(g, { lift: 0.075, pitch: -0.03, yaw: 0.17 * Math.sin(T * 7), roll: 0.2 * Math.sin(T * 7 + 1), st: 1.06, plow: 0.95, tail: 0.95, jaw: 0.4, fin: 0.5 });
      if (d.gulp > 0.03) { g.lift += 0.24 * d.gulp; g.pitch += 0.6 * d.gulp; g.jaw = Math.max(g.jaw, 1.1 * d.gulp); g.lit = Math.max(g.lit, 0.5 * d.gulp); } // 刚吞下一大口：整个上半身蹿出水面
      // 被横着拽歪了：身子侧过去，肚皮翻出来，边打挺边溅水。玩家全靠这个看出「这么拽有用」
      const k = q.tilt, c = this.st.engine.camera.position, r = Math.cos(q.yaw) * (c.x - q.x) - Math.sin(q.yaw) * (c.z - q.z); if (Math.abs(r) > 0.3 * Math.hypot(c.x - q.x, c.z - q.z)) d.lean = damp(d.lean, Math.sign(r), rest ? 5 : k < 0.1 ? 30 : 6, this.dw); if (k > 0.01) { const e = smooth(0.04, 0.6, k); const h = smooth(0.25, 0.6, k); g.roll = g.roll * (1 - e) + d.lean * (0.55 * e + 0.75 * h + 1.05 * k) + Math.sin(T * 24) * 0.16 * e; g.bel = h; g.yaw = g.yaw * (1 - e) + Math.sin(T * 17) * 0.22 * e; g.lift += 0.1 * e; g.plow += 0.7 * e; g.jaw = Math.max(g.jaw, 0.9 * e); g.lit = 0.16 * e + 0.2 * h; g.red *= 1 - 0.8 * h; /* 肚皮一亮，火气就压下去 */ p.hurt = 0.3 * e; p.anim = 'shake'; p.animT = undefined; g.pitch += 0.12 * e; } if (q.temper === 'double' && d.flash > 0) { g.lift += 0.17 * d.flash; g.roll += d.lean * 0.45 * d.flash; } /* 刚亮的那一下贴着水面露个背 */ return g;
    }
    switch (q.mood) {
      case 'miss': { const e = Math.exp(-t * 1.5), hurt = q.dur > 2 ? 0.4 : 1; p.anim = t < 1 ? 'shake' : 'swim'; Object.assign(g, { lift: 0.1 * e, pitch: 0.12 * e, yaw: Math.sin(t * 16) * 0.62 * e * hurt, roll: Math.cos(t * 16) * 0.5 * e * hurt, plow: 0.7 * e, tail: 0.3 * e, jaw: 0.75 * e, fin: 0.6 * e }); break; } // 冲过了头，懊恼地甩头
      case 'leap': p.anim = 'leap'; p.animT = 0.42 + t; Object.assign(g, { st: 1 + 0.16 * (1 - smooth(0, 0.35, t)), jaw: 0.8, fin: 0.8, lit: 0.35 * (1 - smooth(0, 0.4, t)) }); break;
      case 'flip': p.anim = 'leap'; p.animT = 0.42 + t; p.hurt = 0.3; Object.assign(g, { pitch: 0.75 * d.breach, bel: 0.6, st: 1 + 0.2 * (1 - smooth(0, 0.3, t)), jaw: 1, lit: 0.6 * (1 - smooth(0.1, 0.7, t)) }); if (q.dur > 0) Object.assign(g, { pitch: 0, bel: 0.25, lit: 0, fin: 0.5, jaw: 0.7 }); break;
      case 'belly': { const w = mako ? smooth(q.dur - 1.9, q.dur - 0.1, t) : 0, j = Math.pow(Math.max(0, Math.sin(T * 1.9)), 24) * (1 - w); p.anim = w > 0.15 ? 'shake' : 'limp'; Object.assign(g, { lift: 0.055 + 0.03 * Math.sin(T * 1.7), pitch: 0.05 * Math.sin(T * 1.3), yaw: 0.12 * Math.sin(T * 0.9) + j * 0.3 + w * 0.3 * Math.sin(T * 21), roll: 0.16 * Math.sin(T * 1.5) + j * 0.4 + w * (0.35 * Math.sin(T * 19) + 0.45), jaw: 0.55, red: 0.55 * w, bel: 0.7 * (1 - w), lit: 0.08 + 0.08 * Math.sin(T * 3) }); break; } // 晕乎乎漂着，隔一会儿抽一下；快缓过来时越抽越凶
      default: Object.assign(g, { lift: mako ? 0.1 : 0.15 + 0.02 * Math.sin(T * 0.8), pitch: 0.03 * Math.sin(T * 0.7), roll: 0.06 * Math.sin(T * 0.9), fin: 0.35 });
    }
    return g;
  }

  /** 能提了：耷着头，鳍全收了，嘴半张，身子跟着水一荡一荡，再没半点脾气。身上不发金光，金色留给体力条和键 */
  private meek(d: Doll, q: FishState, g: Gait, T: number) { const w = T * 1.7, side = d.lean || 1, rel = wrapPi(q.yaw - K); d.turnTo = damp(d.turnTo, clamp((rel < 0 ? -1 : 1) * Math.PI * 0.5 - rel, -1, 1), 3, this.dw); d.gasp = (d.gasp + this.dw * 0.8) % 1; d.f.anim = 'limp'; d.f.animT = undefined; d.f.speed = 0.6; Object.assign(g, { lift: 0.07 + 0.012 * Math.sin(w), pitch: -0.34 + 0.05 * Math.sin(w * 0.7), yaw: d.turnTo + 0.1 * Math.sin(w + 0.7), roll: side * 0.5 + 0.12 * Math.sin(w), st: 0.97, jaw: 0.3 + 0.2 * Math.max(0, Math.sin(d.gasp * TAU)), dull: 0.8, sag: 1, sway: 0.4 * Math.sin(w - 0.5), bel: 0.3 }); }
  /** 没劲了：软着身子一左一右晃，侧过来露点肚皮，嘴一张一合。over 冲过头还没站稳：打着趔趄、整个侧身亮出来，这时候最好拽。
   * 快缓过来时（brew）弓起身子、鳍一片片立起来、尾巴越摆越快。滑头是装的：眼睛亮着，尾巴梢隔一会儿抽一下 */
  private weary(d: Doll, q: FishState, g: Gait, T: number, over: number) {
    const p = d.f, b = q.brew, mako = q.kind === 'mako', c = 1 - b, w = T * (mako ? 2.5 : 3.1), dt = this.dw, sly = q.temper === 'feint' && over < 0.3; d.gasp = (d.gasp + dt * (over > 0.3 ? 2.1 : 1.45)) % 1; d.coil = (d.coil + dt * (7 + 34 * b)) % TAU; const jaw = Math.pow(Math.max(0, Math.sin(d.gasp * TAU)), 0.8), side = d.lean || 1, rel = wrapPi(q.yaw - K); d.turnTo = damp(d.turnTo, clamp((rel < 0 ? -1 : 1) * Math.PI * 0.5 - rel, -1, 1), 3, dt);
    d.flick = damp(d.flick, 0, 6, dt); if (sly && rnd() < dt * 1.7) d.flick = 1; p.anim = b > 0.05 ? 'charge' : over > 0.4 ? 'shake' : sly && d.flick > 0.2 ? 'swim' : 'limp'; p.animT = b > 0.05 ? 0.44 * b : undefined; p.speed = over > 0.4 ? p.speed : 1 + 11 * b + 10 * d.flick;
    Object.assign(g, { lift: (mako ? 0.06 : 0.1) + 0.012 * Math.sin(w * 0.8), pitch: 0.1 * jaw - 0.03, yaw: d.turnTo + 0.2 * Math.sin(w + 0.9), roll: side * 0.62 + 0.36 * Math.sin(w), st: 0.96, jaw: 0.1 + 0.95 * jaw, dull: 1, sag: 1, sway: 0.85 * Math.sin(w - 0.5), bel: 0.3 });
    if (over > 0) { const u = T * 5.4, e = over; g.roll = lerp(g.roll, side * 1.15 + 0.5 * Math.sin(u), e); g.yaw = lerp(g.yaw, 0.5 * d.turnTo + 0.52 * Math.sin(u + 0.9), e); g.pitch = lerp(g.pitch, 0.08 + 0.16 * Math.sin(u * 0.8), e); g.lift = lerp(g.lift, 0.13, e); g.jaw = lerp(g.jaw, 0.95, e); g.bel = lerp(g.bel, 1, e); g.lit = 0.14 * e; g.dull *= 1 - 0.9 * e; g.sag *= 1 - 0.6 * e; g.sway *= 1 - e; g.plow = 0.55 * e; }
    if (b > 0) { const k = smooth(0, 0.75, b); g.roll *= 1 - k; g.yaw = g.yaw * (1 - k) + 0.3 * k * Math.sin(d.coil); g.pitch = lerp(g.pitch, -0.17, k); g.lift *= 1 - 0.7 * k; g.jaw = lerp(g.jaw, 0.1, k); g.sag *= 1 - smooth(0, 0.55, b); g.fin = smooth(0.3, 1, b); g.dull *= 1 - smooth(0, 0.6, b); g.lamp = 0.9 * b * (0.7 + 0.3 * Math.sin(d.coil * 2)); g.sway *= 1 - k; g.bel *= 1 - k; g.lit *= 1 - k; g.st = lerp(0.96, 0.9, k); g.plow *= 1 - k; }
    if (sly) { g.dull *= 0.72; if ((d.wink -= dt) < 0 && d.up > 0.9) { d.wink = 0.05; const n = d.nose, u = d.dir, L = d.m.L, k = 0.6 + 0.4 * Math.sin(T * 7) + 0.8 * b; this.fx.pops.add({ x: n.x - u.x * 0.1 * L, y: n.y + 0.05 * L, z: n.z - u.z * 0.1 * L, vx: q.vx, vz: q.vz, kind: P.spark, r0: L * 0.16 * k + 0.2, r1: L * 0.12 * k, life: 0.1, a: WHITE, b: PALE, up: TOP, free: true }); } }
  }

  // ───── 水 ─────
  /** 尾迹：揭晓以后，主角游过的地方留一条它自己颜色的光，拐了弯就看得出那道弧；细细一条、很快就散，别抢了鱼 */
  private path = Array.from({ length: 30 }, () => ({ x: 0, z: 0, yaw: 0, t: -9, k: 0, w: 1, tint: 0 })); private pathN = 0; private pathX = 0; private pathZ = 0;
  private trace(d: Doll | null, q: FishState | null | undefined, sp: number, on: boolean, hot: boolean) {
    if (d && q && on) { const x = d.body.x - d.dir.x * d.m.L * 0.2, z = d.body.z - d.dir.z * d.m.L * 0.2, e = Math.hypot(x - this.pathX, z - this.pathZ); if (e > 1.15) { if (e < 4 && this.tone(d)) { const n = this.path[(this.pathN = (this.pathN + 1) % this.path.length)]!; n.x = (x + this.pathX) / 2; n.z = (z + this.pathZ) / 2; n.yaw = Math.atan2(this.pathX - x, this.pathZ - z); n.t = clock.now; n.tint = this.tone(d); n.k = (hot ? 0.8 : 0.45) * smooth(4, 10, sp); n.w = 0.22 + d.m.L * 0.07; } this.pathX = x; this.pathZ = z; } }
    for (const n of this.path) { const u = (clock.now - n.t) / 0.95; if (u < 0 || u >= 1 || n.k < 0.03) continue; this.marks.add(M.trail, n.x, n.z, n.w * (0.8 + 1.3 * u), 2.3, n.yaw, n.k * Math.pow(1 - u, 1.4) * Math.min(1, u * 14), 0, 0, 0, 0.25, n.tint); }
  }
  /** 主角身后那道真的留在水上的 V 形浪 */
  private wake(s: SeaState) { const h = s.hooked, d = h ? this.cast(h) : null, q = d?.of; { const v = q ? Math.hypot(q.vx, q.vz) : 0; this.trace(d, q, v, !!q && !!d && !d.out && d.under < 0.2 && d.up > 0.7 && q.mood === 'hooked' && v > 4, !!q && q.mood === 'hooked' && (q.surge || q.deed === 'charge' || q.deed === 'veer' || q.deed === 'burst')); } if (!d || !q || d.out) { this.vee.step(false, 0, 0, 0, 1, 0, 0); return; } const sp = Math.hypot(q.vx, q.vz), on = d.o.plow > 0.12 && d.under < 0.3 && q.mood !== 'leap' && q.mood !== 'flip' && q.mood !== 'belly' && sp > 2.5; const dx = q.vx / (sp || 1), dz = q.vz / (sp || 1), L = q.draw; this.vee.step(on, d.body.x + dx * L * 0.42, d.body.z + dz * L * 0.42, dx, dz, clamp(d.o.plow * 0.95 * smooth(2, 9, sp) + 0.1, 0, 1.45) * (1 - 0.35 * smooth(0.3, 1, this.st.seaAt(d.body.x, d.body.z) - d.body.y)), L * 0.08); if (on && q.mood === 'hooked') this.slice(s, q, sp); }
  /** 线切进水里的那一点：被拖着跑，划开一道白 */ private cutT = 0;
  private slice(s: SeaState, q: FishState, sp: number) { const p = this.tail, k = smooth(4, 11, sp) * smooth(0.1, 0.4, s.rope.tension), sea = this.st.seaAt(p.x, p.z); if (k < 0.1 || p.y - sea > 0.5) return; this.wakes.step(-9, p.x, p.z, q.vx, q.vz, k, 0.08); if ((this.cutT += this.dw) < 0.06) return; this.cutT = 0; this.st.ocean.foam(p.x, p.z, 0.5, 0.35 + 0.4 * k); this.fx.spray.toss(p.x, p.z, 3, { R: 0.06, out: 1.6, up: 2.4 + 1.6 * k, r: 0.08, vx: q.vx * 0.3, vz: q.vz * 0.3, dir: Math.atan2(-q.vz, -q.vx), arc: 1.6 }); }
  /** 犁开的水：两侧水帘、尾后水柱、白沫 */
  private water(d: Doll, q: FishState, s: SeaState, f: FrameInfo, L: number, sea: number, sp: number, air: boolean, belly: boolean) {
    const st = this.st, o = d.o, b = d.body; if (Math.hypot(q.x - s.boat.x, q.z - s.boat.z) > 75 || d.up < 0.7) return;
    if (belly) { // 吐泡、快缓过来时拍水
      if ((d.wt += f.dt) > 0.16) { d.wt = 0; const m = d.mouth, w = q.kind === 'mako' ? smooth(q.dur - 1.9, q.dur, q.t) : 0; this.bubble(m.x, Math.max(m.y, sea) + 0.05, m.z, 0.42 + 0.06 * L, q.vx, q.vz, 1); if (w > 0.1 && rnd() < w) { this.fx.spray.toss(d.tail.x, d.tail.z, 4, { out: 1.8 + w * 1.5, up: 2 + 2.4 * w, r: 0.1 }); st.ocean.foam(d.tail.x, d.tail.z, 0.8 + 0.12 * L, 0.6); } if (rnd() < 0.4) st.ocean.foam(b.x + rr(-0.5, 0.5) * L * 0.6, b.z + rr(-0.5, 0.5) * L * 0.6, 0.8, 0.22); }
      return;
    }
    if (air || d.under > 0.45) return; const mine = s.hooked === q && q.mood === 'hooked', turn = mine && q.kind === 'mako' && q.deed === 'turn' && q.dur >= 0.4, veer = mine && q.deed === 'veer', bolt = mine && q.deed === 'burst', flee = mine && (q.kind === 'mahi' || q.deed === 'flee'), jet = flee && q.surge;
    if (flee && !q.surge) { const id = 'f' + q.id; this.fx.veil.cut(id + 'L'); this.fx.veil.cut(id + 'R'); this.fx.veil.cut(id + 'T'); this.huff(d, q, L, sea, f.dt); return; } // 一没劲水帘就断，不拖着一片尾巴
    if (turn) { // 直起身子，底下的水翻白
      if ((d.vt += f.dt) > 0.05) { d.vt = 0; const r = L * 0.17; for (let i = 0; i < 2; i++) { const a = rnd() * TAU; st.ocean.foam(b.x + Math.cos(a) * r * 1.5, b.z + Math.sin(a) * r * 1.5, 0.8 + 0.12 * L, 0.75); } this.fx.spray.toss(b.x, b.z, 6, { R: r, out: 3.6, up: 5, r: 0.16 }); if ((++d.n4 & 3) === 0) st.ocean.disturb(b.x, b.z, L * 0.2, 0.5); } return;
    }
    const low = smooth(0.2, 1, sea - b.y) /* 0 贴着水面，1 在底下冲 */, k = o.plow * (jet ? smooth(1, 6, sp) : smooth(3, 10, sp)) * (1 - 0.42 * low); if (o.plow < 0.1 || sp < 2) { d.vt = 0; return; } if (mine && low > 0.05) this.fx.swells.hold('bow', 'bulge', b.x + (q.vx / sp) * L * 0.4, b.z + (q.vz / sp) * L * 0.4, L * 0.2, (0.3 + 0.32 * k) * low, f.dt, 12); d.vt += f.dt; if (d.vt < 0.036) return; d.vt = Math.min(d.vt - 0.036, 0.036);
    const dx = q.vx / sp, dz = q.vz / sp, rx = -dz, rz = dx, sq = Math.sqrt(L / 3), half = L * 0.075, cam = st.engine.camera.position, face = (rx * (cam.x - b.x) + rz * (cam.z - b.z)) / Math.max(1, Math.hypot(cam.x - b.x, cam.z - b.z)), rush = mine && (q.deed === 'charge' || bolt || jet), skid = mine && q.deed === 'turn', outer = Math.sign(d.turn) || 1, fwd = lerp(rush ? -0.06 : 0.22, -0.46, low), id = 'f' + q.id;
    if (k > 0.12) for (const e of [-1, 1]) { // 朝镜头那一侧压低，别挡着鱼
      const wide = veer || skid, w = wide ? Math.max(0.3, o.plow) * (e === outer ? 1 : 0.25) : k * (1 - 0.78 * clamp(face * e * 1.6)), hi = Math.min((1.2 + (wide ? 4.6 : 3.7) * w) * sq, (wide ? 9 : jet ? 4.6 : rush ? 7 : 5) + 1.6 * sq), out = (1.1 + (wide ? 2.7 : rush ? 1.1 : 1.7) * w) * sq; /* 拐弯时水全往外圈甩，甩成一面墙 */ R.ox = b.x + dx * L * fwd + rx * e * half; R.oz = b.z + dz * L * fwd + rz * e * half; R.oy = st.seaAt(R.ox, R.oz) - 0.03; R.sx = rx * e * 0.05 * L; R.sz = rz * e * 0.05 * L; R.sy = 0.02 * L; const fw = jet || bolt ? -0.06 : 0.3; /* 使劲冲的时候水是往后喷的 */ R.vx = dx * sp * fw + rx * e * out * 0.35; R.vz = dz * sp * fw + rz * e * out * 0.35; R.vy = hi * 0.12; R.wx = rx * e * out; R.wz = rz * e * out; R.wy = hi * rr(0.94, 1.06); if (jet || bolt) { R.wx -= dx * 3.2 * sq; R.wz -= dz * 3.2 * sq; } R.k = clamp(0.32 + w * 0.6); this.fx.veil.add(id + (e < 0 ? 'L' : 'R'), R, 0.6 + 0.16 * sq + 0.12 * w, { white: 0.16 + 0.18 * w }); }
    if (veer || skid) { const e = outer; this.fx.spray.toss(b.x + rx * e * half * 2, b.z + rz * e * half * 2, 5, { R: L * 0.1, out: 8, up: 6.5, r: 0.19, vx: dx * sp * 0.25, vz: dz * sp * 0.25, dir: Math.atan2(rz * e, rx * e), arc: 1.1, long: 0.05 }); st.ocean.foam(b.x + rx * e * L * 0.22, b.z + rz * e * L * 0.22, 0.7 + L * 0.2, 0.6); }
    if (o.tail > 0.12) { const j = rr(-0.12, 0.12) * L, hi = (1.1 + 1.9 * o.tail) * Math.min(sq, 1.25) * (1 - 0.45 * low), t = d.tail; R.ox = t.x + rx * j * 0.3; R.oz = t.z + rz * j * 0.3; R.oy = sea - 0.04; R.sx = R.sz = 0; R.sy = 0.05; R.vx = dx * sp * 0.2; R.vz = dz * sp * 0.2; R.vy = 0.3; R.wx = rx * j * 1.6 - dx * 1.4 * sq; R.wz = rz * j * 1.6 - dz * 1.4 * sq; R.wy = hi * rr(0.8, 1.15); R.k = clamp(0.3 + o.tail * 0.45); this.fx.veil.add(id + 'T', R, 0.46 + 0.12 * sq, { white: 0.45 }); }
    st.ocean.foam(b.x - dx * L * 0.12, b.z - dz * L * 0.12, 0.35 + L * 0.17, (0.1 + 0.16 * k) * (1 - 0.75 * low)); if (low > 0.3) st.ocean.foam(b.x + dx * L * 0.66, b.z + dz * L * 0.66, 0.4 + L * 0.07, 0.4 * k + 0.1); st.ocean.foam(d.tail.x, d.tail.z, 0.35 + L * 0.12, 0.12 + 0.2 * k);
    if ((++d.n4 & 3) === 0) { st.ocean.disturb(b.x, b.z, 0.5 + L * 0.1, 0.12 + 0.2 * k); this.fx.spray.drip(b.x + dx * L * 0.25, sea + 0.15, b.z + dz * L * 0.25, L * 0.7, dx * sp * 0.9, 4.2 * k * sq, dz * sp * 0.9, 2); }
    if (q.tilt > 0.12 && s.hooked === q) { const B = s.boat, ax = q.x - B.x, az = q.z - B.z; this.fx.spray.toss(b.x, b.z, 2 + 4 * q.tilt, { R: L * 0.12, out: 2.5 + 4 * q.tilt, up: 2 + 4.5 * q.tilt, r: 0.09 + 0.08 * q.tilt, vx: q.vx * 0.5, vz: q.vz * 0.5, dir: Math.atan2(az, ax), arc: 1.9 }); } // 歪着被拖过去，外侧整片水被刮起来
  }
  /** 喘的时候一口一口冒泡、身边一圈圈白水纹；憋着劲时水面先鼓起一个包，身下开了锅，越来越急 */
  private huff(d: Doll, q: FishState, L: number, sea: number, dt: number) {
    const b = d.body, k = q.brew, was = d.pb; if (k > 0.02) this.fx.swells.hold('brew', 'bulge', b.x, b.z, L * 0.3, 0.1 + 0.5 * k * k, dt, 14); this.marks.add(M.ripple, b.x, b.z, L * 0.95, L * 0.95, 0, 0.7 * (1 - k) * smooth(0.1, 0.8, q.t), 0, 0, (q.id * 0.37) % 1, 0.4); d.pb = d.gasp; if (k < 0.2 && was < 0.3 && d.gasp >= 0.3) { const m = d.mouth; for (let i = 0; i < 3; i++) this.bubble(m.x + rr(-0.25, 0.25), Math.max(m.y, sea) + 0.06, m.z + rr(-0.25, 0.25), 0.3 + 0.04 * L, q.vx, q.vz, 1); }
    if (d.o.plow > 0.2 && (d.wt += dt) > 0.07) { d.wt = 0; const e = Math.sign(d.o.roll) || 1, x = Math.cos(q.yaw) * e, z = -Math.sin(q.yaw) * e; this.fx.spray.toss(b.x + x * L * 0.14, b.z + z * L * 0.14, 5, { R: L * 0.12, out: 5, up: 4.6, r: 0.15, vx: q.vx * 0.4, vz: q.vz * 0.4, dir: Math.atan2(z, x), arc: 1.4, long: 0.05 }); this.st.ocean.foam(b.x, b.z, 0.5 + L * 0.2, 0.6); } // 打着趔趄：往哪边歪，哪边的水就被掀起来
    if (k < 0.05 || (d.vt += dt * (0.5 + k)) < 0.055) return; d.vt = 0; const t = d.tail, r = L * (0.16 + 0.12 * k), a = rnd() * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r; this.st.ocean.foam(b.x + x, b.z + z, 0.6 + 0.13 * L, 0.35 + 0.5 * k); this.fx.spray.toss(b.x + x, b.z + z, 4, { R: L * 0.1, out: 1.6 + 2 * k, up: 1.6 + 4 * k, r: 0.1 + 0.08 * k }); this.fx.spray.toss(t.x, t.z, 3, { R: 0.3, out: 2 + 3 * k, up: 2 + 3.4 * k, r: 0.12 }); if ((++d.n4 & 3) === 0) this.st.ocean.disturb(b.x, b.z, L * 0.2, 0.3 + 0.4 * k);
  }
  private bubble(x: number, y: number, z: number, r: number, vx: number, vz: number, up: number) { this.st.fx.kit.emit(1, { x, y, z, tex: TEX.bubble, ori: ORI.bill, c0: [0.9, 1, 1], a: 0.95, glow: 0.35, occl: 0.4, fin: 0.06, fout: 0.94, g: -1.2 * up, drag: 1.4, turb: 0.25, vx: vx * 0.8 + rr(-0.5, 0.5), vz: vz * 0.8 + rr(-0.5, 0.5), vy: rr(0.8, 1.6) * up, s0: 0.05 * r + 0.02, s1: rr(0.3, 0.6) * r, life: rr(0.7, 1.2) }, undefined, true); }

  // ───── 身上的光、甩下来的水 ─────
  private wear(d: Doll, q: FishState, f: FrameInfo, L: number, air: boolean, belly: boolean, up: boolean) {
    const h = this.fx.pops, b = d.body; if ((d.big || belly) && d.up > 0.9 && rnd() < f.dt * (belly ? 5 : 4)) { const a = rr(-0.42, 0.42) * L; h.add({ x: b.x + d.dir.x * a, y: Math.max(b.y, this.st.seaAt(b.x, b.z)) + rr(0.1, 0.35) * L * 0.4, z: b.z + d.dir.z * a, vx: q.vx, vz: q.vz, kind: P.spark, r0: L * rr(0.12, 0.22) + 0.15, r1: 0.06, life: rr(0.35, 0.6), a: WHITE, b: d.big ? GOLD : PALE, rot: rnd(), up: 1 }); } // 大金的鳞、翻着的肚皮上闪几点光
    if (belly) this.marks.add(M.ripple, b.x, b.z, L * 0.98, L * 0.98, 0, smooth(0.5, 1.4, q.t) * 0.7, 0, 0, 0, 0.4);
    const id = 'f' + q.id; if (!air || d.body.y < this.st.seaAt(b.x, b.z)) { if (d.flown > 0) { d.flown = 0; this.fx.veil.cut(id + 'A'); this.fx.veil.cut(id + 'B'); } return; }
    d.flown += f.dt; if ((d.wt += f.dt) < (up ? 0.013 : 0.03)) return; d.wt = 0; const sp = Math.hypot(q.vx, q.vy, q.vz) || 1, cam = this.st.engine.camera.position, flip = q.mood === 'flip', calm = d.rv >= 0 && d.rv < full(d) + 0.5 /* 正亮花色：水都甩开，别裹在身上 */, thick = (up ? clamp(1.7 - 1.9 * (q.t / q.dur)) : clamp((flip ? 1.6 : 1.4) - d.flown * 2.3)) * (calm ? 1 - smooth(0, 0.2, d.rv) : 1);
    AZ.set(q.vx, q.vy, q.vz).divideScalar(sp); AX.set(cam.x - b.x, cam.y - b.y, cam.z - b.z).cross(AZ).normalize(); if (thick > 0.08) { const w = L * 0.3, g = L * 0.16, t = d.tail; R.ox = t.x * 0.7 + b.x * 0.3 - AX.x * w * 0.5 - AZ.x * g; R.oy = t.y * 0.7 + b.y * 0.3 - AX.y * w * 0.5 - AZ.y * g; R.oz = t.z * 0.7 + b.z * 0.3 - AX.z * w * 0.5 - AZ.z * g; R.sx = AX.x * w; R.sy = AX.y * w; R.sz = AX.z * w; R.vx = q.vx * 0.3; R.vy = Math.max(0, q.vy) * 0.3 + 0.4; R.vz = q.vz * 0.3; R.wx = AX.x * 0.7; R.wy = AX.y * 0.7; R.wz = AX.z * 0.7; R.k = thick; this.fx.veil.add(id + 'A', R, 0.42, { white: 0.05, g: 8, along: true }); if (flip) { AY.crossVectors(AX, AZ).normalize(); R.ox += AX.x * w * 0.5 - AY.x * w * 0.4; R.oy += AX.y * w * 0.5 - AY.y * w * 0.4; R.oz += AX.z * w * 0.5 - AY.z * w * 0.4; R.sx = AY.x * w * 0.8; R.sy = AY.y * w * 0.8; R.sz = AY.z * w * 0.8; this.fx.veil.add(id + 'B', R, 0.42, { white: 0.1, g: 8, along: true }); } }
    if (calm) return; this.fx.spray.drip(b.x, b.y, b.z, L * 0.85, q.vx, Math.max(q.vy, -2), q.vz, up ? 2 : flip ? 4 : 3); if (rnd() < (up ? 0.12 : flip ? 0.7 : 0.45)) { const a = rr(-0.45, 0.45) * L; h.add({ x: b.x + d.dir.x * a, y: b.y + d.dir.y * a + rr(-0.12, 0.12) * L, z: b.z + d.dir.z * a, vx: q.vx, vy: q.vy, vz: q.vz, kind: P.spark, r0: L * rr(0.1, 0.24), r1: L * 0.05, life: rr(0.18, 0.36), a: WHITE, b: rnd() < 0.5 ? WHITE : AQUA, rot: rr(-0.3, 0.3), up: L * 0.25 }); }
  }
  /** 天上那条鱼投在水面上的影子 */
  private below(d: Doll, L: number, sea: number, air: boolean) { const b = d.body, hi = b.y - sea; if (hi > 0.12 * L && (air || hi > 0.4 * L)) this.marks.add(M.shadow, b.x, b.z, L * 0.6 * (1 + 0.03 * hi), L * 0.6 * (1 + 0.03 * hi), Math.atan2(-d.dir.x, -d.dir.z), smooth(0.12 * L, 0.12 * L + 0.8, hi), clamp(hi / 7), 0, 0, 0.2); }
  /** 潜水艇：沉下去翻一圈漩；躲在船底下只见一团越来越浓的大影子；认准了哪儿，那儿的影子就越长越大，水从底下翻白、冒泡、鼓起来 */
  private deep(d: Doll, q: FishState, L: number, sea: number, dive: boolean, dt: number) {
    if ((d.sinkT += dt) < 1.6) { const u = d.sinkT / 1.6, w = L * 0.78 * (0.75 + 0.4 * u); this.marks.add(M.whirl, d.sx, d.sz, w, w, 0, 1, u, 0, 0, 0.3); if (u < 0.75 && rnd() < dt * 34) { const a = rnd() * TAU, e = L * 0.3 * Math.sqrt(rnd()); this.bubble(d.sx + Math.cos(a) * e, this.st.seaAt(d.sx, d.sz) + 0.05, d.sz + Math.sin(a) * e, 0.7, 0, 0, 1); } if (rnd() < dt * 9) { const a = rnd() * TAU; this.st.ocean.foam(d.sx + Math.cos(a) * w * 0.8, d.sz + Math.sin(a) * w * 0.8, 0.9, 0.45); } }
    if (!dive) return; const rise = q.deed === 'rise', b = d.body; if (!rise && rnd() < dt * 8) { const a = rr(-0.4, 0.4) * L; this.bubble(b.x - Math.sin(q.yaw) * a, sea + 0.05, b.z - Math.cos(q.yaw) * a, 0.7, 0, 0, 1); }
    if (!rise) return; const T = RULE.mako.rise, n = 1 - clamp(q.landT / T), x = q.landX, z = q.landZ, R = RULE.mako.r, y = this.st.seaAt(x, z); this.marks.add(M.boil, x, z, R * 1.7, R * 1.7, 0, smooth(0, 0.12, q.t), 0.35 + 0.65 * n, 0.15 + 0.85 * n, 0, 0.35); this.fx.swells.hold('rise', 'bulge', x, z, R * 0.95, 0.15 + 0.9 * n * n, dt, 12);
    if (rnd() < dt * (14 + 24 * n)) { const a = rnd() * TAU, e = R * Math.sqrt(rnd()) * 0.95; this.bubble(x + Math.cos(a) * e, y + 0.1, z + Math.sin(a) * e, 0.6 + 0.8 * n, 0, 0, 1.4); if (rnd() < 0.3 + 0.6 * n) { this.fx.spray.toss(x + Math.cos(a) * e, z + Math.sin(a) * e, 3, { R: 0.2, out: 1.2, up: 2 + 5.5 * n, r: 0.1 + 0.08 * n }); this.st.ocean.foam(x + Math.cos(a) * e, z + Math.sin(a) * e, 1.2, 0.4 + 0.6 * n); } }
  }
  /** 还立着的水柱 */ private spouts: { x: number; z: number; t: number; h: number; s: number }[] = [];
  private pillars(dt: number) { for (let i = this.spouts.length - 1; i >= 0; i--) { const q = this.spouts[i]!; if ((q.t += dt) > 1.25) { this.spouts.splice(i, 1); continue; } this.marks.add(M.spout, q.x, q.z, q.h * 0.36, q.h, 0, 0.97, q.t / 1.25, q.s, 0, -4.5); } } // 往后垫一点：船和鱼在它前头
  /** 从水底顶破水面：一根又高又粗的水柱 */
  private erupt(x: number, z: number, L: number, hue: C3) {
    const st = this.st, y = st.seaAt(x, z), sp = this.fx.spray; this.spouts.push({ x, z, t: 0, h: 13, s: rnd() }); sp.hit(x, z, 5.5, { n: 18, tall: 1.25 }); for (let i = 0; i < 3; i++) sp.toss(x, z, 22, { R: 0.9, out: 3.2 + 1.6 * i, up: 15.5 - 3 * i, r: 0.24, long: 0.05, t0: 0.05 * i });
    this.burst(x, y + 1, z, 0.9 + L * 0.28, hue, WHITE, 14, 0, 0, true); this.shock(x, z, 1.2, 9, 1); this.fx.swells.ring(x, z, 0.6, 7, 0.9); st.ocean.disturb(x, z, 3, 2.2); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, r = 1.4 + (i % 3) * 1.1; st.ocean.foam(x + Math.cos(a) * r, z + Math.sin(a) * r, 1.7, 0.9); }
  }
  /** 横着甩起一面水墙：朝 (dx, dz) 推出去，wide 半宽 */
  private wall(x: number, z: number, dx: number, dz: number, wide: number, up: number) {
    const st = this.st, a = Math.atan2(dz, dx); for (let i = -2; i <= 2; i++) { const px = x - dz * i * wide * 0.5 + dx * 0.6, pz = z + dx * i * wide * 0.5 + dz * 0.6, k = 1 - 0.14 * Math.abs(i); st.fx.kit.sheet({ x: px, y: st.seaAt(px, pz), z: pz, t0: 0.03 * Math.abs(i), r: 0.55, vr: 1.8, vy: up * k, T: 0.24, life: 0.85, drift: [dx * 6, dz * 6], white: 0.5, jag: 0.7, drag: 0.1, rep: 3 }); st.ocean.foam(px + dx * 1.2, pz + dz * 1.2, 1.5, 0.85); this.fx.spray.toss(px, pz, 9, { R: 0.4, out: 9, up: up * 0.95, r: 0.22, dir: a, arc: 1.3, long: 0.055 }); } st.ocean.disturb(x + dx, z + dz, 1.8, 1);
  }
  /** 歪过一半了：肚皮一翻，啪地甩出一大片水。这就是「再使把劲就翻」 */
  private tip(d: Doll, L: number, sea: number) {
    const b = d.body, v = d.m.v, h = this.fx.pops, cam = this.st.engine.camera.position, a = Math.atan2(cam.z - b.z, cam.x - b.x); this.shock(b.x, b.z, L * 0.3, L * 1.1 + 1, 0.55); h.add({ x: b.x, y: sea + 0.6, z: b.z, vx: v.x * 0.8, vz: v.z * 0.8, kind: P.rays, r0: L * 0.4, r1: L * 0.95, life: 0.32, a: WHITE, b: this.hue(d), w: 13, rot: rnd() * 6, up: -L * 0.5 }); this.fx.spray.toss(b.x, b.z, 16, { R: L * 0.15, out: 6, up: 6, r: 0.18, vx: v.x * 0.4, vz: v.z * 0.4, dir: a + Math.PI, arc: 2.6 });
  }
  /** 嘴边的连接环：线一松它就晃，越松晃得越厉害，亮点一荡一荡；松过六成开始冒火星，再不收紧就甩掉了 */
  private hook(d: Doll, q: FishState, air: boolean, belly: boolean, dt: number) {
    if (belly || q.loose < 0.08) return; if ((d.ht += dt) < 0.045) return; d.ht = 0; const m = d.mouth, k = Math.min(1, q.loose + 0.12 * d.wob), v = d.m.v, w = Math.sin(clock.now * (9 + 9 * q.loose)) * (0.12 + 0.4 * k + 0.55 * d.wob), h = this.fx.pops, e = this.st.engine.camera.matrixWorld.elements, x = m.x + e[0]! * w, y = Math.max(m.y, this.st.seaAt(m.x, m.z) + 0.15) - 0.2 * k, z = m.z + e[2]! * w;
    h.add({ x, y, z, vx: v.x, vy: air ? v.y : 0, vz: v.z, kind: P.spark, r0: 0.5 + 0.95 * k, r1: 0.4 + 0.6 * k, life: 0.09, a: WHITE, b: PALE, rot: 0.4 * w, up: TOP, free: true }); if (k > 0.6 && rnd() < 0.4) h.add({ x, y, z, vx: v.x * 0.5 + rr(-2.5, 2.5), vy: rr(1, 4), vz: v.z * 0.5 + rr(-2.5, 2.5), g: 9, kind: P.spark, r0: 0.35, r1: 0.05, life: 0.35, a: WHITE, b: PALE, rot: rnd(), up: TOP });
  }
  /** 水花不许盖住主角 */
  private guard() { const d = this.held ?? this.lead; if (!d || !d.v.object.visible || d.under > 0.4) { KEEP[2]!.w = KEEP[3]!.w = 0; return; } const L = d.m.L * (1 - 0.4 * d.o.red); KEEP[2]!.set(d.nose.x, d.nose.y, d.nose.z, L * 0.17); KEEP[3]!.set(d.tail.x, d.tail.y, d.tail.z, L * 0.13); } // 它发怒时就是要翻白水，护得窄一点

  // ───── 到手、退场 ─────
  /** 从空中或水面那一刻的位置顺到手里，横举着给镜头看，扭 */
  private lifted(d: Doll, s: SeaState, f: FrameInfo) {
    this.grab.lerp(this.grip, 1 - Math.exp(-13 * this.dr)); const h = s.held!, t = (this.heldT += this.dr), b = this.st.pose, g = this.grab, mako = d.kind === 'mako', L = h.draw * lerp(1, mako ? 0.6 : d.big ? 0.72 : 0.86, smooth(0, 0.3, t)), up = smooth(0.1, 0.4, t), hop = Math.abs(Math.sin(t * 7.4)) * 0.1 * up, side = this.side; Object.assign(this.zero(), { jaw: 0.75, fin: 0.8, lit: 0.22 * Math.exp(-t * 4), red: 0 }); this.ease(d, this.g, 12); d.turn = 0; d.vis = 1; this.wore = h.temper; if (d.rv < 0) { d.coat = d.real = h.coat; d.rv = 9; d.step = 9; } this.bare(d, null, true);
    d.f.anim = 'shake'; d.f.animT = undefined; d.f.speed = 6; d.f.hurt = 0; this.shy(d, s, L * 0.5); this.put(d, b.x + g.x + RX * d.du, b.y + g.y + 0.04 * L + hop, b.z + g.z + RZ * d.du, K + (side * Math.PI) / 2 + Math.sin(t * 13) * 0.14 * up, -0.05 + Math.sin(t * 10) * 0.12 * up, -side * (0.35 + Math.sin(t * 12) * 0.18 * up), L, 1, 'held', 6.5); this.move(d, f); d.v.setFx('shadow', 0); d.v.setFx('glow', 0); this.tint(d, d.big ? RICH : d.hide?.edge ?? EDGE, d.o.lit, 1.15, 0.9); this.motes(d, f.dt, s.boat.vx, 0, s.boat.vz);
    if ((d.wt += f.dt) > 0.05) { d.wt = 0; const p = d.body, vx = s.boat.vx, vz = s.boat.vz; this.fx.spray.drip(p.x, p.y - 0.05, p.z, L * 0.8, vx * 1.8, -0.4, vz * 1.8, 1, true); if (rnd() < 0.45) this.fx.pops.add({ x: p.x + d.dir.x * rr(-0.45, 0.45) * L, y: p.y + rr(-0.1, 0.25) * L * 0.6, z: p.z + d.dir.z * rr(-0.45, 0.45) * L, vx, vz, kind: P.spark, r0: L * 0.15 + 0.1, r1: 0.05, life: 0.32, a: WHITE, b: d.big ? GOLD : this.hue(d), up: 0.8, free: true }); }
  }
  private leave(d: Doll, how: 'box' | 'eat') { d.out = how; d.outT = 0; const b = this.st.pose; d.from.copy(d.m.at); if (how === 'box') d.from.sub(V.set(b.x, b.y, b.z)); d.fromL = d.m.L; }
  /** 不许凭空没了：从手里落进船舱，或者被一口吸进大鱼嘴里 */
  private leaving(d: Doll, f: FrameInfo) {
    const b = this.st.pose, eat = d.out === 'eat', k = clamp((d.outT += eat ? this.dr : f.dt) / (eat ? 0.2 : 0.42)), e = eat ? k * k : k * k * (3 - 2 * k); d.f.anim = 'shake'; d.f.speed = 5; this.bare(d, null, true);
    if (eat) { const m = this.eater?.mouth ?? d.from; this.put(d, lerp(d.from.x, m.x, e), lerp(d.from.y, m.y, e), lerp(d.from.z, m.z, e), d.yaw0 + k * 2, 0, k * 5, d.fromL * (1 - 0.92 * e), 1, 'eat', 30); }
    else { const c = Math.cos(b.yaw), n = Math.sin(b.yaw), z = 0.75; this.put(d, b.x + lerp(d.from.x, z * n, e), b.y + lerp(d.from.y, 0.45, e) + 1.2 * k * (1 - k), b.z + lerp(d.from.z, z * c, e), K + (this.side * Math.PI) / 2 + k * 3 * this.side, -0.5 * k, 0, d.fromL * (1 - 0.92 * e * e), 1, 'box', 12); }
    this.move(d, f); this.tint(d, d.big ? RICH : EDGE, 0, 1, 0.9); if (k >= 1) this.free(d);
  }

  // ───── 线的另一头 ─────
  /** 小船上那只抓着绳子的手 */
  private skiffHand(s: SeaState, out: THREE.Vector3) { if (this.mate && this.mate.lengthSq() > 1) return out.copy(this.mate); const k = s.skiff, a = 0.7; return out.set(k.x + Math.sin(k.yaw) * a, this.st.seaAt(k.x, k.z) + 1.3, k.z + Math.cos(k.yaw) * a); }
  /** 绳尾连在哪儿。换了东西就从原处顺过去，绳子不会一下甩到别处 */
  private end(s: SeaState) {
    const r = s.rope, key = r.tail === 'fish' && s.hooked ? 'f' + s.hooked.id : r.tail; if (key === 'none') { this.tailKey = key; this.slip.set(0, 0, 0); return; } if (key[0] === 'f' && s.hooked) { const d = this.cast(s.hooked), b = d.body, L = d.m.L, tip = this.st.tip; TB.crossVectors(d.dir, TA.set(0, 1, 0)); if (TB.lengthSq() < 0.05) TB.set(this.st.engine.camera.matrixWorld.elements[0]!, 0, this.st.engine.camera.matrixWorld.elements[2]!); TB.normalize(); const e = clamp(((tip.x - b.x) * TB.x + (tip.z - b.z) * TB.z) / 2.5, -1, 1); V.copy(d.nose).addScaledVector(d.dir, -0.055 * L).lerp(d.mouth, 0.2).addScaledVector(TB, 0.03 * L * e); if (s.hooked.mood === 'hooked') V.y = Math.max(V.y, this.st.seaAt(V.x, V.z) + 0.04); /* 钩在嘴角、朝着竿这一侧，不压在眼睛和脸上 */ if (d.under > 0.01) V.lerp(TA.set(b.x, Math.max(b.y, this.st.seaAt(b.x, b.z) - 1.3), b.z), smooth(0, 1, d.under)); } // 潜在水下时头朝哪儿都有，绳子只认身子正上方那一点，不跟着嘴甩
     else if (key === 'skiff') this.skiffHand(s, V); else { const q = s.bait, y = this.st.seaAt(q.x, q.z) + 0.35; V.set(q.x, q.air ? Math.max(y, q.y) : y, q.z); } // 饵由竿那边画，这里只说线该连到哪儿
    if (key !== this.tailKey) { if (this.tailKey === 'none') this.slip.set(0, 0, 0); else this.slip.copy(this.tailWas).addScaledVector(this.tailV, this.dw).sub(V); this.tailKey = key; } this.slip.multiplyScalar(Math.exp((key === 'skiff' ? -8 : -16) * this.dr)); this.tail.copy(V).add(this.slip); if (this.dw > 1e-5) this.tailV.copy(this.tail).sub(this.tailWas).divideScalar(this.dw).clampLength(0, 45); this.tailWas.copy(this.tail);
  }

  // ───── 一次性的 ─────
  /** 干净的爆点：一记锯齿闪、一把放射光条、几粒星屑，跟着 vx vz 走。垫在鱼身后，不挡鱼。'dots' 只要星屑 */
  private burst(x: number, y: number, z: number, r: number, a: C3, b: C3, n = 8, vx = 0, vz = 0, loud: boolean | 'dots' = false) {
    const h = this.fx.pops; if (loud !== 'dots') { h.add({ x, y, z, vx, vz, kind: P.bang, r0: r * 0.55, r1: r * 1.25, life: 0.18, a: WHITE, b: a, w: 13, rot: rnd() * 6, up: -r * 0.35 }); h.add({ x, y, z, vx, vz, kind: P.rays, r0: r * 0.8, r1: r * 2.6, life: 0.4, a: WHITE, b: a, w: 15, rot: rnd() * 6, up: -r * 0.2 }); if (loud) h.add({ x, y, z, vx, vz, kind: P.rays, r0: r * 1.2, r1: r * 3.6, life: 0.5, t0: 0.05, a: WHITE, b, w: 11, rot: rnd() * 6, up: -r * 0.6 }); } const e = this.st.engine.camera.matrixWorld.elements;
    for (let i = 0; i < n; i++) { const t = (i / n) * TAU + rnd(), v = r * rr(2.2, 4.6), c = Math.cos(t) * v, s = Math.sin(t) * v; h.add({ x, y, z, vx: vx + e[0]! * c + e[4]! * s, vy: e[1]! * c + e[5]! * s + r, vz: vz + e[2]! * c + e[6]! * s, g: 5, kind: P.spark, r0: r * rr(0.24, 0.4), r1: r * 0.05, life: rr(0.45, 0.8), a: WHITE, b: i & 1 ? a : b, rot: rnd(), up: TOP }); }
  }
  /** 水花往外推的碎沫弧：断断续续、一下就散、总比落点圈小。整圈的实边只留给落点圈 */
  private shock(x: number, z: number, r0: number, r1: number, life = 0.8, al = 0.9) { const R = Math.min(r1, 2.9); this.fx.pops.add({ x, y: this.st.seaAt(x, z) + 0.06, z, kind: P.shock, flat: true, r0: Math.min(r0, 0.4 * R), r1: R, life: Math.min(life, 0.38), w: 0.34, al: al * 0.75, up: 0.5 }); }
  /** 砸水：矮而开的水冠、往外抛的水珠、一圈圈白沫 */
  private crash(x: number, z: number, size: number, k = 1, vx = 0, vz = 0, ring = true) {
    const st = this.st, y = st.seaAt(x, z), sq = Math.sqrt(size); this.fx.spray.hit(x, z, Math.min(6, size * 1.1), { vx, vz, tall: Math.min(1.1, k) }); st.fx.kit.sheet({ x, y, z, t0: 0.05, r: size * 0.34, vr: 2.8 * sq, vy: (2.2 + 0.9 * sq) * k, T: 0.22, life: 0.75, drift: [vx, vz], white: 0.6, jag: 0.6, drag: 0.12, rep: 5 }); if (ring) this.shock(x, z, size * 0.3, size * 1.8 + 1, 0.9);
    st.ocean.disturb(x, z, size, 1.2); st.ocean.foam(x, z, size * 0.6 + 0.4, 0.8); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; st.ocean.foam(x + Math.cos(a) * size, z + Math.sin(a) * size, 0.5 + size * 0.25, 0.55); }
  }
  /** 起跳顶破水面 */
  private spring(x: number, z: number, size: number) { this.fx.spray.hit(x, z, Math.min(4.5, 0.5 + size * 0.6), { n: 16, tall: 1.05 }); this.shock(x, z, size * 0.25, size * 0.85 + 0.6, 0.6, 0.7); this.st.ocean.foam(x, z, 0.6 + size * 0.4, 0.9); this.st.ocean.disturb(x, z, size * 0.5, 0.8); }
  private by(id: number) { return this.dolls.find((d) => d.id === id) ?? null; }
  event(e: SeaEvent, s: SeaState) {
    if (!this.dolls.length) return; const st = this.st, sp = this.fx.spray, b = st.pose; switch (e.k) {
      case 'hopbait': sp.hit(e.x, e.z, 0.6, { quiet: true, n: 7 }); this.shock(e.x, e.z, 0.3, 1.9, 0.6); st.ocean.disturb(e.x, e.z, 0.7, 0.5); break;
      case 'plop': { if (e.v > 0.3 && s.fish.some((q) => q.mood === 'belly' && q.t < 0.05)) break; const v = 0.4 + e.v * 3.2; sp.hit(e.x, e.z, v, { n: 6 + 10 * e.v }); this.shock(e.x, e.z, 0.3 + 0.8 * e.v, 0.5 + 5.6 * e.v, 0.5 + 0.5 * e.v, 0.55 + 0.4 * e.v); st.ocean.foam(e.x, e.z, 0.8 + 1.8 * e.v, 0.8); break; }
      case 'spook': { const d = this.by(e.id); if (!d) break; const L = d.m.L, x = d.tail.x, z = d.tail.z; d.jolt = 1; sp.toss(x, z, 10, { R: 0.3, out: 3.2, up: 2.8, r: 0.11, dir: Math.atan2(-d.dir.z, -d.dir.x), arc: 1.9 }); for (let i = 0; i < 3; i++) st.ocean.foam(x + rr(-0.5, 0.5) * L * 0.3, z + rr(-0.5, 0.5) * L * 0.3, 0.6 + 0.14 * L, 0.75); st.ocean.disturb(x, z, 0.8, 0.6); break; } // 尾巴一甩窜走，水面上留一小片白
      case 'whiff': { const L = this.by(e.id)?.m.L ?? 3; sp.hit(e.x, e.z, 0.8 + L * 0.28, { n: 12 }); this.shock(e.x, e.z, L * 0.15, L * 0.8 + 0.8); sp.toss(e.x, e.z, 8, { out: 3.4, up: 4.4, r: 0.12 }); break; }
      case 'bite': { const d = this.by(e.id), L = d?.m.L ?? 3, y = st.seaAt(e.x, e.z) + 0.7; if (d) { d.gulp = 0.6; d.front = 0; d.rv = -1; } this.crash(e.x, e.z, 0.8 + L * 0.26, 1, (d?.m.v.x ?? 0) * 0.25, (d?.m.v.z ?? 0) * 0.25, false); this.burst(e.x, y, e.z, 0.6 + L * 0.17, PALE, AQUA, 9, (d?.m.v.x ?? 0) * 0.6, (d?.m.v.z ?? 0) * 0.6, true); break; }
      case 'steal': { const d = this.by(e.id), old = this.by(this.hookId); if (old && old !== d && old.m.live) { this.eater = d; this.leave(old, 'eat'); } if (!d) break; const L = d.m.L, m = d.mouth; d.gulp = 1; d.front = 0; d.rv = -1; this.crash(e.x, e.z, 1.2 + L * 0.42, 1.15, d.m.v.x * 0.25, d.m.v.z * 0.25); this.burst(m.x, Math.max(m.y, st.seaAt(m.x, m.z)) + 0.6, m.z, 0.9 + L * 0.26, AQUA, WHITE, 14, d.m.v.x * 0.7, d.m.v.z * 0.7, true); sp.toss(e.x, e.z, 22, { R: L * 0.15, out: 7, up: 7.5, r: 0.17, long: 0.05 }); break; }
      case 'turn': { const d = this.by(e.id); if (!d) break; const p = d.body, L = d.m.L, q = d.of; if (q && q.dur < 0.4) { const v = d.m.v, l = Math.hypot(v.x, v.z) || 1; this.wall(p.x, p.z, v.x / l, v.z / l, L * 0.42, 7.5); this.burst(p.x, st.seaAt(p.x, p.z) + 0.7, p.z, 0.7 + L * 0.16, this.hue(d), AQUA, 8); break; } this.crash(p.x, p.z, 0.9 + L * 0.27, 1, 0, 0, false); for (const t of [0.28, 0.56]) st.fx.kit.later(t, () => { if (d.o.red > 0.5 && d.v.object.visible) sp.hit(d.body.x, d.body.z, 0.8 + d.m.L * 0.2, { quiet: true, n: 9, tall: 0.9 }); }); this.fx.pops.add({ x: p.x, y: st.seaAt(p.x, p.z) + 0.3 * L, z: p.z, kind: P.rays, r0: L * 0.45, r1: L * 1.15, life: 0.5, a: WHITE, b: this.hue(d), w: 15, rot: rnd() * 6, up: -L * 0.5 }); break; }
      case 'charge': { const d = this.by(e.id); if (!d) break; const t = d.tail, L = d.m.L, a = Math.atan2(-d.dir.z, -d.dir.x); for (const i of [-1, 1]) sp.toss(t.x, t.z, 12, { out: 6, up: 5.5, r: 0.17, dir: a + i * 0.7, arc: 0.8, long: 0.05 }); sp.hit(t.x, t.z, 0.7 + L * 0.34, { n: 10 }); st.ocean.foam(t.x, t.z, 0.8 + L * 0.35, 0.95); break; }
      case 'feint': { const d = this.by(e.id); if (!d) break; const p = d.nose, v = d.m.v, l = Math.hypot(v.x, v.z) || 1, L = d.m.L; this.wall(p.x, p.z, v.x / l, v.z / l, L * 0.62, 9); this.burst(p.x, st.seaAt(p.x, p.z) + 0.8, p.z, 0.8 + L * 0.2, this.hue(d), WHITE, 10, 0, 0, true); this.shock(p.x, p.z, 1, L + 2, 0.7); break; }
      case 'sink': { const d = this.by(e.id); if (!d) break; const p = d.body, t = d.tail, L = d.m.L; d.sinkT = 0; d.sx = p.x; d.sz = p.z; st.ocean.disturb(p.x, p.z, L * 0.4, -1.2); sp.toss(p.x, p.z, 12, { R: L * 0.25, out: 4, up: 4, r: 0.14 }); sp.toss(t.x, t.z, 18, { R: 0.5, out: 3.5, up: 8.5, r: 0.18, long: 0.05 }); break; }
      case 'rise': st.ocean.disturb(e.x, e.z, 1.6, -0.6); break;
      case 'burst': { const d = this.by(e.id); if (!d) break; const t = d.tail, L = d.m.L, a = Math.atan2(-d.dir.z, -d.dir.x); sp.toss(t.x, t.z, 26, { R: 0.5, out: 10, up: 7, r: 0.21, dir: a, arc: 1.5, long: 0.06 }); sp.hit(t.x, t.z, 1 + L * 0.42, { n: 14, tall: 1.15 }); this.shock(t.x, t.z, 0.8, L + 1.5, 0.6); this.burst(t.x, st.seaAt(t.x, t.z) + 0.5, t.z, 0.6 + L * 0.16, this.hue(d), WHITE, 8); st.ocean.foam(t.x, t.z, 1 + L * 0.4, 1); break; }
      case 'ram': { const d = s.hooked ? this.by(s.hooked.id) : null; if (d && d.under > 0.4) { this.erupt(e.x, e.z, d.m.L, this.hue(d)); d.breach = 1; } break; }
      case 'surge': { // 它撒开劲了：尾巴一拍，身下炸开一大片水
        const d = this.by(e.id), q = d?.of; if (!d || !q || q.mood !== 'hooked' || !q.surge || d.gulp > 0.25 || d.under > 0.3) break; const L = d.m.L, t = d.tail, p = d.body, y = st.seaAt(p.x, p.z), a = Math.atan2(-d.dir.z, -d.dir.x), hue = this.hue(d), big = q.kind === 'mako'; d.kick = 1;
        sp.hit(p.x - d.dir.x * L * 0.2, p.z - d.dir.z * L * 0.2, 0.8 + L * 0.42, { n: 14, tall: 1.2, vx: d.m.v.x * 0.2, vz: d.m.v.z * 0.2 }); for (const i of [-1, 1]) sp.toss(t.x, t.z, big ? 16 : 10, { R: 0.4, out: 8.5, up: 6.8, r: 0.2, dir: a + i * 0.55, arc: 0.7, long: 0.055 }); this.shock(p.x, p.z, L * 0.3, L * 1.05 + 1.2, 0.6); this.burst(t.x, y + 0.5, t.z, 0.6 + L * 0.17, hue, WHITE, 8, d.m.v.x * 0.3, d.m.v.z * 0.3); st.ocean.foam(p.x, p.z, 0.8 + L * 0.34, 1); st.ocean.disturb(p.x, p.z, L * 0.3, 0.9); break; }
      case 'spent': { // 泄了气：长出一口气，身子往水里一沉
        const d = this.by(e.id), q = d?.of; if (!d || !q || q.mood !== 'hooked' || q.surge || q.deed === 'turn' || q.deed === 'charge') break; const L = d.m.L, p = d.body, m = d.mouth, y = st.seaAt(p.x, p.z); d.gasp = 0; for (let i = 0; i < 7; i++) this.bubble(m.x + rr(-0.4, 0.4), Math.max(m.y, y) + 0.08, m.z + rr(-0.4, 0.4), 0.5 + 0.07 * L, d.m.v.x * 0.4, d.m.v.z * 0.4, 1.3);
        st.ocean.disturb(p.x, p.z, L * 0.35, -0.6); st.ocean.foam(p.x, p.z, 0.6 + L * 0.22, 0.5); break; }
      case 'loosen': { const d = this.by(e.id); if (!d) break; if (!s.rope.reeling) d.wob = 1; const m = d.mouth, y = Math.max(m.y, st.seaAt(m.x, m.z) + 0.3), n = 5 + Math.round(11 * e.v); for (let i = 0; i < n; i++) { const a = rnd() * TAU, v = rr(2, 4.5 + 3 * e.v); this.fx.pops.add({ x: m.x, y, z: m.z, vx: Math.cos(a) * v + d.m.v.x * 0.3, vy: rr(3, 6.5 + 2 * e.v), vz: Math.sin(a) * v + d.m.v.z * 0.3, g: 12, kind: P.spark, r0: rr(0.45, 0.8 + 0.45 * e.v), r1: 0.06, life: rr(0.45, 0.85), a: WHITE, b: PALE, rot: rnd(), up: TOP }); } this.fx.pops.add({ x: m.x, y, z: m.z, kind: P.rays, r0: 0.4, r1: 1.1 + 1.2 * e.v, life: 0.28, a: WHITE, b: PALE, w: 9, rot: rnd() * 6, up: 1 }); sp.toss(m.x, m.z, 6 + 8 * e.v, { out: 3, up: 5, r: 0.13 }); break; }
      case 'frenzy': this.boil.start(e.x, e.z); break;
      case 'leap': { const d = this.by(e.id), q = d?.of; if (d) d.flown = 0; if (!d || !q || (q.temper === 'skip' && q.hops < 2)) { this.spring(e.x, e.z, e.size); break; } d.exit = e.size; d.side = wrapPi(q.yaw - K) >= 0 ? 1 : -1; break; } // 从水下起跳的：等鼻尖真顶破水面才炸水花；打水漂后两蹦本来就在水面上，当下就炸
      case 'flip': { const d = this.by(e.id), y = st.seaAt(e.x, e.z), L = e.size, big = e.how !== 'crash'; if (d) d.flown = 0; if (e.how === 'breach') { if (d) d.breach = 1; this.erupt(e.x, e.z, L, this.hue(d)); break; } this.crash(e.x, e.z, 0.8 + L * 0.42, 1.1); sp.toss(e.x, e.z, 26, { R: L * 0.2, out: 6 + L * 0.4, up: 6.5 + L * 0.35, r: 0.17, long: 0.05 }); this.burst(e.x, y + 0.6 + L * 0.12, e.z, 0.6 + L * (big ? 0.34 : 0.26), this.hue(d), AQUA, big ? 14 : 8, 0, 0, true); this.fx.swells.ring(e.x, e.z, 0.4, 6, 0.8, 1.4); break; }
      case 'belly': { const y = st.seaAt(e.x, e.z), L = e.size; if (L < 2.2) { sp.hit(e.x, e.z, 1.4); this.shock(e.x, e.z, 0.6, 3); break; } this.crash(e.x, e.z, 0.7 + L * 0.42, 0.9); this.burst(e.x, y + 0.5, e.z, 0.4 + L * 0.2, WHITE, AQUA, 8); break; }
      case 'recover': { const d = this.by(e.id); if (!d) break; const p = d.body; sp.hit(p.x, p.z, 0.6 + d.m.L * 0.3, { n: 14 }); this.shock(p.x, p.z, 0.8, d.m.L * 0.9 + 1); break; }
      case 'catch': { const d = this.by(e.id); if (d) { d.out = null; this.grab.copy(this.grip); this.held = d; this.heldT = 0; this.side = d.dir.x >= 0 ? 1 : -1; d.flown = 0; } const g = this.grip, L = d?.m.L ?? 3; this.burst(b.x + g.x, b.y + Math.min(g.y, 2.2), b.z + g.z, 0.9 + L * 0.2, d?.big ? GOLD : d && d.front >= 1 ? COAT_HUE[e.temper][e.coat] : PALE, d?.big ? PINK : WHITE, e.best ? 16 : 10, s.boat.vx, s.boat.vz, 'dots'); if (d) this.shed(d, 1.2); if (e.air) this.shock(b.x, b.z, 1.5, 7, 0.9); break; }
      case 'set': { const d = this.by(e.id); if (!d || e.grade < 1) break; const p = d.body, k = e.grade; d.flash = 0; d.kick = 1; this.shock(p.x, p.z, 0.8, 3 + 2.4 * k, 0.45 + 0.1 * k); this.burst(p.x, st.seaAt(p.x, p.z) + 0.6, p.z, 0.7 + 0.3 * k, WHITE, AQUA, 6 + 6 * k, 0, 0, k > 1); break; } // 刺中了：干脆一响，完美的更响
      case 'glint': { const d = this.by(e.id); if (!d) break; d.glint = 1; const p = d.body, L = d.m.L, v = d.m.v; for (let i = 0; i < 3; i++) this.fx.pops.add({ x: p.x + d.dir.x * L * (0.26 - 0.24 * i), y: st.seaAt(p.x, p.z) + 0.25, z: p.z + d.dir.z * L * (0.26 - 0.24 * i), vx: v.x, vz: v.z, t0: 0.09 + 0.13 * i, kind: P.spark, r0: L * (0.26 - 0.06 * i) + 0.3, r1: 0.08, life: 0.34, a: WHITE, b: [0.66, 0.9, 1], rot: 0.2 * i, up: TOP, free: true }); break; } // 水下一道冷白的鳞光，一晃就没
      case 'bare': { const d = this.by(e.id); if (!d) break; this.show(d, e.seen); break; } // 又亮出来一截
      case 'reveal': { const d = this.by(e.id); if (!d || d.big) break; d.how = e.how; d.real = e.coat; d.coat = e.how === 'trick' && e.coat > 0 ? 0 : e.coat; d.rv = 0; d.rv0 = Math.min(1, d.front); d.step = 0; d.lo = 0; this.shed(d, e.coat > 1 ? 0.5 : 0.9); break; }
      case 'stand': { // 最后拼一回：身下整片水炸开，头一昂，水柱往两边掀
        const d = this.by(e.id); if (!d) break; const p = d.body, L = d.m.L, a = Math.atan2(-d.dir.z, -d.dir.x); d.kick = 1.5; this.crash(p.x, p.z, 1 + L * 0.42, 1.15); for (const i of [-1, 1]) { this.wall(p.x, p.z, -d.dir.z * i, d.dir.x * i, L * 0.42, 8.5); sp.toss(d.tail.x, d.tail.z, 14, { R: 0.4, out: 10, up: 9.5, r: 0.23, dir: a + i * 0.6, arc: 0.8, long: 0.06 }); } st.ocean.disturb(p.x, p.z, L * 0.4, 1.8); this.burst(p.x, st.seaAt(p.x, p.z) + 0.6, p.z, 0.7 + L * 0.22, this.hue(d), WHITE, 12, 0, 0, true); this.fx.swells.ring(p.x, p.z, 0.5, 6, 0.8, 1.4); break; }
      case 'hoist': { // 提：头被扯向竿尖，水面先鼓一下，再整个炸开，水朝船这边泼过来
        const d = this.by(e.id); if (!d) break; const p = d.body, L = d.m.L, t = st.tip, dx = t.x - p.x, dz = t.z - p.z, a = Math.atan2(dz, dx); d.hx = p.x; d.hy = p.y; d.hz = p.z; d.side = Math.abs(dx) > 1 ? (dx > 0 ? 1 : -1) : d.dir.x >= 0 ? 1 : -1; d.flown = 0; d.kick = 1; this.crash(p.x, p.z, 1 + L * 0.36, 1.2); sp.toss(p.x, p.z, 30, { R: L * 0.16, out: 7, up: 10.5, r: 0.21, dir: a, arc: 1.7, long: 0.06, t0: 0.04 }); sp.toss(p.x, p.z, 16, { R: L * 0.2, out: 4.5, up: 7, r: 0.17, long: 0.05, t0: 0.09 }); this.shock(p.x, p.z, L * 0.3, L * 1.5 + 2, 0.7); this.fx.swells.ring(p.x, p.z, 0.4, 6, 0.75); break; }
      case 'spit': case 'snap': { const p = this.tailWas; if (this.tailKey === 'none' || this.tailKey === 'bait') break; this.burst(p.x, Math.max(p.y, st.seaAt(p.x, p.z) + 0.4), p.z, e.k === 'snap' ? 0.9 : 1.2, e.k === 'snap' ? WHITE : AQUA, e.k === 'snap' ? HOT : WHITE, 8); sp.hit(p.x, p.z, 1.4, { n: 10 }); break; }
      case 'scoop': { const n = Math.min(4, e.n), x = b.x, y = b.y + 1.1, z = b.z; for (let i = 0; i < n; i++) sp.drip(e.x, st.seaAt(e.x, e.z) + 0.6, e.z, 1.2, s.boat.vx * 0.6, 2.6, s.boat.vz * 0.6, 2, true); if (e.total % 5 === 0 || e.n > 2) this.fx.pops.add({ x, y, z, vx: s.boat.vx, vz: s.boat.vz, kind: P.rays, r0: 0.9, r1: 1.7 + 0.05 * Math.min(30, e.total), life: 0.3, a: WHITE, b: AQUA, w: 12, rot: rnd() * 6, up: -0.8 }); break; }
      case 'haul': { if (e.n < 5) break; const r = 0.8 + 0.055 * Math.min(30, e.n), gold = e.n >= 12; this.burst(b.x, b.y + 1.3, b.z, r, gold ? GOLD : AQUA, gold ? PINK : WHITE, Math.min(18, 6 + Math.floor(e.n / 2)), s.boat.vx, s.boat.vz, gold); this.shoal.cheer(b.x, b.y + 1.2, b.z, e.n); if (gold) this.shock(b.x, b.z, 1.5, 6.5, 0.9); break; }
    }
  }
}
