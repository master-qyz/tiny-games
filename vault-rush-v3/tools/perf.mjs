// 绘制开销与显存：node tools/perf.mjs <画质> '场景,…' [宽] [高] [前几名]
// 场景写法：title | hub | heist:关卡 | alarm:关卡:警报后秒数 | escape:关卡:秒数。例：node tools/perf.mjs mid 'title,heist:5,escape:3:12'
// 毫秒数来自软件渲染，只能拿同一台机器上同时跑的结果互相比；次数、三角形、显存是准的（三角形含阴影、倒影、后视镜）。
import { readFileSync } from 'node:fs';
import { launch } from './drive.mjs';
import { GEAR } from './bot-heist.mjs';
const [q = 'mid', list = 'title,hub,heist:0,heist:5,escape:0:10,escape:3:12', w = '640', h = '360', top = '0'] = process.argv.slice(2);
const g = await launch({ params: `debug&fresh&q=${q}&noloop&mode=title`, w: +w, h: +h, init: readFileSync(new URL('./gl-hook.js', import.meta.url), 'utf8') });
for (const it of list.split(',')) {
  const [name, b = '0', at = '4'] = it.split(':');
  const r = await g.page.evaluate(async ({ name, b, at, gear, top }) => {
    const V = __vr, s = V.state; V.finishEscape = V.finishHeist = () => {}; const t0 = performance.now(), l0 = __gl.link;
    s.d.up = { ...gear.up }; s.d.crew = { ...gear.crew }; for (let i = 0; i <= b; i++) s.d.banks[i] = { unlocked: true, wins: 1, sec: 0, maxSec: 0, best: 0 }; s.d.seen.escape = true; s.touch(); const R = Math.random; Math.random = () => 0.5;
    if (name === 'title' || name === 'hub') await V.go('hub', { mode: name }); else if (name === 'heist' || name === 'alarm') await V.startHeist(b, { seed: 5, sec: 0 }); else { const run = V.fakeRun(b); run.seed = 7919 + b * 131; await V.go('escape', { run }); }
    const enter = Math.round(performance.now() - t0), l1 = __gl.link;
    if (name === 'alarm') { V.fast(4); V.cur.time = 0.05; V.fast(at, () => { V.cur.player.inv = 1; if (V.cur.player.hearts !== undefined) V.cur.player.hearts = 99; }); }
    else if (name === 'escape') V.fast(at, () => { const c = V.cur; c.van.hp = c.van.maxHp; const o = c.track.at(c.van.s); V.input.bot = { move: { x: Math.max(-1, Math.min(1, -c.van.x * 0.3 - (o.k * c.van.v * c.van.v * 0.2) / 11)), y: 0 } }; }); else V.fast(at);
    Math.random = R; const f = __frame(5), out = { ...f, enter, link: l1 - l0, ...__memo(), env: V.engine.env?.image?.width };
    if (top) {
      const M = []; V.cur.scene.traverseVisible((o) => { if (!o.isMesh || !o.geometry) return; const G = o.geometry, n = ((G.drawRange.count < 1e9 ? G.drawRange.count : (G.index || G.attributes.position)?.count) || 0) / 3 * (o.isInstancedMesh ? o.count : 1); let p = o.name; for (let q = o.parent; q && !p; q = q.parent) p = q.name; M.push([Math.round(n), o.castShadow ? '投影' : '', p || o.parent?.type, o.isInstancedMesh ? '×' + o.count : '', o.geometry.name || ''].join(' ')); });
      out.mesh = M.sort((a, b) => parseInt(b) - parseInt(a)).slice(0, top); out.texs = [...__gl.texMap.values()].sort((a, b) => b.b - a.b).slice(0, top).map((m) => `${m.w}x${m.h} ${(m.b / 1048576).toFixed(1)}MB`);
    }
    return out;
  }, { name, b: +b, at: +at, gear: GEAR[+b], top: +top });
  console.log(`${q} ${it.padEnd(12)} 绘制 ${r.calls} 三角 ${r.tris}k 耗时 ${r.ms}/${r.min}ms | 进场 ${r.enter}ms 编译 ${r.link} | 程序 ${r.prog} 几何 ${r.geo} 贴图 ${r.tex} 显存 ${r.texMB}+${r.rbMB}MB`);
  if (r.mesh) console.log('  网格：', r.mesh.join(' | '), '\n  贴图：', r.texs.join(' | '));
}
if (g.errors.length) console.log('错误', [...new Set(g.errors)].slice(0, 5)); await g.close(); process.exit(0);
