// 小试玩的说明文字：和正式版哪里不同、怎么操作、怎么放到主屏幕。开始页和暂停页共用。
import { h } from '../core/util.js';
import { KEYCAP, MOUSECAP } from '../core/input.js';
import { icon } from '../ui/icons.js';

const cap = (t) => h('kbd.cap', t);
/** 主屏幕图标的名字，和 vite.config.js 里写进网页的一致 */
const APP = '追逐小试玩';

/** 头一回玩的人也得看懂：先三条基本的，再讲这次试的。[图标, 短标题, 一句话] */
export const chaseRules = (touch) => { const key = touch ? '红色大键' : ` ${KEYCAP.action} 键`; return [
  ['bag', '搬钱', `走到钱边上按住${key}就拿。拿满了回到车尾，自动装车。`],
  ['tab_van', '开走', `走到驾驶门边按住${key}就开车。装上车的才算你的。`],
  ['power', '被抓住', `连点${key}挣脱。一单能挣脱 3 次，再被抓就失手。`],
  ['watch', '镇店货', '金库里「行长的怀表」。一抱就响铃，保安来追。不拿也行。'],
  ['lock', '路会被封', '卷闸砸下来，封掉一条路。来时的路不一定走得通。'],
  ['route', '跟着脚印走', '侧窗会弹开，地上亮起脚印，跟着就能绕出去。'],
  ['fragile', '抱稳了走', '抱着它不能跑，撞墙会掉价。头一下被扑，它替你挡。'],
  ['arm', '扑上车', `到车尾按住${key}就扑上去，保安贴得近时点一下就行。`],
]; };
export const ruleList = (touch) => h('ul.tc-rules', chaseRules(touch).map(([ic, t, d]) => h('li', icon(ic), h('span', h('b', t), d))));

/** 屏幕上几个图标是什么意思。开始页放不下，写在暂停页里 */
export const iconList = () => h('ul.tc-icons', [['star', '星星', '通缉星级。钟走完后待得越久越多，这次没有警察追，不用管'], ['vest', '背心旁的数', '还能挣脱几次'], ['flash', '罐子旁的数', '还剩几颗闪光弹']].map(([ic, t, d]) => h('li', icon(ic), h('span', h('b', t), d))));

/** 操作：[[键…], 说明] */
const KEYS = {
  touch: [[['摇杆'], '走路，推到圈外是跑'], [['红键'], '拿东西、撬锁、扑上车'], [['青键'], '抛出去或放下'], [['金键'], '闪光弹，每单一颗']],
  board: [[[KEYCAP.move], '走路'], [[KEYCAP.run], '跑'], [[KEYCAP.action, MOUSECAP.action], '拿东西、撬锁、扑上车'], [[KEYCAP.throw, MOUSECAP.throw], '抛出去或放下'], [[KEYCAP.tool], '闪光弹，每单一颗'], [['Esc'], '暂停']],
};
const keysOf = (ctx) => KEYS[ctx.input.touch ? 'touch' : 'board'];
/** 开始页用的一排小键帽 */
export const keyRow = (ctx) => h('div.tc-keys', keysOf(ctx).map(([k, t]) => h('span', k.map(cap), t)));
/** 暂停页用的对照表，样子同正式版 */
export const keyTable = (ctx) => h('dl.keys', keysOf(ctx).flatMap(([k, t]) => [h('dt', k.map((x, i) => [i ? ' ' : '', cap(x)])), h('dd', t)]));

/** 从主屏幕打开的说明。小试玩不认网址里带的进度，所以如实讲：从图标进来是从头记 */
export function homeGuide({ state, screen: s }) {
  const n = state.d.chase.n;
  return h('div',
    h('p', s.ipad ? 'iPad 浏览器的全屏带着一个关不掉的系统手势：手指往下滑就退出，拉摇杆很容易碰到。从主屏幕打开没有地址栏，也不会误退：' : '这个浏览器不让网页直接全屏。从主屏幕打开没有地址栏，效果一样：'),
    h('ol.steps',
      h('li', '点浏览器地址栏旁的分享按钮', icon('share')),
      h('li', '往下找到「添加到主屏幕」，点「添加」', h('small', '有「作为网页 App 打开」的开关就让它开着')),
      h('li', `从主屏幕上的「${APP}」图标进来`)),
    h('p.note', n ? `从图标进来会从第 1 单重新记。这里已经打了 ${n} 单，想留着的话，先去成绩单点「复制结果」。` : '从图标进来是单独记账的，想用图标玩，最好现在就加，再开始打第 1 单。'));
}
