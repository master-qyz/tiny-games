// 归岛：一张岛的侧影，十处地基。另有茶摊、歇息。鱼塘单独一页。
import type { FishInstance } from '../../sim/fight/api';
import { HOME, HOME_MAP, TEAS, type HomeId } from '../../data/home';
import { SLOT_LV } from '../../sim/build/api';
import { CLANS } from '../../data/clans';
import { SPECIES_MAP } from '../../data/species';
import { registry } from '../../sim/build';
import { pondXpNeed } from '../../sim/progress/home';
import { h, lenText, massText, num, svg } from '../dom';
import { blank, btn, chip, matLabel, meter, price } from '../dom-kit';
import { registerPanel } from '../dom-panel';
import { icon } from '../icons';
import { type Kid, act, diff, diffLine, keeper, pic, popKey, presetOf, roman, tierText, trial, refocus } from './shared';
import './home.css';

/** 各处地基在侧影上的位置：x 0..100，g 为高出海面多少，画幅 100×31，海面在 y=26 */
const SEA = 26, SITE: Record<HomeId, [x: number, g: number, kind: 'house' | 'tower' | 'stall' | 'rack' | 'pond' | 'pier']> = { tourpier: [6, 0.5, 'pier'], boatyard: [16.5, 1.4, 'house'], market: [27.5, 3.4, 'house'], smokehouse: [38.5, 6, 'rack'], workshop: [49, 9.2, 'house'], museum: [59.5, 13.2, 'tower'], studio: [69.5, 10, 'stall'], juicebar: [78, 6.4, 'stall'], aquarium: [86.6, 3.6, 'pond'], beacon: [95.4, 2, 'tower'] };
/** 山是梯田式的：每处地基一小块平地，之间顺坡接上 */
const LAND = (() => { let d = `M-1 32V${SEA - 0.2}`, px = 4, py = SEA - 0.2; for (const [x, g, k] of Object.values(SITE)) { if (k === 'pier') continue; const y = SEA - g, w = 3.6; d += `C${px + (x - w - px) * 0.5} ${py} ${px + (x - w - px) * 0.5} ${y} ${x - w} ${y}H${x + w}`; px = x + w; py = y; } return d + `Q100 ${py} 101 ${SEA}V32Z`; })();
function build(k: (typeof SITE)[HomeId][2], lv: number): string {
  if (!lv) return '<path d="M-2.6 0V-2.2M2.6 0V-2.2M-2.6 -1.7H2.6" class="st"/>'; const roof = (y: number, w: number, t = 1.5) => `<path d="M${-w - 0.7} ${y}Q${-w * 0.6} ${y - 0.3} ${-w * 0.45} ${y - t}H${w * 0.45}Q${w * 0.6} ${y - 0.3} ${w + 0.7} ${y}Z" class="rf"/>`, wall = (y: number, w: number, ht: number, n = 2) => `<path d="M${-w} ${y}h${2 * w}v${-ht}h${-2 * w}z" class="wl"/>${Array.from({ length: n }, (_, i) => `<path d="M${-w + ((i + 0.5) * 2 * w) / n - 0.35} ${y - ht * 0.25}h.7v${-ht * 0.45}h-.7z" class="wd"/>`).join('')}`;
  if (k === 'tower') { let o = '', y = 0; const n = 1 + lv; for (let i = 0; i < n; i++) { const w = 2.1 - i * 0.2; o += wall(y, w, 1.5, 1) + roof(y - 1.5, w, 0.7); y -= 2.1; } return o; }
  if (k === 'house') { let o = '', y = 0; const n = lv > 3 ? 3 : lv > 1 ? 2 : 1, w0 = 2.2 + lv * 0.32; for (let i = 0; i < n; i++) { const w = w0 - i * 0.8; o += wall(y, w, 1.7, 3 - i) + roof(y - 1.7, w, i === n - 1 ? 1.5 : 0.8); y -= 2.4; } return o; }
  if (k === 'stall') return `<path d="M-2.4 0V-2.6M2.4 0V-2.6" class="st"/>${roof(-2.5, 2.4 + lv * 0.12, 1.2)}<path d="M-1.6 0v-.9h3.2v.9z" class="rf"/>${lv > 2 ? '<path d="M3.6 0V-3.6l1.4 .5-1.4 .5" class="st"/>' : ''}`;
  if (k === 'rack') return Array.from({ length: Math.min(4, 1 + lv) }, (_, i) => { const x = -3 + i * 2; return `<path d="M${x} 0V-2.6M${x + 1.4} 0V-2.6M${x - 0.3} -2.5h2M${x + 0.3} -2.4v1.2M${x + 0.8} -2.4v1.4" class="st"/>`; }).join('');
  if (k === 'pier') return `<path d="M${-3 - lv * 0.7} -.7H3M-4 -.7V1.6M-1 -.7V1.4M2 -.7V1" class="st"/>${lv > 1 ? wall(-0.7, 1.4, 1.4, 1) + roof(-2.1, 1.4, 0.8) : ''}`;
  return `<ellipse cx="0" cy="-.2" rx="${2.6 + lv * 0.25}" ry=".8" class="pd-w"/>${lv > 1 ? '<path d="M1.6 -.4Q2.4 -2.6 3.6 -2.8M3.6 -2.8q-.9 .1-1 .9M3.6 -2.8q.6 .5 .3 1.2" class="st"/>' : ''}`;
}
registerPanel('home', (c) => {
  const P = c.progress; let sel: HomeId = typeof c.arg === 'string' && HOME_MAP.has(c.arg) ? (c.arg as HomeId) : 'market', tab = '', flash = ''; const s = P.s, lvOf = (id: string) => P.s.home[id] ?? 0; c.title('归岛', '外婆的岛，如今归你扫');
  if (typeof c.arg !== 'string') sel = HOME.find((x) => !P.can({ c: 'build', id: x.id }))?.id ?? 'market';
  const draw = () => { const top = Array.from(c.body.querySelectorAll('.scroll')).map((e) => e.scrollTop); c.body.replaceChildren(tab === 'isle' ? isle() : h('div.scroll.te', null, tea())); c.body.querySelectorAll('.scroll').forEach((e, i) => { e.scrollTop = top[i] ?? 0; }); foot(); refocus(c); };
  function isle() {
    const night = s.time < 5.5 || s.time > 19, art = h('div.il', { class: night ? 'nt' : '' }); art.append(svg(`<svg viewBox="0 0 100 31"><path d="M-2 26Q12 14 24 19T44 15T60 20L68 26Z" class="far"/><path d="M70 26Q82 12 91 17T104 26Z" class="far b"/><path d="${LAND}" class="land"/><path d="${LAND.replace(/V32Z$/, '')}" class="path" transform="translate(0 .55)"/>${HOME.map((b) => { const [x, y, k] = SITE[b.id]; return `<g transform="translate(${x} ${SEA - y}) scale(.92)" class="b ${lvOf(b.id) ? '' : 'e'}">${build(k, lvOf(b.id))}</g>`; }).join('')}<path d="M0 26.3Q4 25.8 8 26.3T16 26.3T24 26.3T32 26.3T40 26.3T48 26.3T56 26.3T64 26.3T72 26.3T80 26.3T88 26.3T96 26.3T104 26.3V32H0Z" class="sea"/><path d="M6 28.4q2 -.5 4 0t4 0M44 29q2 -.5 4 0t4 0M70 28.3q2 -.5 4 0t4 0" class="wv"/></svg>`));
    HOME.forEach((b) => { const [x, y] = SITE[b.id], ok = !P.can({ c: 'build', id: b.id }); art.append(h('button', { class: `${sel === b.id ? 'on' : ''} ${ok ? 'ok' : ''}`, 'data-f': b.id, 'data-first': sel === b.id, style: { left: `${x}%`, top: `${((SEA - y) / 31) * 100}%` }, onclick: () => { sel = b.id; flash = ''; draw(); const e = c.root.closest('.is-short') && c.body.querySelector('.hd'); if (e) c.body.scrollTop += e.getBoundingClientRect().top - c.body.getBoundingClientRect().top - 6; } }, h('b', null, b.name), h('small', null, lvOf(b.id) ? `${roman(lvOf(b.id))}级` : '空地'))); });
    const d = HOME_MAP.get(sel)!, lv = lvOf(sel), nx = d.levels[lv], off = P.can({ c: 'build', id: sel }), D = nx?.mods ? diff(P.loadout(), trial(c, (g) => { g.home = { ...g.home, [sel]: lv + 1 }; })) : [];
    return h('div.hm', null, art, h('div.cols.hd', null, h('div.scroll', null, h('div.hm-t', null, h('i.brush', null, d.ch), h('div', null, h('h3.nmb', null, d.name, h('small', null, lv ? `${roman(lv)}级` : '还是块空地')), h('p.dim', null, d.blurb))), flash && h('p.said', null, flash), nx ? h('p.note.sea', null, h('b', null, lv ? `扩到${roman(lv + 1)}级　` : '动工　'), nx.desc, D.length > 0 && h('span', { style: { display: 'block' } }, diffLine(D, 4))) : h('p.note', null, '修到头了。再修就要跟海商量了。'), nx && h('div.btns', null, price(P.price('build:' + sel), P.s), btn(lv ? `扩到${roman(lv + 1)}级` : '动工', () => { if (c.run({ c: 'build', id: sel })) { flash = `「${d.name}」${lv ? '又高了一截' : '立起来了'}`; draw(); } }, { kind: 'main', id: 'build', off })), off && nx && h('p.dim', null, off)),
      h('div.scroll', null, h('ol.hm-l', null, d.levels.map((l, i) => h('li', { class: i < lv ? 'on' : i === lv ? 'nx' : '' }, h('i', null, roman(i + 1)), h('p', null, l.desc), h('small', null, i >= lv && s.lv < l.lv ? `${l.lv} 级` : i < lv ? icon('check') : '')))))));
  }
  function tea(): Kid {
    const n = P.fx('tea'), cur = s.tea?.day === s.day ? s.tea.id : null, base = P.price('tea')?.coin ?? 0;
    if (!n) return blank('茶摊还没支起来。先去岛上把那块空地修了'); return [keeper(c, 'rook', cur ? '今天喝过了，再喝睡不着。' : '一天一盏，管到夜里。'), h('div.te-g', null, TEAS.map((t, i) => { const off = P.can({ c: 'tea', id: t.id }); return h('article', { class: `${cur === t.id ? 'on' : ''} ${i >= n ? 'no' : ''}` }, svg(`<svg viewBox="0 0 48 48"><path d="M9 20h30q0 18-15 18T9 20z" class="cp"/><path d="M12 24h24q-2 11-12 11T12 24z" fill="${['#8a6a3a', '#9a4a24', '#6d8a4a', '#7f8f3a', '#7a4a2a', '#5a8f5a', '#d8d2a0', '#8f7a9a'][i]}" stroke="none"/><path d="M18 14q-3-4 0-7M25 15q-3-5 0-9M32 14q-3-4 0-7" class="st"/></svg>`), h('b', null, i < n ? t.name : '？？'), h('p', null, i < n ? t.desc : `茶摊再扩一级才有`), cur === t.id ? chip('今天这盏', { fill: true }) : i < n && h('div.btns', null, price({ coin: Math.round((base * t.coin) / 5) * 5 }, P.s), btn('来一盏', () => { if (c.run({ c: 'tea', id: t.id })) draw(); }, { id: 't-' + t.id, off }))); })),
      h('span.lab', null, '歇一歇'), h('p.txt', null, '找个地方坐下，看海看到你要的时辰。睡过了夜，日子就翻一页。'), h('div.btns', null, btn('找个地方坐下', () => act(c, 'rest'), { id: 'rest', icon: 'moon', off: s.docked ? null : '要靠了岸才行' }), P.fx('omen') > 0 && btn('问天', () => act(c, 'omen'), { id: 'omen', icon: 'cloudy', note: '请它换个天气' }))];
  }
  function foot() {
    const p = P.pending(), m = [...Object.entries(p.mats).filter(([, v]) => v).map(([k, v]) => `${matLabel(k as never)} ${v}`), ...Object.entries(p.baits).filter(([, v]) => v).map(([k, v]) => `${registry.baits.get(k)?.name ?? k} ${v}`)];
    c.foot.replaceChildren(h('div.foot-l.pd-f', null, h('div', { style: { width: '17rem' } }, meter('晒场与鱼塘', p.hours, p.capHours, { right: `${p.hours.toFixed(1)} / ${p.capHours} 时` })), h('span', null, p.coin ? h('span.price', null, h('span', null, icon('coin'), num(p.coin))) : null, m.join('　') || (p.coin ? '' : '还没攒下什么'))), btn('去鱼塘', () => c.ui.open('pond'), { id: 'pond', kind: 'quiet' }), btn('收', () => { if (c.run({ c: 'collect' })) { c.audio.play('ui.coin'); draw(); } }, { id: 'collect', kind: P.can({ c: 'collect' }) ? 'line' : 'seal', off: P.can({ c: 'collect' }) }));
  }
  c.tabs([{ id: 'isle', name: '岛上' }, { id: 'tea', name: '茶摊与歇息' }], (id) => { tab = id; draw(); }, c.arg === 'tea' || c.arg === 'rest' ? 'tea' : 'isle'); return { size: 'full', refresh: draw, key: (k) => popKey(c, k) };
});

// ───── 鱼塘 ─────
registerPanel('pond', (c) => {
  type Pet = FishInstance & { lv: number; xp: number }; const P = c.progress; let sel = '', t = 0; c.title('鱼塘', '小螺给每条都起了名字，但不肯告诉你');
  let swim: { e: HTMLElement; a: number; v: number; r: number; y: number; w: number }[] = []; const all = () => P.s.pond as Pet[], on = (u: string) => presetOf(P.s).companions.indexOf(u);
  const draw = () => {
    const A = all(), cap = P.fx('pondCap'); if (!A.some((f) => f.uid === sel)) sel = A[0]?.uid ?? ''; const f = A.find((x) => x.uid === sel), water = h('div.pw', null, h('i.lp', { style: { left: '12%', top: '20%' } }), h('i.lp.b', { style: { left: '78%', top: '64%' } }), h('i.lp', { style: { left: '66%', top: '12%' } }));
    const k = c.root.closest('.is-short') ? 0.62 : 1, big = Math.max(1, ...A.map((x) => x.len)), old = new Map(swim.map((q) => [q.e.dataset.f, q])); swim = A.map((x, i) => { const w = (74 + 96 * Math.sqrt(x.len / big)) * k, o = old.get(x.uid), e = h('button', { class: x.uid === sel ? 'on' : '', 'data-f': x.uid, 'data-first': x.uid === sel, onclick: () => { sel = x.uid; draw(); } }, h('span', null, pic(c, x.sp, w, w / 2, { gold: x.gold })), h('small', null, `${SPECIES_MAP.get(x.sp)!.name} ${x.lv}级`, on(x.uid) >= 0 && icon('anchor'))); water.append(e); return { e, a: o?.a ?? i * 2.4 + 0.6, v: o?.v ?? (i % 2 ? -1 : 1) * (0.1 + 0.05 * (i % 3)), r: 0.14 + 0.75 * ((i * 0.618) % 1), y: 0, w }; });
    c.body.replaceChildren(h('div.cols.po', null, h('div.po-l', null, water, h('p.dim', null, `${A.length} / ${cap} 条，最多养到 ${P.fx('pondLv')} 级。在塘里慢慢长，带出海长得快，喂鱼最快。`)), h('div.scroll', null, f ? detail(f) : [keeper(c, 'pip'), blank('塘是空的。钓到喜欢的，在鱼市点「放进鱼塘」')]))); place(); refocus(c);
  };
  const place = () => { for (const q of swim) { const x = 50 + Math.cos(q.a) * 40 * (0.35 + 0.65 * q.r), y = 47 + Math.sin(q.a) * 38 * (0.3 + 0.7 * q.r); q.e.style.left = `${x}%`; q.e.style.top = `${y}%`; (q.e.firstElementChild as HTMLElement).style.transform = `scaleX(${-Math.sin(q.a) * q.v > 0 ? 1 : -1}) rotate(${(Math.sin(t * 1.7 + q.a) * 4).toFixed(1)}deg)`; q.e.style.zIndex = String(Math.round(y)); } };
  function detail(f: Pet): Kid {
    const s = SPECIES_MAP.get(f.sp)!, at = on(f.uid), need = pondXpNeed(f.lv), max = f.lv >= P.fx('pondLv'), food = P.s.hold.slice().sort((a, b) => P.sellValue(a) - P.sellValue(b));
    return [h('div.so-pic', null, pic(c, s, 260, 116, { gold: f.gold })), h('h3.nmb', null, s.name, h('small', null, `${tierText(f.tier)}　${lenText(f.len)}　${massText(f.mass)}`), at >= 0 && chip('随行', { fill: true })), meter(`${f.lv} 级`, max ? 1 : f.xp, max ? 1 : need, { right: max ? '到塘的极限了' : `${Math.floor(f.xp)} / ${need}`, col: 'var(--sea)' }),
      h('p.note.sea', { style: { marginTop: '1.4rem' } }, h('b', null, `${CLANS[s.clan].name}的本事　`), `${CLANS[s.clan].act}。每六秒出手一次，${f.lv} 级是 ${Math.round((0.66 + 0.045 * f.lv) * 100)}% 的分量，长一级多半成。`), h('div.btns', null, at >= 0 ? btn('让它歇着', () => { if (c.run({ c: 'slot', kind: 'companion', i: at, id: null })) draw(); }, { id: 'off' }) : btn('带着出海', () => take(f), { id: 'take', kind: 'main', icon: 'anchor' }), btn('放生', async () => { if (await c.confirm({ title: `放了${s.name}？`, text: `它在塘里长到了 ${f.lv} 级。放了就不回来了，也可能在海上再碰见。`, ok: '放它走', danger: true }) && c.run({ c: 'free', uid: f.uid })) { c.toast('它绕了一圈，才走'); draw(); } }, { id: 'free', kind: 'quiet' })),
      h('span.lab', null, max ? '它已经长到这口塘养得起的极限了' : food.length ? '拿舱里的鱼喂它。阶高、品相好的长得快' : '舱里没有鱼可喂'), !max && food.length > 0 && h('div.fd', null, food.map((x) => { const off = P.can({ c: 'feed', uid: f.uid, food: x.uid }); return h('button', { class: off ? 'no' : '', 'data-f': 'fd' + x.uid, onclick: () => { if (off) { c.toast(off, 'bad'); return; } if (c.run({ c: 'feed', uid: f.uid, food: x.uid })) draw(); } }, pic(c, x.sp, 72, 34, { gold: x.gold }), h('b', null, SPECIES_MAP.get(x.sp)!.name), h('small', null, `${tierText(x.tier)}　值 ${num(P.sellValue(x))}`)); }))];
  }
  function take(f: Pet) { const p = presetOf(P.s), open = SLOT_LV.companions.filter((n) => P.s.lv >= n).length, i = p.companions.findIndex((x, k) => k < open && !x), at = i >= 0 ? i : 0, off = P.can({ c: 'slot', kind: 'companion', i: at, id: f.uid }); if (off) { c.toast(off, 'bad'); return; } if (c.run({ c: 'slot', kind: 'companion', i: at, id: f.uid })) draw(); }
  draw(); return { size: 'full', refresh: draw, key: (k) => popKey(c, k), tick: (dt) => { t += dt; if (c.ui.settings.calm) return; for (const q of swim) q.a += q.v * dt; place(); } };
});
