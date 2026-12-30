// node tools/kit/hammer-shots.mjs [corner,savings,jewel,central]。同一机位先拍不带锤的整帧，再按键连拍。
// 手脚沿用剧本里的 Hand。只摆起点，保留原钟、巡逻、伙计、摄像头和碰撞。
import { openGame, BANKS } from '../bot-heist.mjs';
const g = await openGame({ params: 'debug&fresh&q=high&noloop', w: 960, h: 600 });
try {
  for (const place of (process.argv[2] || 'corner,savings,jewel,central').split(',')) {
    const lv = place === 'central' ? 3 : place === 'savings' ? 2 : 1;
    for (const armed of [false, true]) {
      await g.page.evaluate(async (opt) => {
        const { Hand } = await import('/tools/bots/kit.js'); __vr.state.d.seen['kit.hammer'] = 1; await __vr.debug.start(opt);
        const T = globalThis.hand = new Hand(), S = __vr.cur;
        T.sec(10, {}, () => S.phase === 'play');
        if (opt.place === 'corner') { const c = S.level.cracks.b; T.at(c.x, c.z - 2.05, 0); }
        if (opt.place === 'savings') { const b = S.level.boxes[0]; T.at(b.x + Math.sin(b.yaw) * 1.6, b.z + Math.cos(b.yaw) * 1.6, b.yaw + Math.PI); }
        if (opt.place === 'jewel') { const c = S.level.cases[2]; T.at(c.x, c.z - 2, 0); }
        if (opt.place === 'central') { const c = S.level.cracks.a; T.at(c.x, c.z + 1.45, Math.PI); }
        T.sec(1); if (opt.place === 'corner') T.sec(.18, { move: { x: 0, y: -1 } });
      }, { place, gear: 'fair', ch: BANKS.indexOf(place) + 1, tier: 1, seed: 5, kit: { items: armed ? ['hammer'] : [], lv: { hammer: lv } } });
      for (const frame of armed ? ['1-drag','2-aim','3-hit','4-pop', ...(['jewel','savings'].includes(place) ? ['5-row'] : [])] : ['0-base']) {
        await g.page.evaluate(([frame, lv]) => {
          if (frame === '2-aim') hand.sec(lv === 3 ? 1.34 : .56, { tool: true });
          if (frame === '3-hit') { hand.step(); hand.sec(.22); }
          if (frame === '4-pop') hand.sec(.23);
          if (frame === '5-row') hand.sec(.58);
          const r = __vr.engine.renderer; r.info.autoReset = false; r.info.reset();
        }, [frame, lv]);
        await g.shot('../shots/' + place + '-' + frame + '.png');
        const info = await g.page.evaluate(() => {
          const S = __vr.cur, r = S.engine.renderer, { calls, triangles } = r.info.render; r.info.autoReset = true;
          return { triangles, calls, n: hand.plug('kit/hammer')?.n, fly: S.items.fly.length, time: S.time.toFixed(1), phase: S.phase, row: S.items.loose.filter((l) => l.hammer).map((l) => [+l.x.toFixed(2), +l.z.toFixed(2)]) };
        });
        console.log(place, frame, JSON.stringify(info));
      }
      // 信用社和储蓄行这一锤会揭房。对照同一位置、同一时刻的揭房过程，把本来就有的房内陈设单独量出来。
      if (!armed && ['corner','savings'].includes(place)) console.log(place, 'open-room', JSON.stringify(await g.page.evaluate(() => {
        const S = __vr.cur, r = S.engine.renderer, a = [];
        hand.step({}, 22); S.api.rooms.crack('b');
        for (const n of [1, 7, 17]) {
          hand.step({}, n); r.info.autoReset = false; r.info.reset(); S.engine.render(S.scene, S.camera, .016);
          const { calls, triangles } = r.info.render; r.info.autoReset = true; a.push({ calls, triangles, time: S.time.toFixed(1) });
        }
        return a;
      })));
      await g.page.evaluate(() => hand.undo());
    }
  }
  if (g.errors.length) throw Error(g.errors.join('\n'));
} finally { await g.close(); }
