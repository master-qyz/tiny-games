// 商店图：开着真游戏拍，中英各一套。成品放 ../out/steam/<语言>/（不进版本库），换了画面重跑一遍就行。
//   node steam/shots.mjs list                     有哪些图、多大
//   node steam/shots.mjs shots                    截图（1920×1080，带界面，就是玩家看到的样子）
//   node steam/shots.mjs art                      封面、库图、标志（没有界面，换个机位，叠上标志）
//   node steam/shots.mjs small                    把标志缩到商店里真正的小尺寸，拼成一张，看还认不认得出
// 共用：--lang=zh,en   --only=rain,bust   --out=目录   --q=ultra（默认）| high | mid
// 机器慢、一次拍不完：--skip 拍过的跳过，--secs=90 过了这么多秒就不再开新的；同一条命令多跑几遍，直到退出码是 0（还有剩的是 3）
// 挑那一瞬间用：--seq=0,.2,.4 从摆好的一刻往后隔几秒各拍一张；--w= --h= 换小尺寸，拍得快
// 反复重拍：另开一个 npx vite --port 5990，再加 --url=http://127.0.0.1:5990/，省得每次从头起服务器
// 要有 playwright 和它的 Chromium。没有显卡的机器一张要十几秒，正常。尺寸和说明用 list 看。
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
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
/** 冲击的闪白、虚边、抖动，平时每画一帧淡一点；这里只推规则不画，就跟着步子一起淡，不然拍到的永远是最白的那一下。算法同 src/core/engine.js 的 render */
const fade = () => { const V = __vr, E = V.engine; if (E.__fade) return; E.__fade = true; const step = V.step.bind(V); V.step = (dt) => { step(dt); const d = Math.exp(-dt * 5.5); for (const k in E.kick) E.kick[k] = Math.max(E.hold[k], E.kick[k] * d); E.trauma = Math.max(0, E.trauma - dt * 1.7); }; };
const pages = await registry('pages'), scenes = await registry('scenes');
/** 把一张图要的那一刻摆好：scene 借 tools/scenes 登记过的，page 借 tools/pages 登记过的，run 自己写的 */
async function stage(page, s) {
  const from = s.scene ? scenes.find((x) => x.id === s.scene) : null; if (s.scene && !from) throw new Error('tools/scenes 里没有 ' + s.scene);
  await page.evaluate(fade); if (s.page) await openPage(page, pages.find((x) => x.id === s.page)); else await openScene(page, { run: from ? from.run : s.run, arg: { ...from?.arg, ...s.arg } });
  if (s.after) await page.evaluate(s.after); if (s.wait) await page.evaluate(more, s.wait);
}

const H = await host({ url: A.url || null }), say = (t) => console.log('  … ' + t, secs()), late = () => performance.now() / 1000 > (+A.secs || Infinity); let red = 0, left = 0;
try {
  for (const lang of langs) {
    const art = WHAT !== 'shots', w = +A.w || (art ? 1280 : 1920), h = +A.h || (art ? 720 : 1080); let g = null, had = null;
    /** 网址参数一样的几张共用一页，拍坏了就换一页新的：开一页比拍一张慢得多 */
    const open = async (params = '') => { if (g && had === params) return; if (g) await g.close(); g = await H.open({ params: `debug&noloop&fresh&q=${Q}` + (params ? '&' + params : ''), w, h, lang }); had = params; say('页面开好了 ' + lang); };
    const fileOf = (s) => (WHAT === 'small' ? join(OUT, lang, 'small.png') : art ? join(OUT, lang, s.file) : join(OUT, lang, `shot-${s.id}.${Q === 'ultra' ? 'png' : 'jpg'}`)), todo = A.skip ? jobs.filter((s) => !existsSync(fileOf(s))) : jobs;
    for (const s of !todo.length ? [] : WHAT === 'art' ? ['all'] : todo) {
      if (late()) { left += WHAT === 'art' ? todo.length : 1; continue; }
      try {
        await open(WHAT === 'art' ? ART.sets[todo.find((a) => a.set)?.set]?.params : s.params);
        if (late()) { left += WHAT === 'art' ? todo.length : 1; continue; }
        if (WHAT === 'small') save(fileOf(s), await LOGOS.small(g.page));
        else if (WHAT === 'art') { let was = null; for (const a of todo) { if (late()) { left++; continue; } const key = a.set || 'none'; if (key !== was && a.set) { await stage(g.page, ART.sets[a.set]); was = key; say('摆好了'); } save(fileOf(a), Buffer.from(await LOGOS.paint(g.page, a), 'base64')); } }
        else {
          await g.page.evaluate(() => { document.getElementById('ui').style.visibility = ''; globalThis.__one = undefined; }); await stage(g.page, s); say('摆好了 ' + s.id); let at = 0;
          for (const t of A.seq ? String(A.seq).split(',').map(Number) : [0]) {
            await g.page.evaluate(more, t - at); at = t; await g.page.evaluate(freeze); const f = A.seq ? join(OUT, lang, `${s.id}-${t.toFixed(2)}.jpg`) : fileOf(s); mkdirSync(dirname(f), { recursive: true }); await g.shot(f); console.log('  ' + f, secs());
          }
        }
        if (g.errors.length) { red++; console.log('  页面报错：', g.errors.splice(0).slice(0, 3)); }
      } catch (e) { red++; console.log(`  没拍成 ${s.id || s}（${lang}）：` + (e.stack || e.message).slice(0, 500)); await g?.close(); g = null; }
    }
    await g?.close();
  }
} finally { await H.close(); }
if (left) console.log(`到点了，还剩 ${left} 张，同一条命令再来一遍`); process.exit(red ? 1 : left ? 3 : 0);
