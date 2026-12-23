/** 霜穹界（上）：雪绒貂 / 霜瞳鸮 / 冰晶蟹 */
import type { SpeciesDef } from '../../types';
import { aw, form, hit, st } from './dsl';

export const B1: SpeciesDef[] = [
  // ─────────────── 13 雪绒貂 ───────────────
  {
    id: 'snowpaw', no: 13, name: '雪绒貂', title: '雪上流光', element: 'ice', family: 'beast', rarity: 1, world: 'frost',
    desc: '一条会跑的雪线。它把身子压得比风还低，掠过新雪只留下几点梅花似的凉意；追它的人往往先看见自己的脚印，才发现它早已绕到身后，正翻你的干粮袋。',
    base: { hp: 85, atk: 120, def: 75, spi: 115, spd: 6.8 },
    body: { plan: 'quad', size: 0.65, colors: { main: '#f4f8ff', belly: '#ffffff', accent: '#8fb9e8', glow: '#9ff0ff', eye: '#2b3a67' }, prop: { body: 1.6, legs: 0.6, tail: 1.4, ears: 0.8, head: 0.85, neck: 1.2 }, features: ['ears:round', 'tail:fluffy', 'mane:fur', 'face:whiskers', 'aura:snow'] },
    signature: 'wing',
    forms: {
      weapon: form('snowpaw', 'weapon', {
        kind: 'dagger', name: '藏雪·双牙匕', desc: '一对白得看不清刃口的短匕，收在袖中像攥着两把雪，出手才知是牙。', stats: { crit: 0.06, move: 0.05 },
        passive: { desc: '击杀敌人后借扬起的雪尘隐去身形 1.5 秒（每 4 秒一次）。', procs: [{ on: 'kill', icd: 4, desc: '雪尘匿踪', ops: [{ op: 'buff', who: 'self', dur: 1.5, name: '雪尘匿踪', shape: 'smoke', status: [st('stealth', 1.5)] }] }] },
        skill: { name: '扑雪连噬', desc: '像貂儿听见雪下鼠动那样高高弓身跃起，扑落处炸开雪壳并令敌人迟缓 2 秒，随即按住身前猎物连咬 4 口。', life: '扑落点 2.6 米内的雪壳与草皮会被一并刨开（开垦），连咬顺口割下灌木与草药；这一跃也能带你越过矮墙和窄沟。',
          element: 'ice', tags: ['melee', 'move', 'area'], cd: 6, cost: 14, anim: 'leap',
          ops: [
            { op: 'launch', at: 'self', up: 1.4, forward: 6 },
            { op: 'nova', at: 'self', delay: 0.7, radius: 2.6, shape: 'snowball', payload: hit(0.95, { status: [st('slow', 2)], world: { till: 1, reap: 1, reveal: 0.5 } }) },
            { op: 'melee', delay: 0.8, reach: 2.8, angle: 2, hits: 4, interval: 0.1, shape: 'fang', payload: hit(0.44, { world: { reap: 0.6, chop: 0.6 } }) },
          ] },
        awaken: [aw('专咬咽喉：暴击率 +15%，暴击伤害 +25%', { k: 'crit', rate: 0.15, dmg: 0.25 }), aw('咬痕结霜流血 4 秒，冷却 -18%', { k: 'status', s: { id: 'bleed', dur: 4, stack: 1 } }, { k: 'cdr', mul: 0.82 })],
      }),
      armor: form('snowpaw', 'armor', {
        kind: 'cloak', name: '冬藏·绒雪氅', desc: '换季时褪下的整层冬绒缝成的短氅，领口总有一小撮毛自己动来动去。', stats: { coldRes: 12, def: 0.05, luck: 0.03 },
        passive: { desc: '采集或收割后脚步轻快 3 秒（每 3 秒一次）。', procs: [{ on: 'harvest', icd: 3, desc: '囤货的快乐', ops: [{ op: 'buff', who: 'self', dur: 3, name: '囤货的快乐', status: [st('haste', 3)] }] }] },
        skill: { name: '化雪藏形', desc: '抖开满身雪绒隐去身形 3 秒，拖慢近旁敌人，并获得持续 6 秒的绒雪护盾；护盾期间普攻会顺手扬起一捧冻人的绒雪（每 0.9 秒一次），受击则不由自主地向后蹿开 4 米，原地留下一团迷眼雪烟（每 1.2 秒一次）。', life: '隐身的 3 秒里野兽几乎察觉不到你，散开的绒香能安抚 5 米内的灵兽，捕捉更易得手；绒雪另挡 10℃ 严寒，足够在暴风雪里走完一段山路。',
          element: 'ice', tags: ['buff', 'guard', 'move', 'control', 'life'], cd: 14, cost: 20, anim: 'guard',
          ops: [
            { op: 'nova', at: 'self', radius: 5, shape: 'snowball', payload: hit(0, { gauge: 0, status: [st('slow', 2)], world: { lure: 2, chill: 0.4 } }) },
            { op: 'buff', who: 'self', dur: 6, id: 'snowpaw_hide', name: '化雪', shield: 1.3, stats: { coldRes: 10 }, status: [st('stealth', 3), st('warm', 6)], procs: [{ on: 'basic', icd: 0.9, desc: '扬雪', ops: [{ op: 'nova', at: 'target', radius: 1.8, shape: 'snowball', payload: hit(0.5, { status: [st('slow', 1.5)] }) }] }, { on: 'hurt', icd: 1.2, desc: '惊蹿', ops: [
              { op: 'zone', at: 'self', radius: 2.4, dur: 2, tick: 0.5, shape: 'smoke', payload: hit(0, { gauge: 0, status: [st('blind', 0.8)] }) },
              { op: 'dash', dir: 'back', dist: 4, time: 0.18, invuln: true, shape: 'smoke' },
            ] }] },
          ] },
        awaken: [aw('施放后加速 3 秒，护盾更厚', { k: 'haste', dur: 3, v: 0.25 }, { k: 'guard', shield: 0.5 }), aw('潜行、护盾与绒雪都延长三成半', { k: 'dur', mul: 1.35 })],
      }),
      wing: form('snowpaw', 'wing', {
        kind: 'tails', name: '流光·拂雪尾', desc: '腰后垂下一条蓬松长尾，跑起来便绷成一道笔直的白线，替你稳住重心。', stats: { move: 0.08, stamina: 0.15 },
        passive: { desc: '闪避时脚下凝出一片薄冰，踩着水面也不会沉（每 0.8 秒一次）。', procs: [{ on: 'dash', icd: 0.8, desc: '点水成冰', ops: [{ op: 'platform', at: 'self', kind: 'ice', radius: 1.5, dur: 4 }] }] },
        skill: { name: '踏雪无痕', desc: '贴地滑出 11 米，撞开沿途敌人并令其迟缓，身后留下持续 5 秒的寒霜；随后 5 秒踏雪如飞，每次闪避都会甩出 3 枚雪针。', life: '滑行方向会铺开七节冰道，可从水面直接滑过去，留存 8 秒供同伴跟上；沿途的草药与熟透的作物顺尾扫下，水面与地火则被寒霜封住。',
          element: 'ice', tags: ['move', 'terrain', 'zone', 'buff'], cd: 8, cost: 14, cast: 0.05, anim: 'dash',
          ops: [
            { op: 'platform', at: 'self', kind: 'ice', radius: 1.4, dur: 8, count: 7 },
            { op: 'dash', dist: 11, time: 0.45, width: 1.5, dir: 'aim', invuln: true, shape: 'snowball', payload: hit(1.2, { knock: 1.5, status: [st('slow', 2)], world: { reap: 1, chill: 1 } }), trail: { radius: 1.2, dur: 5, tick: 0.5, payload: hit(0.13, { status: [st('slow', 0.8)], world: { chill: 0.5 } }) } },
            { op: 'buff', who: 'self', dur: 5, id: 'snowpaw_glide', name: '踏雪', stats: { move: 0.35 }, procs: [{ on: 'dash', icd: 0.6, desc: '甩尾雪针', ops: [{ op: 'proj', at: 'self', count: 3, spread: 0.45, speed: 24, radius: 0.25, dist: 14, shape: 'needle', payload: hit(0.3, { world: { reap: 0.5 } }) }] }] },
          ] },
        awaken: [aw('冰道与霜痕更宽，留存延长四成', { k: 'area', mul: 1.2 }, { k: 'dur', mul: 1.4 }), aw('三成几率毛尾一甩，立刻可以再滑一次', { k: 'refund', chance: 0.3 })],
      }),
      relic: form('snowpaw', 'relic', {
        kind: 'bell', name: '四窟·探珍铃', desc: '系着红绳的小银铃，摇一下，四面八方的雪地里都会有东西窸窣答应。', stats: { luck: 0.06, harvest: 0.08 },
        passive: { desc: '采集时三成几率招来一阵貂群，把 8 米内的掉落物叼到你脚边（每 5 秒一次）。', procs: [{ on: 'harvest', chance: 0.3, icd: 5, desc: '貂群搬运', ops: [{ op: 'nova', at: 'self', radius: 8, shape: 'snowball', payload: hit(0, { gauge: 0, world: { gust: 6 } }) }] }] },
        skill: { name: '狡貂四窟', desc: '铃响处雪地轰然塌陷，露出四口相邻的貂窟；9 秒内窟口此起彼伏地蹿出小貂，把周围敌人顶得离地、冻得迟缓。', life: '塌陷处 3.2 米内的荒地顺势翻松；小貂每次冒头都会啃收近旁的作物草药、刨落矿屑，还会循味标出 22 米内的宝箱、矿脉与珍稀灵兽 9 秒。',
          element: 'ice', tags: ['summon', 'control', 'life'], cd: 16, cost: 24, anim: 'raise',
          ops: [
            { op: 'nova', at: 'aim', range: 12, radius: 3.2, shape: 'snowball', payload: hit(0.7, { status: [st('slow', 2)], world: { till: 1, chill: 0.5 } }) },
            { op: 'summon', range: 12, kind: 'totem', count: 4, dur: 9, interval: 1.5, reach: 3.2, hp: 0.8, shape: 'snowball', ops: [{ op: 'nova', at: 'origin', radius: 2.7, shape: 'snowball', payload: hit(0.27, { lift: 0.6, status: [st('slow', 1.2)], world: { till: 1, reap: 0.8, mine: 0.8 } }) }] },
            { op: 'special', id: 'scan', at: 'self', radius: 22, dur: 9 },
          ] },
        awaken: [aw('多挖 1 口貂窟', { k: 'multi', add: 1 }), aw('小貂冒头时衔来磁石般的引力，把敌人拖向窟口', { k: 'gravity', radius: 3.5, force: 1.2 }, { k: 'dur', mul: 1.2 })],
      }),
    },
    rune: { id: 'snowpaw', name: '迅捷', desc: '幻技冷却缩短 12%，施放后加速 25%，持续 3 秒。', life: '采集、耕作类幻技转得更勤，连着下地也不拖脚；立于纹柱时，灵枢柱作业速度提升近三成。', mods: [{ k: 'cdr', mul: 0.88 }, { k: 'haste', dur: 3, v: 0.25 }] },
    ult: { name: '真身·雪岭貂王', desc: '化为一条丈长的银白貂王，每次扑咬都连带一段贴地突进；期间幻技冷却缩短四成，施放即加速。', dur: 12, stats: { move: 0.4, atk: 0.25, crit: 0.12 },
      start: [{ op: 'nova', at: 'self', radius: 6, shape: 'snowball', payload: hit(1.8, { lift: 1, status: [st('slow', 3)], world: { chill: 1, reap: 1 } }) }, { op: 'buff', who: 'allies', radius: 12, dur: 6, name: '貂王号令', status: [st('haste', 6)] }],
      basic: [{ op: 'dash', dist: 1.8, time: 0.1, dir: 'aim' }, { op: 'melee', delay: 0.06, reach: 3.2, angle: 1.8, hits: 2, interval: 0.08, shape: 'fang', payload: hit(0.42, { world: { reap: 1, chop: 1 } }) }], basicInterval: 0.36,
      mods: [{ k: 'cdr', mul: 0.6 }, { k: 'haste', dur: 2, v: 0.2 }] },
    attacks: [
      { id: 'nip', name: '窜咬', range: 2.4, cd: 2, windup: 0.35, tele: { kind: 'cone', size: 2.4, angle: 1.4, at: 'self' }, ops: [{ op: 'melee', reach: 2.4, angle: 1.4, hits: 2, interval: 0.12, shape: 'fang', payload: hit(0.5) }] },
      { id: 'slide', name: '滑雪冲撞', min: 3, range: 10, cd: 7, windup: 0.55, tele: { kind: 'line', size: 10, at: 'self' }, ops: [{ op: 'dash', dist: 10, time: 0.42, width: 1.2, payload: hit(1.1, { knock: 2, status: [st('slow', 2)] }), trail: { radius: 1, dur: 3, tick: 0.5, payload: hit(0.1, { status: [st('slow', 0.8)] }) } }] },
      { id: 'kicksnow', name: '扬雪遁走', range: 4, cd: 10, windup: 0.4, tele: { kind: 'cone', size: 4.5, angle: 1.3, at: 'self' }, ops: [{ op: 'melee', reach: 4.5, angle: 1.3, shape: 'smoke', payload: hit(0.4, { status: [st('blind', 1.5)] }) }, { op: 'dash', delay: 0.1, dir: 'back', dist: 6, time: 0.3 }] },
    ],
    companion: { role: 'gather', aura: { move: 0.08 }, desc: '随行时总比你先到一步，把散落的材料叼回来；战斗中绕着敌人打转，用雪尘迷它们的眼。' },
    work: { haul: 3, reap: 1, cool: 1 },
    ranch: { product: 'wool', every: 260, feed: ['meat', 'fish'], likes: ['fish', 'egg'] },
    temper: 'timid', active: 'any', capture: { base: 0.34, hint: '它见人就跑，跑不掉就钻雪。隐身靠近，或在水边丢一条银鳞鱼等它自己凑过来。' },
    drops: [{ item: 'wool', n: [1, 2], chance: 1 }, { item: 'hide', n: [1, 1], chance: 0.35 }, { item: 'meat', n: [1, 1], chance: 0.5 }, { item: 'iceheart', n: [1, 1], chance: 0.05 }],
  },

  // ─────────────── 14 霜瞳鸮 ───────────────
  {
    id: 'frostowl', no: 14, name: '霜瞳鸮', title: '子夜守望', element: 'ice', family: 'bird', rarity: 2, world: 'frost',
    desc: '它的眼睛是两汪冻住的月亮。猎物被它看见的那一刻，心跳会先慢下来，接着是血，最后是时间。',
    base: { hp: 90, atk: 95, def: 75, spi: 140, spd: 5.2 },
    body: { plan: 'bird', size: 1.1, hover: 1.3, colors: { main: '#c9d6ec', belly: '#f7fbff', accent: '#4f6ba8', glow: '#6ff2ff', eye: '#19e3ff' }, prop: { head: 1.6, plump: 1.35, wings: 1.15, legs: 0.7, ears: 1.2 }, features: ['ears:feather', 'face:mask', 'wings:feather', 'mark:spots', 'aura:snow'] },
    signature: 'relic',
    forms: {
      weapon: form('frostowl', 'weapon', {
        kind: 'staff', name: '子夜·霜翎杖', desc: '杖首蹲着一只闭目的冰鸮，夜越深，它的羽毛就越像真的。', stats: { spi: 0.06, crit: 0.04 },
        passive: { desc: '暴击时在目标身上点一枚寒星，标记 4 秒，令其承受更多伤害（每 2 秒一次）。', procs: [{ on: 'crit', icd: 2, desc: '寒星点睛', ops: [{ op: 'nova', at: 'target', radius: 1.2, shape: 'star', payload: hit(0, { gauge: 0, status: [st('mark', 4)] }) }] }] },
        skill: { name: '寂夜落翎', desc: '9 根霜翎自夜色中无声飘落，刺中者封灵 1.5 秒；待落翎钉满一圈，羽阵合拢，破去圈中敌人的护甲。', life: '翎针会一根根凿进岩面敲落矿屑，合拢时再补一记重凿；落在水上则凝出浮霜，灭去地火与余烬。',
          element: 'ice', tags: ['proj', 'area', 'control'], cd: 9, cost: 20, anim: 'cast',
          ops: [
            { op: 'proj', pattern: 'rain', count: 9, area: 3.4, interval: 0.11, speed: 17, radius: 0.55, dist: 20, range: 18, shape: 'feather', payload: hit(0.42, { status: [st('silence', 1.5)], world: { mine: 0.8, chill: 0.3 } }) },
            { op: 'nova', delay: 1.7, at: 'aim', range: 18, radius: 3.8, shape: 'feather', payload: hit(1.5, { status: [st('armorBreak', 5)], world: { mine: 2, chill: 1 } }) },
          ] },
        awaken: [aw('霜翎 +1 根，羽阵多合拢一重（45% 威力）', { k: 'multi', add: 1 }), aw('羽阵范围扩大三成，落翎有两成半几率冻结', { k: 'area', mul: 1.3 }, { k: 'status', s: { id: 'frozen', dur: 0.8, chance: 0.25 } })],
      }),
      armor: form('frostowl', 'armor', {
        kind: 'robe', name: '夜阑·鸮羽衣', desc: '密密叠着七层静音羽的长衣，走动时连衣料摩擦的声音都没有。', stats: { heatRes: 10, res_ice: 0.15, def: 0.05 },
        passive: { desc: '受击时令攻击者打个寒噤，迟缓 2 秒（每 3 秒一次）。', procs: [{ on: 'hurt', icd: 3, desc: '寒噤', ops: [{ op: 'nova', at: 'target', radius: 1, shape: 'moon', payload: hit(0.3, { status: [st('slow', 2)] }) }] }] },
        skill: { name: '回首百八', desc: '1.4 秒内没有任何方向是你的背后：下一次来袭会被你转首「看」回去，免去伤害并以寒瞳光束连续照射攻击者，将其冻结。', life: '转首时寒气四溢，5 米内水面结冰、地火熄灭，藏在身后的暗格机关也逃不过这一眼；同伴随后 8 秒清凉不畏酷热。',
          element: 'ice', tags: ['guard', 'beam', 'control', 'buff'], cd: 10, cost: 16, cast: 0.05, anim: 'guard',
          ops: [
            { op: 'special', id: 'parry', at: 'self', dur: 1.4, power: 1, ops: [{ op: 'beam', at: 'self', length: 18, width: 1.6, dur: 0.9, tick: 0.3, shape: 'moon', payload: hit(0.8, { status: [st('frozen', 1.2, 1, 0.5), st('slow', 3)] }) }] },
            { op: 'nova', at: 'self', radius: 5, shape: 'feather', payload: hit(0.9, { knock: 1.5, status: [st('slow', 2)], world: { chill: 1.5, reveal: 1.5 } }) },
            { op: 'buff', who: 'allies', radius: 6, dur: 8, name: '夜凉', status: [st('cool', 8)] },
          ] },
        awaken: [aw('转首后获得护盾', { k: 'guard', shield: 0.9 }), aw('寒息范围扩大三成，命中时半数几率引 2 道冰羽坠落（每 0.9 秒一次）', { k: 'area', mul: 1.3 }, { k: 'skyfall', count: 2, power: 0.4 })],
      }),
      wing: form('frostowl', 'wing', {
        kind: 'feather', name: '噤声·巡夜翼', desc: '翼缘生着梳齿般的绒须，把风切得细细碎碎，落地时连雪都不知道。', stats: { move: 0.04, crit: 0.05 },
        passive: { desc: '闪避后隐去身形 1 秒（每 4 秒一次）。', procs: [{ on: 'dash', icd: 4, desc: '羽落无声', ops: [{ op: 'buff', who: 'self', dur: 1, name: '羽落无声', status: [st('stealth', 1)] }] }] },
        skill: { name: '噤声夜巡', desc: '振翅拔起 7 米并滑翔 7 秒，前 3 秒隐去身形；夜巡期间每次普攻都会唤来 2 根霜翎自天顶垂直坠向目标（每 1 秒一次）。', life: '居高俯瞰，35 米内的宝箱、矿脉与珍稀灵兽会被标出 10 秒；隐着身从兽群头顶滑过，谁也不会抬头。',
          element: 'ice', tags: ['move', 'buff', 'proj', 'life'], cd: 12, cost: 18, cast: 0.05, anim: 'leap',
          ops: [
            { op: 'launch', at: 'self', up: 7, forward: 3, glide: 7 },
            { op: 'special', id: 'scan', at: 'self', radius: 35, dur: 10 },
            { op: 'buff', who: 'self', dur: 7, id: 'frostowl_patrol', name: '夜巡', stats: { crit: 0.1 }, status: [st('stealth', 3), st('farsight', 7)], procs: [{ on: 'basic', icd: 1, desc: '天顶坠翎', ops: [{ op: 'proj', at: 'target', pattern: 'rain', count: 2, area: 0.8, interval: 0.1, speed: 28, radius: 0.55, dist: 20, shape: 'feather', payload: hit(0.38, { world: { mine: 0.8 } }) }] }] },
          ] },
        awaken: [aw('夜巡与滑翔延长四成', { k: 'dur', mul: 1.4 }), aw('起飞处留下一个鸮影分身替你作战', { k: 'clone', power: 0.4, dur: 5 })],
      }),
      relic: form('frostowl', 'relic', {
        kind: 'orb', name: '永夜·寒瞳珠', desc: '一枚睁着的冰蓝眼珠，盯久了会觉得是它在握着你。', stats: { spi: 0.08, cdr: 0.04 },
        passive: { desc: '施放任意幻技时寒瞳环顾四周，标出 14 米内的宝箱、矿脉与珍兽 4 秒（每 6 秒一次）。', procs: [{ on: 'cast', icd: 6, desc: '寒瞳环顾', ops: [{ op: 'special', id: 'scan', at: 'self', radius: 14, dur: 4 }] }] },
        skill: { name: '永夜凝视', desc: '在瞄准处睁开一只丈宽寒瞳，注视 6.5 米内的一切 5 秒：被看着的敌人越走越慢，每半秒都可能冻结；合眼之际飞矢与敌人一齐定格 1.4 秒，随即冰裂重创。', life: '寒瞳照着水面便冻成冰湖，照着田地则为作物保鲜；域内隐匿的机关与宝匣无所遁形，被冻结或定格的野兽也更容易结契。',
          element: 'ice', tags: ['zone', 'control', 'area'], cd: 16, cost: 32, cast: 0.35, anim: 'raise',
          ops: [
            { op: 'zone', range: 16, radius: 6.5, dur: 5, tick: 0.5, shape: 'moon', payload: hit(0.34, { status: [st('slow', 1.2, 1), st('frozen', 1, 1, 0.1)], world: { chill: 0.6, reveal: 0.5 } }), onEnd: [
              { op: 'special', id: 'timestop', at: 'origin', radius: 6.5, dur: 1.4 },
              { op: 'nova', at: 'origin', delay: 1.4, radius: 6.5, shape: 'shard', payload: hit(2.8, { status: [st('frozen', 1.6)], world: { mine: 2, chill: 2 } }) },
            ] },
          ] },
        awaken: [aw('凝视范围扩大三成', { k: 'area', mul: 1.3 }), aw('寒瞳自行盯住敌人并将其拖向瞳心，暴击率 +25%', { k: 'homing', v: 1 }, { k: 'crit', rate: 0.25, dmg: 0.3 })],
      }),
    },
    rune: { id: 'frostowl', name: '凝时', desc: '幻技命中有五成几率使目标迟缓 2.5 秒，并有 12% 几率直接冻结 0.9 秒。', life: '被冻住或拖慢的野兽跑不远，更容易结契；立于纹柱时，灵枢柱效率 +30%。', mods: [{ k: 'status', s: { id: 'slow', dur: 2.5, chance: 0.5 } }, { k: 'status', s: { id: 'frozen', dur: 0.9, chance: 0.12 } }] },
    ult: { name: '真身·永夜鸮君', desc: '化为翼展遮月的巨鸮，凌空抛洒追踪霜翎；期间幻技范围 +25%，命中皆令敌人迟缓。', dur: 12, stats: { spi: 0.35, atk: 0.2, crit: 0.12 },
      start: [{ op: 'launch', at: 'self', up: 4, glide: 6 }, { op: 'nova', at: 'self', radius: 8, shape: 'moon', payload: hit(1.8, { status: [st('frozen', 1.5)], world: { chill: 2, reveal: 1 } }) }],
      basic: [{ op: 'proj', count: 3, spread: 0.35, speed: 26, radius: 0.4, dist: 26, homing: 1.2, shape: 'feather', payload: hit(0.42, { world: { mine: 1 } }) }], basicInterval: 0.5,
      mods: [{ k: 'area', mul: 1.25 }, { k: 'status', s: { id: 'slow', dur: 2 } }] },
    attacks: [
      { id: 'quill', name: '振羽', min: 3, range: 14, cd: 3, windup: 0.5, tele: { kind: 'cone', size: 12, angle: 0.6, at: 'self' }, ops: [{ op: 'proj', count: 3, spread: 0.5, speed: 18, radius: 0.35, dist: 16, shape: 'feather', payload: hit(0.6, { status: [st('slow', 1.5)] }) }] },
      { id: 'swoop', name: '无声俯冲', min: 4, range: 12, cd: 8, windup: 0.6, tele: { kind: 'line', size: 12, at: 'self' }, ops: [{ op: 'dash', dist: 12, time: 0.4, width: 1.4, payload: hit(1.3, { knock: 1 }) }] },
      { id: 'gaze', name: '寒瞳一瞥', range: 12, cd: 13, windup: 0.9, tele: { kind: 'circle', size: 3, at: 'target' }, ops: [{ op: 'zone', radius: 3, dur: 3, tick: 0.5, shape: 'moon', payload: hit(0.22, { status: [st('slow', 1), st('frozen', 0.8, 1, 0.12)] }) }] },
    ],
    companion: { role: 'support', aura: { cdr: 0.04, coldRes: 3 }, desc: '随行时停在你肩后上方，专盯想从背后靠近的敌人，隔一阵就用寒瞳照慢它们。' },
    work: { cool: 3, guard: 2, haul: 1 },
    ranch: { product: 'feather', every: 240, feed: ['meat', 'spirit'], likes: ['meat', 'iceheart'] },
    temper: 'neutral', active: 'night', capture: { base: 0.3, hint: '只在夜里现身。它能转头却不能分神——有人在正面吸引它的目光时，从侧面出手。' },
    drops: [{ item: 'feather', n: [2, 3], chance: 1 }, { item: 'iceheart', n: [1, 1], chance: 0.12 }, { item: 'meat', n: [1, 1], chance: 0.3 }],
  },

  // ─────────────── 15 冰晶蟹 ───────────────
  {
    id: 'icicrab', no: 15, name: '冰晶蟹', title: '寒潭镇将', element: 'ice', family: 'aqua', rarity: 2, world: 'frost',
    desc: '背着一整座小冰山横着走的潭主。它不讲道理，只讲地盘：谁踏进它的浅滩，谁就得先问过那对钳子。',
    base: { hp: 115, atk: 95, def: 130, spi: 65, spd: 3.6 },
    body: { plan: 'crab', size: 1.1, colors: { main: '#6db8e6', belly: '#e9fbff', accent: '#2f5f9e', glow: '#c9f6ff', eye: '#14213d' }, prop: { body: 1.15, legs: 1, head: 0.8, plump: 1.1 }, features: ['claws:crab', 'back:ice', 'horns:crystal', 'armor:plate'] },
    signature: 'armor',
    forms: {
      weapon: form('icicrab', 'weapon', {
        kind: 'hammer', name: '锁江·冰钳锤', desc: '一只比人还高的蟹钳化作锤头，合拢时会发出江面封冻的闷响。', stats: { dmg_ice: 0.08, harvest: 0.12 },
        passive: { desc: '采集时两成半几率迸出 4 枚冰屑，连带凿击旁边的矿石（每 2 秒一次）。', procs: [{ on: 'harvest', chance: 0.25, icd: 2, desc: '冰屑迸溅', ops: [{ op: 'proj', at: 'origin', pattern: 'ring', count: 4, speed: 18, radius: 0.35, dist: 7, shape: 'shard', payload: hit(0.3, { world: { mine: 1.2 } }) }] }] },
        skill: { name: '夹江断岳', desc: '巨钳一合，把身前敌人夹到面前、定身 1.4 秒并夹裂护甲，随即抡起千斤冻锤砸下；之后 3 秒普攻会继续拧动钳口撕扯目标。', life: '一夹一砸专克硬矿，锤落点 3 米内的矿脉与冰石挨上重重一凿，零碎掉落也被钳口拢到身前。',
          element: 'ice', tags: ['melee', 'area', 'control'], cd: 10, cost: 22, cast: 0.2, anim: 'smash',
          ops: [
            { op: 'melee', reach: 4.6, angle: 2.4, shape: 'claw', payload: hit(0.8, { knock: -2.5, status: [st('root', 1.4), st('armorBreak', 5)], world: { mine: 1.5, gust: 0.5 } }) },
            { op: 'nova', delay: 0.55, at: 'aim', range: 3, radius: 3, shape: 'hammer', payload: hit(2.5, { lift: 1, knock: 2, world: { mine: 5 } }) },
            { op: 'buff', who: 'self', dur: 3, id: 'icicrab_twist', name: '拧钳', procs: [{ on: 'basic', icd: 0.5, desc: '拧钳', ops: [{ op: 'nova', at: 'target', radius: 1.2, shape: 'claw', payload: hit(0.25, { status: [st('armorBreak', 3)], world: { mine: 0.8 } }) }] }] },
          ] },
        awaken: [aw('冻锤落点炸开碎冰', { k: 'blast', radius: 3, power: 0.35 }), aw('对血量低于 15% 的敌人直接夹碎，采掘量再 +30%', { k: 'execute', v: 0.15 }, { k: 'world', mul: 1.3 })],
      }),
      armor: form('icicrab', 'armor', {
        kind: 'crystal', name: '冰魄·镇潭甲', desc: '层层冰片叠成的厚甲，每一片里都冻着一尾小鱼，日光好时它们会游两下。', stats: { def: 0.12, res_ice: 0.15, hp: 0.04 },
        passive: { desc: '受击后冰壳自行愈合，补上一层持续 4 秒的薄盾（每 5 秒一次）。', procs: [{ on: 'hurt', icd: 5, desc: '冰壳自愈', ops: [{ op: 'buff', who: 'self', dur: 4, name: '冰壳自愈', shield: 0.5 }] }] },
        skill: { name: '冰魄壁', desc: '身前轰然升起一道 8 米冰墙，顶飞脚下敌人，挡住去路与飞矢 9 秒，墙根寒气拖慢靠近者；墙在时普攻会叩落 3 枚冰刺射向敌人，墙尽时整面崩碎，冰刺四射。', life: '墙高 1.8 米，顶上是一方可以站人的冰台，跃上去就是现成的箭垛与垫脚石；在岸边起墙会冻住 3.5 米内的水面，崩碎的冰刺还能敲松矿脉。',
          element: 'ice', tags: ['guard', 'terrain', 'proj', 'control'], cd: 15, cost: 26, cast: 0.2, anim: 'raise',
          ops: [
            { op: 'nova', at: 'aim', range: 8, radius: 3.5, shape: 'crystal', payload: hit(1.3, { lift: 1.2, status: [st('slow', 2)], world: { chill: 2, mine: 1 } }) },
            { op: 'wall', range: 8, length: 8, height: 1.8, dur: 9, shape: 'crystal' },
            { op: 'platform', range: 8, kind: 'ice', radius: 2.2, dur: 9, up: 1.9 },
            { op: 'buff', who: 'self', dur: 9, id: 'icicrab_wall', name: '叩壁', shield: 1.3, procs: [{ on: 'basic', icd: 0.9, desc: '叩壁飞冰', ops: [{ op: 'proj', at: 'self', count: 3, spread: 0.4, speed: 24, radius: 0.3, dist: 16, shape: 'shard', payload: hit(0.24, { world: { mine: 0.5 } }) }] }] },
            { op: 'zone', range: 8, radius: 3.5, dur: 9, tick: 1, shape: 'crystal', payload: hit(0, { gauge: 0.2, status: [st('slow', 1.2)], world: { chill: 0.3 } }), onEnd: [
              { op: 'nova', at: 'origin', radius: 4, shape: 'shard', payload: hit(1.8, { knock: 2, world: { mine: 2 } }) },
              { op: 'proj', at: 'origin', pattern: 'ring', count: 12, speed: 18, radius: 0.35, dist: 9, shape: 'shard', payload: hit(0.4, { world: { mine: 0.8 } }) },
            ] },
          ] },
        awaken: [aw('冰墙与护盾延长三成，护盾更厚', { k: 'dur', mul: 1.3 }, { k: 'guard', shield: 0.6 }), aw('冰刺弹跳一次，命中有三成半几率冻结敌人', { k: 'bounce', add: 1 }, { k: 'status', s: { id: 'frozen', dur: 1, chance: 0.35 } })],
      }),
      wing: form('icicrab', 'wing', {
        kind: 'crystal', name: '横江·八棱足', desc: '背后撑开八支冰棱长足，走直线反而不会了。', stats: { stamina: 0.15, def: 0.04, farm: 0.05 },
        passive: { desc: '闪避后蟹足扎稳，2 秒内更耐打（每 3 秒一次）。', procs: [{ on: 'dash', icd: 3, desc: '扎足', ops: [{ op: 'buff', who: 'self', dur: 2, name: '扎足', status: [st('fortify', 2)] }] }] },
        skill: { name: '横行霸道', desc: '朝移动方向连续横冲两段，每段 6 米且无敌，把沿途敌人撞开；每段停步时八足跺地，冰锥破土顶起四周敌人。', life: '八足齐犁：两段横移各翻出一条 6 米长的田垄，顺带推平垄上的杂草灌木，跺脚处还会震裂碎石。',
          element: 'ice', tags: ['move', 'melee', 'area', 'life'], cd: 9, cost: 16, cast: 0.05, anim: 'dash',
          ops: [
            { op: 'dash', dir: 'move', dist: 6, time: 0.28, width: 2.4, invuln: true, shape: 'claw', payload: hit(0.95, { knock: 3, world: { till: 1, reap: 0.8, chop: 0.8 } }), onEnd: [{ op: 'nova', radius: 2.4, shape: 'spear', payload: hit(0.6, { lift: 0.8, world: { mine: 1.5 } }) }] },
            { op: 'dash', delay: 0.42, dir: 'move', dist: 6, time: 0.28, width: 2.4, invuln: true, shape: 'claw', payload: hit(0.95, { knock: 3, world: { till: 1, reap: 0.8, chop: 0.8 } }), onEnd: [{ op: 'nova', radius: 2.4, shape: 'spear', payload: hit(0.6, { lift: 0.8, world: { mine: 1.5 } }) }] },
          ] },
        awaken: [aw('横冲后获得护盾', { k: 'guard', shield: 0.7 }), aw('横冲所过之处留下寒霜 3 秒，冷却 -15%', { k: 'trail', element: 'ice', dur: 3, power: 0.12 }, { k: 'cdr', mul: 0.85 })],
      }),
      relic: form('icicrab', 'relic', {
        kind: 'totem', name: '寒潭·蟹将符牌', desc: '刻着「擅入者夹」四字的冰牌，插在哪里，哪里就是它的潭。', stats: { def: 0.05, luck: 0.04, hp: 0.03 },
        passive: { desc: '击杀敌人时地上留下一枚蟹钳夹，踩中者被定身 1.5 秒（每 3 秒一次）。', procs: [{ on: 'kill', icd: 3, desc: '蟹钳夹', ops: [{ op: 'trap', at: 'target', count: 1, radius: 1.2, arm: 0.5, dur: 12, shape: 'claw', ops: [{ op: 'nova', at: 'origin', radius: 1.6, shape: 'claw', payload: hit(0.6, { status: [st('root', 1.5)] }) }] }] }] },
        skill: { name: '蟹将把关', desc: '插下符牌请出一尊寒潭蟹将，落地震开四周；它高声叫阵吸引敌人 10 秒，每 1.1 秒横扫一圈，把敌人往钳下拽，三成几率定身。', life: '立在浅滩就是一只活蟹笼，每次开合都会夹起近旁的鱼群水草；立在矿脉边则替你一下一下凿矿。',
          element: 'ice', tags: ['summon', 'guard', 'control', 'life'], cd: 18, cost: 28, anim: 'raise',
          ops: [
            { op: 'nova', at: 'aim', range: 10, radius: 3.5, shape: 'crystal', payload: hit(1.2, { knock: 2, world: { chill: 1, mine: 1 } }) },
            { op: 'summon', range: 10, kind: 'totem', count: 1, dur: 10, hp: 3, interval: 1.1, reach: 4, scale: 1.4, taunt: true, species: 'icicrab', shape: 'claw', ops: [{ op: 'nova', at: 'origin', radius: 3.8, shape: 'claw', payload: hit(0.62, { knock: -1.2, status: [st('root', 0.5, 1, 0.3)], world: { reap: 1.2, mine: 1.4 } }) }] },
          ] },
        awaken: [aw('再请一位蟹将', { k: 'multi', add: 1 }), aw('蟹将挥钳命中时半数几率引落冰锥（每 0.9 秒一次），驻留更久', { k: 'skyfall', count: 1, power: 0.4 }, { k: 'dur', mul: 1.25 })],
      }),
    },
    rune: { id: 'icicrab', name: '壁垒', desc: '施放幻技时获得一层冰壳护盾；受击时冰壳迸裂，伤害并推开 3 米内敌人（每 4 秒一次）。', life: '顶着风雪猛兽采掘也不怕被打断；立于纹柱时，为周围建筑覆上一层护盾，灵枢柱效率 +15%。', mods: [{ k: 'guard', shield: 0.9 }, { k: 'proc', proc: { on: 'hurt', icd: 4, desc: '冰壳迸裂', ops: [{ op: 'nova', at: 'self', radius: 3, shape: 'shard', payload: hit(0.4, { knock: 3 }) }] } }] },
    ult: { name: '真身·镇潭冰螯王', desc: '化为背负冰山的巨蟹，双螯轮番砸击；期间幻技施放必附厚盾，命中点再爆碎冰。', dur: 14, stats: { def: 0.5, hp: 0.25, atk: 0.25 },
      start: [{ op: 'special', id: 'taunt', at: 'self', radius: 12, dur: 3 }, { op: 'nova', at: 'self', radius: 6.5, shape: 'crystal', payload: hit(2, { lift: 1.5, status: [st('slow', 3)], world: { mine: 5, chill: 2 } }) }],
      basic: [{ op: 'melee', reach: 4.8, angle: 2.4, shape: 'claw', payload: hit(1.1, { knock: 1.2, world: { mine: 3, reap: 1 } }) }, { op: 'melee', delay: 0.25, reach: 4.8, angle: 1.4, shape: 'claw', payload: hit(0.7, { status: [st('armorBreak', 3)], world: { mine: 2 } }) }], basicInterval: 0.75,
      mods: [{ k: 'guard', shield: 0.8 }, { k: 'blast', radius: 2.5, power: 0.25 }] },
    attacks: [
      { id: 'pinch', name: '寒钳合击', range: 3, cd: 2.5, windup: 0.55, tele: { kind: 'cone', size: 3.2, angle: 1.8, at: 'self' }, ops: [{ op: 'melee', reach: 3.2, angle: 1.8, shape: 'claw', payload: hit(1.2, { status: [st('root', 0.6, 1, 0.3)] }) }] },
      { id: 'sidle', name: '横冲', min: 2, range: 8, cd: 8, windup: 0.6, tele: { kind: 'line', size: 8, at: 'self' }, ops: [{ op: 'dash', dist: 8, time: 0.4, width: 2, payload: hit(1.2, { knock: 3 }) }] },
      { id: 'frostwall', name: '起冰', min: 3, range: 12, cd: 12, windup: 0.8, tele: { kind: 'circle', size: 2.6, at: 'target' }, ops: [{ op: 'nova', at: 'aim', range: 14, radius: 2.6, shape: 'crystal', payload: hit(1.2, { lift: 1.2, status: [st('slow', 2)] }) }, { op: 'buff', who: 'self', dur: 6, shield: 1.2 }] },
    ],
    companion: { role: 'guard', aura: { def: 0.06 }, desc: '随行时横在你与敌人之间，不断叫阵拉走仇恨；你掉血时它会先把钳子举起来。' },
    work: { mine: 3, cool: 2, guard: 1 },
    ranch: { product: 'shell', every: 280, feed: ['fish', 'mineral'], likes: ['kelp', 'fish'] },
    temper: 'territorial', active: 'any', capture: { base: 0.28, hint: '守着冰湖浅滩不挪窝。正面硬壳难啃，先破甲或等它横冲撞空，再贴契符。' },
    drops: [{ item: 'shell', n: [1, 3], chance: 1 }, { item: 'frostore', n: [1, 2], chance: 0.3 }, { item: 'iceheart', n: [1, 1], chance: 0.12 }],
  },
];
