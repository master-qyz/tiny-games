// 连拍的两轮在改动前后各跑一次。时间从松开算，按同样的帧号取图。读回一个像素等软件显卡完成，不计存图时间。
// node tools/kit/hammer-strip.mjs before|after [jewel,savings,corner,central] [high|low] [aim|extra]
import { openGame, BANKS } from '../bot-heist.mjs';
import { mkdirSync } from 'node:fs';
const [, , tag = 'after', places = 'jewel,savings,corner,central', quality = 'high'] = process.argv;
const dir = '../shots/' + tag; mkdirSync(dir, { recursive: true });
const g = await openGame({ params: 'debug&fresh&q=' + quality + '&noloop', w: 960, h: 600 });
try {
  for (const place of places.split(',')) {
    const extra = process.argv[5] === 'extra', lv = extra ? 2 : place === 'central' ? 3 : place === 'savings' ? 2 : 1;
    await g.page.evaluate(async (opt) => {
      const { Hand } = await import('/tools/bots/kit.js'); __vr.state.d.seen['kit.hammer'] = 1; await __vr.debug.start(opt);
      for (const a of __vr.ui.wipeEl.getAnimations()) a.finish();
      const T = globalThis.hand = new Hand(), S = __vr.cur;
      T.sec(10, {}, () => S.phase === 'play');
      if (opt.extra && opt.place === 'corner') {
        const s = S.level.shelves.find((o) => o.kind === 'gold'); if (s.src.room) S.api.rooms.reveal(s.src.room, 'blast');
        T.at(s.x + Math.sin(s.yaw) * 1.5, s.z + Math.cos(s.yaw) * 1.5, s.yaw + Math.PI);
      } else if (opt.place === 'corner') { const c = S.level.cracks.b; T.at(c.x, c.z - 2.05, 0); }
      if (opt.place === 'savings') { const b = S.level.boxes[0]; T.at(b.x + Math.sin(b.yaw) * 1.6, b.z + Math.cos(b.yaw) * 1.6, b.yaw + Math.PI); }
      if (opt.extra && opt.place === 'jewel') {
        for (const b of S.level.cases.slice(0, 3)) { T.at(b.x, b.z - 1.1, 0); T.tap('tool'); T.tap('tool'); T.sec(.4); }
      }
      if (opt.place === 'jewel') { const c = S.level.cases[2]; T.at(c.x, c.z - 2, 0); }
      if (opt.place === 'central') { const c = S.level.cracks.a; T.at(c.x, c.z + 1.45, Math.PI); }
      T.sec(1); if (opt.extra && opt.place === 'jewel') { const c = S.level.cases[2]; T.guard(c.x + 3, c.z); }
      if (!opt.extra && opt.place === 'corner') T.sec(.18, { move: { x: 0, y: -1 } });
      S.engine.render(S.scene, S.camera, 1 / 30);
    }, { place, extra, gear: 'fair', ch: BANKS.indexOf(place) + 1, tier: 1, seed: 5, kit: { items: ['hammer'], lv: { hammer: lv } } });
    let last = 0, i = 0;
    for (const frame of process.argv[5] === 'aim' ? [0] : extra && place === 'jewel' ? [0,5,8,10,13,17,24,34] : [0,5,10,13,16,20,24,32]) {
      const data = await g.page.evaluate(([frame, last, lv]) => {
        const S = __vr.cur, r = S.engine.renderer, gl = r.getContext(), pixel = new Uint8Array(4), m = hand.plug('kit/hammer');
        if (!frame) hand.step({ tool: true }, lv === 3 ? 38 : 14); else hand.step({}, frame - last);
        r.info.autoReset = false; r.info.reset();
        const start = performance.now(); S.engine.render(S.scene, S.camera, (frame - last || 1) / 30);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        const ms = +(performance.now() - start).toFixed(2), { calls, triangles } = r.info.render; r.info.autoReset = true;
        return { frame, calls, triangles, ms, n: m.n, fly: S.items.fly.length, bag: S.player.bag.length, loose: S.items.loose.filter((l) => l.hammer).length, ray: m.f.len, reps: m.show?.goods.heads.length, rings: m.art.burst?.wave.count, tier: S.engine.tier };
      }, [frame, last, lv]);
      console.log(JSON.stringify({ place, ...data })); last = frame;
      await g.page.evaluate(() => { for (const a of __vr.ui.wipeEl.getAnimations()) a.finish(); });
      await g.page.screenshot({ path: dir + '/' + place + '-' + i++ + '.png', timeout: 120000 });
    }
    await g.page.evaluate(() => hand.undo());
  }
  if (g.errors.length) throw Error(g.errors.join('\n'));
} finally { await g.close(); }
