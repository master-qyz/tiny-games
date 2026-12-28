// 把翻好的表写回源码：'中文' → L('中文', 'English')，拼句同理（那一处的 L 被局部变量占了就用别名 tr）；顺手补 import。注释、键名、判断、开发用的字不动。
//   1. node tools/zh-scan.mjs --json=zh.json src/heist/hud.js      列出没成对的
//   2. 填 en：[{ file, zh: 源码原文(带引号), en: 源码写法(带引号；拼句里照抄 ${…}) }]；故意留中文的 en 写 null → Z('中文')；留空串的跳过
//   3. node tools/zh-apply.mjs en.json [--dry]                      写回；--dry 只报数
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { cli, isMain } from './drive.mjs';
import { ROOT, scanFile } from './zh-scan.mjs';

/** 一份源码写回：rows = [{ zh, en }]。返回 { src, n, miss } */
export function apply(src, rows, file = 'src/x.js') {
  const dict = new Map(rows.filter((r) => r.en !== '' && r.en !== undefined).map((r) => [r.zh, r.en])), used = new Set(); let n = 0, miss = 0;
  const hits = scanFile(src).filter((h) => !h.wrapped && !['dev', 'key', 'logic', 'SHADOW'].includes(h.kind)), top = hits.filter((h) => !hits.some((o) => o !== h && o.start <= h.start && o.end >= h.end)); // 套在拼句里的小句跟着外层一起翻
  for (const h of top.sort((a, b) => b.start - a.start)) { if (!dict.has(h.text)) { miss++; continue; } const en = dict.get(h.text), fn = en === null ? 'Z' : h.shadow ? 'tr' : 'L'; used.add(fn); src = src.slice(0, h.start) + (en === null ? `Z(${h.text})` : `${fn}(${h.text}, ${en})`) + src.slice(h.end); n++; }
  if (!used.size) return { src, n, miss };
  const old = /import \{([^}]*)\} from '([^']*i18n\.js)';/.exec(src);
  if (old) { const have = old[1].split(',').map((x) => x.trim()).filter(Boolean), all = [...have, ...[...used].filter((f) => !have.includes(f))]; src = src.replace(old[0], `import { ${all.join(', ')} } from '${old[2]}';`); } else {
    let rel = relative(dirname(file), 'src/i18n.js').replaceAll('\\', '/'); if (!rel.startsWith('.')) rel = './' + rel; const line = `import { ${[...used].sort().join(', ')} } from '${rel}';\n`, at = src.search(/^import /m), i = at >= 0 ? at : src.search(/^(?!\/\/|\/\*| \*|\s*$)/m); src = src.slice(0, i) + line + src.slice(i);
  }
  return { src, n, miss };
}
if (isMain(import.meta.url)) {
  const a = cli(); if (!a._[0]) { console.log('用法：node tools/zh-apply.mjs en.json [--dry]'); process.exit(2); }
  let n = 0, miss = 0; for (const [file, rows] of Map.groupBy(JSON.parse(readFileSync(resolve(a._[0]), 'utf8')), (x) => x.file)) {
    if (!file.endsWith('.js')) { console.log(`${file}：不是 js，自己改`); continue; } const p = join(ROOT, file), r = apply(readFileSync(p, 'utf8'), rows, file); n += r.n; miss += r.miss; if (!a.dry) writeFileSync(p, r.src);
  }
  console.log(`${a.dry ? '会写回' : '写回'} ${n} 处${miss ? `，表里没有 ${miss} 处` : ''}`);
}
