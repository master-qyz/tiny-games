/** 生存：体力、饱食、体温、脱战回血、灼烧地形 */
import type { WeatherId } from '../../../shared/types';
import type { PlayerEnt } from '../../ents';
import type { World } from '../../world';
import { clamp } from '../../../shared/math';
import { svc } from '../../services';
import { envTempAt } from '../home/common';
import { alive, every, priv } from './priv';

export const COMFORT = [10, 32] as const, HUNGER_RATE = 0.05, STARVE_FLOOR = 0.1, REST_AFTER = 6;
const WEATHER_TEMP: Record<WeatherId, number> = { clear: 0, rain: -3, storm: -5, snow: -6, blizzard: -14, sand: 6, ash: 8, fog: -1, wind: -3, aurora: -4, spiritrain: 1 };
/** 环境温度（未计抗性）。正午最热、午夜最冷，沙漠昼夜差更大；秘境恒温；取暖/降温设施由家园系统给出 */
export function envTemp(w: World, p: PlayerEnt): number {
  const day = Math.cos((w.game.save.time - 0.5) * Math.PI * 2), amp = w.tier ? 0 : w.def.terrain.style === 'dunes' ? 11 : 5;
  const t = w.def.temp + day * amp + (WEATHER_TEMP[w.weather] ?? 0) - (w.isWater(p.x, p.z) && p.y < (w.terrain.water ?? 0) + 0.3 ? 6 : 0);
  return t + envTempAt(w, p.x, p.z, t);
}
/** 计入抗性后的体感温度 */
export function feelTemp(t: number, heatRes = 0, coldRes = 0) { return t > COMFORT[1] ? Math.max(COMFORT[1], t - Math.max(0, heatRes)) : t < COMFORT[0] ? Math.min(COMFORT[0], t + Math.max(0, coldRes)) : t; }

/** 冷热饥渴的慢性消耗：只扣血，不算「受击」——否则酷暑严寒里星门、归乡符、就寝全被拒绝，人就困死在那一界了 */
const wear = (w: World, p: PlayerEnt, n: number) => { const t = p.lastHurt; svc.hurt(w, p, n, { silent: true, trueDmg: true }); p.lastHurt = t; };

export function tickSurvival(w: World, p: PlayerEnt, dt: number) {
  if (!alive(p)) return; const s = p.save, v = priv(p), m = p.stats.mods, moving = w.time - lastMoved(w, p) < 0.3;
  // 体力：疾跑/滑翔/游泳消耗，骑着不耗（闪避与恢复由战斗引擎处理）
  const cost = !moving || p.ride ? 0 : p.moveAnim === 'run' ? 8 : p.moveAnim === 'glide' ? 3 : p.moveAnim === 'swim' ? 3 : 0;
  if (cost) p.stamina = Math.max(0, p.stamina - cost * dt); if (p.stamina <= 0) v.exhausted = true; else if (p.stamina > 15) v.exhausted = false;
  if (s.buffs.length) { for (const b of s.buffs) b.left -= dt; if (s.buffs.some(b => b.left <= 0)) { s.buffs = s.buffs.filter(b => b.left > 0); svc.refreshStats(p); } }   // 料理/丹药增益存于 save.buffs，面板由引擎计入
  if (w.game.tickN % 20 !== p.id % 20) return;
  // ── 以下每秒一次 ──
  const target = feelTemp(envTemp(w, p), m.heatRes, m.coldRes), T = p as PlayerEnt & { temp?: number }; T.temp = T.temp === undefined || Math.abs(target - T.temp) < 0.5 ? target : T.temp + (target - T.temp) * 0.25;
  const off = T.temp > COMFORT[1] + 0.5 ? T.temp - COMFORT[1] : T.temp < COMFORT[0] - 0.5 ? COMFORT[0] - T.temp : 0, hot = T.temp > COMFORT[1];
  if (v.god) { s.hunger = 100; return; }
  s.hunger = clamp(s.hunger - HUNGER_RATE * (cost ? 1.6 : 1) * (off ? 1.3 : 1), 0, 100);
  if (off > 0) {
    svc.addBuff(w, p, { id: 'temp', name: hot ? '酷热' : '严寒', dur: 2.5, stats: { move: -Math.min(0.3, off * 0.012) } });
    if (every(p, 'tempWarn', 45)) svc.toast(p, hot ? '酷热难当！寻找阴凉、冰/水系幻化或清凉料理' : '寒气侵骨！靠近火源、换上火系幻化或喝点热汤', 'bad');
    wear(w, p, p.stats.maxHp * Math.min(0.05, 0.0012 * off));
  }
  if (s.hunger <= 0) {
    if (every(p, 'hungerWarn', 45)) svc.toast(p, '饥肠辘辘……快吃点东西', 'bad');
    if (p.hp > p.stats.maxHp * STARVE_FLOOR) wear(w, p, Math.min(p.stats.maxHp * 0.006, p.hp - p.stats.maxHp * STARVE_FLOOR));
  } else if (s.hunger < 20 && every(p, 'hungerWarn', 120)) svc.toast(p, '有些饿了，料理能带来增益', 'info');
  // 熔岩与胃酸
  const b = w.terrain.biome(p.x, p.z); if ((b === 'lava' || (b === 'swamp' && w.def.id === 'maw')) && p.y < w.terrain.height(p.x, p.z) + 0.7) { svc.hurt(w, p, p.stats.maxHp * 0.08 * (1 - Math.min(0.8, Math.max(0, (m.heatRes ?? 0) / 50))), { el: b === 'lava' ? 'fire' : 'wood', trueDmg: true }); if (every(p, 'lava', 8)) svc.toast(p, b === 'lava' ? '脚下是熔岩！' : '胃酸正在腐蚀你！', 'bad'); }
  // 脱战回血：饱食越足越快，就寝时加倍
  if (off <= 0 && s.hunger > 10 && p.hp > 0 && p.hp < p.stats.maxHp && w.time - Math.max(p.lastCombat, p.lastHurt) > REST_AFTER) p.hp = Math.min(p.stats.maxHp, p.hp + p.stats.maxHp * (s.hunger > 60 ? 0.02 : 0.012) * (v.sleeping ? 3 : 1) * Math.max(0, 1 + (m.healing ?? 0)));
}
const moved = new WeakMap<PlayerEnt, [number, number, number]>();
/** 上次发生水平位移的时刻 */
function lastMoved(w: World, p: PlayerEnt) { const t = w.time, l = moved.get(p); if (!l || l[2] > t || Math.hypot(l[0] - p.x, l[1] - p.z) > 0.02) { moved.set(p, [p.x, p.z, t]); return t; } return l[2]; }
