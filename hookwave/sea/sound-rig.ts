// 一直响着的几层：马达、水、风、绳子、线轮、冲过来的水墙、金光、垫在底下的弦乐长音。全是连续的，没有一下一下打点的东西。
import { clamp, damp, lerp, smooth } from '../src/core/math';
import type { Core } from '../src/audio/core';
import { Rand } from '../src/audio/dsp/core';
import { Par, type ShotId } from '../ride/engine-sound';
import type { FishState, SeaState, Temper } from './api';
import type { Shop } from './sound-bank';

/** 耳朵此刻该听见什么。Desk 每帧看一圈填好，Rig 照着拧旋钮 */
export interface Ear {
  /** 沙丁：多响、哪边、多慌 */ fry: number; fryPan: number; fear: number;
  /** 冲过来的那条：多近、哪边、水墙多大、什么脾气 */ near: number; nearPan: number; rush: number; who: Temper;
  /** 它在船底下：勒得多紧，0 不在底下 */ deep: number; /** 正憋着劲，马上又要冲：半秒里从 0 涨到 1 */ brew: number; /** 危险有多近 0..1：弦乐长音跟着它 */ dread: number;
  /** 抢食的水面多闹、哪边 */ boil: number; boilPan: number; /** 大浪：多响、哪边、还差几米到（负的是过去了） */ big: number; bigPan: number; bigGo: number;
  /** 天上那条；正被一竿挑上来 */ fly: FishState | null; flyPan: number; lift: boolean; /** 甩竿：蓄了几成；饵在天上时线往外跑多快 0..1；整条变金了 */ draw: number; sling: number; gold: boolean; /** 浪：多近、哪边 */ surf: number; surfPan: number; tailPan: number;
  /** 线上：give 它使劲，take 它没劲；拉力到几成、多快断、按没按着；pay 线往外跑多快（米每秒） */ mode: 'none' | 'give' | 'take'; k: number; /** 太紧了，正红着；船背着它使劲的劲头 0..1；它歇着还被船追着跑、它又潜得多深，都是 0..1 */ red: boolean; heave: number; chase: number; dive: number; strain: number; hold: boolean; pay: number; /** 蓄满时那根弦、金光那层，停在哪个音上 */ note: number; high: number;
}
export const EAR = (): Ear => ({ fry: 0, fryPan: 0, fear: 0, near: 0, nearPan: 0, rush: 0, who: 'plain', deep: 0, brew: 0, dread: 0, boil: 0, boilPan: 0, big: 0, bigPan: 0, bigGo: 99, fly: null, flyPan: 0, lift: false, draw: 0, sling: 0, gold: false, surf: 0, surfPan: 0, tailPan: 0, mode: 'none', k: 0, red: false, heave: 0, chase: 0, dive: 0, strain: 0, hold: false, pay: 0, note: 69, high: 81 });
/** 水墙各有各的样子：多亮、忽大忽小多深、多慢。愣头青平着推过来，回马枪又尖又急，滑头飘忽不定，潜水艇又低又沉 */
const GAIT: Record<Temper, [bright: number, dep: number, hz: number]> = { plain: [1, 0, 1], double: [1.35, 0.1, 1.6], feint: [1.15, 0.4, 1.1], dive: [0.7, 0.15, 0.6], high: [1, 0, 1], skip: [1, 0, 1] };

/** 节点在开头建好就不再增减，每帧只拧旋钮。整层接在音效总线上，设置里的「音效」管得住它 */
export class Rig {
  private nodes: AudioNode[] = []; private srcs: AudioScheduledSourceNode[] = []; private P: Record<string, Par> = {}; readonly out: GainNode; /** 送进混响的那份，跟着 out 一起收放 */ private wet: GainNode; private boat: GainNode; private dip = 0; private cough = 0; private last = 0; private rnd = new Rand(19); private creakT = 0; private dripT = 0; private dread = 0; private step = 0; private stepT = 0; /** 整层收住 */ off = false; /** 转速，供自检 */ rev = 0;
  constructor(private core: Core, private kit: Shop) {
    const c = core.g.ctx, now = c.currentTime, keep = <T extends AudioNode>(n: T) => { this.nodes.push(n); return n; }, gain = (v = 0) => { const g = keep(c.createGain()); g.gain.value = v; return g; }, bq = (t: BiquadFilterType, f: number, q: number) => { const b = keep(c.createBiquadFilter()); b.type = t; b.frequency.value = f; b.Q.value = q; return b; }, pan = () => keep(c.createStereoPanner()), par = (k: string, p: AudioParam, eps: number) => { this.P[k] = new Par(p, eps); }, chain = (...n: AudioNode[]) => { for (let i = 1; i < n.length; i++) n[i - 1]!.connect(n[i]!); };
    const src = (id: string, off = 0) => { const s = keep(c.createBufferSource()), b = kit.get(id)!; s.buffer = b.b; s.loop = true; s.loopStart = 0; s.loopEnd = b.loop![1]; s.start(now, off); this.srcs.push(s); return s; }, osc = (f: number) => { const o = keep(c.createOscillator()); o.frequency.value = f; o.start(now); this.srcs.push(o); return o; };
    const cut = bq('highpass', 120, 0.6); this.out = gain(1); this.out.connect(cut); cut.connect(core.g.bus.sfx.in); this.wet = gain(1); this.wet.connect(core.g.bus.sfx.wet); this.boat = gain(1); this.boat.connect(this.out);
    // 马达、齿轮、船帮吃水、船头的沫子、风
    const m = src('motor'), ml = bq('lowpass', 900, 0.9), mh = bq('highpass', 210, 0.7) /* 突突的底音跟歌的贝斯挤在一处，切掉，留中间那一截 */, mg = gain(), w = src('whine'), wg = gain(), u = src('gurgle'), uh = bq('highpass', 260, 0.7), ug = gain(); chain(m, ml, mh, mg, this.boat); chain(w, wg, this.boat); chain(u, uh, ug, this.boat); par('rev', m.playbackRate, 0.004); par('wrev', w.playbackRate, 0.004); par('mlp', ml.frequency, 15); par('mg', mg.gain, 0.004); par('wg', wg.gain, 0.002); par('ug', ug.gain, 0.004); par('ur', u.playbackRate, 0.01);
    const f = src('hiss'), fb = bq('bandpass', 900, 0.6), fg = gain(), fp = pan(), a = src('hiss', 1.1), ab = bq('bandpass', 500, 0.9), ag = gain(); chain(f, fb, fg, fp, this.boat); chain(a, ab, ag, this.out); par('ff', fb.frequency, 15); par('fg', fg.gain, 0.004); par('fp', fp.pan, 0.02); par('af', ab.frequency, 8); par('ag', ag.gain, 0.004);
    // 哨音：鱼飞多高它就多高
    const h = src('hiss', 1.9), hb = bq('bandpass', 600, 16), hg = gain(), o = osc(600), og = gain(), hp = pan(); chain(h, hb, hg, hp, this.out); chain(o, og, hp); hp.connect(this.wet); par('hf', hb.frequency, 3); par('of', o.frequency, 2); par('hg', hg.gain, 0.004); par('og', og.gain, 0.002); par('hp', hp.pan, 0.02);
    // 绳与线轮：越绷越尖的吱响、打滑的磨擦、放出去的唰
    const s = src('strain'), sl = bq('lowpass', 2100, 0.5), sg = gain(), sp = pan(), x = src('grit'), xg = gain(), y = src('pay'), yg = gain(); chain(s, sl, sg, sp, this.out); chain(x, xg, sp); chain(y, yg, sp); par('sr', s.playbackRate, 0.003); par('sl', sl.frequency, 15); par('sg', sg.gain, 0.003); par('sp', sp.pan, 0.02); par('xr', x.playbackRate, 0.01); par('xg', xg.gain, 0.003); par('yr', y.playbackRate, 0.01); par('yg', yg.gain, 0.003);
    // 沙丁；冲过来的水墙：一层呼呼的水，一层咕噜噜的浪头；推过来的浪
    const p = src('patter'), pg = gain(), pp = pan(); chain(p, pg, pp, this.out); par('pr', p.playbackRate, 0.01); par('pg', pg.gain, 0.004); par('pp', pp.pan, 0.02);
    const g = src('hiss', 1.4), gb = bq('bandpass', 400, 0.55), gg = gain(), gp = pan(), v = src('gurgle', 0.7), vh = bq('highpass', 220, 0.7), vl = bq('lowpass', 900, 0.6), vg = gain(); chain(g, gb, gg, gp, this.out); chain(v, vh, vl, vg, gp); par('gb', gb.frequency, 10); par('gg', gg.gain, 0.004); par('gp', gp.pan, 0.02); par('vr', v.playbackRate, 0.01); par('vl', vl.frequency, 10); par('vg', vg.gain, 0.004);
    const q = src('hiss', 0.5), ql = bq('bandpass', 420, 0.4), qg = gain(), qp = pan(); chain(q, ql, qg, qp, this.out); par('ql', ql.frequency, 10); par('qg', qg.gain, 0.004); par('qp', qp.pan, 0.02);
    // 开锅的水面；大浪那堵墙：底噪放慢一些，越近滤得越开
    const k = src('boil'), kg = gain(), kp = pan(); chain(k, kg, kp, this.out); par('kr', k.playbackRate, 0.01); par('kg', kg.gain, 0.004); par('kp', kp.pan, 0.02);
    const z = src('hiss', 0.9), zl = bq('bandpass', 260, 0.4), zg = gain(), zp = pan(); z.playbackRate.value = 0.7; chain(z, zl, zg, zp, this.out); par('zl', zl.frequency, 8); par('zg', zg.gain, 0.004); par('zp', zp.pan, 0.02);
    // 金光：一层很轻的亮音
    const j = src('glow'), jg = gain(); chain(j, jg, this.out); jg.connect(this.wet); par('jr', j.playbackRate, 0.002); par('jg', jg.gain, 0.001);
    // 弦乐长音：一根压在属音上不动，一根跟着歌的和弦走，危险越近爬得越高
    const n1 = src('bow'), n2 = src('bow', 1.7), n3 = gain(0.8), nl = bq('lowpass', 500, 0.7), ng = gain(), np = pan(); chain(n1, nl); chain(n2, n3, nl); chain(nl, ng, np, this.out); np.connect(this.wet); par('n1', n1.playbackRate, 0.001); par('n2', n2.playbackRate, 0.001); par('nl', nl.frequency, 8); par('ng', ng.gain, 0.002); par('np', np.pan, 0.02);
  }
  private bit(id: ShotId, v: number, rate: number, pan = 0, wet = 0.1) { const b = this.kit.get(id); if (b) this.core.g.start(b, { v, rate, pan, wet, pr: 2, tag: 'bit' }); }
  /** 落水、磕碰：转速往下一沉 */ thud(v: number) { this.dip = Math.max(this.dip, 0.1 + 0.2 * v); }
  /** 撞懵了：马达呛几口水 */ choke(sec: number) { this.cough = Math.max(this.cough, sec); }
  /** 要紧的声音响时，船先退半步 */ hush(to: number, hold: number) { const g = this.boat.gain, t = this.core.g.now; g.setTargetAtTime(to, t, 0.03); g.setTargetAtTime(1, t + hold, 0.18); }
  /** 揭晓前那一静：连水声风声一起收住；k 收到几成，tc 收得多急 */ still(k: number, tc: number) { if (!this.off) for (const n of [this.out, this.wet]) this.core.g.ramp(n.gain, k, tc); }
  rest(on: boolean) { this.off = on; const t = this.core.g.now; for (const n of [this.out, this.wet]) { n.gain.cancelScheduledValues(t); n.gain.setTargetAtTime(on ? 0 : 1, t, 0.12); } }
  tick(s: SeaState, e: Ear) {
    const g = this.core.g, M = this.core.music, now = g.now, dt = clamp(now - this.last, 0, 0.1); if (dt <= 0) return; this.last = now; const P = this.P, b = s.boat, r = this.rnd, thick = 0.5 + 0.5 * s.slow, up = b.air, v = clamp(b.speed / 17), side = Math.abs(b.lean), bite = up ? 0 : side * side, gas = b.stun > 0 ? 0 : b.gas, tow = up ? 0 : b.tow; this.dip = Math.max(0, this.dip - dt); this.cough = Math.max(b.stun, this.cough - dt); const sick = this.cough > 0;
    // 马达：跟油门也跟船速。被大鱼拖着时憋住；飞起来没了阻力一下子蹿上去；撞懵了蔫下去
    let rev = 0.6 + 0.2 * gas + 0.4 * v * (0.25 + 0.75 * gas) - 0.1 * bite * gas; rev *= 1 - tow * (0.17 + 0.03 * Math.sin(now * 7)); if (up) rev = (0.86 + 0.5 * gas) * (1 + 0.1 * smooth(0, 0.8, b.airT)); if (this.dip > 0) rev *= 0.8; const lug = up ? 0 : e.heave; /* 背着它硬拽：马达憋着，一顿一顿往下沉 */ rev *= 1 - lug * (0.2 + 0.035 * Math.sin(now * 11)); if (sick) rev *= 0.66 + 0.1 * Math.sin(now * 9); rev *= thick; this.rev = rev; const tc = up ? 0.045 : 0.07;
    P.rev!.to(rev, tc, now); P.wrev!.to(rev * (up ? 1.12 : 1), tc, now); P.mlp!.to(up ? 4300 : (560 + 900 * gas + 1000 * v) * (1 - 0.55 * bite) * (1 - 0.4 * tow) * (1 - 0.3 * lug) * (this.dip > 0 ? 0.6 : 1), 0.06, now); P.mg!.to((0.12 + 0.09 * gas + 0.05 * v + 0.06 * tow + 0.07 * lug + (up ? 0.05 : 0)) * (sick ? 0.6 : 1), 0.09, now); P.wg!.to(up ? 0.1 : 0.006 + 0.012 * gas * v, 0.05, now);
    // 水：侧立时船帮咬进水里；被拖着跑时船头劈出一大片沫子。离了水全都没了
    P.ug!.to(up ? 0 : 0.03 + 0.3 * bite * (0.35 + 0.65 * v) + 0.12 * tow, 0.08, now); P.ur!.to((0.9 + 0.5 * v) * thick, 0.1, now); P.ff!.to(720 + 900 * v + 450 * side + 500 * tow, 0.08, now); P.fg!.to(up ? 0 : (0.03 + 0.2 * Math.pow(v, 1.3) + 0.12 * bite * v + 0.2 * tow) * (1 + 0.16 * Math.sin(now * 1.9) + 0.1 * Math.sin(now * 3.1)), up ? 0.03 : 0.09, now); P.fp!.to(clamp(b.lean * 0.6, -0.6, 0.6), 0.1, now);
    // 风：跟着船速；一起跳就收住，像憋了口气，落水再回来
    P.af!.to((320 + 560 * v + 260 * tow) * (0.45 + 0.55 * s.slow), 0.09, now); P.ag!.to(up ? 0.03 : 0.02 + 0.42 * Math.pow(v, 1.8) + 0.16 * tow, up ? 0.035 : 0.1, now);
    // 天上那条：大鱼低，小鱼高
    const f = e.fly, y = f ? Math.max(0, f.y) : 0, big = f?.mood === 'flip', base = 560 * Math.pow(clamp((f?.draw ?? 3) / 3.3, 0.3, 4), -0.45), hz = base * Math.pow(2, (big ? 2.1 : 1.5) * clamp(y / 4.6, 0, 1.2)) * (0.86 + 0.14 * s.slow), top = e.lift && f!.vy <= 2 && f!.vy > -7 /* 挑到顶那一下抽空，屏住半拍，再往手里落 */, down = e.lift && f!.vy <= -7, blow = top ? 0 : smooth(0.3, 1.2, y) * (down ? 0.42 * smooth(-7, -18, f!.vy) : big ? 1 : 0.35); P.hf!.to(hz, 0.035, now); P.of!.to(hz, 0.035, now); P.hg!.to(blow * 0.95, top ? 0.018 : 0.05, now); P.og!.to(blow * (down ? 0.03 : 0.055), top ? 0.018 : 0.05, now); P.hp!.to(e.flyPan * 0.8, 0.08, now);
    if (big && y > 0.8 && !top && !down && (this.dripT -= dt * s.slow) <= 0) { this.dripT = 0.07 + 0.14 * r.uni(); this.bit('drip', 0.12 + 0.24 * r.uni() * r.uni(), 0.8 + 1.1 * r.uni(), 0.8 * r.bi(), 0.5); }
    // 绳子。按着，半紧起就开始吱，从主音一路拧到高八度，越拧越亮越急；红了就吱吱地颤；它使劲的时候底下线轮还打着滑。手一松立刻落下来，只剩一道顺顺的唰
    const held = s.rope.tail === 'fish' || s.rope.tail === 'skiff', fight = e.mode === 'give' && e.hold, hot = held ? e.strain : 0, tight = held && e.hold ? smooth(0.45, 0.95, e.k) : 0, quiver = e.red && e.hold ? 0.72 + 0.42 * Math.sin(now * (58 + 26 * e.strain)) : 1, sing = Math.max(0.5 * tight, smooth(0.08, 0.7, hot)) * quiver; const taut = held ? 0 : smooth(0.3, 1, e.draw), full = !held && e.draw >= 1; /* 甩竿：竿越弯弦越紧，蓄满了就轻轻颤着，等你松手 */ P.sr!.to(taut > 0 ? Math.pow(2, (e.note - 69) / 12) : Math.pow(2, (M.key.tonic - 57 + 12 * Math.max(0.8 * tight, smooth(0, 1, hot))) / 12), taut > 0 ? 0.03 : 0.07, now); P.sl!.to(1100 + 2600 * Math.max(hot, 0.35 * taut), 0.08, now); P.sg!.to(taut > 0 ? 0.075 * taut * (full ? 1.15 + 0.5 * Math.sin(now * 44) : 1) : (0.14 + 0.38 * hot) * sing, taut > 0 ? 0.02 : e.sling > 0 ? 0.012 : e.red ? 0.012 : tight > 0 ? 0.07 : 0.03, now); P.sp!.to(e.tailPan * 0.4, 0.1, now);
    P.xg!.to(fight ? 0.24 * smooth(0.4, 0.95, e.k) + 0.12 * hot : 0, fight ? 0.05 : 0.04, now); P.xr!.to(0.85 + 0.55 * hot, 0.08, now);
    const run = !held ? 0 : !e.hold ? smooth(0.8, 9, e.pay) : 0.8 * smooth(0.8, 5, e.pay); /* 按着也咬不住：线轮尖叫 */ const sl = e.sling; /* 甩出去的饵拽着线跑：嘶——越飞越慢，调子跟着落 */ P.yg!.to(sl > 0 ? 0.08 + 0.3 * sl : run > 0 ? 0.08 + 0.34 * run : 0, sl > 0 ? 0.035 : run > 0 ? 0.07 : held ? 0.12 : 0.03, now); P.yr!.to(sl > 0 ? 0.85 + 0.85 * sl : 0.72 + 0.5 * run, sl > 0 ? 0.03 : 0.1, now);
    // 小船卡着时木头吱嘎，拽得越狠越密
    const T = s.rope.tail === 'skiff' ? s.rope.tension : 0; if (T > 0.6 && (this.creakT -= dt) <= 0) { this.creakT = lerp(1.3, 0.55, smooth(0.6, 1.2, T)) * (0.75 + 0.5 * r.uni()); const k = g.bank.one('creakA'); if (k) g.start(k, { v: 0.12 + 0.2 * clamp(T - 0.4), rate: 1 + 0.5 * clamp(T - 0.4) + 0.1 * r.bi(), pan: e.tailPan * 0.5, pr: 3, tag: 'bit', dur: 0.5, rel: 0.1 }); }
    P.pg!.to(0.55 * e.fry, 0.12, now); P.pr!.to((0.86 + 0.42 * e.fear) * thick, 0.1, now); P.pp!.to(e.fryPan * 0.8, 0.12, now);
    // 冲过来的水墙：远时只是闷闷的一层，越近越亮越响，贴身时压过马达。躲在船底下时只剩咕噜噜的一团；歇着往深处潜的，也是一团咕噜，轻一些；被船追着跑的，只有它划水的唰唰声
    const n = e.near, D = e.deep, W = GAIT[e.who], wob = 1 + W[1] * Math.sin(now * W[2] * 6.283); P.gp!.to(e.nearPan * 0.75, 0.08, now);
    const B = e.rush > 0 || D > 0 ? 0 : e.brew; /* 又要冲了：水底下先嘶地涨起来，听见就该准备松手 */ P.gg!.to(D > 0 ? 0.05 + 0.12 * D : B > 0 ? 0.24 * B : e.chase > 0 ? 0.15 * e.chase * (1 + 0.45 * Math.sin(now * 13)) : e.rush * (0.1 + 0.85 * n * n) * wob, e.rush > 0 || B > 0 ? 0.09 : 0.2, now); P.gb!.to(D > 0 ? 300 + 260 * D : B > 0 ? 600 + 1300 * B : e.chase > 0 ? 1150 : (380 + 1500 * n * n) * W[0] * thick, 0.08, now); const Q = e.rush > 0 || D > 0 ? 0 : e.dive; P.vg!.to(D > 0 ? 0.14 + 0.5 * D : Q > 0 ? 0.34 * Q : 0.4 * e.rush * n, 0.12, now); P.vl!.to(D > 0 ? 420 + 900 * D * D : Q > 0 ? 980 - 480 * Q : 700 + 1600 * n, 0.1, now); P.vr!.to((D > 0 ? 0.62 + 0.5 * D : Q > 0 ? 0.92 - 0.28 * Q : 0.9 + 0.5 * n) * thick, 0.1, now);
    P.qg!.to(0.3 * e.surf * (up ? 0.3 : 1), 0.15, now); P.ql!.to(380 + 700 * e.surf, 0.15, now); P.qp!.to(e.surfPan * 0.6, 0.15, now);
    P.kg!.to(Math.max(0.6 * e.boil, 0.36 * e.big * e.big), 0.3, now); P.kr!.to((0.85 + 0.25 * e.boil) * thick, 0.2, now); P.kp!.to(e.boilPan * 0.7, 0.15, now); const w = e.big; P.zg!.to((0.5 + 0.9 * w) * w * (up ? 0.45 : 1), 0.16, now); P.zl!.to(260 + 1500 * Math.pow(w, 1.4), 0.14, now); P.zp!.to(e.bigPan * 0.5 * (1 - w), 0.2, now);
    // 金光亮着：高高一层，一明一暗。按下去、灭了，立刻收
    P.jr!.to(Math.pow(2, (e.high - 81) / 12), 0.05, now); P.jg!.to(e.gold ? 0.15 : 0, e.gold ? 0.09 : 0.03, now);
    // 弦乐长音：来得慢慢的，走得更慢。上面那根落在和弦音上，危险每近一截往上挪一个音，挪的时候是滑过去的
    this.dread = damp(this.dread, e.dread, e.dread > this.dread ? 3.2 : 1.3, dt); const q = this.dread, want = Math.min(3, Math.floor(q * 3.6 + (this.step > q * 3.6 ? 0.35 : 0))); if (want !== this.step && now > this.stepT) { this.step = want; this.stepT = now + 0.5; }
    P.n1!.to(Math.pow(2, (M.key.tonic + (M.key.tonic > 53 ? -5 : 7) - 57) / 12), 0.05, now); let hi = M.tone([2, 5, 6, 7][this.step]!, now); while (hi > 76) hi -= 12; P.n2!.to(Math.pow(2, (hi - 57) / 12), 0.11, now); P.nl!.to(360 + 2300 * q * q, 0.12, now); P.ng!.to(q < 0.02 ? 0 : 0.05 + 0.3 * q, 0.12, now); P.np!.to(e.nearPan * 0.4, 0.2, now);
  }
  dispose() { for (const s of this.srcs) try { s.stop(); } catch { /* 没起来 */ } for (const n of this.nodes) n.disconnect(); }
}
