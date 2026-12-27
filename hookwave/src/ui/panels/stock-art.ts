// 鱼市里的小物件：饵、材料、碎冰。都是平涂色块加一道左上受光，与竿轮弦钩（gear-art）同一只手画的。
import type { BaitTag, MatId } from '../../core/types';
import { registry } from '../../sim/build';
import { hash } from '../../core/rng';
import { svg } from '../dom';

const INK = '#071427', p = (d: string, f: string, o = '') => `<path d="${d}" fill="${f}" ${o}/>`, l = (d: string, c: string, w: number, o = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${o}/>`, c = (x: number, y: number, r: number, f: string, o = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${o}/>`;
const hookEye = l('M32 10V4M29 4a3 3 0 1 1 6 0', '#CFE0EE', 2.4);
/** 按头一个标签画：看颜色与剪影就知道是哪一路饵 */
const BAIT: Record<string, string> = {
  worm: l('M14 44C10 30 24 30 24 40S38 52 40 38S30 18 46 16', '#FF7A8A', 9) + l('M14 42C11 31 23 31 24 38', '#FFB3BC', 2.4) + l('M36 45l4-4M39 34l5 1', '#C93A55', 2) + c(47, 15, 1.4, INK),
  shrimp: p('M46 14C24 8 10 22 14 38C17 50 30 54 38 49L33 43C26 44 23 38 25 32C28 24 36 24 46 26Z', '#FF8A5C') + l('M24 20l5 8M16 29l9 4M17 42l9-4', '#E5552F', 2.2) + p('M38 49l10 5-1-9z', '#FF5A3C') + l('M46 16Q56 10 58 20M46 19Q56 18 55 28', '#FF5A3C', 1.8) + c(42, 18, 1.8, INK),
  fish: p('M8 30C18 14 38 14 48 28L58 20V42L48 34C38 48 18 46 8 30Z', '#8FB8D8') + p('M26 17h9v28h-9z', '#FF8FA0') + l('M30.500 18v26M27 26h7M27 34h7', '#FFE0E4', 1.8) + c(15, 28, 2, INK),
  squid: p('M32 4C44 12 46 26 42 34H22C18 26 20 12 32 4Z', '#C98BFF') + l('M24 36Q20 46 24 56M29 36Q27 48 30 58M35 36Q37 48 34 58M40 36Q44 46 40 56', '#C98BFF', 4) + c(27, 29, 2.4, INK) + c(37, 29, 2.4, INK),
  plant: p('M32 58C14 48 12 28 32 6C52 28 50 48 32 58Z', '#5BD66E') + l('M32 58V16M32 44L21 34M32 44L43 34M32 32L24 25M32 32L40 25', '#1E7A4C', 2.4),
  shiny: hookEye + p('M32 10C44 18 46 36 32 48C18 36 20 18 32 10Z', '#FFD23F') + p('M32 10C26 20 25 36 32 48C18 36 20 18 32 10Z', '#FFF1A8') + l('M32 48v4q0 7 7 6', '#CFE0EE', 2.6),
  blood: p('M14 22h36l-4 34H18z', '#CFE0EE') + p('M14 22h36l-1 9H15z', '#E8344E') + `<ellipse cx="32" cy="22" rx="18" ry="6" fill="#B31E3C"/>` + l('M14 20Q32 0 50 20', '#CFE0EE', 2.6) + p('M22 28v10a3 3 0 0 0 6 0V28z', '#E8344E'),
  glow: `<g transform="rotate(38 32 32)">${`<rect x="25" y="8" width="14" height="48" rx="7" fill="#19E3FF"/><rect x="25" y="8" width="14" height="10" rx="5" fill="#F5FBFF"/><rect x="28" y="22" width="3.500" height="28" rx="1.700" fill="#fff" opacity=".7"/>`}</g>` + l('M8 20l5 3M10 34h5M54 44l-5-3M52 28h-5', '#19E3FF', 2.4),
  hot: p('M40 14C50 26 42 48 14 54C24 46 24 36 24 28C24 18 32 10 40 14Z', '#FF3B2F') + l('M31 20C27 28 28 36 24 44', '#FF8A7A', 2.6) + l('M39 15Q42 6 50 8', '#3AA655', 4.5),
  cold: p('M14 22L32 12L50 22V44L32 54L14 44Z', '#9BE8FF') + p('M14 22L32 32V54L14 44Z', '#CFF6FF') + p('M14 22L32 12L50 22L32 32Z', '#F5FEFF') + l('M38 40l6-4', '#fff', 2.6),
  song: l('M24 46V16L48 10V40', '#D4FF3A', 5) + `<ellipse cx="18" cy="47" rx="8.500" ry="6.500" fill="#D4FF3A" transform="rotate(-20 18 47)"/><ellipse cx="42" cy="41" rx="8.500" ry="6.500" fill="#D4FF3A" transform="rotate(-20 42 41)"/>` + l('M24 24L48 18', '#D4FF3A', 5),
  spirit: p('M32 6L39 25L58 32L39 39L32 58L25 39L6 32L25 25Z', '#B9A8FF') + p('M32 6L39 25L32 32L25 25Z', '#F0EAFF') + c(50, 14, 3, '#F0EAFF') + c(14, 50, 2.4, '#F0EAFF'),
};
const LURE = hookEye + p('M20 14C32 6 48 16 48 32C48 46 38 54 28 50C36 42 20 32 20 14Z', '#1FE0D2') + p('M20 14C32 6 48 16 48 32C40 22 30 16 20 14Z', '#FF4D5E') + c(27, 17, 3.2, '#F5FBFF') + c(27, 17, 1.5, INK) + l('M44 44v6a5 5 0 0 0 10 0M30 50v5a4 4 0 0 0 8 0', '#CFE0EE', 2.4);
export const baitArt = (id: string | null | undefined, cls = 'st-a') => { const b = id ? registry.baits.get(id) : null; return svg(`<svg viewBox="0 0 64 64" aria-hidden="true">${!b ? l('M32 8V38a10 10 0 0 0 20 0v-6M52 32l-5 5', '#CFE0EE', 4) + c(32, 8, 3.4, 'none', 'stroke="#CFE0EE" stroke-width="2.400"') : b.reusable ? LURE : BAIT[b.tags[0] as BaitTag] ?? LURE}</svg>`, cls); };

const HUE = ['#FF8A5C', '#1FE0D2', '#C98BFF', '#FFD23F', '#5BD66E', '#6EC8FF', '#FF8AC4', '#B6F23A'];
export function matArt(id: MatId | string, cls = 'st-a') {
  const [k, v] = id.split(':'), h1 = HUE[hash(v ?? k!) % HUE.length]!;
  const d = k === 'wood' ? [0, 1, 2].map((i) => `<rect x="${8 + i * 3}" y="${14 + i * 13}" width="44" height="11" rx="2" fill="${i % 2 ? '#C98F4E' : '#E3B878'}"/>` + l(`M${14 + i * 3} ${19.5 + i * 13}h22`, '#9C6A34', 1.6) + `<ellipse cx="${50 + i * 3}" cy="${19.5 + i * 13}" rx="3" ry="5.500" fill="#F3D9A8"/>`).join('')
    : k === 'iron' ? p('M10 44L18 26H46L54 44V50H10Z', '#7F93A8') + p('M18 26H46L54 44H10Z', '#B9C8D6') + p('M22 14h20l6 12H16z', '#D9E4EE') + p('M16 26h32v5H15z', '#8FA3B6')
      : k === 'silk' ? `<ellipse cx="32" cy="32" rx="24" ry="22" fill="#FFB84D"/>` + [0, 1, 2, 3].map((i) => l(`M${13 + i * 3} ${20 + i * 7}Q32 ${8 + i * 9} ${51 - i * 2} ${22 + i * 7}`, i % 2 ? '#FF7A2F' : '#FFE0A8', 3)).join('') + l('M50 42q8 4 6 12', '#FFB84D', 3.4)
        : k === 'scale' ? p('M32 6C48 16 54 34 46 46C40 56 24 56 18 46C10 34 16 16 32 6Z', h1) + p('M32 6C24 18 22 40 26 53C20 52 18 46 18 46C10 34 16 16 32 6Z', '#fff', 'opacity=".32"') + l('M22 44Q32 52 42 44M20 34Q32 44 44 34', INK, 2, 'opacity=".28"')
          : k === 'core' ? p('M32 4L54 20L46 52H18L10 20Z', h1) + p('M32 4L54 20L32 28L10 20Z', '#fff', 'opacity=".45"') + p('M10 20L32 28L18 52Z', '#fff', 'opacity=".2"') + p('M54 20L32 28L46 52Z', INK, 'opacity=".18"')
            : k === 'pearl' ? c(32, 32, 20, '#F1E8FF') + c(25, 25, 6, '#fff') + l('M18 42Q30 54 46 42', '#C9B4F0', 3)
              : c(32, 32, 24, h1) + c(32, 32, 17, '#fff', 'opacity=".28"') + p('M32 18l4 10 10 1-8 7 3 10-9-6-9 6 3-10-8-7 10-1z', INK, 'opacity=".7"');
  return svg(`<svg viewBox="0 0 64 64" aria-hidden="true">${d}</svg>`, cls);
}
const SP: Record<string, string> = {
  gourd: p('M24 6h16v8H24z', '#FF4D5E') + p('M20 16q0-3 4-3h16q4 0 4 3l3 8v30q0 5-5 5H22q-5 0-5-5V24z', '#6EC8FF') + p('M17 34q8-4 15 0t15 0v20q0 5-5 5H22q-5 0-5-5z', '#1B7FC4') + l('M23 24v24', '#fff', 3, 'opacity=".6"'),
  hat: p('M14 40Q14 12 32 12T50 40Z', '#FFD23F') + p('M22 38Q22 16 32 12Q14 12 14 40Z', '#fff', 'opacity=".35"') + p('M4 44Q32 30 60 44Q58 52 32 52T4 44Z', '#FFB300') + l('M14 38Q32 30 50 38', '#C97A00', 3),
  glove: p('M18 58V40L10 30q-3-5 1-7t7 3l4 5V12q0-4 4-4t4 4v14-16q0-4 4-4t4 4v17-13q0-4 4-4t4 4v26q0 6-4 11v7z', '#FF7A2F') + p('M16 48h32v12H16z', '#C93A1E') + l('M22 54h20', '#FFC08A', 2.6),
  bell: c(32, 10, 4, '#C97A00') + p('M32 12C46 12 46 28 48 38L54 46H10L16 38C18 28 18 12 32 12Z', '#FFC933') + p('M26 14C18 18 20 34 17 44H10L16 38C18 28 18 14 26 14Z', '#fff', 'opacity=".4"') + c(32, 51, 5.5, '#E5552F'),
  nail: p('M6 22h12v20H6zM46 22h12v20H46z', '#B9C8D6') + p('M18 25h28v14H18z', '#CFF6FF') + l('M19 32Q26 26 32 32T45 32', '#FF4D5E', 3) + l('M20 28h20', '#fff', 2) + l('M30 14l4-8M40 15l7-6M21 15l-6-5', '#FFC933', 3),
  prism: c(32, 32, 26, '#33507A') + c(32, 32, 20, '#0E2240') + c(32, 32, 15, '#19E3FF') + c(32, 32, 9, '#0B5CAD') + c(26, 25, 5, '#fff', 'opacity=".85"') + l('M12 32a20 20 0 0 1 6-14', '#fff', 2.4, 'opacity=".5"'),
  ember: p('M14 14h36v42H14z', '#E8344E') + p('M14 14h36v8H14z', '#FF8A7A') + p('M20 28h24v20H20z', '#33111C') + l('M24 33h16M24 38h16M24 43h16', '#FFB300', 3) + l('M24 9q3-4 0-7M32 9q3-4 0-7M40 9q3-4 0-7', '#FF8A5C', 2.4),
  mirror: p('M6 14q26-8 52 0l-3 22q-23 8-46 0z', '#33507A') + p('M11 18q21-6 42 0l-2 15q-19 6-38 0z', '#CFF6FF') + p('M14 32L28 15h8L22 34z', '#fff', 'opacity=".8"') + l('M32 40v16', '#8FA3B6', 5) + c(32, 57, 4, '#33507A'),
  pearlbox: p('M8 22L32 10L56 22V46L32 58L8 46Z', '#C98F4E') + p('M8 22L32 34V58L8 46Z', '#E3B878') + p('M8 22L32 10L56 22L32 34Z', '#F3D9A8') + `<text x="20" y="46" font-size="20" font-weight="900" fill="${INK}" text-anchor="middle" transform="skewY(26)" style="transform-origin:20px 40px">?</text>`,
  bait: p('M12 22h40l4 34q-24 6-48 0z', '#5BD66E') + p('M12 22h14l-6 36q-6 0-12-2z', '#fff', 'opacity=".28"') + l('M22 22q0-14 10-14t10 14', '#1E7A4C', 4) + c(32, 40, 9, '#F5FBFF') + l('M28 38q4-5 8 0t-4 7', '#1E7A4C', 3),
  drum: p('M8 20v26q24 14 48 0V20z', '#FF2BD6') + `<ellipse cx="32" cy="20" rx="24" ry="9" fill="#F5FBFF"/>` + l('M8 46q24 14 48 0M8 20v26M20 28v26M32 30v26M44 28v26M56 20v26', '#FFC933', 2.6) + l('M22 20q5-5 8 0t8-1', INK, 2),
  knot: l('M10 44C10 14 54 14 54 34S26 54 26 34S50 20 44 50', '#1FE0D2', 8) + l('M10 44C10 14 54 14 54 34S26 54 26 34S50 20 44 50', '#C8FFF8', 2),
  letter: p('M6 16h52v34H6z', '#F5FBFF') + p('M6 16l26 20 26-20z', '#CFE0EE') + l('M6 16l26 20 26-20', '#8FA3B6', 2) + p('M32 42c-9-6-9-13-4-13 3 0 4 3 4 3s1-3 4-3c5 0 5 7-4 13z', '#FF4D5E'),
};
export const wareArt = (id: string, cls = 'st-a') => (SP[id.replace('sp:', '')] ? svg(`<svg viewBox="0 0 64 64" aria-hidden="true">${SP[id.replace('sp:', '')]}</svg>`, cls) : matArt(id, cls));
let ice = '';
/** 碎冰：抖动网格上的不规则冰块，每块三个亮面。只画一次，存成背景图 */
export function iceUrl(): string {
  if (ice) return ice; const N = 13, S = 44, W = N * S; let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647), pt = Array.from({ length: (N + 1) * (N + 1) }, (_, k) => { const i = k % (N + 1), j = Math.floor(k / (N + 1)); return [i, j] as const; }), jit = pt.map(() => [(r() - 0.5) * 26, (r() - 0.5) * 26] as const);
  // 四边首尾相接：最后一列用第一列的抖动
  const at = (i: number, j: number) => { const q = jit[(j % N) * (N + 1) + (i % N)]!; return [i * S + q[0], j * S + q[1]] as const; }, tone = ['#E9F8FF', '#D2EEFB', '#BDE2F5', '#F7FDFF', '#A9D6EE']; let out = `<rect width="${W}" height="${W}" fill="#8FC3E0"/>`;
  for (let j = -1; j <= N; j++) for (let i = -1; i <= N; i++) { const g = (a: number, b: number) => { const ii = i + a, jj = j + b, q = at((ii + N) % N, (jj + N) % N); return [q[0] + (ii - ((ii + N) % N)) * S, q[1] + (jj - ((jj + N) % N)) * S] as const; }, A = g(0, 0), B = g(1, 0), C = g(1, 1), D = g(0, 1), mx = (A[0] + C[0]) / 2, my = (A[1] + C[1]) / 2, sh = (q: readonly [number, number]) => `${(mx + (q[0] - mx) * 0.9).toFixed(1)} ${(my + (q[1] - my) * 0.9).toFixed(1)}`, k = Math.abs((i + N) % N * 7 + ((j + N) % N) * 13 + (((i + N) % N) ^ ((j + N) % N)) * 5), m = `${(mx - 5 + (k % 5)).toFixed(1)} ${(my - 6 + (k % 7)).toFixed(1)}`;
    out += `<path d="M${sh(A)}L${sh(B)}L${sh(C)}L${sh(D)}Z" fill="${tone[k % 5]}"/><path d="M${sh(A)}L${sh(B)}L${m}Z" fill="#fff" opacity=".75"/><path d="M${sh(D)}L${sh(C)}L${m}Z" fill="#5FA6CF" opacity=".3"/>`; }
  return (ice = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${W}" viewBox="0 0 ${W} ${W}">${out}</svg>`)}")`);
}
