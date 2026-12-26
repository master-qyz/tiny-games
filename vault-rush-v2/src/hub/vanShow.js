// 车库里货车的改装演出：买下改装件时镜头推近、零件飞上去装好、整车亮相。由 garage.js 调用。
import { stageUp } from '../data/stages.js';

export class VanShow {
  constructor(garage) { this.g = garage; this.key = ''; }
  /** 存档 → 外形。now：不演，直接到位 */
  sync(levels, now = false) { const k = JSON.stringify(levels); if (k === this.key) return; this.key = k; this.g.van.setLevel(0, levels); void now; }
  /** 刚买下 id 的第 lv 级。garage.react 里的通用火花照旧，这里加专属演出 */
  react(id, lv) { this.last = { id, lv, stage: stageUp(id, lv) }; }
  focus(tab) { this.tab = tab; }
  update(dt) { void dt; }
}
