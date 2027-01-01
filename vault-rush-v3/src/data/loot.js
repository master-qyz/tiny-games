// 货表。value 是美元票面，装车加价见 game/price.js，记账见 game/settle.js。
//   slots 占几格车位；bag 占几格背包（没写 = 进不了背包）；一律是二进制能整除的分数，加加减减不会差出一根头发
//   heft  手感重量，只管走路快慢和塔晃，界面上不出现；carry 怎么拿：bag 进背包 stack 叠怀里 sack 上肩 art 两手抱 push 推 winch 绞盘拖
//   free  不占车位、不算钱、绑车顶；method 搬法（下面那张表）；color 小图标底色
// 1 格 = 8 捆钞票 = 2 根金条 = 1 袋金币 = 1 包珠宝。
import { FACE_VALUE } from './tune/eco.js';
import { L } from '../i18n.js';

// 进货时按当章面额定单价，特殊地点现做的货也走这里。已标价的货不再换算。
export const faceValue = (value, notes = FACE_VALUE.cash) => Math.round(value * notes / FACE_VALUE.cash);
export const LOOT = {
  cash:     { name: L('钞票捆', 'Cash'),             value: FACE_VALUE.cash,   slots: 1 / 8, bag: 1 / 8, heft: .6,  carry: 'bag',   method: 'bag',     color: '#5fae6b' }, // 真空砖还是它：item.n = 2，两捆的钱占一捆的地方
  gold:     { name: L('金条', 'Gold Bar'),           value: FACE_VALUE.gold,   slots: 1 / 2,             heft: 10,  carry: 'stack', method: 'stack',   color: '#ffc23d' },
  coin:     { name: L('金币袋', 'Gold Coin Sack'),        value: FACE_VALUE.coin,  slots: 1,                 heft: 12,  carry: 'sack',  method: 'toss',    color: '#c98b4a' },
  // —— 保管箱里开出来的，一律半格
  bond:     { name: L('无记名债券', 'Bearer Bonds'), value: FACE_VALUE.bond,   slots: 1 / 2, bag: 1 / 2, heft: 1,   carry: 'bag',   method: 'pick',    color: '#e9d8a6' },
  watch:    { name: L('名表', 'Fine Watch'),         value: FACE_VALUE.watch,  slots: 1 / 2, bag: 1 / 2, heft: 1,   carry: 'bag',   method: 'pick',    color: '#b8c4cc' },
  ledger:   { name: L('黑账本', 'Black Ledger'),     value: FACE_VALUE.ledger,  slots: 1 / 2, bag: 1 / 2, heft: 1,   carry: 'bag',   method: 'pick',    color: '#3b3440' },
  diamond:  { name: L('裸钻袋', 'Loose Diamonds'),   value: FACE_VALUE.diamond,  slots: 1 / 2, bag: 1 / 2, heft: 1,   carry: 'bag',   method: 'pick',    color: '#bfefff' },
  // —— 展柜、墙上、地上的大件
  jewel:    { name: L('珠宝', 'Jewels'),             value: FACE_VALUE.jewel,  slots: 1,     bag: 1,     heft: 2,   carry: 'bag',   method: 'glass',   color: '#ff5d73' },
  painting: { name: L('名画', 'Painting'),           value: FACE_VALUE.painting,  slots: 4,     roll: 2,    heft: 8,   carry: 'art',   method: 'fragile', color: '#b06a3b' }, // roll：精派卷起来占背包 2 格
  pallet:   { name: L('钞票垛', 'Cash Pallet'),      value: FACE_VALUE.pallet, slots: 8,                 heft: 90,  carry: 'push',  method: 'push',    color: '#4f9a5c' },
  statue:   { name: L('黄金巨像', 'Gold Statue'),    value: FACE_VALUE.statue, slots: 12,                heft: 260, carry: 'winch', method: 'winch',   color: '#ffb52e' },
  trophy:   { name: L('镇店货', 'the Showpiece'),    value: FACE_VALUE.trophy, slots: 4,                 heft: 6,   carry: 'art',   method: 'fragile', color: '#ff4b2b' }, // 再乘 place.trophyMul；车满了也装得下，自己从不被踢
  atm:      { name: L('提款机', 'ATM'),              value: FACE_VALUE.atm,  slots: 6,                 heft: 80,  carry: 'push',  method: 'push',    color: '#4c7fa8' },
  safe:     { name: L('整只保险柜', 'Whole Safe'),   value: FACE_VALUE.safe,  slots: 4,                 heft: 60,  carry: 'push',  method: 'push',    color: '#7a7f88' }, // 连柜子一起卖，比里面那件多两成半；这里是估价，知道里面是什么的人自己写 item.v
  piano:    { name: L('古董钢琴', 'Antique Piano'),  value: FACE_VALUE.piano, slots: 8,                 heft: 90,  carry: 'push',  method: 'push',    color: '#4a2f24' },
  // —— 特殊地点
  token:    { name: L('金虎币', 'Tiger Coin'),       value: 0,     slots: 1 / 8, bag: 1 / 8, heft: 1,   carry: 'bag',   method: 'bag',     color: '#ffcf4a' }, // 值多少由老虎定，写在 item.v
  brick:    { name: L('钞砖', 'Cash Brick'),         value: FACE_VALUE.brick,  slots: 1 / 2, bag: 1 / 2, heft: 1,   carry: 'bag',   method: 'bag',     color: '#6cc07a' }, // 占 4 捆的地方；场上现印的按车厢格数另算价（game/special.js 的 brickOf），这个数只在没有印钞机的时候用
  junk:     { name: L('花票', 'Misprints'),          value: FACE_VALUE.junk,   slots: 1 / 2, bag: 1 / 2, heft: 1,   carry: 'bag',   method: 'bag',     color: '#b9a6d8' },
  nest1:    { name: L('套娃第一层', 'Nesting Safe, Layer 1'), value: FACE_VALUE.nest1,  slots: 1, bag: 1 / 4, heft: 2, carry: 'bag', method: 'pick',   color: '#d8b25a' }, // 3200 × 几口（tune/special.js 的 DOLL.pay）；车大了再涨，写 item.v
  nest2:    { name: L('套娃第二层', 'Nesting Safe, Layer 2'), value: FACE_VALUE.nest2,  slots: 1, bag: 1 / 4, heft: 2, carry: 'bag', method: 'pick',   color: '#d8b25a' },
  nest3:    { name: L('套娃第三层', 'Nesting Safe, Layer 3'), value: FACE_VALUE.nest3,  slots: 1, bag: 1 / 4, heft: 2, carry: 'bag', method: 'pick',   color: '#d8b25a' },
  nest4:    { name: L('套娃第四层', 'Nesting Safe, Layer 4'), value: FACE_VALUE.nest4,  slots: 1, bag: 1 / 4, heft: 2, carry: 'bag', method: 'pick',   color: '#d8b25a' },
  nest5:    { name: L('套娃最里层', 'Nesting Safe, the Last One'), value: FACE_VALUE.nest5, slots: 1, bag: 1 / 4, heft: 2, carry: 'bag', method: 'pick', color: '#d8b25a' },
  // —— 不算钱、不占格，绑车顶
  relic:    { name: L('老物件', 'Keepsake'),         value: 0,     slots: 0,     free: true, heft: 6,   carry: 'art',   method: 'fragile', color: '#ff9a4d' },
  part:     { name: L('金猫的零件', 'Golden Cat Part'), value: 0,  slots: 0,     free: true, heft: 6,   carry: 'art',   method: 'fragile', color: '#ffd76a' },
};
/** 保管箱里开出什么，按份抽；按权重取平均价 */
export const BOX_DROPS = [['bond', 42], ['watch', 30], ['ledger', 16], ['diamond', 12]];

/** 八种搬法：动作键上的字和一句教学 */
export const METHODS = {
  bag:     { name: L('扫钞', 'Scoop'),   verb: L('按住 扫进背包', 'Hold to scoop'),        desc: L('站到钞票架前按住动作键，越扫越快。', 'Stand at a cash shelf and hold. It speeds up as you go.') },
  stack:   { name: L('叠金', 'Stack'),   verb: L('按住 叠到怀里', 'Hold to stack'),        desc: L('金条一根根叠在怀里，叠得越高晃得越厉害，急停急转会塌。', 'Stack gold bars in your arms. The taller the tower, the wobblier. Sudden stops topple it.') },
  toss:    { name: L('抛袋', 'Toss'),    verb: L('扛起钱袋', 'Shoulder the sack'),         desc: L('扛上肩走得慢，不如扔。金圈套住谁，点一下就中：进车厢多给钱，砸保安能砸晕。', 'Slow to carry, so throw it. Tap when the gold ring is on: the van pays extra, guards take a nap.') },
  pick:    { name: L('开锁', 'Pick'),    verb: L('撬保管箱', 'Pick the box'),              desc: L('指针转进亮区时按下。里面有什么，打开才知道。', 'Press when the needle hits the bright zone. You find out what it is when it opens.') },
  glass:   { name: L('破柜', 'Glass'),   verb: L('按住切 / 点按砸', 'Hold to cut / tap to smash'), desc: L('按住慢慢切，安静；快速点按直接砸，很吵，掉时间。', 'Hold to cut it quietly. Tap fast to smash it, which is loud and costs time.') },
  fragile: { name: L('护送', 'Escort'),  verb: L('搬下名画', 'Take it down'),              desc: L('双手抱着，奔跑和磕碰都会掉价。', 'Two paws. Running and bumping both lower the price.') },
  push:    { name: L('推车', 'Push'),    verb: L('推走', 'Push it'),                       desc: L('用地牛推整件，惯性很大，提前减速。', 'Wheel the whole thing out. It has momentum, so brake early.') },
  winch:   { name: L('绞盘', 'Winch'),   verb: L('挂钩拖走', 'Hook it up'),                desc: L('从车尾拉出钢索挂上，绞盘会沿你走过的路把它拖回来。卡住了去踹一脚。', 'Run the cable from the van and hook it. The winch follows your path back. Kick it if it snags.') },
};
export const METHOD_ORDER = ['bag', 'stack', 'toss', 'pick', 'glass', 'fragile', 'push', 'winch'];
