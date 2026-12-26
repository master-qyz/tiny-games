// 沉舟海有名字的三条。
import type { NamedFish } from './types';
export const NM_RUSTWATER: NamedFish[] = [
  {
    id: 'nm_rustwater_1', name: '欠着', epithet: '它欠别人的，字都褪了', by: 'marigold', region: 'rustwater', spot: 'h3', sp: 'inkjet', len: 1.6, tier: 5,
    over: { stat: { pull: 1, speed: 1, agility: 1.1, cunning: 1.2 }, moves: [{ id: 'ink' }, { id: 'headshake', w: 0.7 }, { id: 'cut', w: 0.8 }, { id: 'blink', w: 0.5 }], strings: [{ seq: ['ink', 'cut'] }] },
    d: 0.45, sec: 105, stam: 1.1, hurt: 2.7, call: { prey: 'inkjet', depth: [0, 40] },
    clue: '铁鞘暗舱，四十米以内。舱里先押一条墨账，它认押金，不认人。',
    rule: '失手不疼，先记账。月底欠几笔，就顿几下。', tip: '收线也算赊。欠到五笔就松松手，别等本子写满。',
    meet: ['暗舱里伸出一条腕子，递给你一个本子。', '本子上写着你的名字。', '金额那一栏，空着。'],
    after: ['它把那一页撕下来，给你看：两清。', '你收好了。', '过了三天再看，白纸一张。'],
    page: '满沉舟海都是它的欠条，墨一褪，谁也不认。当归追它的账追了十一年，追到后来，逢年过节还给它留一碗汤。问当归图什么，当归说：欠着好，欠着就还得来。', seal: '两清',
  },
  {
    id: 'nm_rustwater_2', name: '二副', epithet: '船没了，它还当着班', by: 'ash', region: 'rustwater', spot: 'h2', sp: 'nightwatch', len: 2.2, tier: 6, mood: 'jing',
    over: { stat: { pull: 1.05, speed: 0.8, posture: 1.1 }, moves: [{ id: 'burrow', w: 0.7 }, { id: 'headshake', w: 0.8 }, { id: 'dive', w: 0.7, p: { depth: 9 } }], strings: undefined },
    d: 0.4, sec: 130, stam: 0.88, hurt: 1.45, when: { hours: [23, 1] }, call: { still: 12, depth: [0, 44] },
    clue: '夜里十一点到一点，三桅舱底，停船等十二秒再下钩。它来接班，别吵。',
    rule: '它敲几下，你就顿几下。多一下不行，少一下重来。', tip: '等它敲完再应。灯亮几盏就是几下，暗的不算。',
    meet: ['子时。舱底响了一下。', '船沉了这些年，更没停过。', '许安站在船头，把帽子摘了。'],
    after: ['十一下。一下不多，一下不少。', '许安说：到。', '水底下静了一会儿。它游回舱里，接着当班。'],
    page: '平安号的二副夜里点名，点完才肯睡。船沉以后，这条值更替他点，点了好些年，每晚十一下，没有人应。那天夜里有人应了。许安回来没说话，把那口锅又擦了一遍。', seal: '到',
  },
  {
    id: 'nm_rustwater_3', name: '十位客人', epithet: '来了十位，其实是一位', by: 'clank', region: 'rustwater', spot: 'h4', sp: 'giantsquid', len: 41, tier: 8, mood: 'chen',
    over: { stat: { pull: 0.92, speed: 0.6, agility: 0.7, temper: 0.7, cunning: 1 }, moves: [{ id: 'wrap', p: { n: 3, gap: 0.8 } }, { id: 'ink', w: 0.7, p: { n: 2 } }, { id: 'suction', w: 0.5 }], strings: undefined },
    d: 0.4, sec: 160, stam: 1.5, hurt: 0.64, when: { slot: ['night'] }, call: { bait: 'wholesquid', depth: [60, 200] },
    clue: '夜里，静水心，六十到二百米，挂整条鱿鱼。请客要有请客的样子。',
    rule: '竿指着一位，照它头上的字办：放、收、顿。', tip: '弦紧先伺候要放的，弦松先伺候要收的。红圈的快等不住了。',
    meet: ['老敲侧着耳朵：来客人了。一位，两位……', '他数到十，不数了。', '他说：怎么十位，就一个心跳？'],
    after: ['十位一齐站起来，一齐跟你握手。', '你握了好一会儿。', '老敲在岸上问：客人走了几位？你说：都走了。'],
    page: '四十一米，十条胳膊，各有各的脾气：有的爱松快，有的要拉紧，有的非得你敲一下才肯坐。老敲看不见，数脚步数到十，摆了十副碗筷。它走的时候，把十只碗都舔干净了。',
  },
];
