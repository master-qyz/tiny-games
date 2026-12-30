// 道具、伙计、八派的底表和全部文字。col 流派色 size 格数 key 占道具键 from [店或地点, 几级] uses 借用哪个键 ban 不能同带 plug 有没有插件文件
// 只有数据：放不放得下、有没有，都在 game/kit.js 现算；数字（几米、几秒、几成）在 tune/kit.js
import { L } from '../i18n.js';
import { KIT } from './tune/kit.js';
export const COLS = ['fly','high','loud','risk','hush','fine','heavy','crew'];
export const ITEMS = {
  jack:     { col:'heavy', size:1, from:['garage',1],  uses:'action', plug:1, moves:['atm','piano','safe'] },   // moves：带着它，场上这几样摆设不焊死，交给插件推
  trailer:  { col:'heavy', size:2, from:['garage',2],  uses:'auto',   plug:1, ban:['roadster'] },
  twin:     { col:'heavy', size:1, from:['garage',2],  uses:'action', plug:1 },
  vacuum:   { col:null,    size:1, from:['casino',1],  uses:'auto',   plug:1 },
  wok:      { col:'fly',   size:2, from:['noodle',1],  uses:'tool',   plug:1, key:1, moves:['atm','safe'], moveLv:2 },
  mitts:    { col:'fly',   size:2, from:['noodle',2],  retired:true, uses:'throw',  plug:1 },
  score:    { col:'fly',   size:1, from:['noodle',2],  retired:true, uses:'auto',   plug:1 },
  tramp:    { col:'fly',   size:1, from:['noodle',2],  uses:'tool',   plug:1, key:1 },
  tray:     { col:'high',  size:2, from:['tea',1],     uses:'tool',   plug:1, key:1 },
  strap:    { col:'high',  size:1, from:['tea',1],     uses:'action', plug:1 },
  skates:   { col:'high',  size:1, from:['tea',2],     uses:'auto',   plug:1 },
  hammer:   { col:'loud',  size:2, from:['grocer',1],  uses:'tool',   plug:1, key:1 },
  horn:     { col:'loud',  size:1, from:['grocer',1],  uses:'action', plug:1 },
  dyna:     { col:'loud',  size:1, from:['grocer',2],  uses:'tool',   plug:1, key:1 },
  cape:     { col:'risk',  size:2, from:['barber',1],  uses:'tool',   plug:1, key:1 },
  ticker:   { col:'risk',  size:1, from:['barber',1],  uses:'auto',   plug:1 },   // 赌徒怀表。不叫 watch：LOOT 里已有 watch（名表）
  hoodie:   { col:'risk',  size:1, from:['barber',2],  uses:'auto',   plug:1 },
  paws:     { col:'hush',  size:2, from:['laundry',1], uses:'action', plug:1 },
  steth:    { col:'hush',  size:1, from:['laundry',1], uses:'action', plug:1 },
  uniform:  { col:'hush',  size:1, from:['mansion',1], uses:'auto',   plug:1 },
  roadster: { col:'fine',  size:2, from:['gallery',1], uses:'auto',   plug:0, ban:['trailer'] },
  loupe:    { col:'fine',  size:1, from:['gallery',1], uses:'auto',   plug:1 },
  whistle:  { col:'crew',  size:2, from:['club',1],    uses:'tool',   plug:1, key:1 },
};
/** 伙计。walks 能不能下车走路；shop 归哪家店定级 */
export const CREW = {
  rabbit:  { size:1, from:['garage',1], shop:'garage', walks:1 },
  bear:    { size:1, from:['tea',1],    shop:'tea',    walks:1 },
  raccoon: { size:1, from:['grocer',1], shop:'grocer', walks:1 },
  hacker:  { size:1, from:['gallery',2],shop:'gallery',walks:0 },
  driver:  { size:1, from:['club',2],   shop:'club',   walks:0 },
};

/** 八派。sign 亮起来的招牌插件名，银行和路上同名；hue 圆章底色；tag 圆章上那个字；mark 招牌名；bank / road 亮了以后在银行里、在路上多一样什么 */
export const SCHOOLS = {
  fly:   { sign:'net',     hue:'#2b7bb9', tag:L('飞','Fly'),   name:L('灌篮手','Slam Dunkers'),    mark:L('空心球','Nothing But Net'), bank:L('扔进车里的货，少占四成车位','Goods you throw in take 40% less space.'), road:L('撒出去的钱会糊住警车的玻璃','Thrown cash sticks to police windshields.') },
  high:  { sign:'breath',  hue:'#b7791f', tag:L('高','Tall'),  name:L('叠叠乐','High Stackers'),   mark:L('一口气','One Trip'),        bank:L('一趟抱八件以上、半路没掉，全部多卖六成','Carry 8 or more without a drop: +60%.'), road:L('急转弯掉一箱货，砸翻后面的警车','Sharp turns drop a crate on the car behind.') },
  loud:  { sign:'chaos',   hue:'#d4552a', tag:L('响','Loud'),  name:L('拆迁队','Demolition Club'), mark:L('趁乱','Cover Noise'),       bank:L('每声巨响以后 8 秒，手脚快三成','For 8 seconds after a big bang, work 30% faster.'), road:L('撞飞的路障会砸中后面的警车','Whatever you smash flies into the police.') },
  risk:  { sign:'ole',     hue:'#b3263a', tag:L('险','Bold'),  name:L('斗牛士','Matadors'),        mark:L('喝彩','Olé!'),              bank:L('放倒保安后 10 秒，拿的货多卖两成半','Drop a guard: +25% on what you grab for 10 seconds.'), road:L('擦车奖金翻倍','Near misses pay double.') },
  hush:  { sign:'ghost',   hue:'#4b4a86', tag:L('静','Hush'),  name:L('无影手','Ghost Paws'),      mark:L('没来过','Never Here'),      bank:L('每安静 10 秒，货价加 6%，最多加六成','Every 10 quiet seconds: +6%, up to +60%.'), road:L('警察晚到 8 秒','The police show up 8 seconds late.') },
  fine:  { sign:'few',     hue:'#8b3f8f', tag:L('精','Fine'),  name:L('小跑车','Fine Tastes'),     mark:L('少而精','Less Is More'),    bank:L('车上不超过 24 件，整车加一成；画能卷起来背','24 pieces or fewer: the whole van pays +10%. Paintings roll up.'), road:L('车身更小，多带一罐氮气','A slimmer ride and one more can of nitro.') }, // 词表:school
  heavy: { sign:'through', hue:'#6b5536', tag:L('重','Heavy'), name:L('大件行','Heavy Movers'),    mark:L('让一让','Coming Through!'), bank:L('大件多卖四成，推着它能撞翻保安','Big stuff pays +40%, and it bowls guards over.'), road:L('和警车相撞，飞的是警车','Bump a police car and it flies. You don\'t.') },
  crew:  { sign:'united',  hue:'#2e7d5b', tag:L('人','Crew'),  name:L('包工头','The Foremen'),     mark:L('一条心','All Together'),    bank:L('伙计不怕保安，手脚快两成','Your crew fears no guard and works 20% faster.'), road:L('伙计从车窗往外扔东西，砸后面的警车','Your crew throws things at the police behind you.') },
};

/** 名字、说明、代价。中文说明不超过 34 个字：配口袋的小条里最多两行 */
const T = (name, does, cost) => ({ name, does, cost });
export const TEXT = {
  jack:     T(L('万能地牛','The Everything Jack'), L('提款机、保险柜、钢琴，整个推走，还快三成','Wheels off ATMs, safes, even pianos. 30% faster.'), L('两手被占，过不了窄门','Both paws busy. Won\'t fit narrow doors.')),
  trailer:  T(L('拖斗','The Trailer'), L('车位翻倍，多一个装货点；车要报废时替你挡最后一下','Double the space, a second loading spot, and it takes the last hit for you.'), L('多挨两成撞；它一挡，里面的货就没了','Bumps hurt 20% more. If it takes that hit, its cargo is gone.')),
  twin:     T(L('双头绞盘','Twin Winch'), L('同时拖两尊金像，你去干别的','Reels in two statues while you do something else.'), L('缆绳横过大厅，保安会割','Guards can cut the cables.')),
  vacuum:   T(L('老式吸尘器','Grandma\'s Vacuum'), L('跑过钞票架不用停，压成真空砖，只占一半地方','Run past the cash and it hops in. Bricks take half the space.'), L('每吸一处，安保早到 1 秒','Every shelf brings security 1 second closer.')),
  wok:      T(L('王婶的大铜锅','Auntie Wang’s Wok'), L('连人带货分锅弹回车旁。二级能弹重货，三级能搬一屋','Send loot or yourself back. Level 2 adds heavy loads, level 3 clears a room.'), L('锅响招保安，当心他一脚踹翻','Guards hear the clang and kick it over.')),
  mitts:    T(L('隔热大手套','Oven Mitts'), L('钱袋、整包钞票、金条都能扔，最远 9 米；镇店货能往前抛 4 米','Throw sacks, cash packs and gold up to 9\u00a0m. Toss the Showpiece 4\u00a0m ahead.'), L('拿货慢 15%，画不能扔','Grabbing is 15% slower. Please don\'t throw paintings.')),
  score:    T(L('记分牌','Scoreboard'), L('连着投进车，一个比一个值钱，最多加三成','Every shot in a row pays more, up to +30%.'), L('投偏一次清零','Miss once and it\'s back to zero.')),
  tramp:    T(L('蹦床','Trampoline'), L('货弹进车算两次连中，保安踩上去也弹开','Bounce shots count twice. Guards bounce too.'), L('占道具键，一趟一张','Uses the gadget button. One per job.')),
  tray:     T(L('大茶盘','Tea Tray'), L('路过就往上摞，到车尾自动卸。二级滑行过门，三级一晚直送一次','Stack on the move. Auto-unload at the van. Lv. 2 rolls and ducks. Lv. 3 aims once a night.'), L('急转会倒，朝歪的方向跑。先放盘再开锁、搬大件','Run into the lean to save it. Set it down to pick locks or move big cargo.')),
  strap:    T(L('捆货绳','Bungee Cord'), L('塔顶再捆一件，撞上东西少掉货','Strap one more item on top. Spill less on impact.'), L('塔一倒，捆着的一起摔','When the tower goes, so does the passenger.')),
  skates:   T(L('滑轮鞋','Roller Skates'), L('快三成半，松手还能滑 6 米','35% faster, and you keep rolling for 6 m.'), L('刹不住，塔更晃；抱着镇店货时不加速','No brakes, wobblier tower. No boost with the Showpiece.')),
  hammer:   T(L('大铁锤','Big Hammer'), L(`一锤开${KIT.hammer.r}米内的柜、锁、闸和裂墙，跑过就收货`,`Break cases, locks, shutters and cracked walls within ${KIT.hammer.r}m. Run over loot to collect.`), L(`每锤扣${KIT.hammer.sec}秒，铃响后催下一波保安`,`Costs ${KIT.hammer.sec}s per swing. After the bell, the next wave arrives sooner.`)),
  horn:     T(L('大喇叭','Loudspeaker'), L(`放下后${KIT.horn.live}秒，保安听见动静就往喇叭跑`,`For ${KIT.horn.live}s, every noise draws guards to the speaker.`), L('照样扣秒，捡回来还能再放一次','Noise still costs time. Pick it up for one more use.')),
  dyna:     T(L('定向炸药','Pop Charges'), L('每趟两发，把裂缝墙炸成近路','Two per job. Turns cracked walls into shortcuts.'), L('占道具键；每炸一次安保早到约 9 秒','Uses the gadget button. Each blast costs about 9 seconds.')),
  cape:     T(L('斗牛红布','Red Cape'), L('抖一下，附近的保安全冲过来摔一跤','One flick and every guard nearby charges, then trips.'), L('占道具键；抱着货时一晚只能抖一次','Uses the gadget button. Only once a night with your paws full.')),
  ticker:   T(L('赌徒怀表','Gambler\'s Watch'), L('钟走完以后拿的货多值四成，每多撑 10 秒再加两成','Take it after the clock runs out: +40%, then +20% every 10 seconds.'), L('钟走完以前拿的少收 12%','Take it earlier and it pays 12% less.')),
  hoodie:   T(L('同款红帽衫','Matching Hoodie'), L('副驾驶穿得和你一样，每来一波保安先追他 6 秒','Your passenger dresses like you. Every wave chases him first, for 6 seconds.'), L('他会扔下货，抱头乱跑','He drops everything and runs in circles.')),
  paws:     T(L('猫爪软垫','Quiet Paws'), L('砸玻璃、塔倒、推车撞墙都没声音；沙袋能换下镇店货','Broken glass, toppled gold, bumped carts: not a sound. Swap the Showpiece for a sandbag.'), L('不能跑；盖不住铁锤和炸药','No running. Can\'t hush hammers or charges.')),
  steth:    T(L('听诊器','Stethoscope'), L('贴着门听出里面有什么；每个箱子少撬一道','Hear what\'s behind a door. One pin fewer on every box.'), L('旁边一有响声就得重来','Any noise nearby and you start over.')),
  uniform:  T(L('管家制服','Butler\'s Uniform'), L('手里没抱东西时，摄像头和巡逻不理你','Empty-pawed, cameras and patrols look right past you.'), L('一抱上画、金塔、钱袋就穿帮','Pick up a painting, gold or a sack and the act is over.')),
  roadster: T(L('小跑车','The Roadster'), L('货价加 8%，撤离快，少挨撞','Goods +8%. Quicker getaway, softer bumps.'), L('车位只剩一半多，大件放不下','Just over half the space. No big stuff.')),
  loupe:    T(L('鉴宝放大镜','Jeweler\'s Loupe'), L('进门就标出三处真品，拿到贵六成','Marks three genuine pieces, each worth +60%.'), L('其余的货少收 8%','Everything else pays 8% less.')),
  whistle:  T(L('工头哨子','Foreman\'s Whistle'), L('对着货吹，全来搬；对着门吹，去探路；被追时吹，抱大腿','At loot: all hands. At a door: scout it. When chased: leg hug.'), L('占道具键；你自己的手没变强','Uses the gadget button. Your own paws stay ordinary.')),
  flash:    T(L('闪光弹','Flashbang'), L('6 米内的保安晕 4 秒','Guards within 6 m see stars for 4 seconds.'), L('免费，升级能多带；带了占道具键的东西就用不了','Free. Upgrade to carry more. Any gadget that needs the button replaces it.')),
  rabbit:   T(L('兔子','Bunny'), L('专搬钞票，跑得最快','Carries cash. Fastest legs on the street.'), L('搬不动金条；保安一近就抱头蹲下','Can\'t lift gold. Ducks when a guard gets close.')),
  bear:     T(L('棕熊','Bear'), L('搬金条和钱袋，还捡你掉的货','Hauls gold and sacks, and picks up what you drop.'), L('走得慢，不碰纸钞和箱子','Slow. Won\'t touch paper or boxes.')),
  raccoon:  T(L('浣熊','Raccoon'), L('自己把保管箱一个个打开','Opens deposit boxes on his own.'), L('一箱要 6 到 9 秒，没箱子就白带','6 to 9 seconds each. No boxes, no use.')),
  hacker:   T(L('黑客','Hacker'), L('出发前先翻开今晚两张房间牌','Flips two room cards before you leave.'), L('坐在车里，不搬东西','Stays in the van. Doesn\'t lift a thing.')),
  driver:   T(L('车神','Wheels'), L('撤离少挨两成撞，擦车多赚一成','20% fewer dents, 10% more for near misses.'), L('银行里什么都不干','Does nothing at all inside the bank.')),
};
/** 怎么用（只有要按键的才有）：配口袋时选中了才显示。{action} {throw} {tool} 由 core/keys.js 的 keyed 换成当前设备的按键 */
export const HOW = {
  jack:    L('站在大件旁按 {action} 推走，再按一下松手','Press {action} by big stuff to push it. Press again to let go'),
  twin:    L('车尾按 {action} 取钩，金像旁按住挂上','{action} at the van takes a hook. Hold by a statue'),
  wok:     L('按 {tool} 架锅或收锅，按 {action} 下锅，空手按住弹回车旁','{tool} sets up or packs the wok. {action} sends loot. Hold with empty paws to fly back.'),
  mitts:   L('按住 {throw}，金圈套住了就松手','Hold {throw}, let go when the gold ring is on'),
  tramp:   L('按 {tool} 铺在脚前，走近再按收回','Press {tool} to set it down, again to pack it'),
  tray:    L('按 {tool} 放下或端起，按 {throw} 朝前倒，三级按住直送车尾','Press {tool} to set down or lift. {throw} tips it forward. Hold at Lv. 3 to aim for the van.'),
  strap:   L('抱着金塔，走到货旁按住 {action}','Tower in paws, hold {action} next to the goods'),
  hammer:  L('空手按住 {tool}，金圈亮了松手砸','With free paws, hold {tool} and release when the ring lights up'),
  horn:    L('空手在空地按住 {action} 放下，回到旁边按 {action} 捡回','Hold {action} on open ground to plant it. Press {action} nearby to retrieve it'),
  dyna:    L('按 {tool} 贴在裂缝墙上，走开','Press {tool} at a cracked wall, then walk away'),
  cape:    L('按 {tool} 抖一下','Press {tool} for a flick'),
  paws:    L('镇店货旁多按一会儿 {action}，换上沙袋','Hold {action} a bit longer to swap in a sandbag'),
  steth:   L('盖着的门边按住 {action} 听一秒','Hold {action} by a closed door for a second'),
  whistle: L('按 {tool} 吹，看你面前是什么','Press {tool}. It depends on what you face'),
  flash:   L('按 {tool} 扔出去','Press {tool} to throw it'),
};
/** 触屏按钮上的字：中文不超过 4 个字，英文不超过 6 个字母 */
export const BTN = {
  wok: L('架锅','Set wok'), wokOff: L('收锅','Pack'), wokIn: L('下锅','Launch'), wokFly: L('弹回车','Fly'), wokUp: L('扶正','Fix'), wokAll: L('满汉全席','Feast'),
  jack: L('推车','Push'), jackOff: L('松手','Let go'), jackLoad: L('上推车','Load'), hook: L('取钩','Hook'), hang: L('挂钩','Clip'), mitts: L('抛','Throw'), tramp: L('蹦床','Bounce'), trampOff: L('收回','Pack'),
  tray: L('放茶盘','Park'), trayUp: L('端茶盘','Lift'), trayTip: L('倒！','Tip!'),
  strap: L('捆上去','Strap'), hammer: L('按住·砸','Smash'), dyna: L('炸药','Charge'), cape: L('红布','Cape'), paws: L('换沙袋','Swap'), steth: L('按住·听','Listen'), whistle: L('吹哨','Blow'), flash: L('闪光','Flash'),
};
/** 两件放一起会互相拆台的，面板提一句。[道具, 道具, 中, 英] */
export const ODD = [['hammer','paws','软垫盖不住铁锤的声音','The paws can\'t hush the hammer']];
/** 起名的“换一个”从这里随机：显示宽度都在 16 格以内（一个汉字算两格） */
export const NAMES = L(
  ['一趟就走','别碰我的画','猫先看见的','轻手轻脚','就拿一点点','三分钟走人','车满了没有','谁按的铃','面馆常客','慢走不送','金条爱好者','这次真的最后','天亮前到家','左脚先进门','搬完这趟就睡','全靠兔子','塔千万别倒','晚上好啊','只是路过','两手不空','一根都不掉','猫步三人组','搬家专业户','顺路捎一点','谁的手套','十二点以后','深夜快递队','不用找零','小声一点','门没锁好'],
  ['One More Trip','Hands Off My Art','The Cat Saw It','Soft Landing','Just a Little','Three Minutes','Van\'s Full','Who Rang That','Noodle Regulars','No Returns','Mostly Gold','Last Job, Really','Home by Dawn','Left Foot First','Then We Sleep','Blame the Bunny','Mind the Tower','Good Evening','Just Browsing','Two Full Paws','Not a Scratch','Three Cats Deep','Midnight Movers','On the Way Home','Whose Gloves','After Hours','Quick and Quiet','Keep the Change','Paws and Claws','Nice Door'],
);
