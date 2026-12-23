/** C 组 · 天浮界（上）：云绵羊 / 雷羽雀 / 风鲤 */
import type { SkillOp, SpeciesDef } from '../../types';
import { aw, form, hit, st } from './dsl';

const cloudsheep: SpeciesDef = {
  id: 'cloudsheep', no: 25, name: '云绵羊', title: '牧云而生', element: 'wind', family: 'beast', rarity: 1, world: 'sky',
  desc: '吃晨雾长大的羊，绒毛里常年兜着三两滴没下完的雨。天浮界的旅人若在夜里迷了路，抱紧一只，它会慢悠悠把人送回最近的岛——只是路上要打七八个盹。',
  base: { hp: 125, atk: 72, def: 103, spi: 100, spd: 3.8 },
  body: { plan: 'quad', size: 0.95, colors: { main: '#f6f3ff', belly: '#ffe6d8', accent: '#86d9cf', glow: '#c9fff0', eye: '#3a4a6b' }, prop: { body: 1.25, plump: 1.7, legs: 0.7, head: 0.9, ears: 1.1 }, features: ['ears:droop', 'horns:ram', 'mane:cloud', 'tail:cloud', 'collar:bell'] },
  signature: 'armor',
  forms: {
    weapon: form('cloudsheep', 'weapon', {
      kind: 'umbrella', name: '绵云·听雨伞', desc: '伞面是一整张晒得蓬松的云绒，收拢时能听见里面的雨声。', stats: { def: 0.08, farm: 0.08 },
      passive: { desc: '普攻有 25% 几率从伞尖弹出一小朵云，把目标轻轻顶离地面。', procs: [{ on: 'basic', chance: 0.25, icd: 1.5, desc: '伞尖弹云', ops: [{ op: 'nova', at: 'target', radius: 1.8, shape: 'cloud', payload: hit(0.3, { gauge: 0.4, knock: 1.5, lift: 2.5, world: { gust: 1, water: 0.1 } }) }] }] },
      skill: {
        name: '推云送客', desc: '撑伞一推，送出一团越滚越大的绵云，顶着沿途敌人一路向前；云到尽头轰然散开，把周围敌人抛上半空，1.5 秒后齐齐摔落，再受一次重击并眩晕。', life: '云团滚过的一线会洒水浇田、割下草药灌木，尽头炸开时浇透一整圈田地，并把沿途掉落物吹回你身边。',
        element: 'wind', tags: ['proj', 'control', 'life'], cd: 9, cost: 18, anim: 'thrust',
        ops: [{
          op: 'proj', count: 1, speed: 9, radius: 1.1, dist: 12, pierce: 12, grow: 0.05, shape: 'cloud', payload: hit(1, { gauge: 0.8, knock: 6.5, world: { water: 0.35, reap: 1.2, gust: 1 } }),
          onEnd: [
            { op: 'nova', radius: 4.6, shape: 'cloud', payload: hit(0.75, { lift: 6, status: [st('float', 1.4)], world: { water: 0.5, gust: 2 } }) },
            { op: 'nova', delay: 1.5, radius: 5, shape: 'wave', payload: hit(1.1, { gauge: 0.5, status: [st('stun', 0.8)], world: { chop: 1 } }) },
          ],
        }],
      },
      awaken: [aw('一次推出两团绵云', { k: 'multi', add: 1 }), aw('云团滚得更大，散开的范围更广', { k: 'grow', v: 0.05 }, { k: 'area', mul: 1.2 })],
    }),
    armor: form('cloudsheep', 'armor', {
      kind: 'robe', name: '云裘·枕梦', desc: '穿上它的人总觉得肩头落着一只打瞌睡的羊，站久了脚跟会自己离地。', stats: { hp: 0.1, def: 0.1, dmgTaken: -0.05, coldRes: 6 },
      passive: { desc: '受击时绒毛炸开，在脚下铺一层绊脚的软云，每 5 秒至多一次。', procs: [{ on: 'hurt', icd: 5, desc: '绒云绊足', ops: [{ op: 'zone', at: 'self', radius: 3, dur: 2.5, tick: 0.5, shape: 'cloud', payload: hit(0.08, { gauge: 0.2, status: [st('slow', 1)] }) }] }] },
      skill: {
        name: '绵云叠垫', desc: '抖落满身云绒，从脚下朝准星方向叠出五朵可踩踏的云垫，自己借势跃上第一朵。8 秒内身轻如絮、受到的伤害降低 25% 并获得护盾，谁打在云上就会被弹开。', life: '五朵云垫能踩 14 秒：跨断崖、登浮岛，或给高处搭屋当脚手架。轻身期间从高处落下只会飘，不会摔。',
        element: 'wind', tags: ['guard', 'terrain', 'move', 'buff'], cd: 14, cost: 22, anim: 'leap',
        ops: [
          { op: 'platform', at: 'self', kind: 'cloud', radius: 2.2, dur: 14, count: 5, up: 1.2 },
          { op: 'nova', at: 'self', radius: 4.5, shape: 'cloud', payload: hit(1.5, { knock: 5, lift: 1.5, world: { gust: 1.5, water: 0.15 } }) },
          { op: 'launch', up: 3.5, forward: 3, glide: 4, allies: 4 },
          { op: 'buff', who: 'self', dur: 8, id: 'cloudpad', name: '云垫', stats: { dmgTaken: -0.25, move: 0.1 }, shield: 1.6, status: [st('feather', 8)], procs: [{ on: 'hurt', icd: 0.7, desc: '一弹而开', ops: [{ op: 'nova', at: 'self', radius: 3, shape: 'cloud', payload: hit(0.45, { gauge: 0.5, knock: 4.5 }) }] }] },
        ],
      },
      awaken: [aw('云垫多铺两朵、停留更久，弹起后还会再颠两下', { k: 'multi', add: 2 }, { k: 'dur', mul: 1.3 }), aw('起云时再裹一层云绒护盾，云垫弹人更疼', { k: 'guard', shield: 0.9 }, { k: 'power', mul: 1.25 })],
    }),
    wing: form('cloudsheep', 'wing', {
      kind: 'cloud', name: '筋斗·绒云', desc: '两团跟在脚后跟的小云，走一步蹭一下，像怕被落下的羊羔。', stats: { stamina: 0.2, move: 0.04 },
      passive: { desc: '闪避时在脚下留一朵只撑得住片刻的小云，悬空时也能再踩一脚，每 2.5 秒一次。', procs: [{ on: 'dash', icd: 2.5, desc: '步下生云', ops: [{ op: 'platform', at: 'self', kind: 'cloud', radius: 1.5, dur: 4 }] }] },
      skill: { name: '驱羊过岗', desc: '一声吆喝，三只云羊奔腾而出，越滚越大，撞得沿途敌人东倒西歪，跑到尽头各自化作一场急雨，淋得敌人步履迟缓；你则骑上头羊的背一跃十四米，再抱着羊毛缓缓飘落。', life: '云羊跑过的田垄跟着落一阵小雨，顺道撞落灌木上的果子；骑羊一跃十四米，断崖深涧都只当是个小土岗。',
          element: 'wind', tags: ['move', 'proj', 'life'], cd: 10, cost: 20, anim: 'leap',
          ops: [
            { op: 'proj', at: 'self', count: 3, spread: 0.6, speed: 14, radius: 0.9, dist: 16, pierce: 12, grow: 0.04, shape: 'cloud', payload: hit(0.75, { gauge: 0.5, knock: 4, world: { water: 0.15, reap: 1, gust: 1 } }), onEnd: [{ op: 'nova', radius: 3, shape: 'drop', element: 'water', payload: hit(0.5, { gauge: 0.6, status: [st('slow', 1.5)], world: { water: 0.4, reap: 1 } }) }] },
            { op: 'launch', up: 3, forward: 14, glide: 4 },
          ] },
      awaken: [aw('起跳时身法一轻：加速 3 秒，冷却 -10%', { k: 'haste', dur: 3, v: 0.3 }, { k: 'cdr', mul: 0.9 }), aw('云羊养得更肥，撞得更狠', { k: 'area', mul: 1.25 }, { k: 'power', mul: 1.2 })],
    }),
    relic: form('cloudsheep', 'relic', {
      kind: 'flute', name: '牧云·短笛', desc: '一截空心云杉枝，只吹得出一支曲子，而且从来没人听完过。', stats: { capture: 0.05, ranch: 0.15 },
      passive: { desc: '施放任意幻技时，有 30% 几率补上一声笛音，治疗身边同伴。', procs: [{ on: 'cast', chance: 0.3, icd: 3, desc: '笛声和鸣', ops: [{ op: 'nova', at: 'self', radius: 6, shape: 'note', payload: hit(0, { gauge: 0.1, heal: 0.4, world: { lure: 1 } }) }] }] },
      skill: {
        name: '数羊谣', desc: '吹笛唤来三只小云羊，排着队从敌人头顶跳过，一只比一只叫人眼皮沉。第三只落地时，圈中敌人尽数睡去——梦里挨的打叫不醒它们，却会在醒来那一刻连本带利一并发作；好梦将尽，羊群还会折回来齐齐踩上一脚。', life: '睡着的野兽结契率提高 20%；笛声还能安抚一片草场上的灵兽，让它们不再惊逃，被羊蹄踩过的田也长得更快。',
        element: 'wind', tags: ['control', 'area', 'life'], cd: 18, cost: 26, cast: 0.3, anim: 'raise',
        ops: [
          { op: 'proj', count: 1, speed: 13, radius: 1, dist: 13, pierce: 6, gravity: 8, shape: 'cloud', payload: hit(0.6, { gauge: 0.4, status: [st('slow', 2)], world: { lure: 2, grow: 8 } }) },
          { op: 'proj', delay: 0.8, count: 1, speed: 13, radius: 1, dist: 13, pierce: 6, gravity: 8, shape: 'cloud', payload: hit(0.6, { gauge: 0.4, status: [st('slow', 2)], world: { lure: 2, grow: 8 } }) },
          { op: 'proj', delay: 1.6, count: 1, speed: 13, radius: 1, dist: 13, pierce: 6, gravity: 8, shape: 'cloud', payload: hit(0.6, { gauge: 0.4, status: [st('slow', 2)], world: { lure: 2, grow: 8 } }) },
          {
            op: 'zone', at: 'aim', range: 13, radius: 5.5, dur: 2.4, tick: 0.8, shape: 'note', payload: hit(0, { gauge: 0.1, status: [st('slow', 1)], world: { lure: 0.8, grow: 4 } }),
            onEnd: [
              { op: 'special', id: 'dream', radius: 5.5, dur: 4, power: 0.2, shape: 'note' },
              { op: 'nova', radius: 5.5, shape: 'note', payload: hit(0, { gauge: 0.1, world: { lure: 5, grow: 12 } }) },
              { op: 'nova', delay: 3.7, radius: 5.5, shape: 'cloud', payload: hit(3, { knock: 2, lift: 2 }) },
            ],
          },
        ],
      },
      awaken: [aw('梦境更宽，羊群也来得更勤', { k: 'area', mul: 1.25 }, { k: 'cdr', mul: 0.88 }), aw('酣眠更久，叫醒它们的那一脚更狠', { k: 'dur', mul: 1.3 }, { k: 'power', mul: 1.3 })],
    }),
  },
  rune: { id: 'cloudsheep', name: '轻灵', desc: '幻技灵力消耗降低 35%，施放距离延长 35%。', life: '浇灌、收割、采掘都能隔得更远，灵力也更耐用；立于纹柱时，灵枢柱半径 +35%、作用量 +27%。', mods: [{ k: 'cost', mul: 0.65 }, { k: 'range', mul: 1.35 }] },
  ult: {
    name: '真身·垂天云羊', desc: '化作小山般的云羊，一落脚便铺开一整片可站立的云海，把队友一起托上天。冲撞所到之处弹飞敌人；期间幻技消耗减半，每次施放都裹上云绒护盾。', dur: 13, stats: { def: 0.35, hp: 0.15, dmgTaken: -0.2 },
    start: [{ op: 'platform', at: 'self', kind: 'cloud', radius: 6, dur: 14, up: 0.6 }, { op: 'nova', at: 'self', radius: 8, shape: 'cloud', payload: hit(2.6, { knock: 4, lift: 5, status: [st('float', 1.5)], world: { water: 0.6, gust: 3 } }) }, { op: 'launch', up: 5, glide: 5, allies: 9 }],
    basic: [{ op: 'melee', reach: 4, angle: 2.4, shape: 'cloud', payload: hit(0.95, { gauge: 0.6, knock: 3.5, lift: 1.5, world: { chop: 2, reap: 2, gust: 1 } }) }], basicInterval: 0.6,
    mods: [{ k: 'cost', mul: 0.5 }, { k: 'guard', shield: 0.6 }],
  },
  attacks: [
    { id: 'ram', name: '软绵顶撞', range: 6, cd: 4, windup: 0.6, tele: { kind: 'line', size: 6, at: 'self' }, ops: [{ op: 'dash', dist: 6, time: 0.4, width: 1.5, shape: 'cloud', payload: hit(1, { knock: 4.5 }) }] },
    { id: 'yawn', name: '困意羊鸣', min: 3, range: 10, cd: 9, windup: 0.8, tele: { kind: 'circle', size: 3.2, at: 'target' }, ops: [{ op: 'zone', at: 'target', radius: 3.2, dur: 3, tick: 0.75, shape: 'note', payload: hit(0.25, { gauge: 0.3, status: [st('slow', 1.2), st('sleep', 1.4, 1, 0.12)] }) }] },
  ],
  companion: { role: 'support', aura: { def: 0.06, stamina: 0.12, ranch: 0.05 }, desc: '寸步不离地挤在你腿边，用一声哈欠拖慢追兵；有它在，全队走路都省力气。' },
  work: { ranch: 3, water: 2 },
  ranch: { product: 'wool', every: 220, feed: ['grass', 'fruit'], likes: ['skyfruit', 'berry'] },
  temper: 'timid', active: 'day', capture: { base: 0.36, hint: '脾气软，受惊就往云里钻。先用浮空果哄住它，或趁它打盹时结契。' },
  drops: [{ item: 'wool', n: [1, 3], chance: 1 }, { item: 'cloudsilk', n: [1, 2], chance: 0.45 }, { item: 'meat', n: [1, 2], chance: 0.5 }],
};

const thunderlark: SpeciesDef = {
  id: 'thunderlark', no: 26, name: '雷羽雀', title: '衔雷报春', element: 'thunder', family: 'bird', rarity: 2, world: 'sky',
  desc: '每年第一声春雷都是它叼来的。身子不过巴掌大，却偏爱往最厚的积雨云里钻，出来时羽尖噼啪作响，得意得像偷到了灯油。',
  base: { hp: 72, atk: 120, def: 66, spi: 142, spd: 6.3 },
  body: { plan: 'bird', size: 0.6, colors: { main: '#5746b8', belly: '#f6e9b0', accent: '#ffd23f', glow: '#c9a4ff', eye: '#fff27a' }, prop: { head: 1.15, wings: 1.2, tail: 1.4, plump: 1.1 }, features: ['ears:feather', 'tail:feather', 'wings:feather', 'mark:stripes', 'aura:sparks'], hover: 1.1 },
  signature: 'weapon',
  forms: {
    weapon: form('thunderlark', 'weapon', {
      kind: 'bow', name: '惊蛰·引雷弓', desc: '两翼绷成弓臂，弓弦是一道不肯落地的电光，拉满时手腕会微微发麻。', stats: { crit: 0.06, dmg_thunder: 0.08 },
      passive: { desc: '暴击时电弧从目标身上窜向附近两个敌人。', procs: [{ on: 'crit', icd: 1.2, desc: '电弧窜动', ops: [{ op: 'chain', jumps: 2, jumpRange: 7, shape: 'bolt', payload: hit(0.35, { gauge: 0.4, world: { charge: 0.5 } }) }] }] },
      skill: {
        name: '三候引雷', desc: '射出一支系着雷符的箭，在命中处钉下标记；其后每隔半息落下一道天雷，三候三雷，末雷最重，附带眩晕并向旁人连跳三次。', life: '一箭能把沉睡机括灌满灵电，三道落雷还会震裂矿石、电翻鱼群；射向自家的电力设施可应急供电。',
        element: 'thunder', tags: ['proj', 'area'], cd: 9, cost: 20, anim: 'shoot',
        ops: [{
          op: 'proj', count: 1, speed: 38, radius: 0.35, dist: 32, homing: 0.15, shape: 'arrow', payload: hit(0.8, { gauge: 0.6, status: [st('mark', 5)], world: { charge: 2, mine: 0.5 } }),
          onEnd: [
            { op: 'nova', delay: 0.5, radius: 2, shape: 'bolt', payload: hit(0.75, { gauge: 0.6, status: [st('shock', 2)], world: { charge: 2.5, mine: 1.5, reap: 0.8 } }) },
            { op: 'nova', delay: 1, radius: 2.3, shape: 'bolt', payload: hit(0.75, { gauge: 0.6, status: [st('shock', 2)], world: { charge: 2.5, mine: 1.5, reap: 0.8 } }) },
            { op: 'nova', delay: 1.5, radius: 3, shape: 'bolt', payload: hit(1.3, { status: [st('stun', 0.9)], world: { charge: 4, mine: 2.5, reap: 1.2 } }) },
            { op: 'chain', delay: 1.55, jumps: 3, jumpRange: 8, falloff: 0.85, shape: 'bolt', payload: hit(0.4, { gauge: 0.4, world: { charge: 1.5 } }) },
          ],
        }],
      },
      awaken: [aw('标记处再追落一道天雷', { k: 'skyfall', count: 1, power: 0.55 }), aw('引雷箭会自行寻敌，落雷范围更大', { k: 'homing', v: 0.6 }, { k: 'area', mul: 1.25 })],
    }),
    wing: form('thunderlark', 'wing', {
      kind: 'feather', name: '掠霄·紫电翎', desc: '薄薄两片紫羽，扇一下亮一下，夜里飞过像有人在天上划火石。', stats: { move: 0.06, spRegen: 0.1 },
      passive: { desc: '闪避时抖落三枚带电的翎羽，追着敌人扎过去。', procs: [{ on: 'dash', icd: 1.5, desc: '落翎', ops: [{ op: 'proj', at: 'self', count: 3, spread: 0.8, speed: 20, radius: 0.3, dist: 14, homing: 0.7, shape: 'feather', payload: hit(0.22, { gauge: 0.3, world: { charge: 0.5 } }) }] }] },
      skill: {
        name: '振翎播雷', desc: '拔身直上高空展翼滞翔，随后连振七次羽翼，每次都向正下方抖落两道碎雷；最后一振将余电尽数倾下，震晕脚下的一切。', life: '从机巧设施上空滑过，便能沿路把它们逐个充满；飞越山脊时，碎雷会替你敲下沿途矿脉的边角。',
        element: 'thunder', tags: ['move', 'area', 'proj'], cd: 12, cost: 22, anim: 'leap',
        ops: [
          { op: 'launch', up: 8, forward: 4, glide: 5 },
          ...[0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((delay): SkillOp => ({ op: 'proj', at: 'self', delay, pattern: 'rain', count: 2, interval: 0.15, area: 3.5, speed: 40, radius: 1.3, dist: 10, shape: 'spark', payload: hit(0.38, { gauge: 0.35, world: { charge: 1, mine: 0.6 } }) })),
          { op: 'proj', at: 'self', delay: 4, pattern: 'rain', count: 1, area: 2, speed: 45, radius: 3.6, dist: 14, shape: 'bolt', payload: hit(1.9, { status: [st('stun', 0.8)], world: { charge: 3, mine: 1.5 } }) },
        ],
      },
      awaken: [aw('碎雷落处更宽，振翅时身法更疾', { k: 'area', mul: 1.3 }, { k: 'haste', dur: 4, v: 0.3 }), aw('碎雷落地后还会四下窜跳', { k: 'chain', jumps: 2, power: 0.35 })],
    }),
    relic: form('thunderlark', 'relic', {
      kind: 'bell', name: '惊蛰·唤雷铃', desc: '铃舌是一粒被驯服的球形闪电，不摇也会自己响。', stats: { cdr: 0.04, farm: 0.08 },
      passive: { desc: '触发元素反应时铃声回荡，恢复自身与同伴少许生命并短暂加速。', procs: [{ on: 'reaction', icd: 4, desc: '铃应', ops: [{ op: 'buff', who: 'allies', radius: 7, dur: 3, name: '铃应', heal: 0.3, status: [st('haste', 3)] }] }] },
      skill: {
        name: '春雷唤蛰', desc: '摇响今春头一声雷，震荡四周；随后 10 秒铃悬腰间，普攻会接连敲出连跳三人的雷弧，随行灵兽也被惊得精神抖擞，攻势与脚程齐涨。', life: '第一声雷会惊醒土里的种子，大幅催长四周作物，并给机括设施灌电；铃悬期间每次采收都会再响一声，催熟旁边的庄稼。',
        element: 'thunder', tags: ['buff', 'area', 'life'], cd: 16, cost: 24, anim: 'raise',
        ops: [
          { op: 'nova', at: 'self', radius: 7, shape: 'wave', payload: hit(1.8, { status: [st('shock', 3)], world: { charge: 4, grow: 25 } }) },
          { op: 'buff', who: 'self', dur: 10, id: 'springbell', name: '悬铃', stats: { dmg_thunder: 0.1 }, procs: [
            { on: 'basic', icd: 0.8, desc: '敲铃成弧', ops: [{ op: 'chain', jumps: 3, jumpRange: 7, falloff: 0.85, shape: 'bolt', payload: hit(0.42, { gauge: 0.4, world: { charge: 0.8 } }) }] },
            { on: 'harvest', icd: 0.5, desc: '催生余响', ops: [{ op: 'nova', at: 'origin', radius: 4, shape: 'wave', payload: hit(0.2, { gauge: 0.2, world: { grow: 20, charge: 1 } }) }] },
          ] },
          { op: 'buff', who: 'companions', radius: 30, dur: 10, id: 'springbell_pet', name: '惊蛰', stats: { atk: 0.18, move: 0.25 }, status: [st('haste', 6)] },
        ],
      },
      awaken: [aw('悬铃更久', { k: 'dur', mul: 1.4 }), aw('铃弧多跳两人，初雷也会四下窜跳', { k: 'bounce', add: 2 })],
    }),
    armor: form('thunderlark', 'armor', {
      kind: 'crystal', name: '雷纹·玉羽衣', desc: '以雷纹玉片叠成的羽衣，静立时像一件首饰，被碰到时像一场事故。', stats: { def: 0.05, res_thunder: 0.25, move: 0.03 },
      passive: { desc: '受击时有 35% 几率放出静电麻痹攻击者，并让自身灵力回复加快 4 秒。', procs: [{ on: 'hurt', chance: 0.35, icd: 3, desc: '静电反噬', ops: [{ op: 'nova', at: 'target', radius: 1.4, shape: 'spark', payload: hit(0.4, { gauge: 0.6, status: [st('shock', 3)] }) }, { op: 'buff', who: 'self', dur: 4, name: '静电', stats: { spRegen: 0.4 } }] }] },
      skill: { name: '引雷锻羽', desc: '立定身形，引天雷锻打己身：3.2 秒内五道雷霆接连劈在头顶，电得近旁敌人浑身发麻；每受一雷，羽上雷纹便亮一分，攻势叠增一重、护盾添厚一层。第五雷最重，震晕 4.5 米内的敌人，自此羽衣铮铮作响，锋芒毕露。', life: '把自己当避雷针使：五雷落处，近旁的机括、灯柱与工坊一气充满灵力，比搬灵匣省事得多。',
          element: 'thunder', tags: ['guard', 'area', 'buff', 'life'], cd: 15, cost: 22, anim: 'channel',
          ops: [0, 0.8, 1.6, 2.4, 3.2].flatMap((t, i): SkillOp[] => [
            { op: 'nova', at: 'self', delay: t, radius: i === 4 ? 4.5 : 3.4, shape: 'bolt', payload: hit(i === 4 ? 1.4 : 0.55, { gauge: 0.5, status: [i === 4 ? st('stun', 0.8) : st('shock', 2)], world: { charge: 1.5, mine: 0.6 } }) },
            { op: 'buff', who: 'self', delay: t, dur: 8, id: 'thunderlark_temper', name: '雷锻', shield: 0.35, status: [st('might', 8)] },
          ]) },
      awaken: [aw('施放时闪现残影，加速 3 秒', { k: 'haste', dur: 3, v: 0.35 }), aw('天雷更烈，并有 25% 几率立刻可再次施放', { k: 'power', mul: 1.35 }, { k: 'refund', chance: 0.25 })],
    }),
  },
  rune: { id: 'thunderlark', name: '落雷', desc: '幻技命中处再落下 2 道雷击，各造成该技 32% 的威力。', life: '伐木、采矿、收割命中的地方也会追落两道小雷，等于多敲两下，还能顺带给机括充一点电；立于纹柱时，灵枢柱效率 +30%。', mods: [{ k: 'skyfall', count: 2, power: 0.32 }, { k: 'world', mul: 1, add: { charge: 0.5 } }] },
  ult: {
    name: '真身·衔雷灵雀', desc: '化为翼展遮楼的紫电雷雀，腾空而起，啼声即落雷。普攻是在敌群间弹跳的电链；期间每个幻技命中处都额外追一道天雷。', dur: 12, stats: { atk: 0.25, move: 0.35, crit: 0.12, dmg_thunder: 0.2 },
    start: [{ op: 'launch', up: 6, glide: 6 }, { op: 'proj', at: 'self', pattern: 'rain', count: 12, interval: 0.1, area: 8, speed: 45, radius: 1.5, dist: 30, shape: 'bolt', payload: hit(0.7, { gauge: 0.6, status: [st('shock', 3)], world: { charge: 2, mine: 1 } }) }],
    basic: [{ op: 'proj', at: 'self', count: 2, spread: 0.18, speed: 34, radius: 0.4, dist: 24, homing: 0.4, shape: 'feather', payload: hit(0.34, { gauge: 0.4, world: { charge: 0.8, mine: 0.5 } }), onHit: [{ op: 'chain', jumps: 2, jumpRange: 7, falloff: 0.8, shape: 'bolt', payload: hit(0.18, { gauge: 0.2 }) }] }], basicInterval: 0.42,
    mods: [{ k: 'skyfall', count: 1, power: 0.45 }],
  },
  attacks: [
    { id: 'peck', name: '电喙俯啄', range: 9, cd: 4, windup: 0.5, tele: { kind: 'line', size: 9, at: 'self' }, ops: [{ op: 'dash', dist: 9, time: 0.35, width: 1.1, shape: 'bolt', payload: hit(0.9, { gauge: 0.6, status: [st('shock', 2)] }) }] },
    { id: 'quills', name: '三翎连珠', min: 4, range: 18, cd: 5, windup: 0.5, tele: { kind: 'cone', size: 14, angle: 0.6, at: 'self' }, ops: [{ op: 'proj', count: 3, spread: 0.35, speed: 18, radius: 0.35, dist: 20, shape: 'feather', payload: hit(0.6, { gauge: 0.4 }) }] },
    { id: 'callbolt', name: '啼唤天雷', min: 3, range: 20, cd: 9, windup: 1, tele: { kind: 'circle', size: 2.6, at: 'target' }, ops: [{ op: 'nova', at: 'aim', range: 22, radius: 2.6, shape: 'bolt', payload: hit(1.5, { status: [st('stun', 0.6)] }) }] },
  ],
  companion: { role: 'assault', aura: { dmg_thunder: 0.1, move: 0.04 }, desc: '绕着你头顶飞个不停，见谁靠近就俯冲去啄，啄完还要叫来一道雷才算完。' },
  work: { power: 3, light: 1 },
  ranch: { product: 'feather', every: 200, feed: ['fruit', 'mineral'], likes: ['skyfruit', 'honey'] },
  temper: 'timid', active: 'day', capture: { base: 0.3, hint: '飞得快又胆小。雷暴天它贪玩忘形，最好下手；冰系缓速也能让它落地。' },
  drops: [{ item: 'feather', n: [1, 3], chance: 1 }, { item: 'thunderjade', n: [1, 1], chance: 0.35 }],
};

const windkoi: SpeciesDef = {
  id: 'windkoi', no: 27, name: '风鲤', title: '逆流问天', element: 'wind', element2: 'water', family: 'aqua', rarity: 2, world: 'sky',
  desc: '天浮界没有河，它便游在风里。长鳍拖成两条红绸，逆风时最快。传说第一条跃过龙门的鲤鱼，不是跳上去的，是被这阵风托上去的。',
  base: { hp: 88, atk: 112, def: 76, spi: 124, spd: 5.2 },
  body: { plan: 'fish', size: 0.9, colors: { main: '#ff7f5c', belly: '#fff7ee', accent: '#2fb8a6', glow: '#8ffbe0', eye: '#1d3c48' }, prop: { body: 1.1, tail: 1.8, wings: 1.4 }, features: ['tail:ribbon', 'face:whiskers', 'mark:spots', 'aura:water'], hover: 1.2 },
  signature: 'weapon',
  forms: {
    weapon: form('windkoi', 'weapon', {
      kind: 'fan', name: '逆鳞·流锦扇', desc: '扇骨是鱼刺，扇面是一整片织锦似的鳍，摇起来有水声。', stats: { harvest: 0.12, dmg_wind: 0.06 },
      passive: { desc: '采收时扇底生风，把附近掉落物一并卷到身边。', procs: [{ on: 'harvest', icd: 1, desc: '顺手牵风', ops: [{ op: 'nova', at: 'self', radius: 7, shape: 'tornado', payload: hit(0, { gauge: 0, world: { gust: 2 } }) }] }] },
      skill: {
        name: '逆鳞风涡', desc: '一扇卷起追着准星前行的龙卷，把沿途敌人不断吸入涡心反复切割；行至尽头，涡中之水轰然倾覆，将卷住的敌人抛上天——风与水相激，自成一场水龙卷。', life: '龙卷走到哪收到哪：成熟作物、草药、鱼群都会被卷起，掉落物一路带回你身边，路过的田还能润上一层水。',
        element: 'wind', tags: ['zone', 'area', 'control', 'life'], cd: 11, cost: 24, anim: 'slash',
        ops: [{
          op: 'zone', at: 'aim', range: 4, radius: 3, dur: 5, tick: 0.5, pull: 1.7, drift: 2.4, shape: 'tornado', payload: hit(0.36, { gauge: 0.4, world: { reap: 1.3, gust: 2, water: 0.12 } }),
          onEnd: [{ op: 'nova', radius: 4.4, element: 'water', shape: 'wave', payload: hit(1.7, { element: 'water', gauge: 1, lift: 5, world: { water: 0.5, gust: 3, reap: 1 } }) }],
        }],
      },
      awaken: [aw('身侧再卷起一道小龙卷，倾覆之后更有余波', { k: 'multi', add: 1 }), aw('涡心更大，倾覆更重', { k: 'area', mul: 1.25 }, { k: 'power', mul: 1.2 })],
    }),
    wing: form('windkoi', 'wing', {
      kind: 'fin', name: '绸尾·化龙鳍', desc: '腰后垂下两条红绸长鳍，跑起来像有人在身后替你撑着风。', stats: { move: 0.07, res_water: 0.15 },
      passive: { desc: '闪避时甩尾扫出一弯水刃。', procs: [{ on: 'dash', icd: 1.6, desc: '甩尾', ops: [{ op: 'melee', at: 'self', reach: 3.4, angle: 3.2, element: 'water', shape: 'wave', payload: hit(0.4, { element: 'water', gauge: 0.5, knock: 2, world: { water: 0.2, reap: 0.8 } }) }] }] },
      skill: { name: '一跃龙门', desc: '拍尾立起一座八米宽的水龙门，纵身一跃而过，借浪头直上九米高空，再滑翔 5 秒；龙门在身后矗立 6 秒，把追兵与飞矢统统拦下、冲退。跃过此门便算半条龙——7 秒内攻击、水风伤害与脚程俱增。', life: '起跳的大浪把近旁田垄浇个透；跃起九米有余，逆着瀑布与高崖而上，再借滑翔飘到对岸。身后的水门还能替你挡住追来的兽群。',
          element: 'water', tags: ['move', 'terrain', 'buff', 'life'], cd: 12, cost: 22, anim: 'leap',
          ops: [
            { op: 'nova', at: 'self', radius: 4, shape: 'wave', payload: hit(2.4, { lift: 3, world: { water: 0.4, reap: 1 } }) },
            { op: 'wall', at: 'self', length: 8, height: 4, dur: 6, shape: 'wave', payload: hit(0.35, { gauge: 0.5, knock: 2, status: [st('slow', 1.5)] }) },
            { op: 'launch', up: 9.5, forward: 9, glide: 5 },
            { op: 'buff', who: 'self', dur: 7, id: 'dragongate', name: '半龙', stats: { atk: 0.15, dmg_water: 0.2, dmg_wind: 0.2, move: 0.15 } },
          ] },
      awaken: [aw('龙门立得更久，半龙之势更长', { k: 'dur', mul: 1.4 }), aw('另有一尾水影随后扑至，掀起余浪并再托你一程', { k: 'echo', times: 1, delay: 0.5, power: 0.5 })],
    }),
    relic: form('windkoi', 'relic', {
      kind: 'gourd', name: '纳川·风葫芦', desc: '葫芦里住着一条小风，喝饱了就想吐，吐空了又嚷饿。', stats: { sp: 0.1, luck: 0.04 },
      passive: { desc: '葫中余风随行：击败敌人时吸来四周掉落，并回复少许生命。', procs: [{ on: 'kill', icd: 2, desc: '葫吞', ops: [{ op: 'special', id: 'magnet', at: 'self', radius: 9, power: 0 }, { op: 'buff', who: 'self', dur: 1, name: '葫吞', heal: 0.35 }] }] },
      skill: {
        name: '吞江吐浪', desc: '先吞后吐：葫芦张口一吸，把敌人拽到面前、将飞来的敌方弹幕一并吞下；略一憋气，喷出两秒的滚滚浪柱，冲得人站不住脚。', life: '一吸能把周围掉落物尽数收来；随后的浪柱可随准星扫动，隔着十几米浇灌成片田地，也能催响潮音巨螺。',
        element: 'water', tags: ['beam', 'control', 'life'], cd: 14, cost: 26, cast: 0.25, anim: 'channel',
        ops: [
          { op: 'special', id: 'magnet', at: 'self', radius: 10, power: 0.9 },
          { op: 'special', id: 'absorb', at: 'self', radius: 7, power: 0.12 },
          { op: 'nova', at: 'self', radius: 8, element: 'wind', shape: 'tornado', payload: hit(0.5, { element: 'wind', gauge: 0.15, status: [st('slow', 1.5)], world: { gust: 3 } }) },
          { op: 'beam', delay: 1, length: 13, width: 2, dur: 2, tick: 0.25, follow: true, shape: 'wave', payload: hit(0.52, { gauge: 0.35, knock: 0.8, world: { water: 0.16, gust: 0.4 } }) },
        ],
      },
      awaken: [aw('肚量见长，浪柱喷得更久更远', { k: 'dur', mul: 1.3 }, { k: 'range', mul: 1.25 }), aw('浪柱冲过之处留下水洼，反复拍打', { k: 'trail', element: 'water', dur: 4, power: 0.2 })],
    }),
    armor: form('windkoi', 'armor', {
      kind: 'scale', name: '锦鳞·好运甲', desc: '红白相间的鳞片一片压一片，出门前摸一下，据说当天走路都会捡到灵玉。', stats: { luck: 0.1, hp: 0.08, def: 0.05 },
      passive: { desc: '受击时有 20% 几率脱落一片锦鳞代你挡灾，化作护盾。', procs: [{ on: 'hurt', chance: 0.2, icd: 4, desc: '替灾', ops: [{ op: 'buff', who: 'self', dur: 6, name: '替灾鳞', shield: 0.7 }] }] },
      skill: {
        name: '锦鲤转运', desc: '三尾锦鲤绕身巡游，撞击来犯之敌；12 秒内你与队友鸿运当头，机缘、暴击俱涨。每当你受伤，便有一尾锦鲤替你分忧，化出护盾；锦鲤离去时洒下一场甘雨，治疗众人。', life: '鸿运期间采集与收获更易出好货，种植产量提高 15%，结契率提高 8%。开宝箱、收庄稼、投契符之前，先转一转运。',
        element: 'water', tags: ['buff', 'guard', 'heal', 'life'], cd: 18, cost: 24, anim: 'cast',
        ops: [
          { op: 'buff', who: 'allies', radius: 12, dur: 12, id: 'koiluck', name: '鸿运', stats: { luck: 0.25, crit: 0.08, farm: 0.15, capture: 0.08 }, status: [st('lucky', 12)] },
          { op: 'buff', who: 'self', dur: 8, id: 'koiguard', name: '锦鲤分忧', stats: { dmgTaken: -0.12 }, procs: [{ on: 'hurt', icd: 1.2, desc: '锦鲤分忧', ops: [{ op: 'buff', who: 'self', dur: 5, name: '锦鳞盾', shield: 0.6 }, { op: 'proj', at: 'self', count: 1, speed: 16, radius: 0.6, dist: 12, homing: 0.8, shape: 'fish', payload: hit(0.5, { gauge: 0.5, knock: 2 }) }] }] },
          { op: 'orbit', count: 3, radius: 2.5, dur: 8, speed: 4.5, shape: 'fish', payload: hit(0.36, { gauge: 0.3, knock: 1, world: { water: 0.12, reap: 0.8 } }), release: [{ op: 'nova', at: 'self', radius: 7, shape: 'drop', payload: hit(1.6, { heal: 1.1, world: { water: 0.5, grow: 10 } }) }] },
        ],
      },
      awaken: [aw('多来两尾锦鲤，离去时甘雨连下三阵', { k: 'multi', add: 2 }), aw('鸿运更绵长，甘雨浇田催长也更见效', { k: 'dur', mul: 1.25 }, { k: 'world', mul: 1.8 })],
    }),
  },
  rune: { id: 'windkoi', name: '聚风', desc: '幻技命中把敌人拽向落点 3 米，不再推散，而是收拢。', life: '所有幻技都附带收割与吹拢掉落的效果：采矿时矿石滚回脚边，浇田时顺手收走熟了的庄稼；立于纹柱时，灵枢柱效率 +30%、作用量 +10%。', mods: [{ k: 'knock', v: -3 }, { k: 'world', mul: 1.1, add: { reap: 1, gust: 1 } }] },
  ult: {
    name: '真身·逆流锦龙', desc: '鳞甲尽赤，须长三丈，半鲤半龙，乘一道绕身的水龙卷巡游。普攻甩出叠浪；期间幻技自带聚拢，并灌注水元素，风水相激不绝。', dur: 13, stats: { atk: 0.28, spi: 0.2, move: 0.25, leech: 0.05 },
    start: [{ op: 'launch', up: 5, glide: 4 }, { op: 'nova', at: 'self', radius: 8, element: 'water', shape: 'wave', payload: hit(2.4, { element: 'water', knock: -4, lift: 4, world: { water: 1, reap: 2 } }) }, { op: 'zone', at: 'self', radius: 5, dur: 10, tick: 0.5, pull: 0.5, follow: true, shape: 'tornado', payload: hit(0.16, { gauge: 0.25, world: { reap: 1, gust: 1, water: 0.05 } }) }],
    basic: [{ op: 'proj', at: 'self', count: 1, speed: 20, radius: 1.1, dist: 13, pierce: 8, shape: 'wave', element: 'water', payload: hit(0.85, { element: 'water', gauge: 0.5, knock: -1, world: { water: 0.25, reap: 1.5 } }) }], basicInterval: 0.55,
    mods: [{ k: 'knock', v: -2.5 }, { k: 'infuse', element: 'water', gauge: 0.6 }],
  },
  attacks: [
    { id: 'slap', name: '绸尾横扫', range: 3.2, cd: 3, windup: 0.45, tele: { kind: 'cone', size: 3.4, angle: 2.4, at: 'self' }, ops: [{ op: 'melee', reach: 3.4, angle: 2.4, shape: 'wave', payload: hit(1, { element: 'water', gauge: 0.6, knock: 3 }) }] },
    { id: 'whirl', name: '小旋涡', min: 4, range: 16, cd: 8, windup: 0.8, tele: { kind: 'circle', size: 2.4, at: 'target' }, ops: [{ op: 'zone', at: 'aim', range: 16, radius: 2.4, dur: 4, tick: 0.5, pull: 0.8, drift: 1.5, shape: 'tornado', payload: hit(0.3, { gauge: 0.3 }) }] },
    { id: 'bubblejet', name: '逆流水箭', min: 5, range: 18, cd: 5, windup: 0.5, tele: { kind: 'line', size: 18, at: 'self' }, ops: [{ op: 'proj', pattern: 'burst', count: 3, interval: 0.16, speed: 20, radius: 0.35, dist: 20, shape: 'drop', payload: hit(0.5, { element: 'water', gauge: 0.4 }) }] },
  ],
  companion: { role: 'gather', aura: { luck: 0.08, harvest: 0.08 }, desc: '拖着长鳍在你身侧巡游，跟着谁，谁的运气就会好上一点点。' },
  work: { water: 3, reap: 2 },
  ranch: { product: 'scale', every: 260, feed: ['fruit', 'grass'], likes: ['kelp', 'skyfruit'] },
  temper: 'neutral', active: 'any', capture: { base: 0.28, hint: '它逆风而游。站在上风口投契符最稳；被水系定住或冻住时，它会放弃挣扎。' },
  drops: [{ item: 'scale', n: [1, 3], chance: 1 }, { item: 'cloudsilk', n: [1, 1], chance: 0.3 }, { item: 'pearl', n: [1, 1], chance: 0.08 }],
};

export const SPECIES_C1: SpeciesDef[] = [cloudsheep, thunderlark, windkoi];
