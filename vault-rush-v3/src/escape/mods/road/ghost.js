// 路上「没来过」：警察晚到 8 秒。和大喇叭一起带的话，早 10 秒晚 8 秒照减，剩下早 2 秒。
import { L } from '../../../i18n.js';
import { ROAD } from '../../../data/tune.js';

export default class Ghost {
  static order = 500;
  constructor(E) { this.E = E; E.lead -= ROAD.ghost.delay; }
  start() { const E = this.E; if (E.lead < 0) E.warn(L('还没人发现', 'Nobody noticed yet'), 'up', 2.6); }
}
