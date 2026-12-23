/** 太初界（上）：混沌团 / 雏凰 / 白泽 */
import type { SpeciesDef } from '../../types';
import { aw, form, hit, st } from './dsl';

export const D3: SpeciesDef[] = [
  // ─────────────── 43 混沌团 ───────────────
  {
    id: 'chaosmochi', no: 43, name: '混沌团', title: '尚未决定要成为什么', element: 'shadow', element2: 'light', family: 'spirit', rarity: 2, world: 'primal',
    desc: '天地初分时剩下的一小勺边角料，软乎乎，半黑半白。它一直没想好该变成什么，于是谁站在它旁边，它就先学谁的样子。',
    base: { hp: 110, atk: 100, def: 90, spi: 110, spd: 4.4 },
    body: { plan: 'blob', size: 0.9, colors: { main: '#3b3350', belly: '#f4efff', accent: '#ff9ad5', glow: '#b9a2ff', eye: '#ffffff' }, prop: { plump: 1.35, ears: 0.8, tail: 0.7 }, features: ['ears:round', 'tail:cloud', 'mark:swirl', 'aura:shadow'] },
    signature: 'relic',
    forms: {
      weapon: form('chaosmochi', 'weapon', {
        kind: 'fist', name: '未名·黑白拳套', desc: '左手墨黑，右手乳白，像戴了两只刚出笼的团子。别被手感骗了。', stats: { atk: 0.05, reaction: 0.12, crit: 0.03 },
        passive: { desc: '触发元素反应时团子兴奋地弹一下，向最近敌人甩出黑白两枚气团（每 1.5 秒一次）。', procs: [{ on: 'reaction', icd: 1.5, desc: '弹一下', ops: [{ op: 'proj', at: 'self', element: 'shadow', count: 1, speed: 20, radius: 0.35, dist: 16, homing: 7, shape: 'orb', payload: hit(0.22, { gauge: 0.4 }) }, { op: 'proj', at: 'self', element: 'light', delay: 0.12, count: 1, speed: 20, radius: 0.35, dist: 16, homing: 7, shape: 'orb', payload: hit(0.22, { gauge: 0.4 }) }] }] },
        skill: { name: '搓圆捏扁', desc: '左手为影，拉得老长，一把将 8 米内的敌人揪到跟前；右手为光，兜底一记勾拳打上半空；末了双掌合成一只黑白巨掌，“啪”地从天上拍下来——影与光在掌心相撞湮灭，把底下的一切拍成薄饼，晕上半天。', life: '长手能隔着篱笆打落野果、探出暗格；光拳过处庄稼往上蹿；巨掌一拍，脚下荒地松软、岩块粉碎。摘果、照料、开荒，一套打完。',
          element: 'shadow', tags: ['melee', 'area', 'control', 'life'], cd: 10, cost: 18, anim: 'smash',
          ops: [
            { op: 'melee', reach: 8, angle: 0.6, shape: 'fist', element: 'shadow', payload: hit(0.7, { gauge: 0.6, knock: -5, world: { reveal: 1.5, reap: 1.5, chop: 1 } }) },
            { op: 'melee', delay: 0.4, reach: 3.8, angle: 1.8, shape: 'fist', element: 'light', payload: hit(1, { gauge: 0, lift: 2.5, world: { light: 1.5, grow: 18 } }) },
            { op: 'proj', delay: 0.75, at: 'aim', range: 3, pattern: 'rain', count: 1, area: 1.5, speed: 32, radius: 2.8, dist: 12, shape: 'fist', element: 'shadow', payload: hit(1.5, { gauge: 1, infuse: [{ element: 'light', gauge: 1 }], status: [st('stun', 0.8)], world: { till: 2, mine: 3 } }) },
          ] },
        awaken: [aw('胳膊抡得更圆，巨掌大出两成半', { k: 'area', mul: 1.25 }), aw('越捏越顺手：每次施放威力 +8%，至多 5 层', { k: 'ramp', per: 0.08, max: 5 })],
      }),
      armor: form('chaosmochi', 'armor', {
        kind: 'robe', name: '囫囵·混沌衣', desc: '没有领口，没有袖子，也没有里外之分。穿上之后，刀砍上来只会听见“噗”的一声。', stats: { hp: 0.07, def: 0.05, reaction: 0.08 },
        passive: { desc: '受击时软软一弹，把近身敌人推开 2 米并令其眼花 1.5 秒（每 7 秒一次）。', procs: [{ on: 'hurt', icd: 7, desc: '噗', ops: [{ op: 'nova', at: 'self', radius: 2.8, shape: 'smoke', payload: hit(0.2, { knock: 2, status: [st('blind', 1.5)] }) }] }] },
        skill: { name: '囫囵吞下', desc: '张成一口大锅，把 5 米内飞来的弹矢一口吞尽：每枚回复灵力，并让 10 秒内的下一个幻技更强。随后裹着 1.4 倍灵力护盾鼓腹憋上 4 秒，再“噗”地全吐出来——近身震击，外加 14 团混沌气弹四散。', life: '吐出的气团什么都沾一点：落在田里既松土又润苗，落在炉边添一把火，落在机括上补一格电。',
          element: 'shadow', tags: ['guard', 'proj', 'area', 'life'], cd: 14, cost: 22, anim: 'guard',
          ops: [
            { op: 'special', id: 'absorb', at: 'self', radius: 5, dur: 4, power: 0.12 },
            { op: 'buff', who: 'self', dur: 4.5, id: 'chaosmochi_gulp', name: '囫囵', shield: 1.4 },
            { op: 'nova', at: 'self', delay: 4.1, radius: 4.2, shape: 'smoke', payload: hit(2.4, { infuse: [{ element: 'light', gauge: 0.6 }], knock: 4 }) },
            { op: 'proj', at: 'self', delay: 4.1, pattern: 'ring', count: 14, speed: 14, radius: 0.6, dist: 12, bounce: 1, homing: 0.25, shape: 'orb', payload: hit(0.4, { gauge: 0.5, world: { till: 1, water: 0.3, grow: 8, heat: 1, charge: 1 } }) },
          ] },
        awaken: [aw('肚皮更厚：额外 0.7 倍灵力护盾', { k: 'guard', shield: 0.7 }), aw('打两个饱嗝：震击添两重余波，气团 +2，且轮换九色', { k: 'multi', add: 2 }, { k: 'prism' })],
      }),
      wing: form('chaosmochi', 'wing', {
        kind: 'cloud', name: '无定·流形翼', desc: '它努力长了一对翅膀，长到一半忘了该是羽毛还是膜，索性一直在变。', stats: { move: 0.06, stamina: 0.12, reaction: 0.05 },
        passive: { desc: '闪避时留下一团会学你站姿的影子，1.2 秒后“啪”地炸开（每 5 秒一次）。', procs: [{ on: 'dash', icd: 5, desc: '学样', ops: [{ op: 'special', id: 'decoy', at: 'origin', count: 1, dur: 1.2, shape: 'orb', ops: [{ op: 'nova', radius: 2.4, shape: 'smoke', payload: hit(0.45, { gauge: 0.5, infuse: [{ element: 'light', gauge: 0.5 }] }) }] }] }] },
        skill: { name: '黑白两分', desc: '团子从中间一撕为二：白的那半驮着你向前滑出 11 米，黑的那半留在原地发愣，半息后才急起直追，一路撞穿敌人扑回你怀里。黑白重合的刹那湮灭迸发，将 3.8 米内的敌人顶上半空，你也被弹起 4 米。', life: '黑白两团来回一趟，路上散落的东西都裹进怀里；重合那一震把脚下荒地翻得松松软软，正好开田。被围时，也是最体面的溜走方式。',
          element: 'shadow', tags: ['move', 'proj', 'area', 'life'], cd: 11, cost: 20, anim: 'dash',
          ops: [
            { op: 'dash', dir: 'aim', dist: 11, time: 0.35, width: 1.6, invuln: true, element: 'light', shape: 'cloud', payload: hit(0.9, { gauge: 0.4, world: { light: 1, gust: 1.5 } }) },
            { op: 'proj', at: 'origin', delay: 0.7, element: 'shadow', count: 1, speed: 26, radius: 1.1, dist: 11, pierce: 20, shape: 'smoke', payload: hit(1.2, { gauge: 0.6, knock: 1, world: { reveal: 1, gust: 1.5 } }) },
            { op: 'nova', at: 'self', delay: 1.15, element: 'shadow', radius: 3.8, shape: 'smoke', payload: hit(1.5, { infuse: [{ element: 'light', gauge: 0.8 }], lift: 2.5, world: { till: 3, mine: 2 } }) },
            { op: 'launch', delay: 1.15, up: 4, glide: 2 },
          ] },
        awaken: [aw('两半都胖了一圈：撞击与湮灭范围 +25%', { k: 'area', mul: 1.25 }), aw('合得更快，还多裹一层皮：冷却 -15%，另得 0.6 倍灵力护盾', { k: 'cdr', mul: 0.85 }, { k: 'guard', shield: 0.6 })],
      }),
      relic: form('chaosmochi', 'relic', {
        kind: 'mask', name: '百相·无面傩', desc: '一张没有五官的傩面。戴上它的人照镜子，总会看见站在自己身旁的那个人。', stats: { spi: 0.07, reaction: 0.12, sp: 0.08 },
        passive: { desc: '施放幻技 25% 几率“认错自己是谁”，顺嘴吐出火、冰、雷三枚小弹（每 4 秒一次）。', procs: [{ on: 'cast', chance: 0.25, icd: 4, desc: '认错', ops: [
          { op: 'proj', at: 'self', element: 'fire', count: 1, speed: 20, radius: 0.35, dist: 18, homing: 5, shape: 'flame', payload: hit(0.2, { gauge: 0.6, world: { heat: 1 } }) },
          { op: 'proj', at: 'self', element: 'ice', delay: 0.1, count: 1, speed: 20, radius: 0.35, dist: 18, homing: 5, shape: 'shard', payload: hit(0.2, { gauge: 0.6, world: { chill: 1, mine: 0.6 } }) },
          { op: 'proj', at: 'self', element: 'thunder', delay: 0.2, count: 1, speed: 20, radius: 0.35, dist: 18, homing: 5, shape: 'spark', payload: hit(0.2, { gauge: 0.6, world: { charge: 1 } }) },
        ] }] },
        skill: { name: '拟态', desc: '傩面一转，化作灵阵里左右两位邻居的模样，以七成半威力依次施放翼位与甲位的幻技；随后 6 秒余韵未散，元素反应强度 +25%。变身时炸开一圈混沌气浪。', life: '邻居会的生活手艺它一并照搬：一边浇水、一边催熟，一键两得；一边架桥、一边开矿，也由得你配。带着它下地，等于多带了两只灵兽。',
          element: 'shadow', tags: ['area', 'buff', 'life'], cd: 18, cost: 32, anim: 'cast',
          ops: [
            { op: 'nova', at: 'self', radius: 4, shape: 'smoke', payload: hit(1.2, { infuse: [{ element: 'light', gauge: 0.8 }], knock: 1 }) },
            { op: 'buff', who: 'self', dur: 6, id: 'chaosmochi_after', name: '拟态余韵', stats: { reaction: 0.25 } },
            { op: 'special', id: 'mimic', at: 'self', delay: 0.15, power: 0.75 },
          ] },
        awaken: [aw('学得更像：拟态威力 +15%', { k: 'power', mul: 1.15 }), aw('学到忘我：冷却 -10%，25% 几率返还冷却与灵力，立刻再学一遍', { k: 'cdr', mul: 0.9 }, { k: 'refund', chance: 0.25 })],
      }),
    },
    rune: { id: 'chaosmochi', name: '拟态纹', desc: '什么都会一点：幻技段数 +1、范围 +12%、暴击率 +8%、暴击伤害 +15%（单份威力微降）。', life: '浇灌、采掘、收割同时多作用一处，范围也更大；立于纹柱时，灵枢柱并行目标 +1，半径 +12%，效率 +13%。不知道刻什么时，刻它总没错。', mods: [{ k: 'multi', add: 1 }, { k: 'area', mul: 1.12 }, { k: 'crit', rate: 0.08, dmg: 0.15 }, { k: 'power', mul: 0.97 }] },
    ult: {
      name: '真身·浑沌未分', desc: '化为一团吞天的黑白混沌，先把四周的一切揉进怀里再炸开；普攻是两记黑白大饼子，影光相击次次湮灭，期间幻技每次施放轮换元素。', dur: 12, stats: { hp: 0.15, atk: 0.2, def: 0.15, spi: 0.2, reaction: 0.4 },
      start: [{ op: 'zone', at: 'self', radius: 9, dur: 1, tick: 0.2, pull: 1.4, shape: 'smoke', payload: hit(0.1, { gauge: 0.3 }) }, { op: 'nova', at: 'self', element: 'light', delay: 1.1, radius: 9, shape: 'orb', payload: hit(2.8, { gauge: 1.5, knock: 5, lift: 1.5, world: { till: 3, grow: 60, light: 3 } }) }],
      basic: [{ op: 'melee', element: 'shadow', reach: 4.2, angle: 1.9, shape: 'fist', payload: hit(0.62, { gauge: 0.7, world: { mine: 2, chop: 2, reap: 1 } }) }, { op: 'melee', element: 'light', delay: 0.22, reach: 4.2, angle: 1.9, shape: 'fist', payload: hit(0.62, { gauge: 0.7, knock: 1, world: { mine: 2, chop: 2, light: 1, grow: 5 } }) }], basicInterval: 0.55, mods: [{ k: 'prism' }, { k: 'power', mul: 1.12 }],
    },
    attacks: [
      { id: 'bounce', name: '弹弹压', range: 7, cd: 3.5, windup: 0.6, tele: { kind: 'circle', size: 2.6, at: 'target' }, ops: [{ op: 'dash', dist: 6, time: 0.45, onEnd: [{ op: 'nova', radius: 2.6, shape: 'smoke', payload: hit(1.1, { lift: 1 }) }] }] },
      { id: 'spit', name: '黑白吐息', min: 3, range: 15, cd: 6, windup: 0.7, tele: { kind: 'line', size: 14 }, ops: [{ op: 'proj', element: 'shadow', count: 3, spread: 0.5, speed: 15, radius: 0.4, dist: 16, shape: 'orb', payload: hit(0.45, { gauge: 0.6 }) }, { op: 'proj', element: 'light', delay: 0.35, count: 2, spread: 0.3, speed: 15, radius: 0.4, dist: 16, shape: 'orb', payload: hit(0.45, { gauge: 0.6 }) }] },
      { id: 'copy', name: '学你', range: 12, cd: 14, windup: 0.8, tele: { kind: 'circle', size: 3, at: 'self' }, ops: [{ op: 'special', id: 'decoy', at: 'self', count: 2, dur: 4, ops: [{ op: 'nova', radius: 3, shape: 'smoke', payload: hit(0.8, { gauge: 1 }) }] }, { op: 'dash', dir: 'back', dist: 5, time: 0.3 }] },
    ],
    companion: { role: 'support', aura: { hp: 0.03, atk: 0.03, def: 0.03, spi: 0.03 }, desc: '它不会什么专精，只是努力学着你和同伴的样子，于是每样都添了一点点。' },
    work: { heat: 2, water: 2, grow: 2, chop: 2, mine: 2, reap: 2, power: 2, cool: 2, craft: 2, ranch: 2, light: 2, guard: 2, haul: 2 },
    ranch: { product: 'chaosstone', every: 720, feed: ['spirit', 'fruit', 'grass', 'meat'], likes: ['chaosstone', 'skyfruit', 'berry'] },
    temper: 'neutral', active: 'any', capture: { base: 0.16, hint: '什么都吃，喂什么都高兴。交手时它会分出两个假身，真身总在最后面偷看；用不同元素轮番招呼，它会乱得忘了还手。' },
    drops: [{ item: 'chaosstone', n: [1, 2], chance: 0.8 }, { item: 'stardust', n: [1, 2], chance: 0.35 }, { item: 'crystal', n: [2, 4], chance: 0.6 }],
  },
  // ─────────────── 44 雏凰 ───────────────
  {
    id: 'phoenixling', no: 44, name: '雏凰', title: '尚未燃尽的第一根羽', element: 'fire', element2: 'light', family: 'bird', rarity: 2, world: 'primal',
    desc: '还没学会鸣叫，先学会了死而复生。每次摔进灰里，它都会迷迷糊糊爬起来，抖抖羽毛，比上一次更亮一点。',
    base: { hp: 85, atk: 110, def: 75, spi: 140, spd: 6 },
    body: { plan: 'bird', size: 1.1, colors: { main: '#ff5a36', belly: '#ffd36b', accent: '#ffb300', glow: '#fff0a0', eye: '#3a1d5c' }, prop: { head: 1.2, tail: 1.8, wings: 1.1, legs: 0.8, plump: 1.1 }, features: ['ears:feather', 'wings:flame', 'tail:long', 'mane:flame', 'mark:spots', 'aura:flame'], hover: 0.9 },
    signature: 'armor',
    forms: {
      weapon: form('phoenixling', 'weapon', {
        kind: 'fan', name: '朝曦·百羽扇', desc: '一百根不同的鸟羽，为首那根尚带余温。扇动时能听见很远的地方群鸟应和。', stats: { spi: 0.05, dmg_fire: 0.06, healing: 0.08 },
        passive: { desc: '普攻 30% 几率惊起一只火雀，啄向最近的敌人（每 2 秒一次）。', procs: [{ on: 'basic', chance: 0.3, icd: 2, desc: '惊雀', ops: [{ op: 'proj', at: 'self', count: 1, speed: 17, radius: 0.4, dist: 18, homing: 7, shape: 'bird', payload: hit(0.32, { gauge: 0.4, status: [st('burn', 2)], world: { reap: 0.8, heat: 0.6 } }) }] }] },
        skill: { name: '百鸟朝凰', desc: '扇出五只火雀盘旋追敌，去而复返；随后一道凰影缓缓横越战场，灼伤沿途之敌、治愈所过的队友，并留下一条燃烧 3 秒的圣焰羽道。', life: '火雀会啄下沿途的果子与草药；凰影掠过能点燃机关、催旺炉灶，入夜时一趟飞过，整排庄稼都当是天亮了。',
          element: 'fire', tags: ['proj', 'heal', 'zone'], cd: 10, cost: 22, anim: 'throw',
          ops: [
            { op: 'proj', count: 5, spread: 1.1, speed: 16, radius: 0.45, dist: 15, pierce: 2, homing: 4, boomerang: true, shape: 'bird', payload: hit(0.2, { gauge: 0.4, status: [st('burn', 3, 1, 0.25)], world: { reap: 1, heat: 0.8, light: 0.4 } }) },
            { op: 'proj', delay: 0.6, count: 1, speed: 13, radius: 1.8, dist: 20, pierce: 20, shape: 'bird', payload: hit(1.3, { gauge: 1, heal: 0.4, knock: 1.5, world: { heat: 5, light: 3, grow: 12 } }), trail: { radius: 1.6, dur: 3, tick: 0.5, payload: hit(0.13, { gauge: 0.25, heal: 0.05, world: { heat: 1, light: 0.5 } }) } },
          ] },
        awaken: [aw('再召一只火雀，凰影成双', { k: 'multi', add: 1 }, { k: 'power', mul: 0.92 }), aw('凰影吸纳余烬：造成伤害的 8% 化为生命', { k: 'leech', v: 0.08 }, { k: 'power', mul: 1.08 })],
      }),
      armor: form('phoenixling', 'armor', {
        kind: 'cloak', name: '浴火·凰羽衣', desc: '每一根羽毛都死过一次。披在身上很轻，像披着一个还没说出口的“再来”。', stats: { hp: 0.06, regen: 0.004, coldRes: 12, healing: 0.06 },
        passive: { desc: '击败敌人时拾起一粒火种，回复 0.35 倍灵力生命（每 1 秒一次）。', procs: [{ on: 'kill', icd: 1, desc: '火种', ops: [{ op: 'buff', who: 'self', dur: 3, id: 'phoenixling_seed', name: '火种', heal: 0.35 }] }] },
        skill: { name: '涅槃', desc: '披上凰羽 12 秒：焰伤 +15%，缓慢回复生命，每次受击都向四周抖落 8 根火羽。期间若受致命一击，你会化作灰烬再以半数生命重生，烈焰洗礼 7 米——灼退敌人、治愈队友，并获得 1.5 秒无敌。', life: '披羽时耐寒 +20℃，深雪里也能慢悠悠赶路；重生的热浪会点燃周围所有炉灶与火机关。探险前披上它，便敢去够悬崖边上的那株灵草。',
          element: 'fire', tags: ['buff', 'guard', 'heal', 'area'], cd: 28, cost: 30, anim: 'raise',
          ops: [
            { op: 'nova', at: 'self', radius: 5, shape: 'flame', payload: hit(2.6, { knock: 2, heal: 0.5, status: [st('burn', 4)], world: { heat: 6, light: 2 } }) },
            { op: 'buff', who: 'self', dur: 12, id: 'phoenixling_robe', name: '凰羽', stats: { regen: 0.012, dmg_fire: 0.15, coldRes: 20 }, procs: [{ on: 'hurt', icd: 1.2, desc: '抖落火羽', ops: [{ op: 'proj', at: 'self', pattern: 'ring', count: 8, speed: 18, radius: 0.35, dist: 9, pierce: 1, shape: 'feather', payload: hit(0.4, { gauge: 0.4, status: [st('burn', 2)] }) }] }] },
            { op: 'special', id: 'rebirth', at: 'self', dur: 12, power: 0.5, ops: [
              { op: 'nova', at: 'self', radius: 7, shape: 'sun', payload: hit(4, { gauge: 1.5, knock: 7, heal: 1, status: [st('burn', 6, 2)], world: { heat: 20, light: 5 } }) },
              { op: 'zone', at: 'self', radius: 6, dur: 5, tick: 0.5, shape: 'flame', payload: hit(0.16, { gauge: 0.3, heal: 0.12, world: { heat: 2 } }) },
              { op: 'buff', who: 'self', dur: 1.5, id: 'phoenixling_born', name: '新生', status: [st('invuln', 1.5)] },
            ] },
          ] },
        awaken: [aw('凰羽多披 35%', { k: 'dur', mul: 1.35 }), aw('余烬复燃：冷却 -15%，火焰范围 +15%', { k: 'cdr', mul: 0.85 }, { k: 'area', mul: 1.15 })],
      }),
      wing: form('phoenixling', 'wing', {
        kind: 'tails', name: '九霄·凰尾翎', desc: '三根长长的尾翎拖在身后，走路时像牵着一小段晚霞。', stats: { move: 0.06, stamina: 0.12, coldRes: 6, luck: 0.04 },
        passive: { desc: '闪避时洒落三瓣暖羽，治疗 4 米内队友并驱散寒意（每 3 秒一次）。', procs: [{ on: 'dash', icd: 3, desc: '暖羽', ops: [{ op: 'nova', at: 'self', radius: 4, shape: 'feather', payload: hit(0.1, { gauge: 0.2, heal: 0.15, world: { light: 0.5, heat: 0.5 } }) }] }] },
        skill: { name: '衔日而飞', desc: '衔起一轮小日，携 8 米内的队友一同腾空 8 米并滑翔 6 秒；四团日焰绕身飞旋，灼烧近敌、温养队友，5 秒后化作追踪火球齐射而出。', life: '全队一起上树上崖，一个都不落下。环身日焰把夜路照得通明，低低掠过田地时，庄稼会以为天已经亮了。',
          element: 'fire', tags: ['move', 'heal', 'proj', 'life'], cd: 14, cost: 26, anim: 'leap',
          ops: [
            { op: 'launch', up: 8, forward: 4, glide: 6, allies: 8 },
            { op: 'orbit', count: 4, radius: 2.6, dur: 5, speed: 3.5, shape: 'sun', payload: hit(0.18, { gauge: 0.3, heal: 0.06, world: { light: 1, grow: 3, heat: 0.5 } }), release: [{ op: 'proj', count: 4, spread: 1.2, speed: 20, radius: 0.5, dist: 22, homing: 5, shape: 'fireball', payload: hit(0.3, { gauge: 0.4 }), onEnd: [{ op: 'nova', radius: 2.2, shape: 'flame', payload: hit(0.4, { gauge: 0.4, status: [st('burn', 3)], world: { heat: 2 } }) }] }] },
          ] },
        awaken: [aw('多衔两团日焰，半空还可两度借势拔高', { k: 'multi', add: 2 }, { k: 'power', mul: 0.94 }), aw('脱手的日焰一路拖下火痕，5 秒不熄', { k: 'trail', element: 'fire', dur: 5, power: 0.15 })],
      }),
      relic: form('phoenixling', 'relic', {
        kind: 'lantern', name: '薪传·凤卵灯', desc: '灯罩是半片蛋壳，灯芯是一枚迟迟不肯孵化的凤卵。守夜人说，灯亮着的地方没有人真正死去。', stats: { healing: 0.12, spi: 0.06, coldRes: 8 },
        passive: { desc: '治疗与火光彼此传递：施放幻技时为 5 米内队友回复 0.15 倍灵力生命（每 3 秒一次）。', procs: [{ on: 'cast', icd: 3, desc: '传薪', ops: [{ op: 'nova', at: 'self', radius: 5, shape: 'flame', payload: hit(0.1, { gauge: 0.3, heal: 0.15, world: { heat: 0.5, light: 0.5 } }) }] }] },
        skill: { name: '不死薪火', desc: '放下凤卵灯，6 米圣焰燃烧 8 秒，灼敌而暖友；灯尽之时凤卵破壳，炸开一轮朝阳——重创并掀飞敌人，净化队友，且将 8 米内倒地的同伴拉回人间（回复四成生命）。', life: '寒夜露营的一盏暖灯：烘旺炉灶、照亮田地，庄稼夜里照长。破壳的光还能洗去机关上的侵蚀。',
          element: 'fire', tags: ['zone', 'heal', 'area', 'life'], cd: 26, cost: 36, anim: 'raise',
          ops: [{ op: 'zone', range: 10, radius: 6, dur: 8, tick: 0.8, shape: 'lantern', payload: hit(0.28, { gauge: 0.3, heal: 0.22, world: { heat: 2, light: 1, grow: 5 } }), onEnd: [
            { op: 'nova', element: 'light', radius: 7, shape: 'sun', payload: hit(3.8, { gauge: 1.2, heal: 0.8, knock: 4, status: [st('blind', 2)], world: { heat: 8, light: 5, grow: 20 } }) },
            { op: 'special', id: 'revive', radius: 8, power: 0.4 },
            { op: 'special', id: 'cleanse', radius: 8 },
          ] }] },
        awaken: [aw('灯焰更广，圣焰范围 +20%', { k: 'area', mul: 1.2 }), aw('卵中雏凰先探出头，替你啄敌', { k: 'proc', proc: { on: 'cast', icd: 10, desc: '雏凰探头', ops: [{ op: 'summon', at: 'self', kind: 'spirit', count: 1, dur: 10, interval: 1, reach: 14, shape: 'bird', ops: [{ op: 'proj', count: 1, speed: 20, radius: 0.4, dist: 16, homing: 6, shape: 'flame', payload: hit(0.2, { gauge: 0.3, world: { heat: 1 } }) }] }] } })],
      }),
    },
    rune: { id: 'phoenixling', name: '涅火', desc: '幻技灌注焰元素；施放时回复 0.12 倍灵力生命（每 2 秒一次），击败敌人时回复 0.5 倍。', life: '非焰系的幻技也能顺带加热炉灶、点燃机关，水系更可蒸出一片灵雾；立于纹柱时，灵枢柱兼任焙火，效率 +30%。', mods: [{ k: 'infuse', element: 'fire', gauge: 0.6 }, { k: 'proc', proc: { on: 'cast', icd: 2, desc: '涅火', ops: [{ op: 'buff', who: 'self', dur: 1, id: 'phoenixling_rune_c', name: '涅火', heal: 0.12 }] } }, { k: 'proc', proc: { on: 'kill', icd: 0.5, desc: '涅火·燃', ops: [{ op: 'buff', who: 'self', dur: 1, id: 'phoenixling_rune_k', name: '涅火', heal: 0.5 }] } }] },
    ult: {
      name: '真身·浴火朝凰', desc: '化为展翼十丈的凰鸟，登场拉起倒地的同伴并以烈阳灼场；普攻变为一扇扇贯穿的焰羽，边烧敌人边治愈队友，期间幻技灌注烈焰并吸血 8%。', dur: 13, stats: { atk: 0.25, spi: 0.3, healing: 0.25, coldRes: 30 },
      start: [{ op: 'nova', at: 'self', radius: 9, shape: 'sun', payload: hit(3, { gauge: 1.5, knock: 4, heal: 1.2, status: [st('burn', 6, 2)], world: { heat: 20, light: 5 } }) }, { op: 'special', id: 'revive', at: 'self', radius: 12, power: 0.5 }, { op: 'launch', up: 5, glide: 13 }],
      basic: [{ op: 'proj', count: 3, spread: 0.5, speed: 24, radius: 0.7, dist: 20, pierce: 5, shape: 'feather', payload: hit(0.42, { gauge: 0.4, heal: 0.05, status: [st('burn', 3)], world: { heat: 2, light: 1, chop: 1 } }) }], basicInterval: 0.55, mods: [{ k: 'infuse', element: 'fire', gauge: 1 }, { k: 'leech', v: 0.08 }],
    },
    attacks: [
      { id: 'peck', name: '啄火', range: 2.4, cd: 2.2, windup: 0.4, tele: { kind: 'cone', size: 2.6, angle: 1 }, ops: [{ op: 'melee', reach: 2.6, angle: 1, hits: 2, interval: 0.18, shape: 'flame', payload: hit(0.5, { gauge: 0.4 }) }] },
      { id: 'feathers', name: '落羽成焰', min: 4, range: 16, cd: 7, windup: 0.8, tele: { kind: 'circle', size: 4, at: 'target' }, ops: [{ op: 'proj', at: 'aim', range: 18, pattern: 'rain', count: 9, interval: 0.1, area: 4, speed: 16, radius: 1, dist: 12, shape: 'feather', payload: hit(0.42, { gauge: 0.3, status: [st('burn', 3)] }) }] },
      { id: 'swoop', name: '凰影掠', min: 4, range: 13, cd: 10, windup: 0.9, element: 'light', tele: { kind: 'line', size: 13 }, ops: [{ op: 'dash', dist: 13, time: 0.6, width: 2, shape: 'bird', payload: hit(1.3, { knock: 2 }), trail: { radius: 1.2, dur: 3, tick: 0.5, payload: hit(0.15, { element: 'fire', gauge: 0.3, status: [st('burn', 2)] }) } }] },
    ],
    companion: { role: 'support', aura: { healing: 0.08, regen: 0.003, coldRes: 6 }, desc: '绕着受伤的队友打转，掉下来的绒羽落在谁身上，谁的伤口就暖洋洋地合上。' },
    work: { heat: 4, light: 4, guard: 3, ranch: 2 },
    ranch: { product: 'magmacore', every: 900, feed: ['fruit', 'spirit'], likes: ['cactusfruit', 'skyfruit', 'emberbar'] },
    temper: 'timid', active: 'day', capture: { base: 0.13, hint: '白日才出来晒翅膀，爱啄炎掌果。它逃得快，冻住翅膀或泡进水牢最稳；真打急了，会朝你俯冲一记凰影掠。' },
    drops: [{ item: 'feather', n: [2, 4], chance: 1 }, { item: 'magmacore', n: [1, 1], chance: 0.35 }, { item: 'dragonvein', n: [1, 1], chance: 0.2 }],
  },
  // ─────────────── 45 白泽 ───────────────
  {
    id: 'baize', no: 45, name: '白泽', title: '通晓万物之名', element: 'light', family: 'beast', rarity: 2, world: 'primal',
    desc: '它认得世上一万一千五百二十种精怪，叫得出每一种的真名。它不常开口，因为一旦说出来，对方就再也藏不住了。',
    base: { hp: 95, atk: 90, def: 90, spi: 140, spd: 5.4 },
    body: { plan: 'quad', size: 1.7, colors: { main: '#f7f9fc', belly: '#e3e9f5', accent: '#6fa8dc', glow: '#fff3b8', eye: '#3f7fbf' }, prop: { neck: 1.15, legs: 1.1, tail: 1.3 }, features: ['face:thirdeye', 'horns:qilin', 'mane:cloud', 'tail:cloud', 'mark:rune', 'aura:stars'] },
    signature: 'relic',
    forms: {
      weapon: form('baize', 'weapon', {
        kind: 'staff', name: '真名·通明杖', desc: '杖首悬着一枚空白的金牌。念出谁的名字，牌上便浮现谁的名字。', stats: { spi: 0.07, crit: 0.06, luck: 0.05 },
        passive: { desc: '普攻 25% 几率点破破绽，标记目标 5 秒（每 3 秒一次）。', procs: [{ on: 'basic', chance: 0.25, icd: 3, desc: '点破', ops: [{ op: 'nova', at: 'target', radius: 1.2, shape: 'star', payload: hit(0.2, { gauge: 0.4, status: [st('mark', 5)], world: { reveal: 1 } }) }] }] },
        skill: { name: '一语道破', desc: '说出敌人的真名：金字追身而去，命中即封其招式 2.5 秒、标出破绽 8 秒；0.8 秒后天光循名落下，暴击率额外 +50%。未命中时，金字在尽头自行引落天光。', life: '金字飞过之处，藏匿的宝箱与机关无所遁形；天光落在矿脉上，能一击敲中最脆的那条石缝，也为夜里的作物补一口日头。',
          element: 'light', tags: ['proj', 'area', 'control'], cd: 9, cost: 20, anim: 'cast',
          ops: [{ op: 'proj', count: 1, speed: 26, radius: 0.5, dist: 24, homing: 5, shape: 'star', payload: hit(0.6, { status: [st('mark', 8), st('silence', 2.5)], world: { reveal: 2, light: 1 } }), onEnd: [{ op: 'nova', delay: 0.8, radius: 2.8, shape: 'pillar', payload: hit(2.4, { crit: 0.5, gauge: 1.2, world: { mine: 5, light: 3, reveal: 2, grow: 10 } }) }] }] },
        awaken: [aw('连叫两声：再多一枚金字', { k: 'multi', add: 1 }, { k: 'power', mul: 0.86 }), aw('真名既出，要害无遮', { k: 'crit', rate: 0.15, dmg: 0.3 })],
      }),
      armor: form('baize', 'armor', {
        kind: 'robe', name: '河图·先知衣', desc: '衣上的黑白点数会随你的念头挪动，常常在你抬手之前就排好了答案。', stats: { spi: 0.06, def: 0.05, capture: 0.06, luck: 0.03 },
        passive: { desc: '受击后立刻看穿来路，5 秒内承伤 -10%（每 9 秒一次）。', procs: [{ on: 'hurt', icd: 9, desc: '看穿', ops: [{ op: 'buff', who: 'self', dur: 5, id: 'baize_read', name: '看穿', stats: { dmgTaken: -0.1 } }] }] },
        skill: { name: '未卜先知', desc: '预见接下来 3 秒：下一次攻击必被你侧身让过，并当场点破对手——光爆反击 3 米、虚弱其攻势 5 秒，你则获得 30% 暴击率 5 秒。另得 1 倍灵力护盾与先机 6 秒。', life: '顺带读懂野兽的心思：安抚 10 米内的灵兽，6 秒内捕捉率 +18%。这一招不主动伤人，是抓捕胆小灵兽时最体面的开场白。',
          element: 'light', tags: ['guard', 'buff', 'control', 'life'], cd: 13, cost: 20, anim: 'guard',
          ops: [
            { op: 'special', id: 'parry', at: 'self', dur: 3, power: 1, ops: [
              { op: 'nova', at: 'target', radius: 3, shape: 'star', payload: hit(3.8, { knock: 2, status: [st('mark', 6), st('weaken', 5)] }) },
              { op: 'buff', who: 'self', dur: 5, id: 'baize_foresee', name: '了然', stats: { crit: 0.3 } },
            ] },
            { op: 'buff', who: 'self', dur: 6, id: 'baize_first', name: '先机', shield: 1, stats: { move: 0.12, capture: 0.18 } },
            { op: 'nova', at: 'self', radius: 10, shape: 'note', payload: hit(0, { gauge: 0.1, world: { lure: 2.5 } }) },
          ] },
        awaken: [aw('看得更远：预见与先机延长 35%', { k: 'dur', mul: 1.35 }), aw('算无遗策：25% 几率返还冷却与灵力', { k: 'refund', chance: 0.25 })],
      }),
      wing: form('baize', 'wing', {
        kind: 'cloud', name: '祥云·缩地履', desc: '四朵小小的白云缠在踝间。古书上说，圣人走一步，山河便让一步。', stats: { move: 0.08, stamina: 0.1, xp: 0.05 },
        passive: { desc: '闪避时照见脚边隐物，并令 3 米内敌人致盲 1 秒（每 4 秒一次）。', procs: [{ on: 'dash', icd: 4, desc: '照见', ops: [{ op: 'nova', at: 'self', radius: 3, shape: 'star', payload: hit(0.2, { gauge: 0.3, status: [st('blind', 1)], world: { reveal: 1.5, light: 0.5 } }) }] }] },
        skill: { name: '缩地成寸', desc: '一步踏出 13 米，瞬息即至。落足处光华四绽，伤敌并标记破绽；5 米内的队友伤势稍愈、减益尽除、步履轻快 4 秒。', life: '落脚处会浮起一朵可以站人的祥云，存在 8 秒，隔崖也敢迈步。白光所及，被侵蚀的机关归于洁净，草丛里的宝箱也现了形。',
          element: 'light', tags: ['move', 'heal', 'area', 'terrain'], cd: 8, cost: 16, anim: 'dash',
          ops: [{ op: 'blink', dist: 13, onEnd: [
            { op: 'platform', kind: 'cloud', radius: 2, dur: 8 },
            { op: 'nova', radius: 4, shape: 'star', payload: hit(2.2, { status: [st('mark', 5)], world: { reveal: 2.5, light: 1.5 } }) },
            { op: 'special', id: 'cleanse', radius: 5 },
            { op: 'buff', who: 'allies', radius: 5, dur: 4, id: 'baize_step', name: '云履', heal: 0.3, stats: { move: 0.18 } },
          ] }] },
        awaken: [aw('一步更远，祥云更久', { k: 'range', mul: 1.3 }, { k: 'dur', mul: 1.5 }), aw('山河再让一步：冷却 -22%', { k: 'cdr', mul: 0.78 })],
      }),
      relic: form('baize', 'relic', {
        kind: 'tome', name: '万灵谱·白泽图', desc: '黄帝命人记下的那一卷。书页总比你上次翻时多出几页，而你确信自己没有写过。', stats: { luck: 0.1, crit: 0.06, xp: 0.06, spi: 0.05 },
        passive: { desc: '元素反应触发时，书页自行翻动，为你与队友添上 4 秒“鸿运”（每 8 秒一次）。', procs: [{ on: 'reaction', icd: 8, desc: '翻页', ops: [{ op: 'buff', who: 'allies', radius: 10, dur: 4, id: 'baize_page', name: '翻页', status: [st('lucky', 4)] }] }] },
        skill: { name: '洞悉万物', desc: '展开白泽图，16 米内敌人尽皆现形，标记破绽 10 秒并破甲 8 秒；你在 6 秒内必定暴击，暴击处绽开星芒溅射，队友暴击率 +30%。', life: '40 米内的宝箱、矿脉与稀有灵兽在图上逐一亮起，持续 20 秒；展卷的 6 秒内机缘 +35%，最宜开箱、挖珍矿。',
          element: 'light', tags: ['buff', 'area', 'life'], cd: 26, cost: 32, anim: 'raise',
          ops: [
            { op: 'special', id: 'scan', at: 'self', radius: 40, dur: 20 },
            { op: 'nova', at: 'self', radius: 16, shape: 'star', payload: hit(3.8, { status: [st('mark', 10), st('armorBreak', 8)], world: { reveal: 6, light: 3 } }) },
            { op: 'buff', who: 'self', dur: 6, id: 'baize_insight', name: '洞若观火', stats: { crit: 1, luck: 0.35 }, procs: [{ on: 'crit', icd: 0.4, desc: '星芒', ops: [{ op: 'nova', radius: 1.8, shape: 'star', payload: hit(0.3, { gauge: 0.3, world: { mine: 1, light: 0.5 } }) }] }] },
            { op: 'buff', who: 'allies', radius: 16, dur: 6, id: 'baize_share', name: '共见', stats: { crit: 0.3 } },
          ] },
        awaken: [aw('多看两眼：洞悉效果延长 35%', { k: 'dur', mul: 1.35 }), aw('读懂对手的弱处：冷却 -12%，破绽处伤害更深', { k: 'cdr', mul: 0.88 }, { k: 'crit', rate: 0, dmg: 0.4 })],
      }),
    },
    rune: { id: 'baize', name: '洞悉', desc: '幻技命中标记破绽 6 秒，暴击率 +8%；施放后获得“鸿运”6 秒，提升掉落成色（每 8 秒一次）。', life: '任何幻技都带上显隐之能，照出宝箱与机关；采集时更容易掉落稀有之物；立于纹柱时，灵枢柱事事得法，效率 +60%。', mods: [{ k: 'status', s: st('mark', 6) }, { k: 'crit', rate: 0.08, dmg: 0.1 }, { k: 'world', mul: 1, add: { reveal: 1 } }, { k: 'proc', proc: { on: 'cast', icd: 8, desc: '洞悉', ops: [{ op: 'buff', who: 'self', dur: 6, id: 'baize_rune', name: '洞悉', status: [st('lucky', 6)] }] } }] },
    ult: {
      name: '真身·通灵白泽', desc: '化为踏云而立的雪白神兽，登场唤破全场真名——封灵并标记 14 米内的敌人；普攻变为三颗追踪星子，期间幻技暴击率 +25%、命中必留破绽。', dur: 13, stats: { spi: 0.35, crit: 0.2, critDmg: 0.3, luck: 0.3, move: 0.15 },
      start: [{ op: 'nova', at: 'self', radius: 14, shape: 'star', payload: hit(2.6, { gauge: 1.2, status: [st('mark', 12), st('silence', 3)], world: { reveal: 10, light: 5 } }) }, { op: 'special', id: 'scan', at: 'self', radius: 40, dur: 30 }, { op: 'special', id: 'cleanse', at: 'self', radius: 14 }],
      basic: [{ op: 'proj', count: 3, spread: 0.6, speed: 26, radius: 0.4, dist: 26, homing: 7, shape: 'star', payload: hit(0.4, { gauge: 0.3, crit: 0.1, world: { light: 1, reveal: 1, mine: 1 } }) }], basicInterval: 0.55, mods: [{ k: 'crit', rate: 0.25, dmg: 0.3 }, { k: 'status', s: st('mark', 6) }],
    },
    attacks: [
      { id: 'gore', name: '灵角点破', range: 2.8, cd: 2.6, windup: 0.5, tele: { kind: 'cone', size: 3, angle: 1 }, ops: [{ op: 'melee', reach: 3, angle: 1, shape: 'spear', payload: hit(1.1, { status: [st('mark', 4)] }) }] },
      { id: 'name', name: '直呼其名', min: 4, range: 18, cd: 8, windup: 0.9, tele: { kind: 'circle', size: 2.6, at: 'target' }, ops: [{ op: 'nova', at: 'aim', range: 20, radius: 2.6, shape: 'pillar', payload: hit(1.3, { status: [st('silence', 1.5)] }) }] },
      { id: 'stars', name: '星斗布阵', range: 14, cd: 12, windup: 0.9, tele: { kind: 'circle', size: 4, at: 'self' }, ops: [{ op: 'proj', at: 'self', pattern: 'ring', count: 8, speed: 9, radius: 0.5, dist: 16, homing: 1.2, shape: 'star', payload: hit(0.55, { gauge: 0.5 }) }] },
    ],
    companion: { role: 'support', aura: { crit: 0.05, luck: 0.06, xp: 0.05 }, desc: '缓步随行，替你记下一路遇见的每一样东西。它停步回头时，附近多半藏着什么。' },
    work: { ranch: 5, light: 4, grow: 3 },
    ranch: { product: 'stardust', every: 600, feed: ['grass', 'spirit', 'fruit'], likes: ['snowlotus', 'darklotus', 'herb'] },
    temper: 'neutral', active: 'any', capture: { base: 0.12, hint: '它早就知道你要做什么，偷袭毫无意义。放慢脚步，奉上雪莲或幽昙，等它自己走过来；硬来的话，留神被它一口叫破真名。' },
    drops: [{ item: 'stardust', n: [1, 3], chance: 0.8 }, { item: 'dragonvein', n: [1, 1], chance: 0.35 }, { item: 'paper', n: [1, 3], chance: 0.5 }, { item: 'hide', n: [1, 2], chance: 0.6 }],
  },
];
