// 雷泽有名字的三条。
import type { NamedFish } from './types';
export const NM_VOLTAGE: NamedFish[] = [
  {
    id: 'nm_voltage_1', name: '收衣杆', epithet: '晾什么，丢什么', by: 'watts', region: 'voltage', spot: 'l1', sp: 'kiteray', len: 3.2, tier: 5,
    over: { stat: { speed: 1.15, agility: 1.2, temper: 0.8 }, moves: [{ id: 'skyrun', p: { dist: 14 } }, { id: 'cut' }, { id: 'zigzag', w: 0.6 }], strings: undefined, look: { col: { back: [0.05, 0.12, 0.3], side: [0.82, 0.8, 0.74], belly: [0.9, 0.88, 0.84], fin: [0.6, 0.06, 0.04], accent: [0.86, 0.6, 0.06] } } },
    d: 0.5, sec: 100, hurt: 0.85, when: { weather: ['storm'] }, call: { bait: 'shiny', depth: [0, 4] },
    clue: '暴风天，崖下回水，四米以内，挂只亮的。衣服别晾外头。',
    rule: '绷着攒电。云一亮就放，让雷劈它，别劈你。', tip: '光躲雷没用。先收紧攒满电，云亮了再放。',
    meet: ['崖上谁家的衣服飞下来一件，又飞下来一件。', '水面上立起一根杆子，挂着半只袖子。'],
    after: ['它身上焦了一小块，闻着像烤鱿鱼。', '它把那只袖子甩还给你，飘走了。', '袖口绣着一个「葛」字。'],
    page: '避雷崖的衣服晾出去，收回来总少一件。葛老电挨过七回劈，前六回都在追它。后来他不追了，天一阴就多晾一件旧的。第二天那件不见了，他挺高兴。',
  },
  {
    id: 'nm_voltage_2', name: '先动手的', epithet: '从来不是它', by: 'thirteen', region: 'voltage', spot: 'l2', sp: 'swordfish', len: 8.5, tier: 7,
    over: { stat: { speed: 1.1, pull: 0.78, temper: 0.6 }, moves: [{ id: 'dash', p: { dist: 14 } }, { id: 'cut' }, { id: 'leap', w: 0.6 }, { id: 'sweep', from: 2, w: 0.6 }], strings: [{ seq: ['dash', 'cut'], from: 2 }] },
    d: 0.5, sec: 120, stam: 0.84, hurt: 0.5, when: { slot: ['dusk', 'night'] }, call: { still: 15, depth: [8, 30] },
    clue: '黄昏以后，雷击浪，停船守十五秒再下钩，八到三十米。',
    rule: '谁先动谁输。松开手等，它刺到船边再顿。', tip: '它晃一下是假的。等它的剑变成金色。',
    meet: ['浪忽然平了一块。它停在那儿，剑尖对着你的鼻子。', '你没动。它也没动。'],
    after: ['它绕船一圈，剑尖在船板上轻轻点了一下。', '旧寨的人都认得这个。', '意思是：承让。'],
    page: '当年旧寨八十个人，人人输给过它，都是自己先动的手。门柱上的剑痕一人一道。寨子散了，它还来点一下柱子才走。燕十三娘天天擦那根柱子，说是擦灰。',
  },
  {
    id: 'nm_voltage_3', name: '还差一跳', epithet: '跳了两百年，还在热身', by: 'fuzz', region: 'voltage', spot: 'l5', sp: 'bottlerocket', len: 33, tier: 8,
    over: { stat: { speed: 1, pull: 0.88, temper: 0.75 }, moves: [{ id: 'leap', p: { height: 1.3, air: 1.2 } }, { id: 'burnline', w: 0.8 }, { id: 'dive', w: 0.6, p: { depth: 14 } }, { id: 'shock', w: 0.5, from: 2 }], strings: undefined },
    d: 0.5, sec: 165, stam: 1.03, hurt: 0.58, call: { prey: 'surfbass', depth: [0, 15] },
    clue: '舱里留一条白浪鲈，去龙脊浪，十五米以内。它看见鲈鱼就来劲。',
    rule: '别拽。压竿放线助它跑，起跳那下扬竿顿。', tip: '势要攒满。手一收，它就跑不起来。',
    meet: ['舱里那条鲈鱼忽然不扑腾了。水底下红得像一炉炭。', '它不看你。它看的是那边最高的一道浪。'],
    after: ['门那头什么也没有，还是水。', '它转了一圈，又游回来，在船边喘了半天。', '你问它值不值。它甩了你一脸水。'],
    page: '千屿出来的鲤，数它跳得最高，也数它摔得最响。雷泽的猫听见那一声，毛就炸一回。炸毛数过，三百零六声。有一回没听见响，它从桌子底下出来，往海上看了很久。', seal: '差一跳',
  },
];
