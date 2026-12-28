// 窗口开多大、开在哪。纯函数，不碰 Electron，测试里直接跑。
// 玩家在设置里选的是 'full' 或 '1280x800' 这样的字，存在偏好里；窗口真正停在哪、拖成多大，另记在 window.json：
//   { mode:'1280x800' 拖之前选的是哪一档, bounds:{ x, y 外框左上角, width, height 里面画面的大小 }, frame:{ width, height } 边框和标题栏占多少, max 最大化着 }
const SIZE = /^(\d{3,5})x(\d{3,5})$/, FRAME = { width: 0, height: 32 }; // 头一次开还不知道标题栏多高，先按 32 留
exports.MIN = { width: 854, height: 480 };  // 再小界面就排不下了
exports.USUAL = '1280x800';                 // 没选过时的窗口大小

const sized = exports.sized = (w) => SIZE.test(w || '');
/** '1600x900' → { width, height }；'full'、空的、乱写的 → 默认大小 */
const size = exports.size = (w) => { const [, a, b] = SIZE.exec(sized(w) ? w : exports.USUAL); return { width: +a, height: +b }; };
/** 两个矩形重叠的面积 */
const over = (a, b) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
const ok = (b) => !!b && ['x', 'y', 'width', 'height'].every((k) => Number.isFinite(b[k])) && b.width > 0 && b.height > 0;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));

/**
 * 窗口放哪 → { x, y, width, height, max }。want：选的那一档；mem：上面那张表；areas：每块屏幕去掉任务栏以后的矩形，第一块是主屏。
 * 还是上次那一档，就回到上次拖到的样子；换了档，在它所在的那块屏幕正中开；那块屏幕拔掉了，回主屏正中。
 */
exports.place = (want, mem, areas) => {
  const b = ok(mem?.bounds) ? mem.bounds : null, f = mem?.frame || FRAME, home = b && areas.map((a) => [over(b, a), a]).sort((x, y) => y[0] - x[0])[0], seen = !!home && home[0] > b.width * b.height * .3; // 露出来不到三成就算丢了
  const a = seen ? home[1] : areas[0], same = seen && (!sized(want) || mem.mode === want), s = same ? b : size(want), room = { width: a.width - f.width, height: a.height - f.height };
  const width = Math.round(Math.min(s.width, room.width)), height = Math.round(Math.min(s.height, room.height));
  const at = (k, d, n) => Math.round(same ? clamp(b[k], a[k], a[k] + room[d] - n) : a[k] + (room[d] - n) / 2);
  return { x: at('x', 'width', width), y: at('y', 'height', height), width, height, max: same && !!mem.max };
};
/** 玩家的语言：系统里排在前面的中文或英文；都没有就给第一个，游戏自己会落到英文 */
exports.lang = (list) => (list || []).find((x) => /^(zh|en)/i.test(x)) || list?.[0] || 'en';
