// 琉璃夜海有名字的三条。这片海没有时辰，条件里不写早晚。
import type { NamedFish } from './types';
export const NM_NEON: NamedFish[] = [
  {
    id: 'nm_neon_1', name: '多出来的那颗', epithet: '混进来的', by: 'lumi', region: 'neon', spot: 'n1', sp: 'pixelfish', len: 1.1, tier: 5,
    over: { stat: { speed: 1.35, pull: 0.95, temper: 0.8 }, moves: [{ id: 'dash', p: { dist: 14 } }, { id: 'blink', w: 0.7 }, { id: 'burnline', w: 0.7 }], strings: undefined },
    d: 0.4, sec: 90, hurt: 1.15, call: { freed: 'lavalamp', depth: [0, 6] },
    clue: '当天放走一条琉璃盏，再去渡口灯河，六米以内。放一盏，回来两盏。',
    rule: '收一收，放一放。跟着弦亮的那盏，指住它收。', tip: '别挑最亮的。看你一放，哪盏跟着暗。',
    meet: ['灯河里漂着一百盏灯。萤姑说，她只点了九十九盏。', '有一盏离你最近，假装在看别处。'],
    after: ['它在你手心里亮了七下，又灭了。', '你把它放回去，排在最后一盏后头。', '一百盏。看着也挺齐。'],
    page: '萤姑每晚点九十九盏灯，数出来总是一百。她起先当是数错了，后来每晚留一个空位。那一盏从来不迟到。它怕人认出来，别的灯眨眼，它也眨，就是总慢半拍。', seal: '第一百',
  },
  {
    id: 'nm_neon_2', name: '第二十四弦', epithet: '差一根，等着配', by: 'tick', region: 'neon', spot: 'n3', sp: 'harpfish', len: 3.8, tier: 6,
    over: { stat: { pull: 0.9, agility: 1.05, temper: 0.75 }, moves: [{ id: 'song' }, { id: 'cut', w: 0.8 }, { id: 'headshake', w: 0.6 }], strings: undefined },
    d: 0.5, sec: 125, when: { weather: ['still'] }, call: { bait: 'song', depth: [4, 20] },
    clue: '没风的时候，月阶下，四到二十米，挂个自己会响的饵。',
    rule: '它弹一句，你照弹：收高，放低，顿一声。', tip: '先听完再动。上一个音的手，要撤得快。',
    meet: ['漏先生说它弹了四年，每回都停在同一个地方。', '像是在等谁把后半句接上。'],
    after: ['二十三根弦一起静下来。', '你手里那根自己响了一下。', '它点点头，游走了。'],
    page: '背上二十三根弦，弹到一处总要空一拍。漏先生拿钟对过，四年没差过。他说那不是忘了，是给人留着的。后来有人用一根钓鱼线接上了，那天全镇的钟都慢了半拍。',
  },
  {
    id: 'nm_neon_3', name: '半夜下楼', epithet: '脚步很轻，三万斤', by: 'glowstick', region: 'neon', spot: 'n6', sp: 'spermwhale', len: 38, tier: 8,
    over: { stat: { speed: 0.8, pull: 0.82, temper: 0.62 }, moves: [{ id: 'pulse', p: { n: 5, bpm: 120 } }, { id: 'listen', w: 0.8, p: { dur1: 1.6 } }, { id: 'sweep', w: 0.6, from: 2 }], strings: undefined },
    d: 0.5, sec: 170, stam: 0.95, hurt: 0.62, call: { bare: true, depth: [60, 160] },
    clue: '倒星池，空钩，放到六十米往下。它不是来吃饭的。',
    rule: '放线陪它下楼。那口气剩一半，抬竿收回来。', tip: '圈变红就别再放了。越深上来得越慢。',
    meet: ['咚。咚。咚。水底下有人在走楼梯。', '钩子动了一下。它是问你下不下去。'],
    after: ['它喘了很久，嘴角挂着半截须子。', '那截须子松开，朝你摆了摆，自己沉下去了。', '看样子，楼下那位也还好。'],
    page: '夜明说它每晚下楼一趟，去找那只大乌贼。从前是打架，上来总带着一圈新疤。这几年没有新疤了，它还是每晚都去。夜明睁开一只眼，说，下棋去了吧。',
  },
];
