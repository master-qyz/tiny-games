// 在 Kit 合批前认原稿的色号，染色只换 RGB。解码已经按连通块算过长轴，发卷直接借用。
import { PERSONAL, RIM_UNIT, BARE, SOLE_TOP, CAST_FINISH, HEAD_FINISH, PART_FINISH, FINISH } from '../data/tune/surfaces.js';

// 这些料都不是金属。y 的负半轴存反光，z 的小数存绒边，取整仍是材质号。手机不用逐像素查整张表。
export const surfaces = Object.fromEntries(Object.entries(FINISH).map(([name, [id, rough, spec, rim]]) => [name, [rough, -spec, -id - rim / RIM_UNIT]]));
const replaceable = new Set(['vinyl', 'satin', 'fabric', 'gloss', 'paint', 'rubber', 'matte']);
const hair = [surfaces.hair, surfaces.hairY, surfaces.hairZ];
export function characterSurface(d, body, stock) {
  const folk = d.id.startsWith('folk_cast_'), who = folk ? d.id.slice('folk_cast_'.length) : d.id.replace(/(Cast|Head|Collar)?\d*$/, '');
  if (d.id.endsWith('Shadow') || d.id.startsWith('swatHead')) return;
  const rules = CAST_FINISH[who], props = stock && folk && PERSONAL[who], mats = d.mats.map((m) => m.split(' '));
  const shut = folk && !d.mats.includes('gloss fff1cc'); // 没有眼白的是笑眯了眼的人：那两道黑是睫毛，不是眼珠，别留水光
  return (node, i, axis, top) => {
    if (folk && node.startsWith('s')) return;
    const part = folk ? node.slice(1) : node || body, [surf, c] = mats[i];
    if (shut && surf === 'gloss' && c === '31181b') return hair[axis];
    if (!replaceable.has(surf) || surf === 'gloss' && part !== 'nose' && part !== 'visor') return;
    if ((part === 'shoe' || part === 'shoes') && top <= SOLE_TOP) return surfaces.sole;
    if (surf === 'rubber' && part !== 'belt' && part !== 'sole') return;
    const skin = folk && c === BARE && (part === 'arms' || part === 'legs' || part === 'shirt' || part === 'collar');
    // 道具可以单独取走，也可以跟手一起装。木勺、杖和扇骨的木纹跟着长轴。
    const name = props?.[part + ':' + c] || props?.[part] || rules?.[part + ':' + c] || (skin ? 'skin' : folk && part === 'head' && HEAD_FINISH[c]) || rules?.[part] || PART_FINISH[part];
    if (name === 'wood') return [stock.wood[0], 0, stock.wood[2] - axis];
    return name === 'hair' ? hair[axis] : surfaces[name] || stock?.[name];
  };
}
