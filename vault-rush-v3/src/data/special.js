// 四处特殊地点：地点表、赌场的灯、套娃、集装箱、全部台词。纯数据；怎么算在 game/{special,tigerOdds,portPuzzle}.js，灯光调色在 specialLook.js。places.js 把它们展开进去，字段见那边；这里多出来的几个：
// set 凑齐哪一套开它；slotRef 量价钱时按几格车位算；guests fear 客人外形和喊的话；head 小票抬头；deco 第一次去成送的摆设；idle 带来了也没处用的道具（配道具时提一句）；live 现在开不开得出来，false = 上线以后才翻开
import { L } from '../i18n.js';
import { SPECIAL, DOLL, CRANE } from './tune/special.js';
export const SPECIALS = {
  casino: {
    id: 'casino', kind: 'special', chapter: 2, rank: 1, skin: 2, set: 'band', slotRef: 20, live: true, // 草台班子凑齐开它，约第 11 单
    name: L('吞金乐宫', 'The Gulp'), sub: L('老虎机，是真的老虎', 'The slot machines have actual teeth'),
    time: 100, stars: 1, features: ['camera', 'patrol'], music: 'gulp', show: 'casino', trophyMul: 0.6,
    route: { key: 'downtown', time: 'night', name: L('霓虹大道', 'Neon Strip'), length: 1650, finale: 'train' },
    trophy: { name: L('招财金虎', 'The Lucky Tiger'), desc: L('底下刻着：概不退还。', 'Engraved underneath: No refunds.') },
    head: L('概不退还', 'NO REFUNDS'), deco: 'tiger', idle: ['twin'],
    pal: { wall: '#8e2430', wall2: '#e8b860', floor: '#5a2a2a', floor2: '#3f1d22', trim: '#ffc23d', light: '#ffd79a', bg: '#2a0f1a' },
    guests: ['tourist', 'lady', 'reader', 'courier', 'granny'],
    fear: [L('它们会动？！', 'They move?!'), L('我就赢了一次……', 'I only won once...'), L('别喂我！', "Don't feed me to it!")],
  },
  mansion: {
    id: 'mansion', kind: 'special', chapter: 3, rank: 2, skin: 4, set: 'rich', slotRef: 20, live: true, // 假富豪，约第 23 单
    name: L('董事长的豪宅', "The Chairman's Mansion"), sub: L('他就睡在保险柜旁边', 'He sleeps right next to the safe'),
    time: 180, stars: 2, features: ['camera', 'patrol'], music: 'lullaby', show: 'mansion', trophyMul: 1,
    route: { key: 'canyon', time: 'night', name: L('半山公路', 'Hillside Road'), length: 2300, finale: 'bridge' },
    trophy: { name: L('套娃保险柜', 'The Nesting Safe'), desc: L('打开一只，还有一只。', 'Open one, meet the next.') },
    head: L('轻手轻脚', 'HANDLE QUIETLY'), deco: 'bed', idle: ['twin'],
    pal: { wall: '#3a3f6a', wall2: '#c9a870', floor: '#6a4a34', floor2: '#4e3526', trim: '#d8b25a', light: '#cfdcff', bg: '#0e1730' }, guests: [], fear: [],
  },
  mint: {
    id: 'mint', kind: 'special', chapter: 8, rank: 4, skin: 3, set: 'float', slotRef: 28, live: true, // 花车；上线后第一次更新翻开
    name: L('吞金印钞厂', 'The Gulp Mint'), sub: L('越印越快，舍不舍得停', 'It only gets faster. Can you stop?'),
    time: 100, stars: 3, features: ['camera', 'patrol'], music: 'heist', show: 'mint', trophyMul: 0.6,
    route: { key: 'highway', time: 'night', name: L('印钞厂专线', 'Mint Freight Line'), length: 2050, finale: 'bridge' },
    trophy: { name: L('金滚筒', 'The Golden Roller'), desc: L('印第一张钱用的那根。', 'It printed the very first bill.') },
    head: L('油墨未干', 'INK STILL WET'), deco: 'press',
    pal: { wall: '#2f6a58', wall2: '#dfe6cf', floor: '#8f9a8c', floor2: '#74806f', trim: '#f0452c', light: '#e4ffe8', bg: '#102820' }, guests: [], fear: [],
  },
  port: {
    id: 'port', kind: 'special', chapter: 8, rank: 5, skin: 4, set: 'boat', slotRef: 28, live: true,  // 旱龙船；再下一次更新
    name: L('吞金港', 'Gulp Harbor'), sub: L('六只箱子，电只够吊三次', 'Six boxes. Power for three lifts.'),
    time: 100, stars: 3, features: ['patrol'], music: 'heist', show: 'port', trophyMul: 0.6, wet: true,
    route: { key: 'harbor', time: 'dawn', name: L('吞金港', 'Gulp Harbor'), length: 2250, finale: 'bridge' },
    trophy: { name: L('纯金船锚', 'The Golden Anchor'), desc: L('太沉了，这船从来没开过。', 'Too heavy. The ship never left.') },
    head: L('货已离港', 'CARGO DEPARTED'), deco: 'anchor',
    pal: { wall: '#2c4a5e', wall2: '#c8b48a', floor: '#5a6468', floor2: '#464f54', trim: '#ff8a3a', light: '#d8ecff', bg: '#0b1a24' }, guests: [], fear: [],
  },
};
export const ORDER = ['casino', 'mansion', 'mint', 'port'];

// ---------- 车大了货也多 ----------
export const MAXN = { cash: 48, till: 8, cart: 12, gold: 18, coins: 4 };   // 银行地图里每种架子摆过的最多件数，模型都放得下
/** 特殊地点不发牌，货是地图里写死的。车厢从 20 格涨到 48 格，架子上的件数从地图写的涨到放满；不在 MAXN 里的不变 */
export const stock = (kind, n, slots) => { const m = MAXN[kind], [lo, hi] = SPECIAL.stock; return m ? Math.round(n + (Math.max(n, m) - n) * Math.min(1, Math.max(0, (slots - lo) / (hi - lo)))) : n; };

// ---------- 赌场 ----------
export const NIGHTS = { gen: [8, 8, 8, 8, 6, 6, 4, 4], nor: [8, 8, 8, 6, 6, 6, 4, 4], tight: [8, 6, 6, 6, 6, 4, 4, 4] }; // 三种夜晚，八只老虎各亮几盏灯（一共十盏）【案】
export const NIGHT_NAME = {
  gen: ['大方夜', 'Generous Night'],
  nor: ['平常夜', 'Regular Night'], // 词表:casino
  tight: ['小气夜', 'Stingy Night'],
};

// ---------- 豪宅 ----------
/** 五层套娃里面各是什么。值几口、几道锁在 tune/special.js 的 DOLL；货表在 data/loot.js 的 nest1–nest5 */
export const NEST = [['一沓私房钱', 'Rainy-Day Cash'], ['金怀表', 'Gold Pocket Watch'], ['一盒没发出去的勋章', 'Undelivered Medals'], ['红宝石假牙', 'Ruby Dentures'], ['鸽子蛋钻石', 'The Pigeon-Egg Diamond']];
/** 几格车厢时，一口值多少底价：车大了开锁、吊箱子也要跟着值钱，不然不如搬货。T = DOLL | CRANE */
export const mouthOf = (slots, T = DOLL) => { const [lo, hi] = SPECIAL.stock; return T.mouth * (1 + T.up * Math.min(1, Math.max(0, (slots - lo) / (hi - lo)))); };

// ---------- 吞金港 ----------
const BOX = (id, type) => ({ v: CRANE.box[id][0] * CRANE.box[id][1], loot: [type, CRANE.box[id][0]], each: CRANE.box[id][1] });
/** 十五样货。w 3 沉 | 2 中 | 1 轻；v 值几口（算账和机器人用）；loot 开出来的货 [种类, 几件]；each 一件值几口（没写 = 按货表的价）；gag 不值钱的，开出来逗你一下。值钱的六样几件、多贵在 CRANE.box，名字里的数要对得上（port.test 会数） */
export const CARGO = {
  gold:    { id: 'gold',    name: ['四根足金', 'Four pure gold bars'],          w: 3, ...BOX('gold', 'gold') },
  coin:    { id: 'coin',    name: ['两袋古币', 'Two sacks of ducats'],          w: 2, ...BOX('coin', 'coin') },
  cash:    { id: 'cash',    name: ['十捆大钞', 'Ten fat cash wads'],            w: 2, ...BOX('cash', 'cash') },
  jewel:   { id: 'jewel',   name: ['三包宝石', 'Three bags of gems'],           w: 1, ...BOX('jewel', 'jewel') },
  diamond: { id: 'diamond', name: ['两袋裸钻', 'Two pouches of diamonds'],        w: 1, ...BOX('diamond', 'diamond') },
  art:     { id: 'art',     name: ['失传名画', 'A lost masterpiece'],           w: 1, ...BOX('art', 'painting') },
  tub:     { id: 'tub',     name: ['铸铁浴缸', 'A cast-iron bathtub'],       w: 3, v: 0,     loot: null,        gag: ['里面一只橡皮鸭', 'With a rubber duck in it'] },
  anvil:   { id: 'anvil',   name: ['二十只铁砧', 'Twenty anvils'],           w: 3, v: 0,     loot: null,        gag: ['真的有二十只', 'Yes, all twenty'] },
  lion:    { id: 'lion',    name: ['一对石狮子', 'A pair of stone lions'],   w: 3, v: 0,     loot: null,        gag: ['有一只戴墨镜', 'One is wearing sunglasses'] },
  cat:     { id: 'cat',     name: ['猫罐头', 'Cat food'],                    w: 2, v: .5,    loot: ['cash', 4], gag: ['底下压着四捆钱', 'Four bundles hidden underneath'] },
  paper:   { id: 'paper',   name: ['旧报纸', 'Old newspapers'],              w: 2, v: .5,    loot: ['cash', 4], gag: ['头版是你', "You're on the front page"] },
  pickle:  { id: 'pickle',  name: ['泡菜坛', 'Pickle jars'],                 w: 2, v: .5,    loot: ['cash', 4], gag: ['一股酸味', 'You can smell it from here'] },
  wig:     { id: 'wig',     name: ['假发', 'Wigs'],                          w: 1, v: .5,    loot: ['cash', 4], gag: ['顶着一顶走两步', 'It suits you'] },
  balloon: { id: 'balloon', name: ['气球', 'Balloons'],                      w: 1, v: .5,    loot: ['cash', 4], gag: ['全飞上天了', 'And up they go'] },
  pillow:  { id: 'pillow',  name: ['枕头', 'Pillows'],                       w: 1, v: .5,    loot: ['cash', 4], gag: ['下了一场羽毛雪', 'It is snowing feathers'] },
};
/** 八套舱单，牌子上写的就是这六样，不说哪箱是哪箱。后两套重量不成对，难一点；第一次去固定用第一套 */
export const LISTS = [
  ['gold', 'tub', 'coin', 'cat', 'jewel', 'wig'], ['gold', 'anvil', 'cash', 'paper', 'art', 'balloon'],
  ['gold', 'lion', 'coin', 'pickle', 'diamond', 'pillow'], ['gold', 'tub', 'cash', 'pickle', 'jewel', 'balloon'],
  ['gold', 'anvil', 'coin', 'paper', 'art', 'wig'], ['gold', 'lion', 'cash', 'cat', 'diamond', 'balloon'],
  ['gold', 'tub', 'anvil', 'coin', 'jewel', 'pillow'], ['gold', 'lion', 'coin', 'jewel', 'wig', 'balloon'],
];
/** 线索的说法：{a} {b} 换成货名。前八种说一样货，后五种说两样；真假由 game/portPuzzle.js 判 */
export const CLUES = {
  street:  ['「{a}」靠街那排', '{a}: street side'],           sea:     ['「{a}」靠海那排', '{a}: sea side'],
  left:    ['「{a}」在最左一列', '{a}: left column'],         mid:     ['「{a}」在中间一列', '{a}: middle column'],       right: ['「{a}」在最右一列', '{a}: right column'],
  notmid:  ['「{a}」不在中间那列', '{a}: not in the middle column'],
  odd:     ['「{a}」是单号箱', '{a}: odd number'],            even:    ['「{a}」是双号箱', '{a}: even number'],
  near:    ['「{a}」挨着「{b}」', '{a}: next to {b}'],        apart:   ['「{a}」不挨着「{b}」', '{a}: not next to {b}'],
  sameRow: ['「{a}」和「{b}」同一排', '{a}: same row as {b}'], sameCol: ['「{a}」和「{b}」同一列', '{a}: same column as {b}'],
  leftOf:  ['「{a}」在「{b}」左边', '{a}: left of {b}'],
};
/** 一条线索写成一句话。c = { k, x, y }，x y 是货名 id */
export const clueText = (c) => { const b = c.y ? L(...CARGO[c.y].name) : ''; return L(...CLUES[c.k]).replace('{a}', L(...CARGO[c.x].name)).replace('{b}', b.charAt(0).toLowerCase() + b.slice(1)); };

// ---------- 台词和提示 ----------
/** 对讲机、地上的一行字、机器上的字，按地点收在一处，代码里不散写。teach 第一次去的三步 */
export const SAY = {
  casino: {
    teach: [['灯越多，越容易中', 'More lights, better odds'], ['按住喂它', 'Hold to feed it'], ['走开吐两倍，再按搏六倍', 'Walk away: ×2. Press again: ×6 or nothing']],
    gen: ['今晚大方，金灯！', "Gold lights. They're feeling generous."], nor: ['红灯，平常夜。', 'Red lights. A regular night.'], tight: ['蓝灯，小气鬼。', 'Blue lights. Tight-fisted tonight.'],
    odds: ['{n}成', '{n}0%'], hold: ['走开 ×2', 'Walk away ×2'], again: ['再嚼 ×6', 'Chew Again ×6'], short: ['还差 {n}', '{n} short'], wont: ['它不吃这个', "It won't eat that"], sooner: ['保安早到 {n} 秒', 'Security −{n}s'],
    six: ['它吐了！全吐了！', 'It gave back everything!'], gulp: ['咽下去了。', 'And it swallowed.'], full: ['都喂饱了。', 'All fed.'], show: ['开演啦！', 'Showtime!'],
  },
  mansion: {
    teach: [['他呼的时候拧', 'Turn while he breathes out'], ['吸气，停手', 'Breathing in. Hands off'], ['还能开，也能推走', 'Open more, or push it out']],
    enter: ['嘘，他睡着呢。', "Shh. He's asleep."], two: ['再错他就醒了。', "One more and he's up."], wake: ['穿拖鞋追来了！', "He's coming in slippers!"], egg: ['鸽子蛋！', 'The pigeon egg!'],
    door: ['这边请。', 'This way, sir.'], butler: ['先生，您约了吗？', 'Do you have an appointment, sir?'], who: ['谁？！', 'Who is it?!'], teeth: ['我的假牙呢！', 'Where are my teeth?'],
  },
  mint: {
    teach: [['按一下，开印', 'Press to print'], ['它快卡了，舍得停吗？', "It's about to jam. Stop it?"], ['去把道杆扳回来', 'Pull the lever back']],
    shake: ['机器在抖。', "It's shaking."], smoke: ['冒烟了！', 'Smoke!'], jam: ['卡纸了。', 'Paper jam.'], back: ['钱往回走了！', "The money's going back!"], out: ['没纸了', 'Out of paper'], left: ['机器里还剩 {n} 块', 'Bricks left behind: {n}'],
  },
  port: {
    teach: [['六样都在，不说在哪', 'All six are here. Not where'], ['敲三下，听轻重', 'Knock and listen'], ['电只够吊三次', 'Power for three lifts']],
    up: ['起来了，起来了。', 'Up she goes.'], tub: ['一只浴缸。', "It's a bathtub."], found: ['找着了！', 'Found it!'], thunder: ['没听清，再敲。', 'Missed that. Knock again.'], lift: ['还能吊 {n} 次', 'Lifts left: {n}'],
  },
  useless: ['这里用不上', 'No use here'],
};
/** 黑客先看了一眼：卡上那一句。键见 game/special.js 的 hackHint */
export const HACK = {
  gen: ['今晚金灯，大方', 'Gold lights tonight. Generous'], nor: ['今晚红灯，平常', 'Red lights tonight. Regular'], tight: ['今晚蓝灯，小气', 'Blue lights tonight. Stingy'],
  room: ['除了镇店货，{name}最值钱', 'After the Showpiece, try: {name}'],
  early: ['第一卷纸卡得早，十六到二十三秒', 'First roll jams early: 16–23s'], late: ['第一卷纸卡得晚，二十四到三十秒', 'First roll jams late: 24–30s'],
  clue: ['多打听到一条线索', 'Picked up one extra clue'],
};
export { LOOK4, FLOOR4, NIGHT_COLOR } from './specialLook.js';
