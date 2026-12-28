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
    currentTime: 0, decodeAudioData: vi.fn(async () => ({ duration: 130 })),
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
  it('每个主题都有曲子（三处秘境共用），前奏与循环点以采样为界', async () => {
    const files = readdirSync(dir).filter(f => f.endsWith('.m4a')).map(f => f.slice(0, -4)).sort();
    expect(Object.keys(loops).sort()).toEqual(files); expect(THEMES).toHaveLength(14);
    for (const { id } of THEMES) { const { play, ready, fetch } = player(); play(id); await settle(); expect(ready).toHaveBeenLastCalledWith(true); expect(files.some(f => String((fetch.mock.calls as unknown[][])[0][0]).includes(f)), id).toBe(true); }
    for (const [id, { loopStart, loopEnd, length }] of Object.entries(loops)) {
      const file = readFileSync(join(dir, id + '.m4a')), mdhd = file.indexOf('mdhd');
      /* 省流量与内存的上限；青岚界一首曲子要走完草甸到望云崖一整趟，单独放宽 */ const long = id === 'verdant';
      expect(file.length).toBeLessThanOrEqual(long ? 1700000 : 1500000); expect(mdhd).toBeGreaterThan(0);
      // MP4 媒体头比净长多一帧编码延迟；尾部至少续写十帧循环头，解码器差一帧也不断。
      expect(file.readUInt32BE(mdhd + 16)).toBe(44100);
      expect(file.readUInt32BE(mdhd + 20)).toBe(Math.round(length * 44100) + 1024);
      expect(loopStart).toBeGreaterThanOrEqual(0); expect(loopStart).toBeLessThanOrEqual(36);
      for (const t of [loopStart, loopEnd, length]) expect(t * 44100).toBeCloseTo(Math.round(t * 44100), 6);
      expect(length - loopEnd).toBeGreaterThan(1024 / 44100);
      expect(loopEnd - loopStart).toBeGreaterThanOrEqual(58); expect(length).toBeLessThanOrEqual(long ? 125 : 105);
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
    /* 放完一圈、进了第二圈 6 秒时打起来 */ const at = loops.verdant.loopEnd + 6; c.currentTime = at; play('battle');
    expect(sources[0].stop).toHaveBeenCalledWith(at + 2); sources[0].onended!();
    c.currentTime = at + 17; play('boss'); await settle(); sources[1].onended!();
    c.currentTime = at + 39; play('verdant');
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(sources[3].start.mock.calls[0][1]).toBeCloseTo(loops.verdant.loopStart + 6, 6);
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
