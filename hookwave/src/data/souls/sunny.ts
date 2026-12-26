// 青螺湾鱼魄。立意是「把这条鱼的本事借给你」：距离、滞空、分身小鱼。
// 强度按 BUDGET.soul 估：三阶约合每秒 0.1 伤，一二阶为其四成与七成；带条件的可上浮到 1.6 倍。
import type { BotHint, Hooks, Passive, StatMods, FightCtx } from '../../sim/fight/api';
import type { SchoolId, SpeciesId } from '../../core/types';
import { broken, every, fighting, fresh, hpf, icd, inRed, isTech, moving, taut, telling, v } from '../schools/_kit';

/** 三档数值 */
export type L3 = readonly [number, number, number];
/** 鱼魄构造。text(lv, 三阶) 里第二参在三阶时原样返回，否则为空串，规则变化都写在那里 */
export const soul = (id: SpeciesId, name: string, on: keyof Hooks, verb: string, to: SchoolId | 'any', text: (lv: number, three: (s: string) => string) => string, hooks: Hooks, o: { mods?: (lv: number) => StatMods; great?: boolean; bot?: BotHint } = {}): Passive => ({
  id: 'soul:' + id, name, max: 3, sig: { on, verb, for: to }, ...(o.great ? { tags: ['great'] } : {}), desc: (lv) => text(lv, (s) => (lv >= 3 ? s : '')), ...(o.mods ? { mods: o.mods } : {}), ...(o.bot ? { bot: o.bot } : {}), hooks,
});
/** 不许碰的弦伤：自己花的、欠下的 */
export const payable = (src: string) => src !== 'cost' && src !== 'debt';
/** 玩家身上能洗掉的负面 */
export const AILS = ['heat', 'snarl', 'ice', 'weed', 'numb'];
export const cleanse = (c: FightCtx) => { for (const a of AILS) if (c.buffStacks(a)) c.unbuff(a); };
/** 顿竿类魄只认绷着弦的顿；破势时也算 */
export const biting = (c: FightCtx) => taut(c) || broken(c);
/** 必定破势：正翻着时先记账，等它翻过身来再结 */
export const forceBreak = (c: FightCtx, src: string) => { if (broken(c)) { c.mem.owe = 1; return; } c.mem.owe = 0; c.posture(999, src); };
export const settle = (c: FightCtx, src: string) => { if (c.mem.owe && c.s.phase === 'fight') forceBreak(c, src); };


const cloak = (c: FightCtx, lv: number) => { c.interrupt('cancel'); c.buff('soul.reefsquid', '墨遁', v(lv, [5, 6, 7])); c.unhook(-20); c.fx('ink.field', 1); };
const cannon = (c: FightCtx, lv: number) => { c.damage(v(lv, [0.7, 1, 1.2]), 'soul:triggerfish', { tags: ['soul', 'gadget'] }); if (!broken(c)) c.posture(3, 'soul:triggerfish'); c.fx('iron.beam', 0.8); };

export const SOULS_SUNNY: Record<SpeciesId, Passive> = {
  sardine: soul('sardine', '分银', 'strike', 'shoal', 'volt', (lv, t) => `绷着弦顿竿时，分出两条银影跟着扑上去，各咬伤 ${v(lv, [0.09, 0.12, 0.15])}（连打会打折）。${t('银影会攒着：每顿够 12 次，它们替你挡下一次失手的弦伤。')}`, {
    strike(c, _e, lv) {
      if (!biting(c)) return; const d = v(lv, [0.09, 0.12, 0.15]) * fresh(c);
      for (let i = 0; i < 2; i++) c.after(0.12 + 0.13 * i, (k) => { k.damage(d, 'soul:sardine', { tags: ['soul', 'shoal'] }); });
      c.fx('spirit.trail', 0.5); if (lv >= 3) c.mem.g = Math.min(12, (c.mem.g ?? 0) + 1);
    },
    modHurt(c, d, lv) { if (lv >= 3 && d.src === 'miss' && (c.mem.g ?? 0) >= 12) { d.amount = 0; c.mem.g = 0; c.mem.show = 1; } },
    tick(c) { if (c.mem.show) { c.mem.show = 0; c.fx('spirit.shield', 1); } },
  }, { bot: { strikeEvery: 2.2 } }),
  clownfish: soul('clownfish', '守家', 'start', 'summon', 'crew', (lv, t) => `开场和每次接环时，来一条小丑鱼守船 ${v(lv, [25, 35, 45])} 秒，替你挡小伤。${t('它在的时候，谁来冲船它就迎上去顶谁：那一招算你化解，每 20 秒一次。')}`, {
    start(c, lv) { c.summon({ sp: 'clownfish', dur: v(lv, [25, 35, 45]), lv: v(lv, [2, 4, 6]) }); },
    chain(c, _e, lv) { c.summon({ sp: 'clownfish', dur: v(lv, [25, 35, 45]), lv: v(lv, [2, 4, 6]) }); },
    move(c, m, lv) {
      if (lv < 3 || m.tech !== 'chase' || !c.s.companions.some((x) => x.sp === 'clownfish') || !icd(c, 'cd', 20)) return;
      const id = m.id; c.after(m.tell * 0.7, (k) => { if (telling(k)?.id === id && k.interrupt('counter', 'good')) k.fx('spirit.burst', 1); });
    },
  }),
  flyingfish: soul('flyingfish', '乘浪', 'jump', 'glide', 'drift', (lv, t) => `收线快 ${v(lv, [4, 6, 8])}%。鱼一离水，船就借着浪滑过去，拉近 ${v(lv, [3, 4.5, 6])} 米。${t('它在空中的时候，弦怎么拽都崩不了。')}`, {
    jump(c, lv) { c.pull(v(lv, [3, 4.5, 6])); c.boat({ thrust: 0.8 }); c.fx('wind.trail', 0.8); },
    modTension: (c, t, lv) => (lv >= 3 && c.s.fish.y > 0 ? Math.min(t, 0.95) : t),
  }, { mods: (lv) => ({ reel: { mul: 1 + v(lv, [0.04, 0.06, 0.08]) } }) }),
  seahorse: soul('seahorse', '醉步', 'tick', 'drunk', 'any', (lv, t) => `张力在正区里每累计 ${v(lv, [4, 3.2, 2.5])} 秒，鱼就醉 1 层，脚下一软掉架势 ${v(lv, [3.3, 4.4, 5.7])}，你的判定窗口跟着变宽。${t('醉满 5 层，它会自己绊一跤：正要出的那招作废，酒全醒。')}`, {
    tick(c, dt, lv) {
      if (c.s.phase !== 'fight') return;
      if (c.s.line.zone === 'sweet' && every(c, 'w', dt, v(lv, [4, 3.2, 2.5]))) { c.status('drunk', 1); c.posture(v(lv, [3.3, 4.4, 5.7]), 'soul:seahorse'); }
      if (lv >= 3 && telling(c) && c.stacks('drunk') >= 5 && c.interrupt('cancel')) { c.consume('drunk'); c.fx('water.ring', 1); }
    },
  }),
  pufferfish: soul('pufferfish', '带刺', 'fail', 'thorns', 'heavy', (lv, t) => `失手时你也鼓成个刺球，扎它一身：架势 ${v(lv, [7, 10, 13])}、流血 ${v(lv, [3, 4, 5])} 层。${t('气还没消的 6 秒里再拆中一招，能把刚才丢的弦韧讨回一半。')}`, {
    fail(c, _e, lv) { c.posture(v(lv, [7, 10, 13]), 'soul:pufferfish'); c.status('bleed', v(lv, [3, 4, 5])); c.mem.till = c.s.t + 6; c.fx('blood.burst', 0.7); },
    modHurt(c, d) { if (d.src === 'miss') c.mem.lost = d.amount; },
    counter(c, _e, lv) { if (lv >= 3 && c.s.t < (c.mem.till ?? -1) && (c.mem.lost ?? 0) > 0) { c.heal(Math.min(12, c.mem.lost! * 0.5)); c.mem.lost = 0; c.mem.till = -1; } },
  }),
  reefsquid: soul('reefsquid', '遁墨', 'low', 'cloak', 'any', (lv, t) => `弦韧头一回跌破三成时，喷一团墨脱身：打断它正出的招，松掉的钩子咬回去，${v(lv, [5, 6, 7])} 秒内弦伤减半。${t('每进一段新斗志，墨囊重新装满，又能再遁一次。')}`, {
    low(c, lv) { cloak(c, lv); },
    stage(c, _e, lv) { if (lv >= 3) c.mem.bag = 1; },
    tick(c, _dt, lv) { if (c.mem.bag && fighting(c) && hpf(c) < 0.3 && !c.buffStacks('soul.reefsquid')) { c.mem.bag = 0; cloak(c, lv); } },
    modHurt(c, d) { if (payable(d.src) && c.buffStacks('soul.reefsquid')) d.amount *= 0.5; },
  }),
  grouper: soul('grouper', '石缝', 'tick', 'burrow', 'rig', (lv, t) => `它往底下扎、或赖在缝里时，你每秒给它画 1 层标记；它一出来就炸，按赖了几秒算，每秒伤 ${v(lv, [0.44, 0.62, 0.81])}、架势 3.7。${t('你也能逼它进洞：没出招时压低竿放线，满 1 秒它就去找石缝，每 18 秒一次。')}`, {
    tick(c, dt, lv) {
      const inside = c.buffStacks('burrowed') > 0 || isTech(moving(c), 'hoist', 'pluck');
      if (inside) { c.mem.sec = Math.min(8, (c.mem.sec ?? 0) + dt); if (every(c, 'h', dt, 1)) c.status('mark', 1); }
      else if ((c.mem.sec ?? 0) > 0) { const n = c.mem.sec!; c.mem.sec = 0; if (n > 0.6 && fighting(c)) { c.damage(n * v(lv, [0.44, 0.62, 0.81]), 'soul:grouper', { tags: ['soul'] }); if (!broken(c)) c.posture(n * 3.7, 'soul:grouper'); c.fx('gold.shatter', n / 4); } }
      if (lv < 3 || c.s.phase !== 'fight' || moving(c) || !(c.input.give && c.input.lean[1] <= -0.6)) { c.mem.p = 0; return; }
      c.mem.p = (c.mem.p ?? 0) + dt; if (c.mem.p >= 1 && icd(c, 'cd', 18)) { c.mem.p = 0; c.provoke('burrow'); c.fx('gold.mark', 1); }
    },
  }),
  mackerel: soul('mackerel', '冰鲜', 'break', 'chill', 'frost', (lv, t) => `鱼一翻白就上冰：寒 ${v(lv, [3, 4, 5])} 层，伤 ${v(lv, [1.2, 2, 2.8])}。${t('等它翻过身来，头 1.5 秒还是冻着的，出不了招。')}`, {
    break(c, lv) { c.status('chill', v(lv, [3, 4, 5])); c.damage(v(lv, [1.2, 2, 2.8]), 'soul:mackerel', { tags: ['soul', 'cold'] }); c.fx('ice.field', 0.8); },
    breakEnd(c, lv) { if (lv >= 3) c.status('freeze', 1, 1.5); },
  }),
  triggerfish: soul('triggerfish', '上膛', 'counter', 'reload', 'rig', (lv, t) => `每拆中 ${v(lv, [4, 4, 3])} 招，给机关装填一次；没带机关，就自己轰它一炮：伤 ${v(lv, [2.5, 3.6, 4.3])}、架势 3。${t('在满区里顿竿会当场走火，多轰一炮，每 9 秒一次。')}`, {
    counter(c, _e, lv) { c.mem.n = (c.mem.n ?? 0) + 1; if (c.mem.n < v(lv, [4, 4, 3])) return; c.mem.n = 0; if (c.charge('gadget', 1) <= 0) cannon(c, lv); else c.fx('iron.mark', 0.6); },
    strike(c, _e, lv) { if (lv >= 3 && inRed(c) && icd(c, 'cd', 9)) cannon(c, lv); },
  }),
  trumpetfish: soul('trumpetfish', '遗歌', 'note', 'refrain', 'remix', (lv, t) => `连着三个音各不相同，骨缝里就有一声应和：伤 ${v(lv, [0.18, 0.27, 0.36])}、劲 1。${t('应和七声，那头鲸会自己唱起来：鱼停下来听，手上的招作废，再伤 0.5。')}`, {
    note(c, n, lv) {
      const a = c.mem.a ?? -1, b = c.mem.b ?? -1; c.mem.a = b; c.mem.b = n; if (!fighting(c) || a < 0 || b < 0 || a === b || b === n || a === n) return;
      c.mem.a = c.mem.b = -1; c.damage(v(lv, [0.18, 0.27, 0.36]), 'soul:trumpetfish', { tags: ['soul', 'music'] }); c.jin(1); c.fx('sound.ring', 0.4);
      if (lv < 3) return; c.mem.k = (c.mem.k ?? 0) + 1; if (c.mem.k >= 7) { c.mem.k = 0; c.interrupt('cancel'); c.damage(0.5, 'soul:trumpetfish', { tags: ['soul', 'music'] }); c.fx('sound.field', 1); }
    },
  }),
  mahi: soul('mahi', '换彩', 'jump', 'color', 'any', (lv, t) => `鱼每次离水或翻白，你的弦换一种颜色：绿，弦韧 +${v(lv, [7.2, 11, 14])}；蓝，窗口宽一成二；金，伤害 +${v(lv, [12, 15, 18])}%；银，劲 +${v(lv, [6, 8, 10])}。蓝与金各留 6 秒。${t('四种颜色集齐，它必定破势，每 45 秒一次。')}`, (() => {
    const turn = (c: FightCtx, lv: number) => {
      const i = c.mem.i ?? 0; c.mem.i = (i + 1) % 4;
      if (i === 0) c.heal(v(lv, [7.2, 11, 14])); else if (i === 1) c.buff('soul.guitou1', '蓝彩', 6, { mods: { window: { mul: 1.12 } } });
      else if (i === 2) c.buff('soul.guitou2', '金彩', 6, { mods: { power: { mul: 1 + v(lv, [0.12, 0.15, 0.18]) } } }); else c.jin(v(lv, [6, 8, 10]));
      c.fx(['wood.trail', 'water.trail', 'gold.trail', 'spirit.trail'][i]!, 1);
      if (i === 3 && lv >= 3 && icd(c, 'cd', 45)) forceBreak(c, 'soul:mahi');
    };
    return { jump: turn, break: turn, tick: (c: FightCtx) => settle(c, 'soul:mahi') };
  })()),
  moray: soul('moray', '二道牙', 'strike', 'rebite', 'volt', (lv, t) => `绷着弦顿竿，半秒后喉咙里那副牙再咬一口：伤 ${v(lv, [0.15, 0.22, 0.3])}、架势 ${v(lv, [2, 2.8, 3.5])}（连打会打折）。${t('第二口咬住就不松：缚 1 层，拖回 1 米，每 8 秒一次。')}`, {
    strike(c, _e, lv) {
      if (!biting(c)) return; const f = fresh(c);
      c.after(0.5, (k) => { if (!fighting(k)) return; k.damage(v(lv, [0.15, 0.22, 0.3]) * f, 'soul:moray', { tags: ['soul'] }); if (!broken(k)) k.posture(v(lv, [2, 2.8, 3.5]) * f, 'soul:moray'); k.fx('blood.mark', 0.4); if (lv >= 3 && icd(k, 'cd', 8)) { k.status('snare', 1); k.pull(1); } });
    },
  }, { bot: { strikeEvery: 2.2 } }),
  yellowfin: soul('yellowfin', '千里', 'tick', 'distance', 'flow', (lv, t) => `鱼往外跑的路都给它记着，最多 ${v(lv, [20, 25, 30])} 米；往回收时每收 6 米，伤 ${v(lv, [0.68, 1, 1.3])}。${t('记满的那一刻它岔了气：手上的招作废，虚 3 层，每 15 秒一次。')}`, {
    tick(c, _dt, lv) {
      const D = c.s.line.dist, d = D - (c.mem.d ?? D), cap = v(lv, [20, 25, 30]); c.mem.d = D; if (!fighting(c) || Math.abs(d) > 30) return;
      if (d > 0) { const was = c.mem.far ?? 0; c.mem.far = Math.min(cap, was + d); if (lv >= 3 && was < cap && c.mem.far >= cap && icd(c, 'cd', 15)) { c.interrupt('cancel'); c.status('weak', 3); c.fx('wind.shatter', 1); } }
      else if (d < 0 && (c.mem.far ?? 0) > 0) { const k = Math.min(-d, c.mem.far!); c.mem.far! -= k; c.mem.back = (c.mem.back ?? 0) + k; while (c.mem.back! >= 6) { c.mem.back! -= 6; c.damage(v(lv, [0.68, 1, 1.3]), 'soul:yellowfin', { tags: ['soul', 'water'] }); c.fx('water.trail', 0.5); } }
    },
    chain(c) { c.mem.d = c.s.line.dist; },
  }),
  eagleray: soul('eagleray', '掀浪', 'splash', 'slam', 'drift', (lv, t) => `鱼落水时海面替你拍它一巴掌：架势 ${v(lv, [13, 18, 22])}，浪把船推近 ${v(lv, [1.5, 2.5, 3.5])} 米。${t('它没出招又浮在 3 米以内时，抬着竿一顿，能把它整条掀出水面，每 12 秒一次。')}`, {
    splash(c, lv) { if (!broken(c)) c.posture(v(lv, [13, 18, 22]), 'soul:eagleray'); c.pull(v(lv, [1.5, 2.5, 3.5])); c.fx('water.burst', 1); },
    strike(c, _e, lv) { if (lv >= 3 && c.s.phase === 'fight' && !moving(c) && c.s.fish.y > -3 && c.input.lean[1] >= 0.5 && icd(c, 'cd', 12)) { c.provoke('leap'); c.fx('water.beam', 0.8); } },
  }),
  mako: soul('mako', '血路', 'break', 'bleed', 'heavy', (lv, t) => `鱼翻白时撕开一道口子：流血 ${v(lv, [4, 6, 8])} 层，弦绷满时流得加倍。${t('只要它还流着血，满区就不磨你的弦。')}`, {
    break(c, lv) { c.status('bleed', v(lv, [4, 6, 8])); c.fx('blood.burst', 1); },
    modHurt(c, d, lv) { if (lv >= 3 && d.src === 'red' && c.stacks('bleed') > 0) d.amount = 0; },
  }),
  whaleshark: soul('whaleshark', '大口', 'zone', 'filter', 'any', (lv, t) => `弦从紧处落回柔区时，张嘴滤一口：劲 +${v(lv, [2, 3, 4])}，脱钩 -${v(lv, [5, 6, 8])}，每 3.5 秒一次。${t('滤满 5 口，嘴边会漏出一条沙丁，替你咬 12 秒。')}`, {
    zone(c, e, lv) {
      if (e.to !== 'loose' || e.from === 'slack' || !fighting(c) || !icd(c, 'cd', 3.5)) return;
      c.jin(v(lv, [2, 3, 4])); c.unhook(-v(lv, [5, 6, 8])); c.fx('water.ring', 0.5); if (lv < 3) return;
      c.mem.n = (c.mem.n ?? 0) + 1; if (c.mem.n >= 5) { c.mem.n = 0; c.summon({ sp: 'sardine', dur: 12, lv: 4, ghost: true }); }
    },
  }),
  gulliver: soul('gulliver', '腹中船', 'modHurt', 'swallow', 'heavy', (lv, t) => `弦伤先吞下 ${v(lv, [25, 32, 40])}% 到肚子里，最多存 25 点。鱼翻白时，连本带利吐回去：每点伤 0.25。${t('肚子撑满，当场吐出一条旧船砸下去：伤 4.9，必定破势。')}`, {
    modHurt(c, d, lv) { if (!payable(d.src)) return; const k = Math.min(25 - (c.mem.belly ?? 0), d.amount * v(lv, [0.25, 0.32, 0.4])); if (k <= 0) return; d.amount -= k; c.mem.belly = (c.mem.belly ?? 0) + k; },
    tick(c, _dt, lv) {
      const b = c.mem.belly ?? 0; const shown = c.res('soul.gulliver', { name: '吞下', max: 25, color: '#6b8a72' }); if (Math.abs(shown - b) >= 1 || (b === 0 && shown > 0)) c.addRes('soul.gulliver', b - shown);
      if (lv >= 3 && b >= 24.9 && c.s.phase === 'fight') { c.mem.belly = 0; c.damage(4.9, 'soul:gulliver', { tags: ['soul'] }); c.fx('wood.shatter', 2); c.time(0.5, 0.6); forceBreak(c, 'soul:gulliver'); }
    },
    break(c) { const b = c.mem.belly ?? 0; if (b < 1) return; c.mem.belly = 0; c.damage(b * 0.25, 'soul:gulliver', { tags: ['soul'] }); c.fx('water.burst', 0.4 + b / 15); },
  }, { great: true }),
};
