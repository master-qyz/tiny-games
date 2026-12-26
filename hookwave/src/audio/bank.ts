// 采样库：优先 Worker 合成，起不来就在主线程按 5 毫秒一片慢慢做。AudioBuffer 不属于任何 context，重建 context 后可直接复用。
import type { Gen, Sample } from './dsp/core';
import { INST, instIds, nearest, specOf, type InstId } from './dsp/specs';
import { impulse } from './dsp/beds';
import W from './render.worker?worker&inline';
export interface Buf { b: AudioBuffer; loop?: [number, number]; midi?: number }
export class Bank {
  readonly m = new Map<string, Buf>(); private asked = new Set<string>(); private w: Worker | null = null; private q: string[] = []; private cur: { id: string; g: Gen<Sample> } | null = null; private timer: ReturnType<typeof setTimeout> | null = null;
  private waits: { ids: string[]; f: () => void }[] = []; bytes = 0; /** 主线程退路里单片最长毫秒，供自检 */ worst = 0;
  constructor(worker = true) {
    if (!worker) return;
    try { this.w = new W(); this.w.onmessage = (e: MessageEvent) => { const d = e.data as { id: string; s: Sample }; this.put(d.id, d.s); }; this.w.onerror = (e) => { e.preventDefault?.(); this.fallback(); }; this.w.onmessageerror = () => this.fallback(); } catch { this.w = null; }
  }
  private fallback() { if (!this.w) return; this.w.terminate(); this.w = null; const left = [...this.asked].filter((x) => !this.m.has(x)); this.q = left; this.kick(); }
  private put(id: string, s: Sample) {
    if (!this.asked.has(id) || this.m.has(id)) return; // 已被驱逐，或插队造成的重复
    const b = new AudioBuffer({ numberOfChannels: s.ch.length, length: s.ch[0]!.length, sampleRate: s.sr }); s.ch.forEach((c, i) => b.copyToChannel(c as Float32Array<ArrayBuffer>, i));
    this.m.set(id, { b, loop: s.loop, midi: s.midi }); this.bytes += s.ch.length * s.ch[0]!.length * 4;
    for (let i = this.waits.length - 1; i >= 0; i--) { const w = this.waits[i]!; if (w.ids.every((x) => this.m.has(x))) { this.waits.splice(i, 1); w.f(); } }
  }
  /** 要这些采样；front 插到队首。支持 'inst:saw' 整件乐器 */
  want(ids: string[], front = false) {
    const all = ids.flatMap((x) => (x.startsWith('inst:') ? instIds(x.slice(5)) : [x])).filter((x) => !this.m.has(x) && (x.startsWith('ir@') || specOf(x))), fresh = front ? all : all.filter((x) => !this.asked.has(x)); if (!fresh.length) return;
    for (const x of fresh) this.asked.add(x);
    if (this.w) this.w.postMessage({ ids: fresh, front }); else { if (front) { this.q = [...fresh, ...this.q.filter((x) => !fresh.includes(x))]; } else this.q.push(...fresh); this.kick(); }
  }
  ready(ids: string[]): Promise<void> { const all = ids.flatMap((x) => (x.startsWith('inst:') ? instIds(x.slice(5)) : [x])).filter((x) => x.startsWith('ir@') || specOf(x)); this.want(all); if (all.every((x) => this.m.has(x))) return Promise.resolve(); return new Promise((f) => this.waits.push({ ids: all, f })); }
  has(ids: string[]) { return ids.every((x) => (x.startsWith('inst:') ? instIds(x.slice(5)) : [x]).every((y) => this.m.has(y))); }
  drop(ids: string[]) { for (const x of ids) { const b = this.m.get(x); this.asked.delete(x); if (b) { this.bytes -= b.b.length * b.b.numberOfChannels * 4; this.m.delete(x); } } }
  /** 只留名单里的乐器采样，其余清掉；单发很小，不管 */
  keep(ids: Set<string>) { for (const id of [...this.m.keys()]) { const i = id.indexOf(':'); if (i > 0 && !ids.has('inst:' + id.slice(0, i))) this.drop([id]); } }
  private kick() { if (this.timer === null) this.timer = setTimeout(() => this.slice(), 4); }
  private slice() {
    this.timer = null; const t0 = performance.now(); let last = t0;
    for (;;) {
      if (!this.cur) { const id = this.q.shift(); if (!id) return; if (this.m.has(id)) continue; const g = id.startsWith('ir@') ? impulse(Number(id.slice(3))) : specOf(id)?.(); if (!g) continue; this.cur = { id, g }; }
      const r = this.cur.g.next(), now = performance.now(); this.worst = Math.max(this.worst, now - last); last = now; if (r.done) { this.put(this.cur.id, r.value); this.cur = null; }
      if (now - t0 > 4) break;
    }
    this.kick();
  }
  /** 当场做完这些采样。会卡住，只给测试与工具用 */
  fill(ids: string[]) { for (const id of ids.flatMap((x) => (x.startsWith('inst:') ? instIds(x.slice(5)) : [x]))) { if (this.m.has(id)) continue; const g = id.startsWith('ir@') ? impulse(Number(id.slice(3))) : specOf(id)?.(); if (!g) continue; this.asked.add(id); for (;;) { const r = g.next(); if (r.done) { this.put(id, r.value); break; } } } }
  one(id: string): Buf | undefined { return this.m.get(id); }
  /** 乐器取样：最近的已就绪采样与变速比。偏离超过 9 个半音就宁可不响 */
  note(k: InstId, midi: number): { b: Buf; rate: number } | null {
    const n = nearest(k, midi); let b = this.m.get(`${k}:${n}`), at: number = n; if (!b) { let best = 99; for (const m of INST[k].midis as number[]) { const c = this.m.get(`${k}:${m}`), d = Math.abs(m - midi); if (c && d < best) { best = d; b = c; at = m; } } if (best > 9) return null; }
    return b ? { b, rate: Math.pow(2, (midi - at) / 12) } : null;
  }
  dispose() { this.w?.terminate(); this.w = null; if (this.timer) clearTimeout(this.timer); }
}
