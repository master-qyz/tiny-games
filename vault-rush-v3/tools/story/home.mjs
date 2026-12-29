// 回家的剧本：自己开、什么都不碰、每段按住跳、暂停框里跳到最后，四种走法终点一样，都不超过三分钟；看到一半关网页，下回进街从头演；花钱办的庙会放两轮再散场。
// 跑法：node tools/bot-story.mjs home --v（单写 home-push / home-idle / home-skip / home-end / home-mash / home-shut / home-sound / home-fest）。
const play = (c, way, how = 'keys') => c.page.evaluate(async ([way, how]) => { const H = globalThis.__home; H.how = how; await H.go(); const r = await H.play({ way }); r.end = H.end(); H.off(); return r; }, [way, how]);
const same = {}; const check = (c, r, max = 180) => {
  const e = r.end; c.say(`${r.secs} 秒；${Object.entries(r.segs).map(([k, v]) => `${k} ${v}`).join('，')}`); c.ok(!r.bad.length, '一路没卡住 ' + r.bad.join('；')); c.ok(r.mode === 'free', `演完能随便逛（${r.mode}）`); c.ok(r.secs < max, `${r.secs} 秒，不到 ${max} 秒`); c.ok(e.ended && e.ch === 8 && e.tier.every((n) => n === 5), '记下回家了，街是第五档'); c.ok(e.cat === 'gold' && !e.loose.length && !e.ui && e.home === null && !e.pads && !e.out, '猫坐着，借来的东西都收走了 ' + JSON.stringify(e)); const k = JSON.stringify(e); same.k ??= k; c.ok(same.k === k, '终点和别的走法一样');
};
export default [
  { id: 'home-push', bots: ['home'], run: async (c) => { const r = await play(c, 'push'); check(c, r, 160); c.ok(r.segs.drive < 40, `推着走 ${r.segs.drive} 秒到家`); } },
  { id: 'home-tap', bots: ['home'], run: async (c) => check(c, await play(c, 'push', 'tap')) },
  { id: 'home-idle', bots: ['home'], run: async (c) => check(c, await play(c, 'idle')) },
  { id: 'home-skip', bots: ['home'], run: async (c) => check(c, await play(c, 'skip'), 50) },
  { id: 'home-end', bots: ['home'], run: async (c) => check(c, await play(c, 'end'), 40) },
  {
    id: 'home-mash', bots: ['home'], run: async (c) => { // 手快的人：黑幕里就按确定、按住不放，签收单还在打字也按。都不能把后面的按没了
      const r = await c.page.evaluate(async () => { const V = globalThis.__vr, H = globalThis.__home, tap = async (s) => { H.hold('act', true); await H.run(s); H.hold('act', false); await H.run(.3); }; H.how = 'keys'; await H.go(); await H.run(.5); await tap(.1); await tap(.7); const a = H.seg; await H.run(14, () => H.seg !== 'prep'); for (let i = 0; i < 12 && H.seg !== 'receipt'; i++) { V.cur.runner.skip(); await H.run(.1); } await H.run(1); await tap(.1); await H.run(1); const b = H.seg, lines = document.querySelectorAll('.hm-slip').length; const p = await H.play({ way: 'push' }), e = H.end(); H.off(); return { a, b, lines, mode: p.mode, ended: e.ended }; });
      c.ok(r.a === 'prep', `黑幕里乱按，还在原来那段（${r.a}）`); c.ok(r.b === 'receipt' && r.lines === 1, `签收单打字时按一下，单子还在（${r.b}）`); c.ok(r.mode === 'free' && r.ended, '按了键才回街上，记上了');
    } },
  {
    id: 'home-shut', bots: ['home'], run: async (c) => { // 演到庙会那儿关了网页：没记账；存盘的那份再进街，自己从头演
      const r = await c.page.evaluate(async () => {
        const V = globalThis.__vr, H = globalThis.__home, NAP = () => new Promise((x) => setTimeout(x, 0)); await H.go(); await H.run(14, () => H.seg !== 'prep'); for (let i = 0; i < 9 && H.seg !== 'fair'; i++) { V.cur.runner.skip(); await H.run(.1); } await H.run(3); const at = H.seg, d = JSON.parse(JSON.stringify(V.state.d)), half = [d.story.ended, d.story.finale.act, d.story.ch];
        V.cur.runner.skipAll(); const { d: D } = V.state, { rev } = D; for (const k in D) delete D[k]; Object.assign(D, d, { rev }); /* 当成重开网页读回来的那份 */ await V.go('street', { mode: 'title' }); for (let i = 0; i < 40; i++) { V.step(1 / 30); await NAP(); } document.querySelector('[data-start]')?.click(); for (let i = 0; i < 90 && !V.cur.runner.id; i++) { V.step(1 / 30); await NAP(); } const again = H.seg; H.how = 'keys'; const p = await H.play({ way: 'end' }); const e = H.end(); H.off(); return { at, half, again, p, e }; });
      c.say(JSON.stringify([r.at, r.half, r.again])); c.ok(r.at === 'fair' && r.half[0] === false && r.half[1] === 4 && r.half[2] === 7, '关网页那会儿没记账'); c.ok(r.again === 'prep' || r.again === 'arrive', `再进来从头演（${r.again}）`); c.ok(r.e.ended && r.p.mode === 'free', '这回演完记上了');
    } },
  {
    id: 'home-sound', bots: ['home'], draw: true, run: async (c) => { // 开着声音真跑：从到家到签收单，会响的都响一遍；没有不认识的音效，声音一直开着
      const r = await c.page.evaluate(async () => {
        const H = globalThis.__home, A = globalThis.__vr.audio; await H.go(); A.unlock?.(); await A.ctx?.resume?.(); const n = {}, loops = {}, bad = [], play = A.play, loop = A.loop, at = globalThis.__vr.engine.render; globalThis.__vr.engine.render = () => {}; // 画面不画，不然半小时也放不完
        A.play = function (k, o) { n[k] = (n[k] || 0) + 1; try { return play.call(this, k, o); } catch (e) { bad.push(k + ' ' + e.message); } }; A.loop = function (k, ...o) { loops[k] = 1; try { return loop.call(this, k, ...o); } catch (e) { bad.push(k + ' ' + e.message); } };
        const q = await H.play({ way: 'push' }); A.play = play; A.loop = loop; globalThis.__vr.engine.render = at; H.off(); return { secs: q.secs, n, loops: Object.keys(loops), bad: [...new Set(bad)], unk: [...(A._unk || [])], state: A.ctx?.state || '没有' };
      });
      c.say(JSON.stringify(r)); c.ok(r.state === 'running' && !r.bad.length && !r.unk.length, `声音开着（${r.state}），没有不认识的 ${r.bad.concat(r.unk).join()}`); const must = ['homelamp8', 'ratchet', 'catseat', 'firstwave', 'zrocket', 'neondie', 'shutter', 'receiptline', 'stampseal', 'signoff'].filter((k) => !r.n[k]); c.ok(!must.length, '该响的都响了 ' + must.join());
    } },
  {
    id: 'home-fest', bots: ['home'], run: async (c) => { // 花钱办的庙会：两轮，走一走，散场收干净
      const r = await c.page.evaluate(async () => { const H = globalThis.__home, V = globalThis.__vr, P = await import('/tools/pages/home.js'), off = await P.fest(2), S = V.cur, R = S.cam.rect, full = R.x === 0 && R.y === 0 && R.w === S.cam.W && R.h === S.cam.H, n = S.street.children.length, G = V.engine.renderer.info.memory.geometries; await H.run(40); const p = S.folk.find('player'), a = [p.x, p.z]; H.how = 'keys'; H.hold('up', true); await H.run(1.2); H.hold('up', false); const walked = Math.hypot(p.x - a[0], p.z - a[1]); await H.run(40); const now = S.street.children.length, busy = S.runner.id; document.querySelector('.ff-end').click(); await H.run(.6); const e = H.end(), out = { n, now, busy, walked, mode: S.mode, e, G, full }; off(); return out; });
      c.ok(r.full, '镜头占满整个屏幕，没给收掉的面板留地方');
      c.ok(r.busy === 'festival' && r.n === r.now, '放了两轮，没越攒越多'); c.ok(r.walked > 1, `能自己逛（走了 ${r.walked.toFixed(1)} 米）`); c.ok(r.mode === 'free' && !r.e.loose.length && !r.e.ui && !r.e.pads, '散场收干净 ' + JSON.stringify(r.e));
    } },
];
