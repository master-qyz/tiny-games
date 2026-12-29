# 灵兽书写范例（质量基准：每个形态都要像这样有画面、有机制、有生活用途；鼓励写得比它更有个性）
```ts
{
  id: 'leafox', no: 2, name: '青叶狐', title: '千叶之刃', element: 'wood', family: 'beast', rarity: 2, world: 'verdant',
  desc: '尾巴是一整片会呼吸的新叶。追猎时叶脉绷直，锋利得能裁开晨雾。',
  base: { hp: 85, atk: 125, def: 80, spi: 110, spd: 5.4 },
  body: { plan: 'quad', size: 0.9, colors: { main: '#6fae4a', belly: '#f3efd2', accent: '#2f6b32', glow: '#c8ff7a', eye: '#ffcf4a' }, prop: { legs: 1.1, tail: 1.5, ears: 1.2 }, features: ['ears:fox', 'tail:leaf', 'mane:leaf', 'mark:stripes'] },
  signature: 'weapon',
  forms: {
    weapon: form('leafox', 'weapon', {
      kind: 'sword', name: '青脉·裁雾剑', desc: '狐尾展成一柄薄如叶脉的长剑，挥动时剑身会落叶。', stats: { crit: 0.06, harvest: 0.1 },
      skill: { name: '叶刃千旋', desc: '六片叶刃绕身飞旋切割近敌，2.2 秒后朝瞄准方向齐射，每片命中附着木元素。', life: '叶刃环绕时会削断身边的灌木与小树；齐射可隔空伐木、割草药。',
        element: 'wood', tags: ['proj', 'melee'], cd: 8, cost: 18, anim: 'spin',
        ops: [{ op: 'orbit', count: 6, radius: 2.2, dur: 2.2, speed: 7, shape: 'leaf', payload: hit(0.35, { world: { chop: 1, reap: 1 } }), release: [{ op: 'proj', count: 6, spread: 0.5, speed: 26, radius: 0.35, dist: 24, pierce: 1, shape: 'leaf', payload: hit(0.6, { world: { chop: 1.5, reap: 1 } }) }] }] },
      awaken: [aw('叶刃 +2', { k: 'multi', add: 2 }), aw('叶刃命中后回旋', { k: 'boomerang' }, { k: 'power', mul: 1.15 })],
    }),
    wing: form('leafox', 'wing', { kind: 'leaf', name: '…', /* 例：化作漫天飞叶瞬移 9m，原地留下叶影诱饵；落点长出藤蔓平台 */ }),
    relic: form('leafox', 'relic', { kind: 'flute', /* 例：叶笛——引诱野兽(lure)+催熟，笛声所及敌人迷惘(charm) */ }),
    armor: form('leafox', 'armor', { kind: 'bark', /* 例：荆叶披甲——护盾，受击时朝攻击者射叶刃 */ }),
  },
  rune: { id: 'leafox', name: '多重', desc: '幻技额外产生 2 份投射物/召唤物/段数（单份威力略降）。', life: '浇灌、采掘、收割类幻技多作用 2 处；灵枢柱并行目标 +2。', mods: [{ k: 'multi', add: 2 }, { k: 'power', mul: 0.88 }] },
  // 变身：领头时放 start；stats 各给一部分（几成见 MORPH.share）；mods 只加在它自己那一位
  ult: { name: '万叶齐鸣', desc: '……变身期间它的幻技投射物 +1、威力 +15%。', stats: { atk: 0.3, move: 0.25, crit: 0.1 }, start: [/* 开场一击 */], mods: [{ k: 'multi', add: 1 }, { k: 'power', mul: 1.15 }] },
  attacks: [ /* 2~3 个 AI 招式：近身 + 远程/特色，带预警 */ ],
  companion: { role: 'assault', aura: { crit: 0.05 }, desc: '随行时优先扑向你正在攻击的目标，暴击时追加叶刃。' },
  work: { chop: 3, reap: 2 },
  ranch: { product: 'fiber', every: 240, feed: ['meat', 'fruit'], likes: ['berry', 'meat'] },
  temper: 'neutral', active: 'any', capture: { base: 0.32, hint: '投喂灵莓能让它放下戒心；背后接近不易惊动。' },
  drops: [{ item: 'fiber', n: [1, 3], chance: 1 }, { item: 'hide', n: [1, 1], chance: 0.4 }],
}
```
## 书写要点
- op 语义见 `src/shared/types.ts`。默认作用点：melee/nova/orbit/buff/launch/dash 以施法者为心（nova 用 `at:'aim'` 可投放到瞄准点）；proj 从施法者射向瞄准点；zone/trap/summon/wall/platform/special 默认 `at:'aim'` 且受 `range` 限制（默认 12m）；onHit/onEnd/release 内默认以命中点/结束点为心(`at:'origin'`)。
- 同一只灵兽四个形态的机制要明显不同（例如 投射 / 位移 / 领域召唤 / 反制增益），并能在被任意灵纹修饰时仍然好玩。
- 多用组合（dash→onEnd nova、zone→onEnd 爆、buff+procs、summon ops、special ops），少用"单纯一个圆形伤害"。
- 生活用途必须真实生效：有投射/范围命中即会对资源点/作物/设施/掉落触发 payload.world；平台、升空、诱捕、显隐、天气、播种、复原资源点等用对应 op/special。
- AI attacks 的数值以怪物攻击力为基数，普通招式 power 0.8~1.6，Boss 重击 1.8~2.8；要有 windup 与 tele，给玩家反应时间。Boss 至少 5 招、含 2 招 phase≥2，机制鲜明（召唤、地形、追踪弹幕、全场技+安全区）。
