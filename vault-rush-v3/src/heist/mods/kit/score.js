// 记分牌：连着投进车，一个比一个值钱。连中第 n 次写进 c.m.chain，加多少由 price.js 算（每次 6%，最多三成）；蹦床弹进来的一次算两次。
// 清零：瞄着车厢扔、没进。不清零：砸中保安、扔进没探的门、镇店货往前抛。走着送进车的不加也不清。
import { L } from '../../../i18n.js';
import { KIT } from '../../../data/tune.js';
import { scoreboard, scoreDigit } from '../../../art/kitWorld.js';
import { scorePin, wear } from '../../../art/kitHero.js';
import { onRoof } from './shot.js';

const pct = (n) => Math.round(Math.min(KIT.score.max, KIT.score.step * (n - 1)) * 100);
const CALL = { 2: L('二连中', '2 in a row'), 3: L('三连中', '3 in a row'), 4: L('四连中', '4 in a row'), 5: L('五连中', '5 in a row') };

export default class Score {
  static order = 430;
  constructor(S) {
    this.S = S; this.n = 0; this.best = 0; this.flip = 0; this.shown = 0; this.pack = null;
    S.bus.on('loaded', (c) => this._count(c)); S.bus.on('miss', () => this._miss());
  }
  build() {
    const S = this.S, o = (this.o = scoreboard()); onRoof(S, o, 0.2, 0.5); wear(S.player.ch, 'chest', scorePin(), { x: 0.09, y: 0.12, z: S.run.kit.has.uniform ? 0.235 : 0.2, rx: -0.12 });
    S.warm.push(o); for (let i = 0; i < 10; i++) scoreDigit(i); // 十张数字牌先造好，翻牌时只换几何体
  }
  hud() { this.chip = this.S.hud.chip({ icon: 'score', text: '0', at: 'tl' }); this.chip.on(false); }
  /** 问价时就把“会是第几次”写上；真装上车了才记数（装不下的不算）。同一包里的几件（opt.pack）算同一投 */
  loaded(c, opt) {
    if (!c.m.hoop || c.trophy) return; const pack = opt?.pack ?? null; c.pack = pack; c.hit = pack && pack === this.pack ? 0 : opt?.bounce ? KIT.score.bounce : 1; c.m.chain = this.n + c.hit;
  }
  _count(c) { if (!c.m.hoop || c.trophy || !c.hit) return; this.n += c.hit; this.pack = c.pack; this._in(); }
  _in() {
    const S = this.S, n = this.n; if (n < 1 || n === this.shown) return; if (n > this.best) this.best = n; this.flip = 1; this.chip.set(`${n}`); this.chip.on(n > 1); this.chip.kick('pop'); S.audio.play('flip', { rate: 1 + Math.min(0.5, n * 0.05) });
    if (n >= 2) S.floatV(`${CALL[n] || L(`${n} 连中`, `${n} in a row`)} +${pct(n)}%`, 'gold', Math.min(1.5, 1 + n * 0.07)); if (n >= 6 && this.shown < 6) { S.audio.play('airhorn'); S.engine.shake(0.15); }
    this.shown = n;
  }
  _miss() { const S = this.S; if (!this.n) return; this.n = this.shown = 0; this.pack = null; this.flip = 1; this.chip.set('0'); this.chip.on(false); this.chip.kick('no'); S.floatP(L('差一点点……', 'So close…'), 'info', 0.95); S.audio.play('flip', { rate: 0.7 }); }
  /** 投出去砸中了保安（l.left 用光了）：没进车也不算投偏 */
  landed(l) { if (l.aimed && l.left <= 0) l.aimed = false; }
  update(dt) {
    if (this.flip <= 0) return; const was = this.flip; this.flip = Math.max(0, this.flip - dt * 5); if (was > 0.5 && this.flip <= 0.5) this.o.userData.set(this.n); // 翻到侧面看不见的那一刻换数字
    for (const c of this.o.userData.cards) c.rotation.x = Math.sin(this.flip * Math.PI) * 1.5;
  }
}
