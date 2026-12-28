// 同款红帽衫：副驾驶的伙计穿得和你一样。每来一波保安（头一波也算），先追他 6 秒：他撒手扔下货，绕着圈跑，跑完蹲着喘两秒。被追上只是绊一跤。
// 黑客、车神平时不下车，坐副驾驶的话从车尾蹦出来跑一圈再钻回去。守出口的不上当。
import { L } from '../../../i18n.js';
import { KIT } from '../../../data/tune.js';
import { redHood, redHoodie, wear } from '../../../art/kitHero.js';

const K = KIT.hoodie;

export default class Hoodie {
  static order = 430;
  constructor(S) { this.S = S; this.wave = 0; this.end = 0; this.w = null; this.say = 0; this.n = { runs: 0, fooled: 0 }; }
  build() {
    const S = this.S, C = S.api.crew, s = S.run.kit.crew.find((c) => c.seat); if (!s || !C) return; this.w = C.list.find((w) => w.id === s.id) || C.guest(s.id, s.lv);
    const ch = this.w.ch; for (const [bone, m] of [['head', redHood()], ['chest', redHoodie()]]) wear(ch, bone, m); if (this.w.guest) S.warm.push(ch.root);
  }
  hud() { this.chip = this.S.hud.chip({ icon: 'hoodie', at: 'tl', cls: '.sm' }); this.chip.set(this.w ? '' : L('副驾驶还空着', 'Nobody rides shotgun')); }
  /** 新进门的：这一波头一个把他叫起来，后面的跟着追剩下的几秒 */
  guard(g, what) {
    if (what !== 'enter' || !this.w || g.extra || g.post || g.kind === 'dog') return; const S = this.S;
    if (g.wave !== this.wave) { this.wave = g.wave; const w = S.api.crew.decoy(this.w, K.sec); if (!w) return; this.end = S.t + K.sec; this.say = 0.35; this.n.runs++; S.audio.play('panic'); this.chip.kick('pop'); }
    const left = this.end - S.t; if (left > 0.5) { S.guards.lure({ who: this.w, sec: left, filter: (q) => q === g }); this.n.fooled++; }
  }
  update(dt) {
    const S = this.S, w = this.w; if (this.say > 0 && (this.say -= dt) <= 0) S.crew.float(w, L('我才是他！', "I'm the cat!"), 1.05);
    const n = Math.max(0, Math.ceil(this.end - S.t)); if (n !== this.left) { this.left = n; this.chip?.set(n ? `${n}` : ''); }
  }
}
