import type { CastAnim, FxShape, Payload, SkillOp, WeaponType, WorldFx } from '../types';
/** 兵器类型 -> 普攻连段。element 由灵兽决定；payload.world 决定普攻采集能力 */
export interface WeaponDef { type: WeaponType; name: string; desc: string; combo: { ops: SkillOp[]; dur: number; anim: CastAnim }[]; world: WorldFx }
type Step = [dur: number, anim: CastAnim, ...ops: SkillOp[]];
const p = (power: number, gauge: number, o: Omit<Payload, 'power' | 'gauge'> = {}): Payload => ({ power, gauge, ...o });
const melee = (reach: number, angle: number, payload: Payload, shape: FxShape, o: { hits?: number; interval?: number; delay?: number } = {}): SkillOp => ({ op: 'melee', reach, angle, shape, payload, ...o });
type Proj = Extract<SkillOp, { op: 'proj' }>;
const shot = (shape: FxShape, speed: number, dist: number, radius: number, payload: Payload, o: Partial<Proj> = {}): SkillOp => ({ op: 'proj', count: 1, shape, speed, dist, radius, payload, ...o });
/**
 * world 为该兵器「倍率 0.5 的一击」的采集量；每段按自身倍率折算，
 * 因此慢重兵器单下更狠、快兵器积少成多，每秒采集效率只由兵器特长决定。
 */
const W = (type: WeaponType, name: string, desc: string, world: WorldFx, ...steps: Step[]): WeaponDef => {
  const fill = (ops: SkillOp[]) => { for (const o of ops) { const a = o as { payload?: Payload; onHit?: SkillOp[]; onEnd?: SkillOp[] }; if (a.payload && a.payload.power > 0) { const w: WorldFx = {}; for (const k in world) w[k as 'chop'] = Math.round(world[k as 'chop']! * a.payload.power * 200) / 100; a.payload.world = w; } if (a.onHit) fill(a.onHit); if (a.onEnd) fill(a.onEnd); } };
  return { type, name, desc, world, combo: steps.map(([dur, anim, ...ops]) => { fill(ops); return { dur, anim, ops }; }) };
};
const T = Math.PI * 2;
export const WEAPONS: Record<WeaponType, WeaponDef> = {
  sword: W('sword', '剑', '轻灵三连，末式振腕，剑气脱锋而去，三丈之外亦能断草。', { chop: 1, mine: 0.6, reap: 1.6 },
    [0.34, 'slash', melee(2.7, 2, p(0.34, 0.35), 'blade')],
    [0.34, 'slash', melee(2.7, 2, p(0.34, 0.35), 'blade')],
    [0.48, 'slash', melee(2.9, 2.3, p(0.36, 0.4, { knock: 0.6 }), 'sword'), shot('blade', 24, 11, 0.8, p(0.32, 0.4), { pierce: 3, delay: 0.1 })]),
  greatsword: W('greatsword', '巨剑', '势大力沉的三记重劈，末式跃身砸落，震波掀翻身前一片。伐木如切腐。', { chop: 2, mine: 0.9, reap: 0.9 },
    [0.85, 'slash', melee(3.5, 2.3, p(0.9, 0.9, { knock: 1 }), 'sword', { delay: 0.18 })],
    [0.8, 'slash', melee(3.5, 2.6, p(0.9, 0.9, { knock: 1 }), 'sword', { delay: 0.16 })],
    [1.1, 'smash', melee(3.8, 1.3, p(1.05, 1, { knock: 1.5, lift: 0.8, status: [{ id: 'stun', dur: 0.4, chance: 0.5 }] }), 'sword', { delay: 0.3 }), { op: 'nova', radius: 3.6, delay: 0.32, shape: 'rock', payload: p(0.42, 0.3, { knock: 1 }) }]),
  dagger: W('dagger', '双匕', '贴身四连，快得只余残光；末式化影突进穿身而过，刃口偏爱要害。', { chop: 0.6, mine: 0.6, reap: 1.8 },
    [0.2, 'slash', melee(2.1, 1.6, p(0.22, 0.2, { crit: 0.08 }), 'claw')],
    [0.2, 'slash', melee(2.1, 1.6, p(0.22, 0.2, { crit: 0.08 }), 'claw')],
    [0.27, 'spin', melee(2.2, 2.4, p(0.15, 0.15, { crit: 0.08 }), 'blade', { hits: 2, interval: 0.08 })],
    [0.36, 'dash', { op: 'dash', dist: 2.8, time: 0.14, width: 1.3, shape: 'blade', payload: p(0.42, 0.35, { crit: 0.15, critDmg: 0.2, status: [{ id: 'bleed', dur: 3, chance: 0.4 }] }) }]),
  spear: W('spear', '长枪', '一寸长一寸强：直刺、连刺，再以枪杆横扫千军，把近身者尽数荡开。', { chop: 0.8, mine: 1.2, reap: 0.8 },
    [0.42, 'thrust', melee(4.4, 0.5, p(0.52, 0.45, { crit: 0.04 }), 'spear')],
    [0.48, 'thrust', melee(4.4, 0.5, p(0.29, 0.3, { crit: 0.04 }), 'spear', { hits: 2, interval: 0.12 })],
    [0.6, 'spin', melee(3.8, 3.4, p(0.6, 0.5, { knock: 1.8 }), 'wave', { delay: 0.1 })]),
  hammer: W('hammer', '战锤', '左右抡砸，第三锤擂地成雷，方圆皆震。敲矿最利，轻敲亦能修补屋舍。', { chop: 0.7, mine: 2.2, reap: 0.6, mend: 0.5 },
    [0.8, 'smash', melee(3, 1.7, p(0.84, 0.8, { knock: 1.2 }), 'hammer', { delay: 0.2 })],
    [0.8, 'smash', melee(3, 1.7, p(0.84, 0.8, { knock: 1.2 }), 'hammer', { delay: 0.2 })],
    [1.15, 'smash', { op: 'nova', radius: 3.8, delay: 0.32, shape: 'hammer', payload: p(1.4, 1, { knock: 1.6, lift: 1.1, status: [{ id: 'stun', dur: 0.6, chance: 0.6 }] }) }]),
  scythe: W('scythe', '镰刀', '大弧回拉，把散落四周的敌人与稻穗一并勾到脚边；末式回身圆斩。', { chop: 1.3, mine: 0.6, reap: 2.4 },
    [0.62, 'slash', melee(3.5, 3.6, p(0.66, 0.5, { knock: -0.9 }), 'scythe', { delay: 0.1 })],
    [0.62, 'slash', melee(3.5, 3.6, p(0.66, 0.5, { knock: -0.9 }), 'scythe', { delay: 0.1 })],
    [0.82, 'spin', melee(3.9, T, p(0.95, 0.7, { knock: -1.6, critDmg: 0.2 }), 'moon', { delay: 0.14 })]),
  bow: W('bow', '弓', '两箭试风，三箭满弦贯日穿透成串，第四式五箭齐发如扇开屏。', { chop: 0.8, mine: 0.6, reap: 0.9 },
    [0.48, 'shoot', shot('arrow', 40, 32, 0.28, p(0.5, 0.45))],
    [0.48, 'shoot', shot('arrow', 40, 32, 0.28, p(0.5, 0.45))],
    [0.85, 'shoot', shot('arrow', 54, 42, 0.36, p(0.98, 0.8, { crit: 0.15 }), { pierce: 3, delay: 0.3 })],
    [0.8, 'shoot', shot('arrow', 34, 18, 0.26, p(0.24, 0.25), { count: 5, spread: 0.7 })]),
  gun: W('gun', '灵铳', '三点连珠，弹弹咬着同一处；末式倾泻弹匣，枪口拖出一道灵焰。', { chop: 0.7, mine: 1, reap: 0.6 },
    [0.42, 'shoot', shot('bullet', 50, 28, 0.2, p(0.165, 0.16), { count: 3, pattern: 'burst', interval: 0.08, spread: 0.03 })],
    [0.42, 'shoot', shot('bullet', 50, 28, 0.2, p(0.165, 0.16), { count: 3, pattern: 'burst', interval: 0.08, spread: 0.03 })],
    [0.74, 'shoot', shot('bullet', 50, 26, 0.22, p(0.135, 0.15, { knock: 0.2 }), { count: 6, pattern: 'burst', interval: 0.06, spread: 0.09 })]),
  staff: W('staff', '法杖', '灵弹触物即绽，末式凝出更大的一枚，炸开的灵辉能照顾到一小片田。', { chop: 0.7, mine: 0.7, reap: 0.8 },
    [0.52, 'cast', shot('orb', 22, 24, 0.4, p(0.36, 0.4), { homing: 1.2, onEnd: [{ op: 'nova', radius: 1.7, payload: p(0.2, 0.2) }] })],
    [0.52, 'cast', shot('orb', 22, 24, 0.4, p(0.36, 0.4), { homing: 1.2, onEnd: [{ op: 'nova', radius: 1.7, payload: p(0.2, 0.2) }] })],
    [0.84, 'cast', shot('star', 18, 24, 0.7, p(0.55, 0.7), { homing: 1.8, delay: 0.2, onEnd: [{ op: 'nova', radius: 2.8, payload: p(0.46, 0.4, { knock: 0.6 }) }] })]),
  fist: W('fist', '拳套', '四拳递进，第五拳寸劲崩山，拳风直透敌背。徒手搏石亦不在话下。', { chop: 1, mine: 1.2, reap: 0.7 },
    [0.2, 'thrust', melee(2, 1.2, p(0.2, 0.18), 'fist')],
    [0.2, 'thrust', melee(2, 1.2, p(0.2, 0.18), 'fist')],
    [0.2, 'thrust', melee(2, 1.2, p(0.22, 0.18), 'fist')],
    [0.24, 'thrust', melee(2.1, 1.6, p(0.27, 0.2, { lift: 0.5 }), 'fist')],
    [0.52, 'smash', { op: 'dash', dist: 1.4, time: 0.1 }, melee(2.6, 1.4, p(0.44, 0.6, { knock: 2.4 }), 'fist', { delay: 0.1 }), shot('wave', 26, 5, 0.9, p(0.2, 0.3, { knock: 1 }), { pierce: 9, delay: 0.12 })]),
  whip: W('whip', '长鞭', '六步之外横扫成圆，末式鞭梢炸响，最远处的那一点最痛。', { chop: 0.8, mine: 0.6, reap: 1.5, gust: 0.3 },
    [0.5, 'slash', melee(6, 2.2, p(0.5, 0.45), 'vine', { delay: 0.08 })],
    [0.5, 'slash', melee(6, 2.2, p(0.5, 0.45), 'vine', { delay: 0.08 })],
    [0.68, 'slash', melee(7.2, 0.8, p(0.5, 0.45, { status: [{ id: 'slow', dur: 1.5, power: 0.3 }] }), 'vine', { delay: 0.14 }), { op: 'nova', at: 'aim', range: 7, radius: 1.5, delay: 0.18, shape: 'spark', payload: p(0.36, 0.3, { crit: 0.2 }) }]),
  fan: W('fan', '折扇', '扇开三道风刃，合扇一推即成风墙，吹退来敌，也把散落的收成吹到脚边。', { chop: 0.7, mine: 0.6, reap: 1.4, gust: 0.8 },
    [0.5, 'slash', shot('blade', 24, 13, 0.5, p(0.2, 0.2), { count: 3, spread: 0.7, pierce: 1 })],
    [0.5, 'slash', shot('blade', 24, 13, 0.5, p(0.2, 0.2), { count: 3, spread: 0.5, pierce: 1 })],
    [0.72, 'cast', shot('wave', 17, 11, 1.6, p(0.7, 0.6, { knock: 2.6 }), { pierce: 20, grow: 0.04, delay: 0.1 })]),
  ring: W('ring', '飞环', '环去复回，一来一往皆伤人；末式双环齐出，在身前绞成漩涡。', { chop: 1.1, mine: 0.7, reap: 1.4 },
    [0.7, 'throw', shot('ring', 20, 11, 0.65, p(0.38, 0.35), { boomerang: true, pierce: 20 })],
    [0.7, 'throw', shot('ring', 20, 11, 0.65, p(0.38, 0.35), { boomerang: true, pierce: 20 })],
    [0.95, 'throw', shot('ring', 18, 9, 0.75, p(0.29, 0.3), { count: 2, spread: 0.8, boomerang: true, pierce: 20 })]),
  umbrella: W('umbrella', '罗伞', '收伞作剑点刺挑扫，末式撑伞急旋，伞面拨开飞矢，伞沿削开来敌。', { chop: 0.8, mine: 0.7, reap: 1 },
    [0.5, 'thrust', melee(3.4, 0.8, p(0.58, 0.5), 'needle')],
    [0.5, 'slash', melee(3, 2.4, p(0.56, 0.5, { knock: 0.8 }), 'petal')],
    [0.92, 'spin', { op: 'special', id: 'absorb', at: 'self', radius: 2.6, dur: 0.75, power: 0.05, shape: 'petal' }, melee(2.9, T, p(0.31, 0.25, { knock: 0.5 }), 'petal', { hits: 3, interval: 0.22 })]),
  lute: W('lute', '琵琶', '宫音成波，商音化作逐敌的音符，末式一扫满弦，声浪四荡。野兽爱听，草木亦然。', { chop: 0.6, mine: 0.6, reap: 1, lure: 0.2, grow: 2 },
    [0.5, 'cast', shot('wave', 18, 13, 0.9, p(0.54, 0.45), { pierce: 20, grow: 0.05 })],
    [0.5, 'cast', shot('note', 16, 18, 0.35, p(0.2, 0.2), { count: 3, spread: 0.9, homing: 3 })],
    [0.82, 'raise', { op: 'nova', radius: 5, delay: 0.15, shape: 'note', payload: p(0.85, 0.7, { knock: 1.2, status: [{ id: 'slow', dur: 1.5, chance: 0.6, power: 0.25 }] }) }]),
  cannon: W('cannon', '灵炮', '炮弹循弧坠地，炸得土石翻飞；末式三弹连发，覆盖一整片矿脉。', { chop: 1, mine: 1.7, reap: 0.6 },
    [0.95, 'shoot', shot('fireball', 21, 22, 0.45, p(0.28, 0.3), { gravity: 14, onEnd: [{ op: 'nova', radius: 2.8, payload: p(0.78, 0.8, { knock: 1.2 }) }] })],
    [0.95, 'shoot', shot('fireball', 21, 22, 0.45, p(0.28, 0.3), { gravity: 14, onEnd: [{ op: 'nova', radius: 2.8, payload: p(0.78, 0.8, { knock: 1.2 }) }] })],
    [1.35, 'shoot', shot('missile', 19, 22, 0.4, p(0.17, 0.2), { count: 3, pattern: 'burst', interval: 0.18, spread: 0.35, gravity: 12, onEnd: [{ op: 'nova', radius: 2.2, payload: p(0.38, 0.4, { knock: 0.8 }) }] })]),
};
