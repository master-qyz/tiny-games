// 全套宣传图与回归样张：node tools/gallery.mjs [--only=sunny:boat,voltage] [--w=960 --h=540] [--q=mid] [--out=.shots/gallery] [--ipad] [--strict]
// 每片海只载入一次，页内换景。文件名 <海域>-<名目>.png。打印绘制、三角与载入耗时；超出 300 / 110 万（ARCHITECTURE §8）或控制台报错时退出码非零。
import { launch } from './shot.mjs';
export const SHOTS = {
  sunny: { boat: {}, low: { view: 'low' }, harbor: { view: 'harbor', isl: 'home' }, top: { view: 'top', isl: 'driftwood' }, under: { view: 'under' }, split: { view: 'split' }, dusk: { t: 18.1, sun: 1 }, night: { t: 22.5 }, rain: { wx: 'rain', t: 14 },
    'home-day': { view: 'harbor', isl: 'home', t: 10.5 }, 'home-dusk': { view: 'harbor', isl: 'home', t: 18.1 }, 'home-night': { view: 'harbor', isl: 'home', t: 21.5 } },
  stacks: { boat: {}, low: { view: 'low' }, harbor: { view: 'harbor', isl: 'treetop' }, top: { view: 'top' }, under: { view: 'under' }, split: { view: 'split' }, clear: { wx: 'clear', t: 9 }, night: { wx: 'clear', t: 22 } },
  ember: { boat: {}, low: { view: 'low' }, harbor: { view: 'harbor', isl: 'forgetown' }, top: { view: 'top', isl: 'toast_isle' }, under: { view: 'under' }, split: { view: 'split' }, night: { t: 21 }, storm: { wx: 'storm', t: 14 } },
  rustwater: { boat: {}, low: { view: 'low' }, harbor: { view: 'harbor', isl: 'scrapharbor' }, top: { view: 'top' }, under: { view: 'under' }, split: { view: 'split' }, night: { t: 23 } },
  voltage: { boat: {}, low: { view: 'low' }, harbor: { view: 'harbor', isl: 'conductor' }, top: { view: 'top' }, under: { view: 'under' }, split: { view: 'split' }, night: { t: 22 } },
  neon: { boat: {}, low: { view: 'low' }, harbor: { view: 'harbor', isl: 'allnight' }, top: { view: 'top' }, under: { view: 'under' }, split: { view: 'split' } },
  aurora: { boat: {}, low: { view: 'low' }, harbor: { view: 'harbor', isl: 'warmup' }, top: { view: 'top' }, under: { view: 'under' }, split: { view: 'split', a: 1.1, t: 11, wx: 'clear' }, day: { wx: 'clear', t: 11 }, snow: { wx: 'snow', t: 13 } },
  hush: { boat: {}, low: { view: 'low' }, harbor: { view: 'harbor', isl: 'home_n' }, top: { view: 'top' }, split: { view: 'split', a: 0.9 }, open: { isl: 'home_n', d: 6, off: 2.6 } },
  skysea: { boat: {}, low: { view: 'low' }, harbor: { view: 'harbor', isl: 'balcony' }, top: { view: 'top' }, open: { d: 3 } },
};
const opt = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([\w-]+)=?([\s\S]*)$/.exec(a); return m ? [m[1], m[2] || '1'] : [a, '1']; }));
const pick = (opt.only ?? '').split(',').filter(Boolean).map((s) => s.split(':')), want = (r, n) => !pick.length || pick.some(([a, b]) => a === r && (!b || b === n)), q = opt.q ?? 'mid', out = opt.out ?? '.shots/gallery', extra = opt.set ? JSON.parse(opt.set) : {};
let bad = false, g = null; const t0 = Date.now();
for (const [r, set] of Object.entries(SHOTS)) {
  const list = Object.entries(set).filter(([n]) => want(r, n)); if (!list.length) continue;
  const url = `dev/scene.html?r=${r}&q=${q}&warm=0.1${opt.ipad ? '&caps=ipad' : ''}`; if (g) await g.open(url); else g = await launch({ url, w: +(opt.w ?? 960), h: +(opt.h ?? 540), wait: 300000 });
  console.log(`── ${r} 载入 ${Math.round(await g.page.evaluate(() => __scene.ms))}ms`);
  for (const [n, s] of list) {
    const i = await g.page.evaluate(async ([o, k]) => { await __scene.go(o); __frames(k, 0.033); return __scene.info(); }, [{ r, ...s, ...extra }, +(opt.frames ?? 4)]), over = i.calls > 300 || i.tris > 110; if (over && opt.strict) bad = true;
    await g.shot(`${out}/${r}-${n}.png`); console.log(`${r}-${n}  绘制 ${i.calls} 三角 ${i.tris}万 程序 ${i.programs} 纹理 ${i.tex}${over ? '  !! 超预算' : ''}`); for (const e of g.errors.splice(0)) { console.log('!!', e.slice(0, 600)); bad = true; }
  }
}
await g?.close(); console.log(`用时 ${((Date.now() - t0) / 1000).toFixed(0)}s`); process.exit(bad ? 2 : 0);
