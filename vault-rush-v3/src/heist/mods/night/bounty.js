// 五条委托：就跑两趟、最多十二件、四十秒内走人、不出一声大响、铃响后再装一趟。只管数和提示；写 run.jobOk，钱由结算付（回到老街才付）。
// 没做到不扣钱、不响丧气音，图标变灰。别人要看进度走 S.api.kit.bounty() → { id, ok: 真|假|null 还没定, text }。
import { h, money } from '../../../core/util.js';
import { L } from '../../../i18n.js';
import { DEAL } from '../../../data/tune.js';
import { BOUNTIES } from '../../../data/deals.js';
import { floorOf } from '../../../game/night.js';
import './bounty.css';

const ONE = Math.round;

export default class Bounty {
  static order = 800;
  constructor(S) {
    const run = S.run, id = run.night.bounty; this.S = S; this.kind = id; this.t = 0; this.fail = false; this.done = null; this.trips = 0; this.after = new WeakSet(); this.sum = 0; this.warned = 0; this.soft = false; this.met = false;
    this.floor = floorOf(run.night, run.ch); this.more = id === 'encore' ? this.floor : 0; /* 铃后那一趟自己就是门槛 */ if (S.api.kit) S.api.kit.bounty = () => this.state();
    const on = { // 每条只听自己要的
      twotrips: () => S.bus.on('trip', (n) => { this.trips = n; if (n > DEAL.trips) this._fail(L('第三趟了，委托没成', "Third trip. The job's off")); else this._show(); }),
      silent: () => { S.bus.on('noise', (n) => { if (n.kind === 'bell') this.soft = !!n.soft; else if (n.lv >= 3) this._fail(L('太响了，委托没成', "Too loud. The job's off")); }); S.bus.on('alarm', (e) => { if (e.cause !== 'clock' && !this.soft) this._fail(L('铃响了，委托没成', "The bell rang. The job's off")); }); },
      encore: () => { S.bus.on('alarm', () => this._show()); S.bus.on('took', (it, by) => { if (S.alarm && by === 'me' && it.type !== 'trophy') this.after.add(it); }); S.bus.on('loaded', (c) => { if (c.by === 'me' && this.after.has(c.item)) { this.sum += c.value; this._show(); } }); },
    };
    on[id]?.();
  }
  build() { if (this.kind === 'twelve') this.S.van.maxPieces = DEAL.pieces; }
  hud() { const D = BOUNTIES[this.kind]; this.chip = this.S.hud.chip({ icon: D.ic, at: 'tl', cls: '.jb' }); this.bar = h('i.jb-bar'); this.chip.el.append(this.bar); this.chip.el.title = L(...D.name); this.bar.hidden = this.kind !== 'forty'; this._show(); }
  start() { const D = BOUNTIES[this.kind]; this.S.ui.toast(L(`委托：${D.rule[0]}`, `Job: ${D.rule[1]}`), 'gold', 3200); this.chip?.kick('stamp'); }

  // ---------------------------------------------------------------- 进度
  get value() { return this.S.van.value; }
  /** 条件本身够不够（不看门槛） */
  _cond() { return !this.fail && (this.kind === 'twelve' ? this.S.van.pieces <= DEAL.pieces : this.kind === 'encore' ? this.sum >= this.more : true); }
  _text() {
    const S = this.S; switch (this.kind) {
      case 'twotrips': return L(`第 ${Math.min(DEAL.trips, Math.max(1, this.trips))} 趟 / ${DEAL.trips}`, `Trip ${Math.min(DEAL.trips, Math.max(1, this.trips))} / ${DEAL.trips}`);
      case 'twelve': return L(`${ONE(S.van.pieces * 10) / 10}/${DEAL.pieces} 件`, `${ONE(S.van.pieces * 10) / 10}/${DEAL.pieces}`);
      case 'forty': return L(`${Math.max(0, Math.ceil(DEAL.rush - this.t))} 秒`, `${Math.max(0, Math.ceil(DEAL.rush - this.t))}s`);
      case 'silent': return L('别出大响', 'Keep it down');
      default: return !S.alarm ? L('等铃响', 'Wait for the bell') : this.sum >= this.more ? L('够了，走！', 'Enough. Go!') : L(`再装 ${money(this.more - this.sum,true)}`, `Load ${money(this.more - this.sum,true)} more`);
    }
  }
  /** ok：真 = 已经做成或眼下开走就成，假 = 黄了，null = 还差点 */
  state() { return { id: this.kind, ok: this.done ?? (this.fail ? false : this._cond() && this.value >= this.floor ? true : null), text: this.fail ? L('没成', 'Missed') : this._text() }; }
  _show() {
    const c = this.chip; if (!c) return; const s = this.state(); if (this.told !== s.text) { this.told = s.text; c.set(s.text); } const good = s.ok === true;
    if (good !== this.met) { this.met = good; c.el.classList.toggle('good', good); if (good) { c.kick('stamp'); this.S.audio.play('stampseal', { vol: 0.6 }); } } c.el.classList.toggle('off', s.ok === false);
  }
  _fail(why) { if (this.fail || this.done !== null) return; this.fail = true; this._show(); this.chip?.kick('no'); this.S.floatP(why, 'info', 0.95); this.S.bus.emit('bounty', { id: this.kind, ok: false }); }

  update(dt) {
    const S = this.S, P = S.player; if (S.phase !== 'play') return; this.t += dt; if (this.fail) return;
    if (this.kind === 'forty') { const left = DEAL.rush - this.t, k = Math.max(0, left / DEAL.rush); this.bar.style.transform = `scaleX(${k.toFixed(3)})`; this.bar.classList.toggle('hot', left < 10); if (left <= 10 && !this.warned) { this.warned = 1; S.audio.play('ticktock'); S.floatP(L('还有十秒！', 'Ten seconds!'), 'bad', 1.1); } if (left <= 0) return this._fail(L('四十秒过了', 'Time is up')); }
    if (this.kind === 'twotrips' && this.trips >= DEAL.trips && S.van.away) { // 要开始第三趟了：走近车尾先提醒一声
      const near = S.van.inZone(P.pos.x, P.pos.z, 1.6) && (P.held || P.bag.length); if (near && !this.near) { this.near = true; S.floatP(L('再装就是第三趟了', "That'd be trip three"), 'bad', 1.1); S.audio.play('deny', { vol: 0.6 }); this.chip.kick('no'); } else if (!near) this.near = false;
    }
    if ((this.tick = (this.tick || 0) - dt) <= 0) { this.tick = 0.2; this._show(); }
  }
  /** 上车前告诉他还差多少 */
  prompt(t) { if (t.kind !== 'leave' || !t.rd || this.fail || !this._cond()) return; const need = this.floor - this.value; if (need > 0) t.sub = L(`委托还差 ${money(need,true)}`, `The job needs ${money(need,true)} more`); }
  leave(ok) {
    if (this.done !== null) return; const y = ok !== false && this._cond() && this.value >= this.floor; if (ok !== false && !y && this._cond()) this.S.ui.toast(L('委托没成：带得太少了', 'Job missed. Not enough in the van'), 'info', 2200); this.done = y; this.S.run.jobOk = y; this._show(); if (!this.fail) this.S.bus.emit('bounty', { id: this.kind, ok: y });
  }
}
