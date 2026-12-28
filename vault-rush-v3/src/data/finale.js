// 第七章的字和表：三单小活、零号金库八处关口、签收单、灯会最后那一屏。坐标在 data/maps/zero.js，数字在 tune/story.js 的 FINALE。
// 名字和台词都是 [中, 英]，读的地方 L(...x)

/** 三单小活，任意次序。map 用哪张图（null = 直接上路）；say 开场一句；sub 卡上第二行；done 做完街上多了什么 */
export const MINIS = {
  mini1: { id: 'mini1', map: null, name: ['借平板拖车', 'Borrow a Flatbed'], sub: ['留张借条', 'Leave a note'], say: ['留张借条就不算偷', "It's not stealing. We left a note."],
    done: ['拖车停在车库门口了', 'The flatbed is parked by the garage.'] },
  mini2: { id: 'mini2', map: 'zero1', name: ['踩点', 'Case the Place'], sub: ['四处关口，各拍一张', 'Four checkpoints. One photo each'], say: ['装作擦地，别东张西望', 'Mop in hand. Eyes down.'],
    done: ['布告栏钉上四张照片', 'Four photos are up on the notice board.'] },
  mini3: { id: 'mini3', map: 'drill', name: ['全街演习', 'Dress Rehearsal'], sub: ['街坊头上戴着锅', 'The neighbors are wearing pots'], say: ['街坊们！就当我是保安！', "Everybody! Pretend I'm security!"],
    done: ['家伙都摆出来了', 'Everyone set out their gear.'] },
};
export const MINI_IDS = Object.keys(MINIS);

/**
 * 八处关口，次序写死。act 第几幕；sect 哪一派最顺手；shop 哪家店的店主来帮忙（那家三级，或者这一关卡住过）
 * kit 带了哪件就走最快的（any = 有一件就行）；crew 还要带几个伙计；slow 笨办法大约几秒，失手以后挑谁来帮忙看它
 * name 关口叫什么；help 店主来了说的话；tip 提示票签上三种过法各一句
 */
export const GATES = {
  plate: { id: 'plate', act: 1, sect: 'fly',   any: ['mitts'],          shop: 'noodle',  slow: 19, name: ['踏板', 'The Pressure Plate'], help: ['这锅跟我三十年了', 'Thirty years, this pot.'],
    tip: { kit: ['扔块砖过去压住', 'Throw a brick onto it'], friend: ['王婶抡锅', 'Auntie Wang has a pot'], slow: ['自己趟过去', 'Wade across'] } },
  keys:  { id: 'keys',  act: 1, sect: 'high',  any: ['tray', 'strap'],  shop: 'tea',     slow: 24, name: ['六把锁', 'Six Locks'], help: ['客官让一让，小心烫', 'Mind your backs. Hot tea.'],
    tip: { kit: ['六把摞一摞，一趟端走', 'Stack all six. One trip'], friend: ['说书先生一手三只', 'The Storyteller takes three a hand'], slow: ['一次抱一把', 'One key at a time'] } },
  queue: { id: 'queue', act: 1, sect: 'loud',  any: ['dyna', 'hammer'], shop: 'grocer',  slow: 20, name: ['排队栏杆', 'The Queue Ropes'], help: ['你说啥？', 'What? Speak up!'],
    tip: { kit: ['直接开条路', 'Make your own way'], friend: ['陈伯点了礼花筒', 'Uncle Chen lit the cannon'], slow: ['老老实实排队', 'Wait your turn'] } },
  nap:   { id: 'nap',   act: 1, sect: 'hush',  any: ['paws'],           shop: 'laundry', slow: 21, name: ['值班室', 'The Break Room'], help: ['小点声，刚睡着', 'Hush. They just nodded off.'],
    tip: { kit: ['软垫踩着，直接走', 'Soft paws. Walk right through'], friend: ['孙阿婆给他们盖毯子', 'Granny Sun is tucking them in'], slow: ['呼噜响的时候走', 'Walk when they snore'] } },
  three: { id: 'three', act: 2, sect: 'fine',  any: ['loupe'],          shop: 'gallery', slow: 15, name: ['三只金猫', 'Three Golden Cats'], help: ['真的那只眼神会心疼', 'The real one looks sorry for you.'],
    tip: { kit: ['照照肚子底下', 'Check under the belly'], friend: ['梅姨拿扇子一指', 'Auntie Mei points with her fan'], slow: ['一只只敲，听声音', 'Knock on each. Listen'] } },
  block: { id: 'block', act: 2, sect: 'heavy', any: ['jack'],           shop: 'garage',  slow: 21, name: ['配重', 'The Counterweight'], help: ['垫垫肚子', 'Had to finish my noodles.'],
    tip: { kit: ['地牛一推就走', 'The jack does it'], friend: ['棕熊吃完面就来', 'The bear is finishing his noodles'], slow: ['一寸寸顶过去', 'Push it, inch by inch'] } },
  twin:  { id: 'twin',  act: 2, sect: 'crew',  any: ['whistle'], crew: 1, shop: 'club',  slow: 17, name: ['双开关', 'Two Switches'], help: ['龙头龙尾，走你！', 'Heads and tails. Go!'],
    tip: { kit: ['吹哨，一人按一个', 'Whistle. One switch each'], friend: ['阿龙带着舞龙队', 'Long and his dragon team'], slow: ['搬把椅子顶住一个', 'Prop one with a chair'] } },
  march: { id: 'march', act: 2, sect: 'risk',  any: ['cape'],           shop: 'barber',  slow: 20, name: ['最后一队巡逻', 'The Last Patrol'], help: ['下一位，剪头！', 'Next! Take a seat.'],
    tip: { kit: ['红布一抖，全跟着跑', 'One flick of the cape'], friend: ['阿强抖开理发围布', 'Ah Qiang shakes out a haircut cape'], slow: ['等队尾拐过柱子', 'Wait for the last man to turn'] } },
};
export const GATE_IDS = Object.keys(GATES);
/** 踩点要拍的四处，就是第一幕那四关 */
export const SHOTS = GATE_IDS.filter((id) => GATES[id].act === 1);
/** 零号金库那张卡：第三、四行 */
export const ZERO_CARD = { sub: ['今晚不搬货，只接一只猫', 'Nothing to haul tonight. Just the cat.'], ban: ['拖着它，小跑车和拖斗用不了', 'No Roadster, no Trailer: the cat needs the hitch.'] };
/** 三幕各自失手时说的话 */
export const ACT_FAIL = [['喘口气，从这儿接着来', 'Catch your breath. We go again from here.'], ['猫还在，咱们也还在', "The cat's still here. So are we."], ['猫翻了个身，没事。再来', "The cat rolled over. It's fine. Again."]];

/** 签收单，一行一条：[栏目, 内容]。{n} = 三幕一共拍飞几辆警车；{names} = 到场帮过忙的街坊，没有就写 EVERY */
export const RECEIPT = {
  head: ['快搬公司 · 签收单', 'QUICK MOVERS · DELIVERY SLIP'],
  rows: [
    [['物品', 'ITEM'], ['金猫一只', 'One golden cat']],
    [['重量', 'WEIGHT'], ['四吨。心里那块石头，不计', '4 tons, not counting the one off our chests']],
    [['取件地址', 'PICKED UP'], ['吞金银行集团，零号金库', 'Gulp Banking Group, Vault Zero']],
    [['送达地址', 'DELIVERED TO'], ['老街广场，老地方', 'The square. Same spot as always.']],
    [['运费', 'FEE'], ['0 元', '$0']],
    [['备注', 'NOTES'], ['路上招飞警车 {n} 辆', 'Waved off {n} police cars en route']],
    [['帮手', 'HELPERS'], ['{names}', '{names}']],
    [['签收', 'SIGNED'], ['老街全体', 'The whole street']],
  ],
  every: ['全街', 'Everybody'], seal: ['（爪印）', '(paw print)'],
};
/** 十盏灯全亮以后，最后一屏字。按一下回到街上 */
export const OUTRO = ['老街的故事讲完了，谢谢你。店照开，灯照亮，想来随时来。', "That's the end of the street's story. Thank you. The shops stay open and the lights stay on. Drop by any time."];
