// 天海鱼魄：把规则倒过来。小的比大的响，没用的最有用，疼的时候在长肉。
import type { SpeciesId } from '../../core/types';
import type { FightCtx, Passive } from '../../sim/fight/api';
import { broken, crack, every, get, hit, hpf, icd, live, owed, quiet, same, soul, stamf, t, tagged, tug, v } from './aurora';

const skillOf = (c: FightCtx, id: string) => c.loadout.actives.find((a) => a.def.id === id)?.def;
const muster = (c: FightCtx, lv: number) => { const own = c.s.companions.filter((x) => !x.ghost).length; for (let i = 0; i < Math.max(1, 3 - own); i++) c.summon({ sp: 'dustmote', dur: v(lv, [20, 25, 30]), lv: 1 + lv, ghost: true }); c.fx('gold.rain', 0.7); };

export const SOULS_SKYSEA: Record<SpeciesId, Passive> = Object.fromEntries([
  soul('dustmote', '聚尘', 'start', 'muster', 'crew',
    (lv) => `开场时，空着的役鱼位都由尘埃补上：每空一位来一条，役鱼满了也来一条，陪你 ${v(lv, [20, 25, 30])} 秒。人越少，来得越多。每接一环再聚一次。` + (lv >= 3 ? '尘埃散了还会聚：鱼每次破势，它们重新集合。' : ''), {
      start: (c, lv) => muster(c, lv), chain: (c, _e, lv) => muster(c, lv), break(c, lv) { if (lv >= 3) muster(c, lv); },
    }),
  soul('sparrowfish', '笑大', 'small-skill', 'mock', 'volt',
    (lv) => `小有小的道理：放一个不超过 25 点劲的主动技，学鸠就跟着起哄，伤 ${t(v(lv, [0.5, 0.65, 0.8]))}，添 2 层电荷。` + (lv >= 3 ? '只要这场还没放过绝技，它就越笑越响，起哄翻倍；你一放绝技，它立刻闭嘴，改口说自己早看好你。' : ''), {
      skill(c, e, lv) {
        if (e.tags.includes('ult')) { c.mem.big = 1; return; } const d = skillOf(c, e.id); if (!d || d.perFight || d.cost > 25 || !live(c)) return;
        const k = lv >= 3 && !get(c, 'big') ? 2 : 1; hit(c, 'sparrowfish', v(lv, [0.5, 0.65, 0.8]) * k); c.status('charge', 2 * k); c.fx('thunder.ring', 0.4 * k);
      },
    }),
  soul('daydream', '梦蝶', 'miss', 'dream', 'any',
    (lv) => `失手的那一下，也许只是梦：弦不掉韧，随后 ${t(v(lv, [2.5, 3, 3.5]))} 秒你都在梦里，挨的弦伤一概不算，还有两成倒过来变成回复（每 ${v(lv, [32, 28, 24])} 秒一次）。` + (lv >= 3 ? '梦里拆中一招，就翻个身再睡 2 秒；一场梦最长睡到 9 秒。' : ''), {
      modHurt(c, d, lv) {
        if (owed(d.src)) return; const s = c.s.t;
        if (s >= get(c, 'till', -1)) { if (d.src !== 'miss' || !icd(c, 'cd', v(lv, [32, 28, 24]))) return; c.mem.from = s; c.mem.till = s + v(lv, [2.5, 3, 3.5]); }
        c.mem.h = get(c, 'h') + d.amount * 0.2; d.amount = 0;
      },
      counter(c, _e, lv) { if (lv >= 3 && c.s.t < get(c, 'till', -1)) c.mem.till = Math.min(get(c, 'from') + 9, get(c, 'till') + 2); },
      tick(c, dt) { const h = get(c, 'h'); if (h > 0 && every(c, 'hg', dt, 0.5)) { c.mem.h = 0; c.heal(h); c.fx('spirit.trail', 0.5); } },
    }),
  soul('cloudhorse', '野马', 'boat-still', 'gallop', 'drift',
    (lv) => `船停着的时候，野马替你跑：船速低于每秒 2.5 米时，每 ${t(v(lv, [5, 4.5, 4]))} 秒有一群从云上踏过去，伤 ${t(v(lv, [0.28, 0.34, 0.4]))}，顺便把船往前带一把。` + (lv >= 3 ? '船真跑起来，它们就歇在你的弦上：船速过 6 时，张力轻一成。' : ''), {
      tick(c, dt, lv) { if (c.s.phase !== 'fight' || c.s.boat.speed >= 2.5 || !every(c, 'g', dt, v(lv, [5, 4.5, 4]))) return; hit(c, 'cloudhorse', v(lv, [0.28, 0.34, 0.4])); c.boat({ thrust: 2 }); c.fx('wind.trail', 0.7); },
      modTension: (c, x, lv) => (lv >= 3 && c.s.boat.speed > 6 ? x * 0.9 : x),
    }),
  soul('coinflip', '朝三暮四', 'skill-cost', 'defer', 'heavy',
    (lv) => `放主动技，花掉的劲先还你 ${v(lv, [50, 65, 80])}%，6 秒后再来收。总数一点没变，可你就是高兴。到时劲不够，差的按每 10 点收 1 点弦韧。` + (lv >= 3 ? '来收账时鱼要是正翻着白肚，大家都高兴，这笔就免了。' : ''), {
      skill(c, e, lv) {
        const d = skillOf(c, e.id); if (!d || d.perFight || d.cost <= 0) return; const x = d.cost * c.stats.cost * v(lv, [0.5, 0.65, 0.8]);
        c.jin(x); c.fx('gold.mark', 0.4);
        c.after(6, (k) => { if (!live(k) || (lv >= 3 && broken(k))) return; const lack = Math.max(0, x - k.s.jin); k.jin(-Math.min(x, k.s.jin)); if (lack > 1) k.hurt(lack / 10, 'debt', ['soul']); });
      },
    }),
  soul('blimp', '无用之用', 'idle-ready', 'float', 'rig',
    (lv) => `没用上的才最有用：每 4 秒点一次数，每有一个冷却好了却没放的主动技，大瓠就替你浮一浮鱼：架势 ${t(v(lv, [0.6, 0.8, 1]))}、伤 0.05。` + (lv >= 3 ? '四个全闲着时，瓠胀到最大：鱼想往下扎的招，头刚低下去就被托了回来（每 12 秒一次）。' : ''), {
      tick(c, dt, lv) {
        if (c.s.phase !== 'fight' || !every(c, 'g', dt, 4)) return; const n = idle(c); if (!n) return;
        crack(c, 'blimp', v(lv, [0.6, 0.8, 1]) * n); hit(c, 'blimp', 0.05 * n); c.fx('gold.ring', 0.3 + 0.1 * n);
      },
      move(c, m, lv) { if (lv < 3 || !tagged(m, 'deep') || idle(c) < 4 || c.s.t < get(c, 'cut', -1)) return; c.after(0.25, (k) => { if (same(k, m) && k.interrupt('cancel')) { k.mem.cut = k.s.t + 12; k.fx('gold.shield', 0.9); } }); },
    }),
  soul('parasol', '饮露', 'still', 'fast', 'frost',
    (lv) => `收、放、顿都不碰时，你在吸风饮露：每静满 1 秒，得 ${t(v(lv, [1, 1.4, 1.8]))} 点劲，鱼身上落 1 层寒。` + (lv >= 3 ? '一口气静满 3 秒，它也跟着入了定，当场冻住（每 16 秒一次）。' : ''), {
      tick(c, dt, lv) {
        if (!live(c) || !quiet(c)) { c.mem.q = c.mem.s = 0; return; }
        c.mem.q = get(c, 'q') + dt; if (every(c, 's', dt, 1)) { c.jin(v(lv, [1, 1.4, 1.8])); c.status('chill', 1); c.fx('ice.rain', 0.4); }
        if (lv >= 3 && c.mem.q >= 3 && icd(c, 'cd', 16)) { c.status('freeze', 1); c.fx('ice.field', 0.9); }
      },
    }),
  soul('phoenixkoi', '不将就', 'perfect', 'purist', 'volt',
    (lv) => `非完美不食。完美拆招伤 ${t(v(lv, [0.6, 0.85, 1.1]))}，连着完美每次再加两成半（至多加一倍）；只是化解则倒扣 3 点劲，从头数起。` + (lv >= 3 ? '连着五次完美，它终于肯落脚：架势 30，然后重新开始挑剔。' : ''), {
      judge(c, e, lv) {
        if (e.grade !== 'perfect') { c.mem.n = 0; if (e.grade === 'good') c.jin(-3); return; }
        c.mem.n = get(c, 'n') + 1; hit(c, 'phoenixkoi', v(lv, [0.6, 0.85, 1.1]) * (1 + Math.min(1, 0.25 * (c.mem.n - 1)))); c.fx('fire.trail', 0.5);
        if (lv >= 3 && c.mem.n >= 5) { c.mem.n = 0; crack(c, 'phoenixkoi', 30); c.fx('fire.burst', 1.3); }
      },
    }),
  soul('glider', '旬五', 'cycle', 'repay', 'flow',
    (lv) => `放出去的线不算丢。风每十五秒回来一趟，把这阵子放掉的线捎回来：拉近其中 ${v(lv, [18, 23, 28])}%（至多 9 米，近了折成架势），每米再伤 ${String(v(lv, [0.02, 0.028, 0.035]))}。` + (lv >= 3 ? '风到时你若仍在放线，它就不进门了，带着这份连本带利再飞十五秒：数目涨五成。' : ''), {
      tick(c, dt, lv) {
        const o = c.s.line.out, up = o - get(c, 'last', o); c.mem.last = o; if (!live(c)) return;
        if (c.input.give && up > 0) c.mem.sum = Math.min(120, get(c, 'sum') + up); if (!every(c, 'g', dt, 15)) return;
        const x = get(c, 'sum'); if (x < 2) return; if (lv >= 3 && c.input.give) { c.mem.sum = Math.min(120, x * 1.5); c.fx('wind.ring', 0.8); return; }
        c.mem.sum = 0; tug(c, 'glider', Math.min(9, x * v(lv, [0.18, 0.23, 0.28]))); hit(c, 'glider', x * v(lv, [0.02, 0.028, 0.035])); c.fx('wind.burst', 0.6 + x * 0.01);
      },
    }),
  soul('pipeorgan', '吹万', 'song', 'variety', 'remix',
    (lv) => `风吹万窍，声声不同才好听：奏出一首和上一首不同的曲，伤 ${t(v(lv, [0.2, 0.26, 0.32]))}，连着不重样每首再加 0.12（至多加 3 次）；重了就从头来。` + (lv >= 3 ? '连乱弹也算曲：十个音还凑不成一首，天籁便替你收尾，伤 0.6，得 5 点劲。' : ''), {
      song(c, e, lv) {
        c.mem.x = 0; if (e.echo) return; const id = [...e.id].reduce((a, x) => (a * 31 + x.charCodeAt(0)) % 1e9, 7); c.mem.k = id === get(c, 'id') ? 0 : Math.min(4, get(c, 'k') + 1);
        c.mem.id = id; if (c.mem.k) { hit(c, 'pipeorgan', v(lv, [0.2, 0.26, 0.32]) + 0.12 * (c.mem.k - 1)); c.fx('sound.trail', 0.4 + 0.1 * c.mem.k); }
      },
      note(c, _n, lv) { if (lv < 3 || !live(c)) return; c.mem.x = get(c, 'x') + 1; if (c.mem.x < 10) return; c.mem.x = 0; hit(c, 'pipeorgan', 0.6); c.jin(5); c.fx('sound.burst', 0.8); },
    }),
  soul('updraft', '扶一把', 'over', 'updraft', 'heavy',
    (lv) => `张力冲过头的那一刻，扶摇从底下托住你：${t(v(lv, [1.2, 1.5, 1.8]))} 秒内崩区不伤弦，鱼反被掀起来，架势 ${v(lv, [15, 20, 25])}（每 8 秒一次）。` + (lv >= 3 ? '被托着时拆中一招，就把它整个抛上天：伤 4.5，拉近 4 米（近了折成架势），托举立刻可以再来。' : ''), {
      zone(c, e, lv) { if (e.to !== 'over' || !live(c) || !icd(c, 'cd', 8)) return; c.mem.till = c.s.t + v(lv, [1.2, 1.5, 1.8]); crack(c, 'updraft', v(lv, [15, 20, 25])); c.fx('wind.field', 1); },
      // 事件与结算的先后不保证，崩区第一口伤也算在托举里
      modHurt(c, d) { if (d.src === 'over' && (c.s.t < get(c, 'till', -1) || c.s.t >= get(c, 'cd', -1))) d.amount = 0; },
      counter(c, _e, lv) { if (lv < 3 || c.s.t >= get(c, 'till', -1)) return; c.mem.till = c.mem.cd = -1; hit(c, 'updraft', 4.5); tug(c, 'updraft', 4); c.fx('wind.burst', 1.3); },
    }),
  soul('prismdragon', '虹吸', 'level', 'siphon', 'any',
    (lv) => `你的弦韧与它的精力成了一根管子的两头，每 2 秒往低处淌一次：它的比例高，就淌给你 ${t(v(lv, [0.3, 0.4, 0.5]))} 弦韧，并伤它 0.08；你的高，就淌掉你 0.4 弦韧，伤它 ${t(v(lv, [0.2, 0.25, 0.3]))}。弦韧不到三成时只进不出。` + (lv >= 3 ? '两头恰好齐平（相差不到百分之四）时虹现 6 秒：两头一起往你这边淌（每 18 秒一次）。' : ''), {
      tick(c, dt, lv) {
        if (!live(c)) return; const d = stamf(c) - hpf(c), h = v(lv, [0.3, 0.4, 0.5]), x = v(lv, [0.2, 0.25, 0.3]);
        if (lv >= 3 && Math.abs(d) < 0.04 && icd(c, 'cd', 18)) { c.mem.till = c.s.t + 6; c.fx('spirit.beam', 1.4); }
        if (!every(c, 'g', dt, c.s.t < get(c, 'till', -1) ? 1 : 2)) return;
        if (c.s.t < get(c, 'till', -1)) { c.heal(h); hit(c, 'prismdragon', x); } else if (d > 0) { c.heal(h); hit(c, 'prismdragon', 0.08); } else if (hpf(c) > 0.3) { c.hurt(0.4, 'cost', ['soul']); hit(c, 'prismdragon', x); }
      },
    }),
  soul('crescendo', '同飞', 'breakEnd', 'soar', 'any',
    (lv) => `鱼每次破势翻过身来，你们便一同离了水面，飞 ${v(lv, [8, 10, 12])} 秒。天上一切都倒着来：张力不会过满，弦伤有一半倒成回复，放线反而把它拉近，每秒 ${t(v(lv, [1, 1.3, 1.6]))} 米（近了折成架势）、伤 ${t(v(lv, [0.25, 0.35, 0.45]))}。` + (lv >= 3 ? '在天上拆中一招，便再往上一层：架势 10，多飞 3 秒，这一趟至多飞三十秒。九万里就是这么来的。' : ''), {
      breakEnd(c, lv) { c.mem.from = c.s.t; c.mem.till = c.s.t + v(lv, [8, 10, 12]); c.buff('soul:crescendo', '同飞', v(lv, [8, 10, 12]), { max: 1 }); c.time(0.5, 0.8); c.fx('wind.field', 2); },
      modTension: (c, x) => (up(c) ? Math.min(0.79, x) : x),
      modHurt(c, d) { if (!up(c) || owed(d.src)) return; c.mem.h = get(c, 'h') + d.amount * 0.5; d.amount = 0; },
      tick(c, dt, lv) {
        const h = get(c, 'h'); if (h > 0 && every(c, 'hg', dt, 0.5)) { c.mem.h = 0; c.heal(h); } if (!up(c) || !live(c) || !c.input.give) return;
        if (every(c, 'g', dt, 0.5)) { tug(c, 'crescendo', 0.5 * v(lv, [1, 1.3, 1.6])); hit(c, 'crescendo', 0.5 * v(lv, [0.25, 0.35, 0.45])); }
      },
      counter(c, _e, lv) { if (lv < 3 || !up(c)) return; const n = Math.min(get(c, 'from') + 30, get(c, 'till') + 3); c.mem.till = n; c.buff('soul:crescendo', '同飞', n - c.s.t, { max: 1 }); crack(c, 'crescendo', 10); c.fx('wind.ring', 1.2); },
    }, { tags: ['great'] }),
]);

const up = (c: FightCtx) => c.s.t < get(c, 'till', -1);
/** 冷却好了却没用的主动技个数（末位是绝技，不算） */
function idle(c: FightCtx) { let n = 0; for (let i = 0; i < c.loadout.actives.length; i++) { const x = c.s.cds[i]; if (x && (x.t <= 0 || (x.charges ?? 0) > 0)) n++; } return n; }
