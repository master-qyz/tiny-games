// 琉璃夜海鱼魄：音、曲、回声。这片海里的本事，多半要用耳朵学。
import type { SpeciesId } from '../../core/types';
import type { FightCtx, Note, Passive } from '../../sim/fight/api';
import { answer, at, broken, crack, every, fighting, fresh, get, hit, icd, live, n2, pct, show, soul, telling, until, within } from './rustwater';

const pour = (c: FightCtx, lv: number, k: number) => {
  if (get(c, 'self')) return; // 自己泼出去的寒与醉不再往回接
  const need = at(lv, [14, 12, 10]), n = get(c, 'n') + k; if (n < need) { c.mem.n = n; return; } c.mem.n = 0; c.mem.self = 1; c.status('chill', 3); c.status('drunk', 2); c.mem.self = 0; hit(c, 'lavalamp', 0.8, 'ice'); c.fx('ice.shatter', 0.9); if (lv >= 3) until(c, 'mirror', 5);
};
const ring = (c: FightCtx, v: number, amp: number) => { crack(c, 'cowbell', v); c.fx('sound.ring', amp); };
const moon = (c: FightCtx, lv: number) => { c.pull(at(lv, [3, 4, 5])); c.mem.side = 1; c.fx('gold.ring', 1); };

export const SOULS_NEON: Record<SpeciesId, Passive> = Object.fromEntries([
  soul('fireflysquid', '集萤', 'note', 'gather', 'remix', (lv, t) => `收、放、倾、顿、静，五个音各亮起一只萤鱿。五只到齐便一齐扑过去：伤 ${n2(at(lv, [1.8, 2.5, 3.2]))}，得劲 4（隔 9 秒再聚）。${t('散去之前，它们把你最近的三个音照原样再亮一遍，凑得成曲就算你弹的。')}`, {
    note(c, n, lv) {
      if (!live(c)) return; c.mem.a = get(c, 'b'); c.mem.b = get(c, 'c'); c.mem.c = n; if (c.depth > 0 || within(c, 'cd')) return;
      const m = get(c, 'set') | (1 << n); c.mem.set = m; if (m !== 31) return; c.mem.set = 0; until(c, 'cd', 9); hit(c, 'fireflysquid', at(lv, [1.8, 2.5, 3.2]), 'music'); c.jin(4); c.fx('spirit.burst', 1);
      if (lv >= 3) [get(c, 'a'), get(c, 'b'), get(c, 'c')].forEach((x, i) => c.after(0.35 + 0.3 * i, (k) => { k.note(x as Note); k.fx('spirit.ring', 0.3); }));
    },
  }),
  soul('flashlightfish', '暗袭', 'move', 'ambush', 'crew', (lv, t) => `鱼一动念头，暗处就亮起两盏灯：咬它一口，伤 ${n2(at(lv, [0.9, 1.3, 1.6]))}，役鱼趁亮一起扑上（隔 ${at(lv, [12, 11, 10])} 秒）。${t('它被晃了眼，那一招的前兆慢下三成，够你看清。')}`, {
    move(c, m, lv) { if (!icd(c, 'cd', at(lv, [12, 11, 10]))) return; hit(c, 'flashlightfish', at(lv, [0.9, 1.3, 1.6]), 'companion'); c.order('all', 'bite'); c.fx('spirit.beam', 0.8); if (lv >= 3) m.tell *= 1.3; },
  }),
  soul('barreleye', '看穿', 'note', 'mark', 'any', (lv, t) => `手停下来的时候，你看得见它在想什么：每落一个羽音，标记 1 层，架势 ${n2(at(lv, [3.9, 5.2, 6.5]))}（隔 2 秒）。${t('静听满五回，它下一招还没起，你已看穿：字立刻显出来，假的也成真的，先机算你的。')}`, {
    note(c, n, lv) { if (n !== 4 || !live(c) || !icd(c, 'cd', 2)) return; c.status('mark', 1); crack(c, 'barreleye', at(lv, [3.9, 5.2, 6.5])); c.fx('spirit.mark', 0.5); if (lv >= 3) c.mem.n = Math.min(5, get(c, 'n') + 1); },
    move(c, m, lv) { if (lv < 3 || get(c, 'n') < 5) return; c.mem.n = 0; m.fake = false; m.shown = m.tech; m.reveal = 0; m.early = true; c.fx('spirit.beam', 1); },
  }),
  soul('ocarinapuffer', '长音', 'tick', 'sustain', 'flow', (lv, t) => `正区里把弦稳在一个高低上，1.6 秒不晃，就是一个长音：伤 ${n2(at(lv, [0.6, 0.85, 1.1]))}，得劲 2。${t('吹满四个长音，鱼忍不住要跟着唱：逼它出一招定音，你的判定窗口宽三成。')}`, {
    tick(c, dt, lv) {
      const l = c.s.line; if (!fighting(c) || l.zone !== 'sweet' || Math.abs(l.tension - get(c, 'at', -9)) > 0.12) { c.mem.at = l.tension; c.mem.w = 0; return; }
      if (!every(c, 'w', dt, 1.6)) return; c.mem.at = l.tension; hit(c, 'ocarinapuffer', at(lv, [0.6, 0.85, 1.1]), 'music'); c.jin(2); c.fx('sound.trail', 0.6);
      if (lv < 3) return; const n = Math.min(4, get(c, 'n') + 1); c.mem.n = n; if (n >= 4 && !c.s.move) { c.mem.n = 0; c.buff('soul.ocarinapuffer', '同声', 5, { mods: { window: { mul: 1.3 } } }); c.provoke('song'); }
    },
  }),
  soul('ghostoctopus', '翻披风', 'fail', 'invert', 'any', (lv, t) => `失了手就把披风翻过来，倒霉的一面朝里：烫、绞、冰、草当场解掉，得劲 ${at(lv, [8, 10, 12])}，下一次拆招多打架势 ${at(lv, [15, 18, 20])}。${t('它刚才那一招也一并翻了面：伤它自己 1，下回再使同一招，使不出来。')}`, {
    fail(c, e, lv) {
      for (const a of ['heat', 'snarl', 'ice', 'weed']) if (c.buffStacks(a)) c.unbuff(a); c.jin(at(lv, [8, 10, 12])); c.mem.pow = 1; c.fx('ink.shield', 0.9);
      if (lv >= 3) { hit(c, 'ghostoctopus', 1); c.mem['x_' + e.move.id] = 1; }
    },
    counter(c, _e, lv) { if (!get(c, 'pow')) return; c.mem.pow = 0; crack(c, 'ghostoctopus', at(lv, [15, 18, 20])); },
    move(c, m) { const k = 'x_' + m.id; if (get(c, k) && c.interrupt('cancel')) { c.mem[k] = 0; c.fx('ink.shatter', 0.9); } },
  }),
  soul('gulpereel', '囫囵吞', 'modHurt', 'swallow', 'heavy', (lv, t) => `你也长一张大嘴：弦伤吞下 ${pct(at(lv, [0.15, 0.2, 0.25]))}，先存在肚里。破势时吐还给它，每点伤 0.42，至多 4。${t('肚里存到 16 点就再也憋不住，不等破势，当场吐它一脸，正出的招也冲没了。')}`, {
    modHurt(c, d, lv) { if (d.src === 'debt' || d.src === 'cost') return; const k = d.amount * at(lv, [0.15, 0.2, 0.25]); d.amount -= k; c.mem.n = Math.min(34, get(c, 'n') + k); },
    tick(c, _dt, lv) { const n = get(c, 'n'); if (lv < 3 || n < 16 || !fighting(c)) return; c.mem.n = 0; hit(c, 'gulpereel', Math.min(5, n * 0.42)); c.interrupt('cancel'); c.fx('water.burst', 1.3); },
    break(c) { const n = get(c, 'n'); if (n < 1) return; c.mem.n = 0; hit(c, 'gulpereel', Math.min(4, n * 0.42)); c.fx('water.burst', 1); },
  }),
  soul('lavalamp', '满盏', 'status', 'pour', 'frost', (lv, t) => `灯盏慢慢接满：给鱼添一次状态算一滴，拆一招算两滴。满 ${at(lv, [14, 12, 10])} 滴就整盏泼出去：寒 3 层，醉 2 层，伤 0.8。${t('泼完的空盏还能照 5 秒的影，下一次失手落在影子上，弦韧不掉。')}`, {
    status: (c, _e, lv) => pour(c, lv, 1), counter: (c, _e, lv) => pour(c, lv, 2),
    modHurt(c, d) { if (d.src === 'miss' && within(c, 'mirror')) { d.amount = 0; c.mem.mirror = -1; } },
  }),
  soul('cowbell', '悬磬', 'tick', 'chime', 'rig', (lv, t) => `船头挂一枚玉磬，每 9 秒自己响一声，架势 ${n2(at(lv, [5.3, 7, 8.6]))}。响后 0.7 秒内你跟着敲一下，这一声便有三倍重，另得劲 3。${t('往后你每用一次技能或机关，它也跟着响。')}`, {
    tick(c, dt, lv) { if (!live(c) || !every(c, 'w', dt, 9)) return; until(c, 'open', 0.7); ring(c, at(lv, [5.3, 7, 8.6]), 0.9); },
    strike(c, _e, lv) { if (!within(c, 'open')) return; c.mem.open = -1; ring(c, 2 * at(lv, [5.3, 7, 8.6]), 1.3); c.jin(3); },
    skill(c, _e, lv) { if (lv >= 3 && c.depth === 0) ring(c, 2.5, 0.7); },
  }),
  soul('harpfish', '二十三弦', 'song', 'strum', 'remix', (lv, t) => `每成一曲，你背上多一根弦，至多七根；失手崩掉两根。拆招时满背的弦一齐拨响，每根伤 ${n2(at(lv, [0.13, 0.19, 0.27]))}。${t('七弦齐备时，完美拆招会替你把最近那支曲子再弹一遍，六成响（隔 10 秒）。')}`, {
    song(c, e) { if (!e.echo) { c.mem.song = 1 + c.loadout.songs.findIndex((s) => s.id === e.id); c.mem.n = Math.min(7, get(c, 'n') + 1); show(c, 'soul_string', '弦', get(c, 'n'), 7, '#d9a441'); } },
    counter(c, e, lv) {
      const n = get(c, 'n'); if (!n) return; hit(c, 'harpfish', n * at(lv, [0.13, 0.19, 0.27]), 'music'); c.fx('sound.chain', n / 7); if (lv < 3 || n < 7 || e.grade !== 'perfect') return;
      const s = c.loadout.songs[get(c, 'song') - 1]; if (s && icd(c, 'cd', 10)) c.after(0.5, (k) => { if (live(k)) k.song(s.id, 0.6); });
    },
    fail(c) { c.mem.n = Math.max(0, get(c, 'n') - 2); show(c, 'soul_string', '弦', get(c, 'n'), 7, '#d9a441'); },
  }),
  soul('pixelfish', '第七颗', 'strike', 'seventh', 'volt', (lv, t) => `每第七下顿竿，落下一颗流星：伤 ${n2(at(lv, [1.4, 1.9, 2.4]))}，灼 3 层。连打不算整下。${t('它落下时替你许了个愿：你最长的那段冷却，立刻走完。')}`, {
    strike(c, e, lv) {
      if (!(e.hit || e.broken)) return; const n = get(c, 'n') + fresh(c); c.mem.n = n; if (n < 6.95) return; c.mem.n = 0; hit(c, 'pixelfish', at(lv, [1.4, 1.9, 2.4]), 'fire'); c.status('burn', 3); c.fx('fire.beam', 1.6); if (lv < 3) return;
      let b = -1, w = 0; c.s.cds.forEach((x, i) => { if (x.t > w) { w = x.t; b = i; } }); if (b >= 0) c.cooldown(b, w);
    },
  }),
  soul('holotang', '镜中影', 'skill', 'echo', 'any', (lv, t) => `水面底下那个你也会这一手：每第 ${at(lv, [6, 5, 4])} 次施展技能，影子免费再施一遍（绝技它学不来）。${t('影子施过技，还替你在水下站着：下一次失手，由它去失。')}`, {
    skill(c, e, lv) {
      if (c.depth > 0 || c.loadout.ult?.def.id === e.id) return; const n = get(c, 'n') + 1; if (n < at(lv, [6, 5, 4])) { c.mem.n = n; return; } c.mem.n = 0; const id = e.id;
      c.after(0.6, (k) => { if (!live(k)) return; k.fx('spirit.ring', 1.2); k.cast(id, true); }); if (lv >= 3) c.mem.guard = 1;
    },
    modHurt(c, d) { if (d.src === 'miss' && get(c, 'guard')) { d.amount = 0; c.mem.guard = 0; } },
  }),
  soul('frilledshark', '三年半', 'tick', 'age', 'any', (lv, t) => `急什么。每 ${at(lv, [14, 13, 12])} 秒，它老一岁，你也稳一分：架势 ${at(lv, [7.2, 11, 11])}，弦韧回 1；每过一轮，下一轮架势多 0.6。${t('熬到第八轮，怀了三年半的那口气终于落地：架势 30，拉近 6 米，从头再怀。')}`, {
    tick(c, dt, lv) {
      if (!live(c) || !every(c, 'w', dt, at(lv, [14, 13, 12]))) return; const n = get(c, 'n') + 1; c.mem.n = n; crack(c, 'frilledshark', at(lv, [7.2, 11, 11]) + 0.6 * (n - 1)); c.heal(1); c.fx('sound.field', 0.4 + n * 0.08);
      if (lv >= 3 && n >= 8) { c.mem.n = 0; crack(c, 'frilledshark', 30); c.pull(6); c.fx('gold.ring', 1.8); }
    },
  }),
  soul('opah', '盈亏', 'tick', 'tide', 'flow', (lv, t) => `月亮二十秒一轮。盈的那一刻，潮把鱼送近 ${at(lv, [3, 4, 5])} 米；亏的那一刻，热血回到你手上，弦韧 ${n2(at(lv, [5.4, 7.2, 9]))}，劲 4。${t('你一打出破势，月亮不管走到哪儿，立刻就圆。')}`, {
    tick(c, dt, lv) { if (!live(c) || !every(c, 'w', dt, 10)) return; if (get(c, 'side') !== 1) { moon(c, lv); return; } c.mem.side = 0; c.heal(at(lv, [5.4, 7.2, 9])); c.jin(4); c.fx('blood.ring', 0.8); },
    break(c, lv) { if (lv >= 3) { moon(c, lv); c.mem.w = 0; } },
  }),
  soul('dipperray', '星图', 'tick', 'chart', 'drift', (lv, t) => `船每走 ${at(lv, [24, 20, 16])} 米，肚皮上亮一颗星，伤 0.88。七颗连成斗柄：伤 6，船往前一送，拉近 5 米。${t('有了星图就不会迷路：此后 20 秒，它拖着船走、推浪、卷漩涡，都带不偏你，自动拆掉。')}`, {
    tick(c, dt, lv) {
      if (!live(c)) return; const d = get(c, 'd') + c.s.boat.speed * dt, need = at(lv, [24, 20, 16]); if (d < need) { c.mem.d = d; return; } c.mem.d = d - need; const n = get(c, 'n') + 1; c.mem.n = n % 7; hit(c, 'dipperray', 0.88); c.fx('spirit.mark', 0.5); show(c, 'soul_star', '星', n % 7, 7, '#a9c8ff');
      if (n < 7) return; hit(c, 'dipperray', 6); c.boat({ thrust: 4 }); c.pull(5); c.fx('spirit.chain', 1.6); if (lv >= 3) { until(c, 'map', 20); c.buff('soul.dipperray', '星图', 20); }
    },
    move(c, m, lv) { if (lv >= 3 && within(c, 'map') && m.tech === 'steer') answer(c, m, 'spirit.chain'); },
  }),
  soul('megamouth', '夜升', 'tick', 'lift', 'heavy', (lv, t) => `天黑了，该上来了。你每把鱼往上提 ${n2(at(lv, [4, 3.5, 3]))} 米，伤 ${n2(at(lv, [0.3, 0.4, 0.5]))}，得劲 2。${t('从二十米以下一口气提到水皮底下，它被天亮晃得发懵：架势 40（每 30 秒至多一次）。')}`, {
    tick(c, _dt, lv) {
      const y = Math.min(0, c.s.fish.y), was = get(c, 'y', y); c.mem.y = y; if (!live(c)) return; const u = get(c, 'u') + Math.max(0, Math.min(0.5, y - was)), need = at(lv, [4, 3.5, 3]); c.mem.u = u; if (u >= need) { c.mem.u = u - need; hit(c, 'megamouth', at(lv, [0.3, 0.4, 0.5])); c.jin(2); c.fx('water.beam', 0.6); }
      if (lv < 3) return; if (y < -20) c.mem.deep = 1; else if (y > -2.5 && get(c, 'deep')) { c.mem.deep = 0; if (icd(c, 'cd', 30)) { crack(c, 'megamouth', 40); c.fx('gold.field', 1.4); } }
    },
  }),
  soul('spermwhale', '回声', 'strike', 'sonar', 'rig', (lv, t) => `你顿一下，声音沿着弦下去，碰到它再弹回来，离得越远回得越迟：伤 ${n2(at(lv, [0.5, 0.71, 0.92]))}，架势 5.4（隔 1.5 秒）。${t('回声若正撞上它蓄招，等于提前听见了答案，那一招先机归你。')}`, {
    strike(c, e, lv) {
      if (!(e.hit || e.broken) || !icd(c, 'cd', 1.5)) return; c.fx('sound.beam', 0.5);
      c.after(Math.max(0.2, Math.min(3, c.s.line.dist / 25)), (k) => { hit(k, 'spermwhale', at(lv, [0.5, 0.71, 0.92]), 'gadget'); crack(k, 'spermwhale', 5.4); k.fx('sound.ring', 0.8); const m = telling(k); if (lv >= 3 && m && !m.early) { m.early = true; k.fx('gold.mark', 0.8); } });
    },
  }),
  soul('mirrorball', '含月', 'break', 'moon', 'remix', (lv, t) => `破势时，月亮从你手里升起来：得劲 ${at(lv, [14, 18, 22])}，所有冷却快 ${at(lv, [2, 3, 4])} 秒。月光照着它的工夫，你每落一个音，伤 ${n2(at(lv, [0.12, 0.15, 0.18]))}。${t('等它醒来，刚才那些音会从海底一齐浮上来，重响一遍，每个伤 0.3，至多十二个。')}`, {
    break(c, lv) { c.mem.n = 0; c.jin(at(lv, [14, 18, 22])); c.cooldown('all', at(lv, [2, 3, 4])); c.fx('gold.field', 1.8); },
    note(c, _n, lv) { if (!broken(c) || c.s.broken?.spent) return; c.mem.n = Math.min(12, get(c, 'n') + 1); hit(c, 'mirrorball', at(lv, [0.12, 0.15, 0.18]), 'music'); c.fx('gold.ring', 0.5); },
    breakEnd(c, lv) { const n = get(c, 'n'); c.mem.n = 0; if (lv < 3 || !n) return; hit(c, 'mirrorball', 0.3 * n, 'music'); c.fx('sound.field', 1.6); },
  }, { great: true }),
  soul('nebula', '满天星', 'note', 'constellation', 'any', (lv, t) => `你手上的每一个音，都在水里点一颗星。拆招时满天的星一起眨眼，每颗伤 ${n2(at(lv, [0.01, 0.01, 0.01]))}；点满 ${at(lv, [60, 52, 45])} 颗，整片天落下来：伤 2.1，架势 14。${t('天落下来的时候，水里的你也在动：最近用过的那门技能，连同最近那支曲子，免费再来一遍。')}`, {
    note(c, _n, lv) {
      if (!live(c)) return; const n = get(c, 'n') + 1, need = at(lv, [60, 52, 45]); c.mem.n = n >= need ? 0 : n; show(c, 'soul_sky', '星', get(c, 'n'), need, '#cfe0ff'); if (n < need) return; hit(c, 'nebula', 2.1); crack(c, 'nebula', 14); c.fx('spirit.rain', 2.4); c.time(0.4, 0.5);
      if (lv < 3) return; const a = c.loadout.actives[get(c, 'sk') - 1], s = c.loadout.songs[get(c, 'sg') - 1]; c.after(0.7, (k) => { if (!live(k)) return; if (a) k.cast(a.def.id, true); if (s) k.song(s.id, 1); });
    },
    counter(c, _e, lv) { const n = get(c, 'n'); if (n < 5) return; hit(c, 'nebula', n * at(lv, [0.01, 0.01, 0.01])); c.fx('spirit.field', n / 45); },
    skill(c, e) { const i = c.loadout.actives.findIndex((a) => a.def.id === e.id); if (i >= 0) c.mem.sk = i + 1; },
    song(c, e) { c.mem.sg = 1 + c.loadout.songs.findIndex((s) => s.id === e.id); },
  }, { great: true }),
]);
