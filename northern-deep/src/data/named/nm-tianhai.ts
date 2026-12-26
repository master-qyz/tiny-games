// 天海有名字的三条。都不是靠力气的：一条捧下来，一条坐稳了，一条跟着上去。天色定死在黄昏，条件里不写时辰。
import type { NamedFish } from './types';
export const NM_TIANHAI: NamedFish[] = [
  {
    id: 'nm_tianhai_1', name: '竹实', epithet: '不落地，也不吃你的', by: 'yunya', region: 'tianhai', spot: 't2', sp: 'yuanchu', len: 4, tier: 6,
    over: { stat: { speed: 0.9, agility: 1, pull: 0.85, temper: 0.8 }, moves: [{ id: 'leap', p: { air: 1.1, height: 1.2 } }, { id: 'skyrun', p: { dist: 22 } }, { id: 'gulp' }], strings: undefined },
    d: 0.4, sec: 110, hurt: 0.9, call: { bait: 'plant', depth: [0, 12] },
    clue: '扶胥根，那棵大树底下，挂一样素的，十二米以内。它不吃荤。',
    rule: '它要歇脚，抬竿当枝。落稳了，抬着竿慢慢放。别收。', tip: '它落下来之前，收放都松开；落稳了再按住放。',
    meet: ['云上头有个影子，绕了三圈，没找着落脚的地方。', '云伢说：它不是挑，它是怕弄脏。'],
    after: ['它在你竿梢上站了一会儿。很轻，像没有来过。', '云伢递给它一颗竹实。它看看你，才低头吃了。'],
    page: '它从南边飞到北边，不是梧桐不歇，不是竹实不吃。路上有只猫头鹰护着死老鼠，冲它「吓」了一声，它想了三千年，没想通。云伢说，你就当它打了个嗝。它听完，落下来了。',
  },
  {
    id: 'nm_tianhai_2', name: '没处用', epithet: '大到只剩一个优点', by: 'shipo', region: 'tianhai', spot: 't1', sp: 'dahu', len: 22, tier: 8, mood: 'juan',
    over: { stat: { speed: 0.5, pull: 1, temper: 0.7 }, moves: [{ id: 'puffup', p: { cycles: 3, inT: 0.85, outT: 0.75 } }, { id: 'headshake' }, { id: 'deadweight', p: { n: 4 } }], strings: undefined },
    d: 0.4, sec: 145, hurt: 0.9, call: { still: 12, depth: [0, 30] },
    clue: '云脚，停船守十二秒，三十米以内下钩。别找它，它自己会把你托起来。',
    rule: '你坐在它背上。往哪边滑，就往反边倾，稳住再收。', tip: '盯着圈里那颗灯。灯在正中，它才肯漏气。',
    meet: ['船底轻轻咚了一声。海没有动，是你升起来了。', '石婆婆在瑶台上喊：别怕，是葫芦！'],
    after: ['它漏完了气，把你稳稳放回云上。', '石婆婆说：没处用的东西，都长命。'],
    page: '嫌它大的人很多：当瓢，没有那么大的缸；当船，没有那么大的海。到了天海，海倒是够了，它又懒得动。石婆婆拿它晒过被子，说又鼓又暖，比石头强。没处用，就谁都能上来坐一会儿。',
  },
  {
    id: 'nm_tianhai_3', name: '九万里', epithet: '扶你一把，扶到没有路', by: 'zhougong', region: 'tianhai', spot: 't4', sp: 'fuyao', len: 120, tier: 8,
    over: { stat: { speed: 0.9, pull: 1, agility: 1, temper: 0.72 }, moves: [{ id: 'bolt', p: { dist: 40 } }, { id: 'gulp' }, { id: 'sweep', from: 1 }, { id: 'roll', from: 2, p: { turns: 2 } }], strings: undefined },
    d: 0.6, sec: 175, hurt: 0.95, call: { freed: 'xuejiu', depth: [0, 60] },
    clue: '虹脊，六十米以内。当天先放走一条学鸠，它最爱笑话人，它一笑，风就来了。',
    rule: '风往哪吹，竿往哪倒。到了没风的地方，自己转。', tip: '一面风倒竿，转圈的风跟着转；没风了，画圈别停。',
    meet: ['云里站起来一阵风。有头，有尾，低头看了你一眼。', '学鸠在远处笑：又来一个要上天的。'],
    after: ['最上头没有风，也没有声音。往下看，也是一片蓝。', '它松开你。你落了很久，落得很轻。'],
    page: '大鹏要上九万里，得先等它站起来。帚公扫了一辈子云，说数它踩过的地方最干净。问它上头有什么，它说什么也没有，所以才去。到了顶上，风停了，剩下那一截，是你自己转上去的。',
  },
];
