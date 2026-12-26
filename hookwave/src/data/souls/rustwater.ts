// 沉舟海鱼魄：真假、偷取、标记。前半是这一册三片海（沉舟、雷泽、琉璃）共用的小件，voltage 与 neon 也从这里取。
// 强度照 BUDGET.soul 估：三阶约合每分钟 6~9 点标准伤，一二阶为其五成与七成，要挑时机的可上浮到 1.6 倍；海主与天物翻一番。
import type { SchoolId, SpeciesId, Tech } from '../../core/types';
import type { ActiveMove, FightCtx, Hooks, Passive, StatMods } from '../../sim/fight/api';

// ───── 小件 ─────
export type L3 = readonly [number, number, number];
export const at = (lv: number, a: L3) => a[Math.max(1, Math.min(3, Math.round(lv))) - 1]!;
export const n2 = (x: number) => String(+x.toFixed(2));
export const pct = (x: number) => Math.round(x * 100) + '%';
export const live = (c: FightCtx) => c.s.phase === 'fight' || c.s.phase === 'broken';
export const fighting = (c: FightCtx) => c.s.phase === 'fight';
export const broken = (c: FightCtx) => c.s.phase === 'broken';
export const get = (c: FightCtx, k: string, d = 0) => c.mem[k] ?? d;
/** 每 sec 秒为真一次；停用时不调即可，余量保留 */
export const every = (c: FightCtx, k: string, dt: number, sec: number) => { const x = get(c, k) + dt; if (x >= sec) { c.mem[k] = x - sec; return true; } c.mem[k] = x; return false; };
/** 内置冷却：可用则占用并返回真 */
export const icd = (c: FightCtx, k: string, sec: number) => { if (c.s.t < get(c, k, -1)) return false; c.mem[k] = c.s.t + sec; return true; };
export const until = (c: FightCtx, k: string, sec: number) => { c.mem[k] = c.s.t + sec; };
export const within = (c: FightCtx, k: string) => c.s.t < get(c, k, -1);
export const telling = (c: FightCtx) => { const m = c.s.move; return m && m.phase === 'tell' ? m : undefined; };
/** 延时回调先确认鱼还在出同一招 */
export const same = (c: FightCtx, id: string) => { const m = c.s.move; return !!m && m.id === id && m.phase !== 'end'; };
/** 作废前兆里的招，成功才占冷却 */
export const spoil = (c: FightCtx, k: string, sec: number) => { if (within(c, k) || !telling(c) || !c.interrupt('cancel')) return false; until(c, k, sec); return true; };
/** 这一招起手后替玩家拆掉 */
export const answer = (c: FightCtx, m: ActiveMove, fx: string) => { const id = m.id; c.after(Math.max(0.1, m.tell * 0.85), (k) => { if (same(k, id) && k.interrupt('counter', 'good')) k.fx(fx, 1); }); };
/** 一下一下来的弦伤；代价与欠账赖不掉，慢慢磨的不算 */
export const blow = (src: string) => src === 'miss' || src === 'crash' || src === 'env' || src === 'pest';
export const has = (m: { tags?: string[] }, ...t: string[]) => (m.tags ?? []).some((x) => t.includes(x));
/** 顿竿鲜度：连打没有好处 */
export const fresh = (c: FightCtx) => { const f = Math.max(0.3, Math.min(1, (c.s.t - get(c, 'lastStrike', -9)) / 0.8)); c.mem.lastStrike = c.s.t; return f; };
/** 把存数画进资源条，好让人看见攒了多少 */
export const show = (c: FightCtx, id: string, name: string, v: number, max: number, color: string) => { const h = c.res(id, { name, max, color }); if (Math.abs(h - v) > 1e-6) c.addRes(id, v - h); };
export const hit = (c: FightCtx, sp: string, v: number, ...tags: string[]) => c.damage(v, 'soul:' + sp, { tags: ['soul', ...tags] });
export const crack = (c: FightCtx, sp: string, v: number) => c.posture(v, 'soul:' + sp);
/** 鱼魄构造。text 的第二参只在三阶原样返回，规则的变化都写在那里 */
export const soul = (sp: SpeciesId, name: string, on: keyof Hooks, verb: string, to: SchoolId | 'any', text: (lv: number, three: (s: string) => string) => string, hooks: Hooks, o: { mods?: (lv: number) => StatMods; great?: boolean } = {}): [SpeciesId, Passive] =>
  [sp, { id: 'soul:' + sp, name, max: 3, sig: { on, verb, for: to }, ...(o.great ? { tags: ['great'] } : {}), desc: (lv) => text(lv, (s) => (lv >= 3 ? s : '')), ...(o.mods ? { mods: o.mods } : {}), hooks }];

const TECHS: Tech[] = ['oppose', 'give', 'bow', 'hoist', 'pluck', 'pump', 'unwind', 'still', 'rhythm', 'tune', 'track', 'chase', 'breath', 'arc', 'steer', 'doubt'];

// ───── 沉舟海 ─────
const ghost = (c: FightCtx, lv: number) => { c.summon({ sp: 'silverside', dur: at(lv, [20, 30, 45]), lv: at(lv, [1, 3, 5]), ghost: true }); };
const weave = (c: FightCtx, lv: number) => {
  if (get(c, 'self') || !icd(c, 'gap', 1)) return; // 自己缠上的那层不算数，免得越缠越快
  const n = get(c, 'n') + 1, need = at(lv, [5, 4, 3]); if (n < need) { c.mem.n = n; return; } c.mem.n = 0; c.mem.self = 1; c.status('snare', 1); c.mem.self = 0; c.fx('water.chain', 0.5);
  if (lv >= 3 && c.stacks('snare') >= 3 && icd(c, 'cut', 10)) { crack(c, 'manowar', 14); c.interrupt('cancel'); c.fx('ice.chain', 1); }
};
const HULL: L3 = [2, 3, 3];

export const SOULS_RUSTWATER: Record<SpeciesId, Passive> = Object.fromEntries([
  soul('silverside', '鱼目混珠', 'companion', 'steal', 'crew', (lv, t) => `开场与每次接环，一条银汉鱼的影子混进你的役鱼里，跟 ${at(lv, [20, 30, 45])} 秒。役鱼一出手，它就趁乱补一口，伤 ${n2(at(lv, [0.1, 0.14, 0.18]))}（隔 1 秒）。${t('它手脚不干净：每补六口，顺走鱼身上 5 点劲，塞给你。')}`, {
    start: ghost, chain: (c, _e, lv) => ghost(c, lv),
    companion(c, _e, lv) { if (!icd(c, 'cd', 1)) return; hit(c, 'silverside', at(lv, [0.1, 0.14, 0.18])); if (lv < 3) return; const n = get(c, 'n') + 1; c.mem.n = n % 6; if (n >= 6) { c.jin(5); c.fx('gold.trail', 0.4); } },
  }),
  soul('glasseel', '归期', 'counter', 'return', 'flow', (lv, t) => `每拆一招，鱼就想起回家的路：离你每二十米，自己游回来 ${n2(at(lv, [1.2, 1.8, 2.4]))} 米，至少 2 米、至多 8 米。${t('每条鱼有一次，跑出六十米外会忽然掉头，一口气游回来 20 米。')}`, {
    counter(c, _e, lv) { c.pull(Math.min(8, Math.max(2, (c.s.line.dist / 20) * at(lv, [1.2, 1.8, 2.4])))); c.fx('water.trail', 0.5); },
    tick(c, _dt, lv) { if (lv >= 3 && fighting(c) && !get(c, 'home') && c.s.line.dist > 60) { c.mem.home = 1; c.pull(20); c.fx('water.ring', 1.2); } },
    chain(c) { c.mem.home = 0; },
  }),
  soul('frogfish', '假手于人', 'counter', 'truth', 'any', (lv, t) => `你伸出去的那只手，有时候是假的：每 ${at(lv, [4, 3, 3])} 次化解，有一次照完美结算，架势、伤害、劲都补足。${t('补过之后假手还留在弦上，下一次失手由它挨，弦韧不掉（只留得住一只）。')}`, {
    counter(c, e, lv) {
      if (e.grade !== 'good') return; const n = get(c, 'n') + 1; if (n < at(lv, [4, 3, 3])) { c.mem.n = n; return; } c.mem.n = 0;
      crack(c, 'frogfish', e.move.posture[0] - e.move.posture[1]); hit(c, 'frogfish', 0.7 * Math.min(5, e.move.tell + e.move.dur), 'counter'); c.jin(6); c.quality(3.5); c.fx('spirit.burst', 0.8); if (lv >= 3) c.mem.hand = 1;
    },
    modHurt(c, d, lv) { if (lv >= 3 && d.src === 'miss' && get(c, 'hand')) { d.amount = 0; c.mem.hand = 0; c.mem.fx = 1; } },
    tick(c) { if (get(c, 'fx')) { c.mem.fx = 0; c.fx('spirit.shatter', 1); } },
  }),
  soul('papernautilus', '纸船', 'break', 'buoy', 'rig', (lv, t) => `破势时，一只薄如纸的小船扣在鱼背上，漂 ${at(lv, [8, 10, 12])} 秒，每两秒伤 ${n2(at(lv, [0.2, 0.25, 0.3]))}，拖回 0.6 米。${t('船散了，它立刻再折一只罩住你的弦：下一记弦伤替你挡掉至多 15 点。')}`, {
    break(c, lv) {
      c.prop('buoy', at(lv, [8, 10, 12]), undefined, lv, { follow: 'fish', every: 2, pulse(k) { hit(k, 'papernautilus', at(lv, [0.2, 0.25, 0.3]), 'gadget'); k.pull(0.6); }, end(k) { if (lv >= 3) { k.mem.fold = 15; k.fx('spirit.shield', 0.7); } } }); c.fx('water.ring', 0.7);
    },
    modHurt(c, d) { if (blow(d.src) && get(c, 'fold') > 0) { d.amount = Math.max(0, d.amount - 15); c.mem.fold = 0; } },
  }),
  soul('remora', '蹭船底', 'modHurt', 'hold', 'heavy', (lv, t) => `弦绷进满区的头 ${n2(at(lv, [0.6, 0.8, 1]))} 秒，这股劲算你搭来的，不磨弦韧（隔 5 秒再搭）。搭完从满区退回正区，顺手揭它一下，架势 ${at(lv, [3, 4, 5])}。${t('揭的那一下带着吸盘：拉近 2 米，它正在蓄的招也给吸住，作废（每 15 秒至多一次）。')}`, {
    modHurt(c, d, lv) { if (d.src !== 'red') return; if (icd(c, 'cd', 5)) until(c, 'free', at(lv, [0.6, 0.8, 1])); if (within(c, 'free')) { d.amount = 0; c.mem.rode = 1; } },
    zone(c, e, lv) { if (e.from !== 'red' || !get(c, 'rode')) return; c.mem.rode = 0; if (e.to !== 'sweet') return; crack(c, 'remora', at(lv, [3, 4, 5])); c.fx('iron.burst', 0.6); if (lv >= 3) { c.pull(2); spoil(c, 'cut', 15); } },
  }),
  soul('pilotfish', '领航', 'counter', 'speed', 'drift', (lv, t) => `每拆一招，舟鰤到船头领一段路：船往前一送，此后 4 秒每秒把你和鱼拉近 ${n2(at(lv, [0.4, 0.6, 0.8]))} 米，水花打得它生疼：伤 ${n2(at(lv, [0.18, 0.24, 0.32]))}。${t('领航的时候撞上什么都不伤弦，它认得每一块石头。')}`, {
    counter(c, _e, lv) { until(c, 'lead', 4); c.boat({ thrust: at(lv, [1.5, 2, 2.5]) }); c.fx('wind.trail', 0.6); },
    tick(c, dt, lv) { if (live(c) && within(c, 'lead') && every(c, 'w', dt, 0.5)) { c.pull(at(lv, [0.4, 0.6, 0.8]) * 0.5); hit(c, 'pilotfish', at(lv, [0.18, 0.24, 0.32]) * 0.5); }; },
    modHurt(c, d, lv) { if (lv >= 3 && d.src === 'crash' && within(c, 'lead')) d.amount = 0; },
  }),
  soul('nightwatch', '三更鼓', 'tick', 'watch', 'remix', (lv, t) => `每隔 10 秒，沉船里敲一更。更声起后 0.9 秒内顿一下，伤 ${n2(at(lv, [1.8, 2.7, 3.6]))}，架势 ${at(lv, [11, 14, 18])}。${t('连着应满五更，天就亮了：架势 20，它正要出的招也忘了。')}`, {
    tick(c, dt) {
      if (!live(c)) return; if (every(c, 'w', dt, 10)) { until(c, 'beat', 0.9); c.mem.open = 1; c.fx('sound.ring', 1); }
      else if (get(c, 'open') && !within(c, 'beat')) { c.mem.open = 0; c.mem.n = 0; }
    },
    strike(c, _e, lv) {
      if (!get(c, 'open') || !within(c, 'beat')) return; c.mem.open = 0; hit(c, 'nightwatch', at(lv, [1.8, 2.7, 3.6]), 'music'); crack(c, 'nightwatch', at(lv, [11, 14, 18])); c.fx('sound.burst', 0.7);
      if (lv < 3) return; const n = get(c, 'n') + 1; c.mem.n = n; if (n >= 5) { c.mem.n = 0; crack(c, 'nightwatch', 20); c.interrupt('cancel'); c.fx('gold.ring', 1.6); }
    },
  }),
  soul('inkjet', '欠条', 'modHurt', 'debt', 'heavy', (lv, t) => `弦伤的 ${pct(at(lv, [0.4, 0.5, 0.6]))} 先打张欠条，8 秒后再付。每拆一招，欠账抹掉一半；完美全抹。${t('欠到 20 点以上，墨账嫌你还不起，自己把账本吃了（每 30 秒至多一次）。')}`, {
    modHurt(c, d, lv) { if (d.src === 'debt' || d.src === 'cost') return; const k = d.amount * at(lv, [0.4, 0.5, 0.6]); d.amount -= k; if (!get(c, 'debt')) until(c, 'due', 8); c.mem.debt = get(c, 'debt') + k; },
    counter(c, e) { if (!get(c, 'debt')) return; c.mem.debt = e.grade === 'perfect' ? 0 : get(c, 'debt') / 2; c.fx('ink.burst', 0.5); },
    tick(c, _dt, lv) {
      const x = get(c, 'debt'); if (!live(c) || x <= 0) return; show(c, 'soul_debt', '欠账', x, 60, '#3a4a5c');
      if (lv >= 3 && x >= 20 && icd(c, 'eat', 30)) { c.mem.debt = 0; c.fx('ink.shatter', 1.2); } else if (!within(c, 'due')) { c.mem.debt = 0; c.hurt(x, 'debt', ['soul']); }
      if (!get(c, 'debt')) show(c, 'soul_debt', '欠账', 0, 60, '#3a4a5c');
    },
  }),
  soul('manowar', '缠丝', 'status', 'snare', 'frost', (lv, t) => `给鱼添一次状态，或拆中一招，触须就探出一截（隔 1 秒）；探出 ${at(lv, [5, 4, 3])} 截便缠上去，叠 1 层缚。${t('缠满三层便猛地收紧：架势 14，它正在出的招被捆住作废（每 10 秒至多一次）。')}`, { status: (c, _e, lv) => weave(c, lv), counter: (c, _e, lv) => weave(c, lv) }),
  soul('barracuda', '冷箭', 'strike', 'mark', 'volt', (lv, t) => `四秒没有顿竿，下一顿便是冷箭：伤 ${n2(at(lv, [0.92, 1.4, 1.9]))}，留 1 层标记。${t('趁它蓄招时放这一箭，那一招当场作废（每 15 秒至多一次）。')}`, {
    strike(c, e, lv) {
      const ok = c.s.t - get(c, 'last', -9) >= 4; c.mem.last = c.s.t; if (!ok || !(e.hit || e.broken)) return;
      hit(c, 'barracuda', at(lv, [0.92, 1.4, 1.9])); c.status('mark', 1); c.fx('iron.beam', 0.8); if (lv >= 3 && spoil(c, 'cut', 15)) c.fx('iron.shatter', 1);
    },
  }),
  soul('conger', '收租', 'tick', 'steal', 'any', (lv, t) => `鱼住在你的弦上，得付房钱：每 9 秒收一次，伤 ${n2(at(lv, [1, 1.2, 1.5]))}，得劲 2 点；住在十二米以下的翻倍。${t('收满五回就赶它出门：拉近 6 米，眼下这一招也别出了。')}`, {
    tick(c, dt, lv) {
      if (!live(c) || !every(c, 'w', dt, 9)) return; const k = c.s.fish.y < -12 ? 2 : 1; hit(c, 'conger', at(lv, [1, 1.2, 1.5]) * k); c.jin(2 * k); c.fx('gold.burst', 0.4 * k);
      if (lv < 3) return; const n = get(c, 'n') + 1; c.mem.n = n % 5; if (n >= 5) { c.pull(6); c.interrupt('cancel'); c.fx('water.burst', 1); }
    },
  }),
  soul('graffitisole', '空盘', 'zone', 'truth', 'any', (lv, t) => `把弦放空，装作断了线，脱钩先退 8 点。2.5 秒内重新绷上，它才知道盘子是空的、线是真的：架势 ${at(lv, [15, 22, 30])}，伤 1.2（隔 12 秒再骗）。${t('若它正在蓄招，愣这一下，那招就忘了。')}`, {
    zone(c, e, lv) {
      if (!fighting(c)) return; if (e.to === 'slack') { if (within(c, 'cd')) return; until(c, 'lie', 2.5); c.unhook(-8); c.fx('spirit.trail', 0.5); return; }
      if (e.from !== 'slack' && e.from !== 'loose') return; if (!within(c, 'lie') || (e.to === 'loose')) return; c.mem.lie = -1; until(c, 'cd', 12);
      crack(c, 'graffitisole', at(lv, [15, 22, 30])); hit(c, 'graffitisole', 1.2); c.fx('spirit.shatter', 1); if (lv >= 3 && telling(c)) c.interrupt('cancel');
    },
  }),
  soul('monkfish', '愿者上钩', 'zone', 'mark', 'flow', (lv, t) => `弦松着的时候，每 0.8 秒给鱼留 1 层标记，至多 5 层。一收进正区，标记全数兑现：每层伤 ${n2(at(lv, [0.34, 0.46, 0.58]))}，拉近 0.5 米。${t('五层一起兑现时，它按捺不住要来冲船，而你的判定窗口宽四成（每 15 秒至多一次）。')}`, {
    tick(c, dt) { const z = c.s.line.zone; if (!fighting(c) || (z !== 'slack' && z !== 'loose')) return; if (every(c, 'w', dt, 0.8) && c.stacks('mark') < 5) c.status('mark', 1); },
    zone(c, e, lv) {
      if (!live(c) || e.to !== 'sweet' || (e.from !== 'loose' && e.from !== 'slack')) return; const n = c.consume('mark'); if (!n) return;
      hit(c, 'monkfish', n * at(lv, [0.34, 0.46, 0.58])); c.pull(0.5 * n); c.fx('gold.mark', n / 5);
      if (lv >= 3 && n >= 5 && !c.s.move && icd(c, 'cd', 15)) { c.buff('soul.monkfish', '上钩', 5, { mods: { window: { mul: 1.4 } } }); c.provoke('charge'); }
    },
  }),
  soul('molamola', '晒肚皮', 'break', 'bask', 'any', (lv, t) => `破势后若不急着收线放线，就陪它晒一会儿太阳：至多 3 秒，每秒得劲 4，回弦韧 ${n2(at(lv, [2.5, 3.8, 5]))}。${t('晒足两秒，它醒来第一招还没回过神，使出来也不作数。')}`, {
    break(c) { c.mem.sun = 3; c.mem.done = 0; },
    tick(c, dt, lv) {
      if (!broken(c) || c.s.broken?.spent || get(c, 'sun') <= 0 || c.input.reel || c.input.give) return; const was = get(c, 'sun'), k = Math.min(dt, was); c.mem.sun = was - k; c.heal(at(lv, [2.5, 3.8, 5]) * k); c.jin(4 * k);
      if (lv >= 3 && was > 1 && get(c, 'sun') <= 1) { c.mem.daze = 1; c.fx('gold.field', 0.8); }
    },
    move(c, _m, lv) { if (lv >= 3 && get(c, 'daze')) { c.mem.daze = 0; c.interrupt('cancel'); c.fx('gold.shatter', 0.8); } },
  }),
  soul('mantaray', '挂帆', 'tick', 'speed', 'drift', (lv, t) => `旧帆自己兜着风，每秒伤鱼 ${n2(at(lv, [0.07, 0.11, 0.15]))}；船一走起来，每 1 米每秒的船速再添这么多，至多添 6 份。${t('船速过 3 连走三秒，帆就满了：此后 3 秒，弦怎么绷也过不了线（每 15 秒至多一次）。')}`, {
    tick(c, dt, lv) {
      if (!live(c)) return; const v = c.s.boat.speed; c.mem.acc = get(c, 'acc') + (1 + Math.min(6, v)) * dt; if (every(c, 'w', dt, 1)) { hit(c, 'mantaray', at(lv, [0.07, 0.11, 0.15]) * get(c, 'acc')); c.mem.acc = 0; }
      if (lv < 3) return; c.mem.run = v > 3 ? get(c, 'run') + dt : 0; if (get(c, 'run') >= 3 && icd(c, 'cd', 15)) { until(c, 'full', 3); c.fx('wind.shield', 1); }
    },
    modTension: (c, t, lv) => (lv >= 3 && within(c, 'full') ? Math.min(t, 0.98) : t),
  }),
  soul('giantsquid', '十臂', 'counter', 'steal', 'heavy', (lv, t) => `每次化解缠上一条腕，完美缠两条。缠够 ${at(lv, [10, 9, 8])} 条便一起绞紧：伤 ${n2(at(lv, [7.2, 9, 11]))}，拖回 4 米。${t('绞紧时顺手偷走刚才那门手法：20 秒内它再用同一路的招，偷来的那只手自己就给拆了。')}`, {
    counter(c, e, lv) {
      const need = at(lv, [10, 9, 8]), n = get(c, 'n') + (e.grade === 'perfect' ? 2 : 1); c.mem.n = n; if (n < need) { show(c, 'soul_arm', '腕', n, need, '#8a3b4a'); return; }
      c.mem.n = 0; show(c, 'soul_arm', '腕', 0, need, '#8a3b4a'); hit(c, 'giantsquid', at(lv, [7.2, 9, 11])); c.pull(4); c.fx('ink.chain', 1.3); if (lv >= 3) { c.mem.tech = TECHS.indexOf(e.tech) + 1; until(c, 'know', 20); }
    },
    move(c, m, lv) { if (lv < 3 || !within(c, 'know') || get(c, 'tech') !== TECHS.indexOf(m.tech) + 1) return; c.mem.tech = 0; answer(c, m, 'ink.burst'); },
  }),
  soul('heavymetal', '百骸', 'modHurt', 'hull', 'any', (lv, t) => `你也背上一艘船：开场披 ${at(lv, HULL)} 片船骸，接环补一片。凡一次 4 点以上的弦伤，掉一片船骸，伤不到你；碎开的船骸反砸回去，伤 ${n2(at(lv, [1, 1.3, 1.6]))}，架势 ${at(lv, [14, 17, 20])}。${t('每次破势，你从它身上再拆一片下来披着。它拿船补自己，你拿它补船。')}`, {
    start(c, lv) { c.mem.n = at(lv, HULL); show(c, 'soul_hull', '船骸', c.mem.n!, 4, '#8a6a4a'); },
    modHurt(c, d) { if (blow(d.src) && d.amount >= 4 && get(c, 'n') > 0) { d.amount = 0; c.mem.n = get(c, 'n') - 1; c.mem.shed = get(c, 'shed') + 1; } },
    tick(c, _dt, lv) { if (!get(c, 'shed')) return; const k = get(c, 'shed'); c.mem.shed = 0; show(c, 'soul_hull', '船骸', get(c, 'n'), 4, '#8a6a4a'); crack(c, 'heavymetal', at(lv, [14, 17, 20]) * k); hit(c, 'heavymetal', at(lv, [1, 1.3, 1.6]) * k); c.fx('wood.shatter', 1.4); },
    break(c, lv) { if (lv < 3) return; c.mem.n = Math.min(4, get(c, 'n') + 1); show(c, 'soul_hull', '船骸', get(c, 'n'), 4, '#8a6a4a'); c.fx('wood.shield', 0.8); },
    chain(c) { c.mem.n = Math.min(4, get(c, 'n') + 1); show(c, 'soul_hull', '船骸', get(c, 'n'), 4, '#8a6a4a'); },
  }, { great: true }),
  soul('lighthouse', '灯塔', 'move', 'truth', 'rig', (lv, t) => `你的船上也有一座灯塔。每 ${at(lv, [15, 14, 13])} 秒扫过海面一次，亮 3 秒：伤 ${n2(at(lv, [0.9, 1.3, 1.8]))}，留 2 层标记；亮着时它起的招，真假立现，判定窗口宽 25%。${t('被光扫中的那一招直接忘掉，鱼朝着光游近 4 米。你终于知道当年那些船是怎么没的了。')}`, {
    tick(c, dt, lv) {
      if (!live(c) || !every(c, 'w', dt, at(lv, [15, 14, 13]))) return; until(c, 'lit', 3); hit(c, 'lighthouse', at(lv, [0.9, 1.3, 1.8]), 'gadget'); c.status('mark', 2); c.prop('lantern', 3, undefined, lv, { follow: 'boat' }); c.fx('gold.beam', 1.8);
      c.buff('soul.lighthouse', '灯塔', 3, { mods: { window: { mul: 1.25 } } }); if (lv >= 3) { c.pull(4); if (telling(c)) c.interrupt('cancel'); }
    },
    move(c, m, lv) { if (!within(c, 'lit')) return; m.fake = false; m.shown = m.tech; m.reveal = 0; if (lv >= 3 && c.interrupt('cancel')) { c.mem.lit = -1; c.fx('gold.shatter', 1); } },
  }, { great: true }),
]);
