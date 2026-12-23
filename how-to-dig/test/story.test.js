import test from 'node:test'; import assert from 'node:assert/strict';
import { makeWorld, Human, run } from './helper.js';
import { F, CHAPTERS } from '../public/shared/constants.js';
import { BOT_ID } from '../public/shared/sim.js';

const hookRun = (seed, humans, bot) => {
  const w = makeWorld({ seed }); const H = []; for (let i = 0; i < humans; i++) H.push(new Human(w, i + 1, '人' + i));
  if (bot) w.addPlayer(BOT_ID, { name: '学徒小铲', bot: true });
  run(w, 2, () => { H.forEach((h) => h.step()); });
  w.team.ch = 4; w.team.earned = 9000; w.team.up.drill = 3; w.enterHook();
  const hk = w.t.hook; H.forEach((h, i) => h.tp(hk.x + 7, hk.z + i * 4 - 2));
  let warn = 0;
  const done = run(w, 420, (s) => {
    H.forEach((h, i) => {
      h.tg = null; h.f = 0;
      if (w.phase !== 'hook') { h.stop(); return h.step(); }
      if (!w.hook.on) { // 绕着钩子刨
        const a = s * 0.5 + i * 3, x = hk.x + Math.cos(a) * (1 + (s * 0.7) % 4.4), z = hk.z + Math.sin(a) * (1 + (s * 0.7) % 4.4), d = h.face(x, z); if (d < 5) h.stop(); h.b = [x, w.t.height(x, z) - 0.1, z]; h.f = F.DIG;
      } else { // 挂绳往外拽，瞪眼就松手
        const d = Math.hypot(h.v.x - hk.x, h.v.z - hk.z); if (w.hook.warn > 0) { warn++; h.stop(); } else { h.tg = ['h', 0]; h.f = F.DIG; if (d < 12) h.face(hk.x, hk.z, -1); else { h.face(hk.x, hk.z, 0); h.th = 1; } } h.b = null;
      }
      h.step();
    });
    return w.team.ch < 5;
  });
  return { w, done, warn, H };
};

for (const [name, seed, n, bot] of [['单人 + 小铲', 5, 1, true], ['三人', 77, 3, false]]) test(`拔钩子 → 结局 → 无尽模式（${name}）`, () => {
  const { w, done, warn } = hookRun(seed, n, bot);
  assert.ok(done, `420 秒内应进入第五章，停在 reveal=${w.hook.reveal} pulls=${w.hook.pulls} phase=${w.phase}`);
  assert.equal(w.count('tug'), 1); assert.equal(w.count('hookpull'), 2); assert.equal(w.count('finale'), 1); assert.ok(warn > 0);
  const f = w.log.find((e) => e.n === 'finale').d; assert.equal(f.stats.rows.length >= n, true);
  assert.equal(w.team.ch, CHAPTERS.length - 1); run(w, 90); assert.equal(w.phase === 'hook', false); assert.ok(w.buried.length > 0, '无尽模式还要有东西挖');
});

test('存档 → 读档：钱、升级、章节都在', () => {
  const w = makeWorld({ seed: 5 }); new Human(w); w.team.ch = 3; w.team.money = 777; w.team.earned = 4000; w.team.up.drill = 2; run(w, 1);
  const s = JSON.parse(JSON.stringify(w.save())), w2 = makeWorld({ seed: s.seed, save: s }); new Human(w2); run(w2, 1);
  assert.equal(w2.team.ch, 3); assert.equal(w2.team.money, 777); assert.equal(w2.team.up.drill, 2);
});
