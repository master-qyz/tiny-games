/** 下一步：阵中有已开启的空位、囊中又有可用灵兽时，指出先补哪一位、补了有何用 */
import type { LoadoutSlot } from '../../../../shared/types';
import { SLOT_INFO } from '../../../../shared/data/elements';
import { unfit } from './calc';
import { choose, type Model } from './model';
import { Seal } from './shell';

const WHY: [LoadoutSlot, string][] = [
  ['weapon', '先选一只灵兽放进「兵」位：它给你的兵器化刃，还带来右键那一式幻技。'],
  ['f1', '再让一只随行：它不化光，跟在身边替你打斗、干活。'],
  ['wing', '「遁」位空着。放上灵兽就能借遁态跳闪，或一击把遁打出去。'],
  ['relic', '「器」位空着。放入一只灵兽，便有一式法器幻技。'],
  ['armor', '「甲」位空着。选攻击甲接招或持续甲反震，也选定变身绝技。'],
  ['r1', '兵与遁之间的纹位空着。放在这里的灵兽，灵纹会改写两边的幻技。'], ['r2', '遁与器之间的纹位空着。放在这里的灵兽，灵纹会改写两边的幻技。'], ['r3', '器与甲之间的纹位空着。放在这里的灵兽，灵纹会改写两边的幻技。'], ['r4', '甲与兵之间的纹位空着。放在这里的灵兽，灵纹会改写两边的幻技。'],
  ['core', '正中的「骑」位空着。放一只灵兽当坐骑，赶路快上一半。'],
  ['f2', '第二个随行位已开，可以再带一只灵兽出门。'],
];
export function Guide({ m }: { m: Model }) {
  if (m.realm) return null; const free = m.beasts.some(b => !m.used.has(b.uid) && !unfit(b));
  const next = free && WHY.find(([s]) => m.slots.includes(s) && !m.lo[s]); if (!next) return null; const [s, text] = next;
  return <button class="a-guide" onClick={() => { choose(s, true); m.app.audio.ui('click'); }} aria-label={`选中${SLOT_INFO[s].full}`}><Seal s={s} size={22} /><span>{text}</span><b>去选</b></button>;
}
