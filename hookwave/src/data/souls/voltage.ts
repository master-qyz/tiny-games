// 雷泽鱼魄：电荷、船速、先机。风和雷都是现成的，借来用就是。
import type { SpeciesId } from '../../core/types';
import type { FightCtx, Passive } from '../../sim/fight/api';
import { answer, at, blow, broken, crack, every, fighting, fresh, get, has, hit, icd, live, n2, pct, show, soul, spoil, telling, until, within } from './rustwater';

/** 风越大越有劲：十五米每秒为一倍 */
const gust = (c: FightCtx) => Math.max(0.6, Math.min(1.6, 0.4 + c.env.wind / 25));
const wet = (c: FightCtx) => c.env.weather === 'rain' || c.env.weather === 'storm';
const sail = (c: FightCtx) => Math.min(10, c.s.boat.speed);

export const SOULS_VOLTAGE: Record<SpeciesId, Passive> = Object.fromEntries([
  soul('raindrop', '冰雹', 'counter', 'hail', 'frost', (lv, t) => `每拆一招，天上掉下 ${at(lv, [5, 6, 8])} 粒冻硬的雨丁，每粒伤 ${n2(at(lv, [0.07, 0.09, 0.1]))}，一阵叠寒 1 层，下雨天叠 2 层。${t('鱼若冻着，每一粒都砸得实：各加架势 2.8。')}`, {
    counter(c, _e, lv) {
      const n = at(lv, [5, 6, 8]), cold = c.stacks('freeze') > 0; c.fx('ice.rain', 0.8); c.status('chill', wet(c) ? 2 : 1);
      for (let i = 0; i < n; i++) c.after(0.12 + 0.09 * i, (k) => { hit(k, 'raindrop', at(lv, [0.07, 0.09, 0.1]), 'ice'); if (lv >= 3 && cold) crack(k, 'raindrop', 2.8); });
    },
  }),
  soul('wavecutter', '掠浪', 'note', 'glide', 'flow', (lv, t) => `放线放足 0.6 秒，紧接着一收，鱼便贴着浪尖滑过来：拉近 ${n2(at(lv, [1.4, 2, 2.6]))} 米，伤 ${n2(at(lv, [0.52, 0.73, 0.91]))}（隔 5 秒再来）。${t('滑翔的 1.5 秒里，弦怎么绷都过不了线。')}`, {
    tick(c, dt) { if (c.input.give) { c.mem.g = get(c, 'g') + dt; c.mem.last = c.s.t; } else if (c.s.t - get(c, 'last', -9) > 0.5) c.mem.g = 0; },
    note(c, n, lv) { if (n !== 0 || get(c, 'g') < 0.6 || !live(c) || !icd(c, 'cd', 5)) return; c.mem.g = 0; c.pull(at(lv, [1.4, 2, 2.6])); hit(c, 'wavecutter', at(lv, [0.52, 0.73, 0.91])); until(c, 'air', 1.5); c.fx('water.trail', 0.8); },
    modTension: (c, t, lv) => (lv >= 3 && within(c, 'air') ? Math.min(t, 0.96) : t),
  }),
  soul('leapblenny', '扒石头', 'modHurt', 'cling', 'heavy', (lv, t) => `挨一记 6 点以上的弦伤，你就死死扒住：少受 ${pct(at(lv, [0.25, 0.33, 0.4]))}，此后 2.5 秒弦绷不过线（每 ${at(lv, [12, 11, 10])} 秒至多一次）。${t('扒着的时候，多出来的力道一点不浪费，全砸回鱼身上，至多伤 2。')}`, {
    modHurt(c, d, lv) { if (!blow(d.src) || d.amount < 6 || !icd(c, 'cd', at(lv, [12, 11, 10]))) return; d.amount *= 1 - at(lv, [0.25, 0.33, 0.4]); until(c, 'hold', 2.5); c.mem.on = 1; c.mem.ex = 0; },
    modTension(c, t) { if (!within(c, 'hold') || t <= 0.98) return t; c.mem.ex = Math.min(2, get(c, 'ex') + (t - 0.98) * 0.05); return 0.98; },
    tick(c, _dt, lv) { if (get(c, 'on') === 1) { c.mem.on = 2; c.fx('iron.shield', 0.8); } if (get(c, 'on') === 2 && !within(c, 'hold')) { c.mem.on = 0; if (lv >= 3 && get(c, 'ex') > 0.05) { hit(c, 'leapblenny', get(c, 'ex')); c.fx('iron.burst', 0.9); } } },
  }),
  soul('stargazer', '仰天', 'tick', 'charge', 'volt', (lv, t) => `抬着竿，眼睛朝天看：每 ${n2(at(lv, [2.4, 1.8, 1.4]))} 秒，天上落 1 层电荷到鱼身上。${t('连着仰望 4 秒，真会等来一颗流星：伤 2.5，再添 2 层电荷（每 10 秒至多一颗）。')}`, {
    tick(c, dt, lv) {
      if (!live(c)) return; if (c.input.lean[1] < 0.35) { c.mem.up = 0; return; } if (every(c, 'w', dt, at(lv, [2.4, 1.8, 1.4]))) { c.status('charge', 1); c.fx('thunder.trail', 0.4); }
      const was = get(c, 'up'); c.mem.up = was + dt; if (lv >= 3 && was + dt >= 4 && icd(c, 'cd', 10)) { c.mem.up = 0; hit(c, 'stargazer', 2.5, 'thunder'); c.status('charge', 2); c.fx('thunder.beam', 1.2); }
    },
  }),
  soul('flashsquid', '残影', 'judge', 'afterimage', 'any', (lv, t) => `完美拆招之后，你的手还留着一道光：半秒后照着又打一遍，伤 ${n2(at(lv, [1.4, 2.2, 2.9]))}，叠 1 层电荷。占了先机的完美，光更亮，电荷再多 2 层。${t('先机那一下，连架势也重打一遍，三成五。')}`, {
    judge(c, e, lv) {
      if (e.grade !== 'perfect') return; const early = !!e.m.early, p = e.m.def.posture[0];
      c.after(0.5, (k) => { hit(k, 'flashsquid', at(lv, [1.4, 2.2, 2.9]), 'thunder'); k.status('charge', early ? 3 : 1); if (lv >= 3 && early) crack(k, 'flashsquid', p * 0.35); k.fx('thunder.burst', early ? 1.2 : 0.7); });
    },
  }),
  soul('kiteray', '筝鸣', 'song', 'wind', 'remix', (lv, t) => `一曲弹完，风来捧场：拉近 ${n2(at(lv, [1, 1.4, 1.8]))} 米，伤 ${n2(at(lv, [0.25, 0.35, 0.45]))}，风越大越响。${t('余下 4 秒线还绷着响，你每落一个音，都替它添一声：伤 0.08，拉近 0.3 米。')}`, {
    song(c, e, lv) { if (e.echo || !live(c)) return; const g = gust(c); c.pull(at(lv, [1, 1.4, 1.8]) * g); hit(c, 'kiteray', at(lv, [0.25, 0.35, 0.45]) * g, 'music'); until(c, 'ring', 4); c.fx('wind.ring', g); },
    note(c, _n, lv) { if (lv < 3 || !within(c, 'ring') || !live(c)) return; hit(c, 'kiteray', 0.08, 'music'); c.pull(0.3); c.fx('sound.ring', 0.3); },
  }),
  soul('surfbass', '摇头不认', 'fail', 'shake', 'any', (lv, t) => `失手后 2 秒内，左右各甩一下竿，像它那样把钩子的事甩掉：讨回刚丢的弦韧 ${pct(at(lv, [0.4, 0.5, 0.6]))}，烫、绞、冰、草一并甩干净。${t('甩出去的东西总得有个去处：全糊在鱼脸上，虚 2 层，缚 1 层。')}`, {
    modHurt(c, d) { if (d.src === 'miss') c.mem.loss = d.amount; },
    fail(c) { until(c, 'open', 2); c.mem.n = 0; c.mem.side = 0; },
    tick(c, _dt, lv) {
      if (!within(c, 'open')) return; const x = c.input.lean[0], s = x > 0.5 ? 1 : x < -0.5 ? -1 : 0; if (!s || s === get(c, 'side')) return; c.mem.side = s; c.mem.n = get(c, 'n') + 1; if (get(c, 'n') < 2) return;
      c.mem.open = -1; c.heal(get(c, 'loss') * at(lv, [0.4, 0.5, 0.6])); c.mem.loss = 0; for (const a of ['heat', 'snarl', 'ice', 'weed']) if (c.buffStacks(a)) c.unbuff(a);
      if (lv >= 3) { c.status('weak', 2); c.status('snare', 1); } c.fx('water.burst', 1);
    },
  }),
  soul('drumcat', '雷鼓', 'strike', 'drum', 'volt', (lv, t) => `不紧不慢连顿三下，每下隔 0.7 到 1.4 秒，第三下是雷：伤 ${n2(at(lv, [1.8, 2.4, 3]))}，电荷 1 层（隔 9 秒再敲）。${t('雷落时它若正在蓄招，吓得忘了词，那一招作废。')}`, {
    strike(c, e, lv) {
      const g = c.s.t - get(c, 'last', -9); c.mem.last = c.s.t; if (!(e.hit || e.broken)) { c.mem.n = 0; return; } const n = g >= 0.7 && g <= 1.4 ? get(c, 'n') + 1 : 1; c.mem.n = n; if (n < 3 || !icd(c, 'cd', 9)) return;
      c.mem.n = 0; hit(c, 'drumcat', at(lv, [1.8, 2.4, 3]), 'thunder'); c.status('charge', 1); c.fx('thunder.ring', 1.2); if (lv >= 3 && telling(c)) c.interrupt('cancel');
    },
  }),
  soul('torpedoray', '存雷', 'fail', 'charge', 'volt', (lv, t) => `失手不白挨：那股力气存成电荷 ${at(lv, [3, 4, 5])} 层，还到鱼身上，另得劲 8。${t('放电的招失了手，麻归麻，弦一点不伤，它放的电全归你：直接攒 8 层。')}`, {
    modHurt(c, d, lv) { if (lv >= 3 && d.src === 'miss' && d.tags.includes('electric')) d.amount = 0; },
    fail(c, e, lv) { const el = lv >= 3 && has(e.move, 'electric'); c.status('charge', el ? 8 : at(lv, [3, 4, 5])); c.jin(8); c.fx('thunder.shield', el ? 1.4 : 0.7); },
  }),
  soul('gianttrevally', '拔刀', 'zone', 'slash', 'heavy', (lv, t) => `弦由松到满只用一口气（1.2 秒内），便是一刀：伤 ${n2(at(lv, [1.4, 2.1, 2.8]))}，架势 10（隔 7 秒再拔）。${t('趁它蓄招时拔刀，刀比招快，那一招齐根斩断。')}`, {
    zone(c, e, lv) {
      if (!live(c)) return; if (e.from === 'slack' || e.from === 'loose') c.mem.low = c.s.t; if (e.to !== 'red' && e.to !== 'over') return; if (c.s.t - get(c, 'low', -9) > 1.2 || !icd(c, 'cd', 7)) return;
      c.mem.low = -9; hit(c, 'gianttrevally', at(lv, [1.4, 2.1, 2.8])); crack(c, 'gianttrevally', 10); c.fx('iron.trail', 1.1); if (lv >= 3 && telling(c)) c.interrupt('cancel');
    },
  }),
  soul('fairweather', '风眼', 'tick', 'calm', 'drift', (lv, t) => `每 ${at(lv, [13, 11, 9])} 秒，扫出一小片晴天，罩住你 3 秒：张力轻两成，满弦、过线、烫伤都不磨弦韧。${t('乌云扫给谁？扫给它。风眼里每秒伤它 0.4，拖近 1 米。')}`, {
    tick(c, dt, lv) {
      if (!live(c)) return; if (every(c, 'w', dt, at(lv, [13, 11, 9]))) { until(c, 'eye', 3); c.mem.b = 0; c.fx('wind.field', 1.4); }
      if (lv >= 3 && within(c, 'eye') && every(c, 'b', dt, 0.5)) { hit(c, 'fairweather', 0.2, 'wind'); c.pull(0.5); }
    },
    modTension: (c, t) => (within(c, 'eye') ? t * 0.8 : t),
    modHurt(c, d) { if (within(c, 'eye') && (d.src === 'red' || d.src === 'over' || d.src === 'env')) d.amount = 0; },
  }),
  soul('swordfish', '船头剑', 'counter', 'harpoon', 'rig', (lv, t) => `船头装了一截断剑。每拆一招，它自己刺出去：伤 ${n2(at(lv, [0.25, 0.35, 0.45]))}，鱼在十二米内刺得深，翻倍。${t('刺深的那一剑把鱼钉住，缚 2 层；船匠趁机上弦，机关补一次用量（每 25 秒至多一次）。')}`, {
    counter(c, _e, lv) { const near = c.s.line.dist <= 12; hit(c, 'swordfish', at(lv, [0.25, 0.35, 0.45]) * (near ? 2 : 1), 'gadget'); c.fx('iron.beam', near ? 1.2 : 0.7); if (lv >= 3 && near) { c.status('snare', 2); if (!within(c, 'cd') && c.charge('gadget', 1) > 0) until(c, 'cd', 25); } },
  }),
  soul('threshershark', '鞭尾', 'note', 'herd', 'crew', (lv, t) => `往旁边一倾竿，就是一鞭子：伤 ${n2(at(lv, [1.1, 1.5, 2]))}，役鱼听见鞭响，一齐扑上去咬一口（隔 ${at(lv, [13, 12, 11])} 秒再抽）。${t('抽满四鞭，把正主也抽来了：一条长尾鲨的影子助阵 12 秒。')}`, {
    note(c, n, lv) {
      if (n !== 2 || !live(c) || c.depth > 0 || !icd(c, 'cd', at(lv, [13, 12, 11]))) return; hit(c, 'threshershark', at(lv, [1.1, 1.5, 2])); c.order('all', 'bite'); c.fx('water.trail', 1);
      if (lv < 3) return; const k = get(c, 'n') + 1; c.mem.n = k % 4; if (k >= 4) c.summon({ sp: 'threshershark', dur: 12, lv: 5, ghost: true });
    },
  }),
  soul('bluefin', '骑浪', 'counter', 'gallop', 'drift', (lv, t) => `每拆一招，按船速补一蹄子：每走 1 米每秒，伤 ${n2(at(lv, [0.16, 0.23, 0.31]))}，至多算 10；船也跟着往前蹿一下。${t('船速过 4 的时候，它再远遁，你不必放线：把舵打正追上去，同样算拆。')}`, {
    counter(c, _e, lv) { hit(c, 'bluefin', sail(c) * at(lv, [0.16, 0.23, 0.31])); c.boat({ thrust: 1.5 }); c.fx('water.burst', 0.4 + sail(c) / 10); },
    move(c, m, lv) { if (lv < 3 || m.tech !== 'give' || c.s.boat.speed <= 4) return; m.alts = [...(m.alts ?? []), 'steer']; c.fx('wind.mark', 0.7); },
  }),
  soul('oarfish', '先兆', 'move', 'omen', 'any', (lv, t) => `它要出招之前，水里总有点动静，你比谁都先觉得不对：前兆长 ${n2(at(lv, [0.14, 0.2, 0.26]))} 秒，趁它起势先递一下：架势 ${n2(at(lv, [5.5, 7.7, 9.9]))}。${t('同一招见到第二回，你已经知道它要做什么，手没动就占了先机。')}`, {
    move(c, m, lv) { m.tell += at(lv, [0.14, 0.2, 0.26]); crack(c, 'oarfish', at(lv, [5.5, 7.7, 9.9])); if (lv < 3) return; const k = 'm_' + m.id, n = get(c, k) + 1; c.mem[k] = n; if (n >= 2 && !m.early) { m.early = true; c.fx('spirit.mark', 0.8); } },
  }),
  soul('bottlerocket', '烧尾', 'stage', 'ascend', 'any', (lv, t) => `鱼每换一次斗志，你也跃一道门：得劲 ${at(lv, [14, 20, 26])}，所有冷却快 ${at(lv, [3, 4, 5])} 秒，尾巴上的火给它，灼 5 层。${t('跃过最后一道门，你有 12 秒是龙：每拆一招，天上补一道雷，伤 1.3、电荷 3 层。')}`, {
    stage(c, e, lv) { c.jin(at(lv, [14, 20, 26])); c.cooldown('all', at(lv, [3, 4, 5])); c.status('burn', 5); c.fx('fire.ring', 1.2); if (lv >= 3 && e.stage >= c.s.fish.stages) { until(c, 'long', 12); c.buff('soul.bottlerocket', '化龙', 12); c.fx('fire.beam', 1.6); } },
    counter(c) { if (!within(c, 'long')) return; hit(c, 'bottlerocket', 1.3, 'thunder'); c.status('charge', 3); c.fx('thunder.beam', 1.3); },
  }),
  soul('kickdrum', '一足', 'strike', 'thunder', 'volt', (lv, t) => `你顿一下竿，天上就跳下一只脚：伤 ${n2(at(lv, [0.45, 0.55, 0.65]))}，电荷 1 层，隔 ${n2(at(lv, [4, 3.6, 3.2]))} 秒落一次；每第五脚踩实，伤 2.2，架势 10。${t('雷声没散的 1.2 秒里，它不敢起招，起了也不算（每 10 秒至多一次）。')}`, {
    strike(c, e, lv) {
      if (!(e.hit || e.broken) || fresh(c) < 0.6 || !icd(c, 'cd', at(lv, [4, 3.6, 3.2]))) return; const n = get(c, 'n') + 1, big = n >= 5; c.mem.n = big ? 0 : n;
      hit(c, 'kickdrum', big ? 2.2 : at(lv, [0.45, 0.55, 0.65]), 'thunder'); if (big) crack(c, 'kickdrum', 10); c.status('charge', 1); c.fx(big ? 'thunder.shatter' : 'thunder.beam', big ? 2 : 1); until(c, 'awe', 1.2); if (lv >= 3) spoil(c, 'cut', 10);
    },
    move(c, _m, lv) { if (lv >= 3 && within(c, 'awe') && spoil(c, 'cut', 10)) c.fx('thunder.ring', 1); },
  }, { great: true }),
  soul('longwave', '兴云布雨', 'tick', 'storm', 'drift', (lv, t) => `每 ${at(lv, [12, 11, 10])} 秒下一阵雨：鱼身上电荷 3 层，船乘势一送，拉近 3 米，你的弦韧回 2。${t('第五阵雨落下，海面拱起一座桥，立 7 秒：桥在的时候，它往远处跑、往深处扎、拖着船走，都算你拆了。')}`, {
    tick(c, dt, lv) {
      if (!live(c)) return; show(c, 'soul_rain', '雨', get(c, 'n'), 5, '#7f9fd0'); if (!every(c, 'w', dt, at(lv, [12, 11, 10]))) return;
      c.status('charge', 3); c.boat({ thrust: 3 }); c.pull(3); c.heal(2); c.fx('water.rain', 1.4); const n = get(c, 'n') + 1; c.mem.n = n % 5; if (lv >= 3 && n >= 5) { until(c, 'bridge', 7); c.buff('soul.longwave', '过桥', 7); c.fx('spirit.beam', 2); }
    },
    move(c, m, lv) { if (lv >= 3 && within(c, 'bridge') && fighting(c) && !broken(c) && (m.tech === 'steer' || m.tech === 'give' || m.tech === 'hoist')) answer(c, m, 'water.ring'); },
  }, { great: true }),
]);
