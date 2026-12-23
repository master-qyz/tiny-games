/** 太初界主：太初应龙（最终 Boss）。九元素轮转由 NINE 统一生成。 */
import type { Element, FxShape, SkillOp, SpeciesDef } from '../../types';
import { aw, form, hit, st } from './dsl';

/** 开天九色：清浊相生之序，以及各自的外形 */
const NINE: [Element, FxShape][] = [['shadow', 'soul'], ['light', 'sun'], ['fire', 'flame'], ['water', 'drop'], ['ice', 'crystal'], ['thunder', 'bolt'], ['wind', 'tornado'], ['wood', 'leaf'], ['rock', 'rock']];
/** 沿瞄准方向依次推进的九色爆发：第 i 色最远落在 from+step*i 处；瞄得越近，越多颜色叠在同一点 */
const march = (power: number, radius: number, from: number, step: number, delay: number, gap: number, o: Parameters<typeof hit>[1] = {}): SkillOp[] =>
  NINE.map(([element, shape], i) => ({ op: 'nova', at: 'aim', range: from + step * i, element, shape, delay: +(delay + gap * i).toFixed(2), radius, payload: hit(power, { gauge: 0.8, ...o }) }));

export const D5: SpeciesDef[] = [
  {
    id: 'primordragon', no: 48, name: '太初应龙', title: '天地未分时睁开的眼', element: 'light', element2: 'shadow', family: 'scale', rarity: 5, world: 'primal', boss: true,
    desc: '清者上浮为它的双翼，浊者下沉为它的鳞爪。八界是它某次翻身时抖落的八片碎光。它并不守护什么，也不毁灭什么，只是在等——等一个能让它再睁一次眼的人。',
    base: { hp: 130, atk: 150, def: 105, spi: 135, spd: 6.5 },
    body: { plan: 'dragon', size: 8, colors: { main: '#e8b83a', belly: '#fff4d0', accent: '#4a2a7a', glow: '#fff1a6', eye: '#b44bff' }, prop: { head: 1.1, neck: 1.2, wings: 1.5, tail: 1.3, legs: 1.05 }, features: ['wings:dragon', 'horns:dragon', 'mane:flame', 'face:whiskers', 'claws:big', 'tail:long', 'mark:stars', 'back:stars', 'aura:stars'], hover: 1.5 },
    signature: 'weapon',
    forms: {
      weapon: form('primordragon', 'weapon', {
        kind: 'greatsword', name: '开天·混沌阔剑', desc: '剑身一半是光，一半是尚未有光之前的东西。中间那条线，便是天与地第一次分开的地方。', stats: { atk: 0.12, crit: 0.06, reaction: 0.15, harvest: 0.08 },
        passive: { desc: '每次触发元素反应，便有一柄清光小剑自天外飞来，追斩反应之处（每 1.2 秒一次）。', procs: [{ on: 'reaction', icd: 1.2, desc: '天外飞剑', ops: [{ op: 'proj', at: 'self', count: 1, speed: 32, radius: 0.5, dist: 30, homing: 9, pierce: 1, shape: 'sword', payload: hit(0.4, { gauge: 0.5 }) }] }] },
        skill: { name: '开天', desc: '举剑半瞬，一线斩开 28 米天地，两度重创剑线上的一切。裂痕中九元素依次迸发，自你脚前一路推向远处——落剑越近，九色越是叠爆于一点，反应连环；落剑越远，便铺成一条天火地水的长路。', life: '一剑之下，沿线的林木矿脉尽数开尽。随后九色各行其职：焰化坚冰、水润田土、木催百草、雷点机括、岩碎矿脉、风卷散落……一条线走完，一片基地便醒了。',
          element: 'light', tags: ['beam', 'area', 'life'], cd: 30, cost: 45, cast: 0.5, anim: 'smash',
          ops: [
            { op: 'beam', length: 28, width: 3.6, dur: 0.4, tick: 0.2, shape: 'sword', payload: hit(1.7, { gauge: 0.8, world: { chop: 6, mine: 6, reveal: 2, light: 1 } }) },
            ...march(0.42, 3.4, 3, 3.1, 0.45, 0.11),
          ] },
        awaken: [aw('剑线与九色爆发更阔', { k: 'area', mul: 1.2 }, { k: 'power', mul: 1.06 }), aw('天地重合：1.4 秒后剑痕再开一次（三成五威力）', { k: 'echo', times: 1, delay: 1.4, power: 0.35 })],
      }),
      armor: form('primordragon', 'armor', {
        kind: 'scale', name: '鸿蒙·逆龙鳞', desc: '应龙颈下倒生的那一片鳞。触之者死——唯独披着它的人，被它当作了自己。', stats: { hp: 0.1, def: 0.1, heatRes: 10, coldRes: 10, reaction: 0.06 },
        passive: { desc: '受击时阴阳自转，以暗噬光、以光驱暗：3 米内敌人先后受影、光两击，湮灭自生（每 5 秒一次）。', procs: [{ on: 'hurt', icd: 5, desc: '阴阳自转', ops: [{ op: 'nova', at: 'self', element: 'shadow', radius: 3, shape: 'soul', payload: hit(0.25, { gauge: 0.8 }) }, { op: 'nova', at: 'self', element: 'light', delay: 0.2, radius: 3, shape: 'sun', payload: hit(0.25, { gauge: 0.8 }) }] }] },
        skill: { name: '清浊分判', desc: '清气上扬、浊气下沉：9 米内敌人先被浊影拖入中心，再被清光掀飞；你无敌 1.2 秒，并获得 2.5 倍灵力护盾。其后 10 秒元素反应强度 +50%，每触发一次反应便引落一束清光并补上一层护盾。', life: '清气护住 14 米内的队友：耐寒耐热各 +20℃，承伤 -12%，持续 30 秒，熔岩雪原皆可从容穿行。沉下去的浊气化作沃土，未与人交手时，脚边一次便翻松二十余畦；已种下的苗见光即长。',
          element: 'light', tags: ['guard', 'area', 'buff', 'life'], cd: 22, cost: 34, anim: 'raise',
          ops: [
            { op: 'buff', who: 'self', dur: 10, id: 'primordragon_split', name: '清浊分判', shield: 2.5, stats: { reaction: 0.5 }, status: [st('invuln', 1.2)], procs: [{ on: 'reaction', icd: 0.8, desc: '清光引落', ops: [{ op: 'nova', radius: 2.8, shape: 'pillar', payload: hit(0.65, { gauge: 0.3, world: { light: 1 } }) }, { op: 'buff', who: 'self', dur: 6, id: 'primordragon_layer', name: '清光', shield: 0.3 }] }] },
            { op: 'nova', at: 'self', element: 'shadow', radius: 9, shape: 'smoke', payload: hit(0.9, { gauge: 1, knock: -4, status: [st('slow', 2)], world: { till: 8, reveal: 1 } }) },
            { op: 'nova', at: 'self', element: 'light', delay: 0.6, radius: 9, shape: 'sun', payload: hit(2.6, { gauge: 1, knock: 7, lift: 2, world: { light: 3, grow: 25 } }) },
            { op: 'buff', who: 'allies', radius: 14, dur: 30, id: 'primordragon_qi', name: '清气护体', stats: { heatRes: 20, coldRes: 20, dmgTaken: -0.12 } },
          ] },
        awaken: [aw('分判之势更广，护体更久', { k: 'area', mul: 1.15 }, { k: 'dur', mul: 1.2 }), aw('逆鳞怒张：3 道阴阳鳞光绕身 10 秒', { k: 'orbit', count: 3, dur: 10, power: 0.25 })],
      }),
      wing: form('primordragon', 'wing', {
        kind: 'dragon', name: '擎霄·应龙翼', desc: '龙生百种，有翼者唯应龙。双翼展开时，一侧是白昼，另一侧缀满星辰。', stats: { move: 0.1, stamina: 0.2, luck: 0.05, atk: 0.04 },
        passive: { desc: '闪避时双翼一明一暗交错切过，斩击身侧 3.2 米内的敌人（每 3 秒一次）。', procs: [{ on: 'dash', icd: 3, desc: '明暗切', ops: [{ op: 'melee', at: 'self', element: 'shadow', reach: 3.2, angle: 6.28, shape: 'blade', payload: hit(0.25, { gauge: 0.6 }) }, { op: 'melee', at: 'self', element: 'light', delay: 0.15, reach: 3.2, angle: 6.28, shape: 'blade', payload: hit(0.25, { gauge: 0.6 }) }] }] },
        skill: { name: '烛日逐月', desc: '振翅直上 12 米，携 12 米内的队友同滑翔 12 秒。升空之际衔月掷日：先落一轮寒月拖慢众敌，再坠一轮烈日与之相撞，影光湮灭，5 米内天地一白，敌人致盲 2 秒。', life: '一步登云，隔海跨崖皆在翼下。起飞处铺下八级光阶，一路连向你所指的地方（高差 8 米以内），存在 20 秒，供后来的人慢慢走过去；日月落处，荒草见光，作物连长四十余秒。',
          element: 'light', tags: ['move', 'area', 'terrain', 'life'], cd: 18, cost: 34, anim: 'leap',
          ops: [
            { op: 'platform', kind: 'light', radius: 1.7, count: 8, up: 0.3, dur: 20, range: 22 },
            { op: 'launch', up: 12, forward: 8, glide: 12, allies: 12 },
            { op: 'nova', at: 'aim', range: 20, element: 'shadow', delay: 0.55, radius: 5, shape: 'moon', payload: hit(2.4, { gauge: 1.2, status: [st('slow', 2)], world: { chill: 2, reveal: 2 } }) },
            { op: 'nova', at: 'aim', range: 20, element: 'light', delay: 1, radius: 5, shape: 'sun', payload: hit(3.4, { gauge: 1.2, status: [st('blind', 2)], world: { light: 5, grow: 45 } }) },
          ] },
        awaken: [aw('光阶更长久，滑翔更远', { k: 'dur', mul: 1.4 }, { k: 'range', mul: 1.2 }), aw('日月再轮：同坠两轮较小的日月（四成半威力）', { k: 'echo', times: 1, delay: 0.9, power: 0.45 })],
      }),
      relic: form('primordragon', 'relic', {
        kind: 'orb', name: '归一·鸿蒙珠', desc: '一颗还没有内外之分的珠子。盯着它看，会发现它也正盯着你，而你们其实是同一个方向。', stats: { spi: 0.1, sp: 0.12, reaction: 0.08, cdr: 0.04, farm: 0.06 },
        passive: { desc: '施放幻技时 15% 几率珠光一闪，令其余幻技各有 25% 几率立刻转好（每 10 秒一次）。', procs: [{ on: 'cast', chance: 0.15, icd: 10, desc: '珠光一闪', ops: [{ op: 'special', id: 'reset', at: 'self', power: 0.25 }] }] },
        skill: { name: '重演鸿蒙', desc: '掷出鸿蒙珠，8 米内万物向一点坍缩 3 秒，被碾磨拖拽、动弹艰难；坍缩至极，时间静止一瞬，继而第一缕光炸开——9 米大爆炸，九颗各色星子接连坠落、追砸残敌，并令你其余幻技各有 35% 几率立刻转好。', life: '开辟后的第一缕光最是养人：落点 9 米内作物连长两分钟并得浇透，炉火与蓄灵机括同时充盈；余光凝结，地上还会生出 3 簇灵晶，存在 90 秒，任君采撷。',
          element: 'shadow', tags: ['zone', 'area', 'control', 'life'], cd: 30, cost: 45, cast: 0.35, anim: 'cast',
          ops: [{ op: 'zone', range: 16, radius: 8, dur: 3, tick: 0.3, pull: 1.5, shape: 'portal', payload: hit(0.32, { gauge: 0.3, status: [st('slow', 0.8)], world: { gust: 1.5 } }), onEnd: [
            { op: 'special', id: 'timestop', radius: 9, dur: 0.8 },
            { op: 'nova', element: 'light', delay: 0.5, radius: 9, shape: 'sun', payload: hit(6.8, { gauge: 1.5, knock: 8, lift: 2, world: { grow: 120, water: 1, light: 5, heat: 8, charge: 8, reveal: 5, mine: 5 } }) },
            ...NINE.map(([element], i): SkillOp => ({ op: 'proj', element, pattern: 'rain', delay: +(0.6 + i * 0.09).toFixed(2), count: 1, area: 9, speed: 26, radius: 1.2, dist: 16, shape: 'star', payload: hit(0.3, { gauge: 0.7, world: {} }) })),
            { op: 'special', id: 'sprout', arg: 'crystal_spirit', delay: 0.8, count: 3, radius: 6, dur: 90 },
            { op: 'special', id: 'reset', at: 'self', power: 0.35 },
          ] }] },
        awaken: [aw('坍缩更深：引力范围 +20%', { k: 'area', mul: 1.2 }), aw('开辟有余力：冷却 -15%，15% 几率直接返还', { k: 'cdr', mul: 0.85 }, { k: 'refund', chance: 0.15 })],
      }),
    },
    rune: { id: 'primordragon', name: '太初', desc: '幻技威力 +12%，每次施放轮换九元素之一，并在 0.6 秒后回响一次（三成五威力）。', life: '同一个幻技，这回浇水、下回化冰、再下回催苗，九艺轮转；立于纹柱时，灵枢柱效率 +25%，另有两成几率产出翻倍。', mods: [{ k: 'power', mul: 1.12 }, { k: 'prism' }, { k: 'echo', times: 1, delay: 0.6, power: 0.35 }] },
    ult: {
      name: '真身·太初应龙', desc: '化为展翼蔽天的应龙真身：登场时停 1.5 秒，九色自脚下一路开到天边；普攻变为贯穿 18 米的混沌龙息，外加明暗双爪。期间幻技威力 +15%、范围 +20%，且轮换九元素。', dur: 15, stats: { atk: 0.4, spi: 0.4, def: 0.3, move: 0.3, reaction: 0.5, dmgTaken: -0.15 },
      start: [
        { op: 'special', id: 'timestop', at: 'self', radius: 16, dur: 1.5 },
        { op: 'launch', up: 6, glide: 15, allies: 10 },
        { op: 'nova', at: 'self', radius: 12, shape: 'sun', payload: hit(3.2, { gauge: 1.5, knock: 4, status: [st('blind', 2)], world: { light: 6, grow: 60, mine: 6, chop: 6 } }) },
        ...march(0.4, 4, 4, 3.5, 0.6, 0.12),
      ],
      basic: [
        { op: 'beam', length: 18, width: 2.6, dur: 0.3, tick: 0.15, follow: true, shape: 'prism', payload: hit(0.5, { gauge: 0.5, world: { chop: 2, mine: 2, light: 1 } }) },
        { op: 'melee', element: 'shadow', delay: 0.2, reach: 5, angle: 2.2, shape: 'claw', payload: hit(0.45, { gauge: 0.6, knock: 1, world: { reap: 1, mine: 2 } }) },
      ], basicInterval: 0.55, mods: [{ k: 'prism' }, { k: 'power', mul: 1.15 }, { k: 'area', mul: 1.2 }],
    },
    attacks: [
      { id: 'claw', name: '裂空龙爪', range: 9, cd: 3.5, windup: 0.8, element: 'rock', tele: { kind: 'cone', size: 9, angle: 1.6 }, ops: [{ op: 'melee', reach: 9, angle: 1.6, shape: 'claw', payload: hit(1.8, { knock: 3 }) }, { op: 'melee', element: 'shadow', delay: 0.45, reach: 9, angle: 1.6, shape: 'claw', payload: hit(1, { status: [st('bleed', 4)] }) }] },
      { id: 'tail', name: '应龙摆尾', range: 10, cd: 8, windup: 1, element: 'wind', tele: { kind: 'circle', size: 10, at: 'self' }, ops: [{ op: 'melee', at: 'self', reach: 10, angle: 6.28, shape: 'wave', payload: hit(1.9, { knock: 9 }) }] },
      { id: 'breath', name: '清光龙息', min: 5, range: 24, cd: 9, windup: 1.1, element: 'light', tele: { kind: 'line', size: 24 }, ops: [{ op: 'beam', length: 24, width: 3, dur: 2, tick: 0.2, follow: true, shape: 'prism', payload: hit(0.34, { gauge: 0.3 }) }] },
      { id: 'nine', name: '九曜陨落', min: 4, range: 32, cd: 12, windup: 1.1, weight: 1.2, tele: { kind: 'circle', size: 7, at: 'target' }, ops: NINE.map(([element, shape], i): SkillOp => ({ op: 'proj', at: 'aim', range: 34, element, shape, delay: +(i * 0.22).toFixed(2), pattern: 'rain', count: 2, interval: 0.1, area: 6.5, speed: 17, radius: 2.2, dist: 18, payload: hit(0.85, { gauge: 0.8 }) })) },
      { id: 'sunmoon', name: '日月轮转', phase: 2, range: 26, cd: 16, windup: 1.2, element: 'shadow', weight: 1.2, tele: { kind: 'circle', size: 9.5, at: 'self' }, ops: [
        { op: 'orbit', element: 'shadow', count: 3, radius: 5, dur: 4, speed: 1.8, shape: 'moon', payload: hit(0.65, { gauge: 0.7, knock: 2, status: [st('slow', 1.5)] }), release: [{ op: 'proj', element: 'shadow', count: 3, spread: 1.2, speed: 13, radius: 1.2, dist: 28, homing: 1.4, shape: 'moon', payload: hit(1.1, { gauge: 0.8 }) }] },
        { op: 'orbit', element: 'light', delay: 0.4, count: 3, radius: 9, dur: 4, speed: 1.5, shape: 'sun', payload: hit(0.65, { gauge: 0.7, knock: 2, status: [st('blind', 1)] }), release: [{ op: 'proj', element: 'light', count: 3, spread: 1.2, speed: 16, radius: 1.2, dist: 28, homing: 1.4, shape: 'sun', payload: hit(1.1, { gauge: 0.8 }) }] },
      ] },
      { id: 'dive', name: '垂天俯冲', phase: 2, min: 8, range: 30, cd: 13, windup: 1.2, element: 'fire', tele: { kind: 'line', size: 26 }, ops: [{ op: 'dash', dist: 26, time: 0.8, width: 4.5, shape: 'dragon', payload: hit(1.8, { knock: 6 }), trail: { radius: 2.2, dur: 4, tick: 0.5, payload: hit(0.25, { gauge: 0.3, status: [st('burn', 3)] }) }, onEnd: [{ op: 'nova', element: 'ice', radius: 6, shape: 'crystal', payload: hit(1.6, { lift: 1.5, status: [st('slow', 3)] }) }] }] },
      { id: 'court', name: '万灵来朝', phase: 2, range: 40, cd: 45, windup: 1.6, element: 'wood', tele: { kind: 'none', size: 1 }, ops: [
        { op: 'nova', at: 'self', radius: 10, shape: 'note', payload: hit(0.8, { knock: 6 }) },
        { op: 'summon', at: 'self', kind: 'beast', species: 'phoenixling', count: 1, dur: 26, hp: 0.04, interval: 2.4, reach: 18, ops: [{ op: 'proj', element: 'fire', count: 3, spread: 0.6, speed: 14, radius: 0.5, dist: 18, shape: 'feather', payload: hit(0.4, { gauge: 0.4 }) }] },
        { op: 'summon', at: 'self', kind: 'beast', species: 'taotiecub', count: 1, dur: 26, hp: 0.06, interval: 1.8, reach: 4, ops: [{ op: 'melee', element: 'rock', reach: 4, angle: 1.8, shape: 'fang', payload: hit(0.8) }] },
        { op: 'summon', at: 'self', kind: 'beast', species: 'jadeserpent', count: 1, dur: 26, hp: 0.045, interval: 3, reach: 18, ops: [{ op: 'proj', element: 'water', count: 1, speed: 11, radius: 1.2, dist: 20, pierce: 6, shape: 'wave', payload: hit(0.8, { knock: 3 }) }] },
      ] },
      { id: 'sever', name: '开天一线', phase: 3, range: 40, cd: 18, windup: 1.8, element: 'light', weight: 1.4, tele: { kind: 'line', size: 40 }, ops: [{ op: 'beam', length: 40, width: 5, dur: 0.3, tick: 0.3, shape: 'sword', payload: hit(2.8, { gauge: 1.5, knock: 4 }) }, ...march(0.7, 4.5, 6, 4, 0.6, 0.14)] },
      { id: 'genesis', name: '重演鸿蒙', phase: 3, range: 40, cd: 30, windup: 2, element: 'shadow', weight: 1.6, tele: { kind: 'circle', size: 11, at: 'self' }, ops: [
        { op: 'zone', at: 'self', radius: 18, dur: 2, tick: 0.25, pull: 0.55, shape: 'portal', payload: hit(0.04, { gauge: 0.2 }) },
        { op: 'nova', at: 'self', element: 'shadow', delay: 2.1, radius: 11, shape: 'smoke', payload: hit(2.8, { gauge: 1.5, knock: 5 }) },
        { op: 'proj', at: 'self', element: 'light', delay: 3, pattern: 'ring', count: 12, speed: 12, radius: 0.6, dist: 18, pierce: 20, shape: 'star', payload: hit(0.3, { gauge: 0.3 }), onEnd: [{ op: 'nova', radius: 6.5, shape: 'sun', payload: hit(2.2, { gauge: 1.2, status: [st('blind', 1.5)] }) }] },
      ] },
    ],
    companion: { role: 'assault', aura: { atk: 0.06, spi: 0.06, reaction: 0.12 }, desc: '收敛成一条不过丈许的金龙，盘桓在你头顶。它很少出手，每次出手，天色都会变一变。' },
    work: { light: 5, guard: 5, heat: 4, water: 4, grow: 4, power: 4 },
    ranch: { product: 'worldseed', every: 2400, feed: ['spirit', 'mineral'], likes: ['dragonvein', 'worldseed', 'chaosstone'] },
    temper: 'aggressive', active: 'any', capture: { base: 0.02, hint: '九曜陨落时别站定，日月轮转时退到光轮之外，待日月脱手追来再侧身让过。终局它重演鸿蒙：先逃出黑圈，待内圈炸过，立刻折返脚下，避开外圈的落日。它合上眼的那片刻，以天契符相邀。' },
    drops: [{ item: 'worldseed', n: [1, 1], chance: 1 }, { item: 'dragonvein', n: [4, 8], chance: 1 }, { item: 'chaosstone', n: [4, 8], chance: 1 }, { item: 'stardust', n: [3, 6], chance: 1 }, { item: 'scale', n: [3, 6], chance: 1 }],
  },
];
