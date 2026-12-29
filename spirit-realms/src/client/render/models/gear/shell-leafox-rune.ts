import full from './leafox-rune.png';
import half from './leafox-rune-half.png';
import type { P3 } from './shell';

export const FOX_RUNE = { full, half };
/** 与 tools/leafox-rune.py 共用 4×4 格，裙和长刃各占两格。原点在左上，留边防缩小时串色 */
export function tile(i: number, u: number, v: number): [number, number] {
  const x = Math.min(1, Math.max(0, u)), y = Math.min(1, Math.max(0, v));
  return [(i % 4 * 128 + 14 + x * 100) / 512, ((i >> 2) * 128 + 14 + y * (i === 4 || i === 7 ? 228 : 100)) / 512];
}

export function armorUV(id: string, [x, y, z]: P3, loose: boolean, hip: number, shoulder: number): [number, number] {
  const w = loose ? 1.05 : 1, u = Math.abs(x) / w, h = y - (loose ? .02 : 0) * Math.min(1, Math.max(0, (y - 1.18) / .14));
  switch (id) {
    case 'back': return tile(0, u / .131, (1.372 - h) / .168);
    case 'breast': return tile(1, u / .138, (1.376 - h) / .272);
    case 'spine1': return tile(2, u / .118, (1.266 - h) / .12);
    case 'spine2': return tile(2, u / .095, (1.206 - h) / .124);
    case 'pauldron1': {
      const a = (x - (loose ? .110 : .104)) / (loose ? .153 : .169);
      return tile(3, a, (1.394 - h - .06 * a) / .082);
    }
    // 沿长尖的斜率去掉裙摆外撇量，再把侧面、正面接到背片右边
    case 'skirt2': return tile(4, (u - .044 - (1.034 - y) * .34 + .8 * Math.max(0, z / w + .132)) / .31, (1.034 - y) / .458);
    case 'bracer': return tile(6, .5 + Math.atan2((loose ? .004 : .008) - z, x - shoulder + .001) / 5.2, (1.106 - y) / .25);
    case 'shin': case 'calf': return tile(9, .5 + (x - hip) / (loose ? .21 : .166), (.51 - y) / .35);
    case 'knee': return tile(10, .5 + (x - hip) / (loose ? .24 : .20), (.61 - y) / .17);
    case 'skirt1': return tile(12, (u - .044 + .5 * (z / w + .15)) / .28, (1.05 - y) / .154);
    case 'belt': return tile(13, (u - .022) / .12, (1.13 - y) / .075);
    case 'pauldron2': case 'pauldron3': return tile(14, (x - .13) / .12, (id === 'pauldron2' ? 1.29 - h : 1.24 - h) / .11);
    case 'ankle': return tile(5, Math.abs(x - hip) / .12, (y - .145) / .18);
    case 'sole': return tile(15, Math.abs(x - hip) / .11, (z + .12) / .31);
    case 'strap': case 'flank': case 'collar': return tile(15, (z + .17) / .34, (1.43 - h) / .3);
    default: return tile(15, u / .16, (1.75 - y) / .72);
  }
}
