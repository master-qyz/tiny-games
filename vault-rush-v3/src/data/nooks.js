// 零碎点位：货架以外，东一处西一处能顺手摸到钱的地方。每晚摆哪几处由 game/nooks.js 发，摆在哪由 heist/plan.js 算，长什么样在 art/nooks.js，怎么拿在 heist/nook.js。
// 两种来路：HOST = 家具自己带的（文件柜的抽屉、沙发的坐垫缝）；FREE = 单独摆的小件，每家摆哪写在 data/maps/banks.js、special.js 的 nooks 里（赌场没有零碎）。
// 几处、多远算贵、几秒拿完这些数在 data/tune/rooms.js 的 NOOK。
import { L } from '../i18n.js';

// 港口的没收箱、走私袋和蟹笼装成摞的钞票。越往船舱走，掏出来的越多。
const PORT_CASH = { 2: 'cash20 cash24', 3: 'cash28 cash32', 4: 'cash36 cash40', 5: 'cash44 cash48' };

/**
 * name 叫什么 | verb 提示上的动词 | touch 按钮上的字 | quip 拿空时飘的一句
 * act  'tap' 按一下就全到手（按住动作键走过去也算） | 'hold' 按住几秒
 * lv   [最便宜几级, 最贵几级]，一级约 500，二级约 900，三级约 1600，四级约 2600，五级 4000 往上（底价）；give 每一级里头装什么，几样里抽一样：'钞票几捆' 写 cash3，两样用 + 连
 * hand 里面的东西进不了背包：钱袋、金条，照平常的扛法拿；lie 本来就躺在地上，不用打开（撒了一地的钱跑过去就自己进背包）
 * loud 一拿就响，响的时候说什么；foot 单独摆时挡路的大小 [宽, 深, 高]；back 靠墙的，只从正面够得着；round 四面都够得着
 */
export const NOOKS = {
  // —— 家具带的
  drawer: { name: L('抽屉', 'Drawer'), verb: L('拉开抽屉', 'Pull the drawer'), touch: L('拉开', 'Pull'), act: 'tap', lv: [1, 5], back: 1, give: { 1: 'cash3 cash4', 2: 'bond cash6', 3: 'watch', 4: 'ledger watch2', 5: 'ledger2' }, quip: L('归档完毕', 'Filed under mine') },
  tin:    { name: L('饼干盒', 'Biscuit Tin'), verb: L('掀开饼干盒', 'Pop the biscuit tin'), touch: L('开盒', 'Pop'), act: 'tap', lv: [1, 5], round: 1, give: { 1: 'cash3 cash4', 2: 'cash6 bond', 3: 'watch', 4: 'ledger watch2', 5: 'ledger2 diamond' }, quip: L('一块饼干都没有', 'Not one biscuit') },
  tip:    { name: L('小费罐', 'Tip Jar'), verb: L('倒空小费罐', 'Empty the tip jar'), touch: L('倒空', 'Empty'), act: 'tap', lv: [1, 2], round: 1, give: { 1: 'cash2 cash3', 2: 'cash5' }, quip: L('谢谢惠顾', 'Thanks for your service') },
  heap:   { name: L('没点完的钱', 'Half-Counted Cash'), verb: L('替他们点完', 'Finish counting it'), touch: L('点完', 'Count'), act: 'tap', lv: [1, 5], round: 1, give: { 1: 'cash3 cash4', 2: 'cash6 cash7', 3: 'cash3+watch', 4: 'cash3+ledger', 5: 'cash3+ledger2' }, quip: L('点完了，都是我的', 'Counted. All mine.') },
  pig:    { name: L('存钱猪', 'Piggy Bank'), verb: L('摔存钱猪', 'Smash the piggy bank'), touch: L('摔', 'Smash'), act: 'tap', lv: [1, 5], round: 1, loud: L('猪碎了！', 'Oink!'), give: { 1: 'cash5', 2: 'cash8', 3: 'cash2+watch', 4: 'watch2', 5: 'watch3' }, quip: L('它走得很响', 'It went loudly') },
  sofa:   { name: L('坐垫缝', 'Sofa Cushions'), verb: L('掏坐垫缝', 'Dig in the cushions'), touch: L('掏', 'Dig'), act: 'tap', lv: [1, 5], round: 1, give: { 1: 'cash3', 2: 'bond', 3: 'watch', 4: 'watch2', 5: 'watch+ledger' }, quip: L('还有半块饼干', 'And half a biscuit') },
  vend:   { name: L('售货机钱箱', 'Vending Machine'), verb: L('踹售货机', 'Kick the machine'), touch: L('踹', 'Kick'), act: 'tap', lv: [2, 2], back: 1, hand: 1, loud: L('咣当！', 'Clang!'), give: { 2: 'coin1' }, quip: L('汽水没出来', 'Still no soda') },
  jam:    { name: L('卡住的提款机', 'Jammed ATM'), verb: L('拔出钞票', 'Yank the cash out'), touch: L('拔', 'Yank'), act: 'tap', lv: [1, 5], back: 1, give: { 1: 'cash5', 2: 'cash8', 3: 'cash4+watch', 4: 'cash4+ledger', 5: 'cash4+ledger2' }, quip: L('余额不足', 'Insufficient funds') },
  copy:   { name: L('复印机', 'Copier'), verb: L('掀开复印机', 'Lift the copier lid'), touch: L('掀盖', 'Lift'), act: 'tap', lv: [2, 5], back: 1, give: { 2: 'bond', 3: 'ledger bond2', 4: 'ledger ledger2', 5: 'ledger2' }, quip: L('原件忘在里面了', 'They left the original') },
  cool:   { name: L('饮水机', 'Water Cooler'), verb: L('捞水里的表', 'Fish out the watch'), touch: L('捞', 'Fish'), act: 'tap', lv: [2, 3], round: 1, give: { 2: 'watch', 3: 'watch' }, quip: L('真防水', 'It is waterproof') },
  pot:    { name: L('花盆', 'Flowerpot'), verb: L('挖花盆', 'Dig up the pot'), touch: L('挖', 'Dig'), act: 'tap', lv: [1, 5], round: 1, give: { 1: 'cash3 cash4', 2: 'bond', 3: 'watch', 4: 'ledger watch2', 5: 'diamond ledger2' }, quip: L('此地无银', 'Nothing buried here') },
  file:   { name: L('档案箱', 'File Box'), verb: L('翻档案箱', 'Raid the file box'), touch: L('翻', 'Raid'), act: 'tap', lv: [1, 5], back: 1, give: { 1: 'cash4', 2: 'bond cash6', 3: 'watch ledger', 4: 'ledger watch2', 5: 'ledger2 ledger+watch' }, quip: L('机密已阅', 'Top secret. Read it.') },
  // —— 单独摆的
  bin:    { name: L('废纸篓', 'Waste Bin'), verb: L('踢翻废纸篓', 'Tip the bin'), touch: L('踢翻', 'Tip'), act: 'tap', lv: [1, 5], round: 1, free: 1, give: { 1: 'cash3 cash4', 2: 'cash6 bond', 3: 'watch', 4: 'ledger', 5: 'ledger2 watch3' }, quip: L('谁把钱当废纸扔', 'Who throws this out?') },
  mouse:  { name: L('老鼠洞', 'Mouse Hole'), verb: L('掏老鼠洞', 'Raid the mouse hole'), touch: L('掏洞', 'Raid'), act: 'tap', lv: [1, 5], back: 1, free: 1, give: { 1: 'cash3 cash4', 2: 'cash6 bond', 3: 'watch', 4: 'ledger watch2', 5: 'diamond ledger2' }, quip: L('老鼠攒了三年', 'Three years of mouse savings') },
  lost:   { name: L('失物招领箱', 'Lost and Found'), verb: L('认领失物', 'Claim it all'), touch: L('认领', 'Claim'), act: 'tap', lv: [2, 5], back: 1, free: 1, give: { 2: 'bond+cash2 cash6', 3: 'watch ledger', 4: 'jewel watch2', 5: 'jewel+watch ledger2' }, quip: L('都是我丢的', 'Yes, all mine') },
  bag:    { name: L('布袋', 'Duffel Bag'), verb: L('掏空布袋', 'Empty the duffel'), touch: L('掏空', 'Empty'), act: 'tap', lv: [2, 5], round: 1, free: 1, give: { 2: 'cash7 cash8', 3: 'cash4+watch', 4: 'watch2 jewel', 5: 'jewel+watch ledger2' }, quip: L('看来有同行来过', 'Someone started without us') },
  spill:  { name: L('撒了一地的钱', 'Spilled Cash'), verb: '', touch: '', act: 'tap', lv: [1, 2], round: 1, free: 1, lie: 1, give: { 1: 'cash6 cash7', 2: 'cash9 cash10' }, quip: '' },
  coin:   { name: L('落单的钱袋', 'Stray Gold Coin Sack'), verb: '', touch: '', act: 'tap', lv: [2, 2], round: 1, free: 1, hand: 1, lie: 1, give: { 2: 'coin1' }, quip: '' },
  bar:    { name: L('门挡金条', 'Doorstop Gold'), verb: '', touch: '', act: 'tap', lv: [2, 3], round: 1, free: 1, hand: 1, lie: 1, give: { 2: 'gold1', 3: 'gold2' }, quip: '' },
  donate: { name: L('捐款箱', 'Donation Box'), verb: L('撬捐款箱', 'Crack the donation box'), touch: L('撬', 'Crack'), act: 'hold', lv: [2, 5], round: 1, free: 1, foot: [.5, .44, .95], give: { 2: 'cash8 cash9', 3: 'cash4+ledger', 4: 'jewel+watch', 5: 'jewel+ledger' }, quip: L('捐给自己了', 'Charity begins at home') },
  brief:  { name: L('公文包', 'Briefcase'), verb: L('撬公文包', 'Crack the briefcase'), touch: L('撬', 'Crack'), act: 'hold', lv: [3, 5], round: 1, free: 1, give: { 3: 'ledger', 4: 'ledger+watch', 5: 'diamond ledger2' }, quip: L('密码是 1234', 'The code was 1234') },
  frame:  { name: L('画后暗格', 'Hidden Safe'), verb: L('掀开画框', 'Swing the picture'), touch: L('掀画', 'Swing'), act: 'hold', lv: [3, 5], back: 1, free: 1, give: { 3: 'ledger watch2', 4: 'diamond ledger2', 5: 'diamond2 diamond+ledger' }, quip: L('画是假的，洞是真的', 'Fake art, real hole') },
  fish:   { name: L('鱼缸', 'Fish Tank'), verb: L('捞鱼缸', 'Reach into the tank'), touch: L('伸手', 'Reach'), act: 'hold', lv: [4, 4], round: 1, free: 1, foot: [.72, .44, 1.1], give: { 4: 'diamond' }, quip: L('鱼什么都看见了', 'The fish saw everything') },
  // —— 豪宅、印钞厂、码头才有的
  jbox:   { name: L('首饰盒', 'Jewelry Box'), verb: L('掀开首饰盒', 'Open the jewelry box'), touch: L('掀盒', 'Open'), act: 'tap', lv: [2, 5], round: 1, loud: L('它唱起来了！', 'It plays a tune!'), give: { 2: 'bond', 3: 'watch', 4: 'watch2 ledger', 5: 'diamond jewel+watch' }, quip: L('原来是八音盒', 'Ah. A music box.') },
  wage:   { name: L('工资袋', 'Pay Packets'), verb: L('代领工资', "Collect everyone's pay"), touch: L('代领', 'Collect'), act: 'tap', lv: [1, 5], back: 1, free: 1, give: { 1: 'cash4', 2: 'cash7 cash8', 3: 'cash4+watch', 4: 'cash4+ledger', 5: 'cash4+ledger2' }, quip: L('全厂代打卡', 'Clocked in for everyone') },
  sheet:  { name: L('切坏的整版', 'Miscut Sheets'), verb: L('挑几张能花的', 'Pick the spendable ones'), touch: L('挑', 'Pick'), act: 'tap', lv: [1, 5], round: 1, free: 1, give: { 1: 'cash4 cash5', 2: 'cash8 bond', 3: 'bond2', 4: 'bond+ledger', 5: 'ledger2' }, quip: L('四舍五入都是真的', 'Close enough to real') },
  ring:   { name: L('救生圈', 'Life Ring'), verb: L('掀救生圈', 'Look behind the life ring'), touch: L('掀', 'Lift'), act: 'tap', lv: [1, 5], back: 1, free: 1, give: { 1: 'cash4', 2: 'cash7 bond', 3: 'watch bond2', 4: 'ledger watch2', 5: 'diamond ledger2' }, quip: L('它救了我的钱包', 'It saved my wallet') },
  crab:   { name: L('蟹笼', 'Crab Pot'), verb: L('掏蟹笼', 'Reach into the crab pot'), touch: L('掏笼', 'Reach'), act: 'tap', lv: [2, 5], round: 1, free: 1, loud: L('夹到了！', 'Pinched!'), give: PORT_CASH, quip: L('它夹得有道理', 'It had a point') },
};
/** 同一样小件换个地方换个叫法（模型不变），级别、里头装什么也能另写：发牌时给它记上 as = 地点 id。没写的照 NOOKS */
export const ALIAS = {
  mint: {
    bin:  { name: L('废票筐', 'Misprint Basket'), verb: L('踢翻废票筐', 'Tip the misprints'), quip: L('这几张明明没印歪', 'These came out just fine') },
    cool: { lv: [2, 5], give: { 2: 'watch', 3: 'watch', 4: 'watch2', 5: 'watch3' }, name: L('油墨桶', 'Ink Vat'), verb: L('捞油墨里的表', 'Fish a watch out of the ink'), quip: L('洗不掉了', 'That will never wash off') },
    bag:  { name: L('藏起来的布袋', 'Hidden Duffel'), quip: L('有人想提前退休', 'Someone planned to retire early') },
  },
  port: {
    lost: { give: PORT_CASH, name: L('海关没收箱', 'Customs Box'), verb: L('替海关再没收一次', 'Seize it all again'), touch: L('没收', 'Seize'), quip: L('二次没收', 'Seized twice') },
    bag:  { give: PORT_CASH, name: L('走私的布袋', "Smuggler's Duffel"), quip: L('报关单上写着土特产', 'Declared as souvenirs') },
    bin:  { give: { ...NOOKS.bin.give, 5: 'cash20+ledger cash24+watch' } },
    frame: { give: { ...NOOKS.frame.give, 3: 'cash32 cash36' } },
  },
};
/** 一处零碎的字和规矩。as = 有别名的地点 */
export const kindOf = (kind, as) => (as ? { ...NOOKS[kind], ...ALIAS[as]?.[kind] } : NOOKS[kind]);
/** 哪件家具能带哪几种：[种类…], x z 离家具正中几米（家具自己的朝向，+z 是正面）, y 多高；ask 平时不带，地图上那一件写了 { nook: 1 } 才带 */
export const HOST = {
  counter:   { k: ['tip', 'pig', 'heap'], x: 0, z: 0, y: 1.05 },
  glass:     { k: ['tip', 'pig'], x: 0, z: 0, y: 1.05 },
  corner:    { k: ['tip', 'pig'], x: 0, z: 0, y: 1.05 },
  kiosk:     { k: ['tip', 'pig'], x: 0, z: 0, y: 1.05 },
  security:  { k: ['tin'], x: 0, z: 0, y: 1.05 },
  workdesk:  { k: ['tin', 'heap'], x: .55, z: .1, y: .77 },
  boss:      { k: ['tin', 'pig'], x: .6, z: .1, y: .795 },
  counting:  { k: ['heap', 'tin'], x: 0, z: .05, y: .865 },
  tea:       { k: ['tin'], x: 0, z: 0, y: .458 },
  sofa:      { k: ['sofa'], x: .48, z: .12, y: .44 },
  bench:     { k: ['brief'], x: .35, z: 0, y: .46 },
  vending:   { k: ['vend'], x: 0, z: .4, y: 0 },
  atm:       { k: ['jam'], x: 0, z: .36, y: .92 },
  copier:    { k: ['copy'], x: 0, z: 0, y: 1.03 },
  cooler:    { k: ['cool'], x: 0, z: 0, y: 1.05 },
  cabinet:   { k: ['drawer'], x: 0, z: .25, y: .5 },
  archive:   { k: ['file'], x: -.4, z: .5, y: 0 },
  plant:     { k: ['pot'], x: .3, z: .42, y: 0 },
  planter:   { k: ['pot'], x: .4, z: .52, y: 0 },
  // 豪宅、印钞厂、码头的家具
  dining:    { k: ['tip', 'tin'], x: 1.39, z: .2, y: 1.045 },
  fireplace: { k: ['pig'], x: .842, z: -.04, y: .937 },
  wardrobe:  { k: ['drawer'], x: 0, z: .3, y: .12 },
  mirror:    { k: ['jbox'], x: -.06, z: .095, y: .735 },
  stand:     { k: ['jbox'], x: 0, z: 0, y: .97, ask: 1 },
  barrel:    { k: ['heap', 'tin'], x: 0, z: 0, y: 1.1 },
  inkvat:    { k: ['cool'], x: .23, z: .02, y: .705 },
  drum:      { k: ['tin', 'heap'], x: 0, z: 0, y: .977 },
  netpile:   { k: ['crab', 'bag'], x: .86, z: .16, y: 0 }, // 网堆正中趴着一只螃蟹，东西搁在它旁边
};
/** 单独摆、靠墙的几种：背面离正中几米（heist/plan.js 按它贴墙，模型也按它做） */
export const DEEP = { mouse: .16, lost: .27, frame: .11, wage: .12, ring: .1 };
