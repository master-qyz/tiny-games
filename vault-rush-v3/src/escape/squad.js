import { fxRand } from '../core/util.js';
// 警车打配合：一次只使一招，使完歇几秒，不连着用同一招。每一招都先摆好位置、亮牌子，再动手，也都有解法：
//   relay   轮流撞    左右各贴一辆，一左一右挨着撞过来         → 迎着撞回去，或者往没车的那边让
//   pincer  前后夹击  一辆插到车头前面点刹，一辆咬住车尾往前顶 → 往旁边一让，两辆自己撞一起；开氮气顶飞前车
//   squeeze 贴边挤    一辆压在靠路中间那侧，把你往路边推       → 打方向顶回去，踩一脚刹车或者喷氮气甩开它
//   cage    三面包夹  前面一辆、左右各一辆，一起往里收         → 开氮气撞穿前车，或者撒钱
// 教学那一单教完以后先来一次小场面（_drill）：贴边挤，再加一条摆在被挤过去那半边路上的钉刺带，两件事一个解法：往警车那边顶。演过以后才使别的招，歇得也久些。
// 摆位置、出手都借 police.js 里现成的几种开法（并排、蓄力、侧撞、别车），这里只管谁站哪、什么时候动手。
import { clamp, damp } from '../core/util.js';
import { L } from '../i18n.js';
import { BEAT, SQUAD as K } from '../data/tune.js';

const NEED = { squeeze: 1, relay: 2, pincer: 2, cage: 3 }, W = { squeeze: 0.7, relay: 1.6, pincer: 1.3, cage: 2.2 };
/** 每一招喊什么、箭头往哪指：牌子上写的就是解法。sd 贴过来那辆在哪边（1 右 -1 左），x 面包车偏在哪边 */
const SAY = {
  relay: () => [L('轮流撞你，迎着顶', 'Taking turns! Steer into them'), 'up'], pincer: (sd, x) => (x > 0 ? [L('前后夹击，往左让', 'Pincer! Slip left'), 'left'] : [L('前后夹击，往右让', 'Pincer! Slip right'), 'right']),
  squeeze: (sd) => (sd > 0 ? [L('贴边挤你，往右顶', 'Squeeze! Push right'), 'right'] : [L('贴边挤你，往左顶', 'Squeeze! Push left'), 'left']), cage: () => [L('三面包夹，喷氮气冲', 'Boxed in! Hit the nitro'), 'up'],
};
const OPEN = { traffic: 1, chase: 1, heli: 1, rush: 1, start: 1, market: 0, finale: 1 }; // 哪些路段地方够大；窄道里只许前后夹
const _aim = { aim: 1, phase: 0 };

export class Squad {
  constructor(g) { this.g = g; this.gap = g.api?.parcel && !g.rookie ? K.road : K.gap; this.kind = null; this.last = null; this.cool = K.first; this.t = 0; this.go = 0; this.crew = []; this.n = {}; this.rage = false; this.fx = 0; this.held = 0; this.spot = null; this.drill = g.rookie && !g.run.plan.act && !g.run.plan.mini ? 1 : 0; } // drill：1 等着来　2 正在演　0 演完了 / 不是教学那一单
  /** 眼下能派的：在身边、没打滑、没任务 */
  _free() { const g = this.g, v = g.van, out = (this._o ||= []); out.length = 0; for (const p of g.police.list) if (!p.away && !p.duty && !p.freeRoll && p.slip <= 0 && p.mode !== 'wreck' && p.mode !== 'parked' && p.mode !== 'join' && p.mode !== 'halt' && p.mode !== 'ram' && p.mode !== 'wind' && Math.abs(p.s - v.s) < 20) out.push(p); return out; }
  get idle() { return !this.g.ways?.split(this.g.van.s) && !this.g.over && (this.drill === 2 || !this.easy) && !this.g.noSpawn && this.g.fin.leash(_aim) === null; }

  /** 教学那一单：还没教完、小场面还没演过，别的招先不使 */
  get easy() { return this.g.rookie && (this.drill > 0 || this.g.police.mild); }

  /** 摆开阵势。kind 不给就挑一招；人手不够、地方不够返回 false */
  start(kind = null) {
    const g = this.g, v = g.van; if (this.kind || !this.idle || g.api?.life?.reserved || g.api?.life?.wait) return false; const free = this._free(), type = g.plan.at(v.s).type, w = g.track.half(v.s), wide = w - Math.abs(v.x) > 3.2 && w > 5.4, h = g.heat;
    if (!kind) { let best = 0; for (const k in NEED) { if (k === this.last || free.length < NEED[k] || (k !== 'pincer' && !OPEN[type]) || (k === 'relay' && !wide) || (k === 'cage' && (h < 0.15 || !wide))) continue; const x = (g.rng() + 0.25) * W[k] / (1 + (this.n[k] || 0)); if (x > best) { best = x; kind = k; } } }
    if (!kind || free.length < NEED[kind]) return false;
    free.sort((a, b) => Math.abs(a.s - v.s) - Math.abs(b.s - v.s)); const [a, b, c] = free; this.kind = this.last = kind; this.n[kind] = (this.n[kind] || 0) + 1; this.t = this.go = 0; this.step = 0; this.fx = v.x; this.crew = [];
    if (kind === 'squeeze') this._post(a, 'side', Math.abs(v.x) > 0.8 ? -Math.sign(v.x) : a.side || 1, 'flank');
    else if (kind === 'relay') { const s = Math.sign(a.x - v.x) || 1; this._post(a, 'side', s, 'flank'); this._post(b, 'side', -s, 'flank'); }
    else { const front = free.slice(0, NEED[kind]).sort((p, q) => q.s - p.s)[0], rest = [a, b, c].filter((p) => p && p !== front).slice(0, NEED[kind] - 1); this._post(front, 'front', front.side || 1, 'front'); if (kind === 'pincer') this._post(rest[0], 'back', rest[0].side, 'tail'); else { const s = Math.sign(rest[0].x - v.x) || 1; this._post(rest[0], 'side', s, 'flank'); this._post(rest[1], 'side', -s, 'flank'); } }
    return true;
  }
  _post(p, duty, side, mode) { this.g.police._set(p, mode); p.duty = duty; p.side = side; p.told = true; p.lunge = 0; this.crew.push(p); }
  _end(cool) { if (this.drill === 2) this.drill = this.go ? 0 : 1; // 小场面没摆成就再找机会
    for (const p of this.crew) if (p.duty) { p.duty = null; if (p.mode !== 'wreck' && !p.gone) this.g.police._set(p, 'tail'); } this.crew.length = 0; this.kind = null; this.go = 0; const h = clamp(this.g.heat, 0, 1); this.cool = (cool ?? this.gap[0] + (this.gap[1] - this.gap[0]) * h) * (this.rage ? 0.35 : this.g.rookie ? K.slow : 1); }

  /** 编排时给小场面留一段清净路（追逐段开头）：排好的路障、横穿车、补给以外的都撤掉，也不放民车。beats.js 的 fill 来叫 */
  book(P) {
    if (!this.drill) return; const v = this.g.vRef, x = P.sections.find((q) => q.type === 'chase' && !q.make && q.s1 - q.s0 > v * 6); if (!x) return void (this.drill = 0);
    const a = x.s0 + v * 0.3, b = Math.min(x.s1 - v * 0.5, a + v * BEAT.drill[1]), inside = (s) => s > a - v * 0.5 && s < b; this.spot = [a, b]; P.pits.push(a, b); P.items = P.items.filter((it) => !inside(it.to ?? it.s) || it.kind === 'nitro' || it.kind === 'repair');
  }
  /** 快到或者正在小场面那段路上：别的临时事先不来，后头的警车赶紧跟上 */
  get booked() { const s = this.g.van.s, v = this.g.vRef; return this.drill > 0 && !!this.spot && s > this.spot[0] - v * 2.5 && s < this.spot[1]; }
  /** 到了那段路就让身后那辆贴上来；一直没车、说不上话，开过去也就算了 */
  _drill() {
    const g = this.g, v = g.van, S = this.spot; if (!S || v.s > S[1] - v.v * (BEAT.drill[0] + 0.3) || g.fin.on) return void (this.drill = 0);
    if (v.s < S[0] || g.say.cur?.kind === 'ribbon' || v.air) return; this.drill = 2; if (!this.start('squeeze')) this.drill = 1; else g.police.lead = this.crew[0];
  }
  update(dt) {
    const g = this.g, v = g.van; if (this.drill === 1) this._drill(); if (!this.kind) { this.cool -= dt; if (this.cool <= 0 && this.idle) { if (!this.start()) this.cool = 0.4; } return; }
    this.t += dt; const C = this.crew; let on = 0, set = 0, head = true; for (const p of C) { if (p.gone || p.mode === 'wreck' || p.slip > 0) p.duty = null; if (p.duty) { on++; if (this._placed(p)) set++; else if (p.duty === 'front') head = false; } }
    if (!this.idle || this.t > K.each[this.kind] + 4) return this._end();
    if (!this.go) { // 摆位置
      if (on < NEED[this.kind]) return this._end(K.again); if (set === C.length || (this.t > K.late && set >= C.length - 1 && set > 0 && head)) { // 差一个没到位也动手，等齐了玩家早跑了；车头前面那辆一定得在，不然喊“夹击”看不懂
        if (!g.say.clear) return void (this.t > K.wait && this._end(K.again)); // 别的提示正亮着：先跟着，等说得上话再动手
        this.held = 0; this.go = 1e-3; this.drill ? this._both(C[0].side) : g.warn(...SAY[this.kind](C[0].side, v.x), 1.7, 1.2); g.audio.play('siren', { vol: 0.6, rate: 1.15 }); g.beats?.mark(this.kind); if (this.kind === 'squeeze') g.hud.ram(C[0].side); } else if (this.t > K.wait) this._end(K.again); return;
    }
    this.go += dt; const T = this.go; g.beats?.mark(this.kind);
    if (this.kind === 'relay' || this.kind === 'cage') { // 到点就让下一辆蓄力、撞过来；撞完的自己回去排队
      const at = this.kind === 'relay' ? [0.15, 1.65, 3.1] : [1.3, 2.9], side = C.filter((p) => p.duty === 'side'); if (this.step < at.length && T > at[this.step]) { const p = side.find((q) => this._placed(q)) || side[0]; this.step++; if (p) { p.duty = null; g.police._set(p, 'wind'); } }
      if ((this.kind === 'relay' && !side.length) || T > 5) return this._end();
    } else if (this.kind === 'squeeze') { const p = C[0]; if (!p.duty) return this._end(); if (Math.abs(p.s - v.s) > 6.2) { g.stunt(L('甩开了', 'Shook him off'), 0.8, p.x); return this._end(); } if (T > 2.9) return this._end(); }
    else if (on < 2 || T > 4.2) return this._end();
  }
  /** 小场面开打：钉刺带摆在被挤过去的那半边，飘带上一句话把两件事说完 */
  _both(sd) {
    const g = this.g, s = g.van.s + g.van.v * BEAT.drill[0]; g.obs.spawn({ kind: 'spikes', s, x: -sd * g.track.half(s) * 0.5 });
    g.say.ribbon(L('贴边挤你！', 'Squeeze!'), sd > 0 ? L('往右顶，左边有钉刺带', 'Push right. Spikes on the left') : L('往左顶，右边有钉刺带', 'Push left. Spikes on the right'), { dir: sd > 0 ? 'right' : 'left', secs: 2.6, eta: 3 });
  }
  _placed(p) { const v = this.g.van, d = p.s - v.s; return p.duty === 'side' ? Math.abs(d) < 3.2 && (p.x - v.x) * p.side > 1.4 && (p.x - v.x) * p.side < 4.6 : p.duty === 'front' ? d > 5 && d < 24 && Math.abs(p.x - v.x) < 4.4 : d < -4 && d > -17 && Math.abs(p.x - v.x) < 4; }
  /** 贴边挤的时候车身碰上了：不散，接着压。hold = 玩家正往它那边打方向，顶够两下它就让开。返回这一下算几成伤 */
  rub(p, hold) {
    const g = this.g; if (!hold) return K.rub; if (++this.held < 2) return 0; g.stunt(L('顶住了', 'Held it'), 1, p.x); g.police._damage(p, 1, p.side, ''); this._end(); return 0;
  }
  /** 正压着往路边推 */
  get pressing() { return this.kind === 'squeeze' && this.go > K.tell; }

  /** 有任务的警车这一帧往哪开。真 = 归我管，police.js 不再另想 */
  think(p, dt) {
    if (!p.duty || !this.kind) return false; const g = this.g, v = g.van, side = v.hw + p.hw, T = this.go;
    if (p.duty === 'side') {
      const out = (p.x - v.x) * p.side > side + 0.12 || p.s > v.s + 3; p.ts = v.s + (out ? 0.4 : -v.hl - v.tail - p.hl - 1.2); p.tx = v.x + p.side * (side + (this.kind === 'cage' && T ? 0.5 : 1.15)); p.t = 0;
      if (this.kind === 'squeeze' && T > K.tell) { // 压上来往路边推：横着的劲不大，打满方向顶得住
        p.flash = 0.2; const d = (p.x - v.x) * p.side - side; p.tx = p.x + clamp(v.x + p.side * (side - 0.1) - p.x, -1.1, 1.1); p.ts = v.s + 0.3; if (d < 0.4 && Math.abs(p.s - v.s) < 3.8 && !v.air && !v.boosting) v.vx -= p.side * K.push * dt;
      }
    } else if (p.duty === 'front') { // 插到前面：先在旁边超过去，再并进来；开打以后隔一会儿点一脚刹车
      this.fx = damp(this.fx, v.x, this.kind === 'cage' ? 2.6 : 1.3, dt); const past = p.s > v.s + 6.5; p.lunge = T ? (p.lunge + dt) % 1.9 : 0; const brake = T > 0.7 && p.lunge > 1.0 && p.lunge < 1.55;
      p.ts = v.s + (!T ? 12 : brake ? 3.6 : this.kind === 'cage' ? 7 : 9); p.tx = past ? this.fx : v.x + p.side * 3.4; if (brake) { p.flash = 0.2; if (fxRand() < dt * 40) g.fx.emit('smoke', p.s - 1.8, p.x, 0.2, 1, { drag: 0.2, size: 0.8, up: 0.8, color: '#eadfd0' }); } // 粒子
    } else { p.lunge = T ? (p.lunge + dt) % 1.5 : 0; p.ts = v.s - v.hl - v.tail - p.hl - (p.lunge > 0.9 ? -0.6 : 1.5); p.tx = v.x; if (p.lunge > 0.9) p.flash = 0.2; }
    return true;
  }
}
