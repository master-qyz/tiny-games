// 人派招牌「一条心」：伙计谁都不怕，保安从身边过照搬不误，手脚快两成；头上都扎同一条带子。黑客、车神凑格子，但不下车。
// 不怕、快两成都是 heist/crew.js 认的两个数（brave、S.mult 的 crew），这里只管开、头带、和冲保安吐舌头。
import { L } from '../../../i18n.js';
import { MATE } from '../../../data/tune.js';
import { suitFace } from '../../../art/characterCast.js';
import { BAND, headBand } from '../../../art/kitCrew.js';
import { wear } from '../../../art/kitHero.js';
import { Badge } from './badge.js';

const TEASE = [L('略略略～', 'Nyah nyah!'), L('不怕你！', 'Not scared!'), L('借过借过！', 'Mind your back!'), L('大哥辛苦了！', 'Long shift, huh?')], AGAIN = 5; // 每个伙计隔几秒才再说一句

export default class United extends Badge {
  constructor(S) { super(S, 'crew'); this.n = { tease: 0 }; this.k = 0; this.look = 0; this.teaseT = -9; }
  build() { const S = this.S, C = S.api.crew; C.brave = true; S.mult.set('crew', 'united', MATE.united); this.next = new Map(); for (const w of C.list) { const [y, a, b, c, fit] = suitFace(w.ch.kind)?.united || BAND[w.id] || BAND.rabbit; wear(w.ch, 'head', headBand(), { y, ...fit }).scale.set(a, b, c); } }
  start() { super.start(); this.shout = this.wait + 0.5; }
  update(dt) {
    super.update(dt); const S = this.S, C = S.api.crew; if (this.shout > 0 && (this.shout -= dt) <= 0) this._cheer();
    if (S.phase !== 'play' || (this.look -= dt) > 0) return; this.look = 0.2;
    for (const w of C.list) { if (w.in || w.fall > 0 || w.state === 'hug' || S.t - this.teaseT < 1.2 || S.t - w.said < 1.8 || S.t < (this.next.get(w) || 0) || !S.guards.near(w.x, w.z, MATE.scareR)) continue; this.next.set(w, S.t + AGAIN); this.teaseT = S.t; S.crew.float(w, TEASE[this.k++ % TEASE.length], 0.85); C.hop(w); this.kick('pop'); this.n.tease++; }
  }
  /** 开场齐声一嗓子，一个接一个蹦 */
  _cheer() { const S = this.S, C = S.api.crew, up = C.list.filter((w) => !w.in); if (!up.length) return; for (const w of up) C.hop(w); S.crew.float(up.find((w) => !(S.t - w.said < 1.8)) || up[0], L('都听老大的！', 'You heard the boss!'), 1.05); S.audio.play('crowd', { vol: 0.3, rate: 1.2 }); }
}
