// node tools/map/shots.mjs [图号正则]。同一副牌截入场机位和开门俯视图，警报整帧取 tools/scenes/heist 的站位。加 --top 只拍全景。
import { writeFileSync, mkdirSync } from 'node:fs';
import { openGame, BANKS } from '../bot-heist.mjs';
import { listPlans } from '../../src/game/layout.js';
import scenes from '../scenes/heist.js';
const match = new RegExp(process.argv[2] || ''), onlyTop = process.argv.includes('--top');
mkdirSync('../shots', { recursive: true });
const game = await openGame({ params: 'debug&fresh&q=high&noloop&norender', w: onlyTop ? 740 : 864, h: onlyTop ? 660 : 540 });
try {
  for (const place of BANKS) for (const map of listPlans(place)) if (match.test(map)) {
    const at = scenes.find((s) => s.id === 'bank.' + place + '.peak').arg.at;
    const { enter, top, frames, ms } = await game.page.evaluate(async ({ place, map, at, onlyTop }) => {
      const V = __vr, E = V.engine, t = performance.now(); V.finishHeist = V.finishEscape = () => {};
      await V.debug.start({ place, map, tier: 1, ch: 7, gear: 'max', seed: 5 });
      const ms = Math.round(performance.now() - t), S = V.cur, G = S.grid, P = S.player, C = S.camera, info = E.renderer.info, frames = [];
      if (S.run.hand.layout !== map) throw Error('进错了 ' + S.run.hand.layout);
      const hold = () => { P.inv = 1; P.hearts = 99; };
      const frame = (shot) => {
        info.autoReset = false; info.reset(); E.render(S.scene, C, 1 / 60); info.autoReset = true;
        frames.push([info.render.triangles, info.render.calls]); if (shot) return E.canvas.toDataURL('image/jpeg', .95).split(',')[1];
      };
      V.fast(4); const enter = onlyTop ? null : frame(true);
      const overview = () => {
        const look = E.look, fog = S.scene.fog; E.look = { ...look, dof: null }; S.scene.fog = null;
        C.fov = 31; C.position.set(0, Math.max(G.H, G.W / C.aspect) * 1.07 / Math.tan(C.fov * Math.PI / 360), -.001);
        C.up.set(0, 0, -1); C.lookAt(0, 0, 0); C.far = C.position.y + 40; C.updateProjectionMatrix();
        const shot = frame(true); E.look = look; S.scene.fog = fog; return shot;
      };
      if (onlyTop) { for (const id in S.api.rooms.names) S.api.rooms.open(id, 'bell'); V.fast(2, hold); return { enter, top: overview(), frames, ms }; }
      S.time = .05; V.fast(20, hold); for (const id in S.api.rooms.names) S.api.rooms.open(id, 'bell'); V.fast(3, hold);
      P.pos.x = G.X(map.endsWith('m') ? G.W - 1 - at[0] : at[0]); P.pos.z = G.Z(at[1]);
      for (let i = 0; i < 40; i++) S.cam.update(1 / 30); frame(false);
      const top = overview(); return { enter, top, frames, ms };
    }, { place, map, at, onlyTop });
    for (const [name, data] of Object.entries({ enter, top })) if (data) writeFileSync('../shots/' + map.replace(':', '-') + '-' + name + '.jpg', Buffer.from(data, 'base64'));
    console.log(JSON.stringify({ map, frames, ms }));
  }
  if (game.errors.length) throw Error([...new Set(game.errors)].slice(0, 3).join(' '));
} finally { await game.close(); }
