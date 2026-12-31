// 今晚卡的底表：七种货单、六种突发、五条委托、谁和谁不能碰头。字都是 [中, 英]，读的地方 L(...x)；概率、奖金在 tune/kit.js 的 DEAL
/** w 权重；need 这家得有其中一样货才出（对照用，真正算数的是 OK 表和 deal.js 的 nightsOf）；zh / en = [名字, 说明]；ic 图标 */
export const MANIFESTS = {
  plain:  { w:3, need:[],                          zh:['平常夜','什么都有一点'],         en:['A Quiet Night','A bit of everything'],              ic:'ls_plain' }, // 词表:deal
  payday: { w:2, need:['cash'],                    zh:['发薪夜','钞票多'],               en:['Payday','Cash, cash, cash'],                        ic:'cash' },
  gold:   { w:2, need:['gold'],                    zh:['运金夜','金条多'],               en:['Gold Shipment','Heavy on the bars'],                ic:'gold' },
  coin:   { w:2, need:['coin'],                    zh:['金币夜','钱袋多'],               en:['Gold Coin Night','Sacks everywhere'],                    ic:'toss' },
  box:    { w:2, need:['box'],                     zh:['开箱夜','保管箱多'],             en:['Box Night','Walls of deposit boxes'],               ic:'box' },
  art:    { w:2, need:['painting','jewel'],        zh:['画展夜','名画和展柜多'],         en:['Gallery Night','Paintings and glass cases'],        ic:'fragile' },
  big:    { w:2, need:['pallet','statue'],         zh:['大件夜','提款机、钞票垛、金像多'], en:['Moving Day','ATMs, pallets, statues'],             ic:'push' },
};
/** 每家能出哪几种货单 */
export const OK = { corner:['plain','payday','gold','coin'], savings:['plain','payday','gold','coin','box'], jewel:['plain','payday','gold','box','art'],
  central:['plain','payday','gold','coin','box','big'], museum:['plain','gold','box','art','big'], reserve:['plain','payday','gold','box','art','big'] };
/** 突发。at：heist 在银行里 / escape 在路上；may 卡上那行（只说可能）；warn 提前几秒的对讲机；go 发生时 */
export const EVENTS = {
  rain:      { at:'escape', ic:'ev_rain',      name:['下雨','Rain'],            may:['今晚可能下雨','It might rain tonight'],              warn:['天阴下来了……','The sky\'s going dark…'],              go:['下雨了，稳住！','Rain! Easy now.'] },
  market:    { at:'escape', ic:'ev_market',    name:['夜市占道','Night Market'],  may:['路上可能碰上夜市','There may be a night market'],      warn:['前面有灯，好多人……','Lights ahead. Lots of people…'],   go:['前面有夜市！','Night market ahead!'] },
  roadwork:  { at:'escape', ic:'ev_roadwork',  name:['修路','Road Works'],       may:['路上可能在修路','There may be road works'],          warn:['前面有施工牌……','Orange signs ahead…'],               go:['前面在修路，走土坡！','Road works. Take the dirt ramp!'] },
  blackout:  { at:'heist',  ic:'ev_blackout',  name:['停电','Blackout'],         may:['今晚可能停电','The lights might go out'],            warn:['电压不稳……灯在闪！','The lights are flickering…'],     go:['停电了，十秒！','Blackout! Ten seconds!'] },
  sprinkler: { at:'heist',  ic:'ev_sprinkler', name:['喷淋','Sprinklers'],       may:['喷淋可能会开','The sprinklers might go off'],        warn:['天花板在滴水……','Something\'s dripping…'],            go:['喷淋开了，地滑！','Sprinklers! Mind the floor!'] },
  armored:   { at:'heist',  ic:'ev_armored',   name:['运钞车','Armored Truck'],   may:['可能来一辆运钞车','An armored truck might stop by'],   warn:['听，外面有车……','Hear that? A truck.'],              go:['运钞车到了，后门没锁！','An armored truck. With its doors open!'] },
};
/** 委托。name 卡上和小票上那一行；rule 做到什么才算；ask 进场时说的一句 */
export const BOUNTIES = {
  forty:    { ic:'jb_forty',    name:['四十秒内走人','Out in Forty'],              rule:['能动起，四十秒内把车开走','Drive off within forty seconds'],                    ask:['四十秒，开始！','Forty seconds. Go!'] },
  encore:   { ic:'jb_encore',   name:['铃响后再装一趟','One More After the Bell'],  rule:['铃响以后再拿一趟货，自己送上车','After the bell, load one more haul yourself'],         ask:['铃响了先别走，再装一趟','Bell rings, you stay. One more load'] },
  silent:   { ic:'jb_silent',   name:['不出一声大响','Not a Peep'],                rule:['从头到尾别弄出巨响','Not one big noise, start to finish'],                         ask:['今晚谁都别出声','Not a sound tonight'] },
  twotrips: { ic:'jb_twotrips', name:['就跑两趟','Two Trips Only'],                rule:['你自己最多装两趟车，伙计不算','You load twice at most. The crew doesn\'t count'],        ask:['就两趟，想好再拿','Two trips. Choose well'] },
  twelve:   { ic:'jb_twelve',   name:['车上最多十二件','Twelve Pieces, Tops'],      rule:['开走时车上不超过十二件','Drive off with twelve pieces or fewer'],                  ask:['十二件，挑贵的拿','Twelve pieces. Pick the good ones'] },
};
export const CLASH = [                      // [委托, 货单们, 突发们, 地点们]，任一命中就不同时出现
  ['forty',   ['big'],            ['armored'],  []],       // 四十秒推不完大件；运钞车第 40 秒才来
  ['twelve',  ['payday','coin'],  ['armored'],  ['corner']],// 十二捆钞票不值钱；信用社没有贵小件
  ['silent',  [],                 [],           []],       // 谁都能做到
  ['encore',  [],                 [],           []],
  ['twotrips',[],                 [],           []],
];
export const NOT_AT = { rain:['museum'], market:['jewel','reserve'], blackout:['corner'], armored:['corner'] }; // 博物馆门口那条码头路本来就下雨；夜市窄巷本来就有摊子
export const NOT_WITH = { blackout:['dark','domes'] }; // 停电不和“关灯展厅、玻璃升降罩”两条规矩同一晚
