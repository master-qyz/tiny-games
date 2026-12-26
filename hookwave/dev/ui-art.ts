// 联系表：图标、立绘、鱼。?s=tech|tell|sil|overlap|anim|icons|glyph|logo|people|bust|moods|fish&w=格宽&id=逗号分隔的人物
import type { Tech } from '../src/core/types';
import { TECH_STEPS, omenIcon, techIcon, techSvg } from '../src/ui/icons/tech';
import type { FishAnim } from '../src/sim/fight/api';
import { GLYPHS, ICON_IDS, glyph, icon, keycap, logo, padkey } from '../src/ui/icons';
import { PEOPLE, personSvg, type MoodId } from '../src/ui/portrait';
import { fishSvg } from '../src/ui/portrait-fish';
import { SPECIES } from '../src/data/species';
const Q = new URLSearchParams(location.search), S = Q.get('s') ?? 'tech', A = document.getElementById('a')!, num = (k: string, d: number) => +(Q.get(k) ?? d);
const cell = (e: Element | string, label = '', w = 96, bg = '') => { const c = document.createElement('div'); c.className = 'c'; if (typeof e === 'string') { const t = document.createElement('div'); t.innerHTML = e; e = t.firstElementChild!; } (e as SVGElement).style.width = w + 'px'; (e as SVGElement).style.height = 'auto'; if (bg) c.style.background = bg; c.append(e); if (label) { const s = document.createElement('small'); s.textContent = label; c.append(s); } A.append(c); return c; };
const TECHS = Object.keys(TECH_STEPS) as Tech[], EN: Record<Tech, string> = { oppose: 'Counter', give: 'Give', bow: 'Dip', hoist: 'Lift', pluck: 'Pluck', pump: 'Pump', unwind: 'Spin', still: 'Wait', rhythm: 'Beat', tune: 'Tune', track: 'Track', chase: 'Chase', breath: 'Breathe', arc: 'Weave', steer: 'Steer', doubt: 'Fake-out' };
if (S === 'tech') for (const t of TECHS) TECH_STEPS[t].forEach((_, i) => cell(techIcon(t, { step: i, t: Q.has('t') ? num('t', 0) : null }), EN[t] + (i ? ' 2' : ''), num('w', 120)));
if (S === 'tell') { for (const t of TECHS) cell(techIcon(t, { phase: 'tell', close: 0.4 }), EN[t], num('w', 120)); for (const a of ['swim', 'dash', 'turn', 'dive', 'rise', 'leap', 'shake', 'roll', 'limp', 'coil', 'charge', 'puff', 'cling', 'glow', 'open', 'vanish', 'sing', 'breathe', 'spin', 'slam'] as FishAnim[]) cell(omenIcon(a, { x: -1 }), a, 90); }
if (S === 'sil') { document.body.style.background = '#fff'; document.body.style.color = '#000'; for (const w of [32, 48, 96]) for (const t of TECHS) TECH_STEPS[t].forEach((_, i) => { const e = cell(techSvg(t, { step: i }, true), w > 40 ? EN[t] : '', w).firstElementChild as SVGElement; e.style.filter = 'brightness(0)'; }); }
if (S === 'icons') for (const k of ICON_IDS) cell(icon(k), k, num('w', 40));
if (S === 'logo') { cell(logo('wide', { plate: true }), 'wide', 620); cell(logo('wide', { mono: true }), 'mono', 300); cell(logo('square'), 'square', 160); cell(logo('square', { mono: true }), 'mono', 100); }
// 嵌在一行字里看基线与字高
if (S === 'glyph') for (const px of [15, 20, 32]) { const p = document.createElement('p'); p.style.cssText = `font:700 ${px}px/1.6 Onest,system-ui;width:100%;margin:4px 0`; const t = (q: string | Element) => p.append(q); for (const n of GLYPHS) { t(glyph(n)); t(` ${n} 12  `); } t(document.createElement('br')); for (const k of ['A', 'KeyD', 'Space', 'ArrowUp', 'ShiftLeft', 'LMB', 'RMB', 'Wheel', 'Escape']) { t(keycap(k)); t(' '); } t('or '); for (const k of ['a', 'b', 'x', 'y', 'lb', 'rt', 'ls', 'dpad', 'start']) { t(padkey(k)); t(' '); } A.append(p); }
const ids = Q.get('id')?.split(',') ?? PEOPLE, MOODS: MoodId[] = ['calm', 'happy', 'sad', 'angry', 'sly', 'awe'];
if (S === 'people') for (const k of ids) cell(personSvg(k, (Q.get('m') as MoodId) ?? 'calm'), k, num('w', 150));
if (S === 'bust') for (const k of ids) cell(personSvg(k, (Q.get('m') as MoodId) ?? 'calm', { bust: true }), k, num('w', 180));
if (S === 'moods') for (const k of ids) for (const m of MOODS) cell(personSvg(k, m), k + ' ' + m, num('w', 150));
if (S === 'fish') for (const f of Object.values(SPECIES)) cell(fishSvg(f.look, { sil: Q.has('sil'), gold: Q.has('gold') }), f.id, num('w', 110));
// 动起来：截图时用 __frames 推时间；量一帧多久
if (S === 'anim') { const N = TECHS.map((t) => { const e = techIcon(t, { t: 0 }); cell(e, EN[t], num('w', 120)); return e; }); let t = 0; const step = (dt: number) => { t += dt; for (const e of N) e.set({ t, close: 1 - (t % 1) }); }; (globalThis as { __frames?: unknown }).__frames = (n: number, dt: number) => { const a = performance.now(); for (let i = 0; i < n; i++) step(dt); (globalThis as { __ms?: number }).__ms = (performance.now() - a) / n; }; if (!Q.has('shot')) { let p = performance.now(); const f = (q: number) => { step((q - p) / 1000); p = q; requestAnimationFrame(f); }; requestAnimationFrame(f); } }
// 重叠率：32px 纯黑剪影（画布留边到 40px，免得裁掉边上的零件），2px 模糊，交并比。规范没说怎么二值化，所以两种都算：[名字, 灰度逐点 min/max, 以 0.5 为界]，按前者排
if (S === 'overlap') {
  const ras = async (t: Tech, step: number) => { const im = new Image(); im.src = 'data:image/svg+xml,' + encodeURIComponent(techSvg(t, { step }, true).replace(/var\([^)]*\)/g, '#000').replace('<svg ', '<svg width="40" height="40" ')); await im.decode(); const c = document.createElement('canvas'); c.width = c.height = 40; const x = c.getContext('2d')!; x.filter = 'blur(2px)'; x.drawImage(im, 0, 0, 40, 40); const d = x.getImageData(0, 0, 40, 40).data; c.style.cssText = 'width:96px;image-rendering:pixelated;background:#fff'; const m = new Uint8Array(1600); for (let i = 0; i < 1600; i++) m[i] = d[i * 4 + 3]!; return { m, c }; };
  const all: { k: string; m: Uint8Array }[] = []; for (const t of TECHS) for (let i = 0; i < TECH_STEPS[t].length; i++) { const r = await ras(t, i); all.push({ k: EN[t] + (i ? i + 1 : ''), m: r.m }); cell(r.c as unknown as Element, EN[t]); }
  const out: [string, number, number][] = []; for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) { const A1 = all[a]!, B1 = all[b]!; if (A1.k.replace(/\d/, '') === B1.k.replace(/\d/, '')) continue; let n = 0, u = 0, p = 0, q = 0; for (let i = 0; i < 1600; i++) { const lo = Math.min(A1.m[i]!, B1.m[i]!), hi = Math.max(A1.m[i]!, B1.m[i]!); n += lo; u += hi; if (lo > 127) p++; if (hi > 127) q++; } out.push([A1.k + ' / ' + B1.k, +(n / u).toFixed(3), +(p / Math.max(1, q)).toFixed(3)]); }
  out.sort((x, y) => y[1] - x[1]); (globalThis as { __overlap?: unknown }).__overlap = out.slice(0, 12);
}
(globalThis as { __ready?: boolean }).__ready = true;
export {};
