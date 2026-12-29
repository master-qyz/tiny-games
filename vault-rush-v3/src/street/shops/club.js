// 老街夜总会：全街最高最亮。工地起就是整面竹脚手架；一级红门红毯两根霓虹管；二级二楼圆窗、绳栏、海报；三级屋顶大星星一圈圈亮，老点唱机摆门厅。
import { LY, box, cyl, extrude, sphere, starPts, torus, quad, PI, H, INK, GOLD, text, vtext, win, lights, shutter, bulbs, flat, shell, derelict, scaffold, worksite, poster, L, CELL, castBox, tinted, aged } from '../kit.js';
import { has, into, geoOf } from '../../art/gpt/index.js';
import { without } from '../bits.js';
import { SHOP_AT } from '../../data/town.js';

const W = 6.4, HT = 8.2, AT = SHOP_AT.club, NO = { cast: false, ao: 0 };
/** 脚手架往外挪多少；左半边那一截架子多宽；点唱机摆在红门右边哪儿 */
const OUT = 1.0, BAY = W * 0.58, JAT = [1.95, 0, 0.5], JRY = -0.15;
/**
 * GPT 做的楼身。只取楼身、弧形大山花、软包红门、霓虹管、圆窗、金窗框、绳栏金柱；下面几样不要，用公用件和自己画的：
 *   雨棚（做成了弯的，字贴不平；阿龙还要坐在前沿上）、竖灯牌（歪的）、两排灯泡（是碎片）、红毯（做成了斜坡，人站上去埋脚）、点唱机的小台（点唱机自己就有脚）
 * 整栋往左挪一点、拉宽到和初稿一样宽。WX 三扇窗和圆窗的正中，NX 霓虹管，PX 海报
 */
const ID = 'shop_club', FIT = { x: -0.21, sx: 1.05, cast: false }, WX = [-1.76, 0.035, 1.84], NX = 1.255, PX = 2.05;
const body = () => without(ID, 'body', 'wall', ([x0, , y0, y1, , z1]) => (x0 < -3.2 && y0 > 4) || (y0 > 2.7 && y1 < 4.6 && z1 > 1));
const lvl = (n) => without(ID, 'lv' + n, 'keep', ([x0, x1, y0, y1, , z1], q) => (n === 1 ? (q < 25 && y0 > 2.8) || z1 > 1.8 : n === 2 ? q === 18 && y0 > 4.1 : y1 < 1));
/** 暗玫红砖墙：定稿的红太跳，和红门分不开，压回初稿的颜色，砖缝照旧 */
const BRICK = [(r, g, b, q) => q > 0.8 && q < 0.9 && r > 0.35 && g < r * 0.12, '#8a3c52', 0.47, LY.brick];
function gpt(c, lv) {
  const put = () => tinted(c, ID, { geo: body(), ...FIT }, BRICK); lv ? put() : aged(c, put); for (let i = 1; i <= lv; i++) tinted(c, ID, { geo: lvl(i), ...FIT }, BRICK);
  castBox(c, -W / 2, W / 2, 0, 7.8, -5.6, 0.05); castBox(c, -1.4, 1.4, 7.8, 8.8, -0.3, 0.3);
  WX.forEach((x, i) => { win(c, x, 6.69, 0.78, 0.86, { kind: lv ? lights(c) : i > 1 ? 'board' : 'dark', frame: lv ? '#6e2a3e' : '#5e5450', sill: false, z: 0.09 }); if (lv < 2) c.add(cyl(0.37, 0.37, 0.05, 18, 0), lv ? '#8a4a68' : '#4e484e', 'glassy', { x, y: 5.29, z: 0.12, rx: H, ...NO }); }); // 圆窗二级才亮，之前是暗玻璃
  c.add(box(W - 0.36, 0.17, 0.42, 0.04), lv ? '#f5c78d' : '#8d8172', 'satin', { y: 4.12, z: 0.13, cast: false }); // 雨棚拿掉以后柱子脚下空一截，补一道腰线
}
/** 定稿的星星原点在外框正中，灯圈要往下挪多少、缩到几成才套得进红底，再往前顶多少（不然没亮的埋在铁皮里） */
const STAR = [0.14, 0.86, 0.055];
/** 屋顶大星星的一圈灯：外半径 1.4，原点在正中。定稿那颗星的灯泡是碎片，灯泡一直用这个圆的 */
export function ringGeo(k) { for (let i = 0; i < 10; i++) { const a = H + (i * PI) / 5, R = i & 1 ? 0.62 : 1.4, b = a + PI / 5, R2 = i & 1 ? 1.4 : 0.62; for (const t of [0, 0.5]) k.add(sphere(0.062, 5, 3), '#ffe2a0', [0.5, 0, 2.4], { x: (Math.cos(a) * R * (1 - t) + Math.cos(b) * R2 * t) * 0.94, y: (Math.sin(a) * R * (1 - t) + Math.sin(b) * R2 * t) * 0.94, z: 0.1, ao: 0 }); } }
export default {
  id: 'club',
  build(c, lv, { wreck } = {}) {
    const on = lv > 0, full = lv > 1, wall = on ? '#7d3a52' : '#7a6468', trim = on ? '#ffe2a8' : '#a3978a', G = !!geoOf(ID); if (G) gpt(c, lv); else {
    shell(c, W, HT, wall, LY.brick, {});
    for (const x of [-W / 2 + 0.3, -1.05, 1.05, W / 2 - 0.3]) c.add(box(0.36, HT - 3.4, 0.26, 0.05), trim, 'satin', { x, y: 3.4 + (HT - 3.4) / 2, z: 0.08, cast: false });
    for (const x of [-2.0, 0, 2.0]) { win(c, x, 6.85, 1.1, 1.05, { kind: on ? lights(c) : x > 0 ? 'board' : 'dark', frame: trim, sill: false }); c.add(cyl(0.68, 0.68, 0.14, 24, 0.03), trim, 'satin', { x, y: 4.95, z: 0.05, rx: H, cast: false }); c.add(cyl(0.54, 0.54, 0.05, 22, 0), full ? '#ff9ac0' : on ? '#8a4a68' : '#4e484e', full ? [0.4, 0, 0.85] : 'glassy', { x, y: 4.95, z: 0.13, rx: H, ...NO }); for (const q of [0, PI / 3, -PI / 3]) c.add(box(0.045, 1.08, 0.03, 0), trim, 'satin', { x, y: 4.95, z: 0.16, rz: q, ...NO }); } // 二楼圆窗
    c.add(extrude([[-W / 2 - 0.1, 0], [W / 2 + 0.1, 0], [W / 2 + 0.1, 0.4], [1.9, 0.4], [1.3, 0.95], [0.65, 1.2], [-0.65, 1.2], [-1.3, 0.95], [-1.9, 0.4], [-W / 2 - 0.1, 0.4]], 0.4, 0.05), trim, 'satin', { y: HT - 0.1, z: -0.1, cast: true }); flat(c, W, HT - 0.2, wall, 0.3);
    c.add(box(W - 0.7, 2.75, 0.08, 0), on ? '#4a1a2a' : '#4c4244', 'satin', { y: 1.38, z: 0.03, cast: false }); // 门厅
    }
    if (on) {
      if (!G) { for (const x of [-0.75, 0.75]) { c.add(box(1.25, 2.3, 0.05, 0.01), '#c8321c', 'leather', { x, y: 1.2, z: 0.07, cast: false }); for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) c.add(sphere(0.03, 6, 4), GOLD, 'gold', { x: x - 0.4 + i * 0.4, y: 0.45 + j * 0.5, z: 0.1, ...NO }); c.add(cyl(0.025, 0.025, 0.9, 6, 0), GOLD, 'gold', { x: x * 0.24, y: 1.2, z: 0.16, ...NO }); } // 软包红门
      for (const s of [1, -1]) c.add(cyl(0.035, 0.035, 2.5, 7, 0), s > 0 ? '#ff5a9a' : '#5ad0e0', [0.4, 0, 2.2], { x: s * 1.52, y: 1.35, z: 0.14, ...NO }); } // 两根霓虹管
      c.add(box(1.8, 0.03, 2.7, 0), '#b8241c', 'velvet', { y: 0.03, z: 1.4, cast: false }); for (const s of [1, -1]) c.add(box(0.07, 0.034, 2.7, 0), GOLD, 'satin', { x: s * 0.84, y: 0.031, z: 1.4, ...NO }); // 红毯
      if (full) { if (!G) for (const s of [1, -1]) { for (const z of [1.0, 2.5]) { c.add(cyl(0.16, 0.14, 0.05, 12, 0), GOLD, 'gold', { x: s * 1.15, y: 0.03, z, ...NO }); c.add(cyl(0.03, 0.03, 0.9, 7, 0), GOLD, 'gold', { x: s * 1.15, y: 0.48, z, cast: true }); c.add(sphere(0.065, 8, 6), GOLD, 'gold', { x: s * 1.15, y: 0.96, z, ...NO }); } c.add(torus(0.75, 0.035, 5, 12, PI), '#c8321c', 'velvet', { x: s * 1.15, y: 0.88, z: 1.75, ry: H, rz: PI, sy: 0.3, ...NO }); }
        for (const s of [1, -1]) { if (!G) c.add(box(1.0, 1.55, 0.1, 0.02), GOLD, 'gold', { x: s * 2.3, y: 1.5, z: 0.07, cast: false }); c.face('clubp' + s, 0.86, 1.4, (g, w, h) => { g.fillStyle = s > 0 ? '#ffc23d' : '#1f7a74'; g.fillRect(0, 0, w, h); g.save(); g.translate(w / 2, h * 0.62); for (let i = 0; i < 14; i++) { g.fillStyle = i & 1 ? 'rgba(255,255,255,.22)' : 'rgba(0,0,0,.05)'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 2, (i * PI) / 7, ((i + 1) * PI) / 7); g.fill(); } g.restore(); g.fillStyle = s > 0 ? '#c8321c' : '#ffd98a'; if (s > 0) { g.beginPath(); g.arc(w / 2, h * 0.5, 0.17, 0, 7); g.fill(); g.fillRect(w / 2 - 0.03, h * 0.5, 0.06, 0.56); g.fillRect(w / 2 - 0.17, h * 0.9, 0.34, 0.05); } else { g.beginPath(); g.ellipse(w * 0.42, h * 0.7, 0.11, 0.09, -0.3, 0, 7); g.fill(); g.fillRect(w * 0.51, h * 0.36, 0.04, h * 0.34); g.fillRect(w * 0.51, h * 0.36, 0.22, 0.08); } text(g, s > 0 ? L('今晚有歌', 'LIVE TONIGHT') : L('猫步舞会', 'CAT WALK'), w / 2, h * 0.15, w - 0.1, 0.22, s > 0 ? '#7a1a10' : '#fff3d8'); }, G ? { x: s * PX, y: 1.85, z: 0.17, sx: 0.92, sy: 0.88 } : { x: s * 2.3, y: 1.5, z: 0.125 }, 0.36, 1.4); } }
    } else { shutter(c, 0, 3.4, 2.55, G ? 0.36 : 0.08, { col: '#857a78', mark: true, note: AT.note, open: 0.14 }); derelict(c, W, 8); }
    c.at({ y: 3.2, z: 0.85 }, () => { // 雨篷
      c.add(box(W - 0.9, 0.74, 1.7, 0.05), on ? '#c8321c' : '#6f5a56', 'satin'); for (const y of [0.37, -0.37]) c.add(box(W - 0.76, 0.1, 1.84, 0.02), trim, 'satin', { y, ...NO });
      c.face('sg_club' + (on ? 1 : 0), W - 1.3, 0.54, on ? poster('#6e1420', '#fff0c0', AT.sign, { size: 0.74, sp: 0.5, edge: '#6e1420' }) : poster('#8b8276', '#5e5450', AT.sign, { size: 0.86, sp: 0.5, old: true, edge: '#8b8276' }), { z: 0.858 }, on ? c.se * 2.2 : 0, 1.3);
      if (on) for (const y of full ? [0.37, -0.37] : [-0.37]) { bulbs(c, -W / 2 + 0.5, W / 2 - 0.5, y, 0.95, 19); for (const s of [1, -1]) for (let i = 0; i < 5; i++) c.add(sphere(0.055, 6, 4), i & 1 ? '#ffe2a0' : '#ffc860', [0.6, 0, 2.2], { x: s * (W / 2 - 0.36), y, z: 0.64 - i * 0.32, ...NO }); } c.add(quad(W - 1, 1.6), '#ffe0a0', [0.6, 0, on ? 1.0 : 0], { y: -0.43, rx: H, ao: 0 });
    });
    c.at({ x: -W / 2 + 0.35, y: 6.15, z: 0.95 }, () => { // 竖灯牌
      c.add(box(0.3, 3.5, 1.1, 0.08), on ? '#1f6f6b' : '#58605c', 'satin'); for (const y of [1.4, -1.4]) c.add(box(0.08, 0.08, 0.5, 0), INK, 'satin', { y, z: -0.75, ...NO });
      for (const s of [1, -1]) c.face('sg_clubv' + (on ? 1 : 0), 0.9, 3.2, (g, w, h) => { g.fillStyle = on ? '#12403e' : '#4e5450'; g.fillRect(0, 0, w, h); vtext(g, AT.sign, w / 2, 0.15, h - 0.15, L(0.8, 0.62), on ? '#ffb04a' : '#8f8a78', { stroke: on ? '#ff7a3a' : '#6a665c', sw: L(0.03, 0.01) }); }, { x: s * 0.156, ry: s * H }, on ? (full ? 1.3 : 0.6) : 0); if (full) for (const z of [0.55, -0.55]) for (let i = 0; i < 10; i++) c.add(sphere(0.055, 6, 4), i & 1 ? '#ffe2a0' : '#ffc860', [0.6, 0, 2.2], { y: -1.66 + i * 0.37, z, ...NO });
    });
    if (lv > 2) c.at({ y: HT + 2.0, z: -0.1 }, () => { c.add(box(0.14, 1.6, 0.14, 0), INK, 'satin', { y: -1.0 }); if (into(c, 'club_star', { cast: false })) { castBox(c, -0.9, 0.9, -0.7, 0.75, -0.1, 0.1); c.add(sphere(0.075, 6, 4), '#ff78b9', [0.5, 0, 1.6], { x: 1.076, y: 0.35 - STAR[0], z: 0.2, ...NO }); /* 有一颗灯泡颜色配错了 */ } else c.add(extrude(starPts(1.4, 0.62), 0.24, 0.05), '#a8701c', 'gold', { cast: true }); }); // 屋顶大星星的底，亮的那几圈是会动的零件
    if (wreck) c.at({ z: OUT }, () => { worksite(c, W, HT, { half: true }); if (!on) c.at({ x: -W / 2 + BAY / 2 }, () => scaffold(c, BAY, 7.9)); }); // 雨棚伸出来一米七，架子要搭在它外头。头一回修是整面竹架子：布只挂右半边，左半边露着，阿龙坐在第二层晃腿（data/cast.js）
  },
  glow: (lv) => (lv ? [{ x: 0, y: 2.6, z: 1.6, color: '#ffb866', r: 2.4, pool: 3.2 }, ...[['#5ad0e0', -1], ['#ff5a9a', 1]].map(([color, s]) => ({ x: s * (has(ID) ? NX : 1.52), y: has(ID) ? 1.95 : 1.35, z: 0.3, color, r: 1.1 })), ...(lv > 1 ? [{ x: -2.8, y: 6.1, z: 1.2, color: '#ff9a4a', r: 1.8 }, ...(has(ID) ? WX : [-2, 0, 2]).map((x) => ({ x, y: has(ID) ? 5.29 : 4.95, z: 0.4, color: '#ff8ab8', r: 0.9 }))] : []), ...(lv > 2 ? [{ x: 0, y: HT + 2, z: 0.3, color: '#ffc23a', r: 2.6 }] : [])] : []),
  movers: (lv) => (lv > 2 ? [{ // 大星星：四圈灯轮着亮
    key: 'star', at: [0, HT + 2.0, 0.03], n: 4, make: ringGeo,
    tick: (o, t, i) => { const star = has('club_star'), dy = star ? STAR[0] : 0, big = star ? STAR[1] : 1, dz = star ? STAR[2] : 0, on = Math.floor(t * 3) % 5, k = (1 - i * 0.24) * big, s = on === 4 || on === i ? k : k * 0.9; o.position.set(0, HT + 2.0 - dy, 0.03 + dz + (on === i || on === 4 ? 0.03 : -0.1)); o.scale.setScalar(s); } }, { relic: 'jukebox', at: JAT, ry: JRY, cast: true }] : []),
};
