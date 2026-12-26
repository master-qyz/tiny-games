// 云端副本：抄过去、拉回来、两处都写过、撕掉、没有确切答案时绝不乱写
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newSave } from '../src/sim/progress/index';
import type { Save } from '../src/sim/progress/api';
type Body = Record<string, unknown>;
const lib = new Map<string, Body>(); let writes = 0, cached = false, down = false;
const snap = (id: string) => ({ id, exists: lib.has(id), data: () => lib.get(id), metadata: { fromCache: cached } });
const guard = () => { if (down) throw { code: 'unavailable' }; };
const db = { collection: (p: string) => { expect(p).toBe('data/users/u_me'); return { get: async () => { guard(); return { docs: cached ? [] : [...lib.keys()].map(snap), metadata: { fromCache: cached } }; }, doc: (id: string) => ({ get: async () => { guard(); return snap(id); }, set: async (d: Body) => { guard(); writes++; lib.set(id, structuredClone(d)); }, delete: async () => { guard(); lib.delete(id); } }) }; } };
const claude = { use: async (n: string) => (n === 'db' ? db : n === 'user' ? { id: async () => 'u_me' } : null) };
/** 一台新设备：模块级的内存存储从空白开始 */
const device = async (playing: () => number | null = () => null) => { vi.resetModules(); const saves = await import('../src/game/saves'), { Cloud } = await import('../src/game/cloud'); return { saves, open: async () => { const c = new Cloud(playing); await c.ready; await settle(); return c; } }; };
const settle = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };
const book = (coin: number, playtime: number): Save => { const s = newSave(7) as Save; s.coin = coin; s.playtime = playtime; return s; };
const tickOn = (ms: number) => vi.setSystemTime(Date.now() + ms);
beforeEach(() => { vi.useFakeTimers({ now: 1.8e12 }); lib.clear(); writes = 0; cached = down = false; (globalThis as { claude?: unknown }).claude = claude; });
afterEach(() => { vi.useRealTimers(); delete (globalThis as { claude?: unknown }).claude; });

describe('云端副本', () => {
  it('没有宿主就安静地不存在', async () => { delete (globalThis as { claude?: unknown }).claude; const d = await device(), c = await d.open(); expect(c.state).toBe('off'); expect(c.note).toBeNull(); c.touch(1, true); c.drop(1); await settle(); expect(writes).toBe(0); });
  it('旧的本机存档头一回打开就抄过去，再打开不重抄', async () => { const d = await device(); d.saves.store(2).write(book(321, 60)); await d.open(); expect([...lib.keys()]).toEqual(['slot2']); expect(writes).toBe(1); await d.open(); expect(writes).toBe(1); });
  it('换台设备原样拉回来，且不往回写', async () => { const a = await device(); a.saves.store(1).write(book(777, 90)); await a.open(); const n = writes, b = await device(), c = await b.open(); expect(b.saves.store(1).load()!.save.coin).toBe(777); expect(c.state).toBe('ok'); expect(writes).toBe(n); });
  it('只有云端更新过，标题画面就换成新的；正在玩的那册不许动', async () => {
    const a = await device(); a.saves.store(1).write(book(1, 10)); const ca = await a.open(); const b = await device(); await b.open(); tickOn(5000); b.saves.store(1).write(book(2, 20)); await b.open(); expect(await a.open().then(() => a.saves.store(1).load()!.save.coin)).toBe(2); void ca;
    tickOn(5000); b.saves.store(1).write(book(3, 30)); await b.open(); vi.resetModules(); const c = await device(() => 1); c.saves.store(1).write(book(9, 5)); await c.open(); expect(c.saves.store(1).load()!.save.coin).toBe(9); expect(c.saves.store(2).load()!.save.coin).toBe(3);
  });
  it('两处都写过：玩得久的留在原处，另一份进空册，谁也不丢', async () => {
    const a = await device(); a.saves.store(1).write(book(1, 10)); await a.open(); const b = await device(); await b.open(); tickOn(4000); b.saves.store(1).write(book(50, 500)); await b.open(); tickOn(4000); a.saves.store(1).write(book(60, 100)); await a.open();
    const coins = [1, 2, 3].map((n) => a.saves.store(n).load()?.save.coin); expect(coins).toEqual([50, 60, undefined]); expect(lib.has('slot2')).toBe(true);
  });
  it('没有空册时另一份留在云端旧档里', async () => { const a = await device(); for (const n of [1, 2, 3]) a.saves.store(n).write(book(n, 10)); await a.open(); const b = await device(); await b.open(); tickOn(4000); b.saves.store(1).write(book(50, 500)); await b.open(); tickOn(4000); a.saves.store(1).write(book(60, 100)); await a.open(); expect(a.saves.store(1).load()!.save.coin).toBe(50); expect(a.saves.store(1).importText(lib.get('old1')!.text as string).coin).toBe(60); });
  it('玩到一半别的设备写过：先对账，两份都在', async () => { const a = await device(() => 1); a.saves.store(1).write(book(1, 10)); const c = await a.open(); const b = await device(); await b.open(); tickOn(4000); b.saves.store(1).write(book(50, 500)); await b.open(); tickOn(4000); a.saves.store(1).write(book(60, 100)); c.touch(1, true); await settle(); await settle(); expect(a.saves.store(1).load()!.save.coin).toBe(60); expect(a.saves.store(2).load()!.save.coin).toBe(50); expect(a.saves.store(1).importText(lib.get('slot1')!.text as string).coin).toBe(60); });
  it('撕掉一册，云端也撕，别处不会再冒出来', async () => { const a = await device(); a.saves.store(1).write(book(1, 10)); const c = await a.open(); a.saves.store(1).clear(); c.drop(1); await settle(); expect(lib.size).toBe(0); await a.open(); expect(a.saves.store(1).load()).toBeNull(); });
  it('没拿到确切答案，一个字也不往云端写', async () => { const a = await device(); a.saves.store(1).write(book(1, 10)); cached = true; const c = await a.open(); expect(c.state).toBe('bad'); c.touch(1, true); await settle(); expect(writes).toBe(0); cached = false; await vi.advanceTimersByTimeAsync(61e3); await settle(); expect(c.state).toBe('ok'); expect(writes).toBe(1); });
  it('断线后自己补上；平时隔一阵才抄一次', async () => { const a = await device(() => 1); a.saves.store(1).write(book(1, 10)); const c = await a.open(); const n = writes; for (let i = 0; i < 5; i++) { tickOn(2000); a.saves.store(1).write(book(i, 20 + i)); c.touch(1); } await settle(); expect(writes).toBe(n); await vi.advanceTimersByTimeAsync(50e3); await settle(); expect(writes).toBe(n + 1); down = true; tickOn(1000); a.saves.store(1).write(book(99, 40)); c.touch(1, true); await settle(); expect(c.state).toBe('bad'); down = false; await vi.advanceTimersByTimeAsync(61e3); await settle(); expect(a.saves.store(1).importText(lib.get('slot1')!.text as string).coin).toBe(99); });
});
