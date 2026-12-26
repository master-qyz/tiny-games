// 赤礁有名字的三条。
import type { NamedFish } from './types';
export const NM_EMBER: NamedFish[] = [
  {
    id: 'nm_ember_1', name: '八十一稿', epithet: '画的都是你，都不像', by: 'dante', region: 'ember', spot: 'c2', sp: 'scorchoctopus', len: 4.5, tier: 5, mood: 'jing',
    over: { stat: { pull: 1, cunning: 1.2, speed: 0.9 }, moves: [{ id: 'ink', p: { n: 2 } }, { id: 'wallcling', w: 0.8, p: { n: 3, gap: 0.46 } }, { id: 'cut', w: 0.7 }], strings: [{ seq: ['wallcling', 'ink'] }] },
    d: 0.45, sec: 110, stam: 0.85, hurt: 2, when: { slot: ['dusk'] }, call: { bait: 'shiny', depth: [3, 15] },
    clue: '黄昏，黑沙坎，三到十五米，挂一只亮的。它要看清楚你。',
    rule: '它照着你画三笔。哪一笔不像你，就在哪一笔上顿。', tip: '自己做过哪三样，记牢。三笔都对，就别动手。',
    meet: ['黑沙底下睁开两只黄眼睛。', '它看看你，低头画两笔，又看看你。', '你不由得把背挺直了。'],
    after: ['它把八十一张纸，一张一张还给你。', '湿的，全糊了。没有一张有眉毛。', '最后一张糊得最厉害，笑得倒是挺像。'],
    page: '焦墨画什么都不满意，画到第八十一稿才肯停。火镰说头八十张都把她画丑了，尤其没画眉毛。我说你那天本来就没眉毛。她想了想，说那它画得还挺准。',
  },
  {
    id: 'nm_ember_2', name: '头一炉', epithet: '它师父的师父，也是它', by: 'freya', region: 'ember', spot: 'c4', sp: 'hammerhead', len: 13, tier: 7, mood: 'lie',
    over: { stat: { pull: 0.95, speed: 0.9, temper: 0.85, posture: 1.1 }, moves: [{ id: 'charge', w: 0.9 }, { id: 'sweep', from: 1 }, { id: 'headshake', w: 0.7 }], strings: undefined, look: { shine: 0.45, col: { back: [0.16, 0.09, 0.07], side: [0.34, 0.2, 0.14], belly: [0.82, 0.6, 0.45], fin: [0.2, 0.09, 0.06], accent: [0.95, 0.3, 0.05] } } },
    d: 0.4, sec: 130, stam: 1.1, hurt: 0.72, when: { weather: ['ash', 'cloudy'] }, call: { bait: 'hot', depth: [12, 30] },
    clue: '落灰或多云，熔流入海，十二到三十米，挂热的。炉子要先有火。',
    rule: '三锤一停。锤上顿，停时收，弦红了放一放。', tip: '锤上别收，会砸着手。弦红了就放，听见「嗤」就好了。',
    meet: ['水底下有人在打铁。', '铛，铛，铛。停一下。', '铛，铛，铛。它抬起头，嫌你站着不动手。'],
    after: ['它把打好的东西吐在你船边。', '一块铁疙瘩，看不出是什么。', '铁姑看了半天，挂在墙正中：头一炉，都这样。'],
    page: '铁炉镇的头一座炉子还没砌，它就在底下打了。三锤一停，这个拍子镇上的人学了三百年。铁姑听完只说了两个字：还行。火镰数过，那是夸到顶了。',
  },
  {
    id: 'nm_ember_3', name: '全镇收衣服', epithet: '历书上没有，灰里有', by: 'salma', region: 'ember', spot: 'c5', sp: 'graywhale', len: 36, tier: 8, mood: 'chen',
    over: { stat: { pull: 0.92, speed: 0.6, temper: 0.65, agility: 0.5 }, moves: [{ id: 'sweep', from: 1 }, { id: 'deadweight', from: 1, w: 0.7, p: { n: 4 } }, { id: 'wavewall', from: 2, w: 0.7 }], strings: undefined },
    d: 0.4, sec: 175, stam: 0.82, hurt: 0.4, when: { slot: ['day'] }, call: { freed: 'saltshiner', depth: [0, 25] },
    clue: '先放走一条盐粒，让它捎信。当天白天去赤礁外沟，二十五米以内。',
    rule: '它下潜就按住收，紧了压竿，松了抬竿。出水才松手。', tip: '手指别离开收线。它喷气那会儿，才轮到你喘。',
    meet: ['镇上忽然家家开窗，往里拽竹竿。', '阿盐说，别问，先把被子收了。', '水底下，有座山慢慢转了个身。'],
    after: ['它最后喷了一口，灰落了半边天。', '你也喘了一口，灰落了半张脸。', '远处有人喊：王家的被子！'],
    page: '灰鲸年年来，背一身火山灰，翻个身，半边天都是。这一条最大，它一翻身，全镇的衣服一起遭殃。阿盐的盐池黑了三天，他舔了一口，说：有点糊，不咸。', seal: '收衣服',
  },
];
