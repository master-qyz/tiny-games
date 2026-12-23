import type { Rarity, SkillMod, StatMods, TraitDef } from '../types';
/**
 * 特性：stats 在主位 100%、其余位 50% 生效；mods 作用于自身幻技（纹位时折半传给相邻幻技）；work 为驻守工种等级加成。
 * 以 mut_ 开头的是秘境异变，只能由秘境捕获获得，不进入普通随机池。
 */
const t = (id: string, rarity: Rarity, name: string, desc: string, stats?: StatMods, mods?: SkillMod[], work?: number): TraitDef => ({ id, rarity, name, desc, ...(stats && { stats }), ...(mods && { mods }), ...(work && { work }) });
export const TRAITS: TraitDef[] = [
  // ── 战斗 ──
  t('fierce', 1, '烈性', '天生好斗，攻击 +8%，但防御 -4%。', { atk: 0.08, def: -0.04 }),
  t('thickhide', 1, '皮糙肉厚', '生命 +8%，防御 +5%。', { hp: 0.08, def: 0.05 }),
  t('nimble', 1, '身轻如燕', '移动速度 +6%，体力上限 +10%。', { move: 0.06, stamina: 0.1 }),
  t('keeneye', 2, '目光如炬', '幻技暴击率 +10%，暴击伤害 +15%。', undefined, [{ k: 'crit', rate: 0.1, dmg: 0.15 }]),
  t('bloodthirst', 2, '嗜血', '幻技造成伤害的 6% 化为生命。', undefined, [{ k: 'leech', v: 0.06 }]),
  t('heavyhand', 2, '力拔山兮', '幻技威力 +12%，击退更远，但冷却 +6%。', undefined, [{ k: 'power', mul: 1.12 }, { k: 'knock', v: 0.8 }, { k: 'cdr', mul: 1.06 }]),
  t('swiftcast', 2, '疾咒', '幻技冷却 -10%。', undefined, [{ k: 'cdr', mul: 0.9 }]),
  t('ironwill', 2, '铁骨铮铮', '受到伤害 -5%；施放幻技时凝出一层小护盾。', { dmgTaken: -0.05 }, [{ k: 'guard', shield: 0.35 }]),
  t('farreach', 2, '长臂', '幻技射程与距离 +18%。', undefined, [{ k: 'range', mul: 1.18 }]),
  t('broadsoul', 3, '气吞山河', '幻技范围 +18%，每次施放多耗 8% 灵力。', undefined, [{ k: 'area', mul: 1.18 }, { k: 'cost', mul: 1.08 }]),
  t('lasting', 3, '绵长', '幻技持续时间 +22%。', undefined, [{ k: 'dur', mul: 1.22 }]),
  t('elementborn', 3, '元素亲和', '元素反应强度 +20%。', { reaction: 0.2 }),
  t('coldblood', 3, '冷血', '幻技会处决生命低于 8% 的敌人（界主改为双倍伤害）。', undefined, [{ k: 'execute', v: 0.08 }]),
  t('doubleheart', 4, '一心二用', '幻技额外产生 1 份投射物／召唤物／段数，单份威力略降。', undefined, [{ k: 'multi', add: 1 }, { k: 'power', mul: 0.94 }]),
  t('afterglow', 4, '余音绕梁', '幻技 0.6 秒后以 25% 威力自行回响一次。', undefined, [{ k: 'echo', times: 1, delay: 0.6, power: 0.25 }]),
  t('stormheart', 4, '越战越勇', '同一幻技每次施放威力 +5%，最多叠 6 层，久不施放则消散。', undefined, [{ k: 'ramp', per: 0.05, max: 6 }]),
  t('kingborn', 5, '王者之相', '全面板 +6%，幻技威力与范围 +12%。', { hp: 0.06, atk: 0.06, def: 0.06, spi: 0.06 }, [{ k: 'power', mul: 1.12 }, { k: 'area', mul: 1.12 }]),
  // ── 生活 ──
  t('greenpaw', 1, '绿掌', '种植产量 +10%；驻守时工种等级 +1。', { farm: 0.1 }, undefined, 1),
  t('digger', 1, '刨土迷', '采集效率 +12%；驻守时工种等级 +1。', { harvest: 0.12 }, undefined, 1),
  t('diligent', 2, '任劳任怨', '驻守灵枢柱时工种等级 +2，从不抱怨。', undefined, undefined, 2),
  t('craftmind', 2, '巧思', '制作速度 +15%；驻守时工种等级 +1。', { craft: 0.15 }, undefined, 1),
  t('herdsoul', 2, '牧灵', '牧养产出 +15%；驻守时工种等级 +1。', { ranch: 0.15 }, undefined, 1),
  t('charming', 2, '讨喜', '一副人见人爱的模样，捕捉率 +6%；幻技能安抚野兽。', { capture: 0.06 }, [{ k: 'world', mul: 1, add: { lure: 0.4 } }]),
  t('treasurenose', 3, '寻宝鼻', '机缘 +12%；幻技扫过之处，藏物自显。', { luck: 0.12 }, [{ k: 'world', mul: 1, add: { reveal: 0.8 } }]),
  t('worldly', 3, '人间烟火', '幻技的采集、灌溉、催熟等生活作用 +45%。', undefined, [{ k: 'world', mul: 1.45 }], 1),
  t('dewblessed', 3, '甘露体', '幻技命中之处额外洒下灵露，浇水并催熟作物。', { farm: 0.05 }, [{ k: 'world', mul: 1, add: { water: 0.3, grow: 12 } }]),
  t('homebuilder', 3, '筑巢天性', '幻技命中建筑时会修补破损；制作速度 +8%。', { craft: 0.08 }, [{ k: 'world', mul: 1, add: { mend: 1.5 } }]),
  t('masterwork', 4, '天工之手', '驻守时工种等级 +3；制作速度与采集效率 +10%。', { craft: 0.1, harvest: 0.1 }, undefined, 3),
  // ── 成长与灵纹 ──
  t('quicklearner', 1, '悟性佳', '同行所得经验 +8%。', { xp: 0.08 }),
  t('deepwell', 2, '灵泉', '灵力上限 +12%，灵力回复 +10%。', { sp: 0.12, spRegen: 0.1 }),
  t('thrifty', 2, '细水长流', '幻技灵力消耗 -15%。', undefined, [{ k: 'cost', mul: 0.85 }]),
  t('trueheart', 3, '赤子之心', '真身充能 +15%，治疗效果 +10%。', { ultGain: 0.15, healing: 0.1 }),
  t('packleader', 3, '领头者', '随行灵兽强度 +15%。', { companion: 0.15 }),
  t('runesage', 4, '通纹', '在纹位上时，传出的灵纹效果 +25%。'),
  t('runevein', 3, '纹脉清晰', '在纹位上时，传出的灵纹效果 +12%；灵力上限 +5%。', { sp: 0.05 }),
  // ── 怪癖 ──
  t('glutton', 1, '贪吃', '总觉得没吃饱：生命 +12%，移动速度 -4%。', { hp: 0.12, move: -0.04 }),
  t('sleepyhead', 1, '瞌睡虫', '每秒回复 0.3% 生命，但幻技冷却 +5%。', { regen: 0.003 }, [{ k: 'cdr', mul: 1.05 }]),
  t('coward', 1, '胆小鬼', '跑得飞快：移动速度 +10%，攻击 -5%；施放幻技后加速。', { move: 0.1, atk: -0.05 }, [{ k: 'haste', dur: 2, v: 0.15 }]),
  t('nightowl', 2, '夜猫子', '影属性伤害 +10%，光抗性 -5%；闭着眼也能找到宝贝。', { dmg_shadow: 0.1, res_light: -0.05, luck: 0.04 }),
  t('warmblood', 2, '小火炉', '抱着它就不冷：耐寒 +10 度，焰抗性 +8%。', { coldRes: 10, res_fire: 0.08 }),
  t('coolbelly', 2, '冰肚皮', '炎夏恩物：耐热 +10 度，冰抗性 +8%。', { heatRes: 10, res_ice: 0.08 }),
  t('drama', 2, '戏精', '每次施放幻技都要来个分身助兴：分身 6 秒，威力 18%。', undefined, [{ k: 'clone', power: 0.18, dur: 6 }]),
  t('messy', 2, '丢三落四', '施放幻技时总会掉下点什么——1 枚触发式灵符，威力 30%。', undefined, [{ k: 'mine', count: 1, power: 0.3 }]),
  t('contrarian', 3, '反骨', '偏要反着来：幻技同时向身后施放，威力 25%。', undefined, [{ k: 'mirror', power: 0.25 }]),
  t('gambler', 3, '赌徒', '15% 概率返还幻技的冷却与灵力，但威力 -5%。', undefined, [{ k: 'refund', chance: 0.15 }, { k: 'power', mul: 0.95 }]),
  // ── 秘境异变 ──
  t('mut_twin', 4, '双生', '体内蜷着另一只自己：幻技由双生影同步施放（45% 威力），投射物／段数 +1。', { hp: -0.05 }, [{ k: 'clone', power: 0.45, dur: 5 }, { k: 'multi', add: 1 }]),
  t('mut_giant', 4, '巨化', '骨节暴长，影子遮住半条墓道：幻技范围 +45%、威力 +20%、击退更远，冷却 +15%。', { hp: 0.15, move: -0.04 }, [{ k: 'area', mul: 1.45 }, { k: 'power', mul: 1.2 }, { k: 'knock', v: 1.5 }, { k: 'cdr', mul: 1.15 }]),
  t('mut_lightless', 4, '噬光', '周身三尺无光：幻技灌注影元素，命中致盲并汲取生命。', { dmg_shadow: 0.12, res_light: -0.1 }, [{ k: 'infuse', element: 'shadow', gauge: 1 }, { k: 'status', s: { id: 'blind', dur: 2, chance: 0.35 } }, { k: 'leech', v: 0.08 }]),
  t('mut_fission', 4, '裂变', '血肉不稳，触物即散：幻技命中后分裂出 3 枚碎片，再引发一次小爆。', undefined, [{ k: 'split', count: 3, power: 0.32 }, { k: 'blast', radius: 1.8, power: 0.25 }]),
  t('mut_inverse', 5, '逆元素', '五行倒错：幻技每次施放轮换一种元素，反应强度 +25%。', { reaction: 0.25 }, [{ k: 'prism' }]),
  t('mut_frenzy', 4, '狂血', '以血为薪：幻技消耗 6% 生命，威力 +60%，并汲取生命。', { atk: 0.08, def: -0.08 }, [{ k: 'overcharge', mul: 1.6, hpCost: 0.06 }, { k: 'leech', v: 0.06 }]),
  t('mut_starmarrow', 5, '星髓', '骨髓凝成星砂：幻技命中引落 3 颗坠星，生活作用 +30% 并带来光照。', { luck: 0.08 }, [{ k: 'skyfall', count: 3, power: 0.4 }, { k: 'world', mul: 1.3, add: { light: 1 } }]),
  t('mut_phase', 4, '虚化', '身形时隐时现：幻技穿透 +4、自行寻敌，受到伤害 -6%。', { dmgTaken: -0.06 }, [{ k: 'pierce', add: 4 }, { k: 'homing', v: 3 }, { k: 'range', mul: 1.2 }]),
  t('mut_greed', 3, '贪财', '瞳孔化作铜钱：机缘 +25%、采集效率 +15%；击杀与采尽时迸出磁吸，把四周掉落尽数卷来。', { luck: 0.25, harvest: 0.15 }, [{ k: 'proc', proc: { on: 'kill', chance: 1, icd: 1, desc: '击杀时吸来 10 米内的掉落物', ops: [{ op: 'special', id: 'magnet', at: 'origin', radius: 10, dur: 0.6, power: 0.3, shape: 'coin' }] } }, { k: 'proc', proc: { on: 'harvest', chance: 0.35, icd: 0.6, desc: '采集时 35% 概率追加一次点石成金的敲击', ops: [{ op: 'nova', at: 'origin', radius: 2.2, shape: 'coin', payload: { power: 0.3, gauge: 0, world: { chop: 1.5, mine: 1.5, reap: 1.5 } } }] } }], 1),
  t('mut_perpetual', 5, '永动', '心跳从不停歇：幻技冷却 -25%，28% 概率返还冷却与灵力，持续时间 -10%。', { spRegen: 0.1 }, [{ k: 'cdr', mul: 0.75 }, { k: 'refund', chance: 0.28 }, { k: 'dur', mul: 0.9 }], 2),
  t('mut_hollow', 4, '空腔', '胸口是一处小小的归墟：幻技命中点生出引力，把敌人、掉落一并拖入。', undefined, [{ k: 'gravity', radius: 4.5, force: 1.2 }, { k: 'area', mul: 1.1 }]),
  t('mut_chorus', 4, '群鸣', '喉中藏着一整支合唱：幻技回响 2 次，每次 28% 威力。', undefined, [{ k: 'echo', times: 2, delay: 0.45, power: 0.28 }]),
  t('mut_rooted', 3, '生根', '足下生出须根：施放处留下图腾，持续代你施放幻技；驻守时工种等级 +2。', { move: -0.03, hp: 0.06 }, [{ k: 'totem', dur: 7, interval: 2.2, power: 0.22 }], 2),
];
export const isMutation = (id: string) => id.startsWith('mut_');
/** 可随机/遗传的普通特性池 与 秘境异变池（按 rarity 反比加权即可） */
export const NORMAL_TRAITS = TRAITS.filter(x => !isMutation(x.id));
export const MUTATIONS = TRAITS.filter(x => isMutation(x.id));
/** 纹位专用特性：传出灵纹的增幅 */
export const RUNE_AMP: Record<string, number> = { runesage: 0.25, runevein: 0.12 };
