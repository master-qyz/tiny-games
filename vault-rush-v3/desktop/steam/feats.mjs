// 成就清单，照着填进 Steam 后台：一行一个，中英文都从 src/game/feats.js 来，不另写一份。只往屏幕上印，不联网、不登录。
//   node desktop/steam/feats.mjs              用制表符隔开，贴进表格就是六列
//   node desktop/steam/feats.mjs --json       给别的脚本用
// API 名就是游戏里报的那个 id，填错一个字母那条成就就永远不亮。“藏”= 后台勾上“隐藏的成就”，达成以前不给看说明。
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const FEATS = resolve(dirname(fileURLToPath(import.meta.url)), '../../src/game/feats.js'), KEYS = ['id', 'hide', 'name', 'say'];
/** 语言在模块加载那一刻就定了，所以中英各开一个 node 读一遍 */
const read = (lang) => { const r = spawnSync(process.execPath, ['--input-type=module', '-e', `import { FEATS } from ${JSON.stringify(pathToFileURL(FEATS).href)}; console.log(JSON.stringify(FEATS.map((x) => (${JSON.stringify(KEYS)}).map((k) => x[k]))));`], { env: { ...process.env, VR_LANG: lang }, encoding: 'utf8' }); if (r.status) throw new Error('读不了 feats.js：' + r.stderr.slice(0, 400)); return JSON.parse(r.stdout); };
/** → [{ id, hide, en:[名字, 说明], zh:[名字, 说明] }] */
export function feats() { const zh = read('zh'), en = read('en'); return en.map(([id, hide, ...text], i) => ({ id, hide, en: text, zh: zh[i].slice(2) })); }

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const L = feats(); if (process.argv.includes('--json')) console.log(JSON.stringify(L, null, 2)); else { console.log(['API 名', '藏', 'English name', 'English description', '中文名', '中文说明'].join('\t')); for (const x of L) console.log([x.id, x.hide ? '藏' : '', ...x.en, ...x.zh].join('\t')); console.error(`\n一共 ${L.length} 条，藏 ${L.filter((x) => x.hide).length} 条。图标每条两张（亮的、灰的），还没画。`); }
}
