// 触屏巡检：--mobile="iPad Pro 11 landscape"（手机用 "iPhone 13 landscape"）。航行、抛竿、搏鱼、靠港、各面板都拍一张，并真用手指点一次右下角的大钮与暂停钮
export default async ({ enter, ev, step, shot, until, log, pilot, page, opt, calm, expect }) => {
  await enter({ r: opt.r ?? 'sunny', t: 9.5, lv: 24, coin: 52000, flags: ['ch2', 'ch3'] }); await step(2); await calm(); await step(1); await shot('sail');
  const over = async (tag) => { const o = await ev(() => __H.over()); log(tag, o); expect(!o.out.length, tag + ' 没有按钮跑出屏幕'); }, mid = (sel) => ev((sel) => { const b = document.querySelector('#ui ' + sel); if (!b || !b.getClientRects().length) return null; const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
  await over('航行'); await ev(() => { const z = __game.st.region.zones[1]; __game.sail.place(z.x, z.z, 0); }); await step(1); const hit = await mid('.t-act'); log('右下大钮', hit, await ev(() => __game.ui.touch.act)); if (expect(!!hit, '航行时右下的大钮 .t-act')) await page.touchscreen.tap(...hit); await step(1.5); expect(await ev(() => __game.mode === 'cast'), '点大钮进抛竿'); await shot('cast'); await over('抛竿');
  await pilot(1); await ev(() => __H.fight(3)); await step(6); await shot('fight'); await over('搏鱼'); await step(8); await shot('fight2');
  const p = await mid('.corner .rbtn:not(.off):last-child'); if (p) { await page.touchscreen.tap(...p); await step(0.6); expect(await ev(() => __game.ui.modal), '搏鱼时点暂停'); await shot('pause-fight'); await ev(() => __H.quiet()); await step(0.5); }
  await ev(() => { __game.autoplay = null; __game.angling.drop(); __game.toSail(true); __game.enterHarbor(__game.st.land.harbors[0].id, true); }); await step(1); await calm(); await step(1); await shot('harbor'); await over('靠港');
  for (const p of (opt.p ?? 'chart,gear,school,loadout,dex,quest,fishshop,pause,settings').split(',')) { await ev((p) => { __H.quiet(); __game.ui.open(p); }, p); await step(0.5); await page.waitForTimeout(300); await shot(p, 1); await over(p); }
};
