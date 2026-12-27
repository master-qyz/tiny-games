// 后台通行证：每条有名字的鱼一张。挂绳、卡套、撞色照片、名字、它自己那段 riff 画成的条码。见面卡与 Legends 墙共用。
import type { UiApi } from './api';
import type { NamedFish } from '../data/named/types';
import type { Species } from '../core/types';
import { AGAIN, NAMED } from '../data/named';
import { REGIONS } from '../data/regions';
import { SPECIES_MAP } from '../data/species';
import { hash } from '../core/rng';
import { T, t } from '../i18n';
import { h, svg } from './dom';
import { fishPic } from './dom-kit';
import { seaCol } from './theme';
import './pass.css';
/** 它的 riff 当条码：音高是条的高矮，时值是条的粗细；不够长就循环 */
export function riffBars(sp: Species, w = 200, ht = 34, seed = 0): SVGSVGElement {
  const N = (sp.motif as unknown as { notes?: unknown }).notes, raw = (Array.isArray(N) ? N : Array.isArray(sp.motif) ? sp.motif : []) as unknown[], v = raw.map((x) => (typeof x === 'number' ? x : Array.isArray(x) ? Number(x[0]) || 0 : Number((x as { n?: number })?.n) || 0)), l = v.length ? v : Array.from({ length: 7 }, (_, i) => hash(sp.id + i) % 8), lo = Math.min(...l), hi = Math.max(lo + 1, ...l); let x = 0, d = '';
  for (let i = 0; x < w - 2; i++) { const k = (l[i % l.length]! - lo) / (hi - lo), q = 2 + ((hash(sp.id + ':' + i) + seed) % 3) * 1.6, a = ht * (0.36 + 0.64 * k); d += `M${x.toFixed(1)} ${((ht - a) / 2).toFixed(1)}h${q.toFixed(1)}v${a.toFixed(1)}h${(-q).toFixed(1)}z`; x += q + 2.6; }
  return svg(`<svg viewBox="0 0 ${w} ${ht}" class="ps-bars" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>`);
}
export interface PassOpt { /** 没见过：只有剪影与问号 */ known?: boolean; /** 右上角小戳里的字，如「MET ×3」 */ stamp?: string; /** 只要卡面，不要挂绳（墙上密排时） */ bare?: boolean }
/** 尺寸由外层 font-size 定：卡宽 = 26em。做成按钮时外面自己包 */
export function pass(ui: Pick<UiApi, 'portrait' | 'portraitInto'>, n: NamedFish, o: PassOpt = {}): HTMLElement {
  const sp = SPECIES_MAP.get(n.id) ?? SPECIES_MAP.get(n.sp)!, known = o.known ?? true, no = [...NAMED, ...AGAIN].indexOf(n) + 1, deluxe = n.id.startsWith('yx_'), long = [...n.name].length > 14;
  const pic = fishPic(ui, sp, 640, 360, { known }); pic.removeAttribute('style'); // 大小归样式管
  return h('div.pass', { class: `${deluxe ? 'dx ' : ''}${known ? '' : 'un'}`, style: { '--pc': seaCol(n.region), '--p1': REGIONS[n.region].pal.shallow, '--p2': REGIONS[n.region].pal.deep }, role: 'img', 'aria-label': known ? n.name : t('Not met yet') }, !o.bare && h('i.ps-strap'), !o.bare && h('i.ps-clip'),
    h('div.ps-card', null, h('i.ps-slot'), h('div.ps-top', null, h('b.tt', null, deluxe ? t('DELUXE|~backstage pass') : t('BACKSTAGE|~backstage pass')), h('span.tt.n', null, T`No. ${String(no).padStart(2, '0')}`)), h('div.ps-art', null, pic), h('div.ps-in', null, h('b.ps-n.tt', { class: long ? 'long' : '' }, known ? n.name : t('???|~unknown fish')), h('span.ps-r', null, REGIONS[n.region].name), riffBars(sp)), o.stamp && h('em.ps-st.tt', null, o.stamp)));
}
