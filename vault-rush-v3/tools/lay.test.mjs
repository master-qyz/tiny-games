// 老街怎么摆：东西互不相碰、路通、每家门口和岗位走得到、id 和别的表对得上：node --test tools/lay.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { BOUNDS, EDGES, EXITS, FIXED, GATE, HOME_PATH, IN_WAY, LEGS, NODES, PAN, PHASES, POSTS, SHOP_AT, SHOTS, SPOTS, discs, shopPoint } from '../src/data/town.js';
import { PLAZA, PLAZA_BUY, RELICS, RELIC_IDS, SHOPS, SHOP_IDS, SITES } from '../src/data/street.js';
import { CHAPTERS } from '../src/data/chapters.js';
import { isPlace } from '../src/data/places.js';
import { STREET } from '../src/data/tune.js';
import { PerspectiveCamera, Vector3 } from 'three';
import { StreetCam, hidden, wantOf } from '../src/street/cam.js';
import { readFileSync } from 'node:fs';
/** plinth.js 要画布，node 里载不进来，只把那两行数字读出来 */
const PLINTH = readFileSync(new URL('../src/street/plinth.js', import.meta.url), 'utf8'), BOX_AT = JSON.parse(PLINTH.match(/BOX_AT = (\[[^\]]*\])/)[1].replace(/([\s,[-])\./g, '$10.')), STEP_R = Number(PLINTH.match(/STEPS = \[\[([\d.]+)/)[1]);

const GAP = .25, ROAD = .18, BODY = .15;   // 摆设之间、路两边、走动时身子留多宽（米）
const hyp = Math.hypot, r2 = (n) => Math.round(n * 100) / 100;
/** 点到线段 */
const seg = ([x, z], a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return hyp(a[0] + dx * t - x, a[1] + dz * t - z); };
/** 点到长方形（中心、朝向、宽、深），在里面是 0 */
const rect = ([x, z], [cx, cz, r], [w, d]) => { const c = Math.cos(r), s = Math.sin(r), a = x - cx, b = z - cz; return hyp(Math.max(0, Math.abs(a * c - b * s) - w / 2), Math.max(0, Math.abs(a * s + b * c) - d / 2)); };
const zoned = (id) => Array.isArray(SPOTS[id]?.[0]);
const CUTS = EDGES.split(',').flatMap((c) => { const q = c.split('-'); return q.slice(1).map((b, i) => [q[i], b]); });
/** 所有占地的圆，每样的每个位置都算上：{ id, i 第几个位置, j 第几个圆, tag, c:[x, z, r, walk] } */
const ALL = [...Object.keys(FIXED).flatMap((id) => discs(id).map((c, j) => ({ id, i: 0, j, tag: id, c }))), ...Object.keys(SPOTS).flatMap((id) => SPOTS[id].flatMap((_, i) => discs(id, i).map((c, j) => ({ id, i, j, tag: `${id}${'ABC'[i]}${j + 1}`, c }))))];
/** 从 a 走到 b，两边最窄处还剩多少 */
const tight = (a, b) => ALL.filter((o) => o.c[3]).map((o) => [o.tag, seg(o.c, a, b) - o.c[3]]).sort((x, y) => x[1] - y[1])[0];
const none = (list, why) => assert.deepEqual(list, [], why);

test('id 对得上：八家店、买的十样和位置数、送的搬回来的、老物件', () => {
  assert.deepEqual(Object.keys(SHOP_AT), SHOP_IDS); assert.deepEqual(Object.keys(SPOTS), PLAZA_BUY); for (const id of PLAZA_BUY) assert.equal(SPOTS[id].length, PLAZA[id].spots, `${id} 的位置数`);
  for (const id in PLAZA) if (!PLAZA[id].price) { assert.ok(FIXED[id], `${id} 没有位置`); assert.equal(PLAZA[id].spots, 1); assert.ok(!FIXED[id].later || PLAZA[id].later, `${id} 街上不搭，却算进 40 处`); if (PLAZA[id].gift) assert.ok(isPlace(PLAZA[id].gift)); else assert.equal(RELICS[PLAZA[id].relic].home, 'plaza'); }
  for (const id of RELIC_IDS) { const h = RELICS[id].home; assert.ok(isPlace(RELICS[id].from)); if (h === 'plaza') assert.ok(FIXED[id]); else { assert.equal(SHOPS[h].relic, id); assert.equal(SHOP_AT[h].step.length, 3); assert.equal(SHOP_AT[h].foot.length, 3); } }
  assert.equal(new Set(SHOP_IDS.map((id) => SHOP_AT[id].who)).size, SHOP_IDS.length, '一家一个店主'); for (const id of SHOP_IDS) { const s = SHOP_AT[id]; assert.ok(s.sign && (s.note || !SHOPS[id].open), `${id} 的招牌和字条`); }
  for (const id in FIXED) { const f = FIXED[id]; assert.equal(f.at.length, 3, id); if (f.shop) { assert.ok(SHOP_IDS.includes(f.shop[0]) && f.shop[1] >= 1 && f.shop[1] <= 3, id); } if (f.ch) assert.ok(CHAPTERS.some((c) => c.n === f.ch), id); }
});
test('五档和七章对得上：每章花钱修得到要求的处数，第一章修完还在荒街', () => {
  assert.equal(SITES, 40); assert.deepEqual(PHASES.map((p) => p.id), [1, 2, 3, 4, 5]); for (let i = 1; i < 5; i++) { assert.ok(PHASES[i].from > PHASES[i - 1].from); assert.ok(PHASES[i].folk >= PHASES[i - 1].folk && PHASES[i].low >= PHASES[i - 1].low); } for (const p of PHASES) assert.ok(p.name && p.low <= p.folk);
  const upto = (ch) => 1 + SHOP_IDS.reduce((a, id) => a + (SHOPS[id].open > 0 && SHOPS[id].open <= ch) + (SHOPS[id].two <= ch), 0) + PLAZA_BUY.filter((id) => PLAZA[id].ch <= ch).length; assert.deepEqual([1, 2, 3, 4, 5, 6].map(upto), [6, 12, 18, 23, 25, 26]); for (const c of CHAPTERS.slice(0, 6)) assert.ok(upto(c.n) >= c.need, `第 ${c.n} 章`);
  assert.ok(CHAPTERS[0].need < PHASES[1].from); assert.ok(PHASES[3].from <= upto(6), '不找老物件也到得了热闹'); assert.ok(STREET.near < PHASES[1].folk && STREET.nearLow <= STREET.near);
});
test('任意两样的任意两个位置都不相碰，也不出界', () => {
  const bad = []; ALL.forEach((a, i) => ALL.slice(i + 1).forEach((b) => { if (a.id === b.id && a.i !== b.i) return; const d = hyp(a.c[0] - b.c[0], a.c[1] - b.c[1]) - a.c[2] - b.c[2]; if (d < GAP) bad.push(`${a.tag} ${b.tag} ${r2(d)}`); })); none(bad, '相碰');
  none(ALL.filter(({ id, c: [x, z, r] }) => x - r < BOUNDS.west || z - r < BOUNDS.north || z + r > BOUNDS.south || x + r > (PLAZA[id]?.later ? BOUNDS.eastLater : BOUNDS.east)).map((o) => o.tag), '出界');
});
test('八家店一字排开不重叠，绳子两头的店都在', () => {
  const span = (id) => { const s = SHOP_AT[id], [a, b] = [shopPoint(id, -s.w / 2, 0), shopPoint(id, s.w / 2, 0)], k = s.at[2] ? 1 : 0; return [s.at[2] ? 'w' : 'n', Math.min(a[k], b[k]), Math.max(a[k], b[k]), id]; }, S = SHOP_IDS.map(span).sort((a, b) => (a[0] + '').localeCompare(b[0]) || a[1] - b[1]);
  for (let i = 1; i < S.length; i++) if (S[i][0] === S[i - 1][0]) assert.ok(S[i][1] >= S[i - 1][2] - .001, `${S[i - 1][3]} 和 ${S[i][3]}`); for (const l of SPOTS.line) assert.ok(SHOP_AT[l.from] && SHOP_AT[l.to]);
  for (const id of SHOP_IDS) { const s = SHOP_AT[id], [k, a, b] = span(id), d = k === 'w' ? [s.door[0] - s.at[0], s.door[1]] : [s.door[1] - s.at[1], s.door[0]]; assert.ok(d[0] > .4 && d[0] < 1.6 && d[1] > a && d[1] < b, `${id} 的店主要站在自己门前`); }
});
test('路网连成一片，离任何东西至少 0.18 米', () => {
  assert.equal(Object.keys(NODES).length, 30); assert.equal(CUTS.length, 34); for (const e of CUTS.flat()) assert.ok(NODES[e], e); for (const e of Object.values(EXITS)) assert.ok(NODES[e], e);
  const seen = new Set(['n9']); for (let n = 0; n !== seen.size;) { n = seen.size; for (const [a, b] of CUTS) if (seen.has(a) || seen.has(b)) seen.add(a).add(b); } assert.equal(seen.size, 30, '有走不到的节点');
  none(CUTS.map(([a, b]) => [a, b, ...tight(NODES[a], NODES[b])]).filter((x) => x[3] < ROAD).map((x) => `${x[0]}-${x[1]} 擦着 ${x[2]} ${r2(x[3])}`));
});
test('从路网走到八家店门口：最后一段也不擦东西、不撞站岗的人，不管摆设放在哪', () => {
  const men = Object.entries(POSTS).flatMap(([id, l]) => l.map((p) => [id, p])), bump = (tag, a, b) => men.filter(([, p]) => seg(p, a, b) < .3).map(([id]) => `${tag} 上站着 ${id}`);
  assert.deepEqual(Object.keys(LEGS), SHOP_IDS); const bad = []; for (const id of SHOP_IDS) { const [n, ...via] = LEGS[id], P = [NODES[n], ...via, SHOP_AT[id].door]; for (let i = 1; i < P.length; i++) { const t = tight(P[i - 1], P[i]); if (t[1] < ROAD - .001) bad.push(`${id} 第 ${i} 段擦着 ${t[0]} ${r2(t[1])}`); bad.push(...bump(id, P[i - 1], P[i])); } } for (const [a, b] of CUTS) bad.push(...bump(`${a}-${b}`, NODES[a], NODES[b])); none(bad);
});
test('岗位不站在东西里面，彼此不叠', () => {
  const P = Object.entries(POSTS).flatMap(([id, list]) => list.map((p, i) => [id + (i || ''), p])), bad = []; for (const [id, p] of P) { if (id === 'bean') { assert.ok(hyp(p[0] - FIXED.cat.at[0], p[1] - FIXED.cat.at[1]) < 2.35, '小豆站在石阶上'); continue; } const t = tight(p, p); if (t[1] < 0) bad.push(`${id} 在 ${t[0]} 里 ${r2(t[1])}`); if (p[1] > BOUNDS.south || p[0] < SHOP_AT.grocer.at[0] + .3) bad.push(`${id} 出界`); }
  const all = [...P, ...SHOP_IDS.map((id) => [id, SHOP_AT[id].door])]; all.forEach((a, i) => all.slice(i + 1).forEach((b) => { const d = hyp(a[1][0] - b[1][0], a[1][1] - b[1][1]); if (d < .5) bad.push(`${a[0]} 和 ${b[0]} 只隔 ${r2(d)}`); })); none(bad);
});
test('老物件先放门口：不碰东西、不堵店主', () => {
  const SIZE = { pot: [.9, .9], parrot: [.4, .4], cannon: [.7, 2.6], chair: [.8, 1], fish: [.8, .8], wax: [.6, .5], jukebox: [1, .7], engine: [1.2, .8] }, bad = []; // 宽 × 深，和 art/relics.js 的 RELIC_SHAPE 一样
  for (const id of SHOP_IDS) { const s = SHOP_AT[id], z = SIZE[SHOPS[id].relic]; for (const o of ALL) { const f = FIXED[o.id]; if (f?.shop?.[0] === id && f.shop[1] >= 2) continue; /* 这样东西出来的时候，老物件已经进店了 */ const d = f?.box ? rect([s.step[0], s.step[1]], f.at, [f.box[0] + z[0], f.box[1] + z[1]]) : rect(o.c, s.step, z) - o.c[3]; if (d < .1) bad.push(`${id} 的 ${SHOPS[id].relic} 碰 ${o.tag} ${r2(d)}`); } const d = rect(s.door, s.step, z); if (d < .25) bad.push(`${id} 门口被堵 ${r2(d)}`); } none(bad);
});
test('任何一种摆法：三个街口、八家门口、所有岗位、每样东西跟前都走得到', () => {
  const X0 = -9, Z0 = -8, C = .1, W = Math.round((BOUNDS.eastLater - X0) / C) + 1, D = Math.round((BOUNDS.south - Z0) / C) + 1, at = ([x, z]) => Math.round((z - Z0) / C) * W + Math.round((x - X0) / C);
  const stamp = (list) => { const m = new Uint8Array(W * D); for (const o of list) { const f = FIXED[o.id]; if (!o.c[3]) continue; for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { const p = [X0 + i * C, Z0 + j * C]; if ((f?.box ? rect(p, f.at, f.box) : hyp(p[0] - o.c[0], p[1] - o.c[1]) - o.c[3]) < BODY - 1e-6) m[j * W + i] = 1; } } return m; };
  const kinds = PLAZA_BUY.filter(zoned), base = stamp(ALL.filter((o) => FIXED[o.id])), masks = kinds.map((id) => SPOTS[id].map((_, i) => stamp(ALL.filter((o) => o.id === id && o.i === i))));
  const goals = [...Object.entries(NODES), ...SHOP_IDS.map((id) => [id, SHOP_AT[id].door]), ...Object.entries(POSTS).filter(([id]) => id !== 'bean').flatMap(([id, l]) => l.map((p, i) => [id + (i || ''), p]))].map(([id, p]) => [id, at(p)]);
  /** 贴着这个圆外面一圈，有没有一处站得住 */
  const rim = (o, seen) => { for (let a = 0; a < 24; a++) { const q = at([o.c[0] + Math.cos(a * Math.PI / 12) * (o.c[3] + .3), o.c[1] + Math.sin(a * Math.PI / 12) * (o.c[3] + .3)]); if (seen[q]) return true; } return false; };
  const block = new Uint8Array(W * D), seen = new Uint8Array(W * D), Q = new Int32Array(W * D), fixed = ALL.filter((o) => FIXED[o.id] && o.c[3]), bad = new Set(); let n = 0;
  (function go(k, pick) {
    if (k < kinds.length) { masks[k].forEach((_, i) => go(k + 1, [...pick, i])); return; }
    n++; block.set(base); for (let q = 0; q < kinds.length; q++) { const m = masks[q][pick[q]]; for (let i = 0; i < m.length; i++) block[i] |= m[i]; } seen.fill(0); let h = 0, t = 0; const s = at(NODES[EXITS.east]); seen[s] = 1; Q[t++] = s;
    while (h < t) { const p = Q[h++], x = p % W; for (const q of [x ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) if (q >= 0 && q < block.length && !block[q] && !seen[q]) { seen[q] = 1; Q[t++] = q; } }
    const how = () => kinds.map((id, i) => id + 'ABC'[pick[i]]).join(' '); for (const [id, q] of goals) if (!seen[q]) bad.add(id).how ??= how(); for (const o of fixed) if (!rim(o, seen)) bad.add(o.tag); for (const o of ALL) if (SPOTS[o.id] && o.i === pick[kinds.indexOf(o.id)] && !rim(o, seen)) bad.add(o.tag).how ??= how();
  })(0, []);
  assert.equal(n, kinds.reduce((a, id) => a * SPOTS[id].length, 1)); assert.deepEqual([...bad], [], `走不到；头一次出现在 ${bad.how}`);
});
test('开车回家那条路：牌坊过得去，挡路的都在 IN_WAY 里', () => {
  const half = 1.15, [, turn, stop] = HOME_PATH, back = [stop[0], stop[1] - 2.6]; assert.equal(turn[0], GATE[0]); assert.ok(HOME_PATH[0][1] - half > BOUNDS.south, '在马路上开'); assert.ok(back[1] > FIXED.cat.at[1] + FIXED.cat.walk + .5, '停下时车尾没顶到石阶');
  const hit = ALL.filter((o) => o.id !== 'cat' && !o.tag.startsWith('arch') && seg(o.c, turn, [stop[0], FIXED.cat.at[1] + FIXED.cat.walk]) < o.c[2] + half).map((o) => o.tag).sort(), want = ALL.filter((o) => IN_WAY.some(([id, i, j]) => o.id === id && (i === undefined || o.i === i) && (j === undefined || o.j === j))).map((o) => o.tag).sort(); assert.deepEqual(hit, want);
  for (const id of ['arch1', 'arch2']) assert.ok(Math.abs(FIXED[id].at[0] - turn[0]) - FIXED[id].r > half + .5, id);
});
test('镜头：每家店一个，都对着自己那一处', () => {
  for (const id of SHOP_IDS) { const s = SHOTS[id], a = SHOP_AT[id]; assert.ok(s, id); assert.ok(hyp(s.look[0] - a.at[0], s.look[2] - a.at[1]) < 2.2, `${id} 的镜头没对准`); assert.ok(s.w > a.w && s.look[1] < a.h, id); } for (const id of ['cat', 'van', 'board', 'sign', 'bench']) { const s = SHOTS[id === 'cat' ? 'plinth' : id]; assert.ok(hyp(s.look[0] - FIXED[id].at[0], s.look[2] - FIXED[id].at[1]) < .7, id); }
  for (const id in SHOTS) { const s = SHOTS[id]; assert.ok(s.fov > 10 && s.fov < 40, id); if (id !== 'photo') assert.ok(s.w > 0 && s.h > 0 && s.pitch > 0 && s.look.length === 3, id); } const [x0, x1] = PAN.x, [z0, z1] = PAN.z, o = SHOTS.over.look; assert.ok(o[0] > x0 && o[0] < x1 && o[2] > z0 && o[2] < z1);
});
test('镜头：五种屏幕上每个机位都装得下、不进雾、正中没东西挡着', () => {
  const bad = [], at = new Vector3(), eye = new Vector3(); for (const [scr, W, H] of [['电脑', 1280, 800], ['iPad 横', 1080, 810], ['iPad 竖', 810, 1080], ['iPhone 横', 750, 342], ['iPhone 竖', 390, 664]]) {
    const cam = new StreetCam(new PerspectiveCamera(30, W / H, .5, 420)); cam.frame(W, H); for (const id in SHOTS) { if (id === 'photo' || id === 'tower') continue; const p = cam._pose(id), o = wantOf(SHOTS[id], W, H), tag = `${scr} ${id}`, tan = Math.tan(p.fov * Math.PI / 360) * p.d * 2;
      if (p.d < 4 || p.d > 72) bad.push(`${tag} 离了 ${r2(p.d)} 米`); if (tan < o.h - .01 || (tan * W) / H < o.w - .01) bad.push(`${tag} 装不下`); if (id === 'over' || id === 'tonight') continue;
      const n = hidden(cam._eye(p, eye), at.set(p.x, p.y, p.z), o.w * .3, [], Math.max(1, o.h * .3)); if (n > 1.01) bad.push(`${tag} 被挡住 ${r2(n)}`); }
  } none(bad);
});
test('镜头：拖到头不出界，缩放有头，点开一家再退回来还在刚才拖到的地方', () => {
  const c = new StreetCam(new PerspectiveCamera(30, 1.6, .5, 420)); c.still = true; c.frame(1280, 800); for (let i = 0; i < 80; i++) c.drag(-90, 60); c.release(); for (let i = 0; i < 200; i++) c.update(1 / 60); const { x, z } = c.pan; assert.ok(x >= PAN.x[0] && x <= PAN.x[1] && z >= PAN.z[0] && z <= PAN.z[1], `${x} ${z}`);
  for (let i = 0; i < 20; i++) c.zoom(1.3); assert.equal(c.pan.zoom, PAN.zoom[1]); for (let i = 0; i < 40; i++) c.zoom(.8); assert.equal(c.pan.zoom, PAN.zoom[0]); c.to('noodle'); c.update(.1); assert.equal(c.over, false); c.drag(300, 0); c.home(); c.update(.1); assert.deepEqual([c.cur.x, c.cur.z], [x, z]);
  const g = c.ground(640, 400); assert.ok(g && hyp(g.x - x, g.z - z) < 12, '屏幕正中落在街面上');
});
test('纸箱猫搬下来坐在台阶边：不堵路，不挡石阶上的人', () => {
  const [bx, bz] = BOX_AT; none(CUTS.map(([a, b]) => [a, b, seg([bx, bz], NODES[a], NODES[b])]).filter((e) => e[2] < .55).map((e) => `${e[0]}-${e[1]} 只剩 ${r2(e[2])}`)); none(ALL.filter((o) => o.id !== 'cat' && hyp(o.c[0] - bx, o.c[1] - bz) < o.c[2] + .5).map((o) => o.tag), '撞上摆设');
  assert.ok(STEP_R < FIXED.cat.walk + .3 && hyp(bx - FIXED.cat.at[0], bz - FIXED.cat.at[1]) > STEP_R, '猫坐进石阶里了');
});
test('位置号越界当第一个；半空的不占地；门口的局部坐标换算对', () => {
  assert.deepEqual(discs('chess', 9), discs('chess', 0)); assert.deepEqual(discs('chess', -1), discs('chess', 0)); assert.deepEqual(discs('line', 1), []); assert.deepEqual(discs('lantern'), []); assert.deepEqual(discs('goose'), []);
  assert.deepEqual(shopPoint('grocer', 0, 1).map(r2), [-8, 0]); assert.deepEqual(shopPoint('grocer', 1, 0).map(r2), [-9, -1]); assert.deepEqual(shopPoint('gallery', SHOP_AT.gallery.foot[0], SHOP_AT.gallery.foot[2]).map(r2), [6.28, -7.1], '蜡像三级时就站在门口那处');
});
