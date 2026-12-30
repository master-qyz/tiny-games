// 鲯鳅、鲨鱼、活饵，以及它们掀起来的水。沙丁群在 fishes-shoal.ts，贴水的影子与落点圈在 fishes-marks.ts，每种脾气的颜色花纹在 fishes-coat.ts，抢食开锅在 fishes-boil.ts。只读规则的状态。
// 没有文字告诉玩家该做什么：盯上了、要扑了、掉头瞪你、快被拽翻了、可以收了，全靠鱼的身姿让人一眼认出来。
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, smooth, wrapPi } from '../src/core/math';
import { feel } from './feel';
import type { Stage } from '../src/game/stage';
import { SPECIES_MAP } from '../src/data/species';
import type { FishPose, FishView } from '../src/render/api';
import type { FrameInfo } from '../src/render/engine';
import { createFish } from '../src/render/fish/index';
import { TEX } from '../src/render/fx/atlas';
import { ORI } from '../src/render/fx/parts';
import { U } from '../src/render/shared';
import { AQUA, CREAM, GOLD, HOT, KEEP, P, PINK, TOP, Vee, WHITE, clock, dress, rnd, row, rr, type C3, type Skin } from '../ride/splash';
import type { FishState, Kind, SeaEvent, SeaState } from './api';
import { Boil } from './fishes-boil';
import { HUE, Hide, LOOK, TINT } from './fishes-coat';
import { M, Marks } from './fishes-marks';
import { Shoal } from './fishes-shoal';
import type { Fx } from './fx';
import type { HullView } from './hull';
import { K, MAHI, MAKO } from './map';
import { G as RULE } from './spec';

const EDGE = new THREE.Vector3(1, 1, 1), WARM = new THREE.Vector3(1.25, 0.82, 0.22), RICH = new THREE.Vector3(1.5, 1.05, 0.25), FLASH = new THREE.Vector3(1.9, 1.5, 0.7), LEMON = new THREE.Vector3(1.25, 1.2, 0.5);
const BAIT = 2;

/** 上一刻画成什么样：在哪、朝哪、多大、每秒挪多少；p r s 是还没化掉的差，rate 为化得多快；t* 是上一刻「该画成的样子」 */
interface Trail { live: boolean; key: string; at: THREE.Vector3; q: THREE.Quaternion; L: number; v: THREE.Vector3; p: THREE.Vector3; r: THREE.Quaternion; s: number; rate: number; tp: THREE.Vector3; tv: THREE.Vector3; tq: THREE.Quaternion; st: number; /** 上一帧刚判过一次突变：这一帧的「该在哪」还没有可信的速度，先不判 */ hot: boolean }
const trail = (): Trail => ({ live: false, key: '', at: new THREE.Vector3(), q: new THREE.Quaternion(), L: 1, v: new THREE.Vector3(), p: new THREE.Vector3(), r: new THREE.Quaternion(), s: 0, rate: 12, tp: new THREE.Vector3(), tv: new THREE.Vector3(), tq: new THREE.Quaternion(), st: 1, hot: false });
/** 身姿：各动作只定目标，再一起平滑过去，动作之间就有余势。lift 抬高几成体长；plow 掀多大的水，tail 尾后水柱；jaw 张嘴；fin 立鳍 0..1；red 发怒；fold 见 pose() */
interface Gait { lift: number; pitch: number; roll: number; yaw: number; st: number; plow: number; tail: number; jaw: number; fin: number; red: number; lit: number; /** 泛金 */ gild: number; /** 肚皮翻亮 */ bel: number; vee: number; /** 花纹亮几成、暗几成 */ lamp: number; dull: number; /** 鳍耷拉几成 */ sag: number; /** 身子往哪边软软地弯 */ sway: number }
const gait = (): Gait => ({ lift: 0, pitch: 0, roll: 0, yaw: 0, st: 1, plow: 0, tail: 0, jaw: 0.05, fin: 0, red: 0, lit: 0, gild: 0, bel: 0, vee: 0, lamp: 0, dull: 0, sag: 0, sway: 0 }), REST = gait(), KEYS = Object.keys(gait()) as (keyof Gait)[];
interface Doll {
  v: FishView; kind: Kind; big: boolean; len: number; skin: Skin; /** 颜色与花纹，活饵没有 */ hide: Hide | null; /** 张嘴、鳃、鼓、收鳍：每帧在动作之后改收鳍那一格 */ mo: THREE.Vector4 | null; m: Trail; o: Gait; f: FishPose; of: FishState | null; id: number;
  /** 沉浮：0 在深处看不见，1 浮上来了 */ up: number; /** 翻白的程度，跟动作模块里那份同一个式子 */ limp: number; /** 转得多快 */ turn: number; yaw0: number; /** 离水多久 */ flown: number; /** 落点圈亮几成、圈在哪 */ ring: number; rx: number; rz: number; rT: number; /** 出水帘的钟 */ vt: number; wt: number; n4: number; /** 吞了一大口：身子一鼓 */ gulp: number; /** 被拽歪时往哪边倒：总把肚皮亮给镜头 */ lean: number; /** 退场：收进舱里 / 被吞掉，已过多久 */ out: 'box' | 'eat' | null; outT: number; from: THREE.Vector3; fromL: number; vk: number; bend: number; /** 跟饵时摇头、晃身的相位，活饵颠簸的相位：快慢会变，得自己累加 */ pa: number; pb: number; /** 沉在水下几成；沉下去那处的漩已过多久、在哪；尾巴摆到哪 */ under: number; sinkT: number; sx: number; sz: number; wag: number; /** 从水底顶上来那一下的余势 */ breach: number; /** 歪过一半，已经报过信了 */ tipped: boolean; /** 这一跳一共几秒 */ fly: number; ht: number; /** 起步蹿那一下的余势；招呼人收线的涟漪亮几成、多强、多长；喘气、憋劲的相位；眼里的亮点、嘴边晃的钩子还剩几成 */ kick: number; coax: number; pull: number; coaxL: number; gasp: number; coil: number; wink: number; wob: number; /** 尾巴梢抽一下 */ flick: number; /** 没劲时往哪边横过来：把身子侧面亮给镜头 */ turnTo: number;
  readonly body: THREE.Vector3; readonly mouth: THREE.Vector3; readonly nose: THREE.Vector3; readonly tail: THREE.Vector3; readonly dir: THREE.Vector3;
}
/** 潜水艇被从船底往上拽，拽上来几成 */
const hoist = (s: SeaState) => s.tug.lift;
const ID = new THREE.Quaternion(), TA = new THREE.Vector3(), TB = new THREE.Vector3(), TQ = new THREE.Quaternion(), TR = new THREE.Quaternion(), V = new THREE.Vector3(), AX = new THREE.Vector3(), AY = new THREE.Vector3(), AZ = new THREE.Vector3(), R = row();

export class FishesView {
  /** 绳子尾巴该连到哪儿（世界坐标）：鱼嘴、饵的嘴、小船上那只手 */ readonly tail = new THREE.Vector3();
  /** 小船上那人两手正中（世界坐标）：主控把 set.skiff.grip 接过来，绳子就正好拴在他手里；没接时按规则位置估一个 */ mate: THREE.Vector3 | null = null;
  private dolls: Doll[] = []; private bait!: Doll; private marks: Marks; private shoal: Shoal; private boil: Boil; private vee: Vee; private g = gait();
  /** 世界走了多久、真实走了多久 */ private dw = 0; private dr = 0; /** 绳尾换了东西时，还差多少没顺过去 */ private slip = new THREE.Vector3(); private tailKey = 'none'; private tailWas = new THREE.Vector3(); private tailV = new THREE.Vector3();
  /** 此刻的主角（钩上那条、扑上来那条）：界面拿它画出来的鼻尖尾梢摆体力条 */ get star() { return this.lead; }
  /** 举在手里的是哪条、手离船心多远、举了多久 */ private held: Doll | null = null; private heldT = 0; /** 举着时头朝画面哪边：到手那一刻它朝哪边就哪边 */ private side = 1; private grip = new THREE.Vector3(0, 2.2, 0); /** 鱼认的那只手：手一帧之内换了地方，鱼也得慢慢跟过去 */ private grab = new THREE.Vector3(0, 2.2, 0); private hookId = 0; private eater: Doll | null = null; private lead: Doll | null = null; /** 饵收走时往哪儿去 */ private baitTo: Doll | 'hand' | null = null; private baitOut = 9; private baitWas = false;
  constructor(private st: Stage, private fx: Fx) { this.marks = new Marks(st.engine); this.shoal = new Shoal(st, fx, this.marks); this.boil = new Boil(st, fx, this.marks); this.vee = new Vee(st.engine.scene, st.seaAt); }
  /** 先把鱼都做好，玩的时候不卡 */
  warm() { if (this.dolls.length) return; for (let i = 0; i < MAHI.length; i++) this.make('mahi', 3.3); this.make('mahi', 5.6, true); for (let i = 0; i < MAKO.length; i++) this.make('mako', 5.2); this.bait = this.make('sardine', BAIT); this.dolls.pop(); }
  reset() { for (const d of this.dolls) this.free(d); this.free(this.bait); this.shoal.reset(); this.boil.reset(); this.spouts.length = 0; for (const n of this.path) n.t = -9; this.held = this.eater = this.lead = null; this.baitTo = null; this.baitOut = 9; this.baitWas = false; this.tailKey = 'none'; this.slip.set(0, 0, 0); this.hookId = 0; }
  private make(kind: Kind, len: number, big = false): Doll {
    const sp = SPECIES_MAP.get(kind)!, v = createFish({ id: sp.id, tier: sp.tier, clan: sp.clan, look: { ...sp.look, ...LOOK[kind] } }, len, { detail: kind === 'sardine' ? 1 : 2, seed: 3 + this.dolls.length }), skin = dress(v.object); let mo: THREE.Vector4 | null = null, hide: Hide | null = null;
    v.object.traverse((o) => { const q = o as THREE.Mesh; o.castShadow = o.frustumCulled = false; if (q.customDepthMaterial) { const fake = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: '', fragmentShader: '' }; q.customDepthMaterial.onBeforeCompile(fake as unknown as THREE.WebGLProgramParametersWithUniforms, null!); mo = (fake.uniforms.uMo?.value as THREE.Vector4 | undefined) ?? null; if (kind !== 'sardine') { hide = new Hide(q.material as THREE.Material, skin.line, kind, (fake.uniforms.uNe?.value as THREE.Vector4 | undefined) ?? null, (fake.uniforms.uGlowA?.value as THREE.Vector4 | undefined) ?? null); hide.step(kind === 'mako' ? 'plain' : 'high', 0, true); } } }); // 影子由水面上的记号画：落在正下方才看得出它在哪儿，跟着太阳斜过去的反倒骗人
    v.object.visible = false; this.st.engine.scene.add(v.object); const z = () => new THREE.Vector3(), d: Doll = { v, kind, big, len, skin, hide, mo, m: trail(), o: gait(), f: { speed: 0, turn: 0 }, of: null, id: 0, up: 0, limp: 0, turn: 0, yaw0: 0, flown: 0, ring: 0, rx: 0, rz: 0, rT: 1, vt: 0, wt: 0, n4: 0, gulp: 0, lean: 1, out: null, outT: 0, from: z(), fromL: 1, vk: 0, bend: 0, pa: rnd() * 6, pb: rnd() * 6, under: 0, sinkT: 9, sx: 0, sz: 0, wag: 0, breach: 0, tipped: false, fly: 1.5, ht: 0, kick: 0, coax: 0, pull: 0, coaxL: 6, gasp: 0, coil: 0, wink: 0, wob: 0, flick: 0, turnTo: 0, body: z(), mouth: z(), nose: z(), tail: z(), dir: z() };
    this.dolls.push(d); return d;
  }
  private free(d: Doll) { d.v.object.visible = false; d.m.live = false; d.m.p.set(0, 0, 0); d.m.r.identity(); d.m.s = 0; d.out = null; d.of = null; d.up = d.ring = d.limp = d.flown = d.gulp = d.vk = d.under = d.breach = d.kick = d.coax = d.wob = d.flick = 0; d.sinkT = 9; d.tipped = false; Object.assign(d.o, gait()); }
  /** 规则里的那条鱼由谁演：头一回见就挑一条合适的 */
  private cast(q: FishState): Doll { let d = this.dolls.find((x) => x.id === q.id); if (!d) { d = this.dolls.find((x) => !x.id && x.kind === q.kind && x.big === q.big) ?? this.dolls.find((x) => !x.id && x.kind === q.kind) ?? this.make(q.kind, q.draw, q.big); d.id = q.id; } return d; }

  // ───── 摆 ─────
  /** 所有的鱼都从这儿摆上去。key 是它此刻在做什么：一换，就从上一刻的位置、朝向、大小出发，把差的那一截在约五分之一秒里化掉。规则怎么换状态，画面都不会一帧之内跳到别处、掉个头 */
  private put(d: Doll, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, size: number, st: number, key: string, rate = 12) {
    const o = d.v.object, m = d.m, dw = this.dw; o.rotation.set(pitch, yaw, roll, 'YXZ'); TA.set(x, y, z); TQ.copy(o.quaternion);
    if (m.live) {
      const e = Math.exp(-m.rate * this.dr); m.p.multiplyScalar(e); m.r.slerp(ID, 1 - e); m.s *= e; const leap = !m.hot && (V.copy(m.tp).addScaledVector(m.tv, dw).distanceTo(TA) > 0.12 + 0.02 * size + 8 * dw || m.tq.angleTo(TQ) > 0.4 + 16 * dw);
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
  /** 描边的颜色与粗细：屏幕上总有两三个像素宽。flash 闪光；fill 提亮；clear 水下看得多清 */
  private tint(d: Doll, edge: THREE.Vector3, flash: number, fill: number, clear: number, red = 0) {
    const s = d.skin, c = this.st.engine.camera, H = Math.max(1, U.uRes.value.y), o = d.v.object, L = o.scale.z * d.len, px = (L * c.projectionMatrix.elements[5]! * H * 0.5) / Math.max(1, o.position.distanceTo(c.position)); d.hide?.mood(d.o.bel, 0.95 * red, d.o.gild, d.o.lamp, d.o.dull); s.edge.copy(edge).lerp(V.copy(d.hide?.hot ?? EDGE).multiplyScalar(1.4), red).lerp(FLASH, clamp(flash - red)); s.k.set(fill, flash * (1 - red), clear, 0); s.sea.value = this.st.seaAt(o.position.x, o.position.z); s.w.value = (2 * clamp(px * 0.014, d.kind === 'mahi' ? 0.36 : 0.5, 3) * (H / 450) * (0.62 + 0.9 * Math.max(flash, red * 0.7))) / H; s.back.value = L * 0.12; s.show(clear > 0.45);
  }

  // ───── 一帧 ─────
  /** 在船定好之后、人和绳子之前 */
  place(s: SeaState, f: FrameInfo, hull: HullView) {
    this.warm(); this.dw = f.dt; this.dr = f.dt / Math.max(0.05, s.slow); this.hand(hull); this.lead = null; let best = 0;
    for (const q of s.fish) { const d = this.cast(q), w = q === s.hooked ? 9 : q.mood === 'strike' ? 5 : q.mood === 'keen' ? 2 + q.appetite : q.mood === 'flip' || q.mood === 'belly' ? 3 : 0; if (w > best && !d.out) { best = w; this.lead = d; } }
    for (const q of s.fish) this.one(this.cast(q), q, s, f); this.lure(s, f); this.wake(s, f); this.boil.place(s, f); this.pillars(f.dt); this.prime(); this.end(s); this.guard(); this.shoal.place(s, f); this.marks.flush(); if (s.hooked) this.hookId = s.hooked.id;
  }
  /** 手离船心多远：船身那边已经按这一帧的船位报过来了 */
  private hand(hull: HullView) { const b = this.st.pose, h = hull.hold; if (h.lengthSq() > 1) { V.set(h.x - b.x, h.y - b.y, h.z - b.z); if (V.length() < 6) this.grip.copy(V); } }
  /** 头几帧不管在不在画里都真画一遍（烘图、编着色器都在黑幕里做完），之后才按视野剔 */ private boot = 0;
  private prime() { if (this.boot > 6) return; const B = this.bait.v.object, on = ++this.boot > 6; if (on || this.bait.m.live) B.visible = this.bait.m.live; else { B.visible = true; B.position.set(this.st.pose.x, -40, this.st.pose.z); B.updateMatrixWorld(true); } if (on) for (const d of [...this.dolls, this.bait]) d.v.object.traverse((o) => { o.frustumCulled = true; }); }
  private one(d: Doll, q: FishState, s: SeaState, f: FrameInfo) {
    if (d.of !== q) { const wasHeld = d === this.held || d.out; if (d.of && !wasHeld) d.m.live = false; if (!wasHeld) { d.of = q; d.up = 0; } if (!wasHeld) d.hide?.step(q.temper, 0, true); } // 换了一条新的（从远处回来）：不许从老地方滑过来
    if (d === this.held) { if (s.held) return this.lifted(d, s, f); this.held = null; this.leave(d, 'box'); } if (d.out) { this.leaving(d, f); return; } if (q.mood === 'gone') { if (!d.m.live) return; d.up = damp(d.up, 0, 2.2, f.dt); const m = d.m; this.put(d, m.at.x + m.v.x * f.dt * 0.9, Math.min(m.at.y, this.st.seaAt(m.at.x, m.at.z) - 0.4) - (0.6 + 2.6 * (1 - d.up)) * f.dt * 2, m.at.z + m.v.z * f.dt * 0.9, q.yaw, -0.35, 0, q.draw, 1, 'gone', 5); this.ease(d, this.zero(), 5); this.move(d, f); this.tint(d, EDGE, 0, 1, 0.95 * d.up); d.v.setFx('shadow', 1 - d.up); if (d.up < 0.06) this.free(d); return; }
    const dt = f.dt, air = q.mood === 'leap' || q.mood === 'flip', belly = q.mood === 'belly', hooked = s.hooked === q, dive = hooked && q.mood === 'hooked' && (q.deed === 'sink' || q.deed === 'lurk' || q.deed === 'rise'), away = Math.hypot(q.x - s.boat.x, q.z - s.boat.z), /* 远处的鲯鳅太小，画大一点才认得出 */ L = q.draw * (1 + 0.22 * d.gulp + 0.24 * d.o.red * (1 - d.under)) * (q.kind === 'mahi' && !d.big ? 1 + 0.32 * smooth(12, 30, away) : 1), sea = this.st.seaAt(q.x, q.z), sp = Math.hypot(q.vx, q.vz); d.gulp = damp(d.gulp, 0, 2.6, dt); d.breach = damp(d.breach, 0, 2.4, dt); d.kick = damp(d.kick, 0, 4.2, dt); d.wob = damp(d.wob, 0, 1.6, dt); d.under = damp(d.under, dive ? 1 : 0, dive ? 7 : 12, dt); d.hide?.step(q.temper, dt, d.up <= 0.02); d.up = d.m.live ? Math.min(1, d.up + dt * 0.8) : 0; const show = Math.min(smooth(0, 1, d.up), q.show + 0.02);
    const w = wrapPi(q.yaw - d.yaw0) / Math.max(dt, 1e-4); d.yaw0 = q.yaw; d.turn = damp(d.turn, clamp(w, -5, 5), 7, dt); d.f.speed = sp; d.f.animT = undefined; d.f.hurt = 0;
    const g = this.pose(d, q, s, hooked), o = d.o; this.ease(d, g, hooked && q.mood === 'hooked' && q.tilt > 0.02 ? 26 : hooked && (q.deed === 'turn' || q.deed === 'veer' || q.deed === 'burst' || (q.mood === 'hooked' && (q.surge || q.brew > 0))) ? 16 : 10); let x = q.x, y = this.fx.y(q.x, q.z, q.y) + o.lift * L, z = q.z, yaw = q.yaw + o.yaw + (hooked && q.mood === 'hooked' && s.tug.lax ? Math.sin(s.t * (15 + 8 * q.loose)) * (0.1 + 0.3 * q.loose) : 0) /* 线松着：它左右甩头，想把钩子甩掉 */, pitch = q.pitch + o.pitch, roll = (hooked && q.mood === 'hooked' ? -d.turn * 0.12 : q.roll) + o.roll;
    if (air) { y = Math.max(y, sea - 0.25 * L); if (q.mood === 'flip') yaw += TAU * smooth(0, 1, q.t / Math.max(0.2, q.t + q.landT)) * (q.id & 1 ? 1 : -1); } // 打着滚还翻着个儿，落水时正好翻完整圈
    else { const h = L * 0.3, a = this.st.seaAt(q.x - Math.sin(q.yaw) * h, q.z - Math.cos(q.yaw) * h), b = this.st.seaAt(q.x + Math.sin(q.yaw) * h, q.z + Math.cos(q.yaw) * h); pitch += Math.atan2(a - b, 2 * h) * 0.75; } // 顺着浪坡抬头低头
    y -= (1 - show) * 4.5; this.put(d, x, y, z, yaw, pitch, roll, L, o.st, `${q.mood}/${hooked ? q.deed : ''}`, q.mood === 'belly' ? 8 : 11); this.move(d, f, belly ? 1 : 0); x = d.body.x; y = d.body.y; z = d.body.z;
    const deep = smooth(0.12, 0.7, (sea - y) / L + 0.1), red = o.red, rich = d.big ? 1 : 0; d.v.setFx('shadow', smooth(0.75, 0.1, show)); d.v.setFx('glow', 0.12 * deep * (1 - red)); d.v.setFx('gold', rich * (0.7 + 0.14 * Math.sin(s.t * 3))); const keen = q.mood === 'keen' ? smooth(0.1, 0.7, q.appetite) : q.mood === 'strike' ? 1 : 0; TA.copy(rich ? RICH : d.hide?.edge ?? EDGE).lerp(WARM, Math.max(keen * (1 - rich * 0.5) * 0.6, smooth(0.1, 0.5, o.gild))).multiplyScalar(1 - 0.35 * deep); this.tint(d, AZ.copy(TA), o.lit, 1.05 + 0.25 * rich, 0.95 * show * (1 - 0.92 * (q.kind === 'mako' && hooked ? smooth(0.9, 3.2, sea - y) : 0)), red); if (dive && q.deed !== 'rise' && sea - y > 3.3) d.v.object.visible = false; // 沉到底下就只留水面上那团黑影，不然画面里像有两条鱼
    this.water(d, q, s, f, L, sea, sp, air, belly); this.wear(d, q, s, f, L, air, belly); this.land(d, q, s, L, sea, air, dt); this.deep(d, q, L, sea, dive, dt); if (hooked) this.coax(d, q, s, L, dt); if (hooked) this.hook(d, q, air, belly, dt);
    if (hooked && q.mood === 'hooked' && q.kind === 'mako') { if (q.tilt > 0.5 && !d.tipped) { d.tipped = true; this.tip(d, L, sea); } else if (q.tilt < 0.25) d.tipped = false; }
    // 闲逛、跟饵时头顶那道 V 形浪；主角那条另有一道真的留在身后的
    const near = clamp(1 - (sea - y) / (0.42 * L)), own = this.lead === d && o.plow > 0.3 ? 0 : 1; d.vk = damp(d.vk, air || belly ? 0 : o.vee * smooth(1.5, 5, sp) * near * own * show * (1 - smooth(1.2, 2.8, Math.abs(d.turn))), own ? 4 : 10, dt); if (d.vk > 0.03) this.chevron(d, q.vx, q.vz, sp, L * 0.36, L * 0.75 + sp * 0.42, 0.62, dt, TINT.indexOf(q.temper) + 1);
    if (q.mood === 'keen' && s.rope.tail === 'bait' && !s.bait.air) { const a = d.mouth, b = this.bait.m.at, D = Math.hypot(b.x - a.x, b.z - a.z) - 0.7; if (D > 0.8 && D < 16) this.marks.add(M.bubbles, a.x + (b.x - a.x) * 0.5 * (D / (D + 0.7)), a.z + (b.z - a.z) * 0.5 * (D / (D + 0.7)), 0.55, D / 2, Math.atan2(a.x - b.x, a.z - b.z), (0.35 + 0.65 * q.appetite) * smooth(16, 12, D), q.appetite, D); }
  }
  /** 头顶那道 V 形浪：顺着真正的去向摆，不跟着身子扭；拐弯时弯成它游过来的那条弧。nose 尖在鱼心前多远，l 半长 */
  private chevron(d: Doll, vx: number, vz: number, sp: number, nose: number, l: number, w: number, dt: number, tint = 0) { const x = vx / (sp || 1), z = vz / (sp || 1), b = d.body; d.bend = damp(d.bend, clamp(-d.turn / Math.max(3, sp), -0.18, 0.18) * 0.5, 4, dt); this.marks.add(M.vee, b.x + x * (nose - l), b.z + z * (nose - l), l * w, l, Math.atan2(-x, -z), 1, d.bend, d.vk, 0, 0.35, tint); }
  private zero() { return Object.assign(this.g, REST); }
  private ease(d: Doll, g: Gait, k: number) { const e = 1 - Math.exp(-k * this.dw), o = d.o; for (const n of KEYS) o[n] += (g[n] - o[n]) * e; }

  // ───── 身姿 ─────
  private pose(d: Doll, q: FishState, s: SeaState, hooked: boolean): Gait {
    const g = this.zero(), t = q.t, T = s.t + q.id * 1.7, mako = q.kind === 'mako', p = d.f, sh = mako ? 1 : 1.35; p.anim = 'swim';
    if (hooked && q.mood === 'hooked') {
      p.anim = 'dash'; p.animT = 0.8; const flee = !mako || q.deed === 'flee', rest = flee && !q.surge, over = rest && mako && q.tired > 0.6 ? 0.6 * (1 - smooth(q.dur - 0.45, q.dur, t)) : 0;
      if (rest) this.weary(d, q, g, T, over);
      else if (flee) { // 使劲往外冲：绷得笔直，尾巴狂甩，鳍全立起来，花纹一道道往后窜。蹿出去那一下先昂头再砸下来
        const k = d.kick, w = mako ? 1 : 1.25; p.animT = 1.2; p.speed *= 1.35; Object.assign(g, { lift: (0.1 + 0.05 * k) * w, pitch: -0.05 + 0.52 * k, yaw: (mako ? 0.07 : 0.15) * Math.sin(T * (mako ? 25 : 14)), roll: (mako ? 0.13 : 0.34) * Math.sin(T * (mako ? 19 : 14) + 1), st: 1.13 + 0.16 * k, plow: mako ? 1.9 : 1.35, tail: mako ? 2 : 1.3, jaw: 0.12 + 0.5 * k, fin: 1, lamp: 1, lit: 0.35 * k });
      }
      else if (!mako) { Object.assign(g, { lift: 0.09, pitch: 0.06 + 0.08 * Math.sin(T * 9), yaw: 0.34 * Math.sin(T * 8.5), roll: 0.62 * Math.sin(T * 8.5 + 1.1), st: 1.04, plow: 0.85, tail: 0.5, jaw: 0.4, fin: 0.6 }); } // 乱窜：左一下右一下，两侧轮着亮出来
      else if (q.deed === 'turn' && q.dur < 0.4) { const u = smooth(0, 0.08, t); p.anim = 'charge'; p.animT = 0.7; Object.assign(g, { lift: 0.16 * u, pitch: 0.42 * u, yaw: 0.2 * Math.sin(T * 22) * u, roll: clamp(d.turn * 0.24, -1.1, 1.1), plow: 1.7, tail: 1.6, jaw: 1, fin: 1, red: 1 }); } // 回马枪：贴着水急刹，身子横过来就掉头
      else if (q.deed === 'turn') { const u = smooth(0, 0.28, t); p.anim = 'open'; p.animT = 0.6; Object.assign(g, { lift: 0.23 * u, pitch: 1.02 * u, yaw: 0.16 * Math.sin(T * 15) * u, roll: 0.14 * Math.sin(T * 15 + 1), st: 1, plow: 0.2, tail: 0, jaw: 1, fin: 1, red: 1 }); } // 直起上半身冲着你张嘴
      else if (q.deed === 'veer') { p.anim = 'dash'; p.animT = 0.85; Object.assign(g, { lift: 0.13, pitch: 0.06, yaw: clamp(d.turn * 0.09, -0.4, 0.4), roll: clamp(d.turn * 0.3, -1.15, 1.15), st: 1.12, plow: 1.7, tail: 1.5, jaw: 0.5, fin: 1, red: 0.25 }); } // 滑头：身子往里一压，贴着水拐出去
      else if (q.deed === 'burst') { p.anim = 'dash'; p.animT = 0.95; Object.assign(g, { lift: 0.07, pitch: -0.05, yaw: 0.1 * Math.sin(T * 26), roll: 0.22 * Math.sin(T * 19), st: 1.26, plow: 1.9, tail: 2, jaw: 0.25, fin: 1, lamp: 1, red: 0.25 }); } // 猛地一窜
      else if (q.deed === 'sink') { const u = smooth(0.02, 0.3, t); p.anim = 'dash'; Object.assign(g, { lift: 0.1 * (1 - u), pitch: -1.02 * u, yaw: 0.12 * Math.sin(T * 14), roll: 0.25 * Math.sin(T * 9), plow: 0.9 * (1 - u), tail: 1.4 * (1 - smooth(0.2, 0.5, t)), jaw: 0.2, fin: 1, lamp: 1 - u, dull: u, red: 0.3 * (1 - u) }); return g; } // 一头扎下去
      else if (q.deed === 'lurk') { const h = hoist(s); Object.assign(g, { pitch: 0.75 * smooth(0.1, 0.8, h), yaw: 0.14 * Math.sin(T * 5) + 0.3 * h * Math.sin(T * 16), roll: 0.1 * Math.sin(T * 3) + 0.3 * h * Math.sin(T * 13), jaw: 0.1 + 0.9 * h, dull: 1 - h, sag: 0.8 * (1 - h), bel: 0.5 * h, gild: 0.6 * h }); return g; } // 歇在船底下；硬拽上来时头先被提起来，一路扑腾
      else if (q.deed === 'rise') { const u = smooth(0, 0.3, t); p.anim = 'charge'; p.animT = 0.9; Object.assign(g, { lift: -0.46 * u, pitch: 1.3 * u, yaw: 0.2 * Math.sin(T * 9), st: 1 + 0.14 * u, jaw: 1.1 * u, fin: 0.3, red: u }); return g; } // 竖起来往上顶
      else if (q.deed === 'charge') { p.anim = 'charge'; p.animT = 0.9; Object.assign(g, { lift: 0.1, pitch: 0.1, yaw: 0, roll: 0.1 * Math.sin(T * 12), st: 1.15, plow: 1.9, tail: 1.3, jaw: 0.95, fin: 1, red: 0.85 }); } // 拉直了，像一枚贴着水的鱼雷
      else Object.assign(g, { lift: 0.075, pitch: -0.03, yaw: 0.17 * Math.sin(T * 7), roll: 0.2 * Math.sin(T * 7 + 1), st: 1.06, plow: 0.95, tail: 0.95, jaw: 0.4, fin: 0.5 });
      if (d.gulp > 0.03) { g.lift += 0.24 * d.gulp; g.pitch += 0.6 * d.gulp; g.jaw = Math.max(g.jaw, 1.1 * d.gulp); g.lit = Math.max(g.lit, 0.5 * d.gulp); } // 刚吞下一大口：整个上半身蹿出水面
      // 被横着拽歪了：身子侧过去，肚皮翻出来，边打挺边溅水。玩家全靠这个看出「这么拽有用」
      const k = q.tilt, c = this.st.engine.camera.position, r = Math.cos(q.yaw) * (c.x - q.x) - Math.sin(q.yaw) * (c.z - q.z); if (Math.abs(r) > 0.3 * Math.hypot(c.x - q.x, c.z - q.z)) d.lean = damp(d.lean, Math.sign(r), rest ? 5 : k < 0.1 ? 30 : 6, this.dw); if (k > 0.01) { const e = smooth(0.04, 0.6, k); const h = smooth(0.25, 0.6, k); g.roll = g.roll * (1 - e) + d.lean * (0.55 * e + 0.75 * h + 1.05 * k) + Math.sin(T * 24) * 0.16 * e; g.bel = h; g.yaw = g.yaw * (1 - e) + Math.sin(T * 17) * 0.22 * e; g.lift += 0.1 * e; g.plow += 0.7 * e; g.jaw = Math.max(g.jaw, 0.9 * e); g.lit = 0.16 * e + 0.2 * h; g.gild = 0.7 * e; g.red *= 1 - 0.8 * h; /* 肚皮一亮，火气就压下去 */ p.hurt = 0.3 * e; p.anim = 'shake'; p.animT = undefined; g.pitch += 0.12 * e; } return g;
    }
    switch (q.mood) {
      case 'keen': { const a = q.appetite, b = s.bait, to = s.rope.tail === 'bait' ? clamp(wrapPi(Math.atan2(q.x - b.x, q.z - b.z) - q.yaw), -0.7, 0.7) : 0; p.anim = a > 0.55 ? 'dash' : 'swim'; p.animT = a > 0.55 ? 0.8 : undefined; Object.assign(g, { lift: (0.055 + 0.03 * a) * sh, pitch: 0.05 + 0.13 * a, yaw: to * 0.6 + Math.sin((d.pa = (d.pa + this.dw * (5 + 9 * a)) % TAU)) * 0.13 * a, roll: Math.sin((d.pb = (d.pb + this.dw * (4 + 7 * a)) % TAU)) * (0.1 + 0.16 * a), st: 1 + 0.05 * a, plow: 0.15 + 0.7 * a, tail: 0.35 * a, jaw: 0.08 + 0.85 * smooth(0.15, 0.95, a), fin: 1, vee: 1 }); break; }
      case 'strike': p.anim = 'charge'; p.animT = 0.8; Object.assign(g, { lift: 0.13, pitch: 0.2, st: 1.12, plow: 1.35, tail: 1, jaw: 1.1, fin: 1, lit: 0.25, vee: 1, roll: 0.12 * Math.sin(T * 14) }); break;
      case 'miss': { const e = Math.exp(-t * 1.5), hurt = q.dur > 2 ? 0.4 : 1; p.anim = t < 1 ? 'shake' : 'swim'; Object.assign(g, { lift: 0.1 * e, pitch: 0.12 * e, yaw: Math.sin(t * 16) * 0.62 * e * hurt, roll: Math.cos(t * 16) * 0.5 * e * hurt, plow: 0.7 * e, tail: 0.3 * e, jaw: 0.75 * e, fin: 0.6 * e, vee: 0.6 }); break; } // 冲过了头，懊恼地甩头
      case 'leap': p.anim = 'leap'; p.animT = 0.42 + t; Object.assign(g, { st: 1 + 0.16 * (1 - smooth(0, 0.35, t)), jaw: 0.8, fin: 0.8, lit: 0.35 * (1 - smooth(0, 0.4, t)) }); break;
      case 'flip': p.anim = 'leap'; p.animT = 0.42 + t; p.hurt = 0.3; Object.assign(g, { pitch: 0.75 * d.breach, bel: 0.6, st: 1 + 0.2 * (1 - smooth(0, 0.3, t)), jaw: 1, gild: 0.7, lit: 0.6 * (1 - smooth(0.1, 0.7, t)) }); break;
      case 'belly': { const w = mako ? smooth(q.dur - 1.9, q.dur - 0.1, t) : 0, j = Math.pow(Math.max(0, Math.sin(T * 1.9)), 24) * (1 - w); p.anim = w > 0.15 ? 'shake' : 'limp'; Object.assign(g, { lift: 0.055 + 0.03 * Math.sin(T * 1.7), pitch: 0.05 * Math.sin(T * 1.3), yaw: 0.12 * Math.sin(T * 0.9) + j * 0.3 + w * 0.3 * Math.sin(T * 21), roll: 0.16 * Math.sin(T * 1.5) + j * 0.4 + w * (0.35 * Math.sin(T * 19) + 0.45), jaw: 0.55, red: 0.55 * w, gild: 0.62 * (1 - w), bel: 0.7 * (1 - w), lit: 0.08 + 0.08 * Math.sin(T * 3) }); break; } // 晕乎乎漂着，隔一会儿抽一下；快缓过来时越抽越凶
      default: Object.assign(g, { lift: mako ? 0.1 : 0.15 + 0.02 * Math.sin(T * 0.8), pitch: 0.03 * Math.sin(T * 0.7), roll: 0.06 * Math.sin(T * 0.9), fin: 0.35, vee: 0.8 });
    }
    return g;
  }

  /** 没劲了：软着身子一左一右晃，侧过来露点肚皮，嘴一张一合。over 冲过头还没站稳：打着趔趄、整个侧身亮出来，这时候最好拽。
   * 快缓过来时（brew）弓起身子、鳍一片片立起来、尾巴越摆越快。滑头是装的：眼睛亮着，尾巴梢隔一会儿抽一下 */
  private weary(d: Doll, q: FishState, g: Gait, T: number, over: number) {
    const p = d.f, b = q.brew, mako = q.kind === 'mako', c = 1 - b, w = T * (mako ? 2.5 : 3.1), dt = this.dw, sly = q.temper === 'feint' && over < 0.3; d.gasp = (d.gasp + dt * (over > 0.3 ? 2.1 : 1.45)) % 1; d.coil = (d.coil + dt * (7 + 34 * b)) % TAU; const jaw = Math.pow(Math.max(0, Math.sin(d.gasp * TAU)), 0.8), side = d.lean || 1, rel = wrapPi(q.yaw - K); d.turnTo = damp(d.turnTo, clamp((rel < 0 ? -1 : 1) * Math.PI * 0.5 - rel, -1, 1), 3, dt);
    d.flick = damp(d.flick, 0, 6, dt); if (sly && rnd() < dt * 1.7) d.flick = 1; p.anim = b > 0.05 ? 'charge' : over > 0.4 ? 'shake' : sly && d.flick > 0.2 ? 'swim' : 'limp'; p.animT = b > 0.05 ? 0.44 * b : undefined; p.speed = over > 0.4 ? p.speed : 1 + 11 * b + 10 * d.flick;
    Object.assign(g, { lift: (mako ? 0.06 : 0.1) + 0.012 * Math.sin(w * 0.8), pitch: 0.1 * jaw - 0.03, yaw: d.turnTo + 0.2 * Math.sin(w + 0.9), roll: side * 0.62 + 0.36 * Math.sin(w), st: 0.96, jaw: 0.1 + 0.95 * jaw, dull: 1, sag: 1, sway: 0.85 * Math.sin(w - 0.5), bel: 0.3 });
    if (over > 0) { const u = T * 5.4, e = over; g.roll = lerp(g.roll, side * 1.15 + 0.5 * Math.sin(u), e); g.yaw = lerp(g.yaw, 0.5 * d.turnTo + 0.52 * Math.sin(u + 0.9), e); g.pitch = lerp(g.pitch, 0.08 + 0.16 * Math.sin(u * 0.8), e); g.lift = lerp(g.lift, 0.13, e); g.jaw = lerp(g.jaw, 0.95, e); g.bel = lerp(g.bel, 1, e); g.gild = 0.6 * e; g.lit = 0.14 * e; g.dull *= 1 - 0.9 * e; g.sag *= 1 - 0.6 * e; g.sway *= 1 - e; g.plow = 0.55 * e; }
    if (b > 0) { const k = smooth(0, 0.75, b); g.roll *= 1 - k; g.yaw = g.yaw * (1 - k) + 0.3 * k * Math.sin(d.coil); g.pitch = lerp(g.pitch, -0.17, k); g.lift *= 1 - 0.7 * k; g.jaw = lerp(g.jaw, 0.1, k); g.sag *= 1 - smooth(0, 0.55, b); g.fin = smooth(0.3, 1, b); g.dull *= 1 - smooth(0, 0.6, b); g.lamp = 0.9 * b * (0.7 + 0.3 * Math.sin(d.coil * 2)); g.sway *= 1 - k; g.bel *= 1 - k; g.gild *= 1 - k; g.lit *= 1 - k; g.st = lerp(0.96, 0.9, k); g.plow *= 1 - k; }
    if (sly) { g.dull *= 0.72; if ((d.wink -= dt) < 0 && d.up > 0.9) { d.wink = 0.05; const n = d.nose, u = d.dir, L = d.m.L, k = 0.6 + 0.4 * Math.sin(T * 7) + 0.8 * b; this.fx.pops.add({ x: n.x - u.x * 0.1 * L, y: n.y + 0.05 * L, z: n.z - u.z * 0.1 * L, vx: q.vx, vz: q.vz, kind: P.spark, r0: L * 0.16 * k + 0.2, r1: L * 0.12 * k, life: 0.1, a: WHITE, b: HUE.feint, up: TOP, free: true }); } }
  }

  // ───── 水 ─────
  /** 尾迹：主角游过的地方留一条带颜色的光，拐了弯就看得出那道弧 */
  private path = Array.from({ length: 30 }, () => ({ x: 0, z: 0, yaw: 0, t: -9, k: 0, w: 1, tint: 0 })); private pathN = 0; private pathX = 0; private pathZ = 0;
  private trace(d: Doll | null, q: FishState | null | undefined, sp: number, on: boolean, hot: boolean) {
    if (d && q && on) { const x = d.body.x - d.dir.x * d.m.L * 0.2, z = d.body.z - d.dir.z * d.m.L * 0.2, e = Math.hypot(x - this.pathX, z - this.pathZ); if (e > 1.15) { if (e < 4) { const n = this.path[(this.pathN = (this.pathN + 1) % this.path.length)]!; n.x = (x + this.pathX) / 2; n.z = (z + this.pathZ) / 2; n.yaw = Math.atan2(this.pathX - x, this.pathZ - z); n.t = clock.now; n.k = (hot ? (q.temper === 'plain' ? 0.6 : 0.95) : 0.5) * smooth(4, 10, sp); n.w = 0.3 + d.m.L * (hot ? 0.16 : 0.11); n.tint = TINT.indexOf(q.temper) + 1; } this.pathX = x; this.pathZ = z; } }
    for (const n of this.path) { const u = (clock.now - n.t) / 1.7; if (u < 0 || u >= 1 || n.k < 0.03) continue; this.marks.add(M.trail, n.x, n.z, n.w * (0.8 + 1.3 * u), 2.3, n.yaw, n.k * Math.pow(1 - u, 1.4) * Math.min(1, u * 14), 0, 0, 0, 0.25, n.tint); }
  }
  /** 主角身后那道真的留在水上的 V 形浪 */
  private wake(s: SeaState, f: FrameInfo) { void f; const d = this.lead, q = d?.of; { const v = q ? Math.hypot(q.vx, q.vz) : 0; this.trace(d, q, v, !!q && !!d && !d.out && d.under < 0.2 && d.up > 0.7 && (q.mood === 'hooked' || q.mood === 'strike') && v > 4, !!q && q.mood === 'hooked' && (q.surge || q.deed === 'charge' || q.deed === 'veer' || q.deed === 'burst')); } if (!d || !q || d.out) { this.vee.step(false, 0, 0, 0, 1, 0, 0); return; } const sp = Math.hypot(q.vx, q.vz), on = d.o.plow > 0.12 && d.under < 0.3 && q.mood !== 'leap' && q.mood !== 'flip' && q.mood !== 'belly' && sp > 2.5; void s; const dx = q.vx / (sp || 1), dz = q.vz / (sp || 1), L = q.draw; this.vee.step(on, d.body.x + dx * L * 0.25, d.body.z + dz * L * 0.25, dx, dz, clamp(d.o.plow * 0.95 * smooth(2, 9, sp) + 0.1, 0, 1.45), L * 0.08); }
  /** 犁开的水：两侧水帘、尾后水柱、白沫 */
  private water(d: Doll, q: FishState, s: SeaState, f: FrameInfo, L: number, sea: number, sp: number, air: boolean, belly: boolean) {
    const st = this.st, o = d.o, b = d.body; if (Math.hypot(q.x - s.boat.x, q.z - s.boat.z) > 75 || d.up < 0.7) return;
    if (belly) { // 吐泡、快缓过来时拍水
      if ((d.wt += f.dt) > 0.16) { d.wt = 0; const m = d.mouth, w = q.kind === 'mako' ? smooth(q.dur - 1.9, q.dur, q.t) : 0; this.bubble(m.x, Math.max(m.y, sea) + 0.05, m.z, 0.42 + 0.06 * L, q.vx, q.vz, 1); if (w > 0.1 && rnd() < w) { this.fx.spray.toss(d.tail.x, d.tail.z, 4, { out: 1.8 + w * 1.5, up: 2 + 2.4 * w, r: 0.1 }); st.ocean.foam(d.tail.x, d.tail.z, 0.8 + 0.12 * L, 0.6); } if (rnd() < 0.4) st.ocean.foam(b.x + rr(-0.5, 0.5) * L * 0.6, b.z + rr(-0.5, 0.5) * L * 0.6, 0.8, 0.22); }
      return;
    }
    if (air || d.under > 0.45) return; const mine = s.hooked === q && q.mood === 'hooked', turn = mine && q.kind === 'mako' && q.deed === 'turn' && q.dur >= 0.4, veer = mine && q.deed === 'veer', bolt = mine && q.deed === 'burst', flee = mine && (q.kind === 'mahi' || q.deed === 'flee'), jet = flee && q.surge;
    if (flee && !q.surge) { const id = 'f' + q.id; for (const k of ['L', 'R', 'T']) this.fx.veil.cut(id + k); this.huff(d, q, L, sea, f.dt); return; } // 一没劲水帘就断，不拖着一片尾巴
    if (turn) { // 直起身子，底下的水翻白
      if ((d.vt += f.dt) > 0.05) { d.vt = 0; const r = L * 0.17; for (let i = 0; i < 2; i++) { const a = rnd() * TAU; st.ocean.foam(b.x + Math.cos(a) * r * 1.5, b.z + Math.sin(a) * r * 1.5, 0.8 + 0.12 * L, 0.75); } this.fx.spray.toss(b.x, b.z, 6, { R: r, out: 3.6, up: 5, r: 0.16 }); if ((++d.n4 & 3) === 0) st.ocean.disturb(b.x, b.z, L * 0.2, 0.5); } return;
    }
    const k = o.plow * (jet ? smooth(1, 6, sp) : smooth(3, 10, sp)); if (o.plow < 0.1 || sp < 2) { d.vt = 0; return; } d.vt += f.dt; if (d.vt < 0.036) return; d.vt = Math.min(d.vt - 0.036, 0.036);
    const dx = q.vx / sp, dz = q.vz / sp, rx = -dz, rz = dx, sq = Math.sqrt(L / 3), half = L * 0.075, cam = st.engine.camera.position, face = (rx * (cam.x - b.x) + rz * (cam.z - b.z)) / Math.max(1, Math.hypot(cam.x - b.x, cam.z - b.z)), rush = mine && (q.deed === 'charge' || bolt || jet), skid = mine && q.deed === 'turn', outer = Math.sign(d.turn) || 1, fwd = rush ? -0.06 : 0.22, id = 'f' + q.id;
    if (k > 0.12) for (const e of [-1, 1]) { // 朝镜头那一侧压低，别挡着鱼
      const wide = veer || skid, w = wide ? Math.max(0.3, o.plow) * (e === outer ? 1 : 0.25) : k * (1 - 0.55 * clamp(face * e * 1.4)), hi = Math.min((1.2 + (wide ? 4.6 : 3.7) * w) * sq, (wide ? 9 : jet ? 4.6 : rush ? 7 : 5) + 1.6 * sq), out = (1.1 + (wide ? 2.7 : rush ? 1.1 : 1.7) * w) * sq; /* 拐弯时水全往外圈甩，甩成一面墙 */ R.ox = b.x + dx * L * fwd + rx * e * half; R.oz = b.z + dz * L * fwd + rz * e * half; R.oy = st.seaAt(R.ox, R.oz) - 0.03; R.sx = rx * e * 0.05 * L; R.sz = rz * e * 0.05 * L; R.sy = 0.02 * L; const fw = jet || bolt ? -0.06 : 0.3; /* 使劲冲的时候水是往后喷的 */ R.vx = dx * sp * fw + rx * e * out * 0.35; R.vz = dz * sp * fw + rz * e * out * 0.35; R.vy = hi * 0.12; R.wx = rx * e * out; R.wz = rz * e * out; R.wy = hi * rr(0.94, 1.06); if (jet || bolt) { R.wx -= dx * 3.2 * sq; R.wz -= dz * 3.2 * sq; } R.k = clamp(0.32 + w * 0.6); this.fx.veil.add(id + (e < 0 ? 'L' : 'R'), R, 0.6 + 0.16 * sq + 0.12 * w, { white: 0.16 + 0.18 * w }); }
    if (veer || skid) { const e = outer; this.fx.spray.toss(b.x + rx * e * half * 2, b.z + rz * e * half * 2, 5, { R: L * 0.1, out: 8, up: 6.5, r: 0.19, vx: dx * sp * 0.25, vz: dz * sp * 0.25, dir: Math.atan2(rz * e, rx * e), arc: 1.1, long: 0.05 }); st.ocean.foam(b.x + rx * e * L * 0.22, b.z + rz * e * L * 0.22, 0.7 + L * 0.2, 0.6); }
    if (o.tail > 0.12) { const j = rr(-0.12, 0.12) * L, hi = (1.5 + 3 * o.tail) * Math.min(sq, 1.25), t = d.tail; R.ox = t.x + rx * j * 0.3; R.oz = t.z + rz * j * 0.3; R.oy = sea - 0.04; R.sx = R.sz = 0; R.sy = 0.05; R.vx = dx * sp * 0.2; R.vz = dz * sp * 0.2; R.vy = 0.3; R.wx = rx * j * 1.6 - dx * 1.4 * sq; R.wz = rz * j * 1.6 - dz * 1.4 * sq; R.wy = hi * rr(0.8, 1.15); R.k = clamp(0.3 + o.tail * 0.45); this.fx.veil.add(id + 'T', R, 0.6 + 0.15 * sq, { white: 0.45 }); }
    st.ocean.foam(b.x - dx * L * 0.12, b.z - dz * L * 0.12, 0.35 + L * 0.17, 0.16 + 0.26 * k); st.ocean.foam(d.tail.x, d.tail.z, 0.35 + L * 0.12, 0.12 + 0.2 * k);
    if ((++d.n4 & 3) === 0) { st.ocean.disturb(b.x, b.z, 0.5 + L * 0.1, 0.12 + 0.2 * k); this.fx.spray.drip(b.x + dx * L * 0.25, sea + 0.15, b.z + dz * L * 0.25, L * 0.7, dx * sp * 0.9, 4.2 * k * sq, dz * sp * 0.9, 2); }
    if (q.tilt > 0.12 && s.hooked === q) { const B = s.boat, ax = q.x - B.x, az = q.z - B.z; this.fx.spray.toss(b.x, b.z, 2 + 4 * q.tilt, { R: L * 0.12, out: 2.5 + 4 * q.tilt, up: 2 + 4.5 * q.tilt, r: 0.09 + 0.08 * q.tilt, vx: q.vx * 0.5, vz: q.vz * 0.5, dir: Math.atan2(az, ax), arc: 1.9 }); } // 歪着被拖过去，外侧整片水被刮起来
  }
  /** 喘的时候一口一口冒泡；憋着劲时身下的水先开了锅，越来越急 */
  private huff(d: Doll, q: FishState, L: number, sea: number, dt: number) {
    const b = d.body, k = q.brew, was = d.pb; d.pb = d.gasp; if (k < 0.2 && was < 0.3 && d.gasp >= 0.3) { const m = d.mouth; for (let i = 0; i < 3; i++) this.bubble(m.x + rr(-0.25, 0.25), Math.max(m.y, sea) + 0.06, m.z + rr(-0.25, 0.25), 0.42 + 0.06 * L, q.vx, q.vz, 1); }
    if (d.o.plow > 0.2 && (d.wt += dt) > 0.07) { d.wt = 0; const e = Math.sign(d.o.roll) || 1, x = Math.cos(q.yaw) * e, z = -Math.sin(q.yaw) * e; this.fx.spray.toss(b.x + x * L * 0.14, b.z + z * L * 0.14, 5, { R: L * 0.12, out: 5, up: 4.6, r: 0.15, vx: q.vx * 0.4, vz: q.vz * 0.4, dir: Math.atan2(z, x), arc: 1.4, long: 0.05 }); this.st.ocean.foam(b.x, b.z, 0.5 + L * 0.2, 0.6); } // 打着趔趄：往哪边歪，哪边的水就被掀起来
    if (k < 0.05 || (d.vt += dt * (0.5 + k)) < 0.055) return; d.vt = 0; const t = d.tail, r = L * (0.16 + 0.12 * k), a = rnd() * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r; this.st.ocean.foam(b.x + x, b.z + z, 0.6 + 0.13 * L, 0.35 + 0.5 * k); this.fx.spray.toss(b.x + x, b.z + z, 4, { R: L * 0.1, out: 1.6 + 2 * k, up: 1.6 + 4 * k, r: 0.1 + 0.08 * k }); this.fx.spray.toss(t.x, t.z, 3, { R: 0.3, out: 2 + 3 * k, up: 2 + 3.4 * k, r: 0.12 }); if ((++d.n4 & 3) === 0) this.st.ocean.disturb(b.x, b.z, L * 0.2, 0.3 + 0.4 * k);
  }
  /** 该收的时候：水面上一弯弯金色的涟漪从它身边往船这儿漾，越走越窄。它一憋劲就散 */
  private coax(d: Doll, q: FishState, s: SeaState, L: number, dt: number) {
    const g = feel(s), b = d.body, low = q.mood === 'hooked' && q.deed === 'lurk', on = g.mode === 'take' && (q.mood === 'hooked' && (q.kind === 'mahi' || q.deed === 'flee' || low)) && q.brew < 0.12; d.coax = damp(d.coax, on ? 1 : 0, on ? 5 : 12, dt); if (d.coax < 0.02) return;
    if (low || d.under > 0.3) { const S = L * 0.7; this.marks.add(M.call, b.x, b.z, S, S, 0, d.coax * 0.7, -1, 0, 0, 0.5); return; } const B = s.boat, W = s.rope.wraps, w = W[W.length - 1], tx = (w ? w.bx : B.x) - b.x, tz = (w ? w.bz : B.z) - b.z, D = Math.hypot(tx, tz) || 1, w0 = L * 0.52 + 0.5; d.pull = damp(d.pull, g.k > 0.9 ? 1 : s.rope.reeling ? 0.75 : 0.35, 6, dt); d.coaxL = damp(d.coaxL, clamp((D - 1.5) * 0.62, w0 * 2 + 1.5, L * 1.6 + 5), 6, dt);
    const h = d.coaxL / 2 + w0 * 0.5, c = h - w0; this.marks.add(M.call, b.x + (tx / D) * c, b.z + (tz / D) * c, w0, h, Math.atan2(-tx, -tz), d.coax * smooth(2.5, 5, D), d.pull, h, 0, 0.5);
  }
  private bubble(x: number, y: number, z: number, r: number, vx: number, vz: number, up: number) { this.st.fx.kit.emit(1, { x, y, z, tex: TEX.bubble, ori: ORI.bill, c0: [0.9, 1, 1], a: 0.95, glow: 0.35, occl: 0.4, fin: 0.06, fout: 0.94, g: -1.2 * up, drag: 1.4, turb: 0.25, vx: vx * 0.8 + rr(-0.5, 0.5), vz: vz * 0.8 + rr(-0.5, 0.5), vy: rr(0.8, 1.6) * up, s0: 0.05 * r + 0.02, s1: rr(0.3, 0.6) * r, life: rr(0.7, 1.2) }, undefined, true); }

  // ───── 身上的光、甩下来的水 ─────
  private wear(d: Doll, q: FishState, s: SeaState, f: FrameInfo, L: number, air: boolean, belly: boolean) {
    const h = this.fx.pops, b = d.body; if ((d.big || belly) && d.up > 0.9 && rnd() < f.dt * (belly ? 5 : 4)) { const a = rr(-0.42, 0.42) * L; h.add({ x: b.x + d.dir.x * a, y: Math.max(b.y, this.st.seaAt(b.x, b.z)) + rr(0.1, 0.35) * L * 0.4, z: b.z + d.dir.z * a, vx: q.vx, vz: q.vz, kind: P.spark, r0: L * rr(0.12, 0.22) + 0.15, r1: 0.06, life: rr(0.35, 0.6), a: WHITE, b: GOLD, rot: rnd(), up: 1 }); } // 金鳞、翻着的肚皮上闪几点光
    if (belly && s.hooked === q) this.marks.add(M.call, b.x, b.z, L * 0.95, L * 0.95, 0, smooth(0.5, 1.4, q.t) * (q.kind === 'mako' ? 1 - smooth(q.dur - 1.6, q.dur - 0.6, q.t) : 1) * 0.85);
    const id = 'f' + q.id; if (!air || d.body.y < this.st.seaAt(b.x, b.z)) { if (d.flown > 0) { d.flown = 0; this.fx.veil.cut(id + 'A'); this.fx.veil.cut(id + 'B'); } return; }
    d.flown += f.dt; if ((d.wt += f.dt) < 0.03) return; d.wt = 0; const sp = Math.hypot(q.vx, q.vy, q.vz) || 1, cam = this.st.engine.camera.position, flip = q.mood === 'flip', thick = clamp((flip ? 1.6 : 1.4) - d.flown * 2.3);
    AZ.set(q.vx, q.vy, q.vz).divideScalar(sp); AX.set(cam.x - b.x, cam.y - b.y, cam.z - b.z).cross(AZ).normalize(); if (thick > 0.08) { const w = L * 0.3, g = L * 0.16, t = d.tail; R.ox = t.x * 0.7 + b.x * 0.3 - AX.x * w * 0.5 - AZ.x * g; R.oy = t.y * 0.7 + b.y * 0.3 - AX.y * w * 0.5 - AZ.y * g; R.oz = t.z * 0.7 + b.z * 0.3 - AX.z * w * 0.5 - AZ.z * g; R.sx = AX.x * w; R.sy = AX.y * w; R.sz = AX.z * w; R.vx = q.vx * 0.3; R.vy = Math.max(0, q.vy) * 0.3 + 0.4; R.vz = q.vz * 0.3; R.wx = AX.x * 0.7; R.wy = AX.y * 0.7; R.wz = AX.z * 0.7; R.k = thick; this.fx.veil.add(id + 'A', R, 0.42, { white: 0.05, g: 8, along: true }); if (flip) { AY.crossVectors(AX, AZ).normalize(); R.ox += AX.x * w * 0.5 - AY.x * w * 0.4; R.oy += AX.y * w * 0.5 - AY.y * w * 0.4; R.oz += AX.z * w * 0.5 - AY.z * w * 0.4; R.sx = AY.x * w * 0.8; R.sy = AY.y * w * 0.8; R.sz = AY.z * w * 0.8; this.fx.veil.add(id + 'B', R, 0.42, { white: 0.1, g: 8, along: true }); } }
    this.fx.spray.drip(b.x, b.y, b.z, L * 0.85, q.vx, Math.max(q.vy, -2), q.vz, flip ? 4 : 3); if (rnd() < (flip ? 0.7 : 0.45)) { const a = rr(-0.45, 0.45) * L; h.add({ x: b.x + d.dir.x * a, y: b.y + d.dir.y * a + rr(-0.12, 0.12) * L, z: b.z + d.dir.z * a, vx: q.vx, vy: q.vy, vz: q.vz, kind: P.spark, r0: L * rr(0.1, 0.24), r1: L * 0.05, life: rr(0.18, 0.36), a: WHITE, b: rnd() < 0.5 ? CREAM : AQUA, rot: rr(-0.3, 0.3), up: L * 0.25 }); }
  }
  /** 天上那条鱼的影子与落点 */
  private land(d: Doll, q: FishState, s: SeaState, L: number, sea: number, air: boolean, dt: number) {
    const b = d.body, hi = b.y - sea; if (hi > 0.12 * L && (air || hi > 0.4 * L)) this.marks.add(M.shadow, b.x, b.z, L * 0.6 * (1 + 0.03 * hi), L * 0.6 * (1 + 0.03 * hi), Math.atan2(-d.dir.x, -d.dir.z), smooth(0.12 * L, 0.12 * L + 0.8, hi), clamp(hi / 7), 0, 0, 0.2);
    const on = air && q.landT > 0.02 && (s.hooked === q || q.mood === 'flip'); if (on) { if (d.ring < 0.02) { d.rx = q.landX; d.rz = q.landZ; d.rT = 1; d.fly = Math.max(0.5, q.landT); } else { d.rx = damp(d.rx, q.landX, 14, dt); d.rz = damp(d.rz, q.landZ, 14, dt); } d.rT = Math.min(d.rT, clamp(q.landT / d.fly)); } d.ring = damp(d.ring, on ? 1 : 0, on ? (q.temper === 'skip' ? 26 : 14) : 9, dt); if (d.ring < 0.03) return; const r = RULE.net.r + L * 0.12, S = r + 3.4; this.marks.add(M.land, d.rx, d.rz, S, S, 0, d.ring * 0.95, on ? d.rT : 0, r, 0, 0.5);
  }
  /** 潜水艇：沉下去翻一圈漩；躲在船底下只见一团越来越浓的大黑影；认准了哪儿，那儿就亮起警告圈、开始冒泡翻白 */
  private deep(d: Doll, q: FishState, L: number, sea: number, dive: boolean, dt: number) {
    if ((d.sinkT += dt) < 1.6) { const u = d.sinkT / 1.6, w = L * 0.78 * (0.75 + 0.4 * u); this.marks.add(M.whirl, d.sx, d.sz, w, w, 0, 1, u, 0, 0, 0.3, TINT.indexOf(q.temper) + 1); if (u < 0.75 && rnd() < dt * 34) { const a = rnd() * TAU, e = L * 0.3 * Math.sqrt(rnd()); this.bubble(d.sx + Math.cos(a) * e, this.st.seaAt(d.sx, d.sz) + 0.05, d.sz + Math.sin(a) * e, 0.7, 0, 0, 1); } if (rnd() < dt * 9) { const a = rnd() * TAU; this.st.ocean.foam(d.sx + Math.cos(a) * w * 0.8, d.sz + Math.sin(a) * w * 0.8, 0.9, 0.45); } }
    if (!dive) return; const rise = q.deed === 'rise', k = q.deed === 'sink' ? 0.3 * smooth(0.25, 0.9, q.t) : q.deed === 'lurk' ? 0.3 + 0.6 * smooth(0, Math.max(0.4, q.dur), q.t) : 1, b = d.body, tint = TINT.indexOf(q.temper) + 1, al = smooth(0.5, 2.2, sea - b.y) * (rise ? smooth(0.05, 0.3, q.landT) : 1); d.wag += dt * (3 + 7 * k);
    const S = L * (0.8 + 0.3 * k); if (al > 0.02) this.marks.add(M.lurk, b.x, b.z, S, S, q.yaw, al, k, d.wag, 0, 0.12, tint);
    if (rnd() < dt * (3 + 9 * k) && !rise) { const a = rr(-0.4, 0.4) * L; this.bubble(b.x - Math.sin(q.yaw) * a, sea + 0.05, b.z - Math.cos(q.yaw) * a, 0.5 + 0.4 * k, 0, 0, 1); }
    if (!rise) return; const T = RULE.mako.rise, n = 1 - clamp(q.landT / T), x = q.landX, z = q.landZ, R = RULE.mako.r, y = this.st.seaAt(x, z); this.marks.add(M.warn, x, z, R * 2.7, R * 2.7, 0, smooth(0, 0.08, q.t), 1 - n, R, 0, 0.45); this.fx.swells.hold('rise', 'bulge', x, z, R * 0.95, 0.15 + 0.75 * n * n, dt, 12);
    if (rnd() < dt * (24 + 50 * n)) { const a = rnd() * TAU, e = R * Math.sqrt(rnd()) * 0.95; this.bubble(x + Math.cos(a) * e, y + 0.1, z + Math.sin(a) * e, 0.6 + 0.8 * n, 0, 0, 1.4); if (rnd() < 0.3 + 0.6 * n) { this.fx.spray.toss(x + Math.cos(a) * e, z + Math.sin(a) * e, 3, { R: 0.2, out: 1.2, up: 2 + 5.5 * n, r: 0.1 + 0.08 * n }); this.st.ocean.foam(x + Math.cos(a) * e, z + Math.sin(a) * e, 1.1, 0.3 + 0.5 * n); } }
  }
  /** 还立着的水柱 */ private spouts: { x: number; z: number; t: number; h: number; s: number }[] = [];
  private pillars(dt: number) { for (let i = this.spouts.length - 1; i >= 0; i--) { const q = this.spouts[i]!; if ((q.t += dt) > 1.25) { this.spouts.splice(i, 1); continue; } this.marks.add(M.spout, q.x, q.z, q.h * 0.36, q.h, 0, 0.97, q.t / 1.25, q.s, 0, -4.5); } } // 往后垫一点：船和鱼在它前头
  /** 从水底顶破水面：一根又高又粗的水柱 */
  private erupt(x: number, z: number, L: number, hue: C3) {
    const st = this.st, y = st.seaAt(x, z), sp = this.fx.spray; this.spouts.push({ x, z, t: 0, h: 13, s: rnd() }); sp.hit(x, z, 5.5, { n: 18, tall: 1.25 }); for (let i = 0; i < 3; i++) sp.toss(x, z, 22, { R: 0.9, out: 3.2 + 1.6 * i, up: 15.5 - 3 * i, r: 0.24, long: 0.05, t0: 0.05 * i });
    this.burst(x, y + 1, z, 0.9 + L * 0.28, hue, WHITE, 14, 0, 0, true); this.shock(x, z, 1.2, 9, 1); this.fx.swells.ring(x, z, 0.75, 8, 1.6); st.ocean.disturb(x, z, 3, 2.2); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, r = 1.4 + (i % 3) * 1.1; st.ocean.foam(x + Math.cos(a) * r, z + Math.sin(a) * r, 1.7, 0.9); }
  }
  /** 横着甩起一面水墙：朝 (dx, dz) 推出去，wide 半宽 */
  private wall(x: number, z: number, dx: number, dz: number, wide: number, up: number) {
    const st = this.st, a = Math.atan2(dz, dx); for (let i = -2; i <= 2; i++) { const px = x - dz * i * wide * 0.5 + dx * 0.6, pz = z + dx * i * wide * 0.5 + dz * 0.6, k = 1 - 0.14 * Math.abs(i); st.fx.kit.sheet({ x: px, y: st.seaAt(px, pz), z: pz, t0: 0.03 * Math.abs(i), r: 0.55, vr: 1.8, vy: up * k, T: 0.24, life: 0.85, drift: [dx * 6, dz * 6], white: 0.5, jag: 0.7, drag: 0.1, rep: 3 }); st.ocean.foam(px + dx * 1.2, pz + dz * 1.2, 1.5, 0.85); this.fx.spray.toss(px, pz, 9, { R: 0.4, out: 9, up: up * 0.95, r: 0.22, dir: a, arc: 1.3, long: 0.055 }); } st.ocean.disturb(x + dx, z + dz, 1.8, 1);
  }
  /** 歪过一半了：肚皮一翻，啪地甩出一大片水。这就是「再使把劲就翻」 */
  private tip(d: Doll, L: number, sea: number) {
    const b = d.body, v = d.m.v, h = this.fx.pops, cam = this.st.engine.camera.position, a = Math.atan2(cam.z - b.z, cam.x - b.x); this.shock(b.x, b.z, L * 0.3, L * 1.1 + 1, 0.55); h.add({ x: b.x, y: sea + 0.6, z: b.z, vx: v.x * 0.8, vz: v.z * 0.8, kind: P.rays, r0: L * 0.4, r1: L * 0.95, life: 0.32, a: WHITE, b: GOLD, w: 13, rot: rnd() * 6, up: -L * 0.5 }); this.fx.spray.toss(b.x, b.z, 16, { R: L * 0.15, out: 6, up: 6, r: 0.18, vx: v.x * 0.4, vz: v.z * 0.4, dir: a + Math.PI, arc: 2.6 });
  }
  /** 嘴边的连接环：线一松它就晃，越松晃得越厉害，亮点一荡一荡；松过六成开始冒火星，再不收紧就甩掉了 */
  private hook(d: Doll, q: FishState, air: boolean, belly: boolean, dt: number) {
    if (belly || q.loose < 0.08) return; if ((d.ht += dt) < 0.045) return; d.ht = 0; const m = d.mouth, k = Math.min(1, q.loose + 0.12 * d.wob), v = d.m.v, w = Math.sin(clock.now * (9 + 9 * q.loose)) * (0.12 + 0.4 * k + 0.55 * d.wob), h = this.fx.pops, e = this.st.engine.camera.matrixWorld.elements, x = m.x + e[0]! * w, y = Math.max(m.y, this.st.seaAt(m.x, m.z) + 0.15) - 0.2 * k, z = m.z + e[2]! * w;
    h.add({ x, y, z, vx: v.x, vy: air ? v.y : 0, vz: v.z, kind: P.spark, r0: 0.5 + 0.95 * k, r1: 0.4 + 0.6 * k, life: 0.09, a: WHITE, b: k > 0.6 ? HOT : GOLD, rot: 0.4 * w, up: TOP, free: true }); if (k > 0.6 && rnd() < 0.4) h.add({ x, y, z, vx: v.x * 0.5 + rr(-2.5, 2.5), vy: rr(1, 4), vz: v.z * 0.5 + rr(-2.5, 2.5), g: 9, kind: P.spark, r0: 0.35, r1: 0.05, life: 0.35, a: CREAM, b: HOT, rot: rnd(), up: TOP });
  }
  /** 水花不许盖住主角 */
  private guard() { const d = this.held ?? this.lead; if (!d || !d.v.object.visible || d.under > 0.4) { KEEP[2]!.w = KEEP[3]!.w = 0; return; } const L = d.m.L * (1 - 0.4 * d.o.red); KEEP[2]!.set(d.nose.x, d.nose.y, d.nose.z, L * 0.13); KEEP[3]!.set(d.tail.x, d.tail.y, d.tail.z, L * 0.1); } // 它发怒时就是要翻白水，护得窄一点

  // ───── 到手、退场 ─────
  /** 从空中或水面那一刻的位置顺到手里，横举着给镜头看，扭 */
  private lifted(d: Doll, s: SeaState, f: FrameInfo) {
    this.grab.lerp(this.grip, 1 - Math.exp(-13 * this.dr)); d.hide?.step(s.held!.temper, 0, false); const h = s.held!, t = (this.heldT += this.dr), b = this.st.pose, g = this.grab, mako = d.kind === 'mako', L = h.draw * lerp(1, mako ? 0.6 : d.big ? 0.72 : 0.86, smooth(0, 0.3, t)), up = smooth(0.1, 0.4, t), hop = Math.abs(Math.sin(t * 7.4)) * 0.1 * up, side = this.side; Object.assign(this.zero(), { jaw: 0.75, fin: 0.8, lit: 0.55 * Math.exp(-t * 3), red: 0 }); this.ease(d, this.g, 12); d.ring = damp(d.ring, 0, 12, f.dt); d.turn = 0; if (d.ring > 0.03) this.marks.add(M.land, d.rx, d.rz, RULE.net.r + 3.4, RULE.net.r + 3.4, 0, d.ring, 0, RULE.net.r);
    d.f.anim = 'shake'; d.f.animT = undefined; d.f.speed = 6; d.f.hurt = 0; this.put(d, b.x + g.x, b.y + g.y + 0.04 * L + hop, b.z + g.z, K + (side * Math.PI) / 2 + Math.sin(t * 13) * 0.14 * up, -0.05 + Math.sin(t * 10) * 0.12 * up, -side * (0.35 + Math.sin(t * 12) * 0.18 * up), L, 1, 'held', 6.5); this.move(d, f); d.v.setFx('shadow', 0); d.v.setFx('glow', 0); this.tint(d, d.big ? RICH : d.kind === 'mako' ? (d.hide?.edge ?? LEMON) : LEMON, d.o.lit, 1.15, 0.9);
    if ((d.wt += f.dt) > 0.05) { d.wt = 0; const p = d.body, vx = s.boat.vx, vz = s.boat.vz; this.fx.spray.drip(p.x, p.y - 0.05, p.z, L * 0.8, vx * 1.8, -0.4, vz * 1.8, 1, true); if (rnd() < 0.45) this.fx.pops.add({ x: p.x + d.dir.x * rr(-0.45, 0.45) * L, y: p.y + rr(-0.1, 0.25) * L * 0.6, z: p.z + d.dir.z * rr(-0.45, 0.45) * L, vx, vz, kind: P.spark, r0: L * 0.15 + 0.1, r1: 0.05, life: 0.32, a: WHITE, b: d.big ? GOLD : CREAM, up: 0.8, free: true }); }
  }
  private leave(d: Doll, how: 'box' | 'eat') { d.out = how; d.outT = 0; const b = this.st.pose; d.from.copy(d.m.at); if (how === 'box') d.from.sub(V.set(b.x, b.y, b.z)); d.fromL = d.m.L; }
  /** 不许凭空没了：从手里落进船舱，或者被一口吸进大鱼嘴里 */
  private leaving(d: Doll, f: FrameInfo) {
    const b = this.st.pose, eat = d.out === 'eat', k = clamp((d.outT += eat ? this.dr : f.dt) / (eat ? 0.2 : 0.42)), e = eat ? k * k : k * k * (3 - 2 * k); d.f.anim = 'shake'; d.f.speed = 5; d.ring = 0;
    if (eat) { const m = this.eater?.mouth ?? d.from; this.put(d, lerp(d.from.x, m.x, e), lerp(d.from.y, m.y, e), lerp(d.from.z, m.z, e), d.yaw0 + k * 2, 0, k * 5, d.fromL * (1 - 0.92 * e), 1, 'eat', 30); }
    else { const c = Math.cos(b.yaw), n = Math.sin(b.yaw), z = 0.75; this.put(d, b.x + lerp(d.from.x, z * n, e), b.y + lerp(d.from.y, 0.45, e) + 1.2 * k * (1 - k), b.z + lerp(d.from.z, z * c, e), K + (this.side * Math.PI) / 2 + k * 3 * this.side, -0.5 * k, 0, d.fromL * (1 - 0.92 * e * e), 1, 'box', 12); }
    this.move(d, f); this.tint(d, d.big ? RICH : EDGE, 0, 1, 0.9); if (k >= 1) this.free(d);
  }

  // ───── 饵 ─────
  private lure(s: SeaState, f: FrameInfo) {
    const d = this.bait, q = s.bait, on = s.rope.tail === 'bait', st = this.st, dt = f.dt, t = s.t;
    if (!on) { // 被咬走、被小船上的人抓住：往那边一缩就没了
      if (!d.m.live) return; if (this.baitWas) { this.baitWas = false; this.baitOut = 0; d.from.copy(d.m.at); d.fromL = d.m.L; this.baitTo = s.rope.tail === 'skiff' ? 'hand' : s.hooked ? this.cast(s.hooked) : null; } const k = clamp((this.baitOut += this.dr) / 0.16), e = k * k, to = this.baitTo; if (to === 'hand') this.skiffHand(s, V); else if (to) V.copy(to.mouth); else V.copy(d.from).setY(d.from.y - 1.2); this.put(d, lerp(d.from.x, V.x, e), lerp(d.from.y, V.y, e), lerp(d.from.z, V.z, e), d.yaw0, 0, k * 1.5, d.fromL * (1 - 0.9 * e), 1, 'out', 16); this.move(d, f); this.tint(d, LEMON, 0, 1.2, 0.95); if (k >= 1) this.free(d); return;
    }
    if (!this.baitWas) { if (d.m.live) this.free(d); this.baitWas = true; d.up = 0; } d.up = Math.min(1, d.up + this.dr * 5); const sea = st.seaAt(q.x, q.z), sp = Math.hypot(q.vx, q.vz), L = BAIT * (0.2 + 0.8 * smooth(0, 1, d.up)), g = this.zero(), sw = smooth(0.1, 0.75, q.swing), B = s.boat, to = Math.atan2(q.x - B.x, q.z - B.z), pull = clamp(wrapPi(to - q.yaw), -1, 1), side = Math.sign(pull) || 1;
    const w = wrapPi(q.yaw - d.yaw0) / Math.max(dt, 1e-4); d.yaw0 = q.yaw; d.turn = damp(d.turn, clamp(w, -5, 5), 7, dt); d.f.speed = 4 + sp; d.f.anim = q.air ? 'leap' : sp > 4 ? 'dash' : 'swim'; d.f.animT = q.air ? 0.55 : sp > 4 ? 0.8 : undefined;
    // 滑水时一颠一颠；横着甩出去时侧过身子，整个肚皮对着外头
    Object.assign(g, { lift: q.air ? 0 : 0.1 + 0.1 * q.skim, pitch: q.air ? 0 : 0.12 * q.skim, yaw: pull * 0.45 * (0.4 + sw) + Math.sin(t * 11) * 0.16 * (1 - sw), roll: -side * 0.95 * sw + Math.sin(t * 9) * 0.3 * (1 - sw), st: 1 + 0.08 * sw, jaw: 0.35, fin: 0.7, plow: q.skim, lit: 0.12 + 0.35 * sw }); this.ease(d, g, 11); const o = d.o, hop = q.air ? 0 : Math.abs(Math.sin((d.pa = (d.pa + dt * (7 + sp * 0.4)) % TAU))) * 0.16 * q.skim;
    if (q.air) { d.flown += dt; o.roll = Math.sin(d.flown * 9) * 1.1; } else d.flown = 0; this.put(d, q.x, this.fx.y(q.x, q.z, q.y) + o.lift * L + hop, q.z, q.yaw + o.yaw, o.pitch + (q.air ? Math.atan2(q.vy, Math.max(4, sp)) * 0.9 : 0), o.roll, L, o.st, q.air ? 'hop' : 'swim', 13); this.move(d, f); this.tint(d, LEMON, o.lit, 1.3, 0.97); d.v.setFx('glow', 0.35);
    const b = d.body, hi = b.y - sea; if (hi > 0.35) this.marks.add(M.shadow, b.x, b.z, L * 0.62, L * 0.62, Math.atan2(-d.dir.x, -d.dir.z), smooth(0.35, 0.9, hi), clamp(hi / 4), 0, 0, 0.2); d.vk = damp(d.vk, q.air ? 0 : smooth(2, 7, sp), 6, dt); if (d.vk > 0.03) this.chevron(d, q.vx, q.vz, sp, 0.8, 1.6 + sp * 0.36, 0.5, dt);
    if ((d.vt += dt) < 0.034) return; d.vt = 0; const vx = q.vx, vz = q.vz, iv = 1 / Math.max(0.5, sp), dx = vx * iv, dz = vz * iv; if (q.air) { this.fx.spray.drip(b.x, b.y, b.z, 1.4, vx, Math.max(-1, q.vy), vz, 2); return; } if (sp < 1.5) { if (rnd() < 0.15) st.ocean.disturb(b.x, b.z, 0.5, 0.12); return; }
    st.ocean.foam(d.tail.x, d.tail.z, 0.55 + 0.35 * q.skim, 0.18 + 0.4 * q.skim); if ((++d.n4 & 3) === 0) st.ocean.disturb(b.x, b.z, 0.55, 0.1 + 0.14 * q.skim);
    const ox = q.x - B.x, oz = q.z - B.z, ol = Math.hypot(ox, oz) || 1, rx = -dz, rz = dx, outer = rx * ox + rz * oz > 0 ? 1 : -1; if (q.skim > 0.15) for (const e of [-1, 1]) { const k = 0.35 * q.skim + (e === outer ? 1.25 * sw : -0.2 * sw); if (k < 0.08) continue; const up = 1.3 + 4.1 * k, out = 1 + 3.1 * k; R.ox = b.x + dx * 0.25 + rx * e * 0.2; R.oz = b.z + dz * 0.25 + rz * e * 0.2; R.oy = sea - 0.02; R.sx = rx * e * 0.1; R.sz = rz * e * 0.1; R.sy = 0.05; R.vx = dx * sp * 0.35; R.vz = dz * sp * 0.35; R.vy = up * 0.12; R.wx = rx * e * out; R.wz = rz * e * out; R.wy = up * rr(0.92, 1.08); R.k = clamp(0.3 + k * 0.6); this.fx.veil.add(e < 0 ? 'bL' : 'bR', R, 0.6 + 0.15 * k, { white: 0.2 }); } if (sw > 0.3) this.fx.spray.toss(b.x, b.z, 2, { out: 3.6 * sw, up: 3 * sw, r: 0.08, vx: vx * 0.6, vz: vz * 0.6, dir: Math.atan2(oz / ol, ox / ol), arc: 1.2 });
  }
  /** 小船上那只抓着绳子的手 */
  private skiffHand(s: SeaState, out: THREE.Vector3) { if (this.mate && this.mate.lengthSq() > 1) return out.copy(this.mate); const k = s.skiff, a = 0.7; return out.set(k.x + Math.sin(k.yaw) * a, this.st.seaAt(k.x, k.z) + 1.3, k.z + Math.cos(k.yaw) * a); }
  /** 绳尾连在哪儿。换了东西就从原处顺过去，绳子不会一下甩到别处 */
  private end(s: SeaState) {
    const r = s.rope, key = r.tail === 'fish' && s.hooked ? 'f' + s.hooked.id : r.tail; if (key === 'none') { this.tailKey = key; this.slip.set(0, 0, 0); return; } if (key[0] === 'f' && s.hooked) { const d = this.cast(s.hooked), b = d.body, L = d.m.L, tip = this.st.tip; TB.crossVectors(d.dir, TA.set(0, 1, 0)); if (TB.lengthSq() < 0.05) TB.set(this.st.engine.camera.matrixWorld.elements[0]!, 0, this.st.engine.camera.matrixWorld.elements[2]!); TB.normalize(); const e = clamp(((tip.x - b.x) * TB.x + (tip.z - b.z) * TB.z) / 2.5, -1, 1); V.copy(d.nose).addScaledVector(d.dir, -0.055 * L).lerp(d.mouth, 0.2).addScaledVector(TB, 0.03 * L * e); if (s.hooked.mood === 'hooked') V.y = Math.max(V.y, this.st.seaAt(V.x, V.z) + 0.04); /* 钩在嘴角、朝着竿这一侧，不压在眼睛和脸上 */ if (d.under > 0.01) V.lerp(TA.set(b.x, Math.max(b.y, this.st.seaAt(b.x, b.z) - 1.3), b.z), smooth(0, 1, d.under)); } // 潜在水下时头朝哪儿都有，绳子只认身子正上方那一点，不跟着嘴甩
     else if (key === 'skiff') this.skiffHand(s, V); else V.copy(this.bait.mouth);
    if (key !== this.tailKey) { if (this.tailKey === 'none') this.slip.set(0, 0, 0); else this.slip.copy(this.tailWas).addScaledVector(this.tailV, this.dw).sub(V); this.tailKey = key; } this.slip.multiplyScalar(Math.exp((key === 'skiff' ? -8 : -16) * this.dr)); this.tail.copy(V).add(this.slip); if (this.dw > 1e-5) this.tailV.copy(this.tail).sub(this.tailWas).divideScalar(this.dw).clampLength(0, 45); this.tailWas.copy(this.tail);
  }

  // ───── 一次性的 ─────
  /** 干净的爆点：一记锯齿闪、一把放射光条、几粒星屑，跟着 vx vz 走。垫在鱼身后，不挡鱼 */
  private burst(x: number, y: number, z: number, r: number, a: C3, b: C3, n = 8, vx = 0, vz = 0, loud = false) {
    const h = this.fx.pops; h.add({ x, y, z, vx, vz, kind: P.bang, r0: r * 0.55, r1: r * 1.25, life: 0.18, a: WHITE, b: a, w: 13, rot: rnd() * 6, up: -r * 0.35 }); h.add({ x, y, z, vx, vz, kind: P.rays, r0: r * 0.8, r1: r * 2.6, life: 0.4, a: CREAM, b: a, w: 15, rot: rnd() * 6, up: -r * 0.2 }); if (loud) h.add({ x, y, z, vx, vz, kind: P.rays, r0: r * 1.2, r1: r * 3.6, life: 0.5, t0: 0.05, a: WHITE, b, w: 11, rot: rnd() * 6, up: -r * 0.6 }); const e = this.st.engine.camera.matrixWorld.elements;
    for (let i = 0; i < n; i++) { const t = (i / n) * TAU + rnd(), v = r * rr(2.2, 4.6), c = Math.cos(t) * v, s = Math.sin(t) * v; h.add({ x, y, z, vx: vx + e[0]! * c + e[4]! * s, vy: e[1]! * c + e[5]! * s + r, vz: vz + e[2]! * c + e[6]! * s, g: 5, kind: P.spark, r0: r * rr(0.24, 0.4), r1: r * 0.05, life: rr(0.45, 0.8), a: WHITE, b: i & 1 ? a : b, rot: rnd(), up: TOP }); }
  }
  private shock(x: number, z: number, r0: number, r1: number, life = 0.8, al = 0.9) { this.fx.pops.add({ x, y: this.st.seaAt(x, z) + 0.06, z, kind: P.shock, flat: true, r0, r1, life, w: 0.34, al, up: 0.5 }); }
  /** 砸水：矮而开的水冠、往外抛的水珠、一圈圈白沫 */
  private crash(x: number, z: number, size: number, k = 1, vx = 0, vz = 0, ring = true) {
    const st = this.st, y = st.seaAt(x, z), sq = Math.sqrt(size); this.fx.spray.hit(x, z, Math.min(6, size * 1.1), { vx, vz, tall: Math.min(1.1, k) }); st.fx.kit.sheet({ x, y, z, t0: 0.05, r: size * 0.34, vr: 2.8 * sq, vy: (2.2 + 0.9 * sq) * k, T: 0.22, life: 0.75, drift: [vx, vz], white: 0.6, jag: 0.6, drag: 0.12, rep: 5 }); if (ring) this.shock(x, z, size * 0.3, size * 1.8 + 1, 0.9);
    st.ocean.disturb(x, z, size, 1.2); st.ocean.foam(x, z, size * 0.6 + 0.4, 0.8); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; st.ocean.foam(x + Math.cos(a) * size, z + Math.sin(a) * size, 0.5 + size * 0.25, 0.55); }
  }
  private by(id: number) { return this.dolls.find((d) => d.id === id) ?? null; }
  event(e: SeaEvent, s: SeaState) {
    if (!this.dolls.length) return; const st = this.st, sp = this.fx.spray, b = st.pose; switch (e.k) {
      case 'hopbait': sp.hit(e.x, e.z, 0.6, { quiet: true, n: 7 }); this.shock(e.x, e.z, 0.3, 1.9, 0.6); st.ocean.disturb(e.x, e.z, 0.7, 0.5); break;
      case 'plop': { if (e.v > 0.3 && s.fish.some((q) => q.mood === 'belly' && q.t < 0.05)) break; const v = 0.4 + e.v * 3.2; sp.hit(e.x, e.z, v, { n: 6 + 10 * e.v }); this.shock(e.x, e.z, 0.3 + 0.8 * e.v, 0.5 + 5.6 * e.v, 0.5 + 0.5 * e.v, 0.55 + 0.4 * e.v); st.ocean.foam(e.x, e.z, 0.8 + 1.8 * e.v, 0.8); break; }
      case 'keen': { const d = this.by(e.id); if (!d) break; const n = d.nose; sp.hit(n.x, n.z, 0.7, { quiet: true, n: 6 }); this.shock(n.x, n.z, 0.4, 2.4, 0.7, 0.7); this.fx.pops.add({ x: d.body.x, y: st.seaAt(n.x, n.z) + 0.5 + d.m.L * 0.12, z: d.body.z, vx: d.m.v.x, vz: d.m.v.z, kind: P.spark, r0: 0.9 + d.m.L * 0.12, r1: 0.1, life: 0.5, a: WHITE, b: GOLD, up: 1.5 }); break; }
      case 'strike': { const d = this.by(e.id); if (!d) break; const L = d.m.L, t = d.tail; sp.hit(d.body.x, d.body.z, 0.6 + L * 0.3, { n: 12, vx: d.m.v.x * 0.3, vz: d.m.v.z * 0.3 }); for (const i of [-1, 1]) sp.toss(t.x, t.z, 7, { out: 4, up: 3.6, r: 0.12, dir: Math.atan2(-d.dir.z, -d.dir.x) + i * 0.9, arc: 0.9 }); st.ocean.foam(t.x, t.z, 0.8 + L * 0.2, 0.9); break; }
      case 'whiff': { const L = this.by(e.id)?.m.L ?? 3; sp.hit(e.x, e.z, 0.8 + L * 0.28, { n: 12 }); this.shock(e.x, e.z, L * 0.15, L * 0.8 + 0.8); sp.toss(e.x, e.z, 8, { out: 3.4, up: 4.4, r: 0.12 }); break; }
      case 'bite': { const d = this.by(e.id), L = d?.m.L ?? 3, y = st.seaAt(e.x, e.z) + 0.7; if (d) d.gulp = 0.6; this.crash(e.x, e.z, 0.8 + L * 0.26, 1, (d?.m.v.x ?? 0) * 0.25, (d?.m.v.z ?? 0) * 0.25, false); this.burst(e.x, y, e.z, 0.6 + L * 0.17, d?.of ? HUE[d.of.temper] : GOLD, e.kind === 'mako' ? GOLD : AQUA, 9, (d?.m.v.x ?? 0) * 0.6, (d?.m.v.z ?? 0) * 0.6, true); break; }
      case 'steal': { const d = this.by(e.id), old = this.by(this.hookId); if (old && old !== d && old.m.live) { this.eater = d; this.leave(old, 'eat'); } if (!d) break; const L = d.m.L, m = d.mouth; d.gulp = 1; this.crash(e.x, e.z, 1.2 + L * 0.42, 1.15, d.m.v.x * 0.25, d.m.v.z * 0.25); this.burst(m.x, Math.max(m.y, st.seaAt(m.x, m.z)) + 0.6, m.z, 0.9 + L * 0.26, HOT, GOLD, 14, d.m.v.x * 0.7, d.m.v.z * 0.7, true); sp.toss(e.x, e.z, 22, { R: L * 0.15, out: 7, up: 7.5, r: 0.17, long: 0.05 }); break; }
      case 'turn': { const d = this.by(e.id); if (!d) break; const p = d.body, L = d.m.L, q = d.of; if (q && q.dur < 0.4) { const v = d.m.v, l = Math.hypot(v.x, v.z) || 1; this.wall(p.x, p.z, v.x / l, v.z / l, L * 0.42, 7.5); this.burst(p.x, st.seaAt(p.x, p.z) + 0.7, p.z, 0.7 + L * 0.16, HUE[q.temper], AQUA, 8); break; } this.crash(p.x, p.z, 0.9 + L * 0.27, 1, 0, 0, false); for (const t of [0.28, 0.56]) st.fx.kit.later(t, () => { if (d.o.red > 0.5 && d.v.object.visible) sp.hit(d.body.x, d.body.z, 0.8 + d.m.L * 0.2, { quiet: true, n: 9, tall: 0.9 }); }); this.fx.pops.add({ x: p.x, y: st.seaAt(p.x, p.z) + 0.3 * L, z: p.z, kind: P.rays, r0: L * 0.45, r1: L * 1.15, life: 0.5, a: CREAM, b: q ? HUE[q.temper] : HOT, w: 15, rot: rnd() * 6, up: -L * 0.5 }); break; }
      case 'charge': { const d = this.by(e.id); if (!d) break; const t = d.tail, L = d.m.L, a = Math.atan2(-d.dir.z, -d.dir.x); for (const i of [-1, 1]) sp.toss(t.x, t.z, 12, { out: 6, up: 5.5, r: 0.17, dir: a + i * 0.7, arc: 0.8, long: 0.05 }); sp.hit(t.x, t.z, 0.7 + L * 0.34, { n: 10 }); st.ocean.foam(t.x, t.z, 0.8 + L * 0.35, 0.95); break; }
      case 'feint': { const d = this.by(e.id); if (!d) break; const p = d.nose, v = d.m.v, l = Math.hypot(v.x, v.z) || 1, L = d.m.L; this.wall(p.x, p.z, v.x / l, v.z / l, L * 0.62, 9); this.burst(p.x, st.seaAt(p.x, p.z) + 0.8, p.z, 0.8 + L * 0.2, HUE.feint, WHITE, 10, 0, 0, true); this.shock(p.x, p.z, 1, L + 2, 0.7); break; }
      case 'sink': { const d = this.by(e.id); if (!d) break; const p = d.body, t = d.tail, L = d.m.L; d.sinkT = 0; d.sx = p.x; d.sz = p.z; st.ocean.disturb(p.x, p.z, L * 0.4, -1.2); sp.toss(p.x, p.z, 12, { R: L * 0.25, out: 4, up: 4, r: 0.14 }); sp.toss(t.x, t.z, 18, { R: 0.5, out: 3.5, up: 8.5, r: 0.18, long: 0.05 }); break; }
      case 'rise': this.shock(e.x, e.z, RULE.mako.r * 2.6, RULE.mako.r, 0.5, 1); st.ocean.disturb(e.x, e.z, 1.6, -0.6); break;
      case 'burst': { const d = this.by(e.id); if (!d) break; const t = d.tail, L = d.m.L, a = Math.atan2(-d.dir.z, -d.dir.x); sp.toss(t.x, t.z, 26, { R: 0.5, out: 10, up: 7, r: 0.21, dir: a, arc: 1.5, long: 0.06 }); sp.hit(t.x, t.z, 1 + L * 0.42, { n: 14, tall: 1.15 }); this.shock(t.x, t.z, 0.8, L + 1.5, 0.6); this.burst(t.x, st.seaAt(t.x, t.z) + 0.5, t.z, 0.6 + L * 0.16, d.of ? HUE[d.of.temper] : HOT, WHITE, 8); st.ocean.foam(t.x, t.z, 1 + L * 0.4, 1); break; }
      case 'ram': { const d = s.hooked ? this.by(s.hooked.id) : null; if (d && d.under > 0.4) { this.erupt(e.x, e.z, d.m.L, HUE.dive); d.breach = 1; } break; }
      case 'surge': { // 它撒开劲了：尾巴一拍，身下炸开一大片水
        const d = this.by(e.id), q = d?.of; if (!d || !q || q.mood !== 'hooked' || !q.surge || d.gulp > 0.25 || d.under > 0.3) break; const L = d.m.L, t = d.tail, p = d.body, y = st.seaAt(p.x, p.z), a = Math.atan2(-d.dir.z, -d.dir.x), hue = HUE[q.temper], big = q.kind === 'mako'; d.kick = 1;
        sp.hit(p.x - d.dir.x * L * 0.2, p.z - d.dir.z * L * 0.2, 0.8 + L * 0.42, { n: 14, tall: 1.2, vx: d.m.v.x * 0.2, vz: d.m.v.z * 0.2 }); for (const i of [-1, 1]) sp.toss(t.x, t.z, big ? 16 : 10, { R: 0.4, out: 8.5, up: 6.8, r: 0.2, dir: a + i * 0.55, arc: 0.7, long: 0.055 }); this.shock(p.x, p.z, L * 0.3, L * 1.05 + 1.2, 0.6); this.burst(t.x, y + 0.5, t.z, 0.6 + L * 0.17, hue, WHITE, 8, d.m.v.x * 0.3, d.m.v.z * 0.3); st.ocean.foam(p.x, p.z, 0.8 + L * 0.34, 1); st.ocean.disturb(p.x, p.z, L * 0.3, 0.9); break; }
      case 'spent': { // 泄了气：长出一口气，身子往水里一沉
        const d = this.by(e.id), q = d?.of; if (!d || !q || q.mood !== 'hooked' || q.surge || q.deed === 'turn' || q.deed === 'charge') break; const L = d.m.L, p = d.body, m = d.mouth, y = st.seaAt(p.x, p.z); d.gasp = 0; for (let i = 0; i < 7; i++) this.bubble(m.x + rr(-0.4, 0.4), Math.max(m.y, y) + 0.08, m.z + rr(-0.4, 0.4), 0.5 + 0.07 * L, d.m.v.x * 0.4, d.m.v.z * 0.4, 1.3);
        st.ocean.disturb(p.x, p.z, L * 0.35, -0.6); st.ocean.foam(p.x, p.z, 0.6 + L * 0.22, 0.5); break; }
      case 'loosen': { const d = this.by(e.id); if (!d) break; if (!s.rope.reeling) d.wob = 1; const m = d.mouth, y = Math.max(m.y, st.seaAt(m.x, m.z) + 0.3), n = 5 + Math.round(11 * e.v), hot = e.v > 0.55; for (let i = 0; i < n; i++) { const a = rnd() * TAU, v = rr(2, 4.5 + 3 * e.v); this.fx.pops.add({ x: m.x, y, z: m.z, vx: Math.cos(a) * v + d.m.v.x * 0.3, vy: rr(3, 6.5 + 2 * e.v), vz: Math.sin(a) * v + d.m.v.z * 0.3, g: 12, kind: P.spark, r0: rr(0.45, 0.8 + 0.45 * e.v), r1: 0.06, life: rr(0.45, 0.85), a: i & 1 ? WHITE : CREAM, b: hot ? HOT : GOLD, rot: rnd(), up: TOP }); } this.fx.pops.add({ x: m.x, y, z: m.z, kind: P.rays, r0: 0.4, r1: 1.1 + 1.2 * e.v, life: 0.28, a: WHITE, b: hot ? HOT : GOLD, w: 9, rot: rnd() * 6, up: 1 }); sp.toss(m.x, m.z, 6 + 8 * e.v, { out: 3, up: 5, r: 0.13 }); break; }
      case 'frenzy': this.boil.start(e.x, e.z); break;
      case 'leap': { const d = this.by(e.id); if (d) d.ring = 0; sp.hit(e.x, e.z, Math.min(4.5, 0.5 + e.size * 0.6), { n: 16, tall: 1.05 }); this.shock(e.x, e.z, e.size * 0.25, e.size * 0.85 + 0.6, 0.6, 0.7); st.ocean.foam(e.x, e.z, 0.6 + e.size * 0.4, 0.9); st.ocean.disturb(e.x, e.z, e.size * 0.5, 0.8); if (d) d.flown = 0; break; }
      case 'flip': { const d = this.by(e.id), y = st.seaAt(e.x, e.z), L = e.size, big = e.how !== 'crash'; if (d) d.flown = 0; if (e.how === 'breach') { if (d) d.breach = 1; this.erupt(e.x, e.z, L, HUE.dive); break; } this.crash(e.x, e.z, 0.8 + L * 0.42, 1.1); sp.toss(e.x, e.z, 26, { R: L * 0.2, out: 6 + L * 0.4, up: 6.5 + L * 0.35, r: 0.17, long: 0.05 }); this.burst(e.x, y + 0.6 + L * 0.12, e.z, 0.6 + L * (big ? 0.34 : 0.26), GOLD, PINK, big ? 14 : 8, 0, 0, true); this.fx.swells.ring(e.x, e.z, 0.5, 7, 1.4, 1.4); break; }
      case 'belly': { const y = st.seaAt(e.x, e.z), L = e.size; if (L < 2.2) { sp.hit(e.x, e.z, 1.4); this.shock(e.x, e.z, 0.6, 3); break; } this.crash(e.x, e.z, 0.7 + L * 0.42, 0.9); this.burst(e.x, y + 0.5, e.z, 0.4 + L * 0.2, WHITE, GOLD, 8); break; }
      case 'recover': { const d = this.by(e.id); if (!d) break; const p = d.body; sp.hit(p.x, p.z, 0.6 + d.m.L * 0.3, { n: 14 }); this.shock(p.x, p.z, 0.8, d.m.L * 0.9 + 1); break; }
      case 'catch': { const d = this.by(e.id); if (d) { d.out = null; this.grab.copy(this.grip); this.held = d; this.heldT = 0; this.side = d.dir.x >= 0 ? 1 : -1; d.flown = 0; } const g = this.grip, L = d?.m.L ?? 3; this.burst(b.x + g.x, b.y + Math.min(g.y, 2.2), b.z + g.z, 0.9 + L * 0.2, e.best || d?.big ? GOLD : AQUA, e.best || d?.big ? PINK : WHITE, e.best ? 16 : 10, s.boat.vx, s.boat.vz, true); if (e.air) this.shock(b.x, b.z, 1.5, 7, 0.9); break; }
      case 'spit': case 'snap': { const p = this.tailWas; if (this.tailKey === 'none' || this.tailKey === 'bait') break; this.burst(p.x, Math.max(p.y, st.seaAt(p.x, p.z) + 0.4), p.z, e.k === 'snap' ? 0.9 : 1.2, e.k === 'snap' ? WHITE : AQUA, e.k === 'snap' ? HOT : WHITE, 8); sp.hit(p.x, p.z, 1.4, { n: 10 }); break; }
      case 'scoop': { const n = Math.min(4, e.n), x = b.x, y = b.y + 1.1, z = b.z; for (let i = 0; i < n; i++) sp.drip(e.x, st.seaAt(e.x, e.z) + 0.6, e.z, 1.2, s.boat.vx * 0.6, 2.6, s.boat.vz * 0.6, 2, true); if (e.total % 5 === 0 || e.n > 2) this.fx.pops.add({ x, y, z, vx: s.boat.vx, vz: s.boat.vz, kind: P.rays, r0: 0.9, r1: 1.7 + 0.05 * Math.min(30, e.total), life: 0.3, a: WHITE, b: AQUA, w: 12, rot: rnd() * 6, up: -0.8 }); break; }
      case 'haul': { if (e.n < 5) break; const r = 0.8 + 0.055 * Math.min(30, e.n), gold = e.n >= 12; this.burst(b.x, b.y + 1.3, b.z, r, gold ? GOLD : AQUA, gold ? PINK : WHITE, Math.min(18, 6 + Math.floor(e.n / 2)), s.boat.vx, s.boat.vz, gold); this.shoal.cheer(b.x, b.y + 1.2, b.z, e.n); if (gold) this.shock(b.x, b.z, 1.5, 6.5, 0.9); break; }
    }
  }
}
