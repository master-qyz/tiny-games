// 身体和车的底：没有任何升级时的样子。game/stats.js 拿它打底，再盖上底子（data/gear.js 的 eff），最后交给口袋（game/kit.js 的 applyKit）。
// 银行、撤离、插件读 S.run.stats.xxx，只认这里列出来的名字；run.test 会查有没有人写了表上没有的
export const BODY = {
  // —— 搬
  bagCap: 2, grabRate: 5.5, stackRate: 2.4, comboRate: 1,        // 背包几格；每秒扫几捆；每秒叠几根；连扫提速倍数
  stackMax: 8, sackMax: 1, sway: .8, holdRate: 1, fragile: .8,   // 金塔最多几根；一次扛几袋；塔晃；按住类动作倍数；磕碰掉成色倍数
  throwRange: 7, loadSlow: 1,                                    // 扔多远（米）；负重减速倍数
  // —— 跑
  moveSpeed: 4.3, sprint: 1.55, stamina: 100, staminaDrain: 17, regen: 22, canRun: true, // 走多快；冲刺倍数；体力；每秒耗多少、回多少；能不能跑
  // —— 开锁、切割、钻
  lockZone: 1, lockPins: 3, cutTime: 3.6, drillTime: 6,          // 亮区倍数；撬几道；切玻璃几秒；钻机几秒
  // —— 安保
  timeBonus: 0, noise: 1, guardSpeed: 1, waveGap: 1, hearts: 3, stun: 1, camOff: 0, // 多安静几秒；响声扣钟倍数；保安速度倍数；增援间隔倍数；能挣脱几次；被抓硬直倍数；摄像头失灵的时间占比
  // —— 大件
  hasJack: true, jackSpeed: 1, hasWinch: false, winchSpeed: 1, noBig: false, bigOK: true, // 地牛；推多快；绞盘（第 5 章起直接送）；拖多快；大件一律装不下（小跑车）；大件能不能搬（总开关）
  // —— 车
  vanSlots: 12, topSpeed: 1, loadPenalty: .24, handling: 1, armorHP: 100, spikeProof: false, // 几格；极速倍数；满载慢几成；操控；车况；不怕钉刺带
  nitroCap: 1, nitroGain: 1, nearBonus: 1, hitMult: 1,           // 几罐；回充倍数；擦车奖倍数；挨撞倍数
};
