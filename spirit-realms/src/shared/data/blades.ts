/** 每只灵兽能化作哪几种兵器的刃（docs/MORPH.md 2.1）：挑长得像、说得通的。它原来那种兵形不论在不在表里都算化得了 */
import type { WeaponType } from '../types';
import { getSpecies } from './index';

export const BLADES: Record<string, WeaponType[]> = {
  mossbun: ['dagger', 'hammer', 'staff'],
  leafox: ['sword', 'spear', 'scythe', 'bow'],
  galehawk: ['bow', 'dagger', 'spear'],
  pebblehog: ['hammer', 'greatsword', 'sword', 'spear'],
  dewmoth: ['staff', 'bow', 'sword', 'scythe'],
  verdantstag: ['spear', 'staff', 'bow'],
  cindercub: ['scythe', 'sword', 'dagger', 'hammer'],
  magmole: ['hammer', 'spear', 'dagger'],
  sandviper: ['scythe', 'dagger', 'spear'],
  ashvulture: ['scythe', 'sword', 'bow'],
  glassscarab: ['staff', 'sword', 'dagger', 'bow'],
  magmadon: ['hammer', 'greatsword', 'spear'],
  snowpaw: ['dagger', 'sword', 'bow'],
  frostowl: ['staff', 'bow', 'scythe'],
  icicrab: ['hammer', 'greatsword', 'dagger'],
  auroray: ['bow', 'staff', 'scythe'],
  yetimp: ['greatsword', 'hammer', 'spear'],
  frostwyrm: ['greatsword', 'sword', 'spear', 'staff'],
  bubblefin: ['staff', 'hammer', 'bow'],
  coralturtle: ['hammer', 'staff', 'greatsword'],
  voltel: ['sword', 'dagger', 'scythe'],
  inkoct: ['staff', 'scythe', 'bow'],
  pearlclam: ['staff', 'hammer', 'dagger'],
  leviakun: ['spear', 'greatsword', 'staff'],
  cloudsheep: ['staff', 'hammer', 'bow'],
  thunderlark: ['bow', 'dagger', 'spear'],
  windkoi: ['sword', 'scythe', 'bow'],
  starbeetle: ['bow', 'staff', 'greatsword'],
  pinwheel: ['staff', 'bow', 'scythe'],
  skyqilin: ['spear', 'sword', 'staff', 'hammer'],
  soulcat: ['scythe', 'staff', 'dagger'],
  gravebat: ['dagger', 'scythe', 'sword'],
  bonewolf: ['greatsword', 'scythe', 'spear'],
  lanternfungus: ['staff', 'hammer', 'scythe'],
  mirrorwraith: ['sword', 'dagger', 'staff'],
  ninefox: ['staff', 'sword', 'spear'],
  gearmouse: ['dagger', 'bow', 'hammer'],
  magnetoad: ['hammer', 'greatsword', 'staff'],
  dronebee: ['bow', 'spear', 'dagger'],
  furnagolem: ['hammer', 'greatsword', 'staff'],
  clockowl: ['dagger', 'staff', 'scythe'],
  mechtitan: ['hammer', 'greatsword', 'spear', 'bow'],
  chaosmochi: ['hammer', 'staff', 'sword'],
  phoenixling: ['bow', 'scythe', 'sword'],
  baize: ['staff', 'spear', 'bow'],
  taotiecub: ['greatsword', 'hammer', 'scythe'],
  jadeserpent: ['sword', 'spear', 'bow'],
  primordragon: ['greatsword', 'sword', 'spear', 'staff', 'bow'],
  swordspirit: ['sword', 'greatsword', 'dagger', 'spear'],
  mimicchest: ['hammer', 'dagger', 'greatsword'],
  dreamtapir: ['staff', 'bow', 'scythe'],
  voidmantis: ['scythe', 'dagger', 'sword'],
};
export const bladeOk = (sp: string, type: WeaponType): boolean => !!BLADES[sp]?.includes(type) || getSpecies(sp)?.forms.weapon.kind === type;
/** 刃的叫法跟着兵器走：青叶狐的刃配剑叫「青脉·裁雾剑」，换成弓就叫「青脉·裁雾弓」。化不了的、没说是哪种的，只叫前半截 */
const TAIL: Record<WeaponType, string> = { sword: '剑', greatsword: '巨剑', dagger: '匕', spear: '枪', hammer: '锤', scythe: '镰', bow: '弓', gun: '铳', staff: '杖', fist: '拳', whip: '鞭', fan: '扇', ring: '环', umbrella: '伞', lute: '琶', cannon: '炮' };
export function bladeName(sp: string, type?: WeaponType): string {
  const f = getSpecies(sp)?.forms.weapon; if (!f) return ''; if (f.kind === type) return f.name; const [a, b = ''] = f.name.split('·'); return `${a}·${[...b].slice(0, 2).join('')}${type && bladeOk(sp, type) ? TAIL[type] : ''}`;
}
/** 先开放打造的八种（写在 wear.ts：配方表载入时就要用，放这里会绕回本文件） */
export { FORGEABLE } from './wear';
