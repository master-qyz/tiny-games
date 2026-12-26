// 人物。face 的词汇表（界面画头像、陆地捏小人共用）：
//  hat：douli 斗笠 / toujin 头巾 / zhanmao 毡帽 / guanmao 方巾 / maomao 皮帽 / caomao 草帽 / dengmao 灯帽 / huaguan 花冠
//  hair：bun 发髻 / short 短 / long 长 / bald 秃 / twin 双髻 / spiky 炸开 / braid 辫子 / messy 乱 / topknot 冲天辫
//  extra：beard 长须 / goatee 山羊胡 / stubble 胡茬 / brows 白长眉 / glasses 单片镜 / scar 疤 / pipe 烟斗 / apron 围裙 / lantern 提灯 / hammer 锤 / book 书 / ruler 尺 / basket 篮 / scarf 围巾
//         eyepatch 眼罩 / gloves 手套 / ropebelt 绳腰带 / rosy 红脸 / freckles 雀斑 / closed 闭眼 / broom 扫帚 / horn 骨号 / abacus 算盘 / quilt 被子 / firefly 萤火 / rod 竿 / shellear 贝壳耳坠 / tooth 缺门牙 / big 大块头
//  猫：hair 写花色 orange tabby black gray white siam calico，extra 可加 fat eyepatch puffed longfur sleepy earnotch
import type { NpcDef } from './quests/types';
const N: NpcDef[] = [
  // ───────── 归岛 ─────────
  { id: 'halvard', name: 'Halvard', title: '守灯人', home: { region: 'sunny', harbor: 'home' }, face: { skin: '#b98a64', hair: 'short', hairColor: '#c9c6bd', cloth: '#3c4650', age: 'old', extra: ['stubble', 'lantern', 'ruler'] }, color: '#5b6b78',
    idle: ['灯亮着。', '吃了没。', '风转了。', '嗯。', '早点回。', '……', '灯不能灭。有人没回来。'],
    idleBy: [
      { chapter: 1, lines: ['夜里那边也有盏灯。打一句，回一句。', '二寸。', '青的那只碗别动。'] },
      { chapter: 2, lines: ['竿影长了。别跟人说。', '那边的同行，昨晚话多。答了我两句。'] },
      { chapter: 3, lines: ['热水不用烧了？……你不懂，当我没说。', '她走之前，托我一件事。就一件。'] },
      { chapter: 4, lines: ['雾里亮的，不一定是灯。灯灭了的，不一定没人。', '遮得快是短，遮得慢是长。会了？'] },
      { chapter: 5, lines: ['昨晚同行说：早。我也说：早。', '这几天，白天短了。', '雷响得远，灯照样亮着。'] },
      { chapter: 6, lines: ['她哼歌，隔三条巷子都知道是她。', '那人掌心的印子，左手还是右手？……瘦吗。'] },
      { chapter: 7, lines: ['下雪了。落地就没。你别跟小螺解释。', '灯油要冻。灯不会。'] },
      { flag: 'hj_home', lines: ['他吃三碗。', '灯可以晚点点了。……还是早点点吧。', '碗用上了。'] },
      { chapter: 9, lines: ['这儿没有海雾。灯照得很远。', '同行也上来了。就在那边。看。'] }, { flag: 'seed_home', lines: ['零寸。', '土鼓了一点。你别踩。'] }] },
  { id: 'juno', name: 'Juno', title: '斫琴师', home: { region: 'sunny', harbor: 'home' }, moves: [{ flag: 'ch6 !ch7', region: 'neon', harbor: 'allnight' }], panels: ['gear', 'forge', 'school'], face: { skin: '#e0b48c', hair: 'bun', hairColor: '#241d1a', cloth: '#7a3b3b', age: 'mid', extra: ['apron', 'shellear'] }, color: '#a8483f',
    idle: ['你脚步声重，昨晚又没睡好。', '竿是木头，弦是丝，响的是你。', '别问我哪根最好。问哪根最像你。', '摸可以，弹也可以，叹气不行，琴会学。', '调弦要松一点再上去。人也是。', '这张琴我没给别人试过。……它会咬人。', '你外婆喊你吃饭，弦上弹三下，全村都知道开饭了。'],
    idleBy: [
      { chapter: 1, lines: ['接好了。有个疙瘩，别去抠。', '你弹宫，墙上那张琴也响。同一块木头斫的，隔着墙也认得。'] },
      { chapter: 2, lines: ['竹子做竿梢？弯的好。直的没脾气。', '昨夜你的弦自己响了三下。我当是老鼠。'] },
      { chapter: 3, lines: ['没倒刺的钩，谁会要这种东西。……给我看看。', '又响了三下。这岛上老鼠还挺有节拍。'] },
      { chapter: 4, lines: ['回音是越来越小的。你这个不是。', '老沈夜里跟那边的灯聊天。聊得比跟我们多。'] },
      { chapter: 5, lines: ['老沈说他那位同行是条鱼。他说这话时还挺高兴。', '雷声是最难斫的音。它不肯停在一个地方。'] },
      { flag: 'ch6 !ch7', lines: ['水面这么平，像一张没上弦的琴。', '嘘。让我再听听。', '我也会晕船。别告诉鲁大脚。'] },
      { chapter: 7, lines: ['那支曲子，正着弹是哄人睡的。倒着弹呢？', '走调走在哪儿，我都记下来了。改正了反而不像。'] },
      { chapter: 8, lines: ['那支曲子倒着哼，我练了三天。鲁大脚听一遍就会了，会得跟谁都不一样。', '弦我调好了。别老去碰它。'] },
      { chapter: 9, lines: ['云里的音飘。得往低了调。', '她弹三下，你回三下。你俩可真省话。'] }] },
  { id: 'tunde', name: 'Tunde', title: '船匠', home: { region: 'sunny', harbor: 'home' }, panels: ['ship'], face: { skin: '#a8714a', hat: 'toujin', hair: 'short', hairColor: '#2a2320', cloth: '#6b5a3a', age: 'mid', extra: ['beard', 'hammer', 'rosy', 'big'] }, color: '#b0722e',
    idle: ['船名是船的脸面！你看我这脸面！', '木头会说话！它说它想喝桐油！', '别踩那块板！那块板叫阿福！', '我嗓门大？那是你耳朵小！', '漏水不怕！怕的是不漏了，那说明满了！', '脚大站得稳！我娘说的！她脚也大！'],
    idleBy: [
      { chapter: 1, lines: ['这岛上的老房子，墙一尺半厚，屋顶陡得站不住鸟。祖上大概怕冷！', '一号去哪儿了？……一号在休息。在水底下休息。'] },
      { chapter: 2, lines: ['竹筏？竹筏也叫船？……人家不漏是吧，行。', '码头又高了一寸。木头嘛。'] },
      { chapter: 3, lines: ['「大富大贵大脚」！喊出来！再大声点！', '这几天早晨有点凉。谁把海换了？'] },
      { chapter: 4, lines: ['沉舟海？那些船都是没有名字才沉的！', '井水有点咸！那说明咱们岛离海近！'] },
      { chapter: 5, lines: ['风吹屁股凉不凉？凉就对了！', '那场风暴那夜我在修船坞的顶。修好了，天就亮了，人都热醒了。'] },
      { chapter: 6, lines: ['桩子？什么桩子？今天天气真好！', '你外婆唱歌，鱼都翻白眼。我说的是夸她！'] },
      { chapter: 7, lines: ['棉袄！祖传的！别问了！', '雪落下来就没了？说明咱们岛有福气！别往下想！'] },
      { chapter: 8, lines: ['桌子我都钉在地上了！碗也钉了！……碗好像不该钉。', '现在走路都轻了。怕踩疼人家。'] },
      { chapter: 9, lines: ['天上造船！刨花往上飘！扫都不用扫！', '我现在给云起名字。那朵叫大脚。那朵也叫大脚。'] }] },
  { id: 'biscuit', name: 'Biscuit', title: '鱼市老板', home: { region: 'sunny', harbor: 'home' }, panels: ['fishshop'], face: { cat: true, hair: 'orange', cloth: '#d9822b', age: 'mid', extra: ['fat', 'abacus'] }, color: '#e08a2e',
    idle: ['不还价。', '看什么。', '（它在舔爪子。舔完了，忘了要说什么。）', '那条眼睛不亮。扣一文。', '摸可以。一文一下。', '我记着呢。都记着呢。', '（它盯着你身后的墙。墙上什么也没有。）', '下水？你先下。'],
    idleBy: [
      { chapter: 1, lines: ['三文。这叫行情。', '赊账？账本第一页那位也说很快还。'] },
      { chapter: 2, lines: ['千屿的分号是竹节管。它心软，别学它。', '太阳偏了。我的垫子得挪一挪。'] },
      { chapter: 3, lines: ['煤球寄来的账全是黑的。', '（它把耳朵贴在地上，听了一会儿，又坐好了。）'] },
      { chapter: 4, lines: ['铁锚说它那边有鱼会骗人。鱼哪有不骗人的。', '从前一到饭点，弦就响三下。现在没人喊，我自己来。'] },
      { chapter: 5, lines: ['炸毛的账，字都是抖的。', '第一页那笔账？没到期。'] },
      { chapter: 6, lines: ['太阳下山早了。生意还得做。', '（它坐在栈桥尽头，看着水。看了一下午。）'] },
      { chapter: 7, lines: ['冷。你过来点。不是要你抱。你挡风。', '雪？白的脏东西。'] },
      { chapter: 8, lines: ['底下是什么？我第一天就闻出来了。你们人的鼻子，摆设。', '下水做什么。我怕我忍不住。'] },
      { flag: 'debt_paid', lines: ['账平了。睡会儿。', '云底下的鱼，跑得慢。……路过，我只是路过。', '第一页空出来了。你要不要赊点什么。'] },
      { flag: 'coat', lines: ['看什么。天凉。替别人试的。', '橘色怎么了。橘色耐脏。'] },
      ] },
  { id: 'quill', name: 'Dr. Quill', title: '游学的老头', home: { region: 'sunny', harbor: 'home' },
    moves: [{ flag: 'ch2', region: 'stacks', harbor: 'treetop' }, { flag: 'ch3', region: 'ember', harbor: 'forgetown' }, { flag: 'ch4', region: 'rustwater', harbor: 'scrapharbor' }, { flag: 'ch5', region: 'voltage', harbor: 'conductor' }, { flag: 'ch6', region: 'neon', harbor: 'allnight' }, { flag: 'ch7', region: 'aurora', harbor: 'warmup' }, { flag: 'ch8', region: 'sunny', harbor: 'home' }],
    panels: ['dex'], face: { skin: '#d9b593', hat: 'guanmao', hair: 'long', hairColor: '#e6e4de', cloth: '#5d6d5a', age: 'old', extra: ['goatee', 'brows', 'book'] }, color: '#6d8264',
    idle: ['子非鱼。', '你说不是？你怎么知道我不是那个意思。', '书上没有的，不一定没有。书上有的，不一定有。', '我不是走错路，我是走了另一条路。', '抬杠好啊。杠抬高了，才看得远。', '这顿你请？不请也行，那就是你欠我一个道理。'],
    idleBy: [
      { chapter: 1, lines: ['我在找一条鱼。大的。多大？这么说吧，你问错单位了。', '归岛清静，鱼也多，就是地有点软。年纪大了，腿的事。'] },
      { chapter: 2, lines: ['岛在鱼背上……天下哪有第二处这么巧的事。', '三文钱的事，不提了。'] },
      { chapter: 3, lines: ['山有呼吸，你信不信？我蹲在山脚下等了三天，它也不理我。', '热的地方待久了，会以为天下都是热的。'] },
      { chapter: 4, lines: ['影子边上还有一圈淡影子。它问影子：你怎么老跟着别人走？', '真的灯不怕你多看两眼。'] },
      { chapter: 5, lines: ['它就一条腿，照样满海蹦。你两条腿，站着干嘛。', '风大不大，要看你想飞多高。'] },
      { chapter: 6, lines: ['昨夜梦见自己是条鱼。醒了，床是湿的。……屋顶漏。', '拍拍这根弦，隔壁那根也动。书上叫：鼓宫宫动。'] },
      { chapter: 7, lines: ['夏天的虫子没见过冰，你不能怪它不信。', '那张海图上的岛，也叫归岛。嘿，巧。……是挺巧的。'] },
      { chapter: 8, lines: ['你先别跟我说话。我在跟自己抬杠。……输了。', '我现在走路都脱鞋。'] },
      { chapter: 9, lines: ['往下看，也是一片蓝。原来它往下看我们，也是这样。', '小螺说我画的鳞片像瓦。瓦就瓦吧。'] }, { flag: 'named_open', lines: ['见着几条有名字的了？别告诉我，我自己翻。', '我给茶碗也起了个名字。它不答应。'] }, { flag: 'letter_read', lines: ['三寸。它想回我的，就是三寸。', '信还是没拆。知道写的是什么，就不用拆了。'] }, { flag: 'book_last', lines: ['最后一页，我隔三天看一回。没改。', '有人问我这书写的是真的假的。我说，你去钓。'] }] },
  { id: 'pip', name: 'Pip', title: '画图鉴的孩子', home: { region: 'sunny', harbor: 'home' }, face: { skin: '#e3b48a', hat: 'caomao', hair: 'topknot', hairColor: '#2b211c', cloth: '#e2b84a', age: 'child', extra: ['freckles', 'book', 'tooth'] }, color: '#e6b93f',
    idle: ['喂，你蹲下来一点。', '这条我见过！它冲我眨眼了！', '全是错的也得有人画啊。', '我今天掉了一颗牙。给鱼了。', '你说鱼睡觉的时候，梦见的是岸上吗？', '大人说话说一半，就去看脚底下。你发现没有。'],
    idleBy: [
      { chapter: 1, lines: ['第一页你看了没有？没有。你们都不看第一页。', '我画的吞舟像不像？他们说嘴太大了。'] },
      { chapter: 2, lines: ['岛有脚！我画过！你们怎么都不信！', '下一页是会喘气的山。他们又说我错了。'] },
      { chapter: 3, lines: ['山是不是会喘气！是不是！', '灯塔有牙这一页，沈爷爷看了，没说话。'] },
      { chapter: 4, lines: ['灯塔有牙！你去看过没有！', '接下来是龙。很长，要折起来画。'] },
      { chapter: 5, lines: ['龙是桥嘛。这有什么难的。', '咱们岛这几天的影子变长了，我踩起来更方便了。'] },
      { chapter: 6, lines: ['星星会游泳。我画的时候它们还冲我摇尾巴。', '海鸟今年又没走。它们说不用走。'] },
      { chapter: 7, lines: ['我堆的雪人都化了。只有放在板凳上的那个没有。', '冰山有眼睛，两只，一边一只。'] },
      { chapter: 8, lines: ['第一页。我就说这三个字。', '它的尾巴在那边。很远。我画不下，拐了个弯。'] },
      { chapter: 9, lines: ['庄先生今天画了一条鱼，像鞋。', '鸟往南飞了！它们头一回自己飞！'] }, { flag: 'named_open', lines: ['有名字的鱼，你喊它，它会装没听见。', '名字不是我起的。我就是问了它一声。'] }] },
  { id: 'rook', name: 'Rook', title: '独钓客', home: { region: 'sunny', harbor: 'driftwood' },
    moves: [{ flag: 'ch2', region: 'stacks', harbor: 'mossback_isle' }, { flag: 'ch3', region: 'ember', harbor: 'saltpans' }, { flag: 'ch4', region: 'rustwater', harbor: 'anchorpile' }, { flag: 'ch5', gone: true, say: '寒江进了雷泽，一直没靠过岸' }, { flag: 'hj_saved', region: 'voltage', harbor: 'oldcoil' }, { flag: 'ch6', region: 'neon', harbor: 'prismcaves' }, { flag: 'ch7', region: 'aurora', harbor: 'coldbell' }, { flag: 'hj_home', region: 'sunny', harbor: 'home' }],
    face: { skin: '#cfa27c', hat: 'douli', hair: 'long', hairColor: '#16181c', cloth: '#2f3b4c', age: 'young', extra: ['stubble', 'rod', 'scarf'] }, color: '#3d5a7c',
    idle: ['来了。', '这儿钓过了。', '你每晚都回家？', '……', '风要变。', '大的谁都会。', '钓不上来的，才记得住。'],
    idleBy: [
      { chapter: 1, lines: ['哪儿来的？……哦。走了。', '前面是千屿。我去过了。'] },
      { chapter: 2, lines: ['这岛站着不踏实。你没觉得？', '你又回去睡觉了。所以慢。'] },
      { chapter: 3, lines: ['山憋气，人也憋气。都不好受。', '我？没有港。'] },
      { chapter: 4, lines: ['有一年雾里有第二盏灯，很远，一明一暗，打的是我家的灯语。', '追了一夜。没追上。'] },
      { flag: 'hj_saved', lines: ['船没了。十三娘借我一条破的。够用。', '手不攥着东西，不习惯。'] },
      { chapter: 6, lines: ['松开也有松开的钓法。以前不知道。', '这儿没有白天。适合我。'] },
      { chapter: 7, lines: ['再往北就没有了。', '冷才好。冷了，什么都不化。'] },
      { flag: 'hj_home', lines: ['青碗是我七岁那年磕的。', '他夜里起来三回，看我在不在。', '今天不出门。……明天也不一定。', '你先走。我吃完再来。'] },
      { chapter: 9, lines: ['慢一点。前面又没人等着抢。', '我跟他学打灯语。小时候学过。都忘了。'] }, { flag: 'post_home', lines: ['他又量了一回。我说我不长了。他说站直。', '桩子上躺着的那道是胖橘。它不承认。'] }, { flag: 'mooring', lines: ['现在出门，我跟他说哪天回。', '浮桩上有个新扣。不是我打的。'] }] },
  { id: 'nana', name: 'Nana Jo', title: '林晚舟', voice: true, home: { region: 'skysea', harbor: 'home_s' }, face: { skin: '#d8ab82', hat: 'douli', hair: 'bun', hairColor: '#dcd8d0', cloth: '#2f6f73', age: 'old', extra: ['rosy', 'rod', 'ropebelt'] }, color: '#2f7f80',
    idle: ['吃饭了。', '别攥那么紧。', '风大就慢点，慢又不丢人。', '咸了淡了，都是一顿。', '往前走，我看着呢。', '哼得不好？那是你没听惯。'] },

  // ───────── 青螺湾 ─────────
  { id: 'rosa', name: 'Rosa', title: '螺托村卖鱼干的', home: { region: 'sunny', harbor: 'driftwood' }, panels: ['board'], face: { skin: '#c98f66', hat: 'toujin', hair: 'bun', hairColor: '#4a382e', cloth: '#b5533c', age: 'mid', extra: ['apron', 'basket', 'rosy'] }, color: '#c2603f',
    idle: ['吃鱼干不？不吃也拿着。', '我家老田啊，今天又是满载。他自己说的。', '你瘦了。哪有人天天在海上还瘦的。', '昨天的鱼干，你尝，像不像今天的？', '你外婆走的时候，问我要过三斤鱼干。说路上长。', '我不爱管闲事。你坐，我跟你说说闲事。'],
    idleBy: [{ flag: 'lord_gulliver', lines: ['十一条船，回来了六条！我三叔公那条也在！', '老田夜里睡得踏实了。呼噜也踏实了。'] }, { flag: 'lt_done', lines: ['他今天空着手回来的。我高兴得多煮了一碗饭。', '身上总算有鱼腥味了。'] }, { flag: 'three_pages', lines: ['三页都贴着呢。灶台快贴不下了。', '信上问我吃鱼干不吃。……我卖鱼干的。'] }] },
  { id: 'gus', name: 'Old Gus', title: '每天出海的人', home: { region: 'sunny', harbor: 'driftwood' }, moves: [{ flag: 'sky_open lt_done', region: 'skysea', harbor: 'home_s' }], face: { skin: '#a87850', hat: 'caomao', hair: 'short', hairColor: '#5a5048', cloth: '#7d8a5a', age: 'mid', extra: ['stubble', 'basket'] }, color: '#83905c',
    idle: ['今天？今天浪大。……浪不大？那今天头疼。', '我去过很远的地方。最远到过白沙洲。', '小声点。她耳朵灵。', '鱼嘛，早上有，晚上也有，不急。', '你那条船，坐着会晃吗？', '我不是怕。我是在等合适的天气。等了十二年。'],
    idleBy: [{ flag: 'lt_done', lines: ['我今天到了花礁园！来回！', '空手怎么了。空手也是出过海的手。'] }, { flag: 'three_pages', lines: ['鲨鱼寄信不要邮钱。就是信有点潮。', '她回信了。也是两个字：吃饭。'] }] },

  // ───────── 千屿 ─────────
  { id: 'tomas', name: 'Tomás', title: '编筏的', home: { region: 'stacks', harbor: 'treetop' }, panels: ['ship'], face: { skin: '#a9784f', hat: 'caomao', hair: 'bald', cloth: '#7f8f4e', age: 'old', extra: ['goatee', 'brows', 'pipe'] }, color: '#8a9a55',
    idle: ['吃了！', '两根一组，三组一排！', '对，今天初几我也不知道！', '不要钱？那怎么行！', '你说慢点！……你说快点！', '竹子空心才浮得起来。人心里别塞太满。'],
    idleBy: [{ flag: 'giant_mossback', lines: ['它走了，我耳朵好像好了一点！……什么？', '拴了四十年的东西，砍起来就三下。'] }, { flag: 'chain_bell', lines: ['昨晚响了！我手听见的！', '它又来看链子！没有！它放心了！'] }] },
  { id: 'wren', name: 'Wren', title: '埠头管账的', home: { region: 'stacks', harbor: 'treetop' }, panels: ['board'], face: { skin: '#e4bd97', hair: 'braid', hairColor: '#231c18', cloth: '#dfe7d8', age: 'young', extra: ['shellear', 'abacus'] }, color: '#7fa886',
    idle: ['隔壁又在刨竹子。刨得跟他人一样，一点不匀。', '雾里走船要唱歌，不然撞上了都不知道跟谁道歉。', '今天埠头在东边。明天再说。', '我嗓子不好，不唱歌。谁说我唱歌了？', '账可以糊涂，人不行。隔壁那个两样都占了。', '荷湾？没去过。夜里黑，谁去那儿。'],
    idleBy: [{ flag: 'gd_done', lines: ['墙是虫蛀的。你别乱讲。', '他白天说话还是不中听。夜里好一点。'] }] },
  { id: 'hollis', name: 'Hollis', title: '撑排的', home: { region: 'stacks', harbor: 'treetop' }, face: { skin: '#b07c52', hat: 'toujin', hair: 'messy', hairColor: '#1f1a17', cloth: '#4f7a8a', age: 'young', extra: ['rosy', 'ropebelt'] }, color: '#4c8296',
    idle: ['隔壁那姑娘，算盘打得跟放炮一样！', '你懂唱歌不？……我随便问问！', '这片水我撑了十年，就没见过两天一样的！', '我嗓门大？你去听听归岛那个造船的！', '夜里？夜里我睡觉！我睡得可早了！', '撑排靠腰！唱歌也靠腰！……我不唱歌！'],
    idleBy: [{ flag: 'gd_done', lines: ['墙没了，风大，凉快！就是凉快！', '她今天跟我说了两句话！没吵架的那种！'] }] },
  { id: 'odile', name: 'Odile', title: '负屿唯一的住户', home: { region: 'stacks', harbor: 'mossback_isle' }, moves: [{ flag: 'giant_mossback', gone: true, say: '婆婆随负屿远游去了，日后再见' }, { flag: 'ch9', region: 'skysea', harbor: 'balcony' }], face: { skin: '#c49a74', hat: 'toujin', hair: 'bun', hairColor: '#e2dfd7', cloth: '#7b6a8c', age: 'old', extra: ['quilt', 'tooth'] }, color: '#8f7da3',
    idle: ['坐。别坐那儿，那儿明天在水里。', '晒被子看的不是天，是它的脸色。', '太阳从哪边出来？那要看它想朝哪边睡。', '我一个人？我哪是一个人。', '那棵歪树？长得没用，谁也不砍它，它就活到现在。', '老了好啊，去哪儿都不用跟人说。'],
    idleBy: [{ chapter: 9, lines: ['被子晒在云上，收回来是甜的。', '你外婆？前几天还来借过酱油。往南去了。', '我寄的那些信你收着没有？邮钱可贵了。'] }, { flag: 'coat', lines: ['它还说是替别的猫试的？我裁的就是它的尺寸。', '被子晒在云上，收回来是甜的。'] }] },

  // ───────── 赤礁 ─────────
  { id: 'freya', name: 'Freya', title: '铁匠', home: { region: 'ember', harbor: 'forgetown' }, panels: ['gear', 'forge'], face: { skin: '#9a6544', hat: 'toujin', hair: 'short', hairColor: '#1d1816', cloth: '#5a3a2e', age: 'mid', extra: ['hammer', 'apron', 'scar', 'gloves'] }, color: '#b2502e',
    idle: ['让开点。火星不长眼。', '铁烧红了才听话。人烧红了就别理他。', '我不会说话。锤子会。', '价钱在墙上。墙在炉子后面。自己看。', '手上的疤？这个是打刀，这个是打锅，这个是打徒弟没打着。', '好钩子，钓上来得干净，放下去也得干净。'],
    idleBy: [{ flag: 'giant_caldera', lines: ['新炉子砌小了一半。够用。', '它喘气匀得很。我夜里跟着它睡，一觉到亮。'] }, { flag: 'good_hook', lines: ['墙上那枚？……还行。', '夸人比打铁费劲。'] }] },
  { id: 'dante', name: 'Dante', title: '铁姑的徒弟', home: { region: 'ember', harbor: 'forgetown' }, face: { skin: '#b57b52', hair: 'spiky', hairColor: '#3a1f16', cloth: '#c4702e', age: 'child', extra: ['gloves', 'freckles', 'hammer'] }, color: '#d9812f',
    idle: ['师父今天说了四句话！比昨天多一句！', '我打的第一枚钩在墙上。那个问号形的。', '眉毛？会长的。', '你闻，铁的味道，跟血一样，跟早饭不一样。', '等我出师了，要打一把没人用得动的锤子。', '师父说我性子急。我说哪有——你快说完了没有！'],
    idleBy: [{ flag: 'giant_caldera', lines: ['师祖的炉子砖，我留了一块。师父也留了一块。她以为我没看见。', '第一枚直的钩！你看！……从这边看是直的！'] }, { flag: 'good_hook', lines: ['师父说还行！还行就是行！', '我又打了一枚没倒刺的！挂都挂不住！'] }] },
  { id: 'salma', name: 'Salma', title: '晒盐的', home: { region: 'ember', harbor: 'saltpans' }, panels: ['board'], face: { skin: '#c79266', hat: 'caomao', hair: 'messy', hairColor: '#6b4a34', cloth: '#e8e2d2', age: 'young', extra: ['basket', 'freckles'] }, color: '#cdbfa0',
    idle: ['尝尝。', '东池的咸，西池的齁，北池的……北池的你别尝。', '我娘说盐放多了是手抖，放少了是心抖。', '你舌头借我用用。', '冰？真有那种东西？水站着不动？你骗我。', '今天的太阳是甜口的。'],
    idleBy: [{ flag: 'yl_done', lines: ['我现在少放一半。他们说淡了。那是他们舌头还没回来。', '咸不咸？……咸了吧？我尝出来了！'] }] },

  // ───────── 沉舟海 ─────────
  { id: 'marigold', name: 'Marigold', title: '当铺掌柜', home: { region: 'rustwater', harbor: 'scrapharbor' }, panels: ['gear', 'board'], face: { skin: '#cba57f', hat: 'zhanmao', hair: 'short', hairColor: '#3a3632', cloth: '#4b4a5c', age: 'mid', extra: ['glasses', 'abacus', 'goatee'] }, color: '#6a6884',
    idle: ['死当不退，活当随缘。', '这儿的东西都有主人。主人都不来。', '我只收有故事的。没故事的，论斤。', '别碰那个匣子。它自己会开。', '当归当归，当了，总归要还的。', '价低？你出门左转，雾里问问去。'],
    idleBy: [{ flag: 'giant_lighthouse', lines: ['来的船多了，捞的东西少了。……账面不好看。睡得好。', '灯笼铺改名了，叫「有人」。'] }, { flag: 'many_lamps', lines: ['浮桩上那盏夜壶，是我捐的。别说出去。', '昨晚又答错了一句。船上的人笑着走的。'] }] },
  { id: 'buddy', name: 'Buddy', title: '不记得名字的人', home: { region: 'rustwater', harbor: 'scrapharbor' }, moves: [{ flag: 'name_ash', gone: true }], face: { skin: '#d2a47e', hair: 'messy', hairColor: '#4d4038', cloth: '#8b8f88', age: 'young', extra: ['scarf', 'stubble'] }, color: '#8f948c',
    idle: ['你好。我们见过吗？', '别人喊「喂」，我都答应。', '我会打一种结，手会，我不会。', '梦里有口钟，响一下，我就醒了。', '他们说想不起来就算了。我也这么说。', '这碗面我好像吃过。可能就是昨天。'] },
  { id: 'ash', name: 'Ash', title: '平安号的水手', home: { region: 'rustwater', harbor: 'scrapharbor' }, moves: [{ flag: '!name_ash', gone: true }, { flag: 'giant_lighthouse', region: 'rustwater', harbor: 'anchorpile' }], face: { skin: '#d2a47e', hat: 'toujin', hair: 'short', hairColor: '#4d4038', cloth: '#3f6b7a', age: 'young', extra: ['scarf', 'lantern'] }, color: '#4a7d8d',
    idle: ['许安。言午许，平安的安。你要不要再问一遍？', '我现在见人就自我介绍。他们都躲着我。', '那盏灯底下缺个打灯语的。我去了。', '它学得慢。昨天学会了「早」。', '家里人写信来了。信上骂了我两页，第三页问我吃得好不好。', '名字这东西，丢过一次，就舍不得乱签了。'], idleBy: [{ flag: 'half_rice', lines: ['伙房那位，我想起来了。姓范。', '我们天天喊「范呢」。喊的到底是人，还是饭。'] }] },
  { id: 'clank', name: 'Clank', title: '敲钟人', home: { region: 'rustwater', harbor: 'anchorpile' }, face: { skin: '#b58d6a', hair: 'bald', cloth: '#6e6250', age: 'old', extra: ['closed', 'beard', 'hammer'] }, color: '#85775e',
    idle: ['脚步轻，是新来的。左脚比右脚重，是饿的。', '一条船，一声。不多敲，不少敲。', '看不见省事。雾大不大，跟我没关系。', '钟不记名字，我记。', '今天没敲。好日子。', '人问我孤不孤单。我说你听，还响着呢。'],
    idleBy: [{ flag: 'giant_lighthouse', lines: ['三十天没敲了。手痒，改敲核桃。', '那条鱼现在会说「别过来」了。说得还挺客气。'] }, { flag: 'many_lamps', lines: ['我那盏还亮着吧？……亮着就好。', '十几盏灯，我听得出哪盏是我的。它不响。'] }] },

  // ───────── 雷泽 ─────────
  { id: 'watts', name: 'Watts', title: '数雷的', home: { region: 'voltage', harbor: 'conductor' }, panels: ['board'], face: { skin: '#a77a56', hair: 'spiky', hairColor: '#dcdcd6', cloth: '#57606e', age: 'old', extra: ['stubble', 'scar', 'book'] }, color: '#7d8fb5',
    idle: ['你说什么！', '九千四百三十！……四百三十一！', '头发？天生的！劈完就没下来过！', '别站树底下！这儿没有树？那你站得对！', '七回！七是个好数！', '安静？安静的地方我睡不着！……我闺女说我吵。'],
    idleBy: [{ flag: 'giant_longwave', lines: ['今天一上午没打雷！我耳朵里还在打！', '雷公也会累的！它就是没个坐的地方！'] }, { flag: 'gl_done', lines: ['我闺女回信了！三个字：知道了！她从小就话多！', '（他把耳朵凑过来，压低嗓门）我昨晚，睡着了。'] }, { flag: 'two_homes', lines: ['今天单日！我住这边！', '（压低嗓门）双日在那边，我都这么说话。憋死我了！'] }] },
  { id: 'thirteen', name: 'Captain Thirteen', title: '旧寨寨主', home: { region: 'voltage', harbor: 'oldcoil' }, panels: ['ship'], face: { skin: '#c08a63', hat: 'toujin', hair: 'long', hairColor: '#2d2422', cloth: '#7c2f3a', age: 'mid', extra: ['scar', 'ropebelt', 'pipe'] }, color: '#a03c48',
    idle: ['当年这儿坐八十个人，吵得我想杀人。现在安静得我也想杀人。', '抢？早不抢了。没船路过，抢谁去。', '绳子比人老实。你怎么打，它就怎么开。', '碗自己拿。洗也自己洗。', '寨主？寨都旧了，主还新得了？', '哭什么。雨都替你哭了。'],
    idleBy: [{ flag: 'ss_done', lines: ['酒席散了，碗倒是多出来几副。留着，下回使。', '老六还是打鼾。隔着三间屋。真好。'] }, { flag: 'one_more', lines: ['那个抠门的，昨天是带着碗来的。我没让他用。', '筷子数出来是单数。准是他，又捎走一根。'] }] },

  // ───────── 琉璃夜海 ─────────
  { id: 'tick', name: 'Mr. Tick', title: '修钟的', home: { region: 'neon', harbor: 'allnight' }, panels: ['gear', 'board'], face: { skin: '#dcb593', hat: 'guanmao', hair: 'short', hairColor: '#7d7a80', cloth: '#3f3a5e', age: 'mid', extra: ['glasses', 'goatee', 'gloves'] }, color: '#6d64a3',
    idle: ['劳驾，几点？', '现在是三点一刻。……那座总是三点一刻。', '钟坏了能修。时辰坏了，就只能等。', '你走路十步，我听着是九步半。鞋底松了。', '天不亮有天不亮的好。省窗帘。', '快的和慢的放一屋，谁也不服谁，倒也热闹。'],
    idleBy: [{ flag: 'ls_done', lines: ['三点一刻那座，走了。走得还挺快，像在赶路。', '她嫌钟太吵。停了四十一座。留了一座。'] }, { flag: 'bicker', lines: ['快一分。……慢一分？还在商量。', '她说我对。我愣了半天，原来是反话。'] }] },
  { id: 'lumi', name: 'Lumi', title: '养萤的', home: { region: 'neon', harbor: 'prismcaves' }, face: { skin: '#e5c09d', hair: 'long', hairColor: '#2a2632', cloth: '#2f5d55', age: 'young', extra: ['firefly', 'lantern'] }, color: '#4fa38f',
    idle: ['嘘。', '它们听得懂。你别说「灭」字。', '我爹嗓门大。大得我搬到了这儿。', '亮着不是为了给人看，是怕找不着自己。', '数羊没用。数萤火虫，越数越醒。', '这盏送你。它胆小，你夜里走慢点。'],
    idleBy: [{ flag: 'gl_done', lines: ['我爹来信了。纸上全是感叹号。', '我把它贴在墙上，晚上好像都有回声。'] }, { flag: 'two_homes', lines: ['双日我睡得早。屋里有人打鼾。', '那坛子雷，我没舍得放完。'] }, { flag: 'window_open', lines: ['窗户我不关了。想出去的，就出去。', '怕黑的那只回来过一趟，又走了。它说忙。'] }] },

  // ───────── 霜门 ─────────
  { id: 'maple', name: 'Maple', title: '暖屋老板娘', home: { region: 'aurora', harbor: 'warmup' }, panels: ['gear', 'board'], face: { skin: '#dba47c', hat: 'maomao', hair: 'bun', hairColor: '#5c4636', cloth: '#a05a4a', age: 'mid', extra: ['apron', 'rosy', 'scarf'] }, color: '#c07a5e',
    idle: ['门。', '坐炉子左边，右边漏风。', '锅里有。自己盛。', '不想说就不说。汤又不问。', '冻住的话，在这屋里待一会儿就化了，满地都是。', '十三年前有个戴斗笠的，喝了七碗。说家里也这么冷。'],
    idleBy: [{ flag: 'giant_whiteout', lines: ['对面那座山没了，屋里亮堂了，不太习惯。', '今天汤里多放了个蛋。没有缘由。'] }, { flag: 'pot_moved', lines: ['锅没动。你看错了。', '再挪，就挪到床上去了。'] }] },
  { id: 'inch', name: 'Mr. Inch', title: '画海图的', home: { region: 'aurora', harbor: 'warmup' }, face: { skin: '#d6ae8b', hat: 'maomao', hair: 'short', hairColor: '#8b8378', cloth: '#4a5a4a', age: 'mid', extra: ['glasses', 'ruler', 'scarf'] }, color: '#64806a',
    idle: ['一百二十七步半。从床到汤。', '误差三寸。……误差三寸！我今天还怎么睡！', '冰山没有良心，说走就走。', '你站歪了。往左半指。好，现在世界正了。', '罗盘不说话，尺子说。', '画不出来的地方我就空着，不瞎填。'],
    idleBy: [{ flag: 'cx_done', lines: ['图上那块空，我不填了。空着也是一种准。', '沈灯那本数，十二年，一分不差。我敬他是条尺子。'] }, { flag: 'pot_moved', lines: ['一百二十四步半。世界又缩了。', '近一点好。省鞋。'] }] },
  { id: 'kit', name: 'Kit', title: '吹骨号的', home: { region: 'aurora', harbor: 'coldbell' }, face: { skin: '#b98660', hat: 'maomao', hair: 'braid', hairColor: '#1d1a1a', cloth: '#6f7f91', age: 'young', extra: ['horn', 'scarf', 'rosy'] }, color: '#7f95ad',
    idle: ['（呜。）', '（他比划了一头鲸，又比划了一头小的。）', '（呜——呜。）你觉得是在夸你。', '（他指指你的嘴，摇头。指指耳朵，点头。）', '（他用骨号给你舀了一碗热水。）', '（呜呜呜！）……后面有冰。'],
    idleBy: [{ flag: 'giant_whiteout', lines: ['（呜——）水底下有人应了一声，很近。', '（他画了一座冰山，把它涂掉，画了一条鱼尾巴。）'] }] },

  // ───────── 天海 ─────────
  { id: 'puff', name: 'Puff', title: '生在云上的孩子', home: { region: 'skysea', harbor: 'balcony' }, face: { skin: '#f0cdb0', hair: 'twin', hairColor: '#c9b39a', cloth: '#dfe6f2', age: 'child', extra: ['freckles', 'book'] }, color: '#9fb6d8',
    idle: ['你从下面来？下面真的是硬的？', '我有本书，讲海的。他们说全是编的。', '水往低处流？那最后不就都在底下了？', '你走路声音好响。', '下雨是什么样的？……从上面看，就是云瘦了。', '那边那个小孩也有一本书。我们交换看了。'], idleBy: [{ flag: 'no_hurry', lines: ['小咸今天吃了三口饼！', '我欠着一条鱼。猫老板说不急。'] }] },
  { id: 'sweep', name: 'Old Sweep', title: '扫云的', home: { region: 'skysea', harbor: 'balcony' }, panels: ['board'], face: { skin: '#cfa884', hat: 'caomao', hair: 'bald', cloth: '#a9b0a0', age: 'old', extra: ['broom', 'beard'] }, color: '#98a38a',
    idle: ['扫不完。扫完了还叫天吗。', '那朵是昨天的，这朵是新的。', '往南的那条路，前几天刚有人走过，还没盖上。', '年轻时我也在下头打过鱼。后来爬了一座山，忘了下来。', '抬脚。', '晚霞最难扫，粘。'], idleBy: [{ flag: 'bit_it', lines: ['六十年。是它等我，还是我等它？', '那根竿，你替我插回去了没有？……别挂钩。'] }] },

  // ───────── 各港鱼市 ─────────
  { id: 'noodle', name: 'Noodle', title: '胖橘鱼市·千屿分号', home: { region: 'stacks', harbor: 'treetop' }, panels: ['fishshop'], face: { cat: true, hair: 'tabby', cloth: '#8a9a55', age: 'young' }, color: '#8a9a55',
    idle: ['喵。……我是说，欢迎。', '挠下巴，打九五折。挠肚子，打八折。', '老板说不能赊。老板不在。', '（它翻过来，露出肚皮。这是营业。）', '雾里的鱼滑，慢慢拿。', '我记账记得可认真了。就是没人还。'], idleBy: [{ flag: 'coat', lines: ['老板来信说，那只猫穿着挺合身。', '我问是哪只猫。它没回。'] }] },
  { id: 'soot', name: 'Soot', title: '胖橘鱼市·赤礁分号', home: { region: 'ember', harbor: 'forgetown' }, panels: ['fishshop'], face: { cat: true, hair: 'black', cloth: '#2a2626', age: 'mid' }, color: '#4a4240',
    idle: ['（黑暗里有两只眼睛。）称鱼？', '我在这儿。这儿。你踩着我了。', '熟的不收。这儿的鱼容易自己熟。', '洗澡？洗过。洗完还是这样。', '烫。凉一凉再吃。……我说的是钱。', '账本是黑的，字也是黑的。我心里有数。'], idleBy: [{ flag: 'salt_snow', lines: ['我见过雪。咸的。', '雪团回信说，雪没有味道。它舌头大概坏了。'] }] },
  { id: 'rivet', name: 'Rivet', title: '胖橘鱼市·沉舟海分号', home: { region: 'rustwater', harbor: 'scrapharbor' }, panels: ['fishshop'], face: { cat: true, hair: 'gray', cloth: '#5b5f66', age: 'old', extra: ['eyepatch', 'earnotch'] }, color: '#6d737c',
    idle: ['一只眼看秤，够了。', '另一只眼？借给一条鱼了。它没还。', '这鱼说自己有三斤。我不信它。', '我跟过九条船。沉了九条。你别那么看我。', '雾里来的钱，咬一口再收。', '我不迷信。黑猫是我表弟。'] },
  { id: 'fuzz', name: 'Fuzz', title: '胖橘鱼市·雷泽分号', home: { region: 'voltage', harbor: 'conductor' }, panels: ['fishshop'], face: { cat: true, hair: 'calico', cloth: '#c08a5a', age: 'young', extra: ['puffed'] }, color: '#c99a6b',
    idle: ['（桌子底下传来声音）放、放桌上就行。', '刚才那声是雷吗？是吧？不是你吧？', '我不是胖。是毛。', '多、多少钱？你说多少就多少，说快点。', '（一声雷。桌子跳了一下。）', '我跟老板申请调走，第十四封了。'] },
  { id: 'glowstick', name: 'Glowstick', title: '胖橘鱼市·琉璃分号', home: { region: 'neon', harbor: 'allnight' }, panels: ['fishshop'], face: { cat: true, hair: 'siam', cloth: '#d8c9b0', age: 'mid', extra: ['sleepy'] }, color: '#bfae93',
    idle: ['天亮了叫我。', '（它睁开一只眼，亮得像灯。又闭上了。）', '先放那儿。等天亮再称。', '鱼会发光，省了灯油。', '我在干活。这叫守夜。', '老板的信上写着「勤快点」。我拿来垫着睡了。'] },
  { id: 'mochi', name: 'Mochi', title: '胖橘鱼市·霜门分号', home: { region: 'aurora', harbor: 'warmup' }, panels: ['fishshop'], face: { cat: true, hair: 'white', cloth: '#eef2f5', age: 'mid', extra: ['longfur'] }, color: '#a9bccb',
    idle: ['别找了。就在你面前。', '鱼冻硬了好称。也好打人。', '炉子左边是我的。右边也是。', '（雪地里有一行脚印，走到你面前停住了。）', '我不冷。我就是雪。', '尾巴别踩。你看见的那堆雪是尾巴。'] },
  { id: 'nimbus', name: 'Nimbus', title: '胖橘鱼市·天海分号', home: { region: 'skysea', harbor: 'balcony' }, panels: ['fishshop'], face: { cat: true, hair: 'white', cloth: '#f2ede6', age: 'young', extra: ['fat', 'sleepy'] }, color: '#c9c2d6',
    idle: ['我一出生就在天上。你们那位老板，真在水边住了十二年？', '重的往下掉，轻的往上飘。按飘的收钱。', '你见过地面？毛扎不扎？', '鱼从脚底下游过去，忍住，是基本功。', '（它在云里打了个滚，少了一半。）', '找零给你一朵小的。'] },
  // ───────── 雾里的 ─────────
  { id: 'mirage', name: 'Mirage', title: '雾里的游商', voice: true, home: { region: 'rustwater', harbor: 'scrapharbor' }, panels: ['gear'], face: { skin: '#c8bfd0', hat: 'dengmao', hair: 'long', hairColor: '#6e6a86', cloth: '#6b5f8a', age: 'mid', extra: ['lantern', 'closed'] }, color: '#8d7fb8',
    idle: ['客人，你昨天买过了。……哦，那是明天。', '货是真的，摊子是假的。', '不收铜钱。……收，收。', '雾散了我就没了。你快点挑，别催我。', '这一件没有价。你看着它，它会告诉你。', '我卖过一座岛。买主后来说，它自己走了。'] },
];
export const NPCS: Record<string, NpcDef> = Object.fromEntries(N.map((n) => [n.id, n]));
export const NPC_LIST = N;
/** 各海域鱼市的掌柜（data/shop.ts 里 keeper 为 local 的，可用这张表落到具体的猫） */
export const FISH_KEEPER = { sunny: 'biscuit', stacks: 'noodle', ember: 'soot', rustwater: 'rivet', voltage: 'fuzz', neon: 'glowstick', aurora: 'mochi', hush: 'biscuit', skysea: 'biscuit' } as const;
