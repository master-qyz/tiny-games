/** 沧溟界（上）：泡泡豚 / 珊瑚龟 / 雷鳗 */
import type { SpeciesDef } from '../../types';
import { aw, form, hit, st } from './dsl';

export const B3: SpeciesDef[] = [
  // ─────────────── 19 泡泡豚 ───────────────
  {
    id: 'bubblefin', no: 19, name: '泡泡豚', title: '吹泡小仙', element: 'water', family: 'aqua', rarity: 1, world: 'tide',
    desc: '圆得没有正面。高兴时吐泡泡，生气时也吐泡泡，睡着了还吐泡泡——渔人说海上的泡沫有一半是它做的梦，戳破了会听见「咕」的一声。',
    base: { hp: 105, atk: 80, def: 90, spi: 125, spd: 4.6 },
    body: { plan: 'fish', size: 0.9, hover: 0.9, colors: { main: '#4fb4f2', belly: '#fff6e0', accent: '#ff9fb8', glow: '#b8f1ff', eye: '#1c2b4a' }, prop: { plump: 1.75, body: 0.8, tail: 0.8, head: 1.15 }, features: ['tail:fish', 'mark:spots', 'wings:small', 'aura:bubbles'] },
    signature: 'relic',
    forms: {
      weapon: form('bubblefin', 'weapon', {
        kind: 'gun', name: '咕噜·吐珠铳', desc: '一只憋红了脸的小河豚被你握在手里，扣下扳机它就吐。', stats: { farm: 0.05, atk: 0.04, spRegen: 0.05 },
        passive: { desc: '普攻时两成几率吹出一只慢悠悠的大泡：打湿敌人，也为路过的友方疗伤（每 2 秒一次）。', procs: [{ on: 'basic', chance: 0.2, icd: 2, desc: '大泡', ops: [{ op: 'proj', at: 'self', count: 1, speed: 6, radius: 1, dist: 12, pierce: 6, shape: 'bubble', payload: hit(0.4, { heal: 0.35, world: { water: 0.25 } }) }] }] },
        skill: { name: '咕噜连珠', desc: '一口气吐出 10 颗晃晃悠悠的水珠泡，自行飘向敌人，撞上后还能再弹 2 次，每一下都把目标顶得后退半步。', life: '泡泡弹到哪儿就湿到哪儿，每颗都能给作物喂上一口水，连弹三跳可浇三块田；弹过浅滩时顺带把小鱼小虾兜上来。',
          element: 'water', tags: ['proj', 'life'], cd: 7, cost: 18, anim: 'shoot',
          ops: [{ op: 'proj', pattern: 'burst', count: 10, interval: 0.09, spread: 0.55, speed: 12, radius: 0.45, dist: 20, bounce: 2, homing: 1.2, shape: 'bubble', payload: hit(0.34, { knock: 0.5, world: { water: 0.2, reap: 0.4 } }) }] },
        awaken: [aw('泡泡 +2 颗', { k: 'multi', add: 2 }), aw('泡泡破裂时分出 2 颗小泡', { k: 'split', count: 2, power: 0.3 })],
      }),
      armor: form('bubblefin', 'armor', {
        kind: 'exo', name: '鼓鼓·刺豚铠', desc: '平时松松垮垮挂在身上，一受惊吓便「嘭」地胀成一颗带刺的球。', stats: { hp: 0.06, def: 0.06, res_water: 0.1 },
        passive: { desc: '受击时喷出一小股水花推开近身敌人（每 4 秒一次）。', procs: [{ on: 'hurt', icd: 4, desc: '吓一跳', ops: [{ op: 'nova', at: 'self', radius: 2.4, shape: 'drop', payload: hit(0.35, { knock: 2.5, world: { water: 0.15 } }) }] }] },
        skill: { name: '鼓腮生刺', desc: '深吸一口气胀成刺球，顶开并激怒近旁敌人，3 秒内厚盾护身，每次挨打都向四周弹出 8 根毒刺；憋到头时猛地泄气，一道水柱冲飞身前敌人，自己倒飞 6 米。', life: '泄气的那道水柱一次就能浇透身前 7 米的扇形田地，冲得落叶散果满地滚；倒飞的后劲也可用来跳过水沟。',
          element: 'water', tags: ['guard', 'buff', 'melee', 'move'], cd: 13, cost: 20, anim: 'guard',
          ops: [
            { op: 'special', id: 'taunt', at: 'self', radius: 6, dur: 2.5 },
            { op: 'nova', at: 'self', radius: 2.6, shape: 'bubble', payload: hit(0.6, { knock: 3 }) },
            { op: 'buff', who: 'self', dur: 3, id: 'bubblefin_puff', name: '鼓腮', shield: 1.5, status: [st('fortify', 3)], procs: [{ on: 'hurt', icd: 0.5, desc: '毒刺', ops: [{ op: 'proj', at: 'self', pattern: 'ring', count: 8, speed: 20, radius: 0.35, dist: 7, shape: 'needle', payload: hit(0.3, { status: [st('poison', 4, 1)] }) }] }] },
            { op: 'melee', delay: 3, reach: 7, angle: 1.5, shape: 'wave', payload: hit(2.6, { knock: 5, world: { water: 0.8, gust: 1 } }) },
            { op: 'dash', delay: 3.05, dir: 'back', dist: 6, time: 0.35, shape: 'bubble' },
          ] },
        awaken: [aw('鼓腮时护盾更厚', { k: 'guard', shield: 0.7 }), aw('毒刺淬得更深，击中吸取生命', { k: 'status', s: { id: 'poison', dur: 5, stack: 2 } }, { k: 'leech', v: 0.1 })],
      }),
      wing: form('bubblefin', 'wing', {
        kind: 'fin', name: '浮沫·凌波鳍', desc: '一对小得可笑的鳍，扑腾起来却真能把人托住，靠的大概是信念。', stats: { move: 0.04, stamina: 0.1, res_water: 0.1 },
        passive: { desc: '闪避时留下一颗水雷泡，敌人碰到便被弹上半空（每 3 秒一次）。', procs: [{ on: 'dash', icd: 3, desc: '水雷泡', ops: [{ op: 'trap', at: 'self', count: 1, radius: 1.1, arm: 0.4, dur: 8, shape: 'bubble', ops: [{ op: 'nova', at: 'origin', radius: 1.8, shape: 'bubble', payload: hit(0.6, { lift: 1.5, world: { water: 0.3 } }) }] }] }] },
        skill: { name: '坐泡过海', desc: '吹出一只大泡，将 5 米内的同伴一并裹住托起 5 米，飘行 9 秒，泡壁即是护盾；飘行中闪避会戳破泡泡，水花炸开击退敌人，并把自己再弹起一次（每 1.5 秒一次）。', life: '坐着泡泡飘过海峡、河谷与断崖，一趟能带走一队人；飘到田上空时戳破它，水花洒透 4 米田地，还会把散落的收成聚拢过来。',
          element: 'water', tags: ['move', 'guard', 'buff', 'life'], cd: 12, cost: 18, cast: 0.05, anim: 'leap',
          ops: [
            { op: 'nova', at: 'self', radius: 4, shape: 'bubble', payload: hit(1.6, { knock: 2, world: { water: 0.4, gust: 1 } }) },
            { op: 'buff', who: 'allies', radius: 5, dur: 9, name: '泡中客', shield: 0.8, status: [st('feather', 9)] },
            { op: 'launch', at: 'self', up: 5, forward: 5, glide: 9, allies: 5 },
            { op: 'buff', who: 'self', dur: 9, id: 'bubblefin_ride', name: '坐泡', procs: [{ on: 'dash', icd: 1.5, desc: '戳破', ops: [{ op: 'nova', at: 'self', radius: 4, shape: 'bubble', payload: hit(1.2, { knock: 4, world: { water: 0.4, gust: 1 } }) }, { op: 'launch', at: 'self', up: 4, forward: 3, glide: 4 }] }] },
          ] },
        awaken: [aw('飘行更久，消耗减两成半', { k: 'dur', mul: 1.35 }, { k: 'cost', mul: 0.75 }), aw('身边环绕 4 颗护身水泡', { k: 'orbit', count: 4, dur: 6, power: 0.2 })],
      }),
      relic: form('bubblefin', 'relic', {
        kind: 'gourd', name: '吞云·吐泡葫', desc: '葫芦口永远鼓着一只将破未破的泡，凑近了能看见里面有片很小的海。', stats: { capture: 0.1, luck: 0.04 },
        passive: { desc: '击杀敌人后，小泡泡会把 10 米内的掉落物裹着送回你身边（每 2 秒一次）。', procs: [{ on: 'kill', icd: 2, desc: '送货上门', ops: [{ op: 'nova', at: 'self', radius: 10, shape: 'bubble', payload: hit(0, { gauge: 0, world: { gust: 6 } }) }] }] },
        skill: { name: '泡牢', desc: '抛出一只巨泡罩住 4 米方圆，把其中至多 8 个敌人困在水里、悬上半空 4 秒，泡中水压不断挤榨；时辰一到「啵」地炸裂，泡中之物四散飞出。', life: '困在泡中的野兽捕捉率额外 +25%，趁它蹬腿时扔契符最稳当；范围内的掉落物会被裹回你手边，泡泡炸开的水花再把 4.5 米田地浇个透。',
          element: 'water', tags: ['control', 'zone', 'area', 'life'], cd: 14, cost: 26, anim: 'throw',
          ops: [
            { op: 'special', id: 'bubble', at: 'aim', range: 18, radius: 4, count: 8, dur: 4, power: 0.25 },
            { op: 'zone', range: 18, radius: 4, dur: 4, tick: 1, shape: 'bubble', payload: hit(0.5, { world: { water: 0.1, reap: 0.8 } }), onEnd: [
              { op: 'nova', at: 'origin', radius: 4.5, shape: 'bubble', payload: hit(3.4, { knock: 2, world: { water: 0.5 } }) },
            ] },
          ] },
        awaken: [aw('泡牢扩大三成', { k: 'area', mul: 1.3 }), aw('炸裂后在原地再起一只小泡牢（45% 威力）', { k: 'echo', times: 1, delay: 4.2, power: 0.45 })],
      }),
    },
    rune: { id: 'bubblefin', name: '泡影', desc: '幻技命中有三成几率附上泡泡，令目标漂浮 1.2 秒；命中点另生一股吸力，把 3 米内敌人轻轻拢来。', life: '漂浮的野兽逃不掉，更易结契；立于纹柱时，灵枢柱效率 +30%。', mods: [{ k: 'status', s: { id: 'float', dur: 1.2, chance: 0.3 } }, { k: 'gravity', radius: 3, force: 1 }] },
    ult: { name: '真身·鼓海豚君', desc: '胀成一座小山似的巨豚，张口便是一串追人的泡泡；期间幻技令敌人漂浮、投射物 +2。', dur: 12, stats: { hp: 0.3, spi: 0.3, capture: 0.15 },
      start: [{ op: 'special', id: 'bubble', at: 'self', radius: 8, count: 8, dur: 3, power: 0.2 }, { op: 'nova', at: 'self', radius: 8, shape: 'bubble', payload: hit(1.6, { heal: 1, world: { water: 1 } }) }],
      basic: [{ op: 'proj', count: 4, spread: 0.8, speed: 14, radius: 0.6, dist: 22, bounce: 2, homing: 1.2, shape: 'bubble', payload: hit(0.32, { knock: 0.5, world: { water: 0.25, reap: 0.5 } }) }], basicInterval: 0.5,
      mods: [{ k: 'status', s: { id: 'float', dur: 1, chance: 0.35 } }, { k: 'multi', add: 2 }] },
    attacks: [
      { id: 'spit', name: '吐泡', min: 2, range: 13, cd: 3, windup: 0.5, tele: { kind: 'cone', size: 12, angle: 0.5, at: 'self' }, ops: [{ op: 'proj', pattern: 'burst', count: 3, interval: 0.2, spread: 0.3, speed: 9, radius: 0.5, dist: 15, homing: 0.3, shape: 'bubble', payload: hit(0.5, { knock: 0.5 }) }] },
      { id: 'bump', name: '圆滚滚冲撞', range: 6, cd: 6, windup: 0.5, tele: { kind: 'line', size: 6, at: 'self' }, ops: [{ op: 'dash', dist: 6, time: 0.4, width: 1.4, payload: hit(1.0, { knock: 3 }) }] },
      { id: 'inflate', name: '炸刺', range: 3.5, cd: 11, windup: 0.8, tele: { kind: 'circle', size: 3.5, at: 'self' }, ops: [{ op: 'nova', at: 'self', radius: 3.5, shape: 'needle', payload: hit(1.1, { knock: 2, status: [st('poison', 4, 1)] }) }, { op: 'buff', who: 'self', dur: 4, shield: 0.8 }] },
    ],
    companion: { role: 'support', aura: { capture: 0.04, healing: 0.05 }, desc: '随行时一颠一颠跟在你身侧，见你受伤就吐出疗伤泡，见到弱兽就先替你把它裹住。' },
    work: { water: 3, haul: 2 },
    ranch: { product: 'dewdrop', every: 240, feed: ['fish', 'fruit'], likes: ['kelp', 'berry'] },
    temper: 'timid', active: 'day', capture: { base: 0.36, hint: '好奇又胆小。在浅滩丢几把灵藻，等它凑近吐泡泡时轻轻出手，别弄疼它。' },
    drops: [{ item: 'scale', n: [1, 2], chance: 0.8 }, { item: 'dewdrop', n: [1, 2], chance: 0.6 }, { item: 'fish', n: [1, 1], chance: 0.4 }],
  },

  // ─────────────── 20 珊瑚龟 ───────────────
  {
    id: 'coralturtle', no: 20, name: '珊瑚龟', title: '负屿老叟', element: 'water', element2: 'wood', family: 'scale', rarity: 2, world: 'tide',
    desc: '它睡着的时候，海图上会多出一座岛。背上的珊瑚已经开了三百回花，它还记得第一回是什么颜色。',
    base: { hp: 130, atk: 70, def: 125, spi: 85, spd: 3 },
    body: { plan: 'turtle', size: 1.4, colors: { main: '#3f8f7a', belly: '#f2e3b5', accent: '#ff7f6e', glow: '#8fffe0', eye: '#2a1f14' }, prop: { body: 1.2, head: 1.1, legs: 0.7, plump: 1.15 }, features: ['back:coral', 'back:shell', 'tail:lizard', 'mark:spots', 'aura:water'] },
    signature: 'armor',
    forms: {
      weapon: form('coralturtle', 'weapon', {
        kind: 'umbrella', name: '擎潮·珊瑚伞', desc: '珊瑚为骨、海绡为面，撑开时伞下有潮声，合上时能听见远处的雨。', stats: { def: 0.05, farm: 0.08 },
        passive: { desc: '普攻时伞沿洒落一圈灵雨，为 3 米内友方疗伤并润湿作物（每 4 秒一次）。', procs: [{ on: 'basic', icd: 4, desc: '伞沿灵雨', ops: [{ op: 'nova', at: 'self', radius: 3, shape: 'drop', payload: hit(0.2, { heal: 0.22, world: { water: 0.12 } }) }] }] },
        skill: { name: '旋伞逐浪', desc: '将伞旋掷而出，切开沿途敌人；伞在尽头悬停飞旋 2.4 秒，把周围敌人卷向伞下，水珠自伞沿四面甩出，最后「哗」地一收，迸出整伞积雨。', life: '悬停的旋伞便是一台会飞的洒水器，甩出的水珠一圈圈浇灌田垄，伞缘则顺势割下熟透的作物与灵藻。',
          element: 'water', tags: ['proj', 'zone', 'life'], cd: 10, cost: 22, anim: 'throw',
          ops: [
            { op: 'proj', count: 1, speed: 16, radius: 1, dist: 11, pierce: 20, shape: 'ring', payload: hit(1.0, { world: { reap: 1, chop: 0.8, water: 0.2 } }), onEnd: [
              { op: 'zone', radius: 3, dur: 2.4, tick: 0.4, pull: 0.5, shape: 'ring', payload: hit(0.32, { world: { water: 0.08, reap: 0.4 } }),
                onTick: [{ op: 'proj', pattern: 'ring', count: 5, speed: 12, radius: 0.3, dist: 5.5, shape: 'drop', payload: hit(0.1, { world: { water: 0.1 } }) }],
                onEnd: [{ op: 'nova', radius: 3.4, shape: 'wave', payload: hit(1.2, { knock: 2, world: { water: 0.4 } }) }] },
            ] },
          ] },
        awaken: [aw('伞停得更久', { k: 'dur', mul: 1.4 }), aw('再添一柄伞影同行', { k: 'multi', add: 1 }, { k: 'power', mul: 0.85 })],
      }),
      armor: form('coralturtle', 'armor', {
        kind: 'shell', name: '潮纹·负山甲', desc: '龟甲上的纹路其实是潮汐表，每逢朔望，纹里便会渗出细细的盐。', stats: { def: 0.12, hp: 0.06 },
        passive: { desc: '受击时甲上珊瑚绽开一朵，持续回血 4 秒（每 5 秒一次）。', procs: [{ on: 'hurt', icd: 5, desc: '珊瑚花开', ops: [{ op: 'buff', who: 'self', dur: 4, name: '珊瑚花开', status: [st('regen', 4)] }] }] },
        skill: { name: '潮生结界', desc: '以你为心，潮水一涨一退共四回：涨潮推开敌人，退潮又将他们卷回脚边，6.4 秒后大潮骤起，把一切掀翻出去；结界中友方身披潮盾、减伤 12%。', life: '涨潮时水漫田垄，层层浇灌；退潮时把四周掉落的材料、贝壳与熟落的作物一并卷到你脚下。',
          element: 'water', tags: ['guard', 'area', 'control', 'life'], cd: 17, cost: 30, anim: 'raise',
          ops: [
            { op: 'buff', who: 'allies', radius: 6, dur: 6.5, name: '潮盾', shield: 1.3, stats: { dmgTaken: -0.12 } },
            { op: 'nova', at: 'self', radius: 5.5, shape: 'wave', payload: hit(0.8, { knock: 3, world: { water: 0.25 } }) },
            { op: 'nova', at: 'self', delay: 1.6, radius: 6.5, shape: 'wave', payload: hit(0.8, { knock: -3.5, world: { gust: 1.5, reap: 0.6 } }) },
            { op: 'nova', at: 'self', delay: 3.2, radius: 5.5, shape: 'wave', payload: hit(0.8, { knock: 3, world: { water: 0.25 } }) },
            { op: 'nova', at: 'self', delay: 4.8, radius: 6.5, shape: 'wave', payload: hit(0.8, { knock: -3.5, world: { gust: 1.5, reap: 0.6 } }) },
            { op: 'nova', at: 'self', delay: 6.4, radius: 7, shape: 'wave', payload: hit(2.6, { knock: 5, lift: 1.2, world: { water: 0.5 } }) },
          ] },
        awaken: [aw('潮水涨退的范围扩大两成半', { k: 'area', mul: 1.25 }), aw('潮中生藻：灌注木元素，水木相生', { k: 'infuse', element: 'wood', gauge: 0.8 }, { k: 'guard', shield: 0.5 })],
      }),
      wing: form('coralturtle', 'wing', {
        kind: 'leaf', name: '灵藻·踏浪鳍', desc: '宽大的灵藻叶片层叠成鳍，划一下，海就往后退一步。', stats: { stamina: 0.12, regen: 0.002, res_water: 0.1 },
        passive: { desc: '闪避时撒下一簇灵藻，3 秒内缠慢敌人、滋养作物（每 3 秒一次）。', procs: [{ on: 'dash', icd: 3, desc: '灵藻缠足', ops: [{ op: 'zone', at: 'self', element: 'wood', radius: 2, dur: 3, tick: 1, shape: 'vine', payload: hit(0.15, { element: 'wood', status: [st('slow', 1.2)], world: { grow: 5 } }) }] }] },
        skill: { name: '负礁成屿', desc: '踏浪冲出 10 米，浪头落处一座珊瑚礁屿破水而起，将敌人高高顶飞；此后 8 秒岛上灵藻丛生，刺伤敌人、疗愈友方。', life: '凭空在海上造出一方可以落脚的礁岛，留存 25 秒，接连施放便能一路踏礁渡海；岛上灵藻也会催熟近旁的作物。',
          element: 'water', tags: ['move', 'terrain', 'heal', 'area'], cd: 18, cost: 24, cast: 0.05, anim: 'dash',
          ops: [
            { op: 'dash', dist: 10, time: 0.5, width: 2.2, invuln: true, shape: 'wave', payload: hit(1.2, { knock: 2, world: { water: 0.3 } }), onEnd: [
              { op: 'platform', kind: 'rock', radius: 3.2, dur: 25, up: 0.3 },
              { op: 'nova', radius: 3.8, shape: 'rock', payload: hit(2.6, { lift: 2.2, world: { mine: 3 } }) },
              { op: 'zone', element: 'wood', radius: 3.6, dur: 8, tick: 1, shape: 'vine', payload: hit(0.3, { element: 'wood', heal: 0.2, world: { grow: 10 } }) },
            ] },
          ] },
        awaken: [aw('礁屿更大更久', { k: 'area', mul: 1.25 }, { k: 'dur', mul: 1.25 }), aw('冷却 -25%，方便一路踏礁', { k: 'cdr', mul: 0.75 })],
      }),
      relic: form('coralturtle', 'relic', {
        kind: 'seal', name: '沧海·龟钮印', desc: '印面刻「桑田」，印背伏着一只龟。盖下去之前，最好先想清楚要把海放在哪里。', stats: { farm: 0.12, spi: 0.04 },
        passive: { desc: '收割作物时三成几率让 3 米内田地回潮，自行湿润（每 2 秒一次）。', procs: [{ on: 'harvest', chance: 0.3, icd: 2, desc: '回潮润土', ops: [{ op: 'nova', at: 'origin', radius: 3, shape: 'drop', payload: hit(0, { gauge: 0, world: { water: 0.3 } }) }] }] },
        skill: { name: '沧海桑田', desc: '一方巨印自天而降，砸起 4.5 米海浪；浪退之后桑枝破土，6 秒内缠绕鞭笞圈中敌人，三成半几率将其定身，水木相生又化作治愈之息。', life: '一印落下，荒地即成良田：翻土、浇透、把背包里的种子自动播进圈内空地，再催熟整整 6 秒——开荒种地一步到位。',
          element: 'water', tags: ['area', 'zone', 'control', 'life'], cd: 20, cost: 32, cast: 0.3, anim: 'smash',
          ops: [
            { op: 'nova', delay: 0.4, at: 'aim', range: 12, radius: 4.5, shape: 'totem', payload: hit(3.4, { lift: 1, world: { till: 1.5, water: 0.6 } }) },
            { op: 'special', id: 'sow', delay: 0.8, at: 'aim', range: 12, radius: 4.5 },
            { op: 'zone', delay: 0.9, range: 12, element: 'wood', radius: 4.5, dur: 6, tick: 1, shape: 'vine', payload: hit(0.6, { element: 'wood', heal: 0.12, status: [st('root', 0.9, 1, 0.35)], world: { grow: 18 } }) },
          ] },
        awaken: [aw('印面扩大两成半', { k: 'area', mul: 1.25 }), aw('开垦、灌溉与催熟的作用量 +50%，桑枝多留两成时间', { k: 'world', mul: 1.5 }, { k: 'dur', mul: 1.2 })],
      }),
    },
    rune: { id: 'coralturtle', name: '回潮', desc: '投射物去而复返，再伤一遍；非投射幻技结束时，在原地再涨一次潮（40% 威力）。威力 +6%。', life: '去时一遍、回时又一遍：浇水、伐木、割草都能做两回；立于纹柱时，灵枢柱效率 +20%。', mods: [{ k: 'boomerang' }, { k: 'power', mul: 1.06 }] },
    ult: { name: '真身·负屿玄鼋', desc: '化为背负仙岛的巨鼋，踏步成潮；期间幻技去而复返，施放必得潮盾。', dur: 15, stats: { def: 0.5, hp: 0.35, healing: 0.3, farm: 0.2 },
      start: [{ op: 'platform', at: 'self', kind: 'rock', radius: 4, dur: 15, up: 0.3 }, { op: 'nova', at: 'self', radius: 8, shape: 'wave', payload: hit(1.8, { knock: 4, heal: 1.5, world: { water: 1, grow: 30 } }) }],
      basic: [{ op: 'nova', at: 'aim', range: 4, radius: 3.2, shape: 'wave', payload: hit(1.2, { knock: 1.5, heal: 0.15, world: { water: 0.3, mine: 2 } }) }, { op: 'proj', count: 3, spread: 0.7, speed: 15, radius: 0.5, dist: 10, shape: 'wave', payload: hit(0.4, { world: { water: 0.15 } }) }], basicInterval: 0.8,
      mods: [{ k: 'boomerang' }, { k: 'guard', shield: 0.7 }] },
    attacks: [
      { id: 'snap', name: '慢吞吞一咬', range: 2.6, cd: 2.8, windup: 0.7, tele: { kind: 'cone', size: 2.8, angle: 1.2, at: 'self' }, ops: [{ op: 'melee', reach: 2.8, angle: 1.2, shape: 'fang', payload: hit(1.3) }] },
      { id: 'tide', name: '推潮', range: 5, cd: 8, windup: 0.8, tele: { kind: 'circle', size: 5, at: 'self' }, ops: [{ op: 'nova', at: 'self', radius: 5, shape: 'wave', payload: hit(1.0, { knock: 4 }) }] },
      { id: 'withdraw', name: '缩壳养神', range: 10, cd: 16, windup: 0.6, tele: { kind: 'none', size: 0 }, ops: [{ op: 'buff', who: 'self', dur: 6, shield: 1.5, status: [st('fortify', 6), st('regen', 6)] }] },
    ],
    companion: { role: 'guard', aura: { hp: 0.05, farm: 0.04 }, desc: '随行时不紧不慢地跟着，敌人靠近便替你涨一道潮把它们推开；路过农田会忍不住浇点水。' },
    work: { water: 2, grow: 3, ranch: 1 },
    ranch: { product: 'coral', every: 320, feed: ['grass', 'fish'], likes: ['kelp', 'herb'] },
    temper: 'neutral', active: 'day', capture: { base: 0.3, hint: '敲壳没有用，它会一直睡。用灵藻慢慢喂，喂到它肯把头伸出来看你一眼。' },
    drops: [{ item: 'shell', n: [2, 3], chance: 1 }, { item: 'coral', n: [1, 2], chance: 0.6 }, { item: 'kelp', n: [1, 2], chance: 0.5 }],
  },

  // ─────────────── 21 雷鳗 ───────────────
  {
    id: 'voltel', no: 21, name: '雷鳗', title: '不越雷池', element: 'thunder', family: 'aqua', rarity: 2, world: 'tide',
    desc: '海里最没耐心的一根绳子。暴风雨的夜晚它会浮上水面与闪电比长短，输了就把整片海湾的灯全弄灭。',
    base: { hp: 90, atk: 130, def: 75, spi: 105, spd: 5.8 },
    body: { plan: 'serpent', size: 1.2, hover: 0.7, colors: { main: '#2c3560', belly: '#f7e9a0', accent: '#8d6bff', glow: '#fff25e', eye: '#e8ff5a' }, prop: { body: 1.3, tail: 1.4, head: 1.05 }, features: ['mark:stripes', 'mane:lightning', 'tail:fish', 'aura:sparks'] },
    signature: 'weapon',
    forms: {
      weapon: form('voltel', 'weapon', {
        kind: 'whip', name: '掣电·鳗骨鞭', desc: '一节一节的鳗骨以雷丝相串，甩出去先见光，后闻响，再往后才觉得疼。', stats: { dmg_thunder: 0.1, crit: 0.04 },
        passive: { desc: '触发元素反应时再放出一道小电弧，在 3 个目标间跳跃（每 1.5 秒一次）。', procs: [{ on: 'reaction', icd: 1.5, desc: '余弧', ops: [{ op: 'chain', jumps: 3, jumpRange: 6, shape: 'bolt', payload: hit(0.32, { world: { charge: 0.5 } }) }] }] },
        skill: { name: '万钧雷链', desc: '先一鞭抽出漫天水花，淋湿身前敌人；紧接着两道雷链循水而走，各弹跳 8 次，打在湿透的敌人身上便引爆感电。', life: '雷链会在鱼群、矿脉与机括之间接连跳跃：鱼群翻着白肚浮上来，停摆的机巧设施重新亮起，矿壳也被劈得簌簌掉渣。',
          element: 'thunder', tags: ['melee', 'control'], cd: 9, cost: 24, anim: 'slash',
          ops: [
            { op: 'melee', element: 'water', reach: 6, angle: 1.8, shape: 'drop', payload: hit(0.5, { element: 'water', world: { water: 0.15 } }) },
            { op: 'chain', delay: 0.2, range: 14, jumps: 8, jumpRange: 7, falloff: 0.92, shape: 'bolt', payload: hit(0.88, { status: [st('shock', 2)], world: { charge: 2, reap: 1.5, mine: 1.5 } }) },
            { op: 'chain', delay: 0.6, range: 14, jumps: 8, jumpRange: 7, falloff: 0.92, shape: 'bolt', payload: hit(0.88, { status: [st('shock', 2)], world: { charge: 2, reap: 1.5, mine: 1.5 } }) },
          ] },
        awaken: [aw('雷链弹跳 +4 次', { k: 'bounce', add: 4 }), aw('命中时半数几率引下一道天雷（每 0.9 秒一次），暴击率 +10%', { k: 'skyfall', count: 1, power: 0.4 }, { k: 'crit', rate: 0.1, dmg: 0.2 })],
      }),
      armor: form('voltel', 'armor', {
        kind: 'scale', name: '蓄雷·滑鳞衣', desc: '贴身的鳗皮，滑不留手，静电攒久了会让你的头发一根根站起来。', stats: { res_thunder: 0.25, ultGain: 0.1, move: 0.03 },
        passive: { desc: '受击时放电，麻痹 2.5 米内敌人 0.4 秒（每 5 秒一次）。', procs: [{ on: 'hurt', icd: 5, desc: '漏电', ops: [{ op: 'nova', at: 'self', radius: 2.5, shape: 'spark', payload: hit(0.4, { status: [st('stun', 0.4)], world: { charge: 0.5 } }) }] }] },
        skill: { name: '走电游身', desc: '周身通电 6 秒：4.5 米内敌人每半秒受一次电击，三成几率感电；你移速 +20%、雷伤 +15%，每次暴击还会从身上窜出一道跳跃 3 次的电弧。', life: '往工坊里一站，你就是一台会走路的发电机，持续为身边机巧设施充能；沿着浅滩走一圈，鱼群自己就浮起来了。',
          element: 'thunder', tags: ['zone', 'buff', 'guard', 'life'], cd: 15, cost: 24, anim: 'spin',
          ops: [
            { op: 'zone', at: 'self', follow: true, radius: 4.5, dur: 6, tick: 0.5, shape: 'spark', payload: hit(0.32, { status: [st('shock', 1.5, 1, 0.3)], world: { charge: 0.6, reap: 0.4 } }) },
            { op: 'buff', who: 'self', dur: 6, id: 'voltel_live', name: '走电', shield: 1.0, stats: { move: 0.2, dmg_thunder: 0.15 }, procs: [{ on: 'crit', icd: 0.8, desc: '窜弧', ops: [{ op: 'chain', jumps: 3, jumpRange: 6, shape: 'bolt', payload: hit(0.35, { world: { charge: 0.5 } }) }] }] },
          ] },
        awaken: [aw('通电时长 +40%', { k: 'dur', mul: 1.4 }), aw('电场生出磁力，把敌人吸向你', { k: 'gravity', radius: 5, force: 1 }, { k: 'power', mul: 1.15 })],
      }),
      wing: form('voltel', 'wing', {
        kind: 'tails', name: '裂空·曳电尾', desc: '一条由纯粹电光拧成的长尾，甩动时空气里有雨前的腥甜味。', stats: { move: 0.08, crit: 0.03 },
        passive: { desc: '闪避的落点炸开电花（每 2 秒一次）。', procs: [{ on: 'dash', icd: 2, desc: '电花', ops: [{ op: 'nova', at: 'self', radius: 2.2, shape: 'spark', payload: hit(0.45, { status: [st('shock', 1.5)], world: { charge: 0.8 } }) }] }] },
        skill: { name: '弧光电索', desc: '化作一线电光瞬掠 14 米，贯穿沿途敌人，抵达时炸开雷光震晕四周；所经之处绷起一条电索，4 秒内触之即麻。', life: '电光掠过整排机括与灵枢设施，一路挨个充满；横过水面时鱼群应声浮起，也是追赶或脱身最快的一条路。',
          element: 'thunder', tags: ['move', 'zone', 'control'], cd: 9, cost: 20, cast: 0.05, anim: 'dash',
          ops: [
            { op: 'dash', dist: 14, time: 0.12, width: 1.3, invuln: true, shape: 'bolt', payload: hit(1.3, { status: [st('shock', 2)], world: { charge: 2, reap: 1 } }), trail: { radius: 1, dur: 4, tick: 0.4, payload: hit(0.16, { status: [st('shock', 1, 1, 0.4)], world: { charge: 0.3 } }) }, onEnd: [
              { op: 'nova', radius: 2.6, shape: 'bolt', payload: hit(1.2, { status: [st('stun', 0.6)], world: { charge: 1.5, mine: 1.5 } }) },
            ] },
          ] },
        awaken: [aw('击中后三成半几率立即可再掠一次', { k: 'refund', chance: 0.35 }), aw('电索两端相连，雷光跳向附近目标', { k: 'chain', jumps: 3, power: 0.4 }, { k: 'dur', mul: 1.3 })],
      }),
      relic: form('voltel', 'relic', {
        kind: 'drum', name: '雷泽·夔皮鼓', desc: '雷泽中有雷神，龙身而人头，鼓其腹则雷。这面鼓蒙的皮，据说就是它换下的旧肚皮。', stats: { spi: 0.05, reaction: 0.1 },
        passive: { desc: '每次施放幻技，随鼓点落下一道小雷劈向目标（每 3 秒一次）。', procs: [{ on: 'cast', icd: 3, desc: '随鼓落雷', ops: [{ op: 'proj', at: 'target', pattern: 'rain', count: 1, area: 0.5, speed: 40, radius: 0.8, dist: 18, shape: 'bolt', payload: hit(0.5, { world: { charge: 1 } }) }] }] },
        skill: { name: '鼓腹成雷', desc: '以你为心漫开一片雷泽浅水，随即连擂三通鼓，雷环一通比一通更广更猛，末一通震晕敌人；此后 6 秒普攻自带鼓点，每 1.2 秒引一道落雷。', life: '雷泽先润田、后走电：范围内鱼群尽数翻肚，机巧设施充得满满当当，矿石也被三通鼓震得开裂。',
          element: 'thunder', tags: ['area', 'zone', 'control', 'buff'], cd: 17, cost: 32, cast: 0.2, anim: 'channel',
          ops: [
            { op: 'zone', at: 'self', element: 'water', radius: 6.5, dur: 2.4, tick: 1.2, shape: 'wave', payload: hit(0.2, { element: 'water', gauge: 0.7, world: { water: 0.16 } }) },
            { op: 'nova', at: 'self', delay: 0.5, radius: 3.5, shape: 'ring', payload: hit(1.1, { world: { charge: 1, mine: 1 } }) },
            { op: 'nova', at: 'self', delay: 1.2, radius: 5, shape: 'ring', payload: hit(1.4, { world: { charge: 1.5, mine: 1.5, reap: 1 } }) },
            { op: 'nova', at: 'self', delay: 1.9, radius: 7, shape: 'ring', payload: hit(2.0, { lift: 0.8, status: [st('stun', 0.8)], world: { charge: 2, mine: 2, reap: 2 } }) },
            { op: 'buff', who: 'self', delay: 1.9, dur: 6, id: 'voltel_drum', name: '鼓点', procs: [{ on: 'basic', icd: 1.2, desc: '鼓点落雷', ops: [{ op: 'proj', at: 'target', pattern: 'rain', count: 1, area: 0.4, speed: 40, radius: 0.9, dist: 18, shape: 'bolt', payload: hit(0.5, { world: { charge: 1, mine: 0.8 } }) }] }] },
          ] },
        awaken: [aw('每一通鼓都多一记余响（45% 威力）', { k: 'multi', add: 1 }), aw('鼓声震耳：命中有五成几率令敌人封灵 1.5 秒，冷却 -12%', { k: 'status', s: { id: 'silence', dur: 1.5, chance: 0.5 } }, { k: 'cdr', mul: 0.88 })],
      }),
    },
    rune: { id: 'voltel', name: '连锁', desc: '幻技命中后，电弧弹向附近 3 个目标，每跳造成 50% 威力。', life: '采掘一块矿，邻近矿脉、田地与鱼群跟着连锁生效；立于纹柱时，灵枢柱多连带 2 个目标。', mods: [{ k: 'chain', jumps: 3, power: 0.5 }] },
    ult: { name: '真身·雷泽鳗君', desc: '化为缠满电光的巨鳗，甩尾成链，处处生雷；期间幻技皆附连锁，暴击率 +10%。', dur: 12, stats: { atk: 0.35, move: 0.25, dmg_thunder: 0.2 },
      start: [{ op: 'nova', at: 'self', element: 'water', radius: 8, shape: 'wave', payload: hit(0.6, { element: 'water', world: { water: 0.5 } }) }, { op: 'nova', at: 'self', delay: 0.3, radius: 8, shape: 'bolt', payload: hit(2.4, { status: [st('stun', 1)], world: { charge: 4, reap: 3, mine: 2 } }) }],
      basic: [{ op: 'melee', reach: 5, angle: 1.8, shape: 'bolt', payload: hit(0.7, { world: { reap: 1, mine: 1 } }) }, { op: 'chain', delay: 0.08, range: 9, jumps: 4, jumpRange: 6, shape: 'bolt', payload: hit(0.45, { world: { charge: 1, mine: 0.8 } }) }], basicInterval: 0.5,
      mods: [{ k: 'chain', jumps: 3, power: 0.35 }, { k: 'crit', rate: 0.1, dmg: 0.2 }] },
    attacks: [
      { id: 'lash', name: '电尾甩击', range: 4, cd: 2.4, windup: 0.4, tele: { kind: 'cone', size: 4, angle: 1.6, at: 'self' }, ops: [{ op: 'melee', reach: 4, angle: 1.6, shape: 'bolt', payload: hit(1.0, { status: [st('shock', 1.5, 1, 0.4)] }) }] },
      { id: 'arc', name: '放电', min: 3, range: 13, cd: 7, windup: 0.6, tele: { kind: 'circle', size: 2, at: 'target' }, ops: [{ op: 'chain', jumps: 3, jumpRange: 6, shape: 'bolt', payload: hit(1.0, { status: [st('shock', 1.5)] }) }] },
      { id: 'coil', name: '缠身蓄雷', range: 5, cd: 13, windup: 0.9, tele: { kind: 'circle', size: 5, at: 'self' }, ops: [{ op: 'zone', at: 'self', follow: true, radius: 5, dur: 3, tick: 0.5, shape: 'spark', payload: hit(0.32, { status: [st('shock', 1, 1, 0.2)] }) }] },
    ],
    companion: { role: 'assault', aura: { dmg_thunder: 0.08, reaction: 0.04 }, desc: '随行时贴着你脚边噼啪乱窜，看到湿漉漉的敌人就两眼放光，扑上去放电。' },
    work: { power: 4, mine: 1 },
    ranch: { product: 'scale', every: 260, feed: ['fish', 'mineral'], likes: ['fish', 'crystal'] },
    temper: 'aggressive', active: 'night', capture: { base: 0.28, hint: '别站在水里跟它打。引它上岸，或用岩系灵兽接地——它离水越远，火气越小。' },
    drops: [{ item: 'scale', n: [1, 3], chance: 1 }, { item: 'fish', n: [1, 2], chance: 0.4 }, { item: 'crystal', n: [1, 1], chance: 0.15 }],
  },
];
