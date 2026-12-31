// 用 bot-heist 的同一台司机逐套实跑。node tools/map/play.mjs 'corner|savings' [次数] [起点]
import { openGame, playHeist, BANKS } from '../bot-heist.mjs';
import { listPlans } from '../../src/game/layout.js';
const match = new RegExp(process.argv[2] || ''), n = +(process.argv[3] || 6), from = +(process.argv[4] || 0);
const g = await openGame({ params: 'debug&fresh&q=low&noloop&norender', w: 640, h: 400 });
try {
  for (const id of BANKS) for (const map of listPlans(id)) if (match.test(map)) {
    for (let i = from; i < n + from; i++) {
      const seed = 5 + i * 17, r = await playHeist(g.page, id, { map, seed });
      const key = await g.page.evaluate(() => __vr.cur.run.hand.layout);
      if (map !== key) throw Error(map + ' 进了 ' + key);
      const { value, secs, ended, busted, stuck, idle, trophy, how, ms } = r;
      console.log(JSON.stringify({ map, seed, value, secs, ended, busted, stuck, idle, trophy, how, ms }));
    }
  }
  if (g.errors.length) throw Error([...new Set(g.errors)].slice(0, 3).join(' '));
} finally { await g.close(); }
