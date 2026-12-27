// 查玩家看得见的字里还剩多少中文：npx tsx tools/cjk.ts [路径前缀…] [--list]
// npx tsx tools/cjk.ts --shrink 把 tests/cjk-pending.json 里已经重写完的划掉（只减不增；新冒出来的中文不会补进去，测试会拦）
// 只看字符串与模板（注释不算，着色器模板里的注释也不算）。测试 tests/text.test.ts 用同一个函数卡住：src/ 下必须为 0（i18n/packs 与语言名除外）。
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { lineAt, parse, walk } from './ast';
const CJK = /[\u3000-\u303f\u3040-\u30ff\u4e00-\u9fff\uff00-\uffef]/;
export interface Hit { file: string; line: number; text: string }
export function scan(file: string): Hit[] {
  const src = readFileSync(file, 'utf8'), out: Hit[] = []; if (/\.css$|\.html$/.test(file)) { src.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|^\s*\/\/.*$/gm, (m) => m.replace(/[^\n]/g, ' ')).split('\n').forEach((l, i) => { if (CJK.test(l)) out.push({ file, line: i + 1, text: l.trim() }); }); return out; }
  const at = lineAt(src), hit = (p: number, t: string) => { if (CJK.test(t)) out.push({ file, line: at(p), text: t.slice(0, 80) }); };
  const glsl = new Set<unknown>(); walk(parse(src, file), (n) => { // 抛给开发者的 new Error('…') 不算玩家可见
    if (n.type === 'NewExpression' && /Error$/.test(String((n.callee as { name?: string })?.name))) return false;
    if (n.type === 'Literal') { if (typeof n.value === 'string') hit(n.start, n.value); else if (n.regex) hit(n.start, String((n.regex as { pattern: string }).pattern)); } 
    else if (n.type === 'TemplateLiteral') { const q = n.quasis as { value: { raw: string } }[]; if (/\b(void|[iu]?vec[234]|mat[234]|float|uniform|varying|sampler2D|gl_\w+)\b|^\s*#(define|if|ifdef|version)/m.test(q.map((x) => x.value.raw).join(' '))) q.forEach((x) => glsl.add(x)); }
    else if (n.type === 'TemplateElement') { const x = (n.value as { cooked?: string; raw: string }).cooked ?? ''; hit(n.start, glsl.has(n) ? x.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '') : x); } return undefined;
  }); return out;
}
export const files = (d: string): string[] => statSync(d).isFile() ? [d] : readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : /\.(ts|css|html)$/.test(f) ? [p] : []; });
export const SKIP = /i18n\/(packs|index)/;
if (process.argv[1] && resolve(process.argv[1]).endsWith('cjk.ts')) {
  const a = process.argv.slice(2).filter((x) => !x.startsWith('--')), fs = (a.length ? a : ['src', 'index.html']).flatMap(files).filter((f) => !SKIP.test(f)); let n = 0, k = 0;
  const rows = fs.map((f) => { const h = scan(f), c = h.reduce((x, y) => x + (y.text.match(/[\u4e00-\u9fff]/g) ?? []).length, 0); n += h.length; k += c; return { f, h, c }; }).filter((r) => r.h.length).sort((x, y) => y.c - x.c);
  for (const r of rows) { console.log(`${String(r.h.length).padStart(5)} 处 ${String(r.c).padStart(6)} 字  ${r.f}`); if (process.argv.includes('--list')) for (const h of r.h) console.log(`        :${h.line}  ${h.text}`); }
  if (process.argv.includes('--shrink') && !a.length) {
    const p = 'tests/cjk-pending.json', old = existsSync(p) ? (JSON.parse(readFileSync(p, 'utf8')) as Record<string, number>) : null, now = new Map(rows.map((r) => [r.f, r.h.length])), next = old ? Object.fromEntries(Object.entries(old).map(([f, x]) => [f, Math.min(x, now.get(f) ?? 0)] as const).filter(([, x]) => x)) : Object.fromEntries([...now].sort());
    writeFileSync(p, JSON.stringify(next, null, 1) + '\n'); console.log(`暂缓清单：${old ? Object.keys(old).length : 0} → ${Object.keys(next).length} 个文件`);
  }
  console.log(`合计 ${n} 处 ${k} 字，${rows.length} 个文件`);
}
