// 青螺湾有名字的三条。这一片海也是样板：字段怎么写、线索写到什么程度、话说几句，照着这里来。
import type { NamedFish } from './types';
export const NM_QINGLUO: NamedFish[] = [
  {
    id: 'nm_qingluo_1', name: '掌柜的', epithet: '后头跟着两百个伙计', by: 'xiaoluo', region: 'qingluo', spot: 'q1', sp: 'shading', len: 0.38, tier: 4, mood: 'jing',
    over: { stat: { speed: 1.5, agility: 1.5, temper: 0.9, cunning: 1.4 }, moves: [{ id: 'cut', p: { hold: 0.42 } }, { id: 'dash', p: { dist: 9 } }, { id: 'zigzag', w: 0.6, p: { hold: 0.42 } }], look: { shine: 1, col: { back: [0.2, 0.15, 0.05], side: [0.85, 0.72, 0.42], belly: [0.96, 0.93, 0.85], fin: [0.55, 0.42, 0.2] } } },
    d: 0.7, sec: 90, hurt: 1.35, when: { slot: ['dawn'] }, call: { bait: 'shiny', depth: [0, 4] },
    clue: '天刚亮，门前浅滩，四米以内，挂一只亮的饵。它爱看亮的。',
    rule: '线带着哪条影子，竿就指哪条，指准了顿。', tip: '别追最快的那条。看线，线是直的。',
    meet: ['一群沙丁围过来，围成一个圈。', '圈子中间让出一条道。有一条走得不紧不慢。'],
    after: ['它在你手心里躺了一下，沉得不像一条沙丁。', '你松开手。两百条影子跟着它走了，队伍一点没乱。'],
    page: '沙丁不认人，也不认沙丁，唯独认它。它往左，两百条往左；它停下，海就停下。归岛的人叫它掌柜的，因为它数过，一条都不少。', seal: '掌柜',
  },
  {
    id: 'nm_qingluo_2', name: '三道闩', epithet: '门比屋子大', by: 'xiaoluo', region: 'qingluo', spot: 'q2', sp: 'paodan', len: 1.3, tier: 6, mood: 'ao',
    over: { stat: { posture: 1.2, temper: 0.95 }, moves: [{ id: 'reefrun', p: { depth: 7 } }, { id: 'armor', w: 0.7 }, { id: 'headshake' }, { id: 'charge', w: 0.7 }], strings: [{ seq: ['headshake', 'armor'], from: 2 }] },
    d: 0.4, sec: 110, when: { slot: ['day'] }, call: { bait: 'shrimp', depth: [6, 12] },
    clue: '白天，花礁园，六到十二米，给它虾。敲门要有礼数。',
    rule: '三道闩，一次完美开一道。没开完，怎么拉都是白拉。', tip: '不求快。看清一招，拆满一招，门自己开。',
    meet: ['石缝里有一双眼睛，上下打量你的虾。', '咔。咔。咔。它把自己锁上了。'],
    after: ['它走之前，把三根刺一根一根放倒，又一根一根立起来。', '你听见礁石里头咔、咔、咔。是送客的意思。'],
    page: '炮弹鱼都有一道闩。它有三道。没人知道它在里头藏了什么，也许什么都没有。小螺说，那它藏的就是「别进来」。',
  },
  {
    id: 'nm_qingluo_3', name: '八仙桌', epithet: '坐得下八个，它自己不坐', by: 'ludajiao', region: 'qingluo', spot: 'q6', sp: 'jingsha', len: 27, mood: 'juan',
    over: { stat: { speed: 0.75, temper: 0.55, pull: 0.9 }, moves: [{ id: 'dive', w: 0.8, p: { depth: 14, speed: 0.7 } }, { id: 'sweep', w: 0.4 }], strings: undefined },
    d: 0.8, sec: 165, hurt: 1.35, when: { slot: ['dusk', 'night'] }, call: { depth: [0, 12], still: 8 },
    clue: '傍晚以后，远望深坎，停船等八秒再下钩，十二米以内。',
    rule: '它散步，你陪着。弦别太紧也别太松，跟着它拐弯。', tip: '不用收。拐弯的时候竿往里带，它就当你是一道的。',
    meet: ['水底下亮起一片星星，很慢，很慢地往上来。', '有人说它背上能摆八仙桌。看这个意思，摆两桌也行。'],
    after: ['它在船边停了一会儿，像是在等你说点什么。', '你说：慢走。', '它就慢走了。'],
    page: '最大的那条鲸鲨，走一圈远望深坎要一顿饭的工夫。你若跟得上，它就当你是出来散步的；你若拽它，它也不恼，只是不等你了。',
  },
];
