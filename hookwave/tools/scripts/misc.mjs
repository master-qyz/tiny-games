// 杂项实测：暂停、照片模式、分屏水下眼、切后台、存读档一致
export default async ({ enter, ev, step, shot, until, log, page, opt }) => {
  await enter({ r: 'sunny', t: 17.4, lv: 24, coin: 52000, flags: ['ch2', 'ch3', 'ch4'], patch: { ship: 'sunrunner', ships: ['skiff', 'sunrunner'] } }); await step(2); await ev(() => __game.story.clear()); await step(1);
  // 分屏
  await ev(() => __game.act('eye')); await step(1.5, { small: false, dt: 1 / 10 }); await shot('split'); await ev(() => __game.act('eye')); await step(1);
  // 暂停：时间不走
  const T = () => ev(() => [+__game.env.s.time.toFixed(4), __game.mode, __game.ui.modal]); await ev(() => __game.act('pause')); await step(0.2); const a = await T(); await step(3); const b = await T(); log('暂停中时辰不走', a, b, a[0] === b[0]); await shot('pause'); await ev(() => __game.act('resume')); await step(1); log('继续', await T());
  // 照片模式
  await ev(() => __game.act('photo')); await step(0.5); log('照片', await T()); await shot('photo'); await ev(() => { const r = document.querySelector('.nd-photo .fv'); r.value = r.max; r.dispatchEvent(new Event('input')); }); await step(0.3); await shot('photo-near'); await ev(() => __game.act('photo')); await step(0.5); log('退出照片', await T());
  // 搏鱼中暂停与切后台
  await ev(() => { __game.toCast(); const A = __game.angling; let r = null; for (let i = 0; i < 80; i++) { r = __game.eco.roll(A.query()); if (r && r.fish.tier >= 3) break; } A.start(r.fish, { skipBite: true }); }); await step(2); const S = () => ev(() => [__game.angling.sim?.state.t, __game.ui.modal, __game.mode]);
  await ev(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await step(0.2); const h = await S(); await ev(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await step(1.5); const k = await S(); log('切后台回来应停在暂停', h, k); await shot('back'); await ev(() => __game.act('resume')); await step(1); log('接着打', await S());
  await ev(() => { __game.angling.drop(); __game.toSail(true); }); await step(0.5);
  // 存读档
  const D = () => ev(() => { const s = __game.progress.s, p = __game.sail.s; return { c: s.coin, lv: s.lv, r: s.region, ship: s.ship, x: Math.round(p.x), z: Math.round(p.z), dex: Object.keys(s.dex).length, day: s.day, t: +s.time.toFixed(2) }; }); await ev(() => __game.save('test')); const d0 = await D(); log('存档', d0, await ev(() => Object.keys(localStorage)));
};
