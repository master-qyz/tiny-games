// 文字里的彩色小图标（24 网格，自带 ink 外描边，叠在任何底色上都读得出），以及键帽与手柄键形。
import { toNode as svg } from './pen';
import { burst } from './tech';
const INK = 'var(--ti-ink, #071427)', FOAM = '#F5FBFF', VOLT = 'var(--ti-you, #D4FF3A)', SUN = 'var(--ti-now, #FFC933)', CORAL = 'var(--ti-off, #FF4D5E)', AQUA = 'var(--aqua, #1FE0D2)';
const J = 'stroke-linejoin="round" stroke-linecap="round"';
/** 先垫一圈 ink 再画本色 */
const two = (d: string, fill: string, st = 'none', w = 0) => `<path d="${d}" fill="${INK}" stroke="${INK}" stroke-width="${w + 3}" ${J}/><path d="${d}" fill="${fill}" stroke="${st}" stroke-width="${w}" ${J}/>`;
const top = (d: string, fill: string, st = 'none', w = 0) => `<path d="${d}" fill="${fill}" stroke="${st}" stroke-width="${w}" ${J}/>`;
const PILL = 'M12 2.600a5.900 5.900 0 0 1 5.900 5.900v7a5.900 5.900 0 0 1-11.800 0v-7A5.900 5.900 0 0 1 12 2.600z';
const G: Record<string, string> = {
  reel: two(PILL, INK, FOAM, 2.2) + top('M8.300 13h7.400v2.500a3.700 3.700 0 0 1-7.400 0z', VOLT) + top('M10 7.200l2 2 2-2', 'none', FOAM, 1.6),
  give: two(PILL, INK, FOAM, 2.2) + top('M8.300 11h7.400V8.500a3.700 3.700 0 0 0-7.400 0z', VOLT) + top('M10 16.800l2-2 2 2', 'none', FOAM, 1.6),
  lean: two('M12 2.800L21.200 12 12 21.200 2.800 12z', INK, FOAM, 2.2) + top('M10 7.500l5.800 4.500-5.800 4.500z', VOLT, VOLT, 1),
  strike: two('M12 2.800a9.200 9.200 0 1 0 0 18.400 9.200 9.200 0 0 0 0-18.400z', INK, SUN, 2.4) + top(burst(12, 12, 6.300), SUN),
  off: two('M8.300 2.800h7.400l5.500 5.500v7.400l-5.500 5.500H8.300l-5.500-5.500V8.300z', INK, CORAL, 2.400) + top('M9.800 8.700v6.600M14.200 8.700v6.600', 'none', FOAM, 2.600),
  line: `<path d="M2.500 13.500c3 0 3.200-6.500 6.200-6.500s3 10 6.100 10 3-6.500 6.700-6.500" fill="none" stroke="${INK}" stroke-width="7" ${J}/><path d="M2.500 13.500c3 0 3.200-6.500 6.200-6.500s3 10 6.100 10 3-6.500 6.700-6.500" fill="none" stroke="${AQUA}" stroke-width="3.600" ${J}/>`,
  guard: two('M12 2.500l8.300 2.800v6.200c0 5.200-3.400 8.500-8.300 10-4.900-1.500-8.300-4.800-8.300-10V5.300z', FOAM) + top('M12 5.300v13.200c-3-1.200-5.500-3.500-5.500-7V7.200z', '#9DB4CC'),
  stam: two('M12 20.500C5.300 16 2.700 12.700 2.700 9A4.900 4.900 0 0 1 12 6.800 4.900 4.900 0 0 1 21.300 9c0 3.700-2.600 7-9.300 11.500z', '#FF7A8A') + top('M6.200 9.300a2 2 0 0 1 1.900-2', 'none', '#FFE1E5', 1.800),
  hype: two('M13 2c.7 4.200 6 6.300 6 12.200a7 7 0 0 1-14 0c0-2.500 1.100-4.400 2.700-6 .3 1.900 1.100 2.900 2.400 3.500C9.600 8 10.700 4.800 13 2z', SUN) + top('M12.300 11.500c.3 2 2.900 2.500 2.900 5a3.200 3.200 0 0 1-6.400 0c0-2.200 2.600-2.600 3.500-5z', '#FF7A3D'),
  clam: two('M12 20.500C5.300 20 2.500 15 2.500 11.300c0-1.300 1-2.400 2.400-2.100C4.700 6.600 6.900 4.900 8.900 6 9.500 3.500 14.500 3.500 15.100 6c2-1.100 4.200.6 4 3.200 1.400-.3 2.400.8 2.400 2.100 0 3.700-2.800 8.700-9.500 9.200z', '#FFB38A') + top('M12 19.500v-10M8.800 18.300L6.600 11.500M15.200 18.300l2.200-6.800', 'none', '#D9694A', 1.700),
  pearl: two('M12 3.300a8.700 8.700 0 1 0 0 17.400 8.700 8.700 0 0 0 0-17.400z', '#EAD9FF') + top('M20.200 9.200A8.700 8.700 0 0 1 6.400 18.700C12.500 19.700 19 16 20.200 9.200Z', '#B99CFF') + top('M7.500 10.500a4.300 4.300 0 0 1 2.800-3', 'none', '#FFFFFF', 2.200),
};
export const GLYPHS = Object.keys(G);
export const glyphSvg = (name: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${G[name] ?? ''}</svg>`;
/** 1em 高，比大写字略大一圈，基线对齐 */
export function glyph(name: string, cls = ''): SVGSVGElement { const e = svg(glyphSvg(name), 'glyph' + (cls ? ' ' + cls : '')); e.style.cssText = 'width:1.25em;height:1.25em;vertical-align:-.27em;flex:none'; return e; }

// ───── 键帽 ─────
const ARROW: Record<string, string> = { '←': 'M15.500 8.500H8.800M11.300 5.500L8.300 8.500l3 3', '→': 'M8.500 8.500h6.700M12.700 5.500l3 3-3 3', '↑': 'M12 12V5.300M9 7.800l3-3 3 3', '↓': 'M12 5v6.700M9 9.200l3 3 3-3' }, NAMES: Record<string, string> = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: 'SPACE', Escape: 'ESC', Enter: 'ENTER', Tab: 'TAB', ShiftLeft: 'SHIFT', ShiftRight: 'SHIFT', Shift: 'SHIFT', ControlLeft: 'CTRL', ControlRight: 'CTRL', Ctrl: 'CTRL', AltLeft: 'ALT', Backspace: 'BACK', CapsLock: 'CAPS', ' ': 'SPACE' };
const MOUSE = ['LMB', 'RMB', 'MMB', 'Wheel', 'Mouse'];
const F = 'font-family="\'Sofia Sans Extra Condensed\',\'Arial Narrow\',sans-serif" font-weight="800"';
/** 受字母与常用代码：'KeyA' 'Digit1' 'Space' 'ArrowLeft' 'LMB' 'Wheel'… */
export function keycapSvg(k: string): string {
  if (MOUSE.includes(k)) { const b = k === 'LMB' ? 'M11 3.600v6.700H5.200V9A5.400 5.400 0 0 1 10.600 3.600z' : k === 'RMB' ? 'M13 3.600v6.700h5.800V9a5.400 5.400 0 0 0-5.400-5.400z' : ''; return `<svg viewBox="0 0 24 24" aria-hidden="true">${two('M12 2.500a6.700 6.700 0 0 1 6.700 6.700v5.600a6.700 6.700 0 0 1-13.400 0V9.200A6.700 6.700 0 0 1 12 2.500z', INK, FOAM, 1.800)}${b ? top(b, VOLT) : ''}${top(b ? 'M6 10.800h12M12 3.200v7.500' : 'M12 6.200v3.600', 'none', b ? FOAM : VOLT, b ? 1.300 : 2.600)}${k === 'Wheel' ? top('M9.800 13.800l2.200 2.200 2.200-2.200', 'none', FOAM, 1.600) : ''}</svg>`; }
  const t = NAMES[k] ?? k.replace(/^(Key|Digit|Numpad)/, '').toUpperCase(), ar = ARROW[t], n = [...t].length, w = ar || n < 2 ? 24 : Math.round(12 + n * 7.300);
  return `<svg viewBox="0 0 ${w} 24" aria-hidden="true"><rect x="1" y="1" width="${w - 2}" height="22" rx="5" fill="${INK}"/><rect x="2.200" y="4" width="${w - 4.400}" height="17.800" rx="4" fill="#9DB4CC"/><rect x="2.200" y="2.200" width="${w - 4.400}" height="16" rx="4" fill="${FOAM}"/>${ar ? `<path d="${ar}" transform="translate(0 1.700)" fill="none" stroke="${INK}" stroke-width="2.200" ${J}/>` : `<text x="${w / 2}" y="${n < 2 ? 15.700 : 14.800}" text-anchor="middle" font-size="${n < 2 ? 16 : 13}" ${F} fill="${INK}">${t.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`}</svg>`;
}
const PAD: Record<string, [t: string, col: string]> = { a: ['A', '#6BE36B'], b: ['B', '#FF6B6B'], x: ['X', '#5AB4FF'], y: ['Y', '#FFD23F'] };
/** 手柄键：按位置与形状认，不靠某一家的图案。a b x y lb rb lt rt ls rs dpad start back */
export function padkeySvg(id: string): string {
  const f = PAD[id]; if (f) { const P: Record<string, [number, number]> = { a: [12, 17], b: [17, 12], x: [7, 12], y: [12, 7] }; return `<svg viewBox="0 0 24 24" aria-hidden="true">${Object.entries(P).map(([k, [x, y]]) => (k === id ? '' : `<circle cx="${12 + (x - 12) * 1.55}" cy="${12 + (y - 12) * 1.55}" r="2.500" fill="#9DB4CC" stroke="${INK}" stroke-width="1.400"/>`)).join('')}<circle cx="${P[id]![0]}" cy="${P[id]![1]}" r="6.200" fill="${f[1]}" stroke="${INK}" stroke-width="1.600"/><text x="${P[id]![0]}" y="${P[id]![1] + 3.500}" text-anchor="middle" font-size="10" ${F} fill="${INK}">${f[0]}</text></svg>`; }
  const T = id.toUpperCase();
  if (id === 'lb' || id === 'rb' || id === 'lt' || id === 'rt') { const L = id[0] === 'l', d = id[1] === 'b' ? (L ? 'M3.500 17V12C3.500 9 6 7 9 7h15.500v10z' : 'M24.500 17V12c0-3-2.500-5-5.500-5H3.500v10z') : L ? 'M5 21V9.500C5 5 9 3 14 3h9v18z' : 'M23 21V9.500C23 5 19 3 14 3H5v18z'; return `<svg viewBox="0 0 28 24" aria-hidden="true">${two(d, FOAM)}<text x="14" y="${id[1] === 'b' ? 16 : 17}" text-anchor="middle" font-size="11" ${F} fill="${INK}">${T}</text></svg>`; }
  if (id === 'ls' || id === 'rs') return `<svg viewBox="0 0 24 24" aria-hidden="true">${two('M12 2.500a9.500 9.500 0 1 0 0 19 9.500 9.500 0 0 0 0-19z', INK, '#9DB4CC', 1.800)}<circle cx="12" cy="12" r="5.800" fill="${FOAM}"/><text x="12" y="15" text-anchor="middle" font-size="9" ${F} fill="${INK}">${id === 'ls' ? 'L' : 'R'}</text></svg>`;
  if (id === 'dpad') return `<svg viewBox="0 0 24 24" aria-hidden="true">${two('M8.800 3h6.400v5.800H21v6.400h-5.800V21H8.800v-5.800H3V8.800h5.800z', FOAM)}</svg>`;
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${two('M5 7h14a5 5 0 0 1 0 10H5A5 5 0 0 1 5 7z', FOAM)}${top(id === 'start' ? 'M8 9.800h8M8 12h8M8 14.200h8' : 'M8.500 9.500h5v5h-5zM11 12h5v3.500', 'none', INK, 1.500)}</svg>`;
}
const key = (s: string, cls: string) => { const e = svg(s, cls), v = e.getAttribute('viewBox')!.split(' '); e.style.cssText = `height:1.6em;width:${((1.6 * +v[2]!) / 24).toFixed(3)}em;vertical-align:-.45em;flex:none`; return e; };
export const keycap = (k: string, cls = '') => key(keycapSvg(k), 'keycap' + (cls ? ' ' + cls : ''));
export const padkey = (id: string, cls = '') => key(padkeySvg(id), 'padkey' + (cls ? ' ' + cls : ''));
