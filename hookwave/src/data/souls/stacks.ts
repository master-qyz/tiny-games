// 千屿鱼魄：缠缚与节拍。江湖里的鱼不跟人拼力气，它们绕着你走，等你自己乱了拍子。
import type { FightCtx, Hooks, Passive } from '../../sim/fight/api';
import type { SpeciesId, Tech } from '../../core/types';
import { powerAt } from '../../sim/fight/api';
import { broken, every, fighting, fresh, has, icd, moving, stamLeft, telling, v } from '../schools/_kit';
import { biting, cleanse, forceBreak, payable, settle, soul } from './sunny';

const TANGLE: Tech[] = ['oppose', 'arc', 'unwind', 'pluck', 'pump'];
/** 撞客：一头顶上去，三阶时把它顶出火气来 */
const bump = (c: FightCtx, n: number, lv: number) => {
  c.posture(v(lv, [8, 11, 14]) * n, 'soul:sweetfish'); c.fx('water.burst', 0.6 + 0.3 * n);
  if (lv >= 3) c.after(0.8, (k) => { if (k.s.phase === 'fight' && !moving(k)) { k.mem.grudge = 1; k.provoke('charge'); } });
};
const dirBit = (x: number, y: number) => (Math.hypot(x, y) < 0.6 ? 0 : Math.abs(x) > Math.abs(y) ? (x > 0 ? 4 : 1) : y > 0 ? 2 : 8);

export const SOULS_STACKS: Record<SpeciesId, Passive> = {
  glassfish: soul('glassfish', '穿针', 'note', 'stitch', 'remix', (lv, t) => `收一下、放一下，换一次手算缝一针。缝满 ${v(lv, [6, 5, 5])} 针打个结：缚 1 层，伤 ${v(lv, [0.6, 0.85, 1.1])}。${t('缚满 3 层时线头一抽：伤 2.1，拉近 4 米，缚也不松，每 12 秒一次。')}`, {
    note(c, n, lv) {
      if (n > 1 || !fighting(c)) return; if ((c.mem.last ?? 0) === n + 1) return; c.mem.last = n + 1; c.mem.n = (c.mem.n ?? 0) + 1; if (c.mem.n < v(lv, [6, 5, 5])) return;
      c.mem.n = 0; c.status('snare', 1); c.damage(v(lv, [0.6, 0.85, 1.1]), 'soul:glassfish', { tags: ['soul'] }); c.fx('spirit.chain', 0.6);
      if (lv >= 3 && c.stacks('snare') >= 3 && icd(c, 'cd', 12)) { c.damage(2.1, 'soul:glassfish', { tags: ['soul'] }); c.pull(4); c.fx('spirit.beam', 1); }
    },
  }),
  confettijelly: soul('confettijelly', '不争', 'note', 'chill', 'frost', (lv, t) => `什么都不按，记一个羽音时，水凉一分：寒 ${v(lv, [1, 1, 2])} 层，弦韧 +${v(lv, [2.1, 3.1, 4.2])}。${t('它一冻住，水里就开一朵花：弦韧 +4，钩子重新咬牢。')}`, {
    note(c, n, lv) { if (n !== 4 || !fighting(c)) return; c.status('chill', v(lv, [1, 1, 2])); c.heal(v(lv, [2.1, 3.1, 4.2])); c.fx('ice.ring', 0.3); },
    frozen(c, lv) { if (lv < 3) return; c.heal(4); c.unhook(-100); c.fx('ice.shatter', 1); },
  }),
  mudskipper: soul('mudskipper', '上岸', 'splash', 'cooldown', 'any', (lv, t) => `鱼每次落水，技能冷却都少 ${v(lv, [1.2, 1.6, 2])} 秒；它浮在 4 米以内时，每 3 秒也算落一回。${t('落水后 4 秒内放的头一个技能，还你四成劲。')}`, (() => {
    const hop = (c: FightCtx, lv: number) => { c.cooldown('all', v(lv, [1.2, 1.6, 2])); c.mem.hop = c.s.t + 4; c.fx('water.ring', 0.4); };
    return {
      splash: hop,
      tick(c, dt, lv) { if (c.s.phase === 'fight' && c.s.fish.y > -4 && c.s.fish.y <= 0) { if (every(c, 's', dt, 3)) hop(c, lv); } else c.mem.s = 0; },
      skill(c, e, lv) { if (lv < 3 || c.s.t > (c.mem.hop ?? -1)) return; c.mem.hop = -1; const a = [...c.loadout.actives, ...(c.loadout.ult ? [c.loadout.ult] : [])].find((x) => x.def.id === e.id); if (a && a.def.cost > 0) { const n = a.def.cost * 0.4; c.after(0.05, (k) => k.jin(n)); } },
    } satisfies Hooks;
  })()),
  sweetfish: soul('sweetfish', '友钓', 'chain', 'rival', 'crew', (lv, t) => `鱼一上钩，先被你养的香鱼撞一头：架势 ${v(lv, [8, 11, 14])}。接环时撞得更狠，每多一环多撞一份，最多三份。${t('挨了撞的都记仇，头一招必来冲船；你拆中这一下，再赏它架势 18。')}`, {
    hooked(c, e, lv) { if (e.grade !== 'miss') bump(c, 1, lv); },
    chain(c, e, lv) { bump(c, Math.min(3, 1 + e.n), lv); },
    counter(c, e, lv) { if (lv < 3 || !c.mem.grudge) return; c.mem.grudge = 0; if (e.tech === 'chase') { c.posture(18, 'soul:sweetfish'); c.fx('water.shatter', 1); } },
    fail(c) { c.mem.grudge = 0; },
  }),
  lilyperch: soul('lilyperch', '采莲', 'tick', 'compass', 'remix', (lv, t) => `竿子把左、上、右、下都指过一遍，就采到一朵：伤 ${v(lv, [1.3, 2, 2.5])}，劲 +${v(lv, [3, 4, 5])}，每 6 秒最多一朵。${t('采到的那一刻它若正要出招，那一招直接算你化解，每 14 秒一次。')}`, {
    tick(c, _dt, lv) {
      if (!fighting(c)) return; const [x, y] = c.input.lean, b = dirBit(x, y); if (b) c.mem.b = (c.mem.b ?? 0) | b; if (c.mem.b !== 15 || !icd(c, 'cd', 6)) return;
      c.mem.b = 0; c.damage(v(lv, [1.3, 2, 2.5]), 'soul:lilyperch', { tags: ['soul', 'music'] }); c.jin(v(lv, [3, 4, 5])); c.fx('wood.ring', 0.8);
      if (lv >= 3 && telling(c) && icd(c, 'cd2', 14)) c.interrupt('counter', 'good');
    },
  }),
  peacockbass: soul('peacockbass', '桃花水', 'judge', 'ambush', 'any', (lv, t) => `手法字没出现就先摆对了架子，拆中时架势 +${v(lv, [21, 31, 42])}，劲 +${v(lv, [3, 4, 5])}。${t('连着两回先机，它就被你看穿了：下一招刚起手便作废。')}`, {
    judge(c, e, lv) {
      if (e.grade === 'miss' || !e.m.early) { c.mem.k = 0; return; }
      c.posture(v(lv, [21, 31, 42]), 'soul:peacockbass'); c.jin(v(lv, [3, 4, 5])); c.fx('spirit.mark', 0.6); c.mem.k = (c.mem.k ?? 0) + 1; if (lv >= 3 && c.mem.k >= 2) { c.mem.k = 0; c.mem.see = 1; }
    },
    move(c, m, lv) { if (lv < 3 || !c.mem.see) return; c.mem.see = 0; const id = m.id; c.after(0.2, (k) => { if (telling(k)?.id === id && k.interrupt('cancel')) k.fx('spirit.shatter', 0.8); }); },
  }),
  snapturtle: soul('snapturtle', '不松口', 'modHurt', 'cap', 'any', (lv, t) => `一次超过 ${v(lv, [14, 12, 10])} 点的弦伤，只让它打进来 ${v(lv, [14, 12, 10])} 点，每 12 秒一次。${t('挡完就咬住不放：5 秒内绝不脱钩，每秒还往回拖 0.8 米。')}`, {
    modHurt(c, d, lv) { const cap = v(lv, [14, 12, 10]); if (!payable(d.src) || d.amount <= cap || !icd(c, 'cd', 12)) return; d.amount = cap; c.mem.bite = c.s.t + 5; c.mem.show = 1; },
    tick(c, dt, lv) { if (c.mem.show) { c.mem.show = 0; c.fx('wood.shield', 1); } if (lv < 3 || c.s.t > (c.mem.bite ?? -1)) return; if (every(c, 'u', dt, 0.25)) c.unhook(-10); if (every(c, 'p', dt, 1)) c.pull(0.8); },
  }),
  snook: soul('snook', '不服', 'strike', 'uplift', 'volt', (lv, t) => `抬着竿顿（竿头过半高、弦绷着），力气往上走：伤 ${v(lv, [0.31, 0.41, 0.5])}、架势 ${v(lv, [2.5, 3.5, 4.5])}（连打会打折）。${t('它正往底下扎时来这么一顿，那一招当场作废，每 12 秒一次。')}`, {
    strike(c, _e, lv) {
      if (!biting(c) || c.input.lean[1] < 0.5) return; const f = fresh(c); c.damage(v(lv, [0.31, 0.41, 0.5]) * f, 'soul:snook', { tags: ['soul'] }); if (!broken(c)) c.posture(v(lv, [2.5, 3.5, 4.5]) * f, 'soul:snook');
      if (lv >= 3 && has(moving(c), 'deep') && icd(c, 'cd', 12)) { c.interrupt('cancel'); c.fx('water.beam', 1); }
    },
  }, { bot: { strikeEvery: 2.2 } }),
  stripedbass: soul('stripedbass', '洗鳃', 'tick', 'rinse', 'flow', (lv, t) => `脱钩涨到 ${v(lv, [24, 20, 16])} 时洗一次鳃：脱钩清零，身上的烫、绞、冰、草、麻一并洗掉，每 ${v(lv, [14, 12, 10])} 秒一次。${t('甩掉多少还它多少：每 10 点脱钩变成架势 7.5。')}`, {
    tick(c, _dt, lv) { const h = c.s.line.hook; if (!fighting(c) || h < v(lv, [24, 20, 16]) || !icd(c, 'cd', v(lv, [14, 12, 10]))) return; c.unhook(-h); cleanse(c); c.fx('water.ring', 1); if (lv >= 3 && !broken(c)) c.posture(h * 0.75, 'soul:stripedbass'); },
  }),
  hurdlemullet: soul('hurdlemullet', '龙门', 'counter', 'gate', 'any', (lv, t) => `一连拆中 ${v(lv, [5, 4, 4])} 招不失手，就跃过一道门：伤害 +${v(lv, [18, 22, 25])}%，持续 8 秒。${t('过门的那一刻，所有技能的冷却也一起跃过去，立刻能用。')}`, {
    counter(c, _e, lv) { c.mem.n = (c.mem.n ?? 0) + 1; if (c.mem.n < v(lv, [5, 4, 4])) return; c.mem.n = 0; c.buff('soul.hurdlemullet', '跃门', 8, { mods: { power: { mul: 1 + v(lv, [0.18, 0.22, 0.25]) } } }); c.fx('gold.beam', 1); if (lv >= 3) c.cooldown('all', 60); },
    fail(c) { c.mem.n = 0; },
  }),
  marbleeel: soul('marbleeel', '缠身', 'counter', 'snare', 'flow', (lv, t) => `拆中横切、绕缠、赖着不走的招（逆、引、绕、挑、抽），反过来缠它：缚 1 层，${v(lv, [5, 6, 7])} 秒，架势 ${v(lv, [9, 13, 16])}，拉近 ${v(lv, [0.5, 1, 1.5])} 米。${t('缚满 3 层便绞：伤 4.3、架势 29，缚就此解开。')}`, {
    counter(c, e, lv) {
      if (!TANGLE.includes(e.tech)) return; c.status('snare', 1, v(lv, [5, 6, 7])); c.pull(v(lv, [0.5, 1, 1.5])); if (!broken(c)) c.posture(v(lv, [9, 13, 16]), 'soul:marbleeel'); c.fx('water.chain', 0.6);
      if (lv >= 3 && c.stacks('snare') >= 3) { c.consume('snare'); c.damage(4.3, 'soul:marbleeel', { tags: ['soul'] }); if (!broken(c)) c.posture(29, 'soul:marbleeel'); c.fx('water.shatter', 1); }
    },
  }),
  grandpacat: soul('grandpacat', '搅局', 'companion', 'stir', 'crew', (lv, t) => `役鱼每出手 ${v(lv, [6, 5, 4])} 次，老鲶在底下搅一回，全体再上一轮。没带役鱼，它就自己上，每 ${v(lv, [9, 8, 7])} 秒咬伤 ${v(lv, [1.4, 1.9, 2.2])}。${t('一搅局，正主也坐不住：没出招就被赶着出一招，这一招你的窗口宽三成，每 14 秒一次。')}`, (() => {
    const stir = (c: FightCtx, lv: number) => { c.fx('water.field', 0.6); if (lv >= 3 && c.s.phase === 'fight' && !moving(c) && icd(c, 'cd', 14)) { c.buff('soul.grandpacat', '搅浑', 5, { mods: { window: { mul: 1.3 } } }); c.provoke(); } };
    return {
      companion(c, _e, lv) { c.mem.n = (c.mem.n ?? 0) + 1; if (c.mem.n < v(lv, [6, 5, 4])) return; c.mem.n = 0; c.order('all', 'bite'); stir(c, lv); },
      tick(c, dt, lv) { if (!fighting(c) || c.s.companions.length) return; if (every(c, 's', dt, v(lv, [9, 8, 7]))) { c.damage(v(lv, [1.4, 1.9, 2.2]), 'soul:grandpacat', { tags: ['soul'] }); stir(c, lv); } },
    } satisfies Hooks;
  })()),
  alligatorgar: soul('alligatorgar', '穷追', 'modDamage', 'execute', 'heavy', (lv, t) => `它精力剩不到 ${v(lv, [35, 40, 45])}% 时，你越追越凶：伤害 +${v(lv, [12, 15, 16])}%。${t('只剩 7% 时，一口咬断最后那点力气。海主和天物太大，咬不动。')}`, {
    modDamage(c, d, lv) { if (stamLeft(c) < v(lv, [0.35, 0.4, 0.45])) d.inc += v(lv, [0.12, 0.15, 0.16]); },
    tick(c, _dt, lv) { if (lv < 3 || !fighting(c) || c.s.fish.inst.tier >= 9 || stamLeft(c) > 0.07 || c.s.fish.stamina <= 0 || !icd(c, 'cd', 5)) return; c.damage((c.s.fish.stamina / powerAt(c.loadout.gear)) * 1.05, 'soul:alligatorgar', { tags: ['soul'], raw: true }); c.fx('blood.shatter', 1); },
  }),
  leafray: soul('leafray', '铺叶', 'break', 'net', 'rig', (lv, t) => `鱼翻白时铺开一片荷叶盖住它，${v(lv, [5, 6, 7])} 秒内每秒伤 ${v(lv, [0.18, 0.26, 0.33])}，钩子也咬得更牢。${t('荷叶收起时替机关装填一次，再留下 2 层缚。')}`, {
    break(c, lv) {
      const f = c.s.fish, d = v(lv, [0.18, 0.26, 0.33]);
      c.prop('net', v(lv, [5, 6, 7]), { x: f.x, y: f.y, z: f.z }, 1, { follow: 'fish', every: 1, pulse: (k) => { k.damage(d, 'soul:leafray', { tags: ['soul', 'gadget'] }); k.unhook(-4); }, end: (k) => { if (lv >= 3) { k.charge('gadget', 1); k.status('snare', 2); } } }); c.fx('wood.field', 1);
    },
  }),
  ziplineeel: soul('ziplineeel', '弯节', 'modTension', 'bend', 'drift', (lv, t) => `张力冲破满弦时，竿像竹子先弯 ${v(lv, [0.8, 1.1, 1.4])} 秒，这段里崩不了；弹回来抽它一记：架势 ${v(lv, [6, 8, 10])}。每 9 秒弯一次。${t('这一弹把船也送出去：顺势冲向它，拉近 4 米。')}`, {
    modTension(c, t, lv) { const now = c.s.t; if (now < (c.mem.till ?? -1)) return Math.min(t, 0.99); if (t <= 1 || !fighting(c) || !icd(c, 'cd', 9)) return t; c.mem.till = now + v(lv, [0.8, 1.1, 1.4]); c.mem.bent = 1; return 0.99; },
    tick(c, _dt, lv) { if (!c.mem.bent || c.s.t < (c.mem.till ?? 0)) return; c.mem.bent = 0; if (!fighting(c)) return; if (!broken(c)) c.posture(v(lv, [6, 8, 10]), 'soul:ziplineeel'); c.fx('wood.beam', 1); if (lv >= 3) { c.boat({ thrust: 1.6 }); c.pull(4); } },
  }),
  paddlefish: soul('paddlefish', '绝响', 'stage', 'elegy', 'remix', (lv, t) => `鱼每进一段新斗志，远处有谁应一声：弦韧 +${v(lv, [10, 15, 21])}，劲 +${v(lv, [6, 8, 10])}，身上的负面都散了。${t('弦要断的那一刻，它替你应最后一声：弦韧回到 15。这一场，此后再也听不见它。')}`, {
    stage(c, e, lv) { if (e.stage < 2 || c.mem.gone) return; c.heal(v(lv, [10, 15, 21]), true); c.jin(v(lv, [6, 8, 10])); cleanse(c); c.fx('sound.ring', 1); },
    snap(c, lv) { if (lv < 3 || c.mem.gone) return false; c.mem.gone = 1; c.heal(15, true); c.time(0.35, 1.4); c.fx('sound.shatter', 2); return true; },
  }),
  fogmachine: soul('fogmachine', '雾里', 'move', 'fog', 'any', (lv, t) => `雾从弦上漫出去。你每亲手拆中 ${v(lv, [4, 3, 2])} 招，它下一招必定扑进雾里打空，算你化解。${t('打空的这一招算你完美拆中，雾散时它还要愣一下，醉 2 层。')}`, {
    move(c, m, lv) {
      if ((c.mem.n ?? 0) < v(lv, [4, 3, 2])) return; c.mem.n = 0; const id = m.id; c.fx('ink.field', 1.2);
      c.after(m.tell * 0.75, (k) => { if (telling(k)?.id !== id) return; if (k.interrupt('counter', lv >= 3 ? 'perfect' : 'good') && lv >= 3) k.status('drunk', 2); k.fx('water.field', 1); });
    },
    judge(c, e) { if (e.grade !== 'miss' && e.via !== 'gadget' && e.via !== 'song') c.mem.n = (c.mem.n ?? 0) + 1; },
  }, { great: true }),
  mossback: soul('mossback', '背岛', 'tick', 'island', 'drift', (lv, t) => `你船底也长了一座岛，谁都拖不快你。它每往外挣 ${v(lv, [12, 11, 10])} 米，岛就沉一沉：架势 ${v(lv, [5, 7, 9])}，缚 1 层。${t('沉满 10 回，岛翻一次身：必定破势，把它拽回 15 米。')}`, {
    tick(c, dt, lv) {
      settle(c, 'soul:mossback'); const D = c.s.line.dist, d = D - (c.mem.d ?? D); c.mem.d = D; if (!fighting(c)) return;
      if (c.s.boat.towed && every(c, 'k', dt, 0.4)) c.boat({ anchor: 0.6 }); if (every(c, 'g', dt, 6)) c.fx('wood.ring', 0.4); if (d <= 0 || d > 30) return;
      c.mem.far = (c.mem.far ?? 0) + d; if (c.mem.far < v(lv, [12, 11, 10])) return; c.mem.far = 0; if (!broken(c)) c.posture(v(lv, [5, 7, 9]), 'soul:mossback'); c.status('snare', 1); c.fx('wood.burst', 0.8);
      if (lv < 3) return; c.mem.n = (c.mem.n ?? 0) + 1; if (c.mem.n >= 10) { c.mem.n = 0; c.time(0.4, 0.8); c.pull(15); c.fx('wood.shatter', 3); forceBreak(c, 'soul:mossback'); }
    },
    chain(c) { c.mem.d = c.s.line.dist; },
  }, { great: true }),
};
