/** C 组 · 幽冥界（下）与饕餮腹渊：幽荧菇 / 镜魇 / 界主·九幽烛狐 / 虚空螳 */
import { ELEMENTS, type FxShape, type Payload, type SkillOp, type SpeciesDef, type StatusApply, type Element } from '../../types';
import { aw, form, hit, st } from './dsl';

const lanternfungus: SpeciesDef = {
  id: 'lanternfungus', no: 34, name: '幽荧菇', title: '腐土生灯', element: 'wood', element2: 'shadow', family: 'plant', rarity: 1, world: 'shade',
  desc: '长在别人的尽头，替他们亮着。菌盖下的荧光会随呼吸明灭，若你坐下来陪它一会儿，它便以为你也是一朵菇，悄悄往你肩上靠。',
  base: { hp: 122, atk: 80, def: 90, spi: 108, spd: 3 },
  body: { plan: 'mushroom', size: 1, colors: { main: '#2f8088', belly: '#dcf0d4', accent: '#8a5ad6', glow: '#6dffb8', eye: '#f4ffd0' }, prop: { head: 1.4, body: 0.95, plump: 1.2, legs: 0.6 }, features: ['back:mushroom', 'mark:spots', 'aura:dust', 'lamp'] },
  signature: 'relic',
  forms: {
    weapon: form('lanternfungus', 'weapon', {
      kind: 'staff', name: '千褶·菌轮杖', desc: '杖头是一朵永远开不败的荧菇，敲一下地，附近的菇会一齐抬头。', stats: { spi: 0.06, farm: 0.1 },
      passive: { desc: '普攻有 18% 几率把孢子种进敌人体内，两息后破体而出。', procs: [{ on: 'basic', chance: 0.18, icd: 1.5, desc: '寄生', ops: [{ op: 'nova', at: 'target', delay: 1.6, radius: 2, shape: 'mushroom', payload: hit(0.45, { gauge: 0.5, status: [st('poison', 4, 1)], world: { grow: 10 } }) }] }] },
      skill: {
        name: '滚地马勃', desc: '抡杖抛出三颗圆滚滚的马勃，一路蹦跳三回，滚过之处拖下一道毒孢；撞上谁便“噗”地喷他一脸，弹开接着滚，蹦够了才彻底炸开，熏倒周围一片。', life: '马勃喷出的孢粉是现成的菌肥，滚过田垄处处催长；炸开的劲道还能震断灌木与小树。',
        element: 'wood', tags: ['proj', 'area', 'life'], cd: 9, cost: 18, anim: 'throw',
        ops: [{
          op: 'proj', count: 3, spread: 0.55, speed: 14, radius: 0.5, dist: 26, gravity: 16, bounce: 3, pierce: 3, shape: 'mushroom', payload: hit(0.4, { gauge: 0.35, world: { chop: 1, grow: 8 } }),
          trail: { radius: 1.3, dur: 2.5, tick: 0.5, payload: hit(0.05, { gauge: 0.15, status: [st('poison', 3, 1, 0.2)], world: { grow: 4 } }) },
          onHit: [{ op: 'nova', radius: 2.3, shape: 'spore', payload: hit(0.22, { gauge: 0.3, status: [st('poison', 4, 1, 0.4)], world: { grow: 12 } }) }],
          onEnd: [{ op: 'nova', radius: 3, shape: 'spore', payload: hit(0.55, { gauge: 0.6, knock: 2, status: [st('poison', 5, 1, 0.4), st('slow', 1.5)], world: { grow: 18, chop: 1.5 } }) }],
        }],
      },
      awaken: [aw('多抛两颗马勃', { k: 'multi', add: 2 }), aw('蹦得更久，炸得更大', { k: 'bounce', add: 2 }, { k: 'area', mul: 1.25 })],
    }),
    wing: form('lanternfungus', 'wing', {
      kind: 'cloud', name: '菌伞·浮游盖', desc: '一顶半透明的菌伞搭在背后，风一鼓就把人往上提，像被谁拎住了后领。', stats: { stamina: 0.12, regen: 0.003 },
      passive: { desc: '闪避时在原地留下一朵小毒菇，踩到的人自认倒霉。', procs: [{ on: 'dash', icd: 2.5, desc: '埋伏菇', ops: [{ op: 'trap', at: 'origin', count: 1, radius: 1.3, arm: 0.4, dur: 8, shape: 'mushroom', ops: [{ op: 'nova', radius: 2.2, shape: 'spore', payload: hit(0.5, { gauge: 0.4, status: [st('poison', 4, 1), st('slow', 1.5)] }) }] }] }] },
      skill: {
        name: '弹菇踏跃', desc: '跺脚催出一朵大弹菇，把自己高高弹起，撑伞飘行；弹菇会原地驻留十秒，每隔片刻猛地鼓胀一回，将靠近的敌人掀上天，把队友送上高处。', life: '一朵会呼吸的跳台：站上去便能跃上屋顶、崖边、浮岛，全队轮着来也不打紧；鼓胀时抖落的孢粉还会催长四周作物。',
        element: 'wood', tags: ['move', 'summon', 'control', 'life'], cd: 13, cost: 20, anim: 'leap',
        ops: [
          { op: 'nova', at: 'self', radius: 3.4, shape: 'mushroom', payload: hit(0.9, { gauge: 0.6, lift: 4, world: { grow: 10 } }) },
          { op: 'summon', at: 'self', kind: 'totem', count: 1, dur: 10, interval: 1.6, reach: 5, scale: 1.3, shape: 'mushroom', ops: [
            { op: 'launch', up: 8, glide: 3, allies: 2.6 },
            { op: 'nova', radius: 3.2, shape: 'spore', payload: hit(0.5, { gauge: 0.3, lift: 5, world: { grow: 8 } }) },
          ] },
          { op: 'launch', up: 8, forward: 3, glide: 7 },
        ],
      },
      awaken: [aw('弹菇长得更大更久', { k: 'dur', mul: 1.4 }, { k: 'area', mul: 1.25 }), aw('弹起时孢粉护体', { k: 'guard', shield: 0.9 }, { k: 'power', mul: 1.25 })],
    }),
    relic: form('lanternfungus', 'relic', {
      kind: 'mortar', name: '幽荧·孢香臼', desc: '石臼里常年捣着一捧荧孢，香气甜得让人忘记自己是来做什么的。', stats: { dmg_wood: 0.08, luck: 0.04 },
      passive: { desc: '你收获作物或草药时，有 25% 几率飘出一蓬荧孢，催熟旁边的植株。', procs: [{ on: 'harvest', chance: 0.25, icd: 1, desc: '荧孢播散', ops: [{ op: 'nova', at: 'origin', radius: 4, shape: 'spore', payload: hit(0.2, { gauge: 0.2, world: { grow: 30 } }) }] }] },
      skill: {
        name: '幽荧迷雾', desc: '捣开石臼，放出一团缓缓游移的荧光孢云，云中敌人中毒目眩；孢云散尽前猛然扩开，蔓延成更大的一片。此后 12 秒内凡你击败的敌人，尸身都会爆出毒孢，并长出一簇磷火菇。', life: '孢云经过之地作物疯长，云散处总会冒出两簇可采的磷火菇；打猎归来，身后便是一条蘑菇路。',
        element: 'wood', tags: ['zone', 'area', 'control', 'life'], cd: 17, cost: 28, cast: 0.25, anim: 'cast',
        ops: [
          { op: 'zone', at: 'aim', range: 13, radius: 3.8, dur: 6, tick: 0.5, drift: 0.8, shape: 'spore', payload: hit(0.21, { gauge: 0.25, status: [st('poison', 3, 1, 0.3), st('blind', 0.8)], world: { grow: 7 } }),
            onEnd: [
              { op: 'zone', radius: 6, dur: 4, tick: 0.5, shape: 'spore', payload: hit(0.22, { gauge: 0.25, status: [st('poison', 3, 1, 0.3), st('slow', 0.8)], world: { grow: 7 } }) },
              { op: 'special', id: 'sprout', radius: 4, count: 2, arg: 'mushroom_ghost' },
            ] },
          { op: 'buff', who: 'self', dur: 12, id: 'sporebloom', name: '腐土生灯', procs: [{ on: 'kill', icd: 0.3, desc: '尸上生菇', ops: [{ op: 'nova', at: 'origin', radius: 3.4, shape: 'spore', payload: hit(0.7, { gauge: 0.5, status: [st('poison', 5, 2)], world: { grow: 15 } }) }, { op: 'special', id: 'sprout', at: 'origin', radius: 1, count: 1, arg: 'mushroom_ghost' }] }] },
        ],
      },
      awaken: [aw('孢云更浓更广', { k: 'area', mul: 1.25 }, { k: 'power', mul: 1.15 }), aw('孢云凝而不散，腐土灯火亮得更久', { k: 'dur', mul: 1.35 })],
    }),
    armor: form('lanternfungus', 'armor', {
      kind: 'bark', name: '菌丝·百衲甲', desc: '老树皮上密密缝着菌丝，破了会自己长好，偶尔还会开出一朵小菇当补丁。', stats: { hp: 0.12, regen: 0.004 },
      passive: { desc: '受击时菌丝反卷，有 25% 几率将贴近的敌人缠在原地。', procs: [{ on: 'hurt', chance: 0.25, icd: 4, desc: '菌丝反卷', ops: [{ op: 'nova', at: 'self', radius: 2.6, shape: 'vine', payload: hit(0.25, { gauge: 0.4, status: [st('root', 1.2)] }) }] }] },
      skill: {
        name: '共生菌毯', desc: '菌丝自脚下铺成一张荧光地毯，8 秒内同伴立于其上便不断愈合，敌人踏入则举步维艰；你与队友、随行灵兽以菌丝相连，伤痛共担，治疗同享。菌毯枯萎时猛然收紧，将毯上之敌悉数缚住。', life: '铺在田里是一床温润的菌肥，催长又保湿；铺在屋旁，菌丝会把墙上的裂缝慢慢补好。',
        element: 'wood', tags: ['zone', 'heal', 'control', 'life'], cd: 18, cost: 28, anim: 'smash',
        ops: [
          { op: 'special', id: 'link', at: 'self', radius: 14, dur: 8, power: 0.3 },
          { op: 'buff', who: 'self', dur: 8, id: 'mycelium', name: '共生', stats: { dmgTaken: -0.12, healing: 0.15 }, shield: 1.2 },
          { op: 'zone', at: 'self', radius: 6, dur: 8, tick: 1, shape: 'mushroom', payload: hit(0.4, { gauge: 0.25, heal: 0.34, status: [st('slow', 1.3)], world: { grow: 12, water: 0.08, mend: 1.2 } }), onEnd: [{ op: 'nova', radius: 6.4, shape: 'vine', payload: hit(1.6, { gauge: 1, status: [st('root', 2.2)], world: { grow: 20 } }) }] },
        ],
      },
      awaken: [aw('菌毯铺得更广', { k: 'area', mul: 1.3 }), aw('菌毯不易枯萎，施放时更得孢甲护体', { k: 'dur', mul: 1.4 }, { k: 'guard', shield: 0.8 })],
    }),
  },
  rune: { id: 'lanternfungus', name: '孢散', desc: '施放幻技时撒下 3 朵孢雷，敌人踩中便以 35% 威力再触发一次该幻技。', life: '孢雷触发时照样浇水、采掘、收割；幻技还附带催长，走到哪都像刚下过一场好雨；立于纹柱时，灵枢柱效率 +30%、作用量 +10%。', mods: [{ k: 'mine', count: 3, power: 0.35 }, { k: 'world', mul: 1.1, add: { grow: 10 } }] },
  ult: {
    name: '真身·荧海菌王', desc: '化作通天巨菇，伞盖遮月，荧光如潮。脚下菌毯随你蔓延，治愈同伴、毒蚀敌人；左键抖落成片孢爆，期间幻技都会留下孢雷。', dur: 14, stats: { hp: 0.25, spi: 0.3, regen: 0.01, dmgTaken: -0.15 },
    start: [{ op: 'nova', at: 'self', radius: 9, shape: 'spore', payload: hit(1.8, { gauge: 1.2, status: [st('poison', 8, 3), st('slow', 3)], world: { grow: 60 } }) }, { op: 'zone', at: 'self', radius: 6, dur: 13, tick: 1, follow: true, shape: 'mushroom', payload: hit(0.24, { gauge: 0.2, heal: 0.3, status: [st('slow', 1.2)], world: { grow: 12 } }) }, { op: 'special', id: 'sprout', at: 'self', radius: 7, count: 4, arg: 'mushroom_ghost' }],
    basic: [{ op: 'proj', at: 'self', count: 2, spread: 0.4, speed: 17, radius: 0.6, dist: 16, gravity: 12, shape: 'mushroom', payload: hit(0.3, { gauge: 0.2, world: { chop: 1, grow: 5 } }), onEnd: [{ op: 'nova', radius: 2.8, shape: 'spore', payload: hit(0.42, { gauge: 0.25, status: [st('poison', 4, 1)], world: { grow: 8, reap: 1 } }) }] }], basicInterval: 0.6,
    mods: [{ k: 'mine', count: 2, power: 0.35 }, { k: 'dur', mul: 1.2 }],
  },
  attacks: [
    { id: 'capbash', name: '菌盖顶撞', range: 3, cd: 3.5, windup: 0.6, tele: { kind: 'circle', size: 2.6, at: 'self' }, ops: [{ op: 'melee', reach: 3, angle: 2.2, shape: 'mushroom', payload: hit(1, { gauge: 0.4, knock: 3 }) }] },
    { id: 'puff', name: '迷孢喷吐', min: 3, range: 12, cd: 8, windup: 0.8, tele: { kind: 'circle', size: 3, at: 'target' }, ops: [{ op: 'zone', at: 'aim', range: 13, radius: 3, dur: 5, tick: 0.75, shape: 'spore', payload: hit(0.24, { gauge: 0.25, status: [st('poison', 3, 1)] }) }] },
    { id: 'rootburst', name: '菌索破土', min: 2, range: 14, cd: 9, windup: 0.9, tele: { kind: 'circle', size: 2.2, at: 'target' }, ops: [{ op: 'nova', at: 'aim', range: 15, radius: 2.2, shape: 'vine', payload: hit(0.9, { gauge: 0.6, status: [st('root', 1.4)] }) }] },
  ],
  companion: { role: 'support', aura: { regen: 0.004, farm: 0.08 }, desc: '慢慢挪在队尾，走过的地方留下一串浅浅荧光。敌人追到一半，多半已经咳得直不起腰。' },
  work: { grow: 4, light: 2 },
  ranch: { product: 'mushroom', every: 220, feed: ['spirit', 'grass'], likes: ['dewdrop', 'mushroom'] },
  temper: 'timid', active: 'night', capture: { base: 0.37, hint: '它见人便装作普通蘑菇，会发光的那朵就是。浇点水、坐一会儿，它自己会靠过来。' },
  drops: [{ item: 'mushroom', n: [2, 4], chance: 1 }, { item: 'netherwood', n: [1, 1], chance: 0.35 }, { item: 'herb', n: [1, 2], chance: 0.5 }],
};

const mirrorwraith: SpeciesDef = {
  id: 'mirrorwraith', no: 35, name: '镜魇', title: '无面之客', element: 'light', element2: 'shadow', family: 'spirit', rarity: 3, world: 'shade',
  desc: '它没有脸，所以抱着一面镜子。你看它时，看见的是自己；它看你时，也以为自己长得像你。被它记住的人，偶尔会在水面上瞧见倒影慢了半拍。',
  base: { hp: 96, atk: 120, def: 106, spi: 118, spd: 5.1 },
  body: { plan: 'ghost', size: 1.6, colors: { main: '#a9b4d8', belly: '#eef3ff', accent: '#4c3f8f', glow: '#e9f5ff', eye: '#ff8af0' }, prop: { head: 1.05, tail: 1.3, body: 0.95 }, features: ['face:mirror', 'aura:stars', 'mark:rune', 'scarf', 'back:crystal'], hover: 0.5 },
  signature: 'armor',
  forms: {
    weapon: form('mirrorwraith', 'weapon', {
      kind: 'sword', name: '照影·双生剑', desc: '一剑明如霜雪，一剑暗若无物，永远只有一把握在你手里——另一把握在影子手里。', stats: { crit: 0.05, reaction: 0.12 },
      passive: { desc: '普攻有 22% 几率被影子学去，半拍后从背后补上一剑。', procs: [{ on: 'basic', chance: 0.22, icd: 1.2, desc: '影剑', ops: [{ op: 'nova', at: 'target', delay: 0.4, radius: 1.5, element: 'shadow', shape: 'sword', payload: hit(0.45, { element: 'shadow', gauge: 0.4, world: { reap: 1 } }) }] }] },
      skill: {
        name: '光影双生', desc: '明剑先斩，影剑随后自镜中斩出，一光一影落在同一处，自行激发湮灭；末了双剑交叉掷出，贯穿成列之敌。', life: '影剑割草收禾，明剑所照之处夜里作物也得光而长；双剑飞去能斩断一线灌木，暗影祭坛被剑光一照即亮。',
        element: 'light', tags: ['melee', 'proj'], cd: 9, cost: 20, anim: 'slash',
        ops: [
          { op: 'melee', reach: 4.2, angle: 2.4, shape: 'sword', payload: hit(0.85, { gauge: 1, world: { light: 1.5, grow: 10, reap: 0.5 } }) },
          { op: 'melee', delay: 0.35, reach: 4.6, angle: 2.8, element: 'shadow', shape: 'sword', payload: hit(0.85, { element: 'shadow', gauge: 1, world: { reap: 2, chop: 1 } }) },
          { op: 'proj', delay: 0.7, count: 1, speed: 26, radius: 0.7, dist: 16, pierce: 6, shape: 'blade', payload: hit(0.55, { gauge: 0, world: { light: 1, chop: 1 } }) },
          { op: 'proj', delay: 0.82, count: 1, speed: 26, radius: 0.7, dist: 16, pierce: 6, element: 'shadow', shape: 'blade', payload: hit(0.55, { element: 'shadow', gauge: 0, world: { reap: 1.5, chop: 1 } }) },
        ],
      },
      awaken: [aw('镜中人同时朝反方向挥剑', { k: 'mirror', power: 0.55 }), aw('半拍之后再来一遍', { k: 'echo', times: 1, delay: 0.9, power: 0.45 })],
    }),
    wing: form('mirrorwraith', 'wing', {
      kind: 'spirit', name: '镜渊·游魂裳', desc: '衣摆无风自动，倒映着你前一刻的模样。', stats: { move: 0.06, dmgTaken: -0.03 },
      passive: { desc: '闪避后镜影未散，下一刻自原处射出一片镜刃。', procs: [{ on: 'dash', icd: 1.8, desc: '镜影未散', ops: [{ op: 'proj', at: 'origin', delay: 0.3, count: 2, spread: 0.3, speed: 24, radius: 0.35, dist: 16, homing: 0.5, shape: 'mirror', payload: hit(0.28, { gauge: 0.3, world: { light: 0.5 } }) }] }] },
      skill: {
        name: '镜里换身', desc: '踏入身前一面看不见的镜子，自准星处的镜面走出，远可十四米；若镜里照着谁，镜面翻转，你与他当场互换位置，他还得愣上半拍。来处去处镜光齐齐迸裂，刺瞎周围敌人，你则隐去身形两秒。', life: '镜路不认沟壑，也不认院墙，准星所照的实地一步即到；遇上躲在绝壁上的野兽，换个位置，该爬上爬下的就不是你了。镜光还会照出一旁的暗格。',
        element: 'light', tags: ['move', 'control', 'area'], cd: 11, cost: 20, anim: 'cast',
        ops: [
          { op: 'special', id: 'swap', at: 'target', range: 14, radius: 3, shape: 'mirror', ops: [{ op: 'nova', delay: 0.15, radius: 3.4, shape: 'mirror', payload: hit(2.4, { gauge: 0.8, status: [st('blind', 2)], world: { light: 1, reveal: 1.5 } }) }] },
          { op: 'nova', at: 'self', delay: 0.25, radius: 3.8, element: 'shadow', shape: 'mirror', payload: hit(2.4, { element: 'shadow', gauge: 0.8, status: [st('blind', 2)], world: { reveal: 1.5, reap: 1 } }) },
          { op: 'buff', who: 'self', delay: 0.35, dur: 2.5, id: 'mirrorstep', name: '镜隐', stats: { crit: 0.2 }, status: [st('stealth', 2)] },
        ],
      },
      awaken: [aw('镜路更长，锁定更远', { k: 'range', mul: 1.35 }), aw('镜路往返更勤，出镜时脚步生风', { k: 'cdr', mul: 0.85 }, { k: 'haste', dur: 3, v: 0.3 })],
    }),
    relic: form('mirrorwraith', 'relic', {
      kind: 'mirror', name: '业镜·照见', desc: '传为冥府旧物，照善人是一面镜，照恶人是一扇门。', stats: { spi: 0.07, dmg_light: 0.06, dmg_shadow: 0.06 },
      passive: { desc: '施放幻技时有 15% 几率被业镜映下，其他幻技各有三成机会当即冷却完毕。', procs: [{ on: 'cast', chance: 0.15, icd: 8, desc: '业镜映技', ops: [{ op: 'special', id: 'reset', at: 'self', power: 0.3 }] }] },
      skill: { name: '照见两生', desc: '业镜一照，走出两个你：白影立于远处，掷棱光刺人双目；黑影贴上前去，提影刃割肉剜心。两道镜影随你征战 9 秒，时辰一到镜面粉碎，光影相撞，碎片将 5.5 米内的敌人一齐掀翻。', life: '两个影子也是两个帮手：白影替你凿矿、照亮夜田、寻出暗匣，黑影替你伐木割麦，粗活细活分头去做。',
          element: 'light', tags: ['summon', 'area', 'control', 'life'], cd: 21, cost: 34, anim: 'cast',
          ops: [
            { op: 'nova', at: 'self', radius: 4.5, shape: 'mirror', payload: hit(1.2, { gauge: 0.6, status: [st('blind', 1.5)], world: { light: 3, reveal: 3, grow: 12 } }) },
            { op: 'summon', at: 'self', kind: 'spirit', clone: true, count: 1, dur: 9, interval: 1, reach: 12, shape: 'mirror', ops: [{ op: 'proj', element: 'light', count: 1, speed: 26, radius: 0.4, dist: 15, homing: 6, shape: 'prism', payload: hit(0.36, { gauge: 0.15, status: [st('blind', 0.8, 1, 0.3)], world: { mine: 1.2, light: 0.6, reveal: 0.5 } }) }] },
            { op: 'summon', at: 'self', kind: 'spirit', clone: true, count: 1, dur: 9, interval: 0.8, reach: 2.8, shape: 'mirror', ops: [{ op: 'melee', at: 'self', element: 'shadow', reach: 3, angle: 2, shape: 'blade', payload: hit(0.28, { gauge: 0, world: { reap: 1.5, chop: 1.2 } }) }] },
            { op: 'nova', at: 'self', delay: 9, element: 'shadow', radius: 5.5, shape: 'mirror', payload: hit(2.4, { gauge: 1, infuse: [{ element: 'light', gauge: 0.8 }], crit: 0.15, knock: 3, world: { reap: 1, chop: 1 } }) },
          ] },
      awaken: [aw('镜影留得更久，碎镜溅得更远', { k: 'area', mul: 1.2 }, { k: 'dur', mul: 1.2 }), aw('棱光贯穿敌阵，两道镜影下手更重', { k: 'pierce', add: 3 }, { k: 'power', mul: 1.25 })],
    }),
    armor: form('mirrorwraith', 'armor', {
      kind: 'crystal', name: '无面·镜花铠', desc: '通体无纹的镜甲，敌人朝它举刀时，会先看见自己举刀的样子。', stats: { def: 0.12, hp: 0.05, dmgTaken: -0.03 },
      passive: { desc: '受击时有 22% 几率将一片镜影奉还给攻击者。', procs: [{ on: 'hurt', chance: 0.22, icd: 1.5, desc: '奉还', ops: [{ op: 'proj', at: 'self', count: 1, speed: 28, radius: 0.4, dist: 20, homing: 0.8, shape: 'mirror', payload: hit(0.5, { gauge: 0.4 }) }] }] },
      skill: {
        name: '镜花奉还', desc: '抬镜凝神 1.8 秒，其间下一次受击毫发无伤，镜中倒影照着来招的模样原样奉还：五道镜刃追噬来敌、镜光当头罩下令其目眩神摇，你还会借走它三分气势，伤害提升 25% 持续 6 秒。镜面未收之时，若再有人动手，八成伤害照样弹回他自己身上。', life: '抬镜一瞬强光四射，照亮周围田地、催长夜间作物，也令隐匿宝匣现形；暗影祭坛最吃这一套。',
        element: 'light', tags: ['guard', 'buff', 'proj'], cd: 13, cost: 20, cast: 0.05, anim: 'guard',
        ops: [
          { op: 'special', id: 'parry', at: 'self', dur: 1.8, power: 1.2, shape: 'mirror', ops: [
            { op: 'proj', at: 'self', count: 5, spread: 1.1, speed: 26, radius: 0.45, dist: 28, homing: 0.85, shape: 'mirror', payload: hit(0.32, { gauge: 0 }) },
            { op: 'nova', at: 'target', delay: 0.35, radius: 3, element: 'shadow', shape: 'mirror', payload: hit(1.2, { element: 'shadow', gauge: 1, status: [st('stun', 1), st('blind', 2)] }) },
            { op: 'buff', who: 'self', dur: 6, id: 'borrowedface', name: '借势', stats: { dmgDealt: 0.25, crit: 0.08 } },
          ] },
          { op: 'buff', who: 'self', dur: 1.8, name: '镜面', status: [st('reflect', 1.8, 1, 1, 0.8)] },
          { op: 'nova', at: 'self', radius: 5.5, shape: 'sun', payload: hit(1.6, { gauge: 0.8, status: [st('blind', 0.8)], world: { light: 4, reveal: 3, grow: 25 } }) },
        ],
      },
      awaken: [aw('抬镜更久，并得一层镜盾护身', { k: 'dur', mul: 1.35 }, { k: 'guard', shield: 0.8 }), aw('奉还更狠，专挑破绽', { k: 'power', mul: 1.25 }, { k: 'crit', rate: 0.15, dmg: 0.3 })],
    }),
  },
  rune: { id: 'mirrorwraith', name: '回响', desc: '施放幻技 0.6 秒后，镜中倒影会以 45% 威力重放一次。', life: '一瓢水浇两遍，一镐下去响两声；立于纹柱时，灵枢柱有近三成几率让产出凭空多出一份。', mods: [{ k: 'echo', times: 1, delay: 0.6, power: 0.45 }] },
  ult: {
    name: '真身·万镜之主', desc: '万千碎镜环身而立，每一面里都有一个正在出手的你。左键挥出光影交替的镜刃；期间幻技会在反方向同时施放，并在片刻后再次回响。', dur: 13, stats: { atk: 0.22, spi: 0.22, reaction: 0.3, dmgTaken: -0.15 },
    start: [{ op: 'nova', at: 'self', radius: 8, shape: 'mirror', payload: hit(2.2, { status: [st('blind', 2.5)], world: { light: 4, reveal: 4 } }) }, { op: 'orbit', count: 5, radius: 2.8, dur: 12, speed: 4, element: 'shadow', shape: 'mirror', payload: hit(0.12, { element: 'shadow', gauge: 0.2, world: { light: 0.5 } }) }],
    basic: [
      { op: 'proj', at: 'self', count: 1, speed: 28, radius: 0.55, dist: 18, pierce: 2, shape: 'blade', payload: hit(0.42, { gauge: 0.35, world: { light: 1, chop: 1.5, mine: 1 } }) },
      { op: 'proj', at: 'self', delay: 0.18, count: 1, speed: 28, radius: 0.55, dist: 18, pierce: 2, element: 'shadow', shape: 'blade', payload: hit(0.42, { element: 'shadow', gauge: 0.35, world: { reap: 1.5, chop: 1 } }) },
    ], basicInterval: 0.48,
    mods: [{ k: 'mirror', power: 0.5 }, { k: 'echo', times: 1, delay: 0.5, power: 0.35 }],
  },
  attacks: [
    { id: 'twinblade', name: '明暗双刃', range: 14, cd: 4, windup: 0.55, tele: { kind: 'line', size: 14, at: 'self' }, ops: [{ op: 'proj', count: 1, speed: 20, radius: 0.5, dist: 16, shape: 'blade', payload: hit(0.7, { gauge: 0.5 }) }, { op: 'proj', delay: 0.4, count: 1, speed: 20, radius: 0.5, dist: 16, element: 'shadow', shape: 'blade', payload: hit(0.7, { element: 'shadow', gauge: 0.5 }) }] },
    { id: 'shatter', name: '碎镜环射', range: 10, cd: 8, windup: 0.8, tele: { kind: 'circle', size: 4, at: 'self' }, ops: [{ op: 'nova', at: 'self', radius: 3.5, shape: 'mirror', payload: hit(0.9, { gauge: 0.6, knock: 3 }) }, { op: 'proj', pattern: 'ring', count: 8, speed: 14, radius: 0.4, dist: 14, shape: 'shard', payload: hit(0.6, { gauge: 0.4 }) }] },
    { id: 'mirrorhop', name: '镜遁', min: 6, range: 18, cd: 11, windup: 0.5, tele: { kind: 'circle', size: 3, at: 'target' }, ops: [{ op: 'blink', at: 'aim', range: 18, dist: 16, onEnd: [{ op: 'nova', delay: 0.4, radius: 3, element: 'shadow', shape: 'mirror', payload: hit(1.1, { element: 'shadow', gauge: 0.8, status: [st('blind', 1.4)] }) }] }] },
  ],
  companion: { role: 'guard', aura: { reaction: 0.1, dmgTaken: -0.04 }, desc: '捧镜立于你身侧，时明时暗。敌人总觉得面前站着两个你，而刀往往砍在了镜子上。' },
  work: { light: 3, craft: 2, guard: 2 },
  ranch: { product: 'glass', every: 300, feed: ['spirit', 'mineral'], likes: ['pearl', 'darklotus'] },
  temper: 'neutral', active: 'night', capture: { base: 0.19, hint: '你越急，它学得越像。收起兵刃等它放下镜子的那一刻，正面投契符它会照单还你，记得绕到侧面。' },
  drops: [{ item: 'glass', n: [1, 3], chance: 1 }, { item: 'soulshard', n: [1, 2], chance: 0.6 }, { item: 'crystal', n: [1, 2], chance: 0.4 }],
};

/** 九曜狐火落地时各尽其职（九尾同辉）：炉火、水、冰、电、镰、苗、镐、灯、眼 */
const FOX_WORLD: Record<Element, Payload['world']> = { fire: { heat: 4 }, water: { water: 0.6 }, ice: { chill: 2 }, thunder: { charge: 4 }, wind: { reap: 2, gust: 3 }, wood: { grow: 40 }, rock: { mine: 4 }, shadow: { reveal: 3 }, light: { light: 3, grow: 12 } };
/** 九曜狐火：每团附不同元素，不写 world 即按各元素默认生活作用结算；tend 时落点另有一圈生活作用 */
const FOX_STATUS: Record<Element, StatusApply> = { fire: st('burn', 4, 1), water: st('slow', 2), ice: st('slow', 3), thunder: st('shock', 3), wind: st('weaken', 3), wood: st('poison', 4, 1), rock: st('armorBreak', 5, 1), shadow: st('mark', 5), light: st('blind', 1.5) };
const foxfires = (power: number, o: { delay?: number; gap?: number; homing?: number; speed?: number; shape?: FxShape; gauge?: number; tend?: boolean } = {}): SkillOp[] => ELEMENTS.map((element, i): SkillOp => ({
  op: 'proj', at: 'self', delay: (o.delay ?? 0) + i * (o.gap ?? 0.09), count: 1, speed: o.speed ?? 17, radius: 0.55, dist: 30, homing: o.homing ?? 1, element, shape: o.shape ?? 'flame', payload: hit(power, { element, gauge: o.gauge ?? 0.8, status: [FOX_STATUS[element]] }),
  ...(o.tend && { onEnd: [{ op: 'nova', radius: 2.4, element, shape: 'flame', payload: hit(0, { element, gauge: 0, world: FOX_WORLD[element] }) }] satisfies SkillOp[] }),
}));

const ninefox: SpeciesDef = {
  id: 'ninefox', no: 36, name: '九幽烛狐', title: '幽冥界主', element: 'shadow', element2: 'fire', family: 'spirit', rarity: 4, world: 'shade', boss: true,
  desc: '幽冥永夜，因它吞了最后一轮落日。九条尾巴各点一盏灯，灯下各坐着一段她不肯放走的旧事。她说自己并不吃人，只是请人留下来，把故事讲完。',
  base: { hp: 120, atk: 126, def: 94, spi: 160, spd: 6.6 },
  body: { plan: 'quad', size: 4.6, colors: { main: '#4a1b38', belly: '#f3dcc8', accent: '#e2572e', glow: '#ff9b3d', eye: '#ffd24a' }, prop: { legs: 1.2, neck: 1.15, tail: 1.7, ears: 1.35, body: 0.9 }, features: ['ears:fox', 'tail:nine', 'mane:flame', 'face:mask', 'mark:rune', 'aura:souls'] },
  signature: 'relic',
  forms: {
    weapon: form('ninefox', 'weapon', {
      kind: 'fan', name: '烛影·摇红扇', desc: '扇面画着一位背身的美人，火光摇动时，她似乎正要回头。', stats: { spi: 0.06, dmg_fire: 0.1, dmg_shadow: 0.06 },
      passive: { desc: '命中时有 12% 几率在敌人身上燃起一朵狐火，灼烧并削弱它。', procs: [{ on: 'hit', chance: 0.12, icd: 1, desc: '狐火附身', ops: [{ op: 'nova', at: 'target', delay: 0.25, radius: 1.4, element: 'fire', shape: 'flame', payload: hit(0.35, { element: 'fire', gauge: 0.6, status: [st('burn', 4, 1), st('weaken', 3)], world: { heat: 1 } }) }] }] },
      skill: {
        name: '烛影摇红', desc: '一扇摇出三面红焰，焰中美人回眸，看呆的敌人有几率倒戈为你而战；反手再扇，暗影如帷幕合拢，蚕食心神，令其气力大减。', life: '扇底真火足以让熔炉灶台骤然旺起来，点燃熄灭的圣火盆，烧开荆棘封印，寒冬里还能给屋子添几分暖意。',
        element: 'fire', tags: ['proj', 'control', 'area'], cd: 10, cost: 22, anim: 'slash',
        ops: [
          { op: 'proj', pattern: 'fan', count: 3, spread: 1.25, speed: 17, radius: 1.1, dist: 13, pierce: 8, shape: 'flame', payload: hit(0.62, { gauge: 0.45, status: [st('burn', 4, 1, 0.5), st('charm', 2, 1, 0.3)], world: { heat: 2.5, chop: 0.8 } }) },
          { op: 'proj', delay: 0.5, pattern: 'fan', count: 3, spread: 1.25, speed: 17, radius: 1.1, dist: 13, pierce: 8, element: 'shadow', shape: 'wave', payload: hit(0.62, { element: 'shadow', gauge: 0.45, knock: -2, status: [st('weaken', 5)], world: { heat: 0.8, reveal: 1, reap: 1 } }) },
        ],
      },
      awaken: [aw('扇面更阔，画中人更勾魂', { k: 'area', mul: 1.25 }, { k: 'status', s: st('charm', 1.5, 1, 0.2) }), aw('焰影与暗幕各添两重', { k: 'multi', add: 2 })],
    }),
    wing: form('ninefox', 'wing', {
      kind: 'tails', name: '九尾·逐焰', desc: '九条火尾在身后次第舒展，跑动时像拖着一场小小的灯会。', stats: { move: 0.08, crit: 0.04 },
      passive: { desc: '闪避时甩落一团狐火，追上最近的敌人并点燃它。', procs: [{ on: 'dash', icd: 1.2, desc: '甩尾狐火', ops: [{ op: 'proj', at: 'origin', count: 1, speed: 16, radius: 0.5, dist: 18, homing: 0.9, element: 'fire', shape: 'flame', payload: hit(0.45, { element: 'fire', gauge: 0.6, status: [st('burn', 3, 1)], world: { heat: 0.8 } }) }] }] },
      skill: {
        name: '狐火迷踪', desc: '三度化焰瞬移，每次皆在原处留下一盏狐火灯；敌人误触灯火，便炸作惊魂之焰，吓得它四散奔逃。三闪之后身形隐去，只余满地灯影。', life: '三闪连进十余米，沟坎石阶一掠而过；沿途灯火照亮幽暗、烘暖四下，既能点着圣火盆，也能给夜里的田照出一条光路。',
        element: 'fire', tags: ['move', 'trap', 'control'], cd: 13, cost: 26, cast: 0.05, anim: 'dash',
        ops: [0, 0.32, 0.64].flatMap((t): SkillOp[] => [
          { op: 'nova', at: 'self', delay: t, radius: 2.8, shape: 'flame', payload: hit(0.65, { gauge: 0.4, status: [st('burn', 3, 1)], world: { heat: 2, light: 2, grow: 5 } }) },
          { op: 'trap', at: 'self', delay: t, count: 1, radius: 1.9, arm: 0.35, dur: 12, shape: 'lantern', ops: [{ op: 'nova', radius: 3, shape: 'fireball', payload: hit(1.4, { gauge: 0.8, status: [st('fear', 1.2), st('burn', 4, 1)], world: { heat: 1.5 } }) }] },
          { op: 'blink', delay: t + 0.06, dist: 5.5 },
        ]).concat([{ op: 'buff', who: 'self', delay: 0.75, dur: 3, id: 'foxveil', name: '灯影', stats: { move: 0.2, crit: 0.15 }, status: [st('stealth', 2.5)] }]),
      },
      awaken: [aw('每处多留一盏狐火灯', { k: 'multi', add: 1 }), aw('焰影过处再起连环焰爆', { k: 'blast', radius: 3, power: 0.4 }, { k: 'power', mul: 1.15 })],
    }),
    relic: form('ninefox', 'relic', {
      kind: 'orb', name: '九曜·狐丹', desc: '修行九百年结成的一粒内丹，转动时九色轮流明灭，仿佛在挑今晚穿哪件衣裳。', stats: { spi: 0.1, reaction: 0.18 },
      passive: { desc: '触发元素反应时，狐丹溅出一团狐火追击附近敌人。', procs: [{ on: 'reaction', icd: 1.2, desc: '丹火溅射', ops: [{ op: 'proj', at: 'self', count: 1, speed: 18, radius: 0.5, dist: 22, homing: 0.95, shape: 'soul', payload: hit(0.5, { gauge: 0.6 }) }] }] },
      skill: {
        name: '九尾同辉', desc: '九尾齐燃，九团狐火绕身飞旋灼烧近敌；三息之后依次离尾，焰水冰雷风木岩影光各化一道追魂流火，九种元素接连砸在敌人身上，引动一连串反应。', life: '一次施放便是九种帮手：烧炉、浇水、结冰、充能、收割、催熟、采矿、显隐、照明，流火落在哪里，哪里就各得其所。',
        element: 'shadow', tags: ['area', 'proj', 'life'], cd: 26, cost: 40, cast: 0.3, anim: 'raise',
        ops: [{ op: 'orbit', count: 9, radius: 2.9, dur: 3, speed: 5.5, shape: 'flame', payload: hit(0.12, { gauge: 0.15, world: { heat: 0.4, light: 0.4 } }), release: foxfires(0.45, { gauge: 0.6, tend: true }) }],
      },
      awaken: [aw('狐火贯穿敌人，余势不减', { k: 'pierce', add: 1 }), aw('流火寻人更紧，专挑要害', { k: 'homing', v: 0.6 }, { k: 'crit', rate: 0.12, dmg: 0.25 })],
    }),
    armor: form('ninefox', 'armor', {
      kind: 'cloak', name: '画皮·千面裘', desc: '一袭轻裘，里子上绣着无数张脸，每一张都对你微笑。', stats: { dmgTaken: -0.05, capture: 0.06, heatRes: 6, coldRes: 6 },
      passive: { desc: '生命受创时有 20% 几率换上一张新脸，隐身片刻。', procs: [{ on: 'hurt', chance: 0.2, icd: 8, desc: '换脸', ops: [{ op: 'buff', who: 'self', dur: 1.5, name: '换脸', stats: { move: 0.25 }, status: [st('stealth', 1.5)] }] }] },
      skill: {
        name: '画皮迷局', desc: '抖裘扬起一蓬迷眼的影尘，尘中走出三个惟妙惟肖的幻身，争相引开敌人；真身披着影子悄然隐去，伤害减免。幻身或被戳破、或时辰已到，都会燃成一团媚火，灼得敌人神魂颠倒。', life: '化作一只无害的小狐：周遭野兽放下戒心，结契率提高 15%。在秘境里，三个幻身足以把守卫引到别处去，好让你安心翻箱倒柜。',
        element: 'shadow', tags: ['summon', 'guard', 'control', 'life'], cd: 18, cost: 28, anim: 'cast',
        ops: [
          { op: 'nova', at: 'self', radius: 8, shape: 'smoke', payload: hit(1.3, { gauge: 0.6, status: [st('blind', 1.5)], world: { lure: 6 } }) },
          { op: 'special', id: 'decoy', at: 'self', count: 3, dur: 6, radius: 10, ops: [{ op: 'nova', radius: 3.8, element: 'fire', shape: 'flame', payload: hit(2, { element: 'fire', gauge: 1, status: [st('charm', 1.8, 1, 0.6), st('burn', 4, 1)], world: { heat: 1.5 } }) }] },
          { op: 'buff', who: 'self', dur: 6, id: 'paintedskin', name: '画皮', stats: { dmgTaken: -0.25, capture: 0.15, move: 0.12 }, status: [st('stealth', 3)] },
        ],
      },
      awaken: [aw('幻身再添一个', { k: 'multi', add: 1 }), aw('媚火更盛，画皮更久', { k: 'power', mul: 1.35 }, { k: 'dur', mul: 1.25 })],
    }),
  },
  rune: { id: 'ninefox', name: '九尾', desc: '施放幻技后获得 3 团狐火环绕 5 秒，每次触敌造成该技 24% 的威力并附着焰元素。', life: '环身狐火会替你烘热炉灶、照亮田地、烧开荆棘；站在农田与工坊之间转一圈，活就干了大半；立于纹柱时，灵枢柱兼任焙火，作用持续 +25%，效率 +15%。', mods: [{ k: 'orbit', count: 3, dur: 5, power: 0.24 }, { k: 'infuse', element: 'fire', gauge: 0.4 }, { k: 'world', mul: 1, add: { heat: 0.5, light: 0.4 } }] },
  ult: {
    name: '真身·九幽天狐', desc: '九尾遮天，烛火照夜。变身刹那九曜狐火齐出，左键连发追魂焰；期间每次施放幻技都会轮换一种元素，环身狐火助阵不休。', dur: 14, stats: { spi: 0.35, atk: 0.3, reaction: 0.4, move: 0.25 },
    start: [{ op: 'nova', at: 'self', radius: 9, element: 'fire', shape: 'flame', payload: hit(2.6, { element: 'fire', gauge: 1.2, status: [st('charm', 2.5, 1, 0.5), st('burn', 6, 2)], world: { heat: 5, light: 4 } }) }, ...foxfires(0.5, { delay: 0.3, gap: 0.06 })],
    basic: [{ op: 'proj', at: 'self', count: 3, spread: 0.7, speed: 20, radius: 0.5, dist: 20, homing: 0.75, shape: 'flame', payload: hit(0.34, { gauge: 0.3, status: [st('burn', 3, 1, 0.3)], world: { heat: 0.8, light: 0.5, chop: 0.8 } }) }], basicInterval: 0.5,
    mods: [{ k: 'prism' }, { k: 'orbit', count: 3, dur: 6, power: 0.22 }],
  },
  attacks: [
    { id: 'foxfire', name: '狐火连珠', min: 5, range: 28, cd: 5, windup: 0.6, weight: 3, element: 'fire', tele: { kind: 'cone', size: 16, angle: 0.8, at: 'self' }, ops: [{ op: 'proj', pattern: 'burst', count: 6, interval: 0.2, spread: 0.7, speed: 12, radius: 0.6, dist: 30, homing: 0.3, element: 'fire', shape: 'flame', payload: hit(0.75, { element: 'fire', gauge: 0.5, status: [st('burn', 4, 1)] }) }] },
    { id: 'ninesweep', name: '九尾横扫', range: 8, cd: 6, windup: 1, weight: 3, tele: { kind: 'cone', size: 9, angle: 4, at: 'self' }, ops: [{ op: 'melee', reach: 9, angle: 4, shape: 'wave', payload: hit(2, { gauge: 0.8, knock: 7, lift: 1.5 }) }] },
    { id: 'emberwalk', name: '踏焰夜行', min: 6, range: 24, cd: 9, windup: 0.8, weight: 2, element: 'fire', tele: { kind: 'line', size: 16, at: 'self' }, ops: [{ op: 'dash', dist: 16, time: 0.6, width: 2.6, element: 'fire', shape: 'flame', payload: hit(1.6, { element: 'fire', gauge: 0.8, knock: 4 }), trail: { radius: 2, dur: 6, tick: 0.75, payload: hit(0.3, { element: 'fire', gauge: 0.3, status: [st('burn', 3, 1)] }) } }] },
    { id: 'allure', name: '回眸', range: 16, cd: 15, windup: 1.5, weight: 1.5, tele: { kind: 'cone', size: 16, angle: 1, at: 'self' }, ops: [{ op: 'melee', reach: 16, angle: 1, shape: 'petal', payload: hit(0.6, { gauge: 0.6, status: [st('charm', 1.8), st('weaken', 6)] }) }] },
    { id: 'thousandfaces', name: '千面画皮', range: 30, cd: 30, windup: 1.2, phase: 2, weight: 2, tele: { kind: 'none', size: 0 }, ops: [
      { op: 'nova', at: 'self', radius: 7, shape: 'smoke', payload: hit(0.8, { gauge: 0.5, status: [st('blind', 2)] }) }, { op: 'blink', dist: 12 },
      { op: 'summon', at: 'self', kind: 'beast', species: 'ninefox', count: 3, dur: 16, hp: 0.025, interval: 2.2, reach: 20, scale: 0.32, ops: [{ op: 'proj', count: 1, speed: 11, radius: 0.5, dist: 24, homing: 0.35, element: 'fire', shape: 'flame', payload: hit(0.45, { element: 'fire', gauge: 0.4, status: [st('burn', 3, 1)] }) }] },
    ] },
    { id: 'candleout', name: '灭烛', range: 30, cd: 18, windup: 2.6, phase: 2, weight: 2.5, tele: { kind: 'circle', size: 13, at: 'self' }, ops: [{ op: 'nova', at: 'self', radius: 13, shape: 'smoke', payload: hit(2.7, { gauge: 1.4, status: [st('blind', 3), st('silence', 2)] }) }, { op: 'proj', delay: 0.4, pattern: 'ring', count: 14, speed: 9, radius: 0.55, dist: 26, shape: 'soul', payload: hit(0.8, { gauge: 0.5 }) }] },
    { id: 'ninesuns', name: '九曜焚天', range: 34, cd: 24, windup: 1.8, phase: 3, weight: 3, tele: { kind: 'circle', size: 9, at: 'target' }, ops: ELEMENTS.map((element, i): SkillOp => ({ op: 'proj', at: 'target', range: 40, delay: i * 0.55, pattern: 'rain', count: 3, interval: 0.12, area: 7, speed: 24, radius: 2.3, dist: 26, element, shape: 'fireball', payload: hit(1.05, { element, gauge: 0.8, status: [FOX_STATUS[element]] }) })) },
  ],
  companion: { role: 'support', aura: { reaction: 0.15, spi: 0.06, luck: 0.05 }, desc: '缩作寻常狐狸大小，懒懒蜷在你肩头，偶尔甩一下尾巴，便有人在远处着了火。' },
  work: { heat: 4, light: 4, guard: 3 },
  ranch: { product: 'darklotus', every: 380, feed: ['spirit', 'meat'], likes: ['darklotus', 'honey'] },
  temper: 'territorial', active: 'night', capture: { base: 0.07, hint: '击败之后，她会给你讲一个故事，听完再投契符。战时须分清真身：只有一只狐狸拖着九盏灯；灭烛之前，跑得越远越好。' },
  drops: [{ item: 'soulshard', n: [5, 8], chance: 1 }, { item: 'netherore', n: [5, 9], chance: 1 }, { item: 'darklotus', n: [2, 4], chance: 0.9 }, { item: 'netherwood', n: [3, 6], chance: 0.8 }],
};

const voidmantis: SpeciesDef = {
  id: 'voidmantis', no: 52, name: '虚空螳', title: '裁界之刃', element: 'shadow', element2: 'wind', family: 'bug', rarity: 4, world: 'maw',
  desc: '饕餮吞下一界，它便在腹中把那一界裁开，自己走出来。双镰薄到没有厚度，斩中的不是你，是你所在的那块地方。',
  base: { hp: 98, atk: 162, def: 98, spi: 142, spd: 6.9 },
  body: { plan: 'mantis', size: 2, colors: { main: '#3d2180', belly: '#123f49', accent: '#29e0c4', glow: '#d257ff', eye: '#f5ff6b' }, prop: { legs: 1.2, neck: 1.25, wings: 1.1, head: 1.05 }, features: ['ears:feather', 'wings:crystal', 'mark:swirl', 'aura:shadow', 'claws:big'] },
  signature: 'weapon',
  forms: {
    weapon: form('voidmantis', 'weapon', {
      kind: 'scythe', name: '断界·双生镰', desc: '两弯没有厚度的刃，侧着看便消失不见。磨刀石对它毫无意义，它只在世界的边沿上开锋。', stats: { atk: 0.08, crit: 0.08 },
      passive: { desc: '普攻有 25% 几率在空中留下一道裂痕，片刻后自行合拢，再斩一次。', procs: [{ on: 'basic', chance: 0.25, icd: 1, desc: '裂痕', ops: [{ op: 'nova', at: 'target', delay: 0.5, radius: 2, shape: 'scythe', payload: hit(0.42, { gauge: 0.4, world: { reap: 1.5, chop: 1 } }) }] }] },
      skill: {
        name: '裂空斩', desc: '一镰划开虚空，瞬身斩向准星，远可十四米，路径上的一切皆被切中；透敌而出后双镰回旋两周，随即那道裂隙轰然塌合，补上最重的一击。来路与去处之间留下一对裂隙之门，10 秒内可自由穿行。', life: '一对现成的传送门：跨峡谷、搬矿石、接应队友，来回皆可走。回旋与塌合会把落点周围的树木、庄稼一并裁得整整齐齐。',
        element: 'shadow', tags: ['move', 'melee', 'area', 'terrain'], cd: 13, cost: 34, cast: 0.1, anim: 'slash',
        ops: [
          { op: 'special', id: 'portal', at: 'aim', range: 14, dur: 10 },
          {
            op: 'blink', at: 'aim', range: 14, dist: 14, payload: hit(2.1, { gauge: 0.8, crit: 0.15, world: { chop: 2, reap: 2 } }),
            onEnd: [
              { op: 'dash', dist: 3, time: 0.12, width: 1.8, invuln: true, shape: 'scythe' },
              { op: 'melee', at: 'self', delay: 0.15, reach: 4.6, angle: 6.28, hits: 2, interval: 0.16, shape: 'scythe', payload: hit(0.95, { gauge: 0.4, world: { reap: 3, chop: 2.5 } }) },
              { op: 'nova', delay: 0.85, radius: 4.8, shape: 'portal', payload: hit(2.3, { gauge: 1, knock: -2, status: [st('armorBreak', 5, 1)], world: { chop: 2, mine: 2, reap: 1 } }) },
            ],
          },
        ],
      },
      awaken: [aw('裂隙塌合两次', { k: 'echo', times: 1, delay: 0.45, power: 0.35 }), aw('锋芒更利，残敌立断', { k: 'execute', v: 0.12 }, { k: 'crit', rate: 0.1, dmg: 0.3 })],
    }),
    wing: form('voidmantis', 'wing', {
      kind: 'butterfly', name: '虚膜·无间翅', desc: '四片薄翅振动时，周围的景物会跟着抖一抖，像一幅没裱好的画。', stats: { move: 0.09, dmgTaken: -0.03 },
      passive: { desc: '闪避其实是一次极短的穿界，起步处留下一道割人的缝隙。', procs: [{ on: 'dash', icd: 1.5, desc: '界缝', ops: [{ op: 'nova', at: 'origin', delay: 0.35, radius: 2.4, shape: 'portal', payload: hit(0.5, { gauge: 0.4, knock: -2, world: { reap: 1 } }) }] }] },
      skill: {
        name: '折空挪移', desc: '把周遭空间像纸一样折起来：四周敌人一并被扯到你脚边，而你已从折痕另一头走出十三米外；随后身后那团皱褶骤然压平，将困在其中的敌人碾作一处。', life: '四下掉落物会随折痕一同落进你怀里，人走货也走；遇上天堑不必绕，折过去便是。压平的余力还能割净原处的庄稼草木。',
        element: 'shadow', tags: ['move', 'area', 'control', 'life'], cd: 12, cost: 26, cast: 0.05, anim: 'dash',
        ops: [
          { op: 'nova', at: 'self', radius: 7, shape: 'portal', payload: hit(0.7, { gauge: 0.5, knock: -6.5, status: [st('root', 0.9)], world: { gust: 2 } }) },
          { op: 'blink', delay: 0.18, dist: 13, onEnd: [{ op: 'nova', radius: 3.2, element: 'wind', shape: 'blade', payload: hit(0.9, { element: 'wind', gauge: 0.6, knock: 3 }) }] },
          { op: 'special', id: 'magnet', at: 'self', delay: 0.3, radius: 18, power: 0.2 },
          { op: 'nova', at: 'origin', delay: 0.75, radius: 4, shape: 'portal', payload: hit(2.9, { gauge: 1, status: [st('silence', 1.2)], world: { reap: 2.5, chop: 2, mine: 1 } }) },
        ],
      },
      awaken: [aw('折得更远，挪移更勤', { k: 'range', mul: 1.25 }, { k: 'cdr', mul: 0.88 }), aw('击中后有望立刻再折一次', { k: 'refund', chance: 0.3 }, { k: 'power', mul: 1.15 })],
    }),
    relic: form('voidmantis', 'relic', {
      kind: 'tome', name: '无界·断章残卷', desc: '一册只剩半本的界书，撕掉哪一页，哪一条规矩便暂时不作数。', stats: { cdr: 0.06, spi: 0.05 },
      passive: { desc: '击败敌人时有 30% 几率书页自翻，其他幻技各有三成半机会当即冷却完毕。', procs: [{ on: 'kill', chance: 0.3, icd: 5, desc: '翻页', ops: [{ op: 'special', id: 'reset', at: 'self', power: 0.35 }] }] },
      skill: {
        name: '撕页改命', desc: '撕下一页界则抛向准星，四下之物先被扯入纸中，纸页随即化作六道纵横交错的无形之刃，把那片空间裁成碎格，末了整页合拢，重创并令敌人失语。规矩既破，你的其他幻技各有四成几率当即冷却完毕，此后 6 秒灵台清明。', life: '连着两回浇水、两回挖矿、两回腾空，全看这一撕的手气；纸刃切碎矿石树木毫不费力，藏在夹缝里的宝匣也会掉出来。',
        element: 'shadow', tags: ['area', 'control', 'buff'], cd: 24, cost: 30, cast: 0.2, anim: 'throw',
        ops: [
          { op: 'special', id: 'magnet', at: 'aim', range: 14, radius: 6.5, power: 0.5, shape: 'portal', ops: [
            { op: 'proj', pattern: 'rain', count: 6, interval: 0.12, area: 3.5, speed: 40, radius: 1.8, dist: 24, shape: 'blade', payload: hit(0.85, { gauge: 0.35, world: { chop: 1.5, mine: 1, reap: 1 } }) },
            { op: 'nova', delay: 0.95, radius: 5.2, shape: 'portal', payload: hit(4.6, { gauge: 1.2, knock: -2.5, status: [st('silence', 2), st('armorBreak', 5, 1)], world: { chop: 3, mine: 4, reveal: 4, reap: 2 } }) },
          ] },
          { op: 'special', id: 'reset', at: 'self', delay: 0.3, power: 0.4 },
          { op: 'buff', who: 'self', dur: 6, id: 'tornpage', name: '破规', stats: { cdr: 0.12, spRegen: 0.5 }, status: [st('focus', 6)] },
        ],
      },
      awaken: [aw('书页翻得更勤，残敌一并抹去', { k: 'cdr', mul: 0.88 }, { k: 'execute', v: 0.1 }), aw('界页更广，合拢时威力大增', { k: 'area', mul: 1.2 }, { k: 'power', mul: 1.25 })],
    }),
    armor: form('voidmantis', 'armor', {
      kind: 'exo', name: '蜕虚·玄晶外骨', desc: '它每长一岁便蜕一层壳，壳里仍有风声，像关着一小片还没用完的天空。', stats: { def: 0.08, critDmg: 0.15, res_shadow: 0.2 },
      passive: { desc: '受击时有 20% 几率将伤势挪去别处，减伤片刻，并在攻击者脚下撕开裂缝。', procs: [{ on: 'hurt', chance: 0.2, icd: 3, desc: '移祸', ops: [{ op: 'buff', who: 'self', dur: 1.5, name: '移祸', stats: { dmgTaken: -0.3 } }, { op: 'nova', at: 'target', delay: 0.4, radius: 1.8, shape: 'portal', payload: hit(0.5, { gauge: 0.5 }) }] }] },
      skill: {
        name: '静候伏杀', desc: '敛翅屈镰，如枯枝般静候两息：外骨坚凝，伤害骤减，周身空间却悄然内陷，把敌人一寸寸拖到刃前。时机一到，双镰一合，六米半内尽数腰斩，残血者绝无幸理。', life: '候着的时候，附近掉落物会自己滚到脚边；末了那一合，是全天下最利落的收割——一圈庄稼、草药、灌木、树木应声而倒。',
        element: 'shadow', tags: ['guard', 'melee', 'control', 'life'], cd: 15, cost: 26, anim: 'guard',
        ops: [
          { op: 'buff', who: 'self', dur: 2.4, id: 'ambushstance', name: '伏杀', stats: { dmgTaken: -0.45 }, shield: 0.8, status: [st('fortify', 2.4)] },
          { op: 'zone', at: 'self', radius: 7, dur: 2.2, tick: 0.4, pull: 1.1, follow: true, shape: 'portal', payload: hit(0.16, { gauge: 0.2, status: [st('slow', 0.8)], world: { gust: 1.5 } }) },
          { op: 'melee', at: 'self', delay: 2.3, reach: 6.6, angle: 6.28, shape: 'scythe', payload: hit(4.6, { gauge: 1.5, crit: 0.2, execute: 0.15, status: [st('bleed', 5, 2)], world: { reap: 5, chop: 5 } }) },
        ],
      },
      awaken: [aw('静候时外骨更厚，出镰专取要害', { k: 'guard', shield: 0.8 }, { k: 'crit', rate: 0.15, dmg: 0.3 }), aw('拖拽更狠，一击更重', { k: 'gravity', radius: 6, force: 2 }, { k: 'power', mul: 1.25 })],
    }),
  },
  rune: { id: 'voidmantis', name: '裂空', desc: '幻技多穿透 2 个目标；命中处留下一道裂痕，0.4 秒后自行塌合，再造成 50% 的影属性斩击。', life: '浇灌、采掘、收割的幻技都能多穿过两处；威力更锐，所有生活作用提高 15%，沿途草木一并裁下；立于纹柱时，灵枢柱多延及 1 个目标，效率 +30%、作用量 +15%。', mods: [{ k: 'pierce', add: 2 }, { k: 'world', mul: 1.15, add: { reap: 0.6 } }, { k: 'proc', proc: { on: 'hit', icd: 0.8, desc: '裂空', ops: [{ op: 'nova', at: 'target', delay: 0.4, radius: 2.2, element: 'shadow', shape: 'scythe', payload: hit(0.5, { element: 'shadow', gauge: 0.5, world: { reap: 1, chop: 1, mine: 1 } }) }] } }] },
  ult: {
    name: '真身·裁界螳皇', desc: '身形暴涨，双镰所指天地皆可裁。左键连斩并斩出飞旋的空间断层；期间幻技命中处皆会裂开，暴击与斩杀之威俱增。', dur: 12, stats: { atk: 0.38, crit: 0.14, critDmg: 0.25, move: 0.3 },
    start: [{ op: 'nova', at: 'self', radius: 9, shape: 'portal', payload: hit(1, { knock: -6, world: { gust: 3 } }) }, { op: 'melee', at: 'self', delay: 0.5, reach: 8, angle: 6.28, shape: 'scythe', payload: hit(3.2, { gauge: 1.5, execute: 0.12, world: { reap: 5, chop: 5 } }) }],
    basic: [{ op: 'melee', reach: 4.4, angle: 2.4, shape: 'scythe', payload: hit(0.68, { gauge: 0.3, world: { reap: 3, chop: 3, mine: 1 } }) }, { op: 'proj', at: 'self', count: 1, speed: 27, radius: 0.8, dist: 14, pierce: 6, shape: 'blade', element: 'wind', payload: hit(0.34, { element: 'wind', gauge: 0.25, world: { reap: 1, chop: 1 } }) }], basicInterval: 0.42,
    mods: [{ k: 'blast', radius: 2.4, power: 0.35 }, { k: 'execute', v: 0.08 }],
  },
  attacks: [
    { id: 'riftslash', name: '瞬界斩', min: 3, range: 13, cd: 5, windup: 0.55, weight: 2, tele: { kind: 'line', size: 12, at: 'self' }, ops: [{ op: 'blink', dist: 10, payload: hit(1.2, { gauge: 0.6 }), onEnd: [{ op: 'melee', at: 'self', delay: 0.3, reach: 3.4, angle: 6.28, shape: 'scythe', payload: hit(0.8, { gauge: 0.4 }) }] }] },
    { id: 'crossscythe', name: '双镰交剪', range: 3.6, cd: 3, windup: 0.4, weight: 3, tele: { kind: 'cone', size: 3.8, angle: 2, at: 'self' }, ops: [{ op: 'melee', reach: 3.8, angle: 2, hits: 2, interval: 0.18, shape: 'scythe', payload: hit(0.65, { gauge: 0.3, status: [st('bleed', 4, 1)] }) }] },
    { id: 'spaceblades', name: '断层飞刃', min: 5, range: 20, cd: 7, windup: 0.7, weight: 2, element: 'wind', tele: { kind: 'cone', size: 16, angle: 0.9, at: 'self' }, ops: [{ op: 'proj', count: 3, spread: 0.7, speed: 18, radius: 0.7, dist: 20, pierce: 3, boomerang: true, element: 'wind', shape: 'blade', payload: hit(0.65, { element: 'wind', gauge: 0.4 }) }] },
    { id: 'riftfield', name: '裂隙陷坑', min: 4, range: 18, cd: 13, windup: 0.9, weight: 1, tele: { kind: 'circle', size: 3.6, at: 'target' }, ops: [{ op: 'zone', at: 'aim', range: 20, radius: 3.6, dur: 3, tick: 0.5, pull: 1, shape: 'portal', payload: hit(0.2, { gauge: 0.2, status: [st('slow', 0.8)] }), onEnd: [{ op: 'nova', radius: 3.8, shape: 'portal', payload: hit(1.3, { gauge: 0.8 }) }] }] },
  ],
  companion: { role: 'assault', aura: { crit: 0.06, critDmg: 0.12, dmg_shadow: 0.06 }, desc: '收镰立在你身后半步，一动不动像件摆设。敌人的影子刚偏了一寸，它已经收刀了。' },
  work: { reap: 5, chop: 4, guard: 4 },
  ranch: { product: 'voiddust', every: 420, feed: ['meat', 'spirit'], likes: ['mawtooth', 'soulshard'] },
  temper: 'aggressive', active: 'any', capture: { base: 0.1, hint: '它会在你眨眼时出手。骗出一次瞬界斩，趁它双镰嵌在裂隙里的片刻，定身、破甲、投天契符。' },
  drops: [{ item: 'voiddust', n: [2, 4], chance: 1 }, { item: 'mawtooth', n: [1, 1], chance: 0.35 }, { item: 'shell', n: [1, 3], chance: 0.8 }, { item: 'fang', n: [1, 2], chance: 0.6 }],
};

export const SPECIES_C4: SpeciesDef[] = [lanternfungus, mirrorwraith, ninefox, voidmantis];
