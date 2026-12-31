// 打包。产物在 out/，不进版本库。
//   node pack.mjs                       这台机器能打的都打（Linux、Windows；在苹果电脑上再加苹果版）
//   node pack.mjs --only=linux          只打一个：linux | win | mac | none（none：只把 app/ 拼好，给 npm start 用）
//   node pack.mjs --keep                不重新构建游戏，用 app/game 里现成的那份
//   node pack.mjs --zip                 顺便压成一个文件（传 Steam 用不着，发给人试玩时用）
// 步骤：① 构建网页版 → app/game/index.html ② 重扫里面的字，裁字体放到旁边 ③ 把壳和图标拷进 app/ ④ 套上 Electron ⑤ 删掉用不到的语言包
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, '..'), APP = join(HERE, 'app'), GAME = join(APP, 'game'), OUT = join(HERE, 'out'), MAC = process.platform === 'darwin';
const NAME = 'FlatBrokeBandits', TITLE = 'Flat Broke Bandits', SHELL = ['main.cjs', 'preload.cjs', 'save.cjs', 'win.cjs'], TALK = new Set(['en-US.pak', 'zh-CN.pak']);
const MAKER = 'Flat Broke Bandits'; // 发行人的名字，写在 exe 的属性里。上架前换成真的
const json = (p) => JSON.parse(readFileSync(p, 'utf8'));

/** 网页版的 index.html → 桌面版的：字体样式表换成包里的，去掉只有浏览器才用得到的几行。换不到就报错，免得打出一个连外网要字体的包 */
export function dress(html) {
  const out = html.replace(/[ \t]*<link rel="(?:preconnect|manifest|apple-touch-icon)"[^>]*>\n?/g, '').replace(/(<link[^>]*id="fonts-pre"[^>]*href=")[^"]*(")/, '$1fonts/fonts.css$2');
  if (!/<link[^>]*id="fonts-pre"[^>]*href="fonts\/fonts\.css"/.test(out)) throw new Error('index.html 里找不到 id="fonts-pre" 那一行，字体换不成包里的（看 src/core/fonts.js）');
  if (/<link[^>]*href="https?:/.test(out)) throw new Error('index.html 里还有指向外网的 <link>'); return out;
}
/** 拼好 app/：游戏、字体、壳、图标 */
async function stage(keep) {
  if (!keep) {
    const r = spawnSync(process.execPath, [join(ROOT, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', GAME, '--emptyOutDir', '--logLevel', 'warn'], { cwd: ROOT, stdio: 'inherit' }); if (r.status) throw new Error('游戏没构建成');
    for (const f of readdirSync(GAME)) if (!['index.html', 'boot', 'shops'].includes(f)) rmSync(join(GAME, f), { recursive: true }); // public/ 里的主屏幕图标和清单，桌面版用不着
    const p = join(GAME, 'index.html'), html = dress(readFileSync(p, 'utf8')); writeFileSync(p, html); await (await import('./fonts.mjs')).build(html, join(GAME, 'fonts'));
  } else if (!existsSync(join(GAME, 'fonts/fonts.css'))) throw new Error('app/game 里还没有现成的，去掉 --keep 先打一次');
  for (const f of SHELL) cpSync(join(HERE, f), join(APP, f)); cpSync(join(HERE, 'icon'), join(APP, 'icon'), { recursive: true, filter: (f) => !/\.(ico|icns)$/.test(f) });
  writeFileSync(join(APP, 'package.json'), JSON.stringify({ name: 'flat-broke-bandits', productName: TITLE, version: json(join(ROOT, 'package.json')).version, main: 'main.cjs' }, null, 2) + '\n');
}

const size = (d) => readdirSync(d, { withFileTypes: true }).reduce((a, e) => { const p = join(d, e.name); return a + (e.isSymbolicLink() ? 0 : e.isDirectory() ? size(p) : statSync(p).size); }, 0), mb = (n) => Math.round(n / 1048576) + ' MB';
/** 苹果版的签名：有开发者账号就设 VR_MAC_ID（证书名）和 APPLE_ID、APPLE_PASSWORD（App 专用密码）、APPLE_TEAM；没有就临时签一个，只能在自己机器上开 */
const macSign = (E = process.env) => ({ osxSign: E.VR_MAC_ID ? { identity: E.VR_MAC_ID } : { identity: '-', identityValidation: false }, ...(E.VR_MAC_ID && E.APPLE_ID ? { osxNotarize: { appleId: E.APPLE_ID, appleIdPassword: E.APPLE_PASSWORD, teamId: E.APPLE_TEAM } } : {}) });
const TARGETS = {
  linux: { platform: 'linux', arch: 'x64', executableName: 'flatbrokebandits' },
  win: { platform: 'win32', arch: 'x64', icon: join(HERE, 'icon/icon.ico'), win32metadata: { CompanyName: MAKER, ProductName: TITLE, FileDescription: TITLE, InternalName: NAME, OriginalFilename: NAME + '.exe' } },
  mac: { platform: 'darwin', arch: 'universal', icon: join(HERE, 'icon/icon.icns'), appBundleId: 'io.github.master-qyz.flat-broke-bandits', appCategoryType: 'public.app-category.action-games', extendInfo: { CFBundleLocalizations: ['zh-Hans', 'en'] } },
};
async function pack(id, zip) {
  const { packager } = await import('@electron/packager'), t0 = Date.now(), opt = { ...TARGETS[id], ...(id === 'mac' ? macSign() : {}) };
  const [dir] = await packager({ dir: APP, out: OUT, name: NAME, overwrite: true, quiet: true, asar: true, prune: false, electronVersion: json(join(HERE, 'package.json')).devDependencies.electron, extraResource: [join(HERE, 'licenses')], appCopyright: `Copyright © ${new Date().getFullYear()} ${MAKER}`, ...opt });
  const talk = join(dir, 'locales'); if (existsSync(talk)) for (const f of readdirSync(talk)) if (!TALK.has(f)) rmSync(join(talk, f)); // 四十几兆，全是浏览器自己的菜单文字
  if (id === 'linux') { cpSync(join(HERE, 'linux-launch.sh'), join(dir, 'linux-launch.sh')); chmodSync(join(dir, 'linux-launch.sh'), 0o755); }
  console.log(`${id}：${dir}  ${mb(size(dir))}，${((Date.now() - t0) / 1000).toFixed(1)} 秒`); if (!zip) return;
  const base = dir.split(/[\\/]/).at(-1), file = base + (id === 'linux' ? '.tar.gz' : '.zip'), cmd = id === 'linux' ? ['tar', ['-czf', file, base]] : id === 'mac' ? ['ditto', ['-c', '-k', '--keepParent', join(base, NAME + '.app'), file]] : process.platform === 'win32' ? ['tar', ['-a', '-cf', file, base]] : ['zip', ['-qr', file, base]];
  rmSync(join(OUT, file), { force: true }); const r = spawnSync(cmd[0], cmd[1], { cwd: OUT, stdio: 'inherit' }); if (r.status !== 0) throw new Error(`压不了：${cmd[0]} ${r.error?.message || r.status}`); console.log(`  ${file}  ${mb(statSync(join(OUT, file)).size)}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  // 走代理的机器：node 要带这个环境变量下载才走代理，忘了带就替他补上重来
  if ((process.env.HTTPS_PROXY || process.env.https_proxy) && !process.env.NODE_USE_ENV_PROXY) process.exit(spawnSync(process.execPath, process.argv.slice(1), { stdio: 'inherit', env: { ...process.env, NODE_USE_ENV_PROXY: '1', NODE_NO_WARNINGS: '1' } }).status ?? 1);
  const opt = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; })), want = opt.only ? String(opt.only).split(',').filter((x) => x !== 'none') : ['linux', 'win', ...(MAC ? ['mac'] : [])];
  const odd = want.filter((x) => !TARGETS[x]); if (odd.length) { console.error('不认识：' + odd.join(' ') + '。--only= 后面写 linux、win、mac 或 none'); process.exit(1); }
  if (want.includes('mac') && !MAC) { console.error('苹果版要在苹果电脑上打：签名和公证用的是苹果自己的工具，别处打出来的包在苹果电脑上打不开。到那边照 desktop/README.md 做。'); process.exit(1); }
  mkdirSync(APP, { recursive: true }); await stage(!!opt.keep); for (const id of want) await pack(id, !!opt.zip);
  if (!want.length) console.log('app/ 拼好了，npm start 打开');
}
