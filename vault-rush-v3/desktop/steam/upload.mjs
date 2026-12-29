// 传 Steam 之前的最后一步：查一遍打好的包，填好上传单，把要你自己敲的那条命令印出来。它自己不登录、不联网、不上传。
//   node steam/upload.mjs --app=应用编号 --win=仓库编号 --linux=仓库编号 [--mac=仓库编号]
//     --desc=说明      后台里看到的这一版的说明，不写就用版本号
//     --branch=beta    传完直接放到这个测试分支；不写就只传上去，到后台再手动放。正式分支（default）不让从这里放
//     --real           真的传。不写是演习：SteamCMD 只核对文件，什么都不上传
// 先 npm run pack，再 npm run smoke，都过了再来。
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), DESK = resolve(HERE, '..');
/** 每个系统：包在 out/ 里叫什么、启动项填什么、少了哪个文件就是没打好 */
export const DEPOTS = {
  win: { dir: 'FlatBrokeBandits-win32-x64', run: 'FlatBrokeBandits.exe', need: ['FlatBrokeBandits.exe', 'resources/app.asar', 'resources/licenses'] },
  linux: { dir: 'FlatBrokeBandits-linux-x64', run: 'linux-launch.sh', need: ['flatbrokebandits', 'linux-launch.sh', 'resources/app.asar', 'resources/licenses'], exec: ['flatbrokebandits', 'linux-launch.sh'] },
  mac: { dir: 'FlatBrokeBandits-darwin-universal', run: 'FlatBrokeBandits.app', need: ['FlatBrokeBandits.app'] },
};
const num = (v) => /^\d{3,10}$/.test(String(v ?? '')), quote = (s) => String(s).replace(/[\r\n"\\]/g, (c) => (c === '\\' ? '/' : ' ')).trim(); // 上传单里引号、反斜杠会把格式弄坏；路径一律用正斜杠

/** 查一遍，返回毛病。stop：不改不能传；note：提醒一声 */
export function check(o, out, maker = '') {
  const stop = [], note = [], ids = Object.keys(DEPOTS).filter((k) => o[k]);
  if (!num(o.app)) stop.push('--app= 要写后台给的应用编号，一串数字'); if (!ids.length) stop.push('至少写一个系统的仓库编号：--win= --linux= --mac='); if (o.branch === 'default' || o.branch === 'public') stop.push('正式分支要在后台手动放，这里不让直接放');
  if (new Set(ids.map((k) => String(o[k]))).size < ids.length) stop.push('两个系统写了同一个仓库编号');
  for (const k of ids) {
    const D = DEPOTS[k], dir = join(out, D.dir); if (!num(o[k])) stop.push(`--${k}= 要写仓库编号，一串数字`); if (!existsSync(dir)) { stop.push(`${k}：还没打包，out/${D.dir} 不在`); continue; }
    for (const f of D.need) if (!existsSync(join(dir, f))) stop.push(`${k}：包里少了 ${f}，重打一次`);
    if (process.platform !== 'win32') for (const f of D.exec || []) if (existsSync(join(dir, f)) && !(statSync(join(dir, f)).mode & 0o100)) stop.push(`${k}：${f} 没有可执行权限，玩家点了会没反应`);
  }
  if (ids.includes('linux') && process.platform === 'win32') note.push('在 Windows 上传 Linux 包会丢可执行权限，换台 Linux 或苹果电脑传'); if (/^Flat Broke Bandits$/.test(maker)) note.push('pack.mjs 里的 MAKER 还是游戏名，上架前换成发行人的名字再打一次包');
  return { stop, note, ids };
}
/** 填好上传单。模板里的注释行去掉 */
export function fill(tpl, o, out, log) {
  const depots = Object.keys(DEPOTS).filter((k) => o[k]).map((k) => `"${o[k]}"\n\t\t{\n\t\t\t"FileMapping"\n\t\t\t{\n\t\t\t\t"LocalPath" "${DEPOTS[k].dir}/*"\n\t\t\t\t"DepotPath" "."\n\t\t\t\t"recursive" "1"\n\t\t\t}\n\t\t}`).join('\n\t\t');
  const v = { app: o.app, desc: quote(o.desc), preview: o.real ? 0 : 1, branch: quote(o.branch || ''), root: quote(out), log: quote(log), depots };
  return tpl.replace(/^\/\/.*\n/gm, '').replace(/<(\w+)>/g, (m, k) => { if (!(k in v)) throw new Error('上传单里有不认识的空：' + m); return v[k]; });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const o = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.length ? v.join('=') : true]; })), out = join(DESK, 'out'), to = join(out, 'steam-build'), ver = JSON.parse(readFileSync(join(DESK, '../package.json'), 'utf8')).version;
  o.desc = o.desc && o.desc !== true ? o.desc : `v${ver} ${new Date().toISOString().slice(0, 10)}`; const maker = /const MAKER = '([^']*)'/.exec(readFileSync(join(DESK, 'pack.mjs'), 'utf8'))?.[1], r = check(o, out, maker);
  for (const x of r.note) console.log('提醒：' + x); if (r.stop.length) { for (const x of r.stop) console.error('不行：' + x); process.exit(1); }
  mkdirSync(join(to, 'log'), { recursive: true }); const file = join(to, 'app_build.vdf'); writeFileSync(file, fill(readFileSync(join(HERE, 'app_build.vdf'), 'utf8'), o, out, join(to, 'log')));
  const size = (d) => readdirSync(d, { withFileTypes: true }).reduce((a, e) => a + (e.isSymbolicLink() ? 0 : e.isDirectory() ? size(join(d, e.name)) : statSync(join(d, e.name)).size), 0);
  for (const k of r.ids) console.log(`${k.padEnd(6)} 仓库 ${o[k]}  ${DEPOTS[k].dir}  ${Math.round(size(join(out, DEPOTS[k].dir)) / 1048576)} MB  后台的启动项填 ${DEPOTS[k].run}`);
  console.log(`\n上传单：${file}\n${o.real ? '这一次会真的传上去' : '演习，不会上传；没问题以后加 --real 再来一遍'}${o.branch ? '，传完放到 ' + o.branch + ' 分支' : ''}\n\n自己敲这一条（把“你的账号”换掉，会问密码和手机令牌）：\n  steamcmd +login 你的账号 +run_app_build "${file}" +quit`);
}
