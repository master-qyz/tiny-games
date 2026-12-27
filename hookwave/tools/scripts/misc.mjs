// 杂项实测：暂停、照片模式、分屏水下眼、切后台、存读档一致
export default async ({ enter, ev, step, shot, log, calm, expect, until }) => {
  await enter({ r: 'sunny', t: 17.4, lv: 24, coin: 52000, flags: ['ch2', 'ch3', 'ch4'], patch: { ship: 'sunrunner', ships: ['skiff', 'sunrunner'] } }); await step(2); await calm(); await step(1);
  // 分屏
  await ev(() => __game.act('eye')); await step(1.5, { small: false, dt: 1 / 10 }); await shot('split'); await ev(() => __game.act('eye')); await step(1);
  // 暂停：时间不走
  const T = () => ev(() => [+__game.env.s.time.toFixed(4), __game.mode, __game.ui.modal]); await ev(() => __game.act('pause')); await step(0.2); const a = await T(); await step(3); const b = await T(); log('暂停', a, b); expect(b[2] && a[0] === b[0], '暂停中时辰不走'); await shot('pause'); await ev(() => __game.act('resume')); await step(1); { const c = await T(); log('继续', c); expect(!c[2] && c[0] > b[0], '继续之后时辰又走'); }
  // 照片模式
  await ev(() => __game.act('photo')); await step(0.5); expect((await T())[1] === 'photo', '进照片模式'); await shot('photo'); await ev(() => { const r = document.querySelector('.hw-photo .fv'); r.value = r.max; r.dispatchEvent(new Event('input')); }); await step(0.3); await shot('photo-near'); await ev(() => __game.act('photo')); await step(0.5); expect((await T())[1] === 'sail', '退出照片模式');
  // 搏鱼中暂停与切后台
  await ev(() => __H.fight(3)); await step(2); const S = () => ev(() => [__game.angling.sim?.state.t, __game.ui.modal, __game.mode]);
  await ev(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await step(0.2); const h = await S(); await ev(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); __game.manual = false; /* 手动推帧时游戏不替人暂停，这一下要照真的来 */ document.dispatchEvent(new Event('visibilitychange')); __game.manual = true; }); await step(1.5); const k = await S(); log('切后台', h, k); expect(k[1], '搏鱼时切后台，回来停在暂停'); await shot('back'); await ev(() => __game.act('resume')); await step(1); { const c = await S(); log('接着打', c); expect(c[0] > k[0] || c[2] === 'sail', '切后台回来能接着打'); }
  await ev(() => { __game.angling.drop(); __game.toSail(true); }); await step(0.5);
  // 存读档
  const D = () => ev(() => { const s = __game.progress.s, p = __game.sail.s; return { c: s.coin, lv: s.lv, r: s.region, ship: s.ship, x: Math.round(p.x), z: Math.round(p.z), dex: Object.keys(s.dex).length, day: s.day, t: +s.time.toFixed(2) }; }); await ev(() => __game.save('test')); const d0 = await D(); const keys = await ev(() => Object.keys(localStorage)); log('存档', d0, keys); expect(keys.length > 0, '存档写进了本机');
  // 读回来：标题页的「继续」应当回到同一份账
  const back = await ev(async () => { const S = await import('/src/game/saves.ts'), r = S.store(__game.slot).load(); if (!r) return null; void __game.adopt(r.save); return true; }); expect(!!back, '存档读得出来'); await until(() => !__game.busy && __game.mode === 'sail', 60); await step(1); const d1 = await D(); log('读档', d1); expect(d1.c === d0.c && d1.lv === d0.lv && d1.ship === d0.ship && Math.abs(d1.x - d0.x) < 6, '读档后钱、等级、船、位置都对得上');
};
