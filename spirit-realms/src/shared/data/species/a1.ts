/** 青岚界（上）：苔团兔 / 青叶狐 / 岚隼 */
import type { SpeciesDef } from '../../types';
import { aw, form, hit, st } from './dsl';

export const A1: SpeciesDef[] = [
  // ─────────────── 1 苔团兔 ───────────────
  {
    id: 'mossbun', no: 1, name: '苔团兔', title: '月下药童', element: 'wood', family: 'beast', rarity: 1, world: 'verdant',
    desc: '蹲着不动时就是一团开了花的青苔。据说月宫玉兔下凡歇脚，打了个盹，醒来背上已长满春天，索性不回去了。',
    base: { hp: 105, atk: 75, def: 90, spi: 130, spd: 5.2 },
    body: { plan: 'quad', size: 0.6, colors: { main: '#8fbf6a', belly: '#fbf4df', accent: '#f2a7c3', glow: '#d8ff9a', eye: '#4a2f2a' }, prop: { head: 1.25, legs: 0.65, ears: 1.5, plump: 1.5, tail: 0.8 }, features: ['ears:long', 'tail:fluffy', 'back:moss', 'back:flowers'] },
    signature: 'relic',
    forms: {
      weapon: form('mossbun', 'weapon', {
        kind: 'dagger', name: '苔玉·双杵匕', desc: '两截捣药的玉杵磨短成匕，握柄裹着一层永远不干的青苔。', stats: { atk: 0.05, move: 0.05, farm: 0.08 },
        passive: { desc: '施放任意幻技时脚边漫开一圈青苔：治疗 2.5 米内友方，并让作物多长 5 秒（每 3 秒一次）。', procs: [{ on: 'cast', icd: 3, desc: '青苔漫地', ops: [{ op: 'nova', at: 'self', radius: 2.5, shape: 'leaf', payload: hit(0, { gauge: 0, heal: 0.15, world: { grow: 5 } }) }] }] },
        skill: { name: '蹬月回身', desc: '一记兔蹬重踹身前敌人并将其蹬退，借力后跃 6 米；原地留下 3 颗苔种，踩中即炸开藤须缠足 1.5 秒。', life: '这一蹬落在树干与石块上，抵得上两记徒手劈凿；后跃时一路掉落的苔痕会治疗友方，并持续催熟脚下作物。',
          element: 'wood', tags: ['melee', 'move', 'trap', 'control'], cd: 7, cost: 14, anim: 'leap',
          ops: [
            { op: 'melee', reach: 2.8, angle: 1.8, shape: 'fist', payload: hit(1.5, { knock: 3, status: [st('stun', 0.4)], world: { chop: 2, mine: 2 } }) },
            { op: 'trap', at: 'self', delay: 0.08, count: 3, spread: 1.8, radius: 1.6, arm: 0.4, dur: 10, shape: 'seed', ops: [{ op: 'nova', radius: 2, shape: 'vine', payload: hit(0.65, { status: [st('root', 1.5)], world: { grow: 6 } }) }] },
            { op: 'dash', delay: 0.14, dir: 'back', dist: 6, time: 0.32, invuln: true, shape: 'leaf', trail: { radius: 1.3, dur: 3, tick: 0.5, payload: hit(0.06, { heal: 0.05, world: { grow: 4 } }) } },
          ] },
        awaken: [aw('苔种 +2，蹬踹附带连踢', { k: 'multi', add: 2 }), aw('半秒后月影再蹬一次（55% 威力）', { k: 'echo', times: 1, delay: 0.5, power: 0.55 })],
      }),
      armor: form('mossbun', 'armor', {
        kind: 'cloak', name: '绒苔·隐月氅', desc: '一件毛茸茸的青苔斗篷，兜帽上垂着两只长耳，风一吹便与草坡分不清了。', stats: { hp: 0.06, def: 0.06, regen: 0.003, capture: 0.05 },
        passive: { desc: '受击时抖落苔绒，令 3 米内敌人迟缓 2 秒（每 5 秒一次）。', procs: [{ on: 'hurt', icd: 5, desc: '苔绒缠足', ops: [{ op: 'nova', at: 'self', radius: 3, shape: 'spore', payload: hit(0.25, { status: [st('slow', 2)] }) }] }] },
        skill: { name: '苔中入定', desc: '缩成一团青苔隐去身形 4 秒并持续回血，脚下铺开 3.6 米苔床：友方每秒受疗，敌人陷足迟缓；6 秒后苔花齐放，震伤敌人并有五成几率令其入睡。', life: '隐身时可以贴近胆小灵兽而不惊动它；苔床不伤生灵，花开之前会一直安抚床上的野兽，积攒亲近并提高捕捉率，铺在田里则缓慢催熟。',
          element: 'wood', tags: ['buff', 'heal', 'zone', 'control', 'life'], cd: 14, cost: 20, anim: 'guard',
          ops: [
            { op: 'buff', who: 'self', dur: 4, id: 'mossbun_hide', name: '苔隐', stats: { move: 0.15 }, status: [st('stealth', 4), st('regen', 4)] },
            { op: 'zone', at: 'self', radius: 3.6, dur: 6, tick: 1, shape: 'spore', payload: hit(0, { gauge: 0.4, heal: 0.2, status: [st('slow', 1.2)], world: { lure: 1.5, grow: 5 } }),
              onEnd: [{ op: 'nova', radius: 3.8, shape: 'petal', payload: hit(1.6, { heal: 0.3, status: [st('sleep', 2.5, 1, 0.5)], world: { lure: 1, grow: 10 } }) }] },
          ] },
        awaken: [aw('隐身与苔床延长 35%', { k: 'dur', mul: 1.35 }), aw('入定时裹上苔衣护盾，花开范围扩大', { k: 'guard', shield: 0.8 }, { k: 'area', mul: 1.2 })],
      }),
      wing: form('mossbun', 'wing', {
        kind: 'cloud', name: '蒲英·踏月绒', desc: '两团蒲公英绒球系在足踝，每一次起跳都会飘走几枚飞籽。', stats: { move: 0.06, stamina: 0.12 },
        passive: { desc: '闪避时弹出 2 枚蒲公英飞籽，自行飘向附近敌人（每 2 秒一次）。', procs: [{ on: 'dash', icd: 2, desc: '飞籽', ops: [{ op: 'proj', at: 'self', count: 2, spread: 0.9, speed: 12, radius: 0.3, dist: 14, homing: 6, shape: 'seed', payload: hit(0.25, { world: { grow: 3 } }) }] }] },
        skill: { name: '月兔三蹦', desc: '连蹦三下，一下比一下高，每次蹬地都震伤并掀开周围敌人；最后一蹦借绒球滑翔 4 秒，落脚处的草籽治疗友方。', life: '连跳可翻过围墙与溪涧；第三次蹬地会把背包里的种子撒进周围 4 米内已开垦的空地，并催熟附近作物。',
          element: 'wood', tags: ['move', 'area', 'heal', 'life'], cd: 10, cost: 18, anim: 'leap',
          ops: [
            { op: 'nova', at: 'self', radius: 2.4, shape: 'leaf', payload: hit(0.8, { knock: 1.2, world: { grow: 4 } }) },
            { op: 'launch', up: 1.6, forward: 3 },
            { op: 'nova', at: 'self', delay: 0.75, radius: 2.8, shape: 'leaf', payload: hit(1, { knock: 1.5, world: { grow: 6 } }) },
            { op: 'launch', delay: 0.75, up: 2.6, forward: 3.5 },
            { op: 'nova', at: 'self', delay: 1.65, radius: 3.6, shape: 'petal', payload: hit(1.5, { knock: 2, lift: 1, heal: 0.4, world: { grow: 12 } }) },
            { op: 'special', id: 'sow', at: 'self', delay: 1.65, radius: 4 },
            { op: 'launch', delay: 1.67, up: 5, forward: 4, glide: 4 },
          ] },
        awaken: [aw('蹬地范围 +30%', { k: 'area', mul: 1.3 }), aw('每次蹬地迸出 2 枚草籽，并提速 3 秒', { k: 'split', count: 2, power: 0.3 }, { k: 'haste', dur: 3, v: 0.25 })],
      }),
      relic: form('mossbun', 'relic', {
        kind: 'mortar', name: '广寒·捣药臼', desc: '巴掌大的白玉药臼，离手便落地生根，自己咚咚地捣起来。', stats: { spi: 0.08, healing: 0.08 },
        passive: { desc: '采尽一处资源时有三成几率捣出药香，治疗身边友方（每 2 秒一次）。', procs: [{ on: 'harvest', chance: 0.3, icd: 2, desc: '药香', ops: [{ op: 'nova', at: 'self', radius: 4, shape: 'petal', payload: hit(0, { gauge: 0, heal: 0.35 }) }] }] },
        skill: { name: '月下捣药', desc: '在瞄准处放下药臼，8 秒内每秒捣一次：震伤 5 米内敌人、治疗友方；药成之时药香炸开，造成大范围伤害与治疗，并洗去友方减益。', life: '每一声捣药都让范围内作物多长 8 秒，药成时再催熟 30 秒；药香同样医治随行灵兽。',
          element: 'wood', tags: ['summon', 'heal', 'area', 'life'], cd: 16, cost: 28, anim: 'throw',
          ops: [
            { op: 'summon', kind: 'totem', at: 'aim', range: 10, count: 1, dur: 8, hp: 0.6, interval: 1, reach: 5, shape: 'totem', ops: [{ op: 'nova', radius: 5, shape: 'leaf', payload: hit(0.34, { heal: 0.2, world: { grow: 8 } }) }] },
            { op: 'nova', at: 'aim', range: 10, delay: 8, radius: 6, shape: 'moon', payload: hit(1.7, { heal: 0.8, knock: 1, world: { grow: 30 } }) },
            { op: 'special', id: 'cleanse', at: 'aim', range: 10, delay: 8, radius: 6 },
          ] },
        awaken: [aw('药臼多捣三成时间', { k: 'dur', mul: 1.3 }), aw('玉杵成双：多放一座药臼', { k: 'multi', add: 1 })],
      }),
    },
    rune: { id: 'mossbun', name: '繁生', desc: '幻技命中后裂出 2 枚青苔种子飞向四周，各造成 35% 威力。', life: '浇水、采伐、收割的落点会多溅出 2 处，且所有幻技都附带少量催熟；立于纹柱时，灵枢柱多连带 1 个目标，效率 +15%。', mods: [{ k: 'split', count: 2, power: 0.35 }, { k: 'world', mul: 1, add: { grow: 6 } }] },
    ult: {
      name: '真身·广寒玉兔', desc: '化为一人多高的月宫玉兔，抡起玉杵捣地，每一杵都疗愈同伴；期间幻技命中迸出药籽，施放时获得护盾。', dur: 12, stats: { hp: 0.25, healing: 0.3, move: 0.2 },
      start: [{ op: 'launch', up: 3 }, { op: 'nova', at: 'self', delay: 1.05, radius: 7, shape: 'moon', payload: hit(2.8, { knock: 3, lift: 1.5, heal: 1.2, world: { grow: 40, till: 2 } }) }],
      basic: [{ op: 'melee', reach: 3.6, angle: 2.2, shape: 'hammer', payload: hit(0.9, { knock: 1, world: { chop: 2, mine: 2 } }), onHit: [{ op: 'nova', radius: 2, shape: 'leaf', payload: hit(0.15, { heal: 0.12, world: { grow: 5 } }) }] }], basicInterval: 0.55,
      mods: [{ k: 'split', count: 2, power: 0.3 }, { k: 'guard', shield: 0.35 }],
    },
    attacks: [
      { id: 'kick', name: '兔蹬腿', ops: [{ op: 'melee', reach: 2, angle: 1.6, shape: 'fist', payload: hit(1, { knock: 2 }) }], range: 2, cd: 2.2, windup: 0.45, tele: { kind: 'cone', size: 2, angle: 1.6, at: 'self' }, weight: 3 },
      { id: 'moss', name: '苔籽弹', ops: [{ op: 'proj', count: 1, speed: 13, radius: 0.3, dist: 11, gravity: 6, shape: 'seed', payload: hit(0.8, { status: [st('slow', 1.5)] }) }], min: 3, range: 9, cd: 4, windup: 0.5, tele: { kind: 'line', size: 9, at: 'self' }, weight: 2 },
      { id: 'duck', name: '钻草堆', ops: [{ op: 'special', id: 'burrow', at: 'self', dur: 1.4, ops: [{ op: 'nova', radius: 2.2, shape: 'leaf', payload: hit(0.7, { knock: 1.5 }) }] }], range: 6, cd: 13, windup: 0.3, tele: { kind: 'none', size: 0 }, weight: 1 },
    ],
    companion: { role: 'support', aura: { healing: 0.08, farm: 0.05 }, desc: '蹦在你脚边嚼草叶；有人受伤时会停下来捣药，战后总能从绒毛里翻出几株灵草。' },
    work: { grow: 3, ranch: 2, reap: 1 },
    ranch: { product: 'herb', every: 200, feed: ['grass', 'fruit'], likes: ['berry', 'herb'] },
    temper: 'timid', active: 'any', capture: { base: 0.48, hint: '极胆小，跑近就会窜走。蹲下慢慢靠近，或丢一把灵莓在草里，它会自己凑过来。' },
    drops: [{ item: 'herb', n: [1, 2], chance: 1 }, { item: 'fiber', n: [1, 2], chance: 0.6 }, { item: 'seed_radish', n: [1, 2], chance: 0.35 }, { item: 'meat', n: [1, 1], chance: 0.35 }],
  },

  // ─────────────── 2 青叶狐 ───────────────
  {
    id: 'leafox', no: 2, name: '青叶狐', title: '千叶之刃', element: 'wood', family: 'beast', rarity: 2, world: 'verdant',
    desc: '尾巴是一整片会呼吸的新叶。追猎时叶脉绷直，锋利得能裁开晨雾；吃饱了便拿它当扇子，给自己扇风。',
    base: { hp: 85, atk: 125, def: 80, spi: 110, spd: 5.4 },
    body: { plan: 'quad', size: 0.9, colors: { main: '#5aa845', belly: '#f3efd2', accent: '#2b6a3a', glow: '#c8ff7a', eye: '#ffcf4a' }, prop: { legs: 1.1, tail: 1.5, ears: 1.2 }, features: ['ears:fox', 'tail:leaf', 'mane:leaf', 'mark:stripes'] },
    signature: 'weapon',
    forms: {
      weapon: form('leafox', 'weapon', {
        kind: 'sword', name: '青脉·裁雾剑', desc: '狐尾展成一柄薄如叶脉的长剑，每一次挥动，剑身都会落叶。', stats: { crit: 0.06, harvest: 0.1 },
        passive: { desc: '暴击时叶脉回弹，一片叶刃追向目标（每 0.8 秒一次）。', procs: [{ on: 'crit', icd: 0.8, desc: '回弹叶刃', ops: [{ op: 'proj', at: 'self', count: 1, speed: 24, radius: 0.35, dist: 18, homing: 8, shape: 'leaf', payload: hit(0.35, { world: { chop: 1, reap: 1 } }) }] }] },
        skill: { name: '叶刃千旋', desc: '六片叶刃绕身飞旋切割近敌，2.2 秒后朝瞄准方向齐射而出，每片都能贯穿一名敌人。', life: '叶刃环绕时走过之处，灌木应声而断，树木也被一层层削开；齐射可隔空伐木、割草药。',
          element: 'wood', tags: ['proj', 'melee'], cd: 8, cost: 18, anim: 'spin',
          ops: [{ op: 'orbit', count: 6, radius: 2.2, dur: 2.2, speed: 7, shape: 'leaf', payload: hit(0.2, { world: { chop: 1, reap: 1 } }), release: [{ op: 'proj', count: 6, spread: 0.45, speed: 26, radius: 0.35, dist: 24, pierce: 1, shape: 'leaf', payload: hit(0.4, { world: { chop: 1.5, reap: 1.5 } }) }] }] },
        awaken: [aw('叶刃 +2', { k: 'multi', add: 2 }), aw('叶刃射尽后回旋归鞘，威力 +15%', { k: 'boomerang' }, { k: 'power', mul: 1.15 })],
      }),
      armor: form('leafox', 'armor', {
        kind: 'bark', name: '荆叶·藏锋甲', desc: '看着是软塌塌的落叶堆，贴身的一面却排满了倒生的细荆。', stats: { def: 0.08, crit: 0.03, res_wood: 0.1 },
        passive: { desc: '击败敌人后，散落的叶片重新贴回身上，获得少量护盾。', procs: [{ on: 'kill', icd: 1, desc: '叶落归身', ops: [{ op: 'buff', who: 'self', dur: 6, id: 'leafox_refit', name: '叶落归身', shield: 0.35 }] }] },
        skill: { name: '荆叶披甲', desc: '震开近敌，披上荆叶甲与一层护盾，持续 9 秒。叶随意动：期间你每施放一次幻技（连同这一次），甲上便抖出五片荆叶各自追刺敌人，旧叶才落，新叶又长回一片护盾。', life: '披甲时连着使浇水、采伐之类的幻技，荆叶同样闻声而动，扑向近旁的草药与熟穗；每采尽一处资源，叶刃还会顺势割开 3 米，一倒便是一片。',
          element: 'wood', tags: ['guard', 'buff', 'proj', 'life'], cd: 14, cost: 20, anim: 'guard',
          ops: [
            { op: 'nova', radius: 2.6, shape: 'leaf', payload: hit(0.9, { knock: 1.8, world: { reap: 1.5, chop: 1 } }) },
            { op: 'buff', who: 'self', dur: 9, id: 'leafox_thorn', name: '荆叶甲', shield: 1.1, stats: { dmgTaken: -0.08 }, procs: [
              { on: 'cast', icd: 0.4, desc: '荆叶随行', ops: [
                { op: 'proj', at: 'self', count: 5, spread: 2.2, speed: 22, radius: 0.3, dist: 16, homing: 7, shape: 'leaf', payload: hit(0.3, { gauge: 0.25, world: { reap: 1, chop: 0.6 } }) },
                { op: 'buff', who: 'self', dur: 5, id: 'leafox_regrow', name: '新叶', shield: 0.3 },
              ] },
              { on: 'harvest', icd: 0.6, desc: '荆叶追割', ops: [{ op: 'nova', radius: 3, shape: 'leaf', payload: hit(0, { gauge: 0, world: { reap: 2, chop: 1.5 } }) }] },
            ] },
          ] },
        awaken: [aw('荆叶带倒刺，命中附加流血', { k: 'status', s: st('bleed', 4, 1) }), aw('每轮荆叶 +2，披甲延长 25%', { k: 'multi', add: 2 }, { k: 'dur', mul: 1.25 })],
      }),
      wing: form('leafox', 'wing', {
        kind: 'leaf', name: '乱红·千叶衣', desc: '衣袂由无数青叶缀成，风一急，整个人便像一树叶子般散开。', stats: { move: 0.07, crit: 0.03 },
        passive: { desc: '闪避后叶影未散，2 秒内暴击率 +12%。', procs: [{ on: 'dash', icd: 1, desc: '叶影', ops: [{ op: 'buff', who: 'self', dur: 2, id: 'leafox_shade', name: '叶影', stats: { crit: 0.12 } }] }] },
        skill: { name: '飞叶替身', desc: '散作漫天飞叶瞬移 9 米，落点旋起叶风伤敌；原地留下一道叶影引开仇敌，3 秒后炸成八片飞刃。', life: '可一步越过溪涧与断崖，落点生出 1.8 米藤台，能在水面与崖边托住你 12 秒。',
          element: 'wood', tags: ['move', 'terrain', 'summon', 'area'], cd: 9, cost: 18, anim: 'dash',
          ops: [
            { op: 'special', id: 'decoy', at: 'self', count: 1, dur: 3, shape: 'leaf', ops: [{ op: 'proj', pattern: 'ring', count: 8, speed: 18, radius: 0.35, dist: 7, pierce: 1, shape: 'leaf', payload: hit(0.6, { world: { chop: 1, reap: 1 } }) }] },
            { op: 'blink', dist: 9, shape: 'leaf', onEnd: [
              { op: 'platform', kind: 'vine', radius: 1.8, dur: 12 },
              { op: 'nova', radius: 2.8, shape: 'leaf', payload: hit(1.6, { knock: 1, world: { reap: 1.5, chop: 1 } }) },
            ] },
          ] },
        awaken: [aw('瞬移更远，冷却缩短 15%', { k: 'range', mul: 1.25 }, { k: 'cdr', mul: 0.85 }), aw('叶影成双，落点叶风再旋一次', { k: 'multi', add: 1 }, { k: 'echo', times: 1, delay: 0.6, power: 0.4 })],
      }),
      relic: form('leafox', 'relic', {
        kind: 'flute', name: '听狐·卷叶笛', desc: '一片卷起的狐尾叶。会吹的人不多，不过它自己也会哼。', stats: { spi: 0.07, capture: 0.08 },
        passive: { desc: '捕捉与采集更顺手：采尽资源时，两成几率哼出一段小调，安抚 6 米内野兽并催熟作物。', procs: [{ on: 'harvest', chance: 0.2, icd: 3, desc: '林间小调', ops: [{ op: 'nova', at: 'self', radius: 6, shape: 'note', payload: hit(0, { gauge: 0, world: { lure: 0.5, grow: 8 } }) }] }] },
        skill: { name: '迷叶三叠', desc: '横笛而行，笛声随身飘出 8 米，听见的敌人迷迷糊糊跟着你打转，脚步渐迟；3.6 秒后一曲终了，漫空听曲的叶子化刃齐落，中者失神 2.5 秒，敌我不分。', life: '笛声所到，野兽渐生亲近，作物随调子一节节往上蹿。曲终之后，若近旁有灵兽已被迷住、或气血折半，便自动替你与它结契一次，不费符纸。',
          element: 'wood', tags: ['area', 'zone', 'control', 'life'], cd: 15, cost: 24, anim: 'channel',
          ops: [{ op: 'zone', at: 'self', follow: true, radius: 8, dur: 3.6, tick: 0.6, pull: 0.8, shape: 'note', payload: hit(0, { gauge: 0.25, status: [st('slow', 1)], world: { lure: 1, grow: 7 } }), onEnd: [
            { op: 'nova', at: 'self', radius: 8, shape: 'leaf', payload: hit(3.8, { status: [st('charm', 2.5)], world: { lure: 2, grow: 12, reap: 2, chop: 1 } }) },
            { op: 'special', id: 'capture', at: 'self', delay: 0.4, radius: 8, power: 0.1 },
          ] }] },
        awaken: [aw('笛声范围 +25%', { k: 'area', mul: 1.25 }), aw('命中点落下一枚追音叶，采兽两便', { k: 'skyfall', count: 1, power: 0.35 }, { k: 'world', mul: 1.3 })],
      }),
    },
    rune: { id: 'leafox', name: '多重', desc: '幻技额外产生 2 份投射物、召唤物、陷阱或段数（单份威力略降至 88%）。', life: '浇灌、采掘、收割类幻技多作用 2 处；立于纹柱时，灵枢柱并行目标 +2，效率略降 6%。', mods: [{ k: 'multi', add: 2 }, { k: 'power', mul: 0.88 }] },
    ult: {
      name: '真身·青岚叶狐', desc: '化为丈许高的青叶狐，每次扑咬都甩出两片尾刃；期间幻技的投射物、召唤物与段数 +2。', dur: 12, stats: { atk: 0.3, move: 0.25, crit: 0.1 },
      start: [{ op: 'orbit', count: 8, radius: 3.2, dur: 3, speed: 6, shape: 'leaf', payload: hit(0.28, { world: { chop: 2, reap: 2 } }), release: [{ op: 'proj', pattern: 'ring', count: 12, speed: 24, radius: 0.4, dist: 16, pierce: 2, shape: 'leaf', payload: hit(0.8, { world: { chop: 2, reap: 2 } }) }] }],
      basic: [{ op: 'melee', reach: 3.4, angle: 1.7, shape: 'claw', payload: hit(0.75, { world: { chop: 2, reap: 2 } }) }, { op: 'proj', delay: 0.12, count: 2, spread: 0.35, speed: 25, radius: 0.4, dist: 14, pierce: 1, shape: 'leaf', payload: hit(0.22, { world: { chop: 1, reap: 1 } }) }], basicInterval: 0.5,
      mods: [{ k: 'multi', add: 2 }],
    },
    attacks: [
      { id: 'bite', name: '扑咬', ops: [{ op: 'dash', dist: 3, time: 0.2, width: 1, payload: hit(1, { knock: 0.5 }) }], range: 3.5, cd: 2, windup: 0.4, tele: { kind: 'line', size: 3.5, at: 'self' }, weight: 3 },
      { id: 'leafshot', name: '三叶刃', ops: [{ op: 'proj', count: 3, spread: 0.4, speed: 17, radius: 0.3, dist: 14, shape: 'leaf', payload: hit(0.7) }], min: 3, range: 12, cd: 4.5, windup: 0.55, tele: { kind: 'cone', size: 10, angle: 0.5, at: 'self' }, weight: 2 },
      { id: 'tailspin', name: '尾刃回旋', ops: [{ op: 'orbit', count: 4, radius: 1.8, dur: 1.6, speed: 7, shape: 'leaf', payload: hit(0.5) }], range: 3, cd: 9, windup: 0.6, tele: { kind: 'circle', size: 2.4, at: 'self' }, weight: 1 },
    ],
    companion: { role: 'assault', aura: { crit: 0.05 }, desc: '专挑你正在攻击的目标下口；你转身时，它会先一步绕到猎物背后。' },
    work: { chop: 3, reap: 2 },
    ranch: { product: 'fiber', every: 240, feed: ['meat', 'fruit'], likes: ['berry', 'meat'] },
    temper: 'neutral', active: 'any', capture: { base: 0.32, hint: '投喂灵莓能让它放下戒心；从背后接近不易惊动。它摇尾扇风时心情最好。' },
    drops: [{ item: 'fiber', n: [1, 3], chance: 1 }, { item: 'hide', n: [1, 1], chance: 0.4 }, { item: 'greenwood', n: [1, 1], chance: 0.25 }, { item: 'meat', n: [1, 1], chance: 0.55 }],
  },

  // ─────────────── 3 岚隼 ───────────────
  {
    id: 'galehawk', no: 3, name: '岚隼', title: '破云信使', element: 'wind', family: 'bird', rarity: 2, world: 'verdant',
    desc: '翅下永远兜着一缕没吹完的风。它从不拍翅赶路，只等风来；风若迟迟不来，它便俯冲下去，自己造一阵。',
    base: { hp: 80, atk: 130, def: 75, spi: 115, spd: 6.8 },
    body: { plan: 'bird', size: 0.85, colors: { main: '#4fa9a3', belly: '#eef6ee', accent: '#1f5f77', glow: '#9dffd9', eye: '#ffb52e' }, prop: { wings: 1.35, tail: 1.2, head: 0.9 }, features: ['wings:feather', 'tail:feather', 'face:beak', 'ears:feather', 'mark:stripes'], hover: 1.4 },
    signature: 'wing',
    forms: {
      weapon: form('galehawk', 'weapon', {
        kind: 'bow', name: '岚翎·贯云弓', desc: '弓臂是一双收拢的隼翼，弦则是绷紧的一线风。', stats: { atk: 0.06, crit: 0.04 },
        passive: { desc: '闪避后 3 秒内，普攻追加一支自行寻敌的风矢。', procs: [{ on: 'dash', icd: 1, desc: '风矢上弦', ops: [{ op: 'buff', who: 'self', dur: 3, id: 'galehawk_nock', name: '风矢', procs: [{ on: 'basic', icd: 0.5, desc: '风矢', ops: [{ op: 'proj', at: 'self', count: 1, speed: 30, radius: 0.3, dist: 22, homing: 8, shape: 'arrow', payload: hit(0.3) }] }] }] }] },
        skill: { name: '一矢贯虹', desc: '拉满一弓，射出贯穿一切的岚矢，矢道化作持续 3.5 秒的风廊：敌人穿行其中，被风刃反复切割；友方踏入，便得风托步、移速大增。箭尽处一声爆鸣，气浪四散。', life: '一箭洞穿一整排树木，棵棵伤筋动骨，灌木则齐根而断；风廊会割下沿途作物、把掉落物一路吹回你身边，同伴走在里头也健步如飞。',
          element: 'wind', tags: ['proj', 'zone', 'life'], cd: 7, cost: 16, anim: 'shoot',
          ops: [{ op: 'proj', count: 1, speed: 46, radius: 0.6, dist: 36, pierce: 8, shape: 'arrow', payload: hit(2, { knock: 1.5, world: { chop: 3, reap: 2, gust: 2 } }),
            trail: { radius: 1.5, dur: 3.5, tick: 0.5, payload: hit(0.13, { gauge: 0.3, status: [st('haste', 1.5)], world: { gust: 1, reap: 1 } }) },
            onEnd: [{ op: 'nova', radius: 3, shape: 'wave', payload: hit(0.7, { gauge: 0.5, knock: 3, world: { gust: 2 } }) }] }] },
        awaken: [aw('岚矢命中弱处：暴击率 +20%，暴伤 +30%', { k: 'crit', rate: 0.2, dmg: 0.3 }), aw('岚矢回旋折返，风廊延长 30%', { k: 'boomerang' }, { k: 'dur', mul: 1.3 })],
      }),
      armor: form('galehawk', 'armor', {
        kind: 'cloak', name: '流岚·逆羽衣', desc: '一袭由逆生飞羽织就的披风，风从下摆灌入，衣角从不垂落。', stats: { def: 0.05, move: 0.06, dmgTaken: -0.04 },
        passive: { desc: '受击时借势飘开，3 秒内移速 +25%（每 6 秒一次）。', procs: [{ on: 'hurt', icd: 6, desc: '借势', ops: [{ op: 'buff', who: 'self', dur: 3, id: 'galehawk_drift', name: '借势', stats: { move: 0.25 } }] }] },
        skill: { name: '坐镇风眼', desc: '就地定住一方风眼，6 米方圆罡风外卷 5 秒：敌人一近便被层层推出圈外，起落两度吞卷飞矢，化作你的灵力；友方立于眼中，脚下生风、伤势减轻。风止之时，满圈烈风一齐放开，将残敌吹飞。', life: '在田边坐镇一回，圈里熟透的作物与野草齐齐割下，四散的掉落物也被卷作一堆送到你脚边。',
          element: 'wind', tags: ['guard', 'zone', 'control', 'life'], cd: 13, cost: 20, anim: 'guard',
          ops: [
            { op: 'special', id: 'absorb', at: 'self', radius: 6, power: 0.12 },
            { op: 'special', id: 'absorb', at: 'self', delay: 2.5, radius: 6, power: 0.12 },
            { op: 'buff', who: 'allies', radius: 6, dur: 5, id: 'galehawk_eye', name: '风眼', shield: 0.6, stats: { dmgTaken: -0.15 } },
            { op: 'zone', at: 'self', radius: 6, dur: 5, tick: 0.5, pull: -1.3, shape: 'tornado', payload: hit(0.24, { gauge: 0.35, status: [st('haste', 1)], world: { gust: 1.5, reap: 1.5 } }), onEnd: [
              { op: 'nova', radius: 7, shape: 'wave', payload: hit(1.8, { knock: 5, world: { gust: 2, reap: 1 } }) },
            ] },
          ] },
        awaken: [aw('风眼范围 +25%', { k: 'area', mul: 1.25 }), aw('风眼延长 40%，施放时额外获得护盾', { k: 'dur', mul: 1.4 }, { k: 'guard', shield: 0.6 })],
      }),
      wing: form('galehawk', 'wing', {
        kind: 'feather', name: '苍翎·裁云翼', desc: '展开足有两丈的苍青羽翼，合拢时轻得像没有背着任何东西。', stats: { move: 0.08, stamina: 0.15 },
        passive: { desc: '闪避带起一阵逆风：吹开 3 米内敌人，并把附近掉落物卷来（每 2 秒一次）。', procs: [{ on: 'dash', icd: 2, desc: '逆风', ops: [{ op: 'nova', at: 'self', radius: 3, shape: 'wave', payload: hit(0.2, { gauge: 0.4, knock: 1.5, world: { gust: 1.5 } }) }] }] },
        skill: { name: '乘风破云', desc: '拔地而起 9 米并可滑翔 8 秒，6 米内的友方一同升空、获得轻身与加速；起飞处留下 8 秒的上升风柱，不断掀翻闯入的敌人。', life: '翻山越谷、跨海渡崖的第一选择，全队同行；风柱会割下周围作物、吹拢掉落，还能推动风车与传播种子。',
          element: 'wind', tags: ['move', 'zone', 'buff', 'control', 'life'], cd: 14, cost: 24, anim: 'leap',
          ops: [
            { op: 'zone', at: 'self', radius: 3.4, dur: 8, tick: 0.5, shape: 'tornado', payload: hit(0.17, { gauge: 0.4, lift: 0.8, world: { gust: 1.5, reap: 0.8 } }) },
            { op: 'nova', at: 'self', radius: 4, shape: 'wave', payload: hit(1.2, { lift: 2, world: { gust: 2 } }) },
            { op: 'launch', up: 9, glide: 8, allies: 6 },
            { op: 'buff', who: 'allies', radius: 6, dur: 8, id: 'galehawk_soar', name: '乘风', stats: { move: 0.2 }, status: [st('feather', 8)] },
          ] },
        awaken: [aw('滑翔与风柱延长 40%', { k: 'dur', mul: 1.4 }), aw('升空时身周环绕 4 枚风羽', { k: 'orbit', count: 4, dur: 6, power: 0.3 })],
      }),
      relic: form('galehawk', 'relic', {
        kind: 'compass', name: '巡天·听风仪', desc: '盘中没有指针，只有一根悬浮的隼羽，永远指向值得一去的地方。', stats: { spi: 0.05, luck: 0.08, harvest: 0.05 },
        passive: { desc: '击败敌人后，幼隼叼回周围 10 米内的掉落物。', procs: [{ on: 'kill', icd: 1, desc: '叼拾', ops: [{ op: 'nova', radius: 10, shape: 'feather', payload: hit(0, { gauge: 0, world: { gust: 2 } }) }] }] },
        skill: { name: '鹰扬万里', desc: '隼鸣响彻四野，标记 18 米内所有敌人 8 秒，并唤来 2 只幼隼盘旋护主，10 秒内轮番俯冲啄击。', life: '洞察 40 米内的宝箱、稀有灵兽与矿脉 14 秒，出门采集探路先听一听风。',
          element: 'wind', tags: ['summon', 'control', 'life'], cd: 18, cost: 26, anim: 'raise',
          ops: [
            { op: 'special', id: 'scan', at: 'self', radius: 40, dur: 14 },
            { op: 'nova', at: 'self', radius: 18, shape: 'wave', payload: hit(0.4, { status: [st('mark', 8)], world: { reveal: 1 } }) },
            { op: 'summon', kind: 'spirit', at: 'self', count: 2, dur: 10, interval: 1.3, reach: 16, shape: 'bird', species: 'galehawk', scale: 0.55, ops: [{ op: 'proj', count: 1, speed: 24, radius: 0.5, dist: 18, homing: 9, shape: 'bird', payload: hit(0.34, { world: { gust: 1, reap: 1 } }) }] },
          ] },
        awaken: [aw('幼隼 +1，威力 +10%', { k: 'multi', add: 1 }, { k: 'power', mul: 1.1 }), aw('三成几率立刻再听一次风（返还冷却与灵力）', { k: 'refund', chance: 0.3 })],
      }),
    },
    rune: { id: 'galehawk', name: '追风', desc: '幻技会自行追踪敌人，射程 +15%；非投射的幻技自动吸附到最近目标。', life: '采伐、浇灌类幻技不再打空，落点会吸附附近目标；立于纹柱时，灵枢柱效率 +15%、半径 +15%。', mods: [{ k: 'homing', v: 6 }, { k: 'range', mul: 1.15 }] },
    ult: {
      name: '真身·扶摇岚隼', desc: '化为遮天的巨隼腾空，左键倾泻三枚风翎；期间可一直滑翔，幻技自动追敌并带来疾风加速。', dur: 12, stats: { atk: 0.22, move: 0.4, crit: 0.08, stamina: 0.5 },
      start: [{ op: 'launch', up: 8, glide: 12, allies: 8 }, { op: 'nova', at: 'self', radius: 7, shape: 'tornado', payload: hit(2.6, { lift: 3, world: { gust: 3, reap: 3 } }) }],
      basic: [{ op: 'proj', count: 3, spread: 0.3, speed: 34, radius: 0.4, dist: 26, pierce: 2, homing: 3, shape: 'feather', payload: hit(0.34, { gauge: 0.6, world: { reap: 1.5, chop: 1, gust: 1 } }) }], basicInterval: 0.45,
      mods: [{ k: 'homing', v: 6 }, { k: 'haste', dur: 3, v: 0.2 }],
    },
    attacks: [
      { id: 'dive', name: '俯冲', ops: [{ op: 'dash', dist: 9, time: 0.4, width: 1.2, shape: 'bird', payload: hit(1.2, { knock: 1.5 }) }], min: 3, range: 9, cd: 4, windup: 0.6, tele: { kind: 'line', size: 9, at: 'self' }, weight: 3 },
      { id: 'quills', name: '风翎', ops: [{ op: 'proj', pattern: 'burst', count: 3, interval: 0.15, speed: 18, radius: 0.3, dist: 16, shape: 'feather', payload: hit(0.65) }], range: 14, cd: 3.5, windup: 0.45, tele: { kind: 'line', size: 14, at: 'self' }, weight: 3 },
      { id: 'gust', name: '振翅狂风', ops: [{ op: 'melee', reach: 6, angle: 1.4, shape: 'wave', payload: hit(0.8, { knock: 4 }) }], range: 5, cd: 9, windup: 0.7, tele: { kind: 'cone', size: 6, angle: 1.4, at: 'self' }, weight: 1 },
    ],
    companion: { role: 'assault', aura: { move: 0.06, stamina: 0.08 }, desc: '在你头顶盘旋放哨，发现敌人便先行俯冲；赶路时它飞在前面，替你把风让出来。' },
    work: { haul: 3, reap: 2 },
    ranch: { product: 'feather', every: 210, feed: ['meat', 'fish'], likes: ['meat', 'egg'] },
    temper: 'neutral', active: 'day', capture: { base: 0.3, hint: '平日飞得高，俯冲落地后会喘息片刻，那时出手最稳。清晨常停在岚石堆上理羽。' },
    drops: [{ item: 'feather', n: [2, 4], chance: 1 }, { item: 'windstone', n: [1, 2], chance: 0.35 }, { item: 'meat', n: [1, 1], chance: 0.4 }],
  },
];
