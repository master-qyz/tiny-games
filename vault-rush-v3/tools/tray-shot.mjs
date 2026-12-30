// 补拍喜剧动作。司机真打见 tray-run.mjs，这里把货和保安摆到门前，改用近景机位。
import { openGame } from './bot-heist.mjs';
const g = await openGame({ params: 'debug&fresh&q=high&noloop&norender', w: 1080, h: 700, touch: true, pad: 'xbox' });
try {
  const page = g.page;
  const photo = async (name) => {
    await page.evaluate(() => { const e = __vr.engine; e.shadowAge = Infinity; e.renderer.info.autoReset = false; e.renderer.info.reset(); });
    await g.shot('../shots/' + name + '.png');
    const cost = await page.evaluate(() => { const r = __vr.engine.renderer.info; r.autoReset = true; return [r.render.triangles, r.render.calls]; });
    console.log(name, ...cost);
  };
  await page.evaluate(async () => {
    const { Hand } = await import('/tools/bots/kit.js');
    await __vr.debug.start({ place: 'corner', gear: 'fair', seed: 1, first: false, ch: 1, kit: { items: ['tray'], lv: { tray: 2 } } });
    const T = globalThis.hands = new Hand(), S = T.S; T.sec(12, {}, () => S.phase === 'play'); T.step({}, 4);
  });
  await photo('learn');
  // 开同一单，松开机器人的手，分别用键盘、手柄和触屏放盘、端盘。
  await page.evaluate(() => { __vr.input.bot = null; });
  for (const device of ['kbm', 'pad', 'touch']) {
    await page.evaluate((d) => __vr.input.use(d), device); await g.step(10);
    const state = [];
    for (let i = 0; i < 2; i++) {
      if (device === 'pad') await g.tapPad('Y');
      else if (device === 'touch') await page.locator('.t-tool').tap({ timeout: 4500 });
      else await page.keyboard.press('q');
      await g.step(9); state.push(await page.evaluate(() => hands.plug('kit/tray').held));
    }
    console.log(device, state); if (state[0] || !state[1]) process.exitCode = 1;
  }
  await photo('touch');
  console.log(await page.evaluate(() => {
    const T = hands, S = T.S, M = T.plug('kit/tray'), v = S.van.at;
    T.begin(); T.at(v.x, v.rear + 1.2, 0); T.sec(.5); T.at(v.x, v.rear + 5.6, .98);
    const p = S.player.pos.clone(), d = M.view.disk, line = M.view.line, geo = (m) => (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3;
    const stock = ['gold', 'cash', 'cash', 'watch', 'gold', 'coin', 'gold', 'painting', 'gold', 'cash', 'gold', 'ledger', 'coin', 'gold', 'cash', 'diamond'];
    stock.forEach((type, i) => S.items.drop(S.take.lay(type, { kind: 'sack' }), p.x + i / 30, 0, p.z, 0, 0, 0, { rest: true, hold: 0 }));
    T.sec(1.8); const g = T.guard(p.x, p.z); S.guards.down(g, 4); T.sec(.7); const other = T.guard(p.x + Math.sin(.98) * 3, p.z + Math.cos(.98) * 3);
    S.hud.root.hidden = true; other.state = 'recover'; other.t = 0;
    globalThis.pose = () => { S.cam.shot(p.clone().add({ x: -3, y: 5.75, z: 11.4 }), p.clone().add({ x: 1.2, y: 3, z: 1 }), 35); S.light.update(0); };
    pose(); return { count: M.list.length, rider: M.rider === g, disk: geo(d), line: geo(line), handY: M.at.y, size: M.height };
  }));
  await photo('tea-1');
  for (const [k, frames] of [[2, 6], [3, 3], [4, 15], [5, 12]]) {
    console.log(await page.evaluate(([k, frames]) => {
      const T = hands, M = T.plug('kit/tray'); if (k === 2) T.step({ throw: true }); T.step({}, frames); pose();
      return { fall: M.fall?.t, hits: M.n.hit, loose: T.loose().length };
    }, [k, frames])); await photo('tea-' + k);
  }
} finally { if (g.errors.length) console.log(g.errors.slice(0, 4)); await g.close(); }
