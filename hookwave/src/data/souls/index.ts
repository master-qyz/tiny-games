// 鱼魄：每种鱼一个独有被动，max=3（三阶）。
import type { SpeciesId } from '../../core/types';
import type { Passive, StatMods } from '../../sim/fight/api';
import { SOULS_SUNNY } from './sunny'; import { SOULS_STACKS } from './stacks'; import { SOULS_EMBER } from './ember'; import { SOULS_RUSTWATER } from './rustwater'; import { SOULS_VOLTAGE } from './voltage'; import { SOULS_NEON } from './neon'; import { SOULS_AURORA } from './aurora'; import { SOULS_HUSH } from './hush'; import { SOULS_SKYSEA } from './skysea';
const RAW: Record<SpeciesId, Passive> = { ...SOULS_SUNNY, ...SOULS_STACKS, ...SOULS_EMBER, ...SOULS_RUSTWATER, ...SOULS_VOLTAGE, ...SOULS_NEON, ...SOULS_AURORA, ...SOULS_HUSH, ...SOULS_SKYSEA };

// 有些魄只在濒败时救命，有些要玩家刻意摆出架势才触发。它们另带一份小而常驻的底子，免得一场下来像白装了。
type Kind = 'power' | 'posture' | 'lineHp' | 'jinGain' | 'cdr' | 'window' | 'status' | 'reel' | 'strength' | 'breakDmg' | 'crit' | 'companion';
const KIT: Record<Kind, [string, readonly [number, number, number]]> = { power: ['伤害', [5, 8, 11]], posture: ['架势伤', [8, 12, 18]], lineHp: ['弦韧上限', [7, 12, 18]], jinGain: ['得劲', [7, 11, 16]], cdr: ['技能冷却快', [6, 9, 13]], window: ['判定窗口宽', [5, 8, 12]], status: ['状态强度', [8, 13, 20]], reel: ['收线快', [6, 9, 13]], strength: ['弦强', [3, 5, 7]], breakDmg: ['破势时伤害', [9, 15, 23]], crit: ['暴击', [6, 10, 14]], companion: ['役鱼强度', [7, 11, 16]] };
const BASE: Record<Kind, string> = {
  power: 'torpedoray marbleeel triggerfish longwave firebird fossilfish bluefin choir glasseel sailfish dipperray arcticchar speck quietwhale glider cloudhorse feedback coelacanth manowar icefish', posture: 'wolffish tripodfish', lineHp: 'reefsquid heaterray afterglow blinkjelly frilledshark greenlandshark inkjet lionsmane stripedbass confettijelly surfbass', jinGain: 'hatchetfish paddlefish whaleshark', cdr: 'mudskipper blackpearl',
  window: 'seahorse beluga halibut', status: 'ironsnail', reel: 'flyingfish', strength: 'clownfish', breakDmg: 'molamola mahi eagleray stonefish hotskipjack lumpsucker auroraribbon icebreaker patchwork', crit: 'stargazer barreleye blinkmarlin peacockbass seaangel ocarinapuffer snook hurdlemullet saltshiner shadowray lilyperch oarfish opah', companion: 'dustmote grandpacat',
};
const base = new Map((Object.keys(BASE) as Kind[]).flatMap((k) => BASE[k].split(' ').map((id) => [id, k] as const)));
function firm(id: string, p: Passive): Passive {
  const k = base.get(id); if (!k) return p; const [name, by] = KIT[k], at = (lv: number) => by[Math.max(1, Math.min(3, lv)) - 1]!, hp = k === 'lineHp', crit = k === 'crit';
  return { ...p, desc: (lv) => `${p.desc(lv)}底子：${name}${/[快宽]$/.test(name) ? ` ${at(lv)}%` : ` +${at(lv)}${hp ? '' : '%'}`}。`, mods: (lv) => { const m: StatMods = { ...(typeof p.mods === 'function' ? p.mods(lv) : p.mods) }, was = m[k] ?? {}; m[k] = hp || crit ? { ...was, add: (was.add ?? 0) + (hp ? at(lv) : at(lv) / 100) } : { ...was, mul: (was.mul ?? 1) + at(lv) / 100 }; return m; } };
}
export const SOULS: Record<SpeciesId, Passive> = Object.fromEntries(Object.entries(RAW).map(([id, p]) => [id, firm(id, p)]));
