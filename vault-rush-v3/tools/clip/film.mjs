// 把一段段小动画逐帧走一遍：拍成带时码的拼图，同时量谁穿了谁。
//   node tools/clip/film.mjs bank.pull bank.knock.s …（前缀也行） [--old] [--gear=0|fair|max] [--every=.2] [--near] [--out=目录] [--lang=en] [--w=480 --h=300] [--nometer]
import { launch, cli, registry, ROOT } from '../drive.mjs';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
const o = cli(), OUT = resolve(o.out || ROOT + '/.shots/clip'), W = +(o.w || 480), H = +(o.h || 300), list = (await registry('clips')).filter((c) => !o._.length || o._.some((k) => c.id === k || c.id.startsWith(k + '.'))), gear = o.gear || 'fair';
const g = await launch({ params: `debug&fresh&q=${o.q || 'mid'}&noloop&nobatch${o.old ? '&oldMates' : ''}`, w: W, h: H, lang: o.lang || 'zh' }); mkdirSync(OUT, { recursive: true });
for (const c of list) {
  const T0 = Date.now(), dir = `${OUT}/${c.id}@${gear}`; mkdirSync(dir, { recursive: true }); const every = +(o.every || c.every || .2), seen = {}, lows = {};
  try {
    await g.page.evaluate(async ({ f, arg, gear, id }) => { globalThis.__clip = null; const V = __vr; V.ui.instant = true; globalThis.__meter = await import('/tools/clip/meter.js'); const { GEAR } = await import('/src/data/gear.js'), G = V.state.d.gear; if (!/^(street|hub)/.test(id)) for (const k in GEAR) G[k] = gear === 'max' ? GEAR[k].max : gear === 'mid' ? GEAR[k].max >> 1 : 0; /* 猫穿什么看存档 */ await (0, eval)(`(${f})`)({ ...arg, gear }); }, { f: String(c.start), arg: c.arg, gear, id: c.id });
    let t = 0, i = 0, next = 0, files = [];
    for (; t < c.secs;) {
      const r = await g.page.evaluate(async ({ n, meter, done, tick }) => { const V = __vr; globalThis.__tick ||= {}; for (let k = 0; k < n; k++) { if (tick) (0, eval)(`(${tick})`)(); V.step(1 / 30); await Promise.resolve(); await new Promise((r) => setTimeout(r, 0)); } const S = V.cur; return { hit: meter ? __meter.scan(S.scene, {}) : [], done: done ? !!(0, eval)(`(${done})`)() : false }; }, { n: i ? 3 : 0, meter: !o.nometer, done: c.done && String(c.done), tick: c.tick && String(c.tick) });
      if (i) t += .1; i++;
      for (const h of r.hit) { if (h.low !== undefined) { (lows[h.who] ||= []).push(h.low); continue; } const k = `${h.who} · ${h.part} ∩ ${h.what}`, q = (seen[k] ||= { a: t, b: t, n: 0, deep: 0, at: t }); q.b = t; q.n++; if (h.deep > q.deep) { q.deep = h.deep; q.at = t; } }
      if (!o.noshot && t >= next - 1e-6) { next += every; const f = `${dir}/${String(files.length).padStart(3, '0')}.jpg`; if (o.near) await g.page.evaluate((p) => { const c = __vr.cur.camera; c.fov /= +p; c.updateProjectionMatrix(); }, o.near === true ? 1.5 : o.near); await g.shot(f); files.push([f, t]); }
      if (r.done) break;
    }
    const rows = Object.entries(seen).sort((a, b) => b[1].deep * b[1].n - a[1].deep * a[1].n).map(([k, q]) => `${q.a.toFixed(1)}–${q.b.toFixed(1)}s 共${q.n}次 最深${q.deep}@${q.at.toFixed(1)}  ${k}`), lo = Object.entries(lows).map(([k, l]) => `${k} 最低点 ${Math.min(...l)}…${Math.max(...l)}`);
    writeFileSync(`${OUT}/${c.id}@${gear}.txt`, [...rows, '', ...lo].join('\n'));
    const cols = +(o.cols || 4), per = cols * +(o.rows || (files.length <= 24 ? 6 : 5)); for (let p = 0; p * per < files.length; p++) execFileSync('montage', [...files.slice(p * per, p * per + per).flatMap(([f, t]) => ['-label', t.toFixed(1), f]), '-tile', cols + 'x', '-geometry', '+3+3', '-pointsize', '18', '-background', '#eee', '-quality', '85', `${OUT}/${c.id}@${gear}-${p}.jpg`]);
    console.log(c.id, gear, files.length + '张', ((Date.now() - T0) / 1000).toFixed(0) + 's', rows.length + '处', g.errors.splice(0).slice(0, 2).join(' | '));
  } catch (e) { console.log(c.id, '出错', e.message.slice(0, 500)); }
  rmSync(dir, { recursive: true, force: true });
}
await g.close();
