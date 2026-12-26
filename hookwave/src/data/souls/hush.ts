// 北冥鱼魄：残血、代价、禁用某个动作。安静的东西都要拿什么去换。
import type { SpeciesId } from '../../core/types';
import type { FightCtx, Note, Passive, StatusId } from '../../sim/fight/api';
import { broken, cancel, crack, every, get, hit, hpf, icd, live, owed, quiet, same, soul, t, taut, telling, tug, v } from './aurora';

const DEBUFFS: StatusId[] = ['chill', 'charge', 'bleed', 'snare', 'drunk', 'fear', 'mark', 'burn', 'weak'];
const LEARN = 't_', VOTE = 'n_';
const costOf = (c: FightCtx, id: string) => c.loadout.actives.find((a) => a.def.id === id);

/** 千我开票：谁票多听谁的 */
const act = (c: FightCtx, n: Note, lv: number) => {
  if (n === 0) tug(c, 'choir', v(lv, [5, 6.5, 8])); else if (n === 1) c.heal(v(lv, [3, 4, 5])); else if (n === 2) crack(c, 'choir', v(lv, [9, 12, 15]));
  else if (n === 3) hit(c, 'choir', v(lv, [1.6, 2.2, 2.8])); else c.jin(v(lv, [15, 20, 25]));
};
const gape = (c: FightCtx, lv: number, self: boolean) => { hit(c, 'bottomless', v(lv, [0.4, 0.5, 0.6]) + (self ? 0.5 : 0.2 * Math.min(3, c.s.companions.length))); c.fx('blood.burst', 0.8); };

export const SOULS_HUSH: Record<SpeciesId, Passive> = Object.fromEntries([
  soul('speck', '随水', 'run-out', 'follow', 'drift',
    (lv) => `鱼每拖远 ${v(lv, [10, 9, 8])} 米，芥舟就自己漂上去一步：拉近 ${t(v(lv, [1.2, 1.6, 2]))} 米（近了折成架势），存 1 格水（至多 3 格）。存满后下一次拆招，船尾一甩把水全泼出去：伤 ${t(v(lv, [1, 1.3, 1.6]))}、架势 4。` + (lv >= 3 ? '存满时它若正要出招，船会比它先到：那一招落空，水照样泼（每 10 秒一次）。' : ''), {
      tick(c, _dt, lv) {
        const d = c.s.line.dist, up = d - get(c, 'last', d); c.mem.last = d; if (!live(c)) return;
        c.mem.run = get(c, 'run') + Math.max(0, up);
        const g = v(lv, [10, 9, 8]); if (c.mem.run >= g) { c.mem.run -= g; c.mem.k = Math.min(3, get(c, 'k') + 1); c.boat({ thrust: 3 }); tug(c, 'speck', v(lv, [1.2, 1.6, 2])); c.fx('wind.trail', 0.4); }
        if (lv >= 3 && get(c, 'k') >= 3 && telling(c) && cancel(c, 'cut', 10)) splash(c, lv);
      },
      counter(c, _e, lv) { if (get(c, 'k') >= 3) splash(c, lv); },
    }),
  soul('blinkjelly', '不知死', 'snap', 'unaware', 'any',
    (lv) => `每场一次，弦断的那一刻，朝菌不知道已经断了：接下来 ${v(lv, [5, 6, 7])} 秒里弦伤一概不算，每拆中一招补回 8 点弦韧。时辰一到它会想起来，收走 8 点，还不上就真断了。` + (lv >= 3 ? '可要是这几秒里鱼先破了势，就没人会告诉它了：账免，再回 20 弦韧。' : ''), {
      snap(c, lv) { if (get(c, 'used')) return; c.mem.used = 1; c.mem.on = v(lv, [5, 6, 7]); c.time(0.5, 0.6); c.fx('spirit.shield', 1.2); return true; },
      modHurt(c, d) { if (get(c, 'on') > 0 && !owed(d.src)) d.amount = 0; },
      counter(c) { if (get(c, 'on') > 0) { c.heal(8); c.fx('spirit.mark', 0.7); } },
      break(c, lv) { if (lv >= 3 && get(c, 'on') > 0) { c.mem.on = 0; c.heal(20, true); c.fx('spirit.ring', 1); } },
      tick(c, dt) { if (get(c, 'on') <= 0) return; c.mem.on = get(c, 'on') - dt; if (c.mem.on <= 0 && live(c)) c.hurt(8, 'debt', ['soul']); },
    }),
  soul('hatchetfish', '看星星', 'shallow', 'stargaze', 'any',
    (lv) => `把鱼抬到水下 9 米以内，它就忍不住抬头看星星：每看 3 秒走一次神，掉架势 ${t(v(lv, [2.4, 3.1, 3.8]))}，你趁机得 3 点劲。` + (lv >= 3 ? '贴着水面时它看得入迷，起手的那一招会忘了出（每 14 秒一次）。所以把竿抬高些。' : ''), {
      tick(c, dt, lv) {
        if (c.s.phase !== 'fight' || c.s.fish.y < -9) return;
        if (every(c, 'g', dt, 3)) { crack(c, 'hatchetfish', v(lv, [2.4, 3.1, 3.8])); c.jin(3); c.fx('spirit.mark', 0.5); }
        if (lv >= 3 && c.s.fish.y > -2.5 && telling(c) && cancel(c, 'cut', 14)) c.fx('spirit.rain', 0.8);
      },
    }),
  soul('puddlecarp', '斗水', 'give', 'sip', 'flow',
    (lv) => `弦韧不到六成时，每放线 1.5 秒就讨到一斗水：回 ${t(v(lv, [0.9, 1.2, 1.5]))} 弦韧。` + (lv >= 3 ? '弦韧够用时讨来的水不喝，存进车辙（至多 6 斗），等鱼破势一次泼出去，每斗伤 0.87、拉近 1 米（近了折成架势）。' : ''), {
      tick(c, dt, lv) {
        if (!live(c) || !c.input.give || !every(c, 's', dt, 1.5)) return;
        if (hpf(c) < 0.6) { c.heal(v(lv, [0.9, 1.2, 1.5])); c.fx('water.ring', 0.4); } else if (lv >= 3) c.mem.dou = Math.min(6, get(c, 'dou') + 1);
      },
      break(c, lv) { const n = get(c, 'dou'); if (lv < 3 || !n) return; c.mem.dou = 0; hit(c, 'puddlecarp', 0.87 * n); tug(c, 'puddlecarp', n); c.fx('water.burst', 0.5 + n * 0.15); },
    }),
  soul('blackpearl', '玄珠', 'no-skill', 'find', 'rig',
    (lv) => `越找越没有，不找它就在：连着 ${v(lv, [8, 7, 6])} 秒不用任何技能，会捡到一颗玄珠，得 ${v(lv, [5, 6, 8])} 点劲，所有技能冷却少 ${t(v(lv, [1.5, 2, 2.5]))} 秒。` + (lv >= 3 ? '每捡到第二颗，还你一次机关；没带机关就折成 14 点劲。' : ''), {
      skill(c) { c.mem.i = 0; },
      tick(c, dt, lv) {
        if (!live(c) || !every(c, 'i', dt, v(lv, [8, 7, 6]))) return;
        c.jin(v(lv, [5, 6, 8])); c.cooldown('all', v(lv, [1.5, 2, 2.5])); c.fx('ink.ring', 0.7);
        c.mem.n = get(c, 'n') + 1; if (lv >= 3 && c.mem.n >= 2) { c.mem.n = 0; if (!c.charge('gadget', 1)) c.jin(14); }
      },
    }),
  soul('tripodfish', '问鼎', 'counter', 'tripod', 'heavy',
    (lv) => `接连拆中三招，且每招手法都和上一招不同，便立起一鼎：伤 ${t(v(lv, [1.5, 2, 2.5]))}，此后 ${v(lv, [10, 12, 14])} 秒满区与崩区伤弦减半。` + (lv >= 3 ? '失手只折一足，不必从头再来；鼎还立着时又立一鼎，便是问鼎：架势 60。' : '中途失手则要重凑。'), {
      counter(c, e, lv) {
        const now = [...e.tech].reduce((a, x) => a * 31 + x.charCodeAt(0), 7); // 手法名折成数字，mem 只存数
        if (now === get(c, 'a')) return; c.mem.a = now; c.mem.n = get(c, 'n') + 1; if (c.mem.n < 3) return;
        const up = c.s.t < get(c, 'till', -1); c.mem.n = 0; c.mem.till = c.s.t + v(lv, [10, 12, 14]);
        hit(c, 'tripodfish', v(lv, [1.5, 2, 2.5])); if (lv >= 3 && up) crack(c, 'tripodfish', 60); c.fx('iron.shield', up ? 1.4 : 0.8);
      },
      fail(c, _e, lv) { if (lv >= 3) c.mem.n = Math.max(0, get(c, 'n') - 1); else c.mem.n = c.mem.a = 0; },
      modHurt(c, d) { if ((d.src === 'red' || d.src === 'over') && c.s.t < get(c, 'till', -1)) d.amount *= 0.5; },
    }),
  soul('fossilfish', '枯骨', 'low', 'boneless', 'heavy',
    (lv) => `弦韧头一回跌破三成时，化作枯骨 ${v(lv, [7, 9, 11])} 秒：骨头不怕疼，弦伤全免，改从劲里扣，每挡 10 点扣 ${v(lv, [6, 5, 4])} 点；你的伤害 +${v(lv, [10, 14, 18])}%。劲一见底就散架。` + (lv >= 3 ? '时辰到了也不必散：每秒付 5 点劲就还能站着，往后每一秒都比上一秒多要 2 点。' : ''), {
      low(c, lv) { if (get(c, 'used')) return; c.mem.used = 1; c.mem.on = v(lv, [7, 9, 11]); c.fx('spirit.shield', 1); },
      modHurt(c, d, lv) { if (get(c, 'on') > 0 && !owed(d.src)) { c.mem.pay = get(c, 'pay') + d.amount * v(lv, [0.6, 0.5, 0.4]); d.amount = 0; } },
      modDamage(c, d, lv) { if (get(c, 'on') > 0) d.inc += v(lv, [0.1, 0.14, 0.18]); },
      tick(c, dt, lv) {
        if (get(c, 'on') <= 0) return; const p = get(c, 'pay'), dry = p > c.s.jin; if (p > 0) { c.mem.pay = 0; c.jin(-p); }
        c.mem.on = dry ? 0 : get(c, 'on') - dt; if (c.mem.on > 0) return;
        const due = 5 + 2 * get(c, 'over'); if (lv >= 3 && live(c) && c.s.jin >= due) { c.jin(-due); c.mem.over = get(c, 'over') + 1; c.mem.on = 1; } else c.fx('spirit.shatter', 0.8);
      },
    }),
  soul('vampiresquid', '翻面', 'zone', 'flip', 'flow',
    (lv) => `弦由松转紧、顶进满区时，披风翻出里子，扎它一下：伤 ${t(v(lv, [0.35, 0.45, 0.55]))}；由紧转松、落回柔区时又裹住你：清掉一个负面，回 1.5 弦韧。两面各每 5 秒一次。` + (lv >= 3 ? '6 秒内连翻两面，你就从它眼里消失了：它手头那一招当场落空（每 14 秒一次）。' : ''), {
      zone(c, e, lv) {
        if (!live(c)) return; const out = e.to === 'red' && e.from !== 'over', into = e.to === 'loose' || e.to === 'slack' && e.from !== 'loose';
        if (out && icd(c, 'o', 5)) { hit(c, 'vampiresquid', v(lv, [0.35, 0.45, 0.55])); c.fx('ink.burst', 0.6); }
        else if (into && icd(c, 'i', 5)) { const b = c.s.buffs.find((x) => x.bad); if (b) c.unbuff(b.id); c.heal(1.5); c.fx('ink.shield', 0.6); } else return;
        const side = out ? 1 : 2, two = get(c, 'side') !== side && c.s.t - get(c, 'at', -99) < 6; c.mem.side = side; c.mem.at = c.s.t;
        if (lv >= 3 && two) cancel(c, 'cut', 14);
      },
    }),
  soul('bottomless', '喂我', 'companion', 'feed', 'crew',
    (lv) => `役鱼每出手 ${v(lv, [6, 5, 4])} 次，就顺手喂它一口；喂饱了它自己张嘴：伤 ${t(v(lv, [0.4, 0.5, 0.6]))}，场上每有一条役鱼再加 0.2，至多 0.6（每 2.5 秒至多一口）。` + (lv >= 3 ? '没人喂它，它就吃你的弦：身边没有役鱼时，每 8 秒吞掉 2 点弦韧，咬出伤 1.1。弦韧不到四成它会忍着。' : ''), {
      companion(c, _e, lv) { c.mem.n = get(c, 'n') + 1; if (c.mem.n >= v(lv, [6, 5, 4]) && icd(c, 'cd', 2.5)) { c.mem.n = 0; gape(c, lv, false); } },
      tick(c, dt, lv) { if (lv < 3 || !live(c) || c.s.companions.length || hpf(c) < 0.4 || !every(c, 'h', dt, 8)) return; c.hurt(2, 'cost', ['soul']); gape(c, lv, true); },
    }),
  soul('patchwork', '缝合', 'status', 'stitch', 'frost',
    (lv) => `给鱼叠上一种状态时，顺手走一针，把它身上的另一种状态也缝牢：多 1 层，时间从头算起（间隔 ${t(v(lv, [1.8, 1.5, 1.2]))} 秒）。` + (lv >= 3 ? '缝满六针便抽线收口：它身上每一层状态各勒出伤 0.42（至多 1.8），状态一层不少。' : ''), {
      status(c, e, lv) {
        if (!live(c) || e.stacks <= 0 || get(c, 'mute') || c.s.t < get(c, 'cd', -1)) return;
        const o = DEBUFFS.filter((x) => x !== e.id && c.stacks(x) > 0); if (!o.length) return;
        c.mem.cd = c.s.t + v(lv, [1.8, 1.5, 1.2]); c.mem.mute = 1; c.status(c.rng.pick(o), 1); c.mem.mute = 0; c.fx('blood.chain', 0.4);
        c.mem.n = get(c, 'n') + 1; if (lv >= 3 && c.mem.n >= 6) { c.mem.n = 0; hit(c, 'patchwork', Math.min(1.8, 0.42 * DEBUFFS.reduce((a, x) => a + c.stacks(x), 0))); c.fx('blood.shatter', 1); }
      },
    }),
  soul('shadowray', '影外影', 'skill', 'replay', 'volt',
    (lv) => `影子跟着你学：每放 ${v(lv, [4, 3, 3])} 个主动技，1.2 秒后它把最后那个免费再放一遍，代价是 3 点弦韧。绝技它学不会。` + (lv >= 3 ? '影子出手时鱼若正在出招，影子的影子会替你把那一招化解掉（每 12 秒一次）。' : ''), {
      skill(c, e, lv) {
        if (get(c, 'mute') || e.tags.includes('ult') || !costOf(c, e.id) || costOf(c, e.id)!.def.perFight) return;
        c.mem.n = get(c, 'n') + 1; if (c.mem.n < v(lv, [4, 3, 3])) return; c.mem.n = 0;
        c.after(1.2, (k) => {
          if (!live(k)) return; k.hurt(3, 'cost', ['soul']); k.mem.mute = 1; k.cast(e.id, true); k.mem.mute = 0; k.fx('ink.trail', 0.9);
          if (lv >= 3 && k.s.move && k.s.move.phase !== 'end' && icd(k, 'cut', 12)) k.interrupt('counter', 'good');
        });
      },
    }),
  soul('whitenoise', '七窍', 'strike', 'drill', 'volt',
    (lv) => `每一记沉得住气的顿竿（离上一记不少于 0.8 秒）替它凿开一窍。凿满七窍：架势 ${v(lv, [47, 61, 76])}、伤 2.2，随后歇 14 秒。` + (lv >= 3 ? '若凿到第六窍肯停手 5 秒，它会睁开眼看你：不伤它，回你 8 弦韧、18 点劲，下一次失手不疼。' : ''), {
      strike(c, _e, lv) {
        const gap = c.s.t - get(c, 'at', -9); c.mem.at = c.s.t; if (!live(c) || gap < 0.8 || c.s.t < get(c, 'sleep', -1)) return;
        c.mem.n = get(c, 'n') + 1; if (c.mem.n < 7) return;
        c.mem.n = 0; c.mem.sleep = c.s.t + 14; crack(c, 'whitenoise', v(lv, [47, 61, 76])); hit(c, 'whitenoise', 2.2); c.fx('thunder.shatter', 1);
      },
      tick(c, _dt, lv) { if (lv < 3 || !live(c) || get(c, 'n') !== 6 || c.s.t - get(c, 'at') < 5) return; c.mem.n = 0; c.mem.sleep = c.s.t + 14; c.mem.eye = 1; c.heal(8); c.jin(18); c.fx('spirit.ring', 1.2); },
      modHurt(c, d) { if (d.src === 'miss' && get(c, 'eye')) { d.amount = 0; c.mem.eye = 0; } },
    }),
  soul('blinkmarlin', '南北', 'lean', 'alternate', 'drift',
    (lv) => `竿从一侧甩到另一侧（隔不超过 5 秒）算一步，走满 ${v(lv, [4, 4, 3])} 步，船从南边倏地到了北边：拉近 ${t(v(lv, [2, 2.5, 3]))} 米（近了折成架势），伤 ${t(v(lv, [0.35, 0.45, 0.55]))}（每 9 秒一次）。` + (lv >= 3 ? '到的时候它若正横着切，船恰好堵在前头，这一招就算你拆了。' : ''), {
      tick(c, _dt, lv) {
        const x = c.input.lean[0]; if (!live(c) || Math.abs(x) < 0.6) return; const d = x > 0 ? 1 : -1; if (d === get(c, 'd')) return;
        c.mem.n = c.s.t - get(c, 'at', -99) <= 5 ? get(c, 'n') + 1 : 1; c.mem.d = d; c.mem.at = c.s.t;
        if (c.mem.n < v(lv, [4, 4, 3]) || !icd(c, 'cd', 9)) return;
        c.mem.n = 0; c.boat({ thrust: 6 }); tug(c, 'blinkmarlin', v(lv, [2, 2.5, 3])); hit(c, 'blinkmarlin', v(lv, [0.35, 0.45, 0.55])); c.fx('wind.beam', 0.9);
        const m = c.s.move; if (lv >= 3 && m && m.phase !== 'end' && (m.def.tags ?? []).includes('lateral')) c.interrupt('counter', 'good');
      },
    }),
  soul('quietwhale', '希声', 'song', 'hush', 'remix',
    (lv) => `曲成之后 2.5 秒内，若能收、放、顿都不碰，静满 ${t(v(lv, [1, 0.9, 0.8]))} 秒，那首曲会再无声地响一遍：伤 ${t(v(lv, [0.5, 0.7, 0.9]))}、架势 ${t(v(lv, [2, 2.5, 3]))}。` + (lv >= 3 ? '无声处它听得最入神：正起手的招会忘了出（每 12 秒一次）。' : ''), {
      song(c, e) { if (!e.echo) { c.mem.till = c.s.t + 2.5; c.mem.q = 0; } },
      tick(c, dt, lv) {
        if (!live(c) || c.s.t > get(c, 'till', -1)) return; if (!quiet(c)) { c.mem.q = 0; return; }
        c.mem.q = get(c, 'q') + dt; if (c.mem.q < v(lv, [1, 0.9, 0.8])) return;
        c.mem.till = -1; hit(c, 'quietwhale', v(lv, [0.5, 0.7, 0.9])); crack(c, 'quietwhale', v(lv, [2, 2.5, 3])); c.fx('sound.field', 0.7); if (lv >= 3 && telling(c)) cancel(c, 'cut', 12);
      },
    }),
  soul('choir', '表决', 'note', 'vote', 'remix',
    (lv) => `一千个我各有主张。每拆中 ${v(lv, [4, 3, 3])} 招开一次票，看这阵子你弦上哪个音最多：收则拉近 ${t(v(lv, [5, 6.5, 8]))} 米（近了折成架势），放则回 ${t(v(lv, [3, 4, 5]))} 弦韧，倾则架势 ${v(lv, [32, 43, 54])}，顿则伤 ${t(v(lv, [1.6, 2.2, 2.8]))}，静则得 ${v(lv, [15, 20, 25])} 点劲。` + (lv >= 3 ? '要是有几家平票，谁也不肯让，那就几家一起办。' : '平票时听先开口的。'), {
      note(c, n) { c.mem[VOTE + n] = get(c, VOTE + n) + 1; },
      counter(c, _e, lv) {
        c.mem.n = get(c, 'n') + 1; if (c.mem.n < v(lv, [4, 3, 3])) return; c.mem.n = 0;
        const all: Note[] = [0, 1, 2, 3, 4], top = Math.max(...all.map((x) => get(c, VOTE + x))), win = all.filter((x) => get(c, VOTE + x) === top && top > 0);
        for (const x of all) c.mem[VOTE + x] = 0; for (const x of lv >= 3 ? win : win.slice(0, 1)) act(c, x, lv); c.fx('sound.rain', 0.5 + 0.2 * win.length);
      },
    }),
  soul('coelacanth', '旧钩', 'tow', 'sethook', 'drift',
    (lv) => `它拖着你跑得越远，那只旧钩咬得越深：船与线每多走 ${v(lv, [26, 22, 18])} 米，钩入一寸，伤 ${t(v(lv, [0.9, 1.2, 1.5]))}、流血 1 层，脱钩退 8。` + (lv >= 3 ? '咬满五寸，就轮到你拖它了：架势 18，拽回 6 米（近了折成架势），从头再咬。' : ''), {
      tick(c, dt, lv) {
        const d = c.s.line.dist, up = Math.max(0, d - get(c, 'last', d)); c.mem.last = d; if (!live(c)) return;
        c.mem.m = get(c, 'm') + up + (c.s.boat.towed || c.s.boat.speed > 2.5 ? c.s.boat.speed * dt : 0);
        const g = v(lv, [26, 22, 18]); if (c.mem.m < g) return; c.mem.m -= g; hit(c, 'coelacanth', v(lv, [0.9, 1.2, 1.5])); c.status('bleed', 1); c.unhook(-8); c.fx('iron.mark', 0.6);
        c.mem.n = get(c, 'n') + 1; if (lv >= 3 && c.mem.n >= 5) { c.mem.n = 0; crack(c, 'coelacanth', 18); tug(c, 'coelacanth', 6); c.fx('iron.chain', 1.3); }
      },
    }),
  soul('feedback', '以彼之道', 'fail', 'steal', 'any',
    (lv) => `你在哪种手法上失过手，无名就把它学走。那种手法再来时由它替你出手，${lv >= 2 ? '必成完美' : '必能化解'}，收你 ${v(lv, [5, 4, 4])} 点弦韧。` + (lv >= 3 ? '学到的整场不忘。只是它替过一回，就要看你亲手拆中一招，才肯再替下一回（每 7 秒至多一次）。' : '替一次就忘，再错再学。'), {
      fail(c, e) { c.mem[LEARN + e.tech] = 1; c.fx('ink.mark', 0.6); },
      judge(c, e) { if (e.grade !== 'miss' && e.via !== 'gadget' && e.via !== 'song') c.mem.owe = 0; },
      move(c, m, lv) {
        if (!get(c, LEARN + m.tech) || c.s.t < get(c, 'cd', -1) || get(c, 'owe')) return;
        c.after(m.tell + 0.2, (k) => { if (!same(k, m) || !k.interrupt('counter', lv >= 2 ? 'perfect' : 'good')) return; k.mem.cd = k.s.t + (lv >= 3 ? 7 : 0); if (lv < 3) k.mem[LEARN + m.tech] = 0; else k.mem.owe = 1; k.hurt(v(lv, [5, 4, 4]), 'cost', ['soul']); k.fx('ink.burst', 1.2); });
      },
    }, { tags: ['great'] }),
  soul('atlas', '鲲背', 'stage', 'turnover', 'any',
    (lv) => `鱼每进入新的斗志，你脚下的鲲就翻一次身：弦韧回 20，全部冷却清零，鱼被掀出水面，架势 ${v(lv, [25, 34, 42])}，拉近 8 米（近了折成架势）。` + (lv >= 3 ? '翻身后 12 秒，弦就搭在鲲背上：无论你怎么收放，张力都只在正区里走。' : ''), {
      stage(c, e, lv) {
        if (e.stage < 2) return; c.heal(20, true); c.cooldown('all', 99); crack(c, 'atlas', v(lv, [25, 34, 42])); tug(c, 'atlas', 8); c.mem.till = c.s.t + 12; c.time(0.35, 1); c.fx('water.field', 2.5); c.fx('spirit.ring', 2);
      },
      modTension: (c, x, lv) => (lv >= 3 && c.s.t < get(c, 'till', -1) && c.s.phase === 'fight' ? Math.min(0.78, Math.max(0.42, x)) : x),
    }, { tags: ['great'] }),
]);

function splash(c: FightCtx, lv: number) { c.mem.k = 0; hit(c, 'speck', v(lv, [1, 1.3, 1.6])); crack(c, 'speck', 4); c.fx('water.burst', 0.9); }
