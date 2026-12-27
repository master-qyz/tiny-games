// 比例尺：这条鱼站在两样认得的东西旁边有多大。全是单色剪影，立在同一条线上。
import type { Species } from '../core/types';
import { t } from '../i18n';
import { lenText, svg } from './dom';
import { fishSvg } from './portrait-fish';
interface Ref { name: string; /** 横着的算长，竖着的算高，米 */ len: number; up?: boolean; vb: [number, number]; d: string }
const REF: Ref[] = [
  { name: t('Your hand|~size compare'), len: 0.18, vb: [100, 50], d: 'M3 28C3 19 12 16 22 16h16c-5-5-8-9-4-12 5-3 12 3 18 8l34-4c8-1 9 7 1 9l-22 3 27-1c8 0 8 8 0 9l-27 1 24 2c7 1 6 8-1 8l-26-2 18 4c6 2 4 8-2 7L46 41C30 46 14 44 8 40 4 37 3 33 3 28Z' },
  { name: t('Biscuit|~size compare, a cat'), len: 0.6, up: true, vb: [70, 100], d: 'M18 4l8 12c5-2 11-2 16 0l8-12c4 9 5 17 3 25 3 8-1 14-6 18 9 9 14 22 13 41 6-2 7-9 5-17-1-5 5-6 7-1 4 13 0 26-14 28H12C4 98 5 90 11 88 9 71 12 57 21 47c-5-4-9-10-6-18-2-8-1-16 3-25Z' },
  { name: t('You|~size compare'), len: 1.7, up: true, vb: [44, 100], d: 'M22 1c6 0 10 4 10 10s-4 11-10 11S12 17 12 11 16 1 22 1Zm-9 23h18c6 0 9 4 10 10l3 22c0 5-6 5-7 1l-4-17v18l2 38c0 5-9 5-10 1l-3-33-3 33c-1 4-10 4-10-1l2-38V40L7 57c-1 4-7 4-7-1l3-22c1-6 4-10 10-10Z' },
  { name: t('Your skiff|~size compare'), len: 5, vb: [100, 40], d: 'M2 18c22 3 62 3 96-6-3 14-9 24-19 26H16C8 38 3 28 2 18Zm8-14h5v12h-5ZM30 6h22v9H30Z' },
  { name: t('A bus|~size compare'), len: 12, vb: [100, 32], d: 'M4 2h88c4 0 6 3 6 7v17h-8a7 7 0 0 0-14 0H26a7 7 0 0 0-14 0H2V6c0-2 1-4 2-4ZM8 7v8h14V7Zm18 0v8h14V7Zm18 0v8h14V7Zm18 0v8h14V7Zm18 0v8h13l-2-8ZM19 21a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm64 0a5 5 0 1 1 0 10 5 5 0 0 1 0-10Z' },
  { name: t('Backbeat Light|~size compare, a lighthouse'), len: 26, up: true, vb: [44, 100], d: 'M22 1l9 9v10h4v5h-3l6 74H6l6-74H9v-5h4V10Zm-4 12v7h8v-7Z' },
  { name: t('Backbeat|~size compare, an island'), len: 460, vb: [100, 40], d: 'M0 40c10-3 15-10 24-13 7-10 13-17 22-14V2h5v12c10 2 14 9 20 15 10 1 20 5 29 11Z' },
];
export function scaleArt(sp: Species, len: number) {
  const pick = REF.filter((r) => { const k = r.len / len; return k > 0.08 && k < 9; }).sort((a, b) => Math.abs(Math.log(a.len / len)) - Math.abs(Math.log(b.len / len))).slice(0, 2).sort((a, b) => a.len - b.len);
  const wOf = (r: Ref) => (r.up ? (r.len * r.vb[0]) / r.vb[1] : r.len), hOf = (r: Ref) => (r.up ? r.len : (r.len * r.vb[1]) / r.vb[0]), W = 460, H = 92, gap = 30, base = 70, tw = (s: string) => [...s].reduce((a, q) => a + (q > '\u2e7f' ? 14 : 8.4), 0), total = len + pick.reduce((a, r) => a + wOf(r), 0), k = Math.min((W - gap * pick.length - 90) / total, 66 / Math.max(len * 0.44, ...pick.map(hOf)));
  const fw = len * k, f0 = Math.max(fw, tw(lenText(len))); let x = 4, s = `<g class="sc-me" transform="translate(${x + (f0 - fw) / 2} ${base - fw * 0.44}) scale(${fw / 200})">${fishSvg(sp.look, { sil: true }).replace(/<svg[^>]*>|<\/svg>/g, '')}</g><text class="sc-me" x="${x + f0 / 2}" y="${base + 18}">${lenText(len)}</text>`; x += f0 + gap;
  for (const r of pick) { const w = wOf(r) * k, c = Math.max(w, tw(r.name)); s += `<g transform="translate(${x + (c - w) / 2} ${base - hOf(r) * k}) scale(${w / r.vb[0]})"><path fill-rule="evenodd" d="${r.d}"/></g><text x="${x + c / 2}" y="${base + 18}">${r.name}</text>`; x += c + gap; }
  return svg(`<svg viewBox="0 0 ${Math.max(200, Math.round(x - gap + 6))} ${H}" class="sc-scale" aria-hidden="true">${s}</svg>`);
}
