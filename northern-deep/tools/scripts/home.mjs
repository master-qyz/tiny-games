// 归岛建设前后：--lv=0,3,5
export default async ({ enter, ev, step, shot, talk, opt, log }) => {
  await enter({ r: 'qingluo', t: 9, lv: 50, coin: 1e8, flags: ['ch2', 'ch3', 'ch4'] }); await ev(() => __game.enterHarbor('home', true)); await step(1); await talk(0, 40);
  const ids = await ev(async () => (await import('/src/data/home.ts')).HOME.map((h) => h.id));
  for (const lv of (opt.lv ?? '0,3,5').split(',').map(Number)) { await ev(([ids, lv]) => { const s = __game.progress.s; for (const id of ids) s.home[id] = lv; s.rev++; __game.worldFlags(); }, [ids, lv]); await step(1); await ev(() => __game.story.clear()); await shot('lv' + lv); log(lv, await ev(() => __game.st.land.harbors.length)); }
  await ev(() => { __game.env.setTime(20.5); __game.st.sky.settle(); }); await step(1); await shot('night');
};
