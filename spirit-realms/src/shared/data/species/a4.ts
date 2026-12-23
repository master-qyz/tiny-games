/** 熔砂界（下）：灰烬鹫 / 琉璃甲虫 / 焚岳炎犀（界主）；葬剑古墟：剑冢灵 */
import type { SpeciesDef } from '../../types';
import { aw, form, hit, st } from './dsl';

export const A4: SpeciesDef[] = [
  // ─────────────── 10 灰烬鹫 ───────────────
  {
    id: 'ashvulture', no: 10, name: '灰烬鹫', title: '收烬之人', element: 'fire', family: 'bird', rarity: 2, world: 'ember',
    desc: '盘旋在将死之物上空，不催促，也不离开。沙海的旅人把它当凶兆，它却自认是最有礼貌的送行者——只是偶尔来早了些。',
    base: { hp: 85, atk: 135, def: 75, spi: 105, spd: 6.4 },
    body: { plan: 'bird', size: 1.15, colors: { main: '#4a4046', belly: '#cfc2b4', accent: '#a8322a', glow: '#ff8a3c', eye: '#ffd23f' }, prop: { wings: 1.5, neck: 1.5, head: 0.85, legs: 1.1, tail: 0.8 }, features: ['wings:flame', 'face:beak', 'mane:fur', 'tail:feather', 'aura:dust'], hover: 1.6 },
    signature: 'wing',
    forms: {
      weapon: form('ashvulture', 'weapon', {
        kind: 'scythe', name: '葬火·收烬镰', desc: '鹫翼骨作刃，刃口常年煨着一线暗红，割过之处只剩温热的灰。', stats: { atk: 0.07, critDmg: 0.08, harvest: 0.05 },
        passive: { desc: '击败敌人后拾取余烬：回复生命，5 秒内攻击 +10%。', procs: [{ on: 'kill', icd: 0.5, desc: '拾烬', ops: [{ op: 'buff', who: 'self', dur: 5, id: 'ashvulture_ember', name: '拾烬', heal: 0.3, stats: { atk: 0.1 } }] }] },
        skill: { name: '葬火回镰', desc: '掷出燃烧的巨镰，贯穿一切飞出 14 米后折返，去回各斩一次并附加灼烧；生命低于 15% 的敌人触之即葬。', life: '一去一回两趟镰，整排成熟作物与野草尽数割净，沿路的树木也要挨上两记重斩。',
          element: 'fire', tags: ['proj', 'life'], cd: 7, cost: 17, anim: 'throw',
          ops: [{ op: 'proj', count: 1, speed: 20, radius: 1.3, dist: 14, pierce: 20, boomerang: true, shape: 'scythe', payload: hit(1.1, { execute: 0.15, status: [st('burn', 4, 1)], world: { reap: 3, chop: 2 } }) }] },
        awaken: [aw('镰刃更阔，飞得更远', { k: 'area', mul: 1.25 }, { k: 'range', mul: 1.2 }), aw('双镰齐出，左右交错', { k: 'multi', add: 1 }, { k: 'power', mul: 0.9 })],
      }),
      armor: form('ashvulture', 'armor', {
        kind: 'cloak', name: '灰羽·蔽日氅', desc: '抖一抖便落下许多灰，怎么洗也洗不干净，索性不洗了。', stats: { def: 0.05, leech: 0.03, coldRes: 6 },
        passive: { desc: '受击时灰羽纷扬，令 3 米内敌人虚弱 3 秒（每 5 秒一次）。', procs: [{ on: 'hurt', icd: 5, desc: '灰羽纷扬', ops: [{ op: 'nova', at: 'self', radius: 3, shape: 'feather', payload: hit(0.25, { status: [st('weaken', 3)] }) }] }] },
        skill: { name: '漫天劫灰', desc: '振羽扬起 5 米劫灰，6 秒内灰中之敌持续灼伤、目不能视；你裹灰而战，获得护盾与 15% 吸血，越是围攻越难倒下。', life: '劫灰是上好的草木灰：落在田里，每次飘落都替作物补 6 秒长势，余温还能给近旁的炉灶续上一把火。',
          element: 'fire', tags: ['zone', 'guard', 'buff', 'control', 'life'], cd: 14, cost: 22, anim: 'spin',
          ops: [
            { op: 'nova', at: 'self', radius: 3.5, shape: 'smoke', payload: hit(1.2, { knock: 1.5 }) },
            { op: 'zone', at: 'self', radius: 5, dur: 6, tick: 0.75, shape: 'smoke', payload: hit(0.32, { gauge: 0.4, status: [st('blind', 1.2)], world: { grow: 6, heat: 0.5 } }) },
            { op: 'buff', who: 'self', dur: 6, id: 'ashvulture_shroud', name: '裹灰', shield: 1, stats: { leech: 0.15, dmgDealt: 0.08 } },
          ] },
        awaken: [aw('劫灰弥漫更广', { k: 'area', mul: 1.25 }), aw('灰中藏火：命中有火雨零星坠落', { k: 'skyfall', count: 1, power: 0.3 }, { k: 'dur', mul: 1.2 })],
      }),
      wing: form('ashvulture', 'wing', {
        kind: 'feather', name: '余烬·掠火羽', desc: '一双燎黑了边的巨翼，展开时把日头都遮成了黄昏。', stats: { move: 0.07, atk: 0.04, stamina: 0.08 },
        passive: { desc: '闪避后 3 秒内，对残血之敌更加致命：伤害 +10%、暴击率 +6%。', procs: [{ on: 'dash', icd: 2, desc: '盘旋', ops: [{ op: 'buff', who: 'self', dur: 3, id: 'ashvulture_circle', name: '盘旋', stats: { dmgDealt: 0.1, crit: 0.06 } }] }] },
        skill: { name: '余烬掠', desc: '振翅拔高，随即俯冲掠过 15 米，烧灼途经之敌，生命低于 20% 者当场化灰；若有斩获，幻技冷却立即刷新并回复生命，可接连俯冲。', life: '俯冲能跨过断崖深涧；翼风把沿途散落物统统卷到身边，也会割倒一路的荒草与熟谷。',
          element: 'fire', tags: ['move', 'melee', 'life'], cd: 9, cost: 20, anim: 'dash',
          ops: [
            { op: 'buff', who: 'self', dur: 3, id: 'ashvulture_hunt', name: '俯猎', stats: { crit: 0.1 }, procs: [{ on: 'kill', icd: 0.4, desc: '掠杀刷新冷却', ops: [{ op: 'special', id: 'reset', at: 'self', power: 1 }, { op: 'buff', who: 'self', dur: 3, id: 'ashvulture_fed', name: '餍足', heal: 0.4, stats: { move: 0.2 } }] }] },
            { op: 'launch', up: 3.5, glide: 3 },
            { op: 'dash', delay: 0.35, dir: 'aim', dist: 15, time: 0.45, width: 2, invuln: true, shape: 'bird', payload: hit(1.7, { execute: 0.2, status: [st('burn', 5, 1)], world: { gust: 2, reap: 2, chop: 1 } }),
              trail: { radius: 1.4, dur: 2.5, tick: 0.5, payload: hit(0.12, { gauge: 0.4, world: { heat: 0.5 } }) },
              onEnd: [{ op: 'nova', radius: 3.4, shape: 'flame', payload: hit(0.9, { execute: 0.2, knock: 1.5, world: { gust: 2, heat: 1 } }) }] },
          ] },
        awaken: [aw('掠得更远，吸取生命', { k: 'range', mul: 1.25 }, { k: 'leech', v: 0.12 }), aw('盘旋不去：0.8 秒后余影再掠一次', { k: 'echo', times: 1, delay: 0.8, power: 0.45 })],
      }),
      relic: form('ashvulture', 'relic', {
        kind: 'bell', name: '灰烬·送行钟', desc: '钟身铸满送别的姓名，声音却意外地温柔。', stats: { spi: 0.06, luck: 0.05, critDmg: 0.05 },
        passive: { desc: '击败敌人时钟声自鸣，令 5 米内其余敌人露出破绽 4 秒（每 2 秒一次）。', procs: [{ on: 'kill', icd: 2, desc: '钟自鸣', ops: [{ op: 'nova', radius: 5, shape: 'ring', payload: hit(0.2, { status: [st('mark', 4)] }) }] }] },
        skill: { name: '丧钟七响', desc: '第一声钟响击中目标，随后在 9 米内的敌人间连响六次，声声烙下破绽与虚弱；2.5 秒后末声落定，方圆 9 米皆惊惧奔逃，残血者就此安息。', life: '钟声也在树木与矿石间传荡，一口气震动数处资源；末声扫过之地，暗藏的宝物与机关会随之显形。',
          element: 'fire', tags: ['area', 'control', 'life'], cd: 15, cost: 26, anim: 'raise',
          ops: [
            { op: 'chain', jumps: 6, jumpRange: 9, falloff: 1, range: 16, shape: 'ring', payload: hit(1.5, { status: [st('mark', 6), st('weaken', 4)], world: { chop: 3, mine: 3, reap: 1.5 } }) },
            { op: 'nova', at: 'self', delay: 2.5, radius: 9, shape: 'ring', payload: hit(2.6, { execute: 0.18, status: [st('fear', 1.8)], world: { reveal: 1.5, heat: 1 } }) },
          ] },
        awaken: [aw('钟声多传两人', { k: 'multi', add: 2 }), aw('丧钟回响：末声之后再送一程（45% 威力）', { k: 'echo', times: 1, delay: 1.2, power: 0.45 })],
      }),
    },
    rune: { id: 'ashvulture', name: '枭首', desc: '幻技斩杀生命低于 12% 的敌人（对界主改为双倍伤害），暴击伤害 +20%。', life: '采伐、采掘、收割幻技下手更狠，作用量 +25%；立于纹柱时，灵枢柱作用量 +25%，效率 +30%。', mods: [{ k: 'execute', v: 0.12 }, { k: 'crit', rate: 0.03, dmg: 0.2 }, { k: 'world', mul: 1.25 }] },
    ult: {
      name: '真身·劫灰巨鹫', desc: '化为翼蔽长空的劫火巨鹫，左键抛落燃羽、专取残命；期间攻击吸血，幻技斩杀线提高，所过之处皆成火场。', dur: 12, stats: { atk: 0.3, move: 0.35, leech: 0.1, critDmg: 0.2 },
      start: [{ op: 'launch', up: 6, glide: 12 }, { op: 'nova', at: 'self', radius: 7, shape: 'fireball', payload: hit(2.3, { execute: 0.2, status: [st('burn', 6, 3)], world: { heat: 4, reap: 3 } }) }, { op: 'proj', at: 'self', delay: 0.4, pattern: 'rain', count: 10, area: 7, speed: 20, radius: 1, dist: 16, shape: 'feather', payload: hit(0.5, { gauge: 0.5, world: { heat: 0.8 } }) }],
      basic: [{ op: 'proj', count: 2, spread: 0.25, speed: 28, radius: 0.55, dist: 22, pierce: 1, shape: 'feather', payload: hit(0.4, { gauge: 0.5, execute: 0.1, status: [st('burn', 3, 1, 0.4, 0.12)], world: { reap: 1.5, chop: 1 } }), onEnd: [{ op: 'nova', radius: 1.8, shape: 'flame', payload: hit(0.15, { gauge: 0.3, world: { heat: 0.4 } }) }] }], basicInterval: 0.48,
      mods: [{ k: 'execute', v: 0.1 }, { k: 'trail', element: 'fire', dur: 3, power: 0.22 }],
    },
    attacks: [
      { id: 'swoop', name: '掠食俯冲', ops: [{ op: 'dash', dist: 11, time: 0.5, width: 1.4, shape: 'bird', payload: hit(1.25, { knock: 1, execute: 0.1 }) }], min: 4, range: 11, cd: 5, windup: 0.7, tele: { kind: 'line', size: 11, at: 'self' }, weight: 3 },
      { id: 'ashfall', name: '落烬', ops: [{ op: 'zone', at: 'aim', range: 13, radius: 2.6, dur: 4, tick: 0.6, shape: 'smoke', payload: hit(0.24, { status: [st('burn', 3, 1), st('blind', 0.8)] }) }], min: 3, range: 13, cd: 8, windup: 0.8, tele: { kind: 'circle', size: 2.6, at: 'target' }, weight: 2 },
      { id: 'peck', name: '啄裂', ops: [{ op: 'melee', reach: 2.6, angle: 1, hits: 2, interval: 0.22, shape: 'fang', payload: hit(0.6, { status: [st('bleed', 4, 1)] }) }], range: 2.6, cd: 2.4, windup: 0.45, tele: { kind: 'cone', size: 2.6, angle: 1, at: 'self' }, weight: 3 },
    ],
    companion: { role: 'assault', aura: { dmgDealt: 0.04, critDmg: 0.06 }, desc: '总在最高处盘旋，专挑血量见底的敌人下手；你收获战利品时，它会郑重地低一低头。' },
    work: { reap: 3, haul: 2, heat: 1 },
    ranch: { product: 'feather', every: 220, feed: ['meat'], likes: ['bone', 'meat'] },
    temper: 'aggressive', active: 'day', capture: { base: 0.28, hint: '它总跟着残局走。先留一只重伤的猎物在地上，等它落下啄食时再动手。' },
    drops: [{ item: 'feather', n: [2, 3], chance: 1 }, { item: 'bone', n: [1, 2], chance: 0.6 }, { item: 'sulfur', n: [1, 2], chance: 0.35 }],
  },

  // ─────────────── 11 琉璃甲虫 ───────────────
  {
    id: 'glassscarab', no: 11, name: '琉璃甲虫', title: '日轮匠人', element: 'light', family: 'bug', rarity: 3, world: 'ember',
    desc: '把整片沙漠的正午推成一粒发光的球，再小心翼翼滚回家去。它的背甲是天底下最好的琉璃，照得见人影，也照得见谎话。',
    base: { hp: 105, atk: 95, def: 140, spi: 105, spd: 4 },
    body: { plan: 'beetle', size: 0.75, colors: { main: '#37b6b0', belly: '#f6e7c1', accent: '#d9a22e', glow: '#fff3a6', eye: '#20304f' }, prop: { head: 0.9, legs: 0.9, plump: 1.2, body: 1.1 }, features: ['wings:crystal', 'back:crystal', 'horns:single', 'mark:swirl', 'aura:sparks'] },
    signature: 'armor',
    forms: {
      weapon: form('glassscarab', 'weapon', {
        kind: 'ring', name: '流璃·日轮环', desc: '一对打磨到极薄的琉璃圆环，静置时会自己慢慢转向太阳。', stats: { atk: 0.05, crit: 0.05, harvest: 0.05 },
        passive: { desc: '暴击时碎光折射，弹向附近 2 名敌人（每 1.2 秒一次）。', procs: [{ on: 'crit', icd: 1.2, desc: '碎光折射', ops: [{ op: 'chain', at: 'origin', jumps: 2, jumpRange: 8, shape: 'prism', payload: hit(0.3, { gauge: 0.4 }) }] }] },
        skill: { name: '飞轮折影', desc: '掷出一双日轮环，在敌人与墙壁间弹射至多 5 次，自行寻敌；每次磕碰都迸出一圈碎光，灼伤近旁之敌。', life: '放进矿洞里最是好用：飞环在矿脉与岩壁间来回磕碰，处处开采，所到之处亮如白昼。',
          element: 'light', tags: ['proj', 'area', 'life'], cd: 7.5, cost: 17, anim: 'throw',
          ops: [{ op: 'proj', count: 2, spread: 0.45, speed: 22, radius: 0.6, dist: 34, bounce: 5, homing: 3, shape: 'ring', payload: hit(1, { gauge: 0.6, world: { mine: 1.8, reap: 1, light: 1 } }), onHit: [{ op: 'nova', radius: 1.8, shape: 'prism', payload: hit(0.3, { gauge: 0.2, world: { light: 0.5, mine: 0.4 } }) }] }] },
        awaken: [aw('多弹射 2 次', { k: 'bounce', add: 2 }), aw('再添一轮，且越弹越快越利', { k: 'multi', add: 1 }, { k: 'grow', v: 0.02 })],
      }),
      armor: form('glassscarab', 'armor', {
        kind: 'crystal', name: '万象·琉璃甲', desc: '通体剔透的虫甲，站在阳光里，人便不见了，只剩一团虹。', stats: { def: 0.12, res_light: 0.15, heatRes: 6 },
        passive: { desc: '受击时甲面闪耀，有三成几率令 3.5 米内敌人目眩 1.2 秒（每 4 秒一次）。', procs: [{ on: 'hurt', chance: 0.3, icd: 4, desc: '甲面闪耀', ops: [{ op: 'nova', at: 'self', radius: 3.5, shape: 'sun', payload: hit(0.2, { status: [st('blind', 1.2)] }) }] }] },
        skill: { name: '琉璃折光', desc: '周身立起琉璃晶壁 6 秒：厚盾承伤，每 1.5 秒吞下周遭飞矢化为灵力；每挨一击便折出一道光束，在 9 米内的敌人间连射数次；晶壁散去时八面棱光齐发。', life: '晶壁通明如昼，夜里走进田中，6 米内的作物照样生长；光照之下，隐匿的宝物与机关无处可藏。',
          element: 'light', tags: ['guard', 'buff', 'proj', 'life'], cd: 15, cost: 26, anim: 'guard',
          ops: [
            ...[0, 1.5, 3, 4.5].map(delay => ({ op: 'special' as const, id: 'absorb' as const, at: 'self' as const, delay, radius: 4.5, power: 0.1 })),
            { op: 'buff', who: 'self', dur: 6, id: 'glassscarab_wall', name: '琉璃晶壁', shield: 2, status: [st('fortify', 6)], procs: [{ on: 'hurt', icd: 0.6, desc: '折光', ops: [{ op: 'chain', at: 'self', jumps: 3, jumpRange: 9, shape: 'prism', payload: hit(0.42, { gauge: 0.5 }) }] }] },
            { op: 'zone', at: 'self', follow: true, radius: 6, dur: 6, tick: 1, shape: 'prism', payload: hit(0.14, { gauge: 0.2, world: { light: 1, grow: 4, reveal: 0.6 } }) },
            { op: 'proj', at: 'self', delay: 6, pattern: 'ring', count: 8, speed: 28, radius: 0.5, dist: 20, bounce: 1, homing: 2, shape: 'prism', payload: hit(0.55, { world: { mine: 1, light: 1 } }) },
          ] },
        awaken: [aw('晶壁更厚：施放时额外获得护盾', { k: 'guard', shield: 1 }), aw('棱光 +2，且折光轮换元素', { k: 'multi', add: 2 }, { k: 'prism' })],
      }),
      wing: form('glassscarab', 'wing', {
        kind: 'crystal', name: '三棱·流光翅', desc: '薄如蝉翼的四片棱晶，光穿过时会分成七份，人穿过时会分成三段。', stats: { move: 0.05, crit: 0.04, cdr: 0.02 },
        passive: { desc: '闪避时留下一枚折光，照亮并刺伤 2.5 米内敌人，暴击伤害 +15% 持续 2 秒（每 2 秒一次）。', procs: [{ on: 'dash', icd: 2, desc: '留光', ops: [{ op: 'nova', at: 'self', radius: 2.5, shape: 'prism', payload: hit(0.25, { gauge: 0.4, world: { light: 1 } }) }, { op: 'buff', who: 'self', dur: 2, id: 'glassscarab_glint', name: '留光', stats: { critDmg: 0.15 } }] }] },
        skill: { name: '三折流光', desc: '化作一束光，在 0.7 秒内沿瞄准方向连折三段，每段 5.5 米；每个折点都爆开一朵虹光致盲敌人，最后一折迸射六道棱光。', life: '三折十余米，足以越过峡谷与高墙；每个折点都会照亮四周，让附近隐藏的宝物显形。',
          element: 'light', tags: ['move', 'area', 'control', 'life'], cd: 10, cost: 20, anim: 'dash',
          ops: [
            { op: 'blink', dist: 5.5, shape: 'prism', onEnd: [{ op: 'nova', radius: 2.8, shape: 'prism', payload: hit(1.2, { status: [st('blind', 1)], world: { light: 1, reveal: 1 } }) }] },
            { op: 'blink', delay: 0.35, dist: 5.5, shape: 'prism', onEnd: [{ op: 'nova', radius: 2.8, shape: 'prism', payload: hit(1.2, { status: [st('blind', 1)], world: { light: 1, reveal: 1 } }) }] },
            { op: 'blink', delay: 0.7, dist: 5.5, shape: 'prism', onEnd: [
              { op: 'nova', radius: 3.4, shape: 'sun', payload: hit(1.8, { status: [st('blind', 1.5)], world: { light: 1, reveal: 1 } }) },
              { op: 'proj', pattern: 'ring', count: 6, speed: 26, radius: 0.4, dist: 12, pierce: 1, shape: 'prism', payload: hit(0.45, { gauge: 0.4, world: { light: 0.5 } }) },
            ] },
          ] },
        awaken: [aw('每段折得更远', { k: 'range', mul: 1.25 }), aw('光留残影：残影以四成威力同折', { k: 'clone', power: 0.4, dur: 3 })],
      }),
      relic: form('glassscarab', 'relic', {
        kind: 'mirror', name: '聚阳·琉璃镜', desc: '凹面琉璃镜，能把一整个下午的日头收进指甲大的一点里。', stats: { spi: 0.07, farm: 0.05, craft: 0.05 },
        passive: { desc: '施放幻技后镜面余辉不散，催长 5 米内作物，夜间亦然（每 4 秒一次）。', procs: [{ on: 'cast', icd: 4, desc: '余辉', ops: [{ op: 'nova', at: 'self', radius: 5, shape: 'sun', payload: hit(0, { gauge: 0, world: { light: 1, grow: 6 } }) }] }] },
        skill: { name: '聚光成灼', desc: '立起一面聚阳镜，9 秒内不断转向最近的敌人，将日光聚作 15 米灼热光束，贯穿一线并削弱护甲；镜下始终留着一圈暖光。', life: '镜下便是一方永昼：5 米内的作物日夜生长，熔炉灶台借聚起的日光也能烧旺，出活快上一倍。',
          element: 'light', tags: ['summon', 'beam', 'zone', 'life'], cd: 17, cost: 28, anim: 'raise',
          ops: [
            { op: 'summon', kind: 'totem', at: 'aim', range: 9, count: 1, dur: 9, hp: 0.8, interval: 1.5, reach: 15, shape: 'mirror', ops: [{ op: 'beam', length: 15, width: 0.8, dur: 0.9, tick: 0.3, shape: 'sun', payload: hit(0.3, { gauge: 0.3, status: [st('armorBreak', 3)], world: { heat: 1, light: 1, mine: 0.6 } }) }] },
            { op: 'zone', at: 'aim', range: 9, radius: 5, dur: 9, tick: 1, shape: 'sun', payload: hit(0.08, { gauge: 0.2, world: { light: 1, grow: 5, heat: 0.8 } }) },
          ] },
        awaken: [aw('聚阳镜多立 35% 时间', { k: 'dur', mul: 1.35 }), aw('双镜对照：多立一面镜子', { k: 'multi', add: 1 })],
      }),
    },
    rune: { id: 'glassscarab', name: '折射', desc: '投射物多弹射 2 次；任何幻技命中后都折出一道光，跃向附近 2 个目标，造成 50% 威力。', life: '采掘、收割、浇灌的作用会跃向附近 2 处资源或作物；立于纹柱时，灵枢柱额外作用 2 个目标。', mods: [{ k: 'bounce', add: 2 }, { k: 'chain', jumps: 2, power: 0.5 }] },
    ult: {
      name: '真身·日轮圣甲', desc: '托举一轮小日，化身琉璃圣甲：左键射出弹射日珠，周身晶壁折返伤害；期间幻技多弹射两次，并轮换元素。', dur: 13, stats: { def: 0.4, atk: 0.22, crit: 0.1 },
      start: [{ op: 'nova', at: 'self', radius: 7, shape: 'sun', payload: hit(2.4, { status: [st('blind', 3), st('mark', 6)], world: { light: 3, reveal: 2, grow: 20 } }) }, { op: 'buff', who: 'allies', radius: 10, dur: 10, id: 'glassscarab_ult', name: '圣甲之辉', shield: 1.5, status: [st('reflect', 10)] }],
      basic: [{ op: 'proj', count: 1, speed: 26, radius: 0.7, dist: 26, bounce: 3, homing: 4, shape: 'sun', payload: hit(0.8, { gauge: 0.8, world: { mine: 2, reap: 1, light: 1 } }), onHit: [{ op: 'nova', radius: 1.6, shape: 'prism', payload: hit(0.15, { gauge: 0.2 }) }] }], basicInterval: 0.5,
      mods: [{ k: 'bounce', add: 2 }, { k: 'prism' }],
    },
    attacks: [
      { id: 'ram', name: '推日撞', ops: [{ op: 'dash', dist: 6, time: 0.5, width: 1.1, shape: 'sun', payload: hit(1.1, { knock: 2 }) }], range: 6, cd: 4.5, windup: 0.7, tele: { kind: 'line', size: 6, at: 'self' }, weight: 3 },
      { id: 'ray', name: '折光射线', ops: [{ op: 'beam', length: 13, width: 0.6, dur: 0.8, tick: 0.2, shape: 'prism', payload: hit(0.34) }], min: 3, range: 12, cd: 6, windup: 1, tele: { kind: 'line', size: 13, at: 'self' }, weight: 2 },
      { id: 'shell', name: '琉璃合甲', ops: [{ op: 'buff', who: 'self', dur: 5, id: 'shell', name: '合甲', shield: 1.6, status: [st('reflect', 4)] }, { op: 'nova', at: 'self', radius: 4, shape: 'sun', payload: hit(0.6, { status: [st('blind', 1.5)] }) }], range: 6, cd: 15, windup: 0.8, tele: { kind: 'circle', size: 4, at: 'self' }, weight: 1 },
    ],
    companion: { role: 'guard', aura: { def: 0.06, crit: 0.03 }, desc: '滚着一粒小太阳跟在你身后，夜路因此从不黑；敌人放箭时，它会很认真地把箭弹回去。' },
    work: { light: 4, heat: 2, craft: 2 },
    ranch: { product: 'glasssand', every: 220, feed: ['mineral', 'fruit'], likes: ['crystal', 'cactusfruit'] },
    temper: 'neutral', active: 'day', capture: { base: 0.2, hint: '合甲时伤不得，反倒会伤到自己。趁正午它专心推日、背对着你的时候绕过去；它爱极了灵晶。' },
    drops: [{ item: 'glasssand', n: [2, 4], chance: 1 }, { item: 'shell', n: [1, 2], chance: 0.7 }, { item: 'crystal', n: [1, 2], chance: 0.4 }],
  },

  // ─────────────── 12 焚岳炎犀（熔砂界主）───────────────
  {
    id: 'magmadon', no: 12, name: '焚岳炎犀', title: '熔砂界主 · 负山之兽', element: 'fire', element2: 'rock', family: 'scale', rarity: 4, world: 'ember', boss: true,
    desc: '它原本驮着一座山行走，走得太久，山活了，长出了火。熔砂界的峡谷是它踱步踩出来的，沙漠则是它有一回发脾气剩下的。',
    base: { hp: 155, atk: 130, def: 145, spi: 75, spd: 4.6 },
    body: { plan: 'quad', size: 5.2, colors: { main: '#4b3a3c', belly: '#a3482c', accent: '#241c22', glow: '#ff6a1a', eye: '#ffe07a' }, prop: { head: 1.15, body: 1.25, legs: 0.85, plump: 1.35, tail: 0.8 }, features: ['horns:single', 'back:volcano', 'armor:plate', 'mark:rune', 'tail:lizard', 'aura:flame'] },
    signature: 'armor',
    forms: {
      weapon: form('magmadon', 'weapon', {
        kind: 'cannon', name: '焚岳·吞山炮', desc: '以犀角为膛、熔核为药的重炮，每开一炮，方圆百步的鸟都要搬一次家。', stats: { atk: 0.09, dmg_fire: 0.08, move: -0.02 },
        passive: { desc: '普攻有两成五几率打出一团熔浆，在目标脚下灼烧 3 秒（每 2 秒一次）。', procs: [{ on: 'basic', chance: 0.25, icd: 2, desc: '熔浆飞溅', ops: [{ op: 'zone', at: 'target', radius: 1.8, dur: 3, tick: 0.6, shape: 'flame', payload: hit(0.12, { gauge: 0.3, world: { heat: 0.6 } }) }] }] },
        skill: { name: '熔岳重炮', desc: '轰出一整块烧红的山岩，划弧落地后炸裂：重创 4 米内敌人，迸出六块碎岩四散砸落，弹坑化作熔池，灼烧 5 秒。', life: '一炮炸平 4 米内的寻常岩堆，硬矿也要塌去一半；熔池能把落在里面的炉子烧得通红，也能隔空烧化冰封宝箱。',
          element: 'fire', tags: ['proj', 'area', 'zone', 'life'], cd: 10, cost: 28, cast: 0.35, anim: 'shoot',
          ops: [{ op: 'proj', count: 1, speed: 25, gravity: 9, radius: 0.9, dist: 32, shape: 'boulder', payload: hit(1.4, { knock: 3, world: { mine: 4 } }), onEnd: [
            { op: 'nova', radius: 4, shape: 'fireball', payload: hit(1.5, { lift: 1.2, status: [st('burn', 4, 1)], world: { mine: 6, heat: 2.5, chop: 2 } }) },
            { op: 'zone', radius: 3.6, dur: 5, tick: 0.5, shape: 'flame', payload: hit(0.12, { gauge: 0.3, world: { heat: 0.8, mine: 0.3 } }) },
            { op: 'proj', pattern: 'ring', count: 6, speed: 10, gravity: 14, radius: 0.5, dist: 8, shape: 'rock', payload: hit(0.3, { world: { mine: 1.5 } }) },
          ] }] },
        awaken: [aw('熔池更广更久', { k: 'area', mul: 1.2 }, { k: 'dur', mul: 1.2 }), aw('以血催炉：威力 +35%，每炮消耗 4% 生命', { k: 'overcharge', mul: 1.35, hpCost: 0.04 })],
      }),
      armor: form('magmadon', 'armor', {
        kind: 'plate', name: '火山·负岳铠', desc: '背甲上驮着一座袖珍火山。睡觉时请务必侧躺。', stats: { def: 0.14, hp: 0.08, coldRes: 12, move: -0.03 },
        passive: { desc: '受击时山口溢浆，在脚下留下 3 秒熔火（每 4 秒一次）。', procs: [{ on: 'hurt', icd: 4, desc: '山口溢浆', ops: [{ op: 'zone', at: 'self', radius: 2.6, dur: 3, tick: 0.6, shape: 'flame', payload: hit(0.13, { gauge: 0.3, status: [st('burn', 2, 1, 0.4)], world: { heat: 0.8 } }) }] }] },
        skill: { name: '火山之怒', desc: '怒吼着引来 9 米内所有仇敌，披上厚重岩盾坚守 8 秒；背上火山接连四次喷发，每次砸落四枚陨石，脚下大地化作熔岩。', life: '站在矿场中央放一次，陨石与熔岩轮番砸烤周遭矿脉，碎矿滚落一地；5 米内的熔炉灶台受此高热，能连着旺上三分钟。',
          element: 'fire', tags: ['guard', 'area', 'zone', 'proj', 'life'], cd: 22, cost: 40, cast: 0.3, anim: 'raise',
          ops: [
            { op: 'special', id: 'taunt', at: 'self', radius: 9, dur: 3 },
            { op: 'buff', who: 'self', dur: 8, id: 'magmadon_guard', name: '负岳', shield: 2, status: [st('fortify', 8, 2)] },
            { op: 'zone', at: 'self', radius: 5, dur: 8, tick: 1, shape: 'flame', payload: hit(0.3, { gauge: 0.5, status: [st('burn', 3, 1, 0.2)], world: { heat: 3, mine: 0.8 } }) },
            ...[0.3, 2.2, 4.1, 6].map(delay => ({ op: 'proj' as const, at: 'self' as const, delay, pattern: 'rain' as const, count: 4, area: 6.5, speed: 24, radius: 1.8, dist: 20, shape: 'meteor' as const, payload: hit(0.6, { knock: 1, status: [st('stun', 0.4)], world: { mine: 4, heat: 1.5, chop: 1.5 } }) })),
          ] },
        awaken: [aw('每次喷发多落 1 枚陨石', { k: 'multi', add: 1 }), aw('熔岳不熄：陨石坠处爆燃', { k: 'blast', radius: 2.4, power: 0.35 }, { k: 'power', mul: 1.08 })],
      }),
      wing: form('magmadon', 'wing', {
        kind: 'dragon', name: '熔膜·坠岳翼', desc: '一双冷却了一半的熔岩膜翼，飞得起来，只是不太停得下来。', stats: { move: 0.04, atk: 0.05, stamina: 0.1 },
        passive: { desc: '闪避的落脚一沉，震伤并迟缓 2.5 米内敌人（每 3 秒一次）。', procs: [{ on: 'dash', icd: 3, desc: '沉步', ops: [{ op: 'nova', at: 'self', radius: 2.5, shape: 'rock', element: 'rock', payload: hit(0.35, { element: 'rock', status: [st('slow', 1.5)], world: { mine: 1 } }) }] }] },
        skill: { name: '天外坠岳', desc: '振翼跃出 11 米，1.3 秒后以山崩之势砸落：重创并震晕 5.5 米内敌人，八道熔岩裂隙向四周奔涌，落点留下焦热大地。', life: '跳跃可越沟过墙；落地一砸抵得上五六记石镐，5.5 米内的矿脉与挡路岩堆一并遭殃。',
          element: 'fire', tags: ['move', 'area', 'control', 'life'], cd: 14, cost: 28, anim: 'leap',
          ops: [
            { op: 'launch', up: 4.6, forward: 11 },
            { op: 'buff', who: 'self', dur: 2, id: 'magmadon_fall', name: '坠势', status: [st('fortify', 2, 3)] },
            { op: 'nova', at: 'self', delay: 1.32, radius: 5.5, shape: 'meteor', payload: hit(3.2, { lift: 1.5, status: [st('stun', 1), st('burn', 4, 2)], world: { mine: 12, chop: 4, heat: 2 } }) },
            { op: 'proj', at: 'self', delay: 1.35, pattern: 'ring', count: 8, speed: 14, radius: 0.7, dist: 9, pierce: 3, shape: 'wave', payload: hit(0.6, { knock: 1, world: { mine: 1.5, till: 1 } }) },
            { op: 'zone', at: 'self', delay: 1.35, radius: 4, dur: 4, tick: 1, shape: 'flame', payload: hit(0.2, { gauge: 0.4, world: { heat: 1 } }) },
          ] },
        awaken: [aw('坠落范围 +20%', { k: 'area', mul: 1.2 }), aw('砸落时引力塌陷，把四周敌人拽向坑底', { k: 'gravity', radius: 7, force: 2.5 }, { k: 'power', mul: 1.08 })],
      }),
      relic: form('magmadon', 'relic', {
        kind: 'drum', name: '撼岳·蒙皮鼓', desc: '炎犀蜕下的旧皮蒙成的战鼓，一槌下去，连脚下的沙子都会排好队。', stats: { atk: 0.05, craft: 0.1, hp: 0.04 },
        passive: { desc: '触发元素反应时擂响一声，8 米内友方 5 秒内攻击 +6%、制作速度 +15%。', procs: [{ on: 'reaction', icd: 3, desc: '应声擂鼓', ops: [{ op: 'buff', who: 'allies', radius: 8, dur: 5, id: 'magmadon_echo', name: '鼓声', stats: { atk: 0.06, craft: 0.15 } }] }] },
        skill: { name: '擂岳催征', desc: '立起撼岳战鼓 12 秒，每 1.5 秒自擂一声：声浪灼伤 7 米内敌人并将其震退；闻鼓的友方攻击 +15%、普攻迸出烈火，你的冷却流转也快上三成。', life: '鼓声催工：12 米内的工坊与灵枢设施运转加快三成，鼓面热浪还为炉灶添火，正适合集中赶制一炉精铁。',
          element: 'fire', tags: ['summon', 'buff', 'area', 'life'], cd: 22, cost: 34, anim: 'raise',
          ops: [
            { op: 'special', id: 'overclock', at: 'self', radius: 12, dur: 12, power: 0.3 },
            { op: 'summon', kind: 'totem', at: 'self', count: 1, dur: 12, hp: 1.2, interval: 1.5, reach: 9, shape: 'totem', ops: [
              { op: 'nova', radius: 7, shape: 'wave', payload: hit(0.6, { knock: 0.8, gauge: 0.6, world: { heat: 1.2 } }) },
              { op: 'buff', who: 'allies', radius: 9, dur: 2.5, id: 'magmadon_drum', name: '战鼓', stats: { atk: 0.15, move: 0.08 }, procs: [{ on: 'basic', icd: 0.9, desc: '鼓舞烈火', ops: [{ op: 'nova', at: 'target', radius: 1.8, element: 'fire', shape: 'flame', payload: hit(0.24, { element: 'fire', gauge: 0.4, world: { heat: 0.4 } }) }] }] },
            ] },
          ] },
        awaken: [aw('鼓声更远，战鼓更久', { k: 'area', mul: 1.2 }, { k: 'dur', mul: 1.2 }), aw('擂到酣处：每次施放鼓威递增 8%，至多 4 层', { k: 'ramp', per: 0.08, max: 4 }, { k: 'guard', shield: 0.8 })],
      }),
    },
    rune: { id: 'magmadon', name: '熔心', desc: '为幻技灌注焰元素，与本命元素交织出反应，威力 +8%。', life: '任何幻技都附带强烈加热，随手便能催旺炉灶、烧化冰封、点燃圣火；先烘热矿脉再以岩系幻技开凿，更有望直接落地成锭；立于纹柱时，灵枢柱兼任焙火，效率 +21%。', mods: [{ k: 'infuse', element: 'fire', gauge: 1 }, { k: 'power', mul: 1.08 }, { k: 'world', mul: 1, add: { heat: 1.2 } }] },
    ult: {
      name: '真身·焚天岳犀', desc: '化为一座奔跑的火山，左键以独角掀翻大地；期间几乎不可撼动，幻技灌注焰元素，命中皆有陨石追落。', dur: 14, stats: { hp: 0.35, def: 0.5, atk: 0.28, coldRes: 20 },
      start: [{ op: 'special', id: 'taunt', at: 'self', radius: 12, dur: 4 }, { op: 'nova', at: 'self', radius: 8, shape: 'fireball', payload: hit(3.2, { lift: 2.5, status: [st('burn', 6, 3), st('stun', 1)], world: { mine: 15, heat: 6 } }) }, { op: 'proj', at: 'self', delay: 0.6, pattern: 'rain', count: 10, area: 9, speed: 24, radius: 2, dist: 20, shape: 'meteor', payload: hit(0.8, { world: { mine: 4, heat: 1.5 } }) }],
      basic: [{ op: 'melee', reach: 4.8, angle: 1.8, shape: 'hammer', payload: hit(1.15, { gauge: 0.6, knock: 2, world: { mine: 5, chop: 3, till: 1 } }) }, { op: 'nova', at: 'aim', range: 5, delay: 0.2, radius: 2.6, shape: 'flame', payload: hit(0.25, { gauge: 0.6, world: { heat: 0.8 } }) }], basicInterval: 0.72,
      mods: [{ k: 'infuse', element: 'fire', gauge: 1 }, { k: 'skyfall', count: 1, power: 0.4 }],
    },
    attacks: [
      { id: 'horn', name: '独角掀山', ops: [{ op: 'melee', reach: 6, angle: 1.7, shape: 'hammer', payload: hit(1.2, { lift: 1.5, knock: 2 }) }], range: 5.5, cd: 3.2, windup: 0.85, tele: { kind: 'cone', size: 6, angle: 1.7, at: 'self' }, weight: 4 },
      { id: 'rampage', name: '焚岳冲撞', ops: [{ op: 'dash', dir: 'aim', dist: 20, time: 1, width: 2.8, shape: 'fireball', payload: hit(1.9, { knock: 4.5, status: [st('burn', 4, 1)] }), trail: { radius: 1.8, dur: 6, tick: 0.6, payload: hit(0.3, { gauge: 0.4 }) }, onEnd: [{ op: 'nova', radius: 4, shape: 'rock', payload: hit(1, { knock: 2 }) }, { op: 'buff', who: 'self', dur: 2.5, id: 'rhino_stuck', name: '撞势未消', status: [st('armorBreak', 2.5, 2), st('slow', 2.5)] }] }], min: 8, range: 21, cd: 13, windup: 1.3, tele: { kind: 'line', size: 20, at: 'self' }, weight: 3 },
      { id: 'spew', name: '熔渣三吐', ops: [{ op: 'proj', pattern: 'burst', count: 3, interval: 0.4, spread: 0.25, speed: 15, gravity: 8, radius: 0.8, dist: 20, shape: 'boulder', payload: hit(1.1, { knock: 1 }), onEnd: [{ op: 'zone', radius: 2.4, dur: 5, tick: 0.6, shape: 'flame', payload: hit(0.28, { gauge: 0.4 }) }] }], min: 5, range: 18, cd: 8, windup: 0.9, tele: { kind: 'circle', size: 2.4, at: 'target' }, weight: 3 },
      { id: 'quake', name: '踏岳震', ops: [{ op: 'nova', at: 'self', radius: 7, shape: 'rock', element: 'rock', payload: hit(1.4, { element: 'rock', knock: 2.5, status: [st('slow', 2)] }) }], range: 6.5, cd: 10, windup: 1.1, tele: { kind: 'circle', size: 7, at: 'self' }, weight: 2 },
      { id: 'meteors', name: '火山雨', ops: [0, 0.8, 1.6].map(delay => ({ op: 'proj' as const, at: 'target' as const, range: 26, delay, pattern: 'rain' as const, count: 4, area: 6, speed: 13, radius: 2, dist: 18, shape: 'meteor' as const, payload: hit(1.1, { status: [st('burn', 3, 1)] }) })), range: 24, cd: 15, windup: 1.2, tele: { kind: 'circle', size: 6, at: 'target' }, phase: 2, weight: 3 },
      { id: 'vents', name: '地火囚笼', ops: [{ op: 'summon', kind: 'totem', at: 'target', range: 20, count: 4, dur: 14, hp: 0.06, interval: 2.4, reach: 10, shape: 'pillar', ops: [{ op: 'nova', radius: 3.4, shape: 'flame', payload: hit(0.45, { gauge: 0.5, knock: 1 }) }] }], range: 20, cd: 26, windup: 1.3, tele: { kind: 'circle', size: 5, at: 'target' }, phase: 2, weight: 2 },
      { id: 'cataclysm', name: '焚天', ops: [{ op: 'nova', at: 'self', radius: 13, shape: 'fireball', payload: hit(2.8, { lift: 3, knock: 3, status: [st('burn', 4, 2)] }) }, { op: 'proj', at: 'self', delay: 0.8, pattern: 'ring', count: 14, speed: 9, radius: 0.7, dist: 24, shape: 'fireball', payload: hit(0.9) }, { op: 'buff', who: 'self', delay: 1, dur: 5, id: 'rhino_spent', name: '火山歇息', status: [st('armorBreak', 5, 2)] }], range: 16, cd: 32, windup: 3, tele: { kind: 'circle', size: 13, at: 'self' }, phase: 3, weight: 3 },
    ],
    companion: { role: 'guard', aura: { def: 0.08, atk: 0.04, coldRes: 6 }, desc: '收起山势，只驮着一座小丘跟着你；它不爱吭声，但所有冲你来的东西，都得先撞过它。' },
    work: { heat: 5, mine: 4, guard: 4 },
    ranch: { product: 'magmacore', every: 420, feed: ['mineral', 'spirit'], likes: ['obsidian', 'emberbar'] },
    temper: 'territorial', active: 'any', capture: { base: 0.13, hint: '冲撞过后撞势未消，甲缝大开；焚天之后火山歇息五秒，更是良机。水、岩之术于它皆有奇效，败阵后速以契符相邀。' },
    drops: [{ item: 'magmacore', n: [2, 3], chance: 1 }, { item: 'emberore', n: [6, 10], chance: 1 }, { item: 'obsidian', n: [3, 5], chance: 1 }, { item: 'scale', n: [3, 5], chance: 0.8 }, { item: 'talisman2', n: [1, 3], chance: 0.6 }],
  },

  // ─────────────── 49 剑冢灵（葬剑古墟专属）───────────────
  {
    id: 'swordspirit', no: 49, name: '剑冢灵', title: '无主万剑', element: 'rock', family: 'spirit', rarity: 4, world: 'tomb',
    desc: '主人都已不在了，剑还记得招式。千年来它们在古墟里彼此喂招，久而久之，竟凑出了一个人的脾气：话少、心直、见不得人握剑的手势不对。',
    base: { hp: 95, atk: 160, def: 105, spi: 140, spd: 5.8 },
    body: { plan: 'swords', size: 1.7, colors: { main: '#8f9bb0', belly: '#d8dde6', accent: '#7d2f36', glow: '#8ff0ff', eye: '#ffffff' }, prop: { body: 1.1, head: 1, wings: 1.1 }, features: ['aura:souls', 'mark:rune', 'scarf'], hover: 0.7 },
    signature: 'weapon',
    forms: {
      weapon: form('swordspirit', 'weapon', {
        kind: 'sword', name: '无主·万剑归', desc: '剑冢里最旧的一柄，锈得看不清铭文；可只要出鞘，满山的剑都会应声。', stats: { atk: 0.1, crit: 0.05 },
        passive: { desc: '暴击时一柄古剑自虚空斩落，追加一击（每 1 秒一次）。', procs: [{ on: 'crit', icd: 1, desc: '古剑应声', ops: [{ op: 'proj', at: 'target', pattern: 'rain', count: 1, area: 0.3, speed: 30, radius: 0.9, dist: 12, shape: 'sword', payload: hit(0.4, { gauge: 0.4, world: { mine: 1, chop: 1 } }) }] }] },
        skill: { name: '万剑归宗', desc: '九柄古剑先行坠落，封锁瞄准之地；随后剑阵护身 9 秒，每次普攻都有双剑脱阵追刺敌人；阵尽之时，万剑合一，一剑贯出 28 米。', life: '剑阵在身时，普攻砍树敲矿亦有双剑相随，自行寻向近处的树与石；收阵一剑能贯穿一整排古木与矿脉。',
          element: 'rock', tags: ['proj', 'buff', 'area', 'life'], cd: 18, cost: 32, anim: 'raise',
          ops: [
            { op: 'proj', at: 'aim', range: 16, pattern: 'rain', count: 9, area: 3.6, speed: 30, radius: 0.9, dist: 16, shape: 'sword', payload: hit(0.3, { gauge: 0.4, world: { mine: 1.5, chop: 1.5 } }) },
            { op: 'buff', who: 'self', dur: 9, id: 'swordspirit_array', name: '万剑阵', stats: { crit: 0.08 }, procs: [{ on: 'basic', icd: 0.45, desc: '双剑追刺', ops: [{ op: 'proj', at: 'self', count: 2, spread: 1.2, speed: 28, radius: 0.35, dist: 20, homing: 10, shape: 'sword', payload: hit(0.14, { gauge: 0.25, world: { mine: 1, chop: 1, reap: 1 } }) }] }] },
            { op: 'proj', at: 'self', delay: 9, count: 1, speed: 44, radius: 1.4, dist: 28, pierce: 20, shape: 'sword', payload: hit(2, { knock: 2, world: { mine: 5, chop: 5, reap: 3 } }) },
          ] },
        awaken: [aw('剑阵多留 25%，坠剑更密', { k: 'dur', mul: 1.25 }, { k: 'multi', add: 1 }), aw('剑意通玄：贯穿 +3，暴伤 +35%', { k: 'pierce', add: 3 }, { k: 'crit', rate: 0.05, dmg: 0.35 })],
      }),
      armor: form('swordspirit', 'armor', {
        kind: 'exo', name: '残铠·祭剑骨', desc: '由断剑拼成的骨甲，没有一处护住要害——它的旧主信奉的是先出手。', stats: { atk: 0.06, crit: 0.05, def: 0.04 },
        passive: { desc: '受击时断剑反噬攻击者，使其流血 4 秒（每 1.5 秒一次）。', procs: [{ on: 'hurt', icd: 1.5, desc: '断剑反噬', ops: [{ op: 'proj', at: 'self', count: 1, speed: 26, radius: 0.35, dist: 14, homing: 10, shape: 'shard', payload: hit(0.35, { status: [st('bleed', 4, 1)] }) }] }] },
        skill: { name: '以身祭剑', desc: '折甲为锋，入祭剑之势 8 秒：暴击率 +18%、暴伤 +35%、吸血 8%，但受到伤害 +8%；期间每次暴击都引一柄巨剑自天劈落，震伤周围。', life: '祭剑时采集效率 +50%，每采尽一处资源，剑气便横扫 3.2 米，连带斩凿相邻的矿与木。',
          element: 'rock', tags: ['buff', 'area', 'life'], cd: 16, cost: 26, anim: 'raise',
          ops: [
            { op: 'nova', at: 'self', radius: 3.6, shape: 'sword', payload: hit(1.6, { knock: 2, world: { mine: 3, chop: 3 } }) },
            { op: 'buff', who: 'self', dur: 8, id: 'swordspirit_rite', name: '祭剑', shield: 1.4, stats: { crit: 0.18, critDmg: 0.35, leech: 0.08, dmgTaken: 0.08, harvest: 0.5 }, procs: [
              { on: 'crit', icd: 0.9, desc: '巨剑天降', ops: [{ op: 'proj', at: 'target', pattern: 'rain', count: 1, area: 0.2, speed: 32, radius: 1.6, dist: 14, shape: 'sword', payload: hit(0.75, { gauge: 0.5, world: { mine: 2, chop: 2 } }) }] },
              { on: 'harvest', icd: 0.5, desc: '剑气横扫', ops: [{ op: 'nova', radius: 3.2, shape: 'sword', payload: hit(0, { gauge: 0, world: { mine: 3, chop: 3, reap: 2 } }) }] },
            ] },
          ] },
        awaken: [aw('祭剑之势延长 30%', { k: 'dur', mul: 1.3 }), aw('不死不休：斩杀 10% 以下残敌，每次施放威力 +6%，至多 5 层', { k: 'execute', v: 0.1 }, { k: 'ramp', per: 0.06, max: 5 })],
      }),
      wing: form('swordspirit', 'wing', {
        kind: 'board', name: '青冥·御风剑', desc: '一柄宽得能站人的重剑，据说原主嫌它太沉，从没用来砍过谁。', stats: { move: 0.08, stamina: 0.15, crit: 0.03 },
        passive: { desc: '闪避即剑步：掠出一道 6 米剑气，斩伤前方敌人（每 2 秒一次）。', procs: [{ on: 'dash', icd: 2, desc: '剑步', ops: [{ op: 'proj', at: 'self', count: 1, speed: 24, radius: 0.8, dist: 6, pierce: 5, shape: 'wave', payload: hit(0.32, { gauge: 0.4, world: { chop: 1, reap: 1 } }) }] }] },
        skill: { name: '御剑凌虚', desc: '踏剑而起，剑气荡开近敌，随后御风滑翔 9 秒、移速大增；飞过之处剑雨如丝，一路坠向身下的敌人；贴近地面时，剑气更会割伤 3.2 米内之敌。', life: '出门远行的首选：借一口剑气越海横渡、登临绝壁；贴地低掠时，身下剑雨顺手割草伐木。',
          element: 'wind', tags: ['move', 'zone', 'life'], cd: 15, cost: 26, anim: 'leap',
          ops: [
            { op: 'nova', at: 'self', radius: 3.6, shape: 'sword', payload: hit(1.6, { knock: 2, lift: 1, world: { chop: 2, reap: 2 } }) },
            { op: 'launch', up: 6, glide: 9 },
            { op: 'buff', who: 'self', dur: 9, id: 'swordspirit_ride', name: '御剑', stats: { move: 0.35 }, status: [st('feather', 9)] },
            { op: 'zone', at: 'self', follow: true, radius: 3.2, dur: 9, tick: 0.75, shape: 'sword', payload: hit(0.12, { gauge: 0.2, world: { chop: 1, reap: 1.5, mine: 0.6 } }),
              onTick: [{ op: 'proj', at: 'self', pattern: 'rain', count: 1, area: 2.4, speed: 24, radius: 1, dist: 20, shape: 'sword', payload: hit(0.3, { gauge: 0.3, world: { chop: 1, reap: 1, mine: 1 } }) }] },
          ] },
        awaken: [aw('御剑更久，剑雨更密', { k: 'dur', mul: 1.3 }, { k: 'power', mul: 1.08 }), aw('身侧四剑护航，环绕斩击', { k: 'orbit', count: 4, dur: 9, power: 0.28 })],
      }),
      relic: form('swordspirit', 'relic', {
        kind: 'chest', name: '藏锋·七星匣', desc: '乌木剑匣，内有七格，格格都空着。敲三下，便都满了。', stats: { spi: 0.06, cdr: 0.04, atk: 0.04 },
        passive: { desc: '施放幻技时有一成二几率匣鸣：每项幻技各有五成可能立即冷却完毕（每 10 秒一次）。', procs: [{ on: 'cast', chance: 0.12, icd: 10, desc: '匣中剑鸣', ops: [{ op: 'special', id: 'reset', at: 'self', power: 0.5 }] }] },
        skill: { name: '七星藏锋', desc: '匣开七剑，扇面齐出贯穿敌群；剑尽处倒插入地成剑冢，敌人踏近便拔剑冲天，将其挑飞；10 秒后诸剑归匣，把群敌一并拽回。', life: '飞剑沿途凿矿伐木；归匣的剑意牵引四方，把 12 米内散落的掉落物全数带回，连矿脉也会多吐出几块。',
          element: 'rock', tags: ['proj', 'trap', 'control', 'life'], cd: 14, cost: 28, anim: 'throw',
          ops: [
            { op: 'proj', count: 7, spread: 1, speed: 28, radius: 0.55, dist: 13, pierce: 3, shape: 'sword', payload: hit(0.7, { gauge: 0.5, world: { mine: 2, chop: 2 } }), onEnd: [{ op: 'trap', at: 'origin', count: 1, radius: 1.8, arm: 0.3, dur: 10, shape: 'sword', ops: [{ op: 'nova', radius: 2.2, shape: 'sword', payload: hit(0.95, { lift: 1.6, gauge: 0.5, world: { mine: 1.5 } }) }] }] },
            { op: 'special', id: 'magnet', at: 'self', delay: 10, radius: 12, dur: 1.2, power: 1 },
          ] },
        awaken: [aw('匣中另有两剑', { k: 'multi', add: 2 }), aw('剑出必中：飞剑自行寻敌，附带破甲', { k: 'homing', v: 5 }, { k: 'status', s: st('armorBreak', 4) })],
      }),
    },
    rune: {
      id: 'swordspirit', name: '剑意', desc: '普攻有五成几率、幻技命中有三成几率引动一柄飞剑，自行追刺，造成 40% 威力。', life: '飞剑同样会寻向近处的树木与矿石，采伐采掘时时有剑相助；立于纹柱时，灵枢柱效率 +30%。',
      mods: [
        { k: 'proc', proc: { on: 'basic', chance: 0.5, icd: 0.7, desc: '剑意·随手', ops: [{ op: 'proj', at: 'self', count: 1, speed: 28, radius: 0.35, dist: 20, homing: 10, element: 'rock', shape: 'sword', payload: hit(0.4, { element: 'rock', gauge: 0.3, world: { mine: 1.2, chop: 1.2, reap: 1 } }) }] } },
        { k: 'proc', proc: { on: 'hit', chance: 0.3, icd: 0.5, desc: '剑意·应手', ops: [{ op: 'proj', at: 'self', count: 1, speed: 28, radius: 0.35, dist: 20, homing: 10, element: 'rock', shape: 'sword', payload: hit(0.4, { element: 'rock', gauge: 0.3, world: { mine: 1.2, chop: 1.2, reap: 1 } }) }] } },
      ],
    },
    ult: {
      name: '真身·万剑之冢', desc: '散作漫天古剑，化身剑冢本尊：左键三剑连珠，剑剑索命；期间身周剑阵不息，幻技贯穿更深、暴击更烈。', dur: 12, stats: { atk: 0.35, crit: 0.15, critDmg: 0.3 },
      start: [{ op: 'proj', at: 'self', pattern: 'rain', count: 16, area: 7, speed: 30, radius: 1.1, dist: 18, shape: 'sword', payload: hit(0.7, { world: { mine: 3, chop: 3 } }) }, { op: 'orbit', count: 8, radius: 3, dur: 12, speed: 4, shape: 'sword', payload: hit(0.13, { gauge: 0.2, world: { chop: 1, mine: 1, reap: 1 } }) }],
      basic: [{ op: 'proj', pattern: 'burst', count: 3, interval: 0.07, spread: 0.3, speed: 36, radius: 0.45, dist: 26, pierce: 2, homing: 5, shape: 'sword', payload: hit(0.3, { gauge: 0.35, world: { mine: 1.2, chop: 1.2, reap: 1 } }) }], basicInterval: 0.45,
      mods: [{ k: 'pierce', add: 3 }, { k: 'crit', rate: 0.1, dmg: 0.25 }],
    },
    attacks: [
      { id: 'slash', name: '残招·斩', ops: [{ op: 'melee', reach: 3.4, angle: 2, hits: 2, interval: 0.3, shape: 'sword', payload: hit(0.75) }], range: 3.4, cd: 2.4, windup: 0.5, tele: { kind: 'cone', size: 3.4, angle: 2, at: 'self' }, weight: 3 },
      { id: 'volley', name: '残招·连珠', ops: [{ op: 'proj', pattern: 'burst', count: 5, interval: 0.14, spread: 0.2, speed: 19, radius: 0.35, dist: 18, homing: 0.8, shape: 'sword', payload: hit(0.5) }], min: 4, range: 16, cd: 6, windup: 0.7, tele: { kind: 'line', size: 16, at: 'self' }, weight: 3 },
      { id: 'grave', name: '残招·剑坠', ops: [{ op: 'proj', at: 'aim', range: 18, pattern: 'rain', count: 7, area: 3.4, speed: 16, radius: 0.9, dist: 14, shape: 'sword', payload: hit(0.85) }], min: 3, range: 18, cd: 11, windup: 1, tele: { kind: 'circle', size: 3.8, at: 'target' }, weight: 2 },
      { id: 'step', name: '残招·剑步', ops: [{ op: 'dash', dist: 10, time: 0.25, width: 1.2, shape: 'sword', payload: hit(1.3, { status: [st('bleed', 4, 2)] }), onEnd: [{ op: 'nova', radius: 2.6, delay: 0.3, shape: 'sword', payload: hit(0.7, { knock: 1 }) }] }], min: 5, range: 12, cd: 9, windup: 0.6, tele: { kind: 'line', size: 10, at: 'self' }, weight: 2 },
    ],
    companion: { role: 'assault', aura: { atk: 0.05, crit: 0.04 }, desc: '七八柄剑排在你身后，不远不近；你挥剑，它便跟着挥，像在教你，又像在向你学。' },
    work: { guard: 5, craft: 3, chop: 3 },
    ranch: { product: 'swordfrag', every: 480, feed: ['mineral', 'spirit'], likes: ['ironbar', 'crystal'] },
    temper: 'territorial', active: 'any', capture: { base: 0.1, hint: '它敬重敢近身交手的人。接完它的四式残招，趁剑步收势的一瞬把它打散，再以上品契符唤它归匣。' },
    drops: [{ item: 'swordfrag', n: [1, 3], chance: 1 }, { item: 'ironore', n: [3, 5], chance: 0.8 }, { item: 'voiddust', n: [1, 1], chance: 0.3 }, { item: 'relic_sword', n: [1, 1], chance: 0.08 }],
  },
];
