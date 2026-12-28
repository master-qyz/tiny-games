// 路上「没来过」：警察晚到 8 秒。和大喇叭一起带的话，早 10 秒晚 8 秒照减，剩下早 2 秒。
// 8 秒从“本来该来第一辆”的那一刻数起。在那以前 lead 压到底，直升机锁定、临时事件叫来的也一起等；数完了 lead 归零，之后该来几辆来几辆。
import { L } from '../../../i18n.js';
import { ROAD } from '../../../data/tune.js';

const HOLD = -999;

export default class Ghost {
  static order = 500;
  constructor(E) { this.E = E; this.at = 0; this.done = false; E.lead -= ROAD.ghost.delay; this.late = -E.lead; }
  start() { if (this.late > 0) this.E.warn(L('还没人发现', 'Nobody noticed yet'), 'up', 2.6); }
  drive() {
    const E = this.E; if (this.done) return; if (this.late <= 0) { this.done = true; return; }
    if (!this.at && E.plan.police(E.van.s) > 0) this.at = E.t + this.late; if (this.at && E.t >= this.at) { this.done = true; E.lead = 0; } else E.lead = HOLD;
  }
}
