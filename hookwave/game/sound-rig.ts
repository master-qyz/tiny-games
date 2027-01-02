// 一直响着的几层：马达、水、风、线轮、鱼线、竿身、冲过来的水墙、推过来的浪。
// 线轮、鱼线、竿身是搏斗里的主角，走自己的一路（gear），全是零碎的短响：棘爪看手摇多快，泄力盘看线真被拖出去多快；竿身嘎吱、线嗡嗡抖、线丝细裂，间隔乱着来，越紧越密越响。没有一根长音，也没有往上滑的调子。
// 它猛一挣，拉力忽地高出一截，这一整套跟着一涌（jolt）。绷得多响由 Desk 念去，歌照着让。
import { clamp, damp, lerp, smooth } from '../src/core/math';
import type { Core } from '../src/audio/core';
import { Rand } from '../src/audio/dsp/core';
import { Par, type ShotId } from '../ride/engine-sound';
import type { FishState, SeaState, Temper } from './api';
import { CRANK, FINE, type Mine, type Shop } from './sound-bank';

/** 耳朵此刻该听见什么。Desk 每帧看一圈填好，Rig 照着拧旋钮 */
export interface Ear {
  /** 沙丁：多响、哪边、多慌 */ fry: number; fryPan: number; fear: number;
  /** 冲过来的那条：多近、哪边、水墙多大、什么脾气 */ near: number; nearPan: number; rush: number; who: Temper;
  /** 它在船底下：勒得多紧，0 不在底下 */ deep: number; /** 正憋着劲，马上又要冲：半秒里从 0 涨到 1 */ brew: number;
  /** 抢食的水面多闹、哪边 */ boil: number; boilPan: number; /** 大浪：多响、哪边、还差几米到（负的是过去了） */ big: number; bigPan: number; bigGo: number;
  /** 天上那条；正被一竿挑上来 */ fly: FishState | null; flyPan: number; lift: boolean; /** 甩竿：蓄了几成；饵在天上时线往外跑多快 0..1 */ draw: number; sling: number; /** 浪：多近、哪边 */ surf: number; surfPan: number; tailPan: number;
  /** 线：拉力到几成、多快断、按没按着；轮子往回收多快、线往外跑多快（都是米每秒，真量出来的） */ k: number; strain: number; hold: boolean; reel: number; pay: number; /** 手把摇把摇得多快、手在摇线却往外滑得多厉害，都是 0..1 */ crank: number; slip: number; /** 船背着它使劲的劲头 0..1；它歇着还被船追着跑、它又潜得多深，都是 0..1 */ heave: number; chase: number; dive: number;
  /** 侧着拽得多管用；船正被它拖着走几成、它多大力气 */ edge: number; drag: number; might: number; /** 冲刺踩到几成、力气还剩几成；骑在浪上几成；浪正推着船，推得多狠 0..1 */ dash: number; wind: number; ride: number; shove: number;
  /** 马达开着几成（没船、站在礁石上、老爸的旧船没给油，都是 0）；是不是那台大的；脚下有没有船 */ motor: number; big1: number; hull: number;
}
export const EAR = (): Ear => ({ fry: 0, fryPan: 0, fear: 0, near: 0, nearPan: 0, rush: 0, who: 'plain', deep: 0, brew: 0, boil: 0, boilPan: 0, big: 0, bigPan: 0, bigGo: 99, fly: null, flyPan: 0, lift: false, draw: 0, sling: 0, surf: 0, surfPan: 0, tailPan: 0, k: 0, strain: 0, hold: false, reel: 0, pay: 0, crank: 0, slip: 0, heave: 0, chase: 0, dive: 0, edge: 0, drag: 0, might: 1, dash: 0, wind: 1, ride: 0, shove: 0, motor: 1, big1: 0, hull: 1 });
/** 水墙各有各的样子：多亮、忽大忽小多深、多慢。愣头青平着推过来，回马枪又尖又急，滑头飘忽不定，潜水艇又低又沉 */
const GAIT: Record<Temper, [bright: number, dep: number, hz: number]> = { plain: [1, 0, 1], double: [1.35, 0.1, 1.6], feint: [1.15, 0.4, 1.1], dive: [0.7, 0.15, 0.6], high: [1, 0, 1], skip: [1, 0, 1] };

/** 几档快慢里挑一档：中间一大段只响一档，快到交界才换过去。返回这一档响几成 */
const gear = (hz: number, all: readonly number[], i: number) => { const x = Math.log(hz / all[i]!) / STEP; return (i === 0 && x < 0) || (i === 3 && x > 0) ? 1 : Math.sqrt(1 - smooth(0.2, 0.8, Math.abs(x))); }, STEP = Math.log(1.5);
/** 拉线声就一路「顺滑」：线吃劲是一层顺顺的摩擦，越紧越亮；往外跑线是好渔轮那种细密的「吱——」。这几个数是各层多响（用户挑定，又要再轻一点） */
const DRAW = 1.2, ZIP = 0.64, PEEL = 0.75, THREAD = 0.42, BEAD = 0.3;
/** 线轴转动：转得越快越响，慢摇只是轻轻几格，拉满了飞转起来压过线声。c 是手摇多快 */
const SPIN = (c: number) => 0.5 + 1.3 * Math.pow(clamp(c), 1.25);
const TICK = ['tickA', 'tickB', 'tickC'] as const, ROD = ['rodA', 'rodB', 'rodC', 'rodD'] as const, POP = ['papA', 'papB', 'papC'] as const;
/** 手摇多快（0..1）棘爪每秒几格：一下、一下 → 嗒嗒嗒 → 连成一片，每一档差出一倍，听得出；拖小船的照绳子真收多快。泄力盘照线真跑多快 */
const TEETH = (c: number) => (c < 0.05 ? 0 : 3.4 * Math.pow(13.5, clamp((c - 0.1) / 0.9))), ROPE = (v: number) => clamp(0.12 + 0.15 * v);
/** 手上这一路先压一压尖：一格格的短响又密又实，听着更重，峰值却不往上冒 */
const SIDE = 0.68, PRESS = (() => { const n = 1025, k = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; k[i] = Math.tanh(1.5 * x) / 1.5; } return k; })();

/** 节点在开头建好就不再增减，每帧只拧旋钮。整层接在音效总线上，设置里的「音效」管得住它 */
export class Rig {
  private nodes: AudioNode[] = []; private srcs: AudioScheduledSourceNode[] = []; private P: Record<string, Par> = {}; /** 棘爪、泄力片各四档：多响、多快 */ private crank: [Par, Par][] = []; private thin: [Par, Par][] = []; readonly out: GainNode; /** 送进混响的那份，跟着 out 一起收放 */ private wet: GainNode; private boat: GainNode; /** 线、竿、轮这一路：后头接压尖，再进 out */ private gear: GainNode; private side: GainNode; private dip = 0; private cough = 0; private last = 0; private rnd = new Rand(19); private rodT = 0; private popT = 0; private beadT = 0; private tickT = 0; private tickN = 0; private lap = 0; private dripT = 0; /** 线嗞得忽轻忽重：这会儿几成、要到几成、几时换；上一帧按着没有、绷到几成 */ private base = 0; private jolt = 0; private yankT = 0; /** 这会儿手上这套有多响 0..1，歌照着让 */ loud = 0; private fizz = 0.5; private fizzTo = 0.5; private fizzT = 0; private held = false; private k0 = 0; /** 力气快没了，马达漏火：几时漏下一下、这一下漏到几时 */ private missT = 0; private miss = 0; /** 整层收住 */ off = false; /** 转速，供自检 */ rev = 0;
  constructor(private core: Core, private kit: Shop) {
    const c = core.g.ctx, now = c.currentTime, keep = <T extends AudioNode>(n: T) => { this.nodes.push(n); return n; }, gain = (v = 0) => { const g = keep(c.createGain()); g.gain.value = v; return g; }, bq = (t: BiquadFilterType, f: number, q: number) => { const b = keep(c.createBiquadFilter()); b.type = t; b.frequency.value = f; b.Q.value = q; return b; }, pan = () => keep(c.createStereoPanner()), par = (k: string, p: AudioParam, eps: number) => { this.P[k] = new Par(p, eps); }, chain = (...n: AudioNode[]) => { for (let i = 1; i < n.length; i++) n[i - 1]!.connect(n[i]!); };
    const src = (id: string, off = 0) => { const s = keep(c.createBufferSource()), b = kit.get(id)!; s.buffer = b.b; s.loop = true; s.loopStart = 0; s.loopEnd = b.loop![1]; s.start(now, off); this.srcs.push(s); return s; };
    const cut = bq('highpass', 120, 0.6); this.out = gain(1); this.out.connect(cut); cut.connect(core.g.bus.sfx.in); this.wet = gain(1); this.wet.connect(core.g.bus.sfx.wet); this.boat = gain(1); this.boat.connect(this.out); this.gear = gain(1); this.side = gain(1); { const q = keep(c.createWaveShaper()); q.curve = PRESS; const lo = bq('highpass', 165, 0.7), mid = bq('peaking', 560, 0.6); mid.gain.value = 3.5; this.side.gain.value = SIDE; chain(this.gear, lo, mid, q, this.side, this.out); }
    // 马达、油门顶上去的那层吼、齿轮、船帮吃水、船头的沫子、风
    const m = src('motor'), tb = bq('bandpass', 1350, 0.75), tg = gain(), ml = bq('lowpass', 900, 0.9), mh = bq('highpass', 210, 0.7) /* 突突的底音跟歌的贝斯挤在一处，切掉，留中间那一截 */, mg = gain(), w = src('whine'), wg = gain(), u = src('gurgle'), uh = bq('highpass', 260, 0.7), ug = gain(); chain(m, ml, mh, mg, this.boat); chain(m, tb, tg, this.boat); par('tg', tg.gain, 0.004); par('tb', tb.frequency, 15); chain(w, wg, this.boat); chain(u, uh, ug, this.boat); par('rev', m.playbackRate, 0.004); par('wrev', w.playbackRate, 0.004); par('mlp', ml.frequency, 15); par('mg', mg.gain, 0.004); par('wg', wg.gain, 0.002); par('ug', ug.gain, 0.004); par('ur', u.playbackRate, 0.01);
    const f = src('hiss'), fb = bq('bandpass', 900, 0.6), fg = gain(), fp = pan(), a = src('hiss', 1.1), ab = bq('bandpass', 500, 0.9), ag = gain(); chain(f, fb, fg, fp, this.boat); chain(a, ab, ag, this.out); par('ff', fb.frequency, 15); par('fg', fg.gain, 0.004); par('fp', fp.pan, 0.02); par('af', ab.frequency, 8); par('ag', ag.gain, 0.004);
    // 鱼飞上天：一团风跟着它往上走，宽宽的，听不出调子
    const h = src('hiss', 1.9), hb = bq('bandpass', 700, 1.5), hg = gain(), hp = pan(); chain(h, hb, hg, hp, this.out); hp.connect(this.wet); par('hf', hb.frequency, 6); par('hg', hg.gain, 0.004); par('hp', hp.pan, 0.02);
    // 线轮：棘爪、泄力盘各四档，轴承的唰；线从轮上脱出去的嘶；线吃劲的嗞。干着放，不进混响
    const sp = pan(); sp.connect(this.gear); par('sp', sp.pan, 0.02); for (let i = 0; i < 4; i++) { for (const [n, to] of [['crank', this.crank], ['fine', this.thin]] as const) { const q = src(n + i, 0.13 * i), qg = gain(); chain(q, qg, sp); to.push([new Par(qg.gain, 0.004), new Par(q.playbackRate, 0.008)]); } }
    const bs = src('bearing'), bl = bq('lowpass', 3000, 0.5), bg = gain(), y = src('peel'), yg = gain(), x = src('nylon'), xg = gain(); chain(bs, bl, bg, sp); chain(y, yg, sp); chain(x, xg, sp); par('bl', bl.frequency, 40); par('bg', bg.gain, 0.004); par('yr', y.playbackRate, 0.01); par('yg', yg.gain, 0.004); par('xg', xg.gain, 0.003); for (const [n, id, at] of [['wh', 'whirl', 0]] as const) { const q = src(id, at), qg = gain(); chain(q, qg, sp); par(n + 'g', qg.gain, 0.004); par(n + 'r', q.playbackRate, 0.01); }
    { const q = src('draw', 0.3), f = bq('bandpass', 1200, 0.45), g = gain(); chain(q, f, g, sp); par('dwf', f.frequency, 15); par('dwg', g.gain, 0.003); }
    // 侧着拽，水被切开；船被拖着，船底犁水；骑在浪上滑水
    const e1 = src('shear'), eg = gain(), ep = pan(), w1 = src('plow'), wl = gain(), k1 = src('skim'), kl = gain(); chain(e1, eg, ep, this.out); chain(w1, wl, this.boat); chain(k1, kl, this.boat); par('er', e1.playbackRate, 0.01); par('eg', eg.gain, 0.004); par('ep', ep.pan, 0.02); par('plr', w1.playbackRate, 0.01); par('plg', wl.gain, 0.004); par('skr', k1.playbackRate, 0.01); par('skg', kl.gain, 0.004);
    // 沙丁；冲过来的水墙：一层呼呼的水，一层咕噜噜的浪头；推过来的浪
    const p = src('patter'), pg = gain(), pp = pan(); chain(p, pg, pp, this.out); par('pr', p.playbackRate, 0.01); par('pg', pg.gain, 0.004); par('pp', pp.pan, 0.02);
    const g = src('hiss', 1.4), gb = bq('bandpass', 400, 0.55), gg = gain(), gp = pan(), v = src('gurgle', 0.7), vh = bq('highpass', 220, 0.7), vl = bq('lowpass', 900, 0.6), vg = gain(); chain(g, gb, gg, gp, this.out); chain(v, vh, vl, vg, gp); par('gb', gb.frequency, 10); par('gg', gg.gain, 0.004); par('gp', gp.pan, 0.02); par('vr', v.playbackRate, 0.01); par('vl', vl.frequency, 10); par('vg', vg.gain, 0.004);
    const q = src('hiss', 0.5), ql = bq('bandpass', 420, 0.4), qg = gain(), qp = pan(); chain(q, ql, qg, qp, this.out); par('ql', ql.frequency, 10); par('qg', qg.gain, 0.004); par('qp', qp.pan, 0.02);
    // 开锅的水面；大浪那堵墙：底噪放慢一些，越近滤得越开
    const k = src('boil'), kg = gain(), kp = pan(); chain(k, kg, kp, this.out); par('kr', k.playbackRate, 0.01); par('kg', kg.gain, 0.004); par('kp', kp.pan, 0.02);
    const z = src('hiss', 0.9), zl = bq('bandpass', 260, 0.4), zg = gain(), zp = pan(); z.playbackRate.value = 0.7; chain(z, zl, zg, zp, this.out); par('zl', zl.frequency, 8); par('zg', zg.gain, 0.004); par('zp', zp.pan, 0.02);
  }
  private bit(id: ShotId | Mine, v: number, rate: number, pan = 0, wet = 0.1, tag = 'bit', t = 0, pr = 2) { const b = this.kit.get(id); if (b) this.core.g.start(b, { v, rate, pan, wet, pr, tag, t, to: tag === 'bit' ? undefined : this.gear }); }
  /** 突然吃上劲：咚——嘣，竿身跟着嘎一声。多近的两回只响一次 */ yank(v: number, pan = 0) { const now = this.core.g.now; if (now < this.yankT) return; this.yankT = now + 0.5; this.jolt = Math.max(this.jolt, 0.4 + 0.6 * v); this.bit('tug', 0.55 + 0.45 * v, 1.05 - 0.15 * v + 0.05 * this.rnd.bi(), pan * 0.25, 0.05, 'rod', now, 8); this.rodT = Math.min(this.rodT, now + 0.2); }
  /** 要紧的声音响时，手上这套也让一让；k 让到几成 */ yield(k: number, hold: number) { this.step(this.side.gain, this.give, SIDE, k, hold, 0.025, 0.16); }
  /** 让路：同时有几桩要让的，按让得最多的那个、让到最晚的那个算；先来的还没完，后来的不许把它提前放开 */
  private step(g: AudioParam, m: { k: number; end: number }, full: number, k: number, hold: number, a: number, r: number) { const t = this.core.g.now; if (t < m.end) { k = Math.min(k, m.k); m.end = Math.max(m.end, t + hold); } else m.end = t + hold; m.k = k; g.cancelScheduledValues(t); g.setTargetAtTime(full * k, t, a); g.setTargetAtTime(full, m.end, r); }
  private give = { k: 1, end: 0 }; private back = { k: 1, end: 0 };
  /** 手一松，竿上线上还没响完的立刻收干净 */ private drop(now: number) { const g = this.core.g; for (const v of g.voices) if (v.tag === 'rod' && !v.dead && v.t1 > now) g.kill(v, now, 0.012); }
  /** 落水、磕碰：转速往下一沉 */ thud(v: number) { this.dip = Math.max(this.dip, 0.1 + 0.2 * v); }
  /** 新马达头一把油：转速蹿上去，过一会儿落回来 */ private kick = 0; rev1(sec: number) { this.kick = this.core.g.now + sec; }
  /** 撞懵了：马达呛几口水 */ choke(sec: number) { this.cough = Math.max(this.cough, sec); }
  /** 要紧的声音响时，船先退半步 */ hush(to: number, hold: number) { this.step(this.boat.gain, this.back, 1, to, hold, 0.03, 0.18); }
  /** 揭晓前那一静：连水声风声一起收住；k 收到几成，tc 收得多急 */ still(k: number, tc: number) { if (!this.off) for (const n of [this.out, this.wet]) this.core.g.ramp(n.gain, k, tc); }
  rest(on: boolean) { this.off = on; const t = this.core.g.now; for (const n of [this.out, this.wet]) { n.gain.cancelScheduledValues(t); n.gain.setTargetAtTime(on ? 0 : 1, t, 0.12); } }
  tick(s: SeaState, e: Ear) {
    const now = this.core.g.now, dt = clamp(now - this.last, 0, 0.1); if (dt <= 0) return; this.last = now; const P = this.P, b = s.boat, r = this.rnd, thick = 0.5 + 0.5 * s.slow, up = b.air, v = clamp(b.speed / 17), side = Math.abs(b.lean), bite = up ? 0 : side * side, gas = b.stun > 0 ? 0 : b.gas, tow = up ? 0 : b.tow; this.dip = Math.max(0, this.dip - dt); this.cough = Math.max(b.stun, this.cough - dt); const sick = this.cough > 0;
    // 马达：跟油门也跟船速。被大鱼拖着时憋住；飞起来没了阻力一下子蹿上去；撞懵了蔫下去
    let rev = 0.6 + 0.2 * gas + 0.4 * v * (0.25 + 0.75 * gas) - 0.1 * bite * gas; rev *= 1 - tow * (0.17 + 0.03 * Math.sin(now * 7)); if (up) rev = (0.86 + 0.5 * gas) * (1 + 0.1 * smooth(0, 0.8, b.airT)); if (this.dip > 0) rev *= 0.8; const go = up ? 0 : e.dash, low = go > 0.25 && e.ride < 0.5 ? smooth(0.34, 0.05, e.wind) : 0; /* 冲刺：油门顶到底。力气快没了，一下一下地漏火，发虚 */ if (low > 0 && now > this.missT) { this.miss = now + 0.045 + 0.05 * r.uni(); this.missT = now + lerp(0.42, 0.11, low) * (0.6 + 0.8 * r.uni()); } const gap = low > 0 && now < this.miss ? 0.35 + 0.4 * low : 0; rev = (rev + 0.4 * go * (1 - 0.35 * low)) * (1 - 0.22 * gap); const lug = up ? 0 : e.heave; /* 背着它硬拽：马达憋着，一顿一顿往下沉 */ rev *= 1 - lug * (0.2 + 0.035 * Math.sin(now * 11)); if (sick) rev *= 0.66 + 0.1 * Math.sin(now * 9); if (this.kick > now) rev += 0.5 * smooth(0, 0.35, this.kick - now); rev *= thick * (1 - 0.2 * e.big1); /* 大马达转得慢、沉 */ this.rev = rev; const tc = up ? 0.045 : 0.07, M = e.motor * (1 + 0.3 * e.big1);
    P.rev!.to(rev, gap ? 0.02 : tc, now); P.wrev!.to(rev * (up ? 1.12 : 1), tc, now); P.mlp!.to(up ? 4300 : (560 + 900 * gas + 1000 * v + 900 * go + 420 * e.big1 * gas) * (1 - 0.55 * bite) * (1 - 0.4 * tow) * (1 - 0.3 * lug) * (this.dip > 0 ? 0.6 : 1), 0.06, now); P.mg!.to((0.12 + 0.09 * gas + 0.05 * v + 0.06 * tow + 0.07 * lug + 0.05 * go + (up ? 0.05 : 0)) * (sick ? 0.6 : 1) * (1 - 0.7 * gap) * M, gap ? 0.015 : 0.09, now); P.tg!.to((0.34 * go * (1 - 0.45 * low) * (1 - 0.8 * gap) + 0.05 * lug) * M, gap ? 0.015 : go > 0.4 ? 0.06 : 0.12, now); P.tb!.to(1100 + 700 * go * (1 - 0.6 * low), 0.08, now); P.wg!.to((up ? 0.05 : 0.006 + 0.012 * gas * v) * e.motor * (1 - 0.5 * e.big1), 0.05, now);
    // 水：侧立时船帮咬进水里；被拖着跑时船头劈出一大片沫子。离了水全都没了
    P.ug!.to(up ? 0 : 0.03 * e.hull + 0.3 * bite * (0.35 + 0.65 * v) + 0.12 * tow, 0.08, now); P.ur!.to((0.9 + 0.5 * v) * thick, 0.1, now); P.ff!.to(720 + 900 * v + 450 * side + 500 * tow, 0.08, now); P.fg!.to(up ? 0 : (0.03 * e.hull + 0.2 * Math.pow(v, 1.3) + 0.12 * bite * v + 0.2 * tow) * (1 + 0.16 * Math.sin(now * 1.9) + 0.1 * Math.sin(now * 3.1)), up ? 0.03 : 0.09, now); P.fp!.to(clamp(b.lean * 0.6, -0.6, 0.6), 0.1, now);
    // 风：跟着船速；一起跳就收住，像憋了口气，落水再回来
    P.af!.to((320 + 560 * v + 260 * tow) * (0.45 + 0.55 * s.slow), 0.09, now); P.ag!.to(up ? 0.03 : 0.02 + 0.42 * Math.pow(v, 1.8) + 0.16 * tow, up ? 0.035 : 0.1, now);
    // 天上那条：大鱼低，小鱼高
    const f = e.fly, y = f ? Math.max(0, f.y) : 0, big = f?.mood === 'flip', base = 620 * Math.pow(clamp((f?.draw ?? 3) / 3.3, 0.3, 4), -0.45), hz = base * Math.pow(2, (big ? 1.7 : 1.2) * clamp(y / 4.6, 0, 1.2)) * (0.86 + 0.14 * s.slow), top = e.lift && f!.vy <= 2 && f!.vy > -7 /* 挑到顶那一下抽空，屏住半拍，再往手里落 */, down = e.lift && f!.vy <= -7, blow = top ? 0 : smooth(0.3, 1.2, y) * (down ? 0.42 * smooth(-7, -18, f!.vy) : big ? 1 : 0.35); P.hf!.to(hz, 0.035, now); P.hg!.to(blow * 0.5, top ? 0.018 : 0.05, now); P.hp!.to(e.flyPan * 0.8, 0.08, now);
    if (big && y > 0.8 && !top && !down && (this.dripT -= dt * s.slow) <= 0) { this.dripT = 0.07 + 0.14 * r.uni(); this.bit('drip', 0.12 + 0.24 * r.uni() * r.uni(), 0.8 + 1.1 * r.uni(), 0.8 * r.bi(), 0.5); }
    this.tackle(s, e, dt, now, thick);
    // 侧着拽得动：水被切开一片；大鱼拖着船走：船底犁水，它越大越闷越响；骑着浪：轻快地滑
    P.eg!.to(0.5 * Math.pow(e.edge, 1.3), e.edge > 0.3 ? 0.09 : 0.05, now); P.er!.to((0.86 + 0.24 * e.edge) * thick, 0.1, now); P.ep!.to(e.tailPan * 0.7, 0.08, now); const pl = up ? 0 : e.drag; P.plg!.to(0.5 * pl * clamp(0.6 + 0.4 * e.might, 0.6, 1.25), 0.1, now); P.plr!.to((0.84 + 0.3 * v) * clamp(1.15 - 0.15 * e.might, 0.85, 1.05) * thick, 0.1, now); P.skg!.to(up ? 0 : 0.3 * e.ride, 0.12, now); P.skr!.to((0.9 + 0.25 * v) * thick, 0.1, now);
    P.pg!.to(0.55 * e.fry, 0.12, now); P.pr!.to((0.86 + 0.42 * e.fear) * thick, 0.1, now); P.pp!.to(e.fryPan * 0.8, 0.12, now);
    // 冲过来的水墙：远时只是闷闷的一层，越近越亮越响，贴身时压过马达。躲在船底下时只剩咕噜噜的一团；歇着往深处潜的，也是一团咕噜，轻一些；被船追着跑的，只有它划水的唰唰声
    const n = e.near, D = e.deep, W = GAIT[e.who], wob = 1 + W[1] * Math.sin(now * W[2] * 6.283); P.gp!.to(e.nearPan * 0.75, 0.08, now);
    const B = e.rush > 0 || D > 0 ? 0 : e.brew; /* 又要冲了：水底下先嘶地涨起来，听见就该准备松手 */ P.gg!.to(D > 0 ? 0.05 + 0.12 * D : B > 0 ? 0.24 * B : e.chase > 0 ? 0.15 * e.chase * (1 + 0.45 * Math.sin(now * 13)) : e.rush * (0.1 + 0.85 * n * n) * wob, e.rush > 0 || B > 0 ? 0.09 : 0.2, now); P.gb!.to(D > 0 ? 300 + 260 * D : B > 0 ? 600 + 1300 * B : e.chase > 0 ? 1150 : (380 + 1500 * n * n) * W[0] * thick, 0.08, now); const Q = e.rush > 0 || D > 0 ? 0 : e.dive; P.vg!.to(D > 0 ? 0.14 + 0.5 * D : Q > 0 ? 0.34 * Q : 0.4 * e.rush * n, 0.12, now); P.vl!.to(D > 0 ? 420 + 900 * D * D : Q > 0 ? 980 - 480 * Q : 700 + 1600 * n, 0.1, now); P.vr!.to((D > 0 ? 0.62 + 0.5 * D : Q > 0 ? 0.92 - 0.28 * Q : 0.9 + 0.5 * n) * thick, 0.1, now);
    P.qg!.to((0.3 * e.surf + 0.3 * e.shove) * (up ? 0.3 : 1), 0.15, now); P.ql!.to(380 + 700 * e.surf + 500 * e.shove, 0.15, now); /* 浪正推着船：贴着船帮涌过去 */ P.qp!.to(e.surfPan * 0.6, 0.15, now);
    P.kg!.to(Math.max(0.6 * e.boil, 0.36 * e.big * e.big), 0.3, now); P.kr!.to((0.85 + 0.25 * e.boil) * thick, 0.2, now); P.kp!.to(e.boilPan * 0.7, 0.15, now); const w = e.big; P.zg!.to((0.5 + 0.9 * w) * w * (up ? 0.45 : 1), 0.16, now); P.zl!.to(260 + 1500 * Math.pow(w, 1.4), 0.14, now); P.zp!.to(e.bigPan * 0.5 * (1 - w), 0.2, now);
  }
  /** 手上这一套：摇把看手摇多快，泄力盘看线真被拖出去多快，竿和线看真实拉力 */
  private tackle(s: SeaState, e: Ear, dt: number, now: number, thick: number) {
    const P = this.P, r = this.rnd, tow = s.rope.tail === 'skiff', fish = s.rope.tail === 'fish', on = fish || tow, pan = e.tailPan * 0.25; P.sp!.to(pan, 0.1, now);
    // 它猛一挣：拉力比刚才那口稳着的劲忽地高出一截，整套一涌；高得多了，咚——嘣
    const k = on ? e.k : 0, soft = e.hold || tow ? 1 : 0.42; this.base = damp(this.base, k, k > this.base ? 2.4 : 6, dt); const j = clamp((k - this.base - 0.06) * 3.4) * soft; this.jolt = j > this.jolt ? damp(this.jolt, j, 34, dt) : damp(this.jolt, 0, 4.2, dt); if (j > 0.45 && k > 0.4) this.yank(clamp((j - 0.3) * 1.3), pan); const J = this.jolt;
    // 摇把：棘爪一格一格。慢摇一下一下数得清，快了连成一片，拉满了飞转，呼呼地带风。线空着没吃劲的轻一些；咬不住往外滑的时候让给打滑声
    const c = tow ? (e.reel > 0 ? ROPE(e.reel) : 0) : e.crank, hz = TEETH(c) * thick, slip = fish ? smooth(0.12, 0.6, e.slip) * smooth(0.05, 0.3, c) : 0, load = (on ? (e.k < 0.12 ? 0.6 : 1) : 0.36) * (1 - 0.75 * slip), one = hz > 0 && hz < 11; if (!one) this.tickT = 0; else { if (this.tickT < now - 0.02) this.tickT = now + 0.004; for (const end = now + Math.max(0.045, dt * 1.6); this.tickT < end; this.tickT += (1 / hz) * (1 + 0.07 * r.bi())) this.bit(TICK[this.tickN++ % 3]!, SPIN(c) * load * (1 + 0.3 * r.uni()), 0.94 + 0.08 * r.uni(), pan, 0.02, 'tick', this.tickT, 3); }
    const fast = smooth(0.3, 0.95, c), full = smooth(0.52, 0.95, c); for (let i = 0; i < 4; i++) { const f = CRANK[i]!, a = hz >= 11 ? gear(hz, CRANK, i) : 0; this.crank[i]![0].to(SPIN(c) * 0.95 * load * a, a > 0 ? 0.03 : 0.015, now); if (a > 0) this.crank[i]![1].to(clamp(hz / f, 0.92, 1.1), 0.05, now); }
    this.lap = (this.lap + dt * lerp(0.7, 5.5, c) * thick) % 1; const turn = 0.5 + 0.5 * Math.sin(6.2832 * this.lap); P.bg!.to(c > 0.05 ? SPIN(c) * 1.5 * load * (0.1 + 0.42 * fast) * (1 - lerp(0.75, 0.3, fast) * turn) : 0, c > 0.05 ? 0.025 : 0.03, now); P.bl!.to(2200 + 5600 * fast, 0.08, now); P.whg!.to(1.15 * full * (on ? 1 : 0.6) * (1 - 0.85 * slip), 0.06, now); P.whr!.to((0.72 + 0.5 * full) * thick, 0.08, now);
    // 手在摇、线却往外滑：爪子咬不住，咔咔咔地硬跳
    // 出线：泄力盘咔咔咔咔地跳，跑得越快越密越响；线从轮上嘶嘶地脱出去。甩竿时闸开着，只有嘶
    const pay = on ? Math.max(e.pay, 6 * slip) : 0, run = smooth(0.35, 1.6, pay), far = smooth(1, 9, pay);
    { const fz = clamp(46 + 11 * pay, 50, 180) * thick; for (let i = 0; i < 4; i++) { const a = run > 0 ? gear(fz, FINE, i) : 0; this.thin[i]![0].to(ZIP * (0.9 + 1.1 * far) * run * a * (1 + 0.3 * J), a > 0 ? 0.04 : 0.02, now); if (a > 0) this.thin[i]![1].to(clamp(fz / FINE[i]!, 0.92, 1.1), 0.05, now); } }
    const sl = e.sling; P.yg!.to(sl > 0 ? 0.1 + 0.42 * sl : PEEL * 0.2 * smooth(1.5, 10, pay), sl > 0 ? 0.03 : 0.04, now); P.yr!.to(sl > 0 ? 0.85 + 0.3 * sl : 0.95, 0.06, now);
    // 线和竿：半紧就听得见竿身一格一格地错，越紧越粗越密；快到头了像要撕开；线嗡嗡地抖。拉力忽轻忽重，它们也忽轻忽重
    const up = clamp((k - this.k0) / Math.max(dt, 0.004) / 2.5); this.k0 = k; if (now > this.fizzT) { this.fizzT = now + 0.07 + 0.2 * r.uni(); this.fizzTo = this.fizzTo > 0.5 ? 0.45 * r.uni() : 0.6 + 0.4 * r.uni(); } this.fizz = damp(this.fizz, this.fizzTo, 16, dt); const grip = (e.hold || tow ? 1 : 0.38) * (1 + 0.5 * J), wob = (0.3 + 1.15 * this.fizz) * (1 - 0.5 * far * run) /* 一阵一阵地使劲，不是匀匀的一片；往外跑线的时候把地方让给泄力盘 */, half = smooth(0.16, 0.56, k), hard = smooth(0.5, 0.92, k), tight = smooth(0.38, 0.95, k), fall = k > 0.14 ? 0.035 : 0.012;
    P.xg!.to(THREAD * tight * grip * (0.12 + 0.22 * this.fizz + 0.14 * up), k > 0.38 ? 0.03 : 0.012, now);
    // 另几种路数的「吃劲」：顺顺的一层摩擦，越紧越亮；湿绳子一股一股地勒；线把水切开，越紧越哗
    const swell = grip * (0.75 + 0.35 * this.fizz) * (1 - 0.45 * far * run), pull = smooth(0.14, 0.9, k); P.dwf!.to(900 + 2300 * pull, 0.09, now); P.dwg!.to(DRAW * swell * pull * (0.35 + 0.4 * pull), fall, now);
    if (tight > 0.05 && now > this.beadT) { this.beadT = now + lerp(0.6, 0.16, tight) * (0.3 + 1.4 * r.uni()); this.bit('bead', BEAD * (0.2 + 0.4 * r.uni() * r.uni() + 0.2 * up) * (0.5 + 0.5 * tight), 0.7 + 0.9 * r.uni(), pan + 0.3 * r.bi(), 0.03, 'rod'); }
    // 整根竿弯下去的那一声：嘎——吱。间隔没个准，越紧越勤；它一挣就来一声；往外打滑时竿子跟着哀叫。蓄力甩竿、拖小船的粗绳只轻轻咯吱
    const bend = e.draw > 0 && !on ? 0.35 * e.draw : 0, sore = e.hold || tow ? Math.max(smooth(0.26, 0.92, k), 0.8 * slip) : 0; if (Math.max(sore, bend) < 0.04) this.rodT = Math.max(this.rodT, now + 0.05); else if (now > this.rodT) { const q = Math.max(sore, bend); this.rodT = now + lerp(1.3, 0.38, Math.pow(q, 0.7)) * (0.5 + r.uni()) * (1 - 0.35 * J); const i = Math.floor(4 * r.uni()); if (!sore || tow) /* 鱼拽着的时候竿子不嘎吱，只有蓄力甩竿、拖小船的粗绳轻轻咯吱 */ this.bit(ROD[i]!, (sore ? 0.5 + 0.6 * sore : 0.24) * (0.75 + 0.35 * r.uni()), (tow ? 0.72 : 0.9) + 0.22 * r.uni(), pan * 0.5, 0.03, 'rod'); }
    // 快断了：线丝一根一根崩开，啪、啪，越来越赶
    if (e.strain > 0.12 && fish && e.hold) { if (now > this.popT) { this.popT = now + lerp(0.62, 0.075, Math.pow(e.strain, 0.7)) * (0.65 + 0.6 * r.uni()); this.bit(POP[Math.floor(3 * r.uni())]!, 0.6 + 0.75 * e.strain, 0.88 + 0.3 * r.uni(), pan, 0.04, 'rod', now, 5); } } else this.popT = now;
    this.loud = 0.6 * clamp(Math.max(smooth(0.3, 0.85, k) * (e.hold || tow ? 1 : 0.35), 0.9 * run * (0.45 + 0.55 * far), 0.5 * full * (on ? 1 : 0)) + 0.35 * J); const held = e.hold && on; if (this.held && !held) this.drop(now); this.held = held;
  }
  dispose() { for (const s of this.srcs) try { s.stop(); } catch { /* 没起来 */ } for (const n of this.nodes) n.disconnect(); }
}
