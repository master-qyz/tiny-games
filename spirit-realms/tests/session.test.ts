/** 单机收场：存档写完才关后台线程，慢机器也不丢东西 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const made: Slow[] = [];
class Slow {
  onmessage: ((e: { data: unknown }) => void) | null = null; onerror: unknown = null; dead = false; got: string[] = [];
  constructor() { made.push(this); setTimeout(() => this.say({ t: 'ready' }), 5); }
  private say(data: unknown) { if (!this.dead) this.onmessage?.({ data }); }
  postMessage(m: { t: string }) { this.got.push(m.t); if (m.t === 'stop') setTimeout(() => { this.say({ t: 'save', save: { id: 'x' } }); this.say({ t: 'bye' }); }, 3000); }
  terminate() { this.dead = true; }
}
vi.mock('../src/client/net/sim.worker?worker&inline', () => ({ default: Slow }));
beforeEach(() => { made.length = 0; vi.useFakeTimers(); }); afterEach(() => { vi.useRealTimers(); });
describe('单机收场', () => {
  it('后台三秒才存完：等到存档和回话才关', async () => {
    const { openLocal } = await import('../src/client/net/session'), saved: unknown[] = [], p = openLocal(null, () => {}, s => saved.push(s));
    await vi.advanceTimersByTimeAsync(50); const s = await p, w = made[0]; s.close();
    await vi.advanceTimersByTimeAsync(2900); expect(w.dead).toBe(false); expect(saved).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(200); expect(saved).toHaveLength(1); expect(w.dead).toBe(true);
  });
  it('后台没了响应也不会一直挂着', async () => {
    const { openLocal } = await import('../src/client/net/session'), p = openLocal(null, () => {}, () => {});
    await vi.advanceTimersByTimeAsync(50); const s = await p, w = made[0]; w.postMessage = () => {}; s.close();
    await vi.advanceTimersByTimeAsync(14000); expect(w.dead).toBe(false); await vi.advanceTimersByTimeAsync(1100); expect(w.dead).toBe(true);
  });
});
