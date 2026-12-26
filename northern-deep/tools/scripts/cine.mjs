// 只看吞舟演出：跳过前面的钓鱼，直接从鬼头刀被吃开始
export default async ({ shot, step, ev, log, state, talk, until, opt }) => {
  await step(0.2); await ev(() => { [...document.querySelectorAll('#ui *')].find((x) => /^新的开始$/.test(x.textContent.trim()))?.click(); }); await until(() => __game.angling.phase === "aim" && __game.mode === "cast", 60); await step(1);
  await ev(() => { const G = __game, A = G.angling, b = G.sail.s, y = b.yaw + 0.1; A.start(G.nextFish({}).fish, { noChain: true }); G.openingEnd({ x: b.x - Math.sin(y) * 17, z: b.z - Math.cos(y) * 17, yaw: 1 }, { sp: 'guitoudao', len: 1.15 }); });
  const T = [1.2, 2.6, 3.3, 3.7, 4.4, 5.4, 6.2, 8, 11, 12.6, 14.2, 14.7]; let t = 0; for (const x of T) { if (opt.only && !opt.only.split(',').includes(String(x))) continue; await step(x - t); t = x + 0.1; await shot('t' + x); }
  if (opt.only) return; await until(() => __game.mode === 'harbor', 30); await step(2.5); await shot('home'); log(await state()); await talk(); await step(1); await shot('home2'); log(await state());
};
