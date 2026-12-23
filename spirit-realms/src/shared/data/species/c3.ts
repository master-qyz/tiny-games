/** C 组 · 幽冥界（上）：冥灯猫 / 夜翼蝠 / 骨狼 */
import type { SpeciesDef } from '../../types';
import { aw, form, hit, st } from './dsl';

const soulcat: SpeciesDef = {
  id: 'soulcat', no: 31, name: '冥灯猫', title: '提灯过客', element: 'shadow', family: 'spirit', rarity: 2, world: 'shade',
  desc: '尾巴尖上悬着一盏小灯，照的不是路，是人心里放不下的事。冥河渡口的老人说，若夜里有猫朝你叫三声，别怕，它只是在问你：要不要一起走一段。',
  base: { hp: 80, atk: 106, def: 74, spi: 140, spd: 5.9 },
  body: { plan: 'quad', size: 0.8, colors: { main: '#231d35', belly: '#4a4068', accent: '#7d5fff', glow: '#7dffd6', eye: '#b7ff5a' }, prop: { head: 1.15, legs: 1.05, tail: 1.6, ears: 1.2, body: 0.9 }, features: ['ears:cat', 'tail:lantern', 'collar:bell', 'aura:souls', 'mark:stripes'] },
  signature: 'relic',
  forms: {
    weapon: form('soulcat', 'weapon', {
      kind: 'scythe', name: '勾月·玄猫镰', desc: '镰刃弯如猫爪，挥过时没有风声，只有一声很轻的“喵”。', stats: { leech: 0.04, crit: 0.05 },
      passive: { desc: '击败敌人时，一缕魂火自尸身飞出，扑向附近另一个敌人并替你带回生命。', procs: [{ on: 'kill', icd: 0.5, desc: '魂火不熄', ops: [{ op: 'proj', count: 1, speed: 14, radius: 0.5, dist: 20, homing: 0.95, shape: 'soul', payload: hit(0.7, { gauge: 0.6, leech: 0.4, world: { reveal: 0.5 } }) }] }] },
      skill: {
        name: '三更勾魂', desc: '甩出连着魂链的长镰，勾住一线敌人猛地拽回身前；紧接着旋身两记收割，吸取生命，对残血者一刀了断。', life: '隔着十几步把草药、灌木连根勾倒，掉落物也一并拽回；旋身两刀可清空身边一圈熟透的庄稼。',
        element: 'shadow', tags: ['proj', 'melee', 'control'], cd: 9, cost: 18, anim: 'throw',
        ops: [
          { op: 'proj', count: 1, speed: 28, radius: 0.9, dist: 14, pierce: 6, shape: 'scythe', payload: hit(1.1, { gauge: 0.6, knock: -9, status: [st('slow', 1.2)], world: { reap: 2, gust: 3 } }) },
          { op: 'melee', at: 'self', delay: 0.6, reach: 4.2, angle: 6.28, hits: 2, interval: 0.22, shape: 'scythe', payload: hit(1.35, { gauge: 0.5, leech: 0.12, execute: 0.1, world: { reap: 2.5, chop: 1 } }) },
        ],
      },
      awaken: [aw('斩杀线提高', { k: 'execute', v: 0.06 }, { k: 'power', mul: 1.1 }), aw('魂链成双，旋身再补一轮，吸血更足', { k: 'multi', add: 1 }, { k: 'leech', v: 0.08 })],
    }),
    wing: form('soulcat', 'wing', {
      kind: 'spirit', name: '离魂·无声足', desc: '四枚肉垫似的魂印贴在脚踝，走过枯叶也不出声。', stats: { move: 0.08, capture: 0.05 },
      passive: { desc: '闪避后 2 秒内足音全无、身形隐去，每 6 秒至多一次。', procs: [{ on: 'dash', icd: 6, desc: '无声', ops: [{ op: 'buff', who: 'self', dur: 2, name: '无声', stats: { move: 0.1 }, status: [st('stealth', 2)] }] }] },
      skill: {
        name: '灵猫出窍', desc: '魂魄离体三秒，任何刀剑都碰不到你，脚程大增；游魂穿过谁，谁便被沾上一身寒气、打上印记。归窍的一瞬阴风四起，将周围敌人吓得四散。', life: '出窍时一路蹭过的草药、熟作物与掉落物都会被顺手带走；归窍那阵阴风还会揭出附近藏匿的宝匣。偷过守卫眼皮，靠的也是它。',
        element: 'shadow', tags: ['move', 'zone', 'control'], cd: 13, cost: 22, anim: 'cast',
        ops: [
          { op: 'special', id: 'burrow', at: 'self', dur: 3, radius: 5, shape: 'soul', ops: [{ op: 'nova', at: 'self', radius: 5.5, shape: 'soul', payload: hit(2.4, { gauge: 1.2, status: [st('fear', 1.6)], world: { reveal: 3, reap: 1 } }) }] },
          { op: 'buff', who: 'self', dur: 3, id: 'soulwalk', name: '出窍', stats: { move: 0.35 } },
          { op: 'zone', at: 'self', radius: 2.6, dur: 3, tick: 0.3, follow: true, shape: 'soul', payload: hit(0.17, { gauge: 0.2, status: [st('mark', 4), st('slow', 0.8)], world: { reap: 1, gust: 1 } }) },
        ],
      },
      awaken: [aw('归窍时回满精神，加速 4 秒', { k: 'haste', dur: 4, v: 0.3 }, { k: 'cdr', mul: 0.88 }), aw('归窍阴风更烈，原地还会再起一阵', { k: 'power', mul: 1.25 }, { k: 'boomerang' })],
    }),
    relic: form('soulcat', 'relic', {
      kind: 'lantern', name: '引魂·长明灯', desc: '灯油是未说完的话。灯不灭，走散的人就还找得到路。', stats: { spi: 0.08, spRegen: 0.1 },
      passive: { desc: '击败敌人时灯焰一涨，回复自身生命并加快灵力流转。', procs: [{ on: 'kill', icd: 1, desc: '添灯油', ops: [{ op: 'buff', who: 'self', dur: 5, name: '灯油', heal: 0.4, stats: { spRegen: 0.35 } }] }] },
      skill: {
        name: '提灯引魂', desc: '举灯照魂：收拢方圆十四米内近来逝者的魂火，每一缕都让魂潮更盛；随即九道魂火呼啸而出，追噬敌人并替你汲取生命。灯光还会随你同行八秒，灼烧靠近的影子。', life: '魂火所过之处，隐匿宝匣与机关无所遁形，草药庄稼也会被顺手收下；随身灯光照亮田地，令作物夜里照长不误。',
        element: 'shadow', tags: ['proj', 'summon', 'heal', 'life'], cd: 19, cost: 30, cast: 0.3, anim: 'raise',
        ops: [
          { op: 'special', id: 'soulreap', at: 'self', radius: 14, dur: 20, power: 0.2, shape: 'soul', ops: [{ op: 'proj', at: 'self', pattern: 'fan', count: 9, spread: 2.6, speed: 13, radius: 0.5, dist: 26, homing: 0.95, shape: 'soul', payload: hit(0.62, { gauge: 0.35, leech: 0.12, world: { reveal: 1, reap: 1 } }) }] },
          { op: 'zone', at: 'self', radius: 5.5, dur: 8, tick: 1, follow: true, shape: 'lantern', payload: hit(0.16, { gauge: 0.2, world: { light: 1, grow: 4, reveal: 0.5 } }) },
        ],
      },
      awaken: [aw('魂潮多出三道，另有三处灯火散落四周', { k: 'multi', add: 3 }), aw('举灯时另有三朵幽焰环身，魂火更烈', { k: 'orbit', count: 3, dur: 6, power: 0.25 }, { k: 'power', mul: 1.15 })],
    }),
    armor: form('soulcat', 'armor', {
      kind: 'robe', name: '九命·冥灯袍', desc: '袍摆绣着九只猫，每救主人一回，便有一只闭上眼睛打盹。', stats: { hp: 0.06, dmgTaken: -0.04, res_shadow: 0.2 },
      passive: { desc: '受击时有 25% 几率以影代身，回复少许生命，2 秒内受到的伤害降低 15%。', procs: [{ on: 'hurt', chance: 0.25, icd: 3, desc: '影代身', ops: [{ op: 'buff', who: 'self', dur: 2, name: '影代身', heal: 0.3, stats: { dmgTaken: -0.15 } }] }] },
      skill: {
        name: '猫有九命', desc: '点亮一条备用的命：10 秒内披上魂焰护盾，若受致命一击，便以四成生命就地还魂，魂爆震慑四周，自己则隐去身形、疾步脱身。', life: '深入秘境夺宝时的一道保命符；点灯的刹那灵光普照，显出周遭暗格，也能点亮暗影祭坛。野兽见此灯火，反而生出亲近。',
        element: 'shadow', tags: ['guard', 'buff', 'life'], cd: 34, cost: 30, anim: 'guard',
        ops: [
          { op: 'special', id: 'rebirth', at: 'self', dur: 10, power: 0.4, ops: [{ op: 'nova', at: 'self', radius: 6.5, shape: 'soul', payload: hit(3.5, { gauge: 1.5, knock: 4, status: [st('fear', 2.5)] }) }, { op: 'buff', who: 'self', dur: 4, name: '还魂', stats: { move: 0.4 }, status: [st('stealth', 3)] }] },
          { op: 'buff', who: 'self', dur: 10, id: 'ninelives', name: '魂焰', stats: { leech: 0.08, dmgTaken: -0.1 }, shield: 1.8 },
          { op: 'nova', at: 'self', radius: 8, shape: 'lantern', payload: hit(2, { gauge: 0.8, status: [st('weaken', 5)], world: { light: 4, reveal: 3, lure: 3 } }) },
          { op: 'zone', at: 'self', radius: 4, dur: 10, tick: 1, follow: true, shape: 'soul', payload: hit(0.48, { gauge: 0.3, leech: 0.15, world: { light: 0.5 } }) },
        ],
      },
      awaken: [aw('命灯燃得更久，冷却更短', { k: 'dur', mul: 1.3 }, { k: 'cdr', mul: 0.85 }), aw('点灯时另有一重魂影护盾', { k: 'guard', shield: 1.2 }, { k: 'power', mul: 1.2 })],
    }),
  },
  rune: { id: 'soulcat', name: '摄魂', desc: '幻技伤害的 10% 化作生命回流；以幻技击败敌人时再得一缕魂火，回复生命与灵力。', life: '在野外边采边打不必停下吃药，幻技还会附带显隐，顺路照出暗藏的机关；立于纹柱时，驻守灵兽越干越舒心，灵枢柱效率 +30%、作用量 +10%。', mods: [{ k: 'leech', v: 0.1 }, { k: 'world', mul: 1.1, add: { reveal: 0.4 } }, { k: 'proc', proc: { on: 'kill', icd: 0.8, desc: '魂火回流', ops: [{ op: 'buff', who: 'self', dur: 4, name: '魂火回流', heal: 0.35, stats: { spRegen: 0.5 } }] } }] },
  ult: {
    name: '真身·九泉灯主', desc: '化作通体幽焰的巨猫，尾端灯火照彻黄泉。左键三爪连抓，每爪都从敌人身上撕下一缕魂来；期间幻技吸血大增，并有一道魂影随你同放。', dur: 13, stats: { atk: 0.28, leech: 0.1, move: 0.25, crit: 0.08 },
    start: [{ op: 'nova', at: 'self', radius: 9, shape: 'lantern', payload: hit(2, { status: [st('fear', 2), st('mark', 8)], world: { light: 3, reveal: 5 } }) }, { op: 'proj', at: 'self', pattern: 'ring', count: 9, speed: 12, radius: 0.5, dist: 24, homing: 0.9, shape: 'soul', payload: hit(0.5, { gauge: 0.4, leech: 0.2 }) }],
    basic: [{ op: 'melee', reach: 3.8, angle: 1.9, hits: 3, interval: 0.09, shape: 'claw', payload: hit(0.32, { gauge: 0.2, leech: 0.1, world: { reap: 1.2, chop: 0.8 } }) }], basicInterval: 0.5,
    mods: [{ k: 'leech', v: 0.12 }, { k: 'clone', power: 0.35, dur: 3 }],
  },
  attacks: [
    { id: 'pounce', name: '无声扑击', range: 7, cd: 4, windup: 0.45, tele: { kind: 'line', size: 7, at: 'self' }, ops: [{ op: 'dash', dist: 6.5, time: 0.3, width: 1.1, shape: 'claw', payload: hit(1, { gauge: 0.5, status: [st('bleed', 4, 1)] }) }] },
    { id: 'wisps', name: '三盏魂灯', min: 4, range: 18, cd: 6, windup: 0.7, tele: { kind: 'circle', size: 1.6, at: 'self' }, ops: [{ op: 'proj', count: 3, spread: 1, speed: 9, radius: 0.45, dist: 20, homing: 0.5, shape: 'soul', payload: hit(0.6, { gauge: 0.5, leech: 0.2 }) }] },
    { id: 'yowl', name: '夜啼', range: 6, cd: 12, windup: 0.8, tele: { kind: 'circle', size: 5.5, at: 'self' }, ops: [{ op: 'nova', at: 'self', radius: 5.5, shape: 'wave', payload: hit(0.6, { gauge: 0.6, status: [st('fear', 1.2)] }) }] },
  ],
  companion: { role: 'assault', aura: { leech: 0.04, spRegen: 0.08 }, desc: '提着尾灯走在你脚边，灯下敌人的影子会短上一截。它咬人很轻，带走的东西却不轻。' },
  work: { light: 3, reap: 2 },
  ranch: { product: 'soulshard', every: 360, feed: ['fish', 'spirit'], likes: ['fish', 'darklotus'] },
  temper: 'neutral', active: 'night', capture: { base: 0.27, hint: '它只跟愿意陪它发呆的人走。带条鱼来，蹲下，别先伸手。' },
  drops: [{ item: 'soulshard', n: [1, 2], chance: 0.8 }, { item: 'hide', n: [1, 1], chance: 0.5 }, { item: 'darklotus', n: [1, 1], chance: 0.12 }],
};

const gravebat: SpeciesDef = {
  id: 'gravebat', no: 32, name: '夜翼蝠', title: '听风辨影', element: 'shadow', family: 'bird', rarity: 1, world: 'shade',
  desc: '一生没睁过几次眼，世界在它耳朵里却纤毫毕现。成群倒挂在墓门之下，白天是沉默的帷幔，入夜便成了会咬人的风。',
  base: { hp: 84, atk: 132, def: 64, spi: 120, spd: 6.6 },
  body: { plan: 'bat', size: 0.85, colors: { main: '#5a2b52', belly: '#c08aa6', accent: '#d63a5e', glow: '#ff6f91', eye: '#ff3b4e' }, prop: { ears: 1.8, wings: 1.4, head: 1.1 }, features: ['ears:long', 'wings:bat', 'face:snout', 'mane:fur', 'aura:shadow'], hover: 1.6 },
  signature: 'wing',
  forms: {
    weapon: form('gravebat', 'weapon', {
      kind: 'dagger', name: '噬影·蝠吻匕', desc: '一对中空的獠牙，刀背上各有一道细细的血槽，饮饱了会微微发烫。', stats: { crit: 0.08, leech: 0.03 },
      passive: { desc: '普攻有 20% 几率撕开伤口，令目标持续流血。', procs: [{ on: 'basic', chance: 0.2, icd: 1, desc: '撕口', ops: [{ op: 'nova', at: 'target', radius: 1, shape: 'fang', payload: hit(0.2, { gauge: 0.2, status: [st('bleed', 5, 1)], world: { reap: 0.5 } }) }] }] },
      skill: {
        name: '群蝠衔血', desc: '双匕一错，刀影化作六只小蝠四散扑出，各自追咬最近的活物，咬得狠了便撕出流血的口子；吸来的血会原封不动送回你体内。', life: '小蝠并不只吃荤：它们会扑向熟透的果子、草药和灌木，咬下来再叼回你身边。',
        element: 'shadow', tags: ['proj', 'heal'], cd: 8, cost: 16, anim: 'slash',
        ops: [{ op: 'proj', pattern: 'fan', count: 6, spread: 1.7, speed: 15, radius: 0.45, dist: 24, homing: 0.85, shape: 'bat', payload: hit(0.48, { gauge: 0.3, leech: 0.25, status: [st('bleed', 4, 1, 0.4)], world: { reap: 1.2, gust: 1.5 } }) }],
      },
      awaken: [aw('多放出两只小蝠', { k: 'multi', add: 2 }), aw('小蝠咬完一个再扑下一个', { k: 'chain', jumps: 2, power: 0.5 })],
    }),
    wing: form('gravebat', 'wing', {
      kind: 'bat', name: '夜幕·无声翼', desc: '展开是一整幅夜色，合拢是披在肩上的一声叹息。', stats: { move: 0.07, critDmg: 0.12 },
      passive: { desc: '闪避的瞬间身后绽出一团墨雾，令追兵失明。', procs: [{ on: 'dash', icd: 3, desc: '墨雾', ops: [{ op: 'nova', at: 'origin', radius: 2.6, shape: 'smoke', payload: hit(0.25, { gauge: 0.3, status: [st('blind', 1.4)] }) }] }] },
      skill: {
        name: '影遁千回', desc: '原地炸开一团致盲黑雾，人已在十米之外，隐身 4 秒。隐身期间暴击率 +50%、暴击伤害 +40%，首次普攻会自影中追出一记沉重的獠牙，破隐而出，见血方休。', life: '隐身时野兽浑然不觉，绕到背后结契，成功率提高 12%；秘境之中，这是从守卫与夺宝者眼前消失的最快法子。',
        element: 'shadow', tags: ['move', 'buff', 'control'], cd: 10, cost: 20, cast: 0.05, anim: 'dash',
        ops: [
          { op: 'nova', at: 'self', radius: 3.4, shape: 'smoke', payload: hit(1.5, { gauge: 0.7, status: [st('blind', 2)] }) },
          { op: 'blink', dist: 10 },
          { op: 'buff', who: 'self', dur: 4, id: 'shadowveil', name: '影遁', stats: { crit: 0.5, critDmg: 0.4, capture: 0.12, move: 0.2 }, status: [st('stealth', 4)], procs: [{ on: 'basic', icd: 4.5, desc: '破隐一击', ops: [{ op: 'melee', at: 'self', reach: 3.6, angle: 1.8, shape: 'fang', payload: hit(2.4, { gauge: 1, leech: 0.15, status: [st('bleed', 5, 2)] }) }] }] },
        ],
      },
      awaken: [aw('影遁更久', { k: 'dur', mul: 1.4 }), aw('现身之处另有一道分身替你挥刀', { k: 'clone', power: 0.5, dur: 4 }, { k: 'cdr', mul: 0.9 })],
    }),
    relic: form('gravebat', 'relic', {
      kind: 'mask', name: '无目·听风面', desc: '面具上没有眼孔。戴久了你会发现，睁眼反而是一种打扰。', stats: { luck: 0.06, crit: 0.04 },
      passive: { desc: '暴击时耳畔一清，标记目标，令其短暂无法施展招式。', procs: [{ on: 'crit', icd: 5, desc: '听破绽', ops: [{ op: 'nova', at: 'target', radius: 1.2, shape: 'wave', payload: hit(0.3, { gauge: 0.3, status: [st('mark', 5), st('silence', 1)] }) }] }] },
      skill: { name: '夜半听声', desc: '闭目长鸣，十道声刃射向四面八方，至十米外又原路折返：去时刻下印记，回时再割一遍。余音归耳的刹那，近身 4.5 米内的敌人被震得失语 2 秒。凡被声浪扫过者行迹尽露，你自己 15 秒内看得更远。', life: '回声会勾勒出四十米内的宝箱、矿脉与稀有灵兽；声刃来回两趟，震松矿石，也敲响隐匿机关，让暗匣自己弹开。',
          element: 'shadow', tags: ['proj', 'control', 'buff', 'life'], cd: 16, cost: 20, anim: 'cast',
          ops: [
            { op: 'proj', at: 'self', pattern: 'ring', count: 10, speed: 16, radius: 0.8, dist: 10, pierce: 12, boomerang: true, shape: 'wave', payload: hit(0.7, { gauge: 0.4, status: [st('mark', 6)], world: { reveal: 1.5, mine: 1 } }) },
            { op: 'nova', at: 'self', delay: 1.3, radius: 4.5, shape: 'wave', payload: hit(1.3, { gauge: 0.8, knock: 2, status: [st('silence', 2)], world: { reveal: 2, mine: 1 } }) },
            { op: 'special', id: 'scan', at: 'self', radius: 40, dur: 15 },
            { op: 'buff', who: 'self', dur: 15, name: '听风', stats: { luck: 0.08 }, status: [st('farsight', 15)] },
          ] },
      awaken: [aw('声浪更广，震得更痛', { k: 'area', mul: 1.25 }, { k: 'power', mul: 1.2 }), aw('一鸣之后尚有回声，以四成威力再荡一遍', { k: 'echo', times: 1, delay: 1.2, power: 0.4 })],
    }),
    armor: form('gravebat', 'armor', {
      kind: 'cloak', name: '夜幕·百蝠氅', desc: '远看是一件黑氅，近看每片衣角都在呼吸。', stats: { dmgTaken: -0.04, move: 0.05, coldRes: 4 },
      passive: { desc: '生命被削去时，有 30% 几率惊起一只小蝠咬回来还给你。', procs: [{ on: 'hurt', chance: 0.3, icd: 1.5, desc: '还血', ops: [{ op: 'proj', at: 'self', count: 1, speed: 16, radius: 0.4, dist: 14, homing: 0.9, shape: 'bat', payload: hit(0.35, { gauge: 0.2, leech: 0.8 }) }] }] },
      skill: {
        name: '化整为零', desc: '一身化作八只黑蝠，1.2 秒内刀剑皆空；蝠群绕着你盘旋撕咬，三秒后收拢成形，将周围敌人一口咬实，并把所得生命尽数补还给你。', life: '果蝠本是夜里的媒人：蝠群掠过作物时会授粉催长，重聚那一刻全田再得一次催熟；草药与熟果也会被顺手摘走。',
        element: 'shadow', tags: ['guard', 'area', 'heal', 'life'], cd: 15, cost: 24, anim: 'spin',
        ops: [
          { op: 'buff', who: 'self', dur: 3.2, id: 'batform', name: '化蝠', stats: { move: 0.35, dmgTaken: -0.25 }, status: [st('invuln', 1.2)] },
          { op: 'orbit', count: 8, radius: 3, dur: 3, speed: 8, shape: 'bat', payload: hit(0.14, { gauge: 0.15, leech: 0.1, world: { grow: 5, reap: 0.5 } }), release: [
            { op: 'nova', at: 'self', radius: 5, shape: 'bat', payload: hit(2, { gauge: 1, leech: 0.2, status: [st('bleed', 5, 2)], world: { grow: 25, reap: 1.5 } }) },
            { op: 'buff', who: 'self', dur: 1, name: '归形', heal: 0.8 },
          ] },
        ],
      },
      awaken: [aw('多化一只小蝠，归形时连咬两口', { k: 'multi', add: 1 }), aw('归形时再裹一层夜色护盾', { k: 'guard', shield: 1 }, { k: 'dur', mul: 1.25 })],
    }),
  },
  rune: { id: 'gravebat', name: '暗袭', desc: '幻技暴击率 +16%、暴击伤害 +35%；闪避后 3 秒内下手更狠，暴击率再 +20%。', life: '下刀精准，采掘、收割、伐木等生活作用提高 20%，并能随手照出暗处之物；立于纹柱时，灵枢柱效率 +45%、作用量 +20%。', mods: [{ k: 'crit', rate: 0.16, dmg: 0.35 }, { k: 'world', mul: 1.2, add: { reveal: 0.3 } }, { k: 'proc', proc: { on: 'dash', icd: 3, desc: '暗袭之势', ops: [{ op: 'buff', who: 'self', dur: 3, id: 'ambush', name: '暗袭之势', stats: { crit: 0.2 } }] } }] },
  ult: {
    name: '真身·蔽月蝠王', desc: '双翼一展，月光尽没。你化为巨蝠凌空扑咬，每一口都吸饱鲜血；期间幻技必带锋芒，暴击大增，并在命中处唤出蝠影连扑。', dur: 12, stats: { atk: 0.3, crit: 0.18, leech: 0.12, move: 0.3 },
    start: [{ op: 'launch', up: 5, glide: 5 }, { op: 'nova', at: 'self', radius: 8, shape: 'smoke', payload: hit(2, { status: [st('blind', 3), st('fear', 1.2)] }) }, { op: 'orbit', count: 8, radius: 3.4, dur: 10, speed: 7, shape: 'bat', payload: hit(0.08, { gauge: 0.1, leech: 0.1, world: { reap: 0.5 } }) }],
    basic: [{ op: 'melee', reach: 3.8, angle: 1.7, shape: 'fang', payload: hit(0.72, { gauge: 0.4, leech: 0.1, status: [st('bleed', 4, 1)], world: { reap: 2, chop: 1.5 } }) }], basicInterval: 0.38,
    mods: [{ k: 'crit', rate: 0.15, dmg: 0.3 }, { k: 'chain', jumps: 1, power: 0.4 }],
  },
  attacks: [
    { id: 'bite', name: '倒挂噬咬', range: 6, cd: 3.5, windup: 0.4, tele: { kind: 'line', size: 6, at: 'self' }, ops: [{ op: 'dash', dist: 6, time: 0.28, width: 1, shape: 'fang', payload: hit(0.9, { gauge: 0.4, leech: 0.5, status: [st('bleed', 4, 1)] }) }] },
    { id: 'screech', name: '裂耳尖啸', range: 9, cd: 8, windup: 0.8, tele: { kind: 'cone', size: 9, angle: 1.1, at: 'self' }, ops: [{ op: 'melee', reach: 9, angle: 1.1, shape: 'wave', payload: hit(0.7, { gauge: 0.6, knock: 2, status: [st('silence', 1.2)] }) }] },
  ],
  companion: { role: 'assault', aura: { crit: 0.06, critDmg: 0.08 }, desc: '无声地挂在你背后的夜色里，等你出手，它便从另一侧咬下去。' },
  work: { haul: 3, reap: 2 },
  ranch: { product: 'fert1', every: 200, feed: ['fruit', 'meat'], likes: ['berry', 'skyfruit'] },
  temper: 'aggressive', active: 'night', capture: { base: 0.34, hint: '怕光，也怕吵。以光系幻技照它，趁它晕头转向时出手，十拿九稳。' },
  drops: [{ item: 'hide', n: [1, 1], chance: 0.6 }, { item: 'meat', n: [1, 2], chance: 0.5 }, { item: 'fang', n: [1, 2], chance: 0.5 }, { item: 'venom', n: [1, 1], chance: 0.25 }, { item: 'soulshard', n: [1, 1], chance: 0.2 }],
};

const bonewolf: SpeciesDef = {
  id: 'bonewolf', no: 33, name: '骨狼', title: '守墓的忠犬', element: 'shadow', element2: 'ice', family: 'beast', rarity: 2, world: 'shade',
  desc: '主人死后，它守在坟前，守到雪落了一百场，守到自己也成了骨头。如今它仍会叼来树枝放在你脚边，尾椎摇得咔咔响。',
  base: { hp: 102, atk: 124, def: 100, spi: 74, spd: 6.4 },
  body: { plan: 'quad', size: 1.3, colors: { main: '#e8e1cf', belly: '#66738c', accent: '#3c4a6a', glow: '#74d7ff', eye: '#7be9ff' }, prop: { legs: 1.2, neck: 1.1, tail: 1.1, ears: 1.1 }, features: ['ears:fox', 'tail:spike', 'mane:ice', 'back:spikes', 'armor:bone', 'aura:souls'] },
  signature: 'weapon',
  forms: {
    weapon: form('bonewolf', 'weapon', {
      kind: 'greatsword', name: '断脊·狼骨巨刃', desc: '一整条狼脊磨成的重剑，骨节间冻着蓝火，拖在地上会发出低低的呜咽。', stats: { atk: 0.06, companion: 0.12 },
      passive: { desc: '击败敌人时，亡骨中跃出一只幽狼与你并肩 5 秒。', procs: [{ on: 'kill', icd: 3, desc: '亡骨生狼', ops: [{ op: 'summon', kind: 'beast', species: 'bonewolf', count: 1, dur: 5, interval: 1, reach: 2.6, scale: 0.6, ops: [{ op: 'melee', reach: 2.6, angle: 2, shape: 'fang', payload: hit(0.28, { gauge: 0.2, world: { gust: 1 } }) }] }] }] },
      skill: {
        name: '白骨狼群', desc: '巨刃插地一震，三只骨狼破土而出，追随你猎杀 10 秒，时时撕出流血的伤口；十息将尽，狼群归土，一声寒嗥荡开，冻得四周敌人步履维艰。', life: '骨狼也认得活计：会帮你撞断小树、啃开灌木与枯骨，并把散落的掉落物一件件叼回你脚边。',
        element: 'shadow', tags: ['summon', 'melee'], cd: 18, cost: 32, cast: 0.25, anim: 'smash',
        ops: [
          { op: 'melee', reach: 4, angle: 2.4, shape: 'sword', payload: hit(1.6, { gauge: 0.8, knock: 2, status: [st('armorBreak', 5, 1)], world: { chop: 3, mine: 2 } }) },
          { op: 'summon', at: 'self', kind: 'beast', species: 'bonewolf', count: 3, dur: 10, interval: 1.1, reach: 2.8, scale: 0.72, ops: [{ op: 'melee', reach: 2.8, angle: 2, shape: 'fang', payload: hit(0.14, { gauge: 0.15, status: [st('bleed', 3, 1, 0.2)], world: { chop: 1, reap: 1, gust: 2 } }) }] },
          { op: 'nova', at: 'self', delay: 10, radius: 5, element: 'ice', shape: 'wolf', payload: hit(1.2, { element: 'ice', gauge: 1, status: [st('slow', 3)], world: { chill: 1 } }) },
        ],
      },
      awaken: [aw('多召一只骨狼，插地与终嗥皆添一重余震', { k: 'multi', add: 1 }), aw('狼群驻留更久，爪牙带寒，咬中便迟缓', { k: 'dur', mul: 1.3 }, { k: 'status', s: st('slow', 2) })],
    }),
    wing: form('bonewolf', 'wing', {
      kind: 'board', name: '骨橇·逐月', desc: '肋骨为橇，两匹看不见的幽狼在前头拉着。雪是没有的，它们自己会铺。', stats: { move: 0.08, coldRes: 8 },
      passive: { desc: '闪避时橇底掠出冰棱，刺伤身后追兵并减速。', procs: [{ on: 'dash', icd: 2, desc: '掠冰', ops: [{ op: 'zone', at: 'origin', radius: 2, dur: 2, tick: 0.5, element: 'ice', shape: 'shard', payload: hit(0.1, { element: 'ice', gauge: 0.25, status: [st('slow', 1.2)], world: { chill: 0.4 } }) }] }] },
      skill: { name: '雪夜奔橇', desc: '唤来骨橇，由幽狼拖着狂奔十六米，将挡路者一一撞开，身后留下两道霜辙；到站便解开缰绳，两头拉橇的幽狼扑将出去，替你撕咬追兵 6 秒。', life: '橇上载得下一路散落的物什，到站自动归拢；两头幽狼闲时也不歇着，替你啃倒近旁的树木、叼下熟透的庄稼。跑矿、赶集、逃命皆宜。',
          element: 'ice', tags: ['move', 'summon', 'life'], cd: 13, cost: 24, anim: 'dash',
          ops: [
            { op: 'dash', dist: 16, time: 0.85, width: 2.3, shape: 'wolf', payload: hit(1.5, { knock: 5, status: [st('slow', 2)], world: { chop: 1.5, chill: 0.5 } }),
              trail: { radius: 1.6, dur: 4, tick: 0.8, payload: hit(0.1, { gauge: 0.2, status: [st('slow', 1)], world: { chill: 0.5 } }) },
              onEnd: [
                { op: 'special', id: 'magnet', at: 'self', radius: 12, power: 0.2 },
                { op: 'summon', at: 'self', kind: 'beast', species: 'bonewolf', count: 2, dur: 6, hp: 0.5, interval: 0.9, reach: 2.6, scale: 0.85, ops: [{ op: 'melee', at: 'self', reach: 2.8, angle: 1.8, shape: 'fang', payload: hit(0.21, { gauge: 0.25, status: [st('bleed', 3, 1, 0.3)], world: { chop: 1, reap: 1, gust: 1 } }) }] },
              ] },
          ] },
      awaken: [aw('奔得更远更快', { k: 'range', mul: 1.3 }, { k: 'haste', dur: 3, v: 0.3 }), aw('缰上多套一头幽狼，威力 +5%', { k: 'multi', add: 1 }, { k: 'power', mul: 1.05 })],
    }),
    relic: form('bonewolf', 'relic', {
      kind: 'drum', name: '狼皮·祭月鼓', desc: '鼓面绷着褪色的狼皮，三声之后，连死去的同伴都会竖起耳朵。', stats: { companion: 0.15, atk: 0.04 },
      passive: { desc: '你暴击时鼓面不敲自鸣，随行灵兽攻势提升 3 秒。', procs: [{ on: 'crit', icd: 3, desc: '鼓应', ops: [{ op: 'buff', who: 'companions', radius: 25, dur: 3, name: '鼓应', stats: { atk: 0.15 } }] }] },
      skill: { name: '月下长嗥', desc: '擂鼓一通，仰天长嗥：9 米内的敌人肝胆俱裂，四散奔逃，气力大减。月色落在随行灵兽身上，12 秒内它们化作头狼——攻势脚程大涨，每次命中还会唤出一头月影幽狼，扑咬同一猎物（每 1.2 秒一次）；若无灵兽随行，月色便落在你自己身上。', life: '狼嗥催得随行灵兽干劲十足，指派它们采集时手脚更快、收获更多；胆小的野兽会被惊散，正好护住田地。',
          element: 'shadow', tags: ['area', 'control', 'buff', 'summon', 'life'], cd: 20, cost: 28, anim: 'raise',
          ops: [
            { op: 'nova', at: 'self', radius: 9, shape: 'wave', payload: hit(2.4, { status: [st('fear', 1.5), st('weaken', 6)], world: { chop: 1 } }) },
            { op: 'buff', who: 'companions', radius: 30, dur: 12, id: 'moonhowl_pet', name: '月嗥', stats: { atk: 0.35, move: 0.3, harvest: 0.5, leech: 0.08 }, status: [st('haste', 12)],
              procs: [{ on: 'hit', icd: 1.2, desc: '月影幽狼', ops: [{ op: 'proj', at: 'self', count: 1, speed: 22, radius: 0.6, dist: 18, homing: 8, element: 'ice', shape: 'wolf', payload: hit(0.5, { gauge: 0.5, status: [st('bleed', 4, 1, 0.5)] }) }] }] },
            { op: 'buff', who: 'allies', radius: 12, dur: 10, id: 'moonhowl', name: '狼群士气', stats: { atk: 0.08, move: 0.1, harvest: 0.15 } },
          ] },
      awaken: [aw('士气经久不衰', { k: 'dur', mul: 1.4 }), aw('嗥声招来夜雪，冻结听者', { k: 'status', s: st('frozen', 0.8, 1, 0.35) }, { k: 'power', mul: 1.2 })],
    }),
    armor: form('bonewolf', 'armor', {
      kind: 'plate', name: '枯骨·冥铁铠', desc: '冥铁为底，肋骨为扣，胸口留着一个刚好能塞进枯花的空位。', stats: { def: 0.15, hp: 0.05 },
      passive: { desc: '受击时崩落的骨片会扎回攻击者身上。', procs: [{ on: 'hurt', icd: 1.5, desc: '骨片反刺', ops: [{ op: 'nova', at: 'target', radius: 1.2, shape: 'shard', payload: hit(0.32, { gauge: 0.3, status: [st('bleed', 3, 1)] }) }] }] },
      skill: {
        name: '埋骨为棘', desc: '卸下一层骨甲碾入土中：自身覆上寒骨护盾，四周埋下六枚骨棘，谁踩上去便被自下而上刺穿、钉在原地。护盾未破之时，骨铠每挨一下都会迸射三枚骨针。', life: '骨粉是上好的肥料，埋骨之处土地翻松、作物猛长；骨棘钉住的野兽动弹不得，结契再容易不过。',
        element: 'shadow', tags: ['guard', 'trap', 'control', 'life'], cd: 15, cost: 24, anim: 'smash',
        ops: [
          { op: 'nova', at: 'self', radius: 5, shape: 'shard', payload: hit(0.9, { gauge: 0.6, knock: 1.5, world: { till: 2, grow: 40 } }) },
          { op: 'trap', at: 'self', count: 6, spread: 5, radius: 1.5, arm: 0.5, dur: 16, shape: 'fang', ops: [{ op: 'nova', radius: 2, shape: 'spear', payload: hit(0.85, { gauge: 0.6, lift: 0.8, status: [st('root', 2), st('bleed', 4, 1)], world: { mine: 1 } }) }] },
          { op: 'buff', who: 'self', dur: 8, id: 'boneplate', name: '寒骨', stats: { dmgTaken: -0.15 }, shield: 2, procs: [{ on: 'hurt', icd: 1, desc: '骨针', ops: [{ op: 'proj', at: 'self', count: 3, spread: 0.6, speed: 24, radius: 0.3, dist: 12, homing: 0.5, shape: 'needle', payload: hit(0.13, { gauge: 0.2 }) }] }] },
        ],
      },
      awaken: [aw('多埋两枚骨棘，碾骨之震连起三重', { k: 'multi', add: 2 }), aw('骨棘炸裂成冰，波及旁人', { k: 'blast', radius: 2.8, power: 0.45 }, { k: 'infuse', element: 'ice', gauge: 0.5 })],
    }),
  },
  rune: { id: 'bonewolf', name: '群猎', desc: '幻技命中时有 30% 几率召来一只幽狼，扑咬附近敌人 5 秒并令其流血。', life: '幽狼会顺路叼回四周掉落；幻技附带吹拢之效，采完一片不必弯腰去捡；立于纹柱时，灵枢柱效率 +30%、作用量 +10%。', mods: [{ k: 'proc', proc: { on: 'hit', chance: 0.3, icd: 1.5, desc: '群猎', ops: [{ op: 'summon', kind: 'beast', species: 'bonewolf', count: 1, dur: 5, interval: 1, reach: 2.6, scale: 0.55, ops: [{ op: 'melee', reach: 2.6, angle: 2, shape: 'fang', payload: hit(0.26, { gauge: 0.2, status: [st('bleed', 3, 1)], world: { gust: 1.5 } }) }] }] } }, { k: 'world', mul: 1.1, add: { gust: 1 } }] },
  ult: {
    name: '真身·霜月骨狼王', desc: '以寒月为冠的白骨狼王，一嗥而群狼起。左键连撕带扑，冰焰随爪；两只骨狼常伴左右，期间幻技都会附带一层冰霜。', dur: 13, stats: { atk: 0.32, def: 0.15, move: 0.3, companion: 0.4 },
    start: [{ op: 'nova', at: 'self', radius: 9, element: 'ice', shape: 'moon', payload: hit(2.4, { element: 'ice', gauge: 1.2, status: [st('fear', 1.5), st('slow', 4)], world: { chill: 3 } }) }, { op: 'summon', at: 'self', kind: 'beast', species: 'bonewolf', count: 2, dur: 13, interval: 1, reach: 3, scale: 1, ops: [{ op: 'melee', reach: 3, angle: 2, shape: 'fang', payload: hit(0.3, { gauge: 0.2, status: [st('bleed', 3, 1)], world: { chop: 1, gust: 2 } }) }] }],
    basic: [{ op: 'melee', reach: 4.2, angle: 2, hits: 2, interval: 0.14, shape: 'claw', payload: hit(0.5, { gauge: 0.3, status: [st('bleed', 4, 1)], world: { chop: 2.5, reap: 1, mine: 1 } }) }], basicInterval: 0.52,
    mods: [{ k: 'infuse', element: 'ice', gauge: 0.6 }, { k: 'power', mul: 1.12 }],
  },
  attacks: [
    { id: 'lunge', name: '骨牙飞扑', range: 8, cd: 4, windup: 0.5, tele: { kind: 'line', size: 8, at: 'self' }, ops: [{ op: 'dash', dist: 7.5, time: 0.35, width: 1.4, shape: 'wolf', payload: hit(1.1, { gauge: 0.5, status: [st('bleed', 4, 1)] }) }] },
    { id: 'maul', name: '连环撕咬', range: 3, cd: 3, windup: 0.4, tele: { kind: 'cone', size: 3, angle: 1.8, at: 'self' }, ops: [{ op: 'melee', reach: 3, angle: 1.8, hits: 2, interval: 0.22, shape: 'fang', payload: hit(0.6, { gauge: 0.3 }) }] },
    { id: 'frosthowl', name: '寒嗥', range: 6, cd: 12, windup: 0.9, element: 'ice', tele: { kind: 'circle', size: 6, at: 'self' }, ops: [{ op: 'nova', at: 'self', radius: 6, element: 'ice', shape: 'moon', payload: hit(0.8, { element: 'ice', gauge: 1, status: [st('slow', 3)] }) }] },
  ],
  companion: { role: 'assault', aura: { companion: 0.1, atk: 0.04 }, desc: '你指哪，它咬哪；你不指，它就趴在你脚边，把捡来的东西一样样摆好。' },
  work: { haul: 4, guard: 3, cool: 1 },
  ranch: { product: 'bone', every: 220, feed: ['meat', 'mineral'], likes: ['meat', 'bone'] },
  temper: 'aggressive', active: 'night', capture: { base: 0.26, hint: '成群而动，先引开一只。丢一根骨头，它会犹豫三息——三息足够了。' },
  drops: [{ item: 'bone', n: [2, 4], chance: 1 }, { item: 'fang', n: [1, 1], chance: 0.5 }, { item: 'soulshard', n: [1, 1], chance: 0.35 }],
};

export const SPECIES_C3: SpeciesDef[] = [soulcat, gravebat, bonewolf];
