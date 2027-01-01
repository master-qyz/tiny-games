// 老街：八家店、广场上的东西、老物件、金猫的六件。只管 id、名字、价钱、几章能买；长什么样、站在哪在 data/town.js。
import { L } from '../i18n.js';
import { KIT } from './tune/kit.js';
import { ECO } from './tune/eco.js';

// open、two 是修好和升二级的章。三级按购买时所在章计价。
export const SHOPS = {
  garage:  { id: 'garage',  name: L('快搬公司', 'Quick Movers Garage'),       open: 0, two: 4, price: ECO.shops.garage,      relic: 'engine' },
  noodle:  { id: 'noodle',  name: L('深夜面馆', 'Midnight Noodles'),          open: 1, two: 2, price: ECO.shops.noodle,    relic: 'pot' },
  tea:     { id: 'tea',     name: L('老街茶馆', 'Old Street Teahouse'),       open: 1, two: 2, price: ECO.shops.tea,   relic: 'parrot' },
  grocer:  { id: 'grocer',  name: L('百宝杂货', 'Odds & Ends'),               open: 2, two: 3, price: ECO.shops.grocer,  relic: 'cannon' },
  barber:  { id: 'barber',  name: L('阿强理发', "Ah Qiang's Barbershop"),     open: 2, two: 3, price: ECO.shops.barber,  relic: 'chair' },
  laundry: { id: 'laundry', name: L('自助洗衣店', "Granny Sun's Laundry"),    open: 3, two: 4, price: ECO.shops.laundry,  relic: 'fish' },
  gallery: { id: 'gallery', name: L('地下画廊', 'The Basement Gallery'),      open: 3, two: 4, price: ECO.shops.gallery,  relic: 'wax' },
  club:    { id: 'club',    name: L('老街夜总会', 'Old Street Club'),         open: 4, two: 5, price: ECO.shops.club,  relic: 'jukebox' },
};
export const SHOP_IDS = Object.keys(SHOPS);

// 门口借东西时说的那句话、示意图、三个级别的动作。后五家用现有大家伙，别提前许诺还没做的功能。
const shop = (pic, line, rule, two, three) => ({ pic, line, rule, two, three });
const tray = KIT.tray, share = tray.capacity.map(k => Math.round(k * 10)), digit = L('零一二三四五六七八九十','0123456789');
export const COUNTER = {
  noodle: shop(1,L('我这口锅不粘锅，粘车。','Nonstick. Except to vans.'),L('货自己飞回车上','Send loot flying straight into the van'),L('钞票垛和提款机也能进锅','Launch pallets and ATMs too'),L('把全屋开过的货一起打出去','Launch all exposed loot in the room')),
  tea: shop(2,L('茶钱免了，摔盘子另算。','Tea is free. Broken china costs extra.'),L(`慢走接散货，先装包更快。能装背包的${digit[share[0]]}成`,`Walk slowly. Pack loot first to stack faster. Holds ${share[0]}/10 of your Backpack`),L(`能装背包的${digit[share[1]]}成，松手能滑，过门低头`,`Holds ${share[1]}/10 of your Backpack. Coast and duck under doors`),L(`跟背包一样大。每晚一次，车尾 ${tray.range} 米内长按抛，整盘进车`,`Matches your Backpack. Once a night, hold Throw within ${tray.range} m of the rear to tip it all in`)),
  grocer: shop(3,L('万能钥匙，略沉。','A master key. A bit heavy.'),L('抡一锤，锁和柜子一起开','One swing opens cases and locks'),L('三处一起炸，只响一声','Set off three charges in one bang'),L('一炮打通回车的路','Blast a path straight to the van')),
  barber: shop(4,L('剪头排队，摔跤不用。','Queue for haircuts. Trips are free.'),L('红布一抖，保安冲过来摔跤','Wave the cape to trip charging guards'),L('换上同款帽衫脱身','Escape in a matching hoodie'),L('转椅扫全场','Sweep the room with the chair')),
  laundry: shop(5,L('洗钱不接，洗脚印行。','We wash footprints, not money.'),L('垫上猫爪，走路没声音','Padded paws silence your steps'),L('隔门听动静','Listen through closed doors'),L('让整楼打瞌睡','Put the building to sleep')),
  gallery: shop(6,L('艺术要留白，车厢也是。','Art needs space. So does the trunk.'),L('换小跑车，只挑值钱的带','Take a roadster and cherry-pick loot'),L('用放大镜验真品','Check for originals with the loupe'),L('一张全景收走整面墙','Take a whole wall in one photo')),
  club: shop(8,L('指挥可以，点歌加钱。','Conduct for free. Requests cost extra.'),L('一吹哨，伙计照你指的搬','Whistle to direct your crew'),L('车神接手护车','Put the ace driver on protection'),L('保安也来帮忙搬','Recruit guards to haul loot')),
  garage: shop(7,L('发动机醒了，邻居也醒了。','Engine awake. Neighbors too.'),L('拖斗多一个装货口，还能挡撞','Load a second bay and block a crash'),L('地牛推大件，双钩一起拖','Wheel out big loot and tow two at once'),L('撞穿钢墙进金库','Ram through steel into the vault')),
};
const P = (k) => String(Math.round(k * 100)) + '%';
/** 摆设：每样让全部收入多一点点。n = 现在摆着几样 */
export const DECOR = { tag: L('收入', 'Income'), say: (n) => L(`摆设 ${n} 样，收入 +${P(n * ECO.site)}`, `${n} decoration${n === 1 ? '' : 's'}, income +${P(n * ECO.site)}`), more: () => L(`每单多赚 ${P(ECO.site)}`, `Earn ${P(ECO.site)} more every job`) };

/**
 * 广场。买的 10 样有 ch 和 price；送的 2 样 gift = 哪处特殊地点第一次去成；搬回来的 4 样 relic = 哪件老物件。
 * spots 有几个摆放位置（坐标在 data/town.js，存档只记第几个）；later = 上线以后才有，不算进 40 处
 */
export const PLAZA = {
  lamp:     { id: 'lamp',     name: L('路灯花坛', 'Lamps & Flowers'),               ch: 2, price: ECO.plaza.lamp,  spots: 3 },
  chess:    { id: 'chess',    name: L('棋桌', 'Chess Table'),                       ch: 2, price: ECO.plaza.chess,  spots: 3 },
  grill:    { id: 'grill',    name: L('烤串车', 'Skewer Cart'),                     ch: 2, price: ECO.plaza.grill,  spots: 2 },
  line:     { id: 'line',     name: L('晾衣绳和鸽子屋', 'Laundry Line & Dovecote'), ch: 2, price: ECO.plaza.line,  spots: 2 },
  lantern:  { id: 'lantern',  name: L('灯笼串', 'Lantern Strings'),                 ch: 3, price: ECO.plaza.lantern,  spots: 3 },
  candy:    { id: 'candy',    name: L('糖葫芦车', 'Candied Fruit Cart'),            ch: 3, price: ECO.plaza.candy,  spots: 2 },
  toycar:   { id: 'toycar',   name: L('猫猫玩具车', 'Tin Cat Cart'),                 ch: 4, price: ECO.plaza.toycar,  spots: 2 },
  tree:     { id: 'tree',     name: L('大树圆凳', 'Big Tree Bench'),                ch: 4, price: ECO.plaza.tree,  spots: 2 },
  teatable: { id: 'teatable', name: L('露天茶桌', 'Open-Air Tea'),                  ch: 5, price: ECO.plaza.teatable, spots: 2 },
  dance:    { id: 'dance',    name: L('扇子舞音响', 'Fan-Dance Speaker'),           ch: 6, price: ECO.plaza.dance, spots: 2 },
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
