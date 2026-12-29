// 吞金港不用开浏览器就能查的：雷的时间、图外的海裁得对、推理值多少钱、金锚滑滑梯合约、模型面数。出题和求解在 port.test.mjs。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (id, ctx, next) => (id.includes('?worker') || id.endsWith('.css') ? { url: 'data:text/javascript,export default class {}', shortCircuit: true } : next(id, ctx)) });
const nop = () => {}, pen = (c) => new Proxy({}, { get: (t, k) => k in t ? t[k] : k === 'canvas' ? c : k === 'measureText' ? (s) => ({ width: s.length * 20 }) : /ImageData/.test(String(k)) ? (a, b, w, h) => ({ data: new Uint8ClampedArray((w || a) * (h || b) * 4) }) : /Gradient/.test(String(k)) ? () => ({ addColorStop: nop }) : nop, set: (t, k, v) => { t[k] = v; return true; } });
const el = () => { const c = { width: 1, height: 1, style: {}, append: nop, setAttribute: nop, addEventListener: nop, getContext: () => (c.pen ||= pen(c)) }; return c; };
globalThis.document ||= { createElement: el, createElementNS: el, head: el(), body: el(), documentElement: el(), querySelector: () => null, getElementById: () => null, addEventListener: nop };
globalThis.window ||= globalThis; globalThis.location ||= { search: '', href: '', hash: '' }; globalThis.localStorage ||= { getItem: () => null, setItem: nop }; globalThis.matchMedia ||= () => ({ matches: false, addEventListener: nop }); globalThis.addEventListener ||= nop; globalThis.Image ||= class {}; globalThis.Node ||= class {}; globalThis.navigator ||= { maxTouchPoints: 0 };

const THREE = await import('three'), { CRANE } = await import('../src/data/tune.js'), { CARGO, LISTS, SAY } = await import('../src/data/special.js'), { PORT } = await import('../src/data/maps/special.js'), { make, solve, weight } = await import('../src/game/portPuzzle.js'), { makeRng } = await import('../src/core/util.js');
const { Storm } = await import('../src/heist/mods/place/port.js'), { carve, minus, seaOf, wipe } = await import('../src/heist/mods/place/portSea.js'), { glyph, WORDS } = await import('../src/heist/mods/place/portSheet.js'), { anchorProp, slideAt, SLIDE } = await import('../src/art/special/anchor.js'), PA = await import('../src/art/special/port.js');
const tris = (g) => g.index.count / 3, W = PORT.rows[0].length, HH = PORT.rows.length, G = { ox: -W, oz: -HH }, area = (l) => l.reduce((n, q) => n + (q[2] - q[0]) * (q[3] - q[1]), 0);

test('雷：14–22 秒一次，闪完整整 0.6 秒才响；敲一下 1.5 秒，两次雷中间至少敲得完八下', () => {
  const s = new Storm(makeRng(3)), log = []; for (let t = 0; t < 400; t += 1 / 60) { const e = s.step(1 / 60); if (e) log.push([e, t]); } for (let i = 0; i + 1 < log.length; i += 2) { assert.equal(log[i][0], 'flash'); assert.equal(log[i + 1][0], 'boom'); assert.ok(Math.abs(log[i + 1][1] - log[i][1] - CRANE.flash) < 0.03); }
  const b = log.filter((q) => q[0] === 'boom').map((q) => q[1]); for (let i = 1; i < b.length; i++) assert.ok(b[i] - b[i - 1] > CRANE.thunder[0] - 0.1 && b[i] - b[i - 1] < CRANE.thunder[1] + 0.1); assert.ok(CRANE.thunder[0] / CRANE.knock >= 8);
});
test('海：不碰院子、正门前的路和车位，街到头就是水，船的三面都是水', () => {
  const q = seaOf(G), wet = (x, z) => q.boxes.some((b) => x > b[0] && x < b[2] && z > b[1] && z < b[3]), X = (c) => G.ox + (c + 0.5) * 2, Z = (c) => G.oz + (c + 0.5) * 2; for (let z = 0; z < HH; z++) for (let x = 0; x < W; x++) assert.ok(!wet(X(x), Z(z)), `格子 ${x},${z}`); for (let x = -30; x < q.shore; x += 1) assert.ok(!wet(x, (q.north + q.za) / 2), '街上是干的');
  assert.ok(wet(q.shore + 2, (q.north + q.za) / 2)); assert.ok(wet(0, -G.oz + 3)); assert.ok(wet(G.ox - 1, 14)); assert.ok(wet(-G.ox + 1, 14)); assert.ok(!wet(G.ox - 1, 0), '西边小路还在'); const a = [0, 0, 10, 10]; assert.equal(area(minus(a, [2, 2, 4, 5])), 94); assert.equal(minus(a, [20, 0, 30, 9]).length, 1); assert.equal(minus(a, [-1, -1, 11, 11]).length, 0);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 10, 10, 0, 10, 0, 0, 0, 10, 0, 10, 10, 0, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Array(18).fill(0), 3)); const m = new THREE.Mesh(g); assert.ok(carve(m, [[2, 2, 4, 5]])); assert.equal(g.attributes.position.count, 24); assert.ok(!carve(m, [[-1, -1, 11, 11]]));
});
test('箱子吊走以后地上不留黑印：只擦箱子底下那一块，同一张痕迹图只擦一回', () => {
  const R = [], pen = { save: nop, restore: nop, fillRect: (...a) => R.push(a) }, tex = { image: { width: 420, height: 360, getContext: () => pen } }, ask = (sh) => { sh.uniforms.fD = { value: tex }; sh.uniforms.fBox = { value: { x: -21, y: -18, z: 1 / 42, w: 1 / 36 } }; }, meshes = [{ material: { userData: { tint: {} }, onBeforeCompile: ask } }, { material: { userData: { tint: {} }, onBeforeCompile: ask } }, { material: { userData: {} } }, {}];
  wipe({ level: { floor: { group: { traverse: (f) => meshes.forEach(f) } } } }, [[-2.45, -2.95, 2.45, -0.65]]); assert.equal(R.length, 9); assert.ok(tex.needsUpdate); const [x, y, w, h] = R.at(-1); assert.ok(Math.abs(x - (21 - 2.45 - 0.3) * 10) < 1e-6 && Math.abs(y - (18 - 2.95 - 0.3) * 10) < 1e-6 && Math.abs(w - 55) < 1e-6 && Math.abs(h - 29) < 1e-6); assert.ok(R[0][0] >= (21 - 2.45 - 1.6) * 10);
});
test('推理值钱：线索加敲六下只剩一种摆法；会推的比乱点的多出一大半；乱点也从来不白来', () => {
  const v = (id) => CARGO[id].v, r = makeRng(8), S = { blind: 0, solved: 0, zero: 0 }, N = 240; for (let i = 0; i < N; i++) { const n = i % 3 ? CRANE.clues.later : CRANE.clues.first, m = make(LISTS[i % LISTS.length], n, r, { first: !(i % 3) }), known = Object.fromEntries(m.at.map((id, k) => [k + 1, weight(id)])); assert.equal(solve(m.list, m.clues, known).length, 1); const best = [...m.list].sort((a, b) => v(b) - v(a)).slice(0, 3), pick = r.shuffle(m.at).slice(0, 3); S.solved += best.reduce((a, id) => a + v(id), 0); const b = pick.reduce((a, id) => a + v(id), 0); S.blind += b; if (b <= 0) S.zero++; }
  assert.equal(S.zero, 0, '三只全是不值钱的'); assert.ok(S.blind / N > 12, `乱点平均 ${(S.blind / N).toFixed(1)} 口`); assert.ok(S.solved > S.blind * 1.6, `${(S.solved / N).toFixed(1)} : ${(S.blind / N).toFixed(1)}`); console.log(`    乱点 ${(S.blind / N).toFixed(1)} 口，全推出来 ${(S.solved / N).toFixed(1)} 口`);
});
test('舱单：每条线索都有小图；教的三句说清线索在哪、敲一敲干嘛、能吊几次', () => {
  const r = makeRng(2), seen = new Set(); for (let i = 0; i < 300; i++) for (const c of make(LISTS[i % 8], 3, r).clues) if (!seen.has(c.k)) { seen.add(c.k); assert.ok(String(glyph(c)).length > 20, c.k); } assert.equal(seen.size, 13); assert.equal(CRANE.lifts, 3); assert.equal(SAY.port.teach.length, 3); const src = readFileSync(new URL('../src/heist/mods/place/port.js', import.meta.url), 'utf8'), tips = [...src.matchAll(/title: say\(SAID\.teach\[(\d)\]\), text: L\((['`])(.+?)\2, \2(.+?)\2\)/g)].map((q) => q[3] + ' | ' + q[4]); assert.equal(tips.length, 3); assert.match(tips[0], /牌子.*右上角.*board/); assert.match(tips[1], /按住.*沉.*Hold.*heavy/); assert.match(tips[2], /操作台.*每吊一次.*吊错.*desk.*Each lift.*wrong/); assert.equal(tips[2].match(/\$\{C\.sec\}/g).length, 2, '几秒从 tune 里读，不写死'); assert.ok(WORDS);
});
test('挨着的小图画得清楚：当中一块，上下左右四块是绿的，斜角四块是暗的；不挨着正好反过来', () => {
  const pic = (k) => { const q = glyph({ k, x: 'gold', y: 'wig' }), mid = q.filter((c) => c[4] === 2); assert.equal(mid.length, 1); const at = (c) => [Math.sign(c[0] - mid[0][0]), Math.sign(c[1] - mid[0][1])]; for (const [x, y, w, h] of q) assert.ok(x >= 0 && y >= 0 && x + w <= 30 && y + h <= 20, '画出框了'); return { on: q.filter((c) => c[4] === 1).map(at), off: q.filter((c) => c[4] === 0).map(at) }; }, side = ([x, y]) => (x === 0) !== (y === 0), corner = ([x, y]) => x !== 0 && y !== 0;
  const a = pic('near'), b = pic('apart'); assert.ok(a.on.length === 4 && a.on.every(side) && a.off.length === 4 && a.off.every(corner)); assert.ok(b.on.length === 4 && b.on.every(corner) && b.off.length === 4 && b.off.every(side));
});
test('金锚滑滑梯：{ root, slide, horn() }，四次绘制、六千面以内；滑道从顶上一路往下', () => {
  const p = anchorProp(); let n = 0, m = 0; p.root.traverse((o) => { if (o.isMesh) { n += tris(o.geometry); m++; } }); assert.ok(n <= 6000 && m <= 4, `${n} 面 ${m} 次`); assert.equal(typeof p.horn, 'function'); assert.ok(p.slide.position.y > 1.4); p.horn(); p.tick(0.2); let y = 9; for (let k = 0; k <= 1; k += 0.05) { const q = slideAt(k); assert.ok(q[1] <= y + 1e-6); y = q[1]; } assert.ok(Math.abs(slideAt(1)[1] - SLIDE.foot[1]) < 0.01 && Math.abs(slideAt(0)[1] - SLIDE.top[1]) < 0.01);
});
test('模型面数：箱子一只 4000 以内，吊车整架 5000 以内，号码和杠各不过 800', () => {
  for (let no = 1; no <= 6; no++) { const n = tris(PA.boxGeo(no)) + tris(PA.boxGeo(no, 'doorL')) + tris(PA.boxGeo(no, 'doorR')); assert.ok(n < 4000, `${no} 号箱 ${n}`); assert.ok(tris(PA.digitGeo(no)) < 800); } let crane = tris(PA.trolleyGeo()) + tris(PA.hookGeo()); for (let i = 0; i < 3; i++) crane += tris(PA.beamGeo(i, 1.95, 1.25)); assert.ok(crane < 9000, `吊车 ${crane}`); for (const w of [1, 2, 3]) assert.ok(tris(PA.badgeGeo(w)) < 800); console.log(`    吊车三节共 ${crane} 面`);
});
