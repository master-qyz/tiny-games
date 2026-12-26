// 霜门鱼魄：冻、碎、延时。前半是三片北海共用的小件（beiming、tianhai 也从这里取）。
import type { SchoolId, SpeciesId } from '../../core/types';
import { powerAt, type ActiveMove, type FightCtx, type Hooks, type Passive } from '../../sim/fight/api';

// ───── 小件 ─────
/** 按阶取值 */
export const v = (lv: number, a: readonly [number, number, number]) => a[Math.max(1, Math.min(3, Math.round(lv))) - 1]!;
export const t = (x: number) => String(+x.toFixed(2));
export const live = (c: FightCtx) => c.s.phase === 'fight' || c.s.phase === 'broken';
export const broken = (c: FightCtx) => c.s.phase === 'broken';
export const hpf = (c: FightCtx) => c.s.line.hp / Math.max(1, c.s.line.hpMax);
export const stamf = (c: FightCtx) => c.s.fish.stamina / Math.max(1, c.s.fish.staminaMax);
export const taut = (c: FightCtx) => c.s.line.zone === 'red' || c.s.line.zone === 'over';
/** 正在前兆里的招 */
export const telling = (c: FightCtx) => { const m = c.s.move; return m && m.phase === 'tell' ? m : undefined; };
/** 羽：收、放、顿都不碰（倾竿不算） */
export const quiet = (c: FightCtx) => !c.input.reel && !c.input.give && !c.input.strike;
export const get = (c: FightCtx, k: string, d = 0) => c.mem[k] ?? d;
/** 每 sec 秒为真一次 */
export const every = (c: FightCtx, k: string, dt: number, sec: number) => { const x = get(c, k) + dt; if (x >= sec) { c.mem[k] = x - sec; return true; } c.mem[k] = x; return false; };
/** 内置冷却：可用则占用并返回 true */
export const icd = (c: FightCtx, k: string, sec: number) => { if (c.s.t < get(c, k, -1)) return false; c.mem[k] = c.s.t + sec; return true; };
/** 作废眼下这一招，成功才吃内置冷却 */
export const cancel = (c: FightCtx, k: string, sec: number) => { if (c.s.t < get(c, k, -1) || !c.s.move || c.s.move.phase === 'end' || !c.interrupt('cancel')) return false; c.mem[k] = c.s.t + sec; return true; };
/** 还是刚才那一招吗：招式钩子里登记的延时回调要先确认 */
export const same = (c: FightCtx, m: ActiveMove) => !!c.s.move && c.s.move.id === m.id && c.s.move.phase !== 'end';
export const tagged = (m: ActiveMove, ...tags: string[]) => (m.def.tags ?? []).some((x) => tags.includes(x));
/** 伤害钩子里的绝对值换回「几秒标准消耗」，好存起来以后再放 */
export const unit = (c: FightCtx) => powerAt(c.loadout.gear);
/** 不由自主的付出（代价、欠账）不该再被免伤类鱼魄吃掉 */
export const owed = (src: string) => src === 'cost' || src === 'debt';
type Opt = Pick<Passive, 'mods' | 'tags' | 'bot'>;
export const soul = (sp: SpeciesId, name: string, on: string, verb: string, who: SchoolId | 'any', desc: (lv: number) => string, hooks: Hooks, o: Opt = {}): [SpeciesId, Passive] =>
  [sp, { id: 'soul:' + sp, name, max: 3, sig: { on, verb, for: who }, desc, hooks, ...o }];
export const hit = (c: FightCtx, sp: string, x: number, raw = false) => c.damage(x, 'soul:' + sp, { tags: ['soul'], raw });
export const crack = (c: FightCtx, sp: string, x: number) => c.posture(x, 'soul:' + sp);
/** 拉近。离船不到 12 米还硬拽，只会让它贴着船撒泼，多出的部分折成架势（4 米 ≈ 5 点） */
export const tug = (c: FightCtx, sp: string, m: number) => { const k = Math.max(0, Math.min(m, c.s.line.dist - 12)); if (k > 0) c.pull(k); if (m - k > 0.05) crack(c, sp, (m - k) * 1.25); };

// ───── 霜门 ─────
const MAO = { need: [8, 7, 6], dmg: [0.22, 0.27, 0.32] } as const;
const maolinRush = (c: FightCtx, lv: number) => { const n = v(lv, MAO.need); c.mem.n = 0; c.fx('water.rain', 0.8); for (let i = 0; i < 3; i++) c.after(0.12 * i, (k) => { hit(k, 'maolin', (n / 3) * v(lv, MAO.dmg)); }); };
const maolinJoin = (c: FightCtx, lv: number) => { const n = v(lv, MAO.need); c.mem.n = Math.min(n, get(c, 'n') + 1); if (c.mem.n >= n && lv < 3) maolinRush(c, lv); };

const PRE = 't_'; // 学过的手法记在 mem 里

export const SOULS_SHUANGMEN: Record<SpeciesId, Passive> = Object.fromEntries([
  soul('maolin', '冲滩', 'companion', 'swarm', 'bailin',
    (lv) => `拆中一招，或役鱼出手一次，就有一条毛鳞鱼聚到弦边。聚满 ${v(lv, MAO.need)} 条便一齐冲滩，每条伤 ${t(v(lv, MAO.dmg))}。` + (lv >= 3 ? '聚满后它们会等，等鱼下一次起手才冲，把那一招整个挤上岸作废（每 12 秒至多一次）。' : ''), {
      counter: (c, _e, lv) => maolinJoin(c, lv), companion: (c, _e, lv) => maolinJoin(c, lv),
      move(c, m, lv) { if (lv < 3 || get(c, 'n') < v(lv, MAO.need)) return; maolinRush(c, lv); c.after(0.2, (k) => { if (same(k, m)) cancel(k, 'cut', 12); }); },
    }),
  soul('bingtianshi', '翻脸', 'strike', 'ambush', 'jinglei',
    (lv) => `收、放、顿都不碰，安静满 0.6 秒，下一次顿竿就翻脸：伤 ${t(v(lv, [0.45, 0.6, 0.75]))}，并给鱼叠 ${v(lv, [2, 3, 4])} 层电荷。` + (lv >= 3 ? '翻脸那一下先把它身上原有的电荷当场引爆，不必等拆招。' : ''), {
      tick(c, dt) { if (!live(c) || c.input.reel || c.input.give) c.mem.q = 0; else if (!c.input.strike) c.mem.q = get(c, 'q') + dt; },
      strike(c, _e, lv) {
        const q = get(c, 'q'); c.mem.q = 0; if (q < 0.6) return;
        if (lv >= 3) { const n = c.consume('charge'); if (n) { hit(c, 'bingtianshi', 0.25 * n); crack(c, 'bingtianshi', n); } }
        hit(c, 'bingtianshi', v(lv, [0.45, 0.6, 0.75])); c.status('charge', v(lv, [2, 3, 4])); c.fx('thunder.burst', 0.8);
      },
    }),
  soul('hanfei', '泡语', 'song', 'mimic', 'zhiyin',
    (lv) => `每奏成一曲，1.6 秒后鲱群用泡泡把它学一遍，威力 ${v(lv, [35, 45, 55])}%。` + (lv >= 3 ? '它们老是学串：学出来的总是你会的另一首，于是一曲得两曲的好处。' : ''), {
      song(c, e, lv) {
        if (e.echo || get(c, 'mute')) return;
        let id = e.id; if (lv >= 3) { const o = c.loadout.songs.filter((s) => s.id !== e.id); if (o.length) id = c.rng.pick(o).id; }
        c.after(1.6, (k) => { if (!live(k)) return; k.mem.mute = 1; k.song(id, v(lv, [0.35, 0.45, 0.55])); k.mem.mute = 0; k.fx('sound.ring', 0.5); });
      },
    }),
  soul('beijixue', '冰缝', 'frozen', 'haul', 'shuangtian',
    (lv) => `鱼被冻住的一刻，弦顺着冰缝钻过去：立刻拉近 ${v(lv, [4, 6, 8])} 米（近了折成架势）；它冻着的时候张力减三成，只管收。` + (lv >= 3 ? '冰化了寒气也退不干净，它身上还留着 4 层寒。' : ''), {
      frozen(c, lv) { tug(c, 'beijixue', v(lv, [4, 6, 8])); c.fx('ice.chain', 0.8); if (lv >= 3) c.after(2.6, (k) => { if (live(k)) k.status('chill', 4); }); },
      modTension: (c, x) => (c.stacks('freeze') > 0 ? x * 0.7 : x),
    }),
  soul('yuanqi', '吸盘', 'red', 'stick', 'bengshan',
    (lv) => `在满区撑够 0.8 秒，吸盘就把弦牢牢吸住 ${t(v(lv, [2, 2.5, 3]))} 秒：张力再高也不会过满，松开时连皮带肉扯下架势 ${v(lv, [13, 18, 23])}（每 9 秒一次）。` + (lv >= 3 ? '吸着的时候失手，掉下来的是吸盘，不是你的弦韧。' : ''), {
      tick(c, dt, lv) {
        if (get(c, 'on') > 0) { c.mem.on = get(c, 'on') - dt; if (c.mem.on <= 0) { crack(c, 'yuanqi', v(lv, [13, 18, 23])); c.fx('iron.burst', 0.6); } return; }
        c.mem.r = live(c) && taut(c) ? get(c, 'r') + dt : 0;
        if (c.mem.r >= 0.8 && icd(c, 'cd', 9)) { c.mem.on = v(lv, [2, 2.5, 3]); c.mem.r = 0; c.fx('iron.shield', 0.7); }
      },
      modTension: (c, x) => (get(c, 'on') > 0 ? Math.min(x, 0.97) : x),
      modHurt(c, d, lv) { if (lv >= 3 && d.src === 'miss' && get(c, 'on') > 0) { d.amount = 0; c.mem.on = 0.01; } },
    }),
  soul('ebing', '白血', 'hurt', 'transfuse', 'shuangtian',
    (lv) => `弦受的伤会渗出白血：每掉 ${t(v(lv, [5, 4, 3]))} 点弦韧，鱼身上就多 1 层寒。` + (lv >= 3 ? '弦上结冰当场被白血吸走，此后 6 秒反过来每秒给鱼添 1 层寒、还你 2 点劲。' : ''), {
      modHurt(c, d) { if (d.amount > 0) c.mem.b = get(c, 'b') + d.amount; },
      tick(c, dt, lv) {
        if (!live(c)) return;
        const per = v(lv, [5, 4, 3]), n = Math.min(3, Math.floor(get(c, 'b') / per)); if (n > 0) { c.mem.b = get(c, 'b') - n * per; c.status('chill', n); }
        if (lv >= 3 && c.buffStacks('ice') > 0) { c.unbuff('ice'); c.mem.f = 6; c.fx('ice.shatter', 0.6); }
        if (get(c, 'f') > 0) { c.mem.f = get(c, 'f') - dt; if (every(c, 'ft', dt, 1)) { c.status('chill', 1); c.jin(2); } }
      },
    }),
  soul('hongdian', '逆流', 'give-reel', 'upstream', 'liushui',
    (lv) => `放线让它跑出 8 米，再改收线，弦就逆着水流跳回来一次：拉近 ${t(v(lv, [1.5, 2, 2.5]))} 米（近了折成架势），伤 ${t(v(lv, [0.25, 0.32, 0.4]))}（间隔 2 秒）。` + (lv >= 3 ? '12 秒内跳第三次，它就跳上了瀑布：不再是拉近，而是一头撞碎架势 16。' : ''), {
      tick(c, _dt, lv) {
        const o = c.s.line.out, up = o - get(c, 'last', o); c.mem.last = o; if (!live(c)) return;
        if (c.input.give) { c.mem.run = get(c, 'run') + Math.max(0, up); return; }
        if (!c.input.reel || get(c, 'run') < 8 || !icd(c, 'cd', 2)) return;
        c.mem.run = 0; c.mem.k = c.s.t - get(c, 'at', -99) < 12 ? get(c, 'k') + 1 : 1; c.mem.at = c.s.t;
        hit(c, 'hongdian', v(lv, [0.25, 0.32, 0.4]));
        if (lv >= 3 && c.mem.k >= 3) { c.mem.k = 0; crack(c, 'hongdian', 16); c.fx('water.burst', 1.2); } else { tug(c, 'hongdian', v(lv, [1.5, 2, 2.5])); c.fx('water.trail', 0.6); }
      },
    }),
  soul('diwangxie', '横行', 'counter', 'sidestep', 'chengfeng',
    (lv) => `拆中一招，船就横着滑开一步，船身把它带得一歪：伤为船速 × ${t(v(lv, [0.09, 0.12, 0.15]))}，船再慢也按每秒 4 米算。` + (lv >= 3 ? '滑开后的 2 秒里若失手，船早不在原地了，这一下白打（每 8 秒一次）。' : ''), {
      counter(c, _e, lv) {
        c.mem.d = get(c, 'd', 1) > 0 ? -1 : 1; c.mem.till = c.s.t + 2; c.boat({ thrust: 4, turn: 0.4 * c.mem.d }); c.fx('wind.trail', 0.5);
        c.after(0.7, (k) => { hit(k, 'diwangxie', Math.max(4, Math.min(12, k.s.boat.speed)) * v(lv, [0.09, 0.12, 0.15])); });
      },
      modHurt(c, d, lv) { if (lv >= 3 && d.src === 'miss' && c.s.t < get(c, 'till', -1) && icd(c, 'cd', 8)) d.amount = 0; },
    }),
  soul('langyu', '碎牙', 'strike-red', 'crunch', 'bengshan',
    (lv) => `在满区顿竿，就在它身上啃一口：架势 ${t(v(lv, [2, 2.6, 3.2]))}，啃得太急会少啃些。` + (lv >= 3 ? '第四口是大口：把它身上的寒、流血、标记连骨头一起嚼碎，每层再伤 0.54（至多 2）。' : ''), {
      strike(c, _e, lv) {
        const f = Math.max(0.3, Math.min(1, (c.s.t - get(c, 'at', -9)) / 0.8)); c.mem.at = c.s.t; if (!live(c) || !taut(c)) return;
        crack(c, 'langyu', v(lv, [2, 2.6, 3.2]) * f); c.fx('iron.mark', 0.5);
        c.mem.n = get(c, 'n') + 1; if (lv >= 3 && c.mem.n >= 4) { c.mem.n = 0; const k = c.consume('chill') + c.consume('bleed') + c.consume('mark'); if (k) { hit(c, 'langyu', Math.min(2, 0.54 * k)); c.fx('ice.shatter', 0.9); } }
      },
    }, { bot: { tension: [0.72, 0.92], strikeEvery: 1.6 } }),
  soul('yongdie', '守中', 'sweet', 'balance', 'any',
    (lv) => `把张力不高不低守在五成到七成二之间，每守满 ${t(v(lv, [3.2, 2.8, 2.4]))} 秒，平平无奇地伤 ${t(v(lv, [0.4, 0.5, 0.6]))}，得 3 点劲。` + (lv >= 3 ? '守满时还结一枚中庸印（至多 1 枚）：下一次失手既不疼，也不松钩。' : ''), {
      tick(c, dt, lv) {
        const x = c.s.line.tension; if (!live(c) || x < 0.5 || x > 0.72) { c.mem.m = Math.max(0, get(c, 'm') - dt); return; }
        if (!every(c, 'm', dt, v(lv, [3.2, 2.8, 2.4]))) return;
        hit(c, 'yongdie', v(lv, [0.4, 0.5, 0.6])); c.jin(3); c.fx('gold.ring', 0.4); if (lv >= 3) c.mem.seal = 1;
      },
      modHurt(c, d, lv) { if (lv >= 3 && d.src === 'miss' && get(c, 'seal')) { d.amount = 0; c.mem.seal = 0; c.mem.calm = 1; } },
      fail(c, _e, lv) { if (lv >= 3 && get(c, 'calm')) { c.mem.calm = 0; c.unhook(-15); } },
    }, { bot: { tension: [0.54, 0.68] } }),
  soul('chuixiao', '垂帘', 'perfect', 'curtain', 'tiangong',
    (lv) => `完美拆招时，在鱼身边垂下一道光帘，挂 ${v(lv, [9, 11, 13])} 秒，至多 3 道。鱼在帘子 14 米内，每秒被它拂伤 ${t(v(lv, [0.22, 0.28, 0.34]))}。` + (lv >= 3 ? '三道帘子同时垂着，就会连成一圈把它裹住：当场冻结，帘子收起（每 10 秒一次）。' : ''), {
      counter(c, e, lv) {
        if (e.grade !== 'perfect' || get(c, 'n') >= 3) return;
        c.mem.n = get(c, 'n') + 1; const f = c.s.fish, gen = get(c, 'gen'); // gen：连成一圈后旧帘子作废，不再计数
        c.prop('lantern', v(lv, [9, 11, 13]), { x: f.x, y: Math.min(-1, f.y), z: f.z }, 1, {
          every: 1, pulse: (k, p) => { const g = k.s.fish; if (live(k) && get(k, 'gen') === gen && Math.hypot(g.x - p.x, g.z - p.z) < 14) hit(k, 'chuixiao', v(lv, [0.22, 0.28, 0.34])); },
          end: (k) => { if (get(k, 'gen') === gen) k.mem.n = Math.max(0, get(k, 'n') - 1); },
        });
        c.fx('ice.beam', 0.7);
        if (lv >= 3 && c.mem.n >= 3 && icd(c, 'cd', 10)) { c.mem.n = 0; c.mem.gen = gen + 1; c.status('freeze', 1); c.fx('ice.ring', 1.2); }
      },
    }),
  soul('zhibing', '负冰', 'freeze-damage', 'bank', 'shuangtian',
    (lv) => `鱼冻着的时候，你造成的伤有 ${v(lv, [25, 35, 45])}% 另外封进冰里；化冻那一刻整块砸下来，冰本身再伤 ${t(v(lv, [0.5, 0.7, 0.9]))}。` + (lv >= 3 ? '砸下来时它若正翻着白肚，冰里存的伤翻倍，碎冰还会重新给它添 5 层寒。' : ''), {
      modDamage(c, d, lv) { if (c.stacks('freeze') > 0 && d.src !== 'soul:zhibing') c.mem.bank = Math.min(5, get(c, 'bank') + (d.amount / unit(c)) * v(lv, [0.25, 0.35, 0.45])); },
      tick(c, _dt, lv) {
        const f = c.stacks('freeze') > 0 ? 1 : 0, was = get(c, 'was'); c.mem.was = f; if (!was || f || !live(c)) return;
        const up = lv >= 3 && broken(c), b = get(c, 'bank'); c.mem.bank = 0; hit(c, 'zhibing', b * (up ? 2 : 1) + v(lv, [0.5, 0.7, 0.9]), true); if (up) c.status('chill', 5); c.fx('ice.shatter', 0.6 + b * 0.2);
      },
    }),
  soul('shizong', '缠鬃', 'fail', 'entangle', 'any',
    (lv) => `失手时弦被扯住，鬃毛也顺势缠上了它：缚 1 层、醉 ${v(lv, [1, 2, 3])} 层，刺伤 ${t(v(lv, [0.5, 0.75, 1]))}。` + (lv >= 3 ? '绞线与挂草也算缠：它们缠不住你，解下来反缠到鱼身上，再缚 2 层。' : ''), {
      fail(c, _e, lv) { c.status('snare', 1); c.status('drunk', v(lv, [1, 2, 3])); hit(c, 'shizong', v(lv, [0.5, 0.75, 1])); c.fx('wood.chain', 0.7); },
      tick(c, _dt, lv) { if (lv < 3) return; for (const b of ['snarl', 'weed']) if (c.buffStacks(b) > 0) { c.unbuff(b); c.status('snare', 2); c.fx('wood.burst', 0.6); } },
    }),
  soul('shuisha', '慢痛', 'hurt', 'delay', 'any',
    (lv) => `疼要走很久才到：弦伤的 ${v(lv, [40, 50, 60])}% 推迟 5 秒才开始来，来了也是一点一点的，每秒至多 6 点。这期间每拆中一招，就把欠着的疼忘掉四成。` + (lv >= 3 ? '忘掉的疼没有消失，是记到鱼头上了：每忘 10 点，它挨伤 7.2。' : ''), {
      modHurt(c, d, lv) { if (owed(d.src) || d.amount <= 0) return; const x = d.amount * v(lv, [0.4, 0.5, 0.6]); d.amount -= x; if (get(c, 'debt') <= 0) c.mem.due = c.s.t + 5; c.mem.debt = get(c, 'debt') + x; },
      counter(c, _e, lv) { const x = get(c, 'debt') * 0.4; if (x < 0.5) return; c.mem.debt = get(c, 'debt') - x; if (lv >= 3) hit(c, 'shuisha', x * 0.72); },
      tick(c, dt) { const x = get(c, 'debt'); if (x <= 0 || c.s.t < get(c, 'due')) return; if (!live(c)) { c.mem.debt = 0; return; } if (every(c, 'g', dt, 0.5)) { const k = Math.min(3, x); c.mem.debt = x - k; c.hurt(k, 'debt', ['soul']); } },
    }),
  soul('baijing', '学舌', 'counter', 'learn', 'zhiyin',
    (lv) => `拆中一种手法，白鲸就学会它的调子。同样的手法再来时弦会自己跟唱：窗口 +${v(lv, [10, 14, 18])}%，拆中多得 ${v(lv, [2, 3, 4])} 点劲、伤 ${t(v(lv, [0.3, 0.45, 0.6]))}。` + (lv >= 3 ? '学满四种，下一次它抢着替你唱，那一招直接算完美；唱完全忘光，从头再学。' : ''), {
      move(c, m, lv) {
        if (!get(c, PRE + m.tech)) return; m.window *= 1 + v(lv, [0.1, 0.14, 0.18]);
        if (lv >= 3 && get(c, 'n') >= 4) c.after(m.tell + 0.25, (k) => { if (!same(k, m) || !k.interrupt('counter', 'perfect')) return; for (const x of Object.keys(k.mem)) if (x.startsWith(PRE)) k.mem[x] = 0; k.mem.n = 0; k.fx('sound.burst', 1); });
      },
      counter(c, e, lv) { if (get(c, PRE + e.tech)) { c.jin(v(lv, [2, 3, 4])); hit(c, 'baijing', v(lv, [0.3, 0.45, 0.6])); } else { c.mem[PRE + e.tech] = 1; c.mem.n = get(c, 'n') + 1; c.fx('sound.mark', 0.5); } },
    }),
  soul('niji', '围猎', 'break', 'pack', 'bailin',
    (lv) => `鱼一破势，两头逆戟从两侧压上来，轮流撞它 ${v(lv, [4, 5, 6])} 下，每下伤 ${t(v(lv, [0.3, 0.36, 0.42]))}；头两下还招呼役鱼一起咬。` + (lv >= 3 ? '它精力跌到三成以下，逆戟就不等破势了，每 10 秒自己来围一次。' : ''), {
      break: (c, lv) => pack(c, lv),
      tick(c, _dt, lv) { if (lv >= 3 && c.s.phase === 'fight' && stamf(c) < 0.3 && icd(c, 'cd', 10)) pack(c, lv); },
    }),
  soul('xuanbingxi', '封海', 'breakEnd', 'seal', 'shuangtian',
    (lv) => `每次破势过后，方圆海面封冻 ${v(lv, [14, 18, 22])} 秒，鱼每秒多 1 层寒。冰封之下，跃水与下潜的招一起手就撞碎在冰上：招式作废，架势 ${v(lv, [43, 54, 65])}，伤 ${t(v(lv, [1.2, 1.6, 2]))}。` + (lv >= 3 ? '连一切重招也破不开这层冰；每撞碎一招，封冻再延 3 秒。' : ''), {
      breakEnd(c, lv) { c.mem.till = c.s.t + v(lv, [14, 18, 22]); c.prop('icefield', v(lv, [14, 18, 22]), { x: c.s.fish.x, y: 0, z: c.s.fish.z }, 1); c.fx('ice.field', 1.5); },
      tick(c, dt) { if (live(c) && c.s.t < get(c, 'till', -1) && every(c, 'ch', dt, 1)) c.status('chill', 1); },
      move(c, m, lv) {
        if (c.s.t >= get(c, 'till', -1) || !(tagged(m, 'air', 'deep') || (lv >= 3 && tagged(m, 'heavy')))) return;
        c.after(0.25, (k) => { if (!same(k, m) || !k.interrupt('cancel')) return; crack(k, 'xuanbingxi', v(lv, [43, 54, 65])); hit(k, 'xuanbingxi', v(lv, [1.2, 1.6, 2])); if (lv >= 3) k.mem.till = get(k, 'till') + 3; k.fx('ice.shatter', 1.2); });
      },
    }, { tags: ['great'] }),
  soul('xuanying', '冰山', 'damage', 'capsize', 'any',
    (lv) => `你露出来的本事只是冰山一角：所有伤害另有 ${v(lv, [10, 13, 16])}% 沉到水下存着（至多存到伤 10）。鱼一破势，冰山翻身，全数砸下。` + (lv >= 3 ? '每场一次，弦将断时冰山抢先翻身：替你挡下这一断，弦韧回 20，水下的伤双倍砸出。' : ''), {
      modDamage(c, d, lv) { if (d.src !== 'soul:xuanying') c.mem.bank = Math.min(10, get(c, 'bank') + (d.amount / unit(c)) * v(lv, [0.1, 0.13, 0.16])); },
      break: (c) => c.after(0.3, (k) => { const b = get(k, 'bank'); k.mem.bank = 0; if (b > 0.05) { hit(k, 'xuanying', b, true); k.fx('ice.burst', 1 + b * 0.1); } }),
      snap(c, lv) { if (lv < 3 || get(c, 'used')) return; c.mem.used = 1; c.after(0.02, (k) => { k.heal(20, true); const b = get(k, 'bank') * 2; k.mem.bank = 0; if (b > 0) hit(k, 'xuanying', b, true); k.fx('ice.burst', 2); k.time(0.4, 0.6); }); return true; },
    }, { tags: ['great'] }),
]);

function pack(c: FightCtx, lv: number) {
  c.summon({ sp: 'niji', dur: 8, lv: 2 + lv, ghost: true });
  for (let i = 0; i < v(lv, [4, 5, 6]); i++) c.after(0.4 + 0.7 * i, (k) => { if (!live(k)) return; hit(k, 'niji', v(lv, [0.3, 0.36, 0.42])); if (i < 2) k.order('all', 'bite', 1); k.fx('water.burst', 0.7); });
}
