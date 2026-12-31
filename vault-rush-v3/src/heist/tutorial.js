// 新手引导：第一单分步目标（扫钞 → 装车 → 叠金 → 抛袋 → 上车），以及新搬法讲解卡
//
// 进度存在 seen.tut（已完成几步），没学完就被抓或空手离开，下一单从没完成的那步接着教；
// 装过钞票并成功开车离开才算结业（seen.heist），剩下没教到的搬法改由讲解卡补上。
import * as THREE from 'three';
import { keyed } from '../core/keys.js';
import { LOOT } from '../data/loot.js';
import { Cue } from '../ui/coach.js';
import { COACH } from '../data/tune/story.js';
import { L } from '../i18n.js';

const METHOD_OF = { till: 'bag', rack: 'bag', cart: 'bag', gold: 'stack', sack: 'toss', box: 'pick', case: 'glass', art: 'fragile', trophy: 'fragile', heavy: 'push', statue: 'winch', hook: 'winch' };
/** 引导步骤自己会教的搬法：引导期间不再弹卡 */
const TAUGHT = new Set(['bag', 'stack', 'toss']);
const LATE = 20; // 还剩这么多秒时，不管教到第几步都改教「上车离开」

export class Tutorial {
  constructor(S) {
    this.S = S; const d = S.state.d; this.seen = d.seen; this.i = -1; this.doneT = 0; this.thrown = 0; this.goal = null; S.bus.on('hoop', () => this.thrown++); S.bus.on('miss', () => this.thrown++);
    this.on = S.run.place.id === 'corner' && !S.run.kit.has.tray && !d.seen.heist && !d.places.corner?.wins;
    this.early = !this.on && !S.api.coach && !this.seen.skipCoach && S.run.place.id === 'corner' && S.run.no > 1 && S.run.no <= 3 && !S.run.plan.big;
    this.lessons = this.hold = 0;
    if (this.early && S.run.plan.hint === 'pot') S.bus.on('room:open',e=>{
      if (!this.seen.heardPot && (e.how === 'walk' || e.how === 'in')) this.heard = S.areas.rooms.find(r=>r.id === e.id)?.doors[0];
    });
    this._marker(); if (this.on) this.steps = this._steps();
  }
  _marker() {
    const g = (this.mk = new THREE.Group()), m = new THREE.MeshBasicMaterial({ color: '#ffc23d' }), c = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.55, 4), m); c.rotation.x = Math.PI; g.add(c); this.cone = c;
    const r = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.8, 36), new THREE.MeshBasicMaterial({ color: '#ffc23d', transparent: true, opacity: 0.85, depthWrite: false })); r.rotation.x = -Math.PI / 2; this.ring = r; g.add(r); g.visible = false; this.S.scene.add(g);
    if (this.S.api.coach || this.early) { r.material.depthTest = false; r.renderOrder = 9; m.depthTest = m.depthWrite = false; c.renderOrder = 9; m.transparent = true; r.material.color.set('#fff053'); }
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
    const S = this.S, v = S.grid.van, P = S.player, C = S.run.count;
    const shelf = (type) => S.level.shelves.filter((s) => s.type === type && s.n > 0), loose = (type) => S.items.loose.filter((l) => l.type === type && l.rest && l.item.from?.kind !== 'nook'); // 门挡金条、落单钱袋不算，箭头还指架子和栈板
    const at = (list, y, ic) => { const o = this._lock(list); return o && { x: o.x, z: o.z, y, ic }; }, dock = () => ({ x: v.x, z: v.rear + 1.3, y: 1.6, ic: 'tab_van', dock: true });
    return [
      { title: L('扫钞票', 'Grab the cash'), text: L('走到绿色钞票架前，按住 {action}，把背包装满', 'Stand at a green cash shelf and hold {action} until your bag is full'), at: () => { const R = shelf('cash'), K = R.filter((s) => s.kind === 'cash'); return at(K.length ? K : R, 2.6, 'bag'); }, ok: () => P.bag.length >= 10 || P.bagSlots > P.bagCap - 0.3 || (C.cash || 0) > 0, learn: 'bag' },
      { title: L('送上车', 'Load the van'), text: () => (S.input.touch ? L('摇杆拖出虚线圈就是快跑，回面包车尾部的黄色装车区，会自动卸货', 'Push the stick past the dotted ring to run. Get to the yellow zone behind the van and it unloads by itself') : L('按住 {run} 快跑，回面包车尾部的黄色装车区，会自动卸货', 'Hold {run} to run. Get to the yellow zone behind the van and it unloads by itself')), at: dock, ok: () => (C.cash || 0) > 0 && !P.bag.length, lost: () => !P.bag.length && !C.cash },
      { title: L('叠金条', 'Stack the gold'), text: L('绕过长柜台，进圆形金库门，按住 {action} 把金条叠进怀里。越高越晃，别急停！', 'Go around the counter and through the round vault door. Hold {action} to stack bars. Taller means wobblier, so no sudden stops!'), at: () => at(loose('gold').length ? loose('gold') : shelf('gold'), 2, 'stack'), ok: () => (P.held?.kind === 'stack' && P.held.bars.length >= Math.min(3, P.st.stackMax)) || (C.gold || 0) > 0, learn: 'stack' },
      { title: L('稳住，送回去', 'Steady now'), text: P.st.stackMax < 5 ? L('盯住下方的水平仪，别让气泡冲进红圈；要倒了就往倒的那边挪一步', 'Watch the level at the bottom. Keep the bubble out of the red, and step toward the lean if it starts to go') : L('塔往哪边倒，就往哪边挪一步接住它', 'Whichever way the tower leans, step that way to catch it'), at: dock, ok: () => (C.gold || 0) > 0, lost: () => P.held?.kind !== 'stack' && !C.gold },
      { title: L('抛钱袋', 'Toss a sack'), text: () => this.tossText(), at: () => (P.held?.kind === 'sack' ? dock() : at(loose('coin'), 1.7, 'toss')), ok: () => (C.coin || 0) > 0 || this.thrown > 1, learn: 'toss' },
      { title: L('见好就收', "Quit while you're ahead"), text: L('倒计时归零保安就到。随时去驾驶座旁按住 {action:tab_van} 上车，也可以再贪一趟', 'Guards show up when the clock hits zero. Hold {action:tab_van} by the driver door to leave any time, or grab one more load'), hot: [L('快上车！', 'Get in the van!'), L('安保来了！回驾驶座旁按住 {action:tab_van} 上车', "They're here! Hold {action:tab_van} by the driver door")], at: () => (S.time < 25 || S.alarm ? ((P.held || P.bag.length) && !S.carry.zoneFull ? dock() : { x: v.door.x, z: v.door.z, y: 2.6, ic: 'tab_van' }) : null), ok: () => false }, // 手里还有货就先指车尾：抱着上车是带不走的
    ];
  }
  /** 抛钱袋那一步怎么说：扛起来没有、手里是触屏、鼠标还是键盘，说的都不一样。第一单的教学也用这几句 */
  tossText() {
    const S = this.S; if (S.player.held?.kind !== 'sack') return L('走到钱袋旁，按 {action} 扛起来', 'Stand by a sack and press {action} to pick it up');
    if (S.input.touch) return L('走近车尾，等车厢亮金圈再点 {throw:arm}。拖动瞄准', 'Move closer. Tap {throw:arm} when the gold ring is on the van. Drag to aim');
    if (S.input.device === 'pad') return L('按住 {toss}，右摇杆瞄准车尾，金圈亮时松开', 'Hold {toss}. Aim at the van with the right stick. Release on gold');
    return S.input.aimBy === 'mouse' ? L('光标指向车厢，等车厢亮金圈再点右键', 'Aim at the van. Right-click when the gold ring appears on it') : L('朝车尾走，等车厢亮金圈再按 {throw}。按住能扔更远', 'Walk toward the van. Press {throw} when the gold ring is on it. Hold for range');
  }
  start() { if (!this.on || this.S.api.coach) return; const k = Math.min(this.steps.length - 1, this.seen.tut || 0); this.i = (k === 1 || k === 3 ? k - 1 : k) - 1; this._next(); }
  _next() {
    this.i++; this.tgt = null; this.lastT = 0; const s = this.steps[this.i]; if (!s) { this.on = false; this.S.hud.tut(null); return; }
    this._tell(s);
  }
  /** 把这一步写上去。有的步骤要看情况换说法（扛起来没有、换了鼠标），写成函数的每帧看一眼，变了才重写 */
  _tell(s) {
    const hot = this.S.alarm && s.hot, t = (this._said = typeof s.text === 'function' ? s.text() : s.text); this.S.hud.tut({ n: this.i + 1, total: this.steps.length, title: hot ? hot[0] : s.title, text: keyed(hot ? hot[1] : t) });
  }
  _done(s) { this.seen.tut = Math.max(this.seen.tut || 0, this.i + 1); if (s.learn) this.seen['m_' + s.learn] = this.S.run.no; if (!this.S.api.coach) this.S.hud.tut({}, true); this.S.audio.play('stepdone'); this.doneT = 0.7; }
  update(dt) {
    const S = this.S, live = S.phase === 'play'; let at = null;
    if (S.api.coach?.active && live) { const c = S.api.coach; c.tick(dt); this.mark(c.goal); return; }
    if (this.on && live) {
      const s = this.steps[this.i], last = this.steps.length - 1;
      if (S.alarm && !this.hot) { this.hot = true; this.doneT = 0; this.i = last - 1; this._next(); at = this.steps[last].at(); }
      else if (!S.alarm && S.time < LATE && this.i < last && !(this.doneT > 0) && S.run.cargo.length) { this.i = last - 1; this._next(); at = this.steps[last].at(); } // 没照着教程走也没关系：时间快到了，先教怎么脱身，没学的下一单接着教
      else if (this.doneT > 0) { if ((this.doneT -= dt) <= 0) this._next(); }
      else if (s) {
        if (s.ok()) this._done(s);
        else if ((this.lastT += dt) > 0.6 && s.lost?.()) { this.i -= 2; this._next(); } // 货丢了：回到上一步重新拿
        else { if (typeof s.text === 'function' && !this.hot && s.text() !== this._said) this._tell(s); at = s.at(); if (this.i === last && this.lastT > 9 && !S.alarm) S.hud.tut(null); }
      }
    }
    if (this.early && live && !S.alarm && this.encounter()) return;
    if (S.alarm && !this.rang) { this.rang = true; S.hud.card(null); } if (live && !S.alarm && !this.early && !this.seen.skipCoach) this._cards(); // 铃一响讲解卡就收走，响了也不再弹：逃命的时候没空读，手机竖屏上还压着人；没弹过的不算教过，下一单接着弹
    this.mark(at); S.hud.tick(dt);
  }
  mark(at) {
    const S = this.S; this.goal = at || null; this.mk.visible = !!at;
    if (at) { this.mk.position.set(at.x, 0, at.z); this.cone.position.y = at.y + Math.abs(Math.sin(S.t * 4)) * 0.35; this.cone.rotation.y = S.t * 2.4; this.ring.position.y = 0.05; this.ring.scale.setScalar(1 + ((S.t * 1.1) % 1) * 0.5); this.ring.material.opacity = 0.9 * (1 - ((S.t * 1.1) % 1)); this.ring.visible = true; }
  }
  // 第二、三单只在伸手够得着时讲。停住银行，不扣钟，不拦暂停。
  get canSkip() { return this.on || this.early && (this.hold > 0 || this.lessons < COACH.later); }
  encounter() {
    const S = this.S, c = S.interact.cur;
    if (this.heard && !this.seen.heardPot && this.lessons < COACH.later) {
      const d = this.heard; this.heard = null; this.seen.heardPot = S.run.no;
      return this.point(d,L('听，像王婶家丢的锅！',"Hear that? Sounds like Auntie Wang’s missing wok!"),'intel');
    }
    if (this.lessons >= COACH.later || !c || c.dim || c.busy || S.crack.lock || S.player.held || S.t < this.cool) return false;
    const kind = c.L?.item?.type || c.p?.type || c.kind;
    let m, line;
    switch (kind) {
      case 'trophy': m = 'fragile'; line = L('镇店货一拿就响，冲回车尾','Taking this sounds alarms. Rush to the van!'); break;
      case 'relic': m = 'relic'; line = L('街坊的旧物，送上车还他','Load this keepsake to return it to our neighbors'); break;
      case 'box': m = 'pick'; line = L('按 {action} 开锁，指针到绿区再按','Press {action} to unlock, then press on green'); break;
      case 'case': m = 'glass'; line = L('按住 {action} 悄悄切开展柜','Hold {action} to cut the glass quietly'); break;
      default: return false;
    }
    if (this.seen['m_'+m]) return false;
    this.seen['m_'+m] = S.run.no; return this.point(c,line);
  }
  point(c,line,sound) {
    const S = this.S; this.lessons++; this.hold = COACH.pause; this.cool = S.t+COACH.read;
    this.cue = new Cue(S); this.cue.say(line); this.key = sound ? null : 'action'; this.action = c.mode === 'tap' ? 'tap' : 'hold'; this.device = S.input.device;
    S.ui.root.classList.add('mini-teach'); this.cue.demo(this.key,this.action);
    this.mark({x:c.x,z:c.z,y:c.y || COACH.height,ic:sound || c.ic}); S.audio.play('open',{vol:.5}); return true;
  }
  wait(dt) {
    if ((this.hold -= dt) <= 0) { this.clear(); return; }
    if (this.device !== this.S.input.device) { this.device = this.S.input.device; this.cue.demo(this.key,this.action); }
  }
  clear() { if (!this.cue) return; this.hold = 0; this.cue.close(); this.cue = null; this.S.ui.root.classList.remove('mini-teach'); this.mark(null); }
  skip() {
    this.clear(); this.early = this.on = false; this.mark(null); this.S.hud.tut(null); this.S.hud.card(null);
    this.seen.skipCoach = this.seen.heist = this.seen.escape = this.seen.parcel = this.S.run.no; this.S.state.touch();
  }
  /** 首次靠近某种货物：弹一张讲解卡 */
  _cards() { const c = this.S.interact.cur, m = c && !c.busy && !c.p?.free && !LOOT[c.L?.item.type]?.free && METHOD_OF[c.kind]; /* 不值钱的东西（free）不怕磕碰，那张卡说的不是它 */ if (!m || (this.on && TAUGHT.has(m)) || this.seen['m_' + m] || this.cool > this.S.t) return; this.seen['m_' + m] = this.S.run.no; this.cool = this.S.t + 5; this.S.hud.card(m); this.S.audio.play('open', { vol: 0.5 }); }
  /** 行动结束。away：带着货成功开走 */
  finish(away) { if (this.on && away && (this.S.run.count.cash || 0) > 0) this.seen.heist = this.S.run.no; }
}
