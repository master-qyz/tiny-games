// 第一单的六步教学（信用社固定那副牌才装）：扫钞票 → 送上车 → 看看里头 → 叠金条 → 扔进去 → 见好就收。
// 箭头、地上的圈、票签、“还剩 20 秒就直接教怎么走”都是 heist/tutorial.js 的，这里只换掉它的步骤表，不另起一套。学到第几步也还是它记在 seen.tut：
// 号码不用换算，中途退出、下一单由它自己那张老表接着教时，接上的正好是没学的那一样（3 看里头 → 它的叠金条，4 叠完 → 它的抛钱袋）。
// 另管一件事：第一单一定得手。保安扑到只是放下手里的货、原地转一圈，不计挣脱次数
import { L } from '../../../i18n.js';

const SPIN = 0.7, REST = 2.2, TALL = 3; // 转一圈几秒、扑空的保安坐几秒、摞几根算学会

export default class FirstDay {
  static order = 1100;
  constructor(S) {
    this.S = S; this.spin = 0; this.opened = false; this.tall = 0; this.hoops = 0; const C = this;
    S.bus.on('room:open', () => { this.opened = true; }); S.bus.on('hoop', () => this.hoops++); S.mods.provide('coach', { get step() { const T = S.tut; return T?.on ? T.i + 1 : 0; }, get tall() { return C.tall; } });
  }
  /** 引导紧跟在 S.tut.start() 之后叫到这里：换上自己的六步，从没学完的那步开始 */
  start() { const T = this.S.tut, k = Math.min(5, T.seen.tut || 0); T.on = true; T.hot = false; T.steps = this._steps(T); T.i = (k === 1 ? 0 : k) - 1; T._next(); }

  /** 还盖着、最近的那间房的门口。没有盖着的房（没装探图、老图）就是没有 */
  _door() {
    const S = this.S, P = S.player.pos; let b = null, bd = 1e9; for (const r of S.areas?.rooms || []) if (r.lid && r.hid && !r.go) for (const d of r.doors) { if (d.kind === 'arch' || d.state === 'locked') continue; const w = (d.kind === 'round' ? -6 : 0) + Math.hypot(d.x - P.x, d.z - P.z); if (w < bd) { bd = w; b = d; } }
    return b;
  }
  _steps(T) {
    const S = this.S, P = S.player, n = S.run.count, v = S.grid.van, D = v.door, loose = (k) => S.items.loose.filter((l) => l.type === k && l.rest), shelf = (k) => S.level.shelves.filter((s) => s.type === k && s.n > 0);
    const at = (list, y, ic) => { const o = T._lock(list); return o && { x: o.x, z: o.z, y, ic }; }, dock = () => ({ x: v.x, z: v.rear + 1.3, y: 1.6, ic: 'tab_van', dock: true }), need = () => Math.min(TALL, P.st.stackMax), loaded = () => P.held?.kind === 'stack' && P.held.bars.length >= need();
    return [
      { title: L('扫钞票', 'Grab the cash'), text: L('走到绿色钞票架前，按住 {action}', 'Walk up to the green rack and hold {action}'), learn: 'bag', ok: () => P.bag.length >= 10 || P.bagSlots > P.bagCap - 0.3 || (n.cash || 0) > 0, at: () => { const R = shelf('cash'), K = R.filter((s) => s.kind === 'cash'); return at(K.length ? K : R, 2.6, 'bag'); } },
      { title: L('送上车', 'Load the van'), text: L('回到车尾黄色的圈里，自动卸货', 'Step into the yellow ring behind the van'), at: dock, ok: () => (n.cash || 0) > 0, lost: () => !P.bag.length && !n.cash },
      { title: L('看看里头', 'Take a peek'), text: L('那间盖着蓝图。走到门口就翻开', 'That room is covered. Walk up to the door'), at: () => { const d = this._door(); return d && { x: d.x - d.nx * 1.2, z: d.z - d.nz * 1.2, y: 2.6, ic: 'intel' }; }, ok: () => this.opened || !this._door() },
      { title: L('叠金条', 'Stack the gold'), text: () => (loaded() ? L('够了，松开 {action}，抱稳金条走回车尾黄圈', 'Release {action}. Carry the bars to the yellow zone behind the van') : L(`按住 {action} 摞够 ${need()} 根金条，越高越晃`, `Hold {action} to stack ${need()} bars. Taller stacks wobble more`)), learn: 'stack', at: () => (loaded() ? dock() : at(loose('gold').length ? loose('gold') : shelf('gold'), 2, 'stack')), ok: () => (n.gold || 0) > 0 && (this.tall >= need() || n.gold >= TALL) },
      { title: L('扔进去', 'Toss it in'), text: () => T.tossText(), learn: 'toss', at: () => (P.held?.kind === 'sack' ? dock() : at(loose('coin'), 1.7, 'toss')), ok: () => this.hoops > 0 || T.thrown > 1 },
      { title: L('见好就收', "Quit while you're ahead"), text: L('去驾驶座旁按住 {action:tab_van} 上车，想再贪一趟也行', "Hold {action:tab_van} at the driver's door. Or squeeze in one more run"), hot: [L('快上车！', 'Get in the van!'), L('保安来了，去驾驶座旁按住 {action:tab_van} 开走', "Guards are here. Hold {action:tab_van} at the driver's door and go")], at: () => ({ x: D.x, z: D.z, y: 2.6, ic: 'tab_van' }), ok: () => false },
    ];
  }

  update(dt) {
    const S = this.S, P = S.player; if (P.held?.kind === 'stack') this.tall = Math.max(this.tall, P.held.bars.length);
    if (this.spin > 0) { this.spin -= dt; P.yaw += (dt * Math.PI * 2) / SPIN; P.ch.root.rotation.y = P.yaw; if (this.spin <= 0 && P.busy === this.lock) P.busy = null; }
  }
  /** 扑到了：货放在脚边，人转一圈，保安自己摔坐下。不记被抓，也不扣命 */
  caught(g) {
    const S = this.S, P = S.player, l = Math.hypot(g.x - P.pos.x, g.z - P.pos.z) || 1; S.cancelBusy(); if (P.held) S.carry.release();
    this.spin = SPIN; P.vx = P.vz = 0; P.inv = Math.max(P.inv, 2.4); P.busy = this.lock = { lock: true, action: 'none' }; S.guards.down(g, REST, 'free', ((g.x - P.pos.x) / l) * 3, ((g.z - P.pos.z) / l) * 3, 1.6);
    S.audio.play('coachspin'); S.engine.shake(0.25); S.fx.emit('star', { x: P.pos.x, y: 1.9, z: P.pos.z }, 8, { speed: 1.6, up: 1.6 }); S.floatP(P.bag.length || S.run.cargo.length ? L('转晕了！快上车', 'Whoa! Get to the van') : L('转晕了！', 'Whoa!'), 'info', 1.1); return true;
  }
}
