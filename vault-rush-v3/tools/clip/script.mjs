// 银行里的短动作：借口袋道具的机器人剧本按键，每隔几步从近处拍一张，顺带量穿模。
//   node tools/clip/script.mjs wok-shot tramp … [--gear=max] [--n=40 拍几张] [--gap=4 隔几步] [--from=跳过前几步] [--zoom=3] [--out=目录]
import { launch, cli, ROOT } from '../drive.mjs';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
const o = cli(), OUT = resolve(o.out || ROOT + '/.shots/clip'); mkdirSync(OUT, { recursive: true }); const g = await launch({ params: 'debug&fresh&q=mid&noloop&nobatch', w: 480, h: 300 });
await g.page.evaluate(async () => { await import('/tools/bots/kit.js'); globalThis.__meter = await import('/tools/clip/meter.js'); globalThis.THREE_ = await import('/src/street/kit.js'); });
for (const id of o._) {
  const r = await g.page.evaluate(async ({ id, n, gap, from, zoom, over }) => {
    const V = __vr, step = V.step.bind(V), out = [], hits = {}; let k = 0, on = false; const cam = new THREE_.THREE.PerspectiveCamera(30, 1.6, .1, 200), sim = V.cur;
    V.step = (dt) => { step(dt); const S = V.cur, P = S?.player; if (!P || S.phase !== 'play') return; k++; if (k < from || (k - from) % gap || out.length >= n) return; const a = P.pos, d = +zoom; cam.position.set(a.x + d * .55, d * .62 + .6, a.z + d); cam.lookAt(a.x, .8, a.z); cam.updateMatrixWorld(); for (const h of __meter.scan(S.scene)) { if (h.low !== undefined) continue; const q = `${h.who} · ${h.part} ∩ ${h.what}`, e = (hits[q] ||= [0, 0, out.length]); e[0]++; if (h.deep > e[1]) { e[1] = h.deep; e[2] = out.length; } } V.engine.render(S.scene, cam, 1 / 30); out.push([(k / 30).toFixed(1), V.engine.renderer.domElement.toDataURL('image/jpeg', .85)]); };
    void sim; let r; try { r = await __kitBot.play(id, over); } catch (e) { r = { bad: [String(e)] }; } finally { delete V.step; } return { out, hits, steps: k, bad: r?.bad, pass: r?.pass };
  }, { id, n: +(o.n || 24), gap: +(o.gap || 4), from: +(o.from || 1), zoom: o.zoom || 6, over: o.gear ? { gear: o.gear } : {} });
  const dir = `${OUT}/s.${id}`; mkdirSync(dir, { recursive: true }); const fs = r.out.map(([t, u], i) => { const f = `${dir}/${String(i).padStart(3, '0')}.jpg`; writeFileSync(f, Buffer.from(u.split(',')[1], 'base64')); return ['-label', `${i}  ${t}s`, f]; });
  if (fs.length) execFileSync('montage', [...fs.flat(), '-tile', (o.cols || 6) + 'x', '-geometry', '320x200+2+2', '-pointsize', '14', '-quality', '85', `${OUT}/s.${id}.jpg`]); rmSync(dir, { recursive: true, force: true });
  console.log(id, '共', r.steps, '步', r.pass, (r.bad || []).join('；').slice(0, 160)); for (const [q, e] of Object.entries(r.hits).sort((a, b) => b[1][1] * b[1][0] - a[1][1] * a[1][0]).slice(0, 8)) console.log('   ', e[0] + '次', e[1], '@第' + e[2] + '张', q);
}
console.log(g.errors.slice(0, 2)); await g.close();
