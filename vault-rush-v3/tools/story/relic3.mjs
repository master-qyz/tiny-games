// 最后六件老物件的剧本：点唱机、老发动机（中央银行）、钢琴、不倒翁（博物馆）、龙头、大白鹅（国库）。每段在 tools/bots/relic3.js 里。跑法：
//   node tools/bot-story.mjs relic3 --seeds=3 --v        全部
//   node tools/bot-story.mjs relic3-piano-chord --v      一段
const IDS = ['jukebox', 'engine', 'piano', 'tumbler', 'dragon', 'goose'], NAMES = [...IDS.map((id) => id + '-drawn'), ...IDS.flatMap((id) => [1, 2, 3].map((n) => `${id}-${n}`)), 'dragon-drop', 'jukebox-song', 'jukebox-dance', 'engine-oil', 'piano-chord', 'piano-door', 'tumbler-stop', 'tumbler-rock', 'dragon-tail', 'goose-bite', 'goose-crew'];
const HOME = { jukebox: 'central', engine: 'central', piano: 'museum', tumbler: 'museum', dragon: 'reserve', goose: 'reserve' };

/** 真打一单：先把它那间翻开（机器人不会去找人开门），后面机器人照常搬货、顺手带走它，保安、巡逻、钟都是真的 */
const RUN = IDS.map((id) => ({
  id: 'relic3-run-' + id, bots: ['bank', 'chase'],
  async run(c) {
    for (const s of c.seeds) {
      await c.page.evaluate(async ([id, place, seed]) => { await import('/tools/bots/relic3.js'); const S = await __relic3.openRelic(id, 3, { place, seed }), n = (globalThis.__n = { temper: 0, saved: 0, held: 0 }); S.bus.on('relic:temper', (e) => { n.temper++; if (e.saved) n.saved++; }); S.bus.on('relic:held', () => n.held++); const r = S.api.relic.room; if (r) S.api.rooms.open(r, 'test'); }, [id, HOME[id], 5 + (s - 1) * 17]);
      await c.go({ skill: 'normal', max: 110 }, (S) => S.api.relic.state === 'roof'); const r = await c.look((S) => ({ st: S.api.relic.state, ...__n, grabs: S.run.grabs, alarm: S.run.alarmBy, t: +S.t.toFixed(0), n: S.run.cargo.length })); c.ok(r.st === 'roof' || r.held > 0, `${id}#${s} ${r.st} ${r.t} 秒 脾气${r.temper} 救${r.saved} 被抓${r.grabs} 铃 ${r.alarm} 货 ${r.n}`);
    }
  },
}));

export default [...RUN, ...NAMES.map((name) => ({
  id: 'relic3-' + name,
  async run(c) {
    for (const s of c.seeds) { // 种子一换，房间、锁门、开门的人站的门都跟着变
      const seed = 5 + (s - 1) * 17, r = await c.page.evaluate(async ([name, seed]) => { const m = await import('/tools/bots/relic3.js'); return m.play3(name, { seed }); }, [name, seed]), { id, pass, bad, ok, ...rest } = r; void id; void ok;
      c.ok(pass, `${name} #${seed}${bad?.length ? ' × ' + bad.join('、') : ''}`); c.say(JSON.stringify(rest).slice(0, pass ? 700 : 2000));
    }
  },
}))];
