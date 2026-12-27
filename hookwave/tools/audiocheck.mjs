// 音频离线自检：在无头浏览器里用 OfflineAudioContext 渲染，量响度、峰值、谱重心、静音、削波、声部数，并出波形与频谱图。
// 用法：node tools/audiocheck.mjs [makeup] [tracks[=正则]] [sfx] [line] [amb] [fight[=鱼@海@场景,…]] [mem] [live] [fallback] [--full] [--noimg] [--out=.shots/audio]
//   不带参数跑全部。--full 把每首曲子整首渲染（慢）。
//   响度偏离目标超过 TOL 分贝就报出来，并写上 src/audio/score/trim.ts 里该改成几分贝；这里只量不写，改不改由作曲的人听过再定。
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { launch, ROOT } from './shot.mjs';
const arg = process.argv.slice(2), opt = Object.fromEntries(arg.filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; })), what = arg.filter((a) => !a.startsWith('--')).map((a) => a.split('=')), on = (k) => !what.length || what.some((w) => w[0] === k), re = (k) => new RegExp(what.find((w) => w[0] === k)?.[1] ?? '.');
/**
 * 目标响度（LUFS，音乐单独响、音量全开）。作曲把整张歌单校到同一档（约 -17），好让换海、进出搏鱼时耳朵不必重新适应；
 * 航行靠抽鼓变轻，不靠压音量。只有三处放低：标题要让出电台的人声，港口与家里、Afterparty 上面有人说话，结局是收尾
 */
const TOL = 1.5, TARGET = (id) => (/^(title|ending)$/.test(id) ? -19.5 : /^(home|harbor|afterparty)$/.test(id) ? -18 : /^(lord|titan)\./.test(id) ? -17.2 : -17);
/** 同时发声的上限：新编曲三段叠满约 44，再多就是漏了收尾 */ const VOICES = 48;
const TRIM = Object.fromEntries([...readFileSync(resolve(ROOT, 'src/audio/score/trim.ts'), 'utf8').matchAll(/'?([\w.]+)'?: (-?[\d.]+)/g)].map((m) => [m[1], +m[2]]));
const dir = resolve(ROOT, opt.out ?? '.shots/audio'); mkdirSync(dir, { recursive: true });
const g = await launch({ url: 'dev/audio.html', w: 1000, h: 700, wait: 600000 }), call = (f, ...a) => g.page.evaluate(([f, a]) => globalThis.__audio[f](...a), [f, a]);
const bad = [], f1 = (x) => x.toFixed(1), sg = (x) => (x >= 0 ? '+' : '') + f1(x);
const row = (n, r, want) => {
  const s = r.stats, d = want === undefined ? 0 : s.lufs - want; console.log(`${n.padEnd(20)} ${f1(s.lufs).padStart(6)} LUFS${want === undefined ? '' : `（目标 ${f1(want)}，差 ${sg(d)}）`} 峰 ${f1(s.peak).padStart(5)} 重心 ${s.centroid.toFixed(0).padStart(5)} 低中高 ${(s.low * 100).toFixed(0)}/${(s.mid * 100).toFixed(0)}/${(s.high * 100).toFixed(0)} 静 ${(s.silent * 100).toFixed(0)}% 削 ${s.clips} 宽 ${s.width.toFixed(2)} 声部 ${r.voices}`);
  if (s.clips) bad.push(`${n} 削波 ${s.clips}`); if (s.lufs < -60) bad.push(`${n} 没声音`); if (s.peak > -0.1) bad.push(`${n} 峰值 ${f1(s.peak)}`); if (r.voices > VOICES) bad.push(`${n} 声部 ${r.voices}`); if (r.extra) console.log('   ', JSON.stringify(r.extra)); if (r.img && !opt.noimg) writeFileSync(resolve(dir, n.replace(/[^\w.\u4e00-\u9fa5-]/g, '_') + '.png'), Buffer.from(r.img.split(',')[1], 'base64')); return d;
};
const t0 = Date.now();
if (on('makeup')) console.log('总线进出比 dB', JSON.stringify(await call('makeup')));
if (on('mem')) console.log('采样内存 MB', JSON.stringify(await call('bytes')));
if (on('tracks')) for (const id of (await call('tracks')).filter((x) => re('tracks').test(x))) {
  const d = row(id, await call('track', id, opt.full ? 'full' : 'plot', opt.full ? 110 : 30), TARGET(id)); if (Math.abs(d) > TOL) bad.push(`${id} 离目标 ${sg(d)} dB，trim.ts 的 ${id} 由 ${TRIM[id] ?? 0} 改 ${f1((TRIM[id] ?? 0) - d)}`);
  // 九海的歌还有一段主歌，航行时听的是它；和副歌共用一个 trim，只报不建议
  if (!/\.|title|home|harbor|afterparty|ending|freestyle/.test(id)) { const c = row(id + ' 主歌', await call('track', id, 'calm', 24), TARGET(id)); if (Math.abs(c) > TOL + 1) bad.push(`${id} 主歌离目标 ${sg(c)} dB`); }
}
if (on('sfx')) { const ids = await call('sfx'), res = {}; for (let i = 0; i < ids.length; i += 12) Object.assign(res, (await call('sfxs', ids.slice(i, i + 12))).out); for (const [id, r] of Object.entries(res)) { console.log(`${id.padEnd(18)} 峰 ${f1(r.peak).padStart(6)} 响 ${f1(r.loud).padStart(6)} 重心 ${r.centroid.toFixed(0).padStart(5)} 长 ${r.dur.toFixed(2)}`); if (r.peak < -46) bad.push(`${id} 几乎无声`); if (r.peak > -0.3) bad.push(`${id} 过响`); } }
if (on('line')) row('鱼线', await call('line'));
const AMB = [['Sunny白昼近岸', 'sunny', {}, { speed: 0, under: 0, shore: 0.9, wave: 0.35 }], ['Sunny航行', 'sunny', {}, { speed: 11, under: 0, shore: 0, wave: 0.4 }], ['Sunny夜港', 'sunny', { slot: 'night', time: 23 }, { speed: 0, under: 0, shore: 1, wave: 0.2 }], ['Voltage风暴', 'voltage', { rain: 1, lightning: 1, wind: 24, weather: 'storm' }, { speed: 10, under: 0, shore: 0, wave: 3 }], ['Ember近岸', 'ember', {}, { speed: 0, under: 0, shore: 0.8, wave: 0.6 }], ['Rustwater雾', 'rustwater', { fog: 0.8 }, { speed: 3, under: 0, shore: 0.2, wave: 0.7 }], ['Aurora', 'aurora', {}, { speed: 3, under: 0, shore: 0.1, wave: 0.8 }], ['Neon夜', 'neon', { slot: 'night' }, { speed: 0, under: 0, shore: 0.2, wave: 0.15 }], ['Hush', 'hush', { slot: 'night', weather: 'still', wind: 0.5 }, { speed: 2, under: 0, shore: 0, wave: 0.05 }], ['水下', 'sunny', {}, { speed: 0, under: 1, shore: 0, wave: 0.4 }]];
if (on('amb')) for (const [n, r, e, a] of AMB) row('环境_' + n, await call('amb', r, e, a));
if (on('fight')) for (const a of (what.find((w) => w[0] === 'fight')?.[1]?.split(',') ?? ['']).flatMap((x) => (x ? [x.split('@')] : [['', 'sunny'], ['', 'voltage']]))) { const [sp, r = 'sunny', sc = 'fight'] = a, id = sp || (await g.page.evaluate((r) => globalThis.__audio.pick(r), r)); row(`实战_${r}_${id}`, await call('fight', id, r, 50, 7, sc)); }
if (on('live')) console.log('实时入口', JSON.stringify(await call('live')));
if (on('fallback')) console.log('主线程退路', JSON.stringify(await call('fallback')));
for (const e of g.errors) bad.push(e); await g.close(); console.log(`用时 ${((Date.now() - t0) / 1000).toFixed(0)} 秒，图在 ${dir}`); for (const b of bad) console.log('!!', b); process.exit(bad.length ? 2 : 0);
