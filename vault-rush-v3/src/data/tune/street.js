// 老街的数。价格和庙会的钱在 eco.js
export const STREET = {
  siteMax: 2,        // 一晚最多几处工地（A 的节奏推演就是按 2 处算的）
  siteMaxAfter: 4,   // 结局以后，方便补完
  talkSec: 2.6,      // 气泡停留秒
  near: 8,           // 近处完整模型最多几个
  nearLow: 4,        // 低画质
  goReady: 1.2,      // 回街后几秒“今晚”能按
  unveilSec: 3.5,    // 一场揭幕几秒
  unveilSolo: 2,     // 一次回来最多单独演几场，多的合成一个大景
  combineSec: 10,    // 拼装
  boardSec: 1.6,     // 伙计爬车
  newsKeep: 8,       // 留几期报纸
  richGood: 1.4, richBig: 2,   // 收入是尺子的几倍算“大丰收”
  salute: 6,         // 门卫几米内敬礼
};
