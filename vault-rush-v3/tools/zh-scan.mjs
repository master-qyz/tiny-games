// 中文扫描：把源码里“给玩家看的中文”一处一处找出来（用语法树，注释不算），报数量、报漏翻。解析器用 vite 自带的 oxc，不加依赖
//   node tools/zh-scan.mjs                 每个文件几处、什么类别
//   node tools/zh-scan.mjs --miss          只列还没成对的：文件:行 [类别] 原文；有就退出码 1（最后一批清零用）
//   node tools/zh-scan.mjs --miss --only=src/heist    只看这个目录（--only= 可以省）
//   node tools/zh-scan.mjs --json=zh.json  把没成对的全写成一张表，翻好以后交给 zh-apply.mjs 写回
//   node tools/zh-scan.mjs --debt          更新欠账表 tools/zh-debt.json：只减不增，哪个文件变多了就报错
// 算“成对”的写法：L('中','En')、tr(…)、Z('故意留中文')，数组或调用里最后两项是一对的 ['中','En'] say(谁,'中','En')，以及 { zh:[…], en:[…] }
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseAst } from 'rolldown/parseAst';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const CJK = /[\u3400-\u9fff\u3000-\u303f\uff00-\uffef]/, HAN = /[\u3400-\u9fff]/;
export const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const DRAW = /^(fillText|strokeText|fitText|text|txt|label|sign|word|plate|board|signTex|textTex|canvasTex|texMat|makeSign|drawText|canvasText|neon|cell|badge|shopSign)$/; // 画到贴图上的
const DEV = /^(warn|error|log|info|assert|Error|TypeError|RangeError|_dev)$/; // 只给开发看的
const FREE = new Set(['dev', 'key', 'logic']); // 这几类不用翻

/** 这个位置上 L 是不是已经被同名的局部变量占了（老代码里到处是 const L = S.level） */
const names = (p) => (!p ? [] : p.type === 'Identifier' ? [p.name] : p.type === 'ObjectPattern' ? p.properties.flatMap((q) => names(q.value || q.argument)) : p.type === 'ArrayPattern' ? p.elements.flatMap(names) : p.type === 'AssignmentPattern' ? names(p.left) : p.type === 'RestElement' ? names(p.argument) : []);
const declares = (list, id) => (list || []).some((d) => (d?.type === 'VariableDeclaration' ? d.declarations.some((v) => names(v.id).includes(id)) : (/^(Function|Class)Declaration$/.test(d?.type) && d.id?.name === id) || (d?.type === 'ExportNamedDeclaration' && declares([d.declaration], id))));
export const shadowed = (up, id = 'L') => up.some((u) => (/Function/.test(u.type) && (u.params?.items || u.params || []).some((q) => names(q).includes(id))) || (u.type === 'BlockStatement' && declares(u.body, id)) || (/^For/.test(u.type) && declares([u.init || u.left], id)) || (u.type === 'SwitchCase' && declares(u.consequent, id)));

const words = (n) => n && ((n.type === 'Literal' && typeof n.value === 'string') || n.type === 'TemplateLiteral');
const isHan = (n) => words(n) && (n.type === 'Literal' ? HAN.test(n.value) : n.quasis.some((q) => HAN.test(q.value.cooked ?? q.value.raw)));
const latin = (n) => (n?.type === 'ConditionalExpression' ? latin(n.consequent) && latin(n.alternate) : words(n) && !isHan(n) && (n.type === 'TemplateLiteral' || !!n.value.trim()));
/** n 是不是一对里的中文那一半：['中','En']、say(谁, '中', 'En')、{ zh:[…], en:[…] } */
const paired = (n, up) => {
  const p = up.at(-1), a = p?.type === 'ArrayExpression' ? p.elements : p?.type === 'CallExpression' && !DRAW.test(p.callee.name || p.callee.property?.name || '') ? p.arguments : null, i = a ? a.indexOf(n) : -1;
  if (i >= 0 && i === a.length - 2 && latin(a[i + 1])) return true;
  for (let k = up.length - 1; k > 0 && !/Function|Call/.test(up[k].type); k--) if (up[k].type === 'Property' && (up[k].key.name || up[k].key.value) === 'zh' && up[k - 1].type === 'ObjectExpression') return up[k - 1].properties.some((q) => (q.key?.name || q.key?.value) === 'en');
  return false;
};
/** 一份源码里所有中文：[{ line, start, end, kind, wrapped, text, shadow }]。kind：str 整句 tpl 拼句 draw 贴图 key 键名 logic 判断 dev 开发用 SHADOW 写了 L() 但 L 被占了 */
export function scanFile(src) {
  const ast = parseAst(src, { sourceType: 'module' }), out = [], at = [0]; for (let i = 0; i < src.length; i++) if (src[i] === '\n') at.push(i + 1);
  const line = (p) => { let a = 0, b = at.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (at[m] <= p) a = m; else b = m - 1; } return a + 1; }, topL = declares(ast.body, 'L');
  const visit = (n, up) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { for (const x of n) visit(x, up); return; }
    if (typeof n.type === 'string') {
      if (isHan(n)) {
        const p = up.at(-1), tpl = n.type === 'TemplateLiteral', text = src.slice(n.start, n.end); let kind = tpl ? 'tpl' : 'str', wrapped = paired(n, up);
        for (let i = up.length - 1, near = true; i >= 0; i--) {
          const u = up[i];
          if (u.type === 'CallExpression') { const c = u.callee.name || u.callee.property?.name || ''; if (c === 'L' || c === 'tr' || c === 'Z') { wrapped = true; break; } if (near) { if (DEV.test(c)) kind = 'dev'; else if (DRAW.test(c)) kind = 'draw'; else if (/^(includes|startsWith|endsWith|indexOf|split|replace|replaceAll|test|match)$/.test(c)) kind = 'logic'; near = false; } }
          if (u.type === 'NewExpression' && DEV.test(u.callee.name || '')) { kind = 'dev'; near = false; } if (/Function|Program/.test(u.type)) near = false;
        }
        if (p?.type === 'Property' && p.key === n && !p.computed) kind = 'key';
        if ((p?.type === 'BinaryExpression' && /^[!=]==?$/.test(p.operator)) || p?.type === 'MemberExpression' || p?.type === 'SwitchCase') kind = 'logic';
        if (/^(Import|ExportAll|ExportNamed)Declaration$/.test(p?.type)) return;
        if (tpl && /\b(vec[234]|uniform|varying|gl_\w+|mat[34]|sampler2D|float \w+ =)/.test(text)) kind = 'dev'; // 着色器源码里的注释
        out.push({ line: line(n.start), start: n.start, end: n.end, kind, wrapped, text, shadow: topL || shadowed(up) });
        if (tpl) for (const e of n.expressions) visit(e, [...up, n]);
        return;
      }
      if (n.type === 'CallExpression' && n.callee.name === 'L' && isHan(n.arguments[0]) && (topL || shadowed(up))) out.push({ line: line(n.start), start: n.start, end: n.start, kind: 'SHADOW', wrapped: false, text: src.slice(n.start, n.start + 40) });
      const up2 = [...up, n]; for (const k in n) if (k !== 'type' && k !== 'start' && k !== 'end' && k !== 'parent') { const v = n[k]; if (v && typeof v === 'object') visit(v, up2); }
      if (n.type === 'Property' && n.key?.type === 'Identifier' && HAN.test(n.key.name)) out.push({ line: line(n.key.start), start: n.key.start, end: n.key.end, kind: 'key', wrapped: false, text: n.key.name }); // 不带引号的中文键名：{ 开锁: 'pick' }
    }
  };
  visit(ast.body, []); return out.sort((a, b) => a.start - b.start);
}
/** css 里只看 content:'…'；网页里看标签之间和属性里的字 */
function scanText(src, css) {
  const out = [], clean = src.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' ')), re = css ? /content:\s*(['"])(.*?)\1/g : /[^<>"]*[\u3400-\u9fff][^<>"]*/g;
  clean.split('\n').forEach((l, i) => { for (const m of l.matchAll(re)) if (HAN.test(m[0])) out.push({ line: i + 1, start: 0, end: 0, kind: css ? 'css' : 'html', wrapped: false, text: m[0].trim() }); }); return out;
}
/** 全部源码：[{ file, line, kind, … }]。index.html 里是写死的中文默认字，开机时 main.js 换成英文，不算漏 */
export function scanAll(root = ROOT, only = '') {
  return walk(join(root, 'src')).filter((f) => /\.(js|css)$/.test(f) && relative(root, f).startsWith(only)).sort().flatMap((f) => { const src = readFileSync(f, 'utf8'); return (f.endsWith('.js') ? scanFile(src) : scanText(src, true)).map((x) => ({ file: relative(root, f).replaceAll('\\', '/'), ...x })).filter((x) => x.kind !== 'SHADOW' || x.file !== 'src/i18n.js'); }); // L 就是在 i18n.js 里定义的
}
export const missing = (all) => all.filter((x) => !x.wrapped && !FREE.has(x.kind));
export const tally = (list) => { const t = {}; for (const x of list) t[x.file] = (t[x.file] || 0) + 1; return t; };
export const DEBT = join(ROOT, 'tools/zh-debt.json');

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), opt = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; })), only = args.find((a) => !a.startsWith('--')) || opt.only || '';
  const all = scanAll(ROOT, only), need = missing(all);
  if (opt.json) writeFileSync(opt.json, JSON.stringify(need.map((x) => ({ file: x.file, line: x.line, kind: x.kind, zh: x.text, en: '' })), null, 1));
  if (opt.debt) {
    const old = JSON.parse(readFileSync(DEBT, 'utf8')), now = tally(need), more = Object.entries(now).filter(([f, n]) => n > (old[f] || 0));
    for (const [f, n] of more) console.log(`${f}：表里 ${old[f] || 0} 处，现在 ${n} 处，不许变多`); if (more.length) process.exit(1);
    const next = Object.fromEntries(Object.entries(old).filter(([f]) => now[f]).map(([f]) => [f, now[f]])); writeFileSync(DEBT, JSON.stringify(next, null, 1) + '\n'); console.log(`欠账 ${Object.values(old).reduce((a, b) => a + b, 0)} → ${Object.values(next).reduce((a, b) => a + b, 0)} 处，${Object.keys(next).length} 个文件`); process.exit(0);
  }
  if (opt.miss) { for (const x of need) console.log(`${x.file}:${x.line} [${x.kind}] ${x.text.slice(0, 80)}`); console.log(need.length ? `没成对的 ${need.length} 处` : '全部成对'); process.exit(need.length ? 1 : 0); }
  const by = {}; for (const x of all) { const b = (by[x.file] ||= { n: 0, 成对: 0, str: 0, tpl: 0, draw: 0, css: 0, key: 0, logic: 0, dev: 0, SHADOW: 0 }); b.n++; if (x.wrapped) b.成对++; else b[x.kind]++; }
  const rows = Object.entries(by).sort((a, b) => b[1].n - a[1].n), K = ['n', '成对', 'str', 'tpl', 'draw', 'css', 'key', 'logic', 'dev', 'SHADOW']; console.log(['文件', '总', '成对', '整句', '拼句', '贴图', 'css', '键名', '判断', '开发', 'L被占'].join('\t'));
  for (const [f, b] of rows) console.log([f, ...K.map((k) => b[k])].join('\t'));
  console.log([`合计 ${rows.length} 个文件`, ...K.map((k) => rows.reduce((a, [, b]) => a + b[k], 0))].join('\t')); console.log(`还没成对 ${need.length} 处，去重 ${new Set(need.map((x) => x.text)).size} 句`);
}
