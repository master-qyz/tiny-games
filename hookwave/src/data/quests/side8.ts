// 北冥支线
import type { QuestDef } from './types';
import { side, st, talk } from './kit';
import { when } from './text';
const R = 'hush' as const;
export const SIDE8: QuestDef[] = [
  side(8, R, 's8_zz', '第七窍', 10, { giver: 'quill', line: '庄先生抬杠', need: { done: ['m8_2'] }, intro: [
    'quill|从前有位浑沌，没有眼睛耳朵。朋友好心替它凿，一天一窍。',
    'quill|凿到第七天，它死了。好心办的事。',
    'quill|它要是咬了你的钩，你拆到六成就行了。放它走。'] },
    st('钓到浑沌，放它走', { g: 'free', sp: 'whitenoise', how: 'released', n: 1 }, 'b4', '|它在船边停了一会儿。没有脸，可你觉得它在看你。'),
    talk('quill', '回来告诉他', 'home_n',
      'quill|放了？',
      'you|放了。留着一窍没开。',
      'quill|好。人也该留一窍。',
      '|他想了想，又补了一句。',
      'quill|鲁大脚那一窍留得就很大。')),
  side(8, R, 's8_xs', '没有人应的那个音', 12, { giver: 'juno', line: '阿弦的耳朵', need: { done: ['m8_3'] }, intro: [
    'juno|北边有条鲸，唱的调子跟别的鲸差一点点。',
    'juno|就差这么一点，谁都当没听见。它唱了一辈子。',
    'juno|你把弦绷到它那个音上，应它一声。一声就行。'] },
    st('应一应那条叫「希声」的鲸', { g: 'catch', sp: 'quietwhale', n: 1 }, 'b2',
      '|它停下来，等了很久，又唱了一遍。',
      '|这一遍，比刚才高兴。'),
    talk('juno', '告诉阿弦', 'home_n',
      'juno|听见了。隔着一片海都听见了。',
      '|她把墙上一张琴取下来，那根弦故意调偏了一点点。',
      'juno|留着。它要是再唱，这根会自己响。')),
  side(8, R, 's8_nail', '钉桌子', 8, { giver: 'tunde', need: { done: ['m8_5'] }, intro: [
    'tunde|它要是醒了，肯定得翻身！',
    'tunde|全岛的东西都得钉上！桌子椅子锅碗瓢盆！',
    'tunde|木头不够！铁也不够！你有没有！'] },
    st('拿十块木料来', { g: 'have', mat: 'wood', n: 10, take: true }, 'home_n'),
    st('再拿六块铁料', { g: 'have', mat: 'iron', n: 6, take: true }, 'home_n'),
    talk('tunde', '看看钉成什么样了', 'home_n',
      '|门钉上了。人都从窗户进出。',
      '|胖橘的垫子也钉上了。胖橘坐上去试了试，没有说话。',
      'pip|他把我的雪人也钉上了。',
      'tunde|安全！')),
  side(8, R, 's8_night', '前一晚', 10, { giver: 'halvard', need: { done: ['m8_6'] }, intro: [
    'halvard|明天。',
    'halvard|今晚都没睡。你去转转。'] },
    talk('juno', '斫琴坊亮着', 'home_n',
      'juno|调好了。再调就是紧张了。',
      'juno|这根弦跟了你一路。明天要是断了……',
      'juno|断了就断了。响过的。'),
    talk('biscuit', '栈桥尽头', 'home_n',
      '|胖橘看着黑漆漆的水。',
      'biscuit|那晚她上船，我说我也去。',
      'biscuit|她说你留下，替我看着账。我答应了。',
      'biscuit|……猫答应的事不多。'),
    talk('rook', '灯塔台阶上', 'home_n',
      'rook|我爹打呼噜。以前没觉得好听。',
      when('bell_back', '|栈桥上的铃铛，叮了一下。'),
      'rook|去睡吧。明天我叫你。',
      'you|你先到？',
      'rook|一起。')),
];
