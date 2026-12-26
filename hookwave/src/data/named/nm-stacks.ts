// 千屿有名字的三条。
import type { NamedFish } from './types';
export const NM_STACKS: NamedFish[] = [
  {
    id: 'nm_stacks_1', name: '状元', epithet: '考了九年，今年题又偏了', by: 'hollis', region: 'stacks', spot: 'y4', sp: 'hurdlemullet', len: 2.6, tier: 5, mood: 'ao',
    over: { stat: { pull: 1, speed: 1, cunning: 1 }, moves: [{ id: 'wrap', p: { n: 3 } }, { id: 'cut' }, { id: 'headshake', w: 0.6 }], look: { col: { back: [0.5, 0.05, 0.02], side: [0.86, 0.2, 0.05], belly: [0.95, 0.75, 0.3], fin: [0.9, 0.1, 0.03], accent: [0.95, 0.75, 0.2] }, shine: 0.8 } },
    d: 0.5, sec: 100, stam: 0.95, hurt: 1, when: { weather: ['rain'] }, call: { bait: 'plant', depth: [0, 10] },
    clue: '下雨天，落瀑潭，十米以内，挂素的。赶考的人吃得清淡。',
    rule: '连跳三回，一回比一回久。离水压竿，落水才顿。', tip: '压着别抬。盯住水上那个圈，圈合拢了再顿。',
    meet: ['雨打在潭面上。瀑布底下，有条红的在来回踱步。', '它停下来，看了看瀑布，又看了看你。', '像是在说：别挡着。'],
    after: ['它在船边喘了一会儿，额头上那道印子，红得发亮。', '你说：中了。', '它愣了半天，忽然一甩尾巴，往瀑布那边去了。'],
    page: '跃门鲤考不过，隔年再来，来几年就算了。这一条考了九年。韦大嗓在底下替它喊了九年「差一点」。我问它还考不考，它没理我，在练起跑。',
  },
  {
    id: 'nm_stacks_2', name: '瓜田李下', epithet: '你别弯腰，它看着呢', by: 'wren', region: 'stacks', spot: 'y2', sp: 'sweetfish', len: 0.9, tier: 4, mood: 'lie',
    over: { stat: { speed: 1.2, temper: 1, pull: 1 }, moves: [{ id: 'charge', p: { speed: 1.15 } }], strings: undefined, look: { shine: 0.8, col: { back: [0.1, 0.2, 0.04], side: [0.62, 0.68, 0.3], belly: [0.9, 0.9, 0.78], fin: [0.9, 0.5, 0.06], accent: [0.95, 0.8, 0.05] } } },
    d: 0.45, sec: 90, hurt: 1.25, when: { slot: ['day'] }, call: { bare: true, depth: [0, 8] },
    clue: '白天，门石下，八米以内，空钩。什么都别带，免得说不清。',
    rule: '圈在哪，竿就把它引到哪。进了圈就松手，别碰。', tip: '圈近了收，圈远了放，偏了就倾。到了千万别收。',
    meet: ['石头边上有条香鱼，来回巡。左边看一眼，右边看一眼。', '它盯着你的手。', '你把手举起来，给它看：空的。'],
    after: ['它绕着你的船看了一圈，舱里也看了。', '什么都没少。', '它挪开半尺，让你过去。挺客气的。'],
    page: '香鱼守一块石头，它守两块，所以一天到晚在两头跑。没人偷它的，它也不信。白苎说这叫避嫌，说完看了一眼隔壁那堵没了的墙，脸红了。', seal: '避嫌',
  },
  {
    id: 'nm_stacks_3', name: '排头', epithet: '后头还有四十七米', by: 'tomas', region: 'stacks', spot: 'y6', sp: 'ziplineeel', len: 48, tier: 8, mood: 'juan',
    over: { stat: { speed: 0.7, pull: 1, temper: 0.8, agility: 0.7 }, moves: [{ id: 'wallcling', p: { n: 3, gap: 0.5 } }, { id: 'wrap', p: { n: 3 } }, { id: 'dive', w: 0.6, p: { depth: 12, speed: 0.7 } }], strings: [{ seq: ['wallcling', 'wrap'] }] },
    d: 0.4, sec: 170, stam: 1.3, hurt: 0.55, when: { slot: ['dawn'], weather: ['mist', 'cloudy'] }, call: { depth: [0, 20], still: 10 },
    clue: '清晨有雾或多云，负屿影，停船等十秒再下钩，二十米以内。',
    rule: '弯子从头上一节节传来，传到亮的那节，竿往那边接。', tip: '眼睛看远处，别看脚下。灯走左边就往左，右边就往右。',
    meet: ['雾里泊着一排竹筏，长得看不见头。', '你等了十秒。它也等了十秒。', '然后那排竹筏，自己动了一下。'],
    after: ['四十八米，从船边过，过了好一会儿。', '最后一节经过时，尾巴在船帮上拍了两下。', '篾爷后来说：那是「扎得行」。'],
    page: '负屿走了，它就来这片空水里趴着，替人占地方。篾爷编了一辈子筏，两根一组，三组一排，说从没编过这么直的。它是哪根的头，谁也不知道，反正它在最前面。',
  },
];
