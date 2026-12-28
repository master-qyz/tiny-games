// 截图对照：固定画面（同种子、同时刻、随机数固定）和上次认可的样子比，变了就提醒。只提醒，不判失败。
//   node tools/shots-ref.mjs [--only=bank,core]            比：缩到 48×30 逐格比颜色，平均差 >6 或有 5% 的格子差 >40 就标出来，拼一张“旧 | 新 | 差”到 .shots/ref/
//   node tools/shots-ref.mjs --accept [--only=…]           看过没问题，把现在的样子存成新的底片（tools/ref/*.jpg，480×300）
// 画面 = tools/scenes 里写了 ref 的 + tools/pages 里登记的每一页。
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { host, registry, openPage, openScene, cli, isMain, ROOT } from './drive.mjs';
const REF = join(ROOT, 'tools/ref'), OUT = join(ROOT, '.shots/ref');

/** 在页面里缩图、比色：返回 { avg, far, sheet, small } */
const compare = async ({ now, old }) => {
  const img = (s) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = s; }), cv = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }), A = await img(now), c = cv(480, 300), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(A, 0, 0, 480, 300); const small = c.toDataURL('image/jpeg', .82); if (!old) return { small };
  const px = (i) => { const k = cv(48, 30), y = k.getContext('2d', { willReadFrequently: true }); y.imageSmoothingQuality = 'high'; y.drawImage(i, 0, 0, 48, 30); return y.getImageData(0, 0, 48, 30).data; }, B = await img(old), S = await img(small), p = px(S), q = px(B), s = cv(1440, 300), z = s.getContext('2d'); let sum = 0, far = 0;
  z.drawImage(B, 0, 0, 480, 300); z.drawImage(S, 480, 0, 480, 300); for (let i = 0; i < 1440; i++) { const d = (Math.abs(p[i * 4] - q[i * 4]) + Math.abs(p[i * 4 + 1] - q[i * 4 + 1]) + Math.abs(p[i * 4 + 2] - q[i * 4 + 2])) / 3; sum += d; if (d > 40) far++; z.fillStyle = `rgb(${Math.min(255, d * 4)},${Math.min(255, d * 1.2)},20)`; z.fillRect(960 + (i % 48) * 10, ((i / 48) | 0) * 10, 10, 10); }
  return { small, avg: sum / 1440, far: far / 1440, sheet: s.toDataURL('image/jpeg', .85) };
};
const data = (b, t) => `data:image/${t};base64,${b.toString('base64')}`, bytes = (u) => Buffer.from(u.split(',')[1], 'base64');
export async function shotsRef(H, { only = '', accept = false, q = 'mid', ref = REF, log = () => {} } = {}) {
  mkdirSync(ref, { recursive: true }); rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true }); const rows = [];
  const g = await H.open({ params: `debug&fresh&q=${q}&noloop&mode=free`, w: 960, h: 600, lang: 'zh' }), list = [...(await registry('scenes', only)).filter((s) => s.ref).map((s) => [s, openScene]), ...(await registry('pages', only)).map((p) => [p, openPage])];
  for (const [s, open] of list) {
    const f = join(ref, s.id + '.jpg'); let r; try { await open(g.page, s); await g.page.evaluate(() => { __vr.engine.render(__vr.cur.scene, __vr.cur.camera, 0); }); r = await g.page.evaluate(compare, { now: data(await g.page.screenshot({ type: 'png' }), 'png'), old: !accept && existsSync(f) ? data(readFileSync(f), 'jpeg') : null }); } catch (e) { rows.push({ id: s.id, warn: '截不到：' + e.message.split('\n')[0].slice(0, 120) }); log(`!  ${s.id}  ${rows.at(-1).warn}`); continue; }
    if (accept) { writeFileSync(f, bytes(r.small)); rows.push({ id: s.id }); log(`存  ${s.id}`); continue; } if (r.avg === undefined) { rows.push({ id: s.id, warn: '还没有底片' }); log(`新  ${s.id}  还没有底片，看过以后 --accept`); continue; }
    const warn = r.avg > 6 || r.far > .05 ? `平均差 ${r.avg.toFixed(1)}，${(r.far * 100).toFixed(1)}% 的格子差得多` : ''; rows.push({ id: s.id, warn }); if (warn) writeFileSync(join(OUT, s.id + '.jpg'), bytes(r.sheet)); log(`${warn ? '变' : '同'}  ${s.id.padEnd(22)} 平均差 ${r.avg.toFixed(1)}  远的 ${(r.far * 100).toFixed(1)}%`);
  }
  if (g.errors.length) log('报错 ' + g.errors.slice(0, 3).join('\n')); await g.close(); return rows;
}
if (isMain(import.meta.url)) {
  const a = cli(), H = await host(); let rows = []; try { rows = await shotsRef(H, { only: a.only || '', accept: !!a.accept, q: a.q || 'mid', ...(a.ref && { ref: a.ref }), log: console.log }); } finally { await H.close(); }
  const w = rows.filter((r) => r.warn); console.log(`${rows.length} 个画面，变了的 ${w.length} 个${w.length && !a.accept ? '，对照图在 .shots/ref/' : ''}`); process.exit(0);
}
