// 霜门有名字的三条。
import type { NamedFish } from './types';
export const NM_SHUANGMEN: NamedFish[] = [
  {
    id: 'nm_shuangmen_1', name: '门板', epithet: '关上就不开', by: 'laomian', region: 'shuangmen', spot: 's1', sp: 'yongdie', len: 5.5, tier: 6,
    over: { stat: { speed: 0.8, pull: 1, temper: 0.8 }, moves: [{ id: 'dive', p: { depth: 10 } }, { id: 'headshake', w: 0.8 }, { id: 'sweep', from: 2, w: 0.7 }, { id: 'cut', w: 0.6 }], strings: undefined },
    d: 0.5, sec: 115, stam: 1.15, hurt: 1.6, when: { weather: ['snow'] }, call: { bait: 'fish', depth: [22, 36] },
    clue: '下雪天，浮冰汀，二十二米往下，挂鱼饵。敲门没用，得撬。',
    rule: '它哪边翘，竿就往哪边撬，边撬边收。', tip: '直着拉没用。它换一边，你也换一边。',
    meet: ['钩子挂底了。你拽了拽，底也拽了拽你。', '……底在喘气。'],
    after: ['它翻过来，白肚皮朝天，歇了口气。', '你比了比，跟暖屋那扇门一般大。', '你把它放回去。它贴回冰上，关得严严实实。'],
    page: '暖屋的门叫风刮跑过一回。那一夜是它趴在门口，替棉姨挡到天亮。新门照着它的尺寸打的，一寸不差。棉姨见谁进来都先说一个字，是教人把门带上，也是谢它。',
  },
  {
    id: 'nm_shuangmen_2', name: '四百零一岁', epithet: '比尺子还老', by: 'chi', region: 'shuangmen', spot: 's4', sp: 'shuisha', len: 10, tier: 7,
    over: { stat: { speed: 0.7, pull: 1.05, temper: 1 }, moves: [{ id: 'headshake', p: { inT: 0.7, outT: 0.7 } }, { id: 'sweep' }, { id: 'deadweight', w: 0.6 }], strings: undefined },
    d: 0.5, sec: 150, stam: 0.94, hurt: 1.02, when: { hours: [0, 4] }, call: { bait: 'blood', depth: [100, 260] },
    clue: '半夜零点到四点，鲸歌带，一百米往下，给它一块带血的。',
    rule: '它打呼你就收。呼声停了别动，别吵醒它。', tip: '呼声一停全松开。它梦游，就放着线跟它走。',
    meet: ['呼——', '线那头很沉，沉得很匀。它没醒。'],
    after: ['你把钩摘了，推了它一把。', '它咂了咂嘴，漂走了。', '尺先生在本子上记：四百零一岁零一天。'],
    page: '尺先生每年量它一回。它一年长一指宽，推回去是四百零一岁。今年去量，倒短了半指。他没说是尺子的事，也没说是鱼的事，只写：今年睡得香，缩起来了。', seal: '四百零一',
  },
  {
    id: 'nm_shuangmen_3', name: '黑白子', epithet: '下了一辈子，没分输赢', by: 'awu', region: 'shuangmen', spot: 's3', sp: 'niji', len: 9.5, tier: 8,
    over: { stat: { speed: 1, pull: 0.9, agility: 1.05, temper: 0.95 }, moves: [{ id: 'cut' }, { id: 'leap', w: 0.4, p: { height: 1.1 } }, { id: 'dash', p: { dist: 14 } }, { id: 'sweep', from: 2, w: 0.7 }, { id: 'charge', w: 0.7 }], strings: undefined },
    d: 0.5, sec: 160, stam: 1.3, hurt: 0.68, when: { slot: ['dawn', 'dusk'] }, call: { bait: 'cold', depth: [0, 10] },
    clue: '天要亮没亮、要黑没黑的时候，蓝门流，十米以内，挂个冰的。',
    rule: '应完一头，松弦把竿扫给另一头。不许连着应。', tip: '看头顶的字。该谁，竿就往谁那边放。',
    meet: ['水里过来一头黑的。又过来一头白的。', '它们一左一右停下，等你先落子。'],
    after: ['黑的蹭了蹭船头，白的蹭了蹭船尾。', '两头一块儿沉下去，谁也没抢先。', '（呜。）阿呜说，和棋。'],
    page: '阿呜在冰上画了一黑一白两头鲸，中间一张棋盘。他比划半天，你看懂了：一家一步，谁也不多走。有一年白的病了，黑的在冰边等了一冬天，一步也没落。',
  },
];
