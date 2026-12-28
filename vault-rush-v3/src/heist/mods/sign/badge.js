// 招牌圆章（没有默认导出，不算插件）：进场盖一次戳、亮出招牌名，几秒后只留图标；倒数的画在圆章外圈。放左上角，和血、委托排在一起：左下角是摇杆和按键说明的地方。八块招牌都用它。
import { SCHOOLS } from '../../../data/kit.js';
import './sign.css';

/** col 哪一派：fly high loud…。text() 平时写什么，不给就只有图标 */
export class Badge {
  constructor(S, col) { this.S = S; this.col = col; this.D = SCHOOLS[col]; this.t = 0; this.text = ''; this.told = false; }
  hud() { this.chip = this.S.hud.chip({ icon: 'sch_' + this.col, at: 'tl', cls: '.sg' }); this.chip.el.style.setProperty('--sg', this.D.hue); this.chip.el.title = `${this.D.mark}`; this.chip.set(''); }
  /** 开始那一下：几块招牌错开盖 */
  start() { const S = this.S, i = S.run.kit.signs.indexOf(this.col); this.wait = 0.5 + Math.max(0, i) * 0.45; }
  set(v) { v = String(v); if (v === this.text) return; this.text = v; if (!(this.t > 0)) this.chip?.set(v); }
  kick(n) { this.chip?.kick(n); }
  /** 外圈剩几成；0 = 不画 */
  ring(k) { k = Math.round(k * 50) / 50; if (k === this.k) return; this.k = k; const e = this.chip?.el; if (!e) return; e.classList.toggle('hot', k > 0); e.style.setProperty('--k', k); }
  update(dt) {
    if (this.wait > 0 && (this.wait -= dt) <= 0) { this.t = 3.2; this.chip.set(`${this.D.mark}`); this.chip.kick('stamp'); this.S.audio.play('stampseal', { vol: 0.8 }); this.S.bus.emit('sign:on', { col: this.col }); }
    if (this.t > 0 && (this.t -= dt) <= 0) this.chip.set(this.text);
  }
}
