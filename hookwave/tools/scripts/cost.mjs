// 各海域、各画质的绘制开销：--q=mid --r=sunny,...
export default async ({ enter, ev, step, log, until, opt, shot, travel, calm }) => {
  const rs = (opt.r ?? 'sunny,stacks,ember,rustwater,voltage,neon,aurora,hush,skysea').split(','), flags = ['ch2', 'ch3', 'ch4', 'ch5', 'ch6', 'ch7', 'ch8', 'home_north']; await enter({ r: 'sunny', t: 10, lv: 40, coin: 1e5, flags, patch: { unlocked: rs, ship: 'roadie', ships: ['skiff', 'roadie'] } }); await ev((q) => __game.st.engine.setQuality(q), opt.q ?? 'mid');
  for (const r of rs) { if (await ev(() => __game.st.region.id) !== r) { await ev((r) => { if (r === 'skysea') __game.progress.s.flags.ch9 = 1; }, r); await travel(r); }
    await calm(); await step(1); const M = (tag) => ev((tag) => { const E = __game.st.engine, R = E.renderer, I = R.info; I.autoReset = false; I.reset(); __game.step(1 / 60); const o = { calls: I.render.calls, tri: Math.round(I.render.triangles / 1000) + 'k', tex: I.memory.textures, geo: I.memory.geometries }; I.autoReset = true; return tag + ' ' + JSON.stringify(o); }, tag);
    const a = await M('海上'); await ev(() => { const h = __game.st.land.harbors[0]; if (h) __game.enterHarbor(h.id, true); }); await step(0.6); await calm(); const b = await M('港口'); log(r, a, b); if (opt.shots) await shot(r); await ev(() => __game.leaveHarbor()); await until(() => !__game.busy && __game.mode === 'sail', 60); }
};
