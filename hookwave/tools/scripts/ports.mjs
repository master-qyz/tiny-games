// 每座港口的机位：白天、夜里各一张。--r=sunny,stacks（缺省九海） --t=10,21 [--bare=1 不要界面]
export default async ({ shot, step, ev, log, enter, travel, opt, calm, expect }) => {
  const all = ['sunny', 'stacks', 'ember', 'rustwater', 'voltage', 'neon', 'aurora', 'hush', 'skysea'], rs = opt.r ? opt.r.split(',') : all, ts = (opt.t ?? '10,21').split(',').map(Number);
  await enter({ r: rs[0], t: ts[0], lv: 30, coin: 1e5, flags: ['ch2', 'ch3', 'ch4', 'ch5', 'ch6', 'ch7', 'ch8', ...(opt.north ? ['home_north'] : ['ch9', 'sky_open'])], patch: { unlocked: all, ship: opt.ship ?? 'roadie', ships: ['skiff', opt.ship ?? 'roadie'], home: { tourpier: 2, studio: 2, beacon: 2, market: 3, workshop: 2, juicebar: 2, aquarium: 1 } } }); await calm();
  for (const r of rs) {
    if ((await ev(() => __game.st.region.id)) !== r) await travel(r); const ids = await ev(() => __game.st.land.harbors.map((h) => h.id)); expect(ids.length > 0 || r === 'hush', r + ' 有港口'); // 静海只有归岛搬去的那一章才有港：--north=1
    for (const id of ids) { await ev((id) => { if (__game.mode === 'harbor') __game.harbor.leave(); __game.enterHarbor(id, true); }, id); await step(0.6); await calm(); for (const t of ts) { await ev((t) => { __game.st.env.setTime(t); __game.st.env.setWeather('clear', 0); __game.settle(); }, t); await step(1.2); if (opt.bare) await ev(() => { document.getElementById('ui').style.opacity = 0; }); await shot(`${r}-${id}-${t}`); } log(r, id, await ev(() => { const c = __game.st.engine.camera.position, l = __game.st.land; return { cam: [c.x, c.y, c.z].map(Math.round), 地: +l.heightAt(c.x, c.z).toFixed(1), 撞: l.colliders(c.x, c.z, 0.7).length, 人: __game.harbor.items?.filter((i) => i.npc).length }; })); }
    await ev(() => __game.harbor.leave()); await ev(() => __game.toSail(true));
  }
};
