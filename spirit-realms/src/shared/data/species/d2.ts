/** 机巧界（下）：炉心傀 / 时计枭 / 千机神匠（界主） */
import type { SpeciesDef } from '../../types';
import { aw, form, hit, st } from './dsl';

export const D2: SpeciesDef[] = [
  // ─────────────── 40 炉心傀 ───────────────
  {
    id: 'furnagolem', no: 40, name: '炉心傀', title: '一炉不灭的心火', element: 'fire', family: 'mech', rarity: 2, world: 'gear',
    desc: '铜城最后一座熔炉长出了手脚。它把矿石一块块喂进胸口的炉门，炼好的铁锭在空荡荡的广场上码成墙，等着再不会来的取货人。',
    base: { hp: 125, atk: 110, def: 110, spi: 60, spd: 3.2 },
    body: { plan: 'golem', size: 2, colors: { main: '#5a3b34', belly: '#ff7a2e', accent: '#2d2422', glow: '#ffb347', eye: '#fff0a8' }, prop: { body: 1.25, head: 0.8, legs: 0.85 }, features: ['back:volcano', 'armor:plate', 'mark:rune', 'claws:big', 'aura:flame'] },
    signature: 'armor',
    forms: {
      weapon: form('furnagolem', 'weapon', {
        kind: 'cannon', name: '崩山·炉膛炮', desc: '把整只炉膛扛上了肩。炮口永远淌着一线将凝未凝的铁水。', stats: { atk: 0.08, dmg_fire: 0.06, coldRes: 5 },
        passive: { desc: '普攻 20% 几率喷出一小股炉渣，在脚前烧灼 2 秒（每 2.5 秒一次）。', procs: [{ on: 'basic', chance: 0.2, icd: 2.5, desc: '炉渣', ops: [{ op: 'zone', at: 'target', radius: 1.8, dur: 2, tick: 0.5, shape: 'flame', payload: hit(0.1, { gauge: 0.3, world: { heat: 1 } }) }] }] },
        skill: { name: '铁水浇城', desc: '炉膛洞开，朝前喷吐 9 米铁水 2 秒，边烧边可转向；收口时铁水在身前五步凝成一堵七米长的赤铁火墙，挡住来敌与飞矢，挨近者皮开肉绽。4 秒后火墙受不住自身的热，轰然炸裂，把 3.8 米内的敌人掀翻。', life: '铁水扫过的炉灶立刻旺起来，冰封的宝箱与机关当场化开；火墙能替营地临时堵上缺口，临了那一炸还可崩碎近旁的矿脉。',
          element: 'fire', tags: ['beam', 'terrain', 'area', 'life'], cd: 11, cost: 24, anim: 'cast',
          ops: [
            { op: 'beam', length: 9, width: 2, dur: 2, tick: 0.2, follow: true, shape: 'flame', payload: hit(0.18, { gauge: 0.25, status: [st('burn', 3, 1, 0.3)], world: { heat: 1.2, chop: 0.5 } }) },
            { op: 'wall', at: 'aim', range: 5, delay: 2.1, length: 7, height: 2.6, dur: 4, shape: 'flame', payload: hit(0.24, { gauge: 0.35, knock: 0.8, status: [st('burn', 3)] }) },
            { op: 'zone', at: 'aim', range: 5, delay: 2.1, radius: 2.6, dur: 4, tick: 1, shape: 'flame', payload: hit(0, { gauge: 0, world: { heat: 2.5, light: 0.5 } }), onEnd: [
              { op: 'nova', radius: 3.8, shape: 'fireball', payload: hit(1.5, { knock: 3, lift: 0.8, world: { mine: 5, heat: 8, chop: 2 } }) },
            ] },
          ] },
        awaken: [aw('铁水更烫：喷吐与火墙延长两成半，灼烧更深', { k: 'dur', mul: 1.25 }, { k: 'power', mul: 1.08 }), aw('命中处溅起铁花，迸裂成 3 滴熔珠', { k: 'split', count: 3, power: 0.22 })],
      }),
      armor: form('furnagolem', 'armor', {
        kind: 'plate', name: '不熄·炉心重铠', desc: '胸甲正中开着一扇小炉门，透过门缝能看见里面一颗缓慢搏动的火。', stats: { def: 0.1, hp: 0.08, coldRes: 18, dmg_fire: 0.05 },
        passive: { desc: '受击时炉壁迸火，烧伤 2.5 米内的敌人（每 2 秒一次）。', procs: [{ on: 'hurt', icd: 2, desc: '炉壁迸火', ops: [{ op: 'nova', at: 'self', radius: 2.5, shape: 'flame', payload: hit(0.3, { gauge: 0.4, status: [st('burn', 3)], world: { heat: 1 } }) }] }] },
        skill: { name: '过载熔炉', desc: '拉开炉门，以身为薪：自身灼烧 4 秒，换来攻击 +25%、承伤 -15% 与 1.2 倍灵力护盾。热浪逐拍外翻，烧灼 5.5 米内的敌人；炉心抵达临界后轰然爆发，席卷 8 米。', life: '爆发瞬间的热量足以让 8 米内的熔炉与灶台一口气炼完手头的活。冰封机关触之即融；身披此甲，耐寒 +18℃，在雪原上你就是一座会走路的暖炉。',
          element: 'fire', tags: ['area', 'buff', 'guard', 'life'], cd: 23, cost: 20, anim: 'channel',
          ops: [
            { op: 'buff', who: 'self', dur: 5, id: 'furnagolem_over', name: '炉心过载', shield: 1.2, stats: { atk: 0.25, dmgTaken: -0.15 }, status: [st('burn', 4, 2), st('warm', 20)] },
            { op: 'zone', at: 'self', follow: true, radius: 5.5, dur: 4, tick: 0.5, shape: 'flame', payload: hit(0.32, { gauge: 0.4, status: [st('burn', 3, 1, 0.35)], world: { heat: 4 } }) },
            { op: 'nova', at: 'self', delay: 4.2, radius: 8, shape: 'sun', payload: hit(3.8, { gauge: 1.5, knock: 5, status: [st('burn', 6, 2)], world: { heat: 40, mine: 3, chop: 2 } }) },
          ] },
        awaken: [aw('临界提前：冷却缩短 15%', { k: 'cdr', mul: 0.85 }), aw('炉门全开：再献一分血气，热浪威力 +30%', { k: 'overcharge', mul: 1.3, hpCost: 0.05 })],
      }),
      wing: form('furnagolem', 'wing', {
        kind: 'jet', name: '倒喷·双涡炉口', desc: '两只向后翻折的炉口背在肩胛，本是排烟用的，后来发现排得够猛人会飞。', stats: { move: 0.05, coldRes: 6, atk: 0.04 },
        passive: { desc: '闪避的尾焰点燃身后，原地留下 2 秒火痕（每 3 秒一次）。', procs: [{ on: 'dash', icd: 3, desc: '尾焰', ops: [{ op: 'zone', at: 'origin', radius: 1.6, dur: 2, tick: 0.5, shape: 'flame', payload: hit(0.12, { gauge: 0.3, world: { heat: 1 } }) }] }] },
        skill: { name: '倒喷离火', desc: '两只炉口朝前猛喷，扇形烈焰把 7 米内的敌人掀退 5 米；后坐力推着你无敌倒飞 8 米并跃上 4.5 米高空，原地留下一片 4 秒的火海断后。', life: '对着炉灶喷一口便是一阵猛火催炼，冻住的门闸也会化开；背身借力，正好倒跃上矮崖与屋顶。',
          element: 'fire', tags: ['move', 'melee', 'zone'], cd: 10, cost: 18, anim: 'dash',
          ops: [
            { op: 'melee', reach: 7, angle: 1.1, shape: 'flame', payload: hit(1.9, { knock: 5, status: [st('burn', 4)], world: { heat: 6, chop: 1.5 } }) },
            { op: 'zone', at: 'self', radius: 2.6, dur: 4, tick: 0.5, shape: 'flame', payload: hit(0.18, { gauge: 0.3, world: { heat: 1.5 } }) },
            { op: 'dash', delay: 0.05, dir: 'back', dist: 8, time: 0.4, invuln: true },
            { op: 'launch', delay: 0.05, up: 4.5, glide: 3 },
          ] },
        awaken: [aw('火舌更长更阔', { k: 'area', mul: 1.2 }, { k: 'range', mul: 1.2 }), aw('落稳前再补一口，威力四成五', { k: 'echo', times: 1, delay: 0.6, power: 0.45 })],
      }),
      relic: form('furnagolem', 'relic', {
        kind: 'seal', name: '百炼·火漆印', desc: '匠神给合格兵器盖的钢印。盖在人身上，人便也合格了。', stats: { craft: 0.12, coldRes: 10, atk: 0.04 },
        passive: { desc: '击败敌人时其残骸化作一炉余烬，为你回复 0.3 倍灵力生命并烘热四周（每 2 秒一次）。', procs: [{ on: 'kill', icd: 2, desc: '余烬', ops: [{ op: 'nova', radius: 3, shape: 'flame', payload: hit(0.25, { gauge: 0.3, world: { heat: 3 } }) }, { op: 'buff', who: 'self', dur: 2, id: 'furnagolem_ember', name: '余烬', heal: 0.3 }] }] },
        skill: { name: '烙铁开锋', desc: '为 12 米内的队友与随行灵兽盖下火印，兵刃烧红 12 秒：焰伤 +15%，普攻每次额外爆开一朵铁花（0.5 秒一次）；随行灵兽攻击 +20%。落印瞬间自身四周 5 米受灼烙。', life: '持红刃砍树采矿，每一击都多带一次灼凿；挖空的矿脉会迸出火星，给旁边的熔炉添一把火。火印在身，整队耐寒 +12℃，雪地里也敢扎营。',
          element: 'fire', tags: ['buff', 'area', 'life'], cd: 22, cost: 28, anim: 'smash',
          ops: [
            { op: 'nova', at: 'self', radius: 5, shape: 'hammer', payload: hit(1.6, { knock: 1.5, status: [st('burn', 4)], world: { heat: 5 } }) },
            { op: 'buff', who: 'allies', radius: 12, dur: 12, id: 'furnagolem_brand', name: '红刃', stats: { dmg_fire: 0.15, coldRes: 12 }, status: [st('warm', 12)], procs: [
              { on: 'basic', icd: 0.5, desc: '铁花', ops: [{ op: 'nova', at: 'target', radius: 1.9, shape: 'spark', payload: hit(0.24, { gauge: 0.4, world: { heat: 1.5, mine: 1, chop: 1 } }) }] },
              { on: 'harvest', icd: 0.8, desc: '崩火星', ops: [{ op: 'nova', radius: 4, shape: 'spark', payload: hit(0.2, { gauge: 0.3, world: { heat: 5 } }) }] },
            ] },
            { op: 'buff', who: 'companions', radius: 16, dur: 12, id: 'furnagolem_brand_pet', name: '红刃', stats: { atk: 0.2 } },
          ] },
        awaken: [aw('火印烙得更深，持续 +30%', { k: 'dur', mul: 1.3 }), aw('盖印时自身再得 1 倍灵力的铁皮护盾', { k: 'guard', shield: 1 }, { k: 'cdr', mul: 0.92 })],
      }),
    },
    rune: { id: 'furnagolem', name: '过载', desc: '幻技威力 +50%，代价是每次施放烧掉 6% 最大生命。', life: '采矿、伐木、加热等生活作用量同样大增；立于纹柱时，灵枢柱效率 +45%、作用量 +25%，代价是驻守灵兽每干一回活心情便差一分。', mods: [{ k: 'overcharge', mul: 1.5, hpCost: 0.06 }, { k: 'world', mul: 1.25, add: { heat: 1 } }] },
    ult: {
      name: '真身·熔心巨傀', desc: '化为一座行走的炼钢炉，落地即烧红大地；普攻变为双拳轮砸，每一拳都在地上开一朵铁花，期间幻技命中附带爆裂。', dur: 13, stats: { def: 0.4, atk: 0.25, coldRes: 30, hp: 0.15 },
      start: [{ op: 'nova', at: 'self', radius: 7, shape: 'sun', payload: hit(2.8, { knock: 4, status: [st('burn', 6, 2)], world: { heat: 30, mine: 5 } }) }, { op: 'zone', at: 'self', radius: 7, dur: 6, tick: 0.5, shape: 'flame', payload: hit(0.12, { gauge: 0.3, world: { heat: 2 } }) }],
      basic: [{ op: 'melee', reach: 4, angle: 1.6, shape: 'fist', payload: hit(0.7, { gauge: 0.6, knock: 1, world: { mine: 3, chop: 2, heat: 2 } }) }, { op: 'nova', at: 'target', delay: 0.15, radius: 2.6, shape: 'flame', payload: hit(0.6, { gauge: 0.4, lift: 0.4, world: { heat: 2, mine: 1.5 } }) }], basicInterval: 0.65, mods: [{ k: 'blast', radius: 2.2, power: 0.25 }],
    },
    attacks: [
      { id: 'punch', name: '炉拳', range: 3.2, cd: 2.6, windup: 0.7, tele: { kind: 'cone', size: 3.4, angle: 1.5 }, ops: [{ op: 'melee', reach: 3.4, angle: 1.5, shape: 'fist', payload: hit(1.3, { knock: 2 }) }] },
      { id: 'breath', name: '炉门喷火', min: 2, range: 8, cd: 8, windup: 0.9, tele: { kind: 'cone', size: 8, angle: 0.6 }, ops: [{ op: 'beam', length: 8, width: 1.8, dur: 1.6, tick: 0.2, follow: true, shape: 'flame', payload: hit(0.2, { gauge: 0.25, status: [st('burn', 3)] }) }] },
      { id: 'over', name: '炉心过载', range: 5, cd: 15, windup: 1.4, tele: { kind: 'circle', size: 5.5, at: 'self' }, ops: [{ op: 'nova', at: 'self', radius: 5.5, shape: 'sun', payload: hit(1.7, { knock: 4, status: [st('burn', 4)] }) }] },
    ],
    companion: { role: 'guard', aura: { coldRes: 8, def: 0.05 }, desc: '像一堵会冒热气的墙挡在你前面。寒夜里挨着它走，连靴子都是烫的。' },
    work: { heat: 5, craft: 3, guard: 2 },
    ranch: { product: 'ironbar', every: 420, feed: ['mineral', 'meat'], likes: ['coal', 'emberore', 'ironbar'] },
    temper: 'territorial', active: 'any', capture: { base: 0.2, hint: '炉门喷火时别站在正面，绕后等它歇火。水、岩两系能压住炉温；它最抗拒不了的是一袋上好的木炭。' },
    drops: [{ item: 'coal', n: [2, 4], chance: 1 }, { item: 'gearpart', n: [1, 2], chance: 0.6 }, { item: 'mithrilore', n: [1, 1], chance: 0.35 }, { item: 'magmacore', n: [1, 1], chance: 0.08 }],
  },
  // ─────────────── 41 时计枭 ───────────────
  {
    id: 'clockowl', no: 41, name: '时计枭', title: '替时间守夜的人', element: 'light', family: 'mech', rarity: 3, world: 'gear',
    desc: '它没有脸，只有一面瓷白的钟盘。铜城倾覆的那一刻，它把自己的指针往回拨了一格，于是至今仍活在灾难的前一秒。',
    base: { hp: 90, atk: 100, def: 90, spi: 160, spd: 6 },
    body: { plan: 'bird', size: 1.2, colors: { main: '#e9dfc3', belly: '#fffaf0', accent: '#b8862f', glow: '#ffe27a', eye: '#2f6f8f' }, prop: { head: 1.4, wings: 1.15, plump: 1.15, legs: 0.7 }, features: ['face:clock', 'ears:feather', 'wings:feather', 'tail:feather', 'back:gear', 'mark:rune'], hover: 1.2 },
    signature: 'wing',
    forms: {
      weapon: form('clockowl', 'weapon', {
        kind: 'ring', name: '子午·悬针双环', desc: '一环长一环短，正是从塔楼上拆下来的分针与时针。', stats: { spi: 0.06, crit: 0.05, farm: 0.05 },
        passive: { desc: '暴击会“跳过一格”：随机幻技有 20% 几率立刻转好（每 5 秒一次）。', procs: [{ on: 'crit', icd: 5, desc: '跳针', ops: [{ op: 'special', id: 'reset', at: 'self', power: 0.2 }] }] },
        skill: { name: '子夜十二响', desc: '以身为钟，时针化作一道 9 米金芒，自准星方向扫起，两息之间连敲十二响、转满一周，每一响都切开一个方向并迟滞敌人。子夜正点，金光震荡 8 米，四周万物静止 1.2 秒。', life: '十二道光针依次扫过四面，把夜里的庄稼照得如在正午，齐齐往上蹿；末响的金光还会照出藏起来的宝箱与机关。',
          element: 'light', tags: ['beam', 'area', 'control', 'life'], cd: 12, cost: 24, anim: 'spin',
          ops: [
            ...Array.from({ length: 12 }, (_, i) => ({ op: 'beam' as const, at: 'self' as const, delay: Math.round(i * 16) / 100, yaw: Math.round(i * Math.PI / 6 * 1000) / 1000, length: 9, width: 1.8, dur: 0.12, tick: 0.3, shape: 'clock' as const, payload: hit(1.3, { gauge: 0.5, status: [st('slow', 1.5)], world: { reap: 1, chop: 1, grow: 8, light: 1 } }) })),
            { op: 'nova', at: 'self', delay: 2.05, radius: 8, shape: 'clock', payload: hit(2.6, { world: { light: 3, reveal: 3, grow: 12 } }) },
            { op: 'special', id: 'timestop', at: 'self', delay: 2.05, radius: 8, dur: 1.2 },
          ] },
        awaken: [aw('钟盘放大两成，光针随之加粗', { k: 'area', mul: 1.2 }), aw('子夜之后又是一夜：十二响以四成威力再敲一轮', { k: 'echo', times: 1, delay: 2.4, power: 0.4 })],
      }),
      armor: form('clockowl', 'armor', {
        kind: 'cloak', name: '刻漏·羽氅', desc: '每一片羽毛底下都藏着一枚停走的小表，指着各不相同的、它想留住的时刻。', stats: { def: 0.05, spi: 0.06, cdr: 0.04, capture: 0.05 },
        passive: { desc: '挨打的瞬间时间打个趔趄：3 米内的敌人静止 0.6 秒（每 12 秒一次）。', procs: [{ on: 'hurt', icd: 12, desc: '趔趄', ops: [{ op: 'special', id: 'timestop', at: 'self', radius: 3, dur: 0.6 }] }] },
        skill: { name: '一刻千金', desc: '掀开羽氅，8 米内的敌人与飞来的弹矢尽数停摆 2 秒，你则移速 +30%、暴击 +15% 并获得护盾 4 秒。期间每次普攻都欠下一笔账——0.6 秒后在原处再斩一次。', life: '受惊逃窜的灵兽会被定在半空，正是凑近投食、贴符的时机；只要你不动手，它醒来后反而会忘了先前在怕什么（安抚野兽，提高捕捉率）。',
          element: 'light', tags: ['control', 'buff', 'guard', 'life'], cd: 18, cost: 28, anim: 'raise',
          ops: [
            { op: 'special', id: 'timestop', at: 'self', radius: 8, dur: 2 },
            { op: 'nova', at: 'self', radius: 8, shape: 'clock', payload: hit(0, { gauge: 0.1, world: { lure: 2, light: 1 } }) },
            { op: 'buff', who: 'self', dur: 4, id: 'clockowl_debt', name: '残秒', shield: 1.2, stats: { move: 0.3, crit: 0.15 }, procs: [{ on: 'basic', icd: 0.35, desc: '欠账', ops: [{ op: 'nova', at: 'target', delay: 0.6, radius: 2.4, shape: 'clock', payload: hit(0.5, { gauge: 0.5, world: { chop: 1, mine: 1 } }) }] }] },
          ] },
        awaken: [aw('停得更久：时停与残秒延长 25%', { k: 'dur', mul: 1.25 }), aw('借来的时间：施放时护盾加厚，冷却 -10%', { k: 'guard', shield: 0.6 }, { k: 'cdr', mul: 0.9 })],
      }),
      wing: form('clockowl', 'wing', {
        kind: 'feather', name: '溯光·时羽', desc: '左翼刻着昨日，右翼刻着明日。扇动时偶尔会听见自己刚才说过的话。', stats: { move: 0.07, cdr: 0.05, stamina: 0.1 },
        passive: { desc: '闪避时捞回一缕刚流走的光阴，回复 0.35 倍灵力的生命（每 6 秒一次）。', procs: [{ on: 'dash', icd: 6, desc: '捞回片刻', ops: [{ op: 'buff', who: 'self', dur: 1.5, id: 'clockowl_scoop', name: '捞回片刻', heal: 0.35 }] }] },
        skill: { name: '时光回溯', desc: '指针逆拨，回到 4 秒前的位置与生命。离去处留下一道残影引住敌人，2 秒后随错位的时间一同崩碎；落回之处荡开一圈光阴涟漪。随后 5 秒“余时”加身：移速 +25%、冷却缩减 +20%。', life: '12 米内最近 3 处被采空的矿脉、树木或草丛也会随时间一并复原，立刻能再采一遍；失足坠崖、误入毒沼，亦可反悔。',
          element: 'light', tags: ['move', 'area', 'buff', 'life'], cd: 24, cost: 28, anim: 'cast',
          ops: [
            { op: 'special', id: 'decoy', at: 'self', count: 1, dur: 2, shape: 'clock', ops: [{ op: 'nova', radius: 4.5, shape: 'clock', payload: hit(3, { knock: 1, status: [st('slow', 2)], world: { light: 2, grow: 10 } }) }] },
            { op: 'special', id: 'rewind', at: 'self', delay: 0.08, radius: 12, dur: 4, count: 3 },
            { op: 'nova', at: 'self', delay: 0.2, radius: 4, shape: 'ring', payload: hit(2.6, { knock: 3, status: [st('blind', 1.5)], world: { light: 2 } }) },
            { op: 'buff', who: 'self', dur: 5, id: 'clockowl_spare', name: '余时', stats: { move: 0.25, cdr: 0.2 } },
          ] },
        awaken: [aw('冷却缩短 15%', { k: 'cdr', mul: 0.85 }), aw('平行一瞬：分身在旁同步崩碎残影', { k: 'clone', power: 0.4, dur: 2 })],
      }),
      relic: form('clockowl', 'relic', {
        kind: 'hourglass', name: '流年·倒悬沙漏', desc: '沙子往上流的沙漏。盯着看久了，会忽然想起一件还没发生的事。', stats: { spi: 0.08, farm: 0.12, cdr: 0.04 },
        passive: { desc: '收割或采尽资源时，漏出的沙让 4 米内作物多长 15 秒（每 2 秒一次）。', procs: [{ on: 'harvest', icd: 2, desc: '漏沙', ops: [{ op: 'nova', radius: 4, shape: 'sand', payload: hit(0, { gauge: 0, world: { grow: 15 } }) }] }] },
        skill: { name: '光阴似箭', desc: '倒转沙漏，划出一方流速失常的 5 米圆地，持续 8 秒：敌人在其中飞快衰老，步伐迟缓、攻击虚弱；队友的伤口则迅速愈合。沙尽之时，积压的光阴一并崩落。', life: '圈中一瞬，庄稼一日：8 秒之内作物走完三分多钟的生长，夜里也照长不误。把它放在刚浇过水的田中央最划算。',
          element: 'light', tags: ['zone', 'heal', 'control', 'life'], cd: 18, cost: 28, anim: 'cast',
          ops: [{ op: 'zone', range: 14, radius: 5, dur: 8, tick: 0.5, shape: 'sand', payload: hit(0.24, { gauge: 0.25, heal: 0.1, status: [st('slow', 1), st('weaken', 1.5)], world: { grow: 13, light: 0.4 } }), onEnd: [{ op: 'nova', radius: 5.5, shape: 'clock', payload: hit(2.3, { status: [st('armorBreak', 5)], world: { grow: 30, light: 2 } }) }] }] },
        awaken: [aw('沙漏更大，圈地 +20%', { k: 'area', mul: 1.2 }), aw('沙尽后倒转再流一次：四成威力重演', { k: 'echo', times: 1, delay: 8, power: 0.4 })],
      }),
    },
    rune: { id: 'clockowl', name: '倒带', desc: '施放幻技后有 30% 几率把指针拨回施放之前：返还全部冷却与灵力。', life: '催苗、采矿类幻技同样可能白得一次，并额外令作物多长 10 秒；立于纹柱时，灵枢柱有近两成几率产出翻倍，效率 +15%。', mods: [{ k: 'refund', chance: 0.3 }, { k: 'world', mul: 1, add: { grow: 10 } }] },
    ult: {
      name: '真身·司辰天枭', desc: '展翼遮住日晷，登场即令 14 米内时间停摆 2 秒；普攻化为四根追踪指针，期间每个幻技都会在 0.8 秒后被时间重放一次（三成威力）。', dur: 12, stats: { spi: 0.3, atk: 0.2, cdr: 0.15, move: 0.2 },
      start: [{ op: 'special', id: 'timestop', at: 'self', radius: 14, dur: 2 }, { op: 'launch', up: 4, glide: 12 }, { op: 'nova', at: 'self', delay: 2, radius: 10, shape: 'clock', payload: hit(2.8, { status: [st('slow', 3)], world: { light: 4, grow: 60 } }) }],
      basic: [{ op: 'proj', count: 4, spread: 0.7, speed: 24, radius: 0.35, dist: 24, homing: 5, pierce: 1, shape: 'needle', payload: hit(0.3, { gauge: 0.3, world: { reap: 1, light: 0.3 } }) }], basicInterval: 0.55, mods: [{ k: 'echo', times: 1, delay: 0.8, power: 0.3 }],
    },
    attacks: [
      { id: 'hand', name: '分针飞斩', min: 3, range: 15, cd: 3, windup: 0.6, tele: { kind: 'line', size: 14 }, ops: [{ op: 'proj', count: 1, speed: 20, radius: 0.6, dist: 14, pierce: 4, boomerang: true, shape: 'needle', payload: hit(0.75, { gauge: 0.6 }) }] },
      { id: 'chime', name: '三更钟鸣', range: 12, cd: 9, windup: 0.9, tele: { kind: 'circle', size: 3.5, at: 'target' }, ops: [{ op: 'nova', at: 'aim', radius: 3.5, shape: 'clock', payload: hit(0.6, { status: [st('slow', 1.5)] }) }, { op: 'nova', at: 'aim', delay: 0.7, radius: 3.5, shape: 'clock', payload: hit(0.8, { status: [st('slow', 1.5)] }) }, { op: 'nova', at: 'aim', delay: 1.4, radius: 3.5, shape: 'clock', payload: hit(1.1, { status: [st('stun', 0.7)] }) }] },
      { id: 'skip', name: '跳帧啄击', min: 4, range: 11, cd: 7, windup: 0.6, tele: { kind: 'circle', size: 2.4, at: 'target' }, ops: [{ op: 'blink', dist: 10, onEnd: [{ op: 'melee', reach: 2.6, angle: 2.4, shape: 'clock', payload: hit(1.3, { knock: 1.5 }) }] }] },
    ],
    companion: { role: 'support', aura: { cdr: 0.06, spi: 0.05 }, desc: '栖在你肩后半步，每当你挨了重击，它就把那一秒拨慢一点点。' },
    work: { light: 4, craft: 3, grow: 3 },
    ranch: { product: 'circuit', every: 480, feed: ['spirit', 'mineral'], likes: ['stardust', 'glass', 'circuit'] },
    temper: 'neutral', active: 'night', capture: { base: 0.11, hint: '入夜才肯出巢。它会跳帧闪到你背后，盯着地上的光圈提前躲开；冻结、入梦这类让它“停下”的手段格外管用。' },
    drops: [{ item: 'circuit', n: [1, 3], chance: 1 }, { item: 'stardust', n: [1, 1], chance: 0.4 }, { item: 'powercell', n: [1, 1], chance: 0.35 }, { item: 'mechcore', n: [1, 1], chance: 0.06 }],
  },
  // ─────────────── 42 千机神匠 ───────────────
  {
    id: 'mechtitan', no: 42, name: '千机神匠', title: '百工之祖 · 机巧界主', element: 'rock', element2: 'thunder', family: 'mech', rarity: 4, world: 'gear', boss: true,
    desc: '铜城的每一扇窗都是它亲手开的。匠神给了它一千只手，却忘了给它一个停工的命令。它仍在建造，只是城里早已没有人，于是它把来访者也当成了材料。',
    base: { hp: 150, atk: 130, def: 150, spi: 70, spd: 3.4 },
    body: { plan: 'golem', size: 6.5, colors: { main: '#3f6f68', belly: '#c9a35a', accent: '#a33a2c', glow: '#7fe0ff', eye: '#ffd24a' }, prop: { body: 1.35, head: 0.75, legs: 0.85 }, features: ['face:mask', 'horns:crystal', 'back:gear', 'armor:plate', 'mark:circuit', 'claws:big', 'aura:gears'] },
    signature: 'weapon',
    forms: {
      weapon: form('mechtitan', 'weapon', {
        kind: 'hammer', name: '开物·千钧匠锤', desc: '千只手里最常用的那一只握过的锤。锤柄上刻满正字，每一画都是一座城。', stats: { atk: 0.1, craft: 0.12, harvest: 0.12 },
        passive: { desc: '普攻 20% 几率唤出一只虚影匠手，在目标头顶补上一锤（每 2 秒一次）。', procs: [{ on: 'basic', chance: 0.2, icd: 2, desc: '匠手补锤', ops: [{ op: 'nova', at: 'target', delay: 0.25, radius: 2.2, shape: 'hammer', payload: hit(0.6, { gauge: 0.5, lift: 0.6, world: { mine: 2, chop: 1 } }) }] }] },
        skill: { name: '百工天开', desc: '一锤落地，四条青铜机关臂破土而出，9 秒内轮番捶打 7 米内的敌人；一秒后，裹着雷光的主锤自虚空砸下，击飞并眩晕 6 米内的敌人 1.2 秒，雷与岩相激，磁暴自生。', life: '机关臂会沿瞄准方向把铆接石板铺成 7 段长桥，留存 18 秒，过涧跨河如履平地；它们同样替你捶矿。主锤落在自家地盘上，只会把破墙坏瓦修好。',
          element: 'rock', tags: ['summon', 'area', 'control', 'terrain', 'life'], cd: 24, cost: 36, cast: 0.35, anim: 'smash',
          ops: [
            { op: 'summon', kind: 'totem', count: 4, dur: 9, interval: 1.2, reach: 7, range: 16, shape: 'hammer', ops: [{ op: 'nova', at: 'target', radius: 2.2, shape: 'hammer', payload: hit(0.32, { gauge: 0.35, world: { mine: 1.5, charge: 0.5 } }) }] },
            { op: 'platform', kind: 'rock', radius: 1.7, count: 7, dur: 18, range: 18 },
            { op: 'nova', at: 'aim', range: 16, delay: 1, radius: 6, shape: 'hammer', payload: hit(2.8, { infuse: [{ element: 'thunder', gauge: 0.6 }], lift: 2, status: [st('stun', 1.2)], world: { mine: 7, mend: 8, till: 1 } }) },
          ] },
        awaken: [aw('再添一条机关臂，主锤落后补砸一记余震', { k: 'multi', add: 1 }), aw('锤头加装雷管，每一锤都引爆 2 米火花', { k: 'blast', radius: 2, power: 0.18 })],
      }),
      armor: form('mechtitan', 'armor', {
        kind: 'exo', name: '连城·千机甲', desc: '甲片是缩小的城砖，合身穿上，便像把一座城的城门关在了身前。', stats: { def: 0.14, hp: 0.08, craft: 0.06 },
        passive: { desc: '受击时弹出一层应急甲片，获得 0.8 倍灵力护盾并替 6 米内的墙体补缝（每 8 秒一次）。', procs: [{ on: 'hurt', icd: 8, desc: '应急甲片', ops: [{ op: 'buff', who: 'self', dur: 6, id: 'mechtitan_plate', name: '应急甲片', shield: 0.8 }, { op: 'nova', at: 'self', radius: 6, shape: 'gear', payload: hit(0, { gauge: 0, world: { mend: 4 } }) }] }] },
        skill: { name: '铁壁连城', desc: '甲片离身拼成一堵 9 米宽的城墙横在前方，墙后升起一座会嘲讽敌人的弩楼，每 0.9 秒射出一枚铁石；自身获得 2.4 倍灵力护盾 8 秒，期间每次受击都弹出 2 枚追踪甲片还以颜色。', life: '瞬间替 10 米内的建筑补上一大截耐久；守家时朝缺口一立，便凭空多出一段城墙与一座箭楼。',
          element: 'rock', tags: ['guard', 'terrain', 'summon', 'life'], cd: 20, cost: 30, anim: 'guard',
          ops: [
            { op: 'nova', at: 'self', radius: 10, shape: 'gear', payload: hit(0, { gauge: 0, world: { mend: 14 } }) },
            { op: 'wall', range: 4.5, length: 9, height: 3.2, dur: 10, shape: 'gear', payload: hit(0.8, { knock: 2 }) },
            { op: 'summon', at: 'self', kind: 'totem', count: 1, dur: 10, hp: 2, interval: 0.9, reach: 14, taunt: true, shape: 'pillar', ops: [{ op: 'proj', count: 1, speed: 26, radius: 0.5, dist: 16, pierce: 1, homing: 2, shape: 'rock', payload: hit(0.4, { gauge: 0.4, knock: 0.6 }) }] },
            { op: 'buff', who: 'self', dur: 8, id: 'mechtitan_city', name: '连城', shield: 2.4, procs: [{ on: 'hurt', icd: 0.9, desc: '弹甲', ops: [{ op: 'proj', at: 'self', count: 2, spread: 1.2, speed: 22, radius: 0.4, dist: 16, homing: 7, shape: 'shard', payload: hit(0.32, { gauge: 0.3, status: [st('armorBreak', 3)] }) }] }] },
          ] },
        awaken: [aw('城墙、弩楼与护盾多撑 30%', { k: 'dur', mul: 1.3 }), aw('加盖一座弩楼，城墙再接一段斜翼', { k: 'multi', add: 1 })],
      }),
      wing: form('mechtitan', 'wing', {
        kind: 'jet', name: '墨鸢·折叠天翼', desc: '传说中连飞三日不落的木鸢，收起来只有一把伞那么大，展开时能听见一百道榫卯依次归位。', stats: { move: 0.06, stamina: 0.15, def: 0.04 },
        passive: { desc: '闪避时遗落一枚铁蒺藜匣，敌人踏中便被钉住 1 秒（每 5 秒一次）。', procs: [{ on: 'dash', icd: 5, desc: '铁蒺藜', ops: [{ op: 'trap', at: 'origin', count: 1, radius: 1.5, arm: 0.4, dur: 8, shape: 'gear', ops: [{ op: 'nova', radius: 1.8, shape: 'shard', payload: hit(0.4, { status: [st('root', 1)] }) }] }] }] },
        skill: { name: '飞阁凌云', desc: '榫卯咬合，脚下平地升起一座两丈见方的机关飞阁，将你与 5 米内的同伴一并托上 5 米高空，起阁的气浪震晕并掀退四周敌人。飞阁悬空 14 秒，头 10 秒里阁角连弩居高临下，每秒向闯近者攒射两支重矢。', life: '临时的瞭望台、渡崖的垫脚石、躲避兽潮的高脚屋：五米高的飞阁全队都能踩。起阁一震能崩开挡路的岩堆、给机括充能，也顺手把 5 米内的房舍加固一番。',
          element: 'rock', tags: ['move', 'terrain', 'summon', 'life'], cd: 18, cost: 26, anim: 'raise',
          ops: [
            { op: 'platform', at: 'self', kind: 'rock', radius: 3.2, dur: 14, count: 1, up: 5, shape: 'gear' },
            { op: 'nova', at: 'self', radius: 5, shape: 'gear', payload: hit(2.4, { knock: 4, status: [st('stun', 0.6)], world: { mine: 5, charge: 3, mend: 2 } }) },
            { op: 'launch', at: 'self', up: 7, glide: 2, allies: 5 },
            { op: 'zone', at: 'self', radius: 8, dur: 10, tick: 1, shape: 'gear', payload: hit(0, { gauge: 0, world: { charge: 0.3 } }), onTick: [
              { op: 'proj', at: 'target', range: 14, pattern: 'rain', count: 2, interval: 0.2, area: 1, speed: 36, radius: 0.6, dist: 14, shape: 'arrow', payload: hit(0.24, { gauge: 0.25, world: { mine: 1 } }) },
            ] },
          ] },
        awaken: [aw('飞阁更阔，撑得更久', { k: 'area', mul: 1.25 }, { k: 'dur', mul: 1.35 }), aw('榫卯磨合：冷却 -15%，有 15% 几率直接返还', { k: 'cdr', mul: 0.85 }, { k: 'refund', chance: 0.15 })],
      }),
      relic: form('mechtitan', 'relic', {
        kind: 'brush', name: '点睛·天工笔', desc: '匠神画图纸用的笔，笔尖蘸的是熔化的秘银。画错的线会自己爬回正确的位置。', stats: { craft: 0.15, companion: 0.12, spi: 0.05 },
        passive: { desc: '施放幻技 20% 几率随手画出一枚机关弩，替你射击 5 秒（每 7 秒一次）。', procs: [{ on: 'cast', chance: 0.2, icd: 7, desc: '随手一笔', ops: [{ op: 'summon', at: 'self', kind: 'totem', count: 1, dur: 5, interval: 0.8, reach: 12, scale: 0.6, shape: 'arrow', ops: [{ op: 'proj', count: 1, speed: 28, radius: 0.3, dist: 14, shape: 'arrow', payload: hit(0.16, { gauge: 0.2 }) }] }] }] },
        skill: { name: '纸上生兵', desc: '凌空画就三员机关小将，点睛即活，助战 14 秒：齿轮鼠连吐弹跳齿轮，磁石蟾顶在前头嘲讽并震地，蜂巢机绕场放出追踪蜂针。', life: '三员小将各有手艺：鼠凿矿、蟾碎石松土、蜂伐木收割，闲时自去干活。落笔时墨线扫过 10 米内的设施，修补耐久并充满电。',
          element: 'rock', tags: ['summon', 'proj', 'life'], cd: 28, cost: 36, anim: 'cast',
          ops: [
            { op: 'nova', at: 'self', radius: 10, shape: 'ink', payload: hit(0, { gauge: 0, world: { mend: 10, charge: 5 } }) },
            { op: 'summon', at: 'self', kind: 'beast', species: 'gearmouse', count: 1, dur: 14, hp: 0.6, interval: 0.8, reach: 12, scale: 1.1, ops: [{ op: 'proj', element: 'thunder', count: 1, speed: 26, radius: 0.25, dist: 16, bounce: 2, shape: 'gear', payload: hit(0.19, { gauge: 0.3, world: { mine: 1.2, charge: 0.4 } }) }] },
            { op: 'summon', at: 'self', kind: 'beast', species: 'magnetoad', count: 1, dur: 14, hp: 1.6, interval: 2.8, reach: 3.6, scale: 1, taunt: true, ops: [{ op: 'nova', at: 'self', radius: 3.4, shape: 'rock', payload: hit(0.7, { gauge: 0.2, lift: 0.5, world: { mine: 4.5, till: 1 } }) }] },
            { op: 'summon', at: 'self', kind: 'beast', species: 'dronebee', count: 1, dur: 14, hp: 0.5, interval: 1.3, reach: 16, scale: 1, ops: [{ op: 'proj', element: 'thunder', count: 2, spread: 0.4, speed: 22, radius: 0.3, dist: 18, homing: 7, shape: 'missile', payload: hit(0.18, { gauge: 0.25, world: { chop: 1.2, reap: 1 } }) }] },
          ] },
        awaken: [aw('墨线更浓：小将威力与耐久 +18%', { k: 'power', mul: 1.18 }), aw('三员小将各添一名孪生弟兄', { k: 'multi', add: 1 }, { k: 'power', mul: 0.78 })],
      }),
    },
    rune: { id: 'mechtitan', name: '装配', desc: '幻技的投射物、召唤物或段数 +1，并在落点架起一座机关图腾 8 秒，每 2 秒替你重放一次该幻技（三成半威力）。', life: '把幻技“留在原地继续干活”：浇水、催苗、采矿皆可托付给图腾；立于纹柱时，灵枢柱并行目标 +1，作用持续 +40%，效率略降 3%。', mods: [{ k: 'totem', dur: 8, interval: 2, power: 0.35 }, { k: 'multi', add: 1 }, { k: 'power', mul: 0.95 }] },
    ult: {
      name: '真身·千机神匠', desc: '化为高逾城楼的千手机关神，登场砸落主锤并唤起六条机关臂；普攻变为隔空重锤，期间幻技的投射物与召唤物 +1，且落点留下机关图腾。', dur: 14, stats: { def: 0.4, atk: 0.35, hp: 0.25, craft: 0.3 },
      start: [
        { op: 'nova', at: 'self', radius: 9, shape: 'hammer', payload: hit(3.2, { lift: 2, knock: 3, status: [st('stun', 1.2)], world: { mine: 12, mend: 20 } }) },
        { op: 'summon', at: 'self', kind: 'totem', count: 6, dur: 14, interval: 1.6, reach: 9, shape: 'hammer', ops: [{ op: 'nova', at: 'target', radius: 2.4, shape: 'hammer', payload: hit(0.32, { gauge: 0.4, world: { mine: 2 } }) }] },
      ],
      basic: [{ op: 'nova', at: 'aim', range: 9, radius: 3.4, shape: 'hammer', payload: hit(1.05, { gauge: 0.7, lift: 0.6, world: { mine: 5, chop: 3, mend: 3 } }) }, { op: 'chain', element: 'thunder', at: 'target', delay: 0.12, jumps: 3, jumpRange: 6, shape: 'bolt', payload: hit(0.3, { gauge: 0.4, world: { charge: 1 } }) }], basicInterval: 0.65, mods: [{ k: 'multi', add: 1 }, { k: 'totem', dur: 5, interval: 2, power: 0.25 }],
    },
    attacks: [
      { id: 'slam', name: '锤落惊工', range: 8, cd: 4, windup: 0.95, tele: { kind: 'circle', size: 4.2, at: 'target' }, ops: [{ op: 'nova', at: 'aim', range: 9, radius: 4.2, shape: 'hammer', payload: hit(2, { lift: 1.2, knock: 2 }) }] },
      { id: 'sweep', name: '千手横扫', range: 8, cd: 7, windup: 1, tele: { kind: 'cone', size: 9, angle: 3 }, ops: [{ op: 'melee', reach: 9, angle: 3, shape: 'claw', payload: hit(1.8, { knock: 7 }) }] },
      { id: 'ballista', name: '连珠弩机', min: 7, range: 28, cd: 8, windup: 0.9, tele: { kind: 'line', size: 26 }, ops: [{ op: 'proj', pattern: 'burst', count: 12, interval: 0.12, spread: 0.28, speed: 26, radius: 0.45, dist: 30, shape: 'spear', payload: hit(0.5, { gauge: 0.3 }) }] },
      { id: 'magnet', name: '磁轨铁牢', min: 3, range: 20, cd: 14, windup: 1.2, element: 'thunder', tele: { kind: 'circle', size: 6, at: 'target' }, ops: [{ op: 'zone', at: 'aim', range: 22, radius: 6, dur: 2.2, tick: 0.25, pull: 0.7, shape: 'spark', payload: hit(0.1, { gauge: 0.3, status: [st('slow', 0.5)] }), onEnd: [{ op: 'nova', radius: 5, shape: 'bolt', payload: hit(2.2, { knock: 4, status: [st('shock', 1)] }) }] }] },
      { id: 'arms', name: '百工列阵', phase: 2, range: 30, cd: 24, windup: 1.5, weight: 1.4, tele: { kind: 'circle', size: 5, at: 'self' }, ops: [{ op: 'summon', at: 'self', kind: 'totem', count: 4, dur: 20, hp: 0.04, interval: 2, reach: 18, shape: 'hammer', ops: [{ op: 'proj', count: 1, speed: 15, radius: 0.6, dist: 22, shape: 'rock', payload: hit(0.7, { gauge: 0.5, knock: 1 }) }] }, { op: 'nova', at: 'self', radius: 6, shape: 'gear', payload: hit(1.2, { knock: 5 }) }] },
      { id: 'saw', name: '地轨飞锯', phase: 2, range: 26, cd: 13, windup: 1.1, tele: { kind: 'circle', size: 4, at: 'self' }, ops: [{ op: 'proj', at: 'self', pattern: 'ring', count: 10, speed: 11, radius: 1, dist: 24, pierce: 20, bounce: 2, shape: 'gear', payload: hit(1, { knock: 1.5, status: [st('bleed', 4)] }) }, { op: 'proj', at: 'self', delay: 1.2, pattern: 'ring', count: 8, speed: 15, radius: 0.8, dist: 24, pierce: 20, shape: 'gear', payload: hit(0.8) }] },
      { id: 'collapse', name: '天工崩坏', phase: 3, range: 40, cd: 28, windup: 2, weight: 1.6, tele: { kind: 'circle', size: 7, at: 'self' }, ops: [
        { op: 'nova', at: 'self', radius: 7, shape: 'hammer', payload: hit(2.4, { knock: 8 }) },
        { op: 'proj', at: 'self', delay: 0.6, pattern: 'rain', count: 16, interval: 0.14, area: 20, speed: 16, radius: 2.4, dist: 18, shape: 'hammer', payload: hit(1.5, { lift: 1 }) },
        { op: 'proj', at: 'aim', range: 40, delay: 1.2, pattern: 'rain', count: 6, interval: 0.6, area: 3, speed: 16, radius: 2.6, dist: 18, shape: 'hammer', payload: hit(1.7, { status: [st('stun', 0.6)] }) },
      ] },
    ],
    companion: { role: 'guard', aura: { def: 0.06, craft: 0.12, harvest: 0.06 }, desc: '缩成一人多高的匠人跟在你身后，战时顶在前头抡锤，歇脚时会忍不住替你把营地的墙角摆正。' },
    work: { craft: 5, mine: 4, power: 4, guard: 4 },
    ranch: { product: 'mechcore', every: 1800, feed: ['mineral', 'spirit'], likes: ['mechcore', 'mithrilbar', 'powercell'] },
    temper: 'aggressive', active: 'any', capture: { base: 0.05, hint: '三度重铸方肯服输。横扫时贴进它怀里，铁牢亮起先往圈外跑，立起的机关臂要尽早拆掉。胸口蓝光黯淡的那一分钟，便是它愿意换个主顾的时候。' },
    drops: [{ item: 'mechcore', n: [1, 2], chance: 1 }, { item: 'mithrilbar', n: [3, 6], chance: 1 }, { item: 'circuit', n: [3, 5], chance: 1 }, { item: 'powercell', n: [1, 3], chance: 0.8 }],
  },
];
