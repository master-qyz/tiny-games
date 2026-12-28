// 词表：同一个中文词在全项目只有一种英文。词条在 tools/glossary/*.json，一块一个文件，谁加名字谁加词条：
//   { zh, en, sign?, note?, at? }   sign 画在招牌上的短写法；同一句中文真有两个意思时，两条都写进来，其中一条带 note 或 at：
//     note  用它的那一行行尾写 // 词表:<note>　　at  只在这个目录（或文件）里是这个意思
// 查源码里所有 L('中','En') tr(…) say(谁,'中','En') ['中','En']：整句中文等于词条的，英文必须一字不差；没进词表的，全项目也只许有一种英文（句首大小写不同也算两种）。
// 词条的英文小写开头（the Showpiece、cash）= 句子里的写法，单独出现时句首大写、当名字用时每个词大写也算对。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseAst } from 'rolldown/parseAst';
import { HAN, ROOT, walk } from './zh-scan.mjs';

const DIR = join(ROOT, 'tools/glossary'), terms = readdirSync(DIR).filter((f) => f.endsWith('.json')).sort().flatMap((f) => JSON.parse(readFileSync(join(DIR, f), 'utf8')).map((t) => ({ ...t, file: f })));
const T = Map.groupBy(terms, (t) => t.zh), cap = (s) => s[0].toUpperCase() + s.slice(1), lit = (n) => (n?.type === 'Literal' && typeof n.value === 'string' ? n.value : null), words = (s) => /[A-Z]|\s|^.{4}/.test(s);

/** 源码里所有成对的字：[{ zh, en, at: '文件:行', line }] */
function pairs() {
  const out = []; for (const f of walk(join(ROOT, 'src')).filter((x) => x.endsWith('.js'))) {
    const src = readFileSync(f, 'utf8'), rel = relative(ROOT, f).replaceAll('\\', '/'), lines = src.split('\n');
    (function go(n) {
      if (!n || typeof n !== 'object') return; if (Array.isArray(n)) { n.forEach(go); return; }
      const c = n.type === 'CallExpression' ? n.callee.name || n.callee.property?.name : '', a = n.type === 'ArrayExpression' && n.elements.length === 2 ? n.elements : /^(L|tr|say)$/.test(c) ? n.arguments : null;
      if (a?.length >= 2) { const zh = lit(a.at(-2)), en = lit(a.at(-1)); if (zh && en !== null && HAN.test(zh) && !HAN.test(en) && (c || words(en))) { const i = src.slice(0, n.start).split('\n').length; out.push({ zh, en, file: rel, at: `${rel}:${i}`, mark: /\/\/ ?词表:(\S+)/.exec(lines[i - 1])?.[1] }); } }
      for (const k in n) if (n[k] && typeof n[k] === 'object') go(n[k]);
    })(parseAst(src, { sourceType: 'module' }).body);
  }
  return out;
}
const fits = (t, p) => (t.note ? p.mark === t.note : !t.at || p.file.startsWith(t.at)) && (p.en === t.en || (t.sign && p.en === t.sign) || (/^[a-z]/.test(t.en) && (p.en === cap(t.en) || p.en === t.en.split(' ').map(cap).join(' '))));
const all = pairs();

test('词表：每条都有中英两边；重名的要写清楚哪里用哪个', () => {
  for (const t of terms) { assert.ok(t.zh && t.en, `${t.file}：${JSON.stringify(t)} 缺一边`); assert.ok(!HAN.test(t.en), `${t.file}：${t.zh} 的英文里有中文`); }
  for (const [zh, list] of T) for (const a of list) for (const b of list) if (a !== b) assert.ok(a.en === b.en || a.note || a.at || b.note || b.at, `「${zh}」有两种英文：${a.en}（${a.file}）和 ${b.en}（${b.file}）`);
});
test('词表：源码里的英文和词条一字不差', () => {
  const bad = all.filter((p) => T.has(p.zh) && !T.get(p.zh).some((t) => fits(t, p))).map((p) => `${p.at}「${p.zh}」写的是 ${p.en}，词表是 ${T.get(p.zh).map((t) => t.en + (t.note ? `（行尾要有 // 词表:${t.note}）` : t.at ? `（只在 ${t.at}）` : '')).join(' / ')}`);
  assert.deepEqual(bad, []);
});
test('词表：没进词表的，同一句中文也只有一种英文', () => {
  const bad = []; for (const [zh, list] of Map.groupBy(all.filter((p) => !T.has(p.zh)), (p) => p.zh)) { const by = Map.groupBy(list, (p) => p.en); if (by.size > 1) bad.push(`「${zh}」：` + [...by].map(([en, l]) => `${en}（${l[0].at}）`).join(' / ')); }
  assert.deepEqual(bad, []);
});
