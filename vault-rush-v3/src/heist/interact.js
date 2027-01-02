// 就近交互：挑选目标、处理按住/点按、把提示内容交给 HUD
//
// 目标对象字段：x,z,y(气泡高度),r(触发半径),pri(优先级),kind,ic(按钮图标 id),touch(按钮上的字)
//   ready(t) → 0 不可用 | 1 可用 | 2 仅提示(灰)；同时填好 t.verb / t.sub / t.val / t.mode。写进 t.rd 以后插件还能改（prompt 钩子），之后只认 t.rd
//   t.busy：手里占着别的东西（灰色提示只在停下或按键时出现）
//   near?(px,pz) 自定义距离（长条形的必写）；auto: 按住动作键走过去即可接上（连扫）；break?() 被铁锤砸开时做什么
//   mode：hold 按住 | tap 点按 | dual 按住和点按各干各的（点按那行写 t.tap）
//   down(t) / hold(t,dt,held) / up(t,held)；prog 0..1 显示进度环
//   alt：同一个点再挂抛键 { key:'throw', verb, touch, ic, sec（不写 = 点一下）, ready(t), done(t) }
// 插件想“按住归我、点按照旧”用 hold 钩子，想把点按截走用 press 钩子，见 mods.js
import { L } from '../i18n.js';
import { TIP, KIT } from '../data/tune.js';
export const TAP = 0.25; // 按多久才算按住

export class Interact {
  constructor(S) { this.S = S; this.list = []; this.cur = null; this.active = null; this.held = 0; this.got = false; this.spec = null; this.offer = null; this.alt = null; this.altT = 0; this.view = { x: 0, y: 2, z: 0, mode: 'hold', plug: true }; }
  add(t) { t.pri ??= 0; t.r ??= 1.3; t.y ??= 1.8; t.mode0 = t.mode ??= 'hold'; this.list.push(t); return t; }
  remove(t) { const i = this.list.indexOf(t); if (i >= 0) this.list.splice(i, 1); if (this.active === t) this.reset(); if (this.cur === t) this.cur = null; if (this.spec?.t === t) this.spec = null; }
  reset() { if (this.active) { const a = this.active; this.active = null; a.up?.(a, 99); } this.spec = null; this.offer = null; this.cur = null; this.alt = null; }
  dist(t, p) { return t.near ? t.near(p.x, p.z) : Math.hypot(t.x - p.x, t.z - p.z); }
  /** 这个目标眼下能不能用：先问它自己，再让插件改。0 的也问 */
  _ask(t) { t.mode = t.mode0; t.rd = t.ready(t); this.S.mods.call('prompt', t); t.dim = t.rd === 2; return t.rd; }
  /** 站的地方够得着的目标里挑一个 */
  _best(p, fx, fz) {
    const S = this.S; let best = null, bs = 1e9, face = null, fs = 1e9;
    for (let i = 0; i < this.list.length; i++) {
      const t = this.list[i]; if (t.gone) continue;
      if (!t.near && (Math.abs(t.x - p.x) > t.r || Math.abs(t.z - p.z) > t.r)) continue;
      const d = this.dist(t, p); if (d > t.r) continue; const rd = this._ask(t); if (!rd) continue;
      const dx = t.x - p.x, dz = t.z - p.z, l = Math.hypot(dx, dz) || 1;
      // 灰色提示也往后排一档。手里有货或包满了，仍然能就地送走。
      const pri = t.pri + (rd===2 && (S.api?.kit?.wok || S.api?.kit?.tramp) ? KIT.ground : 0);
      const s = d - pri * 0.6 - ((dx * fx + dz * fz) / l) * 0.3 * Math.min(1, l) + (rd === 2 ? 2 : 0) - (t === this.cur ? TIP.keep : 0);
      if (s < bs) { bs = s; best = t; }
      if (rd === 1 && !t.ground && s < fs && dx * fx + dz * fz > l * KIT.pair.face) { fs = s; face = t; }
    }
    if (best?.ground && face && best.pri <= KIT.pair.aim) best = face; // 锅、床和货架在同一个方向，归货架
    return S.mods.fold('prefer', best) || null;
  }
  /** 差一点就够得着的 */
  _around(p) { return this.list.some((t) => { if (t.gone || t.near) return false; const d = Math.hypot(t.x - p.x, t.z - p.z); return d > t.r && d < t.r + TIP.around && this._ask(t); }); }
  update(dt) {
    const S = this.S, P = S.player, b = S.input.btn('action'), lock = !!P.busy?.lock; this.alt = null;
    if (lock && b.pressed && S.phase==='play' && !P.grab && !S.crack?.lock && P.busy.stay && S.run.kit.items.length) S.floatP(P.busy.air ? L('落地再来','Land first') : L('先忙完手上的事','Finish that first'),'info');
    if (S.phase !== 'play' || P.grab || lock) { if (!lock) this.reset(); this.cur = null; this.spec = null; this.offer = null; S.input.holding = null; return; } // 开着锁、操作机器：整个不跑，由它自己读键
    this._act(dt, b); S.input.holding = this._long(); this._alt(dt);
  }
  /** 眼下按动作键是不是长按型，是的话给出目标本身（给“按住改成按一下”用）。点按另有用处的不算，等真按住了才算 */
  _long() {
    const c = this.cur, s = this.spec, q = this.offer, solo = (t) => !t || t.dim || t.mode === 'hold';
    if (s) return s.held >= TAP || solo(s.t) ? s.t || s.q : null; if (c && !c.dim && c.mode === 'hold') return c; return q && solo(c) ? c || q : null;
  }
  _act(dt, b) {
    const S = this.S, P = S.player, p = P.pos, M = S.mods;
    this.offer = null; // 正在按住的目标优先保持
    if (this.active) {
      const a = this.active;
      if (!b.down) { // 松手太早、什么都没拿到：提醒要按住
        const early = a.mode === 'hold' && !this.got && (this.held < 0.3 || a.prog > 0); this.active = null; a.up?.(a, this.held); this.held = 0; if (early) S.hud?.nudgeHold();
      }
      else if (this.dist(a, p) > a.r * 1.3 || this._ask(a) !== 1) { this.active = null; a.up?.(a, 99); }
      else { this.held += dt; this.cur = a; a.hold?.(a, dt, this.held); return; }
    }
    if (this.spec && this._plug(dt, b)) return;
    const best = this._best(p, Math.sin(P.yaw), Math.cos(P.yaw)); this.cur = best;
    const q = (this.offer = M.first('hold', best) || null); // 每帧都问：有插件要“按住”的，票签上得先写出来
    if (b.pressed) {
      if (q) { this.spec = { q, t: best, held: 0, prog: 0 }; return; } // 有插件要“按住”：先等一等，看是点按还是按住
      if (M.first('press', best)) return;
      if (!best && !S.carry?.leftToss?.() && !S.api?.coach?.active) { // 什么都够不着：只说跟手里这件有关的，身边真有东西才叫靠近
        const h = P.held, say = h?.kind==='hook' ? L('去金像旁挂钩','Clip it to a statue') : h?.kind==='tray' ? S.api.kit?.tray?.why() :
          h ? L('把货送到车尾','Take the loot to the van') : P.room && !P.room('cash') ? L('背包满了，送到车尾','Backpack full. Head for the van.') :
          this._around(p) ? L('再靠近一点','Move a little closer') : '';
        if (say) { S.floatP(say,'info',.85); S.player.ch.speak(say); }
      }
    }
    if (best && (b.pressed || (b.down && best.auto && !best.dim))) this._start(best, b.pressed);
  }
  _start(t, fresh) {
    if (t.dim) { if (fresh && !(t.busy && this.S.carry?.leftToss())) { this.S.audio.play('deny'); t.denied?.(t); this.S.hud?.nudge(); } return; }
    this.active = t; this.held = 0; this.got = false; t.down?.(t); t.hold?.(t, 0, 0);
  }
  /** 插件的按住。返回真 = 这一帧还归它 */
  _plug(dt, b) {
    const S = this.S, s = this.spec, { q, t } = s;
    if (q.valid && !q.valid() || t && (t.gone || this.dist(t, S.player.pos) > t.r * 1.3 || !this._ask(t))) { this.spec = null; return false; }
    if (!b.down) { // 松手：不到 0.25 秒算点按，补上原来那一下；按住却没按满，提醒一声
      this.spec = null; if (s.held >= TAP) { S.hud?.nudgeHold(); return false; }
      this.cur = t; if (S.mods.first('press', t)) return true; if (t) { this._start(t, true); if (this.active && t.mode !== 'hold') { this.active = null; t.up?.(t, 0.05); } else if (this.active) { this.active = null; t.up?.(t, 99); S.hud?.nudgeHold(); } } return true;
    }
    s.held += dt; if (s.held < TAP) { this.cur = t; return true; }
    s.prog = Math.min(1, s.prog + (dt * S.mult.get('act')) / Math.max(0.05, q.sec ?? 0.5)); q.tick?.(dt); S.player.act('grab', 0.1);
    const v = this.view, P = S.player.pos; v.x = t ? t.x : P.x; v.y = t ? t.y : 2.1; v.z = t ? t.z : P.z; v.verb = q.verb; v.touch = q.touch || q.verb; v.ic = q.ic || t?.ic; v.sub = q.sub || ''; v.val = 0; v.kind = t?.kind; v.prog = s.prog; v.dim = false; this.cur = v; this.got = true;
    if (s.prog >= 1) { this.spec = null; q.done?.(); this.cur = null; } return true;
  }
  /** 同一个点的抛键。有得按的时候，搬货那边就不管这个键 */
  _alt(dt) {
    const S = this.S, t = this.cur, a = t && !t.plug && t.alt; if (!a || (a.ready && !a.ready(t))) { this.altT = 0; return; } this.alt = a; const b = S.input.btn(a.key || 'throw');
    if (!a.sec) { a.prog = 0; if (b.pressed) a.done(t); return; }
    if (b.pressed) this.altT = 1e-6; if (!b.down) this.altT = 0; if (this.altT) { this.altT += dt * S.mult.get('act'); S.player.act('grab', 0.1); } a.prog = this.altT / a.sec; if (a.prog >= 1) { this.altT = 0; a.prog = 0; a.done(t); }
  }
}
