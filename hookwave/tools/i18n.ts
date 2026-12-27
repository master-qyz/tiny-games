// 多语言工具。工作文件在 i18n/src/：keys.json 是全部英文源文与出处（每条一行），<lang>.json 是译文 { strings: 键→译文, old: 源文改掉后留作参考的旧译文 }。
//   npx tsx tools/i18n.ts                     从源码抽取全部键，更新 keys.json，把失效的译文挪进 old
//   npx tsx tools/i18n.ts check [de ja …]     查英文源文的毛病，与各语言的缺译、占位符、复数类别、超长、术语；--list 逐条列
//   npx tsx tools/i18n.ts todo de [--part 2/6] [--all]   把缺译的条目（带出处、说话人、注释、旧译文、相关术语）打成 JSON 给译者
//   npx tsx tools/i18n.ts sheet de --dir 目录 [--size 14000] [--names 只要专名]   把缺译的条目按出处切成若干张稿纸（.txt，每行 编号⇥原文⇥附注），译者只写 编号⇥译文，省一半字
//   npx tsx tools/i18n.ts put de 译文.txt      并入稿纸译文：每行 编号⇥译文，换行写成 ⏎
//   npx tsx tools/i18n.ts put de 译文.json     并入译文（键→译文 的对象，或 [{k,v}]），不合格的退回并说明原因，合格的照收
//   npx tsx tools/i18n.ts pack [--force]      压成 src/i18n/packs/*.ts；译全 98% 以上的语言才进包，--force 不管
//   npx tsx tools/i18n.ts bare [路径]         找没走词典的界面文字、拼接的句子、手写的单复数、拿文字做判断的代码
import { deflateRawSync } from 'node:zlib';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lineAt, parse, walk, type Node } from './ast';
import { files } from './cjk';
import { CJK, lint, limitOf, type Issue } from './textrules';
import { LANGS, install, isText, probe, type Lang } from '../src/i18n';
import { SEP, hash } from '../src/i18n/pack';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url))), DIR = join(ROOT, 'i18n/src'), PACKS = join(ROOT, 'src/i18n/packs'), KEYS = join(DIR, 'keys.json'), TERMS = join(ROOT, 'i18n/terms.json');
export interface Entry {
  /** 英文源文，就是键 */ k: string; /** 出处 文件:行 */ at: string; /** 还在哪儿用到 */ also?: string[]; /** 数据表里的路径，如 quests.m1.intro.3.text */ p?: string;
  /** 说话的人 */ who?: string; /** 给译者的话 */ note?: string; /** 1 = 带数量，译文按复数类别用 | 分开 */ n?: 1; /** 英文字数上限 */ max?: number; /** 同一个位置上一版的源文，旧译文可参考 */ was?: string;
}
export interface Bad { at: string; what: 'concat' | 'plural' | 'dynamic' | 'bare' | 'logic'; text: string }
interface Lit { v: string; file: string; line: number; pos: number; note?: string }

const str = (n: Node | undefined): string | null => { if (!n) return null; if (n.type === 'Literal' && typeof n.value === 'string') return n.value; if (n.type === 'TemplateLiteral' && !(n.expressions as Node[]).length) return (n.quasis as { value: { cooked: string } }[])[0]!.value.cooked; return null; };
const cooked = (n: Node): string[] => (n.quasis as { value: { cooked: string } }[]).map((q) => q.value.cooked);
/** 会用到词典的文件：界面、玩法、数据。渲染与音频里没有玩家看得见的字，但个别地方（海报、招牌）也可能写，所以一并扫 */
const sources = () => files(join(ROOT, 'src')).filter((f) => f.endsWith('.ts') && !/i18n\/|\.glsl\.ts$/.test(f));

interface Scan { calls: (Lit & { n?: 1 })[]; lits: Lit[]; bad: Bad[] }
/** 扫一个文件：t/T/P 的字面量、全部字符串字面量（给数据表对出处用）、可疑写法 */
export function scanFile(path: string): Scan {
  const src = readFileSync(path, 'utf8'), file = relative(ROOT, path), at = lineAt(src), out: Scan = { calls: [], lits: [], bad: [] }, fn = new Map<string, string>(); let tree: Node;
  try { tree = parse(src, file); } catch { return out; } // 同事正写到一半
  walk(tree, (n) => { if (n.type === 'ImportDeclaration') { if (/(^|\/)i18n(\/index)?$/.test(String((n.source as Node).value))) for (const s of n.specifiers as { local: { name: string }; imported?: { name: string } }[]) if (s.imported) fn.set(s.local.name, s.imported.name); return false; } return undefined; });
  const used = new Set<Node>(), bad = (what: Bad['what'], n: Node, text: string) => out.bad.push({ at: `${file}:${at(n.start)}`, what, text: text.replace(/\s+/g, ' ').slice(0, 110) });
  const callee = (n: Node | undefined): string | null => { if (!n) return null; const c = n.type === 'CallExpression' ? n.callee : n.type === 'TaggedTemplateExpression' ? n.tag : null, id = (c as { type?: string; name?: string } | null); const f = id?.type === 'Identifier' ? fn.get(id.name!) : undefined; return f === 't' || f === 'T' || f === 'P' ? f : null; };
  const add = (v: string, n: Node, extra: { n?: 1 } = {}) => out.calls.push({ v, file, line: at(n.start), pos: n.start, ...extra });
  /** 一整句接一整句不算拼接：译文次序不会变 */
  const whole = (x: Node): boolean => { const c = callee(x); if (c) { const e = c === 'T' ? cooked(x.quasi as Node).at(-1)! : str((x.arguments as Node[]).at(c === 'P' ? 2 : 0)) ?? ''; return /[.!?…]["”)]?$/.test(e.replace(/\|~.*$/s, '')); } return str(x) !== null ? /^\s*$/.test(str(x)!) : x.type === 'CallExpression' || x.type === 'ConditionalExpression'; };
  const sum = (n: Node): Node[] => (n.type === 'BinaryExpression' && n.operator === '+' ? [...sum(n.left as Node), ...sum(n.right as Node)] : [n]);
  walk(tree, (n, up) => {
    if (n.type === 'NewExpression' && /Error$/.test(String((n.callee as { name?: string })?.name))) return false;
    if (n.type === 'ImportDeclaration' || n.type === 'ExportAllDeclaration' || n.type.startsWith('TS') && !['TSAsExpression', 'TSSatisfiesExpression', 'TSNonNullExpression'].includes(n.type)) return false;
    const c = callee(n);
    if (c === 'T') { const q = n.quasi as Node; used.add(q); add(cooked(q).reduce((x, y, i) => `${x}{${i - 1}}${y}`), n); }
    else if (c === 't') {
      const pick = (a: Node | undefined): void => { if (!a) return; const s = str(a); used.add(a); if (s !== null) { if (s) add(s, a); return; }
        if (a.type === 'ConditionalExpression') { const t = a.test as Node; if (t.type === 'BinaryExpression' && ['===', '==', '>', '!=='].includes(String(t.operator)) && (t.right as Node).value === 1 && str(a.consequent as Node) !== null) bad('plural', a, src.slice(a.start, a.end)); pick(a.consequent as Node); pick(a.alternate as Node); return; }
        if (a.type === 'LogicalExpression') { pick(a.left as Node); if (str(a.right as Node) !== null) pick(a.right as Node); return; }
        // t({ a: 'A', b: 'B' }[k]) 这种当场查的小表
        if (a.type === 'MemberExpression' || a.type === 'ChainExpression' || a.type === 'ParenthesizedExpression' || a.type.startsWith('TS')) { let o = a; while (o.type !== 'ObjectExpression' && (o.object ?? o.expression)) o = (o.object ?? o.expression) as Node; if (o.type === 'ObjectExpression') { for (const p of o.properties as Node[]) pick(p.value as Node); return; } } bad('dynamic', n, src.slice(n.start, n.end)); };
      pick((n.arguments as Node[])[0]);
    } else if (c === 'P') { const a = n.arguments as Node[], x = str(a[1]), y = str(a[2]); if (x === null || y === null) bad('dynamic', n, src.slice(n.start, n.end)); else { used.add(a[1]!); used.add(a[2]!); add(`${x}|${y}`, n, { n: 1 }); } }
    if (n.type === 'BinaryExpression' && n.operator === '+' && !(up.at(-1)?.type === 'BinaryExpression' && up.at(-1)?.operator === '+')) {
      // 用「 · 」或换行隔开的并列、整句接整句不算拼接；空格、标点、字母接在译文前后就算
      const a = sum(n), i = a.findIndex((x) => callee(x)); if (i >= 0 && a.length > 1 && !a.some((x) => /^\s*[·|/]\s*$|^\n+$/.test(str(x) ?? '')) && a.some((x, j) => j !== i && (str(x) === null ? true : /[\p{L}\s.,:!?…]/u.test(str(x)!))) && !a.every(whole)) bad('concat', n, src.slice(n.start, n.end));
    }
    if (n.type === 'TemplateLiteral' && !used.has(n) && (n.expressions as Node[]).some((x) => callee(x))) { const rest = cooked(n).join('\u0000').replace(/<[^>]*>/g, ''); if (/\p{L}/u.test(rest)) bad('concat', n, src.slice(n.start, n.end)); }
    // 拿给人看的字做判断：换了语言就不灵
    if (n.type === 'CallExpression') { const c0 = n.callee as Node, prop = (x: Node | undefined) => (x?.type === 'MemberExpression' ? String((x.property as { name?: string }).name) : ''), m = prop(c0), shown = (x: Node | undefined) => /^(name|text|desc|title|tip|hint)$/.test(prop(x));
      if (/^(split|startsWith|endsWith|includes|indexOf|match|matchAll|replace|search)$/.test(m) && shown(c0.object as Node) || /^(test|exec)$/.test(m) && shown((n.arguments as Node[])[0])) bad('logic', n, src.slice(n.start, n.end)); }
    const s = str(n); if (s && !used.has(n)) out.lits.push({ v: s, file, line: at(n.start), pos: n.start }); return undefined;
  });
  // 给译者的话：同一行里跟在哪条后面就归哪条；自己占一行的归下一行全部
  for (const m of src.matchAll(/\/\*\s*tl:\s*([\s\S]*?)\*\/|\/\/\s*tl:\s*(.*)$/gm)) {
    const note = (m[1] ?? m[2] ?? '').replace(/\s*\n\s*\*?\s*/g, ' ').trim(), a = at(m.index), b = at(m.index + m[0].length), all: Lit[] = [...out.calls, ...out.lits].filter((x) => isText(x.v)), tie = (x: Lit) => { x.note = x.note ? `${x.note} ${note}` : note; };
    const before = all.filter((x) => x.line === a && x.pos < m.index).sort((x, y) => y.pos - x.pos)[0]; if (before) { tie(before); continue; }
    const same = all.filter((x) => x.line === b && x.pos > m.index).sort((x, y) => x.pos - y.pos)[0]; if (same) { tie(same); continue; } const next = Math.min(...all.filter((x) => x.line > b).map((x) => x.line)); if (next <= b + 2) for (const x of all) if (x.line === next) tie(x);
  }
  return out;
}

let cache: Promise<{ entries: Entry[]; bad: Bad[]; scans: Map<string, Scan> }> | null = null;
/** 抽取全部键。会把数据表按「没有译文」走一遍，所以必须赶在别处引入数据表之前调用，一个进程只算一次 */
export const collect = () => (cache ??= run());
async function run() {
  const scans = new Map(sources().map((f) => [relative(ROOT, f), scanFile(f)])), fromData = new Map<string, { path: string; who?: string }>();
  probe.on = (key, path, owner) => { const o = owner as { who?: string } | null, had = fromData.get(key); if (!had || (!had.path && path)) fromData.set(key, { path, ...(typeof o?.who === 'string' ? { who: o.who } : {}) }); };
  install('xx', { get: () => undefined }); try { await import('../src/i18n/tables'); } finally { probe.on = null; install('en', null); }
  const order = new Map([...scans.keys()].map((f, i) => [f, i])), byLit = new Map<string, Lit[]>(), push = (k: string, l: Lit) => { const a = byLit.get(k); if (a) a.push(l); else byLit.set(k, [l]); };
  // 对白写成 '谁:心情|话'，源文是竖线后面那段
  for (const [f, s] of scans) if (/^src\/(data|sim|world|core)\//.test(f)) for (const l of s.lits) { push(l.v, l); const i = l.v.indexOf('|'); if (i >= 0 && i < 24 && /^[\w:]*$/.test(l.v.slice(0, i))) push(l.v.slice(i + 1), l); }
  const m = new Map<string, Entry & { sort: number }>();
  const put = (k: string, locs: Lit[], extra: Partial<Entry>) => {
    const l = locs[0], at = l ? `${l.file}:${l.line}` : `(${extra.p ?? '?'})`, also = locs.slice(1, 4).map((x) => `${x.file}:${x.line}`).filter((x) => x !== at), note = locs.map((x) => x.note).filter(Boolean)[0], old = m.get(k);
    if (old) { const a = [...new Set([...(old.also ?? []), at, ...also])].filter((x) => x !== old.at).slice(0, 3); if (a.length) old.also = a; if (note && !old.note) old.note = note; if (extra.n) old.n = 1; if (extra.p && !old.p) old.p = extra.p; if (extra.who && !old.who) old.who = extra.who; return; }
    m.set(k, { k, at, ...(also.length ? { also: [...new Set(also)] } : {}), ...(note ? { note } : {}), ...extra, sort: l ? (order.get(l.file) ?? 0) * 1e7 + l.pos : 1e12 });
  };
  for (const s of scans.values()) for (const c of s.calls) if (/\p{L}/u.test(c.v)) put(c.v, [c], c.n ? { n: 1 } : {});
  for (const [k, d] of fromData) { if (m.has(k) && !d.path) continue; put(k, byLit.get(k) ?? [], { ...(d.path ? { p: d.path } : {}), ...(d.who ? { who: d.who } : {}) }); }
  const entries = [...m.values()].sort((a, b) => a.sort - b.sort).map(({ sort: _, ...e }) => { const max = limitOf(e); return max ? { ...e, max } : e; });
  return { entries, bad: [...scans.values()].flatMap((s) => s.bad), scans };
}

/** 界面与玩法代码里像给人看的、却没走词典的字。靠长相猜；确实不用翻的（品牌名、键名）写进 FINE */
const FINE = new Set(['Esc', 'Num', 'Hookwave', 'HOOKWAVE', 'English', 'Unbound', 'Wheel', 'Mouse', 'Equal', 'Minus']), CODE = /[{}<>=;#@$\\/[\]_]|^\.|\d(px|rem|em|ms|s)\b|^(Arrow|Key|Digit|Shift|Control|Escape|Enter|Space|Tab|Page|Numpad|Bracket|Backspace|Delete|Home|End|Alt|Meta|Pointer|Gamepad|Abort|Safari|HW |Arial|Segoe|Roboto|Helvetica)/;
export function bare(scans: Map<string, Scan>, known: ReadonlySet<string>, where = /^src\/(ui|game|main)/): Bad[] {
  const out: Bad[] = []; for (const [f, s] of scans) if (where.test(f)) for (const l of s.lits) { const v = l.v.trim(); if (!known.has(l.v) && !FINE.has(v) && !CJK.test(v) && !CODE.test(v) && !v.includes('","') && /^["'“¿]?(\p{Lu}[\p{Ll}'’]+([ ,.!?:…—-]|$)|\p{L}+ [\p{L}' ]+[.!?…]$|[AI] \p{Ll})/u.test(v)) out.push({ at: `${f}:${l.line}`, what: 'bare', text: v.slice(0, 110) }); } return out;
}

// ───── 译文 ─────
export interface Work { strings: Record<string, string>; old: Record<string, string> }
const TR = LANGS.map((l) => l.id).filter((l) => l !== 'en') as Lang[];
const load = (l: string): Work => { const f = join(DIR, `${l}.json`); if (!existsSync(f)) return { strings: {}, old: {} }; const j = JSON.parse(readFileSync(f, 'utf8')) as Partial<Work>; return { strings: j.strings ?? {}, old: j.old ?? {} }; };
const loadKeys = (): Entry[] => (existsSync(KEYS) ? (JSON.parse(readFileSync(KEYS, 'utf8')) as Entry[]) : []);
const rows = (o: Record<string, string>) => { const a = Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`); return a.length ? `{\n${a.join(',\n')}\n}` : '{}'; };
/** 译文按 keys.json 的次序写，一条一行，好看差异 */
const save = (l: string, w: Work, keys: Entry[]) => { const s: Record<string, string> = {}; for (const e of keys) { const v = w.strings[e.k]; if (v) s[e.k] = v; } writeFileSync(join(DIR, `${l}.json`), `{\n"strings": ${rows(s)},\n"old": ${rows(w.old)}\n}\n`); };
/** 几个人同时往一种语言里并译文，靠建目录互斥 */
const locked = <T>(name: string, f: () => T): T => { const d = join(DIR, `.${name}.lock`), end = Date.now() + 20000; for (;;) { try { mkdirSync(d); break; } catch { if (Date.now() > end) { rmSync(d, { recursive: true, force: true }); continue; } Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60); } } try { return f(); } finally { rmdirSync(d); } };

/** 各语言要几种复数写法；法葡西的 many 只在百万时才用，可以省 */
const FORMS: Record<string, [min: number, max: number]> = { zh: [1, 1], ja: [1, 1], ko: [1, 1], de: [2, 2], es: [2, 3], pt: [2, 3], fr: [2, 3], ru: [3, 4] };
const holes = (s: string) => (s.match(/\{[a-z0-9]+\}/g) ?? []).sort(), wide = (s: string) => [...s].reduce((n, c) => n + (CJK.test(c) || /[\uac00-\ud7af]/.test(c) ? 1.8 : 1), 0);
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
/** 译文的毛病。前缀「!」的是硬伤，不收 */
export function checkOne(l: string, e: Entry, v: string, terms: Terms = {}): string[] {
  const out: string[] = [], src = e.k.replace(/\|~.*$/s, ''), parts = v.split('|'), alone = e.n ? src.split('|') : [src];
  if (/\|~/.test(v)) out.push('!语境标记 |~ 不要写进译文'); else if (e.n) { const [a, b] = FORMS[l] ?? [1, 6]; if (parts.length < a || parts.length > b) out.push(`!要 ${a === b ? a : `${a}~${b}`} 种复数写法，用 | 分开，现在 ${parts.length} 种`); } else if (parts.length > 1 && !src.includes('|')) out.push('!多了竖线');
  const want = new Set(alone.map((x) => holes(x).join())), sole = e.n && alone[0] !== undefined ? new Set([...want, ...alone.map((x) => holes(x).filter((h) => h !== '{0}').join())]) : want; // 「一条」可以不写出数字
  for (const p of e.n ? parts : [v]) if (!sole.has(holes(p).join())) { out.push(`!占位符对不上：要 ${[...want].join(' 或 ') || '无'}，写了 ${holes(p).join() || '无'}`); break; }
  if (/\{[^{}]*\}/.test(v) && !same((v.match(/\{[^{}]*\}/g) ?? []).filter((x) => !/^\{[a-z0-9]+\}$/.test(x)), (src.match(/\{[^{}]*\}/g) ?? []).filter((x) => !/^\{[a-z0-9]+\}$/.test(x)))) out.push('!花括号里多了空格或别的字');
  if ((v.match(/\n/g) ?? []).length !== (src.match(/\n/g) ?? []).length && !e.n) out.push('!换行数不同'); if (/^\s|\s$/.test(v) && !/^\s|\s$/.test(src)) out.push('!首尾多了空格'); if (/\u0001/.test(v)) out.push('!有控制字符'); if (/\p{Extended_Pictographic}/u.test(v.replace(/[©®™↔]/g, ''))) out.push('!有表情符号');
  if (!/^(zh|ja)$/.test(l) && /[\u3040-\u30ff\u4e00-\u9fff]/.test(v)) out.push('!混进了汉字或假名'); if (l === 'zh' && /[\u3040-\u30ff]/.test(v)) out.push('!混进了假名'); if (l !== 'ru' && /[\u0400-\u04ff]/.test(v)) out.push('!混进了西里尔字母');
  if (/  /.test(v)) out.push('连续空格'); if (v === src && /\p{Ll}{3,} \p{Ll}{3,}/u.test(src)) out.push('没有翻'); if (l === 'zh' && /[\u4e00-\u9fff][,.!?:;]/.test(v)) out.push('中文后面用了半角标点');
  const a = Math.max(...parts.map(wide)), b = Math.max(...alone.map(wide)), cap = e.max ? e.max * 1.35 : b * (b < 14 ? 1.9 : b < 40 ? 1.6 : 1.45) + 3; if (a > cap) out.push(`太长：约 ${Math.round(a)} 格，宜在 ${Math.round(cap)} 以内（英文 ${b}）`);
  for (const [en, t] of Object.entries(terms)) { const w = t[l as Lang]; if (w && has(src, en) && !w.split('/').some((x) => v.toLowerCase().includes(x.trim().toLowerCase()))) out.push(`术语：${en} → ${w}`); }
  return out;
}
/** i18n/terms.json：英文术语 → { note, de, ja, … }。译法可用 / 列几种词形（变格、连写），出现任何一种就算 */
export type Terms = Record<string, { note?: string } & Partial<Record<Lang, string>>>;
const loadTerms = (): Terms => (existsSync(TERMS) ? (JSON.parse(readFileSync(TERMS, 'utf8')) as Terms) : {});
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), has = (s: string, term: string) => new RegExp(`(?<![\\p{L}])${esc(term)}(?![\\p{L}])`, 'u').test(s);

async function extract(quiet = false): Promise<Entry[]> {
  // 还没重写的中文条目不进工作文件，免得有人拿去翻
  const all = (await collect()).entries, entries = all.filter((e) => !CJK.test(e.k)); mkdirSync(DIR, { recursive: true });
  return locked('keys', () => {
    const before = loadKeys(), now = new Set(entries.map((e) => e.k)), gone = new Map(before.filter((e) => e.p && !now.has(e.k)).map((e) => [e.p!, e.k])), prev = new Map(before.map((e) => [e.k, e]));
    for (const e of entries) { const w = prev.has(e.k) ? prev.get(e.k)!.was : e.p ? gone.get(e.p) : undefined; if (w) e.was = w; }
    writeFileSync(KEYS, `[\n${entries.map((e) => JSON.stringify(e)).join(',\n')}\n]\n`);
    for (const l of TR) if (existsSync(join(DIR, `${l}.json`))) locked(l, () => { const w = load(l); for (const k of Object.keys(w.strings)) if (!now.has(k)) { w.old[k] = w.strings[k]!; delete w.strings[k]; } else delete w.old[k]; for (const k of Object.keys(w.old)) if (now.has(k) && !w.strings[k]) { w.strings[k] = w.old[k]!; delete w.old[k]; } save(l, w, entries); });
    if (!quiet) console.log(`英文 ${entries.length} 条，${entries.reduce((n, e) => n + e.k.length, 0)} 字符 → ${relative(ROOT, KEYS)}；还有 ${all.length - entries.length} 条是中文，没写进去`);
    return entries;
  });
}
/** 专名：先译这些，后面的稿纸会把已定的名字列在页眉，几个人分头译也不会各叫各的 */
const isName = (e: Entry) => /\.(name|title|nick|alias)$/.test(e.p ?? '');
const flag = (a: string[], f: string) => { const i = a.indexOf(f); return i < 0 ? undefined : a[i + 1]; };

async function main() {
  const [cmd = 'extract', ...a] = process.argv.slice(2), list = a.includes('--list'), langs = (a.filter((x) => (TR as string[]).includes(x)).length ? a.filter((x) => (TR as string[]).includes(x)) : TR.filter((l) => existsSync(join(DIR, `${l}.json`)))) as Lang[];
  if (cmd === 'extract') { await extract(); return; }
  if (cmd === 'bare') {
    const { entries, bad, scans } = await collect(), where = a.filter((x) => !x.startsWith('--')), known = new Set(entries.map((e) => e.k)), all = [...bad, ...bare(scans, known)].filter((b) => !where.length || where.some((w) => b.at.startsWith(w)));
    for (const [w, name] of [['concat', '拼接的句子（译文次序会变，改成一条 T`…`）'], ['plural', '手写的单复数（改用 P）'], ['dynamic', 't() 里不是字面量（抽不出来；数据表里的字已经换过，不用再包）'], ['logic', '拿文字内容做判断或切分（换了语言就不灵，改用 id 或单独的字段；非认关键词不可的用 english()）'], ['bare', '像是没走词典的字（靠猜，有误报）']] as const) { const r = all.filter((b) => b.what === w); console.log(`\n${name}：${r.length} 处`); for (const b of r) console.log(`  ${b.at}  ${b.text}`); } return;
  }
  if (cmd === 'check') {
    const keys = await extract(), terms = loadTerms(), src: (Issue & { e: Entry })[] = keys.flatMap((e) => lint(e).map((i) => ({ ...i, e }))); const kinds = new Map<string, number>(); for (const i of src) kinds.set(i.rule, (kinds.get(i.rule) ?? 0) + 1);
    console.log(`英文源文：${src.length} 处毛病 ${[...kinds].map(([k, n]) => `${k} ${n}`).join('，')}`); if (list) for (const i of src) console.log(`  ${i.rule} ${i.e.at}  ${i.why}  「${i.e.k.slice(0, 120)}」`);
    let hard = 0; for (const l of langs) { const w = load(l), miss = keys.filter((e) => !w.strings[e.k]), odd = keys.filter((e) => w.strings[e.k]).map((e) => ({ e, r: checkOne(l, e, w.strings[e.k]!, terms) })).filter((x) => x.r.length), h = odd.filter((x) => x.r.some((r) => r[0] === '!')).length; hard += h;
      console.log(`${l}：译了 ${keys.length - miss.length}/${keys.length}，缺 ${miss.length}，旧译文 ${Object.keys(w.old).length}，硬伤 ${h}，提醒 ${odd.length - h}`); if (list) for (const x of odd) console.log(`  ${x.e.at}  ${x.r.join('；')}\n    ${x.e.k}\n    ${w.strings[x.e.k]}`); }
    if (hard) process.exitCode = 1; return;
  }
  if (cmd === 'todo') {
    const l = langs[0]; if (!l || !(a as string[]).includes(l)) throw new Error('要写明语言，如 todo de'); const keys = await extract(true), w = load(l), terms = loadTerms(); let r = keys.filter((e) => a.includes('--all') || !w.strings[e.k]); const part = flag(a, '--part'); if (part) { const [i, n] = part.split('/').map(Number) as [number, number], size = Math.ceil(r.length / n); r = r.slice((i - 1) * size, i * size); }
    const hit = Object.entries(terms).filter(([en]) => r.some((e) => has(e.k, en))).map(([en, t]) => [en, { ...(t.note ? { note: t.note } : {}), ...(t[l] ? { [l]: t[l] } : {}) }]);
    console.log(JSON.stringify({ lang: l, forms: FORMS[l], terms: Object.fromEntries(hit), items: r.map((e) => ({ k: e.k, at: e.at, ...(e.p ? { p: e.p } : {}), ...(e.who ? { who: e.who } : {}), ...(e.note ? { note: e.note } : {}), ...(e.n ? { n: 1 } : {}), ...(w.strings[e.k] ? { v: w.strings[e.k] } : {}), ...(e.was && w.old[e.was] ? { was: e.was, wasV: w.old[e.was] } : {}) })) }, null, 1)); return;
  }
  if (cmd === 'sheet') {
    const l = langs[0], dir = flag(a, '--dir'), size = Number(flag(a, '--size') ?? 14000); if (!l || !(a as string[]).includes(l) || !dir) throw new Error('用法：sheet de --dir 目录'); const keys = await extract(true), w = load(l), terms = loadTerms(), r = keys.filter((e) => (a.includes('--all') || !w.strings[e.k]) && (!a.includes('--names') || isName(e))), named = keys.filter((e) => isName(e) && w.strings[e.k] && e.k.length > 3);
    // 同一条任务、同一个人的话排在一起，译的人才接得上语气
    const head = (e: Entry) => (e.p ? e.p.split('.').slice(0, 2).join('.') : e.at.replace(/:\d+$/, '')), sheets: string[][] = [[]]; let n = 0, last = '';
    for (const e of r) { const h = head(e); if (h !== last && n > size) { sheets.push([]); n = 0; last = ''; } const cur = sheets[sheets.length - 1]!; if (h !== last) { cur.push(`# ${h}`); last = h; } const tail = e.p?.split('.').slice(2).join('.'), old = w.strings[e.k] ?? (e.was ? w.old[e.was] : undefined), more = [tail, e.who && `说话人 ${e.who}`, e.n && '带数量', e.note, old && `旧译 ${old}`].filter(Boolean).join(' · '); cur.push(`${hash(e.k).toString(36)}\t${e.k.replace(/\n/g, '⏎')}${more ? `\t〔${more.replace(/\n/g, '⏎')}〕` : ''}`); n += e.k.length + 24; }
    mkdirSync(resolve(dir), { recursive: true }); sheets.forEach((x, i) => { const text = x.join('\n'), t = Object.entries(terms).filter(([en]) => has(text, en)).map(([en, v]) => `${en} = ${v[l] ?? '？'}`).concat(named.filter((e) => !terms[e.k] && text.includes(e.k)).map((e) => `${e.k} = ${w.strings[e.k]}`)); writeFileSync(join(resolve(dir), `${l}-${String(i + 1).padStart(2, '0')}.txt`), `定译：${t.join('； ')}\n${text}\n`); });
    console.log(`${l}：缺 ${r.length} 条，切成 ${sheets.length} 张 → ${dir}`); return;
  }
  if (cmd === 'put') {
    const l = a[0] as Lang, f = a[1]; if (!TR.includes(l) || !f) throw new Error('用法：put de 译文.json'); const keys = loadKeys(), by = new Map(keys.map((e) => [e.k, e])), terms = loadTerms(), raw = readFileSync(resolve(f), 'utf8'), ids = new Map(keys.map((e) => [hash(e.k).toString(36), e.k])), j = (f.endsWith('.txt') ? raw.split(/\r?\n/).filter((x) => x.includes('\t') && x[0] !== '#').map((x) => { const [id, v] = x.split('\t') as [string, string]; return { k: ids.get(id.trim()) ?? `（编号 ${id}）`, v: v.trim().replace(/ *⏎ */g, '\n') }; }) : JSON.parse(raw)) as Record<string, string> | { k: string; v?: string }[] | { items: { k: string; v?: string }[] };
    const arr = Array.isArray(j) ? j : Array.isArray((j as { items?: unknown }).items) ? (j as { items: { k: string; v?: string }[] }).items : Object.entries(j as Record<string, string>).map(([k, v]) => ({ k, v })); let ok = 0, no = 0, soft = 0;
    locked(l, () => { const w = load(l); for (const { k, v } of arr) { if (!v) continue; const e = by.get(k); if (!e) { no++; console.log(`退回：没有这个键 「${k.slice(0, 100)}」`); continue; } const r = checkOne(l, e, v, terms); if (r.some((x) => x[0] === '!')) { no++; console.log(`退回：${r.join('；')}\n    ${k}\n    ${v}`); continue; } if (r.length) { soft++; console.log(`收下，留意：${r.join('；')}\n    ${k}\n    ${v}`); } w.strings[k] = v; delete w.old[k]; ok++; } save(l, w, keys); });
    console.log(`${l}：收下 ${ok}（其中 ${soft} 条有提醒），退回 ${no}`); if (no) process.exitCode = 1; return;
  }
  if (cmd === 'pack') {
    const keys = await extract(), hs = new Map<number, string>(); for (const e of keys) { const h = hash(e.k); if (hs.has(h)) throw new Error(`散列相撞：「${hs.get(h)}」与「${e.k}」，改动其中一条的字`); hs.set(h, e.k); }
    const b = Buffer.alloc(keys.length * 4); keys.forEach((e, i) => b.writeUInt32LE(hash(e.k), i * 4)); rmSync(PACKS, { recursive: true, force: true }); let total = 0;
    const write = (n: string, s: string) => { mkdirSync(PACKS, { recursive: true }); total += s.length; writeFileSync(join(PACKS, `${n}.ts`), `// 由 tools/i18n.ts pack 生成，不要手改\nexport default '${s}';\n`); };
    for (const f of readdirSync(DIR)) { const l = /^(\w\w)\.json$/.exec(f)?.[1]; if (!l || !(TR as string[]).includes(l)) continue; const w = load(l), v = keys.map((e) => { const x = w.strings[e.k]; return x && !checkOne(l, e, x).some((r) => r[0] === '!') ? x : ''; }), n = v.filter(Boolean).length; if (n < keys.length * 0.98 && !a.includes('--force')) { console.log(`${l}：只译了 ${n}/${keys.length}，不进包`); continue; } const s = deflateRawSync(v.join(SEP), { level: 9, memLevel: 9 }).toString('base64'); write(l, s); console.log(`${l}：${n}/${keys.length}，${(s.length / 1024).toFixed(0)} KB`); }
    if (total) { write('keys', b.toString('base64')); console.log(`合计 ${(total / 1024).toFixed(0)} KB`); } return;
  }
  throw new Error('不认得的子命令 ' + cmd);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().then(() => process.exit(process.exitCode ?? 0), (e: unknown) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
