// 自动玩：替真人把整套走一遍。挑影子、停船、甩过去、照那种鱼的喜好引、漂沉下去就按、遛、金光亮了松开再按、鲯鳅跳了去圈里。只看画面上看得见的东西。
// 也留着几种不同的开法，量「换种办法是不是真有不同结果」。
import { clamp, wrapPi } from '../src/core/math';
import type { FishState, SeaInput, SeaState, Temper } from './api';
import { EDGE, GATE, K, O, at, uv } from './map';
import { G, GIANT, HUGE } from './spec';

/** 对付钩上的鱼：master 会玩的：侧着拉、它换边就跟着换、喘了就冲刺反拉、浪来了借力、该冲刺才冲刺；straight 只会直着往后拉，看着线收放；matador 等它冲过来擦身急转；pillar 绕柱子；wave 骑浪往上拔；pull 死拽着往反方向开；follow 跟在后头；still 船不动，只看线收放；idle 什么都不做 */
export type Fight = 'master' | 'straight' | 'matador' | 'pillar' | 'wave' | 'pull' | 'follow' | 'still' | 'idle';
/** 引鱼：swing 认出是哪种鱼，就用它最爱的那一手；另外三样不管是谁都只用一手：still 静静等；drag 拖着走；hop 一下一下蹦 */
export type Lure = 'swing' | 'still' | 'drag' | 'hop';
const HOW: Lure[] = ['still', 'drag', 'hop'], dir = (x: number, z: number, k = 1): { x: number; y: number } => { const l = Math.hypot(x, z) || 1, c = Math.cos(K), s = Math.sin(K); return { x: ((c * x - s * z) / l) * k, y: ((-s * x - c * z) / l) * k }; };
const fx = (a: number) => -Math.sin(a), fz = (a: number) => -Math.cos(a), off = (): SeaInput => ({ x: 0, y: 0, reel: false });
/** 这会儿照谁的路数打（大家伙看打到第几段）；累到几成算累垮 */
const way = (f: FishState): Temper => (f.big ? GIANT[f.kind as 'mahi'].stages[f.stage]!.as : f.temper), ripe = (f: FishState) => (f.big ? HUGE.tame : G.haul.tame);

export class SeaBot {
  /** 反应慢多少秒 */ react = 0.22; /** 斗牛：还差几秒撞上时急转 */ late = 1.3; private q: { t: number; i: SeaInput }[] = []; private side = 1; private run = 0; private out: SeaInput = off();
  /** 瞄着哪条影子；几时起手里空着、饵几时下的水、金光几时亮的、几时起想把这一竿收了 */ private mark = 0; private idle = -1; private wet = 0; private glow = -1; private quit = -1; /** 它上回冲过来是几时：刚冲过头时横着拽能翻它，先别跟着换边 */ private hot = -9; /** 会玩的：它的头正往哪边偏、上回看见它朝哪、这会儿该不该冲刺 */ private lean: 1 | -1 = 1; private yaw = 0; private at = 0; private lag = 0; /** 它歇了几口气 */ private puffs = 0; private calm = false;
  /** want 只挑这种脾气；rest 为假：它喘的时候偏不收；lift 为假：金光亮了也不提；hook 为假：漂沉下去也不按；ring 为假：不去落点圈 */
  constructor(public o: { fight?: Fight; lure?: Lure; react?: number; want?: Temper; rest?: boolean; /** 它喘的时候：away 背着它使劲、线快红了就停一停（默认），stand 站着收，chase 追着收 */ work?: 'away' | 'stand' | 'chase'; /** 够得着就提，不管它累没累 */ eager?: boolean; /** 会玩的里头，偏不会的那几样：不冲刺、不看浪、换边了也不跟 */ dash?: boolean; surf?: boolean; swap?: boolean; /** 普通人的手：看见红了才松、松下来才再收；拇指只拉一半；换边要多愣一会儿；它喘的时候一半站着收、一半往后拉；不看浪 */ folk?: boolean; /** 红了还舍不得松 */ greedy?: boolean; /** 看见远海巨鲨的影子就过去钓它 */ big?: boolean; /** 不管是谁都只用通用打法：不追打水漂、不提潜水艇、看不出滑头在装 */ plain?: boolean; /** 滑头装累时照样拉满，看不出来 */ fooled?: boolean; /** 它冲过来也不躲，站着接着收 */ dodge?: boolean; lift?: boolean; hook?: boolean; ring?: boolean; /** 猛拽攒满了：soon 一看见满了就松开再按；smart 留着，等它一使劲再拽（等久了也拽）；never 不会用。不给就照打法来：会玩的 smart，普通人 soon，别的打法 never */ skill?: 'soon' | 'smart' | 'never' } = {}) { if (o.react !== undefined) this.react = o.react; }
  play(s: SeaState): SeaInput {
    const i = this.think(s); this.skill(s, i); this.q.push({ t: s.t, i }); while (this.q.length > 1 && this.q[1]!.t <= s.t - this.react) this.q.shift(); this.out = this.q[0]!.t <= s.t - this.react ? this.q[0]!.i : this.out; return this.out;
  }
  private full = -1; private jab = -1;
  /** 攒满了：松开一眨眼，再按下去 */
  private skill(s: SeaState, i: SeaInput) {
    /* 攒满了、手按着（这会儿快松快按就拽得出去）才动手 */ const f = s.hooked, k = this.o.skill ?? (this.o.fight === 'master' ? (this.o.folk ? 'soon' : 'smart') : 'never'); if (k === 'never' || !f || s.tug.pow < 1 || s.tug.gold) { this.full = this.jab = -1; return; } if (this.full < 0) this.full = s.t;
    if (this.jab < 0 && s.tug.ready && (k === 'soon' ? s.t - this.full > 0.5 : (f.surge && s.tug.heat > 0.5) || s.t - this.full > 2.5)) this.jab = s.t; if (this.jab >= 0) i.reel = (s.t - this.jab) % 0.7 > 0.14;
  }
  private think(s: SeaState): SeaInput { const f = s.hooked; if (f) { this.idle = -1; return this.fight(s, f); } this.glow = -1; return this.lure(s); }
  /** 右手：只看线。红了、快红了就松，垂下来了就收；不红不松就照旧 */
  static hand(s: SeaState) { const f = s.hooked, g = s.tug; if (!f || f.mood === 'belly' || f.mood === 'flip' || g.slack > 0.5) return true; if (g.heat > 0.8 || g.strain > 0.12) return false; return g.heat < 0.45 && g.strain < 0.3 ? true : s.rope.reeling; }
  private palm(s: SeaState) { return this.o.greedy ? SeaBot.greedy(s) : this.o.folk ? SeaBot.late(s) : SeaBot.hand(s); }
  /** 手粗的人：不看橙，红了才松，退到一半再按 */
  static late(s: SeaState) { const f = s.hooked, g = s.tug; if (!f || f.mood === 'belly' || f.mood === 'flip' || g.slack > 0.5) return true; return g.red ? false : g.heat < 0.5 ? true : s.rope.reeling; }
  /** 贪的人：红了还舍不得松，眼看要断（撑到一半）才松 */
  static greedy(s: SeaState) { return s.tug.strain > 0.4 ? false : s.tug.strain > 0.05 && !s.rope.reeling ? false : SeaBot.late(s) || (s.tug.red && s.rope.reeling); }
  /** 开到某处 */
  static go(s: SeaState, x: number, z: number, k = 1) { return dir(x - s.boat.x, z - s.boat.z, k); }
  /** 遛钩上的那条。金光一亮就松开再按：提 */
  fight(s: SeaState, f: FishState): SeaInput {
    if (this.o.fight === 'master') return this.master(s, f); if (this.o.fight === 'straight') { const b = s.boat; return this.land(s, f, { ...this.clear(s, dir(b.x - f.x, b.z - f.z)), reel: this.palm(s) }); }
    const i = f.kind === 'mako' ? this.shark(s, f) : this.mahi(s, f); const calm = f.mood === 'hooked' && !f.surge, F = this.o.fight; if (this.o.rest === false && calm) i.reel = false; else if (calm && F !== 'idle' && F !== 'pull' && F !== 'follow') { const b = s.boat, dx = f.x - b.x, dz = f.z - b.z, W = F === 'still' ? 'stand' : (this.o.work ?? 'away'), ease = s.tug.heat > 0.74; i.reel = SeaBot.hand(s); if (W === 'stand') i.x = i.y = 0; else if (W === 'chase' || f.tired > Math.max(0.8, ripe(f))) Object.assign(i, dir(dx, dz)); else Object.assign(i, this.clear(s, dir(-dx, -dz, ease ? 0 : 0.8))); }
    if (!s.tug.gold) { this.glow = -1; const was = this.out.reel; if (s.tug.grab) { if (this.o.eager) { const w = s.t % 0.7; i.reel = w > 0.2; } else if (i.reel && !was) i.reel = false; } return i; } /* 够近了还没累垮：先别松手再按，免得提早了被它挣脱 */
    if (this.glow < 0) this.glow = s.t; if (this.o.lift !== false && this.o.fight !== 'idle') { const w = (s.t - this.glow) % 0.5; i.reel = w > 0.1 && w < 0.42; } return i;
  }
  /** 金光亮了、够得着了：松开再新按一下就是提；还没累垮的先别碰 */
  private land(s: SeaState, f: FishState, i: SeaInput): SeaInput {
    void f; if (!s.tug.gold) { this.glow = -1; if (s.tug.grab && i.reel && !this.out.reel) i.reel = false; return i; } if (this.glow < 0) this.glow = s.t; const w = (s.t - this.glow) % 0.5; i.reel = this.o.lift !== false && w > 0.1 && w < 0.42; return i;
  }
  /** 第八稿的打法。它往外冲：侧着拉，它的头偏哪边人就往哪边带；它喘：背着它冲刺、拇指拉到底，快红了就收着点；浪正往后推就趁那一下直着拽；累垮了冲过去提 */
  private master(s: SeaState, f: FishState): SeaInput {
    const b = s.boat, o = s.tug, dx = f.x - b.x, dz = f.z - b.z, d = Math.hypot(dx, dz) || 1, dash = this.o.dash !== false, dt = Math.max(1e-3, s.t - this.at), spin = wrapPi(f.yaw - this.yaw) / dt; this.at = s.t; this.yaw = f.yaw;
    const see = wrapPi(f.yaw + clamp(spin, -6, 6) * 0.2 - Math.atan2(-dx, -dz)); const folk = !!this.o.folk; if (this.o.swap !== false && Math.abs(see) > 0.3) { const n = see > 0 ? 1 : -1; this.lag = n === this.lean ? s.t : this.lag; if (s.t - this.lag > (folk ? 0.35 : 0)) this.lean = n; } const reel = this.palm(s), run = f.mood === 'hooked' && (f.deed === 'flee' || f.deed === 'dart');
    const W = this.o.plain ? 'plain' : way(f), tame = ripe(f);
    if (W === 'skip' && run && f.tired < tame) return this.land(s, f, { ...this.clear(s, dir(dx, dz, d > 9 ? (folk ? 0.7 : 1) : 0.3)), reel, pull: folk ? 0.7 : 1, dash: dash && d > 14 && b.wind > 0.3 }); // 打水漂：追着它飞快地收，别让线松
    if (W === 'dive' && run && !f.surge && f.tired < tame && !folk) return this.land(s, f, { x: 0, y: 0, reel, pull: o.heat > 0.7 ? 0.4 : 1 }); // 潜水艇：站稳了往上提
    if (W === 'feint' && f.sham && !folk && !this.o.fooled) return this.land(s, f, { x: 0, y: 0, reel: reel && o.heat < 0.4, pull: 0.2 }); // 滑头在装：松着点，等它翻脸
    if (this.o.dodge === false && f.mood === 'hooked' && !run) return this.land(s, f, { x: 0, y: 0, reel, pull: 0.5 });
    if (f.mood !== 'hooked' || !run) { const i = f.kind === 'mako' ? this.shark(s, f) : this.mahi(s, f); if (dash && f.deed === 'charge' && b.wind > 0.25) i.dash = true; if (dash && s.ring && !s.ring.lock) i.dash = true; return this.land(s, f, i); }
    const rest = !f.surge; if (rest && !this.calm) this.puffs++; this.calm = rest; let wave = 0; if (this.o.surf !== false && !folk) for (const q of s.swells) { const e = (b.x - q.x) * fx(q.yaw) + (b.z - q.z) * fz(q.yaw); if (q.h > 0.5 && e > -0.3 * q.w && e < 2 * q.w) wave = Math.max(wave, -(fx(q.yaw) * dx + fz(q.yaw) * dz) / d); }
    if (!f.surge) { // 它喘着
      const far = d > G.haul.near - 1; if (f.tired >= tame) return this.land(s, f, { ...this.clear(s, dir(dx, dz, far ? 1 : 0)), reel, pull: 1, dash: dash && far && b.wind > 0.15 }); if (folk) return this.land(s, f, { ...(this.puffs % 2 ? { x: 0, y: 0 } : this.clear(s, dir(-dx, -dz, 0.9))), reel, pull: 0.5 }); const ease = o.heat > 0.76; return this.land(s, f, { ...this.clear(s, dir(-dx, -dz, ease ? 0 : 0.9)), reel, pull: o.heat > 0.7 ? 0.4 : 1, dash: dash && !ease && o.heat < 0.62 && b.wind > 0.3 });
    }
    if (wave > 0.6 && o.heat < 0.75) return this.land(s, f, { ...this.clear(s, dir(-dx, -dz)), reel, pull: 0.8, dash: dash && b.wind > 0.3 }); // 浪正往后推：趁这一下直着拽
    const k = o.heat > 0.72 ? 0.5 : d > 24 ? 0.35 : 0, sd = this.lean; return this.land(s, f, { ...this.clear(s, dir(dx * k + dz * sd, dz * k - dx * sd)), reel, pull: folk ? 0.5 : o.heat > 0.6 ? 0.2 : 0.7, dash: dash && d > 24 && b.wind > 0.5 });
  }
  /** 从手里空着，到漂沉下去按那一下 */
  lure(s: SeaState): SeaInput {
    const c = s.cast; if (s.rope.tail === 'skiff') return this.tug(s); if (c.phase === 'fly') { this.wet = s.t; return off(); } if (c.phase === 'charge') return this.toss(s); return s.rope.tail === 'bait' ? this.tempt(s) : this.seek(s);
  }
  /** 挑一条影子：离得近、不在脚底下、没正往外窜；怕船的不凑太近。远了就开过去，够得着就松开摇杆让船慢下来，再按 */
  private seek(s: SeaState): SeaInput {
    const b = s.boat; let best: FishState | null = null, top = 1e9; for (const f of s.fish) { const huge = f.big && f.kind === 'mako' && this.o.big; if (f.mood !== 'roam' || (f.big ? !huge : this.o.want && f.temper !== this.o.want)) continue; const d = Math.hypot(f.x - b.x, f.z - b.z), shy = G.shade.shy[f.temper]?.[0] ?? 0, v = Math.hypot(f.vx, f.vz), k = Math.abs(d - 22) + (d < shy + 3 ? 40 : 0) + (v > 11 ? 25 : 0) + (f.brew > 0.1 ? 30 : 0) + (f.id === this.mark ? -4 : 0) - (huge ? 200 : 0); if (k < top) { top = k; best = f; } }
    this.quit = -1; if (this.idle < 0) this.idle = s.t; const o = uv(b.x, b.z); if (!best) return { ...this.clear(s, dir(O.x - b.x + 30, O.z - b.z, o.u * o.u + o.v * o.v > 400 ? 0.8 : 0)), reel: false }; this.mark = best.id; const dx = best.x - b.x, dz = best.z - b.z, d = Math.hypot(dx, dz);
    if (d > 46) return { ...this.clear(s, dir(dx, dz)), reel: false, dash: this.o.fight === 'master' && this.o.dash !== false && b.wind > 0.2 }; return { ...(b.speed > 5 ? { x: 0, y: 0 } : dir(dx, dz, 0.25)), reel: b.speed < 6 && s.t - this.idle > 0.3 && s.t % 1.1 > 0.2 };
  }
  /** 按住蓄力：摇杆指着它前头一点，落点走到那儿就松手。它跑了、钻进石头里了就不甩，拇指滑出去 */
  private toss(s: SeaState): SeaInput {
    const b = s.boat, c = s.cast, f = s.fish.find((q) => q.id === this.mark); this.idle = -1; if (!f || (f.mood !== 'roam' && f.mood !== 'keen') || Math.hypot(f.vx, f.vz) > 11.5) { if (this.quit < 0) this.quit = s.t; return { x: 0, y: 0, reel: s.t - this.quit < 0.5, cancel: true }; } this.quit = -1; // 滑出去不管用的地方，就松手甩了算了
    const D = Math.hypot(f.x - b.x, f.z - b.z), T = Math.max(0, (D - c.far) / 32) + G.cast.fly[0] + (G.cast.fly[1] - G.cast.fly[0]) * clamp(D / G.cast.far), lead = 2.6 / (Math.hypot(f.vx, f.vz) || 1), x = f.x + f.vx * (T * 0.8 + lead), z = f.z + f.vz * (T * 0.8 + lead), far = Math.hypot(x - b.x, z - b.z);
    return { ...dir(x - b.x, z - b.z, 0.9), reel: c.k < 1 && c.far + this.react * 26 < far };
  }
  /** 饵在水里：谁盯上了就照谁的喜好来；漂一沉就按；老没鱼理就收回来重甩 */
  private tempt(s: SeaState): SeaInput {
    const b = s.boat, q = s.bait, w = s.float, near = s.fish.find((f) => f.mood === 'strike') ?? s.fish.find((f) => f.mood === 'keen') ?? s.fish.find((f) => f.id === this.mark); if (w.sunk) return { x: 0, y: 0, reel: this.o.hook !== false }; if (w.dip > 0.05) return off(); if (s.t - this.wet > (near?.mood === 'roam' ? 7 : 11)) return { x: 0, y: 0, reel: true };
    const L = this.o.lure ?? 'swing', t = G.taste[near?.temper ?? 'plain'], how = L === 'swing' ? HOW[t.indexOf(Math.max(...t))]! : L; if (how === 'hop') return { x: 0, y: 0, reel: s.t % 0.8 < 0.1 }; if (how === 'still') return off();
    const l = Math.hypot(b.x - q.x, b.z - q.z), o = Math.hypot(b.x - O.x, b.z - O.z) > EDGE - 24, p = o ? dir(O.x - b.x, O.z - b.z, 0.6) : l > 5 ? dir(b.x - q.x, b.z - q.z, near?.temper === 'skip' ? 0.8 : 0.55) : dir(fx(b.yaw), fz(b.yaw), 0.6); return { ...this.clear(s, p), reel: false };
  }
  mahi(s: SeaState, f: FishState): SeaInput {
    const b = s.boat, F = this.o.fight, R = s.ring; if (F === 'idle') return off(); if (F === 'still') return { x: 0, y: 0, reel: SeaBot.hand(s) }; if (R && this.o.ring !== false) { const dx = R.x - b.x, dz = R.z - b.z, d = Math.hypot(dx, dz); return { ...(R.lock || d < 1.5 ? { x: 0, y: 0 } : dir(dx, dz)), reel: s.tug.heat < 0.8 }; } /* 圈里等着就行，按住它还往船边挪 */ if (f.mood === 'leap') return { ...dir(f.x - b.x, f.z - b.z, 0.5), reel: SeaBot.hand(s) }; // 没画圈就是够不着：别瞎追，朝它那边慢慢靠
    if (f.mood === 'belly') return { ...dir(f.x - b.x, f.z - b.z, 0.8), reel: true }; const tx = f.x + f.vx * 0.8, tz = f.z + f.vz * 0.8; return { ...dir(tx - b.x, tz - b.z), reel: SeaBot.hand(s) };
  }
  shark(s: SeaState, f: FishState): SeaInput {
    const b = s.boat, F = this.o.fight ?? 'matador', dx = f.x - b.x, dz = f.z - b.z, d = Math.hypot(dx, dz), hv = Math.atan2(-f.vx, -f.vz); if (F === 'idle') return off(); if (F === 'still') return { x: 0, y: 0, reel: SeaBot.hand(s) }; if (f.mood === 'belly' || f.mood === 'flip') return { ...dir(dx, dz, d > 4 ? 0.7 : 0), reel: true };
    if (f.deed === 'sink' || f.deed === 'lurk' || f.deed === 'rise') { const v = b.speed > 2 ? { x: b.vx, z: b.vz } : { x: -dx, z: -dz }, up = f.deed === 'rise'; if (!up) this.run = Math.atan2(-v.x, -v.z) + 1.6 * this.side; return { ...this.clear(s, up ? dir(fx(this.run), fz(this.run)) : dir(v.x, v.z)), reel: SeaBot.hand(s) }; } // 它在船底下：先往前开，影子一变大变黑就往旁边拐
    if (F === 'pull') return { ...this.clear(s, dir(-dx, -dz)), reel: true }; if (F === 'follow') return { ...dir(dx, dz), reel: SeaBot.hand(s) };
    if (F === 'wave') { const q = s.swells.reduce<{ x: number; z: number; d: number; yaw: number } | null>((a, w) => { const e = (b.x - w.x) * fx(w.yaw) + (b.z - w.z) * fz(w.yaw); return w.h > 1 && e < 2 && (!a || e > a.d) ? { x: w.x, z: w.z, d: e, yaw: w.yaw } : a; }, null), u = uv(b.x, b.z); const p = u.u > -46 || u.u < -98 || u.v < -60 ? at(-72, -40) : q ? { x: b.x + fx(q.yaw) * 20, z: b.z + fz(q.yaw) * 20 } : at(-72, -10); return { ...SeaBot.go(s, p.x, p.z), reel: SeaBot.hand(s) }; }
    if (F === 'pillar') { let c = s.rocks[0]!, e = 1e9; for (const r of s.rocks) { const u = uv(r.x, r.z).u; if (!r.tall || u < 15) continue; const g = Math.hypot(r.x - (b.x + f.x) / 2, r.z - (b.z + f.z) / 2); if (g < e) { e = g; c = r; } } const a = Math.atan2(f.x - c.x, f.z - c.z), t = a + Math.PI + 0.5 * this.side, px = c.x + Math.sin(t) * (c.r + 7), pz = c.z + Math.cos(t) * (c.r + 7); return { ...this.clear(s, SeaBot.go(s, px, pz)), reel: s.rope.wraps.length > 0 || SeaBot.hand(s) }; }
    // 斗牛：它掉头时横着开起来，等它冲到跟前再往旁边急转，一过去就背着它使劲
    if (f.deed === 'charge') { this.hot = s.t; const tc = d / Math.max(4, ((f.vx - b.vx) * -dx + (f.vz - b.vz) * -dz) / d), late = this.o.fight === 'master' && !this.o.folk && !this.o.plain && way(f) === 'double' ? Math.max(2, this.late) : this.late /* 回马枪一趟接一趟，会玩的早早就往旁边让 */, a = tc < late ? hv + this.side * 1.55 : Math.atan2(dx, dz); return { ...dir(fx(a), fz(a)), reel: SeaBot.hand(s) }; }
    if (f.deed === 'veer') return { ...dir(-dx, -dz), reel: SeaBot.hand(s) }; // 假动作：先别急，背着它开，等它真冲
    if (f.deed === 'turn' || f.deed === 'burst') { this.side = (fx(b.yaw) * -dz + fz(b.yaw) * dx) > 0 ? 1 : -1; const a = Math.atan2(dx, dz); this.run = a; return { ...dir(fx(a), fz(a)), reel: SeaBot.hand(s) }; }
    // 它往外逃：往旁边带，把它的头扳过来；线太紧就顺着它追一截
    if (f.surge && s.t - this.hot > 2.3) this.side = Math.sin(Math.atan2(-f.vx, -f.vz) - Math.atan2(-dx, -dz)) > 0 ? -1 : 1; const k = s.tug.heat > 0.72 ? 0.9 : 0.15; return { ...dir(dx * k - dz * this.side, dz * k + dx * this.side, f.surge ? 1 : 0.4), reel: SeaBot.hand(s) };
  }
  /** 拖小船：开到跟前朝他甩过去，他抓住了就往水道外使劲，松一下、冲一下 */
  tug(s: SeaState): SeaInput {
    const k = s.skiff, b = s.boat, o = { x: fx(GATE.out), z: fz(GATE.out) }; if (s.rope.tail === 'skiff') { const w = s.t % 2.8, out = w > 0.95; return { ...dir(o.x * (out ? 1 : -1), o.z * (out ? 1 : -1), out ? 1 : 0.5), reel: false }; }
    const to = dir(k.x - b.x, k.z - b.z, 0.9), d = Math.hypot(k.x - b.x, k.z - b.z); if (s.cast.phase === 'charge') return { ...to, reel: s.cast.far < d - 2 && s.cast.k < 1 }; if (s.rope.tail === 'none' && d < 22) return { ...to, x: to.x * 0.3, y: to.y * 0.3, reel: s.t % 0.6 > 0.2 }; if (s.rope.tail === 'bait' && d < 22) return { ...(d > 6 ? dir(k.x - b.x, k.z - b.z, 0.5) : { x: 0, y: 0 }), reel: false };
    return { ...this.clear(s, SeaBot.go(s, k.x + o.x * 6, k.z + o.z * 6)), reel: false };
  }
  /** 眼前有石头就往边上让 */
  clear(s: SeaState, p: { x: number; y: number }) { const b = s.boat, c = Math.cos(K), n = Math.sin(K), wx = c * p.x - n * p.y, wz = -n * p.x - c * p.y; let ox = wx, oz = wz; for (const r of s.rocks) { const dx = r.x - b.x, dz = r.z - b.z, d = Math.hypot(dx, dz) - r.r; if (d > 9 || dx * wx + dz * wz < 0) continue; const side = wx * dz - wz * dx > 0 ? -1 : 1, k = 1.6 * (1 - d / 9); ox += side * -wz * k; oz += side * wx * k; } const l = Math.hypot(p.x, p.y); return l < 0.05 ? p : dir(ox, oz, l); }
}
/** 镜头转过去 look 弧度以后，同一个世界方向该怎么推摇杆 */
export function turned(i: SeaInput, look: number): SeaInput { const c = Math.cos(K), n = Math.sin(K), wx = c * i.x - n * i.y, wz = -n * i.x - c * i.y, c1 = Math.cos(K + look), n1 = Math.sin(K + look); return { ...i, x: c1 * wx - n1 * wz, y: -n1 * wx - c1 * wz, look }; }
export const turnTo = (a: number, b: number) => wrapPi(b - a);
