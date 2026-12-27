// 各海域走一遍：--r=stacks,ember --t=9 [--fight=1] [--wx=clear]。每处拍：远看海港、靠港、搏一条当地的鱼
export default async ({ shot, step, ev, log, enter, travel, pilot, opt, calm, expect }) => {
  const rs = (opt.r ?? 'stacks').split(','), t = +(opt.t ?? 9); await enter({ r: 'sunny', t, lv: 30, coin: 1e5, flags: ['ch2', 'ch3', 'ch4', 'ch5', 'ch6', 'ch7', 'ch8', ...(rs.includes('skysea') ? ['ch9', 'sky_open'] : [])], patch: { unlocked: ['sunny', ...rs], ship: opt.ship ?? 'roadie', ships: ['skiff', opt.ship ?? 'roadie'] } }); await calm();
  for (const r of rs) {
    if ((await ev(() => __game.st.region.id)) !== r) log(r, await travel(r)); await ev(([t, w]) => { __game.st.env.setTime(t); if (w) __game.st.env.setWeather(w, 0); __game.st.sky.settle(); }, [t, opt.wx]); await step(2); await calm(); await step(2); await shot(r + '-sea');
    const h = await ev(() => { const h = __game.st.land.harbors[0]; if (!h) return null; __game.enterHarbor(h.id, true); return h.id; }); if (expect(!!h, r + ' 有港口')) { await step(0.6); await calm(); await step(1.5); expect(await ev(() => __H.all('.h-p, .h-l').length > 2), r + ' 港口列出了去处'); await shot(r + '-harbor'); }
    if (opt.fight) { await pilot(2); log('鱼', await ev(() => __H.fight(4, 2))); await step(7); expect(await ev(() => __game.angling.fighting), r + ' 打起来了'); await shot(r + '-fight'); await ev(() => { __game.angling.drop(); __game.toSail(true); }); } else await ev(() => __game.leaveHarbor()); await step(1.5);
  }
};
