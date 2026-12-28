// 路上「少而精」：车身窄一圈、短一截，别人钻不过的缝它钻得过。多带的那罐氮气在 game/kit.js 里加过了。
import { L } from '../../../i18n.js';
import { ROAD } from '../../../data/tune.js';

const K = ROAD.few;

export default class Few {
  static order = 500;
  constructor(E) { this.E = E; }
  build() { const v = this.E.van; v.hw -= K.hw; v.hl -= K.hl; v.fit(); } // 车身盒照样按改装量过，这里再收一圈
  start() { const E = this.E; E.floatVan(L('多带了一罐氮气', 'One extra can of nitro'), 'good', 1.05); }
}
