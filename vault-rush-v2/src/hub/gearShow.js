// 车库里主角的换装演出：装备页的角色展示镜头、买下装备时亮相换装。由 garage.js 调用。
import { stageUp } from '../data/stages.js';

export class GearShow {
  constructor(garage) { this.g = garage; this.key = ''; }
  /** 存档 → 外形。now：不演，直接到位 */
  sync(levels, now = false) { const k = JSON.stringify(levels); if (k === this.key) return; this.key = k; this.g.player.c.setGear?.(levels); void now; }
  /** 刚买下 id 的第 lv 级 */
  react(id, lv) { this.last = { id, lv, stage: stageUp(id, lv) }; }
  focus(tab) { this.tab = tab; }
  update(dt) { void dt; }
}
