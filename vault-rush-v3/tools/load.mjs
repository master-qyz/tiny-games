// 要等多久：打包好的成品从点开到能操作、进银行、上路、回老街各几秒。和线上 V2 比倍数（上限在 budget.json 的 load），两份各跑三遍取中间那遍。
//   node tools/load.mjs [--dist=dist] [--n=3] [--q=mid]
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { host, cli, isMain, ROOT } from './drive.mjs';
const LIM = JSON.parse(readFileSync(new URL('./budget.json', import.meta.url), 'utf8')).load, NAMES = { ready: '点开到能玩', heist: '进银行', escape: '上路', home: '回老街' }, mid = (a) => a.sort((x, y) => x - y)[a.length >> 1];

async function once(H, url, v2, q) {
  const t0 = performance.now(), g = await H.open({ url, params: `debug&fresh&noloop&q=${q}&mode=title`, w: 1280, h: 720 }), ready = performance.now() - t0;
  const r = await g.page.evaluate(async (v2) => { const V = __vr, t = async (f) => { const a = performance.now(); await f(); return performance.now() - a; }; V.finishHeist = V.finishEscape = () => {}; return { heist: await t(() => (v2 ? V.startHeist(0, { seed: 5, sec: 0 }) : V.debug.start({ place: 'corner', seed: 5 }))), escape: await t(() => V.go('escape', { run: V.fakeRun(v2 ? 0 : 'corner') })), home: await t(() => (v2 ? V.go('hub', { mode: 'hub' }) : V.go('street', { mode: 'free' }))) }; }, v2);
  await g.close(); return { ready, ...r };
}
export async function load({ dist = 'dist', n = 3, q = 'mid', log = () => {} } = {}) {
  const f = resolve(ROOT, dist, 'index.html'), old = resolve(ROOT, '../docs/vault-rush-v2/index.html'); if (!existsSync(f)) { log(`没有 ${f}，先打包`); return [{ id: '没有成品', bad: ['先跑 npx vite build'] }]; }
  const H = await host({ url: 'file://' + f }), got = [[], []]; try { for (let i = 0; i < n; i++) { if (existsSync(old)) got[1].push(await once(H, 'file://' + old, true, q)); got[0].push(await once(H, 'file://' + f, false, q)); } } finally { await H.close(); }
  return Object.keys(NAMES).map((k) => { const a = mid(got[0].map((r) => r[k])), b = got[1].length ? mid(got[1].map((r) => r[k])) : 0, x = b ? a / b : 0, bad = x > LIM[k] ? [`是 V2 的 ${x.toFixed(2)} 倍 > ${LIM[k]}`] : []; log(`${bad.length ? '红' : '绿'}  ${NAMES[k]}  ${(a / 1000).toFixed(2)} 秒${b ? `（V2 ${(b / 1000).toFixed(2)}，×${x.toFixed(2)}）` : ''}`); return { id: k, bad }; });
}
if (isMain(import.meta.url)) { const a = cli(), r = await load({ dist: a.dist || 'dist', n: +a.n || 3, q: a.q || 'mid', log: console.log }); process.exit(r.some((x) => x.bad.length) ? 1 : 0); }
