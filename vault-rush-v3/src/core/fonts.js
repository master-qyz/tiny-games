// 网络字体：绝不阻塞启动。Google 字体连不上（或很慢）时先用系统字体开玩，晚到了再补上。
// 中英两套：英文版大字用 Lilita One（圆、粗、不占地方，和黄油体最近），正文 Barlow Semi Condensed；故意留中文的招牌单独取那几十个字
import { EN, Z } from '../i18n.js';

const CJK = '"Noto Sans SC","PingFang SC","Microsoft YaHei","WenQuanYi Zen Hei",sans-serif';
/** 画在贴图上的字用这三样，别再各写各的 */
export const FONT = EN
  ? { display: `"Lilita One","ZCOOL QingKe HuangYou",${CJK}`, body: `"Barlow Semi Condensed","Barlow Condensed",${CJK}`, num: `"Barlow Condensed","Arial Narrow",${CJK}`, face: '"Lilita One"' }
  : { display: `"ZCOOL QingKe HuangYou",${CJK}`, body: CJK, num: `"Barlow Condensed","Arial Narrow",${CJK}`, face: '"ZCOOL QingKe HuangYou"' };
/** 英文版里照样写中文的招牌（老街本来就是唐人街那种地方）要用到的字。加招牌时补在这里，rules.test 会对着源码查 */
export const KEEP = Z('一七万三上专业东丰中乐九二五京人仓件会修倒元光农冰冲刨剪功加包北医华南卖卡厅发古台号合吉同向吧周味咖品商啡喜嗝器团国土场坏坚城声夜大天头好如始字安完宝室家富寿将小局山岛工巨市师平年广店座康廉张当录影彩心快忙快急怀恭恩惠意慢成戏手打扫批报招排接搬摄收放新旅日旧明星时昼晚暂普晓更最月服望期本朱机杂来杯桌档桑械梦楼欢正武民汇汤汽没油洋洗活派流海浮涮润港湖满演火灯点炒烤烧热煮照熟熨牌物特狂猪猫王珍球生用电男画百的皮盈码碟福票祥禁秒空站第笔签粉粮精糖系紫红约级纸线组终结绸维网置美羊老聚职肉胶脑脸膏自舞舟船良色艺节花茶药菜营虎虾行表衣装西视记设证财货质贴费贺超路跑车转辣达运还进远迎连送通道邮部配酒醒里重金针钟钱钻铜铺银锅锋锁镜长门开闹间闲队阿附陆降院除隆集雀零雅雨需震霄霓青面音项预领题风飞食餐饭饮饱饺饼馆馋香馨高鬼魂魔鱼鲜鸡鸣鸭鸿麻黄黑齐龙');
const EN_CSS = ['https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800&family=Barlow+Semi+Condensed:wght@500;700&family=Lilita+One&display=swap',
  'https://fonts.googleapis.com/css2?family=ZCOOL+QingKe+HuangYou&display=swap&text=' + encodeURIComponent([...new Set(KEEP)].join(''))];

const pre = globalThis.document?.getElementById('fonts-pre'); // index.html 里的 preload，中文地址只写在那里；桌面版换成包里自带的
export const fontState = { css: false }; // 样式表是否已经生效
const sheet = (href) => new Promise((ok) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.onload = () => ok(true); l.onerror = () => ok(false); document.head.append(l); });
/** 字体样式表到位时为 true，取不到为 false；网络悬着时一直不落定，等待方必须自己限时 */
export const fontCss = new Promise((ok) => {
  if (!pre) return ok(false); // 没有网络字体的页面（tools/gallery）
  const out = /^https:\/\/fonts\.googleapis\.com/.test(pre.href), urls = EN && out ? EN_CSS : [pre.href]; // 桌面版那份自带的样式表里两种语言都有
  sheet(urls[0]).then((on) => { fontState.css = on; ok(on); }); if (urls[1]) sheet(urls[1]);
});
/** 最多等 ms 毫秒 */
export const fontCssIn = (ms) => Promise.race([fontCss, new Promise((r) => { setTimeout(r, ms, false); })]);
/** 往贴图上写字以前叫一次：把这几句要用的字形取回来。最多等 ms 毫秒，到没到都往下走；没到的话返回 false，靠重画机制补上 */
export async function fontsFor(texts, ms = 700) {
  if (!document.fonts?.load) return false; const s = [...new Set([].concat(texts).join(''))].join('') || Z('金');
  try { return await Promise.race([fontCssIn(ms).then((on) => on && Promise.all([document.fonts.load('40px ' + FONT.face, s), document.fonts.load('700 40px "Barlow Condensed"', s)]).then(([a]) => a.length > 0)), new Promise((r) => { setTimeout(r, ms, false); })]); } catch { return false; }
}
