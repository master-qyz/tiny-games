// 只记本次打开。每条 28 字节，短场景和换档前的半截也收好。只有点开记录页才展开成对象。
import { PACE } from '../data/tune/quality.js';
const WIDTH = 14, MB = 1048576, scene = { street: 0, heist: 1, escape: 2 };
export class FrameLog {
  constructor() {
    this.data = new Uint16Array(WIDTH * PACE.history); this.n = 0; this.elapsed = this.lap = this.badgeT = 0; this.kind = -1; this.clear();
  }
  clear() { this.seconds = this.frames = this.slow = this.cpu = this.calls = this.tris = 0; }
  enter(name) {
    this.flush(); this.kind = scene[name]; if (name === 'heist' || (name === 'escape' && !this.lap)) this.lap++;
    this.last = null;
  }
  frame(dt, cpu, e, audio) {
    if (!(dt > 0) || this.kind < 0) return;
    if (this.frames && (e.level !== this.level || e.fastPath !== this.pad)) this.flush();
    const r = e.renderer.info.render; this.level = e.level; this.pad = e.fastPath;
    this.seconds += dt; this.elapsed += dt; this.frames++; this.slow = Math.max(this.slow, dt); this.cpu += cpu; this.calls += r.calls; this.tris += r.triangles;
    if (this.seconds >= PACE.sample) this.flush(e, audio);
    else { this.engine = e; this.audio = audio; }
  }
  flush(e = this.engine, audio = this.audio) {
    if (!this.frames) return;
    const i = this.n++ % PACE.history * WIDTH, a = this.data, m = e.memory, n = this.frames;
    a[i] = this.lap || 1; a[i+1] = this.kind; a[i+2] = this.level; a[i+3] = Math.round(this.seconds * 100);
    a[i+4] = n; a[i+5] = Math.round(10 / this.slow); a[i+6] = Math.round(this.cpu * 10 / n); a[i+7] = Math.round(this.calls / n);
    a[i+8] = Math.round(this.tris / n / 16); a[i+9] = Math.round(10 * m.tex / MB); a[i+10] = Math.round(10 * (m.vertex + m.index + m.rb) / MB);
    a[i+11] = +audio?.nodes || 0; a[i+12] = Number(this.last != null && this.last > this.level) | (this.pad ? 2 : 0); a[i+13] = e.limit;
    this.last = this.level; this.clear();
  }
  read() {
    this.flush(); const out = [], a = this.data;
    for (let j = Math.max(0, this.n - PACE.history); j < this.n; j++) {
      const i = j % PACE.history * WIDTH, sec = a[i+3] / 100 || .01;
      out.push({ lap: a[i], kind: a[i+1], level: a[i+2], sec, fps: a[i+4] / sec, n: a[i+4], low: a[i+5] / 10, cpu: a[i+6] / 10, calls: a[i+7], tris: a[i+8] * 16, tex: a[i+9] / 10, buf: a[i+10] / 10, audio: a[i+11], down: a[i+12] & 1, pad: !!(a[i+12] & 2), cap: a[i+13] });
    }
    return out;
  }
}

// 按屏幕回调的时间戳排下一帧。允许小抖动，真正错过一帧就重新计时，不补画。
export function nextFrame(t, due, hz) {
  // 120 Hz 错过一拍后，从本次回调重新排。不能为了追钟让下一帧只隔 8 毫秒。
  if (hz === PACE.cap) {
    if (due && t < due - PACE.gate) return 0;
    return (due && t - due < PACE.gate ? due : t) + 1000 / hz;
  }
  if (due && t < due - PACE.margin) return 0;
  const gap = 1000 / hz; return (due && t - due < gap - PACE.margin ? due : t) + gap;
}

// 相邻两个显示时间戳的中点，最多欠半拍。长短帧相间时匀速，恢复后还清欠时，逻辑时钟不漂移。
export function frameTime(clock, dt, reset) {
  const gap = 1 / PACE.cap, carry = reset || dt >= PACE.spike / 1000 ? 0 : Math.min(PACE.lag, Math.max(0, (dt - gap) / 2));
  const step = dt + (reset ? 0 : clock.lag || 0) - carry; clock.lag = carry;
  return step;
}
