// 深夜面馆：全街第一家亮灯。敞口灶台、布帘、纸灯笼；三级时屋顶顶着一只 2.4 米的大面碗，筷子一下一下夹面。
import { THREE, CELL, LY, box, cyl, ring, sphere, lathe, torus, quad, PI, H, INK, CREAM, RED, STEEL, WOOD2, DWOOD, LEAF, LEAF2, text, lines, win, lights, awning, shutter, nameBoard, ac, pipe, antenna, lantern, table, stool, bowl, cornice, flat, shell, derelict, worksite, L, EN } from '../kit.js';
import { FIXED, SHOP_AT } from '../../data/town.js';
import { into, geoOf } from '../../art/gpt/index.js';
import { aged, castHexa, tinted, shifted } from '../kit.js';

const W = 4.8, HT = 5.7, H1 = 2.95, AT = SHOP_AT.noodle, seat = (n) => { const [x, z] = FIXED['noodle' + n].at; return [x - AT.at[0], z - AT.at[1]]; }, NO = { cast: false, ao: 0 };
/** 屋顶大面碗：架在哪、筷子和热气跟着挪。GPT 的店体在屋顶后半截自带一根木托梁，碗搁在梁上；初稿自己有两条腿 */
const POT = () => (geoOf('shop_noodle') ? [0, HT + 0.45, -1.55] : [0.1, HT + 0.5, -0.95]);
/** 筷子的支点：定稿照模型里那一点（碗底往上抬了 0.3），初稿在碗口上头 */
const STICK = () => { const [x, y, z] = POT(); return geoOf('noodle_bowl', 'chopsticks') ? [x + 0.75, y + 1.45, z - 0.3] : [x + 0.35, HT + 2.05, z - 0.1]; };
function roofBowl(c) {
  const [x, y, z] = POT(), mine = !geoOf('shop_noodle'); if (geoOf('noodle_bowl')) { into(c, 'noodle_bowl', { x, y: y + 0.3, z, cast: false }); return; }
  c.at({ x, y, z }, () => {
    if (mine) for (const s of [1, -1]) c.add(box(0.1, 0.9, 0.1, 0), INK, 'satin', { x: s * 0.6, y: 0 }); c.add(lathe([[0, 0.3], [0.55, 0.3], [0.6, 0.42], [1.02, 0.85], [1.18, 1.32], [1.08, 1.32], [0.95, 1.12], [0, 1.12]], 26, 0.015), '#f6efdc', 'gloss', { cast: true }); c.add(ring(1.2, 1.1, 0.12, 26, 0.02), RED, 'gloss', { y: 1.3, cast: false }); c.add(ring(1.05, 0.98, 0.16, 26, 0), RED, 'satin', { y: 0.86, ...NO }); c.add(cyl(1.07, 1.07, 0.08, 22, 0), '#e6a040', 'gloss', { y: 1.22, ...NO });
    for (let i = 0; i < 9; i++) c.add(torus(0.22 + (i % 3) * 0.14, 0.045, 4, 14), '#ffe6a8', 'satin', { x: Math.cos(i * 2.4) * 0.3, z: Math.sin(i * 2.4) * 0.3, y: 1.3, rx: H + Math.sin(i) * 0.2, ...NO }); c.add(sphere(0.3, 12, 8), '#fff6e2', 'gloss', { x: -0.4, y: 1.3, z: 0.42, sy: 0.55, ...NO }); c.add(sphere(0.15, 9, 6), '#ff9a2a', 'gloss', { x: -0.4, y: 1.42, z: 0.45, sy: 0.6, ...NO });
    for (let i = 0; i < 7; i++) c.add(ring(0.07, 0.04, 0.04, 8, 0), i & 1 ? LEAF : LEAF2, 'satin', { x: 0.35 + Math.cos(i * 2) * 0.3, z: 0.3 + Math.sin(i * 2) * 0.3, y: 1.34, ...NO });
  });
}
const WORDS = L(['热', '汤', '好', '面'], ['HOT', 'SOUP', 'GOOD', 'NOODLES']); // 布帘四片
export default {
  id: 'noodle',
  build(c, lv, { wreck, step } = {}) {
    if (geoOf('shop_noodle')) {
      const body = () => tinted(c, 'shop_noodle', { cast: false }, [(r, g, b, q) => q > 0.8 && r > 0.4 && g < r * 0.1, '#d23b28', 0.7, LY.stucco]); lv ? body() : aged(c, body); for (let i = 1; i <= lv; i++) if (i === 1 && step) shifted(c, 'shop_noodle', 'lv1', (b) => b[2] < 0.5 && b[5] > 0.3, (v) => { v.x = -0.1 + (v.x + 0.1) * 0.76; }); /* 锅盖着蓝布搁在门口，长凳收短一截 */ else into(c, 'shop_noodle', { node: 'lv' + i, cast: false });
      const b = [[-W / 2, H1, 0], [W / 2, H1, 0], [-W / 2, H1, -5.6], [W / 2, H1, -5.6], [-W / 2, HT + .4, 0], [W / 2, HT + .4, 0], [-W / 2, HT + .4, -5.6], [W / 2, HT + .4, -5.6]]; castHexa(c, b); castHexa(c, b.map(([x, y, z]) => [x, y > H1 ? H1 : 0, z ? z : -2.6])); // 一栋楼只拿两只盒子投影
      if (!lv) { // 荒着：同一栋楼做旧，拉两扇锈卷帘门，窗黑着
        for (const x of [-1.5, 0, 1.5]) win(c, x, 4.45, 0.95, 1.05, { kind: x ? 'dark' : 'board', shutter: '#6a7a74', z: 0.1 }); nameBoard(c, 'noodle', 3.3, 0.6, '#c5341f', '#ffeec6', { y: 3.45, z: 0.36, rz: 0.035 }, { frame: CREAM, size: 0.74, sp: 0.5 });
        shutter(c, -1.02, 2.0, 2.92, 0.08, { col: '#9c8b72', mark: true }); shutter(c, 1.02, 2.0, 2.92, 0.08, { col: '#93846e', note: AT.note, open: 0.14 }); derelict(c, W, 1); antenna(c, 1.4, HT + 0.3, -2, 1.5); if (wreck) worksite(c, W, HT); return;
      }
      for (const x of [-1.5, 0, 1.5]) win(c, x, 4.45, 0.95, 1.05, { kind: lv > 1 ? lights(c) : x === 0 ? 'lit' : 'dark', shutter: '#3f8078', pot: lv > 1 ? RED : null, z: 0.1 });
      WORDS.forEach((s, i) => c.face('norenb' + i, 0.8, 0.5, (g, w, h) => { g.fillStyle = '#fff3d8'; if (EN) { g.fillRect(0, h / 2 - 0.17, w, 0.34); text(g, s, w / 2, h / 2 + 0.015, w - 0.08, 0.27, '#c5341f'); } else { g.beginPath(); g.arc(w / 2, h / 2, 0.245, 0, 7); g.fill(); text(g, s, w / 2, h / 2 + 0.02, 0.5, 0.39, '#c5341f', { stroke: '#c5341f', sw: 0.012 }); } }, { x: -1.46 + i * 0.975, y: 2.66, z: 0.045 }, 0.3)); // 布帘上的字
      nameBoard(c, 'noodle', 3.3, 0.6, '#c5341f', '#ffeec6', { y: 3.45, z: 0.36 }, { frame: CREAM, size: 0.74, sp: 0.5 }); // 图上腰线凸出来 0.2 米，招牌挂在它前面
      lantern(c, 2.12, 2.25, 0.5, 1.05); if (lv > 1) { lantern(c, -2.12, 2.25, 0.5, 1.05); awning(c, 0, H1 + 0.16, 0.12, W - 0.3, 1.1, '#e2492c', CREAM, { drop: 0.42 }); }
      for (const n of lv > 1 ? [1, 2, 3, 4, 5, 6] : [1, 3]) { const [x, z] = seat(n); table(c, x, z, { w: 0.68, h: 0.66 }); for (const s of [1, -1]) stool(c, x + s * 0.53, z, RED, 0.42); bowl(c, x - 0.17, 0.66, z + 0.08, 1.05); if (n % 3) bowl(c, x + 0.17, 0.66, z - 0.08, 1.05, '#d84a30'); c.add(cyl(0.035, 0.03, 0.12, 7, 0), '#8a4a2c', 'satin', { x: x + 0.02, y: 0.72, z: z - 0.24, ...NO }); } // 桌凳是 GPT 的；碗用回圆的：定稿那套筷子筒贴着桌子像倒了，面是一坨锥
      if (lv < 3) { c.add(cyl(0.3, 0.34, 0.42, 16, 0.02), STEEL, 'metal', { x: -1.62, y: 1.18, z: -0.3 }); c.add(cyl(0.31, 0.31, 0.02, 16, 0), '#f0dfb2', 'satin', { x: -1.62, y: 1.38, z: -0.3, ...NO }); antenna(c, 1.4, HT, -2, 1.5); } if (wreck) worksite(c, W, HT, { half: true }); // 大铜锅来之前先用钢桶煮
      if (lv > 1) c.at({ x: 2.05, z: 1.15, ry: -0.25 }, () => { for (const s of [1, -1]) c.add(box(0.6, 0.92, 0.04, 0.01), WOOD2, 'satin', { y: 0.47, z: s * 0.13, rx: -s * 0.16 }); c.face('menu', 0.5, 0.74, (g, w, h) => { g.fillStyle = '#2f3b38'; g.fillRect(0, 0, w, h); lines(g, L(['今日', '面'], ['TODAY', 'noodles']), w / 2, h * 0.36, w - 0.06, L(0.19, 0.15), '#fff3d8', 1.15); g.strokeStyle = '#ffd98a'; g.lineWidth = 0.014; g.beginPath(); g.arc(w / 2, h * 0.7, 0.13, 0, Math.PI); g.closePath(); g.stroke(); for (const x of [-0.05, 0, 0.05]) { g.beginPath(); g.moveTo(w / 2 + x, h * 0.66); g.quadraticCurveTo(w / 2 + x + 0.03, h * 0.61, w / 2 + x, h * 0.57); g.stroke(); } }, { y: 0.49, z: 0.158, rx: -0.16 }, 0.12, 2); }); // 带字的小黑板留着初稿的
      if (lv === 3) roofBowl(c); return;
    }
    const on = lv > 0, wall = on ? '#f0d5a2' : '#a99f8d'; shell(c, W, HT, wall, LY.stucco, { open: on ? 2.6 : 0, h1: H1, inner: '#f0b974' });
    if (on) {
      c.cell(CELL.shop(2), 3.6, 1.25, '#fff', [0.6, 0, 0.55], { y: 1.95, z: -2.57 }); // 里墙的碗架
      c.add(box(2.9, 0.96, 0.55, 0.02), '#b8452c', 'satin', { x: -0.72, y: 0.48, z: -0.55 }); c.add(box(3.05, 0.08, 0.72, 0.015), CREAM, 'satin', { x: -0.72, y: 1.0, z: -0.52 }); for (let i = 0; i < 4; i++) c.add(box(0.6, 0.5, 0.02, 0), '#d9603f', 'satin', { x: -1.75 + i * 0.69, y: 0.48, z: -0.265, ...NO });
      if (lv < 3) { c.add(cyl(0.3, 0.34, 0.42, 16, 0.02), STEEL, 'metal', { x: -1.4, y: 1.26, z: -0.6 }); c.add(cyl(0.31, 0.31, 0.02, 16, 0), '#f0dfb2', 'satin', { x: -1.4, y: 1.46, z: -0.6, ...NO }); }
      bowl(c, -0.55, 1.04, -0.42, 1.2); bowl(c, -0.1, 1.04, -0.42, 1.2, '#d84a30'); for (let i = 0; i < 5; i++) c.add(lathe([[0.05, 0], [0.13, 0.08], [0.115, 0.08], [0, 0.03]], 10, 0), '#f4f1e2', 'gloss', { x: 0.4, y: 1.05 + i * 0.035, z: -0.5, ...NO });
      c.add(cyl(0.022, 0.022, W - 0.5, 6, 0), DWOOD, 'satin', { y: H1 - 0.14, z: 0.05, rz: H, ...NO }); const nh = 0.7;
      WORDS.forEach((s, i) => c.face('noren' + i, 1.0, nh, (g, w, h) => { g.fillStyle = '#c5341f'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, 0, 0.03, h); g.fillRect(w - 0.03, 0, 0.03, h); g.fillStyle = '#fff3d8'; if (EN) { g.fillRect(0.07, h / 2 - 0.19, w - 0.14, 0.38); text(g, s, w / 2, h / 2 + 0.015, w - 0.2, 0.3, '#c5341f'); } else { g.beginPath(); g.arc(w / 2, h / 2, 0.29, 0, 7); g.fill(); text(g, s, w / 2, h / 2 + 0.02, 0.6, 0.46, '#c5341f', { stroke: '#c5341f', sw: 0.012 }); } }, { x: -1.62 + i * 1.08, y: H1 - 0.14 - nh / 2, z: 0.07, rx: 0.06 }, 0.3));
      lantern(c, 2.12, 2.25, 0.5, 1.05); if (lv > 1) lantern(c, -2.12, 2.25, 0.5, 1.05); // 一级只挂得起一只
      for (const n of lv > 1 ? [1, 2, 3, 4, 5, 6] : [1, 3]) { const [x, z] = seat(n); table(c, x, z, { w: 0.68, h: 0.66 }); for (const s of [1, -1]) stool(c, x + s * 0.53, z, RED, 0.42); bowl(c, x - 0.17, 0.66, z + 0.08, 1.05); if (n % 3) bowl(c, x + 0.17, 0.66, z - 0.08, 1.05, '#d84a30'); c.add(cyl(0.035, 0.03, 0.12, 7, 0), '#8a4a2c', 'satin', { x: x + 0.02, y: 0.72, z: z - 0.24, ...NO }); }
    } else { shutter(c, -1.1, 2.1, 2.5, 0.03, { col: '#9c8b72', mark: true }); shutter(c, 1.15, 2.1, 2.5, 0.03, { col: '#93846e', note: AT.note, open: 0.16 }); derelict(c, W, 1); }
    c.add(box(W - 0.1, 0.16, 0.3, 0.02), on ? RED : '#7d5a4c', 'satin', { y: H1 + 0.06, z: 0.08 });
    if (lv > 1) { // 雨棚压在招牌下面；门口的小黑板
      awning(c, 0, H1 + 0.16, 0.12, W - 0.3, 1.1, '#e2492c', CREAM, { drop: 0.42 });
      c.at({ x: 2.05, z: 1.15, ry: -0.25 }, () => { for (const s of [1, -1]) c.add(box(0.6, 0.92, 0.04, 0.01), WOOD2, 'satin', { y: 0.47, z: s * 0.13, rx: -s * 0.16 }); c.face('menu', 0.5, 0.74, (g, w, h) => { g.fillStyle = '#2f3b38'; g.fillRect(0, 0, w, h); lines(g, L(['今日', '面'], ['TODAY', 'noodles']), w / 2, h * 0.36, w - 0.06, L(0.19, 0.15), '#fff3d8', 1.15); g.strokeStyle = '#ffd98a'; g.lineWidth = 0.014; g.beginPath(); g.arc(w / 2, h * 0.7, 0.13, 0, Math.PI); g.closePath(); g.stroke(); for (const x of [-0.05, 0, 0.05]) { g.beginPath(); g.moveTo(w / 2 + x, h * 0.66); g.quadraticCurveTo(w / 2 + x + 0.03, h * 0.61, w / 2 + x, h * 0.57); g.stroke(); } }, { y: 0.49, z: 0.158, rx: -0.16 }, 0.12, 2); });
    }
    for (const x of [-1.5, 0, 1.5]) win(c, x, 4.45, 0.95, 1.05, { kind: on ? (lv > 1 ? lights(c) : x === 0 ? 'lit' : 'dark') : x ? 'dark' : 'board', shutter: on ? '#3f8078' : '#6a7a74', pot: lv > 1 ? RED : null }); cornice(c, W, HT - 0.1, on ? CREAM : '#a89c86'); flat(c, W, HT, wall, 0.45); ac(c, 2.0, 3.65); pipe(c, -2.25, 0, HT);
    nameBoard(c, 'noodle', 3.3, 0.6, '#c5341f', '#ffeec6', { y: H1 + 0.5, z: 0.16, rz: 0.035 }, { frame: CREAM, size: 0.74, sp: 0.5 });
    if (lv === 3) roofBowl(c); else antenna(c, 1.4, HT, -2, 1.5);
    if (wreck) worksite(c, W, HT, { half: on }); void THREE; void quad; void PI;
  },
  /** 光晕和热气，局部坐标 */
  glow: (lv) => (lv ? [{ x: 2.12, y: 2.25, z: 0.6, color: '#ff8a4a', r: 1.1 }, { x: 0, y: 1.6, z: 0.4, color: '#ffb866', r: 2.2, pool: 2.6 }, { x: -1.4, y: 1.75, z: -0.4, steam: 0.55 }, ...(lv > 1 ? [{ x: -2.12, y: 2.25, z: 0.6, color: '#ff8a4a', r: 1.1 }] : []), ...(lv > 2 ? [-0.55, 0, 0.5].map((x) => ({ x: POT()[0] + x, y: HT + 2.2, z: POT()[2], steam: 0.9 })) : [])] : []),
  movers: (lv) => (lv > 2 ? [{ relic: 'pot', at: geoOf('shop_noodle') ? [-1.67, 1.03, -0.17] : [-1.35, 1.04, -0.55], s: geoOf('shop_noodle') ? 0.8 : 0.92 }, { // 筷子：慢慢举起来，夹一下，放回去。定稿的筷子夹着一绺面，提高了会露出断头，只提一点
    key: 'chopsticks', at: STICK(), make: (k) => { if (geoOf('noodle_bowl', 'chopsticks')) { into(k, 'noodle_bowl', { node: 'chopsticks' }); return; } for (const s of [-1, 1]) k.add(cyl(0.035, 0.055, 2.5, 7, 0), '#8a3a22', 'gloss', { x: 0.85, z: s * 0.09, y: 0.62, rz: -0.95 }); for (let i = 0; i < 3; i++) k.add(torus(0.12, 0.035, 5, 12), '#ffe6a8', 'satin', { x: -0.14 + i * 0.03, y: -0.2 - i * 0.05, rx: i * 0.7, ry: i }); },
    tick: (m, t) => { const u = (t % 5) / 5, k = u < 0.3 ? Math.sin((u / 0.3) * Math.PI * 0.5) : u < 0.55 ? 1 : Math.max(0, 1 - (u - 0.55) / 0.3); const own = !!geoOf('noodle_bowl', 'chopsticks'); m.position.y = STICK()[1] + k * (own ? 0.24 : 0.45); m.rotation.z = k * (own ? 0.07 : 0.16); m.rotation.y = (own ? 0 : 0.4) + Math.sin(t * 0.7) * 0.06; } }] : []),
};
