// 新手引导：第一单分步目标（扫钞 → 装车 → 叠金 → 抛袋 → 上车），以及新搬法讲解卡
//
// 进度存在 seen.tut（已完成几步），没学完就被抓或空手离开，下一单从没完成的那步接着教；
// 装过钞票并成功开车离开才算结业（seen.heist），剩下没教到的搬法改由讲解卡补上。
import * as THREE from 'three';
import { KEYCAP } from '../core/input.js';

const METHOD_OF = { cash: 'bag', gold: 'stack', coin: 'toss', box: 'pick', jewel: 'glass', painting: 'fragile', trophy: 'fragile', art: 'fragile', pallet: 'push', statue: 'winch', hook: 'winch' };
/** 引导步骤自己会教的搬法：引导期间不再弹卡 */
const TAUGHT = new Set(['bag', 'stack', 'toss']);
const LATE = 20; // 还剩这么多秒时，不管教到第几步都改教「上车离开」

export class Tutorial {
  constructor(S) {
    this.S = S; const d = S.state.d; this.seen = d.seen; this.i = -1; this.doneT = 0; this.n = { cash: 0, gold: 0, coin: 0 }; this.goal = null;
    this.on = S.run.place.id === 'corner' && !d.seen.heist && !d.places.corner?.wins;
    this._marker(); if (this.on) this.steps = this._steps();
  }
  _marker() {
    const g = (this.mk = new THREE.Group()), m = new THREE.MeshBasicMaterial({ color: '#ffc23d' }), c = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.55, 4), m); c.rotation.x = Math.PI; g.add(c); this.cone = c;
    const r = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.8, 36), new THREE.MeshBasicMaterial({ color: '#ffc23d', transparent: true, opacity: 0.85, depthWrite: false })); r.rotation.x = -Math.PI / 2; this.ring = r; g.add(r); g.visible = false; this.S.scene.add(g);
  }
  /** 锁定一个目标：选定后不再跳来跳去，除非它空了，或玩家已经走到另一个旁边 */
  _lock(list) {
    const p = this.S.player.pos, D = (o) => Math.hypot(o.x - p.x, o.z - p.z); let t = this.tgt;
    if (t && !list.includes(t)) t = null;
    let b = null, bd = 1e9; for (const o of list) { const d = D(o); if (d < bd) { bd = d; b = o; } }
    if (!t || (b !== t && bd < 1.9 && D(t) > 2.8)) t = b;
    return (this.tgt = t);
  }
  _steps() {
    const S = this.S, t = S.input.touch, A = t ? '右下大按钮' : ` ${KEYCAP.action} 键`, T = t ? '「抛」按钮' : KEYCAP.throw, v = S.grid.van, P = S.player, C = S.run.count;
    const shelf = (type) => S.level.shelves.filter((s) => s.type === type && s.n > 0), loose = (type) => S.items.loose.filter((l) => l.type === type && l.rest);
    const at = (list, y, ic) => { const o = this._lock(list); return o && { x: o.x, z: o.z, y, ic }; }, dock = () => ({ x: v.x, z: v.rear + 1.3, y: 1.6, ic: 'tab_van', dock: true });
    return [
      { title: '扫钞票', text: `走到绿色钞票架前，按住${A}，把背包装满`, at: () => { const L = shelf('cash'), R = L.filter((s) => s.kind === 'cash'); return at(R.length ? R : L, 2.6, 'bag'); }, ok: () => P.bag.length >= Math.min(10, P.bagCap) || (C.cash || 0) > 0, learn: 'bag' },
      { title: '送上车', text: `${t ? '摇杆拖出虚线圈就是快跑' : `按住 ${KEYCAP.run} 快跑`}，回面包车尾部的黄色装车区，会自动卸货`, at: dock, ok: () => (C.cash || 0) > 0 && !P.bag.length, lost: () => !P.bag.length && !C.cash },
      { title: '叠金条', text: `绕过长柜台，进圆形金库门，按住${A}把金条叠进怀里。越高越晃，别急停！`, at: () => at(loose('gold').length ? loose('gold') : shelf('gold'), 2, 'stack'), ok: () => (P.held?.kind === 'stack' && P.held.bars.length >= Math.min(3, P.st.stackMax)) || (C.gold || 0) > 0, learn: 'stack' },
      { title: '稳住，送回去', text: P.st.stackMax < 5 ? '盯住下方的水平仪，别让气泡冲进红圈；要倒了就往倒的那边挪一步' : '塔往哪边倒，就往哪边挪一步接住它', at: dock, ok: () => (C.gold || 0) > 0, lost: () => P.held?.kind !== 'stack' && !C.gold },
      { title: '抛钱袋', text: `扛起钱袋，面向车厢按住${T}蓄力，出现金色圆圈就松手投篮`, at: () => (P.held?.kind === 'sack' ? dock() : at(loose('coin'), 1.7, 'toss')), ok: () => (C.coin || 0) > 0 || this.n.thrown > 1, learn: 'toss' },
      { title: '见好就收', text: `倒计时归零保安就到。随时去驾驶座旁按住${A}上车，也可以再贪一趟`, hot: ['快上车！', `安保来了！回驾驶座旁按住${A}上车`], at: () => (S.time < 25 || S.alarm ? ((P.held || P.bag.length) && !S.carry.zoneFull ? dock() : { x: v.door.x, z: v.door.z, y: 2.6, ic: 'tab_van' }) : null), ok: () => false }, // 手里还有货就先指车尾：抱着上车是带不走的
    ];
  }
  start() { if (!this.on) return; const k = Math.min(this.steps.length - 1, this.seen.tut || 0); this.i = (k === 1 || k === 3 ? k - 1 : k) - 1; this._next(); }
  _next() {
    this.i++; this.tgt = null; this.lastT = 0; const s = this.steps[this.i]; if (!s) { this.on = false; this.S.hud.tut(null); return; }
    const hot = this.S.alarm && s.hot; this.S.hud.tut({ n: this.i + 1, total: this.steps.length, title: hot ? hot[0] : s.title, text: hot ? hot[1] : s.text });
  }
  took(type) { if (this.n[type] !== undefined) this.n[type]++; }
  threw() { this.n.thrown = (this.n.thrown || 0) + 1; }
  _done(s) { this.seen.tut = Math.max(this.seen.tut || 0, this.i + 1); if (s.learn) this.seen['m_' + s.learn] = this.S.run.no; this.S.hud.tut({}, true); this.S.audio.play('stepdone'); this.doneT = 0.7; }
  update(dt) {
    const S = this.S, live = S.phase === 'play'; let at = null;
    if (this.on && live) {
      const s = this.steps[this.i], last = this.steps.length - 1;
      if (S.alarm && !this.hot) { this.hot = true; this.doneT = 0; this.i = last - 1; this._next(); at = this.steps[last].at(); }
      else if (!S.alarm && S.time < LATE && this.i < last && !(this.doneT > 0) && S.run.cargo.length) { this.i = last - 1; this._next(); at = this.steps[last].at(); } // 没照着教程走也没关系：时间快到了，先教怎么脱身，没学的下一单接着教
      else if (this.doneT > 0) { if ((this.doneT -= dt) <= 0) this._next(); }
      else if (s) {
        if (s.ok()) this._done(s);
        else if ((this.lastT += dt) > 0.6 && s.lost?.()) { this.i -= 2; this._next(); } // 货丢了：回到上一步重新拿
        else { at = s.at(); if (this.i === last && this.lastT > 9 && !S.alarm) S.hud.tut(null); }
      }
    }
    if (live) this._cards();
    this.goal = at || null; this.mk.visible = !!at;
    if (at) { this.mk.position.set(at.x, 0, at.z); this.cone.position.y = at.y + Math.abs(Math.sin(S.t * 4)) * 0.35; this.cone.rotation.y = S.t * 2.4; this.ring.position.y = 0.05; this.ring.scale.setScalar(1 + ((S.t * 1.1) % 1) * 0.5); this.ring.material.opacity = 0.9 * (1 - ((S.t * 1.1) % 1)); this.ring.visible = true; }
    S.hud.tick(dt);
  }
  /** 首次靠近某种货物：弹一张讲解卡 */
  _cards() { const c = this.S.interact.cur, m = c && !c.busy && METHOD_OF[c.kind]; if (!m || (this.on && TAUGHT.has(m)) || this.seen['m_' + m] || this.cool > this.S.t) return; this.seen['m_' + m] = this.S.run.no; this.cool = this.S.t + 5; this.S.hud.card(m); this.S.audio.play('open', { vol: 0.5 }); }
  /** 行动结束。away：带着货成功开走 */
  finish(away) { if (this.on && away && (this.S.run.count.cash || 0) > 0) this.seen.heist = this.S.run.no; }
}
