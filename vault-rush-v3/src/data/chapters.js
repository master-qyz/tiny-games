// 七章的编排：哪一章去哪家银行、街要修到几处、去第几趟教什么、小新鲜按什么次序往外放。怎么推进在 game/story.js，这里只有表。
// beats 里的名字：cover alarm relic kick cut locks fakecat 全游戏只教一次；bank tier2 tier3 每家各教一次；free 没有新规矩的一晚；big 大活（没到手就一直在）
// name 老街那块进度上写的章名 [中, 英]；need 街修到几处大活才来；garage 另外要车库几级
export const CHAPTERS = [
  { n:1, place:'corner',  name:['第一盏灯', 'First Light'],        need:3,  beats:['cover','alarm','relic','pot','wok','tier2','call','parrot','tray','big'] },
  { n:2, place:'savings', name:['有人气了', 'Signs of Life'],      need:7,  beats:['bank','cannon','kick','cut','chair','locks','tier2','tier3','big'] },
  { n:3, place:'jewel',   name:['开张大吉', 'Open for Business'],  need:11, beats:['bank','fish','tier2','wax','tier3','big'] },
  { n:4, place:'central', name:['八家到齐', 'Full House'],         need:16, beats:['bank','jukebox','tier2','engine','tier3','big'] },
  { n:5, place:'museum',  name:['这只是假的', 'The Wrong Cat'],    need:20, beats:['bank','tier2','tier3','fakecat','big'] },
  { n:6, place:'reserve', name:['它在招手', "It's Waving"],        need:24, beats:['bank','tier2','tier3','big'] },
  { n:7, place:'zero',    name:['回家', 'Home'],                   need:0,  beats:['mini1','mini2','mini3','act1'], garage:2 },
];
/**
 * 小新鲜：第一次出现的坏牌 bad.、货单 list.、突发 ev.、委托 job.、手艺 skill.。一晚最多第一次出一样，按这个次序放；出过才进今晚卡的随机池
 * ch 最早第几章；at 只在这几家第一次出；not 不在这几家出；after 要先教过哪条规矩。和 data/deals.js 的 OK / NOT_AT / CLASH 对过
 */
export const TREATS = [
  // 信用社第一次教完以后，第二章再发
  { id:'list.payday', ch:2, not:['museum'] }, { id:'skill.slide', ch:2 }, { id:'bad.W', ch:2 }, { id:'ev.rain', ch:2, not:['museum'] },
  // 第二章起
  { id:'bad.E', ch:2, after:'locks', not:['corner'] }, { id:'job.forty', ch:2 }, { id:'ev.blackout', ch:2, not:['corner'] },
  { id:'list.box', ch:2, not:['corner'] }, { id:'skill.brick', ch:2 },
  // 第三章起
  { id:'bad.M', ch:3, not:['corner'] }, { id:'list.art', ch:3, at:['jewel','museum','reserve'] }, { id:'job.encore', ch:3 },
  { id:'ev.market', ch:3, not:['jewel','reserve'] }, { id:'skill.bank', ch:3 }, { id:'job.silent', ch:3 }, { id:'list.coin', ch:3, at:['corner','savings','central'] },
  { id:'list.gold', ch:3 }, { id:'job.twotrips', ch:3 }, // 这两张从第四章提前来：第三章后段等修街，常有七八晚没新东西
  // 第四章起
  { id:'ev.armored', ch:4, not:['corner'] }, { id:'skill.spree', ch:4 }, { id:'list.big', ch:4, at:['central','museum','reserve'] },
  // 第五、六章起
  { id:'ev.sprinkler', ch:5 }, { id:'skill.ride', ch:5 }, { id:'job.twelve', ch:5, not:['corner'] }, { id:'ev.roadwork', ch:6 },
];
/** 这样小新鲜能不能在这家第一次出；坏牌、突发以后每次出也按它 */
export const fits = (treat, place) => (!treat.at || treat.at.includes(place)) && !treat.not?.includes(place);
export const QUOTA = [0, 9, 15, 20, 23, 25];   // 到各章末尾至少放完几样
export const TIER_RULES = { corner:['clerk','shutter'], savings:['dummy','dog'], jewel:['fakeart','tiles'], central:['duo','belt'], museum:['dark','domes'], reserve:['turns','scale'] };
/** 新规矩开场那一句，对讲机里说一次。键就是 plan.beat：全游戏只教一次的用原名，每家各教一次的是“地点.名字” */
export const BEATS = {
  cover: ['房间都盖着，走近就翻开', 'Rooms are covered. Walk up and peek.'],
  alarm: ['镇店货一拿就响，扑上车尾！', 'Grab the big one and the bell rings. Dive for the van!'],
  relic: ['咣当！里屋那口锅，听着像王婶的。','Clang! That sounds like Auntie Wang’s pot in the back.'],
  'corner.call': ['谁在骂人？茶馆的鹦鹉！','Who’s swearing in there? The teahouse parrot!'],
  kick:  ['门关着？一脚踢开', "Door's shut? Kick it."],
  cut:   ['他们会落卷闸，跟着脚印走', 'They drop gates now. Follow the paw prints.'],
  locks: ['两扇门锁着，钻头就一只', 'Two locked doors. One drill bit.'],
  fakecat: ['图纸上写着“金猫”。就是它！', 'The blueprint says "golden cat". That\'s it!'],
  'corner.tier2':  ['今晚有押钞员，离他远点', 'A cash guard tonight. Keep your distance.'],
  'corner.tier3':  ['柜台卷帘到点会落下', 'The counter shutter drops on a timer.'],
  'savings.bank':  ['新地方。阿婆多缝了一格口袋', 'New place. Granny sewed you one more pocket.'],
  'savings.tier2': ['有的箱子是假的，会叫', 'Some boxes are fakes. They scream.'],
  'savings.tier3': ['有狗。它比人耳朵尖', "There's a dog. Better ears than the guards."],
  'jewel.bank':    ['这里样样小，样样贵', 'Everything here is tiny and expensive.'],
  'jewel.tier2':   ['有几幅画是假的，看画框', 'Some paintings are fake. Check the frames.'],
  'jewel.tier3':   ['红地板别踩，会响', "Don't step on the red tiles. They ring."],
  'central.bank':  ['钞票成垛。推得动就推', 'Cash by the pallet. If it moves, push it.'],
  'central.tier2': ['今晚两个人一起巡', 'They patrol in pairs tonight.'],
  'central.tier3': ['传送带开着，货会自己跑', "The belt's running. So is the loot."],
  'museum.bank':   ['轻一点，这里回声大', 'Easy. This place echoes.'],
  'museum.tier2':  ['展厅关了灯，他们打手电', "Lights out. They've got torches."],
  'museum.tier3':  ['玻璃罩一会儿升一会儿降', 'The glass covers go up and down.'],
  'reserve.bank':  ['全国的金子都在这儿', 'All the gold in the country, right here.'],
  'reserve.tier2': ['闸门轮着开，数三下', 'The gates take turns. Count to three.'],
  'reserve.tier3': ['地秤别压太重，会响', 'Too heavy on the scale and it rings.'],
};
/** 大活失手过，再来那晚换成这一句 */
export const AGAIN = ['它们累了，咱们没有。', "They're tired. We're not."];
