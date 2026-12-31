// 最后两招手艺（连开、站上去）和三种突发（喷淋、运钞车、修路）。跑法：node tools/bot-story.mjs events2 --v
// 单写：skill-spree / skill-ride / ev-sprinkler / ev-armored / ev-armored-all / ev-roadwork / ev-play-truck / ev-play-rain / ev-play-ride（司机真打）（一帧画多少看 tools/scenes/night5.js；修路的规矩在 tools/night5.test.mjs）
import { enter } from '../bot-escape.mjs';

/** 页面里的帮手：开一单、走到能动、步进、按键、撬一格、推一件大的 */
const HELP = () => {
  const V = globalThis.__vr, q = (globalThis.__q = {}), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  q.start = async ({ has = [], n = {}, ch, d: more = null, ...o }) => {
    const { fresh } = await import('/src/game/fresh.js'), d = fresh(9); d.stat.runs = 12; d.stat.wins = 10; d.look.gift = 2; d.skill.has = has; Object.assign(d.skill.n, n); if (more) for (const k in more) Object.assign(d[k], more[k]); V.state.load(d); await V.debug.start({ place: 'savings', seed: 11, ch, ...o });
    const S = V.cur; q.b = V.input.bot = { move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false }; for (let i = 0; i < 300 && S.phase !== 'play'; i++) V.step(1 / 30); return S.run.mods.heist;
  };
  q.mod = (id) => V.cur.mods.list.find((m) => m.id === id);
  q.step = (n, f) => { for (let i = 0; i < n; i++) { if (f?.(i) === true) return i; V.step(1 / 60); } return n; };
  q.tap = (k) => { q.b[k] = true; q.step(2); q.b[k] = false; q.step(1); };
  q.free = () => { const S = V.cur; S.crew.list.length = 0; for (const g of S.guards.list) { g.ch.root.visible = false; if (g.fan) g.fan.mesh.visible = false; } S.guards.list.length = 0; };
  /** 站到 b 跟前撬开它。slip = 先故意滑几次 */
  q.pick = (b, slip = 0) => {
    const S = V.cur, P = S.player; P.pos.set(b.x + Math.sin(b.yaw) * 0.8, 0, b.z + Math.cos(b.yaw) * 0.8); P.vx = P.vz = 0; q.step(2); S.crack.start(b); let left = slip;
    for (let i = 0; i < 1500 && S.crack.lock; i++) { const k = S.crack.lock, d = Math.abs(wrap(k.ang - k.c)), hit = k.pause <= 0 && (left > 0 ? d > k.w / 2 + 0.3 : d < k.core / 2); if (hit) { q.b.action = true; V.step(1 / 60); q.b.action = false; V.step(1 / 60); if (left > 0) left--; } else V.step(1 / 120); } return b.done;
  };
  /** 离车尾远、朝着一条空走廊的站位：{ x, z, a, d 能直着走多远 }，挑最长的 */
  q.lane = (r = 0.95, need = 8) => {
    const S = V.cur, G = S.grid, P = S.player; let best = null; for (let gx = 0; gx < 60; gx++) for (let gz = 0; gz < 40; gz++) { const x = G.X(gx) , z = G.Z(gz); if (G.floorAt(x, z) === ' ' || G.floorAt(x, z) === undefined || G.isYard?.(x, z) || G.resolve({ x, y: 0, z }, r)) continue; for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.2832; let d = 0; while (d < 16 && !G.resolve({ x: x + Math.sin(a) * d, y: 0, z: z + Math.cos(a) * d }, r)) d += 0.5; if (d >= need && (!best || d > best.d)) best = { x, z, a, d }; } } void P; return best;
  };
};
const help = (c) => c.page.evaluate(HELP);
const start = (c, o) => c.page.evaluate((o) => globalThis.__q.start(o), o);
const go = (c, o) => c.page.evaluate(async ({ src, o }) => { globalThis.__enter = (0, eval)(`(${src})`); await globalThis.__enter({ gear: 'fair', stars: 3, ...o }); const E = globalThis.__vr.cur; return { total: E.plan.total, body: E.plan.body, sec: E.plan.sections.map((x) => [x.type, x.s0, x.s1]) }; }, { src: String(enter), o });

/** 司机照常打一整单，打完用 read 看一眼 */
const play = async (c, o, only, read) => { await help(c); await start(c, o); const r = await c.go({ skill: 'normal', seed: o.seed, max: 200, leave: 'auto', only }), q = await c.look(read); c.ok(!r.errors?.length && q.cargo > 0, `${o.place}#${o.seed} 打得完，装 ${q.cargo} 件${r.errors?.length ? '：' + r.errors.slice(0, 2).join('|') : ''}`); return q; };

export default [
  {
    id: 'skill-spree', async run(c) { // 连开：两格没滑手送第三格，滑一次断，走开断，别的开法不算
      await help(c); const open = () => start(c, { has: ['spree'], ch: 6, place: 'central', plan: { cuts: false } }), mods = await open(); c.ok(mods.includes('skill/spree'), '学会以后每晚都在');
      const one = async (o) => { await open(); return c.look((S, o) => {
        const q = globalThis.__q, m = q.mod('skill/spree'), r = {}, by = {}; q.free(); for (const b of S.level.boxes) if (!b.done && !b.safe && b.wall !== undefined) (by[b.wall] ||= []).push(b); const W = Object.values(by).filter((l) => l.length >= 4).sort((a, b) => b.length - a.length); if (!W[0]) return { none: Object.values(by).map((l) => l.length) }; S.time = 999; S.player.inv = 99; S.player.bag.length = 0; S.player._weigh();
        const L = W[0], n0 = m.n.given, done0 = S.level.boxes.filter((b) => b.done).length, ev = []; const off = S.bus.on('box', (e) => ev.push([e.by, e.perfect, +S.t.toFixed(2)])); q.pick(L[0]); if (o.force) S.crack.force(L[1]); if (o.away) { S.player.pos.x += 9; q.step(3); } if (o.other && W[1]) q.pick(W[1][0]);
        const types = L.filter((b) => !b.done).map((b) => [b, b.type]); q.pick(L.find((b) => !b.done), o.slip || 0); const t0 = S.t; r.run = m.run; q.step(90); r.given = m.n.given - n0; r.opened = S.level.boxes.filter((b) => b.done).length - done0; const g = ev[ev.length - 1]; r.last = g; r.after = g && +(g[2] - t0).toFixed(2); r.up = types.filter(([b, t]) => b.done && b.type !== t).length; r.boxes = L.length; off?.(); m._off(); m.gift = null; for (const l of [...S.items.loose]) S.items.remove(l); return r;
      }, o); };
      const a = await one({}); c.say('没滑手：' + JSON.stringify(a)); c.ok(a.given === 1 && a.opened === 3, `撬两格，开了 ${a.opened} 格`); c.ok(a.last?.[1] === true && a.after > 0.2 && a.after < 0.45, `第三格 ${a.after} 秒后自己弹开，按完美算`); c.ok(a.run === 0, '送完重新数');
      const s = await one({ slip: 1 }); c.say('第二格滑一次：' + JSON.stringify(s)); c.ok(s.given === 0 && s.opened === 2, '滑过手就不送'); const w = await one({ away: 1 }); c.say('中间走开九米：' + JSON.stringify(w)); c.ok(w.given === 0, '离开那面墙就断'); const f = await one({ force: 1 }); c.say('中间砸开一格：' + JSON.stringify(f)); c.ok(f.given === 1 && f.opened === 4, '砸开的不算数，也不打断');
      const o = await one({ other: 1 }); c.say('中间换一面墙：' + JSON.stringify(o)); c.ok(o.given === 0, '两面墙不能凑'); await open(); await c.look((S) => { const q = globalThis.__q, m = q.mod('skill/spree'); q.free(); const by = {}; for (const b of S.level.boxes) if (!b.safe) (by[b.wall] ||= []).push(b); const L = Object.values(by).sort((a, b) => b.length - a.length)[0]; q.pick(L[0]); q.pick(L[1]); q.step(400, () => !m.gift || m.gift.t > 0.2); }); await c.shot('skill-spree');
    },
  },
  {
    id: 'skill-ride', async run(c) { // 站上去：推快了才行；提速、慢慢停、撞飞保安、撞墙掉钱、跳下来车接着滚、滑进车尾装车
      await help(c); const mods = await start(c, { has: ['ride'], ch: 5, place: 'central', plan: { cuts: false } }); c.ok(mods.includes('skill/ride'), '学会以后每晚都在');
      const one = (o) => c.look((S, o) => {
        const q = globalThis.__q, m = q.mod('skill/ride'), P = S.player, H = S.heavy, r = {}, V = S.van.at; q.free(); S.time = 999; if (P.held) H.letGo(); q.b.move = { x: 0, y: 0 }; const p = H.list.find((x) => !x.loaded && x.type === 'pallet') || H.list.find((x) => !x.loaded); if (!p) return { none: H.list.map((x) => x.type) };
        for (const x of H.list) if (x !== p && !x.loaded) { x.c.on = false; } const ln = o.van ? { x: V.x, z: V.rear + 9, a: Math.PI, d: 9 } : q.lane(p.r + 0.1, 9); if (!ln) return { none: 'lane' }; p.x = ln.x + Math.sin(ln.a) * 1.2; p.z = ln.z + Math.cos(ln.a) * 1.2; p.vx = p.vz = 0; p.c.x = p.x; p.c.z = p.z; P.pos.set(ln.x, 0, ln.z); P.yaw = ln.a; P.inv = 0; const dx = Math.sin(ln.a), dz = Math.cos(ln.a); S.van.cargo?.length; H.grab(p); r.lane = +ln.d.toFixed(1);
        q.b.move = { x: dx, y: -dz }; if (o.slow) { q.b.move = { x: dx * 0.5, y: -dz * 0.5 }; q.step(120); r.can = m.can; q.b.move = { x: 0, y: 0 }; H.letGo(); return r; } q.b.run = true; r.t = q.step(200, () => m.can); r.v0 = +Math.hypot(p.vx, p.vz).toFixed(2); r.tip = S.interact.cur?.kind + '/' + (S.interact.alt?.verb || ''); q.b.run = false; if (!m.can) return { ...r, v: P.speed, held: P.held?.kind };
        const st0 = P.stamina, w0 = S.take.worth(p.it), k0 = S.run.cargo.length, nz = []; const off = S.bus.on('noise', (e) => nz.push([e.kind, e.lv, e.raw])); let g = null; if (o.guard) { g = S.guards.spawn('guard', p.x + dx * 4, p.z + dz * 4); g.blind = 9; } q.tap('throw'); r.on = !!m.on; q.step(12); r.v1 = +Math.hypot(p.vx, p.vz).toFixed(2); r.y = +P.pos.y.toFixed(2); r.held = P.held?.kind;
        if (o.guard) { let mx = 0; q.step(90, () => { mx = Math.max(mx, g.stun); return mx > 0; }); r.stun = +mx.toFixed(2); r.rams = m.n.rams; } if (o.turn) { const y0 = P.held.yaw; q.b.move = { x: dz, y: dx }; q.step(30); r.turn = +(((P.held.yaw - y0) * 180) / Math.PI).toFixed(1); }
        if (o.off) { q.b.move = { x: 0, y: 0 }; q.tap(o.off); r.off = !m.on; r.gone = !P.held; r.roll = +Math.hypot(p.vx, p.vz).toFixed(2); r.back = +Math.hypot(P.pos.x - p.x, P.pos.z - p.z).toFixed(2); q.step(20); r.y1 = P.pos.y; r.tilt = P.ch.root.rotation.x + P.ch.root.rotation.z; }
        if (o.wall) { q.b.move = { x: dx, y: -dz }; const n0 = m.n.crash; q.step(500, () => m.n.crash > n0 || !m.on); r.crash = m.n.crash - n0; r.v2 = +Math.hypot(p.vx, p.vz).toFixed(2); r.lose = +(1 - S.take.worth(p.it) / w0).toFixed(3); r.nz = nz.slice(); q.step(20); r.y1 = P.pos.y; r.free = !P.held; }
        if (o.van) { q.step(400, () => S.run.cargo.length > k0 || !m.on); r.cargo = S.run.cargo.length - k0; r.dock = m.n.docks; q.step(20); r.y1 = P.pos.y; r.free = !P.held; r.on1 = !!m.on; }
        r.sta = P.stamina >= st0 - 0.01; if (P.held) H.letGo(); off?.(); if (g) q.free(); q.b.move = { x: 0, y: 0 }; q.step(5); p.vx = p.vz = 0; for (const x of H.list) if (!x.loaded) x.c.on = true; return r;
      }, o);
      const slow = await one({ slow: 1 }); c.say('慢慢推：' + JSON.stringify(slow)); c.ok(slow.can === false, '推得慢就站不上去'); const a = await one({ turn: 1, off: 'throw' }); c.say('滑一段跳下来：' + JSON.stringify(a)); c.ok(a.on && a.held === 'push', '推快了按抛键，跳上去'); c.ok(/跳上去|Hop on/.test(a.tip), '票签上写着“跳上去”：' + a.tip); c.ok(a.v1 > a.v0 && a.v1 > 4.5 && a.v1 <= 4.8, `速度 ${a.v0} → ${a.v1}`); c.ok(a.y > 0.4, `人站在货顶上（${a.y} 米）`); c.ok(Math.abs(a.turn) > 9 && Math.abs(a.turn) <= 13.5, `半秒最多转 ${a.turn} 度`);
      c.ok(a.off && a.gone && a.roll > 1.5 && a.back > 0.9 && !a.y1 && !a.tilt, `再按一下跳下来，车接着以 ${a.roll} 滚`); const e = await one({ off: 'action' }); c.say('动作键：' + JSON.stringify(e)); c.ok(e.off && e.gone, '按动作键也跳下来');
      const g = await one({ guard: 1 }); c.say('撞保安：' + JSON.stringify(g)); c.ok(g.stun > 3.8 && g.stun <= 4.05 && g.rams > 0, `保安躺 ${g.stun} 秒`); const w = await one({ wall: 1 }); c.say('撞墙：' + JSON.stringify(w)); c.ok(w.crash === 1 && w.v2 < 0.3 && w.free && !w.y1, '撞墙当场停，人下来了'); c.ok(w.lose > 0.035 && w.lose < 0.065, `磕掉 ${(w.lose * 100).toFixed(1)}% 的钱`); c.ok(w.nz.some((x) => x[0] === 'ride' && x[1] === 2), '算一声大响：' + JSON.stringify(w.nz));
      const v = await one({ van: 1 }); c.say('滑进车尾：' + JSON.stringify(v)); c.ok(v.cargo === 1 && v.free && !v.on1 && !v.y1, '一路滑到车尾，整件装上车，人落在地上');
    },
  },
  {
    id: 'ev-sprinkler', async run(c) { // 喷淋：五成半或铃一响，先滴水三秒；松手滑三米、推车快又刹不住、保安自己摔、摄像头看得近；二十秒后全还原
      await help(c); const mods = await start(c, { place: 'central', ch: 5, night: 'sprinkler', plan: { cuts: false } }); c.ok(mods.includes('night/sprinkler'), '发到牌的那一晚装上了');
      const r = await c.look((S) => {
        const q = globalThis.__q, m = q.mod('night/sprinkler'), P = S.player, o = {}, vis0 = S.vis({ kind: 'cam', range: 8.5 }), rough = m.floor[0][0].roughness, ev = []; q.free(); S.bus.on('night:event', (e) => ev.push([e.id, !!e.on, +S.t.toFixed(1)])); P.inv = 99;
        const slide = (a) => { P.pos.set(a.x, 0, a.z); q.b.move = { x: Math.sin(a.a), y: -Math.cos(a.a) }; q.step(50); const x = P.pos.x, z = P.pos.z, v = P.speed; q.b.move = { x: 0, y: 0 }; q.step(150); return [+Math.hypot(P.pos.x - x, P.pos.z - z).toFixed(2), +v.toFixed(1)]; }, lane = q.lane(0.6, 10), push = (sec) => { const H = S.heavy, p = H.list.find((x) => !x.loaded), ln = q.lane(p.r + 0.1, 14); for (const x of H.list) if (x !== p) x.c.on = false; p.x = ln.x + Math.sin(ln.a) * 1.2; p.z = ln.z + Math.cos(ln.a) * 1.2; p.vx = p.vz = 0; p.c.x = p.x; p.c.z = p.z; P.pos.set(ln.x, 0, ln.z); P.yaw = ln.a; H.grab(p); q.b.move = { x: Math.sin(ln.a), y: -Math.cos(ln.a) }; let top = 0; q.step(sec * 60, () => { top = Math.max(top, P.held?.v || 0); }); q.b.move = { x: 0, y: 0 }; const x = p.x, z = p.z; q.step(60); const d = Math.hypot(p.x - x, p.z - z); H.letGo(); q.step(2); return [+top.toFixed(2), +d.toFixed(2)]; };
        o.dry = slide(lane); o.cart0 = push(3); S.time = S.run.time * 0.45 - 0.05; o.at = +(1 - S.time / S.run.time).toFixed(2); q.step(2); o.warn = m.st; const t0 = S.t; q.step(170); o.still = m.st; q.step(30, () => m.st === 'on'); o.lead = +(S.t - t0).toFixed(2); o.puddles = m.n.puddles;
        q.step(40); o.wet = slide(lane); o.cart = push(3); o.vis = +(S.vis({ kind: 'cam', range: 8.5 }) / vis0).toFixed(2); o.sway = S.mult.get('sway'); o.gloss = +(m.floor[0][0].roughness / rough).toFixed(2); o.rain = m.rain.count; o.left = +m.left.toFixed(1); S.input.bot = q.b; S.alarm = false;
        q.step(1300, () => m.st === 'off'); o.sec = +(S.t - t0 - o.lead).toFixed(1); o.glide = !!P.glide; o.grip = S.mult.get('grip'); o.v = [...m.fast].length; q.step(200); o.dried = +(m.floor[0][0].roughness / rough).toFixed(2); o.rainOff = !m.rain.visible; o.cart2 = push(3); o.ev = ev; return o;
      }); c.say(JSON.stringify(r)); c.ok(r.at >= 0.54 && r.at <= 0.57 && r.warn === 'warn' && r.still === 'warn' && Math.abs(r.lead - 3) < 0.15, `安静时间走到 ${r.at}，先滴 ${r.lead} 秒水`); c.ok(r.wet[0] > 2.3 && r.wet[0] < 3.4 && r.dry[0] < 0.6, `松手滑 ${r.wet[0]} 米（平时 ${r.dry[0]}）`);
      c.ok(r.cart[0] > r.cart0[0] * 1.17 && r.cart[1] > r.cart0[1] * 1.25, `推车 ${r.cart0[0]} → ${r.cart[0]} 米每秒，松手一秒还滑 ${r.cart[1]} 米（平时 ${r.cart0[1]}）`); c.ok(r.vis === 0.5 && r.sway === 1.25, '摄像头只看得见一半远，塔更晃'); c.ok(r.gloss < 0.3 && r.rain > 20 && r.puddles > 8, `地亮了，有雨有水洼（${r.puddles} 滩）`);
      c.ok(Math.abs(r.sec - 20) < 0.4 && !r.glide && r.grip === 1 && Math.abs(r.cart2[0] - r.cart0[0]) < 0.15 && r.dried === 1 && r.rainOff, `喷了 ${r.sec} 秒，停了以后手感全还原、地也晾干了`);
      await start(c, { place: 'central', ch: 5, night: 'sprinkler', plan: { cuts: false } }); const g = await c.look((S) => { // 铃先响：铃一响就滴水。扑空的保安三成半会摔
        const q = globalThis.__q, m = q.mod('night/sprinkler'), P = S.player, o = {}; q.free(); S.ring('test', { force: true }); q.step(2); o.warn = m.st; q.step(200, () => m.st === 'on'); q.free(); S.guards.plan.max = 0; const G = S.guards.spawn('guard', P.pos.x + 5, P.pos.z, {}); let down = 0, n = 200; for (let i = 0; i < n; i++) { G.stun = 0; G.state = 'recover'; const f = S.map; void f; const st = m._in; m._in = () => true; m.guard(G, 'miss'); m._in = st; if (G.stun > 0) { down++; o.stun = +G.stun.toFixed(2); } } o.rate = down / n; o.slips = m.n.slips; return o;
      }); c.say(JSON.stringify(g)); c.ok(g.warn === 'warn', '还没到点铃就响了：也开'); c.ok(g.rate > 0.24 && g.rate < 0.46 && Math.abs(g.stun - 1.6) < 0.05, `扑空 ${(g.rate * 100).toFixed(0)}% 会摔，躺 ${g.stun} 秒`);
      await start(c, { place: 'central', ch: 5, night: 'sprinkler', plan: { cuts: false } }); await c.look((S) => { const q = globalThis.__q, m = q.mod('night/sprinkler'), ln = q.lane(0.6, 8); S.player.pos.set(ln.x, 0, ln.z); S.time = S.run.time * 0.45 - 0.05; q.step(130); }); await c.shot('ev-sprinkler-warn'); await c.look((S) => { const q = globalThis.__q, m = q.mod('night/sprinkler'); q.step(200, () => m.st === 'on'); q.step(110); }); await c.shot('ev-sprinkler');
    },
  },
  {
    id: 'ev-armored', async run(c) { // 运钞车：四成时倒进车位，后门开着；没人看就随便扫，被看见扣三秒追八秒，然后回去站着
      await help(c); const mods = await start(c, { place: 'savings', ch: 4, night: 'armored', plan: { cuts: false } }); c.ok(mods.includes('night/armored'), '发到牌的那一晚装上了');
      const r = await c.look((S) => {
        const q = globalThis.__q, m = q.mod('night/armored'), P = S.player, o = { places: S.level.map.id, final: m.truck.final }; q.free(); P.inv = 0; const bar = { x: m.bay.x, z: m.tail + 0.75 }; P.pos.set(m.bay.x, 0, m.bay.z); const it = S.items.drop(S.take.make('cash', {}), m.bay.x + 0.5, 0.1, m.bay.z, 0, 0, 0, {}); q.step(4);
        S.time = S.run.time * 0.6 - 0.05; q.step(2); o.warn = m.st; const t0 = S.t; q.step(300, () => m.st === 'come'); o.lead = +(S.t - t0).toFixed(2); q.step(40); o.out = Math.hypot(P.pos.x - m.bay.x, 0) > 1.1 || Math.abs(P.pos.z - m.bay.z) > 2.4; q.step(300, () => m.st === 'here'); o.come = +(S.t - t0 - o.lead).toFixed(2); o.n = m.sh.n; o.worth = +((m.sh.n * S.level.val('cash') * S.run.mult) / S.run.par).toFixed(3); o.men = m.men.length; o.loot = S.items.loose.concat(it ? [it] : []).every((l) => l.gone || Math.abs(l.x - m.bay.x) > 1.1 || Math.abs(l.z - m.bay.z) > 2.4);
        P.pos.set(bar.x, 0, bar.z + 6); q.step(260); o.posts = m.men.map((g) => [g.state, +Math.hypot(g.x - g.post0.x, g.z - g.post0.z).toFixed(2), +(g.x - m.bay.x).toFixed(2), +(g.z - m.tail).toFixed(2)]); P.pos.set(bar.x, 0, bar.z); const s0 = m.n.seen; q.step(600); o.pass = m.n.seen - s0; o.tip = S.interact.cur?.kind; // 空手站着十秒：没人管
        const away = () => q.step(900, () => m.men.every((g) => !g.eye) && m.men.every((g) => { const d = Math.atan2(m.bay.x - g.x, m.tail + 0.8 - g.z) - g.yaw; return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) > 0.7; })); q.step(900, () => m.men.every((g) => g.eye)); away(); const n0 = m.sh.n, tm = S.time; q.b.action = true; q.step(80); q.b.action = false; q.step(2); o.safe = [n0 - m.sh.n, m.n.seen - s0, P.bag.length]; q.step(60); P.bag.length = 0; P._weigh();
        q.step(900, () => m.men.every((g) => g.eye)); q.step(20); const n1 = m.sh.n, t1 = S.time; let tt = S.t; q.b.action = true; q.step(200, () => m.n.seen > s0); q.b.action = false; o.seen = [m.n.seen - s0, n1 - m.sh.n, +(S.t - tt).toFixed(2), +(t1 - S.time - (S.t - tt)).toFixed(1)]; q.step(60); o.chase = m.men.map((g) => g.state); P.inv = 99; tt = S.t; q.step(1400, () => { P.inv = 99; P.pos.set(m.bay.x, 0, m.tail + 30); return m.men.every((g) => g.state === 'watch'); }); o.back = +(S.t - tt).toFixed(1); q.step(700); o.home = m.men.map((g) => +Math.hypot(g.x - g.post0.x, g.z - g.post0.z).toFixed(2)); return o;
      }); c.say(JSON.stringify(r)); c.ok(r.warn === 'warn' && Math.abs(r.lead - 3) < 0.1 && r.come > 2 && r.come < 2.7, `先响 ${r.lead} 秒发动机，再用 ${r.come} 秒倒进来开门`); c.ok(r.out && r.loot, '车位里的人和货都挤到旁边，没压在车底下'); c.ok(r.n >= 12 && r.n <= 60, `车里 ${r.n} 捆，合正常收入 ${(r.worth * 100).toFixed(0)}%`);
      c.ok(r.men === 2 && r.posts.every((x) => x[0] === 'watch' && x[1] < 0.95), '两个押运员站到车尾两边'); c.ok(r.pass === 0 && r.tip === 'truck', '空手在车尾站十秒没人管'); c.ok(r.safe[0] >= 4 && r.safe[1] === 0, `趁他们扭头扫了 ${r.safe[0]} 捆，没被发现`); c.ok(r.seen[0] === 1 && r.seen[3] >= 2.7 && r.seen[3] <= 3.4, `当着面拿：${r.seen[2]} 秒被认出来，扣 ${r.seen[3]} 秒`); c.ok(r.chase.every((x) => ['chase', 'windup', 'lunge', 'recover', 'alert'].includes(x)), '两个一起追'); c.ok(r.back > 6.5 && r.back < 12 && r.home.every((d) => d < 0.95), `追 ${r.back} 秒没追上，走回去站着`);
      const b = await c.look((S) => { const q = globalThis.__q, m = q.mod('night/armored'), P = S.player, o = {}; S.ring('test', { force: true }); q.step(90); o.st = m.men.map((g) => g.state); o.cap = m.men.every((g) => g.inCap); P.inv = 99; const n = m.sh.n; m.leave(true); o.left = [n, m.sh.n]; return o; }); c.say(JSON.stringify(b)); c.ok(b.st.every((x) => x !== 'watch') && b.cap, '铃一响他们也来追，算进名额'); c.ok(b.left[1] === 0, '开走时车里剩的不算这家没搬完');
      await start(c, { place: 'savings', ch: 4, night: 'armored', plan: { cuts: false } }); await c.look((S) => { const q = globalThis.__q, m = q.mod('night/armored'); q.free(); S.player.pos.set(m.bay.x + 1.2, 0, m.tail + 2.4); S.time = S.run.time * 0.6 - 0.05; q.step(232); }); await c.shot('ev-armored-come'); await c.look((S) => { const q = globalThis.__q, m = q.mod('night/armored'), P = S.player; q.step(400, () => m.st === 'here'); q.step(400, () => m.men.every((g) => !g.eye) && m.t > 4); P.pos.set(m.bay.x, 0, m.tail + 0.8); P.yaw = Math.PI; q.b.action = true; q.step(45); }); await c.shot('ev-armored');
    },
  },
  {
    id: 'ev-armored-all', async run(c) { // 五家都停得下：车位、岗位都不在墙里，车尾走得到，院子没被堵死
      await help(c); for (const place of ['savings', 'central', 'jewel', 'museum', 'reserve']) for (const seed of [11, 12]) {
        await start(c, { place, seed, ch: 6, night: 'armored', plan: { cuts: false } }); const r = await c.look((S) => { const q = globalThis.__q, m = q.mod('night/armored'), P = S.player, G = S.grid, o = {}; if (!m?.bay) return { none: 1 }; q.free(); S.time = S.run.time * 0.6 - 0.05; q.step(500, () => m.st === 'here'); q.step(240); o.st = m.st; o.n = m.sh.n; const f = G.distField(P.pos.x, P.pos.z, 0.42), d = (x, z) => +G.dist(f, x, z).toFixed(1); o.tail = d(m.bay.x, m.tail + 0.75); o.van = d(S.van.at.x, S.van.at.rear + 1); o.door = d(G.van.door.x - 0.3, G.van.door.z); o.men = m.men.map((g) => +Math.hypot(g.x - g.post0.x, g.z - g.post0.z).toFixed(2)); o.pos = m.men.map((g) => [+(g.post0.x - m.bay.x).toFixed(1), +(g.post0.z - m.tail).toFixed(1)]); return o; });
        c.ok(r.st === 'here' && r.tail < 200 && r.van < 200 && r.door < 200 && r.men.every((x) => x < 0.95), `${place} ${seed}：${JSON.stringify(r)}`);
      }
    },
  },
  {
    id: 'ev-roadwork', async run(c) { // 修路在真画面里：从旁边开进坑、冲坡飞过去各一回，拍两张。占多长、放在哪、快慢、警车掉坑都在 tools/night5.test.mjs（不开浏览器）
      const fly = async (how, v) => { await go(c, { place: 'savings', seed: 3, mods: ['night/roadwork'] }); return c.look((E, { how, v }) => {
        const V = globalThis.__vr, m = E.mods.list.find((x) => x.id === 'night/roadwork'), van = E.van, o = { pits: m.pits.length }, b = (V.input.bot = { move: { x: 0, y: 1 }, action: false, throw: false, tool: false }), p = m.pits[0]; V.fast(6, () => { van.hp = van.maxHp; }); for (const q of E.police.list) q.s -= 300; E.traffic.list.length = 0; van.s = p.ramp - 34; van.x = p.x; van.vx = 0; E.plan.i = 0; V.fast(0.4, () => { van.v = v; van.x = p.x; van.hp = van.maxHp; van.inv = 0; }); const c0 = E.run.nearCash, l0 = E.run.lost, hp0 = van.hp; o.warn = m.told;
        V.fast(4, () => { van.hp = Math.max(van.hp, 20); if (!van.air) van.v = Math.max(van.v, v); if (how === 'side' && van.s < p.s0 + 1) { van.x = p.s0 - van.s < 12 ? p.x - p.sd * (van.s < p.s0 - 0.5 ? 5 : 1.2) : p.x - p.sd * 5; van.vx = 0; } else if (how !== 'side' && van.s < p.s1 + 12) { van.x = p.x; van.vx = 0; } if (van.air) o.air = Math.max(o.air || 0, van.airT); return van.s > p.s1 + 30; }); o.n = { ...m.n }; o.cash = +((E.run.nearCash - c0) / E.nearPay).toFixed(1); o.lost = +((E.run.lost - l0) / (E.gross - l0)).toFixed(3); o.flat = van.flat > 0; o.s = +(van.s - p.s1).toFixed(0); o.over = !!E.over; return o;
      }, { how, v }); };
      const g = await fly('side', 24); c.say('从旁边开进去：' + JSON.stringify(g)); c.ok(g.n.fall === 1 && g.lost > 0.015 && g.lost < 0.045, `开进坑里掉 ${(g.lost * 100).toFixed(1)}% 的货`);
      await go(c, { place: 'savings', seed: 3, mods: ['night/roadwork'] }); await c.look((E) => { const V = globalThis.__vr, m = E.mods.list.find((x) => x.id === 'night/roadwork'), van = E.van; V.input.bot = { move: { x: 0, y: 1 }, action: false, throw: false, tool: false }; V.fast(6, () => { van.hp = van.maxHp; }); for (const q of E.police.list) q.s -= 300; const p = m.pits[0]; van.s = p.ramp - 60; van.x = 0; V.fast(1.2, () => { van.v = 24; van.x = p.x * 0.3; van.hp = van.maxHp; }); }); await c.shot('ev-roadwork'); await c.look((E) => { const V = globalThis.__vr, m = E.mods.list.find((x) => x.id === 'night/roadwork'), van = E.van, p = m.pits[0]; V.fast(3, () => { van.v = 26; van.x = p.x; van.hp = van.maxHp; return van.air && van.airT > 0.3; }); }); await c.shot('ev-roadwork-fly');
    },
  },
  {
    id: 'ev-play-truck', bots: ['bank', 'night5'], async run(c) { // 司机真打：趁他们扭头去扫，不卡、不报错
      let took = 0, cash = 0; for (const seed of c.seeds.slice(0, 2)) { const q = await play(c, { place: 'savings', ch: 4, seed: seed * 53, night: 'armored' }, ['bank', 'truck'], (S) => ({ cargo: S.run.cargo.length, ...S.mods.list.find((m) => m.id === 'night/armored').n, busted: S.run.busted })); took += q.took; cash += q.cash; c.say('运钞车：' + JSON.stringify(q)); } c.ok(took > cash * 0.3, `车上 ${cash} 捆，司机拿走 ${took} 捆（它看得准押运员哪一刻扭头，真人会少些）`);
    },
  },
  {
    id: 'ev-play-rain', bots: ['bank'], async run(c) {
      for (const seed of c.seeds.slice(0, 2)) { const q = await play(c, { place: 'central', ch: 5, seed: seed * 53, night: 'sprinkler' }, ['bank'], (S) => { const m = S.mods.list.find((x) => x.id === 'night/sprinkler'); return { cargo: S.run.cargo.length, ...m.n, st: m.st }; }); c.say('喷淋：' + JSON.stringify(q)); c.ok(q.st !== 'wait', '这一晚喷过了'); }
    },
  },
  {
    id: 'ev-play-ride', bots: ['bank', 'night5'], async run(c) {
      let hops = 0; for (const seed of c.seeds.slice(0, 2)) { const q = await play(c, { place: 'central', ch: 5, seed: seed * 53, has: ['ride'] }, ['bank', 'ride'], (S) => ({ cargo: S.run.cargo.length, big: S.run.cargo.filter((q) => q.type === 'pallet').length, left: S.heavy.list.filter((q) => !q.loaded).length, ...S.mods.list.find((m) => m.id === 'skill/ride').n })); hops += q.hops; c.say('站上去：' + JSON.stringify(q)); } c.ok(hops > 0, `一共跳上去 ${hops} 次`);
    },
  },
];
