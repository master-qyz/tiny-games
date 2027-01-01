// 同牌跑两次。司机只用摇杆和按键，持盘先找敞着的货，放下后沿用原来的搬货和收工路线。
// 加 --shots 会在真打中间停下来拍照，逐帧打印含影子的绘制数。
import { openGame } from './bot-heist.mjs';
import { openScene } from './drive.mjs';
import street from './scenes/street.js';
const shots = process.argv.includes('--shots'), g = await openGame({ params: 'debug&fresh&noloop&norender&' + (shots ? 'q=high' : 'q=low'), w: 1080, h: 700 });
try {
  const page = g.page;
  const snap = async (name, frame, tower) => {
    await page.evaluate(() => { const e = __vr.engine, R = e.renderer.info; R.autoReset = false; R.reset(); e.shadowAge = Infinity; });
    const path = '../shots/' + name + '.png'; await g.shot(path);
    const costs = await page.evaluate(() => { const R = __vr.engine.renderer.info; R.autoReset = true; return [R.render.triangles, R.render.calls]; });
    console.log(path, frame, tower, ...costs);
  };
  for (const [place, ch] of [['corner', 1], ['savings', 2], ['central', 4]]) for (const on of [false, true]) {
    await page.evaluate(async ({ place, ch, on, shots }) => {
      const { Bot } = await import('/tools/bots/bank.js'), V = __vr;
      globalThis.baseSave ||= structuredClone(V.state.d);
      await V.debug.start({ save: structuredClone(baseSave), place, ch, seed: 1, tier: 1, first: false, gear: 'fair', kit: { items: on ? ['tray'] : [], lv: { tray: 1 } } });
      const S = V.cur, r = S.run, m = S.mods.list.find((o) => o.id === 'kit/tray'), p = S.player.pos;
      const deal = JSON.stringify(r.hand);
      if (on && globalThis.lastDeal !== deal) throw Error('两副牌不一样');
      globalThis.lastDeal = deal;
      class Driver extends Bot {
        step(dt) {
          this.park = false; const b = super.step(dt); b.tool = this.park;
          if (m.held && m.warn) { b.move.x = m.tx; b.move.y = -m.tz; b.run = true; }
          return b;
        }
        _think(b, dt) {
          if (!m.held) return super._think(b, dt);
          const n = m.list.length, last = S.time < 35 || m.blocked || S.alarm || S.van.ratio >= .94;
          if (m.fall) return;
          if (this.job && (this.done(this.job) || S.t > this.until)) { this.avoid.set(this.job.o, S.t + 15); this.job = null; }
          if (m.packed || n && m.short < Infinity || n >= 32 || last || this.back) {
            this.job = null; this.back = n > 0 && !m.blocked;
            if (this.back) { this.dock(b, { mag: .83 }); return; }
            if (last) { this.park = true; return; }
          }
          if (!this.job) {
            this.o.only = ['cash', 'gold', 'coin']; this.job = this.choose(); this.o.only = null; this.until = S.t + 6;
            if (!this.job) { if (n) this.back = true; else this.park = true; return; }
          }
          this.goto(b, this.job.x, this.job.z, { near: .12, mag: n ? .84 : 1, run: !n });
        }
      }
      const bot = new (on ? Driver : Bot)(S, {}), finish = V.finishHeist; let ended = false, i = 0, meters = 0, pic = 0;
      V.finishHeist = () => { ended = true; };
      globalThis.nextShot = () => {
        while (i < 260 * 30 && !ended) {
          const x = p.x, z = p.z, live = S.phase === 'play'; V.input.bot = bot.step(1 / 30); V.step(1 / 30); i++;
          if (live) meters += Math.hypot(p.x - x, p.z - z);
          if (shots && live && (!pic || on && [false, m.list.length >= 6, m.list.length >= 20, m.list.length >= 30, m.n.loaded >= 6, m.n.loaded >= 18][pic])) return { pic: ++pic, frame: i, tower: m?.list.length };
        }
        V.finishHeist = finish; V.input.bot = null;
        return { place, on, ended, exit: r.how, trophy: !!r.chase?.home, busted: r.busted, pieces: r.cargo.length, slots: S.van.full, money: r.cargo.reduce((a, c) => a + c.value, 0), sec: +(i / 30).toFixed(1), meters: +meters.toFixed(1), tray: m?.n };
      };
    }, { place, ch, on, shots });
    for (;;) {
      const r = await page.evaluate(() => nextShot()); if (!r.pic) { console.log(JSON.stringify(r)); break; }
      await snap(place + '-' + (on ? r.pic : 0), r.frame, r.tower || 0);
    }
  }
  if (shots) { await openScene(page, street.find((s) => s.id === 'street.3')); await snap('street', 0, 0); }
} finally { if (g.errors.length) console.log(g.errors.slice(0, 4)); await g.close(); }
