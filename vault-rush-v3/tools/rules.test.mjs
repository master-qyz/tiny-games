// 源码规矩：前两版踩过的坑和总图里拍死的规矩，能自动查的都在这。每条失败时直接报 文件:行。
// 老文件还没改完的记在 OLD 里：只许变少，不许变多，新文件一处都不许有。改干净的那一行顺手删掉。
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { registry } from './drive.mjs';
import { DEBT, HAN, ROOT, missing, scanAll, tally, walk } from './zh-scan.mjs';

const rel = (f) => relative(ROOT, f).replaceAll('\\', '/'), read = (f) => readFileSync(f, 'utf8');
const SRC = walk(join(ROOT, 'src')).map((f) => ({ f: rel(f), src: read(f) })), JS = SRC.filter((x) => x.f.endsWith('.js')), CSS = SRC.filter((x) => x.f.endsWith('.css')), TOOLS = walk(join(ROOT, 'tools')).filter((f) => /\.(m?js|css)$/.test(f)).map((f) => ({ f: rel(f), src: read(f) }));
/** 去掉注释，行号不变 */
const bare = (s) => s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');
/** 找出现的地方：[{ f, at, line }] */
const hits = (files, re, { raw = false, skip = null } = {}) => files.flatMap(({ f, src }) => { const all = src.split('\n'); return (raw ? src : bare(src)).split('\n').flatMap((l, i) => (re.test(l) && !skip?.(all[i], f) ? [{ f, at: `${f}:${i + 1}`, line: all[i].trim().slice(0, 100) }] : [])); });
const none = (list, why) => assert.deepEqual(list.map((x) => `${x.at}  ${x.line}`), [], why);
/** 和欠账比：不许比表里多。返回还剩几处 */
const debt = (list, old, why) => { const by = tally(list.map((x) => ({ file: x.f }))); for (const [f, n] of Object.entries(by)) assert.ok(n <= (old[f] || 0), `${why}：${f} 有 ${n} 处，最多 ${old[f] || 0} 处\n${list.filter((x) => x.f === f).map((x) => `  ${x.at}  ${x.line}`).join('\n')}`); return list.length; };

const OLD = {
  // 1G、1H 换成 S.rng() / E.rng()；纯画面的粒子在那一行行尾写 // 粒子
  random: { 'src/heist/heist.js': 3, 'src/heist/heavy.js': 2, 'src/heist/guards.js': 5, 'src/heist/carry.js': 7, 'src/heist/van.js': 6, 'src/heist/crack.js': 2, 'src/heist/crew.js': 4, 'src/heist/items.js': 2, 'src/heist/hazards.js': 2, 'src/heist/player.js': 1, 'src/escape/traffic.js': 8, 'src/escape/obstacles.js': 1, 'src/escape/finale.js': 2, 'src/escape/van.js': 3, 'src/escape/effects.js': 4, 'src/escape/crowd.js': 3, 'src/escape/police.js': 8, 'src/escape/bodies.js': 1, 'src/escape/escape.js': 9, 'src/escape/solids.js': 2 },
  value: { 'src/heist/van.js': 2 },
};
const Q = `['"\`]`;

test('单文件不超过 600 行', () => { none([...SRC, ...TOOLS].filter((x) => x.src.split('\n').length > 601).map((x) => ({ at: x.f, line: `${x.src.split('\n').length} 行` })), '拆开'); });
test('data、game 是纯数据纯逻辑：不碰 three、不碰页面', () => {
  none(hits(JS.filter((x) => /^src\/(data|game)\//.test(x.f)), new RegExp(`from ${Q}three|\\bdocument\\.|\\bwindow\\.|\\bnavigator\\.`)), 'node 测试要能直接 import');
});
test('量位置用 boxOf / pointOf：页面被系统放大时原始坐标是错的', () => { none(hits(JS, /getBoundingClientRect/, { skip: (l, f) => f === 'src/core/screen.js' }), '用 core/screen.js 的 boxOf'); });
test('不用 scrollIntoView：iOS 会带着外层页面一起滚', () => { none(hits(JS, /scrollIntoView/), '用 focus.set，或者自己算 scrollTop'); });
test('随机：银行和撤离里只准用这一单的随机数（粒子除外）', () => { debt(hits(JS.filter((x) => /^src\/(heist|escape)\//.test(x.f)), /Math\.random/, { skip: (l) => /\/\/.*粒子/.test(l) }), OLD.random, '换成 S.rng() / E.rng()；粒子在行尾写 // 粒子'); });
test('随机：老文件全部换完', { todo: '1G、1H 换完就绿，那时把 OLD.random 清空' }, () => {
  const left = tally(hits(JS.filter((x) => /^src\/(heist|escape)\//.test(x.f)), /Math\.random/, { skip: (l) => /\/\/.*粒子/.test(l) }).map((x) => ({ file: x.f }))); assert.equal(Object.keys(left).length, 0, '同一个种子两次进场要一模一样，还剩：' + Object.entries(left).map(([f, n]) => `${f} ${n} 处`).join('、'));
});
test('加价只有 game/price.js 一处：插件里不许 value *=', () => {
  const re = /(?<!\bu\w*\.)\bvalue\s*\*=/, mods = /^src\/(heist|escape)\/(mods|rooms|big|finale|chase|show)\//; none(hits(JS.filter((x) => mods.test(x.f)), re), '加价写进 took 里交给 price.js'); debt(hits(JS.filter((x) => /^src\/(heist|escape|street)\//.test(x.f) && !mods.test(x.f)), re), OLD.value, '加价归 price.js');
});
test('存档：老存档键只读，localStorage 只有存档和偏好两处碰', () => {
  for (const x of [...JS, ...TOOLS.filter((t) => !/\.test\.mjs$/.test(t.f))]) if (/vault-rush-save-v[12]/.test(bare(x.src))) assert.ok(/^(src\/core\/prefs\.js|src\/game\/save\.js)$/.test(x.f), `${x.f} 不该认识老存档键`);
  none(hits([...JS, ...TOOLS], new RegExp(`setItem\\(\\s*${Q}vault-rush-save-v[12]|setItem\\([^,]*\\bOLD\\b`)), 'V1、V2 的存档一个字节都不许改');
  none(hits(JS, /\blocalStorage\b/, { skip: (l, f) => /^src\/(core\/(prefs|platform)|game\/(save|state))\.js$/.test(f) }), '走 core/prefs.js 或 state'); none(hits(JS, /\bsessionStorage\b/, { skip: (l, f) => /^src\/(core\/(prefs|platform)|game\/(save|state)|main|trial\/log)\.js$/.test(f) }), '同上');
});
test('焦点框不许去掉：手柄、键盘的人要看得见自己停在哪', () => { none(hits(CSS, /outline:\s*(none|0)\b/, { skip: (l) => /^#gl\b/.test(l.trim()) }), '样子在 ui/platform.css 里统一画'); });
test('按键不写死：说“按 E”的地方走 key() / keyed("{action}")', () => { none(hits(JS.filter((x) => /^src\/(street|game|data|ui)\//.test(x.f) && x.f !== 'src/ui/keyArt.js'), /按住? ?[EQ] ?键|按空格|[Pp]ress (E|Q|Space)\b|[Hh]old (E|Q|Space)\b/), '手柄和触屏上没有 E 键'); });
test('中文：新文件一处不漏，老文件只许变少（表在 tools/zh-debt.json）', () => {
  const old = JSON.parse(read(DEBT)), need = missing(scanAll()), now = tally(need); for (const [f, n] of Object.entries(now)) assert.ok(n <= (old[f] || 0), `${f} 有 ${n} 处中文没配英文，最多 ${old[f] || 0} 处\n${need.filter((x) => x.file === f).slice(-8).map((x) => `  ${f}:${x.line} [${x.kind}] ${x.text.slice(0, 60)}`).join('\n')}`);
  for (const f of Object.keys(old)) assert.ok(existsSync(join(ROOT, f)), `${f} 已经没有了，跑一遍 node tools/zh-scan.mjs --debt 更新欠账表`);
});
test('字体：英文模式下照画的中文招牌，每个字都在要下载的那一小份里', async () => {
  const { KEEP } = await import('../src/core/fonts.js'), miss = new Set(); for (const x of JS.filter((y) => /^src\/(art|heist|escape|street)\//.test(y.f))) for (const m of x.src.matchAll(/\bZ\((['"`])((?:(?!\1).)*)\1\)/g)) for (const c of m[2]) if (HAN.test(c) && !KEEP.includes(c)) miss.add(`${x.f} ${c}`); assert.deepEqual([...miss], [], '补进 core/fonts.js 的 KEEP');
});
test('登记表读得出来，id 不重', async () => {
  for (const dir of ['pages', 'scenes']) for (const x of await registry(dir)) { assert.ok(x.id && x.kind, `tools/${dir}/${x.from}.js 有一条没写 id 或 kind`); assert.equal(typeof (dir === 'pages' ? x.open : x.run), 'function', `tools/${dir}/${x.from}.js 的 ${x.id} 没有${dir === 'pages' ? ' open' : ' run'}`); }
  const B = JSON.parse(read(join(ROOT, 'tools/budget.json'))); for (const s of await registry('scenes')) assert.ok(B[s.kind], `画面 ${s.id} 的 kind「${s.kind}」在 budget.json 里没有`);
});
