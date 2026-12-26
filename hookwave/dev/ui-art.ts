// 联系表：图标、立绘、鱼。?s=tech|tech2|sil|icons|glyph|keys|logo|people|person|fish&k=缩放
import type { Tech } from '../src/core/types';
import { TECH_STEPS, omenIcon, techIcon, techSvg } from '../src/ui/icons/tech';
import type { FishAnim } from '../src/sim/fight/api';
const Q = new URLSearchParams(location.search), S = Q.get('s') ?? 'tech', A = document.getElementById('a')!, num = (k: string, d: number) => +(Q.get(k) ?? d);
const cell = (e: Element | string, label = '', w = 96, bg = '') => { const c = document.createElement('div'); c.className = 'c'; if (typeof e === 'string') { const t = document.createElement('div'); t.innerHTML = e; e = t.firstElementChild!; } (e as SVGElement).style.width = w + 'px'; (e as SVGElement).style.height = 'auto'; if (bg) c.style.background = bg; c.append(e); if (label) { const s = document.createElement('small'); s.textContent = label; c.append(s); } A.append(c); return c; };
const TECHS = Object.keys(TECH_STEPS) as Tech[], EN: Record<Tech, string> = { oppose: 'Counter', give: 'Give', bow: 'Dip', hoist: 'Lift', pluck: 'Pluck', pump: 'Pump', unwind: 'Spin', still: 'Wait', rhythm: 'Beat', tune: 'Tune', track: 'Track', chase: 'Chase', breath: 'Breathe', arc: 'Weave', steer: 'Steer', doubt: 'Fake-out' };
if (S === 'tech') for (const t of TECHS) TECH_STEPS[t].forEach((_, i) => cell(techIcon(t, { step: i, t: Q.has('t') ? num('t', 0) : null }), EN[t] + (i ? ' 2' : ''), num('w', 120)));
if (S === 'tell') { for (const t of TECHS) cell(techIcon(t, { phase: 'tell', close: 0.4 }), EN[t], num('w', 120)); for (const a of ['swim', 'dash', 'turn', 'dive', 'rise', 'leap', 'shake', 'roll', 'limp', 'coil', 'charge', 'puff', 'cling', 'glow', 'open', 'vanish', 'sing', 'breathe', 'spin', 'slam'] as FishAnim[]) cell(omenIcon(a, { x: -1 }), a, 90); }
if (S === 'sil') { document.body.style.background = '#fff'; document.body.style.color = '#000'; for (const w of [32, 48, 96]) for (const t of TECHS) TECH_STEPS[t].forEach((_, i) => { const e = cell(techSvg(t, { step: i }, true), w > 40 ? EN[t] : '', w).firstElementChild as SVGElement; e.style.filter = 'brightness(0)'; }); }
// 重叠率：32px 纯黑剪影，2px 模糊后以 0.5 为界，交并比；另算不加模糊的
if (S === 'overlap') {
  const ras = async (t: Tech, step: number) => { const im = new Image(); im.src = 'data:image/svg+xml,' + encodeURIComponent(techSvg(t, { step }, true).replace(/var\([^)]*\)/g, '#000').replace('<svg ', '<svg width="32" height="32" ')); await im.decode(); const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d')!; x.filter = 'blur(1px)'; x.drawImage(im, 0, 0, 32, 32); const d = x.getImageData(0, 0, 32, 32).data; c.style.cssText = 'width:96px;image-rendering:pixelated;background:#fff'; const m = new Uint8Array(1024); for (let i = 0; i < 1024; i++) m[i] = d[i * 4 + 3]! > 110 ? 1 : 0; return { m, c }; };
  const all: { k: string; m: Uint8Array }[] = []; for (const t of TECHS) for (let i = 0; i < TECH_STEPS[t].length; i++) { const r = await ras(t, i); all.push({ k: EN[t] + (i ? i + 1 : ''), m: r.m }); cell(r.c as unknown as Element, EN[t]); }
  const out: [string, number][] = []; for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) { const A1 = all[a]!, B1 = all[b]!; if (A1.k.replace(/\d/, '') === B1.k.replace(/\d/, '')) continue; let n = 0, u = 0; for (let i = 0; i < 1024; i++) { n += A1.m[i]! & B1.m[i]!; u += A1.m[i]! | B1.m[i]!; } out.push([A1.k + ' / ' + B1.k, +(n / u).toFixed(3)]); }
  out.sort((x, y) => y[1] - x[1]); (globalThis as { __overlap?: unknown }).__overlap = out.slice(0, 12);
}
(globalThis as { __ready?: boolean }).__ready = true;
export {};
