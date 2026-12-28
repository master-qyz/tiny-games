// 老街的数。价格和庙会的钱在 eco.js
export const STREET = {
  siteMax: 2,        // 一晚最多几处工地（A 的节奏推演就是按 2 处算的）
  siteMaxAfter: 4,   // 结局以后，方便补完
  setsFrom: 3,       // 打过几单，道具页才露出“三套搭配”
  talkSec: 2.6,      // 气泡停留秒
  near: 8,           // 近处完整模型最多几个
  nearLow: 4,        // 低画质
  goReady: 1.2,      // 回街后几秒“今晚”能按
  unveilSec: 3.5,    // 一场揭幕几秒
  unveilSolo: 2,     // 一次回来最多单独演几场，多的合成一个大景
  combineSec: 10,    // 拼装
  boardSec: 1.6,     // 伙计爬车
  newsKeep: 8,       // 留几期报纸
  reactOnce: 1,      // 街坊学你上一单：一次回街最多演几件
  reactRest: 8,      // 演过的那件，隔几次回街才许再演
  richGood: 1.4, richBig: 2,   // 收入是尺子的几倍算“大丰收”
  salute: 6,         // 门卫几米内敬礼
  payHold: .4,       // 花钱要按住几秒：不能退款，这一按就是确认
  raise: .6,         // 动工那一下脚手架几秒长出来
  rowSec: .18,       // 小票一行一行出，隔几秒
  sumSec: .7,        // 合计跳数几秒
  ticketStay: 2.2,   // 小票念完再停几秒，自己收成左上角的小纸角
  sway: 6,           // 标题页镜头左右摇几度
  swaySec: 34,       // 摇一个来回几秒
  tap: 10,           // 手指挪了几像素以内算点一下
  panKey: 9,         // 右摇杆推到底，街一秒挪几米
  nodesMax: 12,      // 手柄能走到的街坊最多几个
  past: 2.5,         // 老照片里的老街几秒没搭好就只留金猫和基座
};
