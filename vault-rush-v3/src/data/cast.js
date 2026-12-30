import { ITEMS } from './kit.js';
// 今晚谁在街上：从上往下排，条件成立就上岗，坑满为止；走来走去的路人填剩下的。纯函数，同一个存档排出来永远一样。
// 坐标是米（世界系），岗位的点以 data/town.js 的 POSTS、SHOP_AT、SPOTS 为准；动作名见 street/people/acts.js，外形名见 looks.js，台词见 folk.js。
import { EDGES, FIXED, NODES, PHASES, POSTS, SHOP_AT, SPOTS, discs, shopPoint } from './town.js';
import { SHOPS, PLAZA, PART_IDS, RELICS } from './street.js';

const PI = Math.PI, H = PI / 2, hyp = Math.hypot;
/** 朝着一个点站：从 [x, z] 看 [a, b] 的朝向 */
export const toward = (x, z, a, b) => Math.atan2(a - x, b - z);
/** 桌边的凳子，绕桌心摆：r 凳子离桌心多远，a 每张凳在哪个方向（0 = 南边）。老街的桌凳照这个摆，人才坐得正 */
export const SEATS = {
  noodle:   { r: .56, a: [-H, H, PI, 0] },              // 西 东 北 南
  tea:      { r: .64, a: [PI - .5, PI + 1.6, .55] },
  chess:    { r: .74, a: [-H, H] },
  teatable: { r: .76, a: [PI - .35, PI + 1.35, PI - 1.75, .3] },
  tree:     { r: 1.02, a: [.5, -.55, 1.55] },           // 圆凳，脸朝外坐
};
/** 坐面离地多高 */
export const SEAT_H = { stool: .44, bench: .46, step: 1.08, tree: .46, tiger: 1.18, bed: .62, anchor: .84, canopy: 3.62, scaffold: 4.09 };
/** 第 k 张凳子 → [x, z, 朝桌心的朝向] */
export function seatAt(kind, x, z, k) { const s = SEATS[kind], a = s.a[k % s.a.length], out = kind === 'tree'; return [x + Math.sin(a) * s.r, z + Math.cos(a) * s.r, out ? a : a + PI]; }
/** 物件的局部坐标 → 世界 */
const local = (at, x, z) => { const c = Math.cos(at[2] || 0), s = Math.sin(at[2] || 0); return [at[0] + x * c + z * s, at[1] - x * s + z * c]; };

/** 五个伙计 + 你 + 两样活物：不算人数 */
export const CREW = ['rabbit', 'bear', 'raccoon', 'hacker', 'driver'];
/** 陈伯和梅姨离长椅正中多远：第几档就坐多近，谁也不提 */
export const BENCH_GAP = [0, .8, .8, .58, .38, .24];
/** 今晚谁坐在长椅上。陈伯每三回去一回杂货铺，梅姨去一回画廊，错开着去；both：街刚亮了一档，那晚两个人都在，好让人看见又坐近了一点 */
export const benchToday = ({ grocer = 0, gallery = 0, tier = 1, visit = 0, both = false }) => ({ chen: both || !(grocer && visit % 3 === 1), mei: tier > 1 && (both || !(gallery && visit % 3 === 2)) });
/** 路人走的圈（都沿 EDGES）。东西向的那条从东头进街，走到底再回来 */
export const LOOPS = [
  ['n9', 'n8', 'n7', 'n6', 'n5', 'n4', 'n3', 'n2', 'n1', 'w1', 'w2', 'w3', 'w4', 'w5'],
  ['c1', 'c2', 'c3', 'c4', 's1', 's2', 'm5', 'm4', 'm3', 'm2', 'm1', 'm0', 'n4', 'n3', 'n2', 'c0', 'c1'],
  ['m4', 'm6', 'm8', 'm2', 'm3', 'm4'],
  ['s2', 's1', 'c4', 'c3', 'c2', 'c1', 'c0', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7'],
  ['m5', 'm7', 'm6', 'm4', 'm5'],
  ['w1', 'n1', 'c0', 'c1', 'w3', 'w2', 'w1'],
  ['n4', 'm0', 'm1', 'm2', 'm8', 'm6', 'm7', 'm5', 's2'],
];
/** 路人长什么样、手里拿什么，一个一个轮 */
const WALKERS = [['auntie', 1, 'basket'], ['office', 2, 'phone'], ['milk', 3, 'crate'], ['student', 4, 'walk'], ['mum', 5, 'carry'], ['uncle', 6, 'walk'], ['kid', 7, 'balloon'], ['auntie', 8, 'walk'], ['student', 9, 'phone'], ['office', 10, 'walk'], ['uncle', 11, 'basket'], ['kid', 12, 'skip'], ['mum', 13, 'walk'], ['milk', 14, 'walk'], ['auntie', 15, 'basket'], ['student', 16, 'walk'], ['kid', 17, 'skip']];

const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return hyp(a[0] + dx * t - x, a[1] + dz * t - z); };
const ROADS = EDGES.split(',').flatMap((c) => { const q = c.split('-'); return q.slice(1).map((b, i) => [NODES[q[i]], NODES[b]]); });
/** 这个存档里，街面上真的摆着的东西：[{ id, c:[x, z, r, walk] }] */
export function onGround(save) {
  const st = save.street, out = [], put = (id, at) => { for (const c of discs(id, at)) out.push({ id, c }); };
  for (const id in FIXED) { const f = FIXED[id]; if (f.later && !st.plaza[id]) continue; if (f.shop && (st.shops[f.shop[0]] || 0) < f.shop[1]) continue; if (f.ch && save.story.ch < f.ch) continue; if (PLAZA[id] && !st.plaza[id]) continue; put(id); }
  for (const id in st.plaza) if (SPOTS[id]) put(id, st.plaza[id].at); return out;
}

/**
 * 排今晚的岗 → [{ id, who, look, act, x, z, y?, yaw, seat?, walk?, loop?, stops?, free?, with?, group? }]
 *   who 说谁的台词（folk.js 的 id）；y 脚下比街面高多少（楼上、屋顶、梯子）；seat 坐面离地多高；free 不算人数；with 说话时另一个人会转头；group 同一组轮流换位子
 *   loop 沿哪些节点来回走（stop = 走走停停时做的动作），at 从哪一截开始（0..1）；stops 在几个点之间跑：[[x, z, 朝向, 动作, 停几秒], …]
 * max 最多几个人，不给就按当前档。both 街刚亮了一档：陈伯梅姨都在长椅上。店主、来投奔的员工一定在，最多多出两个；last 上一单摘要
 */
export function cast(save, last = save.street.snap, max = null, { both = false } = {}) {
  const st = save.street, s = save.story, tier = Math.min(5, Math.max(1, st.tier || 1)), cap = max ?? PHASES[tier - 1].folk, lv = (id) => st.shops[id] || +(!!save.relics?.home?.[SHOPS[id]?.relic] && (tier > 1 || st.returned[id] || ITEMS[st.loan]?.from[0] === id || st.show.some((x) => x.k === 'opening' && x.id === id))), own = (id) => st.plaza[id], v = st.visit || 0, has = (id) => s.staff.includes(id), late = tier > 1;
  const list = [], ground = onGround(save), n = { folk: 0 }, posts = [...Object.values(POSTS).flat(), ...Object.values(SHOP_AT).map((a) => a.door)];
  const clear = (x, z, gap = .24) => ground.every(({ c }) => !c[3] || hyp(c[0] - x, c[1] - z) > c[3] + gap) && ROADS.every(([a, b]) => segD(x, z, a, b) > .42) && x > -8.2 && x < 19.6 && z > -7.4 && z < 10.2;
  /** 从附近哪个路口能直直地走到这儿，不然就是个死角 */
  const open = (x, z) => Object.values(NODES).some((q) => hyp(q[0] - x, q[1] - z) < 4.6 && ground.every(({ c }) => !c[3] || segD(c[0], c[1], q, [x, z]) > c[3] + .16));
  /** 离想站的地方最近的空地：不进任何东西、不堵路、不挤别人 */
  const spot = (x, z, gap) => {
    const ok = (a, b) => clear(a, b, gap) && posts.every((p) => hyp(p[0] - a, p[1] - b) > .55) && list.every((p) => p.y || p.loop || hyp(p.x - a, p.z - b) > .55) && open(a, b);
    for (let r = 0; r < 3.2; r += .16) for (let i = 0; i < (r ? 16 : 1); i++) { const a = x + Math.sin(i * PI / 8) * r, b = z + Math.cos(i * PI / 8) * r; if (ok(a, b)) return [a, b]; } return null;
  };
  /** 上岗。must：坑满了也还能挤进两个 */
  const add = (id, o, lim = cap) => { if (!o || (!o.free && n.folk >= lim)) return null; const e = { id, who: id, look: id, y: 0, yaw: 0, ...o }; list.push(e); if (!e.free) n.folk++; return e; }, must = (id, o) => add(id, o, cap + 2);
  const pub = (kind, seed, extra = '') => `n:${kind}:${seed}${extra && ':' + extra}`, at = (p, yaw = p[2] ?? 0) => ({ x: p[0], z: p[1], yaw }), sit = (kind, c, k, h = SEAT_H.stool) => ({ ...at(seatAt(kind, c[0], c[1], k)), seat: h }), T = (id) => FIXED[id].at;

  // —— 不算人数的：你、伙计、鹦鹉、白鹅
  if (last?.busted) { const a = .2; add('player', { free: true, act: 'blanket', x: T('cat')[0] + Math.sin(a) * 2.24, z: T('cat')[1] + Math.cos(a) * 2.24, yaw: a, seat: SEAT_H.step }); } else add('player', { free: true, act: 'idle', ...at(POSTS.hero[0], .75) });
  const met = (id) => save.kit?.sets?.[save.kit.cur]?.seat === id || id === 'rabbit' || { bear: lv('tea') >= 2, raccoon: lv('grocer') >= 2, hacker: lv('gallery') >= 2, driver: lv('club') >= 2 }[id]; // 伙计跟着那家店来，和 data/kit.js 的 from 一样
  if (met('rabbit')) { if (late) add('rabbit', { free: true, act: 'paperboy', loop: ['w5', 'w4', 'w3', 'w2', 'w1', 'n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8', 'n9'], stop: 'throw', walk: 2.3 }); else add('rabbit', { free: true, act: 'polish', ...at(local(FIXED.van.at, 1.45, .7), FIXED.van.at[2] - H) }); }
  if (met('bear')) { const b = st.build[0], sp = b && (b.k === 'shop' ? SHOP_AT[b.id].door : discs(b.id, b.at)[0]); if (sp) add('bear', { free: true, act: 'plank', loop: ['w5', 'w4', 'w3', 'w2', 'w1', 'n1', 'n2', 'n3'], walk: 1.1, stop: 'idle' }); else if (lv('noodle')) add('bear', { free: true, act: 'eat', ...sit('noodle', T('noodle1'), 2) }); else add('bear', { free: true, act: 'idle', ...at([-6.95, 5.2], .9) }); }
  if (met('raccoon')) add('raccoon', { free: true, act: 'pick', ...at(POSTS.raccoon[0], -H) }); if (met('hacker')) add('hacker', { free: true, act: 'coffee', ...at(POSTS.hacker[0], .25) }); if (met('driver')) add('driver', { free: true, act: 'polish', ...at(POSTS.driver[0], toward(...POSTS.driver[0], -4.7, 7.45)) });
  if (lv('tea') === 3) { const [x, z] = shopPoint('tea', SHOP_AT.tea.foot[0], SHOP_AT.tea.foot[2]); add('parrot', { free: true, act: 'perch', x, z, y: SHOP_AT.tea.foot[1], yaw: .5 }); }

  // —— 店主。荒街那会儿开张的多过坑数：还没自己店的先让一让，扫街的歇一晚，看报的回家看
  const busy = ['noodle', 'tea', 'barber', 'club'].filter(lv).length + s.staff.length, rest = [!lv('laundry') && 'sun', !lv('grocer') && 'chen'].filter(Boolean).slice(0, Math.max(0, 3 + busy + late - cap - 2)), here = (id) => !rest.includes(id);
  if (!lv('laundry')) here('sun') && must('sun', { act: 'sweep', loop: ['w2', 'w3', 'c1'], walk: .42, at: .3 }); else if (lv('laundry') >= 2 && v % 3 === 2) { const [x, z] = shopPoint('laundry', .2, -1.5); must('sun', { act: 'hang', x, z, y: SHOP_AT.laundry.h, yaw: 1.1 }); } else must('sun', { act: 'sew', ...at(T('stool')), seat: SEAT_H.stool });
  const B = T('bench'), gap = BENCH_GAP[tier], shy = tier < 3, on = benchToday({ grocer: lv('grocer'), gallery: lv('gallery'), tier, visit: v, both });
  if (!on.chen) must('chen', { act: 'shopkeep', ...at(SHOP_AT.grocer.door, 1.2) }); else if (here('chen')) must('chen', { act: 'readpaper', x: B[0] - gap, z: B[1], yaw: shy ? 0 : .22, seat: SEAT_H.bench, with: 'mei' });
  if (last?.busted) { const a = .62; must('bean', { act: 'eat', x: T('cat')[0] + Math.sin(a) * 2.29, z: T('cat')[1] + Math.cos(a) * 2.29, yaw: a, seat: SEAT_H.step }); } else must('bean', { act: s.ended ? 'sitwave' : ['boxcraft', 'dust', 'boxcraft', 'measure'][v % 4], ...at(POSTS.bean[0], toward(T('cat')[0], T('cat')[1], ...POSTS.bean[0])), seat: SEAT_H.step });
  if (lv('noodle')) must('wang', { act: 'cook', ...at(SHOP_AT.noodle.door, .1) });
  if (late) { if (!on.mei) must('mei', { act: 'paint', ...at(SHOP_AT.gallery.door, .5) }); else must('mei', { act: 'teacup', x: B[0] + gap, z: B[1], yaw: shy ? .35 : -.22, seat: SEAT_H.bench, with: 'chen' }); }
  if (lv('tea')) must('bard', { act: 'tell', ...at(SHOP_AT.tea.door, .3) }); if (lv('barber')) must('qiang', { act: 'flap', ...at(SHOP_AT.barber.door, .35) });
  if (lv('club')) must('long', { act: 'drum', ...at(SHOP_AT.club.door, .3) }); else if (s.ch >= 4) { if (st.build.some((b) => b.id === 'club')) { const [x, z] = shopPoint('club', -.44, 1.98); must('long', { act: 'sitswing', x, z, y: SEAT_H.scaffold - .44, yaw: .2, seat: .44 }); } else { const [x, z] = shopPoint('club', -1.1, 1.62); must('long', { act: 'sitswing', x, z, y: SEAT_H.canopy - .44, yaw: .2, seat: .44 }); } } // 夜总会没开张：坐在雨棚前沿晃腿；架子搭起来了就坐到第二层竹架子上晃

  // —— 来投奔的六个
  if (has('teller') && lv('noodle')) must('teller', { act: 'serve', x: .3, z: -7.05, walk: 1.5, stops: [[.3, -7.05, PI, 'idle', 2.2], [-1.52, -5.08, -1.9, 'serveput', 1.5], [.3, -7.05, PI, 'idle', 2], [.24, -5.08, 1.5, 'serveput', 1.5]] });
  if (has('guard')) { if (s.got.plaque) must('guard', { look: 'guard2', act: 'guard', ...at(POSTS.gatekeeper[0], -.5) }); else if (lv('noodle')) must('guard', { act: 'glare', ...sit('noodle', T('noodle1'), 0) }); }
  if (has('sales')) must('sales', { act: 'show', ...at(POSTS.sales[0], .35) }); if (has('clerk')) must('clerk', { act: 'count', ...at(POSTS.clerk[0], 1.25) });
  if (has('guide')) { // 每次回街换一件站：猫座、三级店门口、摆在广场上的老物件
    const see = [[POSTS.guide[0], T('cat')], ...Object.keys(SHOP_AT).filter((id) => lv(id) === 3).map((id) => { const d = SHOP_AT[id].door, w = SHOP_AT[id].at[2]; return [[d[0] + (w ? 1.15 : 1.05), d[1] + (w ? 1 : 1.35)], SHOP_AT[id].at]; }), ...['piano', 'tumbler', 'dragon', 'tiger'].filter(own).map((id) => [[T(id)[0] - 1.1, T(id)[1] + 1.2], T(id)])], [p, thing] = see[v % see.length];
    const q = p === POSTS.guide[0] ? p : spot(...p); const e = q && must('guide', { act: 'guide', x: q[0], z: q[1], yaw: toward(...q, ...thing) + 2.2 }); if (e) e.show = [thing[0], thing[1]];
  }
  if (has('smith')) must('smith', { act: 'weigh', ...(lv('tea') ? sit('tea', T('tea2'), 0) : at(spot(-4.6, -6.4) || [-4.6, -6.4])) });

  // —— 摊子有人看着；别的摆设一样一组人，坑不够就轮着来：刚揭幕的排第一，其余按第几次回街往后挪，所以每次回来在玩什么的人不一样
  const disc = (id, i = 0) => (SPOTS[id] ? discs(id, own(id).at) : discs(id))[i], any = (look, o) => ({ who: 'any', look, ...o }), near = (id, x, z, gap, look, act, o = {}) => { const p = spot(x, z, gap); return p && any(look, { act, x: p[0], z: p[1], yaw: toward(...p, ...T(id)), ...o }); };
  if (own('grill')) { const c = disc('grill'); must('griller', { look: pub('uncle', 34, 'chef'), act: 'grill', x: c[0], z: c[1] - .82 }); }
  if (own('candy')) { const c = disc('candy'); must('candyman', { look: pub('uncle', 37, 'straw'), act: 'hawk', x: c[0] - .78, z: c[1] + .5, yaw: .5 }); }
  if (own('toycar')) { const c = disc('toycar'); must('toymaker', { look: pub('uncle', 38, 'apron'), act: 'wind', x: c[0] - .7, z: c[1] + .55, yaw: 1.2 }); }
  const G = [], crowd = (key, ok, min, ...people) => ok && G.push({ key, min, people, on: own(key)?.on || 0 }), late2 = tier >= 4;
  crowd('eat', lv('noodle') && late, 1, ['eater1', () => any(pub('student', 51), { act: 'eat', ...sit('noodle', T('noodle3'), 2) })], ['eater2', () => (lv('noodle') >= 2 ? any(pub('office', 52), { act: 'eat', ...sit('noodle', T('noodle2'), 2) }) : any(pub('office', 52), { act: 'talksit', ...sit('noodle', T('noodle3'), 1) }))]);
  crowd('chess', own('chess'), 2, ['chessA', () => ({ look: pub('uncle', 32), act: 'chess', ...sit('chess', disc('chess'), 0) })], ['chessB', () => ({ who: 'chessA', look: pub('uncle', 33, 'straw'), act: 'chessB', ...sit('chess', disc('chess'), 1) })], ['watcher', () => { const c = disc('chess'); return any(pub('auntie', 53), { act: 'watch', x: c[0] - .15, z: c[1] - .98, yaw: .1 }); }]);
  crowd('lamp', own('lamp'), 1, ['florist', () => { const a = disc('lamp', 3), b = disc('lamp', 4), k = v & 1 ? b : a, o = v & 1 ? a : b, d = hyp(o[0] - k[0], o[1] - k[1]) || 1, p = spot(k[0] + (o[0] - k[0]) / d * (k[2] + .35), k[1] + (o[1] - k[1]) / d * (k[2] + .35), .1); return p && { look: pub('auntie', 31, 'straw'), act: 'water', x: p[0], z: p[1], yaw: toward(...p, k[0], k[1]) }; }]);
  crowd('line', own('line'), 1, ['pigeoner', () => { const l = SPOTS.line[own('line').at] || SPOTS.line[0], [x, z] = shopPoint(l.from, -.9, -1.6); return { look: pub('uncle', 35, 'cap'), act: 'flag', x, z, y: SHOP_AT[l.from].h, yaw: .7 }; }]);
  crowd('lantern', own('lantern'), 1, ['lanterner', () => { const p = spot(...([[6.3, -.9], [6.3, -6.2], [-7.35, -2.2]][own('lantern').at] || [6.3, -.9]), .2); return p && { look: pub('milk', 36), act: 'ladder', x: p[0], z: p[1], yaw: .5 }; }]);
  crowd('snack', own('grill'), 1, ...[[-.62, 1, 2.4, 'student'], [.5, 1.12, -2.7, 'office']].map(([x, z, yaw, k], i) => ['snack' + (i + 1), () => any(pub(k, 54 + i), { act: 'eatstand', x: disc('grill')[0] + x, z: disc('grill')[1] + z, yaw })]));
  crowd('sweet', own('candy'), 1, ['kid1', () => any(pub('kid', 56), { act: 'lookup', x: disc('candy')[0] - .1, z: disc('candy')[1] + 1.08, yaw: -2.2 })]); crowd('tin', own('toycar'), 1, ['kid2', () => any(pub('kid', 57), { act: 'squat', x: disc('toycar')[0] + .35, z: disc('toycar')[1] + .95, yaw: -2.1 })]);
  crowd('tree', own('tree'), 1, ['shade', () => ({ look: pub('uncle', 39), act: 'fan', ...sit('tree', disc('tree'), 0, SEAT_H.tree) })], ['shade2', () => ({ who: 'shade', look: pub('auntie', 58), act: 'nap', ...sit('tree', disc('tree'), 1, SEAT_H.tree) })]);
  crowd('teatable', own('teatable'), 2, ...[[0, 0, 'auntie'], [0, 1, 'uncle'], [1, 0, 'office'], [1, 2, 'auntie'], [2, 0, 'uncle'], [2, 1, 'mum']].slice(0, late2 && cap > 30 ? 6 : 3).map(([t, k, kind], i) => ['gossip' + (i || ''), () => ({ who: 'gossip', look: pub(kind, 64 + i), act: i & 1 ? 'tea' : 'laugh', ...sit('teatable', disc('teatable', t), k) })]));
  crowd('dance', own('dance'), 3, ['dancer', () => ({ look: pub('auntie', 41, 'dance'), act: 'fandance', x: disc('dance')[0], z: disc('dance')[1] + 1.12, yaw: .1 })], ...[[-.95, .35], [.95, .35], [-.5, -.5], [.5, -.5]].map(([x, z], i) => ['dance' + (i + 1), () => any(pub('auntie', 42 + i, 'dance'), { act: 'fandance', x: disc('dance')[0] + x, z: disc('dance')[1] + z, yaw: .1 })]));
  crowd('tiger', own('tiger'), 1, ['rider', () => any(pub('kid', 70), { act: 'ride', ...at(T('tiger')), seat: SEAT_H.tiger, group: 'tiger' })], ...POSTS.tiger.map((p, i) => ['line' + (i + 1), () => any(pub('kid', 71 + i), { act: 'jump', ...at(p, toward(...p, ...T('tiger'))), group: 'tiger' })]));
  crowd('bed', own('bed'), 2, ...[[-.5, .1, .9], [.5, -.15, -.3]].map(([x, z, yaw], i) => ['jumper' + (i + 1), () => { const p = local(T('bed'), x, z); return any(pub('kid', 73 + i), { act: 'bounce', x: p[0], z: p[1], y: SEAT_H.bed, yaw }); }]));
  crowd('press', own('press'), 1, ['reader', () => { const p = local(T('press'), -.7, 2.1); return any(pub('kid', 78), { act: 'jump', x: p[0], z: p[1], yaw: toward(...p, ...T('press')), group: 'press' }); }], ['uncle', () => { const p = local(T('press'), .6, 2.25); return any(pub('uncle', 79), { act: 'listen', x: p[0], z: p[1], yaw: toward(...p, ...T('press')), group: 'press' }); }]);
  crowd('anchor', own('anchor'), 1, ['slider', () => { const p = local(T('anchor'), 0, .34); return any(pub('kid', 76), { act: 'ride', x: p[0], z: p[1], yaw: T('anchor')[2], seat: SEAT_H.anchor, group: 'anchor' }); }], ['waiter', () => { const p = local(T('anchor'), .1, -1.72); return any(pub('kid', 77), { act: 'jump', x: p[0], z: p[1], yaw: T('anchor')[2], group: 'anchor' }); }]);
  crowd('piano', own('piano'), 1, ['pianist', () => { const p = local(T('piano'), 0, .74); return any(pub('office', 44), { act: 'play', x: p[0], z: p[1], yaw: T('piano')[2] + PI, seat: SEAT_H.stool }); }], ['listener', () => { const p = local(T('piano'), .98, .5); return any(pub('mum', 75), { act: 'listen', x: p[0], z: p[1], yaw: toward(...p, ...T('piano')) }); }]);
  crowd('tumbler', own('tumbler'), 1, ['pusher', () => near('tumbler', T('tumbler')[0] - .1, T('tumbler')[1] + .95, .06, pub('kid', 45), 'push')]);
  crowd('dragon', own('dragon'), 2, ['lionA', () => near('dragon', 16.7, -3.9, .24, pub('student', 46, 'lion'), 'dragonstep', { yaw: .3 })], ['lionB', () => near('dragon', 17.7, -3.7, .24, pub('student', 47, 'lion'), 'dragonstep', { yaw: .3 })]);
  crowd('queue', lv('noodle') >= 2 && late2, 2, ...POSTS.queue.map((p, i) => ['queue' + (i + 1), () => any(pub(['office', 'uncle', 'student', 'mum'][i], 81 + i), { act: 'queue', ...at(p, i ? PI : -H - .5), group: 'queue' })]));
  crowd('upstairs', lv('tea') >= 2 && late2, 2, ...[-1.9, -1, 1, 1.9].map((x, i) => ['upstairs' + (i + 1), () => { const p = shopPoint('tea', x, .3); return any(pub(['uncle', 'auntie', 'office', 'auntie'][i], 86 + i), { act: i & 1 ? 'cheer' : 'cupstand', x: p[0], z: p[1], y: 3.3, yaw: .35 - i * .1 }); }]));
  const club = [['clubber1', 'auntie', 48, 'fandance', 13.62, -5.95, .1, 'dance'], ['clubber2', 'office', 90, 'cheer', 14.45, -5.55, -.5], ['clubber3', 'student', 91, 'cheer', 15.2, -5.9, -.8]].map(([id, kind, seed, act, x, z, yaw, dress]) => [id, () => { const p = spot(x, z, .05); return p && any(pub(kind, seed, dress), { act, x: p[0], z: p[1], yaw }); }]); // 大星星亮了：红毯上晚晚有一位在跳，人多的那几晚还有两个跟着起哄
  if (lv('club') === 3) must(club[0][0], club[0][1]()); crowd('club', lv('club') === 3, 2, ...club.slice(1));
  const guide = list.find((e) => e.id === 'guide'); crowd('tour', guide, 2, ...[0, 1].map((i) => ['tour' + (i + 1), () => { const p = spot(guide.x + (guide.show[0] > guide.x ? -.2 : .4) + i * .7, guide.z + 1.05); return p && any(pub(i ? 'student' : 'auntie', 76 + i), { act: i ? 'photo' : 'look', x: p[0], z: p[1], yaw: toward(...p, ...guide.show) }); }]));
  const fresh = save.stat.runs, keep = tier === 1 ? 0 : cap > 30 ? 6 : Math.min(4, 1 + tier); // 走路的留几个
  const order = G.map((g, i) => ({ g, k: g.on && g.on === fresh ? -1 : (i * 7 + v * 5) % G.length + i / 100 })).sort((a, b) => a.k - b.k);
  for (const { g } of order) if (n.folk + g.min <= cap - keep) for (const [id, make] of g.people) add(id, make(), cap - keep);
  if (late) for (let i = 0; n.folk < cap || (i < 2 && n.folk < cap + 2); i++) { const [kind, seed, act] = WALKERS[i % WALKERS.length], j = i % LOOPS.length; must('walk' + (i + 1), any(pub(kind, seed + (i >= WALKERS.length ? 100 : 0)), { act, loop: LOOPS[j], at: (i * .377 + v * .13) % 1, walk: kind === 'kid' ? 1.7 : kind === 'uncle' ? .95 : 1.2, back: i & 1, stop: ['look', 'phone', 'wave', 'look', 'chat'][i % 5] })); }
  return list;
}
/** 算人数的有几个 */
export const headcount = (list) => list.filter((e) => !e.free).length;
/** 纸箱猫身上装了几件真的（小豆、小苏的词和动作看它） */
export const realBits = (save) => PART_IDS.filter((id) => save.story.got[id]).length;
/** 哪件老物件归哪家店主管（拼装时三位店主各抱一件） */
export const keeperOf = (relic) => (RELICS[relic].home === 'plaza' ? null : SHOP_AT[RELICS[relic].home].who);
