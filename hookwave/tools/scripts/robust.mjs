// 出岔子的时候：失焦、手柄掉线、切后台、坏存档、另一个标签页、存储写满、没有存储、丢上下文、画质换档
export default async ({ shot, step, ev, log, enter, calm, expect, until, pilot, page, state, opt }) => {
  await enter({ r: 'sunny', t: 10, lv: 12, coin: 3000 }); await calm(); await pilot(1); await ev(() => __H.fight(3, 0)); await step(3); expect(await ev(() => __game.angling.phase === 'fight'), '打起来了');
  await ev(() => { document.hasFocus = () => false; __game.manual = false; dispatchEvent(new Event('blur')); }); await page.waitForTimeout(500); await ev(() => { __game.manual = true; delete document.hasFocus; }); expect(await ev(() => __H.all('.panel').length > 0), '失焦自动暂停'); await shot('blur', 2); await ev(() => { while (__H.all('.panel:not(.bye)').length) __game.ui.close(); }); await step(4);
  log('续打', await state()); await ev(() => { __game.angling.drop(); __game.toSail(true); }); await step(0.5);
  // 坏存档：两份副本都写成乱码，读档给空槽、不抛错；只坏一份就用另一份
  const bad = await ev(async () => { const S = await import('/src/game/saves.ts'); localStorage.setItem('hookwave.s3.a', '{"v":'); localStorage.setItem('hookwave.s3.b', '\u0000\u0001'); const i = S.slotInfo(3); __game.save('event'); const k = Object.keys(localStorage).filter((x) => /s1\.[ab]$/.test(x)); const keep = localStorage.getItem(k[0]); localStorage.setItem(k[0], keep.slice(0, 200)); const j = S.slotInfo(1); localStorage.setItem(k[0], keep); return { empty: i.empty, one: j.empty, keys: k.length }; }); log('坏存档', bad); expect(bad.empty && !bad.one, '坏的当空槽，坏一份用另一份');
  // 写满
  await ev(() => { const P = Storage.prototype; globalThis.__set = P.setItem; P.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; __game.save('event'); }); await step(0.6); await shot('full', 2); expect(await ev(() => __H.all('.sys').length > 0 && __game.halt), '写满整屏卡'); await ev(() => { Storage.prototype.setItem = globalThis.__set; __H.tap('sys'); }); await step(0.6); await ev(() => __H.quiet()); await step(0.4); expect(await ev(() => !__game.halt), '卡片收得掉');
  // 另一个标签页写了这一册
  await ev(() => { const k = Object.keys(localStorage).find((x) => /s1\.[ab]$/.test(x)); dispatchEvent(new StorageEvent('storage', { key: k, newValue: 'x' })); }); await step(0.5); await shot('stale', 2); expect(await ev(() => __game.halt), '过期整屏卡');
  await ev(() => { __H.tap('sys'); }); log('接回', await until(() => !__game.busy && !__game.halt && (__game.mode === 'sail' || __game.mode === 'harbor'), 60)); await calm();
  for (const q of ['mid', 'high', 'low']) { await ev((q) => __game.perf.set(q), q); await step(0.5); await shot('q-' + q, q === 'low' ? 2 : 10); }
  await ev(() => { const e = __game.st.engine.renderer.getContext().getExtension('WEBGL_lose_context'); e.loseContext(); }); await page.waitForTimeout(600); expect(await ev(() => __game.halt), '丢画面整屏卡'); await page.screenshot({ path: '.shots/loop/lost.png' });
};
