// 招牌「一口气」（高）：从开始摞起、一根没掉，抱着八件以上走进装货区，这一塔全部多卖六成。塌过一次就作废；放下再抱起重新算一座塔，不作废。
// 加多少在 price.js 里算，这里只认定哪几件是“这一塔”，写 c.m.breath。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { PRICE, SIGN } from '../../../data/tune.js';
import { Badge } from './badge.js';

const K = SIGN.breath, PCT = Math.round(PRICE.breath * 100), _a = new THREE.Vector3();

export default class Breath extends Badge {
  static order = 500;
  constructor(S) { super(S, 'high'); this.ok = true; this.set8 = new Set(); this.cnt = 0; this.in = false; this.said = false; this.n = { trips: 0, best: 0 }; S.bus.on('tower:start', () => { this.ok = true; this.said = false; }); S.bus.on('tower:drop', () => this._fell()); }
  _fell() { if (this.cnt >= 4 && this.ok) this.S.floatP(L('一口气断了', 'Streak broken'), 'info', 0.9); this.ok = false; this.set8.clear(); this.kick('no'); }
  loaded(c) { if (!c.m.hoop && !c.trophy && this.set8.has(c.item)) c.m.breath = true; }
  update(dt) {
    super.update(dt); const S = this.S, h = S.player.held, bars = h?.kind === 'stack' ? h.bars : h?.tower, tower = !!bars?.length, n = tower ? bars.length + (h.top ? 1 : 0) : 0, zone = !!S.van.inZone(S.player.pos.x, S.player.pos.z);
    if (!zone) { this.in = false; if (n !== this.cnt) { this.cnt = n; this.set8.clear(); if (this.ok && n >= K.need) { for (const b of bars) this.set8.add(b.it); if (h.top) this.set8.add(h.top.item); } super.set(n && this.ok ? `${n}/${K.need}` : ''); this.ring(this.ok ? Math.min(1, n / K.need) : 0); if (n === K.need && this.ok && !this.said) { this.said = true; this.kick('pop'); S.audio.play('stepdone', { rate: 1.2 }); } } return; }
    if (this.in) { if (!tower) { this.cnt = 0; super.set(''); this.ring(0); } return; } this.in = true; if (!this.set8.size || !tower) return; // 踏进装货区那一刻定下来，边卸边少不算数
    const all = this.set8.size; this.n.trips++; this.n.best = Math.max(this.n.best, all); this.kick('stamp'); S.fx.emit('star', _a.set(S.player.pos.x, 0.3, S.player.pos.z), 20, { speed: 3, up: 3.5 }); S.audio.play('bigwin');
    S.floatP(L(`一口气！+${PCT}%`, `One trip! +${PCT}%`), 'gold', 1.35); if (all >= K.party) { S.fx.emit('confetti', _a.setY(2.2), 60, { speed: 6, up: 6 }); S.audio.play('crowd'); S.engine.shake(0.2); }
  }
}
