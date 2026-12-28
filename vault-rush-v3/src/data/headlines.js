// 《今日头版》的标题和小广告。只有字和条件；怎么挑、怎么填字在 game/news.js，怎么画在 street/ui/paper.js，照片怎么拍在 street/show/press.js
// 写法：一本正经地胡说八道。记者看见什么写什么，就是不往那边想；损的是金库、保安和本报自己，不损玩家
//
// 一条：{ id, w 重要度, shot 哪种照片, on(f) 什么时候能登, t 标题, sub 标题下那一句, n 标题里 {n} 填 f 的哪一项, c 填哪位伙计, rep 重要也可以再登 }
// w 8 以上 = 大事：条件一到必登，而且一辈子只登一次（写了 rep 的除外）。别的从最重的一组里抽，最近几期登过的不抽
// 能填的字：{b} 你起的配法名 {p} 地点 {n} 数字 {m} 钱数 {c} 伙计 {t} 镇店货 {s} 新修好的店或摆设。f 有哪些项看 news.js 的 facts
const E = (id, w, shot, on, t, sub, o = {}) => ({ id, w, shot, on, t, sub, ...o });

/** 照片一共这么几种。前五种直接拍现在的老街，别的临时搭一小台 */
export const SHOTS = ['van', 'street', 'cat', 'site', 'noodle', 'relic', 'piece', 'busted', 'air', 'tower', 'boom', 'bow', 'hush', 'few', 'heavy', 'crew', 'road', 'dive', 'clock', 'cash'];

const big = (id) => (f) => f.part === id, got = (id) => (f) => f.relic === id, sign = (id) => (f) => f.ok && f.signs.includes(id), night = (id) => (f) => f.ok && f.event === id, set = (id) => (f) => f.set === id;

export const HEADLINES = [
  // ---------- 一辈子一次的大事
  E('first', 10, 'noodle', (f) => f.first, ['{p}丢了钱，老街亮了灯', '{p} Loses Cash, Old Street Gains a Light'], ['警方认为两件事没有关系，面馆老板也这么认为。', 'Police see no connection. Neither does the noodle shop.']),
  E('big1', 10, 'piece', big('coin'), ['一米宽的金币，自己滚走了', 'Giant Gold Coin Rolls Off, Police Still Chasing It'], ['目击者说它下坡的时候还超了车。', 'Witnesses say it overtook two cars on the hill.']),
  E('big2', 10, 'piece', big('bell'), ['全城听见铃声，没人看见猫', 'City Hears Bell, Sees No Cat'], ['有三位居民顺便起床上班了。', 'Three residents got up and went to work.']),
  E('big3', 10, 'piece', big('eye'), ['停电一分钟，少了一只眼', 'Lights Out for a Minute, One Eye Missing'], ['供电局说灯修好了，眼睛不归他们管。', 'The power company fixed the lights. Eyes are another department.']),
  E('big4', 10, 'piece', big('plaque'), ['铜牌写着“不得买卖”，没写不得搬走', 'Plaque Said “Not for Sale.” Nothing About Carrying'], ['银行挂了二十年，从没翻过来看一眼。', 'The bank hung it for twenty years and never read the back.']),
  E('big5', 10, 'piece', big('whisker'), ['馆长承认：那只猫是空心的', 'Museum Admits Gold Cat Is Hollow'], ['“我们一直以为它只是瘦。”', '“We always thought it was just slim,” says the director.']),
  E('big6', 10, 'piece', big('paw'), ['一只爪子，挥手离开金库', 'Golden Paw Waves Goodbye to Reserve'], ['值班保安也挥了挥手，说这是礼貌。', 'The guard on duty waved back. It was only polite, he says.']),
  E('home', 10, 'cat', (f) => f.home, ['猫回来了', 'THE CAT IS HOME'], ['全街的猫都说：早就知道。', 'Every cat on the street says it knew all along.']),
  E('fake', 9, 'cat', (f) => f.fake, ['街坊接回金猫，价签还没撕', 'Street Welcomes Golden Cat, Price Tag Still On'], ['真的那只听说以后，据说笑了一下。', 'The real one is said to have smiled.']),
  E('kit1', 9, 'street', set('band'), ['老街剧团今晚开演，演员不明', 'Street Troupe Opens Tonight, Cast Unknown'], ['观众到了，警察也到了，都坐得很满意。', 'The audience came. So did the police. Both liked it.']),
  E('kit2', 9, 'street', set('rich'), ['神秘富豪现身，一句话没说', 'Mystery Tycoon Arrives, Says Nothing, Fools Everyone'], ['有人闻到一点蜡味，没好意思问。', 'Some smelled wax. Nobody liked to ask.']),
  E('kit3', 9, 'street', set('float'), ['一辆花车，没人承认在开', 'Parade Float Drives Itself, Neighbors Shrug'], ['它拐弯打了灯，交警就没拦。', 'It signaled before turning, so traffic police let it go.']),
  E('kit4', 9, 'street', set('boat'), ['龙船上了岸，还想上街', 'Dragon Boat Skips the River'], ['河道处说：不在河里，就不归我们。', 'River office: not in the river, not our boat.']),
  E('casino1', 8, 'van', (f) => f.ok && f.place === 'casino' && f.wins === 1, ['吞金乐宫少了老虎，多了脚印', 'Casino Misses Tigers, Finds Paw Prints'], ['乐宫提醒：街上看见老虎，请不要投币。', 'If you meet a tiger outside, please do not insert coins.']),
  E('mansion1', 8, 'clock', (f) => f.ok && f.place === 'mansion' && f.wins === 1, ['董事长醒来，床没了', 'Chairman Wakes Up, Bed Does Not'], ['他说睡得特别好，就是醒得有点低。', 'He slept very well. He just woke up lower.']),
  E('r.pot', 8, 'relic', got('pot'), ['哐当一路，铜锅回到面馆', 'Copper Pot Clangs All the Way Home'], ['面馆当晚多煮了一锅，说是试试声音。', 'The noodle shop cooked an extra batch, to test the sound.']),
  E('r.parrot', 8, 'relic', got('parrot'), ['目击者只会说：有贼！', 'Only Witness Keeps Repeating “Thief!”'], ['警方问了四十分钟，口供一个字没变。', 'After forty minutes of questions, its story had not changed.']),
  E('r.cannon', 8, 'relic', got('cannon'), ['本报提醒：别磕那个筒', 'This Paper Advises: Do Not Bump the Cannon'], ['本报磕了。编辑部现在很喜庆。', 'We bumped it. The newsroom is now very festive.']),
  E('r.chair', 8, 'relic', got('chair'), ['转椅出逃，转了三条街', 'Barber Chair Spins Free for Three Blocks'], ['坐在上面那位说，头剪得还行。', 'The man sitting in it says the haircut was fine.']),
  E('r.fish', 8, 'relic', got('fish'), ['金鱼搬家，水洒了一路', 'Goldfish Move House, Leave Wet Trail'], ['金鱼没有意见。七秒以后，又没有了一次。', 'The fish had no objection. Seven seconds later, none again.']),
  E('r.wax', 8, 'relic', got('wax'), ['嫌犯一动不动，警方很佩服', 'Suspect Stays Perfectly Still, Police Impressed'], ['问到第三个小时，他还是没松口。', 'Three hours of questions and he never blinked.']),
  E('r.jukebox', 8, 'relic', got('jukebox'), ['逃跑途中，点唱机放了首慢歌', 'Getaway Interrupted by Slow Dance'], ['后面三辆警车，也跟着慢了下来。', 'Three police cars behind it slowed down too.']),
  E('r.engine', 8, 'relic', got('engine'), ['四十岁的发动机，自己回家了', 'Forty-Year-Old Engine Finds Its Way Home'], ['它说路都认得，就是有点喘。', 'It knew the way. It just needed a breather.']),
  E('r.piano', 8, 'relic', got('piano'), ['一架钢琴，三面墙，一首新曲', 'One Piano, Three Walls, New Composition'], ['乐评人说，第二面墙处理得很有感情。', 'Critics praise the second wall for its feeling.']),
  E('r.tumbler', 8, 'relic', got('tumbler'), ['保安推了它，它推了保安', 'Guard Pushes Toy. Toy Pushes Back.'], ['双方各推七次，玩具略占上风。', 'Seven pushes each. The toy won on points.']),
  E('r.dragon', 8, 'relic', got('dragon'), ['龙头拐弯，扫倒一队人', 'Dragon Takes Corner Wide, Guards Go Down'], ['倒下的人说没看见尾巴，以为过完了。', 'They saw no tail, they say, and assumed it had passed.']),
  E('r.goose', 8, 'relic', got('goose'), ['本案主犯是一只鹅', 'Prime Suspect Is a Goose'], ['从犯一名，全程跟在它后面走。', 'An accomplice followed behind, taking orders.']),
  E('mini1', 8, 'road', (f) => f.mini === 'mini1', ['有人借走一辆拖车，留了张借条', 'Flatbed Borrowed, Note Left Behind'], ['上面写着“很快就还”，没写是哪年。', 'It says “back soon.” It does not say which year.']),
  E('mini2', 8, 'hush', (f) => f.mini === 'mini2', ['零号金库表扬一名清洁工，找不到人', 'Vault Zero Praises New Cleaner, Cannot Find Him'], ['地擦得很亮，就是老对着墙拍照。', 'The floors shine. He did take a lot of photos.']),
  E('mini3', 8, 'street', (f) => f.mini === 'mini3', ['全街头戴饭锅，自称新潮流', 'Whole Street Wears Pots, Calls It Fashion'], ['流行到饭点就结束了，大家要做饭。', 'The trend ended at dinnertime. People needed the pots.']),

  // ---------- 被抓、路上被截、空车、半路回家：轻一点，街坊口气
  E('b1', 7, 'busted', (f) => f.bust, ['本报记者：它还会回来的', 'Our Reporter Says: It Will Be Back'], ['它走的时候，跟保安说了“下周见”。', 'On its way out it told the guards “see you next week.”']),
  E('b2', 7, 'busted', (f) => f.bust, ['抓到一双鞋，人没抓到', 'Police Catch One Pair of Shoes, Nothing Else'], ['鞋很配合，就是什么都不肯说。', 'The shoes are cooperating but have said nothing.']),
  E('b3', 7, 'street', (f) => f.bust, ['差三步，全街都替它喊', 'Three Steps Short, Whole Street Yelling'], ['喊得太齐，对面楼的灯都亮了。', 'They yelled so well the lights came on across town.']),
  E('b4', 7, 'busted', (f) => f.bust && f.pieces > 0, ['丢了些货，没丢风度', 'Lost Some Loot, Kept the Style'], ['被追上的时候，它正替人扶着门。', 'When caught, it was holding the door for someone.']),
  E('b8', 7, 'busted', (f) => f.bust, ['手铐铐上了，铐的是桌腿', 'Handcuffs Successfully Applied to Table'], ['桌子已经放了。', 'The table has since been released.']),
  E('b9', 7, 'road', (f) => f.bust, ['嫌犯请上警车，从另一边下去了', 'Suspect Enters Police Car, Exits Other Side'], ['警方确认，那辆车确实有两扇门。', 'Police confirm the car does have two doors.']),
  E('b10', 7, 'few', (f) => f.bust, ['警方宣布大胜：追回一只袋子', 'Police Declare Victory, Recover One Bag'], ['袋子是空的，大家还是合了影。', 'The bag was empty. They posed with it anyway.']),
  E('b12', 7, 'noodle', (f) => f.bust, ['昨夜没搬完，今晚接着搬', 'Movers Not Quite Finished, Back Tonight'], ['老街说：锅还热着，先吃。', 'Old Street says the soup is hot. Eat first.']),
  E('b7', 7, 'bow', (f) => f.busted, ['保安追上了人，没追上气', 'Guard Catches Suspect, Not His Breath'], ['两人坐下歇了会儿，其中一位先走了。', 'They sat down to rest. One of them left first.']),
  E('b13', 7, 'busted', (f) => f.busted, ['它说走错门了，门也这么觉得', 'Suspect Says Wrong Door. Door Agrees.'], ['两边口供一致，这案子很难办。', 'With matching statements, the case looks difficult.']),
  E('b5', 7, 'road', (f) => f.road, ['车停了，歌没停', 'Van Stopped, Radio Didn’t'], ['警察听完了副歌，才敲的车窗。', 'Officers waited for the chorus before knocking.']),
  E('b11', 7, 'road', (f) => f.road, ['路障拦下货车，也拦下了警察局长', 'Roadblock Stops Van, Also Police Chief'], ['局长等了四十分钟，夸路障很结实。', 'He waited forty minutes and praised the workmanship.']),
  E('special0', 7, 'busted', (f) => f.bust && f.special, ['客人很有礼貌，就是没请柬', 'Polite Guest Had No Invitation'], ['他答应下次一定带上。', 'He has promised to bring one next time.']),
  E('b6', 7, 'noodle', (f) => f.empty, ['昨晚很安静，面馆很热闹', 'Quiet Night Out, Loud Night at the Noodle Shop'], ['有人空着手回来，吃了三碗。', 'Someone came back empty-handed and ate three bowls.']),
  E('x1', 7, 'van', (f) => f.empty, ['快搬公司上门参观，什么都没买', 'Movers Visit {p}, Just Looking'], ['银行请他们填了一张意见表。', 'They were asked to fill in a feedback form.']),
  E('x2', 7, 'van', (f) => f.empty, ['空车去，空车回，油是真花了', 'Van Out Empty, Back Empty. The Gas Was Real.'], ['加油站说：欢迎常来参观。', 'The gas station says they are welcome any time.']),
  E('x3', 7, 'cash', (f) => f.empty, ['{p}一分没少，反而有点担心', '{p} Loses Nothing, Starts to Worry'], ['经理把钱又数了三遍，越数越慌。', 'The manager has counted it three more times.']),
  E('q1', 7, 'clock', (f) => f.quit, ['快搬公司昨夜提前下班', 'Quick Movers Knock Off Early'], ['有人想起家里还烧着水。', 'Someone remembered the kettle was on.']),
  E('q2', 7, 'hush', (f) => f.quit, ['来过，看过，走了', 'Came, Saw, Left'], ['历史学家总觉得少了一句。', 'Historians feel a line is missing.']),
  E('q3', 7, 'bow', (f) => f.quit, ['{p}等了一夜，没等到下半场', '{p} Waits All Night for the Second Half'], ['台下只有两名保安，还是鼓了掌。', 'The crowd, two guards, clapped anyway.']),
  E('q4', 7, 'van', (f) => f.quit, ['客人说忘带东西，回去拿了', 'Visitor Forgot Something, Went Home to Get It'], ['银行说门给他留着。', 'The bank says it will leave the door open.']),

  // ---------- 特殊地点、灯会、连环劫
  E('chain', 7, 'road', (f) => f.ok && f.stations >= 2, ['一晚{n}家，加油一次', '{n} Stops, One Tank of Gas'], ['全城只有加油站什么都没丢。', 'The gas station is the only place missing nothing.'], { n: 'stations' }),
  E('chain2', 7, 'clock', (f) => f.ok && f.stations >= 2, ['连跑{n}家，警察刚到第一家', '{n} Stops in One Night, Police Reach the First'], ['他们说现场很整洁，就是太空了。', 'They found it very tidy and very empty.'], { n: 'stations' }),
  E('lamp', 7, 'street', (f) => f.lamp, ['老街又亮一盏灯，全城少睡一夜', 'One More Lamp Lit. City Loses Sleep.'], ['问是谁点的，全街一起看天。', 'Asked who lit it, the street looked up at the sky.']),
  E('casino', 6, 'cash', (f) => f.ok && f.place === 'casino', ['庄家输了，输得很彻底', 'The House Loses. Literally.'], ['经理想再来一局，发现桌子也没了。', 'The manager wanted one more round. The table was gone.']),
  E('casino2', 6, 'van', (f) => f.ok && f.place === 'casino', ['吞进去的，都吐出来了', 'The Gulp Burps It All Back Up'], ['乐宫发言人说，肚子舒服多了。', 'A spokesman says the casino feels much lighter.']),
  E('mansion', 6, 'hush', (f) => f.ok && f.place === 'mansion', ['董事长改数羊，羊也少了一只', 'Chairman Counts Sheep, One Missing'], ['管家也数了一遍，决定先不说。', 'The butler counted too and decided not to mention it.']),
  E('mansion2', 6, 'few', (f) => f.ok && f.place === 'mansion', ['董事长半夜听见脚步声，以为是钱在走', 'Chairman Hears Footsteps, Assumes It Is Money Leaving'], ['他猜对了。', 'He was right.']),

  // ---------- 招牌亮着：看得出你是哪一派
  E('s.fly', 5, 'air', (f) => f.ok && f.signs.includes('fly') && f.swish >= 5, ['{b}投中{n}球，保安忘了吹哨', '{b} Sinks {n} Straight, Guards Forget the Whistle'], ['其中一位还比了个三分的手势。', 'One guard was seen signaling a three-pointer.'], { n: 'swish' }),
  E('s.fly2', 5, 'air', sign('fly'), ['{b}隔空搬空{p}', '{b} Empties {p} From a Distance'], ['地板干干净净，一个脚印也没有。', 'The floor is spotless. Police find that suspicious.']),
  E('s.fly3', 5, 'air', sign('fly'), ['{p}上空，有钱飞过', 'Low-Flying Money Reported Over {p}'], ['气象台说不是雨，还是劝大家带伞。', 'It is not rain, says the weather office. Bring an umbrella.']),
  E('s.high', 5, 'tower', (f) => f.ok && f.signs.includes('high') && f.carryMax >= 12, ['{b}一趟抱走{n}件，看不见脸', '{b} Carries {n} at Once, Face Not Visible'], ['唯一的目击者只看见两条腿。', 'The only witness describes two legs.'], { n: 'carryMax' }),
  E('s.high2', 5, 'tower', sign('high'), ['那座金塔会走路，名叫{b}', 'Walking Gold Tower Identified as {b}'], ['建筑局来量过，说超高了。', 'City planning says it needed a permit.']),
  E('s.loud', 5, 'boom', (f) => f.ok && f.signs.includes('loud') && f.smashed >= 3, ['{b}没走门，也没走窗', '{b} Used Neither Door Nor Window'], ['银行说门一直开着。现在哪儿都开着。', 'The door was open all along. Now everything is.']),
  E('s.loud2', 5, 'boom', sign('loud'), ['{p}装修？不，是{b}', '{p} Renovated Overnight by {b}'], ['经理不得不承认，采光好多了。', 'The manager admits the light is much better.']),
  E('s.bull', 5, 'bow', (f) => f.ok && f.signs.includes('risk') && f.downs >= 3, ['{b}鞠躬，{n}名保安没起来', '{b} Takes a Bow, {n} Guards Take a Nap'], ['几位保安都说，地上挺凉快。', 'The guards all report that the floor was nice and cool.'], { n: 'downs' }),
  E('s.bull2', 5, 'bow', sign('risk'), ['警报响了，{b}才开始上班', 'Alarm Rings, {b} Clocks In'], ['它还真打了卡。', 'It did, in fact, punch a time card.']),
  E('s.hush', 5, 'hush', (f) => f.ok && f.signs.includes('hush') && !f.loud, ['{b}来过？{p}说没有', '{p} Insists {b} Was Never There'], ['那钱呢？{p}说也没有过。', 'And the money? {p} says there never was any.']),
  E('s.hush2', 5, 'hush', sign('hush'), ['{b}走后，保安还在看报', '{b} Gone. Guard Still on the Crossword.'], ['他看的是本报，本报表示感谢。', 'It was this paper’s crossword. We thank him.']),
  E('s.fine', 5, 'few', (f) => f.ok && f.signs.includes('fine') && f.pieces > 1 && f.pieces <= 12, ['{b}只拿{n}件，经理哭了{n}回', '{b} Takes Just {n}. Owner Weeps {n} Times.'], ['拿第一件的时候，他还说没关系。', 'He was fine about the first one.'], { n: 'pieces' }),
  E('s.fine2', 5, 'few', sign('fine'), ['{b}挑了很久，挑得很准', '{b} Took Time Choosing, Chose Well'], ['没被挑中的那些，心里不太好受。', 'The items left behind are said to be hurt.']),
  E('s.heavy', 5, 'heavy', (f) => f.ok && f.signs.includes('heavy') && f.heavy >= 3, ['{b}搬走{n}件大家伙，地板松了口气', '{b} Moves {n} Big Ones, Floor Relieved'], ['楼下的天花板，也跟着松了口气。', 'So is the ceiling downstairs.'], { n: 'heavy' }),
  E('s.heavy2', 5, 'heavy', sign('heavy'), ['{p}空出好大一块地方', '{p} Suddenly Very Spacious'], ['经理想在那儿放一张乒乓球桌。', 'The manager is thinking of a ping-pong table.']),
  E('s.crew', 5, 'crew', (f) => f.ok && f.signs.includes('crew') && f.crewItems >= 15, ['{b}吹了声哨，自己没动手', '{b} Whistles, Lifts Nothing'], ['据说它只负责点头。', 'Its job, sources say, is mostly nodding.']),
  E('s.crew2', 5, 'crew', sign('crew'), ['{b}到场，{c}先进门', '{b} Arrives, {c} Goes First'], ['{c}还替大家扶着门。', '{c} also held the door for everyone.'], { c: 'top' }),
  E('shop', 5, 'site', (f) => f.opened, ['{s}开张，第一桌客人是警察', '{s} Opens, First Customer Is a Policeman'], ['他坐下以后，才想起自己是来抓人的。', 'He had sat down before he remembered why he came.']),
  E('shop2', 5, 'site', (f) => f.raised, ['{s}又装修，街坊听着锤声睡得更香', '{s} Renovates Again, Street Sleeps Through It'], ['只收到一份投诉，嫌锤子停得太早。', 'One complaint was filed: the hammering stopped too soon.']),
  E('plaza', 5, 'site', (f) => f.placed, ['广场多了{s}，鸽子先占了座', 'Square Gets {s}. Pigeons Get There First.'], ['鸽子表示满意，没有让座的打算。', 'The pigeons are happy and will not be moving.']),

  // ---------- 这一单里发生的事
  E('swap', 4, 'hush', (f) => f.decoy, ['{t}还在，就是有点像沙袋', '{t} Still There, Now Looks Like a Sandbag'], ['{p}请大家站远一点看，再远一点。', '{p} asks visitors to stand back. Further. Further.']),
  E('roll', 4, 'few', (f) => f.ok && f.rolled > 0, ['名画卷起来，跟凉席一样', 'Masterpiece Rolled Up Like a Beach Mat'], ['画里那位说，总算能躺下了。', 'The lady in it is reportedly glad to lie down.']),
  E('art', 4, 'few', (f) => f.ok && f.perfectArt >= 2, ['{n}幅画完整取下，墙很不习惯', '{n} Paintings Gone Without a Scratch, Wall Feels Bare'], ['经理打算先挂一本日历。', 'The manager is considering a calendar.'], { n: 'perfectArt' }),
  E('box', 4, 'cash', (f) => f.ok && f.boxes >= 5, ['{n}只保管箱打开，找到一封情书', '{n} Deposit Boxes Opened, One Love Letter Found'], ['信已经退回，还改了两个错字。', 'The letter was returned with two spelling corrections.'], { n: 'boxes' }),
  E('fell', 4, 'tower', (f) => f.fell >= 8, ['金塔倒了，掌声不断', 'Gold Tower Falls to Standing Ovation'], ['{n}件一起落地，声音特别齐。', 'All {n} pieces landed at once. Judges liked the timing.'], { n: 'fell' }),
  E('dive', 4, 'dive', (f) => f.dive, ['最后一秒，车尾多了条尾巴', 'Final Second: Van Gains a Tail'], ['交通局提醒：上车请走车门。', 'The traffic office reminds everyone to use the door.']),
  E('dodge', 4, 'bow', (f) => f.ok && f.dodges >= 2, ['保安扑了{n}次，抱住了柱子', 'Guards Lunge {n} Times, Hug Pillar'], ['柱子没有反抗。', 'The pillar did not resist.'], { n: 'dodges' }),
  E('near', 4, 'road', (f) => f.ok && f.near >= 10, ['擦过{n}辆车，一辆没碰', '{n} Near Misses, Zero Hits, One Smug Van'], ['{n}位车主今早都去擦了后视镜。', 'All {n} drivers have since polished their mirrors.'], { n: 'near' }),
  E('wreck', 4, 'road', (f) => f.ok && f.wrecks >= 3, ['{n}辆警车要拖，拖车也要拖', '{n} Police Cars Need a Tow Truck. So Does the Tow Truck.'], ['全城今天最忙的是修车师傅。', 'The busiest man in town today is a mechanic.'], { n: 'wrecks' }),
  E('late', 4, 'clock', (f) => f.ok && f.afterBell >= 8, ['警报响了，客人又挑了{n}件', 'Alarm Rings, Customer Picks Out {n} More'], ['银行说“慢慢看”，这次不是真心的。', 'The bank said take your time. It did not mean it.'], { n: 'afterBell' }),
  E('full', 4, 'van', (f) => f.ok && f.vanFull, ['车门关不上，司机坐在钱上', 'Van Door Won’t Shut, Driver Sits on the Money'], ['他说有点硌，还能忍。', 'He calls it lumpy but bearable.']),
  E('tiny', 4, 'clock', (f) => f.ok && f.secs > 0 && f.secs <= 100, ['{n}秒，比排队取号还快', '{n} Seconds: Faster Than Taking a Number'], ['银行说：下一位，请到三号窗口。', 'The bank is now serving customer number three.'], { n: 'secs' }),
  E('trips', 4, 'crew', (f) => f.ok && f.trips >= 6, ['来回{n}趟，保安以为是搬家公司', '{n} Trips. Guards Assume It Is a Moving Company.'], ['他们没有猜错。', 'They were not wrong.'], { n: 'trips' }),
  E('stack', 4, 'tower', (f) => f.ok && f.carryMax >= 10, ['抱着{n}件走路，全靠耳朵认路', 'Mover Carries {n} at Once, Steers by Ear'], ['“往左，再往左，那是柱子。”', '“Left. More left. That is a pillar.”'], { n: 'carryMax' }),
  E('clean', 4, 'hush', (f) => f.ok && f.left === 0 && f.pieces > 0, ['{p}搬得真干净，回声很好听', '{p} Cleaned Out. The Echo Is Lovely.'], ['经理喊了一声，回了三声。', 'The manager said hello. It said hello back three times.']),
  E('stars', 4, 'road', (f) => f.ok && f.stars >= 4, ['通缉星{n}颗，有人在集', '{n} Wanted Stars: Somebody Is Collecting Them'], ['集满五颗能换什么，警方没说。', 'Police would not say what you get for five.'], { n: 'stars' }),
  E('dent', 4, 'van', (f) => f.ok && f.dent <= .4, ['车先到家，车门后来才到', 'Van Gets Home, Door Follows Later'], ['保险公司挂了电话。', 'The insurance company hung up.']),
  E('best', 4, 'cash', (f) => f.ok && f.best, ['{b}打破{p}纪录，上一位也是它', '{b} Breaks {p} Record, Also Its Own'], ['颁奖取消了，奖杯不见了。', 'The ceremony was canceled. The trophy is missing.']),
  E('job', 4, 'bow', (f) => f.ok && f.job, ['说到做到，{b}收下奖金', '{b} Said So, Did So, Got Paid So'], ['客户很满意，就是不肯说自己是谁。', 'The client is delighted and will not say who he is.']),
  E('e.dark', 4, 'hush', night('blackout'), ['停电十秒，柜子轻了不少', 'Ten Dark Seconds, Much Lighter Shelves'], ['后来电回来了，别的没回来。', 'The power came back. Nothing else did.']),
  E('e.wet', 4, 'bow', night('sprinkler'), ['喷淋开了，保安学会了滑冰', 'Sprinklers On, Guards Learn to Skate'], ['姿势都不错，就是停不下来。', 'Good form, all of them. Stopping needs work.']),
  E('e.truck', 4, 'cash', night('armored'), ['运钞车送货上门，送错了门', 'Armored Truck Delivers to the Wrong Van'], ['司机说有人签收，签的是个爪印。', 'The driver has a signature. It is a paw print.']),
  E('e.rain', 4, 'road', night('rain'), ['大雨，警车比逃犯还滑', 'Heavy Rain, Police Slipperier Than Suspect'], ['雨刷器坚持到了最后。', 'The wipers did their best.']),
  E('e.market', 4, 'road', night('market'), ['警车撞进夜市，买了串', 'Police Car Hits Night Market, Orders Skewers'], ['摊主说：撞归撞，队还是要排。', 'Stall owner: crash or no crash, there is a line.']),
  E('e.works', 4, 'road', night('roadwork'), ['修路工人作证：它飞过去了', 'Road Crew Confirms: It Flew'], ['路还没修好，不过好像也用不着。', 'The road is unfinished. Apparently that is fine.']),
  E('rich3', 3, 'cash', (f) => f.ok && f.rich >= 2, ['{p}一夜轻了{m}', '{p} {m} Lighter by Morning'], ['经理也轻了两斤，说是急的。', 'So is the manager, by two pounds.']),
  E('rich2', 3, 'cash', (f) => f.ok && f.rich >= 1.4, ['{m}搬走了，拖把还在', '{m} Gone, Mop Untouched'], ['拖把情绪稳定。', 'The mop is said to be calm.']),
  E('again', 3, 'few', (f) => f.ok && f.wins >= 3, ['{p}第{n}次被搬，想办张会员卡', '{p} Emptied {n} Times, Considers Loyalty Card'], ['满十次送一杯茶。', 'The tenth visit comes with tea.'], { n: 'wins' }),
  E('seat', 2, 'crew', (f) => f.ok && !!f.seat, ['{c}坐副驾，一路都在找吃的', '{c} Rides Shotgun, Spends It Looking for Snacks'], ['地图也归它看，所以绕了两圈。', 'It was also in charge of the map. They went around twice.'], { c: 'seat' }),
  E('praise', 2, 'van', (f) => f.ok, ['快搬公司口碑不错：快，稳，没人请', 'Quick Movers Praised: Fast, Tidy, Uninvited'], ['唯一的差评：上门从不打电话。', 'One complaint: they never call ahead.']),

  // ---------- 平常的一天。写着 ok 的要得手才登，别的什么时候都能登
  E('n1', 1, 'van', (f) => f.ok, ['快搬公司昨夜又上门了', 'Movers Dropped By Again Last Night'], ['没人叫它，它觉得有人叫了。', 'Nobody called them. They felt somebody had.']),
  E('n2', 1, 'cash', (f) => f.ok, ['{p}：丢的东西，正在数', '{p}: Still Counting What’s Missing'], ['数到一半，笔也不见了。', 'Halfway through, the pen went missing too.']),
  E('n6', 1, 'boom', (f) => f.ok, ['{p}经理：门锁很好，锁得很牢', '{p} Manager Insists the Lock Is Excellent'], ['锁还在，锁着的东西不在。', 'The lock is still there. What it locked is not.']),
  E('n9', 1, 'cash', (f) => f.ok, ['银行发现少了钱，先怪了算盘', 'Bank Notices Missing Cash, Blames Arithmetic'], ['算盘查过了，珠子一颗没少。', 'The adding machine has been cleared.']),
  E('n12', 1, 'heavy', (f) => f.ok, ['有人冒充搬家公司，搬得还挺专业', 'Fake Movers Turn Out to Be Very Good at Moving'], ['一件没磕坏，只是送错了地方。', 'Nothing was scratched. It just went elsewhere.']),
  E('n13', 1, 'few', (f) => f.ok, ['{p}悬赏找回失物，赏金也丢了', '{p} Offers Reward. Reward Also Missing.'], ['请捡到赏金的人，来领赏金。', 'Anyone who finds the reward may claim the reward.']),
  E('n3', 1, 'street', () => true, ['有人看见一只猫，全街说没有', 'Cat Spotted. Entire Street Says No.'], ['是同一秒说的，本报觉得很巧。', 'They said it in the same second. We found that charming.']),
  E('n4', 1, 'hush', () => true, ['警方公布线索：一枚爪印', 'Police Release Key Clue: One Paw Print'], ['全城的猫都在排队洗手。', 'Every cat in town is washing its paws.']),
  E('n5', 1, 'street', () => true, ['昨夜无事，除了那件事', 'Nothing Happened Last Night, Except That'], ['那件事不便多说，请看照片。', 'We cannot say more. Please see photo.']),
  E('n7', 1, 'clock', () => true, ['监控拍了一整夜，拍到一条尾巴', 'Camera Runs All Night, Captures One Tail'], ['尾巴还朝镜头挥了挥。', 'It appeared to wave.']),
  E('n8', 1, 'bow', () => true, ['专家分析：嫌犯很可能有腿', 'Experts Conclude Suspect Probably Has Legs'], ['他们申请再要一笔钱，查清有几条。', 'They need more funding to find out how many.']),
  E('n10', 1, 'hush', () => true, ['保安说苍蝇也飞不进来，猫听了点头', '“Not Even a Fly Gets In,” Says Guard. Cat Agrees.'], ['昨晚确实没有苍蝇。', 'Indeed, no flies were reported.']),
  E('n11', 1, 'street', () => true, ['全城一切正常，本报很着急', 'All Normal in the City. This Paper Is Worried.'], ['谁看见点什么，请快跑来说。', 'If you see anything, please run here and tell us.']),
  E('n14', 1, 'noodle', () => true, ['警犬一路追到面馆，吃完才走', 'Police Dog Tracks Scent to Noodle Shop, Stays for Lunch'], ['线索断在第二碗。', 'The trail went cold after the second bowl.']),
  E('n15', 1, 'road', () => true, ['司机说没有超速，是路太短', 'Driver Denies Speeding, Says Road Was Too Short'], ['交警量了量，觉得有道理。', 'An officer measured the road and saw his point.']),
];
export const HEAD = Object.fromEntries(HEADLINES.map((e) => [e.id, e]));

/** 报头、报头下那行小字、照片说明 */
export const MAST = { name: ['今日头版', 'The Daily Swipe'], tag: ['一份 · 猫免费', 'One copy · Free for cats'], no: ['第 {n} 期', 'No. {n}'],
  cap: ['{p} · 带走 {n} 件，丢下 {k} 件', '{p}. {n} out, {k} left behind.'], none: ['{p} · 两手空空，心情不错', '{p}. Empty paws, good mood.'], plain: ['{p} · 本报记者拍完就跑了', '{p}. Our photographer ran for it.'] };
/** 小广告，一期一条轮着登。tier = 街到第几档才登 */
export const ADS = [
  { t: ['面馆招端碗的，会数数就行', 'Noodle shop hiring. Must be able to count bowls.'] },
  { t: ['招领：左脚拖鞋一只，请警方自取', 'Found: one left slipper. Police may collect.'] },
  { t: ['理发：剪一送一，送的是聊天', 'Haircuts: buy one, get one chat free.'] },
  { t: ['画廊开课：怎么画得不太像', 'Class at the gallery: How to Paint It Slightly Wrong.'] },
  { t: ['鸽子出租，不包回来', 'Pigeons for rent. Returns not guaranteed.'] },
  { t: ['洗衣店提醒：洗前请掏空金条', 'Laundry notice: please remove gold bars before washing.'] },
  { t: ['杂货店喇叭降价，听得见请进', 'Megaphones on sale. CAN YOU HEAR US.'] },
  { t: ['茶馆今晚：《一只猫和六扇门》', 'At the teahouse tonight: “One Cat, Six Doors.”'] },
  { t: ['本报招聘：跑得快的摄影师', 'Wanted: photographer who runs fast.'] },
  { t: ['出售：手铐，八成新，钥匙丢了', 'For sale: handcuffs, like new, no key.'] },
  { t: ['天气：多云，局部有直升机', 'Weather: cloudy, scattered helicopters.'] },
  { t: ['长椅上捡到老花镜一副，问梅姨', 'Found on the bench: reading glasses. Ask for Mei.'], tier: 3 },
];
