import { fxRand } from '../core/util.js';
// 街坊是谁、会说什么。点了才说，一次一句；七成从“条件正好成立”的句子里抽，同一个人不连着说同一句。站在哪、干什么在 cast.js，长什么样在 street/people/looks.js。
// 每句 [条件?, 中, 英]：中文连标点最多 12 个字；条件为空就是随时能说。读的地方统一 L(...句子.slice(-2))
// 条件：last.* 上一单怎么样（busted 被抓 rich 大丰收 fell 塔倒过 dive 扑进车尾 dodge 绕过或放倒保安 loud 砸或炸过 quiet 没出过大响 near 擦车 ≥8 dent 车受过伤）
//       lv.店 几级 · relic.老物件 到家 · tier 第几档 · cat 纸箱猫装了几件真的 · seat 陈伯梅姨坐到第几近 · hollow 空心猫拖回来过 · guard.sit / guard.gate 老秦吃面 / 当门卫 · ended 结局后
//       前面加 ! 是反过来，& 是同时成立，后面可以跟 >= < = 数字
import { STREET } from './tune/street.js';
import { PART_IDS } from './street.js';

export const FOLK = {
  wang: { name: ['王婶', 'Auntie Wang'], say: [
    ['面在锅里，人在心里。', 'Noodles in the pot, you in my heart.'],
    ['先吃面，再发财。', 'Eat first. Get rich later.'],
    ['手套别拿来端锅。', 'Those gloves are not oven mitts. Again.'],
    ['last.busted', '抓了也得吃饭。', 'Caught or not, you eat.'],
    ['last.rich', '今天加两个蛋。', 'Two eggs today, big shot.'],
    ['last.dive', '我看见你扑车了。', 'Saw your dive. Nine out of ten.'],
    ['lv.noodle>=2', '排队的，别插兔子。', 'No cutting in front of the rabbit.'],
    ['lv.noodle>=2&!relic.pot', '我那口大铜锅呢……', 'I do miss my big copper pot.'],
    ['relic.pot', '锅回来了，汤也对了。', 'Pot\'s home. Soup tastes right again.'],
  ] },
  bard: { name: ['说书先生', 'the Storyteller'], say: [
    ['上回书说到哪了？', 'Now, where were we?'],
    ['你一进门，书就有了。', 'You walk in, the plot thickens.'],
    ['last.busted', '好汉被抓，才有下回。', 'Caught? That\'s called a cliffhanger.'],
    ['last.fell', '塔倒那段，我加了锣。', 'Your gold tower fell. I added a gong.'],
    ['lv.tea>=2', '二楼看得清，听得真。', 'Upstairs seats. Better gasps.'],
    ['!relic.parrot', '鹦鹉不在，没人捧哏。', 'No parrot, no punchlines.'],
    ['relic.parrot', '它学我，还抢我词。', 'It steals my lines. And my tea.'],
    ['ended', '这回书，有结尾了。', 'At last, this one has an ending.'],
  ] },
  chen: { name: ['陈伯', 'Uncle Chen'], say: [
    ['你说啥？买葱？', 'What? You want onions?'],
    ['喇叭？我听得见！', 'Megaphone? I hear just FINE!'],
    ['报上这人，像你。', 'This fella in the paper looks like you.'],
    ['last.loud', '刚才是打雷吧？', 'Was that thunder just now?'],
    ['last.busted', '抓了？抓啥？鱼？', 'Caught? Caught what? A fish?'],
    ['lv.grocer>=2', '货摆外头，人也来了。', 'Put the goods outside. People came too.'],
    ['relic.cannon', '再响一个！我听听！', 'Do it again! I almost heard it!'],
    ['seat>=3', '长椅？我随便坐的。', 'The bench? I just... sit there.'],
  ] },
  rabbit: { name: ['兔子', 'Bunny'], say: [
    ['车擦了，我也洗了。', 'Washed the van. Washed me, too.'],
    ['钞票我来，重的别叫。', 'Cash? Me. Heavy stuff? Not me.'],
    ['报纸我送，头版我看。', 'I deliver papers. I read page one.'],
    ['last.busted', '我没怕，我在蹲着。', 'I wasn\'t scared. I was crouching.'],
    ['last.rich', '我数了三遍，真多。', 'Counted it three times. Still lots.'],
    ['lv.garage>=2', '屋顶那把伞归我。', 'Rooftop umbrella? Mine.'],
    ['relic.engine', '老发动机会打呼噜。', 'The old engine snores.'],
  ] },
  qiang: { name: ['阿强', 'Ah Qiang'], say: [
    ['剪个头？跑得更快。', 'Trim? Less drag, more speed.'],
    ['红布是围布裁的。', 'That red cape used to be a barber\'s cape.'],
    ['坐，不剪也能聊。', 'Sit. The chat is free either way.'],
    ['last.dodge', '那一抖，我教的。', 'That dodge? I taught you that.'],
    ['last.busted', '帽子把头发压扁了。', 'The hood flattened your hair, huh.'],
    ['lv.barber>=2', '屋顶剪刀是真的。', 'The roof scissors? Real. Don\'t ask.'],
    ['!relic.chair', '没转椅，客人不转。', 'No swivel chair. No spin. Sad.'],
    ['relic.chair', '坐稳，它自己会转。', 'Sit tight. It spins on its own.'],
  ] },
  sun: { name: ['孙阿婆', 'Granny Sun'], say: [
    ['口袋又破了？拿来。', 'Pocket ripped again? Hand it over.'],
    ['天冷，多缝了一层。', 'It\'s cold. I added a layer.'],
    ['tier=1', '地扫干净，人会回来。', 'Sweep the street. They\'ll come back.'],
    ['last.quiet', '没动静，像我走路。', 'Not a sound. You walk like me.'],
    ['last.busted', '没事，衣服能洗。', 'No harm done. Clothes wash.'],
    ['lv.laundry>=2', '失手了？我替你留了些。', 'Caught? I saved some for you.'],
    ['!relic.fish', '圆窗空着，像少只眼。', 'Empty porthole. Looks like a missing eye.'],
    ['relic.fish', '鱼看洗衣，我看鱼。', 'Fish watch the laundry. I watch the fish.'],
  ] },
  mei: { name: ['梅姨', 'Auntie Mei'], say: [
    ['真的假的？你猜。', 'Real or fake? You tell me.'],
    ['画是假的，茶是真的。', 'Fake paintings. Real tea.'],
    ['那幅歪的，才是真迹。', 'The crooked one is the real one.'],
    ['last.busted', '失手，也是一种笔触。', 'A slip is also a brushstroke.'],
    ['lv.gallery>=2', '橱窗这幅，我画的。', 'That one in the window? I painted it.'],
    ['relic.wax', '它今天穿得比我好。', 'It\'s better dressed than I am today.'],
    ['hollow', '空心的，骗不了我。', 'Hollow gold cat? Please.'],
    ['seat>=3', '长椅？那边光好。', 'That bench? The light\'s good there.'],
  ] },
  long: { name: ['阿龙', 'Long'], say: [
    ['头我举，尾巴谁来？', 'I\'ve got the head. Who\'s got the tail?'],
    ['先练步，再练胆。', 'First the steps. Then the nerve.'],
    ['last.busted', '绊一跤，也是舞步。', 'Tripping is also a dance move.'],
    ['last.rich', '今晚这鼓，为你打。', 'Tonight\'s drum is for you.'],
    ['lv.club=0', '竹架子别摇，会倒。', 'Don\'t shake the bamboo.'],
    ['!relic.jukebox', '少台点唱机，脚痒。', 'No jukebox. My feet itch.'],
    ['relic.jukebox', '投一块，全街都响。', 'One coin and the whole street dances.'],
    ['relic.dragon', '龙头回来了，归队！', 'The dragon\'s head is back. Fall in!'],
  ] },
  bear: { name: ['棕熊', 'Bear'], say: [
    ['饭。然后干活。', 'Food. Then work.'],
    ['金条，不重。', 'Gold bars. Light.'],
    ['纸的，我怕撕了。', 'Paper? I\'d rip it.'],
    ['木头，扛到哪家？', 'Lumber. Which shop?'],
    ['last.fell', '你掉的，我捡了。', 'You dropped some. I picked it up.'],
    ['last.busted', '下次，我挡前面。', 'Next time, I stand in front.'],
    ['ended', '面。再来一锅。', 'Noodles. Another pot.'],
  ] },
  raccoon: { name: ['浣熊', 'Raccoon'], say: [
    ['我没撬，这是我家。', 'I\'m not breaking in. I live here.'],
    ['钥匙？什么是钥匙？', 'Key? What\'s a key?'],
    ['一格一格来，别催。', 'One box at a time. Don\'t rush art.'],
    ['家里锁太好，怪我。', 'I bought too good a lock. My fault.'],
    ['last.busted', '手铐？我三秒开。', 'Handcuffs? Three seconds.'],
    ['last.rich', '我数过了，一张没拿。', 'I counted it. Took none. Honest.'],
    ['lv.grocer>=2', '陈伯的抽屉，我锁好了。', 'Locked Uncle Chen\'s drawer. Tight.'],
  ] },
  hacker: { name: ['黑客', 'Hacker'], say: [
    ['冰咖啡。别碰键盘。', 'Iced coffee. Hands off the keyboard.'],
    ['监控我换成猫片了。', 'Swapped their cameras for cat videos.'],
    ['我不下车，外面有人。', 'I stay in the van. There\'s people out there.'],
    ['密码是一二三四五。', 'Their password was 12345.'],
    ['两间房，我先看过了。', 'Two rooms. Already peeked.'],
    ['last.busted', '我看直播看见的。', 'I watched it live. On their cameras.'],
    ['ended', '猫的信号，满格。', 'Cat signal: full bars.'],
  ] },
  driver: { name: ['车神', 'Wheels'], say: [
    ['后视镜里没有人。', 'Nobody in my mirrors. Ever.'],
    ['车不新，是擦得亮。', 'It\'s not new. It\'s loved.'],
    ['我走路也打转向灯。', 'I signal when I walk, too.'],
    ['银行？我在车里等。', 'The bank? I\'ll wait in the van.'],
    ['last.near', '擦边那下，漂亮。', 'That near miss? Beautiful.'],
    ['last.busted', '下次我踩，你喊。', 'Next time: I drive, you scream.'],
    ['last.dent', '这道划痕，我认识。', 'I know every scratch. That one\'s new.'],
  ] },
  teller: { name: ['小方', 'Fang'], say: [
    ['我数钱，不数良心。', 'I count cash. Kept my conscience.'],
    ['下一位！啊，几碗面？', 'Next customer! I mean... noodles?'],
    ['这里不用盖章！', 'No stamps here! None!'],
    ['以前只敢小声说话。', 'I used to whisper all day.'],
    ['碗比钞票好数。', 'Bowls are easier to count than cash.'],
    ['上次你踩了我的章。', 'You stepped on my stamp last time.'],
    ['last.busted', '那边中午都没饭吃。', 'They never even fed us lunch.'],
    ['last.rich', '要不要我帮你数？', 'Want me to count it? For fun?'],
  ] },
  guard: { name: ['老秦', 'Old Qin'], say: [
    ['guard.sit', '我只是来吃面。', 'Just here for noodles.'],
    ['guard.sit', '看什么？我下班了。', 'What? I\'m off duty.'],
    ['guard.sit', '你左脚先进门。我记得。', 'Left foot first. I remember you.'],
    ['guard.sit', '那晚你跑得不慢。', 'You weren\'t slow that night.'],
    ['guard.gate', '门卫老秦，到！', 'Old Street gate! Qin, reporting!'],
    ['guard.gate', '你进。他们，不许进。', 'You: in. Them: nope.'],
    ['guard.gate&last.busted', '抓你那个，我带过。', 'The one who got you? I trained him.'],
    ['guard.gate', '站岗还送面，值。', 'Guard duty with free noodles. Worth it.'],
    ['guard.gate', '敬礼是手痒，别多想。', 'The salute? Just an itch.'],
  ] },
  sales: { name: ['阿琳', 'Lin'], say: [
    ['真的假的我都卖过。', 'I sold both. Real and fake.'],
    ['这幅假画，是真好看。', 'This fake is genuinely good.'],
    ['戴手套拿，习惯了。', 'Gloves on. Old habit.'],
    ['没人催我笑，反而笑了。', 'Nobody tells me to smile. So I do.'],
    ['会亮的眼睛，是真的。', 'The glowing eye? Genuine.'],
    ['last.rich', '这回没拿玻璃的。', 'No glass ones this time. Improving.'],
  ] },
  clerk: { name: ['老白', 'Bai'], say: [
    ['我手速比机器快。', 'Faster than the machine.'],
    ['白菜八十一片，数过了。', 'Eighty-one cabbage leaves. I counted.'],
    ['点钞机坏了，就喊我。', 'When the machine broke, they called me.'],
    ['数菜不会手抖。', 'My hands don\'t shake over cabbage.'],
    ['铜牌背面，我抄下来了。', 'I copied out the back of the plaque.'],
    ['last.busted', '失手不记账，放心。', 'A bad night stays off the books.'],
    ['last.rich', '这趟的数，我来点。', 'Tonight\'s haul? Let me count it.'],
  ] },
  guide: { name: ['小苏', 'Su'], say: [
    ['请看您的左手边。', 'And on your left...'],
    ['!ended', '左手边，一个空基座。', 'On your left: an empty pedestal.'],
    ['作者小豆，材质纸箱。', 'Artist: Bean. Medium: cardboard.'],
    ['请勿触摸……摸吧。', 'Please don\'t touch. Oh, go on.'],
    ['空心那只，我讲了三年。', 'I gave tours of the hollow one for years.'],
    ['last.busted', '这段历史，先跳过。', 'We\'ll skip that part of history.'],
    ['我终于能大声讲了。', 'I finally get to use my outdoor voice.'],
    ['ended', '右手边，真的，回来了。', 'On your right: the real one. Home.'],
  ] },
  smith: { name: ['老葛', 'Ge'], say: [
    ['这猫，差一两不行。', 'Not an ounce missing, please.'],
    ['茶叶三两，多一片。', 'Three ounces of tea. Plus one leaf.'],
    ['以前称金，现在称茶。', 'Used to weigh gold. Now it\'s tea.'],
    ['茶香，金不香。', 'Tea smells better.'],
    ['你重了半斤，是钱吧。', 'You\'re half a pound up. It\'s cash, right?'],
    ['那只爪子，够招手的。', 'That paw? Heavy enough to wave.'],
    ['last.busted', '空手回来，也有分量。', 'Empty hands still weigh something.'],
  ] },
  bean: { name: ['小豆', 'Bean'], say: [
    ['!ended', '猫说，它不冷。', 'The cat says it isn\'t cold.'],
    ['!ended', '我的猫是纸箱牌的。', 'My cat is a genuine Cardboard.'],
    ['last.fell', '塔塌啦！再堆！', 'Tower down! Again, again!'],
    ['last.dive', '看我扑！……哎哟。', 'Watch me dive! ...Ow.'],
    ['last.busted', '毯子借你，要还哦。', 'You can borrow my blanket. BORROW.'],
    ['cat>=1&!ended', '猫又多了块真的！', 'The cat got another real bit!'],
    ['hollow', '咚咚。空的！', 'Knock knock. It\'s empty!'],
    ['ended', '它跟我招手了！', 'It waved at ME!'],
    ['我长大也开面包车。', 'When I grow up: van.'],
  ] },
  parrot: { name: ['鹦鹉', 'The Parrot'], say: [
    ['快搬！快搬！', 'Move it! Move it!'],
    ['有贼！开玩笑！', 'Thief! Just kidding!'],
    ['铃响啦！铃响啦！', 'Alarm! Alarm!'],
    ['上门取件！', 'Pickup service!'],
    ['!ended', '猫呢？猫呢？', 'Where\'s the cat? Where\'s the cat?'],
    ['last.busted', '哎哟！哎哟！', 'Ouch! Ouch!'],
  ] },
  florist: { name: ['花匠', 'Gardener'], say: [
    ['花是新的，灯是老的。', 'New flowers. Old lamps.'],
    ['猫别在花盆里睡。', 'No napping in my pots, cat.'],
    ['这盆叫大丰收。', 'I named this one Jackpot.'],
  ] },
  chessA: { name: ['下棋的老头', 'Chess Grandpa'], say: [
    ['将军！你先别动。', 'Check! Don\'t you move.'],
    ['这一步我想了三年。', 'Three years on this move.'],
    ['落子不悔。悔一步。', 'No take-backs. Okay, one.'],
  ] },
  griller: { name: ['烤串师傅', 'Skewer Guy'], say: [
    ['串好了，不问来历。', 'Skewers. No questions asked.'],
    ['烟往那边，香往这边。', 'Smoke goes there. Smell comes here.'],
    ['多刷一层酱，算我的。', 'Extra sauce. On me.'],
  ] },
  pigeoner: { name: ['养鸽子的', 'Pigeon Keeper'], say: [
    ['鸽子认路，我不认。', 'The pigeons know the way. I don\'t.'],
    ['那只叫外卖。', 'That one\'s named Takeout.'],
    ['衣服干了，鸽子也干了。', 'Laundry\'s dry. So are the birds.'],
  ] },
  lanterner: { name: ['挂灯笼的', 'Lantern Man'], say: [
    ['灯笼没歪，是天歪了。', 'The lantern\'s straight. The sky\'s crooked.'],
    ['梯子扶好，谢谢。', 'Hold the ladder. Thanks.'],
    ['亮一盏，少一处黑。', 'One more lantern, one less dark spot.'],
  ] },
  candyman: { name: ['卖糖葫芦的', 'Candy Man'], say: [
    ['糖葫芦，酸的归你。', 'Candied fruit. Sour ones are yours.'],
    ['小心，粘胡子。', 'Mind your whiskers.'],
    ['插满了才好看。', 'Looks best when it\'s full.'],
  ] },
  toymaker: { name: ['修玩具的', 'Toy Maker'], say: [
    ['拧三圈，它就跑。', 'Three turns and off it goes.'],
    ['这只猫只会倒着走。', 'This one only walks backwards.'],
    ['金的没有，铁的管够。', 'No gold ones. Plenty of tin.'],
  ] },
  shade: { name: ['乘凉的', 'Shade Sitter'], say: [
    ['树荫不收钱。', 'Shade\'s free.'],
    ['这树比银行老。', 'This tree\'s older than the bank.'],
    ['坐。蚊子都坐了。', 'Sit. The mosquitoes did.'],
  ] },
  gossip: { name: ['喝茶的', 'Tea-Table Gossip'], say: [
    ['茶凉了，话还热。', 'Tea\'s cold. Gossip\'s hot.'],
    ['你那事，我们没说。', 'We weren\'t talking about you. Much.'],
    ['坐满一桌，开始吹牛。', 'Full table. Let the bragging begin.'],
  ] },
  dancer: { name: ['领舞的', 'Dance Captain'], say: [
    ['左边左边！那是右！', 'Left! Left! Your OTHER left!'],
    ['小点声？听不见！', 'Turn it down? Can\'t hear you!'],
    ['你跑步能领舞。', 'You run like a lead dancer.'],
  ] },
  any: { name: ['街坊', 'the neighbors'], say: [
    ['早。今晚又出门？', 'Morning. Out again tonight?'],
    ['lv.noodle>=2', '面馆排到我这儿了。', 'The noodle line starts here now.'],
    ['灯亮了，睡得晚了。', 'Lights are on. So much for bedtime.'],
    ['我搬回来了，三楼。', 'Moved back in. Third floor.'],
    ['你那车声，我听得出。', 'I\'d know that van anywhere.'],
    ['头版那张照得好。', 'Good photo on the front page.'],
    ['!ended', '猫呢？快了吧。', 'Where\'s the cat? Soon, right?'],
    ['last.busted', '回来就好，吃面。', 'You\'re back. That\'s what counts. Noodles?'],
    ['last.rich', '昨晚全城都没睡。', 'Whole city was up last night.'],
    ['cat>=1&!ended', '大厦又黑了一个字。', 'Another letter went dark up there.'],
    ['我奶奶摸过那只猫。', 'My granny used to pat that cat.'],
    ['鸽子比警车来得快。', 'Pigeons get here faster than the cops.'],
    ['ended', '它招手，我也招手。', 'It waves. I wave back.'],
  ] },};
/** 有名有姓的 21 个：18 个人、主角、鹦鹉……伙计五个也算。公用街坊、花匠他们不在里面 */
export const NAMED = 'wang bard chen qiang sun mei long teller guard sales clerk guide smith bean rabbit bear raccoon hacker driver player parrot'.split(' ');

/** 演出里固定说的，不进上面的池子。[谁, 中, 英]；谁 = 'owner' 就是那家店的店主 */
export const SAY = {
  glove:  ['wang', '锅送你，先扔袋面。', 'Keep the wok. Toss a sack of flour first.'],
  hit:    ['wang', '哎哟，真准。', 'Well, look at that arm.'],
  miss:   ['wang', '捡起来，再来。', 'Pick it up. Again.'],
  owe:    ['wang', '先欠着，不算息。', 'Pay me later. No interest.'],
  box:    ['bean', '先用我的。', 'Use mine for now.'],
  hollow: ['bean', '是空的！', "It's HOLLOW!"],
  lv1:    ['owner', '开门了！', "We're open!"],
  lv2:    ['owner', '灯都亮着，进来坐。', 'Lights are on. Come in.'],
  lv3:    ['owner', '都回来了，齐了。', 'All here. All home.'],
  combine: ['all', '拼上！', 'Put it together!'],
  squawk: ['parrot', '快搬！快搬！', 'Move it! Move it!'],
  curtain: ['parrot', '开演！开演！', 'Showtime! Showtime!'],
  gate:   ['guard', '门卫老秦，到！', 'Old Street gate! Qin, reporting!'],
};

/** 说话要看的东西，一次算好。last = 上一单摘要（street.snap），没有就都不成立 */
export function talkCtx(save, last = save.street.snap) {
  const s = save.story, st = save.street, x = last || {}, tier = st.tier || 1, cat = PART_IDS.filter((id) => s.got[id]).length, gate = !!s.got.plaque;
  return {
    last: { busted: !!x.busted, rich: (x.rich || 0) >= STREET.richGood, fell: (x.fell || 0) > 0, dive: !!x.dive, dodge: (x.dodges || 0) + (x.downs || 0) > 0, loud: (x.smashed || 0) > 0 || (x.loud || 0) >= 3, quiet: !!x.ok && !((x.loud || 0) > 1), near: (x.near || 0) >= 8, dent: x.dent != null && x.dent < .75 },
    lv: st.shops, relic: save.relics.home, tier, cat, seat: tier, hollow: !!s.seen.fakecat, ended: !!s.ended, guard: { sit: s.staff.includes('guard') && !gate, gate: s.staff.includes('guard') && gate },
  };
}
const parsed = new Map();
/** 一条条件成不成立：'lv.noodle>=2&!relic.pot' */
export function holds(cond, ctx) {
  if (!cond) return true; let f = parsed.get(cond);
  if (!f) parsed.set(cond, f = cond.split('&').map((c) => { const m = /^(!?)([\w.]+)(?:(>=|<|=)(\d+))?$/.exec(c); if (!m) throw new Error('看不懂的条件 ' + cond); return { not: !!m[1], path: m[2].split('.'), op: m[3], n: +m[4] }; }));
  return f.every(({ not, path, op, n }) => { let v = ctx; for (const k of path) v = v?.[k]; const ok = op ? (op === '>=' ? (v || 0) >= n : op === '<' ? (v || 0) < n : (v || 0) === n) : !!v; return ok !== not; });
}
/** 这个人现在说得出口的：{ now 条件正好成立的, any 随时能说的 }，每句 [中, 英] */
export function linesOf(id, ctx) {
  const now = [], any = []; for (const x of (FOLK[id] || FOLK.any).say) if (x.length === 2) any.push(x); else if (holds(x[0], ctx)) now.push([x[1], x[2]]); return { now, any };
}
/** 抽一句 → [中, 英]。prev 上一次说的那句中文，不连着重复 */
export function pickLine(id, ctx, prev = null, rnd = fxRand) {
  const { now, any } = linesOf(id, ctx), ok = (a) => a.filter((x) => x[0] !== prev), a = ok(now), b = ok(any), p = a.length && (rnd() < .7 || !b.length) ? a : b.length ? b : [...now, ...any]; return p[Math.floor(rnd() * p.length)];
}
