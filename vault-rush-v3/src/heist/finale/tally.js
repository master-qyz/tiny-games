// 点灯那晚：左上挂一枚小章，今晚这盏灯要什么、数到几了，一眼看得到；开走那一刻把账写进 run.tally，亮没亮由结算按 lampOk 定。
// 做不到了只把小章变灰、说一句，不拦人、不扣钱：货照样能搬走，这盏灯下回目标低一档。
import { L } from '../../i18n.js';
import { LAMPS, lampGoal, lampOk, lampText } from '../../data/lamps.js';
import { lampSvg } from '../../street/lampart.js';
import { Count } from './count.js';

const pct = (v) => Math.floor(v * 100 + 1e-6) + '%', /* 往下取：还差一点的时候别写成“30%/30%” */ OUT = L('这盏灯今晚点不亮了，货照样带走', 'No lamp tonight. The loot is still yours');
/** 小章上那几个字，和是不是已经做不到了。t = 眼下的账，n = 今天的目标，S 拿来看铃响没响、手里抱着什么 */
export const SAYS = {
  fly: (t, n) => ({ text: L(`投进 ${t.hoops}/${n}`, `Tossed ${t.hoops}/${n}`) }),
  high: (t, n, S, C) => ({ text: C.cur && t.stack < n ? L(`抱着 ${C.cur}/${n} 根`, `Holding ${C.cur}/${n}`) : L(`最高一塔 ${t.stack}/${n}`, `Best tower ${t.stack}/${n}`) }),
  loud: (t, n, S) => (t.pre3 < n ? { bad: S.alarm, text: S.alarm ? L('铃先响了', 'The bell rang first') : L(`巨响 ${t.pre3}/${n}`, `Bangs ${t.pre3}/${n}`) } : { text: t.jack ? L('镇店货上车了', 'Showpiece is in') : L('够响了，拿镇店货', 'Loud enough. Get the Showpiece') }),
  risk: (t, n) => ({ bad: t.leave > LAMPS.risk.max.leave, text: t.leave > LAMPS.risk.max.leave ? L('过了四十秒', 'Over forty seconds') : L(`扑空 ${t.dodges}/${n}`, `Dodged ${t.dodges}/${n}`) }),
  hush: (t, n) => ({ bad: t.big3 > 0 || t.seen > n, text: t.big3 ? L('出了巨响', 'Too loud') : t.seen > n ? L('被看见了', 'They saw you') : !t.swap ? L('换下镇店货', 'Swap the Showpiece') : t.jack ? L('镇店货上车了', 'Showpiece is in') : L('把镇店货装上车', 'Load the Showpiece') }),
  fine: (t, n) => ({ text: L(`${t.pcs}/${LAMPS.fine.max.pcs} 件，值 ${pct(t.rich)}/${pct(n)}`, `${t.pcs}/${LAMPS.fine.max.pcs} pcs, worth ${pct(t.rich)}/${pct(n)}`) }),
  heavy: (t, n, S, C, dim) => { const got = t.bigs - (dim < 2 ? t.side : 0); return { text: L(`大件 ${got}/${n}`, `Big items ${got}/${n}`) }; },
  crew: (t, n) => ({ text: L(`伙计搬了 ${t.crewPcs}/${n}`, `Crew loaded ${t.crewPcs}/${n}`) }),
  casino: (t, n) => ({ text: (t.fed || 0) < n ? L(`喂了 ${t.fed || 0}/${n} 只`, `Fed ${t.fed || 0}/${n}`) : t.tokens ? L('金虎币上车了', 'Tiger Coins are in') : L('带上金虎币走', 'Now load some Tiger Coins') }),
  mansion: (t, n) => ({ bad: !t.asleep || t.butler > n, text: !t.asleep ? L('他醒了', 'He woke up') : t.butler > n ? L('管家看见了', 'The butler saw you') : t.nest5 ? L('到手了，悄悄走', 'Got it. Tiptoe out') : L('拿最里面那只套娃', 'Get the last nesting safe') }),
  mint: (t, n) => ({ text: L(`按停 ${t.stops}/${n} 卷`, `Stopped ${t.stops}/${n}`) }),
  port: (t, n) => ({ text: L(`吊上车 ${t.crates}/${n} 只`, `Craned in ${t.crates}/${n}`) }),
};

export default class Tally {
  static order = 860; // 排在特殊地点（它们的账先记好）和委托小章后面
  constructor(S) {
    this.S = S; this.lamp = S.run.plan.lamp; this.D = LAMPS[this.lamp]; this.dim = S.state?.d?.story.lampDim?.[this.lamp] || 0; this.n = lampGoal(this.lamp, this.dim); this.C = new Count(S); this.wait = 0; this.told = null; this.met = false; this.lost = false;
    S.bus.on('hoop', () => this.kick('pop')); S.bus.on('tiger:fed', () => this.kick('pop'));
  }
  build() { const m = this.D?.max?.pcs; if (m) this.S.van.maxPieces = m; } // 只许十二件的那盏：车上满了就替他换掉最不值钱的，不让人手滑多装一件
  hud() { if (!this.D) return; const c = (this.chip = this.S.hud.chip({ icon: 'star', at: 'tl', cls: '.jb' })); const i = c.el.firstElementChild; i.innerHTML = lampSvg(this.lamp); if (i.style) i.style.cssText = 'width:32px;height:40px;margin:-6px 0 -6px -4px'; /* 图标换成这盏灯，比小章高一截 */ c.el.title = this.D.name; this._show(); }
  start() { if (!this.D) return; this.S.ui.toast(`${this.D.name}${L('：', ': ')}${lampText(this.lamp, this.dim)}`, 'gold', 4200); this.kick('stamp'); }
  kick(n) { this.chip?.kick(n); }
  update(dt) { if (this.S.phase !== 'play') return; this.C.tick(dt); if ((this.wait -= dt) <= 0) { this.wait = .2; this._show(); } }
  /** ok 真 = 现在开走就亮；假 = 今晚没指望了；null = 还差点 */
  state() { const t = this.C.read(), s = SAYS[this.lamp](t, this.n, this.S, this.C, this.dim), ok = lampOk(this.lamp, t, this.dim); return { t, ok: ok ? true : s.bad ? false : null, text: s.text }; }
  _show() {
    if (!this.chip) return; const S = this.S, s = this.state(); if (s.text !== this.told) { this.told = s.text; this.chip.set(s.text); } const c = this.chip.el.classList; c.toggle('good', s.ok === true); c.toggle('off', s.ok === false);
    if (s.ok === true && !this.met) { this.met = true; this.kick('stamp'); S.audio.play('stampseal', { vol: .8 }); if (this.t0) S.floatP(L('够了！开回老街灯就亮', "That's it! Get home and it lights up"), 'gold', 1.15); } else if (s.ok !== true) this.met = false;
    if (s.ok === false && !this.lost) { this.lost = true; this.kick('no'); S.ui.toast(OUT, 'info', 2600); } this.t0 = 1;
  }
  /** 上车前提一句：现在走，灯不亮 */
  prompt(t) { if (t.kind === 'leave' && t.rd && !t.sub && this.D && !this.lost && !this.met) t.sub = L('灯还差一点', 'Not enough for the lamp yet'); }
  leave() { this.S.run.tally = this.C.read(); this._show(); }
}
