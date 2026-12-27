/** 下一步：阵中有已开启的空位、囊中又有可用灵兽时，指出先补哪一位、补了有何用 */
import type { LoadoutSlot } from '../../../../shared/types';
import { SLOT_INFO } from '../../../../shared/data/elements';
import { unfit } from './calc';
import { page, sel, type Model } from './model';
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
export function Guide({ m, narrow }: { m: Model; narrow?: boolean }) {
  if (m.realm) return null; const free = m.beasts.some(b => !m.used.has(b.uid) && !unfit(b));
  if (!m.beasts.length) return <p class="a-guide"><span>囊中还没有灵兽。到野外把一只打到虚弱，出现「收服」就投出契符，便能与它结契。</span></p>;
  if (!free && m.slots.includes('f1') && !m.lo.f1) return <p class="a-guide"><Seal s="f1" size={24} /><span>随行的位子还空着。再结契一只灵兽，就能带它一同出门。</span></p>;
  const next = free && WHY.find(([s]) => m.slots.includes(s) && !m.lo[s]); if (!next) return null; const [s, text] = next, at = sel.value === s && (!narrow || page.value === 'list');
  return <p class={at ? 'a-guide on' : 'a-guide'}><Seal s={s} size={24} /><span>{text}</span>{!at && <button class="f-lnk act" onClick={() => { sel.value = s; page.value = 'list'; m.app.audio.ui('click'); }} aria-label={`选中${SLOT_INFO[s].full}`}>去选</button>}</p>;
}
