// 饵 30 种。tags 决定谁会来，size 决定来的个头，mods 是挂着它那一竿的小脾气。
import type { BaitDef } from '../sim/build/api';
import type { StatMods } from '../sim/fight/api';
import type { BaitTag, Tier } from '../core/types';
const X = (n: number) => ({ mul: n }), A = (n: number) => ({ add: n });
const b = (id: string, name: string, tier: Tier, tags: BaitTag[], size: [Tier, Tier], way: { p?: number; c?: Record<string, number> }, desc: string, mods?: StatMods, reusable?: boolean): BaitDef => ({ id, name, tier, tags, size, price: way.p, craft: way.c, desc, mods, reusable });
export const BAITS: BaitDef[] = [
  // 青螺湾：随手可得
  b('worm', '蚯蚓', 1, ['worm'], [1, 3], { p: 1 }, '后院挖的。它自己也没想到会有这一天。'),
  b('lugworm', '沙蚕', 1, ['worm'], [1, 4], { p: 2 }, '比蚯蚓多很多条腿，鱼觉得更值。', { bite: X(1.1) }),
  b('shrimp', '虾米', 1, ['shrimp'], [1, 4], { p: 3 }, '开过背，去了线。鱼的待遇比你好。'),
  b('wigglelure', '木鱼儿', 1, ['shiny', 'fish'], [2, 5], { p: 45, c: { wood: 3 } }, '假的，但能用一辈子。鱼每次都信。', { bite: X(0.9) }, true),
  b('breadball', '剩米饭', 1, ['plant'], [1, 3], { p: 1 }, '昨晚的。捏成团，别自己吃了。', { bite: X(1.15), quality: X(0.95) }),
  // 千屿
  b('seaweed', '紫菜团', 2, ['plant'], [2, 5], { p: 6 }, '撒了芝麻。老实的鱼都吃素。'),
  b('driedanchovy', '银鱼干', 2, ['fish'], [2, 5], { p: 8 }, '鱼干钓鱼，听着像家里的丑事。'),
  b('squidtentacle', '鱿鱼须', 2, ['squid'], [3, 6], { p: 10 }, '有嚼劲，咬上了就不肯松嘴。', { hook: X(1.1) }),
  b('spoonlure', '亮片', 2, ['shiny'], [2, 6], { p: 160, c: { iron: 4, pearl: 1 } }, '会翻面，会闪。鱼和小螺都抵抗不了。', { bite: X(1.05) }, true),
  // 赤礁
  b('chilishrimp', '辣椒虾', 3, ['shrimp', 'hot'], [3, 6], { p: 18 }, '赤礁的鱼口味重。咬钩以后脾气也重。', { jinGain: X(1.05) }),
  b('ashball', '火山灰团', 3, ['hot'], [3, 7], { p: 26, c: { 'scale:bottom': 1 } }, '摸着烫手，扔下去咕嘟咕嘟冒泡。', { resHeat: A(0.12) }),
  b('chum', '血鱼块', 3, ['blood', 'fish'], [4, 7], { p: 30 }, '味道能传三里地。来的都不是善茬。', { big: X(1.15), bite: X(1.1) }),
  b('coconut', '椰肉', 3, ['plant', 'shiny'], [2, 5], { p: 14 }, '白生生的，海龟见了走不动路。'),
  // 沉舟海
  b('weedflower', '马尾藻花', 4, ['plant', 'glow'], [3, 6], { p: 36 }, '金色的小气囊，咬下去会「啵」一声。', { quality: X(1.06) }),
  b('shipworm', '陈年船蛆', 4, ['worm'], [3, 7], { p: 40 }, '吃过三条船。临终遗愿是再看一眼海。', { hook: X(1.08) }),
  b('glowwick', '灯油棉', 4, ['glow'], [4, 7], { p: 52 }, '雾里点一盏，看看是谁先眨眼。', { gold: X(1.1) }),
  b('wholesquid', '整条鱿鱼', 4, ['squid', 'fish'], [5, 7], { p: 60 }, '很大一份，适合很大的客人。', { big: X(1.2), bite: X(0.9) }),
  // 雷泽
  b('eelchunk', '雷鳗段', 5, ['fish', 'shiny'], [4, 8], { p: 85, c: { 'scale:eel': 1 } }, '切开了还在抖。捏的时候请戴手套。', { resShock: A(0.12) }),
  b('ambergris', '龙涎香', 5, ['blood', 'song'], [5, 8], { p: 130, c: { 'scale:whale': 1 } }, '鲸鱼的一点心事。闻过的鱼会忽然沉默。', { luck: X(1.12) }),
  b('metaljig', '铁鱼', 5, ['shiny', 'fish'], [4, 8], { p: 900, c: { iron: 16, 'core:voltage': 1 } }, '鲁大脚打的，尾巴装反了，反而更像真的。', { strike: X(1.05) }, true),
  // 琉璃夜海
  b('glowshrimp', '荧光虾', 6, ['shrimp', 'glow'], [4, 8], { p: 150 }, '黑夜给了它黑色的海，它用来发光。', { bite: X(1.12) }),
  b('conchwhistle', '海螺哨', 6, ['song'], [5, 8], { p: 1600, c: { pearl: 6, 'core:neon': 1 } }, '沉下去自己会响。唱歌的鱼听见了，非要纠正它。', { window: X(1.03) }, true),
  b('starcandy', '蜜渍星子', 6, ['glow', 'plant'], [4, 7], { p: 170 }, '其实是夜光藻拌糖。别告诉小螺。', { gold: X(1.15) }),
  // 霜门
  b('frozenshrimp', '冰封虾', 7, ['shrimp', 'cold'], [5, 8], { p: 230 }, '冻在冰里。化开要多久，它游过来就要多久。', { resCold: A(0.12) }),
  b('krillbrick', '磷虾砖', 7, ['shrimp', 'blood'], [6, 8], { p: 290 }, '一块砖是十万只磷虾。吃它的那位，一口三块。', { big: X(1.25), bite: X(0.95) }),
  b('snowfluff', '雪绒', 7, ['cold', 'shiny'], [5, 8], { p: 260 }, '像雪，不化。像绒，不暖。', { quality: X(1.08) }),
  // 北冥与天海
  b('ghostlight', '一豆魂火', 8, ['spirit', 'glow'], [6, 8], { p: 420, c: { 'scale:spirit': 1 } }, '手一拢就灭，一松又亮。来的客人没有影子。', { luck: X(1.15) }),
  b('cottoncandy', '云糯', 9, ['plant', 'spirit'], [5, 8], { p: 520 }, '天海的云掐一块，搓圆。要趁它飘走之前挂上去。', { elastic: X(1.05) }),
  b('reflection', '倒影', 9, ['spirit', 'song'], [6, 8], { p: 5200, c: { pearl: 20, 'core:hush': 2 } }, '从静海面上揭下来的一张。挂上钩，水里就多了一个你。', { window: X(1.04), gold: X(1.1) }, true),
  b('wildcard', '逍遥饵', 10, ['worm', 'shrimp', 'fish', 'squid', 'spirit'], [3, 8], { p: 800, c: { 'core:hush': 1, 'core:skysea': 1 } }, '什么都像，又什么都不是。庄先生说，饵与非饵，鱼自己知道。', { bite: X(1.1), big: X(1.1), luck: X(1.1) }),
];
export const BAIT_MAP: Map<string, BaitDef> = new Map(BAITS.map((x) => [x.id, x]));
