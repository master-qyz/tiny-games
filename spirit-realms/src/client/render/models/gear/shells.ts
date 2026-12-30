import { buildSix, crests } from './shell-sigil-six';
/**
 * 专属灵甲登记表：灵兽 → 甲/遁/器/刃各自的构建函数。登记了就用专属的，没登记的先用 ghost.ts 把现有模型画成灵体。
 * 青叶狐是样例：外形定稿后只换 shell-leafox.ts 一个文件，这里不用动。
 */
import type * as THREE from 'three';
import type { ActiveSlot, WeaponType } from '../../../../shared/types';
import { beamColor } from '../../glow';
import { ghostPal, type GhostPal } from './ghost';
import { pick, type ShellPal } from './shell';
import { buildLeafox } from './shell-leafox';
import { forgeArmor } from './shell-forge-armor';
import { forgeStep, forgeRelic } from './shell-forge-kit';
import { forgeEdge } from './shell-forge-edge';
import type { CrestId } from './shell-crest';
import { crestArmor } from './shell-crest-armor';
import { crestStep, crestRelic } from './shell-crest-kit';
import { crestEdge } from './shell-crest-edge';
import type { WingMeta } from './wing';
import { buildSigil } from './shell-sigil';
import { ULT_BEASTS } from '../../../../shared/data/ult-beasts';
import { getSpecies } from '../../../../shared/data';
import { lightArmor } from './shell-light';
import { buildLeafoxEdge } from './shell-leafox-blade';
import { LEAFOX_PAL, buildLeafoxWheel } from './shell-leafox-wheel';

type Geo = THREE.BufferGeometry;
export interface ShellSet {
  pal: ShellPal; wing?: WingMeta;
  /** 甲：骨架坐标(脚底 y=0)；loose=裤腿宽松的少年身材 */ armor?(loose: boolean): Geo;
  /** 遁：同上，蒙在腿脚或背上 */ step?(loose: boolean): Geo;
  /** 全身唯一一处夸张的主部件：只在变身时显现，只取甲位那只灵兽的；骨架坐标，自己带动作(userData.motion) */ grand?(): Geo;
  /** 器：以自身中心为原点，只跟一根叫 relic 的骨头 */ relic?(): Geo;
  /** 刃：握把为原点、+y 朝刃尖，只跟一根叫 blade 的骨头；不会化的兵器种类返回 null */ blade?(type: WeaponType): Geo | null;
}
const light = (sp: Parameters<typeof lightArmor>[0]): ShellSet => ({ get pal() { return ghostPal(sp); }, armor: loose => lightArmor(sp, loose) });
const crest = (sp: CrestId, beam: string, gold: string): ShellSet => ({
  pal: { beam, gold }, wing: { style: 'feet' },
  armor: l => crestArmor(sp, l), step: l => crestStep(sp, l), relic: () => crestRelic(sp), blade: t => crestEdge(sp, t),
});
export const SHELLS: Record<string, ShellSet> = {
  leafox: { pal: LEAFOX_PAL, armor: l => pick(buildLeafox(l), ['armor']), step: l => pick(buildLeafox(l), ['step']), grand: buildLeafoxWheel, blade: buildLeafoxEdge },
  skyqilin: { pal: { beam: '#935aff' }, wing: { style: 'feet' }, armor: l => forgeArmor(true, l), step: l => forgeStep(true, l), relic: () => forgeRelic(true), blade: t => forgeEdge(true, t), grand: () => buildSigil('thunder', true, 'skyqilin') },
  swordspirit: { pal: { beam: '#4aafff', gold: '#d89539' }, wing: { style: 'board', mounted: true, stand: [.092, -.014], lift: .115 }, armor: l => forgeArmor(false, l), step: l => forgeStep(false, l), relic: () => forgeRelic(false), blade: t => forgeEdge(false, t), grand: () => buildSigil('sword', true, 'swordspirit') },
  pebblehog: crest('pebblehog', '#fa8d32', '#ffda70'), mossbun: crest('mossbun', '#89d17b', '#ffe1a0'), dewmoth: crest('dewmoth', '#6096ff', '#ff902f'),
  verdantstag: crest('verdantstag', '#ff5724', '#ffc354'), pearlclam: crest('pearlclam', '#d476ff', '#ffe3a2'), inkoct: crest('inkoct', '#9353f5', '#ffda89'),
  phoenixling: light('phoenixling'), voltel: light('voltel'), gravebat: light('gravebat'),
};
const KEY: Record<ActiveSlot, 'armor' | 'step' | 'relic' | 'blade'> = { weapon: 'blade', armor: 'armor', wing: 'step', relic: 'relic' };
const geos = new Map<string, Geo | null>();
/** 取某一位的专属几何(共享、常驻)；没有登记返回 null */
export function shellOf(slot: ActiveSlot, sp: string, o: { loose?: boolean; type?: WeaponType } = {}): Geo | null {
  const f = SHELLS[sp]?.[KEY[slot]]; if (!f) return null; const k = `${slot}:${sp}:${o.loose ? 1 : 0}:${o.type ?? ''}`, h = geos.get(k); if (h !== undefined) return h;
  const g = slot === 'weapon' ? SHELLS[sp].blade!(o.type!) : slot === 'relic' ? SHELLS[sp].relic!() : SHELLS[sp][slot === 'armor' ? 'armor' : 'step']!(!!o.loose); geos.set(k, g); return g;
}
/** 变身主件按物种缓存，格数和出手动画仍由各自的穿戴实例维护。 */
export function grandOf(sp: string): Geo | null {
  const d = getSpecies(sp); if (!d) return null;
  const k = 'grand:' + sp;
  if (!geos.has(k)) {
    const b = ULT_BEASTS[sp], mark = b?.style === 'recall' ? 'sword' : b?.style === 'mark' ? 'thunder'
      : b?.style === 'nine' ? 'blade' : d.body.features.find(x => x.startsWith('mark:'))?.slice(5) ?? 'rune';
    const g = crests[sp] ? buildSix(sp) : SHELLS[sp]?.grand?.() ?? buildSigil(mark, false, sp);
    if (b) Object.assign(g.userData, { color: b.color, pattern: b.pattern, style: b.style });
    geos.set(k, g);
  }
  return geos.get(k)!;
}
export const shellPal = (sp: string, shiny: boolean): ShellPal => shiny ? ghostPal(sp, true) : SHELLS[sp].pal;
/** 过渡画法的那几件取什么光色：这只灵兽有专属灵甲就跟着它，一身四件才是同一种光 */
export const soulPal = (sp: string, shiny = false): GhostPal => shiny ? ghostPal(sp, true) : SHELLS[sp]?.pal ?? ghostPal(sp);
/** 这只灵兽化出来的光是什么颜色(十六进制)：变身的光弧、光浪、脚下光环照着它来，与身上的外发光是同一种光 */
export const beamOf = (sp: string): string => '#' + beamColor(soulPal(sp).beam).getHexString();
