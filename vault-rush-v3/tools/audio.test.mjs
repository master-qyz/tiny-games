// 音频模块离线自检：清单与 DESIGN.md 一致、乐谱时值正确、合成结果无 NaN / 削波 / 直流 / 静音
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { SFX, SFX_NAMES, BLOCKS, renderSfx } from '../src/audio/sfx.js';
import { LOOP_NAMES, LOOP_BLOCKS, renderLoop } from '../src/audio/loops.js';
import { TRACK_NAMES, compile, samplesOf } from '../src/audio/music.js';
import { TRACKS } from '../src/audio/tracks.js';
import { rawSample } from '../src/audio/synth.js';
import { peakOf } from '../src/audio/dsp.js';
import { makeRng } from '../src/core/util.js';

const doc = readFileSync(new URL('../DESIGN.md', import.meta.url), 'utf8').split('## 6.')[1];
const words = (s) => s.replace(/（/g, '(').replace(/\([^)）]*[)）]/g, '').replace(/[`。]/g, '').trim().split(/\s+/).filter((w) => /^[a-zA-Z]+$/.test(w)).sort();
const healthy = (x, what) => {
  let sum = 0;
  for (const v of x) { assert.ok(Number.isFinite(v), what + ' 出现 NaN'); sum += v; }
  const p = peakOf(x);
  assert.ok(p > 0.005 && p < 0.96, `${what} 峰值 ${p}`);
  assert.ok(Math.abs(sum / x.length) < 0.004, `${what} 直流偏移 ${sum / x.length}`);
};

test('清单与 DESIGN.md 一致', () => {
  const sfx = [...doc.matchAll(/^- (?:UI|金库|撤离)：(.*)$/gm)].flatMap((m) => words(m[1])).sort();
  const own = (l, B) => { const set = new Set(Object.values(B).flat()); for (const n of set) assert.ok(l.includes(n), n + ' 没登记上'); return l.filter((n) => !set.has(n)).sort(); }; // 追逐、道具、老街……各块的声音归各块自己的文件管，文档只列公共的
  assert.deepEqual(own(SFX_NAMES, BLOCKS), sfx);
  assert.deepEqual(own(LOOP_NAMES, LOOP_BLOCKS), words(doc.match(/^- 循环：(.*)$/m)[1]));
  assert.deepEqual([...TRACK_NAMES].sort(), [...doc.match(/^曲目：(.*)$/m)[1].matchAll(/`(\w+)`/g)].map((m) => m[1]).sort());
});
test('音效健康', () => { for (const n of SFX_NAMES) for (let v = 0; v < SFX[n].n; v++) healthy(renderSfx(n, v, makeRng(v + 1)), n + v); });
test('循环健康且首尾相接', () => {
  for (const n of LOOP_NAMES) for (const { data: x } of renderLoop(n)) {
    healthy(x, n);
    let d = 0; for (let i = 1; i < x.length; i++) d += (x[i] - x[i - 1]) ** 2;
    assert.ok(Math.abs(x[0] - x[x.length - 1]) < 5 * Math.sqrt(d / x.length) + 1e-4, n + ' 接缝有跳变');
  }
});
test('每首都写了速度和摇摆：少一样，放到第一格就报错，整个画面停住', () => { for (const t of TRACK_NAMES) { const T = TRACKS[t], [unit, r] = T.swing || []; assert.ok(T.bpm, t + ' 没写 bpm'); assert.ok((unit === 8 || unit === 16) && r >= 0.5 && r < 0.75, t + ' 的 swing 不对'); } });
test('乐谱可编译，用到的采样健康', () => { for (const t of TRACK_NAMES) { compile(t); for (const [n, k] of samplesOf(t)) healthy(rawSample(n, k), `${t} ${n}:${k}`); } });
test('代码里叫到的名字都真的有：叫错一个就是哑的，控制台只报一句“未知音效”，机器人静音也测不出来', () => {
  // 三种写法都查：直接叫 play('名字')、叫的时候挑 play(甲 ? 'a' : 'b')、名字先写在表里再叫（sfx: snd: sound: 这几个字段，和 SOUND NOISE CLANG SFX 这几张表）
  const root = new URL('../src/', import.meta.url), files = readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.js') && !f.startsWith('audio')), bad = []; let seen = 0;
  const lit = (s) => [...s.matchAll(/'([^']*)'(\s*\+)?/g)].map((m) => [m[1], !!m[2]]), has = { play: SFX_NAMES, loop: LOOP_NAMES }, check = (f, how, [n, open]) => { seen++; if (!(open ? has[how].some((q) => q.startsWith(n)) : has[how].includes(n))) bad.push(`${f} ${how}('${n}')`); };
  for (const f of files) {
    const t = readFileSync(new URL(f, root), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    for (const m of t.matchAll(/\b(?:audio|A|AU|au|snd)\??\.(play|loop)\??\.?\(\s*([^(),{]*)/g)) { const [cond, ...pick] = m[2].split('?'); for (const q of lit(pick.length ? pick.join('?') : cond)) check(f, m[1], q); } // 问号前面的是条件，不是名字
    for (const m of t.matchAll(/\bsound\(\s*[\w.]+\s*,\s*('[^']*'(?:\s*\+)?)/g)) check(f, 'play', lit(m[1])[0]); // 特殊地点的 sound(S, '名字')
    for (const m of t.matchAll(/\b(?:sfx|snd):\s*('[^']*')/g)) check(f, 'play', lit(m[1])[0]);
    for (const m of t.matchAll(/\b(?:SOUND|NOISE|CLANG|SFX) = ([{[].*?[}\]])[,;]/g)) for (const v of m[1].startsWith('{') ? [...m[1].matchAll(/:\s*\[?('[^']*')/g)].map((q) => q[1]) : m[1].match(/'[^']*'/g) || []) check(f, 'play', lit(v)[0]);
  }
  assert.ok(seen > 600, '只扫到 ' + seen + ' 处，写法变了，这条要跟着改'); assert.deepEqual(bad.filter((q) => q !== "street/show/homecoming.js loop('crowd')"), []); // 那一处是把人声关掉，等 need/S3-1.patch 合进去就把这个例外删掉
});
