import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Graph } from '../src/client/audio/graph';
import { THEMES } from '../src/client/audio/themes';
import { BattleCue } from '../src/client/audio/music';
import { Tracks } from '../src/client/audio/tracks';
import loops from '../src/client/audio/loops.json';

const dir = join(__dirname, '../src/client/assets/music');
const settle = () => new Promise<void>(resolve => setImmediate(resolve));
function player() {
  const sources: { start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; onended?: () => void }[] = [];
  const node = { connect: (to: unknown) => to, disconnect() {} };
  const c = {
    currentTime: 0, decodeAudioData: vi.fn(async () => ({ duration: 100 })),
    createBufferSource() { const source = { ...node, start: vi.fn(), stop: vi.fn() }; sources.push(source); return source; },
    createGain: () => ({ ...node, gain: { value: 1, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {} } }),
  };
  const fetch = vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) }));
  vi.stubGlobal('fetch', fetch);
  const tracks = new Tracks({ c } as unknown as Graph), ready = vi.fn();
  return { sources, c, fetch, ready, play: (id: string | null) => tracks.play(id, 2, ready) };
}

describe('录制配乐', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('14 首与主题一一对应，循环点以采样为界', () => {
    const ids = THEMES.map(t => t.id).sort();
    expect(ids).toHaveLength(14); expect(Object.keys(loops).sort()).toEqual(ids);
    expect(readdirSync(dir).filter(f => f.endsWith('.m4a')).sort()).toEqual(ids.map(id => id + '.m4a'));
    for (const [id, { loopStart, loopEnd }] of Object.entries(loops)) {
      const file = readFileSync(join(dir, id + '.m4a')), mdhd = file.indexOf('mdhd');
      expect(file.length).toBeLessThanOrEqual(1100000); expect(mdhd).toBeGreaterThan(0);
      // MP4 媒体头含一帧编码延迟和十帧循环接头。
      expect(file.readUInt32BE(mdhd + 16)).toBe(44100);
      expect(file.readUInt32BE(mdhd + 20)).toBe(Math.round((loopEnd - loopStart) * 44100) + 11 * 1024);
      expect(loopStart).toBeGreaterThanOrEqual(0); expect(loopStart).toBeLessThan(10240 / 44100);
      for (const t of [loopStart, loopEnd]) expect(t * 44100).toBeCloseTo(Math.round(t * 44100), 6);
      expect(loopEnd - loopStart).toBeGreaterThanOrEqual(60);
      expect(loopEnd - loopStart).toBeLessThanOrEqual(id === 'battle' || id === 'boss' ? 80 : 100);
    }
  });
  it('忽略短战与残留热度，界主确认前保持原曲', () => {
    const cue = new BattleCue();
    expect(cue.update(0, 1, false, true)).toBeNull();
    expect(cue.update(2.9, 1, false, true)).toBeNull();
    expect(cue.update(3.1, 0.9, false, false)).toBeNull();
    expect(cue.update(4, 0, false, false)).toBeNull();
    expect(cue.update(5, 1, true, false)).toBeNull();
    expect(cue.update(7.9, 1, true, false)).toBeNull();
    expect(cue.update(8, 1, true, false)).toBe('boss');
    expect(cue.update(9, 0.4, false, true)).toBe('battle');
    expect(cue.update(10, 0.1, false, false)).toBeNull();
    expect(cue.update(11, 0.8, false, true)).toBeNull();
    expect(cue.update(14, 0.8, false, true)).toBe('battle');
  });
  it('仅预取战斗，跨战斗与界主后按循环内位置续播', async () => {
    const { play, c, fetch, sources } = player();
    play('verdant'); await settle();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenNthCalledWith(2, expect.stringContaining('battle'), expect.anything());
    c.currentTime = 82; play('battle');
    expect(sources[0].stop).toHaveBeenCalledWith(84); sources[0].onended!();
    c.currentTime = 99; play('boss'); await settle(); sources[1].onended!();
    c.currentTime = 121; play('verdant');
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(sources[3].start.mock.calls[0][1]).toBeCloseTo(82 - loops.verdant.loopEnd + loops.verdant.loopStart, 6);
  });
  it('忽略过期请求，淡出期间最多保留三首', async () => {
    const { play, sources, c } = player();
    play('title'); play('ember'); await settle();
    expect(sources).toHaveLength(1);
    play('gear'); await settle(); play('frost'); await settle();
    expect(c.decodeAudioData).toHaveBeenCalledTimes(3);
    sources[0].onended!(); await settle();
    expect(c.decodeAudioData).toHaveBeenCalledTimes(4); expect(sources).toHaveLength(3);
  });
  it('网络和解码失败、离线均交还合成器', async () => {
    const { play, ready, c, fetch } = player();
    fetch.mockRejectedValueOnce(new Error()); play('title'); await settle();
    c.decodeAudioData.mockRejectedValueOnce(new Error()); play('tomb'); await settle();
    vi.stubGlobal('navigator', { onLine: false }); play('sky');
    expect(ready.mock.calls).toEqual([[false], [false], [false]]); expect(fetch).toHaveBeenCalledTimes(2);
  });
});
