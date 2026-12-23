/** 界面陈列页：?s=场景&c=调试命令(分号分隔)&open=面板&w=等待秒。真实运行单机模拟，便于截图与回归。例：ui.html?s=game&c=/kit;/lv 30;/tech all;/beast all 20;fill&open=map */
import '../src/client/ui/theme.css';
import { App, setIdentity, identity } from '../src/client/app';
import { newSave } from '../src/sim/game';
import type { PanelId } from '../src/client/contract';
const q = new URLSearchParams(location.search), wait = (s: number) => new Promise(r => setTimeout(r, s * 1000)), app = new App(document.getElementById('gl') as HTMLCanvasElement, document.getElementById('ui')!); (window as any).__app = app;
app.settings.quality.value = 'low'; app.settings.touch.value = q.get('touch') === '1' || matchMedia('(pointer:coarse)').matches; { const r = app.engine.render.bind(app.engine); let at = 0; app.engine.render = dt => { const t = performance.now(); if (q.get('nogl') || t - at < +(q.get('gl') ?? 900)) return; r(dt); at = performance.now(); }; }   // 软件渲染很慢：陈列时降低三维刷新率
/** fill 种类,种类…：按 兵翼器甲眼纹纹纹纹随随 的次序上阵 */
async function fill(sp: string[]) { const slots = ['weapon', 'wing', 'relic', 'armor', 'core', 'r1', 'r2', 'r3', 'r4', 'f1', 'f2'] as const, l = [...app.store.beasts.value]; for (const k of slots) { const w = sp.shift(), i = Math.max(0, l.findIndex(b => b.sp === w)), b = l.splice(i, 1)[0]; if (b) app.send({ c: 'loadout', slot: k, uid: b.uid }); await wait(0.05); } }
(async () => {
  if ((q.get('s') ?? 'title') === 'title') return; setIdentity({ ...identity(), name: '云舒' }); const s = newSave('dev', '云舒的灵境', +(q.get('seed') ?? 7)); s.created = Date.now(); await app.startLocal(s); while (!app.store.info) await wait(0.05);
  await wait(0.3); app.send({ c: 'tutorial', step: 1 }); for (const c of (q.get('c') ?? '').split(';').filter(Boolean)) { if (c.startsWith('fill')) await fill(c.slice(5).split(',').filter(Boolean)); else if (c.startsWith('{')) app.send(JSON.parse(c)); else if (/^\d/.test(c)) await wait(+c); else app.send({ c: 'chat', text: c }); await wait(0.12); }
  await wait(+(q.get('w') ?? 2.4)); app.store.chat.value = []; const o = q.get('open'); if (o) app.ui.open(o as PanelId, q.get('data') ? JSON.parse(q.get('data')!) : undefined); document.title = 'ready';
})();
