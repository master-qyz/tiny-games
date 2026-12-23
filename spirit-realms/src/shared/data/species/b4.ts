/** 沧溟界（下）：墨章 / 蜃珠贝 / 沧溟鲲；秘境幻海蜃楼：食梦貘 */
import type { SkillOp, SpeciesDef } from '../../types';
import { aw, form, hit, st } from './dsl';

export const B4: SpeciesDef[] = [
  // ─────────────── 22 墨章 ───────────────
  {
    id: 'inkoct', no: 22, name: '墨章', title: '八臂书生', element: 'shadow', family: 'aqua', rarity: 2, world: 'tide',
    desc: '自诩海中第一才子，八只手能同时写诗、抚琴、下棋、偷你钱袋。作品传世极少，因为写得最好的那几篇，它紧张时都喷出去了。',
    base: { hp: 95, atk: 95, def: 80, spi: 130, spd: 4.2 },
    body: { plan: 'octopus', size: 1.2, hover: 0.4, colors: { main: '#43306b', belly: '#ecdcf4', accent: '#ff6fae', glow: '#c28bff', eye: '#ffe36e' }, prop: { head: 1.35, legs: 1.2, plump: 1.05 }, features: ['mark:swirl', 'scarf', 'aura:shadow', 'face:mask'] },
    signature: 'relic',
    forms: {
      weapon: form('inkoct', 'weapon', {
        kind: 'lute', name: '墨雨·八音琶', desc: '八根弦各由一只触手来拨，奏急了会甩你一脸墨。', stats: { spi: 0.05, cdr: 0.03, capture: 0.04 },
        passive: { desc: '每次施放幻技后续写一笔：一枚墨音自行寻敌（每 2 秒一次）。', procs: [{ on: 'cast', icd: 2, desc: '续笔', ops: [{ op: 'proj', at: 'self', count: 1, speed: 18, radius: 0.4, dist: 22, homing: 1, shape: 'note', payload: hit(0.4, { status: [st('blind', 0.8, 1, 0.3)] }) }] }] },
        skill: { name: '八音泼墨', desc: '急拨八弦，8 枚墨音如雨点般追向敌人，溅得它们睁不开眼；弦音一收，瞄准处绽开一朵丈宽墨莲，将目盲者一并吞没。', life: '琴声所落之处野兽渐渐安静，捕捉更易；墨莲花瓣锋利如纸，会把 4.5 米内熟透的作物与草药齐根裁下。',
          element: 'shadow', tags: ['proj', 'area', 'control', 'life'], cd: 9, cost: 22, anim: 'channel',
          ops: [
            { op: 'proj', pattern: 'burst', count: 8, interval: 0.13, spread: 1.1, speed: 18, radius: 0.35, dist: 22, homing: 1, shape: 'note', payload: hit(0.3, { status: [st('blind', 1.2, 1, 0.35)], world: { lure: 0.4, reap: 0.4 } }) },
            { op: 'nova', delay: 1.4, at: 'aim', range: 18, radius: 4.5, shape: 'ink', payload: hit(1.7, { status: [st('blind', 2)], world: { reap: 2, lure: 1 } }) },
          ] },
        awaken: [aw('墨音 +1 枚，墨莲再绽一重（45% 威力）', { k: 'multi', add: 1 }), aw('墨莲开过，余音再绕一遍（50% 威力）', { k: 'echo', times: 1, delay: 1.8, power: 0.5 })],
      }),
      armor: form('inkoct', 'armor', {
        kind: 'cloak', name: '断腕·千面衣', desc: '看着是件宽袖长衫，袖子多了六只，还会自己挠痒。', stats: { regen: 0.003, res_shadow: 0.15, dmgTaken: -0.03 },
        passive: { desc: '受击时衣色骤变，隐去身形 1 秒（每 8 秒一次）。', procs: [{ on: 'hurt', icd: 8, desc: '变色', ops: [{ op: 'buff', who: 'self', dur: 1, name: '变色', status: [st('stealth', 1)] }] }] },
        skill: { name: '断腕求生', desc: '洗去减益，主动断下一只腕足留在原地撒泼 8 秒，吸引并拖拽敌人；8 秒内每次受击都会再断一腕替你挨打，伤口随即愈合一截（每 1.6 秒一次）。', life: '脱落的腕足闲不住，会独自留在原地割草收菜，把四周掉落的东西一件件拢成一堆；想边打边收时最是省心。',
          element: 'shadow', tags: ['guard', 'summon', 'heal', 'control'], cd: 16, cost: 22, anim: 'guard',
          ops: [
            { op: 'special', id: 'cleanse', at: 'self', radius: 2 },
            { op: 'summon', at: 'self', kind: 'totem', count: 1, dur: 8, hp: 1.5, interval: 1, reach: 4.2, taunt: true, shape: 'tentacle', ops: [{ op: 'nova', at: 'origin', radius: 4, shape: 'tentacle', payload: hit(0.32, { knock: -0.8, world: { reap: 1, gust: 1 } }) }] },
            { op: 'buff', who: 'self', dur: 8, id: 'inkoct_sever', name: '断腕', shield: 1.0, procs: [{ on: 'hurt', icd: 1.6, desc: '再断一腕', ops: [
              { op: 'summon', at: 'self', kind: 'totem', count: 1, dur: 4, hp: 0.8, interval: 1, reach: 4, taunt: true, shape: 'tentacle', ops: [{ op: 'nova', at: 'origin', radius: 3.2, shape: 'tentacle', payload: hit(0.25, { knock: -0.6, world: { reap: 0.6 } }) }] },
              { op: 'buff', who: 'self', dur: 1, name: '愈合', heal: 0.4 },
            ] }] },
          ] },
        awaken: [aw('断腕留存更久', { k: 'dur', mul: 1.35 }), aw('断腕吸食敌人精血反哺于你', { k: 'leech', v: 0.15 }, { k: 'power', mul: 1.15 })],
      }),
      wing: form('inkoct', 'wing', {
        kind: 'jet', name: '喷墨·遁流囊', desc: '背后一只鼓囊囊的墨囊，方向由你定，时机由它定。', stats: { move: 0.05, crit: 0.04, stamina: 0.06 },
        passive: { desc: '闪避时喷出一小口墨，在身后留下 2 秒迷眼墨渍（每 3 秒一次）。', procs: [{ on: 'dash', icd: 3, desc: '墨渍', ops: [{ op: 'zone', at: 'self', radius: 1.8, dur: 2, tick: 0.5, shape: 'ink', payload: hit(0.12, { status: [st('blind', 0.8)] }) }] }] },
        skill: { name: '泼墨遁形', desc: '喷出一团浓墨，自己借势倒掠 8 米并隐身 3 秒、暴击率 +25%；墨云滞留 3 秒，陷在里面的敌人目盲腿软，云散之际浓墨猛然向内坍缩，把来不及逃开的一并攥紧重创。', life: '隐身 3 秒足以贴近最胆小的灵兽；墨汁渗进地缝石隙，会把藏在下面的机关与宝匣一笔笔洇出轮廓来。',
          element: 'shadow', tags: ['move', 'zone', 'control', 'buff'], cd: 11, cost: 16, cast: 0.05, anim: 'dash',
          ops: [
            { op: 'nova', at: 'self', radius: 4, shape: 'ink', payload: hit(1.3, { knock: 1, status: [st('blind', 1.5)], world: { reveal: 1 } }) },
            { op: 'zone', at: 'self', radius: 4, dur: 3, tick: 0.5, shape: 'ink', payload: hit(0, { gauge: 0.3, status: [st('blind', 0.8), st('slow', 0.8)], world: { reveal: 0.4 } }), onEnd: [
              { op: 'nova', at: 'origin', radius: 4.4, shape: 'ink', payload: hit(2.7, { knock: -2.5, world: { reveal: 1 } }) },
            ] },
            { op: 'dash', delay: 0.05, dir: 'back', dist: 8, time: 0.3, invuln: true, shape: 'ink' },
            { op: 'buff', who: 'self', dur: 3, name: '遁形', stats: { crit: 0.25 }, status: [st('stealth', 3), st('haste', 3)] },
          ] },
        awaken: [aw('墨云更大', { k: 'area', mul: 1.3 }), aw('墨云收拢，把敌人困向云心', { k: 'gravity', radius: 4.5, force: 1.2 }, { k: 'dur', mul: 1.2 })],
      }),
      relic: form('inkoct', 'relic', {
        kind: 'brush', name: '八臂·太玄毫', desc: '笔杆是墨玉，笔毫是它自己的胡子，蘸一次墨能写八个人的字。', stats: { craft: 0.1, harvest: 0.06 },
        passive: { desc: '采集时两成几率多伸出一只触手帮忙，驻留 5 秒（每 5 秒一次）。', procs: [{ on: 'harvest', chance: 0.2, icd: 5, desc: '搭把手', ops: [{ op: 'summon', at: 'origin', kind: 'totem', count: 1, dur: 5, hp: 0.5, interval: 1, reach: 4, shape: 'tentacle', ops: [{ op: 'nova', at: 'origin', radius: 2.5, shape: 'tentacle', payload: hit(0.2, { world: { reap: 0.8, chop: 0.8, mine: 0.8 } }) }] }] }] },
        skill: { name: '墨分八臂', desc: '挥毫泼出一方墨池，池中探出 8 只触手，各自为战 9 秒：抽打、缠卷、把敌人往墨池中心拖。', life: '八只手八份活：割菜的割菜、砍树的砍树、凿矿的凿矿，剩下的把掉落物往一处拢——铺在资源扎堆的地方，一次就能搬空一小片。',
          element: 'shadow', tags: ['summon', 'control', 'life'], cd: 20, cost: 36, cast: 0.25, anim: 'raise',
          ops: [
            { op: 'nova', at: 'aim', range: 14, radius: 5, shape: 'ink', payload: hit(1.2, { status: [st('blind', 2)], world: { reveal: 1 } }) },
            { op: 'summon', range: 14, kind: 'totem', count: 8, dur: 9, hp: 0.6, interval: 1.3, reach: 4.5, shape: 'tentacle', ops: [{ op: 'melee', reach: 4.2, angle: 2.2, shape: 'tentacle', payload: hit(0.15, { knock: -0.4, world: { reap: 0.9, chop: 0.9, mine: 0.9, gust: 0.4 } }) }] },
          ] },
        awaken: [aw('墨池更阔，触手伸得更长（范围 +25%）', { k: 'area', mul: 1.25 }), aw('触手驻留更久，生活作用 +30%', { k: 'dur', mul: 1.25 }, { k: 'world', mul: 1.3 })],
      }),
    },
    rune: { id: 'inkoct', name: '分身', desc: '施放幻技时，一个墨影分身现身 3 秒，同步施放该幻技（45% 威力）。', life: '墨影与你一起浇水、伐木、采矿，相当于多了半双手；立于纹柱时，灵枢柱有近三成几率产出翻倍。', mods: [{ k: 'clone', power: 0.45, dur: 3 }] },
    ult: { name: '真身·太玄墨君', desc: '化为八臂齐挥的巨章，每一下都是八只手；期间墨影分身与你同施幻技，幻技数量 +2。', dur: 12, stats: { spi: 0.35, atk: 0.2, dmgTaken: -0.15 },
      start: [{ op: 'zone', at: 'self', follow: true, radius: 7, dur: 6, tick: 0.5, shape: 'ink', payload: hit(0.2, { status: [st('blind', 0.8), st('slow', 0.8)] }) }, { op: 'nova', at: 'self', radius: 7, shape: 'ink', payload: hit(2, { knock: -2, world: { reveal: 2, reap: 2, chop: 2 } }) }],
      basic: [{ op: 'melee', reach: 4.6, angle: 2.8, hits: 4, interval: 0.07, shape: 'tentacle', payload: hit(0.34, { knock: -0.2, world: { reap: 0.6, chop: 0.8, mine: 0.8 } }) }], basicInterval: 0.6,
      mods: [{ k: 'clone', power: 0.35, dur: 2 }, { k: 'multi', add: 2 }] },
    attacks: [
      { id: 'slap', name: '左右开弓', range: 3.6, cd: 2.4, windup: 0.45, tele: { kind: 'cone', size: 3.6, angle: 2, at: 'self' }, ops: [{ op: 'melee', reach: 3.6, angle: 2, hits: 3, interval: 0.14, shape: 'tentacle', payload: hit(0.42) }] },
      { id: 'inkjet', name: '喷墨', min: 2, range: 12, cd: 8, windup: 0.6, tele: { kind: 'circle', size: 2.6, at: 'target' }, ops: [{ op: 'proj', count: 1, speed: 16, radius: 0.5, dist: 14, shape: 'ink', payload: hit(0.7, { status: [st('blind', 2)] }), onEnd: [{ op: 'zone', radius: 2.6, dur: 3, tick: 0.5, shape: 'ink', payload: hit(0.15, { status: [st('slow', 0.8)] }) }] }] },
      { id: 'grab', name: '缠卷', min: 3, range: 9, cd: 11, windup: 0.7, tele: { kind: 'line', size: 9, at: 'self' }, ops: [{ op: 'proj', count: 1, speed: 22, radius: 0.6, dist: 10, shape: 'tentacle', payload: hit(0.9, { knock: -5, status: [st('root', 0.8)] }) }] },
    ],
    companion: { role: 'gather', aura: { harvest: 0.08, craft: 0.05 }, desc: '随行时八只手从不空着：两只打架、三只采集，余下三只替你扶正歪掉的帽子。' },
    work: { haul: 3, craft: 3, reap: 2 },
    ranch: { product: 'ink', every: 260, feed: ['fish', 'meat'], likes: ['bigfish', 'fish'] },
    temper: 'territorial', active: 'night', capture: { base: 0.27, hint: '受惊就喷墨遁走。等它喷完一次，墨囊空着的那几秒是最好的机会；夸它字好也行。' },
    drops: [{ item: 'ink', n: [1, 3], chance: 1 }, { item: 'meat', n: [1, 1], chance: 0.4 }, { item: 'pearl', n: [1, 1], chance: 0.06 }],
  },

  // ─────────────── 23 蜃珠贝 ───────────────
  {
    id: 'pearlclam', no: 23, name: '蜃珠贝', title: '吐气成城', element: 'light', element2: 'water', family: 'aqua', rarity: 3, world: 'tide',
    desc: '海市蜃楼是它打的一个哈欠。壳里含着一颗会做梦的珠子，梦见城池便有城池，梦见归人，岸上便真有人朝雾里走去。',
    base: { hp: 110, atk: 85, def: 125, spi: 125, spd: 3 },
    body: { plan: 'clam', size: 1, colors: { main: '#f3b8d4', belly: '#fff8fb', accent: '#6fbfe0', glow: '#fff2c4', eye: '#5b3b7a' }, prop: { body: 1.2, plump: 1.15 }, features: ['back:shell', 'lamp', 'mark:swirl', 'aura:bubbles'] },
    signature: 'relic',
    forms: {
      weapon: form('pearlclam', 'weapon', {
        kind: 'ring', name: '鲛泪·月明环', desc: '一圈细珠缀成的环，满月夜会自己涨大一分，缺月时又悄悄瘦回去。', stats: { crit: 0.05, luck: 0.06 },
        passive: { desc: '暴击时珠光滴落，为 4 米内友方疗伤（每 3 秒一次）。', procs: [{ on: 'crit', icd: 3, desc: '鲛珠有泪', ops: [{ op: 'nova', at: 'self', radius: 4, shape: 'drop', payload: hit(0, { gauge: 0, heal: 0.35, world: { water: 0.1 } }) }] }] },
        skill: { name: '珠落玉盘', desc: '掷出一轮明月似的大珠，落地碎成 8 颗小珠向四方迸溅，各自弹跳 3 次追索敌人——大珠小珠，声声入肉。', life: '碎珠在田埂间蹦蹦跳跳，落到哪株作物，哪株就得一点光、长高一截；蹦上岩壁则凿下些晶屑，夜里还能照见路。',
          element: 'light', tags: ['proj', 'life'], cd: 9, cost: 22, anim: 'throw',
          ops: [
            { op: 'proj', count: 1, speed: 17, radius: 0.8, dist: 18, gravity: 6, shape: 'moon', payload: hit(1.2, { world: { light: 1, mine: 2 } }), onEnd: [
              { op: 'proj', pattern: 'ring', count: 8, speed: 13, radius: 0.35, dist: 14, bounce: 3, homing: 1, shape: 'orb', payload: hit(0.42, { world: { light: 0.5, grow: 6, mine: 0.7 } }) },
            ] },
          ] },
        awaken: [aw('小珠再多弹 2 次', { k: 'bounce', add: 2 }), aw('大珠小珠越飞越重（每米 +5%），威力 +10%', { k: 'grow', v: 0.05 }, { k: 'power', mul: 1.1 })],
      }),
      armor: form('pearlclam', 'armor', {
        kind: 'shell', name: '含章·玉贝铠', desc: '两片玉色大贝合在胸前，内壁的虹彩里偶尔映出别人的往事。', stats: { def: 0.1, res_light: 0.2, luck: 0.03 },
        passive: { desc: '受击时两成半几率将那一下含成珠子，得一层护盾（每 4 秒一次）。', procs: [{ on: 'hurt', chance: 0.25, icd: 4, desc: '含痛成珠', ops: [{ op: 'buff', who: 'self', dur: 6, name: '含痛成珠', shield: 0.8 }] }] },
        skill: { name: '三开三阖', desc: '贝壳一阖一开，连作三回：阖时刀枪不入 0.6 秒，将 5 米内的飞矢含入壳中，化为灵力并为下一次幻技蓄势；开时珠光迸射，灼盲四周，吐出两颗明珠追敌而去。最后一开，8 米内友方各得一层珠盾。', life: '珠光三照，夜田节节拔高，隐匿的宝匣无处可藏；此后 20 秒怀珠在身，掉落品质与种植产量都沾着喜气。',
          element: 'light', tags: ['guard', 'area', 'proj', 'buff', 'life'], cd: 18, cost: 28, anim: 'guard',
          ops: [
            ...[0, 1.3, 2.6].flatMap((t): SkillOp[] => [
              { op: 'special', id: 'absorb', at: 'self', delay: t, radius: 5, power: 0.12 },
              { op: 'buff', who: 'self', delay: t, dur: 0.6, id: 'pearlclam_shut', name: '阖贝', status: [st('invuln', 0.6)] },
              { op: 'nova', at: 'self', delay: t + 0.6, radius: 5, shape: 'sun', payload: hit(1, { gauge: 0.6, knock: 1.5, status: [st('blind', 1)], world: { light: 1, grow: 10, reveal: 1 } }) },
              { op: 'proj', at: 'self', delay: t + 0.65, count: 2, spread: 1, speed: 18, radius: 0.4, dist: 24, homing: 1.2, shape: 'orb', payload: hit(0.45, { gauge: 0.4, world: { light: 0.5, mine: 1 } }) },
            ]),
            { op: 'buff', who: 'allies', delay: 3.2, radius: 8, dur: 8, id: 'pearlclam_shell', name: '珠盾', shield: 1.3 },
            { op: 'buff', who: 'self', delay: 3.2, dur: 20, id: 'pearlclam_blessing', name: '怀珠', stats: { luck: 0.25, farm: 0.15 } },
          ] },
        awaken: [aw('每回多吐一颗明珠，珠光再叠一重', { k: 'multi', add: 1 }), aw('冷却 -18%，珠光治愈自身', { k: 'cdr', mul: 0.82 }, { k: 'leech', v: 0.12 })],
      }),
      wing: form('pearlclam', 'wing', {
        kind: 'butterfly', name: '双阖·玉蝶翅', desc: '一对扇贝拼成的翅膀，飞起来「吧嗒、吧嗒」，怎么也优雅不了。', stats: { move: 0.04, stamina: 0.12 },
        passive: { desc: '闪避时原地留下 1 道蜃影诱敌 2 秒（每 6 秒一次）。', procs: [{ on: 'dash', icd: 6, desc: '蜃影', ops: [{ op: 'special', id: 'decoy', at: 'self', count: 1, dur: 2, ops: [{ op: 'nova', at: 'origin', radius: 2.2, shape: 'mirror', payload: hit(0.5, { status: [st('blind', 1)] }) }] }] }] },
        skill: { name: '明珠照海', desc: '玉翅一合，向后飘退 5 米，刀枪不入；双翅再开，怀中明珠放出一束 16 米长的珠光，随你目光扫动 1.6 秒，照盲并推开所及之敌。光尽，振翅拔起 5 米，悠悠滑翔 5 秒。', life: '珠光扫过，藏匿的宝箱与机关尽数现形，夜里的庄稼也当见了日头，掉落物顺着光被卷回来；收光腾空，足够攀上断崖、飘过一道海湾。',
          element: 'light', tags: ['move', 'beam', 'control', 'life'], cd: 11, cost: 20, anim: 'leap',
          ops: [
            { op: 'dash', dir: 'back', dist: 5, time: 0.22, invuln: true, shape: 'butterfly' },
            { op: 'beam', at: 'self', delay: 0.3, length: 16, width: 1.5, dur: 1.6, tick: 0.2, follow: true, shape: 'orb', payload: hit(0.42, { gauge: 0.25, knock: 0.6, status: [st('blind', 1.2)], world: { light: 1, reveal: 1, gust: 1, grow: 3 } }) },
            { op: 'launch', at: 'self', delay: 1.95, up: 5, forward: 3, glide: 5 },
          ] },
        awaken: [aw('珠光与滑翔延长三成，体态更轻（消耗 -25%）', { k: 'dur', mul: 1.3 }, { k: 'cost', mul: 0.75 }), aw('珠光命中时半数几率抖落一颗珍珠砸向敌人（每 0.9 秒一次）', { k: 'skyfall', count: 1, power: 0.35 })],
      }),
      relic: form('pearlclam', 'relic', {
        kind: 'mirror', name: '蜃楼·照海镜', desc: '贝壳磨成的铜绿小镜，照不出你，只照得出你想见的人站在海那头。', stats: { capture: 0.06, reaction: 0.08, spi: 0.04 },
        passive: { desc: '击杀敌人后镜中浮出它的残影，替你诱敌 3 秒后化光爆散（每 5 秒一次）。', procs: [{ on: 'kill', icd: 5, desc: '镜中残影', ops: [{ op: 'special', id: 'decoy', at: 'target', count: 1, dur: 3, ops: [{ op: 'nova', at: 'origin', radius: 2.6, shape: 'mirror', payload: hit(0.7, { status: [st('blind', 1.2)] }) }] }] }] },
        skill: { name: '蜃楼幻境', desc: '一口蜃气在 7 米内化作楼台，三道与你别无二致的幻影在雾中招摇 6 秒，诱得敌人团团转、时而倒戈相向；幻境破灭之际，每道幻影都爆成一团夺目白光。', life: '蜃气甜得野兽挪不开步，反复安抚之下最好捕捉；雾珠缓缓润湿田地，破灭的白光还会照破 4 米内隐匿的宝匣与暗影祭坛。',
          element: 'light', tags: ['summon', 'control', 'zone', 'life'], cd: 20, cost: 34, cast: 0.25, anim: 'raise',
          ops: [
            { op: 'special', id: 'decoy', range: 14, at: 'aim', count: 3, dur: 6, ops: [{ op: 'nova', at: 'origin', radius: 4, shape: 'sun', payload: hit(2, { status: [st('blind', 2)], world: { light: 1.5, reveal: 1.5 } }) }] },
            { op: 'zone', range: 14, element: 'water', radius: 7, dur: 6, tick: 1, shape: 'cloud', payload: hit(0.36, { element: 'water', status: [st('charm', 0.8, 1, 0.2), st('slow', 1.2)], world: { lure: 1.5, water: 0.08 } }) },
          ] },
        awaken: [aw('幻影 +1 道', { k: 'multi', add: 1 }), aw('幻境更久，幻影爆散时再炸开一重', { k: 'dur', mul: 1.2 }, { k: 'blast', radius: 3, power: 0.3 })],
      }),
    },
    rune: { id: 'pearlclam', name: '镜影', desc: '施放幻技时，身后同时映出一道反方向的同款幻技（55% 威力）。', life: '前后两畦一起浇，左右两排一起砍，走在田埂正中最划算；立于纹柱时，灵枢柱有三成三的几率产出翻倍。', mods: [{ k: 'mirror', power: 0.55 }] },
    ult: { name: '真身·吞月蜃君', desc: '化为一开一合皆成幻海的巨蜃，吐珠如雨；期间幻技前后双映，反应强度大增。', dur: 12, stats: { def: 0.35, spi: 0.35, reaction: 0.3 },
      start: [{ op: 'special', id: 'decoy', at: 'self', count: 4, dur: 5, ops: [{ op: 'nova', at: 'origin', radius: 3.5, shape: 'sun', payload: hit(1, { status: [st('blind', 1.5)], world: { light: 1 } }) }] }, { op: 'nova', at: 'self', radius: 8, shape: 'sun', payload: hit(1.8, { heal: 0.8, status: [st('blind', 2)], world: { light: 3, reveal: 3, grow: 30 } }) }],
      basic: [{ op: 'proj', count: 3, spread: 0.5, speed: 20, radius: 0.5, dist: 24, bounce: 2, homing: 1, shape: 'orb', payload: hit(0.42, { world: { light: 0.4, mine: 1 } }) }], basicInterval: 0.55,
      mods: [{ k: 'mirror', power: 0.5 }] },
    attacks: [
      { id: 'pearl', name: '吐珠', min: 2, range: 13, cd: 3, windup: 0.55, tele: { kind: 'line', size: 13, at: 'self' }, ops: [{ op: 'proj', count: 1, speed: 15, radius: 0.5, dist: 16, bounce: 2, shape: 'orb', payload: hit(1.0) }] },
      { id: 'clap', name: '阖壳夹击', range: 2.6, cd: 5, windup: 0.6, tele: { kind: 'cone', size: 2.8, angle: 1.4, at: 'self' }, ops: [{ op: 'melee', reach: 2.8, angle: 1.4, shape: 'fang', payload: hit(1.2, { status: [st('root', 1)] }) }] },
      { id: 'mirage', name: '吐蜃', range: 12, cd: 15, windup: 0.8, tele: { kind: 'circle', size: 4, at: 'self' }, ops: [{ op: 'special', id: 'decoy', at: 'self', count: 2, dur: 5, ops: [{ op: 'nova', at: 'origin', radius: 2.5, shape: 'sun', payload: hit(0.8, { status: [st('blind', 1.2)] }) }] }, { op: 'dash', dir: 'back', dist: 6, time: 0.4 }] },
    ],
    companion: { role: 'support', aura: { luck: 0.06, reaction: 0.05 }, desc: '随行时吧嗒吧嗒地跳，战斗里吐出与你一模一样的幻影分担敌意，闲时偶尔吐颗小珠子给你。' },
    work: { light: 3, craft: 2, ranch: 2 },
    ranch: { product: 'pearl', every: 380, feed: ['fish', 'spirit'], likes: ['kelp', 'dewdrop'] },
    temper: 'timid', active: 'any', capture: { base: 0.17, hint: '你看见的多半不是它。先打散幻影，真身在雾最浓处；月光或光系幻技会让它自己开壳。' },
    drops: [{ item: 'pearl', n: [1, 2], chance: 0.7 }, { item: 'shell', n: [1, 3], chance: 1 }, { item: 'dewdrop', n: [1, 2], chance: 0.4 }],
  },

  // ─────────────── 24 沧溟鲲 ───────────────
  {
    id: 'leviakun', no: 24, name: '沧溟鲲', title: '北冥有鱼', element: 'water', element2: 'wind', family: 'aqua', rarity: 4, world: 'tide', boss: true,
    desc: '北冥有鱼，其名为鲲，不知其几千里也。沧溟界的群岛是它翻身时抖落的水花，如今它想飞了，海便跟着站了起来。',
    base: { hp: 160, atk: 120, def: 110, spi: 120, spd: 5 },
    body: { plan: 'whale', size: 7, hover: 3, colors: { main: '#1f5f9e', belly: '#e3f4ff', accent: '#63e0d0', glow: '#a8f7ff', eye: '#ffdf7a' }, prop: { body: 1.3, wings: 1.5, tail: 1.3, head: 1.1 }, features: ['mark:swirl', 'mane:cloud', 'tail:fish', 'wings:feather', 'aura:water'] },
    signature: 'wing',
    forms: {
      weapon: form('leviakun', 'weapon', {
        kind: 'spear', name: '北冥·镇海戟', desc: '长戟通体如凝住的深海，掂在手里不重，插进地里却谁也拔不出。', stats: { atk: 0.06, dmg_water: 0.1 },
        passive: { desc: '普攻时戟尖推出一道潮刃（每 2 秒一次）。', procs: [{ on: 'basic', icd: 2, desc: '戟尖潮生', ops: [{ op: 'proj', at: 'self', count: 1, speed: 20, radius: 0.9, dist: 14, pierce: 5, shape: 'wave', payload: hit(0.45, { knock: 1, world: { water: 0.12, reap: 0.5 } }) }] }] },
        skill: { name: '一戟定沧海', desc: '巨戟自天穹贯落，掀起 3.5 米内的敌人并将其钉在原地 0.8 秒。沧海随即应召：一道七米宽的巨潮自你身后涌起，裹挟沿途之敌直推十七米，在尽头撞碎成漫天海啸，把潮中一切高高抛起。', life: '巨戟一落，矿岩崩裂；潮头碾过，田垄尽数浇透，熟了的庄稼与浅滩上的鱼获一并收下，散落之物也随退潮送回你脚边。',
          element: 'water', tags: ['area', 'zone', 'control', 'life'], cd: 16, cost: 34, cast: 0.3, anim: 'thrust',
          ops: [
            { op: 'nova', delay: 0.4, at: 'aim', range: 16, radius: 3.5, shape: 'spear', payload: hit(2.8, { lift: 2, status: [st('root', 0.8)], world: { mine: 5, reap: 1 } }) },
            { op: 'zone', at: 'self', delay: 0.9, radius: 3.5, dur: 1.2, tick: 0.2, drift: 14, shape: 'wave', payload: hit(0.5, { gauge: 0.4, knock: 2.6, world: { water: 0.12, reap: 1, gust: 1 } }), onEnd: [
              { op: 'nova', radius: 6, shape: 'wave', payload: hit(2.8, { lift: 4, knock: 2, world: { water: 0.4, gust: 1.5 } }) },
            ] },
          ] },
        awaken: [aw('戟落更广，潮头宽出两成半', { k: 'area', mul: 1.25 }), aw('海风入潮：命中时在敌人脚下卷起一道风龙，与潮水相激（每 2 秒一次），威力 +10%', { k: 'proc', proc: { on: 'hit', icd: 2, desc: '海风入潮', ops: [{ op: 'nova', at: 'target', element: 'wind', radius: 3, shape: 'tornado', payload: hit(0.4, { element: 'wind', lift: 1, world: { gust: 1 } }) }] } }, { k: 'power', mul: 1.1 })],
      }),
      armor: form('leviakun', 'armor', {
        kind: 'scale', name: '吞舟·鲲鳞铠', desc: '一鳞便是一面小海，贴着耳朵听，里面有整支船队在唱歌。', stats: { hp: 0.12, res_water: 0.2, res_wind: 0.1 },
        passive: { desc: '受击时鳞间潮水回涌，推开近敌并为 5 米内友方疗伤（每 5 秒一次）。', procs: [{ on: 'hurt', icd: 5, desc: '鳞间潮涌', ops: [{ op: 'nova', at: 'self', radius: 5, shape: 'wave', payload: hit(0.4, { knock: 2, heal: 0.3, world: { water: 0.15 } }) }] }] },
        skill: { name: '吞舟潜渊', desc: '张口将 6 米内的同伴尽数护入腹中，1.8 秒内刀兵不侵、减益尽消；你则沉入深渊疾行 2 秒，破水而出时掀起滔天水柱，重创敌人、普降甘霖治愈众人。', life: '潜渊时脚程大增且无人能见，正好闯过险地；破水处水柱化雨，浇透 7 米田地，鱼群与掉落物被一并掀到岸上。',
          element: 'water', tags: ['guard', 'move', 'heal', 'area'], cd: 22, cost: 36, cast: 0.1, anim: 'leap',
          ops: [
            { op: 'special', id: 'cleanse', at: 'self', radius: 6 },
            { op: 'buff', who: 'allies', radius: 6, dur: 1.8, name: '鲲腹', status: [st('invuln', 1.8)] },
            { op: 'special', id: 'burrow', at: 'self', dur: 2, ops: [
              { op: 'nova', at: 'self', radius: 7, shape: 'wave', payload: hit(6, { lift: 4, knock: 2, heal: 1.2, world: { water: 0.8, reap: 3, gust: 1.5 } }) },
              { op: 'proj', at: 'self', pattern: 'rain', count: 8, area: 6, interval: 0.1, speed: 18, radius: 0.8, dist: 16, shape: 'drop', payload: hit(0.4, { heal: 0.1, world: { water: 0.2 } }) },
            ] },
            { op: 'buff', who: 'self', delay: 2, dur: 8, name: '沧溟护体', shield: 2 },
          ] },
        awaken: [aw('破水威力 +20%，护体更久', { k: 'power', mul: 1.2 }, { k: 'dur', mul: 1.2 }), aw('破水处留下 5 秒潮池，不断冲刷敌人，冷却 -12%', { k: 'trail', element: 'water', dur: 5, power: 0.25 }, { k: 'cdr', mul: 0.88 })],
      }),
      wing: form('leviakun', 'wing', {
        kind: 'cloud', name: '垂天·云翼', desc: '其翼若垂天之云。只展开一角，十里之内便以为天要下雨了。', stats: { move: 0.07, stamina: 0.12, dmg_wind: 0.06 },
        passive: { desc: '闪避时云翼一扇，风吹开 3.5 米内敌人，并把掉落物拂到你身旁（每 3 秒一次）。', procs: [{ on: 'dash', icd: 3, desc: '云翼一扇', ops: [{ op: 'nova', at: 'self', element: 'wind', radius: 3.5, shape: 'cloud', payload: hit(0.4, { element: 'wind', knock: 2.5, world: { gust: 1.5 } }) }] }] },
        skill: { name: '鲲化鹏程', desc: '化而为鸟，怒而飞：驮起 6 米内的同伴冲天 14 米、前掠 16 米，而后收翼直坠，落处海啸滔天，重创 9 米内一切，十二道巨浪向四面奔涌而去。', life: '一跃跨海，全队同行；海啸漫过的田地尽数浇透，浅滩鱼群被整片拍上岸来，奔浪沿途聚拢掉落，随后降雨 40 秒，泽被整个世界。',
          element: 'water', tags: ['move', 'area', 'life'], cd: 26, cost: 44, cast: 0.35, anim: 'leap',
          ops: [
            { op: 'launch', at: 'self', up: 14, forward: 16, allies: 6 },
            { op: 'nova', at: 'self', delay: 2.3, radius: 9, shape: 'wave', payload: hit(9.5, { lift: 3, status: [st('slow', 3)], world: { water: 1, reap: 4, chop: 3, mine: 3 } }) },
            { op: 'proj', at: 'self', delay: 2.35, pattern: 'ring', count: 12, speed: 13, radius: 1.3, dist: 16, pierce: 20, shape: 'wave', payload: hit(0.45, { knock: 4, world: { water: 0.5, reap: 1, gust: 1 } }) },
            { op: 'special', id: 'weather', arg: 'rain', at: 'self', delay: 2.3, dur: 40 },
          ] },
        awaken: [aw('海啸席卷更广', { k: 'area', mul: 1.25 }), aw('海啸退而复来（45% 威力）', { k: 'echo', times: 1, delay: 1.2, power: 0.45 })],
      }),
      relic: form('leviakun', 'relic', {
        kind: 'tome', name: '北冥·逍遥残卷', desc: '湿漉漉的一卷旧书，翻到末页，字便一个个游走，只剩一句「一鲸落，万物生」。', stats: { farm: 0.1, ranch: 0.1, spi: 0.05 },
        passive: { desc: '击杀敌人后其地生出一方小小潮池，6 秒内滋养友方与作物（每 4 秒一次）。', procs: [{ on: 'kill', icd: 4, desc: '归于沧海', ops: [{ op: 'zone', at: 'target', radius: 3, dur: 6, tick: 1, shape: 'drop', payload: hit(0.15, { heal: 0.1, world: { water: 0.06, grow: 5 } }) }] }] },
        skill: { name: '鲸落万物生', desc: '唤来一具远古巨鲸的灵影缓缓沉落，砸出沉闷的深海回响；鲸骨化作 8 米生境，14 秒内抽取敌人气力、慢慢治愈所有友方。', life: '鲸落之地十四秒的催熟与灌溉胜过寻常一日耕作；生境散去后，原地会长出 3 丛灵藻与 2 座珊瑚礁，留存两分钟任你采收。',
          element: 'water', tags: ['area', 'zone', 'heal', 'life'], cd: 30, cost: 42, cast: 0.4, anim: 'raise',
          ops: [
            { op: 'nova', delay: 0.9, at: 'aim', range: 14, radius: 6, shape: 'fish', payload: hit(4.4, { status: [st('slow', 3)], world: { water: 0.4 } }) },
            { op: 'zone', delay: 1, range: 14, radius: 8, dur: 14, tick: 1, shape: 'soul', payload: hit(0.46, { heal: 0.14, status: [st('weaken', 1.5)], world: { grow: 18, water: 0.08 } }), onEnd: [
              { op: 'special', id: 'sprout', arg: 'kelp_bed', radius: 6, count: 3, dur: 120 },
              { op: 'special', id: 'sprout', arg: 'coral_reef', radius: 6, count: 2, dur: 120 },
            ] },
          ] },
        awaken: [aw('生境扩大两成', { k: 'area', mul: 1.2 }), aw('生境延长三成，催熟灌溉 +30%', { k: 'dur', mul: 1.3 }, { k: 'world', mul: 1.3 })],
      }),
    },
    rune: { id: 'leviakun', name: '海纳', desc: '幻技命中点生出漩涡，将 5 米内的敌人猛然聚拢；聚成一处的海水随之涌起，对 3.5 米内的敌人再造成 35% 威力。', life: '海纳百川，聚拢的猎物一网可捕，掉落之物也顺势归拢；涌潮再把近旁的矿石草木一并冲刷一遍；立于纹柱时，灵枢柱效率 +30%。', mods: [{ k: 'gravity', radius: 5, force: 2.5 }, { k: 'blast', radius: 3.5, power: 0.35 }] },
    ult: { name: '真身·扶摇巨鲲', desc: '化身遮天巨鲲，摆尾成潮、振鳍成风；期间幻技范围 +30%，命中处皆生漩涡。', dur: 15, stats: { hp: 0.4, atk: 0.35, move: 0.2, def: 0.2 },
      start: [{ op: 'nova', at: 'self', radius: 12, shape: 'wave', payload: hit(4, { lift: 3, heal: 1.5, world: { water: 1, reap: 4, gust: 2 } }) }, { op: 'special', id: 'weather', arg: 'rain', at: 'self', dur: 40 }],
      basic: [{ op: 'proj', count: 3, spread: 0.8, speed: 20, radius: 1.2, dist: 16, pierce: 20, shape: 'wave', payload: hit(0.5, { knock: 1.5, world: { water: 0.25, reap: 1 } }) }, { op: 'nova', at: 'aim', range: 5, radius: 3.5, shape: 'wave', payload: hit(1.0, { lift: 0.6, world: { mine: 2, chop: 2 } }) }], basicInterval: 0.75,
      mods: [{ k: 'gravity', radius: 4, force: 1.5 }, { k: 'area', mul: 1.3 }] },
    attacks: [
      { id: 'gulp', name: '吞舟之口', range: 8, cd: 5, windup: 0.9, tele: { kind: 'cone', size: 8, angle: 1.3, at: 'self' }, ops: [{ op: 'melee', reach: 8, angle: 1.3, shape: 'fang', payload: hit(1.9, { knock: -4 }) }] },
      { id: 'surge', name: '摆尾推潮', min: 4, range: 26, cd: 7, windup: 0.8, tele: { kind: 'cone', size: 24, angle: 1.3, at: 'self' }, ops: [{ op: 'proj', at: 'self', count: 5, spread: 1.2, speed: 13, radius: 1.3, dist: 26, pierce: 20, shape: 'wave', payload: hit(1.3, { knock: 4 }) }] },
      { id: 'geyser', name: '喷泉连珠', range: 26, cd: 9, windup: 0.8, tele: { kind: 'circle', size: 2.8, at: 'target' }, ops: [
        { op: 'nova', at: 'aim', range: 26, radius: 2.8, shape: 'wave', payload: hit(1.3, { lift: 2.5 }) },
        { op: 'proj', delay: 0.4, pattern: 'rain', range: 26, count: 10, area: 8, interval: 0.15, speed: 16, radius: 1.2, dist: 20, shape: 'drop', payload: hit(0.8) }] },
      { id: 'breach', name: '跃海坠击', min: 6, range: 24, cd: 13, windup: 1.4, tele: { kind: 'circle', size: 9, at: 'target' }, weight: 1.2, ops: [{ op: 'dash', dist: 16, time: 0.7, width: 3 }, { op: 'nova', delay: 0.75, at: 'aim', range: 24, radius: 9, shape: 'wave', payload: hit(2.3, { lift: 2.5, knock: 3 }) }] },
      { id: 'maelstrom', name: '归墟', phase: 2, range: 24, cd: 20, windup: 1.2, tele: { kind: 'circle', size: 14, at: 'self' }, weight: 1.5, ops: [
        { op: 'zone', at: 'self', radius: 14, dur: 5, tick: 0.5, pull: 0.8, shape: 'tornado', payload: hit(0.18, { status: [st('slow', 0.8)] }) },
        { op: 'nova', at: 'self', delay: 5.2, radius: 9, shape: 'wave', payload: hit(2.8, { knock: 8, lift: 3 }) }] },
      { id: 'pod', name: '海众来朝', phase: 2, range: 30, cd: 30, windup: 1, tele: { kind: 'none', size: 0 }, ops: [
        { op: 'summon', at: 'self', kind: 'beast', species: 'bubblefin', count: 3, dur: 25, hp: 0.05, interval: 2.4, reach: 14, ops: [{ op: 'proj', count: 2, spread: 0.4, speed: 10, radius: 0.5, dist: 16, homing: 0.35, shape: 'bubble', payload: hit(0.45, { status: [st('float', 0.6, 1, 0.2)] }) }] },
        { op: 'buff', who: 'self', dur: 12, name: '海众护驾', shield: 2.5 }] },
      { id: 'heavenwing', name: '垂天之翼', phase: 3, range: 30, cd: 24, windup: 1.8, tele: { kind: 'circle', size: 26, at: 'self' }, weight: 1.6, ops: [
        { op: 'proj', at: 'origin', pattern: 'ring', count: 9, speed: 9, radius: 1.5, dist: 28, pierce: 40, shape: 'wave', payload: hit(1.4, { knock: 5 }) },
        { op: 'proj', at: 'origin', delay: 1.4, element: 'wind', pattern: 'ring', count: 7, speed: 7, radius: 1.7, dist: 28, pierce: 40, homing: 0.12, shape: 'tornado', payload: hit(1.2, { element: 'wind', lift: 3 }) },
        { op: 'proj', at: 'origin', delay: 2.8, pattern: 'ring', count: 9, speed: 9, radius: 1.5, dist: 28, pierce: 40, shape: 'wave', payload: hit(1.4, { knock: 5 }) }] },
    ],
    companion: { role: 'guard', aura: { hp: 0.06, dmg_water: 0.08, stamina: 0.1 }, desc: '随行时缩成一头丈许小鲲浮在你身侧，危急时摆尾推潮护主，得空便喷一口水把你的田浇了。' },
    work: { water: 5, haul: 4, ranch: 3 },
    ranch: { product: 'bigfish', every: 240, feed: ['fish', 'spirit'], likes: ['bigfish', 'pearl'] },
    temper: 'aggressive', active: 'any', capture: { base: 0.08, hint: '漩涡收拢时别往外硬游，绕着它转；垂天之翼的浪墙间有缝。它力竭浮在海面时，契符要贴在额心云纹上。' },
    drops: [{ item: 'pearl', n: [2, 4], chance: 1 }, { item: 'bigfish', n: [4, 8], chance: 1 }, { item: 'scale', n: [3, 6], chance: 1 }, { item: 'talisman3', n: [1, 2], chance: 0.7 }],
  },

  // ─────────────── 51 食梦貘 ───────────────
  {
    id: 'dreamtapir', no: 51, name: '食梦貘', title: '枕边客', element: 'shadow', element2: 'light', family: 'beast', rarity: 4, world: 'mirage',
    desc: '你昨夜有没有一个醒来就记不起的噩梦？那是被它吃掉了。偶尔它也会挑食，把美梦剩一角放回你枕边，沾着星光和口水。',
    base: { hp: 125, atk: 110, def: 100, spi: 160, spd: 4.4 },
    body: { plan: 'quad', size: 1.4, colors: { main: '#2f2658', belly: '#f3e9ff', accent: '#8f7bff', glow: '#ffd6f5', eye: '#ffe9a0' }, prop: { plump: 1.35, head: 1.15, legs: 0.75, tail: 0.6, ears: 0.9 }, features: ['ears:round', 'face:snout', 'mark:stars', 'back:stars', 'aura:stars', 'collar:bell'] },
    signature: 'relic',
    forms: {
      weapon: form('dreamtapir', 'weapon', {
        kind: 'lute', name: '残梦·焦尾琴', desc: '琴尾有一截焦痕，据说是某个弹琴人梦里起了火，它连火带梦一口吞下时烫的。', stats: { spi: 0.07, crit: 0.04, capture: 0.04 },
        passive: { desc: '击杀敌人时余梦溢散，令其周围 3 米内的敌人昏睡 1.5 秒（每 4 秒一次）。', procs: [{ on: 'kill', icd: 4, desc: '余梦溢散', ops: [{ op: 'nova', at: 'target', radius: 3, shape: 'cloud', payload: hit(0.3, { status: [st('sleep', 1.5)] }) }] }] },
        skill: { name: '黄粱三叠', desc: '一叠入梦，5 缕琴音缠上敌人令其迟缓；二叠沉梦，脚下梦沼翻涌、气力尽失；三叠梦醒，天光乍破，影与光在敌人身上轰然相撞。', life: '前两叠哄得野兽昏昏欲睡、毫无戒心；第三叠的天光洒进田里，夜间作物也会以为天亮了，跟着猛长一截。',
          element: 'shadow', tags: ['proj', 'zone', 'area', 'control'], cd: 10, cost: 26, anim: 'channel',
          ops: [
            { op: 'proj', count: 5, spread: 0.8, speed: 17, radius: 0.45, dist: 20, homing: 0.8, shape: 'note', payload: hit(0.3, { status: [st('slow', 2.5)], world: { lure: 0.5 } }) },
            { op: 'zone', delay: 0.6, range: 16, radius: 4, dur: 1.4, tick: 0.35, shape: 'smoke', payload: hit(0.25, { status: [st('weaken', 4), st('slow', 0.8)], world: { lure: 0.6 } }) },
            { op: 'nova', delay: 2.1, at: 'aim', range: 16, element: 'light', radius: 4.6, shape: 'sun', payload: hit(1.6, { element: 'light', world: { light: 1.5, grow: 20, reap: 1 } }) },
          ] },
        awaken: [aw('梦沼翻涌更久，迟缓与虚弱延长四成', { k: 'dur', mul: 1.4 }), aw('琴音与梦光范围更广，命中有两成几率令敌人昏睡', { k: 'area', mul: 1.2 }, { k: 'status', s: { id: 'sleep', dur: 1.2, chance: 0.2 } })],
      }),
      armor: form('dreamtapir', 'armor', {
        kind: 'robe', name: '云梦·食魇袍', desc: '袍里衬着历代噩梦的皮，奇怪的是穿起来格外安稳，一沾枕头就睡得着。', stats: { hp: 0.06, res_shadow: 0.2, regen: 0.002, ranch: 0.08 },
        passive: { desc: '施放幻技时吞下一口残梦，回复少量生命（每 4 秒一次）。', procs: [{ on: 'cast', icd: 4, desc: '吞一口梦', ops: [{ op: 'buff', who: 'self', dur: 1, name: '吞一口梦', heal: 0.3 }] }] },
        skill: { name: '噩梦为粮', desc: '长鼻一卷，将 9 米内友方身上的减益与周遭敌人的精气一并吸食，吃饱后给众人披上梦绒护盾；6 秒内谁敢伤你，便会当场打起瞌睡（每 1.5 秒一次）。', life: '净化被侵蚀的机关，也把野兽的惊惧一并吃掉——受安抚的灵兽放下戒心，隐匿的宝匣亦从梦的边角里露出来。',
          element: 'shadow', tags: ['guard', 'heal', 'buff', 'control'], cd: 16, cost: 26, anim: 'guard',
          ops: [
            { op: 'special', id: 'cleanse', at: 'self', radius: 9 },
            { op: 'nova', at: 'self', radius: 6, shape: 'soul', payload: hit(2.6, { knock: -1.5, leech: 0.3, status: [st('weaken', 4)], world: { reveal: 1.5, lure: 1.5 } }) },
            { op: 'buff', who: 'allies', radius: 9, dur: 6, name: '梦绒', shield: 1.3 },
            { op: 'buff', who: 'self', dur: 6, id: 'dreamtapir_nap', name: '勿扰清梦', procs: [{ on: 'hurt', icd: 1.5, desc: '瞌睡', ops: [{ op: 'nova', at: 'target', radius: 1.6, shape: 'cloud', payload: hit(0.45, { status: [st('sleep', 1.2)] }) }] }] },
          ] },
        awaken: [aw('吸食时吸取更多生命', { k: 'leech', v: 0.2 }), aw('食量见长：每次施放叠加威力，至多 4 层', { k: 'ramp', per: 0.12, max: 4 }, { k: 'cdr', mul: 0.88 })],
      }),
      wing: form('dreamtapir', 'wing', {
        kind: 'butterfly', name: '庄周·栩然翼', desc: '不知是你梦见了这双翅膀，还是这双翅膀梦见了你。', stats: { move: 0.06, stamina: 0.08, cdr: 0.03 },
        passive: { desc: '闪避时化出 2 只梦蝶追向敌人（每 2.5 秒一次）。', procs: [{ on: 'dash', icd: 2.5, desc: '梦蝶', ops: [{ op: 'proj', at: 'self', count: 2, spread: 1.6, speed: 12, radius: 0.4, dist: 18, homing: 1.1, shape: 'butterfly', payload: hit(0.3, { world: { grow: 5 } }) }] }] },
        skill: { name: '庄周梦蝶', desc: '魂魄化蝶飘然离体，隐身 4 秒并可滑翔 8 秒；酣睡的躯壳留在原地引来敌人围攻，4 秒后大梦初醒，躯壳散作 8 只梦蝶追索四方，两成半几率令其入眠。', life: '化蝶可越墙过涧、无声接近野兽；留下的躯壳替你引开视线；散开的蝶群飞过田间，沿途为作物传粉催熟。',
          element: 'shadow', tags: ['move', 'summon', 'proj', 'buff'], cd: 14, cost: 24, cast: 0.05, anim: 'leap',
          ops: [
            { op: 'special', id: 'decoy', at: 'self', count: 1, dur: 4, ops: [
              { op: 'proj', pattern: 'ring', count: 8, speed: 12, radius: 0.45, dist: 20, homing: 1.1, shape: 'butterfly', payload: hit(0.55, { status: [st('sleep', 1.2, 1, 0.25)], world: { grow: 12, light: 0.3 } }) },
              { op: 'nova', radius: 3, shape: 'butterfly', payload: hit(0.8, { status: [st('slow', 2)], world: { grow: 12 } }) },
            ] },
            { op: 'buff', who: 'self', dur: 8, name: '栩栩然', status: [st('stealth', 4), st('feather', 8)] },
            { op: 'launch', at: 'self', up: 5, forward: 4, glide: 8 },
          ] },
        awaken: [aw('梦蝶可穿透 2 个目标', { k: 'pierce', add: 2 }), aw('梦蝶命中后，蝶影再飞向附近 2 个目标（40% 威力）', { k: 'chain', jumps: 2, power: 0.4 }, { k: 'dur', mul: 1.15 })],
      }),
      relic: form('dreamtapir', 'relic', {
        kind: 'hourglass', name: '南柯·蚁漏', desc: '漏中装的不是沙，是一群抬着王冠走来走去的小蚂蚁，走完一轮，便是一生。', stats: { spi: 0.08, capture: 0.06, xp: 0.05 },
        passive: { desc: '收割或采集时，两成几率让 4 米内作物恍惚间多长了 20 秒（每 4 秒一次）。', procs: [{ on: 'harvest', chance: 0.2, icd: 4, desc: '恍如隔日', ops: [{ op: 'nova', at: 'origin', radius: 4, shape: 'clock', payload: hit(0, { gauge: 0, world: { grow: 20 } }) }] }] },
        skill: { name: '南柯一梦', desc: '蚁漏倒转，7 米内的敌人齐齐入眠 4 秒，任你刀剑加身也唤不醒；梦中所受的伤全都记在账上，醒来那一刻再行迸发一次，紧接着影爆未歇，光爆又至。', life: '梦中的野兽最是温顺，捕捉率额外 +25%；梦外四秒，梦里却过了许多个春秋——醒来时，圈内的作物已凭空长了一大截。',
          element: 'shadow', tags: ['control', 'area', 'life'], cd: 24, cost: 42, cast: 0.35, anim: 'raise',
          ops: [
            { op: 'special', id: 'dream', range: 16, at: 'aim', radius: 7, dur: 4, power: 0.25 },
            { op: 'zone', range: 16, radius: 7, dur: 4, tick: 1, shape: 'clock', payload: hit(0, { gauge: 0, status: [st('slow', 1.2)], world: { lure: 1, grow: 12 } }), onEnd: [
              { op: 'nova', at: 'origin', delay: 0.05, radius: 7, shape: 'soul', payload: hit(7, { world: { grow: 12, reveal: 2 } }) },
              { op: 'nova', at: 'origin', delay: 0.35, element: 'light', radius: 7, shape: 'sun', payload: hit(2.6, { element: 'light', status: [st('blind', 2)], world: { light: 2, grow: 20 } }) },
            ] },
          ] },
        awaken: [aw('入梦范围扩大两成', { k: 'area', mul: 1.2 }), aw('梦醒时必有惊雷般的顿悟：暴击率 +30%，暴伤 +40%', { k: 'crit', rate: 0.3, dmg: 0.4 })],
      }),
    },
    rune: { id: 'dreamtapir', name: '梦蚀', desc: '幻技命中在目标身上刻下梦印 6 秒，使其承受更多伤害；命中有两成几率令梦印圆满，周围 2 米内敌人昏睡 1.5 秒（每 3 秒一次）。', life: '一边劳作一边就把来犯的野兽哄睡了，睡着的灵兽最易结契；立于纹柱时，灵枢柱效率 +30%。', mods: [{ k: 'status', s: { id: 'mark', dur: 6, stack: 1 } }, { k: 'proc', proc: { on: 'hit', chance: 0.2, icd: 3, desc: '梦印圆满', ops: [{ op: 'nova', at: 'target', radius: 2, shape: 'cloud', payload: hit(0.5, { status: [st('sleep', 1.5)] }) }] } }] },
    ult: { name: '真身·太虚梦主', desc: '化为踏星而行的巨貘，长鼻一卷便是一场大梦；期间幻技皆可催眠，命中恢复生命，威力 +15%。', dur: 13, stats: { spi: 0.4, atk: 0.3, dmgTaken: -0.2 },
      start: [{ op: 'special', id: 'dream', at: 'self', radius: 10, dur: 3, power: 0.2 }, { op: 'nova', at: 'self', delay: 3, radius: 10, shape: 'soul', payload: hit(4, { world: { reveal: 3, grow: 30 } }) }],
      basic: [{ op: 'melee', reach: 4.2, angle: 2, shape: 'soul', payload: hit(0.7, { leech: 0.08, world: { reap: 1, chop: 1 } }) }, { op: 'proj', element: 'light', count: 3, spread: 0.7, speed: 20, radius: 0.45, dist: 22, homing: 1, shape: 'star', payload: hit(0.35, { element: 'light', world: { light: 0.5, mine: 0.8 } }) }], basicInterval: 0.6,
      mods: [{ k: 'status', s: { id: 'sleep', dur: 0.8, chance: 0.1 } }, { k: 'leech', v: 0.06 }, { k: 'power', mul: 1.15 }] },
    attacks: [
      { id: 'snout', name: '长鼻卷击', range: 3.6, cd: 2.6, windup: 0.5, tele: { kind: 'cone', size: 3.6, angle: 1.6, at: 'self' }, ops: [{ op: 'melee', reach: 3.6, angle: 1.6, shape: 'soul', payload: hit(1.2, { knock: 2 }) }] },
      { id: 'lullaby', name: '催眠星点', min: 3, range: 14, cd: 7, windup: 0.8, tele: { kind: 'cone', size: 13, angle: 0.9, at: 'self' }, ops: [{ op: 'proj', count: 5, spread: 0.9, speed: 9, radius: 0.5, dist: 16, homing: 0.12, shape: 'star', payload: hit(0.45, { status: [st('sleep', 1.2, 1, 0.3)] }) }] },
      { id: 'nightmare', name: '魇沼', range: 13, cd: 12, windup: 1, tele: { kind: 'circle', size: 4, at: 'target' }, ops: [{ op: 'zone', range: 14, radius: 4, dur: 4, tick: 0.5, shape: 'smoke', payload: hit(0.25, { status: [st('slow', 0.8), st('weaken', 2)] }), onEnd: [{ op: 'nova', radius: 4, shape: 'soul', payload: hit(1.2) }] }] },
    ],
    companion: { role: 'support', aura: { spi: 0.05, capture: 0.05, regen: 0.001 }, desc: '随行时踩着星点慢悠悠地走，替你吃掉身上的减益，遇上难缠的敌人就用鼻尖一点，让它先睡一觉。' },
    work: { ranch: 4, guard: 3, light: 2 },
    ranch: { product: 'miragepearl', every: 480, feed: ['spirit', 'fruit'], likes: ['darklotus', 'honey'] },
    temper: 'neutral', active: 'night', capture: { base: 0.12, hint: '只在幻海蜃楼现身。被它哄睡之前先让它睡着——用睡眠或定身制住它，再贴上玄契符。' },
    drops: [{ item: 'miragepearl', n: [1, 2], chance: 0.8 }, { item: 'crystal', n: [2, 4], chance: 1 }, { item: 'voiddust', n: [1, 2], chance: 0.3 }, { item: 'talisman3', n: [1, 1], chance: 0.35 }],
  },
];
