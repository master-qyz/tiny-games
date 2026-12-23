/** 机巧界（上）：齿轮鼠 / 磁石蟾 / 蜂巢机 */
import type { SpeciesDef } from '../../types';
import { aw, form, hit, st } from './dsl';

export const D1: SpeciesDef[] = [
  // ─────────────── 37 齿轮鼠 ───────────────
  {
    id: 'gearmouse', no: 37, name: '齿轮鼠', title: '不肯停摆的小工匠', element: 'thunder', family: 'mech', rarity: 2, world: 'gear',
    desc: '背上那把发条钥匙从上古一直转到今天，没有人替它上过弦。它拆开一切停下来的东西，只为再听一次齿轮咬合时那声“咔哒”。',
    base: { hp: 80, atk: 110, def: 80, spi: 130, spd: 6.2 },
    body: { plan: 'quad', size: 0.7, colors: { main: '#c98a3d', belly: '#f2dcae', accent: '#5b4a8a', glow: '#b98bff', eye: '#ffe96b' }, prop: { head: 1.2, legs: 0.7, ears: 1.5, tail: 1.3, plump: 1.15 }, features: ['ears:round', 'face:whiskers', 'back:gear', 'tail:spike', 'mark:circuit', 'aura:sparks'] },
    signature: 'relic',
    forms: {
      weapon: form('gearmouse', 'weapon', {
        kind: 'gun', name: '千转·连珠铳', desc: '发条拧到极限的短铳，弹仓里装的全是它亲口磨尖的小齿轮。', stats: { crit: 0.05, craft: 0.08, harvest: 0.05 },
        passive: { desc: '普攻有 35% 几率多崩出一枚会弹跳 3 次的齿轮（每 1.5 秒一次）。', procs: [{ on: 'basic', chance: 0.35, icd: 1.5, desc: '崩齿', ops: [{ op: 'proj', at: 'self', count: 1, speed: 28, radius: 0.22, dist: 20, bounce: 3, shape: 'gear', payload: hit(0.3, { gauge: 0.3, world: { mine: 0.6, charge: 0.4 } }) }] }] },
        skill: { name: '棘轮双响', desc: '双管大号机关铳，两响定乾坤。头一响喷出八枚棘轮，扇面横扫，撞上东西还会再弹一次；后坐力把你推出 3 米远，脚还没站稳便扣下第二响——重弹丸裹着雷火贯穿一线，令沿途敌人感电 3 秒，弹尽处炸开一团电光。', life: '贴着矿堆来一发，棘轮在矿脉与树干之间蹦来蹦去，一小片全松；弹丸带电，打在机括与蓄灵设施上即可充能。',
          element: 'thunder', tags: ['proj', 'move', 'life'], cd: 8, cost: 18, anim: 'shoot',
          ops: [
            { op: 'proj', count: 8, spread: 0.8, speed: 30, radius: 0.32, dist: 13, bounce: 1, shape: 'gear', payload: hit(0.36, { gauge: 0.3, knock: 0.6, world: { mine: 1.4, chop: 1, charge: 0.4 } }) },
            { op: 'dash', delay: 0.12, dir: 'back', dist: 3, time: 0.16, shape: 'smoke' },
            { op: 'proj', delay: 0.45, count: 1, speed: 34, radius: 0.8, dist: 22, pierce: 8, shape: 'bullet', payload: hit(1.5, { knock: 2, status: [st('shock', 3)], world: { mine: 3, chop: 2, charge: 2 } }), onEnd: [{ op: 'nova', radius: 2.4, shape: 'spark', payload: hit(0.6, { gauge: 0.4, world: { mine: 1, charge: 2 } }) }] },
          ] },
        awaken: [aw('添两根铳管：棘轮 +2，重弹丸三发齐射', { k: 'multi', add: 2 }, { k: 'power', mul: 0.92 }), aw('棘轮命中即炸膛，迸出 2 米电火花', { k: 'blast', radius: 2, power: 0.3 })],
      }),
      armor: form('gearmouse', 'armor', {
        kind: 'exo', name: '咬合·棘轮甲', desc: '数十片齿轮彼此咬住的外骨骼，走动时像揣着一座小钟楼。', stats: { def: 0.08, cdr: 0.05, craft: 0.05 },
        passive: { desc: '采集也算替自己上弦：采尽一处资源时，其余幻技各有 15% 几率立刻转好（每 6 秒一次）。', procs: [{ on: 'harvest', icd: 6, desc: '顺手上弦', ops: [{ op: 'special', id: 'reset', at: 'self', power: 0.15 }] }] },
        skill: { name: '上弦反震', desc: '给护甲上弦 5 秒并获得 1.6 倍灵力的护盾。每次受击，发条都会猛然回弹：环射 8 枚齿轮，且 15% 几率转好其他幻技（0.8 秒一次）。弦尽时余力一次泄出，震退周身 4.5 米。', life: '上弦的扭矩会顺手替 8 米内的墙体与设施拧紧每一颗螺丝（修复耐久），并点亮附近的机括。',
          element: 'thunder', tags: ['guard', 'buff', 'proj', 'life'], cd: 14, cost: 20, anim: 'guard',
          ops: [
            { op: 'nova', at: 'self', radius: 8, shape: 'gear', payload: hit(0, { gauge: 0, world: { mend: 6, charge: 3 } }) },
            { op: 'buff', who: 'self', dur: 5, id: 'gearmouse_wind', name: '上弦', shield: 1.6, procs: [{ on: 'hurt', icd: 0.8, desc: '发条回弹', ops: [
              { op: 'proj', at: 'self', pattern: 'ring', count: 8, speed: 20, radius: 0.3, dist: 9, bounce: 1, shape: 'gear', payload: hit(0.4, { gauge: 0.4, knock: 0.6 }) },
              { op: 'special', id: 'reset', at: 'self', power: 0.15 },
            ] }] },
            { op: 'nova', at: 'self', delay: 5, radius: 4.5, shape: 'spark', payload: hit(2.2, { knock: 5, status: [st('slow', 2)], world: { mine: 2, charge: 3 } }) },
          ] },
        awaken: [aw('上弦护盾加厚，另得 0.7 倍灵力护盾', { k: 'guard', shield: 0.7 }), aw('泄力化作两重波，余震再来一次', { k: 'echo', times: 1, delay: 0.7, power: 0.4 })],
      }),
      wing: form('gearmouse', 'wing', {
        kind: 'board', name: '逐电·独轮板', desc: '把自己塞进一只大飞轮里蹬起来，连影子都得小跑着追。', stats: { move: 0.08, stamina: 0.15 },
        passive: { desc: '闪避后飞轮惯性未消，2 秒内移速 +15%。', procs: [{ on: 'dash', icd: 2, desc: '惯性', ops: [{ op: 'buff', who: 'self', dur: 2, id: 'gearmouse_roll', name: '惯性', stats: { move: 0.15 } }] }] },
        skill: { name: '飞轮疾走', desc: '踩轮疾驰 11 米撞开敌人，车辙化作持续 3 秒的电火花轨道；此后 5 秒移速 +30%，且每次闪避都会甩下一枚带电棘轮，踩中者被电击并定身 0.9 秒。', life: '赶路神器。车辙压过的机括、灯柱与蓄灵设施会被充能，路边的掉落物则被轮风卷到脚边。',
          element: 'thunder', tags: ['move', 'trap', 'control'], cd: 9, cost: 16, anim: 'dash',
          ops: [
            { op: 'dash', dir: 'move', dist: 11, time: 0.45, width: 1.6, shape: 'gear', payload: hit(1.1, { knock: 1.8, world: { charge: 1.5, gust: 1 } }), trail: { radius: 1.1, dur: 3, tick: 0.5, payload: hit(0.16, { gauge: 0.3, world: { charge: 0.6, gust: 0.8 } }) } },
            { op: 'buff', who: 'self', dur: 5, id: 'gearmouse_wheel', name: '飞轮余势', stats: { move: 0.3 }, procs: [{ on: 'dash', icd: 0.8, desc: '甩落棘轮', ops: [{ op: 'trap', at: 'self', count: 1, radius: 1.4, arm: 0.4, dur: 6, shape: 'gear', ops: [{ op: 'nova', radius: 2, shape: 'spark', payload: hit(0.7, { status: [st('root', 0.9)], world: { charge: 1 } }) }] }] }] },
          ] },
        awaken: [aw('车辙上的火花多留 50%', { k: 'dur', mul: 1.5 }), aw('飞轮有 25% 几率空转一圈，立刻可以再蹬', { k: 'refund', chance: 0.25 })],
      }),
      relic: form('gearmouse', 'relic', {
        kind: 'bell', name: '催工·发条铃', desc: '匠作坊里催人上工的铜铃，铃舌是一枚拧紧的发条，响起来谁都坐不住。', stats: { cdr: 0.08, craft: 0.12, spRegen: 0.08 },
        passive: { desc: '施放幻技时有 12% 几率“对上齿”，其余幻技各有 30% 几率立刻转好（每 8 秒一次）。', procs: [{ on: 'cast', chance: 0.12, icd: 8, desc: '对上齿', ops: [{ op: 'special', id: 'reset', at: 'self', power: 0.3 }] }] },
        skill: { name: '超频机括', desc: '敲响催工铃：8 秒内自身冷却流速 +70%（14 米内的队友与随行灵兽得其半数），每次普攻额外迸出 2 枚弹跳 3 次的齿轮弹；铃响一瞬，8 米内敌人被电得一哆嗦（感电 1 秒）。', life: '14 米内的工坊、灵枢柱同享 70% 提速，10 米内机括与蓄灵匣充满电、受损设施得到修补。站在基地中央摇一下，满屋炉火齐鸣。',
          element: 'thunder', tags: ['buff', 'proj', 'life'], cd: 20, cost: 26, anim: 'raise',
          ops: [
            { op: 'special', id: 'overclock', at: 'self', radius: 14, dur: 8, power: 0.7 },
            { op: 'nova', at: 'self', radius: 8, shape: 'spark', payload: hit(1, { status: [st('shock', 1)], world: { charge: 2 } }) },
            { op: 'nova', at: 'self', radius: 10, shape: 'gear', payload: hit(0, { gauge: 0, world: { charge: 6, mend: 4 } }) },
            { op: 'buff', who: 'self', dur: 8, id: 'gearmouse_over', name: '超频连射', procs: [{ on: 'basic', icd: 0.35, desc: '迸齿', ops: [{ op: 'proj', at: 'self', count: 2, spread: 0.3, speed: 30, radius: 0.22, dist: 20, bounce: 3, shape: 'gear', payload: hit(0.18, { gauge: 0.25, world: { mine: 0.5, chop: 0.4, charge: 0.3 } }) }] }] },
          ] },
        awaken: [aw('铃声绕梁，超频延长 30%', { k: 'dur', mul: 1.3 }), aw('铃停之前，3 枚护身齿轮绕身切割 8 秒', { k: 'orbit', count: 3, dur: 8, power: 0.2 })],
      }),
    },
    rune: { id: 'gearmouse', name: '超频', desc: '幻技冷却缩短 20%；施放后 3 秒内自身冷却流速再 +20%（每 6 秒一次）。', life: '每次施放都顺手给 8 米内的工坊与灵枢柱提速 20%；立于纹柱时，灵枢柱作业速度 +25%，效率 +15%。', mods: [{ k: 'cdr', mul: 0.8 }, { k: 'proc', proc: { on: 'cast', icd: 6, desc: '超频', ops: [{ op: 'special', id: 'overclock', at: 'self', radius: 8, dur: 3, power: 0.2 }] } }] },
    ult: {
      name: '真身·永动机鼠', desc: '化为一头浑身齿轮外露的巨大机关鼠，变身时引爆电火花并让全身冷却翻倍流转；普攻变为三连齿轮扫射，期间幻技冷却再缩短 20%。', dur: 12, stats: { atk: 0.2, move: 0.3, cdr: 0.2, crit: 0.08 },
      start: [{ op: 'special', id: 'overclock', at: 'self', radius: 16, dur: 12, power: 1 }, { op: 'nova', at: 'self', radius: 6, shape: 'spark', payload: hit(2.4, { knock: 3, status: [st('shock', 1.2)], world: { charge: 8, mend: 6 } }) }],
      basic: [{ op: 'proj', count: 3, spread: 0.32, speed: 32, radius: 0.35, dist: 22, bounce: 2, shape: 'gear', payload: hit(0.3, { gauge: 0.4, world: { mine: 1, chop: 0.8, charge: 0.5 } }) }], basicInterval: 0.32, mods: [{ k: 'cdr', mul: 0.8 }, { k: 'bounce', add: 1 }],
    },
    attacks: [
      { id: 'bite', name: '棘轮撕咬', range: 2, cd: 2.2, windup: 0.4, tele: { kind: 'cone', size: 2.2, angle: 1.4 }, ops: [{ op: 'melee', reach: 2.2, angle: 1.4, hits: 2, interval: 0.15, shape: 'fang', payload: hit(0.5) }] },
      { id: 'spit', name: '崩齿连射', min: 4, range: 14, cd: 6, windup: 0.7, tele: { kind: 'line', size: 14 }, ops: [{ op: 'proj', pattern: 'burst', count: 5, interval: 0.12, spread: 0.12, speed: 20, radius: 0.25, dist: 16, bounce: 1, shape: 'gear', payload: hit(0.32, { gauge: 0.4 }) }] },
      { id: 'wheel', name: '飞轮乱窜', min: 3, range: 10, cd: 9, windup: 0.8, tele: { kind: 'line', size: 10 }, ops: [{ op: 'dash', dist: 10, time: 0.5, width: 1.4, shape: 'gear', payload: hit(1.2, { knock: 2 }), trail: { radius: 0.9, dur: 2, tick: 0.5, payload: hit(0.15, { gauge: 0.3 }) } }] },
    ],
    companion: { role: 'support', aura: { cdr: 0.05, craft: 0.1 }, desc: '跟在脚边叮叮当当，远远地朝敌人吐齿轮；它在身旁时幻技转得更快，做活也更利索。' },
    work: { craft: 3, power: 3, haul: 2 },
    ranch: { product: 'gearpart', every: 300, feed: ['mineral', 'fruit'], likes: ['oil', 'gearpart', 'crystal'] },
    temper: 'timid', active: 'any', capture: { base: 0.3, hint: '胆小，被惊动便踩着飞轮逃走。先用定身或睡眠留住它，或拿灵油慢慢投喂——它闻到机油味就走不动路。' },
    drops: [{ item: 'gearpart', n: [1, 3], chance: 1 }, { item: 'oil', n: [1, 1], chance: 0.35 }, { item: 'circuit', n: [1, 1], chance: 0.15 }],
  },
  // ─────────────── 38 磁石蟾 ───────────────
  {
    id: 'magnetoad', no: 38, name: '磁石蟾', title: '两极在腹', element: 'rock', element2: 'thunder', family: 'mech', rarity: 2, world: 'gear',
    desc: '左角为子，右角为午，腹中一块活的磁石。它蹲过的地方，路人的铁钉、发簪和铜钱都会不翼而飞，第二天整整齐齐排在它的背上。',
    base: { hp: 120, atk: 95, def: 125, spi: 70, spd: 3.6 },
    body: { plan: 'toad', size: 1.1, colors: { main: '#4a5563', belly: '#c7ccd1', accent: '#d8413a', glow: '#4fa3ff', eye: '#ffb52e' }, prop: { head: 1.1, plump: 1.35, legs: 0.95 }, features: ['horns:bull', 'face:bigmouth', 'back:stone', 'mark:circuit', 'aura:dust'] },
    signature: 'armor',
    forms: {
      weapon: form('magnetoad', 'weapon', {
        kind: 'hammer', name: '负阴·吸铁锤', desc: '半人高的磁石锤头，一面朱红一面靛蓝，收在背上时总会粘着几枚别人的铜钱。', stats: { atk: 0.06, def: 0.04, harvest: 0.1 },
        passive: { desc: '普攻 25% 几率令目标带磁：把 4 米内的敌人与掉落物往一处吸拢（每 3 秒一次）。', procs: [{ on: 'basic', chance: 0.25, icd: 3, desc: '带磁', ops: [{ op: 'nova', at: 'target', radius: 4, shape: 'sand', payload: hit(0.3, { knock: -2, world: { gust: 1.5 } }) }] }] },
        skill: { name: '磁锤往返', desc: '掷出磁锤飞行 14 米后折返，去、回各砸一次。每次命中都把敌人向你拽近 3 米并破甲 5 秒，同时迸出一道跳 3 次的磁电弧。', life: '去程砸矿、回程把崩落的矿石与一地掉落物吸回脚边；电弧会跳向相邻矿脉接着凿。',
          element: 'rock', tags: ['proj', 'control'], cd: 9, cost: 20, anim: 'throw',
          ops: [{ op: 'proj', count: 1, speed: 20, radius: 1.1, dist: 14, pierce: 12, boomerang: true, shape: 'hammer', payload: hit(1.3, { knock: -3, status: [st('armorBreak', 5)], world: { mine: 4, chop: 1.5, gust: 3 } }), onHit: [{ op: 'chain', element: 'thunder', jumps: 3, jumpRange: 5, shape: 'bolt', payload: hit(0.3, { gauge: 0.4, world: { mine: 1.5, charge: 0.5 } }) }] }] },
        awaken: [aw('锤头更重：体积 +30%，威力 +12%', { k: 'area', mul: 1.3 }, { k: 'power', mul: 1.12 }), aw('掷锤之际，两枚异极磁石绕身回护 6 秒', { k: 'orbit', count: 2, dur: 6, power: 0.09 })],
      }),
      armor: form('magnetoad', 'armor', {
        kind: 'plate', name: '两仪·磁石铠', desc: '胸前一枚阴阳鱼状的磁盘，箭矢飞近时会莫名其妙地拐弯。', stats: { def: 0.12, hp: 0.06, harvest: 0.06 },
        passive: { desc: '受击时磁盘偏转来势，获得 0.5 倍灵力护盾并把攻击者推开 2 米（每 6 秒一次）。', procs: [{ on: 'hurt', icd: 6, desc: '斥力', ops: [{ op: 'buff', who: 'self', dur: 4, id: 'magnetoad_repel', name: '斥力', shield: 0.5 }, { op: 'nova', at: 'self', radius: 3, shape: 'ring', payload: hit(0.3, { knock: 2 }) }] }] },
        skill: { name: '两极翻转', desc: '阴极朝外：1.6 秒内把 9 米内的敌人层层吸到身前，同时撑起 2 倍灵力的磁壁。随后两极骤翻，积攒的一切轰然弹开——震伤、击飞并眩晕 1 秒，10 块磁石向四方飞射。', life: '吸聚时把 12 米内的掉落物尽数收到脚下，并诱使矿脉额外吐出矿石；翻转那一下等于朝四周各抡了五镐，挖矿收尾一击了事。',
          element: 'rock', tags: ['guard', 'control', 'area', 'life'], cd: 16, cost: 28, anim: 'smash',
          ops: [
            { op: 'buff', who: 'self', dur: 6, id: 'magnetoad_wall', name: '磁极护壁', shield: 2 },
            { op: 'special', id: 'magnet', at: 'self', radius: 12, dur: 1.6, power: 1 },
            { op: 'zone', at: 'self', follow: true, radius: 9, dur: 1.5, tick: 0.25, pull: 1.4, shape: 'sand', payload: hit(0.18, { gauge: 0.25, status: [st('slow', 0.6)], world: { gust: 1.5, mine: 0.6 } }) },
            { op: 'nova', at: 'self', delay: 1.65, radius: 9, shape: 'rock', payload: hit(3.2, { knock: 9, lift: 1.5, status: [st('stun', 1)], world: { mine: 5, till: 1 } }) },
            { op: 'proj', at: 'self', delay: 1.65, pattern: 'ring', count: 10, speed: 22, radius: 0.5, dist: 14, pierce: 1, shape: 'rock', payload: hit(0.4, { gauge: 0.3, world: { mine: 1 } }) },
          ] },
        awaken: [aw('磁场更广，吸聚与弹射范围 +20%', { k: 'area', mul: 1.2 }), aw('翻转余震：两极再翻一次，威力四成', { k: 'echo', times: 1, delay: 2, power: 0.4 })],
      }),
      wing: form('magnetoad', 'wing', {
        kind: 'crystal', name: '无根·悬磁履', desc: '鞋底嵌着与大地同极的磁晶，穿上它便再没踩过实地。', stats: { move: 0.04, def: 0.05, stamina: 0.1 },
        passive: { desc: '闪避的起点留下一小口磁井，1.5 秒内把敌人与掉落物往中心拽（每 4 秒一次）。', procs: [{ on: 'dash', icd: 4, desc: '残磁', ops: [{ op: 'zone', at: 'origin', radius: 3, dur: 1.5, tick: 0.3, pull: 0.8, shape: 'sand', payload: hit(0.06, { gauge: 0.2, world: { gust: 1 } }) }] }] },
        skill: { name: '同极相斥', desc: '与大地同极，轰然把自己弹到 5 米高空并向前掠出 7 米；离地处的反冲震伤 3.5 米内敌人，随即塌成一口磁井，2.4 秒内不断把人往中心拖。', life: '6 块悬浮磁石自脚下连成通往瞄准处的斜阶，留存 12 秒：高差 8 米内的矮崖、河面与高墙都够得着；磁井则把散落一地的矿石归拢成一堆。',
          element: 'rock', tags: ['move', 'terrain', 'control'], cd: 11, cost: 20, anim: 'leap',
          ops: [
            { op: 'nova', at: 'self', radius: 3.5, shape: 'rock', payload: hit(1.8, { lift: 1.2, world: { mine: 2.5, till: 1 } }) },
            { op: 'zone', at: 'self', delay: 0.05, radius: 5, dur: 2.4, tick: 0.4, pull: 1.2, shape: 'sand', payload: hit(0.28, { gauge: 0.3, status: [st('slow', 0.8)], world: { gust: 1.5, mine: 0.5 } }) },
            { op: 'platform', kind: 'rock', radius: 1.4, count: 6, up: 0.35, dur: 12, range: 14 },
            { op: 'launch', up: 5, forward: 7, glide: 3 },
          ] },
        awaken: [aw('石阶与磁井多留 40%', { k: 'dur', mul: 1.4 }), aw('磁井翻搅不休：起跳处与井中之敌身上不时爆开碎石', { k: 'blast', radius: 2.5, power: 0.35 })],
      }),
      relic: form('magnetoad', 'relic', {
        kind: 'compass', name: '司南·定脉勺', desc: '一柄永远指向宝物的铜勺。它的主人没有迷过路，只是常常绕路。', stats: { luck: 0.08, harvest: 0.1, def: 0.04 },
        passive: { desc: '采尽一处资源时勺柄轻颤，把 8 米内的掉落物全吸过来（每 3 秒一次）。', procs: [{ on: 'harvest', icd: 3, desc: '指归', ops: [{ op: 'special', id: 'magnet', at: 'self', radius: 8, dur: 0.6, power: 0.5 }] }] },
        skill: { name: '子午磁柱', desc: '插下两根子午磁柱，存在 12 秒。磁柱每 1.2 秒放出一道弹跳 4 次的磁电弧，并把 6 米内的敌人一寸寸往柱脚拖。', life: '勺柄一转，30 米内的矿脉与宝箱现形 15 秒。把磁柱立在矿区里，它们会自己敲矿、归拢掉落，也能给机括充能。',
          element: 'rock', tags: ['summon', 'control', 'life'], cd: 18, cost: 26, anim: 'raise',
          ops: [
            { op: 'special', id: 'scan', at: 'self', radius: 30, dur: 15 },
            { op: 'summon', kind: 'totem', count: 2, dur: 12, interval: 1.2, reach: 10, shape: 'pillar', ops: [
              { op: 'chain', element: 'thunder', jumps: 4, jumpRange: 6, shape: 'bolt', payload: hit(0.27, { gauge: 0.35, world: { mine: 1.2, charge: 1 } }) },
              { op: 'nova', at: 'self', radius: 6, shape: 'ring', payload: hit(0, { gauge: 0, knock: -1, world: { gust: 1.5 } }) },
            ] },
          ] },
        awaken: [aw('再添一根中宫磁柱', { k: 'multi', add: 1 }, { k: 'power', mul: 0.9 }), aw('磁电弧附带 15% 几率感电 0.6 秒，磁柱多立一成半时间', { k: 'status', s: st('shock', 0.6, 1, 0.15) }, { k: 'dur', mul: 1.15 })],
      }),
    },
    rune: { id: 'magnetoad', name: '磁吸', desc: '幻技命中处生出一口磁涡，把 4.5 米内的敌人往中心拽 3 米。', life: '砸矿、伐木、收割时掉落物自动聚拢并飞向你；立于纹柱时，灵枢柱效率 +30%、作用量 +10%。', mods: [{ k: 'gravity', radius: 4.5, force: 3 }, { k: 'world', mul: 1.1, add: { gust: 1.5 } }] },
    ult: {
      name: '真身·太磁玄蟾', desc: '化为山丘般的玄铁巨蟾，变身先吸后斥，把半个战场搅成一团；普攻变为磁舌卷击，将前方敌人成串拖到嘴边再一掌拍下，期间幻技命中皆带引力。', dur: 12, stats: { def: 0.35, hp: 0.2, atk: 0.2 },
      start: [{ op: 'special', id: 'magnet', at: 'self', radius: 16, dur: 2, power: 1.5 }, { op: 'nova', at: 'self', radius: 12, shape: 'sand', payload: hit(0.6, { knock: -7 }) }, { op: 'nova', at: 'self', delay: 0.7, radius: 7, shape: 'rock', payload: hit(2.6, { knock: 6, lift: 2, status: [st('stun', 1)], world: { mine: 8 } }) }],
      basic: [{ op: 'melee', reach: 7, angle: 0.7, shape: 'tentacle', payload: hit(0.45, { knock: -4, world: { mine: 2, reap: 1, gust: 2 } }) }, { op: 'melee', delay: 0.3, reach: 3.6, angle: 2, shape: 'hammer', payload: hit(1, { knock: 1, world: { mine: 4, chop: 2 } }) }], basicInterval: 0.75, mods: [{ k: 'gravity', radius: 4, force: 2 }],
    },
    attacks: [
      { id: 'tongue', name: '磁舌卷物', range: 6, cd: 4, windup: 0.6, tele: { kind: 'line', size: 6 }, ops: [{ op: 'melee', reach: 6, angle: 0.35, shape: 'tentacle', payload: hit(0.9, { knock: -4 }) }] },
      { id: 'leap', name: '玄铁蟾跃', min: 3, range: 9, cd: 7, windup: 0.9, tele: { kind: 'circle', size: 3.4, at: 'target' }, ops: [{ op: 'dash', dist: 7, time: 0.55, onEnd: [{ op: 'nova', radius: 3.4, shape: 'rock', payload: hit(1.4, { lift: 1.5, knock: 2 }) }] }] },
      { id: 'flip', name: '翻极', range: 7, cd: 14, windup: 1.1, element: 'thunder', tele: { kind: 'circle', size: 7, at: 'self' }, ops: [{ op: 'zone', at: 'self', radius: 7, dur: 1.2, tick: 0.3, pull: 1.1, shape: 'spark', payload: hit(0.1, { gauge: 0.3 }) }, { op: 'nova', at: 'self', delay: 1.3, radius: 5, shape: 'spark', payload: hit(1.5, { knock: 6, status: [st('shock', 0.8)] }) }] },
    ],
    companion: { role: 'guard', aura: { def: 0.05, harvest: 0.08 }, desc: '守在你身前，用磁舌把远处的敌人卷过来挨揍；打扫战场时掉落物会自己往它肚皮底下滚。' },
    work: { haul: 4, mine: 3, power: 2 },
    ranch: { product: 'mithrilore', every: 420, feed: ['mineral', 'meat'], likes: ['ironbar', 'mithrilore', 'gearpart'] },
    temper: 'neutral', active: 'any', capture: { base: 0.24, hint: '皮厚腿慢，先用破甲啃下它的防御；别站在它正前方六米内，磁舌一卷便贴脸了。喂精铁锭能很快讨它欢心。' },
    drops: [{ item: 'mithrilore', n: [1, 2], chance: 0.8 }, { item: 'ironore', n: [1, 3], chance: 0.7 }, { item: 'circuit', n: [1, 1], chance: 0.2 }],
  },
  // ─────────────── 39 蜂巢机 ───────────────
  {
    id: 'dronebee', no: 39, name: '蜂巢机', title: '没有蜂后的蜂巢', element: 'thunder', family: 'mech', rarity: 2, world: 'gear',
    desc: '一只悬空的六角机匣，腹中住着上百枚蜂针大小的无人机。匠神失踪后它们仍按最后一道命令行事：采集，搬运，保护主人——谁都可以是主人。',
    base: { hp: 75, atk: 125, def: 70, spi: 130, spd: 5.6 },
    body: { plan: 'drone', size: 0.9, colors: { main: '#f2b81f', belly: '#2e2a33', accent: '#f7f3e6', glow: '#8ef0ff', eye: '#ff4d5e' }, prop: { body: 1.1, wings: 1.2 }, features: ['mark:stripes', 'wings:small', 'tail:scorpion', 'lamp', 'aura:sparks'], hover: 1.4 },
    signature: 'relic',
    forms: {
      weapon: form('dronebee', 'weapon', {
        kind: 'cannon', name: '万针·蜂巢炮', desc: '六管并列的肩扛炮，炮口是规整的蜂房，扳机一扣满耳嗡鸣。', stats: { atk: 0.07, crit: 0.05, harvest: 0.05 },
        passive: { desc: '暴击会暴露弱点，自动补射一枚追踪蜂针（每 1 秒一次）。', procs: [{ on: 'crit', icd: 1, desc: '补射', ops: [{ op: 'proj', at: 'self', count: 1, speed: 26, radius: 0.3, dist: 26, homing: 9, shape: 'missile', payload: hit(0.35, { gauge: 0.3 }) }] }] },
        skill: { name: '信标蜂雨', desc: '在瞄准处打下信标，标记 4 米内的敌人 5 秒；半秒后 10 枚蜂针飞弹自天上依次砸落，最后一架母机俯冲自爆，炸伤并感电 1 秒。', life: '指哪炸哪：信标落进矿脉或密林，飞弹便把那一片连树带石掀翻；砸在水面上也能电晕鱼群。',
          element: 'thunder', tags: ['proj', 'area'], cd: 9, cost: 22, anim: 'shoot',
          ops: [
            { op: 'nova', at: 'aim', range: 24, radius: 4, shape: 'ring', payload: hit(0.2, { gauge: 0.3, status: [st('mark', 5)] }) },
            { op: 'proj', at: 'aim', range: 24, delay: 0.5, pattern: 'rain', count: 10, interval: 0.08, area: 3.5, speed: 26, radius: 0.9, dist: 16, shape: 'missile', payload: hit(0.36, { gauge: 0.3, world: { mine: 1.2, chop: 1.2, charge: 0.4 } }) },
            { op: 'nova', at: 'aim', range: 24, delay: 1.5, radius: 3.2, shape: 'drone', payload: hit(1.2, { knock: 2, status: [st('shock', 1)], world: { mine: 3, chop: 3, charge: 2 } }) },
          ] },
        awaken: [aw('加挂弹巢：飞弹 +2，母机身后再跟两架僚机', { k: 'multi', add: 2 }, { k: 'power', mul: 0.92 }), aw('落点残留电磁云 3 秒，持续电击', { k: 'trail', element: 'thunder', dur: 3, power: 0.18 })],
      }),
      armor: form('dronebee', 'armor', {
        kind: 'exo', name: '格栅·工蜂甲', desc: '六角格片拼成的轻甲，哪一片裂了，就有工蜂默默飞来换上新的。', stats: { hp: 0.06, regen: 0.004, healing: 0.06 },
        passive: { desc: '受击时格片间吐出应急胶层，立刻回复 0.4 倍灵力的生命（每 10 秒一次）。', procs: [{ on: 'hurt', icd: 10, desc: '应急胶层', ops: [{ op: 'buff', who: 'self', dur: 1.5, id: 'dronebee_glue', name: '应急胶层', heal: 0.4 }] }] },
        skill: { name: '抢修编队', desc: '放出 3 只工蜂护卫 8 秒，每秒为 6 米内的队友修补生命；你每次挨打，便有一只工蜂亮着红灯撞向敌人（1.2 秒一次）。同时获得 1.2 倍灵力护盾。', life: '工蜂会顺手补好 6 米内受损的墙体与设施。守城的夜里往墙角一站，便是一支活的修理队。',
          element: 'thunder', tags: ['summon', 'heal', 'guard', 'life'], cd: 16, cost: 24, anim: 'raise',
          ops: [
            { op: 'summon', at: 'self', kind: 'spirit', count: 3, dur: 8, interval: 1, reach: 8, shape: 'drone', ops: [{ op: 'nova', at: 'self', radius: 6, shape: 'spark', payload: hit(0.1, { gauge: 0.2, heal: 0.11, world: { mend: 1.5 } }) }] },
            { op: 'buff', who: 'self', dur: 8, id: 'dronebee_guard', name: '编队护卫', shield: 1.2, procs: [{ on: 'hurt', icd: 1.2, desc: '自爆工蜂', ops: [{ op: 'proj', at: 'self', count: 1, speed: 18, radius: 0.5, dist: 18, homing: 8, shape: 'drone', payload: hit(0.2, { gauge: 0.3 }), onEnd: [{ op: 'nova', radius: 2, shape: 'spark', payload: hit(0.6, { knock: 1.5 }) }] }] }] },
          ] },
        awaken: [aw('编制扩充：工蜂 +1，护盾加厚两成半', { k: 'multi', add: 1 }), aw('工蜂携带净化喷头，施放时清除队友减益并回血', { k: 'proc', proc: { on: 'cast', icd: 10, desc: '净化喷洒', ops: [{ op: 'special', id: 'cleanse', at: 'self', radius: 6 }, { op: 'buff', who: 'allies', radius: 6, dur: 1, id: 'dronebee_spray', name: '净化喷洒', heal: 0.4 }] } })],
      }),
      wing: form('dronebee', 'wing', {
        kind: 'jet', name: '巡田·四旋翼', desc: '匠神当年为了偷懒播种造出来的背负旋翼，后来被拿去打仗，它自己一直很遗憾。', stats: { move: 0.05, farm: 0.1, stamina: 0.1 },
        passive: { desc: '闪避时抖落一枚全息浮标，映出你的假身引开敌人，1.5 秒后炸响（每 6 秒一次）。', procs: [{ on: 'dash', icd: 6, desc: '诱导浮标', ops: [{ op: 'special', id: 'decoy', at: 'origin', count: 1, dur: 1.5, shape: 'drone', ops: [{ op: 'nova', radius: 2.2, shape: 'spark', payload: hit(0.4, { gauge: 0.4 }) }] }] }] },
        skill: { name: '低空撒播', desc: '旋翼把你拉升 6 米并滑翔 7 秒。头 5 秒里机腹每 0.6 秒投下一枚蜂针雷，落地半秒后布防，敌人踩中便炸开并迟缓。', life: '飞越农田时，舱内种子会自动撒进身下 7 米内已开垦的空地（起飞、中途、收尾共三轮），机腹同时洒水。一片大田，一趟飞完春播。',
          element: 'thunder', tags: ['move', 'trap', 'life'], cd: 12, cost: 22, anim: 'leap',
          ops: [
            { op: 'launch', up: 6, forward: 5, glide: 7 },
            { op: 'zone', at: 'self', delay: 0.2, follow: true, radius: 3.2, dur: 5, tick: 0.6, shape: 'spark', payload: hit(0.1, { gauge: 0.2, world: { water: 0.15, charge: 0.3 } }), onTick: [{ op: 'trap', at: 'origin', count: 1, radius: 1.3, arm: 0.5, dur: 8, shape: 'needle', ops: [{ op: 'nova', radius: 2, shape: 'spark', payload: hit(0.9, { gauge: 0.5, status: [st('slow', 1.5)] }) }] }] },
            { op: 'special', id: 'sow', at: 'self', delay: 0.3, radius: 7 },
            { op: 'special', id: 'sow', at: 'self', delay: 2.6, radius: 7 },
            { op: 'special', id: 'sow', at: 'self', delay: 5, radius: 7 },
          ] },
        awaken: [aw('机腹喷雾更足：洒水、催苗效果提升', { k: 'world', mul: 1.4, add: { grow: 4 } }), aw('副机随行：另投下一片蜂针雷场，旋翼还能二段拉升', { k: 'multi', add: 1 })],
      }),
      relic: form('dronebee', 'relic', {
        kind: 'drum', name: '嗡鸣·巢心鼓', desc: '鼓面是一整块蜂蜡，鼓腔里住着一座城。敲一下，全城出动。', stats: { companion: 0.1, harvest: 0.08, spi: 0.05 },
        passive: { desc: '采尽一处资源时，一架侦察蜂飞出，向最近目标射出 2 枚蜂针（每 2 秒一次）。', procs: [{ on: 'harvest', icd: 2, desc: '侦察蜂', ops: [{ op: 'proj', count: 2, spread: 0.6, speed: 22, radius: 0.3, dist: 16, homing: 7, shape: 'needle', payload: hit(0.25, { gauge: 0.3, world: { mine: 1, chop: 1, reap: 1 } }) }] }] },
        skill: { name: '蜂群协议', desc: '擂响巢鼓，放出 5 架无人蜂机随身 14 秒，各自锁定 16 米内的敌人，每 1.2 秒射出一枚追踪蜂针；随行灵兽受到编队协同，攻击 +15%。', life: '四下无敌时蜂群自动切换为采集协议：飞向附近的树木、矿脉与熟透的庄稼轮番作业，人坐着喝茶也有进账。',
          element: 'thunder', tags: ['summon', 'proj', 'life'], cd: 20, cost: 30, anim: 'raise',
          ops: [
            { op: 'summon', at: 'self', kind: 'spirit', count: 5, dur: 14, interval: 1.2, reach: 16, shape: 'drone', ops: [{ op: 'proj', count: 1, speed: 24, radius: 0.3, dist: 18, homing: 8, shape: 'needle', payload: hit(0.15, { gauge: 0.2, world: { mine: 0.9, chop: 0.9, reap: 1, charge: 0.2 } }) }] },
            { op: 'buff', who: 'companions', radius: 20, dur: 14, id: 'dronebee_link', name: '编队协同', stats: { atk: 0.15, move: 0.1 } },
          ] },
        awaken: [aw('蜂机 +2', { k: 'multi', add: 2 }, { k: 'power', mul: 0.92 }), aw('蜂针命中后弹向另一个目标', { k: 'chain', jumps: 1, power: 0.45 })],
      }),
    },
    rune: { id: 'dronebee', name: '蜂群', desc: '施放幻技时放出 2 枚护身蜂刃环绕 6 秒，并派出一架蜂机随身射击 6 秒（每 5 秒一次）。', life: '蜂刃与蜂机同样会伐木、采矿、收割；立于纹柱时，灵枢柱的作用持续时间 +30%，效率 +15%。', mods: [{ k: 'orbit', count: 2, dur: 6, power: 0.2 }, { k: 'proc', proc: { on: 'cast', icd: 5, desc: '蜂机出巢', ops: [{ op: 'summon', at: 'self', kind: 'spirit', count: 1, dur: 6, interval: 1, reach: 14, shape: 'drone', ops: [{ op: 'proj', count: 1, speed: 24, radius: 0.3, dist: 16, homing: 7, shape: 'needle', payload: hit(0.14, { gauge: 0.2, world: { mine: 0.8, chop: 0.8, reap: 1 } }) }] }] } }] },
    ult: {
      name: '真身·万机母巢', desc: '化为遮住半边天的机械母巢悬停半空，登场即释放 6 架战蜂；普攻变为四联装追踪飞弹，期间所有幻技的投射物与召唤物 +1。', dur: 13, stats: { atk: 0.25, companion: 0.2, move: 0.1 },
      start: [{ op: 'nova', at: 'self', radius: 6, shape: 'spark', payload: hit(1.8, { knock: 3, status: [st('shock', 1)] }) }, { op: 'launch', up: 3, glide: 13 }, { op: 'summon', at: 'self', kind: 'spirit', count: 6, dur: 13, interval: 1.4, reach: 16, shape: 'drone', ops: [{ op: 'proj', count: 1, speed: 24, radius: 0.3, dist: 18, homing: 8, shape: 'needle', payload: hit(0.16, { gauge: 0.2, world: { mine: 1, chop: 1, reap: 1 } }) }] }],
      basic: [{ op: 'proj', pattern: 'burst', count: 4, interval: 0.07, spread: 0.4, speed: 24, radius: 0.35, dist: 24, homing: 7, shape: 'missile', payload: hit(0.28, { gauge: 0.25, world: { mine: 0.8, chop: 0.8 } }) }], basicInterval: 0.55, mods: [{ k: 'multi', add: 1 }],
    },
    attacks: [
      { id: 'needle', name: '蜂针点射', min: 3, range: 15, cd: 3, windup: 0.5, tele: { kind: 'line', size: 12 }, ops: [{ op: 'proj', pattern: 'burst', count: 3, interval: 0.14, spread: 0.1, speed: 22, radius: 0.25, dist: 16, shape: 'needle', payload: hit(0.4, { gauge: 0.3 }) }] },
      { id: 'dive', name: '俯冲蜇刺', range: 7, cd: 6, windup: 0.7, tele: { kind: 'line', size: 8 }, ops: [{ op: 'dash', dist: 8, time: 0.4, width: 1.2, shape: 'needle', payload: hit(1.2, { status: [st('shock', 0.6)] }) }] },
      { id: 'swarm', name: '蜂幕齐射', range: 14, cd: 13, windup: 1, tele: { kind: 'circle', size: 3, at: 'self' }, ops: [{ op: 'orbit', count: 6, radius: 2, dur: 2, speed: 5, shape: 'drone', payload: hit(0.3, { gauge: 0.2 }), release: [{ op: 'proj', count: 6, spread: 1.4, speed: 15, radius: 0.35, dist: 16, homing: 2.5, shape: 'drone', payload: hit(0.45, { gauge: 0.3 }) }] }] },
    ],
    companion: { role: 'gather', aura: { harvest: 0.08, atk: 0.03 }, desc: '在头顶盘旋，交战时点射敌人，闲暇时飞去采你附近的树、矿与熟透的作物。' },
    work: { haul: 4, reap: 3, chop: 2, grow: 2 },
    ranch: { product: 'honey', every: 260, feed: ['mineral', 'fruit', 'spirit'], likes: ['honey', 'oil', 'powercell'] },
    temper: 'neutral', active: 'day', capture: { base: 0.22, hint: '飞得快却很脆，锁链与泡牢类幻技能把它从半空拖下来。它还保留着采蜜的本能，花蜜一放就会悬停。' },
    drops: [{ item: 'circuit', n: [1, 2], chance: 0.7 }, { item: 'gearpart', n: [1, 2], chance: 0.7 }, { item: 'honey', n: [1, 1], chance: 0.3 }, { item: 'powercell', n: [1, 1], chance: 0.12 }],
  },
];
