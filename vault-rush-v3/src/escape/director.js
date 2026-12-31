// 关卡编排：把段落翻译成具体的路障、坡道、钉刺、补给与提示。进场时一次排好，按 s 触发。
import { clamp } from '../core/util.js';
import { L } from '../i18n.js';
import { Ways } from './ways.js';
import { CROSS, BYWAY } from '../data/tune.js';
import { CHUNK, SECTION } from './routes.js';

// 各段车流倍率
const TRAFFIC = { start: 0.45, traffic: 1.15, chase: 0.6, works: 0, stalls: 0, rocks: 0, block: 0, heli: 0.5, narrow: 0.5, rush: 0.7, finale: 0 };
const BLOCKED = { works: 1, stalls: 1, rocks: 1, block: 1, finale: 1 };

export class Plan {
  /** @param g 场景（需要 track、R、run、rng、heat、vRef）。插件在 plan(sections) 里换进来的段落可以自带 make(plan, x) 摆东西，以及 traffic、police、blocked 三个数 */
  constructor(g, plan) {
    this.g = g; this.sections = plan.sections; this.total = plan.total; this.body = plan.body;
    this.items = []; this.i = 0; this.wait = []; this.pits = []; // pits：车流段落里临时封住的一小截 [从, 到]
    this._cross();
    g.big?.place(this); // 大场面先占一段路
    for (const x of this.sections) x.make ? x.make(this, x) : this['make_' + x.type]?.(x);
    g.beats.fill(this); // 空得太久的地方补一件
    g.ways = new Ways(g,this);
    this.items = this.items.filter((it) => it.kind !== 'crosser' || !this._pitted(it.s, 34)).sort((a, b) => a.s - b.s); // 路口旁边就是封路、坡道的不放横穿车
  }
  at(s) { const S = this.sections; for (let i = 0; i < S.length; i++) if (s < S[i].s1) return S[i]; return S[S.length - 1]; }
  traffic(s) { if (this.g.ways?.has(s) || s < 0 || s >= this.body - 60) return 0; const x = this.at(s); return x.traffic ?? TRAFFIC[x.type] ?? 0; }
  /** s 离某一截封住的路不到 m 米（或者就在里面） */
  _pitted(s, m) { for (let i = 0; i < this.pits.length; i += 2) if (s > this.pits[i] - m && s < this.pits[i + 1] + m) return true; return false; }
  blocked(s) { const x = s > 0 && this.at(s); if (x && (x.blocked ?? BLOCKED[x.type])) return true; for (let i = 0; i < this.pits.length; i += 2) if (s > this.pits[i] && s < this.pits[i + 1]) return true; return false; }
  police(s) { if(this.g.ways?.has(s) && !this.g.ways.easy) return BYWAY.cops[this.g.run.rank]; const x = this.at(clamp(s, 0, this.total)); return x.police ?? SECTION[x.type] ?? 0.5; }

  add(kind, s, x, o = {}) { this.items.push({ kind, s, x, ...o }); }
  warn(s, text, dir = 'up', lead) { this.add('warn', Math.max(1, s - (lead ?? this.g.vRef * 2.5)), 0, { text, dir, to: s }); }

  /** 路口：只在有横街的路线，避开施工与窄道 */
  _cross() {
    const { R, rng } = this.g; this.cross = new Set();
    if (R.edge === 'street') this.cross.add(0); // 开场从这条侧街冲出来
    if (!R.cross) return;
    for (let s = R.cross * 0.8; s < this.body - 80; s += R.cross * rng.range(0.8, 1.2)) {
      const ci = Math.round(s / CHUNK), t = this.at(ci * CHUNK + 20).type;
      if (t === 'narrow' || this.at(ci * CHUNK - 30).type === 'narrow' || this.at(ci * CHUNK + 70).type === 'narrow') continue;
      this.cross.add(ci);
      if (s > 260 && (t === 'traffic' || t === 'chase' || t === 'rush')) if (rng.chance((this.g.api?.parcel && !this.g.rookie ? CROSS.chance[this.g.run.rank] ?? .4 : .4) + this.g.heat * .25)) this.add('crosser', ci * CHUNK + 18, 0, { side: rng.chance(0.5) ? 1 : -1, lead: 1 });
    }
  }

  // ---------- 小组件 ----------
  /** 横排路障，留一个缺口 */
  line(s, gapX, gapW, kind = 'barricade') {
    const w = this.g.track.half(s), hw = this.g.obs.hw(kind);
    for (const d of [1, -1]) for (let x = gapX + d * (gapW / 2 + hw); (x * d) - hw < w - 0.3; x += d * (hw * 2 + 0.12)) this.add(kind, s + Math.abs(x - gapX) * 0.12, x);
  }
  taper(s, side, n = 6, depth = 1) { // 锥桶斜线，把人往 side 方向引
    const w = this.g.track.half(s);
    for (let i = 0; i < n; i++) this.add('cone', s + i * 3.2, -side * (w - 0.5 - (i / (n - 1)) * w * depth));
  }
  pick(kind, s, x) { this.add(kind, s, x); }
  gapSide(prev) { const r = this.g.rng; let x; do x = r.pick([-0.55, 0, 0.55]); while (x === prev); return x; }

  // ---------- 段落 ----------
  make_start(x) { this.pick('nitro', x.s0 + this.g.vRef * 4.4, this.g.R.oncoming ? 2.2 : 0); }
  make_chase(x) {
    const { rng, heat, track, vRef } = this.g, len = x.s1 - x.s0;
    // 中段一次钉刺带，末尾一个氮气瓶
    if (heat > 0.12) { const s = x.s0 + len * 0.62, sd = rng.chance(0.5) ? 1 : -1, w = track.half(s); this.add('spikes', s, sd * w * 0.5); this.warn(s, L('钉刺带', 'Spikes'), sd > 0 ? 'left' : 'right'); }
    if (heat > 0.55) { const s = x.s0 + len * 0.36, sd = rng.chance(0.5) ? 1 : -1; this.add('spikes', s, sd * track.half(s) * 0.5); this.warn(s, L('钉刺带', 'Spikes'), sd > 0 ? 'left' : 'right'); }
    this.pick('nitro', x.s1 - vRef * 0.6, rng.range(-0.5, 0.5) * track.half(x.s1));
  }
  make_works(x) {
    const { rng, heat, track, vRef } = this.g;
    const step = vRef * clamp(3.0 - heat * 0.55, 2.2, 3.0);
    let prev = null, i = rng.int(0, 1), s = x.s0 + vRef * 0.9;
    const seq = ['gap', 'ramp', 'slalom', 'barrels'];
    while (s < x.s1 - vRef * 0.8) {
      const w = track.half(s), kind = seq[i++ % seq.length], g = this.gapSide(prev), gx = g * w; prev = g;
      if (kind === 'gap') {
        const side = g < 0 ? 'left' : g > 0 ? 'right' : 'up';
        this.warn(s, L('施工路障', 'Road works'), side);
        this.add('arrow' + (g < 0 ? 'L' : 'R'), s - 6, g <= 0 ? w - 1.4 : -(w - 1.4));
        this.line(s, gx, 5.6 - heat * 0.7);
        s += step;
      } else if (kind === 'ramp') {
        const sd = g > 0 ? 1 : -1, rx = sd * w * 0.42;
        this.warn(s, L('坡道 飞跃！', 'Ramp! Jump!'), sd > 0 ? 'right' : 'left');
        this.add('ramp', s, rx); for (const e of [-2.5, 2.5]) for (let k = 0; k < 4; k++) this.add('cone', s - 16 + k * 4, rx + e);
        // 坡道后是一排混凝土墩；不想飞的可以从另一侧窄缝挤过去
        this.line(s + 13, -sd * (w - 2), 4.0, 'barrier'); this.line(s + 15.2, -sd * (w - 2), 4.0, 'barrier');
        this.pick('nitro', s + 24 + vRef * 0.55, rx);
        s += step + vRef * 0.9;
      } else if (kind === 'slalom') {
        const sd = g >= 0 ? 1 : -1, gapS = vRef * 1.05;
        this.warn(s, L('连续绕桩', 'Zigzag'), sd > 0 ? 'left' : 'right');
        for (let k = 0; k < 3; k++) { const side = k & 1 ? -sd : sd; for (let q = 0; q < 2; q++) this.add('barricade', s + k * gapS + q * 0.4, side * (w - 1.6 - q * 3.1)); this.add('cone', s + k * gapS - 1, side * (w - 6.6)); this.add('cone', s + k * gapS - 4, side * (w - 5.4)); }
        s += gapS * 2 + step;
      } else {
        this.warn(s, L('油桶堆', 'Oil drums'), 'up');
        for (let k = 0; k < 9; k++) this.add('barrel', s + rng.range(0, 26), rng.range(-1, 1) * (w - 0.8));
        this.pick('repair', s + 30, rng.range(-0.6, 0.6) * w);
        s += step * 0.9;
      }
    }
  }
  make_stalls(x) {
    const { rng, heat, track, vRef, R } = this.g, step = vRef * clamp(2.5 - heat * 0.4, 1.9, 2.5), box = R.edge === 'quay' ? 'cont' : null;
    let sd = rng.chance(0.5) ? 1 : -1, k = 0;
    for (let s = x.s0 + vRef; s < x.s1 - vRef * 0.6; s += step) {
      const w = track.half(s); k++;
      if (k % 4 === 0) { // 坡板飞跃
        this.warn(s, L('坡道 飞跃！', 'Ramp! Jump!'), sd > 0 ? 'right' : 'left'); this.add('ramp', s, sd * w * 0.42);
        this.line(s + 13, -sd * (w - 1.9), 3.8, box ? 'crate' : 'stall'); this.pick('nitro', s + 22 + vRef * 0.5, sd * w * 0.42); s += vRef * 0.8;
      } else {
        this.warn(s, box ? L('集装箱挡道', 'Containers') : L('货摊占道', 'Market stalls'), sd > 0 ? 'left' : 'right', vRef * 2);
        if (box) { this.add('cont', s, sd * (w - 1.5)); this.add('cont', s + 0.5, sd * (w - 4.15)); this.add('crate', s - 3.8, sd * (w - 6.2)); }
        else { for (let q = 0; q < 2; q++) this.add('stall', s + q * 0.7, sd * (w - 1.4 - q * 2.8), { yaw: rng.range(-0.3, 0.3) }); this.add('crate', s + 3, sd * (w - 5.6)); }
        for (let q = 0; q < 2; q++) if (rng.chance(0.6)) this.add('crate', s + vRef * 0.9 + q * 2, -sd * rng.range(0.35, 0.85) * w);
      }
      if (k === 3) this.pick('repair', s + vRef * 0.9, 0);
      sd = -sd;
    }
  }
  make_rocks(x) {
    const { rng, heat, track, vRef } = this.g, step = vRef * clamp(1.35 - heat * 0.3, 0.95, 1.35); let k = 0, last = 0;
    this.warn(x.s0 + vRef * 1.2, L('落石！', 'Falling rocks!'), 'up');
    for (let s = x.s0 + vRef; s < x.s1 - vRef * 0.6; s += step) {
      const w = track.half(s); let gx = rng.range(-0.7, 0.7) * w; if (Math.abs(gx - last) < 2) gx = -gx; last = gx; k++;
      this.add('fallrock', s, gx, { scale: rng.range(1.0, 1.5) });
      if (k % 2 === 0) this.add('rock', s + rng.range(3, 8), -Math.sign(gx || 1) * rng.range(0.55, 0.9) * w, { scale: rng.range(0.7, 1) });
      if (k === 4) this.pick('nitro', s + step * 0.5, -gx * 0.6);
    }
  }
  make_block(x) { this.roadblock((x.s0 + x.s1) / 2, this.g.rng.pick([-0.5, 0.5])); this.pick('repair', x.s1 + 20, 0); }
  roadblock(s, g) {
    const { heat, track, rng } = this.g, w = track.half(s), gx = g * w, gapW = 5.4 - heat * 0.6;
    this.warn(s, L('警方封路', 'Roadblock'), g < 0 ? 'left' : 'right', this.g.vRef * 3);
    for (const d of [1, -1]) for (let x = gx + d * (gapW / 2 + 2.3), k = 0; x * d < w - 1; x += d * 5, k++) this.add('copcar', s, x, { yaw: d * (Math.PI / 2) + rng.range(-0.2, 0.2) });
    for (const d of [1, -1]) for (let k = 0; k < 3; k++) this.add('cone', s - 12 + k * 4, gx + d * (gapW / 2 + 1.3 - k * 0.3));
    this.line(s - 7, gx, gapW + 1.6);
    if (heat > 0.8) this.add('spikes', s + this.g.vRef * 0.9, -g * w);
  }
  make_heli(x) { this.heliRange = [x.s0 + 10, x.s1 - 20]; this.pick('nitro', (x.s0 + x.s1) / 2, 0); }
  make_narrow(x) {
    const { rng, track, vRef, heat, rookie } = this.g;
    this.warn(x.s0 + 20, L('窄道', 'Narrow road'), 'up', vRef * 1.8);
    let k = 0;
    for (let s = x.s0 + vRef * 2; s < x.s1 - vRef; s += vRef * (1.9 - heat * 0.35)) { 
      const w = track.half(s), sd = k & 1 ? 1 : -1, what = rookie ? 0 : k % 4; k++; // 左一堆右一堆，中间夹一辆横着的车、一条钉刺带，不是从头到尾一个样
      if (what === 1) { this.pits.push(s - 10, s + 8); this.add('stay', s, sd * (w - 1.7), { t: rng.int(0, 5), yaw: sd * rng.range(0.35, 0.7), tag: 'jam' }); this.add('cone', s - 6, sd * (w - 1.2)); this.add('cone', s - 4.4, sd * (w - 2.4)); continue; }
      if (what === 3) { this.add('spikes', s, sd * w * 0.62); this.warn(s, L('钉刺带', 'Spikes'), sd > 0 ? 'left' : 'right'); continue; }
      this.add('barrel', s, sd * (w - 0.9)); this.add('barrel', s + 1.3, sd * (w - 1.8)); if (heat > 0.3) this.add('crate', s - 1.6, sd * (w - 0.9));
    }
    this.pick('nitro', x.s1 - 12, rng.range(-0.4, 0.4) * track.half(x.s1));
  }
  make_rush(x) {
    if (this.g.big?.x === x) return void this.pick('repair', x.s1 - this.g.vRef * 0.5, 0); // 这一段让给飞越封锁
    const { rng, heat, track, vRef } = this.g, len = x.s1 - x.s0;
    if (heat > 0.18) { const s = x.s0 + len * 0.5; this.pits.push(s - 16, s + 10); this.roadblock(s, rng.pick([-0.5, 0.5])); }
    else { const s = x.s0 + len * 0.45; this.pits.push(s - 12, s + 24); const sd = rng.chance(0.5) ? 1 : -1, w = track.half(s); this.warn(s, L('坡道 飞跃！', 'Ramp! Jump!'), sd > 0 ? 'right' : 'left'); this.add('ramp', s, sd * w * 0.42); this.line(s + 13, -sd * (w - 2.2), 4.4, 'barrier'); this.pick('nitro', s + 22 + vRef * 0.5, sd * w * 0.42); }
    this.pick('repair', x.s1 - vRef * 0.5, rng.range(-0.5, 0.5) * track.half(x.s1));
  }

  /** 触发视野内的内容 */
  update() {
    const g = this.g, front = g.van.s + 270;
    // 障碍进入视野就生成；横穿车交给车流去占路口；提示要等到合适的时机，先挪进等待区
    while (this.i < this.items.length && this.items[this.i].s < front) {
      const it = this.items[this.i++];
      it.kind === 'warn' ? this.wait.push(it) : it.kind === 'crosser' ? g.traffic.reserve(it) : it.kind === 'stay' ? g.traffic.stage(it) : g.obs.spawn(it);
    }
    const W = this.wait;
    for (let i = W.length - 1; i >= 0; i--) {
      const it = W[i];
      if (g.van.s >= it.s) { W.splice(i, 1); g.warn(it.text, it.dir, 2.1, (it.to - g.van.s) / Math.max(14, g.van.v)); }
    }
  }
}
