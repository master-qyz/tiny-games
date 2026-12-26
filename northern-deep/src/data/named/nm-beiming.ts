// 北冥有名字的三条。水面太静，谁在里头都会有回应，所以三条都要你先开口、先伸手、先表态。
import type { NamedFish } from './types';
export const NM_BEIMING: NamedFish[] = [
  {
    id: 'nm_beiming_1', name: '另一个你', epithet: '它也在等你先动', by: 'zhuang', region: 'beiming', spot: 'b1', sp: 'wangliang', len: 6, tier: 7,
    over: { stat: { speed: 0.9, pull: 0.95, cunning: 0.8, temper: 0.75 }, moves: [{ id: 'cut' }, { id: 'dash', w: 0.8 }, { id: 'listen', w: 0.7 }, { id: 'mirage', from: 2, w: 0.6 }], strings: undefined, look: { glow: { col: [0.45, 0.35, 0.95], amt: 0.5, kind: 'line' } } },
    d: 0.4, sec: 115, hurt: 0.83, when: { weather: ['still'] }, call: { bare: true, still: 8, depth: [0, 60] },
    clue: '第一重静，要没有风。停船八秒，空钩下水，等水面看清你。',
    rule: '它学你的竿，慢半拍，反着来。两根竿叠上时顿。', tip: '先往一边倾住，等它学稳了忽然换边，两根竿就碰上。',
    meet: ['水太静了。你往下看，底下有个人也在往上看。', '他也拿着竿。'],
    after: ['你松了手。他也松了手，慢了半拍。', '他冲你点点头，你没点。', '……你点了。'],
    page: '影子边上还有一圈影子，本名罔两。它在第一重静住久了，没有别人可学，只好学钓鱼的。你收它收，你走它走。只有一样它学不会：你下一步想干什么。你自己也不知道，所以它输了。', seal: '也是你',
  },
  {
    id: 'nm_beiming_2', name: '话说一半', epithet: '剩下半句在你那儿', by: 'axian', region: 'beiming', spot: 'b2', sp: 'xisheng', len: 24, tier: 8,
    over: { stat: { speed: 0.7, pull: 0.94, temper: 0.68 }, moves: [{ id: 'song', p: { hold: 1.5, tol: 0.11 } }, { id: 'listen', w: 0.7 }, { id: 'gulp', w: 0.7 }, { id: 'sounding', from: 2, w: 0.7 }, { id: 'sweep', from: 2, w: 0.6 }], strings: undefined },
    d: 0.4, sec: 130, hurt: 0.72, call: { bait: 'song', depth: [0, 60] },
    clue: '第二重静，六十米以内，挂一只会响的饵。总得有人先出个声。',
    rule: '它拿亮点画半句就停了。剩下半句，你用竿画完。', tip: '看它怎么走：转弯的接着转弯，来回的接着来回。',
    meet: ['弦动了几下，停了。', '像有人开了口，又觉得没人在听。'],
    after: ['它把那句话从头到尾唱了一遍。这回没有停。', '你一个字也没听懂。', '弦听懂了，响了很久。'],
    page: '它的调子跟别的鲸差一点，唱了一辈子，没谁接过。后来它就不唱完了：说半句，停下来，等一等。人家当它天生话少。阿弦说，它话多得很，就差一个接茬的。',
  },
  {
    id: 'nm_beiming_3', name: '正在开会', epithet: '一千个我，九百种意见', by: 'xiaoluo', region: 'beiming', spot: 'b3', sp: 'qianwo', len: 60, tier: 8,
    over: { stat: { speed: 0.7, pull: 1, agility: 0.8, temper: 0.9 } },
    d: 0.4, sec: 130, hurt: 0.62, call: { prey: 'zhaojun', depth: [0, 60] },
    clue: '第三重静，舱里留一条活的朝菌，六十米以内下钩。会上正好缺一位。',
    rule: '各出一个提案。落槌的时候，竿倾着谁就办谁的。', tip: '金的是小事，一件；红的是大事，两件。不选就全办。',
    meet: ['底下亮起一长串灯，一节一节，像在点名。', '朝菌下去了。你听见一声：人到齐了。'],
    after: ['散会了。灯一节一节灭下去。', '最后一节没有走，把椅子一把一把摆好。', '它给朝菌留了一把，也给你留了一把。'],
    page: '千我不是一条，是一千个小东西手拉着手。往哪游要表决，吃什么要表决，表决之前先表决怎么表决。小螺去旁听过一回，回来说：它们吵得可凶了，吵完一看，手一直拉着。', seal: '会议',
  },
];
