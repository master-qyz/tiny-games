// 按键图标：圆钮、扳机、方键、鼠标。奶油底深字，用本作自己的颜色，不照抄各家手柄的商标色
const svg = (w, body, cls = '') => `<svg class="ka ${cls}" viewBox="0 0 ${w} 24" style="--w:${w}">${body}</svg>`;
const T = (x, y, t, s = 14) => `<text x="${x}" y="${y}" font-size="${s}">${t}</text>`;
const round = (inner) => svg(24, `<circle class="f" cx="12" cy="12" r="10.500"/>${inner}`);
const letter = (t) => round(T(12, 17, t));
const face = (d) => round(`<path class="l" d="${d}"/>`);
const pill = (t, w) => svg(w, `<rect class="f" x="1.500" y="3" width="${w - 3}" height="18" rx="9"/>${T(w / 2, 16.300, t, 12)}`);
const bump = (t) => svg(30, `<path class="f" d="M3 21V10Q3 5 9 5h12q6 0 6 5v11z"/>${T(15, 17.500, t, 12)}`);            // 肩键
const trig = (t) => svg(30, `<path class="f" d="M5 21 3 11Q3 2.500 11 2.500h8q8 0 8 8.500l-2 10z"/>${T(15, 17, t, 12)}`);  // 扳机
const stick = (t) => svg(24, `<circle class="f" cx="12" cy="12" r="10.500"/><circle class="l" cx="12" cy="12" r="6.800" stroke-dasharray="1.800 1.760"/>${T(12, 15.600, t, 10)}`);
const mouse = (side) => svg(20, `<rect class="f" x="2" y="1.500" width="16" height="21" rx="8"/><path class="l" d="M2.500 10h15M10 2v8"/>${side ? `<path class="i" d="${side === 'l' ? 'M10 2v8H2.500C2.300 5 5 2 10 2z' : 'M10 2v8h7.500C17.700 5 15 2 10 2z'}"/>` : ''}`);
const cap = (t) => `<kbd>${t}</kbd>`;

export const ART = {
  A: letter('A'), B: letter('B'), X: letter('X'), Y: letter('Y'),
  cross: face('m8 8 8 8M16 8l-8 8'), circle: face('M12 7.200a4.800 4.800 0 1 0 .01 0z'), square: face('M7.800 7.800h8.400v8.400H7.800z'), tri: face('M12 6.800 17 15.500H7z'),
  LB: bump('LB'), RB: bump('RB'), L1: bump('L1'), R1: bump('R1'), LT: trig('LT'), RT: trig('RT'), L2: trig('L2'), R2: trig('R2'),
  L: stick('L'), R: stick('R'), RS: pill('RS', 28), R3: pill('R3', 28), menu: svg(30, '<rect class="f" x="1.500" y="3" width="27" height="18" rx="9"/><path class="l" d="M10 8.500h10M10 12h10M10 15.500h10"/>'), options: pill('OPTIONS', 62),
  view: svg(30, '<rect class="f" x="1.500" y="3" width="27" height="18" rx="9"/><path class="l" d="M10 7.500h7v5.500h-7zM13 13v3h7v-5.500h-3"/>'), share: pill('CREATE', 56),
  mouse: mouse(''), mouseL: mouse('l'), mouseR: mouse('r'),
};
/** 键盘键帽 */
export const capArt = cap;
