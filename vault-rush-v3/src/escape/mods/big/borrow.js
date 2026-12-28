// 小活一：从吞金货场“借”一辆空的平板拖车，拖着它甩掉警车，送回自家车库。金猫要坐的就是它。
// 练的就是拖东西：转弯会往外甩、车身长了要早点打方向；空板子轻，甩得比拖着猫的时候还开，屁股扫到旁边的警车能把它扫飞。
// 车尾贴着借条。车毁就是这一趟没借成，重来不扣东西。
import { L } from '../../../i18n.js';
import { FINALE } from '../../../data/tune.js';
import { icon } from '../../../ui/icons.js';
import { h } from '../../../core/util.js';
import { hitchBed } from './catpaw.js';

/** 数都放 tune/story.js 的 FINALE.mini1；这里补那边还没写的（需求单 6C-1） */
const K = { top: 0.9, turn: 0.9, hurt: 0.6, heat: 0.5, harsh: 1.5, hp: 130, ...FINALE.mini1 };

export default class Borrow {
  static order = 240;
  constructor(E) { this.E = E; E.heat = K.heat; E.harsh = K.harsh; E.mult.set('speed', 'bed', K.top); E.mult.set('turn', 'bed', K.turn); this.n = 0; this.whips = 0; this.slack = 0; }
  build() { Object.assign(this, hitchBed(this.E, K.hurt)); }
  hud(root) { this.note = h('div.eh-iou', icon('fold'), h('span', L('借条贴好了', 'IOU attached'))); const at = root?.querySelector?.('.eh-loot'); at ? at.before(this.note) : root?.append?.(this.note); }
  start() {
    const E = this.E; E.audio.play('hitch', { vol: 0.9 }); E.say.note(L(...E.run.plan.say), 3); E.tipQ.length = 0; E.teach = false;
    E.tipQ.push([6, [L('拖着拖车，转弯会往外甩，早点收方向', 'The flatbed swings wide in turns. Straighten out early')], 4.6], [14, [L('警车贴在旁边？猛打方向，用拖车尾巴扫它', 'Cop alongside? Steer hard and swat it with the flatbed')], 5]);
  }
  hurt(dmg) { return dmg * Math.min(1, this.E.van.maxHp / K.hp); }
  wreck(p, why) { if (why === L('甩尾扫飞', 'Tail Swipe')) this.whips++; }
  update(dt) {
    const E = this.E, T = this.tow; T.update(dt); this.slack = Math.max(0, this.slack - dt); if (E.over) return;
    if (Math.abs(T.swingV) > 1.5 && this.slack <= 0) { this.slack = 1.6; E.audio.play('hitch', { vol: 0.35, rate: 1.25 }); } // 空板子一甩就哐当响
  }
  end() { const run = this.E.run; (run.tally ||= {}).rubs = this.tow.rubs; run.tally.whips = this.whips; }
  dispose() { this.tow?.dispose(); }
}
