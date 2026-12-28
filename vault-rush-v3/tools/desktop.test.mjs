// 桌面壳：存档怎么写成文件、断电和磁盘满时会不会丢、窗口放哪、字体和打包脚本有没有漏。
// 全是纯逻辑，不开 Electron；真的打开一遍在 desktop/smoke.cjs。没装 desktop/ 的依赖也能跑（用到裁字体库的那几条会跳过）。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { State } from '../src/game/state.js';
import { KEY, BAK } from '../src/game/save.js';
import { PREF_KEY } from '../src/core/prefs.js';

const DESK = fileURLToPath(new URL('../desktop/', import.meta.url)), ROOT = path.join(DESK, '..'), need = createRequire(import.meta.url), read = (f) => fs.readFileSync(path.join(DESK, f), 'utf8');
const { open } = need('../desktop/save.cjs'), { place, size, sized, lang, USUAL } = need('../desktop/win.cjs');
const dirs = [], tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'vr-desk-')); dirs.push(d); return d; }; test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const at = (d, k = KEY) => path.join(d, k + '.json'), put = (n) => JSON.stringify({ v: 1, n, pad: '金'.repeat(300) }), num = (t) => (t === null ? null : JSON.parse(t).n);
/** 走得动的钟 */
const clock = () => { let t = 1e6; const now = () => t; now.skip = (ms) => { t += ms; }; return now; };
/** 照 preload.cjs 的脾气包成 localStorage 的样子：存不进去就抛错 */
const storage = (s) => ({ getItem: (k) => s.read(k), setItem: (k, v) => { if (!s.write(k, String(v))) throw new Error('save not written'); }, removeItem: (k) => s.del(k) });

// ---------- 存档文件 ----------
test('写了能读回，没有就是 null', () => { const d = tmp(), s = open(d); assert.equal(s.read(KEY), null); assert.ok(s.write(KEY, put(1))); assert.equal(num(s.read(KEY)), 1); assert.equal(num(open(d).read(KEY)), 1); assert.deepEqual(fs.readdirSync(d), [KEY + '.json'], '临时文件要收走'); });
test('备份两分钟挪一次：.bak 是上一份，.bak2 是再上一份', () => {
  const d = tmp(), now = clock(), s = open(d, { now }), bak = (x) => num(fs.readFileSync(at(d) + x, 'utf8')); s.write(KEY, put(1)); s.write(KEY, put(2)); assert.ok(!fs.existsSync(at(d) + '.bak'), '两分钟内不挪');
  now.skip(121e3); s.write(KEY, put(3)); assert.equal(bak('.bak'), 2); now.skip(121e3); s.write(KEY, put(4)); assert.deepEqual([bak('.bak'), bak('.bak2'), num(s.read(KEY))], [3, 2, 4]);
});
test('主档坏了读上一份；接着存，坏的不会进备份', () => {
  const d = tmp(), now = clock(); open(d, { now }).write(KEY, put(1)); open(d, { now }).write(KEY, put(2)); // 每次开机头一回存都会挪一次备份
  for (const junk of ['', '{"v":1,"n":', '\0'.repeat(900), 'null']) {
    fs.writeFileSync(at(d), junk); const s = open(d, { now }); assert.equal(num(s.read(KEY)), 1, JSON.stringify(junk.slice(0, 12))); assert.deepEqual([s.trouble.what, s.trouble.from], ['bak', '.bak']);
    assert.ok(s.write(KEY, put(3))); assert.equal(num(s.read(KEY)), 3); assert.equal(num(fs.readFileSync(at(d) + '.bak', 'utf8')), 1);
  }
});
test('主档和上一份都坏，读再上一份；主档没了也一样', () => { const d = tmp(); fs.writeFileSync(at(d) + '.bak', '{'); fs.writeFileSync(at(d) + '.bak2', put(7)); assert.equal(num(open(d).read(KEY)), 7); fs.writeFileSync(at(d), 'x'); assert.equal(num(open(d).read(KEY)), 7); });
test('三份都坏：当新档开始，坏的留着，最多留三份', () => {
  const d = tmp(), now = clock(); for (const x of ['.bak', '.bak2']) fs.writeFileSync(at(d) + x, 'x');
  for (let i = 0; i < 5; i++) { now.skip(1000); fs.writeFileSync(at(d), 'x' + i); const s = open(d, { now }); assert.equal(s.read(KEY), null); assert.equal(s.trouble.what, 'lost'); }
  const left = fs.readdirSync(d).filter((f) => f.includes('.broken-')).sort(); assert.equal(left.length, 3); assert.equal(fs.readFileSync(path.join(d, left.at(-1)), 'utf8'), 'x4', '留的是最近三份'); assert.ok(left.every((f) => !f.endsWith('.json')), '云存档只收 .json，坏的不该传上去');
});
test('断电：写到任何一步停下来，重开读到的不是旧的就是新的，绝不会没有', () => {
  const OPS = ['openSync', 'writeFileSync', 'fsyncSync', 'closeSync', 'renameSync', 'copyFileSync', 'rmSync', 'mkdirSync']; let steps = 0;
  for (let stop = 1; stop < 60; stop++) {
    const d = tmp(), now = clock(), s0 = open(d, { now }); for (let i = 1; i <= 3; i++) { s0.write(KEY, put(i)); now.skip(121e3); }
    let n = 0, dead = false; const io = { ...fs }; for (const k of OPS) io[k] = (...a) => { if (dead) throw new Error('没电了'); if (++n === stop) { dead = true; if (k === 'writeFileSync') fs.writeFileSync(a[0], a[1].slice(0, 20)); if (k === 'copyFileSync') fs.writeFileSync(a[1], fs.readFileSync(a[0], 'utf8').slice(0, 20)); throw new Error('没电了'); } return fs[k](...a); }; // 写文件和拷文件停在一半
    n = 0; const s = open(d, { io, now }); s.write(KEY, put(4)); const got = num(open(d).read(KEY)); assert.ok(got === 3 || got === 4, `第 ${stop} 步断电，读到 ${got}`); if (!dead) { assert.equal(got, 4); steps = stop; break; }
  } assert.ok(steps > 6, '一次存档至少有这么多步：' + steps);
});
test('磁盘满、没权限：返回 false 不抛错，原来那份不动，临时文件收走', () => {
  const d = tmp(); open(d).write(KEY, put(1)); const io = { ...fs, writeFileSync: () => { throw Object.assign(new Error('满了'), { code: 'ENOSPC' }); } }, s = open(d, { io }); assert.equal(s.write(KEY, put(2)), false); assert.deepEqual([s.trouble.what, s.trouble.why], ['write', 'ENOSPC']); assert.equal(num(s.read(KEY)), 1); assert.deepEqual(fs.readdirSync(d), [KEY + '.json']);
  const f = path.join(tmp(), '是个文件'); fs.writeFileSync(f, ''); assert.equal(open(f).write(KEY, put(1)), false, '目录的位置被文件占着');
});
test('备份挪不成不耽误存档', () => { const d = tmp(); open(d).write(KEY, put(1)); const s = open(d, { io: { ...fs, copyFileSync: () => { throw Object.assign(new Error(), { code: 'EBUSY' }); } } }); assert.ok(s.write(KEY, put(2))); assert.equal(num(s.read(KEY)), 2); });
test('文件被杀毒软件占着：改名、读取都会再试几次', () => {
  const d = tmp(); let a = 2, b = 2; const busy = () => Object.assign(new Error('占着'), { code: 'EPERM' }), io = { ...fs, renameSync: (...x) => { if (a-- > 0) throw busy(); fs.renameSync(...x); }, readFileSync: (...x) => { if (b-- > 0) throw busy(); return fs.readFileSync(...x); } };
  const s = open(d, { io }); assert.ok(s.write(KEY, put(5))); b = 2; assert.equal(num(s.read(KEY)), 5);
});
test('玩到一半存档目录被删了，自己重新建', () => { const d = path.join(tmp(), 'saves'), s = open(d); s.write(KEY, put(1)); fs.rmSync(d, { recursive: true }); assert.ok(s.write(KEY, put(2))); assert.equal(num(s.read(KEY)), 2); });
test('不是 JSON 的不收；键名出不了目录；删就连备份一起删', () => {
  const d = tmp(), s = open(d); for (const x of ['null', '', '{', 'abc', undefined]) assert.equal(s.write(KEY, x), false); s.write('../../x', '{}'); assert.deepEqual(fs.readdirSync(d), ['______x.json']); s.del('../../x');
  s.write(KEY, put(1)); open(d).write(KEY, put(2)); s.del(KEY); assert.equal(s.read(KEY), null); assert.deepEqual(fs.readdirSync(d), []);
});

// ---------- 游戏真的用它存一遍 ----------
test('游戏的 State 直接用：存、重开、主档坏了接着玩', () => {
  const d = tmp(), a = new State(storage(open(d))); assert.ok(a.canPersist); assert.equal(a.load(), false); a.d.cash = 100; assert.ok(a.save()); assert.deepEqual(fs.readdirSync(d), [KEY + '.json'], '试写用的那个键要删干净');
  const b = new State(storage(open(d))); assert.ok(b.load()); assert.equal(b.d.cash, 100); b.d.cash = 200; assert.ok(b.save()); fs.writeFileSync(at(d), fs.readFileSync(at(d), 'utf8').slice(0, 30)); // 写到一半断电
  const c = new State(storage(open(d))); assert.ok(c.load()); assert.equal(c.d.cash, 100); c.d.cash = 300; assert.ok(c.save()); assert.equal(JSON.parse(open(d).read(KEY)).cash, 300);
});
test('文件三份全坏，还有游戏自己那份备份顶着，并且告诉玩家', () => {
  const d = tmp(), a = new State(storage(open(d))); a.d.cash = 50; a.d.stat.runs = 3; a.save(); a.reset(); assert.ok(fs.existsSync(at(d, BAK))); for (const x of ['', '.bak', '.bak2']) fs.writeFileSync(at(d) + x, '坏');
  const b = new State(storage(open(d))); assert.ok(b.load()); assert.equal(b.from, 'bak'); assert.equal(b.d.cash, 50);
});
test('写不进去：页面知道（canPersist 变 false），能写了又回来', () => {
  const d = path.join(tmp(), 's'), s = open(d), a = new State(storage(s)); a.d.cash = 1; assert.ok(a.save()); fs.rmSync(d, { recursive: true }); fs.writeFileSync(d, ''); a.d.cash = 2; assert.equal(a.save(), false); assert.equal(a.canPersist, false); assert.equal(new State(storage(open(d))).canPersist, false); fs.rmSync(d); assert.ok(a.save()); assert.ok(a.canPersist);
});

// ---------- 窗口 ----------
const A = { x: 0, y: 0, width: 1920, height: 1040 }, B = { x: 1920, y: 0, width: 2560, height: 1400 }, F = { width: 16, height: 39 };
test('窗口：头一次在主屏正中，比屏幕大就缩到放得下', () => {
  assert.deepEqual(size('1600x900'), { width: 1600, height: 900 }); for (const x of ['full', '', undefined, 'x', '9x9']) { assert.equal(sized(x), false); assert.deepEqual(size(x), size(USUAL)); }
  const p = place('1280x720', {}, [A, B]); assert.deepEqual([p.width, p.height, p.x], [1280, 720, 320]); assert.ok(p.y > 0 && p.y < 200); const q = place('2560x1440', {}, [A]); assert.ok(q.width <= A.width && q.height < A.height, '标题栏也要在屏幕里');
});
test('窗口：拖过的地方记得住；换了档在同一块屏幕正中重开；屏幕拔了回主屏', () => {
  const mem = { mode: '1280x800', bounds: { x: 2100, y: 50, width: 1100, height: 700 }, frame: F, max: false }; assert.deepEqual(place('1280x800', mem, [A, B]), { x: 2100, y: 50, width: 1100, height: 700, max: false }); assert.deepEqual(place('full', mem, [A, B]).x, 2100, '全屏开也放在原来那块屏幕上');
  const p = place('1600x900', mem, [A, B]); assert.equal(p.width, 1600); assert.ok(p.x > B.x && p.x + 1600 < B.x + B.width); const q = place('1280x800', mem, [A]); assert.deepEqual([q.width, q.height], [1280, 800]); assert.ok(q.x >= 0 && q.x + q.width <= A.width); assert.equal(place('1280x800', { ...mem, max: true }, [A, B]).max, true);
});
test('窗口：拖出屏幕一截的拉回来；记坏了的当没有', () => {
  const p = place('1280x800', { mode: '1280x800', bounds: { x: 1300, y: -20, width: 1280, height: 800 }, frame: F }, [A]); assert.deepEqual([p.x, p.y], [A.width - 1280 - F.width, 0]);
  for (const bounds of [null, {}, { x: NaN, y: 0, width: 5, height: 5 }, { x: 0, y: 0, width: 0, height: 0 }]) { const q = place('1280x800', { mode: '1280x800', bounds }, [A]); assert.ok([q.x, q.y, q.width, q.height].every(Number.isInteger)); assert.equal(q.width, 1280); }
});
test('语言：系统列表里先出现的中文或英文', () => { assert.equal(lang(['zh-TW', 'en-US']), 'zh-TW'); assert.equal(lang(['ja-JP', 'en-US', 'zh-CN']), 'en-US'); assert.equal(lang(['ja-JP']), 'ja-JP'); assert.equal(lang([]), 'en'); assert.equal(lang(undefined), 'en'); });

// ---------- 接口和打包 ----------
test('壳给页面的口子，和游戏里用到的对得上', () => {
  const pre = read('preload.cjs'), src = fs.readFileSync(path.join(ROOT, 'src/core/platform.js'), 'utf8'); for (const [, k] of src.matchAll(/\bD\??\.(\w+)/g)) assert.match(pre, new RegExp(`^  .*\\b${k}\\b`, 'm'), `platform.js 用到 desktop.${k}，preload.cjs 没给`);
  for (const k of ['prefs', 'lang', 'deck']) assert.ok(pre.includes(k + ':')); assert.ok(pre.includes(`'${PREF_KEY}'`), '偏好的键名要和 core/prefs.js 一样');
  const main = read('main.cjs'), sent = [...pre.matchAll(/R\.(?:send|sendSync|invoke)\('(vr:\w+)'/g)].map((m) => m[1]); for (const k of new Set(sent)) assert.match(main, new RegExp(`ipcMain\\.(on|handle)\\('${k}'`), `main.cjs 没接 ${k}`); assert.ok(!/vault-rush-save-v[12]/.test(pre + main), '老存档键跟桌面版没关系');
});
test('外网全拦：只放行自己的文件', () => { const re = new RegExp(/cancel: !\/(.+?)\/\.test\(d\.url\)/.exec(read('main.cjs'))[1].replaceAll('\\/', '/')); for (const u of ['file:///a/index.html', 'data:image/png;base64,', 'blob:null/1']) assert.ok(re.test(u), u); for (const u of ['https://fonts.googleapis.com/css2', 'http://a.b', 'ws://a', 'ftp://a']) assert.ok(!re.test(u), u); });
test('index.html 换得成桌面版：字体指到包里，没有外网的 link', async () => {
  const { dress } = await import('../desktop/pack.mjs'), html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), out = dress(html); assert.match(out, /id="fonts-pre" href="fonts\/fonts\.css"/); assert.ok(!/<link[^>]*(href="https?:|rel="manifest)/.test(out)); assert.throws(() => dress('<html></html>'), /fonts-pre/);
});
test('字体：游戏里写到的每一套都随包带着，许可证也在', async (t) => {
  if (!fs.existsSync(path.join(DESK, 'node_modules/subset-font'))) { t.skip('desktop/ 没装依赖'); return; }
  const { FONTS, css, used, common } = await import('../desktop/fonts.mjs'), have = new Set(FONTS.map((f) => f.family)), html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), js = fs.readFileSync(path.join(ROOT, 'src/core/fonts.js'), 'utf8');
  for (const [, name, w] of (html + js).matchAll(/family=([\w+]+)(?::wght@([\d;]+))?/g)) { const f = name.replaceAll('+', ' '); assert.ok(have.has(f), `网页版用了 ${f}，桌面版没带`); for (const x of (w || '').split(';').filter(Boolean)) assert.ok(FONTS.some((y) => { const [a, b = a] = y.weight.split(' ').map(Number); return y.family === f && a <= +x && +x <= b; }), `${f} 少了 ${x} 这一档粗细`); }
  assert.equal(css().match(/@font-face/g).length, FONTS.length); assert.ok(!/https?:/.test(css())); const all = common(); assert.equal(all.length, 3755); assert.ok(all.startsWith('啊阿') && all.endsWith('座')); assert.deepEqual(used('a 金b猫金\n✕，'), ['金', '猫', '✕', '，']);
  for (const f of ['Barlow', 'LilitaOne', 'NotoSansSC', 'NotoSansSymbols2', 'ZCOOLQingKeHuangYou']) assert.match(read(`licenses/${f}-OFL.txt`), /SIL OPEN FONT LICENSE/i); assert.match(read('licenses/three-MIT.txt'), /MIT/);
});
test('依赖和安装包进不了版本库；版本号写死', () => {
  const ig = read('.gitignore').split('\n'); for (const x of ['node_modules/', 'app/', 'out/', '.cache/']) assert.ok(ig.includes(x), x); const p = JSON.parse(read('package.json')); for (const [k, v] of Object.entries(p.devDependencies)) assert.match(v, /^\d+\.\d+\.\d+$/, `${k} 要写死版本，别人装出来才一样`); assert.ok(!p.dependencies, '不带运行时依赖');
  assert.ok(fs.statSync(path.join(DESK, 'linux-launch.sh')).mode & 0o100, 'linux-launch.sh 要能执行'); for (const f of ['icon.png', 'icon.ico', 'icon.icns']) assert.ok(fs.statSync(path.join(DESK, 'icon', f)).size > 10000, f);
});
test('壳的单文件也不超过 600 行', () => { for (const f of fs.readdirSync(DESK).filter((x) => /\.(cjs|mjs)$/.test(x))) assert.ok(read(f).split('\n').length <= 601, f); });
