// 单文件成品多大：上限 5MB、压缩后 1.6MB（budget.json 的 size）。超了先看是不是地图、路线写成了长数组。
//   node tools/size.mjs [--dist=dist] [--top=12]
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { cli, isMain, ROOT } from './drive.mjs';
import { walk } from './zh-scan.mjs';
const LIM = JSON.parse(readFileSync(new URL('./budget.json', import.meta.url), 'utf8')).size, MB = 1048576;
export function size({ dist = 'dist', top = 12, log = () => {} } = {}) {
  const f = resolve(ROOT, dist, 'index.html'); if (!existsSync(f)) { log(`没有 ${f}，先打包`); return { bad: ['没有成品'] }; }
  const src = readFileSync(f), a = src.length / MB, b = gzipSync(src, { level: 9 }).length / MB, bad = [a > LIM.mb && `成品 ${a.toFixed(2)}MB > ${LIM.mb}`, b > LIM.gzipMB && `压缩后 ${b.toFixed(2)}MB > ${LIM.gzipMB}`].filter(Boolean);
  log(`${bad.length ? '红' : '绿'}  成品 ${a.toFixed(2)}MB，压缩后 ${b.toFixed(2)}MB（上限 ${LIM.mb} / ${LIM.gzipMB}）`);
  const files = walk(join(ROOT, 'src')).map((p) => [relative(ROOT, p), statSync(p).size]).sort((x, y) => y[1] - x[1]); log('源码最大的几个：'); for (const [p, n] of files.slice(0, top)) log(`  ${(n / 1024).toFixed(0).padStart(5)}KB  ${p}`); return { mb: a, gz: b, bad };
}
if (isMain(import.meta.url)) { const a = cli(); process.exit(size({ dist: a.dist || 'dist', top: +a.top || 12, log: console.log }).bad.length ? 1 : 0); }
