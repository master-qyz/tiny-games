/** 霜穹界（下）：极光鳐 / 雪魈 / 玄霜烛龙 */
import type { SpeciesDef } from '../../types';
import { aw, form, hit, st } from './dsl';

export const B2: SpeciesDef[] = [
  // ─────────────── 16 极光鳐 ───────────────
  {
    id: 'auroray', no: 16, name: '极光鳐', title: '天幕游光', element: 'light', family: 'spirit', rarity: 3, world: 'frost',
    desc: '极光并不是光，是一群鳐在天上慢慢翻身。偶尔有一尾游得低了，整片雪原便跟着它一明一暗地呼吸。',
    base: { hp: 95, atk: 105, def: 90, spi: 150, spd: 5.6 },
    body: { plan: 'manta', size: 1.5, hover: 1.8, colors: { main: '#57d9b8', belly: '#e9fff8', accent: '#a56bff', glow: '#8dffcf', eye: '#fff3a6' }, prop: { wings: 1.35, tail: 1.7, head: 0.9 }, features: ['tail:ribbon', 'mark:swirl', 'aura:stars', 'face:thirdeye'] },
    signature: 'wing',
    forms: {
      weapon: form('auroray', 'weapon', {
        kind: 'bow', name: '极昼·流霞弓', desc: '弓臂是一弯凝住的虹，没有弦；拉开时，天边会有一道颜色被你扯过来。', stats: { reaction: 0.12, spi: 0.05 },
        passive: { desc: '触发元素反应时洒落霞光，回复 4 米内友方少量生命（每 2 秒一次）。', procs: [{ on: 'reaction', icd: 2, desc: '霞光洒落', ops: [{ op: 'nova', at: 'self', radius: 4, shape: 'star', payload: hit(0, { gauge: 0, heal: 0.3, world: { grow: 5 } }) }] }] },
        skill: { name: '三色流光', desc: '一弦三箭：赤霞箭、青霜箭、紫电箭接连追向目标，三种元素在它身上前后相撞，一箭引爆上一箭留下的附着。', life: '三支箭各管一桩活计：赤箭给炉灶添火、融开冰封，青箭凿冰采矿、封住水面，紫箭为机括充能、惊翻鱼群。',
          element: 'light', tags: ['proj'], cd: 8, cost: 22, anim: 'shoot',
          ops: [
            { op: 'proj', element: 'fire', count: 1, speed: 34, radius: 0.45, dist: 30, homing: 0.8, shape: 'arrow', payload: hit(0.8, { element: 'fire', world: { heat: 2.5, light: 0.5 } }) },
            { op: 'proj', delay: 0.18, element: 'ice', count: 1, speed: 34, radius: 0.45, dist: 30, homing: 0.8, shape: 'arrow', payload: hit(0.8, { element: 'ice', world: { mine: 3, chill: 1.5 } }) },
            { op: 'proj', delay: 0.36, element: 'thunder', count: 1, speed: 34, radius: 0.45, dist: 30, homing: 0.8, shape: 'arrow', payload: hit(1.1, { element: 'thunder', status: [st('shock', 2)], world: { charge: 2.5, reap: 1 } }) },
          ] },
        awaken: [aw('每支箭穿透 2 个目标', { k: 'pierce', add: 2 }), aw('命中后散作 2 缕小霞光', { k: 'split', count: 2, power: 0.3 }, { k: 'power', mul: 1.1 })],
      }),
      armor: form('auroray', 'armor', {
        kind: 'robe', name: '霓裳·流幻衣', desc: '裁自一段不肯落地的极光，颜色随穿它的人心情而变。', stats: { res_shadow: 0.2, healing: 0.1, companion: 0.08 },
        passive: { desc: '受击时绽开一圈致盲霞光，照花 3 米内敌人的眼（每 6 秒一次）。', procs: [{ on: 'hurt', icd: 6, desc: '霞光刺目', ops: [{ op: 'nova', at: 'self', radius: 3, shape: 'prism', payload: hit(0.4, { status: [st('blind', 1.5)] }) }] }] },
        skill: { name: '霓裳匿影', desc: '霓裳一抖，满天霞彩晃花众人双眼：6 米内的敌人目眩 2 秒，10 米内的友方洗净减益，裹着霞光隐去身形 3 秒，各得一层护盾。匿影中蓄足的杀意，使众人 8 秒内增伤 15%，随行灵兽也攻势大振。', life: '全队裹着霞光从兽群眼皮底下穿过，也惊不动一只胆小的灵兽；霞光能净化被侵蚀的机关、照亮夜田，披上它的随行灵兽 12 秒内采集快四成。',
          element: 'light', tags: ['guard', 'heal', 'buff', 'control', 'life'], cd: 18, cost: 28, anim: 'spin',
          ops: [
            { op: 'special', id: 'cleanse', at: 'self', radius: 10 },
            { op: 'nova', at: 'self', radius: 6, shape: 'prism', payload: hit(2.2, { heal: 0.5, status: [st('blind', 2)], world: { light: 2, grow: 12, reveal: 1 } }) },
            { op: 'buff', who: 'allies', radius: 10, dur: 8, id: 'auroray_veil', name: '霓影', shield: 1.1, stats: { dmgDealt: 0.15 }, status: [st('stealth', 3)] },
            { op: 'buff', who: 'companions', dur: 12, id: 'auroray_pet', name: '霞披', stats: { atk: 0.25, harvest: 0.4, move: 0.2 } },
          ] },
        awaken: [aw('匿影与霞披延长三成', { k: 'dur', mul: 1.3 }), aw('冷却 -15%，霞光治疗与伤害 +25%', { k: 'cdr', mul: 0.85 }, { k: 'power', mul: 1.25 })],
      }),
      wing: form('auroray', 'wing', {
        kind: 'spirit', name: '垂虹·曳光翼', desc: '两幅半透明的光幕自肩头垂下，张开时背后便多出一小片夜空。', stats: { move: 0.06, cdr: 0.04, healing: 0.06 },
        passive: { desc: '闪避之处留下一抹霞光，3 秒内为站在其中的友方疗伤（每 4 秒一次）。', procs: [{ on: 'dash', icd: 4, desc: '曳光', ops: [{ op: 'zone', at: 'self', radius: 1.8, dur: 3, tick: 1, shape: 'prism', payload: hit(0, { gauge: 0, heal: 0.18, world: { light: 0.5, grow: 5 } }) }] }] },
        skill: { name: '极光虹桥', desc: '朝瞄准方向铺开八段光桥并沿桥滑行 15 米，撞开并照盲沿途敌人；身后垂下持续 6 秒的极光帘幕，灼伤闯入的敌人，治愈其中的友方。', life: '光桥悬空可行，跨江渡涧、连接浮岛都不在话下，留存 16 秒，走得慢的同伴也赶得及；帘幕垂到田上，夜里作物照样生长。',
          element: 'light', tags: ['move', 'terrain', 'heal', 'zone', 'life'], cd: 16, cost: 30, cast: 0.1, anim: 'dash',
          ops: [
            { op: 'platform', at: 'self', kind: 'light', radius: 1.7, dur: 16, count: 8, up: 0.2 },
            { op: 'dash', delay: 0.05, dist: 15, time: 0.7, width: 2.4, invuln: true, shape: 'prism', payload: hit(1.8, { status: [st('blind', 1.5)], world: { light: 1 } }), trail: { radius: 2, dur: 6, tick: 1, payload: hit(0.5, { heal: 0.25, world: { light: 1, grow: 10 } }) } },
            { op: 'buff', who: 'allies', radius: 14, dur: 6, name: '虹上行', status: [st('haste', 6)] },
          ] },
        awaken: [aw('虹桥与帘幕延长四成', { k: 'dur', mul: 1.4 }), aw('命中时半数几率从天幕坠下一颗流星（每 0.9 秒一次），滑程更远', { k: 'skyfall', count: 1, power: 0.25 }, { k: 'range', mul: 1.3 })],
      }),
      relic: form('auroray', 'relic', {
        kind: 'compass', name: '北辰·极光仪', desc: '罗盘中央没有针，只有一尾寸许长的小鳐，永远朝着最亮的那片天游。', stats: { farm: 0.08, spRegen: 0.1, spi: 0.04 },
        passive: { desc: '收割或采集时天幕垂怜，两成半几率让 4 米内作物多长 15 秒（每 3 秒一次）。', procs: [{ on: 'harvest', chance: 0.25, icd: 3, desc: '天幕垂怜', ops: [{ op: 'nova', at: 'origin', radius: 4, shape: 'star', payload: hit(0, { gauge: 0, world: { grow: 15, light: 1 } }) }] }] },
        skill: { name: '天幕长明', desc: '拨转罗盘，请极光降临 45 秒；一方 8 米天幕随你移动 10 秒，幕中敌人气力渐衰，不断有流霞坠落追击，友方则被缓缓治愈。', life: '极光天象笼罩整个世界；天幕所到之处亮如白昼，夜田继续生长、催熟不停，极光石碑一照便开。',
          element: 'light', tags: ['zone', 'heal', 'buff', 'life'], cd: 24, cost: 34, cast: 0.3, anim: 'raise',
          ops: [
            { op: 'special', id: 'weather', arg: 'aurora', at: 'self', dur: 45 },
            { op: 'zone', at: 'self', follow: true, radius: 8, dur: 10, tick: 1, shape: 'prism', payload: hit(0.35, { heal: 0.16, status: [st('weaken', 1.5)], world: { light: 1.5, grow: 12 } }), onTick: [
              { op: 'proj', at: 'origin', pattern: 'rain', count: 3, area: 6, interval: 0.15, speed: 20, radius: 0.6, dist: 18, homing: 0.9, shape: 'star', payload: hit(0.42, { world: { light: 0.5 } }) },
            ] },
          ] },
        awaken: [aw('天幕扩大两成半', { k: 'area', mul: 1.25 }), aw('每次施放轮换流霞的元素，天幕更长久', { k: 'prism' }, { k: 'dur', mul: 1.25 })],
      }),
    },
    rune: { id: 'auroray', name: '三棱', desc: '幻技每次施放轮换一种元素，九色依次流转，威力 +8%，更易连环触发元素反应。', life: '同一招这次浇水、下次焙火、再下次充能冻冰，一技兼数职；立于纹柱时，灵枢柱效率 +21%。', mods: [{ k: 'prism' }, { k: 'power', mul: 1.08 }] },
    ult: { name: '真身·九霄极光', desc: '化为横贯夜空的巨鳐，双翼洒落追踪流霞；期间幻技轮换元素，并从天幕引来追加坠光。', dur: 12, stats: { spi: 0.4, reaction: 0.3, move: 0.2 },
      start: [{ op: 'special', id: 'weather', arg: 'aurora', at: 'self', dur: 40 }, { op: 'nova', at: 'self', radius: 9, shape: 'prism', payload: hit(2.2, { heal: 1, status: [st('blind', 2)], world: { light: 3, grow: 30 } }) }],
      basic: [{ op: 'proj', element: 'light', count: 2, spread: 0.6, speed: 24, radius: 0.5, dist: 26, homing: 1, shape: 'star', payload: hit(0.5, { world: { light: 0.5, reap: 0.5 } }) }, { op: 'proj', delay: 0.08, element: 'ice', count: 1, speed: 28, radius: 0.4, dist: 26, homing: 1.2, shape: 'prism', payload: hit(0.45, { element: 'ice', world: { mine: 1 } }) }], basicInterval: 0.55,
      mods: [{ k: 'prism' }, { k: 'skyfall', count: 2, power: 0.3 }] },
    attacks: [
      { id: 'ray', name: '翼缘流光', min: 2, range: 14, cd: 3, windup: 0.55, tele: { kind: 'line', size: 14, at: 'self' }, ops: [{ op: 'beam', length: 14, width: 1.2, dur: 0.6, tick: 0.2, shape: 'prism', payload: hit(0.4) }] },
      { id: 'veil', name: '垂幕', range: 10, cd: 11, windup: 0.8, tele: { kind: 'circle', size: 4, at: 'target' }, ops: [{ op: 'zone', radius: 4, dur: 5, tick: 0.5, shape: 'prism', payload: hit(0.2, { status: [st('blind', 0.8, 1, 0.3)] }) }] },
      { id: 'refract', name: '三色折射', range: 12, cd: 9, windup: 0.7, tele: { kind: 'cone', size: 12, angle: 0.9, at: 'self' }, ops: [
        { op: 'proj', element: 'fire', count: 1, speed: 16, radius: 0.4, dist: 16, shape: 'star', payload: hit(0.45, { element: 'fire' }) },
        { op: 'proj', delay: 0.15, element: 'ice', count: 2, spread: 0.5, speed: 16, radius: 0.4, dist: 16, shape: 'star', payload: hit(0.35, { element: 'ice' }) },
        { op: 'proj', delay: 0.3, element: 'thunder', count: 1, speed: 20, radius: 0.4, dist: 16, homing: 0.3, shape: 'star', payload: hit(0.5, { element: 'thunder' }) }] },
    ],
    companion: { role: 'support', aura: { reaction: 0.08, healing: 0.06 }, desc: '随行时在头顶缓缓盘旋，为你照路，每隔一阵垂下一道极光帘为全队疗伤。' },
    work: { light: 4, grow: 2 },
    ranch: { product: 'crystal', every: 320, feed: ['spirit', 'fish'], likes: ['snowlotus', 'crystal'] },
    temper: 'neutral', active: 'night', capture: { base: 0.18, hint: '只有极光之夜才肯游低。用「天幕长明」请来极光，或寻一处高崖，在它掠过头顶时出手。' },
    drops: [{ item: 'crystal', n: [1, 3], chance: 1 }, { item: 'snowlotus', n: [1, 1], chance: 0.3 }, { item: 'iceheart', n: [1, 1], chance: 0.2 }],
  },

  // ─────────────── 17 雪魈 ───────────────
  {
    id: 'yetimp', no: 17, name: '雪魈', title: '搬山童子', element: 'ice', family: 'beast', rarity: 2, world: 'frost',
    desc: '力气大得没处使的白毛小子。它堆过最高的雪人有九丈，堆完嫌它不会说话，一脚踹成了雪崩。',
    base: { hp: 120, atk: 130, def: 90, spi: 60, spd: 4.6 },
    body: { plan: 'biped', size: 1.5, colors: { main: '#e6eef9', belly: '#a9c4e4', accent: '#4f7cc0', glow: '#bfe6ff', eye: '#ff8a5c' }, prop: { head: 1.25, body: 1.2, legs: 0.7, plump: 1.25 }, features: ['horns:bull', 'mane:fur', 'face:tusk', 'claws:big', 'tail:fluffy'] },
    signature: 'weapon',
    forms: {
      weapon: form('yetimp', 'weapon', {
        kind: 'greatsword', name: '崩岭·冻柱剑', desc: '从冰瀑上掰下来的一整根冰柱，剑柄处还留着它啃过的牙印。', stats: { atk: 0.06, harvest: 0.08 },
        passive: { desc: '击杀敌人后越发来劲，力道大增 6 秒（每 2 秒一次）。', procs: [{ on: 'kill', icd: 2, desc: '来劲了', ops: [{ op: 'buff', who: 'self', dur: 6, name: '来劲了', status: [st('might', 6)] }] }] },
        skill: { name: '滚雪天灾', desc: '推出一只越滚越大的雪球，一路碾过所有敌人，每滚一米威力与个头都涨 7%；滚足 28 米后轰然炸开，震飞周围并四溅冰碴。', life: '雪球碾过之处，树木拦腰、矿石开裂、灌木连根；它滚过水面还会压出一道霜痕，越往远处推，砸得越狠。',
          element: 'ice', tags: ['proj', 'area', 'terrain'], cd: 11, cost: 26, cast: 0.25, anim: 'throw',
          ops: [
            { op: 'proj', count: 1, speed: 11, radius: 0.7, dist: 28, pierce: 40, grow: 0.07, shape: 'snowball', payload: hit(1, { knock: 2, status: [st('slow', 2)], world: { chop: 3, mine: 3, reap: 1 } }), trail: { radius: 1, dur: 4, tick: 0.5, payload: hit(0.1, { status: [st('slow', 0.8)], world: { chill: 0.8 } }) }, onEnd: [
              { op: 'nova', radius: 4.5, shape: 'snowball', payload: hit(1.7, { lift: 1.5, status: [st('frozen', 0.8, 1, 0.5)], world: { mine: 3, chop: 3, chill: 1 } }) },
              { op: 'proj', pattern: 'ring', count: 8, speed: 16, radius: 0.35, dist: 7, shape: 'shard', payload: hit(0.25, { world: { mine: 0.8 } }) },
            ] },
          ] },
        awaken: [aw('雪球个头大三成', { k: 'area', mul: 1.3 }), aw('并排再推一只雪球', { k: 'multi', add: 1 }, { k: 'power', mul: 0.9 })],
      }),
      armor: form('yetimp', 'armor', {
        kind: 'plate', name: '霜鬃·怒魈铠', desc: '冻硬的长鬃一绺绺拧成甲片，拍上去咚咚作响，它很喜欢这个声音。', stats: { hp: 0.08, coldRes: 15 },
        passive: { desc: '受击时有两成几率怒上心头，增伤 4 秒（每 6 秒一次）。', procs: [{ on: 'hurt', chance: 0.2, icd: 6, desc: '怒上心头', ops: [{ op: 'buff', who: 'self', dur: 4, name: '怒上心头', status: [st('might', 4)] }] }] },
        skill: { name: '捶胸震岭', desc: '仰天捶胸两下，两圈震波接连推开并激怒 6.5 米内的敌人；随后 6 秒披上厚盾，谁敢动手，头顶就会砸下 2 根冰棱（每 0.8 秒一次）。', life: '两声闷雷似的捶胸能震得四周树木落柴、灌木掉果、碎石松动，抖落的东西还会骨碌碌滚到你脚边。',
          element: 'ice', tags: ['guard', 'area', 'buff', 'life'], cd: 15, cost: 22, anim: 'raise',
          ops: [
            { op: 'special', id: 'taunt', at: 'self', radius: 9, dur: 3.5 },
            { op: 'nova', at: 'self', radius: 6.5, shape: 'wave', payload: hit(1.0, { knock: 1, status: [st('slow', 2)], world: { chop: 2, reap: 1, mine: 1 } }) },
            { op: 'nova', at: 'self', delay: 0.45, radius: 6.5, shape: 'wave', payload: hit(1.0, { knock: 1, world: { chop: 2, reap: 1, mine: 1, gust: 1 } }) },
            { op: 'buff', who: 'self', dur: 6, id: 'yetimp_roar', name: '震岭', shield: 1.6, status: [st('fortify', 6)], procs: [{ on: 'hurt', icd: 0.8, desc: '檐下冰棱', ops: [{ op: 'proj', at: 'target', pattern: 'rain', count: 2, area: 0.9, interval: 0.1, speed: 24, radius: 0.55, dist: 18, shape: 'spear', payload: hit(0.33, { status: [st('slow', 1)] }) }] }] },
          ] },
        awaken: [aw('每一捶都多一重余震（45% 威力）', { k: 'multi', add: 1 }), aw('越捶越凶：每次施放威力 +10%，至多 4 层；震波吸取 8% 生命', { k: 'ramp', per: 0.1, max: 4 }, { k: 'leech', v: 0.08 })],
      }),
      wing: form('yetimp', 'wing', {
        kind: 'board', name: '断松·飞橇板', desc: '半截寒松劈成的雪橇，底上刻满歪歪扭扭的胜负记录，全是它赢。', stats: { move: 0.05, stamina: 0.1, coldRes: 5 },
        passive: { desc: '闪避时甩出一只小雪球砸向瞄准处（每 2 秒一次）。', procs: [{ on: 'dash', icd: 2, desc: '甩雪球', ops: [{ op: 'proj', at: 'self', count: 1, speed: 20, radius: 0.5, dist: 14, gravity: 6, shape: 'snowball', payload: hit(0.5, { status: [st('slow', 1.5)], world: { water: 0.1 } }) }] }] },
        skill: { name: '冲坡腾跃', desc: '踩橇疾冲 7 米撞开敌人，在坡口猛地腾空 7 米高，捎上 3.5 米内的同伴一起飞出去；落地时整个人砸进地里，震起 4.5 米内的一切。', life: '一跃便能连人带货越过沟壑与河面；起跳处留下一方雪台可垫脚，落地那一砸会翻松 4.5 米地皮（开垦）并震裂矿石。',
          element: 'ice', tags: ['move', 'area', 'terrain', 'life'], cd: 12, cost: 20, cast: 0.05, anim: 'leap',
          ops: [
            { op: 'dash', dist: 7, time: 0.4, width: 1.8, invuln: true, shape: 'snowball', payload: hit(0.9, { knock: 2.5, world: { reap: 0.8 } }), onEnd: [{ op: 'platform', at: 'origin', kind: 'ice', radius: 1.8, dur: 8 }] },
            { op: 'launch', at: 'self', delay: 0.42, up: 7, forward: 12, allies: 3.5 },
            { op: 'nova', at: 'self', delay: 2.05, radius: 4.5, shape: 'snowball', payload: hit(3.1, { lift: 2, status: [st('slow', 2.5)], world: { till: 1, mine: 3 } }) },
          ] },
        awaken: [aw('落地震荡范围扩大三成', { k: 'area', mul: 1.3 }), aw('撞击与落地处迸射一圈冰碴', { k: 'split', count: 4, power: 0.25 })],
      }),
      relic: form('yetimp', 'relic', {
        kind: 'mask', name: '雪童·笑傩面', desc: '一张用炭块点睛的雪面具，戴上它，近旁的雪堆就会憋不住笑出声来。', stats: { farm: 0.05, def: 0.04, coldRes: 5 },
        passive: { desc: '每次施放幻技，脚边蹦出一个小雪球滚向敌人（每 5 秒一次）。', procs: [{ on: 'cast', icd: 5, desc: '调皮雪球', ops: [{ op: 'proj', at: 'self', count: 1, speed: 12, radius: 0.5, dist: 14, homing: 1, grow: 0.05, shape: 'snowball', payload: hit(0.5, { knock: 1 }) }] }] },
        skill: { name: '堆雪童子', desc: '拍手堆出两尊雪童子，咧嘴叫阵 12 秒替你挨打，每 1.4 秒朝敌人丢一颗雪球，砸中即迟缓。', life: '雪童子一边站岗一边融化，雪水每 2 秒浸润四周 4 米田地，还替田里挡住来捣乱的野兽；天寒地冻时它们周围的作物也能保鲜。',
          element: 'ice', tags: ['summon', 'guard', 'proj', 'life'], cd: 20, cost: 26, anim: 'raise',
          ops: [
            { op: 'summon', range: 10, kind: 'totem', count: 2, dur: 12, hp: 2, interval: 1.4, reach: 14, taunt: true, shape: 'snowball', ops: [{ op: 'proj', count: 1, speed: 16, radius: 0.55, dist: 16, gravity: 8, shape: 'snowball', payload: hit(0.42, { status: [st('slow', 1.5)], world: { water: 0.2, chill: 0.3 } }) }] },
            { op: 'zone', range: 10, radius: 4, dur: 12, tick: 2, shape: 'drop', payload: hit(0.15, { status: [st('slow', 1)], world: { water: 0.18, chill: 0.3 } }) },
          ] },
        awaken: [aw('多堆一尊雪童子', { k: 'multi', add: 1 }), aw('雪球溅开，波及 2 米', { k: 'blast', radius: 2, power: 0.45 })],
      }),
    },
    rune: { id: 'yetimp', name: '滚雪', desc: '投射物每飞一米威力与体积增长 5%，其他幻技连续命中同一目标时递增；每次施放叠加 7% 威力，至多 5 层。', life: '伐木采矿越打越顺手，连着干活收成越来越快；立于纹柱时，灵枢柱效率 +30%。', mods: [{ k: 'grow', v: 0.05 }, { k: 'ramp', per: 0.07, max: 5 }] },
    ult: { name: '真身·崩岭魈王', desc: '化为顶天立地的白毛巨魈，一拳一座雪丘；期间幻技滚雪般越变越大。', dur: 12, stats: { atk: 0.45, hp: 0.25, def: 0.15 },
      start: [{ op: 'special', id: 'taunt', at: 'self', radius: 12, dur: 3 }, { op: 'nova', at: 'self', radius: 7, shape: 'boulder', payload: hit(2.4, { lift: 2, world: { chop: 5, mine: 5, till: 1 } }) }],
      basic: [{ op: 'melee', reach: 4.2, angle: 2.2, shape: 'fist', payload: hit(1.0, { knock: 1.5, world: { chop: 3, mine: 3 } }) }, { op: 'nova', delay: 0.12, at: 'aim', range: 4, radius: 2.4, shape: 'snowball', payload: hit(0.6, { lift: 0.6, status: [st('slow', 1.5)] }) }], basicInterval: 0.7,
      mods: [{ k: 'grow', v: 0.06 }, { k: 'area', mul: 1.25 }] },
    attacks: [
      { id: 'swing', name: '抡拳', range: 3, cd: 2.2, windup: 0.5, tele: { kind: 'cone', size: 3, angle: 1.8, at: 'self' }, ops: [{ op: 'melee', reach: 3, angle: 1.8, shape: 'fist', payload: hit(1.2, { knock: 2 }) }] },
      { id: 'hurl', name: '掷雪球', min: 4, range: 16, cd: 6, windup: 0.7, tele: { kind: 'circle', size: 2, at: 'target' }, ops: [{ op: 'proj', count: 1, speed: 15, radius: 0.7, dist: 20, gravity: 5, grow: 0.04, shape: 'snowball', payload: hit(1.0, { status: [st('slow', 2)] }), onEnd: [{ op: 'nova', radius: 2, shape: 'snowball', payload: hit(0.4) }] }] },
      { id: 'stomp', name: '蹦跳砸地', range: 4, cd: 9, windup: 0.8, tele: { kind: 'circle', size: 4, at: 'self' }, ops: [{ op: 'nova', at: 'self', radius: 4, shape: 'wave', payload: hit(1.4, { lift: 1.2, status: [st('slow', 1.5)] }) }] },
    ],
    companion: { role: 'assault', aura: { atk: 0.05, coldRes: 4 }, desc: '随行时嗷嗷叫着冲在最前头，抱起雪球就砸；平日见树就想踹两脚，伐木最是积极。' },
    work: { chop: 3, mine: 2, cool: 1 },
    ranch: { product: 'frostpine', every: 280, feed: ['fruit', 'meat'], likes: ['berry', 'honey'] },
    temper: 'aggressive', active: 'day', capture: { base: 0.3, hint: '脾气爆却贪玩。把它引去推一只雪球，累趴下的时候最好说话；给它花蜜也行。' },
    drops: [{ item: 'wool', n: [1, 2], chance: 0.8 }, { item: 'fang', n: [1, 1], chance: 0.4 }, { item: 'frostpine', n: [1, 2], chance: 0.35 }],
  },

  // ─────────────── 18 玄霜烛龙 ───────────────
  {
    id: 'frostwyrm', no: 18, name: '玄霜烛龙', title: '衔烛照幽冥', element: 'ice', element2: 'light', family: 'scale', rarity: 4, world: 'frost', boss: true,
    desc: '西北海之外有神，人面蛇身而玄。视为昼，瞑为夜，吹为冬，呼为夏。霜穹界的长夜不是天黑，是它倦了，合上眼打了个盹。',
    base: { hp: 130, atk: 145, def: 105, spi: 130, spd: 5 },
    body: { plan: 'dragon', size: 6, hover: 2, colors: { main: '#2b4a8c', belly: '#dcefff', accent: '#8fe2ff', glow: '#ffe29a', eye: '#ffc93d' }, prop: { body: 1.5, neck: 1.3, tail: 1.6, head: 1.1, legs: 0.7 }, features: ['horns:dragon', 'mane:ice', 'back:ice', 'tail:spike', 'face:whiskers', 'lamp', 'aura:snow'] },
    signature: 'weapon',
    forms: {
      weapon: form('frostwyrm', 'weapon', {
        kind: 'greatsword', name: '烛阴·瞑昼', desc: '脊骨为锋、龙角为镡的玄色巨剑，剑身一面映着白昼，一面映着长夜。', stats: { atk: 0.08, crit: 0.06 },
        passive: { desc: '暴击崩落龙鳞，自目标身上溅出 4 片冰刃（每 1.5 秒一次）。', procs: [{ on: 'crit', icd: 1.5, desc: '崩鳞', ops: [{ op: 'proj', at: 'target', pattern: 'ring', count: 4, speed: 20, radius: 0.35, dist: 8, shape: 'shard', payload: hit(0.3, { world: { mine: 0.8 } }) }] }] },
        skill: { name: '烛龙闭目', desc: '烛龙合眼，天地骤暗：13 米内万物冰封、飞矢凝滞；1.6 秒后睁目，一线天光横斩而过，将冰中之敌连同冰一并斩碎，暴击率 +35%。', life: '闭目的一瞬，周遭水面尽成坚冰，隐匿的机关与宝匣映着龙瞳显形；睁目的天光劈裂四周矿脉，又给田里补上半分钟的日照。',
          element: 'ice', tags: ['area', 'control'], cd: 24, cost: 40, cast: 0.5, anim: 'smash',
          ops: [
            { op: 'special', id: 'timestop', at: 'self', radius: 13, dur: 1 },
            { op: 'nova', at: 'self', radius: 13, shape: 'moon', payload: hit(1.4, { status: [st('frozen', 2.6), st('blind', 2.4)], world: { chill: 3, reveal: 3 } }) },
            { op: 'nova', at: 'self', delay: 1.6, element: 'light', radius: 13, shape: 'sun', payload: hit(6, { element: 'light', crit: 0.35, critDmg: 0.4, world: { mine: 6, light: 3, grow: 30 } }) },
            { op: 'proj', at: 'self', delay: 1.7, pattern: 'ring', count: 16, speed: 22, radius: 0.5, dist: 16, shape: 'shard', payload: hit(0.6, { world: { mine: 1 } }) },
          ] },
        awaken: [aw('暗夜笼罩范围扩大两成', { k: 'area', mul: 1.2 }), aw('睁目时直接斩灭 12% 血量以下的敌人，三成几率重置', { k: 'execute', v: 0.12 }, { k: 'refund', chance: 0.3 })],
      }),
      armor: form('frostwyrm', 'armor', {
        kind: 'scale', name: '玄鳞·不寝衣', desc: '千枚玄鳞首尾相衔，贴身处却是暖的，像揣着一小截不灭的烛火。', stats: { def: 0.1, heatRes: 12, coldRes: 12 },
        passive: { desc: '生命流失时烛火自燃：受击后 3 秒内持续回血（每 6 秒一次）。', procs: [{ on: 'hurt', icd: 6, desc: '残烛自燃', ops: [{ op: 'buff', who: 'self', dur: 3, name: '残烛自燃', status: [st('regen', 3)] }] }] },
        skill: { name: '不饮不息', desc: '龙神不食、不寝、不息：洗去自身减益，8 秒内减伤三成、灵力体力回涌，6 盏龙烛绕身灼冻近敌；时尽之际龙烛齐齐飞出，追索敌人。', life: '八秒内寒暑不侵，灵力回复 +60%、体力 +40%，正好一鼓作气采完一片矿坡；六盏龙烛环身而明，近旁的夜田跟着生长。',
          element: 'ice', tags: ['guard', 'buff', 'proj'], cd: 20, cost: 30, anim: 'guard',
          ops: [
            { op: 'special', id: 'cleanse', at: 'self', radius: 3 },
            { op: 'buff', who: 'self', dur: 8, id: 'frostwyrm_ageless', name: '不息', shield: 1.6, stats: { dmgTaken: -0.3, spRegen: 0.6, stamina: 0.4, heatRes: 15, coldRes: 15 } },
            { op: 'orbit', at: 'self', count: 6, radius: 2.5, dur: 8, speed: 3, shape: 'lantern', payload: hit(0.16, { status: [st('slow', 1)], world: { light: 0.4, grow: 2, reap: 0.4 } }), release: [
              { op: 'proj', count: 6, spread: 1.4, speed: 22, radius: 0.45, dist: 26, homing: 1.2, shape: 'lantern', payload: hit(0.6, { status: [st('frozen', 1, 1, 0.3)], world: { light: 1, mine: 1 } }) },
            ] },
          ] },
        awaken: [aw('不息延长两成半', { k: 'dur', mul: 1.25 }), aw('龙烛 +2 盏，飞出后炸开寒光', { k: 'multi', add: 2 }, { k: 'blast', radius: 2.2, power: 0.3 })],
      }),
      wing: form('frostwyrm', 'wing', {
        kind: 'dragon', name: '千里·玄龙翼', desc: '展开并不见翼，只见一截龙身从左边的云里进去，从右边的云里出来。', stats: { move: 0.07, coldRes: 6, stamina: 0.08 },
        passive: { desc: '闪避时寒息扫过，冻慢 3 米内敌人并在脚下凝一片冰台（每 3 秒一次）。', procs: [{ on: 'dash', icd: 3, desc: '龙过留霜', ops: [{ op: 'nova', at: 'self', radius: 3, shape: 'dragon', payload: hit(0.4, { status: [st('slow', 2)], world: { chill: 1 } }) }, { op: 'platform', at: 'self', kind: 'ice', radius: 1.6, dur: 4 }] }] },
        skill: { name: '首尾千里', desc: '烛龙身长千里，头在此处，尾已在彼：寒龙自你掌中贯出 30 米，撕咬沿途一切敌人，首尾各化一扇寒门，相通 22 秒；你借龙势腾空滑翔。', life: '两扇寒门可随意往返，同伴也能用——架在矿洞与仓库之间、海的两岸、崖的上下，都是现成的捷径；龙身掠过水面还会冻出一线冰痕。',
          element: 'ice', tags: ['move', 'proj', 'terrain', 'life'], cd: 22, cost: 34, cast: 0.25, anim: 'cast',
          ops: [
            { op: 'special', id: 'portal', at: 'aim', range: 30, dur: 22 },
            { op: 'nova', at: 'self', radius: 3.5, shape: 'portal', payload: hit(1.2, { knock: 2, status: [st('slow', 2)], world: { chill: 1 } }) },
            { op: 'proj', count: 1, speed: 45, radius: 1.5, dist: 30, pierce: 40, shape: 'dragon', payload: hit(3.2, { knock: 1.5, world: { mine: 3, chop: 2 } }), trail: { radius: 1.4, dur: 4, tick: 1, payload: hit(0.15, { status: [st('slow', 1)], world: { chill: 1.5 } }) } },
            { op: 'nova', delay: 0.75, at: 'aim', range: 30, radius: 4.5, shape: 'portal', payload: hit(3.0, { status: [st('frozen', 1.4)], world: { chill: 1.5 } }) },
            { op: 'launch', at: 'self', up: 5, glide: 5 },
          ] },
        awaken: [aw('寒门留存更久，寒龙去而复返', { k: 'dur', mul: 1.4 }, { k: 'boomerang' }), aw('龙身所过留下霜带 4 秒，冷却 -15%', { k: 'trail', element: 'ice', dur: 4, power: 0.15 }, { k: 'cdr', mul: 0.85 })],
      }),
      relic: form('frostwyrm', 'relic', {
        kind: 'lantern', name: '衔烛·照幽灯', desc: '烛龙口中所衔的那截烛，罩在冰纱灯里，火苗是蓝的，影子是金的。', stats: { spi: 0.08, dmg_light: 0.08, dmg_ice: 0.05 },
        passive: { desc: '触发元素反应时灯花一跳，灼冻目标周围 2.5 米（每 2 秒一次）。', procs: [{ on: 'reaction', icd: 2, desc: '灯花跳', ops: [{ op: 'nova', at: 'target', element: 'light', radius: 2.5, shape: 'lantern', payload: hit(0.4, { element: 'light', world: { light: 1 } }) }] }] },
        skill: { name: '吹冬呼夏', desc: '先吹一口冬，14 米寒息横扫 1.4 秒，迟缓并冻结敌人；再呼一口夏，炽热暖风紧随其后，与身上寒霜相撞，接连引爆融解。', life: '冬息凿矿、冻水、冷藏；夏息焙炉添火、融开冰封宝箱、点亮火盆。暖意还会裹住 8 米内同伴 15 秒，任它风雪漫天。',
          element: 'ice', tags: ['beam', 'control', 'buff', 'life'], cd: 18, cost: 34, cast: 0.25, anim: 'channel',
          ops: [
            { op: 'beam', at: 'self', length: 14, width: 3.2, dur: 1.4, tick: 0.2, follow: true, shape: 'shard', payload: hit(0.42, { status: [st('slow', 1.5), st('frozen', 0.8, 1, 0.08)], world: { chill: 0.6, mine: 0.8 } }) },
            { op: 'beam', at: 'self', delay: 1.6, element: 'fire', length: 14, width: 3.2, dur: 1.4, tick: 0.2, follow: true, shape: 'flame', payload: hit(0.5, { element: 'fire', world: { heat: 0.8, light: 0.3 } }) },
            { op: 'buff', who: 'allies', delay: 1.6, radius: 8, dur: 15, name: '夏息', stats: { coldRes: 10 }, status: [st('warm', 15)] },
          ] },
        awaken: [aw('吐息更长更宽', { k: 'range', mul: 1.25 }, { k: 'area', mul: 1.2 }), aw('一次吹呼反向亦成双', { k: 'mirror', power: 0.6 })],
      }),
    },
    rune: { id: 'frostwyrm', name: '绝霜', desc: '幻技暴击率 +12%、暴击伤害 +40%；暴击时寒霜迸裂，波及目标 2.2 米并有五成几率冻结（每 1.5 秒一次）。', life: '寒霜迸裂同样震松四周矿石；冻住的野兽更易结契；立于纹柱时，灵枢柱效率 +30%。', mods: [{ k: 'crit', rate: 0.12, dmg: 0.4 }, { k: 'proc', proc: { on: 'crit', icd: 1.5, desc: '绝霜迸裂', ops: [{ op: 'nova', at: 'target', radius: 2.2, shape: 'shard', payload: hit(0.5, { status: [st('frozen', 0.8, 1, 0.5)], world: { mine: 1.5 } }) }] } }, { k: 'proc', proc: { on: 'harvest', stroke: true, chance: 0.35, icd: 2.5, desc: '绝霜震矿', ops: [{ op: 'nova', at: 'origin', radius: 2.2, shape: 'shard', payload: hit(0, { gauge: 0, world: { mine: 1.5 } }) }] } }] },
    ult: { name: '真身·烛九阴', desc: '化身玄霜烛龙，一瞑一视皆是昼夜；吐出扇形霜刃并以龙爪横扫，期间幻技暴击大增、范围 +25%。', dur: 14, stats: { atk: 0.4, crit: 0.2, def: 0.25 },
      start: [{ op: 'special', id: 'timestop', at: 'self', radius: 16, dur: 1.5 }, { op: 'nova', at: 'self', radius: 14, shape: 'moon', payload: hit(4, { status: [st('frozen', 2.4)], world: { chill: 4, reveal: 2, mine: 4 } }) }],
      basic: [{ op: 'melee', reach: 5, angle: 1.8, shape: 'claw', payload: hit(0.9, { world: { mine: 3, chop: 2 } }) }, { op: 'proj', count: 5, spread: 0.7, speed: 30, radius: 0.4, dist: 22, pierce: 2, shape: 'shard', payload: hit(0.32, { world: { mine: 0.8 } }) }], basicInterval: 0.6,
      mods: [{ k: 'crit', rate: 0.15, dmg: 0.4 }, { k: 'area', mul: 1.25 }] },
    attacks: [
      { id: 'breath', name: '玄霜吐息', min: 3, range: 18, cd: 7, windup: 1, tele: { kind: 'cone', size: 18, angle: 0.5, at: 'self' }, ops: [{ op: 'beam', at: 'self', length: 18, width: 4, dur: 1.4, tick: 0.2, follow: true, shape: 'shard', payload: hit(0.4, { status: [st('slow', 2)] }) }] },
      { id: 'tail', name: '千里扫尾', range: 8, cd: 5, windup: 0.8, tele: { kind: 'circle', size: 8, at: 'self' }, ops: [{ op: 'nova', at: 'self', radius: 8, shape: 'dragon', payload: hit(1.8, { knock: 5, lift: 1 }) }] },
      { id: 'icicles', name: '寒天坠棱', range: 26, cd: 9, windup: 0.9, tele: { kind: 'circle', size: 6, at: 'target' }, ops: [{ op: 'proj', pattern: 'rain', range: 28, count: 14, area: 6, interval: 0.12, speed: 20, radius: 1.1, dist: 22, shape: 'spear', payload: hit(0.75, { status: [st('slow', 1.5)] }) }] },
      { id: 'rime', name: '霜轮三叠', range: 24, cd: 10, windup: 0.8, tele: { kind: 'circle', size: 5, at: 'self' }, ops: [
        { op: 'proj', at: 'origin', pattern: 'ring', count: 14, speed: 11, radius: 0.6, dist: 24, shape: 'shard', payload: hit(0.9) },
        { op: 'proj', at: 'origin', delay: 0.7, pattern: 'ring', count: 18, speed: 11, radius: 0.6, dist: 24, shape: 'shard', payload: hit(0.9) },
        { op: 'proj', at: 'origin', delay: 1.4, pattern: 'ring', count: 14, speed: 11, radius: 0.6, dist: 24, shape: 'shard', payload: hit(0.9) }] },
      { id: 'candles', name: '召烛', phase: 2, range: 30, cd: 24, windup: 1.2, tele: { kind: 'circle', size: 4, at: 'self' }, weight: 1.4, ops: [
        { op: 'summon', at: 'self', kind: 'totem', count: 3, dur: 22, hp: 0.04, interval: 2.2, reach: 24, shape: 'lantern', ops: [{ op: 'proj', element: 'light', count: 1, speed: 13, radius: 0.5, dist: 26, homing: 0.35, shape: 'lantern', payload: hit(0.7, { element: 'light' }) }] },
        { op: 'buff', who: 'self', dur: 20, name: '烛影护身', shield: 3, stats: { dmgTaken: -0.2 } }] },
      { id: 'underlamp', name: '瞑目·灯下黑', phase: 2, range: 30, cd: 22, windup: 2.2, tele: { kind: 'circle', size: 18, at: 'self' }, weight: 1.6, ops: [
        { op: 'zone', at: 'self', radius: 18, dur: 1.2, tick: 0.4, shape: 'moon', payload: hit(0.1, { status: [st('slow', 1)] }) },
        { op: 'proj', at: 'origin', delay: 1.2, pattern: 'ring', count: 12, speed: 20, radius: 0.5, dist: 11.5, pierce: 40, shape: 'moon', payload: hit(0.2), onEnd: [{ op: 'nova', radius: 6.5, shape: 'moon', payload: hit(1.4, { status: [st('frozen', 1.5)] }) }] }] },
      { id: 'winter_summer', name: '吹冬呼夏', phase: 3, range: 22, cd: 16, windup: 1.2, tele: { kind: 'cone', size: 22, angle: 0.7, at: 'self' }, weight: 1.5, ops: [
        { op: 'beam', at: 'self', length: 22, width: 5, dur: 1.6, tick: 0.2, follow: true, shape: 'shard', payload: hit(0.36, { status: [st('slow', 2), st('frozen', 1, 1, 0.08)] }) },
        { op: 'beam', at: 'self', delay: 2.2, element: 'fire', length: 22, width: 5, dur: 1.6, tick: 0.2, follow: true, shape: 'flame', payload: hit(0.42, { element: 'fire', status: [st('burn', 3)] }) },
        { op: 'zone', delay: 2.2, range: 24, element: 'fire', radius: 5, dur: 6, tick: 0.5, shape: 'flame', payload: hit(0.25, { element: 'fire' }) }] },
    ],
    companion: { role: 'assault', aura: { crit: 0.05, critDmg: 0.12 }, desc: '随行时化作丈许小龙盘绕左右，敌人一旦被冻住或拖慢，它便会张口补上一道霜刃。' },
    work: { cool: 5, light: 4, guard: 4 },
    ranch: { product: 'iceheart', every: 360, feed: ['spirit', 'mineral'], likes: ['iceheart', 'snowlotus'] },
    temper: 'aggressive', active: 'any', capture: { base: 0.08, hint: '它闭目时灯下最黑——贴着龙身反倒安全。击败后趁它臣服，把契符贴在那截残烛旁。' },
    drops: [{ item: 'iceheart', n: [3, 5], chance: 1 }, { item: 'frostbar', n: [2, 4], chance: 1 }, { item: 'scale', n: [3, 6], chance: 1 }, { item: 'talisman3', n: [1, 2], chance: 0.6 }],
  },
];
