// 第二套老物件的剧本：理发转椅（储蓄银行）、金鱼缸、蜡像（珠宝交易行）。每段在 tools/bots/relic2.js 里。跑法：
//   node tools/bot-story.mjs relic2 --seeds=3 --v        全部
//   node tools/bot-story.mjs relic2-chair-fling --v      一段
const NAMES = ['chair-1', 'chair-2', 'chair-3', 'chair-sway', 'chair-fling', 'chair-clock', 'chair-park', 'fish-1', 'fish-2', 'fish-3', 'fish-drop', 'fish-spill', 'fish-patrol', 'wax-1', 'wax-2', 'wax-3', 'wax-hug', 'wax-bait', 'wax-patrol'];

export default NAMES.map((name) => ({
  id: 'relic2-' + name,
  async run(c) {
    for (const s of c.seeds) { // 种子一换，房间、锁门、店主站的门都跟着变
      const seed = 5 + (s - 1) * 17, r = await c.page.evaluate(async ([name, seed]) => { const m = await import('/tools/bots/relic2.js'); return m.play2(name, { seed }); }, [name, seed]), { id, pass, bad, ok, ...rest } = r; void id; void ok;
      c.ok(pass, `${name} #${seed}${bad?.length ? ' × ' + bad.join('、') : ''}`); c.say(JSON.stringify(rest).slice(0, pass ? 700 : 2000));
    }
  },
}));
