// GPT 用 Blender 建的模型：逐个解开，查约定、面数、大小。一个模型都没有时，用内嵌的小木盒照样把解码走一遍。
// 顺手把超没超写清楚：node --test tools/gptmodels.test.mjs，加 LIST=1 列出每个模型几面、几 KB
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

// 游戏的材质文件一加载就要画贴图，node 里没有页面：给一套画什么都不报错的假画布
const nop = () => {}, pen = (c) => new Proxy({}, { get: (t, k) => k in t ? t[k] : k === 'canvas' ? c : k === 'measureText' ? (s) => ({ width: s.length * 20 }) : /ImageData/.test(String(k)) ? (a, b, w, h) => ({ data: new Uint8ClampedArray((w || a) * (h || b) * 4) }) : /Gradient/.test(String(k)) ? () => ({ addColorStop: nop }) : nop });
const el = () => { const c = { width: 1, height: 1, style: {}, append: nop, setAttribute: nop, addEventListener: nop, getContext: () => (c.pen ||= pen(c)) }; return c; };
globalThis.document ||= { createElement: el, createElementNS: el, head: el(), body: el(), documentElement: el(), querySelector: () => null, getElementById: () => null, addEventListener: nop };
globalThis.window ||= globalThis; globalThis.location ||= { search: '', href: '', hash: '' }; globalThis.localStorage ||= { getItem: () => null, setItem: nop }; globalThis.matchMedia ||= () => ({ matches: false, addEventListener: nop }); globalThis.addEventListener ||= nop; globalThis.Image ||= class {};

const G = await import('../src/art/gpt/index.js'), { Kit, SURF, cachedGeo } = await import('../src/art/kit.js'), { toyMat } = await import('../src/art/materials.js'), { disposeTree } = await import('../src/core/engine.js');
const DIR = new URL('../src/art/gpt/', import.meta.url), FILES = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith('.js') && f !== 'index.js').sort() : [];
/** 上限：单个 5000 面，两位主演的细档放宽到 5800，只在镜头凑到脸前才用的那颗头 11000；三千面 25 KB、按面数摊，小件 3 KB 起；全部加起来 3.5 MB */
// 街坊把近景、远景、投影装进同一个文件，穿戴和手持物另在 neighbours 里按实画面数检查。
const HEAD = { 0: 1000, 1: 1850, 2: 3800, 3: 10000, Shadow: 280 };
const TRIS = (id) => HEAD[/Head([0-3]|Shadow)$/.exec(id)?.[1]] ?? (id.startsWith('folk_cast_') ? 2600 + 900 + 260 : /Cast3$/.test(id) ? 11000 : /Cast2$/.test(id) ? 5800 : 5000), SUM = 3.5 * 1048576, bytes = (n) => Math.max(3000, Math.round(25600 * n / 3000));
const NAME = /^[a-z][A-Za-z0-9_]*$/, KB = (n) => (n / 1024).toFixed(1) + ' KB';
const TINY = {"v":1,"id":"tiny","cap":200,"tris":116,"size":[0.42,0.24,0.23],"step":0.0002,"ao":0.14,"mats":["wood b07a48 *","gold e6af33 *","paint d3301c"],"parts":[{"n":"","tris":72},{"n":"lid","tris":44,"at":["",0,0.2,-0.1]}],"sockets":[{"n":"top","at":["lid",0,0.04,0.1],"q":[0,0.70711,0,0.70711]}],"d":"AEhtBbtlwxSqzM7kYJvHrjpblC2J7a+1fCq8+f1ctVTe/EsVQk14vLxkvlXM4Rph6GcoR0GZg6ezYTJNP++JO8A21wRgZuuBa2uJRVbhF8f8bu3AB6b428hCjEjv5Zg3jitCZFUOmIqAppRFaHy2pzonIVmI+DbGrQWYVAXCyLvbwbgF6QB14y4XqWA7mUDKevtPHXxP1q9c7Lm7Y9tEJyCunTkICMu+NQ+yWUCf6aHWpLDJ6jX1ShbWnFdw9jJnc7RH57xeQfS0W////w=="};

/** 一份数据该满足的全部约定 */
/** 一份里装着几样互不相干的小件，没有共同的主体（街坊 folk_* 也是：头、衣服、手各一块） */
const WALKERS = ['p_granny', 'p_elder', 'p_clerk', 'p_lady', 'p_kid', 'p_rider', 'p_courier', 'p_cop'];
const KITS = [...WALKERS.flatMap((k) => [k, k + '_far']), 'bigjob_scale', 'bigjob_smalls', 'mansion_cellar', 'mansion_nest', 'mansion_treasures', 'mansion_wall', 'bank_plants', 'street_roofkit', 'decor_coop', 'street_table', 'garage_terrace', 'decor_chess', 'tool_loud', 'tool_limbs', 'tool_vanroof', 'tool_wear', 'tool_clothes', 'casino_lounge', 'casino_smalls', 'casino_backstage', 'zero_dolly', 'crew_meal', 'crew_soft', 'vase_kit', 'decor_teatable', 'lantern_a', 'lantern_b', 'lantern_c', 'mint_controls', 'mint_paper', 'port_cargo', 'port_controls', 'port_yard', 'x_glass', 'x_glass_far', 'x_wedding', 'x_wedding_far', 'r_spring', 'r_spring_far'];
function check(d, size) {
  const at = d.id; assert.match(d.id, NAME); assert.equal(d.v, 1, at); assert.ok(d.tris <= d.cap, `${at}：${d.tris} 面，上限 ${d.cap}`); assert.ok(d.cap <= TRIS(at), `${at}：上限写成了 ${d.cap}，不能超过 ${TRIS(at)}`); assert.ok(size <= bytes(d.tris) + (d.decal ? 20000 : 0), `${at}：${KB(size)}，上限 ${KB(bytes(d.tris))}`);
  assert.ok(Math.max(...d.size) > 0.03 && Math.max(...d.size) < (at === 'tower' ? 50 : 30), at + '：单位要用米'); for (const m of d.mats) { assert.match(m, /^[a-z]+ [0-9a-f]{6}( \*)?$/, at); assert.ok(SURF[m.split(' ')[0]], `${at}：不认识的表面 ${m}`); }
  if (!KITS.includes(at) && !at.startsWith('folk_')) assert.equal(d.parts[0].n, '', at + '：第一块要是 body'); const names = [...d.parts.slice(1), ...d.sockets].map((x) => x.n); assert.equal(new Set(names).size, names.length, at + '：名字重了'); for (const n of names) assert.match(n, NAME, at); assert.equal(d.parts.reduce((s, p) => s + p.tris, 0) + (d.decal ? d.decal.i.length / 3 : 0), d.tris, at);
  const up = new Set(['']); for (const p of d.parts) { if (p.n) assert.ok(up.has(p.at[0]), `${at}：${p.n} 挂在还没出现的 ${p.at[0]} 上`); up.add(p.n); } for (const s of d.sockets) assert.ok(up.has(s.at[0]), `${at}：挂点 ${s.n}`);
  const long = Math.max(...d.size) * 1.02 + 0.002, geos = G.decode(d); geos.forEach((g, i) => {
    assert.deepEqual(Object.keys(g.attributes), ['position', 'normal', 'color', 'pbr'], at); assert.equal(g.index.count, d.parts[i].tris * 3, at); const n = g.attributes.position.count, { position: P, normal: N, color: C, pbr: B } = g.attributes;
    for (const a of Object.values(g.attributes)) { assert.ok(a.array instanceof Float32Array && a.itemSize === 3 && a.count === n, at + '：属性格式要和 Kit 一样，不然进不了合批'); assert.ok(a.array.every(Number.isFinite), at); } assert.ok(g.index.array.every((v) => v < n), at);
    for (let v = 0; v < n; v++) { assert.ok(Math.abs(Math.hypot(N.getX(v), N.getY(v), N.getZ(v)) - 1) < 1e-3, at + '：法线长度'); assert.ok(Math.max(Math.abs(P.getX(v)), Math.abs(P.getY(v)), Math.abs(P.getZ(v))) < long * (/Cast3$/.test(at) ? 3 : 2), at + '：有点飞出去了'); assert.ok(C.getX(v) >= 0 && C.getX(v) <= 1 && B.getX(v) > 0, at); }
    assert.ok(g.userData.shared, at + '：没标共用，离场会被释放');
  }); return geos;
}

test('没有的模型：返回 null，不报错，让调用的地方用初稿', () => { assert.equal(G.model('meiyou'), null); assert.equal(G.geoOf('meiyou'), null); assert.equal(G.geoOf('meiyou', 'lid'), null); assert.equal(G.into(new Kit(), 'meiyou'), false); assert.equal(G.has('meiyou'), false); G.warm(['meiyou']); });

test('小木盒走一遍：部件、挂点、共用、木纹、顶点色', () => {
  check(TINY, JSON.stringify(TINY).length); G.register(TINY); const a = G.model('tiny'), b = G.model('tiny');
  assert.deepEqual(Object.keys(a.nodes), ['body', 'lid']); assert.deepEqual(Object.keys(a.sockets), ['top']); assert.equal(a.geo, G.geoOf('tiny')); assert.equal(a.nodes.lid.geometry, b.nodes.lid.geometry); assert.notEqual(a.root, b.root); assert.equal(a.nodes.lid.material, toyMat);
  assert.deepEqual(a.nodes.lid.rotation.toArray().slice(0, 3), [0, 0, 0]); assert.equal(a.sockets.top.parent, a.nodes.lid); a.root.updateMatrixWorld(true); const w = a.sockets.top.matrixWorld.elements; assert.ok(Math.abs(w[12]) < 1e-3 && Math.abs(w[13] - 0.24) < 1e-3 && Math.abs(w[14]) < 1e-3, '挂点在盖子正中：Blender 的 -Y 是游戏的 +Z');
  a.nodes.lid.rotation.x = -1; a.root.updateMatrixWorld(true); assert.ok(a.sockets.top.matrixWorld.elements[13] > 0.26, '开盖时挂点跟着抬起来'); let gone = 0; a.geo.addEventListener('dispose', () => gone++); disposeTree(a.root); assert.equal(gone, 0, '离场不许释放共用的几何');
  const g = a.geo, P = g.attributes.position, B = g.attributes.pbr, C = g.attributes.color; let lo = 9, hi = 0; for (let i = 0; i < P.count; i++) if (B.getZ(i) < 0) { assert.equal(B.getZ(i), SURF.wood[2], '长边是左右向，木纹也该是'); if (P.getY(i) < 0.01) lo = Math.min(lo, C.getX(i)); if (P.getY(i) > 0.19) hi = Math.max(hi, C.getX(i)); } assert.ok(hi > lo * 2, '下深上浅的顶点色要留着');
});

test('整件并成一个：盖子停在原位，面数是各块之和，几何也只做一次', () => {
  G.register(TINY); const w = G.whole('tiny'); assert.equal(w, G.whole('tiny')); assert.ok(w.userData.shared); assert.equal(w.index.count / 3, TINY.tris); assert.ok(Math.abs(w.boundingBox.max.y - 0.24) < 1e-3 && Math.abs(w.boundingBox.max.z - w.boundingBox.min.z - 0.23) < 2e-3); assert.equal(G.whole('meiyou'), null); const k = new Kit(); assert.ok(G.into(k, 'tiny', { node: '*' })); assert.equal(k.tris, TINY.tris);
});

test('倒进 Kit：面数一样，转 90 度木纹跟着转，和别的零件并得到一起', () => {
  G.register(TINY); const g = G.geoOf('tiny'), k = new Kit(); assert.equal(G.into(k, 'tiny', { x: 5, ry: Math.PI / 2 }), true); const q = k.geometry(); assert.equal(q.index.count, g.index.count); q.computeBoundingBox(); assert.ok(Math.abs(q.boundingBox.max.z - 0.2) < 2e-3 && q.boundingBox.min.x > 4.7);
  const z = new Set(); for (let i = 0; i < q.attributes.pbr.count; i++) z.add(Math.floor(0.5 - q.attributes.pbr.getZ(i))); assert.ok(z.has(5) && !z.has(3), '木纹该转到前后向'); assert.equal(Object.keys(q.attributes).join(), Object.keys(cachedGeo('t', (c) => { G.into(c, 'tiny', { node: 'lid' }); }).attributes).join());
});

test(`每个模型都合约定（${FILES.length} 个）`, async (t) => {
  let sum = 0; for (const f of FILES) await t.test(f, async () => { const n = readFileSync(new URL(f, DIR)).length, d = (await import(new URL(f, DIR).href)).default; sum += n; assert.equal(d.id + '.js', f, '文件名和编号要一样'); check(d, n); G.register(d); assert.ok(G.model(d.id), f); if (process.env.LIST) console.log(`${d.id.padEnd(20)} ${String(d.tris).padStart(5)} / ${d.cap} 面  ${KB(n).padStart(8)}`); });
  assert.ok(sum <= SUM, `全部模型 ${(sum / 1048576).toFixed(2)} MB，上限 3.5 MB`); if (process.env.LIST) console.log(`一共 ${FILES.length} 个，${KB(sum)}`);
});

test('装进道具、街坊的定稿：摆法表里的每一块都还在，磨圆以后不超过一千五百面；小方和老秦拆得开', async () => {
  const { FITS, gpt, drawn } = await import('../src/art/kitGpt.js'), { half } = await import('../src/street/people/pair.js'), has = (f) => FILES.includes(f + '.js');
  if (['tool_loud', 'tool_limbs', 'tool_vanroof', 'tool_tramp', 'tool_wear', 'tool_vacuum', 'tool_jack', 'tool_twin', 'tool_trailer', 'tool_clothes'].every(has)) for (const n of FITS) { assert.ok(drawn(n), n + '：模型里没有这一块了'); const k = new Kit(); assert.equal(gpt(k, n), true, n); assert.ok(k.tris > 20 && k.tris <= 1500, `${n}：${k.tris} 面`); }
  if (has('folk_teller_guard')) for (const who of ['teller', 'guard']) { const { nodes } = half(who); assert.deepEqual(Object.keys(nodes).sort(), ['eyes', 'handR', 'head', 'torso'], who); for (const n of ['head', 'torso']) { const b = nodes[n].geometry.boundingBox, x = (b.min.x + b.max.x) / 2; assert.ok(Math.abs(x) < .12, `${who} 的 ${n} 歪到一边了：${x}`); } assert.ok(nodes.eyes.geometry.index.count / 3 >= 30, who + '：眼睛没拆出来'); }
});

test('公路道具两档的节点和转轴一致，尺寸按米，远景不超过表中上限的三分之一', async () => {
  // 宽高长按游戏坐标排。婚车只装饰原车，原点跟轿车走，尾罐拖在车后。
  const road = [
    ['x_icecream', 6000, [2.1,4.2,5.2], 'body cone axle0 axle1'], ['x_fire', 7000, [2.4,3.3,8.6], 'body ladder lamp axle0 axle1'],
    ['x_donut', 3500, [7.2,7.2,1.7], 'body'], ['x_carts', 500, [.62,1.05,1], 'body'], ['x_glass', 700, [4.6,2.4,.12], 'frame pane'], ['x_wedding', 1800, null, 'hood door cans'],
    ['r_box', 700, [1.5,1.5,1.5], 'body lid'], ['r_banana', 400, [.95,.35,.95], 'body'], ['r_pepper', 900, [.7,1.2,.7], 'body cap'],
    ['r_goose', 1200, [.5,1.25,1.1], 'body neck wingL wingR legL legR'], ['r_spring', 900, [1.3,1,1.3], 'base coil'], ['r_magnet', 600, [.45,1.5,1.6], 'body'],
  ];
  for (const [id, cap, size, names] of road) {
    let pivots;
    for (const key of [id, id + '_far']) {
      const d = (await import(new URL(key + '.js', DIR))).default; G.register(d);
      assert.ok(d.tris <= cap / (key === id ? 1 : 3), key); assert.ok(!d.decal, key);
      const { nodes } = G.model(key), { min, max } = G.whole(key).boundingBox;
      assert.deepEqual(Object.keys(nodes).sort(), names.split(' ').sort(), key);
      const at = names.split(' ').map(n => nodes[n].position.toArray()); if (pivots) assert.deepEqual(at, pivots, key); else pivots = at;
      if (size) {
        max.clone().sub(min).toArray().forEach((v, i) => assert.ok(Math.abs(v - size[i]) <= .03 * size[i], key));
        assert.ok(Math.abs(min.y) < .005 && Math.hypot(max.x + min.x, max.z + min.z) < .04, key);
      }
      if (nodes.axle0) assert.ok(nodes.axle0.position.z < 0 && nodes.axle1.position.z > 0, key);
      if (id === 'x_donut') {
        // 不只看圆周顶点，弦的中段也得留给车。
        const { index, attributes: { position: p } } = nodes.body.geometry;
        for (let i = 0; i < index.count; i++) {
          const a = index.getX(i), b = index.getX(i % 3 === 2 ? i - 2 : i + 1), x = p.getX(a), y = p.getY(a) - 3.6, dx = p.getX(b) - x, dy = p.getY(b) - p.getY(a);
          const t = Math.min(1, Math.max(0, -(x * dx + y * dy) / (dx * dx + dy * dy || 1))); assert.ok(Math.hypot(x + t * dx, y + t * dy) >= 1.85, key + ' 的孔径小于 3.7 米');
        }
      }
    }
  }
});

test('街上的小车和杂物分件一致，轮轴归位，近远两档的大小、三角数符合模型表', async () => {
  const props = [
    ['l_bike', 700, [.6,1.05,1.75], 'body wheelF wheelR'], ['l_moto', 1300, [.8,1.2,2.1], 'body wheelF wheelR'], ['l_pmoto', 1500, [.9,1.45,2.2], 'body wheelF wheelR lamp'],
    ['l_kick', 350, [.5,1.15,1.15], 'body'], ['l_board', 160, [.22,.14,.8], 'body'], ['l_chair', 1200, [.75,1.25,1.3], 'body wheelL wheelR'],
    ['l_pram', 500, [.55,1.05,.95], 'body'], ['l_boxes', 400, [.5,1.9,.5], 'body'], ['l_dog', 500, [.28,.6,.75], 'body head tail legs'],
    ['l_bot', 500, [.55,.95,.7], 'body flag'], ['l_bed', 700, [.95,1.1,2.1], 'body'], ['l_hotdog', 1100, [1,2.3,1.9], 'body wheels'],
  ];
  for (const [id, cap, size, names] of props) {
    let pivots, near;
    for (const key of [id, id + '_far']) {
      const d = (await import(new URL(key + '.js', DIR))).default; G.register(d);
      if (key === id) near = d.tris;
      assert.ok(d.tris <= (key === id ? cap : near / 3) && !d.decal, key);
      const { nodes } = G.model(key), { min, max } = G.whole(key).boundingBox;
      assert.deepEqual(Object.keys(nodes).sort(), names.split(' ').sort(), key);
      const at = names.split(' ').map(n => nodes[n].position.toArray()); if (pivots) assert.deepEqual(at, pivots, key); else pivots = at;
      max.clone().sub(min).toArray().forEach((v, i) => assert.ok(Math.abs(v - size[i]) <= .03 * size[i], key));
      assert.ok(Math.abs(min.y) < .005 && Math.hypot(max.x + min.x, max.z + min.z) < .04, key);
      if (nodes.wheelF) assert.ok(nodes.wheelF.position.z > 0 && nodes.wheelR.position.z < 0, key);
      if (nodes.wheelL) assert.ok(nodes.wheelL.position.x * nodes.wheelR.position.x < 0, key);
      for (const n of ['wheelF','wheelR','wheelL'].filter(n => nodes[n])) {
        const { min, max } = nodes[n].geometry.boundingBox;
        assert.ok(Math.hypot(min.y + max.y, min.z + max.z) < .01, key + ' ' + n);
      }
    }
  }
});

test('八位街坊每个动作独立取用，逐拍查脚底、身高、面数和整批文件大小', async () => {
  let bytes = 0;
  for (const id of WALKERS) for (const key of [id, id + '_far']) {
    const d = (await import(new URL(key + '.js', DIR))).default; G.register(d);
    const { nodes } = G.model(key), poses = 'walk0 walk1 walk2 walk3 idle jump ride sit' + (id === 'p_granny' ? ' raise stamp' : id === 'p_cop' ? ' cling' : '');
    assert.deepEqual(Object.keys(nodes).sort(), poses.split(' ').sort(), key); assert.ok(!d.decal, key);
    for (const name of poses.split(' ')) {
      const geo = G.geoOf(key, name), at = key + ' ' + name, { min, max } = geo.boundingBox;
      assert.equal(geo, nodes[name].geometry); assert.ok(geo.index.count / 3 <= (key === id ? 900 : 220), at);
      if (key !== id) assert.ok(geo.index.count * 3 <= G.geoOf(id, name).index.count, at);
      assert.equal(nodes[name].position.length(), 0, at); assert.ok(Math.abs(min.y) < .005, at);
      if (name === 'idle') assert.ok(Math.abs(max.y - (id === 'p_granny' ? 1.45 : id === 'p_kid' ? 1.15 : 1.7)) < .01, at);
    }
    const steps = [0,1,2,3].map(i => G.geoOf(key, 'walk' + i).attributes.position.array);
    for (let i = 0; i < steps.length; i++) for (let j = 0; j < i; j++) assert.notDeepEqual(steps[i], steps[j], key);
  }
  for (const f of FILES) if (/^[lp]_/.test(f)) bytes += readFileSync(new URL(f, DIR)).length;
  assert.ok(bytes <= 700 * 1024, KB(bytes));
});
test('岔路的两档模型同底同尺寸，逐件检查近景 2800 面、远景三分之一，近景合计 900 KB',async()=>{
  let bytes=0;
  for(const name of 'barn mill cow sun bale cat hen duck round crane mixer bundle stairs shop0 shop1 shop2 shop3 shop4 shop5'.split(' ')) {
    const key='w_'+name, load=async id=>(await import(new URL(id+'.js',DIR))).default;
    const d=await load(key), f=await load(key+'_far');
    assert.ok(d.tris<=2800 && f.tris*3<=d.tris,key);
    bytes+=readFileSync(new URL(key+'.js',DIR)).length;
    for(const a of [d,f]) {
      assert.ok(!a.decal,key);
      G.register(a); const {min,max}=G.whole(a.id).boundingBox;
      assert.ok(Math.abs(min.y)<.005 && Math.abs(max.x+min.x)<.01 && Math.abs(max.z+min.z)<.01,a.id);
      max.clone().sub(min).toArray().forEach((v,i)=>assert.ok(Math.abs(v-d.size[i])<.008,a.id));
    }
  }
  assert.ok(bytes<=900*1024);
});
