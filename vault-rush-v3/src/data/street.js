// 老街：八家店、广场上的东西、老物件、金猫的六件。只管 id、名字、价钱、几章能买；长什么样、站在哪在 data/town.js。
import { L } from '../i18n.js';
import { ECO, SHOPUP } from './tune/eco.js';

/**
 * 店。open / two 第几章能动工（0 = 开局就开着）；price [一级, 二级]；relic 三级要哪件老物件：三级 = 二级 + 它到家，不要钱、自动成立
 * 每家给什么道具、伙计在 data/kit.js 的 from 里
 */
export const SHOPS = {
  garage:  { id: 'garage',  name: L('快搬公司', 'Quick Movers Garage'),       open: 0, two: 3, price: [0, 120000],      relic: 'engine' },
  noodle:  { id: 'noodle',  name: L('深夜面馆', 'Midnight Noodles'),          open: 1, two: 2, price: [6500, 70000],    relic: 'pot' }, // 第一单回来当场开张，不走工地
  tea:     { id: 'tea',     name: L('老街茶馆', 'Old Street Teahouse'),       open: 1, two: 2, price: [25000, 70000],   relic: 'parrot' },
  grocer:  { id: 'grocer',  name: L('百宝杂货', 'Odds & Ends'),               open: 1, two: 3, price: [25000, 120000],  relic: 'cannon' },
  barber:  { id: 'barber',  name: L('阿强理发', "Ah Qiang's Barbershop"),     open: 2, two: 3, price: [42500, 120000],  relic: 'chair' },
  laundry: { id: 'laundry', name: L('自助洗衣店', "Granny Sun's Laundry"),    open: 2, two: 4, price: [42500, 170000],  relic: 'fish' },
  gallery: { id: 'gallery', name: L('地下画廊', 'The Basement Gallery'),      open: 3, two: 4, price: [65000, 170000],  relic: 'wax' },
  club:    { id: 'club',    name: L('老街夜总会', 'Old Street Club'),         open: 4, two: 5, price: [100000, 275000], relic: 'jukebox' },
};
export const SHOP_IDS = Object.keys(SHOPS);

/**
 * 每家店的长期好处，一直有，每升一级都涨（数在 tune/eco.js 的 SHOPUP，game/stats.js 叠到属性上）。车库二级另外多的那格口袋由 game/eco.js 接在后面说
 * tag 两三个字的名目；say(lv) 这一级是什么样；more(a, b) 从 a 级到 b 级多了什么
 */
const at = (id, k, lv) => SHOPUP[id][k][Math.min(Math.max(lv, 0), 3)], P = (k) => `${Math.round(k * 100)}%`;
const boon = (id, k, tag, say, more) => [id, { tag, say: (lv) => say(at(id, k, lv)), more: (a, b) => more(at(id, k, b) - at(id, k, a)) }];
export const BOONS = Object.fromEntries([
  boon('garage', 'vanSlots', L('装货', 'Van room'), (v) => L(`车位 +${v} 格`, `Van slots +${v}`), (n) => L(`车上多 ${n} 格`, `${n} more van slots`)),
  boon('noodle', 'stamina', L('体力', 'Stamina'), (v) => L(`体力 +${P(v)}`, `Stamina +${P(v)}`), (n) => L(`多跑 ${P(n)} 的路`, `Run ${P(n)} longer`)),
  boon('tea', 'timeBonus', L('安静时间', 'Quiet time'), (v) => L(`安保晚到 +${v} 秒`, `Security +${v}s later`), (n) => L(`安保再晚到 ${n} 秒`, `${n} more quiet seconds`)),
  boon('grocer', 'sell', L('卖价', 'Prices'), (v) => L(`所有货多卖 ${P(v)}`, `All loot sells for +${P(v)}`), (n) => L(`每单多赚 ${P(n)}`, `Earn ${P(n)} more every job`)),
  boon('barber', 'xpRate', L('经验', 'XP'), (v) => L(`经验 +${P(v)}`, `XP +${P(v)}`), (n) => L(`升级快 ${P(n)}`, `Level up ${P(n)} faster`)),
  boon('laundry', 'keep', L('保本', 'Insurance'), (v) => L(`失手多保住 ${P(v)}`, `Keep +${P(v)} on a bust`), (n) => L(`失手多保住 ${P(n)}`, `Keep ${P(n)} more on a bust`)),
  boon('gallery', 'art', L('珠宝名画', 'Art and jewels'), (v) => L(`珠宝名画多卖 ${P(v)}`, `Art and jewels +${P(v)}`), (n) => L(`珠宝名画再贵 ${P(n)}`, `Art and jewels ${P(n)} dearer`)),
  boon('club', 'crewRate', L('伙计手脚', 'Crew speed'), (v) => L(`伙计手脚快 +${P(v)}`, `Crew speed +${P(v)}`), (n) => L(`伙计再快 ${P(n)}`, `Crew ${P(n)} faster`)),
]);
/** 摆设：每样让全部收入多一点点。n = 现在摆着几样 */
export const DECOR = { tag: L('收入', 'Income'), say: (n) => L(`摆设 ${n} 样，收入 +${P(n * ECO.site)}`, `${n} decoration${n === 1 ? '' : 's'}, income +${P(n * ECO.site)}`), more: () => L(`每单多赚 ${P(ECO.site)}`, `Earn ${P(ECO.site)} more every job`) };

/**
 * 广场。买的 10 样有 ch 和 price；送的 2 样 gift = 哪处特殊地点第一次去成；搬回来的 4 样 relic = 哪件老物件。
 * spots 有几个摆放位置（坐标在 data/town.js，存档只记第几个）；later = 上线以后才有，不算进 40 处
 */
export const PLAZA = {
  lamp:     { id: 'lamp',     name: L('路灯花坛', 'Lamps & Flowers'),               ch: 1, price: 30000,  spots: 3 },
  chess:    { id: 'chess',    name: L('棋桌', 'Chess Table'),                       ch: 1, price: 30000,  spots: 3 },
  grill:    { id: 'grill',    name: L('烤串车', 'Skewer Cart'),                     ch: 2, price: 47500,  spots: 2 },
  line:     { id: 'line',     name: L('晾衣绳和鸽子屋', 'Laundry Line & Dovecote'), ch: 2, price: 47500,  spots: 2 },
  lantern:  { id: 'lantern',  name: L('灯笼串', 'Lantern Strings'),                 ch: 3, price: 75000,  spots: 3 },
  candy:    { id: 'candy',    name: L('糖葫芦车', 'Candied Fruit Cart'),            ch: 3, price: 75000,  spots: 2 },
  toycar:   { id: 'toycar',   name: L('猫猫玩具车', 'Tin Cat Cart'),                 ch: 4, price: 120000, spots: 2 },
  tree:     { id: 'tree',     name: L('大树圆凳', 'Big Tree Bench'),                ch: 4, price: 120000, spots: 2 },
  teatable: { id: 'teatable', name: L('露天茶桌', 'Open-Air Tea'),                  ch: 5, price: 180000, spots: 2 },
  dance:    { id: 'dance',    name: L('扇子舞音响', 'Fan-Dance Speaker'),           ch: 6, price: 300000, spots: 2 },
  tiger:    { id: 'tiger',    name: L('退休老虎', 'Retired Tiger'),                 gift: 'casino',   spots: 1 },
  bed:      { id: 'bed',      name: L('董事长的大床', "The Chairman's Bed"),        gift: 'mansion',  spots: 1 },
  piano:    { id: 'piano',    name: L('钢琴', 'The Piano'),                         relic: 'piano',   spots: 1 },
  tumbler:  { id: 'tumbler',  name: L('不倒翁', 'The Roly-Poly'),                   relic: 'tumbler', spots: 1 },
  dragon:   { id: 'dragon',   name: L('龙头', 'The Dragon Head'),                   relic: 'dragon',  spots: 1 },
  goose:    { id: 'goose',    name: L('大白鹅', 'The Big White Goose'),             relic: 'goose',   spots: 1 },
  press:    { id: 'press',    name: L('退休印钞机', 'Retired Printing Press'),      gift: 'mint',     spots: 1, later: true },
  anchor:   { id: 'anchor',   name: L('金锚滑滑梯', 'Golden Anchor Slide'),         gift: 'port',     spots: 1, later: true },
};
/** 花钱买的那 10 样 */
export const PLAZA_BUY = Object.keys(PLAZA).filter((k) => PLAZA[k].price);
/** 一共几处：八家店各三级 + 广场（不含以后才有的） */
export const SITES = SHOP_IDS.length * 3 + Object.values(PLAZA).filter((p) => !p.later).length;

/** 老物件，顺序就是先出谁。from 在哪家；home 归哪家店，'plaza' = 摆广场；set 属于哪一套；big 只表示门要够宽，怎么搬看 tune 的 RELIC[id].how */
export const RELICS = {
  pot:     { id: 'pot',     name: L('大铜锅', 'The Big Copper Pot'),     from: 'corner',  home: 'noodle',  set: 'band',  big: false },
  parrot:  { id: 'parrot',  name: L('鹦鹉', 'The Parrot'),               from: 'corner',  home: 'tea',     set: 'band',  big: false },
  cannon:  { id: 'cannon',  name: L('大礼花筒', 'The Confetti Cannon'),  from: 'savings', home: 'grocer',  set: 'band',  big: false },
  chair:   { id: 'chair',   name: L('理发转椅', 'The Barber Chair'),     from: 'savings', home: 'barber',  set: 'rich',  big: true },
  fish:    { id: 'fish',    name: L('金鱼缸', 'The Goldfish Bowl'),      from: 'jewel',   home: 'laundry', set: 'rich',  big: false },
  wax:     { id: 'wax',     name: L('蜡像', 'The Wax Figure'),           from: 'jewel',   home: 'gallery', set: 'rich',  big: false },
  jukebox: { id: 'jukebox', name: L('老点唱机', 'The Jukebox'),          from: 'central', home: 'club',    set: 'float', big: true },
  engine:  { id: 'engine',  name: L('老发动机', 'The Old Engine'),       from: 'central', home: 'garage',  set: 'float', big: true },
  piano:   { id: 'piano',   name: L('钢琴', 'The Piano'),                from: 'museum',  home: 'plaza',   set: 'float', big: true },
  tumbler: { id: 'tumbler', name: L('不倒翁', 'The Roly-Poly'),          from: 'museum',  home: 'plaza',   set: 'boat',  big: false },
  dragon:  { id: 'dragon',  name: L('龙头', 'The Dragon Head'),          from: 'reserve', home: 'plaza',   set: 'boat',  big: true },
  goose:   { id: 'goose',   name: L('大白鹅', 'The Big White Goose'),    from: 'reserve', home: 'plaza',   set: 'boat',  big: false },
};
export const RELIC_IDS = Object.keys(RELICS);

/** 四套：凑齐三件开什么。opens 是特殊地点；花车、龙船先进庙会，对应的地点上线以后才翻开（SPECIALS[id].live） */
export const SETS = {
  band:  { id: 'band',  name: L('草台班子', 'The Street Troupe'),           items: ['pot', 'parrot', 'cannon'],     opens: 'casino' },
  rich:  { id: 'rich',  name: L('假富豪', 'The Phony Tycoon'),              items: ['chair', 'fish', 'wax'],        opens: 'mansion' },
  float: { id: 'float', name: L('自己会跑的花车', 'The Parade Float'),      items: ['jukebox', 'engine', 'piano'],  opens: 'mint' },
  boat:  { id: 'boat',  name: L('旱龙船', 'The Dragon Boat'),               items: ['tumbler', 'dragon', 'goose'],  opens: 'port' },
};

/** 金猫的六件，一章一件。key 就是 save.story.got 里的名字 */
export const PARTS = {
  coin:    { id: 'coin',    name: L('开市金币', 'The Opening-Day Coin'), from: 'corner' },
  bell:    { id: 'bell',    name: L('金铃铛', 'The Golden Bell'),        from: 'savings' },
  eye:     { id: 'eye',     name: L('会亮的左眼', 'The Glowing Eye'),    from: 'jewel' },
  plaque:  { id: 'plaque',  name: L('铜铭牌', 'The Brass Plaque'),       from: 'central' },
  whisker: { id: 'whisker', name: L('金胡须', 'The Golden Whisker'),     from: 'museum' },
  paw:     { id: 'paw',     name: L('右爪', 'The Waving Paw'),           from: 'reserve' },
};
export const PART_IDS = Object.keys(PARTS);
