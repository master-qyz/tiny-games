// 商店图：开着真游戏拍，中英各一套。成品放 ../out/steam/<语言>/（不进版本库），换了画面重跑一遍就行。
//   node steam/shots.mjs list                     有哪些图、多大
//   node steam/shots.mjs shots                    截图（1920×1080，带界面，就是玩家看到的样子）
//   node steam/shots.mjs art                      封面、库图、标志（没有界面，换个机位，叠上标志）
//   node steam/shots.mjs small                    把标志缩到商店里真正的小尺寸，拼成一张，看还认不认得出
// 共用：--lang=zh,en   --only=rain,bust   --out=目录   --q=ultra（默认）| high | mid
// 挑那一瞬间用：--seq=0,.2,.4 从摆好的一刻往后隔几秒各拍一张；--w= --h= 换小尺寸，拍得快
// 要有 playwright 和它的 Chromium。没有显卡的机器一张要十几秒，正常。尺寸表见 README.md。
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cli, host, openPage, openScene, registry } from '../../tools/drive.mjs';
import { ART, LOGOS } from './art.mjs';
import { SHOTS } from './scenes.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), A = cli(), WHAT = A._[0] || 'list', OUT = resolve(A.out || join(HERE, '../out/steam')), Q = A.q || 'ultra';
const only = A.only ? String(A.only).split(',') : null, pick = (list) => list.filter((x) => !only || only.includes(x.id)), langs = String(A.lang || 'zh,en').split(','), secs = () => (performance.now() / 1000).toFixed(0) + ' 秒';
const save = (p, data) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, data); console.log('  ' + p, Math.round(data.length / 1024) + ' KB', secs()); };

if (WHAT === 'list') {
  for (const s of SHOTS) console.log('截图'.padEnd(6), s.id.padEnd(10), '1920×1080 ', s.what); for (const s of ART) console.log('封面'.padEnd(6), s.id.padEnd(10), `${s.w}×${s.h}`.padEnd(10), s.what); process.exit(0);
}
const jobs = { shots: pick(SHOTS), art: pick(ART), small: [1] }[WHAT]; if (!jobs?.length) { console.error('不认识。先跑 node steam/shots.mjs list 看看有什么'); process.exit(1); }

/** 飘字、横幅这些是样式表里的动画，按真实时间走；画面停住以后它们会自己播完、消失。停在各自最清楚的一段 */
const freeze = () => { for (const a of document.getAnimations()) { const end = a.effect?.getComputedTiming().endTime; if (Number.isFinite(end) && a.playState !== 'finished') { a.pause(); a.currentTime = end * .4; } } };
/** 往后走几秒。登记的画面走完都停着，接着推 */
const more = (s) => { const n = Math.round(s * 60); for (let i = 0; i < n; i++) (globalThis.__one || (() => __vr.step(1 / 60)))(); };
const pages = await registry('pages'), scenes = await registry('scenes');
/** 把一张图要的那一刻摆好：scene 借 tools/scenes 登记过的，page 借 tools/pages 登记过的，run 自己写的 */
async function stage(page, s) {
  const from = s.scene ? scenes.find((x) => x.id === s.scene) : null; if (s.scene && !from) throw new Error('tools/scenes 里没有 ' + s.scene);
  if (s.page) await openPage(page, pages.find((x) => x.id === s.page)); else await openScene(page, { run: from ? from.run : s.run, arg: { ...from?.arg, ...s.arg } });
  if (s.after) await page.evaluate(s.after); if (s.wait) await page.evaluate(more, s.wait);
}

const H = await host(); let red = 0;
try {
  for (const lang of langs) for (const s of WHAT === 'art' ? ['all'] : jobs) {
    const art = WHAT !== 'shots', w = +A.w || (art ? 1280 : 1920), h = +A.h || (art ? 720 : 1080), g = await H.open({ params: `debug&noloop&fresh&q=${Q}` + (s.params ? '&' + s.params : ''), w, h, lang });
    try {
      if (WHAT === 'small') { save(join(OUT, lang, 'small.png'), await LOGOS.small(g.page)); continue; }
      if (WHAT === 'art') { let was = null; for (const a of jobs) { const key = a.set || 'none'; if (key !== was && a.set) { await stage(g.page, ART.sets[a.set]); was = key; } save(join(OUT, a.plain ? '' : lang, a.file), Buffer.from(await LOGOS.paint(g.page, a), 'base64')); } }
      else {
        await stage(g.page, s); let at = 0; for (const t of A.seq ? String(A.seq).split(',').map(Number) : [0]) {
          await g.page.evaluate(more, t - at); at = t; await g.page.evaluate(freeze); const f = join(OUT, lang, A.seq ? `${s.id}-${t.toFixed(2)}.jpg` : `shot-${s.id}.${Q === 'ultra' ? 'png' : 'jpg'}`); mkdirSync(dirname(f), { recursive: true }); await g.shot(f); console.log('  ' + f, secs());
        }
      }
      if (g.errors.length) { red++; console.log('  页面报错：', g.errors.slice(0, 3)); }
    } catch (e) { red++; console.log(`  没拍成 ${s.id || s}（${lang}）：` + (e.stack || e.message).slice(0, 500)); } finally { await g.close(); }
  }
} finally { await H.close(); }
process.exit(red ? 1 : 0);
