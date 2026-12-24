/** C 组 · 天浮界（下）：星辉甲 / 风车灵 / 界主·九霄雷麒 */
import type { SpeciesDef } from '../../types';
import { aw, form, hit, st } from './dsl';

const starbeetle: SpeciesDef = {
  id: 'starbeetle', no: 28, name: '星辉甲', title: '负图而行', element: 'light', family: 'bug', rarity: 3, world: 'sky',
  desc: '背甲上生来便有一幅星图，每只都对应着夜空的一角。观星人说，若把天下星辉甲排在一处，便能拼出整片天穹；可惜它们一见同类就要摔跤。',
  base: { hp: 106, atk: 108, def: 128, spi: 98, spd: 3.7 },
  body: { plan: 'beetle', size: 0.85, colors: { main: '#22336b', belly: '#b9c8f2', accent: '#f6c453', glow: '#fff3a6', eye: '#ffe27a' }, prop: { body: 1.2, plump: 1.3, legs: 0.9 }, features: ['horns:single', 'back:stars', 'mark:stars', 'wings:crystal', 'aura:stars'] },
  signature: 'relic',
  forms: {
    weapon: form('starbeetle', 'weapon', {
      kind: 'gun', name: '贯星·七曜铳', desc: '甲壳合拢成铳身，七粒星子压进弹槽，扳机扣下时能听见远处有人许愿。', stats: { crit: 0.06, dmg_light: 0.08 },
      passive: { desc: '每次击中有 12% 几率在目标头顶点一颗小星，片刻后砸落。', procs: [{ on: 'hit', chance: 0.12, icd: 1, desc: '点星', ops: [{ op: 'nova', at: 'target', delay: 0.6, radius: 1.8, shape: 'star', payload: hit(0.5, { gauge: 0.5, world: { mine: 1, light: 0.5 } }) }] }] },
      skill: {
        name: '七曜连珠', desc: '连扣六响，六颗星弹首尾相衔；第七响压轴，射出一轮贯穿数敌的小日。弹尽之时，光线将中弹者依次相连，化作一幅灼人的星座图。', life: '星弹能远远敲碎矿石，贯穿的小日一枪打通整条矿脉；沿途留光，夜里可拿来点亮田垄与暗影祭坛。',
        element: 'light', tags: ['proj'], cd: 8, cost: 18, anim: 'shoot',
        ops: [
          { op: 'proj', pattern: 'burst', count: 6, interval: 0.1, spread: 0.05, speed: 42, radius: 0.28, dist: 30, shape: 'star', payload: hit(0.34, { gauge: 0.25, world: { mine: 0.6, light: 0.4 } }) },
          { op: 'proj', delay: 0.7, count: 1, speed: 36, radius: 0.75, dist: 32, pierce: 6, shape: 'sun', payload: hit(1.25, { gauge: 0.8, knock: 1.5, status: [st('blind', 1.2)], world: { mine: 2.5, light: 2 } }) },
          { op: 'chain', delay: 1.05, jumps: 6, jumpRange: 9, falloff: 0.95, shape: 'star', payload: hit(0.45, { gauge: 0.3, world: { light: 1, mine: 0.5 } }) },
        ],
      },
      awaken: [aw('连珠多一响，小日成双，枪枪都会拐弯寻人', { k: 'multi', add: 1 }, { k: 'homing', v: 0.35 }), aw('暴击更狠，小日再多穿三人', { k: 'crit', rate: 0.12, dmg: 0.3 }, { k: 'pierce', add: 3 })],
    }),
    wing: form('starbeetle', 'wing', {
      kind: 'crystal', name: '星鞘·陨光翅', desc: '透明鞘翅展开时，背后像拖着一小截没走完的彗尾。', stats: { move: 0.05, def: 0.05 },
      passive: { desc: '闪避的落点会亮起一小片星辉，致盲贴近的敌人。', procs: [{ on: 'dash', icd: 2, desc: '星辉一瞬', ops: [{ op: 'nova', at: 'self', delay: 0.25, radius: 2.6, shape: 'star', payload: hit(0.35, { gauge: 0.4, status: [st('blind', 1.2)], world: { light: 1 } }) }] }] },
      skill: { name: '踏罡步斗', desc: '踏着北斗的方位疾行 2 秒，移速暴涨；一步一星位，步步烙在脚下，一息之后星辉应声坠落，砸向每一处踏过之地。七步踏尽，振鞘腾空 5 米，余辉向四面震荡。', life: '踏过的地方顽石开裂、硬土翻松，还留一片微光催着夜里的庄稼；踏罡时健步如飞，赶路也用得上。',
          element: 'light', tags: ['move', 'area', 'buff', 'life'], cd: 13, cost: 26, anim: 'dash',
          ops: [
            { op: 'buff', who: 'self', dur: 2.2, id: 'starbeetle_step', name: '踏罡', stats: { move: 0.7, dmgTaken: -0.2 } },
            { op: 'zone', at: 'self', follow: true, radius: 1.6, dur: 2.1, tick: 0.3, shape: 'star', payload: hit(0, { gauge: 0, world: { light: 0.5 } }),
              onTick: [{ op: 'nova', at: 'origin', delay: 1, radius: 2.4, shape: 'star', payload: hit(0.6, { gauge: 0.4, status: [st('slow', 1)], world: { mine: 2, till: 1, light: 1, grow: 5 } }) }],
              onEnd: [{ op: 'launch', at: 'self', up: 5, forward: 4, glide: 3 }, { op: 'nova', at: 'self', radius: 4.2, shape: 'sun', payload: hit(1.6, { knock: 2, world: { light: 2, mine: 2 } }) }] },
          ] },
      awaken: [aw('星位更阔，多踏几步', { k: 'area', mul: 1.25 }, { k: 'dur', mul: 1.4 }), aw('星落时迸出星屑，四下飞射', { k: 'split', count: 3, power: 0.25 })],
    }),
    relic: form('starbeetle', 'relic', {
      kind: 'compass', name: '周天·璇玑盘', desc: '盘面随夜空同转，指针不指南北，只指下一颗想落下来的星。', stats: { luck: 0.08, spi: 0.06 },
      passive: { desc: '击败敌人后，盘面会记下一颗星，立刻替你砸向附近的敌人。', procs: [{ on: 'kill', icd: 1, desc: '记星', ops: [{ op: 'proj', pattern: 'rain', count: 2, interval: 0.2, area: 3, speed: 32, radius: 1.3, dist: 26, homing: 0.4, shape: 'star', payload: hit(0.55, { gauge: 0.5, world: { mine: 1, light: 0.5 } }) }] }] },
      skill: {
        name: '摘斗坠星', desc: '在准星处圈定星位，圈中敌人尽被照出破绽、脚步沉滞；六颗流星次第坠下，三息之后北斗主星压顶而来，将圈内一切砸进地里。', life: '星雨是最豪迈的采矿法，主星一击可敲开巨矿；坠处会长出两块星砂坠石供你采掘，隐匿的宝匣也会在星光下现形。',
        element: 'light', tags: ['area', 'control', 'life'], cd: 19, cost: 34, cast: 0.3, anim: 'raise',
        ops: [
          { op: 'special', id: 'scan', at: 'aim', range: 18, radius: 6, dur: 6, shape: 'star', ops: [
            { op: 'nova', radius: 6, shape: 'ring', payload: hit(0, { gauge: 0.2, status: [st('slow', 3)], world: { reveal: 3, light: 2 } }) },
            { op: 'proj', delay: 0.5, pattern: 'rain', count: 6, interval: 0.35, area: 4.5, speed: 30, radius: 1.7, dist: 28, shape: 'star', payload: hit(0.85, { gauge: 0.5, knock: 1, world: { mine: 2, light: 1 } }) },
            { op: 'nova', delay: 3, radius: 5, shape: 'meteor', payload: hit(3.8, { gauge: 1.5, lift: 2, status: [st('stun', 1.2)], world: { mine: 5, till: 1.5, light: 3 } }) },
            { op: 'special', id: 'sprout', delay: 3.2, radius: 4, count: 2, arg: 'meteor_star' },
          ] },
        ],
      },
      awaken: [aw('多坠一颗流星，主星落地另有一重余震', { k: 'multi', add: 1 }), aw('星位更广，主星落时将敌人拽向正中', { k: 'area', mul: 1.2 }, { k: 'gravity', radius: 5, force: 3 })],
    }),
    armor: form('starbeetle', 'armor', {
      kind: 'shell', name: '负图·浑天甲', desc: '半透明的甲片里封着二十八宿，敲一敲，会有一两颗挪个位置。', stats: { def: 0.16, dmgTaken: -0.04 },
      passive: { desc: '受击时甲中星宿闪动，有 30% 几率令攻击者目眩。', procs: [{ on: 'hurt', chance: 0.3, icd: 3, desc: '星宿闪动', ops: [{ op: 'nova', at: 'target', radius: 1.6, shape: 'star', payload: hit(0.3, { gauge: 0.4, status: [st('blind', 1.6)] }) }] }] },
      skill: { name: '四象轮值', desc: '负起浑天星图，请四象依次轮值：玄武降水，为 8 米内友方凝出护盾；朱雀燃火，灼烧来敌；白虎挟风，撕开敌人护甲并助你暴击；青龙化木，缚敌于原地、为同伴疗伤。四象流转，水火风木接连相激，反应不绝。', life: '四象各司其职：玄武浇田，朱雀催炉，白虎割禾，青龙催苗照夜。站在院子正中放上一回，半日的杂活便都了了。',
          element: 'light', tags: ['guard', 'area', 'heal', 'buff', 'life'], cd: 16, cost: 24, anim: 'raise',
          ops: [
            { op: 'nova', at: 'self', element: 'water', radius: 5, shape: 'wave', payload: hit(0.6, { gauge: 0.7, status: [st('slow', 2)], world: { water: 0.3 } }) },
            { op: 'buff', who: 'allies', radius: 8, dur: 6, id: 'starbeetle_xuanwu', name: '玄武', shield: 1.4, status: [st('fortify', 5)] },
            { op: 'nova', at: 'self', delay: 1.5, element: 'fire', radius: 5, shape: 'bird', payload: hit(0.6, { gauge: 0.7, status: [st('burn', 4)], world: { heat: 3, light: 1 } }) },
            { op: 'nova', at: 'self', delay: 3, element: 'wind', radius: 5.5, shape: 'claw', payload: hit(0.8, { gauge: 0.7, status: [st('armorBreak', 5)], world: { reap: 2, gust: 1 } }) },
            { op: 'buff', who: 'self', delay: 3, dur: 6, id: 'starbeetle_baihu', name: '白虎', stats: { crit: 0.2 } },
            { op: 'nova', at: 'self', delay: 4.5, element: 'wood', radius: 6, shape: 'dragon', payload: hit(1, { gauge: 0.7, heal: 0.7, status: [st('root', 1.2)], world: { grow: 30, light: 3, water: 0.3, reveal: 1.5 } }) },
          ] },
      awaken: [aw('四象法域更阔，加持更久', { k: 'dur', mul: 1.3 }, { k: 'area', mul: 1.2 }), aw('四象来得更勤，护盾更厚：冷却 -15%，施放时另得一层护盾', { k: 'cdr', mul: 0.85 }, { k: 'guard', shield: 0.8 })],
    }),
  },
  rune: { id: 'starbeetle', name: '天坠', desc: '幻技命中时唤来 1 颗慢而重的大星砸落，造成该技 75% 威力，并附着光元素。', life: '采矿、伐木、收割处会再挨一记重星，星光还能让夜里的作物继续长；立于纹柱时，灵枢柱兼任照明，效率 +15%。', mods: [{ k: 'skyfall', count: 1, power: 0.75 }, { k: 'infuse', element: 'light', gauge: 0.6 }] },
  ult: {
    name: '真身·北辰负图', desc: '背负整片夜空的巨甲降世，头顶星图缓缓旋转，走到哪亮到哪。普攻以独角掘地，掀起星砂浪；期间每个幻技都会引一颗星辰坠下。', dur: 13, stats: { def: 0.4, atk: 0.2, dmgTaken: -0.15 },
    start: [{ op: 'nova', at: 'self', radius: 9, shape: 'sun', payload: hit(2, { status: [st('blind', 3)], world: { light: 5, reveal: 4 } }) }, { op: 'proj', at: 'self', delay: 0.4, pattern: 'rain', count: 9, interval: 0.15, area: 8, speed: 30, radius: 1.8, dist: 28, shape: 'star', payload: hit(0.9, { gauge: 0.6, world: { mine: 2, light: 1 } }) }],
    basic: [{ op: 'melee', reach: 4, angle: 1.6, shape: 'star', payload: hit(0.8, { gauge: 0.5, lift: 1.5, world: { mine: 3, chop: 2, till: 1, light: 1 } }) }, { op: 'proj', at: 'self', count: 3, spread: 0.4, speed: 24, radius: 0.4, dist: 14, shape: 'star', payload: hit(0.16, { gauge: 0.15, world: { mine: 0.5, light: 0.5 } }) }], basicInterval: 0.65,
    mods: [{ k: 'skyfall', count: 1, power: 0.55 }, { k: 'area', mul: 1.15 }],
  },
  attacks: [
    { id: 'gore', name: '独角掘进', range: 7, cd: 4, windup: 0.7, tele: { kind: 'line', size: 7, at: 'self' }, ops: [{ op: 'dash', dist: 7, time: 0.4, width: 1.5, shape: 'star', payload: hit(1.2, { knock: 3, lift: 1.5 }) }] },
    { id: 'fallstar', name: '引星三落', min: 4, range: 20, cd: 9, windup: 1, tele: { kind: 'circle', size: 3.6, at: 'target' }, ops: [{ op: 'proj', at: 'aim', range: 22, pattern: 'rain', count: 3, interval: 0.3, area: 2.4, speed: 28, radius: 1.6, dist: 26, shape: 'star', payload: hit(0.8, { gauge: 0.5 }) }] },
    { id: 'glare', name: '开鞘强光', range: 5, cd: 11, windup: 0.9, tele: { kind: 'circle', size: 5, at: 'self' }, ops: [{ op: 'nova', at: 'self', radius: 5, shape: 'sun', payload: hit(0.9, { status: [st('blind', 2)] }) }] },
  ],
  companion: { role: 'guard', aura: { def: 0.08, luck: 0.05 }, desc: '慢吞吞地走在你前头，用星图一样的背壳替你挡下冷箭，偶尔引一颗星砸过去还礼。' },
  work: { light: 4, mine: 2 },
  ranch: { product: 'stardust', every: 420, feed: ['mineral', 'spirit'], likes: ['crystal', 'glass'] },
  temper: 'territorial', active: 'night', capture: { base: 0.2, hint: '夜里它会爬上最高的浮岛看星。硬碰硬不划算，先破甲，再趁它翻身时结契。' },
  drops: [{ item: 'stardust', n: [1, 3], chance: 0.8 }, { item: 'shell', n: [1, 2], chance: 1 }, { item: 'crystal', n: [1, 1], chance: 0.3 }],
};

const pinwheel: SpeciesDef = {
  id: 'pinwheel', no: 29, name: '风车灵', title: '因风而笑', element: 'wind', element2: 'wood', family: 'plant', rarity: 1, world: 'sky',
  desc: '小孩插在坟头、田头、桥头的纸风车，听够了一百年的风，便有了灵。它不会说话，转得快就是高兴，停下来就是想你了。',
  base: { hp: 90, atk: 98, def: 86, spi: 126, spd: 4.2 },
  body: { plan: 'pinwheel', size: 1.25, colors: { main: '#ff9fb5', belly: '#fdf3d8', accent: '#3fae86', glow: '#bff7d8', eye: '#4a2f2a' }, prop: { head: 1.3, body: 0.8, wings: 1.2 }, features: ['back:flowers', 'tail:ribbon', 'aura:petals', 'mark:swirl'] },
  signature: 'relic',
  forms: {
    weapon: form('pinwheel', 'weapon', {
      kind: 'ring', name: '草编·回风轮', desc: '四片彩叶扎成的飞轮，掷出去总会自己找路回家。', stats: { harvest: 0.15, crit: 0.04 },
      passive: { desc: '普攻有 20% 几率甩出一片旋叶，绕一圈后飞回。', procs: [{ on: 'basic', chance: 0.2, icd: 1.2, desc: '旋叶', ops: [{ op: 'proj', at: 'self', count: 1, speed: 18, radius: 0.5, dist: 9, pierce: 5, boomerang: true, shape: 'leaf', element: 'wood', payload: hit(0.28, { element: 'wood', gauge: 0.3, world: { reap: 1, chop: 0.8 } }) }] }] },
      skill: {
        name: '纸鸢回轮', desc: '掷出一对连着看不见的风线的飞轮，切开沿途敌人后折返；同时准星处钉下一枚悬空急转的主轮，将靠近者绞住片刻，再随线收回。', life: '一去一回等于两遍镰刀：整垄庄稼、草药、灌木齐根收下，树也能锯掉一圈；折返的风会把收成捎回来。',
        element: 'wind', tags: ['proj', 'area', 'life'], cd: 8, cost: 16, anim: 'throw',
        ops: [
          { op: 'proj', count: 2, spread: 0.45, speed: 20, radius: 0.65, dist: 13, pierce: 10, boomerang: true, shape: 'ring', payload: hit(0.66, { gauge: 0.5, world: { reap: 1.6, chop: 1.4, gust: 1 } }) },
          { op: 'zone', at: 'aim', range: 12, delay: 0.35, radius: 2.3, dur: 1.8, tick: 0.3, pull: 0.5, shape: 'ring', payload: hit(0.26, { gauge: 0.25, status: [st('slow', 0.6)], world: { reap: 0.8, chop: 0.8, gust: 0.5 } }) },
        ],
      },
      awaken: [aw('飞轮成四，主轮两侧再添两枚小轮', { k: 'multi', add: 2 }), aw('主轮绞得更久，锯齿更利', { k: 'dur', mul: 1.4 }, { k: 'power', mul: 1.2 })],
    }),
    wing: form('pinwheel', 'wing', {
      kind: 'leaf', name: '旋叶·竹蜻蜓', desc: '头顶一支削得极薄的竹蜻蜓，搓一搓手心，人就上去了。', stats: { stamina: 0.15, farm: 0.06 },
      passive: { desc: '收获作物时脚下生风，脚步轻快 4 秒。', procs: [{ on: 'harvest', icd: 3, desc: '丰收步', ops: [{ op: 'buff', who: 'self', dur: 4, name: '丰收步', stats: { move: 0.2, stamina: 0.2 }, status: [st('haste', 4)] }] }] },
      skill: {
        name: '扶摇散种', desc: '竹蜻蜓飞转，人直直拔起十余米，久久滞空；脚下涌起的旋风把敌人卷得离地打转，漫天飞籽随后洒落，扎进皮肉便生根。', life: '升空时会把背包里的种子撒进下方已开垦的空地，飞籽落处还能催长作物。站在田中央飞一次，一季的种就播完了。',
        element: 'wind', tags: ['move', 'area', 'life'], cd: 14, cost: 22, anim: 'spin',
        ops: [
          { op: 'launch', up: 12, glide: 9 },
          { op: 'zone', at: 'self', radius: 4.2, dur: 2.5, tick: 0.5, pull: 0.6, shape: 'tornado', payload: hit(0.36, { gauge: 0.3, lift: 1.6, world: { gust: 1, reap: 0.8 } }) },
          { op: 'special', id: 'sow', at: 'self', radius: 7 },
          { op: 'proj', at: 'self', delay: 1.1, pattern: 'rain', count: 10, interval: 0.08, area: 6, speed: 18, radius: 1.2, dist: 22, element: 'wood', shape: 'seed', payload: hit(0.3, { element: 'wood', gauge: 0.4, status: [st('root', 0.8)], world: { grow: 18 } }) },
        ],
      },
      awaken: [aw('旋风经久不散，滞空更长', { k: 'dur', mul: 1.5 }), aw('飞籽扎根更深，催长浇苗倍加见效', { k: 'world', mul: 1.8 }, { k: 'power', mul: 1.25 })],
    }),
    relic: form('pinwheel', 'relic', {
      kind: 'totem', name: '八风·转轮柱', desc: '柱顶九色风车从不停歇，插在哪里，哪里就成了风口。', stats: { cdr: 0.05, harvest: 0.08 },
      passive: { desc: '施放幻技时有 25% 几率在原地插下一支小风车，替你射上几箭。', procs: [{ on: 'cast', chance: 0.25, icd: 6, desc: '随手插风车', ops: [{ op: 'summon', at: 'self', kind: 'totem', count: 1, dur: 5, interval: 1, reach: 10, scale: 0.5, shape: 'totem', ops: [{ op: 'proj', count: 1, speed: 24, radius: 0.3, dist: 12, homing: 0.3, shape: 'needle', payload: hit(0.24, { gauge: 0.25, world: { reap: 0.6 } }) }] }] }] },
      skill: {
        name: '八风来朝', desc: '立下两座风车图腾，12 秒内一面朝最近之敌连吹三支风矢，一面以旋风护住周围，把闯近者推开。', life: '图腾就是两名不歇脚的农夫：自动收割四周成熟作物、草药，并把掉落吹拢；转动的风车也能带动附近机括，风铃塔一吹即响。',
        element: 'wind', tags: ['summon', 'proj', 'life'], cd: 16, cost: 26, anim: 'smash',
        ops: [{
          op: 'summon', at: 'aim', range: 10, kind: 'totem', count: 2, dur: 12, interval: 1, reach: 11, shape: 'totem',
          ops: [
            { op: 'proj', count: 3, spread: 0.2, speed: 24, radius: 0.35, dist: 14, homing: 0.12, shape: 'needle', payload: hit(0.1, { gauge: 0.2, knock: 0.3, world: { reap: 0.8 } }) },
            { op: 'nova', radius: 5, shape: 'tornado', payload: hit(0.07, { gauge: 0.1, knock: 0.8, world: { reap: 1, gust: 2, charge: 0.6 } }) },
          ],
        }],
      },
      awaken: [aw('再立一座风车', { k: 'multi', add: 1 }), aw('风车转得更久，风矢追着人跑', { k: 'dur', mul: 1.35 }, { k: 'homing', v: 0.5 })],
    }),
    armor: form('pinwheel', 'armor', {
      kind: 'bark', name: '麦秆·风篱蓑', desc: '麦秆编的蓑衣，袖口别着一圈小风车。稻草人见了都要叫声前辈。', stats: { def: 0.07, farm: 0.12, regen: 0.003 },
      passive: { desc: '受击时袖口风车急转，有 25% 几率把人推开。', procs: [{ on: 'hurt', chance: 0.25, icd: 2, desc: '急转', ops: [{ op: 'nova', at: 'self', radius: 3, shape: 'tornado', payload: hit(0.3, { gauge: 0.4, knock: 4 }) }] }] },
      skill: {
        name: '插篱成风', desc: '在身前插下一道八米长的风篱，敌人与弹幕皆不得过，硬闯者被刮伤推回；篱后生出一片和风地，持续治疗站在其中的同伴，你也得一层护盾。', life: '风篱能把野兽拦在田外；和风地持续催长作物、修补破损的墙屋。收成前扎一道，睡觉也踏实。',
        element: 'wood', tags: ['guard', 'terrain', 'heal', 'life'], cd: 15, cost: 24, anim: 'raise',
        ops: [
          { op: 'wall', at: 'aim', range: 4, length: 8, height: 3, dur: 9, shape: 'vine', payload: hit(1.2, { gauge: 0.4, knock: 4 }) },
          { op: 'zone', at: 'self', radius: 5, dur: 9, tick: 1, shape: 'petal', payload: hit(0.4, { gauge: 0.2, heal: 0.26, world: { grow: 10, mend: 1.2, gust: 0.5 } }) },
          { op: 'buff', who: 'self', dur: 9, id: 'strawcloak', name: '风篱', stats: { dmgTaken: -0.12 }, shield: 1.3 },
        ],
      },
      awaken: [aw('风篱立得更久，风地更宽', { k: 'dur', mul: 1.3 }, { k: 'area', mul: 1.25 }), aw('背后也插一道篱', { k: 'mirror', power: 0.8 })],
    }),
  },
  rune: { id: 'pinwheel', name: '图腾', desc: '施放处插下一支小风车，6 秒内每 2 秒替你把该幻技再放一次，威力 28%。', life: '浇水就有小风车接着浇，采矿就有小风车接着采；立于纹柱时，灵枢柱的作用持续时间 +30%。', mods: [{ k: 'totem', dur: 6, interval: 2, power: 0.28 }] },
  ult: {
    name: '真身·大风车', desc: '化作一座三层楼高的彩叶风车，风从八方来。左键甩出回旋巨叶；四角同时立起图腾，期间每个幻技落点都会留下一支风车接力。', dur: 13, stats: { atk: 0.2, spi: 0.25, cdr: 0.12, move: 0.1 },
    start: [{ op: 'nova', at: 'self', radius: 9, shape: 'tornado', payload: hit(1.8, { knock: 6, world: { reap: 3, gust: 4 } }) }, { op: 'summon', at: 'self', kind: 'totem', count: 4, dur: 12, interval: 1, reach: 12, shape: 'totem', ops: [{ op: 'proj', count: 2, spread: 0.2, speed: 24, radius: 0.35, dist: 14, homing: 0.3, shape: 'needle', payload: hit(0.14, { gauge: 0.2, world: { reap: 1, gust: 0.5 } }) }] }],
    basic: [{ op: 'proj', at: 'self', count: 1, speed: 19, radius: 1.2, dist: 11, pierce: 12, boomerang: true, shape: 'leaf', payload: hit(0.52, { gauge: 0.35, world: { reap: 2, chop: 2, gust: 1 } }) }], basicInterval: 0.55,
    mods: [{ k: 'totem', dur: 5, interval: 2, power: 0.25 }],
  },
  attacks: [
    { id: 'spin', name: '急转拍打', range: 3, cd: 3, windup: 0.5, tele: { kind: 'circle', size: 3, at: 'self' }, ops: [{ op: 'melee', reach: 3, angle: 6.28, hits: 2, interval: 0.2, shape: 'leaf', payload: hit(0.5, { gauge: 0.4, knock: 1.5 }) }] },
    { id: 'seedring', name: '八方飞籽', range: 12, cd: 6, windup: 0.7, tele: { kind: 'circle', size: 4, at: 'self' }, ops: [{ op: 'proj', pattern: 'ring', count: 8, speed: 12, radius: 0.35, dist: 13, shape: 'seed', payload: hit(0.6, { element: 'wood', gauge: 0.4 }) }] },
    { id: 'gustline', name: '过堂风', min: 4, range: 14, cd: 7, windup: 0.7, tele: { kind: 'line', size: 14, at: 'self' }, ops: [{ op: 'proj', count: 1, speed: 14, radius: 1.2, dist: 15, pierce: 5, shape: 'wave', payload: hit(0.8, { knock: 5 }) }] },
  ],
  companion: { role: 'gather', aura: { harvest: 0.1, farm: 0.05 }, desc: '一蹦一蹦跟在后头，看见熟了的庄稼就忍不住转过去收，风里全是它的笑声。' },
  work: { reap: 4, power: 2 },
  ranch: { product: 'cloudsilk', every: 320, feed: ['grass', 'spirit'], likes: ['dewdrop', 'honey'] },
  temper: 'neutral', active: 'day', capture: { base: 0.38, hint: '风一停它就发呆。绕到下风口，或者陪它转几圈，花蜜尤其管用。' },
  drops: [{ item: 'fiber', n: [2, 4], chance: 1 }, { item: 'cloudsilk', n: [1, 1], chance: 0.35 }, { item: 'windstone', n: [1, 2], chance: 0.3 }],
};

const skyqilin: SpeciesDef = {
  id: 'skyqilin', no: 30, name: '九霄雷麒', title: '天浮界主', element: 'thunder', element2: 'wind', family: 'beast', rarity: 4, world: 'sky', boss: true,
  desc: '天浮诸岛本是一整块大地，是它与雷劫斗了九日九夜，才碎成今日模样。它从不为此道歉，只是夜夜巡天，把走散的岛一座座赶回原处。能让它低头的人，须先敢抬头看它。',
  base: { hp: 130, atk: 140, def: 105, spi: 125, spd: 7 },
  body: { plan: 'quad', size: 5, colors: { main: '#2c5aa6', belly: '#e6eefc', accent: '#f2c14e', glow: '#9fd0ff', eye: '#fff6b0' }, prop: { legs: 1.25, neck: 1.2, tail: 1.3, head: 1.05 }, features: ['horns:qilin', 'mane:lightning', 'tail:cloud', 'face:whiskers', 'mark:rune', 'aura:sparks'] },
  signature: 'weapon',
  forms: {
    weapon: form('skyqilin', 'weapon', {
      kind: 'spear', name: '奔霆·九霄戟', desc: '麟角为锋，雷霆为杆。握住它的一刻，风停了，像是在等你先动。', stats: { atk: 0.08, crit: 0.06, dmg_thunder: 0.1 },
      passive: { desc: '暴击时戟尖引动天雷，自上而下贯穿目标。', procs: [{ on: 'crit', icd: 0.9, desc: '戟引天雷', ops: [{ op: 'nova', at: 'target', delay: 0.2, radius: 1.9, shape: 'bolt', payload: hit(0.55, { gauge: 0.5, world: { charge: 1.5, mine: 1 } }) }] }] },
      skill: {
        name: '踏雷巡天', desc: '化身一道不讲理的雷：向前贯穿、折身倒掠、再度贯穿，三度透敌而过，全程无敌并留下雷痕；末了踏空而起，召九霄正雷劈落在脚下，震晕一片。', life: '第一步便是十米开外，来去只在眨眼，断桥浅涧不在话下；雷痕所经机括尽数充满，收尾的正雷可一击劈碎大片矿脉。',
        element: 'thunder', tags: ['move', 'melee', 'area'], cd: 13, cost: 34, cast: 0.1, anim: 'dash',
        ops: [
          { op: 'dash', dist: 10, time: 0.14, width: 1.8, dir: 'aim', invuln: true, shape: 'bolt', payload: hit(0.7, { gauge: 0.5, status: [st('shock', 3)], world: { charge: 2, mine: 1.5 } }) },
          { op: 'dash', delay: 0.28, dist: 9, time: 0.12, width: 1.8, dir: 'back', invuln: true, shape: 'bolt', payload: hit(0.7, { gauge: 0.5, world: { charge: 2, mine: 1.5 } }) },
          {
            op: 'dash', delay: 0.54, dist: 7, time: 0.12, width: 2, dir: 'aim', invuln: true, shape: 'bolt', payload: hit(0.75, { gauge: 0.5, world: { charge: 2, mine: 1.5 } }), trail: { radius: 1.4, dur: 3, tick: 0.5, payload: hit(0.08, { gauge: 0.2, status: [st('shock', 1)], world: { charge: 0.5 } }) },
            onEnd: [
              { op: 'launch', up: 5, glide: 2 },
              { op: 'nova', delay: 0.45, radius: 5.6, shape: 'bolt', payload: hit(2.1, { gauge: 1.2, lift: 2.5, status: [st('stun', 1.2)], world: { charge: 6, mine: 4, chop: 2 } }) },
            ],
          },
        ],
      },
      awaken: [aw('正雷暴烈，暴击率与暴击伤害大增', { k: 'crit', rate: 0.15, dmg: 0.4 }), aw('命中之处另落两道余雷，并有 20% 几率即刻再巡', { k: 'skyfall', count: 2, power: 0.25 }, { k: 'refund', chance: 0.2 })],
    }),
    wing: form('skyqilin', 'wing', {
      kind: 'jet', name: '踏霆·风雷引', desc: '足底生出两团紫电云靴，每一步都像踩在鼓面上。', stats: { move: 0.1, stamina: 0.2 },
      passive: { desc: '每次触发元素反应都会蹬出一股雷风，脚程与灵力回复提升 4 秒。', procs: [{ on: 'reaction', icd: 3, desc: '风雷相激', ops: [{ op: 'buff', who: 'self', dur: 4, name: '风雷相激', stats: { move: 0.15, spRegen: 0.3 } }] }] },
      skill: {
        name: '步步生霆', desc: '震地腾空。此后 8 秒每次闪避都化作一记踏空雷步：脚下凭空凝出雷云，将你再托高一截，同时向下劈开一圈惊雷。', life: '连踏数步便能登天——从地面一路走上浮岛、崖顶、塔尖。留下的雷云可供片刻落脚，踏过之处机括生辉。',
        element: 'thunder', tags: ['move', 'area', 'terrain', 'buff'], cd: 17, cost: 28, anim: 'leap',
        ops: [
          { op: 'nova', at: 'self', radius: 4.2, shape: 'bolt', payload: hit(2, { knock: 3, world: { charge: 2, mine: 1 } }) },
          { op: 'launch', up: 6.5, forward: 2, glide: 8 },
          { op: 'buff', who: 'self', dur: 8, id: 'thunderstep', name: '踏霆', stats: { move: 0.25, stamina: 0.5 }, status: [st('feather', 8)], procs: [{ on: 'dash', icd: 0.35, desc: '踏空雷步', ops: [
            { op: 'platform', at: 'self', kind: 'cloud', radius: 1.7, dur: 5 },
            { op: 'proj', at: 'self', pattern: 'rain', count: 1, area: 2, speed: 45, radius: 2.8, dist: 12, shape: 'bolt', payload: hit(1.15, { gauge: 0.7, status: [st('shock', 2)], world: { charge: 1.5, mine: 1 } }) },
            { op: 'launch', up: 5, forward: 3 },
          ] }] },
        ],
      },
      awaken: [aw('踏霆之势更久', { k: 'dur', mul: 1.35 }), aw('起势时风随雷动，聚拢脚下之敌并附着风元素', { k: 'infuse', element: 'wind', gauge: 0.8 }, { k: 'knock', v: -3 })],
    }),
    relic: form('skyqilin', 'relic', {
      kind: 'seal', name: '敕令·紫霄印', desc: '印文只有一个“雷”字，按下去时，天上会有人答应。', stats: { spi: 0.08, reaction: 0.12 },
      passive: { desc: '雷印随身：命中敌人时有 10% 几率盖下一枚敕印，片刻后自爆。', procs: [{ on: 'hit', chance: 0.1, icd: 1.5, desc: '敕印', ops: [{ op: 'nova', at: 'target', delay: 0.9, radius: 2.2, shape: 'ring', payload: hit(0.6, { gauge: 0.6, status: [st('stun', 0.4)], world: { charge: 1 } }) }] }] },
      skill: {
        name: '敕令雷池', desc: '印落天惊，当场招来一场雷暴；准星处圈出一座七米雷池，8 秒内落雷不绝，池中敌人麻痹难行。时辰一到，满池雷浆一齐引爆。', life: '改天换地：雷雨持续近一分钟，替全界田地浇水、给机巧供能；池中落雷兼能碎矿、电鱼，是一等一的“天时”。',
        element: 'thunder', tags: ['zone', 'area', 'control', 'life'], cd: 28, cost: 40, cast: 0.4, anim: 'smash',
        ops: [
          { op: 'special', id: 'weather', arg: 'storm', dur: 50 },
          { op: 'zone', at: 'aim', range: 16, radius: 7, dur: 8, tick: 0.8, shape: 'bolt', payload: hit(0.2, { gauge: 0, status: [st('shock', 1.5), st('slow', 1)], world: { charge: 1.5, water: 0.06, mine: 0.4 } }),
            onTick: [{ op: 'proj', pattern: 'rain', count: 2, interval: 0.2, area: 6, speed: 45, radius: 1.9, dist: 30, shape: 'bolt', payload: hit(0.45, { gauge: 0.6, world: { charge: 1.5, mine: 1.5, reap: 0.8 } }) }],
            onEnd: [{ op: 'nova', radius: 7.5, shape: 'bolt', payload: hit(3.2, { gauge: 1.5, lift: 3, status: [st('stun', 1.2)], world: { charge: 5, mine: 3 } }) }],
          },
        ],
      },
      awaken: [aw('雷池之侧再开一眼副池，引爆亦多一重', { k: 'multi', add: 1 }), aw('雷池更广更久', { k: 'area', mul: 1.2 }, { k: 'dur', mul: 1.25 })],
    }),
    armor: form('skyqilin', 'armor', {
      kind: 'plate', name: '麟甲·镇岳铠', desc: '一片麟甲重三钱，一身麟甲轻如无物。龙见了要让路，雷见了要绕行。', stats: { def: 0.12, hp: 0.08, res_thunder: 0.3 },
      passive: { desc: '被击中时天威示警，攻击者有 30% 几率陷入恐惧。', procs: [{ on: 'hurt', chance: 0.3, icd: 4, desc: '示警', ops: [{ op: 'nova', at: 'target', radius: 1.5, shape: 'bolt', payload: hit(0.45, { status: [st('fear', 1.2)] }) }] }] },
      skill: {
        name: '麟威天仪', desc: '麒麟法相于身后一现，九米内敌人肝胆俱裂、四散奔逃；7 秒内你巍然难撼，谁敢出手，天雷便落在谁头上。队友沐其祥瑞，暴击与机缘俱增。', life: '仁兽之气：敌意虽惧，野兽却会生出亲近之心，更易结契；祥瑞期间全队采收更易得珍品，机括亦应声而亮。',
        element: 'thunder', tags: ['guard', 'buff', 'control', 'life'], cd: 20, cost: 30, anim: 'raise',
        ops: [
          { op: 'nova', at: 'self', radius: 9, shape: 'dragon', payload: hit(2.4, { gauge: 0.8, knock: 2, status: [st('fear', 2.2)], world: { lure: 6, charge: 3 } }) },
          { op: 'buff', who: 'self', dur: 7, id: 'qilinmight', name: '麟威', stats: { dmgTaken: -0.25 }, shield: 2.4, status: [st('fortify', 7)], procs: [{ on: 'hurt', icd: 0.6, desc: '天威不可犯', ops: [{ op: 'nova', at: 'target', delay: 0.15, radius: 2.2, shape: 'bolt', payload: hit(1, { gauge: 0.7, status: [st('stun', 0.5)] }) }] }] },
          { op: 'buff', who: 'allies', radius: 14, dur: 12, id: 'qilinbless', name: '祥瑞', stats: { crit: 0.1, luck: 0.2, capture: 0.06 } },
        ],
      },
      awaken: [aw('天威所至，敌人护甲崩裂', { k: 'status', s: st('armorBreak', 6, 1) }), aw('法相久驻，威势更盛', { k: 'dur', mul: 1.35 }, { k: 'power', mul: 1.3 })],
    }),
  },
  rune: { id: 'skyqilin', name: '天罚', desc: '幻技暴击率 +14%、暴击伤害 +25%；每次暴击都会引下一道天雷，造成 60% 的雷属性伤害。', life: '雷意入手，采掘、伐木、浇灌等一切生活作用提高 25%，并附带充能；追猎野兽时落下的天雷还会顺带劈碎旁边的矿石；立于纹柱时，灵枢柱效率 +45%、作用量 +25%。', mods: [{ k: 'crit', rate: 0.14, dmg: 0.25 }, { k: 'world', mul: 1.25, add: { charge: 0.6 } }, { k: 'proc', proc: { on: 'crit', icd: 0.45, desc: '天罚', ops: [{ op: 'nova', at: 'target', delay: 0.15, radius: 2.2, element: 'thunder', shape: 'bolt', payload: hit(0.6, { element: 'thunder', gauge: 0.6, world: { mine: 1.5, charge: 1.5 } }) }] } }] },
  ult: {
    name: '真身·九霄雷麒', desc: '麒麟真身踏破云层，四蹄生雷，鬃毛化作长电。左键连环踏击，每一蹄都有惊雷相随；期间幻技兼具风雷二象，命中处更有天雷追落。', dur: 14, stats: { atk: 0.35, move: 0.35, crit: 0.12, dmgTaken: -0.12 },
    start: [{ op: 'special', id: 'weather', arg: 'storm', dur: 30 }, { op: 'nova', at: 'self', radius: 10, shape: 'bolt', payload: hit(3.4, { gauge: 1.5, lift: 3, status: [st('stun', 1.5)], world: { charge: 6, mine: 3 } }) }, { op: 'launch', up: 5, glide: 4 }],
    basic: [{ op: 'melee', reach: 4.6, angle: 2, shape: 'bolt', payload: hit(0.75, { gauge: 0.4, knock: 1, world: { mine: 3, chop: 2, charge: 1.5 } }) }, { op: 'nova', at: 'aim', range: 7, delay: 0.15, radius: 2.4, shape: 'bolt', payload: hit(0.42, { gauge: 0.3, world: { charge: 1, mine: 1 } }) }], basicInterval: 0.48,
    mods: [{ k: 'infuse', element: 'wind', gauge: 0.5 }, { k: 'skyfall', count: 1, power: 0.4 }],
  },
  attacks: [
    { id: 'hornrush', name: '奔霆角突', range: 16, cd: 6, windup: 0.9, weight: 3, tele: { kind: 'line', size: 15, at: 'self' }, ops: [{ op: 'dash', dist: 15, time: 0.5, width: 3, shape: 'bolt', payload: hit(1.9, { knock: 7, status: [st('shock', 3)] }), trail: { radius: 1.8, dur: 3, tick: 0.75, payload: hit(0.25, { gauge: 0.3 }) } }] },
    { id: 'stomp', name: '踏岳惊雷', range: 8, cd: 7, windup: 1.1, weight: 3, tele: { kind: 'circle', size: 8, at: 'self' }, ops: [{ op: 'nova', at: 'self', radius: 8, shape: 'bolt', payload: hit(2.1, { lift: 2, knock: 5, status: [st('stun', 0.7)] }) }] },
    { id: 'chasebolts', name: '追魂落雷', min: 5, range: 34, cd: 8, windup: 0.8, weight: 2, tele: { kind: 'circle', size: 6, at: 'target' }, ops: [{ op: 'proj', at: 'aim', range: 36, pattern: 'rain', count: 8, interval: 0.25, area: 5.5, speed: 45, radius: 1.8, dist: 32, shape: 'bolt', payload: hit(1, { gauge: 0.6, status: [st('shock', 2)] }) }] },
    { id: 'galering', name: '风雷双轮', range: 26, cd: 10, windup: 0.8, weight: 2, element: 'wind', tele: { kind: 'circle', size: 5, at: 'self' }, ops: [{ op: 'proj', pattern: 'ring', count: 12, speed: 10, radius: 0.6, dist: 26, element: 'wind', shape: 'blade', payload: hit(0.9, { element: 'wind', gauge: 0.5, knock: 3 }) }, { op: 'proj', delay: 0.9, pattern: 'ring', count: 16, speed: 13, radius: 0.5, dist: 26, shape: 'spark', payload: hit(0.8, { gauge: 0.5 }) }] },
    { id: 'heralds', name: '雷使应召', range: 30, cd: 28, windup: 1.2, phase: 2, weight: 1.5, tele: { kind: 'none', size: 0 }, ops: [{ op: 'summon', at: 'self', kind: 'beast', species: 'thunderlark', count: 3, dur: 18, hp: 0.03, interval: 1.8, reach: 14, scale: 1.4, ops: [{ op: 'proj', count: 1, speed: 16, radius: 0.4, dist: 18, homing: 0.25, shape: 'feather', payload: hit(0.4, { gauge: 0.4 }) }] }] },
    { id: 'tristep', name: '连霆三闪', range: 24, cd: 12, windup: 0.9, phase: 2, weight: 2.5, tele: { kind: 'line', size: 12, at: 'self' }, ops: [
      { op: 'dash', dist: 12, time: 0.2, width: 2.6, dir: 'aim', shape: 'bolt', payload: hit(1.3, { gauge: 0.6 }) }, { op: 'dash', delay: 0.6, dist: 12, time: 0.2, width: 2.6, dir: 'back', shape: 'bolt', payload: hit(1.3, { gauge: 0.6 }) },
      { op: 'dash', delay: 1.2, dist: 12, time: 0.2, width: 2.6, dir: 'aim', shape: 'bolt', payload: hit(1.3, { gauge: 0.6 }) }, { op: 'nova', at: 'self', delay: 1.9, radius: 5.5, shape: 'bolt', payload: hit(1.8, { lift: 2 }) },
    ] },
    { id: 'tribulation', name: '九霄雷劫', range: 34, cd: 24, windup: 2.4, phase: 3, weight: 3, tele: { kind: 'circle', size: 22, at: 'self' }, ops: [
      { op: 'proj', pattern: 'ring', count: 9, speed: 15, radius: 0.4, dist: 15, shape: 'bolt', payload: hit(0.6, { gauge: 0.4 }), onEnd: [{ op: 'nova', radius: 6.5, shape: 'bolt', payload: hit(2.6, { gauge: 1, status: [st('stun', 0.8)] }) }] },
      { op: 'zone', at: 'self', delay: 1.6, radius: 6, dur: 4, tick: 0.8, shape: 'bolt', payload: hit(0.5, { gauge: 0.3 }) },
    ] },
  ],
  companion: { role: 'assault', aura: { dmg_thunder: 0.12, crit: 0.06, move: 0.05 }, desc: '缩成骏马大小与你并辔而行，敌人尚未看清，它已从对面折返。风雷为仪仗，全队脚下生风。' },
  work: { power: 5, haul: 2, guard: 3 },
  ranch: { product: 'thunderjade', every: 360, feed: ['spirit', 'mineral'], likes: ['stardust', 'skyfruit'] },
  temper: 'territorial', active: 'any', capture: { base: 0.08, hint: '战至其力竭俯首，方可结契。雷劫初落时莫往外逃，贴在它身下反是生门，劫声一过立刻抽身；它身上的风最怕冰系。' },
  drops: [{ item: 'thunderjade', n: [4, 7], chance: 1 }, { item: 'skyore', n: [5, 9], chance: 1 }, { item: 'stardust', n: [3, 5], chance: 0.8 }, { item: 'cloudsilk', n: [3, 5], chance: 0.8 }],
};

export const SPECIES_C2: SpeciesDef[] = [starbeetle, pinwheel, skyqilin];
