// 每一单都装：登记 S.api.kit 和 S.api.crew（带了什么、亮着哪几块招牌、伙计怎么叫），数手艺的次数。
import { LOOT } from '../../../data/loot.js';
import { ToyBatch } from '../../batch.js';
import { FRONT } from '../../items.js';

const BIG = new Set(['push', 'winch']), PAPER = new Set(['till', 'rack', 'cart', 'shelf']);

export default class Count {
  static order = 90; // 排在最前：别的插件一造出来就能问 S.api.kit
  constructor(S) {
    this.S = S; const K = S.run.kit, m = S.run.moves, used = S.run.usedKit = {}, seen = new WeakSet();
    /** has 带没带这件 · sign 这一派的招牌亮没亮 · lv 这个伙计几级（没来 = 0）· used 各样按过几次 · bounty() 委托做得怎样（委托插件来接，没接 = null） */
    S.mods.provide('kit', { has: (id) => !!K.has[id], sign: (c) => K.signs.includes(c), lv: (id) => K.crew.find((c) => c.id === id)?.lv ?? 0, used, bounty: () => null });
    S.mods.provide('crew', S.crew.api());
    S.bus.on('tool', (id) => { if (id === 'wok' || id === 'hammer' || id === 'tray') return; used[id] = (used[id] || 0) + 1; });
    S.bus.on('took', (it, by) => { if (by !== 'me' || seen.has(it)) return; seen.add(it); /* 掉了再捡起来的不重复数 */ if (it.type === 'cash' && PAPER.has(it.from?.kind)) m.scoop += it.n; else if (it.type === 'gold') m.stack++; });
    S.bus.on('box', (e) => { if (e.by === 'me') m.box++; }); S.bus.on('hoop', () => m.hoop++); S.bus.on('loaded', (c) => { if (c.by === 'me') { if (K.has.roadster) used.roadster = 1; } if (K.has.trailer && c.box === 'trailer') used.trailer = 1; if (c.by === 'me' && BIG.has(LOOT[c.type].carry)) m.push++; });
  }
  /** 身上挂的另收一批、排在主角剪影之后画：跟着全场那一批先画的话，剪影会从手套、铁锤上透出来。这时各插件的 build 都跑完了，全场合批还没开始 */
  hud() {
    const S = this.S, worn = S.player.ch.worn; if (!worn?.size || new URLSearchParams(location.search).has('nobatch')) return; const B = (this.body = new ToyBatch(S));
    B.build({ updateMatrixWorld: () => S.scene.updateMatrixWorld(true), traverse: (f) => { for (const o of worn) o.traverse(f); } }); if (B.mesh) { B.mesh.name = 'worn'; B.mesh.renderOrder = FRONT; } for (const { o } of B.recs) o.userData.solo = true;
  }
  dispose() { this.body?.dispose(); }
}
