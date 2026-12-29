// 按钮扫描：每一页在每种屏幕上，能点的东西够不够大、挤不挤、有没有字跑出来、有没有压到刘海和小白条。
//   node tools/btn-scan.mjs [--only=core.settings,kit] [--screen=se,ipadl] [--lang=zh|en]
// 触屏：点得到的范围 ≥44×44（用 ::after 撑大的也算），两个之间 ≥8px，输入框字 ≥16px（小了 iPhone 会自己放大页面）；Deck：字 ≥13px（图标里画的字母算图，不查）。
// 成组的（分段开关、字母格）里面允许挨着：外层带 role=group / radiogroup / tablist 就算一组。
import { host, registry, SCREENS, openPage, cli, isMain } from './drive.mjs';

/** 在页面里量一页。safe：让出来的边 */
const measure = async ({ touch, deck, safe, hud }) => {
  const GROUP = '[role=group],[role=radiogroup],[role=tablist],.segs,.code-grid,.set-dd', out = [], W = innerWidth, H = innerHeight, ui = document.getElementById('ui'), add = (why, e, t = '') => out.push(`${why}  ${(e.getAttribute('aria-label') || e.textContent || e.className || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 24)}${t ? '  ' + t : ''}`);
  const real = (e, c) => parseFloat(c.fontSize) || parseFloat(getComputedStyle(e, '::after').fontSize); /* 窄格子里原字收成 0，换成 ::after 里的短名：量短名 */ const seen = (e) => e.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true }) && !e.closest('[inert]'), box = (e) => e.getBoundingClientRect(), n0 = (x) => Math.round(x * 10) / 10;
  const root = (!hud && (await import('/src/core/focus.js')).top()?.el) || ui, scroller = (e) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (p.scrollHeight > p.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(p).overflowY)) return p; return null; };
  const center = (e) => { const s = scroller(e); if (!s) return; const a = box(e), b = box(s); s.scrollTop += a.top + a.height / 2 - (b.top + b.height / 2); };
  const mine = (e, x, y) => { const q = document.elementFromPoint(x, y); return !!q && (q === e || e.contains(q) || q.closest?.('label')?.contains(e)); };
  const L = [...root.querySelectorAll('button, a[href], input:not([type=hidden]):not([hidden]), textarea, [role=button], [role=tab]')].filter((e) => seen(e) && box(e).width > 0), at = [];
  for (const e of L) {
    if (e.disabled) continue; center(e); const r = box(e), cx = Math.min(W - 22, Math.max(22, r.left + r.width / 2)), cy = Math.min(H - 22, Math.max(22, r.top + r.height / 2)), range = e.type === 'range';
    if (r.bottom <= 0 || r.top >= H || r.right <= 0 || r.left >= W) { add('在屏幕外', e, `${n0(r.left)},${n0(r.top)}`); continue; }
    if (touch) {
      const pts = [[-21, 0], [21, 0], [0, -21], [0, 21], [-15, -15], [15, -15], [-15, 15], [15, 15]], miss = pts.filter(([x, y]) => !mine(e, range ? cx : cx + x, cy + y)).length;
      if (miss && (r.width < 44 || r.height < 44 || miss > 2)) { const q = pts.map(([x, y]) => (mine(e, range ? cx : cx + x, cy + y) ? null : document.elementFromPoint(cx + x, cy + y))).find(Boolean); add(r.width < 44 || r.height < 44 ? '太小' : '被挡住', e, `${n0(r.width)}×${n0(r.height)}${r.width < 44 || r.height < 44 || !q ? '' : ' 挡着它的是 ' + (q.className?.baseVal ?? q.className ?? q.tagName)}`); }
      if (/^(text|search|password|)$/.test(e.type || '') || e.tagName === 'TEXTAREA') if (/INPUT|TEXTAREA/.test(e.tagName) && parseFloat(getComputedStyle(e).fontSize) < 16) add('输入框字小于 16', e, getComputedStyle(e).fontSize);
      if (!scroller(e) && (r.top < safe[0] - .5 || r.right > W - safe[1] + .5 || r.bottom > H - safe[2] + .5 || r.left < safe[3] - .5)) add('压到安全区', e, [r.left, r.top, r.right, r.bottom].map(n0).join(','));
      const s = scroller(e); at.push({ e, s, r: { l: r.left, t: r.top + (s?.scrollTop || 0), r: r.right, b: r.bottom + (s?.scrollTop || 0) }, g: e.closest(GROUP) });
    }
    const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), rg = document.createRange(); while (walk.nextNode()) { // 字跑出按钮
      const t = walk.currentNode; if (!t.data.trim() || !seen(t.parentElement)) continue; rg.selectNodeContents(t); for (const q of rg.getClientRects()) if (q.left < r.left - 1.5 || q.right > r.right + 1.5 || q.top < r.top - 3 || q.bottom > r.bottom + 3) { add('字跑出来了', e, q.left < r.left - 1.5 || q.right > r.right + 1.5 ? `左右：字 ${n0(q.left)}–${n0(q.right)} 框 ${n0(r.left)}–${n0(r.right)}` : `上下：字 ${n0(q.top)}–${n0(q.bottom)} 框 ${n0(r.top)}–${n0(r.bottom)}`); break; }
    }
  }
  for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) {
    const a = at[i], b = at[j]; if (a.s !== b.s || (a.g && a.g === b.g) || a.e.contains(b.e) || b.e.contains(a.e)) continue;
    const dx = Math.max(a.r.l, b.r.l) - Math.min(a.r.r, b.r.r), dy = Math.max(a.r.t, b.r.t) - Math.min(a.r.b, b.r.b), d = Math.max(dx, dy); if (d < 7.5) add('挨得太近', a.e, `和「${(b.e.getAttribute('aria-label') || b.e.textContent).trim().slice(0, 12)}」只隔 ${n0(d)}px`);
  }
  for (const e of root.querySelectorAll('*')) { // 横着滚出来的、Deck 上看不清的
    if (!seen(e)) continue; const c = getComputedStyle(e); if (/auto|scroll/.test(c.overflowX) && !/auto|scroll/.test(e.dataset.x || '') && e.scrollWidth > e.clientWidth + 1 && c.overflowX !== 'hidden' && !e.hasAttribute('data-hscroll')) { const x = box(e).left + e.clientLeft + e.clientWidth, o = [...e.querySelectorAll('*')].find((k) => box(k).right > x + 1 && seen(k)); add('横向溢出', e, `${e.scrollWidth}>${e.clientWidth}，伸出去的是 ${o ? (o.className?.baseVal ?? o.className) || o.tagName : '?'}`); }
    if (!e.matches('button, svg, svg *, input, textarea') && [...e.childNodes].some((t) => t.nodeType === 3 && t.data.trim()) && c.overflowX === 'visible' && e.clientWidth && e.scrollWidth > e.clientWidth + 1 && !e.closest('button')) add('字比格子宽', e, `${e.scrollWidth}>${e.clientWidth}`);
    if (deck && !e.closest('svg') && [...e.childNodes].some((t) => t.nodeType === 3 && t.data.trim()) && real(e, c) < 13) add('字小于 13', e, real(e, c) + 'px');
  }
  return { n: L.length, bad: [...new Set(out)] };
};
/** 刘海和小白条：[上, 右, 下, 左] */
const SAFE = { ip13: [47, 0, 34, 0], ip13l: [0, 47, 21, 47], ipad: [24, 0, 20, 0], ipadl: [24, 0, 20, 0] };

/** 返回 [{ id, screen, lang, n, bad }]。H：已经开着的 host */
export async function btnScan(H, { only = '', screens = Object.keys(SCREENS), langs = ['zh', 'en'], log = () => {} } = {}) {
  const pages = await registry('pages', only), rows = [];
  for (const lang of langs) for (const touch of [true, false]) {
    const list = screens.filter((k) => !!SCREENS[k].touch === touch); if (!list.length) continue;
    const g = await H.open({ params: 'debug&fresh&q=low&noloop&norender&mode=free', w: SCREENS[list[0]].w, h: SCREENS[list[0]].h, touch, pad: touch ? null : 'deck', lang });
    for (const k of list) {
      const S = SCREENS[k], safe = SAFE[k] || [0, 0, 0, 0]; await g.page.setViewportSize({ width: S.w, height: S.h });
      await g.page.evaluate((s) => { ['--st', '--sr', '--sb', '--sl'].forEach((n, i) => document.documentElement.style.setProperty(n, s[i] + 'px')); }, safe);
      for (const p of pages) {
        let r; try { await openPage(g.page, p); r = await g.page.evaluate(measure, { touch, deck: !touch, safe, hud: p.kind === 'hud' }); } catch (e) { r = { n: 0, bad: ['打不开  ' + e.message.split('\n')[0].slice(0, 160)] }; }
        rows.push({ id: p.id, screen: S.name, lang, ...r }); if (r.bad.length) log(`${p.id}  ${S.name}  ${lang}\n    ${r.bad.slice(0, 12).join('\n    ')}${r.bad.length > 12 ? `\n    …还有 ${r.bad.length - 12} 条` : ''}`);
      }
    }
    if (g.errors.length) { rows.push({ id: '页面报错', screen: '', lang, n: 0, bad: [...new Set(g.errors)].slice(0, 5) }); log('报错 ' + g.errors.slice(0, 3).join('\n')); } await g.close();
  }
  return rows;
}
if (isMain(import.meta.url)) {
  const a = cli(), H = await host(); let rows = [];
  try { rows = await btnScan(H, { only: a.only || '', screens: a.screen ? a.screen.split(',') : undefined, langs: a.lang ? [a.lang] : undefined, log: console.log }); } finally { await H.close(); }
  const bad = rows.filter((r) => r.bad.length); console.log(`看了 ${rows.length} 页次、${rows.reduce((n, r) => n + r.n, 0)} 个能点的；有问题 ${bad.length} 页次、${bad.reduce((n, r) => n + r.bad.length, 0)} 条`); process.exit(bad.length ? 1 : 0);
}
