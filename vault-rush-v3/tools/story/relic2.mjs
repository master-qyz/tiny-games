// 第二套老物件的剧本：理发转椅（储蓄银行）、金鱼缸、蜡像（珠宝交易行）。每段在 tools/bots/relic2.js 里。跑法：
//   node tools/bot-story.mjs relic2 --seeds=3 --v        全部
//   node tools/bot-story.mjs relic2-chair-fling --v      一段
const NAMES = ['chair-drawn', 'fish-drawn', 'wax-drawn', 'chair-1', 'chair-2', 'chair-3', 'chair-sway', 'chair-fling', 'chair-clock', 'chair-park', 'fish-1', 'fish-2', 'fish-3', 'fish-drop', 'fish-spill', 'fish-patrol', 'wax-1', 'wax-2', 'wax-3', 'wax-hug', 'wax-bait', 'wax-patrol'];

/** 真打一单：先把它那间翻开（机器人不会去找店主），后面机器人照常搬货、顺手带走它，保安、巡逻、钟都是真的 */
const RUN = {
  id: 'relic2-run', bots: ['bank', 'chase'],
  async run(c) {
    const out = []; for (const [id, place] of [['chair', 'savings'], ['fish', 'jewel'], ['wax', 'jewel']]) for (const s of c.seeds) {
      await c.page.evaluate(async ([id, place, seed]) => { await import('/tools/bots/relic2.js'); const S = await __relic2.openRelic(id, 3, { place, seed }), n = (globalThis.__n = { temper: 0, saved: 0, slip: 0, held: 0 }); S.bus.on('relic:temper', (e) => { n.temper++; if (e.saved) n.saved++; if (e.slip) n.slip++; }); S.bus.on('relic:held', () => n.held++); if (S.api.relic.room) S.api.rooms.open(S.api.relic.room, 'walk'); }, [id, place, 40 + s * 13]);
      await c.go({ skill: 'normal', max: 110 }, (S) => S.api.relic.state === 'roof' && S.alarm); const r = await c.look((S) => ({ st: S.api.relic.state, ...__n, grabs: S.run.grabs, alarm: S.run.alarmBy, n: S.run.cargo.length })); out.push(`${id}#${s} ${r.st} 脾气${r.temper} 救${r.saved} 被抓${r.grabs} 装了${r.n}件`); c.ok(r.held > 0, `${id} ${place} #${s} 拿到手了`); c.ok(r.st === 'roof', `${id} ${place} #${s} 绑上了车顶`);
    } for (const x of out) c.say(x);
  },
};

export default [RUN, ...NAMES.map((name) => ({
  id: 'relic2-' + name,
  async run(c) {
    for (const s of c.seeds) { // 种子一换，房间、锁门、店主站的门都跟着变
      const seed = 5 + (s - 1) * 17, r = await c.page.evaluate(async ([name, seed]) => { const m = await import('/tools/bots/relic2.js'); return m.play2(name, { seed }); }, [name, seed]), { id, pass, bad, ok, ...rest } = r; void id; void ok;
      c.ok(pass, `${name} #${seed}${bad?.length ? ' × ' + bad.join('、') : ''}`); c.say(JSON.stringify(rest).slice(0, pass ? 700 : 2000));
    }
  },
}))];
