/** 下一步：阵中有已开启的空位、囊中又有可用灵兽时，指出先补哪一位、补了有何用 */
import type { LoadoutSlot } from '../../../../shared/types';
import { SLOT_INFO } from '../../../../shared/data/elements';
import { unfit } from './calc';
import { choose, type Model } from './model';
import { Seal } from './shell';

const WHY: [LoadoutSlot, string][] = [
  ['weapon', '先选一只灵兽放进「兵」位，它会化作你手中的兵刃。'],
  ['f1', '再让一只随行：它保持本相，跟在身边替你打斗、干活。'],
  ['wing', '「翼」位空着。放入一只灵兽，便有一式腾挪赶路的身法。'],
  ['relic', '「器」位空着。放入一只灵兽，它会化作随身法器。'],
  ['armor', '「甲」位空着。放入一只灵兽，便有一身护甲和一式防身幻技。'],
  ['r1', '兵与翼之间的纹位空着。放在这里的灵兽，灵纹会改写两边的幻技。'], ['r2', '翼与器之间的纹位空着。放在这里的灵兽，灵纹会改写两边的幻技。'], ['r3', '器与甲之间的纹位空着。放在这里的灵兽，灵纹会改写两边的幻技。'], ['r4', '甲与兵之间的纹位空着。放在这里的灵兽，灵纹会改写两边的幻技。'],
  ['core', '阵眼空着。放在这里的灵兽，决定你的真身幻化。'],
  ['f2', '第二个随行位已开，可以再带一只灵兽出门。'],
];
export function Guide({ m }: { m: Model }) {
  if (m.realm) return null; const free = m.beasts.some(b => !m.used.has(b.uid) && !unfit(b));
  const next = free && WHY.find(([s]) => m.slots.includes(s) && !m.lo[s]); if (!next) return null; const [s, text] = next;
  return <button class="a-guide" onClick={() => { choose(s, true); m.app.audio.ui('click'); }} aria-label={`选中${SLOT_INFO[s].full}`}><Seal s={s} size={22} /><span>{text}</span><b>去选</b></button>;
}
