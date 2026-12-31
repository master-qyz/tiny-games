// 豪宅剧本。跑法：node tools/bot-special.mjs mansion（或单写 mansion-push …，--v 看每条断言，--shots=目录 出图，--lang=en，--view=deck|ipadl|ip13）
//   quiet 一次不错开完五层，管家没看见　slip 故意错三次：两次提醒、三次醒，已经开的还是你的　push 整个推走　dawn 站到天亮 / 一直冲刺
//   muted 关掉声音只看圈　slipper 四米外甩拖鞋　butler 第二次来管家巡夜　noise 主卧里的大声算错一次　night 第二次来的人和东西
const load = (c) => c.page.evaluate(async () => { await import('/tools/bots/mansion.js'); });
const NOJAM = 'jammer:0'; // 不带信号屏蔽器：天亮就是整 180 秒
/** 进一局豪宅。首次来 first:true（管家在餐厅伺候），以后 first:false（管家巡夜） */
const enter = async (c, start = {}, run = null) => {
  await load(c); await c.start({ place: 'mansion', ch: 6, gear: 'fair', tier: 1, seed: 5, first: false, ...start });
  await c.look((S) => {
    const M = S.mods.list.find((m) => m.id === 'place/mansion'); globalThis.__man = { M, log: [] }; S.input.bot = null;
    for (const n of ['boss:slip', 'boss:woke', 'doll:layer', 'butler:saw']) S.bus.on(n, (e) => __man.log.push({ at: S.t, time: S.time, ...e, ev: n }));
    __man.put = (x, z, yaw = 0) => { S.player.pos.x = x; S.player.pos.z = z; S.player.yaw = yaw; };
    __man.wait = (sec, bot = {}) => { for (let k = 0; k < sec * 60; k++) { __vr.input.bot = { move: { x: 0, y: 0 }, ...bot }; __vr.step(1 / 60); } __vr.input.bot = null; };
    __man.phase = (p, more = 0) => { for (let k = 0; k < 400 && !(M.breath.phase === p && M.breath.t >= more && M.breath.t < more + 0.05); k++) { __vr.input.bot = { move: { x: 0, y: 0 } }; __vr.step(1 / 60); } };
    __man.at = (dx = -1.3, dz = 0) => __man.put(M.doll.x + dx, M.doll.z + dz, Math.atan2(-dx, -dz)); __man.of = (n) => __man.log.filter((e) => e.ev === n);
  });
  if (!run) return null; const { until, each, ...o } = run; // 条件写成字符串塞进页面
  return c.page.evaluate(({ o, until, each }) => globalThis.__bots.run({ ...o, ...(until && { until: (0, eval)(`(${until})`) }), ...(each && { each: (0, eval)(`(${each})`) }) }), { o, until, each });
};
/** 五件都装上车、手里空了就收工 */
const HOME = "(S) => __man.M.doll.layer === 5 && !S.player.bag.length && S.run.cargo.length > 0";
/** 主卧先走进去翻开 */
const room = (c) => c.look((S) => { const M = __man.M; S.api.rooms?.open?.('bed'); __man.at(); __man.wait(0.4); return { open: S.api.rooms?.isOpen('bed'), d: Math.hypot(S.player.pos.x - M.doll.x, S.player.pos.z - M.doll.z) }; });

export default [
  {
    id: 'mansion-quiet',
    async run(c) {
      const r = await enter(c, {}, { skill: 'good', leave: 'never', max: 200, only: ['mansion'], mansion: { layers: 5 }, until: HOME });
      const s = await c.look((S) => { const M = __man.M; return { layer: M.doll.layer, errs: M.errs, asleep: M.asleep, alarm: S.alarm, saw: M.saw, clicks: M.clicks, need: [1, 2, 3, 4, 5].reduce((a, n) => a + M.locksOf(n), 0), cargo: S.run.cargo.map((q) => q.type).filter((t) => t.startsWith('nest')), left: S.time, at: __man.of('doll:layer').map((e) => +e.at.toFixed(1)), v: __man.of('doll:layer').map((e) => e.value) }; });
      c.ok(!r.errors.length, '没有报错 ' + (r.errors[0] || '')); c.ok(s.layer === 5, `开了 ${s.layer} 层，每层开完的时刻 ${s.at.join(' / ')} 秒`); c.ok(s.clicks === s.need, `一共拧开 ${s.clicks} 道（该 ${s.need}）`); c.ok(s.errs === 0, `错 ${s.errs} 次`); c.ok(s.asleep && !s.alarm, '他一直睡着，没响铃'); c.ok(s.saw === 0, `管家看见 ${s.saw} 次`);
      c.ok(s.cargo.length === 5, `五件都上了车：${s.cargo.join(' ')}`); const b = s.v[0]; c.ok([1, 2, 3, 5, 9].every((k, i) => Math.abs(s.v[i] / b - k) < 0.02), `五层的钱 ${s.v.join(' / ')}（1:2:3:5:9）`); c.ok(s.left > 25, `做完时离天亮还有 ${s.left.toFixed(0)} 秒`);
      const L = await c.look((S) => { for (const m of S.mods.list) m.leave?.(true); return S.run.mansion; }); c.ok(L.nest5 && L.asleep && L.layer === 5 && L.butler === 0, `交给明灯的数 ${JSON.stringify(L)}`);
    },
  },
  {
    id: 'mansion-slip',
    async run(c) {
      await enter(c); await room(c);
      const one = await c.look((S) => { const M = __man.M; __man.phase('in', 0.3); __man.wait(0.1, { action: true }); const a = { errs: M.errs, st: M.doll.st, asleep: M.asleep, rd: M.doll.ready({}) }; return a; });
      c.ok(one.errs === 1 && one.asleep, `吸气时按一下 → 错 ${one.errs} 次，还睡着`); c.ok(one.st === 'slip', `锁盘一秒不能碰（${one.st}）`); await c.shot('slip-1');
      const mid = await c.look((S) => { const M = __man.M, D = M.doll; __man.wait(1.2); const z0 = M.view.zs.filter((q) => q.gone < 0.5).length; __man.phase('out', 1.0); __man.wait(0.5, { action: true }); const turning = D.st, t = D.turn; __man.wait(0.5, { action: true }); return { z0, turning, t, st: D.st, errs: M.errs, turn: D.turn, lock: D.lock }; });
      c.ok(mid.z0 === 2, `头上还剩 ${mid.z0} 个 Z`); c.ok(mid.turning === 'turn' && mid.errs === 2 && mid.turn === 0 && mid.lock === 0, `拧到一半吸气了 → 再错一次（${mid.errs}），这道从头来（拧到过 ${(mid.t * 100).toFixed(0)}%）`);
      const said = await c.look((S) => { const M = __man.M; __man.wait(1.3); return M.talk.last || M.talk.said || null; }); void said;
      // 开一层再错第三次：开出来的还是你的
      const got = await c.look((S) => { const M = __man.M, D = M.doll; for (let k = 0; k < 4 && D.layer < 1; k++) { __man.phase('out', 0); for (let i = 0; i < 80 && D.st !== 'click' && D.st !== 'open'; i++) { __vr.input.bot = { move: { x: 0, y: 0 }, action: true }; __vr.step(1 / 60); } __man.wait(0.8); } return { layer: D.layer, bag: S.player.bag.map((q) => q.type), errs: M.errs }; });
      c.ok(got.layer === 1 && got.bag.includes('nest1'), `错了两次照样能开（第 ${got.layer} 层，背包 ${got.bag.join()}）`);
      const three = await c.look((S) => { const M = __man.M; __man.phase('in', 0.3); __man.wait(0.1, { action: true }); __man.wait(0.6); return { asleep: M.asleep, why: M.why, errs: M.errs, alarm: S.alarm, st: M.doll.st, bag: S.player.bag.map((q) => q.type), boss: M.boss.g.state, log: __man.log.map((e) => e.ev) }; });
      c.ok(!three.asleep && three.why === 'slip', '错三次他坐起来'); c.ok(three.alarm, '警报响了'); c.ok(three.st === 'bolt', '剩下的锁死了'); c.ok(three.bag.includes('nest1'), '已经开的还是你的'); c.ok(three.log.filter((n) => n === 'boss:slip').length === 3 && three.log.includes('boss:woke'), '三次 boss:slip、一次 boss:woke'); await c.shot('slip-3');
      const chase = await c.look((S) => { const M = __man.M, B = M.boss; S.player.inv = 99; const st = new Set(), P = S.player; let near = 99; for (let k = 0; k < 600; k++) { P.inv = 9; __vr.input.bot = { move: { x: 0, y: 0 } }; __vr.step(1 / 60); st.add(B.g.state); near = Math.min(near, Math.hypot(B.g.x - P.pos.x, B.g.z - P.pos.z)); } return { st: [...st], near, left: B.left, ok: isFinite(B.g.x) }; });
      c.ok(chase.st.includes('shoes') || chase.st.includes('rise'), `起床的几步：${chase.st.join(' → ')}`); c.ok(chase.st.includes('chase') && chase.near < 2.5, `趿着拖鞋追到你跟前（最近 ${chase.near.toFixed(1)} 米）`);
    },
  },
  {
    id: 'mansion-slipper',
    async run(c) {
      // 他钉在床边、你站在四米多外、别的保安都挪到街上：只看拖鞋
      await enter(c); await room(c);
      const r = await c.look((S) => {
        const M = __man.M, B = M.boss, P = S.player, g = B.g, said = []; const f = S.hud.radio; S.hud.radio = (t, ...q) => { said.push(t); return f.call(S.hud, t, ...q); }; M.wake('slip'); __man.wait(0.1); const cry = [...said]; S.hud.radio = f; for (let k = 0; k < 600 && g.state !== 'chase'; k++) { P.inv = 9; __man.wait(1 / 60); } const gx = g.x, gz = g.z, base = g.speed; let px = M.doll.x - 3.6, pz = M.doll.z - 2.8; const out = { d: Math.hypot(px - gx, pz - gz), los: S.grid.los(gx, gz, px, pz, 0.15, { h: 1.2 }), at: [], hit: [], base, cry };
        let dodge = 0; const step = () => { if (B.shots.length === 2 && dodge < 1.3) { dodge += 0.09; px += 0.09; } g.x = gx; g.z = gz; for (const o of S.guards.list) if (o !== g) { o.x = S.grid.van.x; o.z = S.grid.van.z - 6; } P.inv = 0; P.pos.x = px; P.pos.z = pz; __man.wait(1 / 60); };
        const t0 = S.t; let was = g.state; for (let k = 0; k < 900 && B.left > 0 || k < 120; k++) { step(); if (g.state === 'fling' && was !== 'fling') out.at.push(+(S.t - t0).toFixed(2)); was = g.state; const n = B.hits || 0; if (n === 1 && !out.hit.length) out.hit.push(S.mult.get('move')); }
        for (let k = 0; k < 90; k++) step(); return { ...out, hits: B.hits || 0, shots: B.shots.length, rest: B.shots.every((q) => q.rest), after: S.mult.get('move'), left: B.left, feet: B.ch.slip.map((m) => m.visible), slid: Math.hypot(P.pos.x - px, P.pos.z - pz), speed: g.speed, bag: P.bag.length, phase: S.phase };
      });
      c.ok(r.cry.length === 1, `一醒电台马上改口：${r.cry.join(' / ')}`); c.ok(r.los && r.d > 1.9 && r.d < 6, `隔着 ${r.d.toFixed(1)} 米、看得见`); c.ok(r.shots === 2 && r.left === 0 && r.feet.every((v) => !v), `两只都甩出来了，脚上光着（第 ${r.at.join(' / ')} 秒抬脚）`); c.ok(r.at[1] - r.at[0] >= 5, `两只隔 ${(r.at[1] - r.at[0]).toFixed(1)} 秒`);
      c.ok(r.slid < 0.05, `侧的那一步没被家具挡住（差 ${r.slid.toFixed(2)} 米）`); c.ok(r.hits === 1, `站着不动挨一下，看见飞来侧一步就躲开（挨了 ${r.hits} 下）`); c.ok(Math.abs(r.hit[0] - 0.6) < 0.01 && Math.abs(r.after - 1) < 0.01, `挨一下慢到 ${r.hit[0]}，一秒后恢复 ${r.after}`); c.ok(r.phase === 'play' && r.rest, '不算被抓，拖鞋落在地上'); c.ok(r.speed > r.base * 1.05, `光脚跑得快一点（${r.base.toFixed(2)} → ${r.speed.toFixed(2)}）`);
    },
  },
  {
    id: 'mansion-push',
    async run(c) {
      const r = await enter(c, {}, { skill: 'good', leave: 'never', max: 150, only: ['mansion'], mansion: { push: true }, until: "(S) => !!__man.M.doll.p?.loaded", each: '(S) => { S.player.inv = 9; }' });
      const s = await c.look((S) => { const M = __man.M, e = S.run.cargo.find((q) => q.type === 'trophy'); return { why: M.why, alarm: S.alarm, st: M.doll.st, e: e && { v: e.value, slots: e.slots }, mouth: M.mouth, used: S.run.vanUsed, bon: S.take.worth({ ...S.take.make('nest1', { kind: 'doll', room: null, x: 0, z: 0, v: 80000 }) }) / 80000 }; });
      c.ok(!r.errors.length, '没有报错 ' + (r.errors[0] || '')); c.ok(s.why === 'push' && s.alarm, `整柜推走必响（醒的原因 ${s.why}）`); c.ok(s.st === 'gone', '柜子不在原地了'); c.ok(!!s.e, `整个上了车 ${JSON.stringify(s.e)}`); const want = s.mouth * 20 * 0.4 * s.bon; c.ok(s.e && Math.abs(s.e.v / want - 1) < 0.06, `只值四成：${s.e?.v} / 该 ${want.toFixed(0)}`); c.ok(s.e?.slots === 4, '占四个车位');
      await enter(c); await room(c); const half = await c.look((S) => { const M = __man.M, D = M.doll; for (let k = 0; k < 4 && D.layer < 1; k++) { __man.phase('out', 0); for (let i = 0; i < 80 && D.st !== 'click' && D.st !== 'open'; i++) { __vr.input.bot = { move: { x: 0, y: 0 }, action: true }; __vr.step(1 / 60); } __man.wait(0.8); } const rest = D.rest() / M.mouth; __man.wait(0.8, { throw: true }); return { layer: D.layer, rest, held: S.player.held?.kind, st: D.st, bag: S.player.bag.map((q) => q.type), boss: M.boss.g.state }; });
      c.ok(half.layer === 1 && Math.abs(half.rest - 19 * 0.4) < 0.01, `开了一层再推：剩四层值 ${half.rest.toFixed(1)} 份（19 × 四成）`); c.ok(half.st === 'gone' && half.held, `推着走了（${half.held}）`); c.ok(half.bag.includes('nest1'), '背包里那件没动'); await c.shot('push-1');
    },
  },
  {
    id: 'mansion-dawn',
    async run(c) {
      await enter(c, { gear: NOJAM }); const a = await c.look((S) => { const t0 = S.time, at = S.t, M = __man.M; let birds = null, jig = null; __man.put(S.grid.front.x, S.grid.front.z + 3); const el = M.sky.el, seen = []; for (let k = 0; k < 200 * 60 && M.asleep; k++) { S.player.inv = 9; __vr.input.bot = { move: { x: 0, y: 0 } }; __vr.step(1 / 60); if (M.told.bird && birds === null) birds = S.time; if (jig === null && Math.abs(M.view.clock.position.y - 0.92) > 0.01) jig = S.time; if (k % 1800 === 0) seen.push(S.time.toFixed(0)); } return { t0, sec: S.t - at, why: M.why, birds, jig, clockTalk: S.clockTalk, seen, sky: !!el.parentNode, w: el.width }; });
      c.ok(Math.abs(a.t0 - 180) < 3, `进场离天亮 ${a.t0.toFixed(0)} 秒`); c.ok(Math.abs(a.sec - 180) < 6, `站着不动 ${a.sec.toFixed(1)} 秒天亮`); c.ok(a.why === 'dawn', `天亮了他自己醒（${a.why}）`); c.ok(a.birds !== null && Math.abs(a.birds - 30) < 1, `剩 ${a.birds?.toFixed(0)} 秒鸟叫`); c.ok(a.jig !== null && a.jig <= 10.1, `剩 ${a.jig?.toFixed(0)} 秒闹钟开始抖`); c.ok(a.sky && a.clockTalk === false, '钟换成了小窗，不报秒');
      const b = await c.look((S) => { const M = __man.M; __man.wait(1); return { shut: S.level.gates?.some?.((g) => g.state === 'shut') || false, alarm: S.alarm }; }); c.ok(b.alarm, `天亮以后警报响`);
      const r = await enter(c, { gear: NOJAM }, { skill: 'good', leave: 'never', max: 200, only: ['mansion'], mansion: { sprint: true }, until: '(S) => !__man.M.asleep', each: '(S) => { S.player.stamina = S.run.stats.stamina; }' }); void r; const d = await c.look((S) => { const e = __man.of('boss:woke')[0]; return { at: e?.at, why: e?.why, ran: S.time }; });
      c.ok(d.at && Math.abs(d.at - 133) < 5, `一步不歇地冲刺 ${d.at?.toFixed(0)} 秒就天亮（180 ÷ 1.35 = 133；体力会见底，真跑起来更久）`);
    },
  },
  {
    id: 'mansion-muted',
    async run(c) {
      await load(c); await c.page.evaluate(() => { const A = __vr.audio; globalThis.__mute = A.play; A.play = () => null; }); let r;
      try { r = await enter(c, {}, { skill: 'normal', leave: 'never', max: 200, only: ['mansion'], mansion: { layers: 3, home: false }, until: '(S) => __man.M.doll.layer === 3' }); }
      finally { await c.page.evaluate(() => { __vr.audio.play = __mute; delete globalThis.__mute; }); }
      const s = await c.look(() => ({ layer: __man.M.doll.layer, errs: __man.M.errs, asleep: __man.M.asleep })); c.ok(!r.errors.length, '没有报错 ' + (r.errors[0] || '')); c.ok(s.layer >= 3 && s.asleep, `关掉声音，只看圈：开了 ${s.layer} 层，错 ${s.errs} 次`);
      // 看得见的三样和呼吸对得上：圈的颜色、被子、鼻泡
      await enter(c); await room(c); const v = await c.look((S) => { const M = __man.M, W = M.view, out = { arrow: 0, palm: 0, bad: 0, q: [9, 0], b: [9, 0] }; for (let k = 0; k < 600; k++) { __vr.input.bot = { move: { x: 0, y: 0 } }; __vr.step(1 / 60); const g = W.arrow.visible, p = W.palm.visible; if (g) out.arrow++; if (p) out.palm++; if (g !== M.can() || p === M.can()) out.bad++; out.q = [Math.min(out.q[0], W.quilt.scale.y), Math.max(out.q[1], W.quilt.scale.y)]; out.b = [Math.min(out.b[0], W.bubK), Math.max(out.b[1], W.bubK)]; } return out; });
      c.ok(v.bad <= 8, `圈和“现在能不能拧”对得上（600 帧里错 ${v.bad} 帧）`); c.ok(v.arrow > 200 && v.palm > 100, `绿箭头 ${v.arrow} 帧、红手掌 ${v.palm} 帧`); c.ok(v.q[1] - v.q[0] > 0.3, `被子起伏 ${v.q.map((x) => x.toFixed(2)).join(' → ')}`); c.ok(v.b[1] - v.b[0] > 0.6, `鼻泡大小 ${v.b.map((x) => x.toFixed(2)).join(' → ')}`);
    },
  },
  {
    id: 'mansion-butler',
    async run(c) {
      await enter(c, { first: true }); const a = await c.look(() => ({ serve: __man.M.serve, st: __man.M.but.state, teach: !!__man.M.teach, n: __vr.cur.guards.list.filter((g) => g.kind === 'guard' && g.state === 'patrol').length })); c.ok(a.serve && a.teach && a.n === 0, `第一次来：管家在餐厅、有三步教学、没有巡逻（${JSON.stringify(a)}）`);
      const calm = await c.look((S) => { const M = __man.M; __man.put(M.but.x + 1.6, M.but.z - 1); S.api.rooms?.open?.('dining'); __man.wait(3); return { alarm: S.alarm, saw: M.saw, asleep: M.asleep, bow: M.but.ch.bow }; }); c.ok(!calm.alarm && calm.asleep, '站在他跟前也不喊人'); await c.shot('butler-first');
      await enter(c, { first: false }); const b = await c.look((S) => { const M = __man.M, g = M.but, st = [], said = []; const f = S.ui.floatAt; S.ui.floatAt = (p, cam, t, ...q) => { said.push(String(t)); return f.call(S.ui, p, cam, t, ...q); }; const s0 = g.state; let t0 = null, t1 = null; for (let k = 0; k < 900 && t1 === null; k++) { S.player.inv = 0; __man.put(g.x + Math.sin(g.yaw) * 3, g.z + Math.cos(g.yaw) * 3, g.yaw + Math.PI); __vr.input.bot = { move: { x: 0, y: 0 } }; __vr.step(1 / 60); if (st.at(-1) !== g.state) st.push(g.state); if (g.state === 'ask' && t0 === null) t0 = S.t; if (t0 !== null && t1 === null && g.state !== 'ask') t1 = S.t; } S.ui.floatAt = f; return { s0, st, said: said.slice(0, 3), saw: M.saw, sec: t1 - t0, alarm: S.alarm, asleep: M.asleep }; });
      c.ok(b.s0 === 'patrol', '第二次来：端着烛台巡夜'); c.ok(b.st.includes('ask') && b.saw === 1, `看见你先客气一句：${b.said[0]}（${b.st.join(' → ')}）`); c.ok(Math.abs(b.sec - 1.2) < 0.2, `隔 ${b.sec?.toFixed(2)} 秒才喊`);
    },
  },
  {
    id: 'mansion-noise',
    async run(c) {
      await enter(c); await room(c); const a = await c.look((S) => { const M = __man.M; const at = { x: M.bed.x + 2, y: 0, z: M.bed.z - 2 }; S.noise(0, '', at, 'bump'); __man.wait(0.1); const one = M.errs; S.noise(0, '', at, 'bump'); __man.wait(0.1); const same = M.errs; __man.wait(1.2); S.noise(0, '', { x: S.grid.front.x, y: 0, z: S.grid.front.z + 2 }, 'bump'); __man.wait(0.1); return { one, same, far: M.errs, asleep: M.asleep }; });
      c.ok(a.one === 1, `主卧里一声大的算错一次（${a.one}）`); c.ok(a.same === 1, '一秒里连着几声只算一次'); c.ok(a.far === 1, '远处的不算');
      const b = await c.look((S) => { const M = __man.M; S.ring('test'); __man.wait(0.3); return { asleep: M.asleep, why: M.why }; }); c.ok(!b.asleep && b.why === 'bell', `别处响铃也会吵醒他（${b.why}）`);
    },
  },
];
