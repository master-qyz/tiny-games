// 地图总表：MAPS[地点 id]，缺省字段在这里一次补齐，读的人不用各写各的。
//   六家银行 + casino mansion mint port + zero1 zero2 drill（零号金库两幕、小活三）。坐标写法见各张图的文件头。
//   补齐以后一定有：rooms[] cuts[] cracks[] windows[]（window = windows[0] ?? null）。
//   特殊地点没有 cat truck signX spawn low，读的人写 ?.
// 换新图只动 RAW 这一行：RAW = { ...banks.js 的 MAPS, ...special.js 的 MAPS, ...zero.js 的 MAPS }，三个文件都按 id 导出 MAPS，不用自己补缺省。
import { MAPS as OLD } from '../../heist/maps.js';
import { banks, isPlace, placeOf } from '../places.js';

const RAW = Object.fromEntries(OLD.map((m, i) => [banks()[i].id, m]));
const SIDE = { id: 'window', n: 1, dir: 'h', name: ['侧窗', 'Side Window'] };

/** 一张图补齐缺省。原图不改，没写的才补。单独核对某一张图（还没进总表的）也先过它 */
export function fillMap(id, m) {
  const windows = (m.windows ?? (m.window ? [m.window] : [])).map((w) => ({ ...SIDE, ...w })), lid = isPlace(id) && placeOf(id).kind === 'special';
  return {
    ...m, windows, window: windows[0] ?? null, cuts: m.cuts || [],
    rooms: (m.rooms || []).map((r) => (lid ? { lid: true, ...r } : r)), // 特殊地点不发牌，但房间照样盖着
    cracks: (m.cracks || []).map((c) => ({ n: 1, ...c })),
  };
}
export const MAPS = Object.fromEntries(Object.entries(RAW).map(([id, m]) => [id, fillMap(id, m)]));
