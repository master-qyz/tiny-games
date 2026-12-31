// 点灯那晚的账：只听事件、只数数，不碰画面（tools/tally.test.mjs 直接在 node 里拿假场景测）。每一项是什么意思见 data/lamps.js 文件头。
import { LOOT } from '../../data/loot.js';
import { pieces } from '../../game/price.js';

const BIG = new Set(['push', 'winch']); // “大件”
/** 场景 S 的一本账。tick 每帧叫一次；read() 随时读得到“现在开走算多少” */
export class Count {
  constructor(S) {
    this.S = S; this.t = 0; this.pre3 = 0; this.big3 = 0; this.seen = 0; this.stack = 0; this.cur = 0; this.tower = null; this.butler = 0; this.woke = false; this.cape = 0; this.side = new WeakSet(); this.stopped = new Set(); this.jam = new Set(); this.lift = new Set(); const on = (e, f) => S.bus.on(e, f);
    on('noise', (n) => { if (n.kind === 'spotted') this.seen++; if (n.kind === 'bell' || n.lv < 3) return; this.big3++; if (!S.alarm) this.pre3++; }); // 铃声不算自己弄出来的响
    on('tower:start', () => { this.tower = { bars: new Set(), peak: 0, got: 0, bad: false }; }); on('tower:drop', () => { if (this.tower) this.tower.bad = true; this.cur = 0; });
    on('loaded', (c) => { const w = this.tower; if (!w || w.bad || c.type !== 'gold' || !w.bars.has(c.item)) return; w.bars.delete(c.item); w.got += c.n || 1; this.stack = Math.max(this.stack, Math.min(w.got, w.peak)); });
    on('guard:down', (e) => { if (e?.how === 'cape') this.cape++; }); // 冲着红布扑过来摔的也是扑空：那晚带的就是它
    on('butler:saw', (e) => { this.butler = Math.max(this.butler + 1, e?.n || 0); }); on('boss:woke', () => { this.woke = true; });
    on('mint:stopped', (e) => this.stopped.add(e?.roll ?? this.stopped.size)); on('press:jam', (e) => this.jam.add(e?.roll)); on('port:lifted', (e) => this.lift.add(e?.no ?? this.lift.size));
  }
  tick(dt) {
    const S = this.S; this.t += dt; const h = S.player.held, w = this.tower;
    if (h?.kind === 'stack' && w && !w.bad) { if (h.bars.length !== this.cur) { this.cur = h.bars.length; w.peak = Math.max(w.peak, this.cur); for (const b of h.bars) w.bars.add(b.it); } } else this.cur = 0;
    const X = S.api.chase?.exits; if (X) for (const id in X) { const e = X[id]; if (!e.win || !e.open) continue; for (const p of S.heavy.list) if (!p.loaded && p.it) { const dx = p.x - e.x, dz = p.z - e.z; if (Math.abs(dx * e.nx + dz * e.nz) < .6 && Math.abs(dx * e.tx + dz * e.tz) < e.w / 2 + .3) this.side.add(p.it); } } // 推过了侧窗的大件，记在那一件身上
  }
  /** 现在开走，各项是多少 */
  read() {
    const S = this.S, run = S.run, load = run.cargo, big = load.filter((c) => BIG.has(LOOT[c.type]?.carry)), n = (type) => load.reduce((a, c) => a + (c.type === type ? c.n || 1 : 0), 0), T = S.api.tiger, H = S.api.host;
    return {
      hoops: run.hoops, stack: this.stack, dodges: (run.dodges || 0) + this.cape, leave: +this.t.toFixed(2), pre3: this.pre3, big3: this.big3, seen: this.seen, jack: n('trophy'), swap: run.decoy || 0,
      pcs: Math.round(pieces(load) * 100) / 100, rich: run.par ? load.reduce((a, c) => a + c.value, 0) * run.mult / run.par : 0, bigs: big.length, side: big.filter((c) => this.side.has(c.item)).length, crewPcs: Object.values(run.crewN || {}).reduce((a, v) => a + v, 0),
      ...(T && { fed: T.fed(), tokens: n('token') }), ...(H && { nest5: n('nest5'), asleep: H.asleep() && !this.woke ? 1 : 0, butler: this.butler }), stops: [...this.stopped].filter((r) => !this.jam.has(r)).length, crates: run.port?.crates ?? this.lift.size,
    };
  }
}
