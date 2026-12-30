// 手艺三招（滑铲、飞砖、打板）和两种突发（停电、夜市占道）。跑法：node tools/bot-story.mjs skills --v
// 单写：skill-learn / skill-slide / skill-brick / skill-bank / skill-play / ev-dark / ev-dark-bell / ev-dark-play / ev-market / ev-market-road（一帧画多少看 tools/scenes/bigs.js）
import { enter } from '../bot-escape.mjs';

/** 页面里的帮手：开一单（has 会哪几招，n 记了多少次）、走到能动、把人摆好往一个架子跑 */
const HELP = () => {
  const V = globalThis.__vr, q = (globalThis.__sk = {});
  q.start = async ({ has = [], n = {}, seen = {}, ch, ...o }) => {
    const { fresh } = await import('/src/game/fresh.js'), d = fresh(9); d.stat.runs = 12; d.stat.wins = 10; d.look.gift = 2; d.skill.has = has; Object.assign(d.skill.n, n); Object.assign(d.story.seen, seen); V.state.load(d); await V.debug.start({ place: 'corner', seed: 11, ch, ...o });
    const S = V.cur; q.b = V.input.bot = { move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false }; for (let i = 0; i < 300 && S.phase !== 'play'; i++) V.step(1 / 30); return S.run.mods.heist;
  };
  q.step = (n, f) => { for (let i = 0; i < n; i++) { if (f?.() === true) return i; V.step(1 / 60); } return n; };
  q.tap = (k) => { q.b[k] = true; q.step(2); q.b[k] = false; q.step(1); };
  /** 站到离架子 far 米的空地上，朝着它；返回朝向 */
  q.face = (S, pick, far = 4.6) => { const P = S.player; for (const sh of S.level.shelves) if (pick(sh)) for (let k = 0; k < 16; k++) { const a = (k / 16) * 6.283, sx = Math.sin(a), cz = Math.cos(a), at = (d) => ({ x: sh.x - sx * d, y: 0, z: sh.z - cz * d }), p = at(far), e = at(1.15); if (S.grid.floorAt(p.x, p.z) === ' ' || S.grid.resolve({ ...p }, 0.45) || S.grid.resolve({ ...e }, 0.42) || !S.grid.los(p.x, p.z, e.x, e.z, 0.42)) continue; P.pos.set(p.x, 0, p.z); P.yaw = a; P.vx = P.vz = 0; return { sh, sx, cz }; } return null; };
  q.run = (f, on = true) => { q.b.move = { x: on ? f.sx : 0, y: on ? -f.cz : 0 }; q.b.run = on; };
};
const help = (c) => c.page.evaluate(HELP);
const start = (c, o) => c.page.evaluate((o) => globalThis.__sk.start(o), o);
const go = (c, o) => c.page.evaluate(async ({ src, o }) => { globalThis.__enter = (0, eval)(`(${src})`); await globalThis.__enter({ gear: 'fair', stars: 3, night: 'market', ...o }); const E = globalThis.__vr.cur, m = E.mods.list.find((x) => x.id === 'night/market'); return { z: m?.zone && [m.zone.s0, m.zone.s1], total: E.plan.total, body: E.plan.body, sec: E.plan.sections.map((x) => [x.type, x.s0, x.s1]) }; }, { src: String(enter), o });

export default [
  {
    id: 'skill-learn', async run(c) { // 次数够了、又轮到它，才在开场说；一单一招；没够的那晚什么都没有
      await help(c); for (const [id, k, n] of [['slide', 'scoop', 400], ['brick', 'stack', 120], ['bank', 'hoop', 40]]) {
        const less = await start(c, { n: { [k]: n - 1 }, plan: { treat: 'skill.' + id } }); c.ok(!less.some((m) => m === 'skill/' + id), `${id} 差一次（${n - 1}/${n}）：不教，也用不了`);
        const r = await c.page.evaluate(async ({ id, k, n }) => {
          const V = globalThis.__vr, q = globalThis.__sk, log = [], B = V.ui.banner; V.ui.banner = function (...a) { log.push(a[0]); return B.apply(this, a); }; try { const mods = await q.start({ n: { [k]: n, scoop: 999, stack: 999, hoop: 999 }, plan: { treat: 'skill.' + id } }), S = V.cur; q.step(30); const { afterNight } = await import('/src/game/story.js'), d = V.state.d; S.run.empty = false; const was = d.skill.has.length; afterNight(d, S.run); return { mods: mods.filter((m) => m.startsWith('skill/') && m !== 'skill/count'), said: log.filter((t) => /学会|New move/.test(t)), was, has: d.skill.has.slice() }; } finally { V.ui.banner = B; }
        }, { id, k, n }); c.say(JSON.stringify(r)); c.ok(r.mods.length === 1 && r.mods[0] === 'skill/' + id, '当晚只多了这一招，别的招次数再够也不来'); c.ok(r.said.length === 1, `开场说一遍：${r.said[0]}`); c.ok(r.was === 0 && r.has.length === 1 && r.has[0] === id, '结算时才写进存档');
      }
      const again = await c.page.evaluate(async () => { const V = globalThis.__vr, q = globalThis.__sk, log = [], B = V.ui.banner; V.ui.banner = function (...a) { log.push(a[0]); return B.apply(this, a); }; try { const m = await q.start({ has: ['slide', 'brick', 'bank'] }); q.step(30); return { m: m.filter((x) => x.startsWith('skill/')), said: log.filter((t) => /学会|New move/.test(t)).length }; } finally { V.ui.banner = B; } }); c.ok(again.m.length === 4 && again.said === 0, '学会了以后每晚都在，不再说');
    },
  },
  {
    id: 'skill-slide', async run(c) {
      await help(c); await start(c, { place: 'savings', has: ['slide'], ch: 3, plan: { cuts: false } });
      const one = (o = {}) => c.look((S, o) => {
        const V = globalThis.__vr, q = globalThis.__sk, P = S.player, m = S.mods.list.find((x) => x.id === 'skill/slide'), n0 = m.n.slides, r = {}; P.bag.length = 0; P._weigh(); P.stamina = P.st.stamina; P.held = null; S.crew.list.length = 0; S.guards.list.forEach((g) => (g.blind = 99));
        for (let i = 0; i < (o.room === undefined ? 0 : Math.round(P.bagCap * 8 - o.room)); i++) P.stow(S.take.make('cash', { kind: 'rack', how: 'shelf' })); const f = q.face(S, (sh) => sh.type === 'cash' && sh.n >= (o.min || 12)); if (!f) return { none: 1, shelves: S.level.shelves.filter((x) => x.type === 'cash').map((x) => x.n) }; if (o.few) f.sh.n = o.few; if (o.noRun) P.lockRun('t');
        const near = () => Math.hypot(P.pos.x - f.sh.x, P.pos.z - f.sh.z); q.run(f, true); q.step(120, () => (o.noRun ? near() < 2.2 : !!m.can)); r.sp = +P.speed.toFixed(1); r.d = +near().toFixed(2); r.label = m.label('action')?.text; const b0 = P.bag.length, sh0 = f.sh.n, t0 = S.t; q.b.action = true; q.step(1); r.on = m.n.slides - n0; r.lock = !!P.busy?.lock;
        if (!o.hold) q.b.action = false; q.run(f, false); q.step(400, () => S.t - t0 > 0.02 && !P.busy && r.on > 0); r.sec = +(S.t - t0).toFixed(2); r.got = P.bag.length - b0; r.left = sh0 - f.sh.n; r.end = +near().toFixed(2); r.tilt = +P.ch.root.rotation.x.toFixed(2); if (o.hold) { q.step(40); r.more = P.bag.length - b0; q.b.action = false; } P.freeRun('t'); q.step(5); return r;
      }, o);
      const a = await one(); c.say('平常：' + JSON.stringify(a)); c.ok(a.on === 1 && a.got === 10 && a.left === 10, '跑着点一下，一把搂走十捆'); c.ok(a.sec > 0.9 && a.sec < 1.05, `从按下到能动 ${a.sec} 秒（滑 0.45 + 起身 0.5）`); c.ok(a.label === '滑铲' || a.label === 'Power Slide', '按键上写着滑铲'); c.ok(a.tilt === 0, '起来以后站直了');
      const few = await one({ few: 4 }); c.say('只剩 4 捆：' + JSON.stringify(few)); c.ok(few.on === 1 && few.got === 4, '不够十捆就搂光'); const tight = await one({ room: 3 }); c.say('背包剩 3 捆的地方：' + JSON.stringify(tight)); c.ok(tight.on === 1 && tight.got === 3 && tight.left === 3, '背包剩几格搂几捆，架子上一捆没丢');
      const walk = await one({ noRun: true }); c.say('不能跑：' + JSON.stringify(walk)); c.ok(!walk.none && !walk.on && !walk.lock, '跑不起来就滑不了'); const hold = await one({ hold: true, min: 20 }); c.say('按着不松：' + JSON.stringify(hold)); c.ok(hold.more > hold.got, '按着不松手，起身以后接着扫');
      const hit = await c.look((S) => { const q = globalThis.__sk, P = S.player, m = S.mods.list.find((x) => x.id === 'skill/slide'), r = {}; P.bag.length = 0; P._weigh(); P.stamina = P.st.stamina; const f = q.face(S, (sh) => sh.type === 'cash' && sh.n >= 10); if (!f) return { none: 1 }; q.run(f, true); q.step(120, () => !!m.can); q.b.action = true; q.step(1); q.b.action = false; q.run(f, false); q.step(36); r.slid = !!m.on; const g = S.guards.spawn('guard', P.pos.x + 1, P.pos.z) || S.guards.list[S.guards.list.length - 1]; P.inv = 0; r.caught = P.caught(g); r.off = !m.on; r.tilt = P.ch.root.rotation.x; r.grab = !!P.grab; q.step(200, () => !P.grab); return r; }); c.say('起身时被扑：' + JSON.stringify(hit)); c.ok(hit.slid && hit.caught && hit.off && hit.tilt === 0 && hit.grab, '起身那半秒被扑中是真抓');
      await c.shot('skill-slide');
    },
  },
  {
    id: 'skill-brick', async run(c) {
      await help(c); await start(c, { has: ['brick'], ch: 3 });
      const one = (o = {}) => c.look((S, o) => {
        const q = globalThis.__sk, P = S.player, m = S.mods.list.find((x) => x.id === 'skill/brick'), r = {}, V0 = S.van.at; q.b.move = { x: 0, y: 0 }; for (const g of S.guards.list) { g.ch.root.visible = false; if (g.fan) g.fan.mesh.visible = false; } S.guards.list.length = 0;
        const G = S.grid.start; let best = null; S.crew.list.length = 0; if (o.van) best = { x: V0.x, z: V0.rear + 5, a: Math.PI }; else for (let k = 0; k < 16 && !best; k++) for (let i = 0; i < 90 && !best; i++) { const a = (k / 16) * 6.283, x = G.x + ((i % 10) - 5) * 1.5, z = V0.rear + 6 + Math.floor(i / 10) * 1.2; if (S.grid.floorAt(x, z) === ' ' || S.grid.resolve({ x, y: 0, z }, 0.45) || !S.grid.los(x, z, x + Math.sin(a) * 7, z + Math.cos(a) * 7, 0.4)) continue; best = { x, z, a }; } if (!best) return { none: 1 };
        P.held = null; P.bag.length = 0; P._weigh(); P.pos.set(best.x, 0, best.z); P.yaw = best.a; P.vx = P.vz = 0; const n = 6; let left = n; S.carry.acc = n; S.carry._stackFrom(0, () => { left--; return { h: S.items.make('gold', {}), it: S.take.make('gold', { kind: 'gold', how: 'pallet' }), from: { x: P.pos.x, y: 1, z: P.pos.z, copy() {}, clone() { return this; } } }; }, () => left > 0); q.step(30); r.bars = P.held?.bars.length; let g = null;
        if (!o.van && !o.empty) { g = S.guards.spawn('guard', P.pos.x + Math.sin(best.a) * 6, P.pos.z + Math.cos(best.a) * 6) || S.guards.list[S.guards.list.length - 1]; g.x = P.pos.x + Math.sin(best.a) * 6 + (o.side || 0) * Math.cos(best.a); g.z = P.pos.z + Math.cos(best.a) * 6 - (o.side || 0) * Math.sin(best.a); g.blind = 9; g.think = 9; q.step(2); r.label = m.label('throw')?.text; }
        let brick; const off = S.bus.on('brick', e => { brick = e.it; }), h0 = S.run.hoops, c0 = S.run.cargo.length; q.b.throw = true; q.step(20); if (o.van) q.step(120, () => S.carry.toss.v.van); r.lock = S.carry.toss.v.lock; r.spec = !!m.mine; q.b.throw = false; q.step(2); r.after = P.held?.bars.length ?? 0; r.thrown = m.n.thrown; let peak = 0; q.step(70, () => { peak = Math.max(peak, g?.stun || 0); }); r.stun = +peak.toFixed(1); r.hoops = S.run.hoops - h0; r.cargo = S.run.cargo.slice(c0).map((x) => [x.type, !!x.m.hoop]); off(); r.floor = S.items.loose.filter((l) => l.type === 'gold' && l.it === brick).length; r.tilt = S.carry.toss.on; P.held && S.carry.release(); for (const l of [...S.items.loose]) S.items.remove(l); if (g) g.ch.root.visible = false; S.guards.list.length = 0; q.step(2); return r;
      }, o);
      const a = await one(); c.say('六米外正前方：' + JSON.stringify(a)); c.ok(a.bars === 6 && a.after === 5 && a.thrown === 1, '按住松手，塔矮一根'); c.ok(a.stun > 2.5 && a.stun <= 3.05, `砸中晕 ${a.stun} 秒`); c.ok(a.floor === 1, '那根落在地上，捡得回来'); c.ok(a.label === '飞砖' || a.label === 'Brick Toss', '面前有人时按键写着飞砖');
      const s = await one({ side: 1.6 }); c.say('偏一点：' + JSON.stringify(s)); c.ok(s.lock && s.stun > 2.5, '偏十几度也会对准他'); const e = await one({ empty: true }); c.say('面前没人：' + JSON.stringify(e)); c.ok(e.after === 5 && e.floor === 1 && !e.stun, '没人就照力度飞出去，落地');
      const v = await one({ van: true }); c.say('对着车厢：' + JSON.stringify(v)); c.ok(v.cargo.length === 1 && v.cargo[0][0] === 'gold' && !v.cargo[0][1] && v.hoops === 0, '飞进车厢照装，不算投篮');
      const mods = await start(c, { has: ['brick'], ch: 3, kit: 'wok' }), t = await one({ empty: true }); c.say('带着弹簧锅：' + JSON.stringify(t)); c.ok(mods.includes('kit/wok') && t.after === 5 && t.thrown === 1, '带着锅也能从塔顶抽一根扔出去'); await c.shot('skill-brick');
    },
  },
  {
    id: 'skill-bank', async run(c) {
      await help(c); const pay = {}; for (const [who, has] of [['会', ['bank']], ['不会', []]]) {
        await start(c, { has, ch: 3 }); pay[who] = await c.look((S) => {
          const q = globalThis.__sk, r = {}, d = (o) => { const it = S.take.make('coin', { kind: 'sack', how: 'floor' }), c = S.van._cargo(S.take.lock(it), o, true); return c.value; }; const plain = d({}), hoop = d({ hoop: true }), board = d({ hoop: true, board: true }); r.hoop = +(hoop / plain - 1).toFixed(3); r.board = +(board / plain - 1).toFixed(3); return r;
        });
      } c.say(JSON.stringify(pay)); c.ok(Math.abs(pay['会'].board / pay['会'].hoop - 2) < 0.05, `学会了：投篮多 ${pay['会'].hoop}，打板多 ${pay['会'].board}`); c.ok(Math.abs(pay['不会'].board - pay['不会'].hoop) < 0.01, `没学会：打板和投篮一样多（现在 ${pay['不会'].board} / ${pay['不会'].hoop}）`);
      const tot = { spots: 0, got: 0, tried: 0, boards: 0, sent: 0 }; for (const place of ['corner', 'savings', 'jewel']) {
        await start(c, { has: ['bank'], place, ch: 3, plan: { cuts: false } }); const r = await c.look((S) => {
          const q = globalThis.__sk, P = S.player, m = S.mods.list.find((x) => x.id === 'skill/bank'), va = S.van.at, o = { spots: 0, tried: 0, got: 0, boards: 0, miss: [] }; for (const g of S.guards.list) g.ch.root.visible = false; S.guards.list.length = 0; S.bus.on('hoop', (e) => { o.got++; if (e.board) o.boards++; }); let last = null;
          for (let x = va.x - 8; x <= va.x + 8 && o.tried < 14; x += 2) for (let z = va.rear + 1.5; z <= va.rear + 9 && o.tried < 14; z += 2) {
            if (S.grid.floorAt(x, z) === ' ' || S.grid.resolve({ x, y: 0, z }, 0.45)) continue; let sol = null, a = 0; for (let k = 0; k < 16 && !sol; k++) { a = (k / 16) * 6.283; sol = m.solve(x, z, a, S.run.stats.throwRange); } if (!sol) continue; o.spots++; o.tried++;
            q.b.move = { x: 0, y: 0 }; P.held = null; P.pos.set(x, 0, z); P.vx = P.vz = 0; P.yaw = Math.atan2(sol.x - x, sol.z - z); const l = S.items.drop(S.take.make('coin', { kind: 'sack', how: 'floor' }), x, 0, z, 0, 0, 0, { rest: true }); S.carry._liftSack(l); q.step(20); P.pos.set(x, 0, z); P.yaw = P.aimYaw = Math.atan2(sol.x - x, sol.z - z);
            const n0 = o.boards; q.b.throw = true; q.step(3); P.aimYaw = Math.atan2(sol.x - x, sol.z - z); q.step(120, () => !!m.got && !S.carry.toss.v.van); const gold = !!m.got; q.b.throw = false; q.step(160); if (o.boards === n0) o.miss.push([+x.toFixed(0), +z.toFixed(0), gold]); P.held = null; for (const l of [...S.items.loose]) if (l.type === 'coin' && l.by === 'me') S.items.remove(l);
          } o.n = m.n; return o;
        }); c.say(place + ' ' + JSON.stringify(r)); for (const k of ['spots', 'tried', 'got', 'boards']) tot[k] += r[k]; tot.sent += r.n.sent;
      } c.ok(tot.tried >= 20 && tot.sent >= 25 && tot.boards / tot.sent > 0.9, `三家店 ${tot.tried} 个站位亮过 ${tot.sent} 次金圈，松手后 ${tot.boards} 次撞墙进车`); await c.shot('skill-bank');
    },
  },
  {
    id: 'skill-play', bots: ['bank', 'skill'], async run(c) { // 整单照常打：会手艺和不会的比，用得上、不出错、不乱赚
      const R = []; for (const place of ['savings', 'central']) for (const seed of c.seeds) {
        const one = async (has) => { await help(c); await start(c, { place, has, ch: place === 'central' ? 6 : 3, seed: seed * 41, kit: 'flash' }); const r = await c.go({ skill: 'normal', seed, max: 200, only: ['bank', 'skill'], leave: 'auto' }); return { r, ...(await c.look((S) => { const n = (id) => S.mods?.list.find((x) => x.id === 'skill/' + id)?.n; return { v: S.run.cargo.reduce((a, x) => a + x.value, 0), slide: n('slide'), brick: n('brick'), t: S.t, by: S.run.grabs }; })) }; };
        const a = await one([]), b = await one(['slide', 'brick', 'bank']); c.ok(!b.r.errors.length && b.v > 0, `${place}#${seed} 打得完` + b.r.errors.slice(0, 2).join('|')); R.push({ who: `${place}#${seed}`, a: a.v, b: b.v, slides: b.slide.slides, got: b.slide.got, thrown: b.brick.thrown, hit: b.brick.hit, by: [a.by, b.by] });
      } for (const r of R) c.say(JSON.stringify(r)); const A = R.reduce((n, r) => n + r.a, 0), B = R.reduce((n, r) => n + r.b, 0), k = B / A; c.ok(R.some((r) => r.slides > 0), `滑铲用了 ${R.reduce((n, r) => n + r.slides, 0)} 次，搂了 ${R.reduce((n, r) => n + r.got, 0)} 捆；飞砖扔 ${R.reduce((n, r) => n + r.thrown, 0)} 中 ${R.reduce((n, r) => n + r.hit, 0)}`); c.ok(k > 0.85 && k < 1.5, `会手艺的收入是不会的 ${k.toFixed(2)} 倍`);
      const T = []; for (const seed of c.seeds) { await help(c); await start(c, { place: 'central', has: ['brick'], ch: 6, seed: seed * 41, kit: 'flash' }); const r = await c.go({ skill: 'normal', seed, max: 240, only: ['bank', 'skill'], leave: 'auto', bank: { over: 30, only: ['gold'] } }), q = await c.look((S) => { const m = S.mods?.list.find((x) => x.id === 'skill/brick'); return [m?.n.thrown, m?.n.hit, S.run.grabs]; }); c.ok(!r.errors.length, `赖着只搬金条 #${seed}：飞砖扔 ${q[0]} 中 ${q[1]}，被抓 ${q[2]} 次`); T.push(q[0]); } c.ok(T.some((n) => n > 0), '保安追上来时，机器人扔过飞砖'); // 整单里很少有抱着金塔被追的时候，专门赖一会儿
    },
  },
  {
    id: 'ev-dark', async run(c) { // 停电：预告三秒、黑十秒、机关全停、巡逻看不见、货发亮、准时亮回来
      for (const place of ['savings', 'jewel']) {
        await help(c); const mods = await start(c, { place, night: 'blackout', ch: 3, seed: 7 }); c.ok(mods.includes('night/blackout'), `${place} 装上了停电`);
        const r = await c.look((S) => {
          const V = globalThis.__vr, q = globalThis.__sk, m = S.mods.list.find((x) => x.id === 'night/blackout'), r = { at: +m.at.toFixed(2), time: S.run.time }, ev = []; S.bus.on('night:event', (e) => ev.push([+S.t.toFixed(2), e.id, e.on])); const T = {}; const mark = (k) => { T[k] ??= +S.t.toFixed(2); }; let rad = null; const R = S.hud.radio.bind(S.hud); S.hud.radio = (...a) => { if (m.st === 'warn' || m.st === 'wait') rad = a[0]; return R(...a); };
          S.player.pos.set(S.grid.start.x, 0, S.grid.start.z); q.step(60 * 200, () => { S.player.inv = 1; mark(m.st); if (m.st === 'dark' && m.dark.left < 5 && r.pw === undefined) { r.pw = S.haz.on; const G = S.guards, g = G.list.find((q) => q.state === 'patrol') || G.spawn('guard', S.grid.start.x, S.grid.start.z - 5, { state: 'patrol' }), y0 = g.yaw, x0 = g.x, z0 = g.z; r.vis = [+S.vis(g).toFixed(1)]; r.turn = 0; for (let i = 0, y = y0; i < 60; i++) { S.player.inv = 1; V.step(1 / 60); r.turn += Math.abs(g.yaw - y); y = g.yaw; } r.still = +Math.hypot(g.x - x0, g.z - z0).toFixed(2); r.turn = +r.turn.toFixed(2); r.dim = +S.light.dimK.toFixed(2); r.rim = +(S.items.rimK ?? 0); r.quiet = !S.alarm; } return m.st === 'off'; });
          q.step(60); return { ...r, T, ev, rad, back: S.haz.on, dim1: +S.light.dimK.toFixed(2), alarm: S.alarm };
        }); c.say(JSON.stringify(r)); const warn = r.T.dark - r.T.warn, sec = r.T.off - r.T.dark; c.ok(warn > 2.9 && warn < 3.1, `提前 ${warn.toFixed(1)} 秒灯先抖，对讲机喊：${r.rad}`); c.ok(sec > 9.8 && sec < 10.2, `黑 ${sec.toFixed(1)} 秒`); c.ok(r.at >= 0.35 && r.at <= 0.6, `在安静时间的 ${r.at} 处`); c.ok(r.pw === false && r.back === true, '黑着的时候机关全停，亮了又开'); c.ok(r.vis[0] > 0 && r.vis[0] <= 1.5 && r.still < 0.15 && r.turn > 0.1, `巡逻最多看 ${r.vis[0]} 米，站在原地摸（挪了 ${r.still} 米、转了 ${r.turn}）`); c.ok(r.dim < 0.25 && r.dim1 > 0.95, `亮度 ${r.dim} → ${r.dim1}`); c.ok(r.ev.length === 2 && r.ev[0][2] === true && r.ev[1][2] === false, '灭和亮各报一次');
      }
      await start(c, { place: 'savings', night: 'blackout', ch: 3, seed: 7 }); await c.look((S) => { const q = globalThis.__sk, m = S.mods.list.find((x) => x.id === 'night/blackout'); q.step(12000, () => { S.player.inv = 1; return m.st === 'dark' && m.dark.left < 7; }); }); await c.shot('ev-dark');
    },
  },
  {
    id: 'ev-dark-bell', async run(c) { // 铃先响了就不停电；黑着时响铃，灯提前亮
      await help(c); const one = (when) => start(c, { place: 'savings', night: 'blackout', ch: 3, seed: 9 }).then(() => c.look((S, when) => { const q = globalThis.__sk, m = S.mods.list.find((x) => x.id === 'night/blackout'), r = {}; q.step(12000, () => { S.player.inv = 1; return when === 'before' || (when === 'warn' ? m.st === 'warn' && m.t > 1 : m.st === 'dark' && m.dark.left < 6); }); r.left = +m.dark.left.toFixed(1); S.ring('clock'); q.step(30); r.st = m.st; r.on = m.dark.on; r.power = S.haz.on; q.step(200, () => { S.player.inv = 1; }); r.never = m.st === 'off' && !m.dark.on; r.dim = +S.light.dimK.toFixed(2); return r; }, when));
      for (const w of ['before', 'warn', 'dark']) { const r = await one(w); c.say(w + ' ' + JSON.stringify(r)); c.ok(r.never && !r.on && r.power && r.dim > 0.9, { before: '还没预告铃就响了：不停电', warn: '抖灯那三秒里响铃：取消', dark: `还剩 ${r.left} 秒时响铃：灯马上亮` }[w]); }
    },
  },
  {
    id: 'ev-dark-play', bots: ['bank'], async run(c) { // 机器人照常打一整单：不卡、不报错、装得到货
      const R = []; for (const place of ['savings', 'jewel']) for (const seed of c.seeds) { await help(c); await start(c, { place, night: 'blackout', ch: place === 'jewel' ? 4 : 3, seed: seed * 53 }); const r = await c.go({ skill: 'normal', seed, max: 200, leave: 'auto', only: ['bank'] }), q = await c.look((S) => ({ cargo: S.run?.cargo.length ?? 0, dark: S.mods?.list.find((x) => x.id === 'night/blackout')?.st })); R.push(`${place}#${seed} 装 ${q.cargo} 件 ${q.dark || ''}`); c.ok(!r.errors?.length && q.cargo > 0, `${place}#${seed} 打得完${r.errors?.length ? '：' + r.errors.slice(0, 2).join('|') : ''}`); } c.say(R.join('；'));
    },
  },
  {
    id: 'ev-market', async run(c) {
      for (const [place, half] of [['corner', 7], ['savings', 8], ['central', 9], ['museum', 7.2]]) {
        const a = await go(c, { place, seed: 7 }), i = a.sec.findIndex((x) => x[0] === 'market'), sum = a.sec.reduce((n, x) => n + x[2] - x[1], 0), k = (a.z[1] - a.z[0]) / a.body; c.ok(i > 0 && Math.abs(k - 0.14) < 0.03, `${place} 占全程 ${(k * 100).toFixed(0)}%（${a.z.join('–')} 米）`); c.ok(sum === a.total && a.sec.every((x, j) => !j || x[1] === a.sec[j - 1][2]), '总长没变，段落首尾相接'); c.ok(a.sec[i - 1][0] !== 'narrow' && a.sec[i + 1][0] !== 'narrow' && a.body - a.z[1] >= 300, '不挨窄道，离终局三百米以外');
        const w = await c.look((E) => { const m = E.mods.list.find((x) => x.id === 'night/market'), it = E.plan.items.filter((x) => x.kind === 'stall' && x.s > m.zone.s0); return { n: it.length, free: +Math.min(...it.map((x) => (Math.abs(x.x) - 0.62) / E.track.half(x.s))).toFixed(2) }; }); c.ok(w.n > 40 && w.free >= 0.59, `${w.n} 座摊子，中间留 ${(w.free * 100).toFixed(0)}%`); void half;
      }
      const cliff = await go(c, { place: 'reserve', seed: 7 }); c.ok(!cliff.z, '左山右海的路不放夜市');
      await go(c, { place: 'savings', seed: 7 }); const r = await c.look((E) => {
        const V = globalThis.__vr, m = E.mods.list.find((x) => x.id === 'night/market'), van = E.van, b = (V.input.bot = { move: { x: 0, y: 0 }, action: false, throw: false, tool: false }), log = [], w = E.warn.bind(E); E.warn = (...a) => { log.push([+E.t.toFixed(2), a[0]]); w(...a); }; let near = null;
        V.fast(60, () => { van.hp = van.maxHp; van.inv = 1; return van.s > m.zone.s0 - 6; }); near = +E.t.toFixed(2); van.inv = 0; for (const p of E.police.list) if (p.mode === 'parked') p.s -= 500; const hp = van.hp, lost = E.run.lost, cash = E.run.nearCash, o = { log, near, cop: 0, slip: 0 }; let cop = E.police.list.find((p) => p.mode !== 'wreck' && p.mode !== 'parked'); if (!cop) cop = E.police.spawn(); const v0 = van.v; let v1 = 99;
        for (let i = 0; i < 260 && van.s < m.zone.s1 - 10; i++) { const st = E.obs.list.find((q) => q.kind === 'stall' && q.s > van.s + 3 && q.x > 0); b.move.x = st ? Math.max(-1, Math.min(1, (st.x - 1.2 - van.x) * 0.8)) : 0; for (const p of E.police.list) if (p !== cop) p.s = Math.min(p.s, van.s - 60); if (cop.gone || cop.mode === 'wreck') cop = E.police.spawn(); if (cop.slip <= 0) { cop.mode = 'tail'; cop.t = 0; cop.hold = 0; if (van.s - cop.s > 24) cop.s = van.s - 12; } van.inv = 0; V.step(1 / 30); v1 = Math.min(v1, van.v); if (cop.slip > 0) o.slip++; }
        V.input.bot = null; return { ...o, n: m.n, dv: +(v0 - v1).toFixed(1), hp: +(hp - van.hp).toFixed(2), lost: Math.round(E.run.lost - lost), cash: Math.round(E.run.nearCash - cash) };
      }); c.say(JSON.stringify(r)); const warn = r.log.find((x) => /灯|Lights/.test(x[1])), at = r.log.find((x) => /夜市|Night/.test(x[1])); c.ok(warn && r.near - warn[0] >= 2.9, `提前 ${(r.near - warn[0]).toFixed(1)} 秒喊：${warn[1]}`); c.ok(!!at, '到跟前再喊一次：' + at?.[1]); c.ok(r.n.hit > 2 && r.dv > 2, `撞飞 ${r.n.hit} 座摊子，最多慢了 ${r.dv} 米/秒`); c.ok(r.hp < 0.01 && r.lost === 0, `没伤车（${r.hp}）、没掉货（${r.lost}）`); c.ok(r.n.cops > 0 && r.slip > 0 && r.cash > 0, `绊倒警车 ${r.n.cops} 次，进账 ${r.cash}`); await c.shot('ev-market');
    },
  },
  {
    id: 'ev-market-road', async run(c) { // 三档手感都开得过去
      const R = []; let n = 0, all = 0; for (const place of ['corner', 'savings', 'central']) for (const seed of c.seeds) { await go(c, { place, seed: seed * 91 }); const r = await c.page.evaluate((seed) => { const V = globalThis.__vr, r = globalThis.__bots.run({ skill: 'normal', road: ['good', 'normal', 'slow'][seed % 3], seed, max: 150, only: ['road'], each: () => !!V._res }), run = V.cur.run; V.input.bot = null; return { ok: !!run.escaped, why: V.cur.loseKind || '', err: r.errors, n: V.cur.mods.list.find((m) => m.id === 'night/market').n }; }, seed); all++; if (r.ok) n++; R.push(`${place}#${seed} ${r.ok ? '逃掉' : r.why} 撞 ${r.n.hit} 绊 ${r.n.cops}`); c.ok(!r.err.length, `${place}#${seed} 没报错` + r.err.slice(0, 2).join('|')); } c.say(R.join('；')); c.ok(n >= Math.ceil(all * 0.6), `逃掉 ${n}/${all}`);
    },
  },
];
