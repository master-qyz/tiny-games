// 各海域走一遍：--r=qianyu,chijiao --t=9。每处拍：远看海港、靠港、搏一条当地的鱼
export default async ({ shot, step, ev, log, enter, until, pilot, opt }) => {
  const rs = (opt.r ?? 'qianyu').split(','), t = +(opt.t ?? 9); await enter({ r: 'qingluo', t, lv: 30, coin: 1e5, flags: ['ch2'], patch: { unlocked: ['qingluo', ...rs], ship: opt.ship ?? 'fuchuan', ships: ['sanban', opt.ship ?? 'fuchuan'] } });
  for (const r of rs) {
    await ev((r) => { __game.travel(r); }, r); log(r, await until(() => !__game.busy && __game.mode === 'sail', 400)); await ev((t) => { __game.st.env.setTime(t); __game.st.sky.settle(); __game.story.clear(); }, t); await step(1); await until(() => !__game.ui.modal || (dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' })), dispatchEvent(new KeyboardEvent('keyup', { code: 'Enter' })), false), 30); await step(3); await shot(r + '-sea');
    const h = await ev(() => { const h = __game.st.land.harbors[0]; if (!h) return null; __game.enterHarbor(h.id, true); return h.id; }); if (h) { await step(0.6); await until(() => !__game.ui.modal || (dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' })), dispatchEvent(new KeyboardEvent('keyup', { code: 'Enter' })), false), 30); await step(1.5); await shot(r + '-harbor'); }
    if (opt.fight) { await pilot(2); await ev(async () => { const G = __game, z = G.st.region.zones[2]; if (G.mode === 'harbor') { G.harbor.leave(); } G.sail.place(z.x, z.z, 0); G.toSail(true); G.toCast(); const A = G.angling; let r = null; for (let i = 0; i < 60; i++) { r = G.eco.roll(A.query()); if (r && r.fish.tier >= 4) break; } A.start(r.fish, { skipBite: true }); }); await step(7); await shot(r + '-fight'); await ev(() => { __game.angling.drop(); __game.toSail(true); }); }
  }
};
