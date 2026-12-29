/** 音频：键名覆盖、曲谱完整、波形健康（不依赖浏览器） */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REACTIONS, SPECIES, WORLDS } from '../src/shared/data';
import { ELEMENTS } from '../src/shared/types';
import { SPECIAL, catalog, resolve } from '../src/client/audio/recipes';
import { THEME, THEMES, chords, parse } from '../src/client/audio/themes';
import { generate } from '../src/client/audio/bank';
import { DRUMS, MODALS, PLUCKS, measure, mixIn, SR } from '../src/client/audio/dsp';

const files = (d: string): string[] => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : []; });
const src = files(join(__dirname, '../src/sim')).map(f => readFileSync(f, 'utf8')).join('\n');
const grab = (re: RegExp) => new Set([...src.matchAll(re)].map(m => m[1]));
describe('音频', () => {
  it('模拟层发出的每个音效名都有配方', () => {
    const names = new Set([...grab(/f: 'sfx'[^}]*?\bs: ?'(\w+)'/g), ...grab(/f: 'magic'[^}]*?\bs: ?'(\w+)'/g), ...grab(/\b(?:magic|sfx)\(w?[^,']*, '(\w+)'/g)]); expect(names.size).toBeGreaterThan(30);
    expect([...names].filter(n => !resolve(n))).toEqual([]);
  });
  it('幻技、反应、叫声、动作键名全部可解析', () => {
    const c = catalog(), keys = [...c.ops.flatMap(o => ELEMENTS.flatMap(e => [0, 1, 2].map(z => `op:${o}:${e}:${z}`))), ...REACTIONS.map(r => 'reaction:' + r.id), ...SPECIES.flatMap(s => ['call', 'idle', 'happy', 'angry', 'hurt', 'die', 'roar'].map(m => `cry:${s.id}:${m}`)), ...ELEMENTS.flatMap(e => ['weapon', 'armor', 'wing', 'relic', 'core'].map(s => `morph:${e}:${s}`).concat('ult:' + e, 'ultopen:' + e, 'ultland:' + e, 'charge:' + e, 'elhit:' + e)), ...Object.values(SPECIAL), ...c.steps.flatMap(s => ['step:' + s, 'stomp:' + s]), ...c.nodes.flatMap(n => ['node:' + n, 'break:' + n])];
    expect(keys.filter(k => !resolve(k))).toEqual([]);
  });
  it('各界都有主题曲，曲谱小节完整', () => {
    for (const w of WORLDS) expect(THEME.has(w.theme.music) || THEME.has(w.id), w.id).toBe(true);
    for (const t of THEMES) { for (const s of [t.a, t.b]) expect(parse(s, t.u).length, t.id).toBe(8); for (const c of [t.ca, t.cb, t.cr ?? t.ca]) expect(chords(c).length, t.id).toBe(8); }
  });
  it('采样无坏点、非静音、不超幅', () => {
    for (const k of [...Object.keys(PLUCKS).flatMap(p => [`t:${p}:48`, `t:${p}:72`]), ...Object.keys(MODALS).map(m => `t:${m}:72`), ...[...Object.keys(DRUMS), 'cym', 'luo'].map(d => `d:${d}:0`), 'n:w', 'n:p', 'n:b']) { const m = measure(generate(k).ch[0], SR); expect(m.bad, k).toBe(0); expect(m.peak, k).toBeGreaterThan(0.1); expect(m.peak, k).toBeLessThan(k.startsWith('n:') ? 1.5 : 1.0001); }
  }, 30000);   // 逐个合成全部采样，机器繁忙时会超过默认 5 秒
  it('混音支持提前制音与滑音', () => {
    const s = new Float32Array(SR).fill(1), a = new Float32Array(SR * 2); mixIn(a, 0.5, s, 0.5); expect(a[SR * 0.5 - 1]).toBe(0); expect(a[SR]).toBeCloseTo(0.5); expect(a[SR * 1.6]).toBe(0);
    const b = new Float32Array(SR * 2); mixIn(b, 0, s, 1, 1, 0.1); expect(b[SR * 0.05]).toBe(1); expect(b[SR * 0.5]).toBeLessThan(0.01); const c = new Float32Array(SR * 2); mixIn(c, 0, s, 1, 1, undefined, [-2, 0.05]); expect(c.findLastIndex(x => x > 0)).toBeGreaterThan(SR);
  });
});
