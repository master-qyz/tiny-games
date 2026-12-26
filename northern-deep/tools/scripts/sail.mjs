// 起一份过了开场的存档：出海、航行、天气、分水镜、海图、自动航行、靠港
export default async ({ shot, step, ev, log, state, talk, pilot, until, key, page, opt, enter }) => {
  log('进海', await enter({ r: opt.r, t: +(opt.t ?? 9), lv: +(opt.lv ?? 1), coin: 5000, flags: opt.f?.split(',') })); await step(1.5); await shot('start'); log(await state());
  await page.keyboard.down('KeyW'); await step(5); await shot('go'); await page.keyboard.down('KeyA'); await step(2.4); await shot('turn'); await page.keyboard.up('KeyA'); await step(4); await shot('far'); await page.keyboard.up('KeyW');
  await key('KeyV'); await step(1.6); await shot('split'); await key('KeyV'); await step(1);
  log(await ev(() => { const G = __game; const h = G.st.land.harbors[0]; G.act('dock:' + h.id); return [h.id, G.st.pilot.active]; })); await step(4); await shot('auto'); log('靠港', await until(() => __game.mode === 'harbor', 200, { dt: 0.1 })); await step(1); await shot('harbor'); log(await state());
};
