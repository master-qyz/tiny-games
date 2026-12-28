/** 熔砂界（上）：烬尾狸 / 熔岩鼹 / 沙影蝰 */
import type { SpeciesDef } from '../../types';
import { aw, form, hit, st } from './dsl';

export const A3: SpeciesDef[] = [
  // ─────────────── 7 烬尾狸 ───────────────
  {
    id: 'cindercub', no: 7, name: '烬尾狸', title: '偷火小贼', element: 'fire', family: 'beast', rarity: 1, world: 'ember',
    desc: '尾尖的火苗永远烧不到自己，却总能点着别人的行囊。一急就搓手，越搓越热，越热越急，最后只好打一架。',
    base: { hp: 90, atk: 130, def: 80, spi: 100, spd: 5.6 },
    body: { plan: 'quad', size: 0.75, colors: { main: '#c8562e', belly: '#ffe2bd', accent: '#3b2327', glow: '#ffb03a', eye: '#ffe45e' }, prop: { head: 1.15, legs: 0.85, tail: 1.6, plump: 1.15 }, features: ['ears:round', 'tail:flame', 'face:mask', 'mark:stripes', 'scarf'] },
    signature: 'weapon',
    forms: {
      weapon: form('cindercub', 'weapon', {
        kind: 'fist', name: '赤爪·搓火拳', desc: '一副毛茸茸的赤皮拳套，掌心常年发烫，冬天可以拿来焐馒头。', stats: { atk: 0.07, coldRes: 4 },
        passive: { desc: '命中敌人后火气上涌，3 秒内攻击 +8%、移速 +6%。', procs: [{ on: 'hit', icd: 1, desc: '火气上涌', ops: [{ op: 'buff', who: 'self', dur: 3, id: 'cindercub_temper', name: '火气上涌', stats: { atk: 0.08, move: 0.06 } }] }] },
        skill: { name: '烬火连拳', desc: '越打越快的八连拳：先三拳试探，再四拳连珠，最后一记冲天火拳将敌人轰上半空，并炸开火浪、附加灼烧。', life: '拳风劈柴比斧头还快，七拳之后一记火拳，正好放倒一整棵青灵树；对着熔炉、灶台挥拳可以直接催旺炉火。',
          element: 'fire', tags: ['melee', 'area'], cd: 8, cost: 18, cast: 0.08, anim: 'slash',
          ops: [
            { op: 'melee', reach: 2.7, angle: 1.6, hits: 3, interval: 0.22, shape: 'fist', payload: hit(0.27, { gauge: 0.4, world: { chop: 0.8, mine: 0.4, heat: 0.4 } }) },
            { op: 'melee', delay: 0.68, reach: 2.7, angle: 1.6, hits: 4, interval: 0.11, shape: 'fist', payload: hit(0.27, { gauge: 0.3, world: { chop: 0.8, mine: 0.4, heat: 0.4 } }) },
            { op: 'melee', delay: 1.2, reach: 3.2, angle: 1.8, shape: 'flame', payload: hit(1.2, { lift: 2.2, status: [st('burn', 4, 1)], world: { chop: 3.6, mine: 1.5, heat: 1.5 } }), onHit: [{ op: 'nova', radius: 2.4, shape: 'fireball', payload: hit(0.35, { world: { heat: 1 } }) }] },
          ] },
        awaken: [aw('越战越勇：每次施放威力 +8%，至多 5 层', { k: 'ramp', per: 0.08, max: 5 }), aw('收拳时火星四溅，两成五几率立刻再来一套', { k: 'refund', chance: 0.25 }, { k: 'power', mul: 1.12 })],
      }),
      armor: form('cindercub', 'armor', {
        kind: 'cloak', name: '炭绒·偷暖衣', desc: '狸毛内衬里缝着几块烧不完的炭，下摆总有个焦黑的小洞。', stats: { def: 0.05, coldRes: 10, move: 0.03 },
        passive: { desc: '受击时炭火迸溅，灼烧 2.5 米内敌人（每 3 秒一次）。', procs: [{ on: 'hurt', icd: 3, desc: '炭火迸溅', ops: [{ op: 'nova', at: 'self', radius: 2.5, shape: 'spark', payload: hit(0.25, { status: [st('burn', 3, 1)], world: { heat: 0.5 } }) }] }] },
        skill: { name: '狸步炭衣', desc: '抖开炭衣 7 秒，周身热浪灼烤近敌并获得护盾；期间每一次闪避或位移都会甩出一圈炭火，震伤敌人并补上一层护盾——闪得越勤，烧得越旺。', life: '披上它便是一只会走的暖炉：20 秒不畏严寒，靠近熔炉与灶台时持续加热，也能融开沿途薄冰。',
          element: 'fire', tags: ['guard', 'buff', 'zone', 'life'], cd: 13, cost: 20, anim: 'spin',
          ops: [
            { op: 'buff', who: 'self', dur: 7, id: 'cindercub_coat', name: '炭衣', shield: 1, stats: { move: 0.12 }, procs: [{ on: 'dash', icd: 0.5, desc: '甩炭', ops: [{ op: 'nova', at: 'self', radius: 3.2, shape: 'flame', payload: hit(0.75, { knock: 1.2, status: [st('burn', 3, 1)], world: { heat: 1 } }) }, { op: 'buff', who: 'self', dur: 5, id: 'cindercub_patch', name: '炭壳', shield: 0.3 }] }] },
            { op: 'buff', who: 'self', dur: 20, id: 'cindercub_warm', name: '揣火', status: [st('warm', 20)] },
            { op: 'zone', at: 'self', follow: true, radius: 2.8, dur: 7, tick: 0.7, shape: 'flame', payload: hit(0.17, { gauge: 0.4, world: { heat: 0.8 } }) },
          ] },
        awaken: [aw('炭衣延长 30%', { k: 'dur', mul: 1.3 }), aw('火气护身：施放时额外护盾，命中吸血 8%', { k: 'guard', shield: 0.7 }, { k: 'leech', v: 0.08 })],
      }),
      wing: form('cindercub', 'wing', {
        kind: 'tails', name: '窜天·燎尾焰', desc: '一条蓬松的火尾，点着了便拼命往前窜，刹车全凭运气。', stats: { move: 0.06, stamina: 0.1, coldRes: 3 },
        passive: { desc: '闪避时尾焰一燎，在原地留下 2 秒火团（每 2 秒一次）。', procs: [{ on: 'dash', icd: 2, desc: '尾焰一燎', ops: [{ op: 'zone', at: 'self', radius: 1.6, dur: 2, tick: 0.5, shape: 'flame', payload: hit(0.1, { gauge: 0.4, world: { heat: 0.4 } }) }] }] },
        skill: { name: '燎尾窜天', desc: '尾火当场炸开，把追兵掀翻点燃，自己则借着爆风斜窜上天；空中一路洒落 8 枚火雹，落地余焰再燎周围一圈。', life: '一窜就能跃上屋顶与崖台；起跳时的喷焰能烧旺身旁的熔炉与灶台，也能替冰封宝箱化去一层坚冰。',
          element: 'fire', tags: ['move', 'area', 'proj'], cd: 9, cost: 18, anim: 'leap',
          ops: [
            { op: 'nova', at: 'self', radius: 3.2, shape: 'fireball', payload: hit(1.8, { knock: 2.5, status: [st('burn', 4, 1)], world: { heat: 3, chop: 1.5 } }) },
            { op: 'launch', delay: 0.05, up: 5.5, forward: 8 },
            { op: 'proj', at: 'self', delay: 0.45, pattern: 'ring', count: 8, speed: 9, gravity: 14, radius: 0.4, dist: 10, shape: 'fireball', payload: hit(0.4, { gauge: 0.5, world: { heat: 0.6 } }) },
            { op: 'nova', at: 'self', delay: 1.5, radius: 2.8, shape: 'flame', payload: hit(1.1, { knock: 1, world: { heat: 1 } }) },
          ] },
        awaken: [aw('窜得更高更远，冷却缩短 12%', { k: 'range', mul: 1.25 }, { k: 'cdr', mul: 0.88 }), aw('火雹落处再爆一次', { k: 'blast', radius: 2, power: 0.35 })],
      }),
      relic: form('cindercub', 'relic', {
        kind: 'lantern', name: '狸火·百戏灯', desc: '一盏总在偷笑的纸灯笼。挂起来是灯，扔出去是雷。', stats: { spi: 0.06, coldRes: 5, craft: 0.05 },
        passive: { desc: '采尽资源时有两成五几率蹦出一粒火星，为 5 米内炉灶添火、灼烧敌人。', procs: [{ on: 'harvest', chance: 0.25, icd: 2, desc: '添火', ops: [{ op: 'nova', at: 'self', radius: 5, shape: 'spark', payload: hit(0.2, { world: { heat: 1.5 } }) }] }] },
        skill: { name: '篝火戏', desc: '支起一堆篝火，12 秒内温养友方、灼烧闯入者；篝火外圈挂起 5 盏狸火灯笼，敌人一碰就炸，灼烧且被弹回火里。', life: '随处可搭的营地：篝火照明取暖，附近的熔炉、灶台持续加速；10 米内的同伴获得 40 秒暖意，夜里的作物借光生长。',
          element: 'fire', tags: ['zone', 'trap', 'heal', 'life'], cd: 16, cost: 26, anim: 'throw',
          ops: [
            { op: 'zone', at: 'aim', range: 10, radius: 4.5, dur: 12, tick: 1, shape: 'flame', payload: hit(0.14, { gauge: 0.4, heal: 0.1, world: { heat: 1.2, light: 0.8 } }) },
            { op: 'buff', who: 'allies', radius: 10, dur: 40, id: 'cindercub_camp', name: '篝火暖意', stats: { regen: 0.002 }, status: [st('warm', 40)] },
            { op: 'trap', at: 'aim', range: 10, delay: 0.2, count: 5, spread: 4.5, radius: 1.8, arm: 0.5, dur: 12, shape: 'lantern', ops: [{ op: 'nova', radius: 2.6, shape: 'fireball', payload: hit(1.3, { knock: -1.5, status: [st('burn', 4, 1)], world: { heat: 1.5 } }) }] },
          ] },
        awaken: [aw('灯笼 +2', { k: 'multi', add: 2 }), aw('灯笼炸出狸火碎焰，篝火更暖', { k: 'split', count: 2, power: 0.3 }, { k: 'power', mul: 1.15 })],
      }),
    },
    rune: { id: 'cindercub', name: '灼痕', desc: '位移与投射幻技沿途留下 4 秒火痕，其余幻技在作用点留下火圈；命中有三成几率点燃敌人。', life: '所有幻技附带加热：能顺手催旺炉火、融开冰封；立于纹柱时，灵枢柱作用持续 +20%，效率 +30%。', mods: [{ k: 'trail', element: 'fire', dur: 4, power: 0.17 }, { k: 'status', s: st('burn', 4, 1, 0.3, 0.12) }, { k: 'world', mul: 1, add: { heat: 0.5 } }] },
    ult: {
      name: '真身·燎原火狸', desc: '尾火冲天，化为一头横冲直撞的火狸：左键双爪连挠，越挠越旺；期间幻技处处留火，施放即疾行。', dur: 11, stats: { atk: 0.32, move: 0.3, coldRes: 15 },
      start: [{ op: 'nova', at: 'self', radius: 5.5, shape: 'fireball', payload: hit(2.4, { knock: 2, status: [st('burn', 6, 3)], world: { heat: 5, chop: 3 } }) }, { op: 'proj', at: 'self', delay: 0.2, pattern: 'ring', count: 9, speed: 12, radius: 0.5, dist: 12, bounce: 1, shape: 'lantern', payload: hit(0.6, { world: { heat: 1 } }) }],
      basic: [{ op: 'melee', reach: 3.2, angle: 1.8, hits: 2, interval: 0.14, shape: 'claw', payload: hit(0.42, { gauge: 0.5, status: [st('burn', 3, 1, 0.3, 0.12)], world: { chop: 1.5, mine: 1, heat: 0.5 } }) }], basicInterval: 0.42,
      mods: [{ k: 'trail', element: 'fire', dur: 4, power: 0.3 }, { k: 'haste', dur: 2, v: 0.2 }],
    },
    attacks: [
      { id: 'swipe', name: '乱挠', ops: [{ op: 'melee', reach: 2.2, angle: 1.6, hits: 3, interval: 0.16, shape: 'claw', payload: hit(0.42, { gauge: 0.4 }) }], range: 2.2, cd: 2.4, windup: 0.4, tele: { kind: 'cone', size: 2.2, angle: 1.6, at: 'self' }, weight: 3 },
      { id: 'lantern', name: '抛狸火', ops: [{ op: 'proj', count: 1, speed: 12, gravity: 9, radius: 0.4, dist: 14, shape: 'lantern', payload: hit(0.7), onEnd: [{ op: 'zone', radius: 1.8, dur: 3, tick: 0.6, shape: 'flame', payload: hit(0.22, { status: [st('burn', 2, 1)] }) }] }], min: 3, range: 11, cd: 5, windup: 0.6, tele: { kind: 'circle', size: 1.8, at: 'target' }, weight: 2 },
      { id: 'flee', name: '燎尾遁', ops: [{ op: 'nova', at: 'self', radius: 2.5, shape: 'fireball', payload: hit(1, { knock: 2.5 }) }, { op: 'dash', dir: 'back', dist: 6, time: 0.35 }], range: 3, cd: 11, windup: 0.55, tele: { kind: 'circle', size: 2.5, at: 'self' }, weight: 1 },
    ],
    companion: { role: 'assault', aura: { atk: 0.04, coldRes: 4 }, desc: '冲得最快也退得最快，专爱往敌人脚下塞火团；夜里它蜷在你脚边，尾巴正好当手炉。' },
    work: { heat: 3, chop: 1 },
    ranch: { product: 'coal', every: 200, feed: ['meat', 'fruit'], likes: ['cactusfruit', 'meat'] },
    temper: 'aggressive', active: 'any', capture: { base: 0.44, hint: '贪嘴又贪玩，丢一颗炎掌果它便忘了打架。水系幻技能浇灭尾火，尾火一灭它就没了脾气。' },
    drops: [{ item: 'coal', n: [1, 3], chance: 1 }, { item: 'hide', n: [1, 2], chance: 0.5 }, { item: 'sulfur', n: [1, 1], chance: 0.3 }],
  },

  // ─────────────── 8 熔岩鼹 ───────────────
  {
    id: 'magmole', no: 8, name: '熔岩鼹', title: '地肺工头', element: 'fire', element2: 'rock', family: 'beast', rarity: 2, world: 'ember',
    desc: '看不见，却记得地下每一条矿脉的味道。它挖洞从不为躲藏，只是坚信“再往下三尺一定更暖和”——于是一路挖进了熔岩里。',
    base: { hp: 115, atk: 115, def: 115, spi: 65, spd: 4 },
    body: { plan: 'quad', size: 0.8, colors: { main: '#5b4a55', belly: '#d9a27a', accent: '#8f3b22', glow: '#ff7a1f', eye: '#1a1416' }, prop: { head: 1.1, legs: 0.55, plump: 1.5, tail: 0.6 }, features: ['claws:drill', 'face:snout', 'back:volcano', 'mark:rune', 'tail:lizard'] },
    signature: 'relic',
    forms: {
      weapon: form('magmole', 'weapon', {
        kind: 'hammer', name: '地肺·旋芯锤', desc: '锤头是一截会自转的赤红钻芯，握久了整条手臂都跟着嗡嗡响。', stats: { atk: 0.05, harvest: 0.15 },
        passive: { desc: '普攻有两成五几率飞溅熔屑：令目标破甲 4 秒并再受一击，真身时落在矿脉上还会多凿一下。', procs: [{ on: 'basic', chance: 0.25, icd: 1.2, desc: '熔屑', ops: [{ op: 'nova', at: 'target', radius: 1.4, shape: 'spark', payload: hit(0.3, { status: [st('armorBreak', 4)], world: { mine: 1 } }) }] }] },
        skill: { name: '钻心凿', desc: '锤芯高速旋转，向前持续钻击 1.8 秒，可边走边转向；钻透护甲后引爆钻孔，轰飞前方敌人。', life: '真正的采矿钻机：对准矿脉一按到底，钻完再炸，待它长到十二级，连黑曜石柱也撑不过一轮；炸点余温还能烤热炉膛。',
          element: 'rock', tags: ['beam', 'area', 'life'], cd: 8, cost: 18, anim: 'channel',
          ops: [
            { op: 'beam', length: 4.4, width: 1.4, dur: 1.8, tick: 0.2, follow: true, shape: 'spark', payload: hit(0.24, { gauge: 0.25, status: [st('armorBreak', 3)], world: { mine: 1.5, chop: 0.4 } }) },
            { op: 'nova', at: 'aim', range: 4, delay: 1.85, radius: 2.8, shape: 'fireball', payload: hit(1.4, { knock: 2.5, lift: 1, world: { mine: 4, heat: 1.5 } }) },
          ] },
        awaken: [aw('钻头加长，凿得更深', { k: 'range', mul: 1.3 }, { k: 'power', mul: 1.08 }), aw('钻得越久越烫：连续命中递增，采掘量 +30%', { k: 'grow', v: 0.05 }, { k: 'world', mul: 1.3 })],
      }),
      armor: form('magmole', 'armor', {
        kind: 'exo', name: '熔渣·锻炉铠', desc: '外骨架里灌着半凝的熔渣，每走一步，关节处都漏出一缕红光。', stats: { def: 0.1, craft: 0.12, coldRes: 6 },
        passive: { desc: '采尽矿石或树木后炉心升温，10 秒内制作速度 +20%、攻击 +5%。', procs: [{ on: 'harvest', icd: 2, desc: '炉心升温', ops: [{ op: 'buff', who: 'self', dur: 10, id: 'magmole_hot', name: '炉心升温', stats: { craft: 0.2, atk: 0.05 } }] }] },
        skill: { name: '掘垒为炉', desc: '四掌拍地，掘起四面熔渣炉壁，将自己围在当中 6 秒：来敌与飞矢皆不得入，贴壁者皮焦肉烂；炉膛之内，你与同伴披上熔渣护盾，攻势更盛。炉壁塌落之际，火浪向外翻涌，震退 5 米内的敌人。', life: '四方炉膛是现成的兽栏与工棚：把野兽圈在里头慢慢结契，谁也逃不掉；膛中的熔炉灶台烘得透旺，矿石也给烤得酥松，6 秒里制作与采集都更利落。',
          element: 'fire', tags: ['guard', 'terrain', 'zone', 'buff', 'life'], cd: 16, cost: 24, anim: 'smash',
          ops: [
            { op: 'nova', at: 'self', radius: 3, shape: 'rock', payload: hit(1.2, { gauge: 0.6, knock: 3, world: { heat: 2 } }) },
            ...[0, 1, 2, 3].map(i => ({ op: 'wall' as const, at: 'self' as const, yaw: Math.round(i * Math.PI / 2 * 1000) / 1000, length: 4.4, height: 2.6, dur: 6, shape: 'rock' as const, payload: hit(0.24, { gauge: 0.35, knock: 0.6, status: [st('burn', 3)] }) })),
            { op: 'buff', who: 'allies', radius: 3.5, dur: 6, id: 'magmole_forge', name: '炉中', shield: 1.2, stats: { atk: 0.12, harvest: 0.25, craft: 0.3 } },
            { op: 'zone', at: 'self', radius: 3, dur: 6, tick: 1, shape: 'flame', payload: hit(0, { gauge: 0, world: { heat: 2.5, mine: 0.8 } }), onEnd: [
              { op: 'nova', radius: 5, shape: 'flame', payload: hit(2.8, { knock: 4, status: [st('burn', 4)], world: { mine: 3, heat: 4 } }) },
            ] },
          ] },
        awaken: [aw('炉壁多撑三成工夫', { k: 'dur', mul: 1.3 }), aw('炉火连锻：火浪威力 +20%，施放时另得一层护盾', { k: 'power', mul: 1.2 }, { k: 'guard', shield: 0.8 })],
      }),
      wing: form('magmole', 'wing', {
        kind: 'jet', name: '喷岩·掘地囊', desc: '背后两只岩浆喷口，不是用来飞的，是用来往下钻的。', stats: { move: 0.04, stamina: 0.08, harvest: 0.06 },
        passive: { desc: '闪避时蹬碎脚下土石，开垦并敲打 2 米内的地面与碎岩（每 2 秒一次）。', procs: [{ on: 'dash', icd: 2, desc: '蹬土', ops: [{ op: 'nova', at: 'self', radius: 2, shape: 'rock', payload: hit(0.25, { world: { mine: 1, till: 1 } }) }] }] },
        skill: { name: '千里鼹道', desc: '在脚下与瞄准处（至多 24 米）各掘一口熔洞，14 秒内两洞相通，友方可任意穿梭；洞口掘开时喷出岩浆，掀翻周围敌人。', life: '最省脚力的捷径：矿洞与家门之间、崖上与崖下、河的两岸，一条鼹道直接打通，队友背着矿石也能走。',
          element: 'rock', tags: ['move', 'area', 'terrain', 'life'], cd: 14, cost: 24, anim: 'smash',
          ops: [
            { op: 'special', id: 'portal', at: 'aim', range: 24, dur: 14 },
            { op: 'nova', at: 'self', radius: 3, shape: 'rock', payload: hit(1.5, { lift: 1.5, world: { mine: 2, heat: 1 } }) },
            { op: 'nova', at: 'aim', range: 24, delay: 0.3, radius: 3.6, shape: 'rock', payload: hit(2.2, { lift: 2.2, status: [st('burn', 4, 1)], world: { mine: 3, heat: 1 } }) },
            { op: 'proj', at: 'aim', range: 24, delay: 0.35, pattern: 'ring', count: 7, speed: 10, gravity: 14, radius: 0.45, dist: 8, shape: 'rock', payload: hit(0.4, { world: { mine: 1 } }) },
          ] },
        awaken: [aw('鼹道通得更久更远', { k: 'dur', mul: 1.4 }, { k: 'range', mul: 1.2 }), aw('洞口积着熔浆：掘开处留下 5 秒火池', { k: 'trail', element: 'fire', dur: 5, power: 0.3 })],
      }),
      relic: form('magmole', 'relic', {
        kind: 'mask', name: '地心·鼹王盔', desc: '额前镶着一枚赤铜钻头的旧面盔，戴上便能听见矿石在地底说话。', stats: { harvest: 0.1, luck: 0.05, hp: 0.04 },
        passive: { desc: '采尽一处矿脉时，一成五几率震出 16 米内的矿脉与宝物方位。', procs: [{ on: 'harvest', chance: 0.15, icd: 8, desc: '听矿', ops: [{ op: 'special', id: 'scan', at: 'self', radius: 16, dur: 8 }] }] },
        skill: { name: '地心钻', desc: '一头扎进地底疾行 2.4 秒，不可被选中，头顶之敌不断被地动所伤；破土而出时熔岩喷涌，掀飞并震晕周围敌人，八块熔石四散砸落。', life: '下潜前先感应 24 米内的矿脉；钻行所过之处，矿石层层剥落、田土一律翻松，出土一爆抵得上四五记石镐。',
          element: 'fire', tags: ['move', 'zone', 'area', 'control', 'life'], cd: 13, cost: 28, anim: 'spin',
          ops: [
            { op: 'special', id: 'scan', at: 'self', radius: 24, dur: 8 },
            { op: 'zone', at: 'self', follow: true, radius: 2.5, dur: 2.4, tick: 0.3, shape: 'rock', payload: hit(0.2, { gauge: 0.3, status: [st('slow', 1)], world: { mine: 2, till: 1 } }) },
            { op: 'special', id: 'burrow', at: 'self', dur: 2.4, ops: [
              { op: 'nova', at: 'self', radius: 4.6, shape: 'fireball', payload: hit(2.7, { lift: 2.5, status: [st('stun', 0.8)], world: { mine: 10, heat: 2, till: 1 } }) },
              { op: 'proj', at: 'self', pattern: 'ring', count: 8, speed: 11, gravity: 14, radius: 0.5, dist: 9, shape: 'rock', payload: hit(0.4, { world: { mine: 1.5 } }) },
            ] },
          ] },
        awaken: [aw('地底潜行更久，路径更宽', { k: 'dur', mul: 1.25 }, { k: 'area', mul: 1.15 }), aw('破土后地肺余怒：0.8 秒后再喷一次', { k: 'echo', times: 1, delay: 0.8, power: 0.4 })],
      }),
    },
    rune: { id: 'magmole', name: '爆裂', desc: '幻技命中后炸开，对 2.4 米内敌人再造成 40% 威力。', life: '采矿伐木时余波会一并震凿相邻的矿脉与树木；立于纹柱时，灵枢柱效率 +15%，作用量 +5%。', mods: [{ k: 'blast', radius: 2.4, power: 0.4 }, { k: 'world', mul: 1.05 }] },
    ult: {
      name: '真身·地肺鼹王', desc: '化为钻爪如山的鼹王，左键双钻交错，每一击都让大地翻个身；期间幻技命中必爆，采掘作用翻倍。', dur: 12, stats: { atk: 0.22, def: 0.3, harvest: 0.6 },
      start: [{ op: 'special', id: 'scan', at: 'self', radius: 40, dur: 20 }, { op: 'special', id: 'burrow', at: 'self', dur: 1, ops: [{ op: 'nova', at: 'self', radius: 7, shape: 'fireball', payload: hit(3, { lift: 3, status: [st('stun', 1)], world: { mine: 15, heat: 5, till: 2 } }) }] }],
      basic: [{ op: 'melee', reach: 3.6, angle: 1.3, shape: 'claw', payload: hit(0.65, { gauge: 0.6, status: [st('armorBreak', 3)], world: { mine: 4, till: 1, chop: 1 } }) }, { op: 'nova', at: 'aim', range: 5, delay: 0.18, radius: 2.4, shape: 'rock', payload: hit(0.4, { gauge: 0.5, world: { mine: 2, heat: 0.5 } }) }], basicInterval: 0.58,
      mods: [{ k: 'blast', radius: 2.6, power: 0.35 }, { k: 'world', mul: 2 }],
    },
    attacks: [
      { id: 'drill', name: '钻爪', ops: [{ op: 'melee', reach: 2.4, angle: 1.2, hits: 2, interval: 0.25, shape: 'claw', payload: hit(0.6, { status: [st('armorBreak', 3)] }) }], range: 2.4, cd: 2.4, windup: 0.5, tele: { kind: 'cone', size: 2.4, angle: 1.2, at: 'self' }, weight: 3 },
      { id: 'dig', name: '遁地突袭', ops: [{ op: 'special', id: 'burrow', at: 'self', dur: 1.5, ops: [{ op: 'nova', at: 'self', radius: 3, shape: 'rock', payload: hit(1.4, { lift: 1.5 }) }] }], min: 2, range: 11, cd: 9, windup: 0.5, tele: { kind: 'circle', size: 2, at: 'self' }, weight: 2 },
      { id: 'spit', name: '熔石抛射', ops: [{ op: 'proj', count: 3, spread: 0.7, speed: 11, gravity: 10, radius: 0.4, dist: 13, shape: 'rock', payload: hit(0.65, { status: [st('burn', 3, 1)] }) }], min: 3, range: 11, cd: 5, windup: 0.6, tele: { kind: 'cone', size: 11, angle: 0.8, at: 'self' }, weight: 2 },
    ],
    companion: { role: 'gather', aura: { harvest: 0.08, def: 0.03 }, desc: '走两步便要扎进土里闻一闻，遇到矿脉会自顾自开凿；战斗时从敌人脚下冒头，吓它一跳。' },
    work: { mine: 4, heat: 2, craft: 1 },
    ranch: { product: 'emberore', every: 260, feed: ['mineral', 'meat'], likes: ['obsidian', 'sulfur'] },
    temper: 'timid', active: 'any', capture: { base: 0.31, hint: '惊动它便会遁地。盯住地面隆起的方向，在它破土换气的一瞬以水、冰之术定住。' },
    drops: [{ item: 'emberore', n: [1, 3], chance: 0.8 }, { item: 'obsidian', n: [1, 1], chance: 0.35 }, { item: 'hide', n: [1, 1], chance: 0.5 }, { item: 'meat', n: [1, 2], chance: 0.6 }],
  },

  // ─────────────── 9 沙影蝰 ───────────────
  {
    id: 'sandviper', no: 9, name: '沙影蝰', title: '无声之漏', element: 'rock', family: 'scale', rarity: 2, world: 'ember',
    desc: '半身在沙上，半身是影子，至今没人分得清哪一半会咬人。熔砂界的老商人说：听见沙漏声却没看见沙漏，就别再往前走了。',
    base: { hp: 90, atk: 125, def: 80, spi: 105, spd: 5 },
    body: { plan: 'serpent', size: 0.7, colors: { main: '#d6ac5e', belly: '#fbeac4', accent: '#6b3d74', glow: '#b7f04a', eye: '#d63b3b' }, prop: { head: 1.2, body: 0.95, tail: 1.3 }, features: ['horns:single', 'mark:stripes', 'tail:spike', 'aura:dust'] },
    signature: 'weapon',
    forms: {
      weapon: form('sandviper', 'weapon', {
        kind: 'whip', name: '流沙·缠骨鞭', desc: '节节沙骨串成的软鞭，收在袖里时会自己换个更舒服的姿势盘着。', stats: { atk: 0.06, critDmg: 0.08 },
        passive: { desc: '普攻有三成几率淬毒，令目标中毒 5 秒（每 1 秒一次）。', procs: [{ on: 'basic', chance: 0.3, icd: 1, desc: '鞭梢淬毒', ops: [{ op: 'nova', at: 'target', radius: 1.2, shape: 'fang', payload: hit(0.15, { gauge: 0.3, status: [st('poison', 5, 1)] }) }] }] },
        skill: { name: '流沙缚', desc: '甩鞭勾扯身前敌人，随即在瞄准处旋开 5 秒流沙漩涡，把敌人不断拖向中心，砂砾不时渗下毒液；沙尽时蛇影破沙合噬，咬住群敌 1.5 秒。', life: '漩涡会把散落物卷到中心堆成一处，还把 4.6 米内的硬地搅松成可种的田土。',
          element: 'rock', tags: ['zone', 'control', 'melee', 'life'], cd: 11, cost: 22, anim: 'slash',
          ops: [
            { op: 'melee', reach: 5.5, angle: 1, shape: 'fang', payload: hit(0.6, { knock: -2, world: { reap: 1, chop: 1 } }) },
            { op: 'zone', at: 'aim', range: 12, delay: 0.2, radius: 4.6, dur: 5, tick: 0.5, pull: 0.7, shape: 'sand', payload: hit(0.13, { gauge: 0.35, status: [st('poison', 4, 1, 0.2), st('slow', 0.8)], world: { till: 0.6, gust: 0.4 } }),
              onEnd: [{ op: 'nova', radius: 4.2, shape: 'fang', payload: hit(1.4, { lift: 0.6, status: [st('root', 1.5), st('poison', 4, 1)], world: { till: 1, mine: 2 } }) }] },
          ] },
        awaken: [aw('流沙更深更阔', { k: 'area', mul: 1.2 }, { k: 'dur', mul: 1.15 }), aw('猎物将尽时一口吞没：斩杀 12% 以下残敌', { k: 'execute', v: 0.12 }, { k: 'power', mul: 1.1 })],
      }),
      armor: form('sandviper', 'armor', {
        kind: 'scale', name: '蜕月·砂鳞甲', desc: '一层随时可以丢掉的甲。丢了也不心疼，过一会儿又长出来了。', stats: { def: 0.06, heatRes: 12, crit: 0.03 },
        passive: { desc: '受击时有三成几率咬回去，令攻击者中毒并虚弱 3 秒（每 3 秒一次）。', procs: [{ on: 'hurt', chance: 0.3, icd: 3, desc: '回咬', ops: [{ op: 'nova', at: 'target', radius: 1.2, shape: 'fang', payload: hit(0.35, { status: [st('poison', 5, 1), st('weaken', 3)] }) }] }] },
        skill: { name: '旧鳞淬毒', desc: '拧身蜕去旧鳞，减益随之剥落，蜕下的砂鳞四溅伤敌。新鳞上毒液未干，8 秒内你的每次命中都会溅开一蓬蛇毒，令 2 米内的敌人中毒，层层叠加；每溅一次，新鳞也跟着厚上一分。', life: '旧鳞带走一身暑气，20 秒不惧熔砂烈日；蜕鳞时扬起的沙尘翻松脚边 3 米泥土。淬毒缓慢而不致命，最宜把野兽慢慢磨到肯结契的地步。',
          element: 'rock', tags: ['guard', 'buff', 'area', 'life'], cd: 12, cost: 18, anim: 'spin',
          ops: [
            { op: 'special', id: 'cleanse', at: 'self', radius: 1.5 },
            { op: 'nova', at: 'self', radius: 3, shape: 'sand', payload: hit(1, { status: [st('slow', 1.5)], world: { till: 1.5 } }) },
            { op: 'buff', who: 'self', dur: 8, id: 'sandviper_molt', name: '淬毒新鳞', shield: 0.6, stats: { crit: 0.06 }, procs: [{ on: 'hit', icd: 0.5, desc: '溅毒', ops: [
              { op: 'nova', at: 'target', radius: 2, shape: 'drop', payload: hit(0.16, { gauge: 0.3, status: [st('poison', 5)] }) },
              { op: 'buff', who: 'self', dur: 4, id: 'sandviper_scale', name: '叠鳞', shield: 0.12 },
            ] }] },
            { op: 'buff', who: 'self', dur: 20, id: 'sandviper_cool', name: '蜕暑', status: [st('cool', 20)] },
          ] },
        awaken: [aw('旧鳞化盾：施放时获得护盾', { k: 'guard', shield: 0.9 }), aw('毒液不干：淬毒延长四成，冷却 -10%', { k: 'dur', mul: 1.4 }, { k: 'cdr', mul: 0.9 })],
      }),
      wing: form('sandviper', 'wing', {
        kind: 'fin', name: '潜沙·影鳍披', desc: '背脊上一道暗紫沙鳍，立起来时，连影子都会慢你半步。', stats: { move: 0.07, crit: 0.04 },
        passive: { desc: '闪避后 2 秒内暴击伤害 +25%。', procs: [{ on: 'dash', icd: 1.5, desc: '蛇影', ops: [{ op: 'buff', who: 'self', dur: 2, id: 'sandviper_slither', name: '蛇影', stats: { critDmg: 0.25 } }] }] },
        skill: { name: '热砂疾咬', desc: '伏身化作一线热砂，贴地窜出 9 米，将沿途之敌逐个咬过，毒液入骨；每咬中一敌便亢奋一分，攻势叠增一重，至多五重。落定后血气上涌：5 秒内移速 +30%、暴击率 +15%，各路幻技的冷却流速加快五成。', life: '热血上头的 5 秒里，浇水、采伐、催苗的幻技全都转得飞快；身边 6 米内的工坊也被催促着加紧赶工。窜过的草药与熟穗，顺口就叼下了。',
          element: 'rock', tags: ['move', 'melee', 'buff', 'life'], cd: 11, cost: 20, anim: 'dash',
          ops: [
            { op: 'dash', dir: 'aim', dist: 9, time: 0.3, width: 2, invuln: true, shape: 'sand', payload: hit(1.7, { status: [st('poison', 6, 2)], world: { reap: 1.5, till: 0.5 } }),
              onHit: [{ op: 'buff', who: 'self', dur: 6, id: 'sandviper_frenzy', name: '亢奋', status: [st('might', 6)] }] },
            { op: 'buff', who: 'self', dur: 5, id: 'sandviper_rush', name: '热血', stats: { move: 0.3, crit: 0.15 } },
            { op: 'special', id: 'overclock', at: 'self', dur: 5, power: 0.5, radius: 6 },
          ] },
        awaken: [aw('咬得更深，伤口流血 5 秒，冷却 -15%', { k: 'status', s: st('bleed', 5, 2) }, { k: 'cdr', mul: 0.85 }), aw('专咬七寸：暴击率 +25%，暴伤 +30%', { k: 'crit', rate: 0.25, dmg: 0.3 })],
      }),
      relic: form('sandviper', 'relic', {
        kind: 'hourglass', name: '时砂·蝰瞳漏', desc: '漏中之沙向上流。蝰蛇盘在细颈处，竖瞳一眨，便漏掉一刻光阴。', stats: { spi: 0.05, cdr: 0.04, luck: 0.03 },
        passive: { desc: '施放幻技时有两成几率偷回一刻：3 秒内冷却缩减 +20%（每 6 秒一次）。', procs: [{ on: 'cast', chance: 0.2, icd: 6, desc: '偷时', ops: [{ op: 'buff', who: 'self', dur: 3, id: 'sandviper_time', name: '偷时', stats: { cdr: 0.2 } }] }] },
        skill: { name: '一漏一劫', desc: '倒转沙漏，瞄准处 5.5 米内的敌人与弹幕凝滞 2 秒；时砂簌簌蚀骨，待光阴重新流动，积攒的毒劫一齐发作，重创、破甲并叠上三层剧毒。', life: '时砂里的作物光阴飞逝，2 秒便长去一分钟；被凝滞的飞鸟走兽也逃不脱，正是下契符的好时机。',
          element: 'rock', tags: ['control', 'area', 'zone', 'life'], cd: 18, cost: 34, cast: 0.3, anim: 'cast',
          ops: [
            { op: 'special', id: 'timestop', at: 'aim', range: 13, radius: 5.5, dur: 2 },
            { op: 'zone', at: 'aim', range: 13, radius: 5.5, dur: 2, tick: 0.5, shape: 'sand', payload: hit(0.3, { gauge: 0.3, world: { grow: 15, lure: 0.3 } }) },
            { op: 'nova', at: 'aim', range: 13, delay: 2.05, radius: 5.5, shape: 'clock', payload: hit(3.6, { status: [st('poison', 8, 3), st('armorBreak', 5)], world: { mine: 3 } }) },
          ] },
        awaken: [aw('沙漏更大：范围 +20%', { k: 'area', mul: 1.2 }), aw('毒劫向近旁之敌蔓延两次', { k: 'chain', jumps: 2, power: 0.45 })],
      }),
    },
    rune: { id: 'sandviper', name: '淬毒', desc: '幻技命中令敌人中毒 6 秒（可叠加），并有两成几率使其虚弱 3 秒。', life: '蚀根之毒让采伐、采掘与收割的作用量 +15%，毒性缓缓削去野兽气血，省得下手太重，正好结契；立于纹柱时，灵枢柱效率 +30%，作用量 +15%。', mods: [{ k: 'status', s: st('poison', 6, 2, 1, 0.06) }, { k: 'status', s: st('weaken', 3, 1, 0.2) }, { k: 'world', mul: 1.15 }] },
    ult: {
      name: '真身·吞影沙蟒', desc: '身躯埋进沙海，只露一颗巨首：左键噬咬，毒液四溅；脚下流沙不息，期间幻技命中必中剧毒，且更易斩杀残敌。', dur: 12, stats: { atk: 0.28, critDmg: 0.25, leech: 0.06 },
      start: [{ op: 'zone', at: 'self', follow: true, radius: 6, dur: 12, tick: 0.8, pull: 0.4, shape: 'sand', payload: hit(0.16, { gauge: 0.4, status: [st('slow', 1)], world: { till: 0.5, gust: 0.5 } }) }, { op: 'nova', at: 'self', radius: 7, shape: 'fang', payload: hit(2.6, { knock: -3, status: [st('poison', 8, 3), st('root', 1.5)], world: { mine: 5, till: 2 } }) }],
      basic: [{ op: 'melee', reach: 4.6, angle: 1.1, shape: 'fang', payload: hit(1, { knock: -0.6, status: [st('poison', 5, 1, 1, 0.06)], world: { mine: 2, reap: 1.5, chop: 1.5 } }) }], basicInterval: 0.52,
      mods: [{ k: 'status', s: st('poison', 6, 2, 1, 0.06) }, { k: 'execute', v: 0.08 }],
    },
    attacks: [
      { id: 'bite', name: '毒牙', ops: [{ op: 'dash', dist: 3.5, time: 0.18, width: 0.9, payload: hit(0.95, { status: [st('poison', 5, 1)] }) }], range: 4, cd: 2.4, windup: 0.5, tele: { kind: 'line', size: 4, at: 'self' }, weight: 3 },
      { id: 'quicksand', name: '流沙陷', ops: [{ op: 'zone', at: 'aim', range: 12, radius: 3.2, dur: 4, tick: 0.5, pull: 0.5, shape: 'sand', payload: hit(0.2, { status: [st('slow', 1)] }) }], min: 3, range: 12, cd: 10, windup: 0.9, tele: { kind: 'circle', size: 3.2, at: 'target' }, weight: 2 },
      { id: 'venom', name: '喷毒', ops: [{ op: 'proj', count: 3, spread: 0.35, speed: 15, radius: 0.3, dist: 12, shape: 'drop', payload: hit(0.55, { status: [st('poison', 5, 1)] }) }], range: 10, cd: 4.5, windup: 0.5, tele: { kind: 'cone', size: 10, angle: 0.45, at: 'self' }, weight: 2 },
    ],
    companion: { role: 'assault', aura: { critDmg: 0.1, heatRes: 4 }, desc: '钻在你的影子里随行，只在你命中敌人的那一刻探出头来，补上一口。' },
    work: { guard: 3, mine: 2 },
    ranch: { product: 'venom', every: 240, feed: ['meat', 'fish'], likes: ['egg', 'meat'] },
    temper: 'territorial', active: 'night', capture: { base: 0.3, hint: '正面靠近只会挨咬。等它喷完毒、昂首停顿的片刻绕到背后，或用冰系幻技冻僵它。' },
    drops: [{ item: 'venom', n: [1, 2], chance: 0.9 }, { item: 'scale', n: [1, 2], chance: 0.7 }, { item: 'glasssand', n: [1, 2], chance: 0.4 }],
  },
];
