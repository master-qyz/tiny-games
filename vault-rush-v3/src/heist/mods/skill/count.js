// 每一单都装：登记 S.api.kit 和 S.api.crew（带了什么、亮着哪几块招牌、伙计怎么叫），数手艺的次数。
// 加高托盘没有自己的插件（层数和稳当在 game/kit.js 里改数），它的样子、镜头拉远、叠到整十层的那一声也在这里。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { KIT } from '../../../data/tune.js';
import { LOOT } from '../../../data/loot.js';
import { towerTray } from '../../../art/kitWorld.js';
import { onBody } from '../../../art/kitHero.js';
import { ToyBatch } from '../../batch.js';
import { FRONT } from '../../items.js';

const _a = new THREE.Vector3(), BIG = new Set(['push', 'winch']), PAPER = new Set(['till', 'rack', 'cart', 'shelf']);
const TALL = { 10: L('叠到 10 层了', 'Ten high'), 20: L('叠到 20 层了', 'Twenty high'), 30: L('叠到 30 层了', 'Thirty high') };

export default class Count {
  static order = 90; // 排在最前：别的插件一造出来就能问 S.api.kit
  constructor(S) {
    this.S = S; const K = S.run.kit, m = S.run.moves, used = {}, seen = new WeakSet(); this.tray = null; this.told = 0; this.far = false;
    /** has 带没带这件 · sign 这一派的招牌亮没亮 · lv 这个伙计几级（没来 = 0）· used 各样按过几次 · bounty() 委托做得怎样（委托插件来接，没接 = null） */
    S.mods.provide('kit', { has: (id) => !!K.has[id], sign: (c) => K.signs.includes(c), lv: (id) => K.crew.find((c) => c.id === id)?.lv ?? 0, used, bounty: () => null });
    S.mods.provide('crew', S.crew.api());
    S.bus.on('tool', (id) => { used[id] = (used[id] || 0) + 1; });
    S.bus.on('took', (it, by) => { if (by !== 'me' || seen.has(it)) return; seen.add(it); /* 掉了再捡起来的不重复数 */ if (it.type === 'cash' && PAPER.has(it.from?.kind)) m.scoop += it.n; else if (it.type === 'gold') m.stack++; });
    S.bus.on('box', (e) => { if (e.by === 'me') m.box++; }); S.bus.on('hoop', () => m.hoop++); S.bus.on('loaded', (c) => { if (c.by === 'me' && BIG.has(LOOT[c.type].carry)) m.push++; });
    S.bus.on('tower:drop', () => { this.told = 0; });
  }
  build() { if (!this.S.run.kit.has.tray) return; this.tray = onBody(this.S.player.ch, towerTray()); this._wear(); }
  /** 身上挂的另收一批、排在主角剪影之后画：跟着全场那一批先画的话，剪影会从手套、铁锤、托盘上透出来。这时各插件的 build 都跑完了，全场合批还没开始 */
  hud() {
    const S = this.S, worn = S.player.ch.worn; if (!worn?.size || new URLSearchParams(location.search).has('nobatch')) return; const B = (this.body = new ToyBatch(S));
    B.build({ updateMatrixWorld: () => S.scene.updateMatrixWorld(true), traverse: (f) => { for (const o of worn) o.traverse(f); } }); if (B.mesh) { B.mesh.name = 'worn'; B.mesh.renderOrder = FRONT; } for (const { o } of B.recs) o.userData.solo = true;
  }
  dispose() { this.body?.dispose(); }
  /** 没抱塔的时候斜背在身后 */
  _wear() { const t = this.tray; this.S.player.ch.anchors.back.add(t); t.position.set(0, -0.06, -0.12); t.rotation.set(Math.PI / 2 - 0.12, 0, 0.35); this.on = false; }
  update() {
    const t = this.tray; if (!t) return; const S = this.S, P = S.player, h = P.held, n = h?.kind === 'stack' ? h.bars.length : 0;
    if (n) { if (!this.on) { S.scene.add(t); this.on = true; } P.hug(_a); t.position.set(_a.x, _a.y - 0.1, _a.z); t.rotation.set(0, P.yaw, 0); } else if (this.on) this._wear();
    if (!n) this.told = 0; const far = n > KIT.tray.tall; if (far !== this.far) { this.far = far; if (far) S.mult.set('cam', 'tray', KIT.tray.cam); else S.mult.clear('cam', 'tray'); }
    for (const k of [10, 20, 30]) if (n >= k && this.told < k) { this.told = k; S.audio.play('stepdone', { rate: 1 + k * 0.02, vol: 0.8 }); S.floatP(TALL[k], 'gold', 0.9 + k * 0.012); }
  }
}
