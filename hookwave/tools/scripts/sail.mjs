// 起一份过了开场的存档：出海、航行、天气、分水镜、海图、自动航行、靠港
export default async ({ shot, step, ev, log, state, until, key, page, opt, enter, calm, expect }) => {
  log('进海', await enter({ r: opt.r, t: +(opt.t ?? 9), lv: +(opt.lv ?? 1), coin: 5000, flags: opt.f?.split(',') })); await step(1.5); await calm(); await shot('start'); const s0 = await state(); log(s0);
  await page.keyboard.down('KeyW'); await step(5); await shot('go'); await page.keyboard.down('KeyA'); await step(2.4); await shot('turn'); await page.keyboard.up('KeyA'); await step(4); await shot('far'); await page.keyboard.up('KeyW'); { const s = await state(), d = Math.hypot(s.pos[0] - s0.pos[0], s.pos[1] - s0.pos[1]); expect(d > 15, '按住前进船真的走了（' + d.toFixed(0) + ' 米）'); }
  await key('KeyV'); await step(1.6); await shot('split'); await key('KeyV'); await step(1);
  log(await ev(() => { const G = __game; const h = G.st.land.harbors[0]; G.act('dock:' + h.id); return [h.id, G.st.pilot.active]; })); await step(4); await shot('auto'); { const t = await until(() => __game.mode === 'harbor', 240, { dt: 0.1 }); log('靠港', t); expect(t >= 0, '自动驾船靠港'); } await step(1); await shot('harbor'); log(await state());
};
