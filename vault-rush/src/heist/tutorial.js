// 新手引导：第一单分步目标（扫钞 → 装车 → 叠金 → 抛袋 → 上车），以及新搬法讲解卡
import * as THREE from 'three';
import { KEYCAP } from '../core/input.js';

const METHOD_OF = { cash: 'bag', gold: 'stack', coin: 'toss', box: 'pick', jewel: 'glass', painting: 'fragile', trophy: 'fragile', art: 'fragile', pallet: 'push', statue: 'winch', hook: 'winch' };

export class Tutorial {
  constructor(S) {
    this.S = S; const d = S.state.d; this.seen = d.seen; this.i = -1; this.doneT = 0; this.n = { cash: 0, gold: 0, coin: 0 };
    this.on = S.run.bankId === 0 && !d.seen.heist && (d.banks[0]?.wins || 0) === 0;
    this._marker(); if (this.on) { this.steps = this._steps(); for (const m of ['bag', 'stack', 'toss']) d.seen['m_' + m] = true; }
  }
  _marker() {
    const g = (this.mk = new THREE.Group()), m = new THREE.MeshBasicMaterial({ color: '#ffc23d' }), c = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.55, 4), m); c.rotation.x = Math.PI; g.add(c); this.cone = c;
    const r = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.8, 36), new THREE.MeshBasicMaterial({ color: '#ffc23d', transparent: true, opacity: 0.85, depthWrite: false })); r.rotation.x = -Math.PI / 2; this.ring = r; g.add(r); g.visible = false; this.S.scene.add(g);
  }
  _steps() {
    const S = this.S, t = S.input.touch, A = t ? '右下大按钮' : ` ${KEYCAP.action} 键`, T = t ? '「抛」按钮' : KEYCAP.throw, v = S.grid.van, P = S.player;
    const near = (list) => { let b = null, bd = 1e9; for (const o of list) { const d = Math.hypot(o.x - P.pos.x, o.z - P.pos.z); if (d < bd) { bd = d; b = o; } } return b; };
    const shelf = (type) => near(S.level.shelves.filter((s) => s.type === type && s.n > 0)), dock = () => ({ x: v.x, z: v.rear + 1.3, y: 1.6 });
    return [
      { title: '扫钞票', text: `走到绿色钞票架前，按住${A}，把背包装满`, at: () => ({ ...pick(shelf('cash')), y: 2.6 }), ok: () => P.bag.length >= Math.min(10, P.bagCap) || (S.run.count.cash || 0) > 0 },
      { title: '送上车', text: '跑回面包车尾部的黄色装车区，会自动卸货', at: dock, ok: () => (S.run.count.cash || 0) > 0 && !P.bag.length },
      { title: '叠金条', text: `穿过圆形金库门，按住${A}把金条叠进怀里。越高越晃，别急停！`, at: () => ({ ...pick(shelf('gold')), y: 2 }), ok: () => (P.held?.kind === 'stack' && P.held.bars.length >= Math.min(3, P.st.stackMax)) || (S.run.count.gold || 0) > 0 },
      { title: '稳住，送回去', text: '塔往哪边倒，就往哪边挪一步接住它', at: dock, ok: () => (S.run.count.gold || 0) > 0 },
      { title: '抛钱袋', text: `扛起钱袋，面向车厢按住${T}蓄力，出现金色圆圈就松手投篮`, at: () => (P.held?.kind === 'sack' ? dock() : { ...pick(near(S.items.loose.filter((l) => l.type === 'coin' && l.rest))), y: 1.7 }), ok: () => (S.run.count.coin || 0) > 0 || this.n.thrown > 1 },
      { title: '见好就收', text: '倒计时归零保安就到。随时去驾驶座旁上车，也可以再贪一趟', at: () => (S.time < 25 || S.alarm ? { x: v.door.x, z: v.door.z, y: 2.6 } : null), ok: () => false },
    ];
  }
  start() { if (this.on) this._next(); }
  _next() { this.i++; const s = this.steps[this.i]; if (!s) { this.on = false; this.S.hud.tut(null); return; } this.S.hud.tut({ n: this.i + 1, title: s.title, text: s.text }); this.lastT = 0; }
  took(type) { if (this.n[type] !== undefined) this.n[type]++; }
  threw() { this.n.thrown = (this.n.thrown || 0) + 1; }
  update(dt) {
    const S = this.S, live = S.phase === 'play'; let at = null;
    if (this.on && live) {
      const s = this.steps[this.i];
      if (this.doneT > 0) { if ((this.doneT -= dt) <= 0) this._next(); }
      else if (s) {
        if (S.alarm && this.i < this.steps.length - 1) { this.i = this.steps.length - 2; this._next(); }
        else if (s.ok()) { S.hud.tut({}, true); S.audio.play('stepdone'); this.doneT = 0.7; }
        else { at = s.at(); this.lastT += dt; if (this.i === this.steps.length - 1 && this.lastT > 9 && !S.alarm) S.hud.tut(null); }
      }
    } else if (live) this._cards();
    this.mk.visible = !!(at && at.x !== undefined);
    if (this.mk.visible) { this.mk.position.set(at.x, 0, at.z); this.cone.position.y = at.y + Math.abs(Math.sin(S.t * 4)) * 0.35; this.cone.rotation.y = S.t * 2.4; this.ring.position.y = 0.05; this.ring.scale.setScalar(1 + ((S.t * 1.1) % 1) * 0.5); this.ring.material.opacity = 0.9 * (1 - ((S.t * 1.1) % 1)); this.ring.visible = true; }
    S.hud.tick(dt);
  }
  /** 首次靠近某种货物：弹一张讲解卡 */
  _cards() { const c = this.S.interact.cur, m = c && METHOD_OF[c.kind]; if (!m || this.seen['m_' + m] || this.cool > this.S.t) return; this.seen['m_' + m] = true; this.cool = this.S.t + 5; this.S.hud.card(m); this.S.audio.play('open', { vol: 0.5 }); }
  finish() { this.seen.heist = true; }
}
const pick = (o) => (o ? { x: o.x, z: o.z } : {});
