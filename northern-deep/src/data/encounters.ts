// 海上小奇遇：文字 + 选择 + 结果。有些会隔几天接着来。报酬一律写成「相当于钓几分钟鱼」，由 progress/economy 的 questReward 折算，后期不贬值。
import type { BaitTag, Clan, MatId, RegionId, TimeSlot, WeatherId } from '../core/types';
import type { StatMods } from '../sim/fight/api';
import type { LifeKind } from '../world/api';

/** 触发处：活物种类，或 sea = 行船途中自己撞上 */
export type EncOn = LifeKind | 'sea';
export interface EncFx {
  /** 相当于几分钟钓鱼所得，可为负（付钱） */ coin?: number; xp?: number; pearl?: number;
  /** 'core:@' 指当前海域的精魄 */ mats?: Partial<Record<MatId | 'core:@', number>>;
  /** 给 n 份带该标签的饵，'*' 随意；由游戏层按当前阶挑 */ bait?: { tag: BaitTag | '*'; n: number };
  flags?: Record<string, number>;
  /** 附近的鱼汛：键为族类、鱼种或 '*' */ boost?: { mul: Record<string, number>; sec: number };
  weather?: { id: WeatherId; sec: number }; /** 过去几个钟头 */ hours?: number;
  /** 在附近放一个活物 */ spawn?: LifeKind;
  /** 立刻开打一条：tier 相对本海域常见级的加减，clan 限定族类 */ fight?: { tier: number; clan?: Clan; big?: boolean; mood?: 'lie' | 'jing' | 'chen' | 'ao' | 'juan' };
  /** 在海图上标出一处还没去过的秘境 */ reveal?: true;
  /** 临时状态，min 为真实分钟；回港不清 */ buff?: { name: string; min: number; mods: StatMods };
  /** 紧接着翻到另一段 */ next?: string;
}
export interface EncOut { w?: number; text: string; fx?: EncFx }
export interface EncChoice { text: string; /** 不满足时灰掉。coin 单位同上 */ need?: { coin?: number; flag?: string; mat?: [MatId, number] }; outs: EncOut[] }
export interface Encounter {
  id: string; title: string; on: EncOn; w?: number;
  regions?: RegionId[]; not?: RegionId[]; slots?: TimeSlot[]; weathers?: WeatherId[]; lv?: number;
  /** 要求的旗标；days 为该旗标立起后至少过几天 */ need?: { flag: string; days?: number }[]; /** 这个旗标立起后就不再发生 */ until?: string;
  /** 只发生一次；否则隔 gap 天可再遇（缺省 5） */ once?: true; gap?: number; /** 只能由 next 翻到 */ inner?: true;
  text: string[]; choices: EncChoice[];
}
const o = (text: string, fx?: EncFx, w?: number): EncOut => ({ text, ...(fx ? { fx } : {}), ...(w ? { w } : {}) });
const c = (text: string, ...outs: EncOut[]): EncChoice => ({ text, outs });
const n = (text: string, need: EncChoice['need'], ...outs: EncOut[]): EncChoice => ({ text, need, outs });

export const ENCOUNTERS: Encounter[] = [
  // ───── 漂流瓶 ─────
  { id: 'b_dear', title: '没写完的信', on: 'bottle', once: true, text: ['瓶里是半封信：「见字如面。我这边一切都好，就是」', '后面没有了。纸是好的，墨也没干过，看样子是写信的人写到这里，停了。'], choices: [
    c('替他写完：「就是很想你」', o('你补上四个字，塞好瓶塞。瓶子在船边打了个转，才肯走。', { xp: 2, flags: { enc_dear: 1 } })),
    c('替他写完：「就是鱼不太多」', o('你想了想，写了个安全的。瓶子走得有点快，像是不太满意。', { xp: 2, flags: { enc_dear: 2 } })),
    c('原样放回去', o('有些话停在那里，也许正好。', { xp: 1 })) ] },
  { id: 'b_dear2', title: '回信', on: 'bottle', w: 6, once: true, need: [{ flag: 'enc_dear', days: 2 }], text: ['还是那只瓶子，换了一种字迹，写得很用力，纸背都凸起来了：', '「三年没消息，一来就是这么一句？你给我说清楚！」'], choices: [
    c('回：「我是捡瓶子的。他写到一半停了，我多了嘴。」', o('你老老实实写了一整页。写完才发觉，自己从没给谁写过这么长的信。', { xp: 3, flags: { enc_dear2: 1 } })),
    c('回：「当面说。」', o('你写完就把瓶子扔了出去，心跳得像真是自己写的。', { xp: 3, flags: { enc_dear2: 1 } })) ] },
  { id: 'b_dear3', title: '第三封', on: 'bottle', w: 6, once: true, need: [{ flag: 'enc_dear2', days: 3 }], text: ['两种字迹写在同一张纸上，一行她的，一行他的：', '「他回来了。」「我写到一半，发现可以直接划回去。」「话是当面说完的。」「瓶子里那颗是谢你的，她挑的。」'], choices: [
    c('倒出来看看', o('一颗珍珠滚进掌心，圆得很认真。你把信折好，收进了蓑衣里层。', { pearl: 2, xp: 5 })) ] },
  { id: 'b_chess', title: '残局', on: 'bottle', once: true, text: ['瓶里一张棋谱，只画到第三十七手，轮到黑走。落款一个「寒」字，别的什么也没写。', '你认识的人里，只有一个会用这么少的话找人下棋。'], choices: [
    c('走一步稳的', o('你补在角上，滴水不漏。扔回去的时候，瓶子好像叹了口气。', { xp: 2, flags: { enc_chess: 1 } })),
    c('走一步险的', o('你把子点进人家肚子里。写完手心都是汗。', { xp: 2, flags: { enc_chess: 2 } })),
    c('在天元画一条鱼', o('它占了九个交叉点，怎么看都活了。', { xp: 2, flags: { enc_chess: 3 } })) ] },
  { id: 'b_chess2', title: '寒江的回手', on: 'bottle', w: 6, once: true, need: [{ flag: 'enc_chess', days: 2 }], text: ['棋谱回来了，多了一手，旁边批了两个字：「再来。」', '瓶底另外压着一小包东西，用油纸裹得方方正正。'], choices: [
    c('认真回一手', o('你想到太阳换了边。油纸里是一包饵，是他自己拌的，闻着就很沉默。', { bait: { tag: '*', n: 8 }, hours: 1, flags: { enc_chess2: 1 } })),
    c('回两个字：「认输。」', o('过了几天你才想起来，这局明明是你占优。他大概又看了很久。', { xp: 3, flags: { enc_chess2: 1 } })) ] },
  { id: 'b_chess3', title: '终局', on: 'bottle', w: 6, once: true, need: [{ flag: 'enc_chess2', days: 3 }], text: ['最后一张棋谱，盘面收官，黑白各半，和棋。', '背面画着一小块海图，用炭笔点了一个点。没有解释。这是他说过最长的一段话。'], choices: [
    c('记下那个点', o('海图上多了一处。你忽然明白，他每次比你先到，是因为他每次都在等。', { reveal: true, xp: 6 })) ] },
  { id: 'b_self', title: '自己的字', on: 'bottle', once: true, lv: 6, text: ['瓶里的字条是你的笔迹，连「鱼」字少一点的毛病都一样。日期是后天。', '「要是看见两只箱子，别信右边那只。」'], choices: [
    c('把字条收好', o('你把它夹进图鉴里，决定后天不写字。', { flags: { enc_box: 1 }, xp: 1 })),
    c('当场回一张：「为什么？」', o('你把瓶子扔出去，看着它往昨天的方向漂走了。', { flags: { enc_box: 1 }, xp: 2 })) ] },
  { id: 'b_map', title: '小螺的藏宝图', on: 'bottle', regions: ['qingluo', 'qianyu'], text: ['一张藏宝图：一座山、一条笑着的鱼、一个大大的叉。叉画在海中央。', '背面写着：「埋好了！！不许告诉胖橘！！」'], choices: [
    c('去叉那儿捞一网', o('捞上来一只铁皮盒，里面三颗玻璃珠、一枚铜钱，和一张纸条：「恭喜你！！你是第一名！！」', { coin: 1.5, xp: 2 }), o('海底翻了三遍，只有沙子。回头一看图，发现自己把它拿倒了。', { xp: 2 })),
    c('在图上添一条小船，放回去', o('下次有人捡到，就会知道有人来找过了。', { xp: 3 })) ] },
  { id: 'b_fog', title: '一瓶雾', on: 'bottle', not: ['beiming', 'tianhai'], text: ['瓶上贴着红纸：「千屿山雾，陈三年，开瓶即用」。里面白茫茫的，确实在动。'], choices: [
    c('打开', o('雾先是一缕，接着是一屋子，然后你就看不见自己的手了。鱼倒是放松了不少。', { weather: { id: 'mist', sec: 30 }, boost: { mul: { '*': 1.2 }, sec: 240 } })),
    c('不开，留着卖', o('旧货铺的老板对着光看了半天：「年份不对，最多两年半。」还是收了。', { coin: 3 })) ] },
  { id: 'b_bill', title: '催账', on: 'bottle', regions: ['qingluo', 'qianyu', 'beiming', 'tianhai'], text: ['「赊鱼干三条，利息四条，跑腿费一条。限三日内结清，过期按猫算。」', '落款是一个梅花爪印。能把账单寄到海上来，也算有本事。'], choices: [
    n('把钱装进瓶里寄回去', { coin: 2 }, o('第二天胖橘见了你，难得地把凳子让出了半边。', { coin: -2, xp: 3, buff: { name: '无债一身轻', min: 15, mods: { coin: { mul: 1.1 } } } })),
    c('把「四条」改成「一条」', o('字改得天衣无缝。回港后胖橘看了一眼：「我的四，从来只写三笔。」', { xp: 2 })),
    c('拿它垫了桌脚', o('船舱里那张桌子终于不晃了。这大概就是欠债的好处。', { xp: 1 })) ] },
  { id: 'b_song', title: '半段谱', on: 'bottle', text: ['一张谱子，被水泡掉了后半截，只剩五个音还认得出来。', '弦就在手边。海上没有别人。'], choices: [
    c('照着拨一遍', o('五个音落进水里，一圈套着一圈。远处有谁跟着低低地应了一声。', { boost: { mul: { whale: 2.5, spirit: 2, silver: 1.6 }, sec: 300 }, xp: 1 })),
    c('倒着拨一遍', o('第五个音刚落，水底下有东西撞了船板一下，听上去很生气。', { fight: { tier: 1, mood: 'lie' } })),
    c('把后半截补完', o('你坐在船头编了一段，难听得很真诚。谱子收着，回头让阿弦笑一笑。', { xp: 3, hours: 0.5 })) ] },
  { id: 'b_string', title: '断弦', on: 'bottle', once: true, lv: 4, text: ['旧瓶子里没有信，只有一截断弦，绕得很整齐，像是收拾过的人不舍得扔。', '你把它放在手心，它自己轻轻颤了一下。'], choices: [
    c('对着北边拉直它', o('它颤得更厉害了。松开手，它就静下来，像一个人说到一半想起你还小。', { mats: { silk: 3 }, xp: 3, flags: { enc_string: 1 } })),
    c('原样收好', o('你把它放回瓶里，搁在船头。夜里偶尔会响一声，你权当是有人报平安。', { mats: { silk: 2 }, xp: 2, flags: { enc_string: 1 } })) ] },
  { id: 'b_shrimp', title: '瓶中虾', on: 'bottle', not: ['tianhai', 'beiming'], text: ['瓶里住着一只虾，个头比瓶口大三倍。看来是小时候进去串门，长大了没法告辞。', '它隔着玻璃打量你，像房东打量租客。'], choices: [
    c('敲碎瓶子放它走', o('虾弹出去老远，又游回来，绕船一圈，才真的走了。它好像把亲戚都叫来看你了。', { boost: { mul: { shell: 2.5, reef: 1.5 }, sec: 240 } })),
    c('塞点水草进去，放回海里', o('虾慢吞吞地把水草理成一张床。人家住得好好的，是你想多了。', { xp: 3 })),
    c('连瓶带虾当饵', o('你下了三次决心。最后把它搁在船头当伴儿，另外找了些不认识的虾。', { bait: { tag: 'shrimp', n: 6 } })) ] },
  { id: 'b_zhuang', title: '庄先生出题', on: 'bottle', text: ['工工整整一行小楷：「子非鱼，安知鱼之乐？限二百字内作答，投瓶即可。——庄」'], choices: [
    c('「子非我，安知我不知鱼之乐？」', o('这是标准答案。所以你能想见他读到时失望的样子。', { xp: 2 })),
    c('「它刚吃了我的饵，看着挺乐。」', o('下次碰面，庄先生盯着你看了很久，说：「你这人，读书读少了，是好事。」', { xp: 4 })),
    c('「我替您问问它。」', o('你真的把耳朵贴在船板上问了。它没答，但咬了钩，也算一种态度。', { boost: { mul: { '*': 1.3 }, sec: 200 }, xp: 2 })) ] },

  // ───── 漂木箱 ─────
  { id: 'c_hen', title: '落海的母鸡', on: 'crate', once: true, not: ['beiming', 'tianhai'], text: ['撬开箱盖，里面坐着一只母鸡，浑身干爽，神情像在等一个迟到的人。'], choices: [
    c('让它上船', o('它在船头巡视一圈，选中了你唯一一块干净的坐垫。', { flags: { enc_hen: 1 }, xp: 2 })),
    c('送到最近的渡口', o('渡口的人都说没丢鸡。有个小孩说，这鸡昨天就在这儿下过船。', { coin: 2, xp: 1 })) ] },
  { id: 'c_hen2', title: '船上有蛋', on: 'sea', w: 5, once: true, need: [{ flag: 'enc_hen', days: 2 }], text: ['清早坐下去的时候觉得不对。坐垫上有一枚蛋，青灰色，带斑点。母鸡站在一边，表情坦荡。'], choices: [
    c('煎了', o('香得隔壁岛都知道你在吃早饭。母鸡背过身去，三天没理你。', { buff: { name: '一顿好早饭', min: 20, mods: { lineHp: { add: 6 }, jinGain: { mul: 1.05 } } } })),
    c('让它孵', o('母鸡坐了下去，看你的眼神第一次有了点尊重。', { flags: { enc_egg: 1 }, xp: 2 })) ] },
  { id: 'c_hen3', title: '不是鸡', on: 'sea', w: 5, once: true, need: [{ flag: 'enc_egg', days: 3 }], text: ['蛋破了，钻出来的是一只海鸥。母鸡看看它，又看看你，决定这件事谁也别提。', '小海鸥第一次扑腾，掉进水里，嘴里叼回来一条鱼。'], choices: [
    c('给它起名叫「小鸡」', o('它认了。从此你船上有一只会带路的小鸡，还有一位很骄傲的母亲。', { spawn: 'birds', xp: 5, flags: { enc_gull: 1 }, buff: { name: '小鸡带路', min: 40, mods: { bite: { mul: 1.12 } } } })) ] },
  { id: 'c_two', title: '两只箱子', on: 'crate', w: 8, once: true, need: [{ flag: 'enc_box', days: 1 }], text: ['水面上漂着两只箱子，一左一右，一模一样。', '你想起那张字条，忽然意识到：没写清楚是从哪边看的右边。'], choices: [
    c('开左边那只', o('满满一箱铜钱，底下压着字条，你的笔迹：「看吧。」', { coin: 6, xp: 2 })),
    c('开右边那只', o('空的，只有一张字条，你的笔迹：「我就知道。」旁边放着一颗珍珠，算是安慰。', { pearl: 1, xp: 3 })),
    c('两只都不开，写张字条', o('你坐下来写：「要是看见两只箱子，别信右边那只。」写到一半，手停住了。', { xp: 6 })) ] },
  { id: 'c_lock', title: '七把锁', on: 'crate', once: true, lv: 5, text: ['箱子不大，挂了七把锁，每把都不一样。晃一晃，里面有东西响，声音很小，很自信。'], choices: [
    c('撬', o('撬开了。里面是一只小一号的箱子，挂着六把锁。', { next: 'c_lock2' })),
    c('扔回去', o('这么不想让人看的东西，就不看了。箱子漂远了，隐约听见它在笑。', { xp: 2 })) ] },
  { id: 'c_lock2', title: '六把锁', on: 'crate', inner: true, text: ['撬完六把，里面是一只再小一号的，挂着五把。你的撬棍弯了，太阳也偏了。'], choices: [
    c('接着撬', o('撬到最后只剩一把锁，锁眼比针还细。里面躺着一把钥匙，看样子哪把锁都开不了。', { hours: 2, flags: { enc_key: 1 }, mats: { iron: 7 }, xp: 3 })),
    c('把剩下的锁拆了卖铁', o('锁是好锁，铁是好铁。至于里面是什么，每个打铁的都有自己的猜法。', { mats: { iron: 5 }, coin: 1 })) ] },
  { id: 'c_umbrella', title: '一箱雨伞', on: 'crate', not: ['beiming', 'tianhai'], text: ['整整四十把油纸伞，伞面画着同一条鱼，四十条都画歪了。货单上写着：「残次，勿退。」'], choices: [
    c('在下一个渡口送掉', o('没下雨，但渡口忽然开满了伞。有个老头举着伞钓鱼，说显得隆重。', { xp: 4 })),
    c('当帆补丁', o('船帆上多了一条歪鱼。奇怪，船好像更愿意走了。', { buff: { name: '歪鱼帆', min: 20, mods: { tow: { mul: 1.08 } } } })),
    c('原价卖掉', o('你说这是限量的四十把。对方信了，因为确实只有四十把。', { coin: 3.5 })) ] },
  { id: 'c_books', title: '泡水的书', on: 'crate', text: ['一箱书，泡得像豆腐。最上面一本叫《泅水入门》。'], choices: [
    c('一页页晾在船上', o('整条船变成了一本翻开的书。晾到傍晚，你读完了半本讲鱼的，和一本讲怎么晾书的。', { hours: 3, xp: 6 })),
    c('撕了包鱼干', o('胖橘收鱼干的时候读得津津有味，还问你有没有下册。', { coin: 2 })) ] },
  { id: 'c_octo', title: '箱中有主', on: 'crate', not: ['tianhai'], text: ['掀开盖子，一只章鱼把盖子又拉了回去。', '你再掀，它再拉。第三次，它从缝里伸出一条腿，递给你一只空螺壳，意思大概是：够了吧。'], choices: [
    c('拿一只酒坛跟它换房子', o('章鱼钻进酒坛，试了试，把木箱推给你，还附赠了一颗它一直坐着的东西。', { pearl: 1, xp: 2 }, 1), o('它看了看酒坛，嫌朝向不好。但还是收下了，当成别院。箱子没给你。', { xp: 3 }, 1)),
    c('连盖子带它一起拎上来', o('它的亲戚来了，个头不太一样。', { fight: { tier: 1, clan: 'ink' } })),
    c('道歉，盖好', o('箱子漂出去几丈，盖子又开了条缝，那条腿朝你摆了摆。', { boost: { mul: { ink: 3 }, sec: 240 }, xp: 1 })) ] },
  { id: 'c_tools', title: '大脚的家伙', on: 'crate', once: true, regions: ['qingluo', 'qianyu', 'chijiao'], text: ['一箱木工家什，斧子、刨子、墨斗，柄上都刻着「大脚的，别碰」。', '箱底另有一张船图，船名那一栏写了又划、划了又写，最后一个是「不沉三号」。'], choices: [
    c('给他送回去', o('鲁大脚抱着箱子半天没说话，然后嗓门比平时还大：「谁哭了！海风！」', { xp: 5, mats: { wood: 6 }, flags: { enc_tools: 1 } })),
    c('借用几天', o('刨子很快，墨斗很直，良心很重。你当天夜里就送回去了，他没锁门，锅里还有汤。', { xp: 3, mats: { wood: 3 }, buff: { name: '一碗热汤', min: 15, mods: { lineHp: { add: 5 } } } })) ] },
  { id: 'c_mirror', title: '早一步的镜子', on: 'crate', once: true, lv: 12, text: ['一面铜镜，擦得很亮。你眨眼，镜子里的你已经眨完了。'], choices: [
    c('跟他打个招呼', o('他先开了口。你没听清，但看口型是：「下一条往左。」', { buff: { name: '早一步', min: 15, mods: { window: { mul: 1.1 } } }, xp: 2 })),
    c('扣过去睡一觉', o('醒来镜子正着放，你的蓑衣挂得比你平时整齐。', { hours: 4, xp: 3 })),
    c('还给海', o('镜子沉下去的时候，你看见他松了口气。或者是你松了口气。', { xp: 4 })) ] },
  { id: 'c_drum', title: '会应的箱子', on: 'crate', text: ['咚、咚咚。箱子里有东西在敲，敲得很有章法。'], choices: [
    c('敲回去', o('里面静了一会儿，然后敲了一段更难的。你们就这么聊到太阳落到桅杆底下。', { hours: 1, xp: 4, boost: { mul: { bottom: 2, jelly: 1.5 }, sec: 240 } })),
    c('打开', o('一个鼓着肚子的家伙冲出来，满脸写着「没教养」。', { fight: { tier: 0, mood: 'lie' } })) ] },
  { id: 'c_boot', title: '右脚的靴子', on: 'crate', once: true, text: ['箱里只有一只靴子，右脚，八成新，做工极好。没有左脚。', '货单上写着：「另一只走海路。」'], choices: [
    c('留着', o('你把它摆在船头。从此总觉得船上还少一个人。', { flags: { enc_boot: 1 }, xp: 1 })),
    c('养花', o('里面本来就有土。过几天冒出一棵芽，朝着北边长。', { flags: { enc_boot: 1 }, xp: 2 })) ] },
  { id: 'c_ice', title: '一箱凉气', on: 'crate', regions: ['chijiao', 'shuangmen'], text: ['箱子冒着白气。里面是半块冰，冰里冻着一只烤鸭，姿势很从容。'], choices: [
    c('化开吃了', o('外冷内热，跟寒江一个脾气，但比他好吃。', { buff: { name: '肚里有底', min: 20, mods: { lineHp: { add: 6 }, resCold: { add: 0.08 } } } })),
    c('连冰一起卖', o('铁炉镇的人为那半块冰吵了起来，鸭子白送。', { coin: 4 })) ] },

  // ───── 海龟 ─────
  { id: 't_net', title: '缠网的龟', on: 'turtle', once: true, text: ['一只海龟浮在那儿不走，前鳍缠着一团旧网。它看你的眼神不像求救，像在等人办事。'], choices: [
    c('下水割网', o('割了小半个时辰。它活动活动鳍，在你船边停了一会儿，像把你的脸背了下来。', { hours: 0.5, xp: 4, flags: { enc_turtle: 1 } })),
    c('把网和龟一起捞上来慢慢解', o('网解开了，船也快压沉了。它走之前，用头轻轻顶了顶船帮。', { mats: { silk: 2 }, xp: 3, flags: { enc_turtle: 1 } })) ] },
  { id: 't_net2', title: '还礼', on: 'turtle', w: 8, once: true, need: [{ flag: 'enc_turtle', days: 3 }], text: ['还是它，前鳍上有一圈浅浅的旧痕。背上稳稳驮着一只大蚌，走得比平时还慢，怕掉。'], choices: [
    c('双手接过来', o('蚌自己张开，里面三颗珍珠挤在一起。龟闭了闭眼，办完了一件大事。', { pearl: 3, xp: 4 })),
    c('摸摸它的头，把蚌留给它', o('它想了很久，转身游走。第二天清早，船头放着那只蚌，外加一棵海草。', { pearl: 3, xp: 6, reveal: true })) ] },
  { id: 't_isle', title: '背上的草', on: 'turtle', once: true, regions: ['qingluo', 'qianyu'], text: ['这只龟背上长着草，草里有花，花上停着一只蝴蝶。它潜下去之前会先等蝴蝶飞走。', '小螺说过：岛都是这么长大的。你当时笑了她。'], choices: [
    c('量一量它有多大', o('两臂半。你记在图鉴边上，又加了一句：明年再量。', { xp: 5, flags: { enc_isle: 1 } })),
    c('撒一把种子', o('是上个月舱底筛出来的菜籽。也许很多年后，有人会在这座岛上摘菜。', { xp: 5, flags: { enc_isle: 1 } })) ] },
  { id: 't_race', title: '同路', on: 'turtle', gap: 8, text: ['一只海龟跟你走同一个方向，不快不慢，正好在船头边上。'], choices: [
    c('收帆，陪它走一段', o('你们谁也没说话。到了岔口，它往下沉，你往前走，都觉得今天过得不错。', { hours: 1, xp: 4, boost: { mul: { '*': 1.25 }, sec: 240 } })),
    c('超过它', o('你扬帆甩开它。一炷香后，前面有只海龟，不快不慢。', { xp: 2 })) ] },
  { id: 't_sign', title: '到此一游', on: 'turtle', once: true, lv: 9, text: ['龟壳上密密麻麻刻满了字，都是人名和「到此一游」，最早的已经磨平了。', '最近的一处是空的，像是给谁留的。'], choices: [
    c('刻上自己的名字', o('刚划第一笔，它回头看了你一眼。你把刀收起来，给它抹了点桐油。', { xp: 3 })),
    c('替前面的人道个歉', o('你说了句对不住。它眨眨眼，大概两百年前就原谅了。它身后的水底下，跟着几条很老的鱼。', { xp: 5, boost: { mul: { ancient: 3, bottom: 1.8 }, sec: 300 } })) ] },
  { id: 't_hat', title: '戴帽子的龟', on: 'turtle', w: 8, once: true, need: [{ flag: 'enc_hat', days: 1 }], text: ['一只海龟迎面过来，头上戴着你的斗笠，系带还打了结。'], choices: [
    c('要回来', o('它低下头让你解。帽檐里多了三只小螃蟹，算是利息。', { bait: { tag: 'shrimp', n: 5 }, xp: 2 })),
    c('它戴着比较好看', o('你光着头划回去，晒脱了一层皮，心情却很好。', { xp: 5 })) ] },

  // ───── 鲸 ─────
  { id: 'w_song', title: '鲸歌', on: 'whale', gap: 7, text: ['船底下传来很低的一声，低到不像声音，像有人在你胸口按了一下。', '弦自己跟着颤起来。'], choices: [
    c('静静听完', o('一首唱了大半个时辰。你没听懂，但后来好几天，心里都很宽敞。', { hours: 1, buff: { name: '余音', min: 20, mods: { jinGain: { mul: 1.08 } } }, xp: 2 })),
    c('拨弦应一声', o('它停了，换了个调，又唱一遍，像在问：是这样吗？', { boost: { mul: { whale: 3, silver: 1.6 }, sec: 300 }, xp: 3 })) ] },
  { id: 'w_calf', title: '认错了娘', on: 'whale', once: true, text: ['一头小鲸贴着你的船游，蹭得船板吱吱响。它好像把船底当成了谁的肚皮。'], choices: [
    c('慢慢划，陪它一段', o('划到天色变了，远处传来一声长长的喊。小鲸耳朵一竖（如果那算耳朵），一溜烟走了。', { hours: 2, xp: 5, flags: { enc_calf: 1 } })),
    c('敲船帮，替它叫娘', o('你敲得很没把握。但很快，海面隆起来一大块，母鲸看了你一眼，把孩子领走了，还很轻地拍了一下水。', { spawn: 'whale', xp: 4, flags: { enc_calf: 1 } })) ] },
  { id: 'w_boot', title: '左脚的靴子', on: 'whale', w: 8, once: true, need: [{ flag: 'enc_boot' }], text: ['鲸在你旁边换气，喷了你一头一脸。跟着水柱掉下来的，还有一只靴子。', '左脚。八成新。'], choices: [
    c('凑成一双，穿上', o('刚刚好。你在船上走了几步，忽然很想知道，原来那位要走到哪儿去。', { buff: { name: '走海路的靴子', min: 60, mods: { control: { mul: 1.08 }, tow: { mul: 1.08 } } }, xp: 4 })),
    c('摆在一起，放回海上', o('一左一右，漂得很齐，像有个看不见的人在水面上散步。', { xp: 7 })) ] },

  // ───── 海市 ─────
  { id: 'm_shadow', title: '收影子的', on: 'mirage', text: ['雾里支着一张小桌，掌柜的脸看不清，嗓音很和气：', '「影子卖不卖？不耽误用，天黑前后本来也没有。」'], choices: [
    c('卖', o('他把你的影子叠了两折，揣进袖里。你低头看看脚下，果然轻了不少。鱼也看不见你了。', { coin: 5, buff: { name: '没有影子', min: 15, mods: { bite: { mul: 1.2 }, strength: { mul: 0.96 } } } })),
    c('问他要影子做什么', o('「北边有片海，水太平，照什么都是两个。有的鱼就缺这一个。」他说完，雾就合上了。', { xp: 4 })),
    n('反过来买一条', { coin: 4 }, o('他挑了一条瘦长的给你，说是一位剑客的。你站直了些。', { coin: -4, buff: { name: '剑客的影子', min: 25, mods: { strike: { mul: 1.12 } } } })) ] },
  { id: 'm_weather', title: '卖天气', on: 'mirage', gap: 4, text: ['货架上一排坛子，坛口封着红纸：晴、风、雨、极光（缺货）。', '「都是当天的，」老板娘拍拍坛子，坛子打了个闷雷，「不新鲜不要钱。」'], choices: [
    n('要一坛晴', { coin: 2 }, o('红纸一揭，雾退得像见了债主。', { coin: -2, weather: { id: 'clear', sec: 20 } })),
    n('要一坛雨', { coin: 2 }, o('先是一滴，落在老板娘的账本上。她叹口气，把伞撑开了。', { coin: -2, weather: { id: 'rain', sec: 20 }, boost: { mul: { '*': 1.25 }, sec: 300 } })),
    c('闻一闻就走', o('你闻到了八岁那年夏天，下午，外婆收衣服之前的那阵风。', { xp: 4 })) ] },
  { id: 'm_cake', title: '炸糕', on: 'mirage', gap: 4, text: ['香味是真的，锅是真的，滋啦声也是真的。只有卖糕的人淡得能看见身后的船。', '「趁热。雾散了就不收钱了，也没有糕了。」'], choices: [
    n('现吃', { coin: 0.5 }, o('甜的，烫的，芝麻粘在牙上。你说不清是不是真的吃了，但确实饱了。', { coin: -0.5, buff: { name: '热乎的', min: 20, mods: { lineHp: { add: 5 }, resCold: { add: 0.05 } } } })),
    n('带两个走', { coin: 1 }, o('雾一散，纸包里是两团热沙子。你留给了胖橘。它说口感不错，就是有点像沙子。', { coin: -1, xp: 5 })) ] },
  { id: 'm_you', title: '旧物摊', on: 'mirage', once: true, lv: 8, text: ['摊上摆着你小时候丢的东西：半截风筝线、一颗牙、一条木头小船，船底刻着歪歪扭扭的「舟」字。', '摊主说：「丢了的都归海，海归我管这一小块。」'], choices: [
    n('把小船买回来', { coin: 3 }, o('外婆削的，左舷比右舷厚一点。放进水里，它还是往左偏。', { coin: -3, xp: 6, mats: { wood: 4 }, flags: { enc_toy: 1 } })),
    c('「这是我的。」', o('「那你说说，是哪天丢的？」你说了。你竟然都记得。他把小船推过来，没收钱。', { xp: 5, mats: { wood: 4 }, flags: { enc_toy: 1 } })),
    c('让它留在这儿', o('有个地方还替你收着，也挺好。', { xp: 7 })) ] },
  { id: 'm_luck', title: '当铺', on: 'mirage', once: true, lv: 14, text: ['高柜台，小窗口，窗口里推出一张当票：「今收到：好运一份，九成新。」', '「当多少？」里面的人问。'], choices: [
    c('死当', o('钱袋一沉，脚下一滑。走出雾的时候，海鸥精准地招呼了你三次。', { coin: 14, buff: { name: '当掉了运气', min: 30, mods: { luck: { mul: 0.85 }, big: { mul: 0.9 } } } })),
    c('不当', o('窗口里沉默了一下：「头一位。」然后推出来一枚铜钱，「拿着，找零。」', { coin: 1, buff: { name: '找零的运气', min: 30, mods: { luck: { mul: 1.12 }, gold: { mul: 1.1 } } } })) ] },
  { id: 'm_fortune', title: '问鱼', on: 'mirage', gap: 5, text: ['一位婆婆守着一缸水，缸里一条红鱼绕圈。「问吧。它说左就是有，说右就是没有。」'], choices: [
    c('「下一条大不大？」', o('红鱼往左。「大。」婆婆又看了一眼，「脾气也大。」', { boost: { mul: { hunter: 2, ancient: 2, bill: 2 }, sec: 300 } })),
    c('「你们是真的吗？」', o('红鱼停在正中间，看着你。婆婆笑了：「这个它答不了。你呢，你答得了吗？」', { xp: 5 })) ] },

  // ───── 无人船 ─────
  { id: 'g_table', title: '一桌热饭', on: 'ghostship', once: true, text: ['甲板上没有人。舱里一张桌子，三副碗筷，饭还冒着气，汤里飘着葱花。', '第四把椅子拉开了一半。'], choices: [
    c('坐下吃', o('你吃了一碗，又添一碗。没人出来，但汤见底的时候，身后有谁很轻地笑了一声。', { buff: { name: '有人留饭', min: 30, mods: { lineHp: { add: 8 }, posture: { mul: 1.05 } } }, xp: 3, flags: { enc_ghost: 1 } })),
    c('把自己的鱼添上一碟', o('你走出舱门再回头，桌上只剩空碗，鱼骨摆得很整齐，旁边压着饭钱。', { coin: 4, xp: 4, flags: { enc_ghost: 1 } })),
    c('把椅子推回去，告辞', o('椅子在你身后又自己拉开了一半。人家请客，向来不勉强。', { xp: 3 })) ] },
  { id: 'g_log', title: '航海日志', on: 'ghostship', once: true, text: ['日志摊在桌上，墨迹新鲜。最后一行写着今天的日期：', '「雾。遇一小船，船上一人，正在读这一行。」'], choices: [
    c('往前翻', o('前面三百多页都是同一句「今日无风」。翻到第一页：「出海，天晴，都很高兴。」', { xp: 5, hours: 1 })),
    c('在底下续一行', o('你写：「来客甚好，走时带走了一阵风。」合上本子，帆忽然动了。', { xp: 4, weather: { id: 'clear', sec: 60 } })) ] },
  { id: 'g_key', title: '船长室', on: 'ghostship', w: 8, once: true, need: [{ flag: 'enc_key' }], text: ['船长室的锁眼，比针还细。', '你摸了摸口袋，那把什么也打不开的钥匙正在发热。'], choices: [
    c('打开', o('屋里只有一只箱子，挂着一把锁。箱子上贴着字条：「钥匙在七把锁里面，我怕自己忍不住。」里面是船长攒的，给水手们的工钱，一份没少。', { coin: 9, pearl: 2, xp: 5 })),
    c('把钥匙从门缝塞进去', o('屋里传来脚步声，停在门后。过了很久，有人说：「谢谢。我找了它……今年是哪年？」', { pearl: 2, xp: 8 })) ] },
  { id: 'g_watch', title: '代一班', on: 'ghostship', w: 5, once: true, need: [{ flag: 'enc_ghost', days: 2 }], text: ['舵轮上挂着块木牌：「累了，谁路过帮忙看一会儿。往北就行。」'], choices: [
    c('替他掌一会儿舵', o('你站了三个钟头。星星在桅杆间一格一格地走，谁也没有来催。换班的时候，手里多了一小块旧银子，还是热的。', { hours: 3, coin: 7, xp: 6 })),
    c('把木牌翻到背面', o('背面写着：「不用了？那也谢谢。」你又翻回来，还是站了一会儿。', { hours: 1, xp: 4 })) ] },
  { id: 'g_dance', title: '甲板上的琴', on: 'ghostship', regions: ['chenzhou', 'leize', 'beiming'], text: ['一把胡琴自己在拉，拉的是喜事的调子。甲板上有很多脚步声，没有脚。'], choices: [
    c('用弦跟一段', o('一曲终了，四下里响起掌声，稀稀拉拉，然后越来越多。', { xp: 5, boost: { mul: { spirit: 3, abyss: 2 }, sec: 300 } })),
    c('站在边上打拍子', o('有只冰凉的小手塞给你一块喜糖。糖纸上的日子，是一百年前。', { xp: 5 })) ] },

  // ───── 坠星 ─────
  { id: 's_iron', title: '还烫的星', on: 'meteor', gap: 4, text: ['水底下有一团光，咕嘟咕嘟冒泡。捞网伸下去，网先着了。'], choices: [
    c('等它凉', o('等了两个钟头，星星从白变红，从红变黑，最后像一块不起眼的铁。敲一下，余音很长。', { hours: 2, mats: { iron: 6, 'core:@': 2 }, xp: 2 })),
    c('趁热捞', o('烫掉两根眉毛，值。这块铁还记得自己会飞。', { mats: { iron: 4, 'core:@': 1 }, buff: { name: '星火', min: 15, mods: { power: { mul: 1.06 }, resHeat: { add: 0.1 } } } })),
    c('对着它许个愿', o('星星在水里亮了一下，像在说：掉都掉下来了，你还让我加班。', { xp: 3, buff: { name: '许过愿', min: 30, mods: { luck: { mul: 1.1 } } } })) ] },
  { id: 's_egg', title: '壳里有动静', on: 'meteor', once: true, lv: 16, text: ['不是石头，是一枚蛋。隔着壳能看见里面有条小鱼，身上带着星点，正拿头撞壳。'], choices: [
    c('帮它敲一道缝', o('它钻出来，绕着你的手指游了三圈，水里留下三道亮痕，然后头也不回地往天上游去了。', { xp: 8, boost: { mul: { spirit: 4 }, sec: 360 } })),
    c('守到它自己出来', o('天快亮时壳才破。它看见的第一个东西是你，愣了半天，叫了一声，听着像「哦」。', { hours: 4, xp: 9, pearl: 1 })) ] },
  { id: 's_seven', title: '数星星的人', on: 'meteor', once: true, regions: ['liuli'], text: ['小筏子上坐着个姑娘，仰着头，手里攥着六颗小石子。', '「第六颗了。」她说，「掉第七颗的地方，底下有条鱼，会替人保管愿望。」'], choices: [
    c('陪她数第七颗', o('等了很久。第七颗掉下来的时候，她指给你看，自己却没有划过去。「我的愿望还没想好。你先去。」', { hours: 2, reveal: true, xp: 5 })),
    c('把刚捞的这颗送给她', o('她把石子一颗颗排好，正好七颗。「那我不用等了。」她在你海图上点了一个点。', { reveal: true, xp: 7 })) ] },

  // ───── 行船途中 ─────
  { id: 'e_han', title: '你来晚了', on: 'sea', gap: 6, not: ['tianhai'], text: ['前面一条旧船，一个人，正在收竿。寒江看了你一眼，往旁边让了让。', '「你来晚了。」他说。'], choices: [
    c('「还有吗？」', o('他想了想，把自己刚坐热的位置指给你，划走了。', { boost: { mul: { '*': 1.35, hunter: 1.5 }, sec: 260 } })),
    c('扔给他一个馒头', o('他接住，掰了一半扔回来。两条船就着海风吃完，谁也没说谢。', { xp: 4, buff: { name: '半个馒头', min: 15, mods: { lineHp: { add: 4 }, window: { mul: 1.03 } } } })),
    c('比一竿', o('「行。」他把帽檐压低。水里忽然就有了动静，像是专门给你们留的。', { fight: { tier: 1, mood: 'ao' }, xp: 2 })) ] },
  { id: 'e_granny', title: '搭船的老太太', on: 'sea', once: true, regions: ['qianyu'], until: 'giant_fuyu', text: ['一位老太太站在礁石上朝你招手，要去负屿看老姐妹。', '「昨天那岛还在东边，」她系紧包袱，「今天又跑西边去了。年纪大了，不安分。」'], choices: [
    c('送她过去', o('你按海图划，岛不在。按她指的划，岛在。她下船时拍拍地面：「别动啊，等我住完这几天。」', { hours: 1, xp: 5, flags: { enc_granny: 1 } })),
    c('问她说的是岛还是人', o('「都一样。」她说，「在一个地方待久了，都得翻个身。」', { xp: 4, flags: { enc_granny: 1 } })) ] },
  { id: 'e_ducks', title: '木鸭子', on: 'sea', once: true, not: ['beiming', 'tianhai'], text: ['一百只木鸭子排着队从你船头漂过去，漆色鲜亮，神情坚定，好像知道要去哪儿。'], choices: [
    c('数一数', o('九十九只。你又数一遍，九十九只。第一百只在你船舱里，不知道什么时候上来的。', { xp: 4, mats: { wood: 3 } })),
    c('跟着它们', o('鸭子们在一处回水停下，围着一只木箱转圈，像在等大人来。', { spawn: 'crate', xp: 2 })) ] },
  { id: 'e_cat', title: '同行', on: 'sea', gap: 9, not: ['tianhai'], text: ['一截浮木上坐着一只花猫，尾巴垂在水里，尾巴尖一动一动。', '「看什么看，」它说，「没见过钓鱼的？」'], choices: [
    c('分它一点饵', o('「外行才用饵。」它还是收下了，回赠一条建议：天要变的时候，鱼先知道，猫第二，人不算。', { xp: 4, boost: { mul: { silver: 2 }, sec: 240 } })),
    c('问它认不认识胖橘', o('「我表哥。他小时候叫小橘。」它压低声音报了个价，「这个消息，你拿回去能砍他两成。」', { buff: { name: '胖橘的小名', min: 25, mods: { coin: { mul: 1.1 } } } })) ] },
  { id: 'e_hat', title: '斗笠飞了', on: 'sea', once: true, weathers: ['cloudy', 'rain', 'storm', 'clear'], text: ['一阵风把斗笠掀了起来，贴着浪尖一跳一跳地跑，像是早就想走了。'], choices: [
    c('追', o('追出半里地，它往水里一钻，不见了。水面上浮起一圈气泡，像笑。', { flags: { enc_hat: 1 }, xp: 2 })),
    c('挥挥手', o('跟了你这么久，也该出去见见世面。', { flags: { enc_hat: 1 }, xp: 3 })) ] },
  { id: 'e_lamp', title: '灯语', on: 'sea', once: true, regions: ['chenzhou'], slots: ['night', 'dusk'], text: ['远处那盏灯朝你一明一暗，有长有短，是灯语。', '你数了三遍也没看懂。看着像有人在敲门。'], choices: [
    c('照样学着闪一遍', o('灯停了一会儿，忽然亮了好多。它又打了一遍，这回很慢，像怕你跟不上。', { xp: 5, flags: { enc_lamp: 1 } })),
    c('掉头', o('你划出很远才敢回头。那盏灯没有追，只是把光调暗了些，像人垂下眼睛。', { xp: 4, flags: { enc_lamp: 1 }, boost: { mul: { abyss: 2.5 }, sec: 300 } })) ] },
  { id: 'e_breath', title: '岛的鼾声', on: 'sea', once: true, regions: ['qingluo'], slots: ['night'], text: ['夜里停船，把耳朵贴在船板上，能听见归岛那边传来很慢的声音，一涨，一落，隔得很匀。', '沈灯说是潮水。可潮水不打鼾。'], choices: [
    c('数一数间隔', o('九百三十七下心跳一次。你记在本子上，第二天去问沈灯，他说：「嗯，比上个月慢了些。」然后就不肯说了。', { xp: 5, flags: { enc_breath: 1 } })),
    c('跟着它呼吸', o('你就这么睡着了。醒来时船漂了一点，朝北。', { hours: 5, xp: 4, flags: { enc_breath: 1 }, buff: { name: '睡得很好', min: 25, mods: { jinGain: { mul: 1.06 }, lineHp: { add: 4 } } } })) ] },
  { id: 'e_rain', title: '下鱼了', on: 'sea', gap: 7, weathers: ['storm', 'rain'], not: ['beiming'], text: ['有什么东西砸在船板上，啪。又一下，啪。你抬头，被一条小鱼正中脑门。', '龙卷在别处吸了一肚子鱼，走到这儿，忍不住了。'], choices: [
    c('张开帆接', o('接了小半舱，帆上全是鳞，太阳一照像披了甲。', { coin: 4, bait: { tag: 'fish', n: 6 } })),
    c('顶着锅盖看热闹', o('鱼们落水之后都愣了一会儿，然后互相打听这是哪儿。', { xp: 3, boost: { mul: { silver: 2.2, hunter: 1.6 }, sec: 300 } })) ] },
  { id: 'e_shout', title: '冻住的一声喊', on: 'sea', once: true, regions: ['shuangmen'], text: ['冰里冻着一声喊。暖屋的老人说过，有的年头冷得太急，话出口就冻住了，得化了才听得见。', '你凿下来一块，沉甸甸的。'], choices: [
    c('放在炉边慢慢化', o('化到半夜，舱里忽然响起一个很年轻的声音：「——有人吗！」你脱口而出：「有！」水就干了。', { hours: 3, xp: 8, flags: { enc_shout: 1 } })),
    c('捂在怀里化', o('你的心口听见的，比耳朵早。那人喊的是一个名字，不是求救。', { xp: 8, flags: { enc_shout: 1 }, buff: { name: '有人喊过', min: 25, mods: { resCold: { add: 0.1 }, lineHp: { add: 5 } } } })) ] },
  { id: 'e_bath', title: '海上澡堂', on: 'sea', gap: 9, regions: ['chijiao'], text: ['一片海水冒着热气，里面泡着三个铁匠和一只猪，头上都顶着毛巾。', '「下来啊！」其中一个喊，「刚好！再过去一丈就熟了！」'], choices: [
    c('下去泡', o('骨头一节一节地松开。猪往旁边让了让，很有礼貌。', { hours: 1, buff: { name: '泡开了', min: 30, mods: { resHeat: { add: 0.12 }, reel: { mul: 1.04 } } } })),
    c('借地方煮一锅鱼汤', o('五个人（算上猪）分一锅。铁匠们过意不去，往你船上扔了几块铁。', { mats: { iron: 5 }, xp: 2 })) ] },
  { id: 'e_bird', title: '劈过七次的鸟', on: 'sea', once: true, regions: ['leize'], text: ['一只羽毛全炸开的鸟落在你桅杆上，浑身冒烟，还在打嗝。每打一个嗝，尾巴尖就冒一颗火星。'], choices: [
    c('让它歇着', o('它歇了一夜。之后好几次，雷明明是冲你来的，拐了个弯，劈它去了。它看起来习惯了。', { buff: { name: '避雷鸟', min: 45, mods: { resShock: { add: 0.18 } } }, xp: 3 })),
    c('给它喂点水', o('呲的一声。它舒服地叹了口气，抖下来几根羽毛，捏在手里还麻。', { mats: { silk: 3, 'core:@': 1 }, xp: 3 })) ] },
  { id: 'e_mirror', title: '慢半拍的倒影', on: 'sea', once: true, regions: ['beiming'], text: ['水面黑得像镜子。你停了桨，倒影里的那条船又往前滑了一段才停。', '船上那个人回过头，在找你。'], choices: [
    c('朝他挥手', o('他也挥了。这回是同时的。', { xp: 8, flags: { enc_reflect: 1 } })),
    c('等他划回来', o('他一桨一桨划回你脚底下，坐好，摆成你的姿势。你们都假装什么也没发生。', { xp: 8, flags: { enc_reflect: 1 }, buff: { name: '两个人划', min: 30, mods: { control: { mul: 1.08 }, reel: { mul: 1.05 } } } })) ] },
  { id: 'e_cloud', title: '搁浅的云', on: 'sea', once: true, regions: ['tianhai'], text: ['一小朵云搁在你船头，瘪瘪的，喘着气，像是跑得太急掉了队。'], choices: [
    c('推它一把', o('推上去，掉下来，再推，再掉。第四回它借着你的手一蹬，追大部队去了，顺便给你下了一小场雨，算是谢礼。', { xp: 7, boost: { mul: { '*': 1.4 }, sec: 300 } })),
    c('装一罐留着', o('打开罐子就是一个阴天，很适合睡午觉。', { hours: 2, xp: 5, buff: { name: '一罐阴天', min: 30, mods: { cdr: { mul: 1.05 } } } })) ] },
  { id: 'e_wager', title: '猜鱼', on: 'sea', gap: 8, not: ['beiming', 'tianhai'], text: ['邻船的汉子举着一只盖布的桶：「猜猜里头几条鱼？猜中归你，猜错请我喝酒。」桶里水声很乱。'], choices: [
    n('「三条。」', { coin: 1 }, o('掀开，三条。汉子把桶递过来，连桶都不要了，走得很快。怕你再猜。', { coin: 4 }, 2), o('掀开，两条，还有一只螃蟹。你们就螃蟹算不算鱼吵了一路，最后酒是一起喝的。', { coin: -1, xp: 4 }, 3)),
    c('「没有鱼。你在用手搅。」', o('他把手从布底下抽出来，笑得很不好意思。「这片海都给你猜走了。」他给你指了个好地方。', { xp: 3, boost: { mul: { '*': 1.3 }, sec: 260 } })) ] },
  { id: 'e_ring', title: '海面上的门', on: 'sea', once: true, lv: 20, not: ['tianhai'], text: ['一扇门立在水上，没有墙，没有屋，门环是铜的，擦得很亮。门缝里透出一线灯光。'], choices: [
    c('敲门', o('「谁呀？」里面问。你说路过。「哦，路过的都从旁边走。」想想也对。', { xp: 5 })),
    c('从旁边绕过去', o('绕到门后，还是一扇门。门上贴着张纸：「往前走，别回头看是不是同一扇。」', { xp: 5, reveal: true })),
    c('把门关严实', o('灯光灭了。门里有人小声说：「终于有人随手关门了。」', { pearl: 1, xp: 3 })) ] },
];
export const ENCOUNTER_MAP: Map<string, Encounter> = new Map(ENCOUNTERS.map((e) => [e.id, e]));

/** 没有合适的奇遇时，瓶子与箱子里的寻常东西。文字随口一句，东西看缘分 */
export const TRINKETS: Record<'bottle' | 'crate', EncOut[]> = {
  bottle: [
    o('瓶里一张纸：「今天也没有鱼。」背面：「你呢？」', { xp: 1 }), o('一张药方，治晕船。最后一味是「上岸」。', { xp: 1 }), o('空瓶，但瓶底粘着一枚铜钱，不知谁付的船费。', { coin: 1 }), o('「如果你捡到这个，说明它没沉。实验成功。」', { xp: 1 }), o('一截红线，系得很牢，另一头是断的。', { mats: { silk: 1 } }),
    o('半瓶酒，标签上写着「给海」。你又倒回去半口。', { xp: 1.5 }), o('一条干虾，和一句「就剩这个了」。', { bait: { tag: 'shrimp', n: 3 } }), o('三颗瓜子，两颗是空的。', { bait: { tag: 'plant', n: 3 } }), o('「收信人：随便谁。内容：没事，就是想写。」', { xp: 1.5 }), o('一张欠条，欠的是「一个道理」。', { xp: 1 }),
    o('一缕头发、一片贝壳，没有字。你把它重新塞好，放回去了。', { xp: 2 }), o('瓶里是另一个更小的瓶子，更小的瓶子里是一只蚂蚁，它看起来已经走了很远。', { xp: 1.5 }), o('「往北。」就两个字。墨色很淡，纸很旧。', { xp: 1.5 }), o('一张画，画的是你现在这条船，画得不太像，但船上的人在笑。', { xp: 2 }),
  ],
  crate: [
    o('一箱木料，泡过水，更结实了。', { mats: { wood: 3 } }), o('一箱铁钉，锈了一半，另一半正在努力。', { mats: { iron: 3 } }), o('半箱丝线，颜色都染花了，倒是省得挑。', { mats: { silk: 2 } }), o('一箱锅。没有锅盖。不知道谁那儿有一箱锅盖。', { coin: 1.5 }), o('一箱锅盖。你想起了什么，但那箱锅已经卖了。', { coin: 1.5 }),
    o('密封极好的一箱……砖。压舱用的，压得很称职。', { mats: { wood: 1, iron: 1 } }), o('一箱鱼饵，主人显然比你乐观。', { bait: { tag: '*', n: 5 } }), o('打开是一箱空气，还是温的。', { xp: 1 }), o('满满一箱左手手套。右撇子的人看了心里不是滋味。', { coin: 1, mats: { silk: 1 } }), o('一箱算盘，珠子随浪自己打，算出来的数每次都一样。', { coin: 2 }),
    o('一箱茶叶，泡海水泡了三个月，喝一口，精神到第二天。', { buff: { name: '海水茶', min: 10, mods: { cdr: { mul: 1.04 } } } }), o('空箱，箱底刻着「正」字，刻了十七个。', { mats: { wood: 2 } }), o('一箱蜡烛，每根都点过一次就吹灭了。像是练习许愿。', { coin: 1.5, xp: 1 }), o('箱里住着一窝螃蟹。它们举起钳子，你举起双手。', { bait: { tag: 'shrimp', n: 4 } }), o('一箱罗盘，指什么方向的都有。你挑了一个跟你想法一致的。', { coin: 2 }),
  ],
};
