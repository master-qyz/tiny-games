// 在 Kit 合批前认原稿的色号，染色只换 RGB。解码已经按连通块算过长轴，发卷直接借用。
import { RIM_UNIT, BARE, SOLE_TOP, CAST_FINISH, HEAD_FINISH, PART_FINISH, FINISH } from '../data/tune/surfaces.js';

// 这些料都不是金属。y 的负半轴存反光，z 的小数存绒边，取整仍是材质号。手机不用逐像素查整张表。
const surfaces = Object.fromEntries(Object.entries(FINISH).map(([name, [id, rough, spec, rim]]) => [name, [rough, -spec, -id - rim / RIM_UNIT]]));
const replaceable = new Set(['vinyl', 'satin', 'fabric', 'gloss', 'paint', 'rubber', 'matte']);
const hair = [surfaces.hair, surfaces.hairY, surfaces.hairZ];
export function characterSurface(d, body) {
  const folk = d.id.startsWith('folk_cast_'), who = folk ? d.id.slice('folk_cast_'.length) : d.id.replace(/(Cast|Head|Collar)?\d*$/, '');
  if (d.id.endsWith('Shadow') || d.id.startsWith('swatHead')) return;
  const rules = CAST_FINISH[who], mats = d.mats.map((m) => m.split(' '));
  return (node, i, axis, top) => {
    if (folk && node.startsWith('s')) return;
    const part = folk ? node.slice(1) : node || body, [surf, c] = mats[i];
    if (!replaceable.has(surf) || surf === 'gloss' && part !== 'nose' && part !== 'visor') return;
    if ((part === 'shoe' || part === 'shoes') && top <= SOLE_TOP) return surfaces.sole;
    if (surf === 'rubber' && part !== 'belt' && part !== 'sole') return;
    const skin = folk && c === BARE && (part === 'arms' || part === 'legs');
    const name = rules?.[part + ':' + c] || (skin ? 'skin' : folk && part === 'head' && HEAD_FINISH[c]) || rules?.[part] || PART_FINISH[part];
    return name === 'hair' ? hair[axis] : surfaces[name];
  };
}
