// 赤礁鱼魄：灼，以及以伤换力。赤礁的本事都要先挨烫。
import type { Passive, StatusId } from '../../sim/fight/api';
import type { SpeciesId } from '../../core/types';
import { broken, every, fighting, fresh, hpf, icd, inRed, isTech, moving, slotOf, stamLeft, v, whole } from '../schools/_kit';
import { biting, forceBreak, settle, soul } from './sunny';

const FLOCK = { name: '炭雀', max: 5, color: '#d8622a' };

export const SOULS_EMBER: Record<SpeciesId, Passive> = {
  cinderfly: soul('cinderfly', '添炭', 'counter', 'flock', 'crew', (lv, t) => `每拆中一招，飞来一只炭雀，最多五只，每 2.5 秒一齐啄一轮，每只伤 ${v(lv, [0.14, 0.2, 0.25])}。失手就全惊散。${t('五只齐了还能再拆中一招，它们便一头扎进去：灼 4 层、伤 1.7，扎完照旧飞着。')}`, {
    counter(c, _e, lv) { const n = c.res('soul.cinderfly', FLOCK); if (n >= 5) { if (lv >= 3 && icd(c, 'cd', 6)) { c.status('burn', 4); c.damage(1.7, 'soul:cinderfly', { tags: ['soul', 'heat', 'shoal'] }); c.fx('fire.burst', 1); } return; } c.addRes('soul.cinderfly', 1); c.fx('fire.trail', 0.4); },
    fail(c) { const n = c.res('soul.cinderfly', FLOCK); if (n > 0) { c.addRes('soul.cinderfly', -n); c.fx('fire.shatter', 0.5); } },
    tick(c, dt, lv) { if (!fighting(c)) return; const n = c.res('soul.cinderfly', FLOCK); if (n > 0 && every(c, 'p', dt, 2.5)) c.damage(n * v(lv, [0.14, 0.2, 0.25]), 'soul:cinderfly', { tags: ['soul', 'shoal'] }); },
  }),
  saltshiner: soul('saltshiner', '撒盐', 'counter', 'salt', 'any', (lv, t) => `拆中时往伤口上撒一把盐：它身上每有一种状态，伤 ${v(lv, [0.65, 0.86, 1.1])}；一种都没有，就架势 ${v(lv, [7.2, 11, 14])}。${t('盐能腌东西：它身上的每种状态各添 1 层，时辰从头算起。冻除外。')}`, {
    counter(c, _e, lv) {
      const on = [...new Set(c.s.fish.statuses.filter((x) => x.stacks > 0).map((x) => x.id))] as StatusId[];
      if (!on.length) { if (!broken(c)) c.posture(v(lv, [7.2, 11, 14]), 'soul:saltshiner'); return; }
      c.damage(on.length * v(lv, [0.65, 0.86, 1.1]), 'soul:saltshiner', { tags: ['soul'] }); c.fx('ice.shatter', 0.5); if (lv >= 3) for (const id of on) if (id !== 'freeze') c.status(id, 1);
    },
  }),
  ironsnail: soul('ironsnail', '淬火', 'zone', 'quench', 'frost', (lv, t) => `弦从满区退下来，嗤地淬一次火：寒 ${v(lv, [2, 3, 4])} 层、伤 ${v(lv, [0.52, 0.73, 0.94])}，弦韧 +${v(lv, [6.5, 9.9, 13])}，每 3 秒一次。${t('淬够 4 回，弦成了钢：下一次失手不伤弦。')}`, {
    zone(c, e, lv) { if ((e.from !== 'red' && e.from !== 'over') || e.to === 'red' || e.to === 'over' || !fighting(c) || !icd(c, 'cd', 3)) return; c.status('chill', v(lv, [2, 3, 4])); c.damage(v(lv, [0.52, 0.73, 0.94]), 'soul:ironsnail', { tags: ['soul', 'ice'] }); c.heal(v(lv, [6.5, 9.9, 13])); c.fx('iron.ring', 0.7); if (lv >= 3) { c.mem.n = Math.min(4, (c.mem.n ?? 0) + 1); if (c.mem.n === 4) c.fx('iron.shield', 1); } },
    modHurt(c, d, lv) { if (lv >= 3 && d.src === 'miss' && (c.mem.n ?? 0) >= 4) { d.amount = 0; c.mem.n = 0; } },
  }),
  lionfish: soul('lionfish', '吹气', 'note', 'jet', 'flow', (lv, t) => `放线记下商音时，朝它脸上吹口水：架势 ${v(lv, [4.4, 6.6, 8.5])}，每 1.2 秒一次。${t('连吹三口再收线，它正好呛着：伤 1.6，拉近 2 米。')}`, {
    note(c, n, lv) {
      if (!fighting(c)) return; if (n === 1) { if (!icd(c, 'cd', 1.2)) return; if (!broken(c)) c.posture(v(lv, [4.4, 6.6, 8.5]), 'soul:lionfish'); c.mem.j = Math.min(3, (c.mem.j ?? 0) + 1); c.fx('water.beam', 0.4); return; }
      if (n === 0) { if (lv >= 3 && (c.mem.j ?? 0) >= 3) { c.damage(1.6, 'soul:lionfish', { tags: ['soul', 'water'] }); c.pull(2); c.fx('water.burst', 0.8); } c.mem.j = 0; }
    },
  }),
  stonefish: soul('stonefish', '装石头', 'strike', 'dormant', 'any', (lv, t) => `不收不放地绷满 1 秒，你就成了块石头；这之后头一次顿竿格外狠：架势 ${v(lv, [13, 20, 25])}，虚 1 层。${t('石头不怕打：装着的时候失手，弦伤只算一半。')}`, {
    tick(c, dt) { if (!fighting(c) || c.input.reel || c.input.give) c.mem.q = 0; else c.mem.q = (c.mem.q ?? 0) + dt; },
    strike(c, _e, lv) { const q = c.mem.q ?? 0; c.mem.q = 0; if (q < 1 || !biting(c)) return; if (!broken(c)) c.posture(v(lv, [13, 20, 25]), 'soul:stonefish'); else c.damage(v(lv, [0.3, 0.45, 0.6]), 'soul:stonefish', { tags: ['soul'] }); c.status('weak', 1); c.fx('iron.burst', 0.7); },
    modHurt(c, d, lv) { if (lv >= 3 && d.src === 'miss' && (c.mem.q ?? 0) >= 1) d.amount *= 0.5; },
  }),
  redsnapper: soul('redsnapper', '三叩', 'strike', 'knock', 'remix', (lv, t) => `绷着弦顿竿，每第三下是大礼：伤 ${v(lv, [0.13, 0.18, 0.23])}，脱钩 -5。${t('这一下叩出回声，连着补三个徵音，另加架势 1.5。')}`, {
    strike(c, _e, lv) {
      if (!biting(c) || fresh(c) < 0.6) return; c.mem.n = (c.mem.n ?? 0) + 1; if (c.mem.n < 3) return; c.mem.n = 0; c.damage(v(lv, [0.13, 0.18, 0.23]), 'soul:redsnapper', { tags: ['soul', 'music'] }); c.unhook(-5); c.fx('sound.burst', 0.8);
      if (lv >= 3) { if (!broken(c)) c.posture(1.5, 'soul:redsnapper'); if (icd(c, 'cd', 7)) for (let i = 1; i <= 3; i++) c.after(0.3 * i, (k) => k.note(3)); }
    },
  }, { bot: { strikeEvery: 2.2 } }),
  hotskipjack: soul('hotskipjack', '过冰', 'break', 'sear', 'frost', (lv, t) => `鱼翻白时先燎一下皮：灼 ${v(lv, [3, 4, 6])} 层；它翻过身来，火灭，过一道冰水：寒 ${v(lv, [2, 3, 4])} 层。${t('还没烧完的灼会在冰里炸开，每层伤 0.9。')}`, {
    break(c, lv) { c.status('burn', v(lv, [3, 4, 6])); c.fx('fire.burst', 0.9); },
    breakEnd(c, lv) { const n = c.consume('burn'); if (lv >= 3 && n > 0) c.damage(n * 0.9, 'soul:hotskipjack', { tags: ['soul', 'heat', 'cold'] }); c.status('chill', v(lv, [2, 3, 4])); c.fx('ice.burst', 0.8); },
  }),
  scorchoctopus: soul('scorchoctopus', '落笔', 'skill', 'mark', 'rig', (lv, t) => `每使一次技能或机关，在它身上甩一笔焦墨：标记 1 层，架势 ${v(lv, [1, 1.7, 2.4])}。${t('第五笔最得意，画完立刻能再画：这个技能冷却清空，机关则补回一次。')}`, {
    skill(c, e, lv) {
      if (!fighting(c)) return; const id = e.id; c.after(0.05, (k) => k.status('mark', 1)); if (!broken(c)) c.posture(v(lv, [1, 1.7, 2.4]), 'soul:scorchoctopus'); c.fx('ink.mark', 0.6); if (lv < 3) return;
      c.mem.n = (c.mem.n ?? 0) + 1; if (c.mem.n < 5) return; c.mem.n = 0; c.after(0.05, (k) => { const i = slotOf(k, id); if (i < 0) return; if (k.loadout.actives[i]!.def.perFight) k.charge(i, 1); else k.cooldown(i, 60); k.fx('ink.ring', 1); });
    },
  }),
  sunsetdiscus: soul('sunsetdiscus', '吹玻璃', 'tick', 'blow', 'flow', (lv, t) => `放线是吸气，收线是吹气：放满 0.8 秒再收，吹出一口烫的，伤 ${v(lv, [0.77, 1.1, 1.5])}。${t('吹满五口，凝成一只玻璃泡罩住弦，替你碎一次，碎片回扎它，伤 1.4。')}`, {
    tick(c, dt, lv) {
      if (!fighting(c)) return; if (c.mem.pop) { c.mem.pop = 0; c.damage(1.4, 'soul:sunsetdiscus', { tags: ['soul', 'heat'] }); c.fx('fire.shatter', 1.2); }
      if (c.input.give) { c.mem.air = Math.min(1.2, (c.mem.air ?? 0) + dt); return; } if (!c.input.reel) return; const a = c.mem.air ?? 0; c.mem.air = 0; if (a < 0.8) return;
      c.damage(v(lv, [0.77, 1.1, 1.5]), 'soul:sunsetdiscus', { tags: ['soul', 'heat'] }); c.fx('fire.ring', 0.6); if (lv < 3 || c.mem.glass) return; c.mem.n = (c.mem.n ?? 0) + 1; if (c.mem.n >= 5) { c.mem.n = 0; c.mem.glass = 1; c.fx('fire.shield', 1); }
    },
    modHurt(c, d, lv) { if (lv >= 3 && c.mem.glass && (d.src === 'miss' || d.src === 'crash')) { d.amount = 0; c.mem.glass = 0; c.mem.pop = 1; } },
  }),
  heaterray: soul('heaterray', '抱炉', 'low', 'hearth', 'any', (lv, t) => `弦韧头一回跌破三成时，怀里的炉子烧起来：${v(lv, [8, 10, 12])} 秒内每秒弦韧 +1，烫弦烫不着你。${t('炉火没熄时每拆中一招，往它身上拨一把炭：灼 3 层，炉火再续 1.5 秒。')}`, {
    low(c, lv) { c.buff('soul.heaterray', '抱炉', v(lv, [8, 10, 12])); c.mem.till = c.s.t + v(lv, [8, 10, 12]); c.fx('fire.shield', 1.2); },
    tick(c, dt) { if (c.s.t >= (c.mem.till ?? -1)) return; if (c.buffStacks('heat')) c.unbuff('heat'); if (every(c, 'h', dt, 1)) c.heal(1); },
    counter(c, _e, lv) { if (lv < 3 || c.s.t >= (c.mem.till ?? -1)) return; c.status('burn', 3); c.mem.till! += 1.5; c.buff('soul.heaterray', '抱炉', c.mem.till! - c.s.t); c.fx('fire.burst', 0.7); },
  }),
  fuseeel: soul('fuseeel', '接引线', 'judge', 'fuse', 'rig', (lv, t) => `它每出一招，你就点一根引线。拆中，炸它：伤 ${v(lv, [0.59, 0.79, 0.94])}；失手，炸你：弦韧 -2。${t('一连拆中，引线越接越长，每接一根威力 +40%，接到第三根顺手给机关装填一次，再从头接。')}`, {
    judge(c, e, lv) {
      if (e.grade === 'miss') { c.mem.n = 0; c.hurt(2, 'cost'); c.fx('fire.burst', 0.5); return; }
      const n = lv >= 3 ? c.mem.n ?? 0 : 0; c.damage(v(lv, [0.59, 0.79, 0.94]) * (1 + 0.4 * n), 'soul:fuseeel', { tags: ['soul', 'heat', 'gadget'] }); c.fx('fire.chain', 0.5 + 0.3 * n);
      if (lv < 3) return; if (n >= 2) { c.mem.n = 0; c.charge('gadget', 1); } else c.mem.n = n + 1;
    },
  }),
  firepoker: soul('firepoker', '捅灶', 'zone', 'stoke', 'heavy', (lv, t) => `弦一进满区，就捅一下灶眼：灼 ${v(lv, [2, 3, 4])} 层，伤 ${v(lv, [0.42, 0.72, 1])}，每 4 秒一次。${t('灼到 3 层以上，火烧得比你还急：满区不磨弦。')}`, {
    zone(c, e, lv) { if (e.to !== 'red' || e.from === 'over' || !fighting(c) || !icd(c, 'cd', 4)) return; c.status('burn', v(lv, [2, 3, 4])); c.damage(v(lv, [0.42, 0.72, 1]), 'soul:firepoker', { tags: ['soul', 'heat'] }); c.fx('fire.burst', 0.6); },
    modHurt(c, d, lv) { if (lv >= 3 && d.src === 'red' && c.stacks('burn') >= 3) d.amount = 0; },
  }),
  afterglow: soul('afterglow', '复燃', 'snap', 'rekindle', 'any', (lv, t) => `弦要断的那一刻，灰里翻出一点红：弦韧回到 ${v(lv, [28, 42, 56])}，灼 ${v(lv, [4, 6, 8])} 层，每场一次。${t('复燃后 5 秒，弦伤打在你身上全变成火，还到它身上：每 5 点灼 1 层。')}`, {
    snap(c, lv) { if (c.mem.used) return false; c.mem.used = 1; c.heal(v(lv, [28, 42, 56]), true); c.status('burn', v(lv, [4, 6, 8])); c.unhook(-40); if (lv >= 3) c.mem.till = c.s.t + 5; c.time(0.4, 1); c.fx('fire.field', 2); return true; },
    modHurt(c, d) { if (c.s.t < (c.mem.till ?? -1) && d.src !== 'cost' && d.src !== 'debt') { c.mem.eat = (c.mem.eat ?? 0) + d.amount; d.amount = 0; } },
    tick(c) { const n = Math.floor((c.mem.eat ?? 0) / 5); if (n > 0) { c.mem.eat! -= n * 5; c.status('burn', n); } },
  }),
  sailfish: soul('sailfish', '兜风', 'tick', 'sail', 'drift', (lv, t) => `竿往一侧压住 0.8 秒，帆就张开：船顺势滑向它，每秒拉近 ${v(lv, [0.5, 0.7, 0.9])} 米，直到你回竿。${t('张着帆猛地换舷，帆脚扫它一记：架势 10、伤 0.65，每 3 秒一次。')}`, {
    tick(c, dt, lv) {
      const x = c.input.lean[0], s = Math.abs(x) >= 0.6 ? Math.sign(x) : 0; if (!fighting(c) || (c.s.move?.phase === 'act' && isTech(moving(c), 'steer'))) { c.mem.up = 0; return; }
      if (!s) { c.mem.up = Math.max(0, Math.min(0.8, c.mem.up ?? 0) - dt * 2); return; }
      if (c.mem.side && s !== c.mem.side) { if (lv >= 3 && (c.mem.up ?? 0) >= 0.4 && icd(c, 'cd', 3)) { if (!broken(c)) c.posture(10, 'soul:sailfish'); c.damage(0.65, 'soul:sailfish', { tags: ['soul', 'wind'] }); c.fx('wind.beam', 1); } else c.mem.up = 0; } c.mem.side = s;
      c.mem.up = (c.mem.up ?? 0) + dt; if (c.mem.up < 0.8) return; if (every(c, 'p', dt, 0.5)) { c.pull(v(lv, [0.5, 0.7, 0.9]) * 0.5); c.boat({ thrust: 0.4 }); c.fx('wind.trail', 0.3); }
    },
  }),
  hammerhead: soul('hammerhead', '趁热', 'counter', 'forge', 'heavy', (lv, t) => `拆中就是落锤：架势 ${v(lv, [2.8, 4.1, 5.5])}；它身上每有 1 层灼，再加 ${v(lv, [0.45, 0.6, 0.8])}，弦在满区时按多 3 层算。${t('落满七锤，打成一件家伙，10 秒内每次顿竿都带着火星：伤 0.65、灼 1 层。')}`, {
    counter(c, _e, lv) {
      if (!broken(c)) c.posture(v(lv, [2.8, 4.1, 5.5]) + v(lv, [0.45, 0.6, 0.8]) * (c.stacks('burn') + (inRed(c) ? 3 : 0)), 'soul:hammerhead'); c.fx('iron.burst', 0.6); if (lv < 3) return;
      c.mem.n = (c.mem.n ?? 0) + 1; if (c.mem.n >= 7) { c.mem.n = 0; c.buff('soul.hammerhead', '新打的', 10); c.fx('iron.ring', 1.2); }
    },
    strike(c, _e, lv) { if (lv < 3 || !c.buffStacks('soul.hammerhead') || !biting(c)) return; const f = fresh(c); c.damage(0.65 * f, 'soul:hammerhead', { tags: ['soul', 'heat'] }); if (f > 0.6) c.status('burn', 1); c.fx('fire.trail', 0.6); },
  }),
  graywhale: soul('graywhale', '灰雷', 'tick', 'plume', 'volt', (lv, t) => `每 ${v(lv, [9, 9, 8])} 秒喷一柱灰，灰里带电：电荷 ${v(lv, [1, 2, 2])} 层，虚 1 层。${t('电荷攒到 8 层，灰柱里自己打起雷来：不用等拆招，每层伤 0.34、架势 1.1，顺带打断它。')}`, {
    tick(c, dt, lv) {
      if (!fighting(c)) return; if (every(c, 'p', dt, v(lv, [9, 9, 8]))) { c.status('charge', v(lv, [1, 2, 2])); c.status('weak', 1); c.fx('thunder.field', 0.7); }
      if (lv >= 3 && c.stacks('charge') >= 8 && c.s.phase === 'fight' && icd(c, 'cd', 8)) { const n = c.consume('charge'); c.damage(n * 0.34, 'soul:graywhale', { tags: ['soul', 'thunder'] }); c.posture(n * 1.1, 'soul:graywhale'); c.interrupt('cancel'); c.fx('thunder.beam', 1.4); }
    },
  }),
  overdrive: soul('overdrive', '内火', 'tick', 'furnace', 'heavy', (lv, t) => `你的弦自己烧了起来：每秒耗弦韧 0.3，低于四分之一便歇火。烧着的时候，它身上的灼不低于 ${v(lv, [3, 4, 5])} 层，被深水浇灭了也会自己复燃。${t('炉温跟着它身上的灼往上走，灼越厚升得越快；升满就开炉：灼一次烧尽，必定破势，从头再烧。')}`, {
    tick(c, dt, lv) {
      settle(c, 'soul:overdrive'); if (!fighting(c) || hpf(c) < 0.25) return; const burn = c.stacks('burn');
      if (every(c, 'c', dt, 1)) { c.hurt(0.3, 'cost'); const lo = v(lv, [3, 4, 5]) + 1; if (burn < lo - 0.01) c.status('burn', Math.ceil(lo - burn - 0.01)); c.fx('fire.trail', 0.3); }
      if (lv < 3) return; const q = c.res('soul.overdrive', { name: '炉温', max: 100, color: '#d9481c' }), up = whole(c, 'w', (0.35 * burn * dt) / 2) * 2; if (up) c.addRes('soul.overdrive', up); if (q + up < 100 || c.s.phase !== 'fight') return;
      c.addRes('soul.overdrive', -100); c.consume('burn'); c.time(0.5, 0.6); c.fx('fire.field', 2); forceBreak(c, 'soul:overdrive');
    },
  }, { great: true }),
  caldera: soul('caldera', '喷发', 'tick', 'erupt', 'any', (lv, t) => `你脚下压着一座火山。拆中、失手、在满区较劲都往里添压，压满 100 就喷：伤 ${v(lv, [7.5, 10, 12])}、架势 38、灼 5 层，你也烫掉 5 点弦韧。${t('岩浆落水成石：它正出的招被砌在里头作废，缚 3 层；精力剩两成以下时，压得快一倍。')}`, {
    tick(c, dt, lv) {
      if (!fighting(c)) return; const p = c.res('soul.caldera', { name: '地火', max: 100, color: '#e2461c' }), k = lv >= 3 && stamLeft(c) < 0.2 ? 2 : 1;
      const add = whole(c, 'w', ((c.mem.add ?? 0) * k + (inRed(c) ? 6 * dt * k : 0)) / 2) * 2; c.mem.add = 0; if (add) c.addRes('soul.caldera', add); if (p + add < 100) return;
      c.addRes('soul.caldera', -100); c.damage(v(lv, [7.5, 10, 12]), 'soul:caldera', { tags: ['soul', 'heat'] }); if (!broken(c)) c.posture(38, 'soul:caldera'); c.status('burn', 5); c.hurt(5, 'cost'); c.time(0.45, 0.7); c.fx('fire.rain', 2.5); if (lv >= 3) { c.interrupt('cancel'); c.status('snare', 3); }
    },
    counter(c) { c.mem.add = (c.mem.add ?? 0) + 15; },
    fail(c) { c.mem.add = (c.mem.add ?? 0) + 20; },
  }, { great: true }),
};
