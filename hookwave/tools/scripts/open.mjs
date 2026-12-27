// 开场：沙丁 → 又一尾沙丁（不留）→ 鬼头刀 → 吞舟 → 归岛
export default async ({ shot, step, ev, log, state, talk, pilot, until, cast, key, opt, play, expect }) => {
  await pilot(1, { chain: opt.chain ? +opt.chain : 1 }); await play(); expect((await until(() => __game.angling.phase === 'aim' && __game.mode === 'cast', 60)) >= 0, '开场停在抛竿'); await step(2); await shot('aim');
  for (let i = 0; i < 6 && (await state()).mode === 'cast'; i++) {
    if ((await state()).cast === 'aim') { await step(0.3); await cast(); if (!i) { await step(0.35); await shot('fly'); } }
    log('等鱼', await until(() => __game.angling.phase === 'fight', 14)); await step(1.5); if (i < 3) await shot('fight' + i); await step(4); if (i < 3) await shot('fight' + i + 'b');
    log('结束', await until(() => __game.mode !== 'cast' || __game.angling.phase === 'end' || __game.angling.phase === 'aim', 90)); const m = (await state()).mode; if (m !== 'cast') break;
    await step(1.6); if (i < 2) await shot('card' + i); log(await ev(() => { const m = __game.angling.sim, r = m?.state.phase === 'done' ? m.result() : null; return r && { out: r.outcome, t: +r.time.toFixed(1), perfects: r.perfects, misses: r.misses, sp: m.state.fish.sp.id }; })); for (let k = 0; k < 8 && (await state()).cast !== 'aim'; k++) { await key('Enter'); await step(0.6); }
  }
  log('演出', await state()); if (!expect((await state()).mode === 'cine', '吞舟的演出')) return;
  for (const [t, n] of [[1.5, 'rise0'], [1.4, 'rise1'], [0.7, 'rise2'], [0.6, 'rise3'], [0.8, 'fall'], [1.6, 'run1'], [4.2, 'run2'], [2.2, 'glow'], [2.4, 'snap']]) { await step(t); await shot('cine-' + n, 1); }
  expect((await until(() => __game.mode === 'harbor', 60)) >= 0, '归岛靠港'); await step(2.5); await shot('home'); await talk(); await step(1); await shot('home2'); const s = await state(); log(s); expect(s.quests.some((q) => q.startsWith('m1_')), '第一件主线到手');
};
