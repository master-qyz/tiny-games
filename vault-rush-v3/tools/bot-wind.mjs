// 撤离有多难：按“第几家第几单”量一张表，可以拿第二版对着量。开车的人在 bots/road.js，量表在 bots/gauge.js。
//   node tools/bot-wind.mjs                                   第三版：第 1 家第 1、2、4、8 单，第 2 家第 1、4 单
//   node tools/bot-wind.mjs --root=<第二版的一份拷贝> [--sec=max]   同样六格量第二版；sec=max 安保等级开到已开放的最高，不写就是 0
//   --no-items 不捡快递也不按道具键，照原来的开法跑对照
//   --node 不开浏览器（bots/roadlab.mjs，只认第三版）：调数时用，定稿前再用浏览器量一遍
//   [--cells=1-1,1-4] [--skill=normal,good] [--seeds=8] [--log] 列出每趟碰到的事　[--json=文件]　[--place=corner,…]（第 3 家起也能量）
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeFileSync, readFileSync } from 'node:fs';

/** 同一进度两版各自该有的车：up 是第二版的等级（第三版恢复小级以后同一套数），old 是第三版 37 级那时候的 */
export const CELLS = {
  '1-1': { bank: 0, wins: 0, up: {}, old: {} },
  '1-2': { bank: 0, wins: 1, up: { cargo: 1 }, old: {} },
  '1-4': { bank: 0, wins: 3, up: { cargo: 2, engine: 1, armor: 1 }, old: { cargo: 1 } },
  '1-8': { bank: 0, wins: 7, up: { cargo: 3, engine: 2, armor: 2, tires: 1, nitro: 1 }, old: { cargo: 1, engine: 1, armor: 1 } },
  '2-1': { bank: 1, wins: 0, up: { cargo: 3, engine: 2, armor: 2, tires: 1, nitro: 1 }, old: { cargo: 1, engine: 1, armor: 1 } },
  '2-4': { bank: 1, wins: 3, up: { cargo: 4, engine: 3, armor: 3, tires: 2, nitro: 2 }, old: { cargo: 2, engine: 2, armor: 2, nitro: 1 } },
  '3-2': { bank: 2, wins: 1, up: { cargo: 6, engine: 4, armor: 4, tires: 3, nitro: 3 }, old: { cargo: 2, engine: 3, armor: 3, nitro: 2 } },
  '4-2': { bank: 3, wins: 1, up: { cargo: 8, engine: 6, armor: 6, tires: 4, nitro: 4 }, old: { cargo: 3, engine: 4, armor: 4, nitro: 3 } },
  '5-2': { bank: 4, wins: 1, up: { cargo: 10, engine: 7, armor: 7, tires: 5, nitro: 6 }, old: { cargo: 4, engine: 4, armor: 4, nitro: 4 } },
  '6-2': { bank: 5, wins: 1, up: { cargo: 12, engine: 9, armor: 9, tires: 6, nitro: 7 }, old: { cargo: 5, engine: 5, armor: 5, nitro: 4 } },
};
const PLACES = ['corner', 'savings', 'jewel', 'central', 'museum', 'reserve'];

/** 页面里：备好存档，进撤离，开完，交回量表。两版的存档长得不一样，分开备 */
export async function trip({ bank, wins, up, old, skill, seed, sec, extra, items }) {
  const G = __vr, st = G.state; G._res = null; G.finishEscape = (r) => { G._res = r; }; st.reset(); const d = st.d, v2 = !!d.banks, runs = wins + bank * 6; let run;
  d.seen.escape = runs ? 1 : 0;
  if (v2) { d.stat.success = runs; d.up = { ...up }; for (let i = 0; i <= bank; i++) d.banks[i] = { unlocked: true, wins: i < bank ? 6 : wins, sec: i < bank ? 0 : Math.min(sec, wins), maxSec: wins, best: 0 }; st.touch(); run = G.fakeRun(bank); run.seed = seed; }
  else {
    const { GEAR } = await import('/src/data/gear.js'), fine = GEAR.engine.max > 5, gear = fine ? Object.fromEntries(Object.entries(up).filter(([k]) => GEAR[k])) : old, P = ['corner', 'savings', 'jewel', 'central', 'museum', 'reserve'];
    d.stat.wins = runs; d.stat.runs = runs; d.story.ch = bank + 1; Object.assign(d.gear, gear); for (let i = 0; i <= bank; i++) d.places[P[i]] = { runs: i < bank ? 6 : wins + (runs ? seed % 5 : 0), wins: i < bank ? 6 : wins, best: 0, jack: 0 }; st.touch(); run = G.fakeRun(P[bank], { seed, ch: bank + 1, gear, ...extra });
  }
  await G.go('escape', { run }); const E = G.cur, top = E.van.maxHp, g = __gauge(E); if (!E.mods) E.mods = { has: () => false }; let hurt = 0, hp = E.van.hp;
  const r = __bots.run({ skill: skill === 'good' ? 'good' : 'normal', road: skill, items, seed: seed * 13 + 7, max: 150, only: ['road'], each: (S) => { g.step(1 / 30); if (S.van.hp < hp) hurt += hp - S.van.hp; hp = S.van.hp; return !!G._res; } });
  return { ok: !!run.escaped, done: r.ended || !!G._res, errors: r.errors, T: +E.t.toFixed(1), end: E.plan.total, heat: +E.heat.toFixed(2), wind: run.wind?.lv ?? 0, hits: E.count.hits, hp: run.escaped ? run.armorLeft : 0, hurt: hurt / top, lost: run.lost / E.gross, nm: run.nearMiss, kills: E.police.kills, throws: E.count.throws, why: E.loseKind || '', scene: E.big?.name || '', ...g.report() };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = Object.fromEntries(process.argv.slice(2).map((x) => { const [k, ...v] = x.replace(/^--/, '').split('='); return [k, v.length ? v.join('=') : true]; })), root = a.root ? resolve(a.root) : resolve(new URL('..', import.meta.url).pathname);
  const t0 = Date.now(), out = [], red = [], lab = a.node ? await (await import('./bots/roadlab.mjs')).roadlab(root) : null;
  const g = lab ? { errors: [], close() {} } : await (await import(pathToFileURL(resolve(root, 'tools/drive.mjs')).href)).launch({ params: 'debug&fresh&q=low&noloop&norender' + (a.root ? '&mode=hub' : ''), w: 320, h: 200 }), avg = (R, k) => R.reduce((s, r) => s + r[k], 0) / R.length, f1 = (v) => v.toFixed(1), pc = (v) => (v * 100).toFixed(0) + '%';
  try {
    if (!lab) for (const f of ['core', 'road', 'gauge']) await g.page.addScriptTag({ type: 'module', content: readFileSync(new URL(`./bots/${f}.js`, import.meta.url), 'utf8').replace("import { register } from './core.js';", 'const { register } = globalThis.__bots;') });
    if (!lab) await g.page.waitForFunction(() => globalThis.__bots?.drivers.has('road') && globalThis.__gauge);
    const cells = a.place ? String(a.place).split(',').map((p) => PLACES.indexOf(p) + 1 + '-2') : String(a.cells || '1-1,1-2,1-4,1-8,2-1,2-4').split(',');
    for (const skill of String(a.skill || 'normal').split(',')) for (const c of cells) {
      const R = []; for (let s = 1; s <= (+a.seeds || 8); s++) { const r = await (lab ? lab.trip : (o) => g.page.evaluate(trip, o))({ ...CELLS[c], skill, items: !a['no-items'], seed: s * 7919 + 11, sec: a.sec === 'max' ? 99 : +a.sec || 0, extra: a.extra ? JSON.parse(a.extra) : {} }); R.push(r); if (lab) globalThis.__vr.cur.exit(); if (r.errors.length) red.push(`${c} 种子 ${s}：${r.errors[0]}`); if (!r.done) red.push(`${c} 种子 ${s} 没开完`); if (a.log) console.log(`  ${c}#${s} ${r.ok ? '到家' : r.why} ${r.T}s 最长空档 ${r.calm}s@${r.calmAt} ${r.scene} ${r.log.map((x) => x[0].toFixed(0) + x[1]).join(' ')}`); }
      const ok = R.filter((r) => r.ok), row = { cell: c, skill, n: R.length, heat: avg(R, 'heat'), wind: avg(R, 'wind'), cops: avg(R, 'cops'), copM: avg(R, 'copM'), hits: avg(R, 'hits'), rams: avg(R, 'rams'), pinch: avg(R, 'pinch'), warns: avg(R, 'warns'), things: avg(R, 'things'), kinds: avg(R, 'kinds'), calm: Math.max(...R.map((r) => r.calm)), hurt: avg(R, 'hurt'), hp: ok.length ? avg(ok, 'hp') : 0, lost: avg(R, 'lost'), fail: 1 - ok.length / R.length, T: ok.length ? avg(ok, 'T') : 0, why: R.filter((r) => !r.ok).map((r) => r.why).join(' ') }; out.push({ ...row, runs: R });
      console.log(`${c} ${skill.padEnd(6)} 热度 ${row.heat.toFixed(2)} 同屏警车 ${f1(row.cops)}（最多 ${f1(row.copM)}）  受撞 ${f1(row.hits)}  被警车撞 ${f1(row.rams)}  被夹 ${f1(row.pinch)}  提示 ${f1(row.warns)}  要躲 ${f1(row.things)} 件 ${f1(row.kinds)} 种  最长空档 ${f1(row.calm)}s  挨掉车况 ${pc(row.hurt)} 剩 ${pc(row.hp)}  掉货 ${pc(row.lost)}  失手 ${pc(row.fail)} ${row.why}  时长 ${row.T.toFixed(0)}`);
    }
  } catch (e) { red.push('异常 ' + e.message.slice(0, 900)); }
  if (g.errors.length) red.push('页面报错 ' + g.errors[0]); await g.close(); if (a.json) writeFileSync(a.json, JSON.stringify(out, null, 1));
  console.log(`用了 ${((Date.now() - t0) / 1000).toFixed(0)} 秒${red.length ? '\n' + [...new Set(red)].join('\n') : ''}`); process.exit(red.length ? 1 : 0);
}
