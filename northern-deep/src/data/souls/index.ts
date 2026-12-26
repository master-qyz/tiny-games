// 鱼魄：每种鱼一个独有被动，max=3（三阶）。
import type { SpeciesId } from '../../core/types';
import type { Passive, StatMods } from '../../sim/fight/api';
import { SOULS_QINGLUO } from './qingluo'; import { SOULS_QIANYU } from './qianyu'; import { SOULS_CHIJIAO } from './chijiao'; import { SOULS_CHENZHOU } from './chenzhou'; import { SOULS_LEIZE } from './leize'; import { SOULS_LIULI } from './liuli'; import { SOULS_SHUANGMEN } from './shuangmen'; import { SOULS_BEIMING } from './beiming'; import { SOULS_TIANHAI } from './tianhai';
const RAW: Record<SpeciesId, Passive> = { ...SOULS_QINGLUO, ...SOULS_QIANYU, ...SOULS_CHIJIAO, ...SOULS_CHENZHOU, ...SOULS_LEIZE, ...SOULS_LIULI, ...SOULS_SHUANGMEN, ...SOULS_BEIMING, ...SOULS_TIANHAI };

// 有些魄只在濒败时救命，有些要玩家刻意摆出架势才触发。它们另带一份小而常驻的底子，免得一场下来像白装了。
type Kind = 'power' | 'posture' | 'lineHp' | 'jinGain' | 'cdr' | 'window' | 'status' | 'reel' | 'strength' | 'breakDmg' | 'crit' | 'companion';
const KIT: Record<Kind, [string, readonly [number, number, number]]> = { power: ['伤害', [5, 8, 11]], posture: ['架势伤', [8, 12, 18]], lineHp: ['弦韧上限', [7, 12, 18]], jinGain: ['得劲', [7, 11, 16]], cdr: ['技能冷却快', [6, 9, 13]], window: ['判定窗口宽', [5, 8, 12]], status: ['状态强度', [8, 13, 20]], reel: ['收线快', [6, 9, 13]], strength: ['弦强', [3, 5, 7]], breakDmg: ['破势时伤害', [9, 15, 23]], crit: ['暴击', [6, 10, 14]], companion: ['役鱼强度', [7, 11, 16]] };
const BASE: Record<Kind, string> = {
  power: 'dianyao huaman paodan yinglong yuanchu kuyu lanqi qianwo liuyeman chifan beidou hongdian jiezhou xisheng lingran yema wuming ruoyu sengmao ebing', posture: 'langyu dingzu', lineHp: 'modou nuanlu yujin zhaojun zhousai shuisha mozhang shizong hualu taohua bailanglu', jinGain: 'wangtian baixun jingsha', cdr: 'tantu xuanzhu',
  window: 'haima baijing yongdie', status: 'tieluo', reel: 'yanyao', strength: 'xiaochou', breakDmg: 'fanche guitoudao yaofen jiashi zhijian yuanqi chuixiao xuanbingxi fengjiao', crit: 'zhanxing guanyan shuhu guiyu bingtianshi xuntun qiaozui yuemen yanli wangliang tiantian huangdai yueyu', companion: 'chenai huziye',
};
const base = new Map((Object.keys(BASE) as Kind[]).flatMap((k) => BASE[k].split(' ').map((id) => [id, k] as const)));
function firm(id: string, p: Passive): Passive {
  const k = base.get(id); if (!k) return p; const [name, by] = KIT[k], at = (lv: number) => by[Math.max(1, Math.min(3, lv)) - 1]!, hp = k === 'lineHp', crit = k === 'crit';
  return { ...p, desc: (lv) => `${p.desc(lv)}底子：${name}${/[快宽]$/.test(name) ? ` ${at(lv)}%` : ` +${at(lv)}${hp ? '' : '%'}`}。`, mods: (lv) => { const m: StatMods = { ...(typeof p.mods === 'function' ? p.mods(lv) : p.mods) }, was = m[k] ?? {}; m[k] = hp || crit ? { ...was, add: (was.add ?? 0) + (hp ? at(lv) : at(lv) / 100) } : { ...was, mul: (was.mul ?? 1) + at(lv) / 100 }; return m; } };
}
export const SOULS: Record<SpeciesId, Passive> = Object.fromEntries(Object.entries(RAW).map(([id, p]) => [id, firm(id, p)]));
