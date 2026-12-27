// 在港里把每样东西都点一遍：--r=sunny。人人说一句、每个去处开一次再关、睡一觉、解缆。只认 data-f
export default async ({ enter, ev, step, shot, talk, opt, log, calm, expect, until, page }) => {
  await enter({ r: opt.r ?? 'sunny', t: 9, lv: 24, coin: 52000, flags: ['ch2', 'ch3', 'ch4'], patch: { home: { tourpier: 1, studio: 2, aquarium: 1, market: 2 } } }); await ev((id) => __game.enterHarbor(id ?? __game.st.land.harbors[0].id, true), opt.id ?? null); await step(1); await talk('esc', 40); await calm(); await shot('harbor');
  const acts = await ev(() => __H.all('.hud-harbor [data-f], .h-p, .h-l').map((e) => e.dataset.f).filter((x, i, a) => x && a.indexOf(x) === i)); log(acts); expect(acts.includes('leave') && acts.some((a) => a.startsWith('talk:')), '港口清单里有人、有解缆');
  for (const a of acts.filter((x) => x !== 'leave' && x !== 'rest')) {
    expect(await ev((a) => __H.tap(a), a), '点得到 ' + a); await step(0.8); const m = await ev(() => ({ modal: __game.ui.modal, dlg: __H.all('.dlg.on').length, name: document.querySelector('.d-name')?.textContent, pan: __H.all('.panels .panel').at(-1)?.querySelector('.p-t, h2')?.textContent })); log(a, m); expect(m.modal, a + ' 打开了什么');
    if (opt.shots) await shot(a.replace(/\W/g, '-'), 1); if (a.startsWith('talk:')) await talk('esc', 30); await calm(); if (await ev(() => __game.mode) !== 'harbor') { expect(false, a + ' 之后还在港里'); return; } await until(() => !__game.harbor.busy, 10);
  }
  const t0 = await ev(() => __game.env.s.time); await ev(() => __H.tap('rest')); await step(0.6); await talk(0, 3); await page.waitForTimeout(2500); await step(2); log('睡醒', t0, await ev(() => __game.env.s.time)); expect(await ev((t) => Math.abs(__game.env.s.time - t) > 1, t0), '睡一觉时辰变了'); await calm();
  await ev(() => __H.tap('leave')); expect((await until(() => __game.mode === 'sail', 20)) >= 0, '解缆出海'); await step(1); await shot('left');
};
