// 追踪显存里的几何：node --expose-gc tools/geo-trace.mjs [--n=12]，默认用模拟页面。四种装备和头版轮换。
// 用真浏览器加 --web，想看图再加 --shots。只量画面加 --frames（不挂调用栈）。用浏览器记得排队。
// 给整局机器人用：node tools/bot-all.mjs --sim=tools/geo-trace.mjs --dir=目录，每单多写一行 geo.jsonl。
// 只在诊断页给 three 的构造和首次上传记账。用弱引用，没发 dispose 就被回收的也留下一笔。
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cli, isMain, launch as web } from './drive.mjs';

function trace() {
  const define = Object.defineProperty, made = new WeakMap(), live = new Map(), keys = new WeakMap(), set = Map.prototype.set;
  Map.prototype.set = function (k, v) { if (v?.isBufferGeometry && typeof k === 'string') keys.set(v, { key: k, map: new WeakRef(this) }); return set.call(this, k, v); };
  const drop = ({ target: g }) => live.delete((g.isTexture ? 't' : 'g') + g.id);
  function upload(g) {
    const tex = g.isTexture, stack = made.get(g) || '', at = [...stack.matchAll(/\/src\/([\w/.~-]+\.js)(?:\?[^:]+)?:(\d+)/g)].map((m) => m[1] + ':' + m[2]);
    const src = at.filter((x) => !x.startsWith('art/kit.js')).slice(0, 3).join(' ') || at[0] || 'three';
    const bytes = tex ? 0 : [...Object.values(g.attributes), g.index].reduce((n, a) => n + ((a?.data || a)?.array?.byteLength || 0), 0);
    live.set((tex ? 't' : 'g') + g.id, { src, bytes, key: keys.get(g)?.key || g.name, shared: !!g.userData.shared, ref: new WeakRef(g) });
  }
  // three 在构造时写只读 id，WebGLGeometries 首次接手时才注册销毁回调。中间用来拼装的几何不算进显存。
  Object.defineProperty = function (g, k, d) {
    const out = define(g, k, d);
    if (k === 'id' && (g.isBufferGeometry || g.isTexture)) {
      made.set(g, new Error().stack); const add = g.addEventListener; // 只留文字，不让异常对象留住当时的场景
      g.addEventListener = function (name, f) {
        if (name === 'dispose' && /^(onGeometryDispose|onTextureDispose)$/.test(f.name)) { upload(this); add.call(this, name, drop); }
        return add.call(this, name, f);
      };
    }
    return out;
  };
  globalThis.__ledger = () => {
    const here = new Set(), groups = {};
    __vr.cur.scene.traverse((o) => { if (o.geometry) here.add(o.geometry); });
    for (const [id, x] of live) {
      const g = x.ref.deref(), q = keys.get(g), key = q?.key || x.key;
      const name = (id[0] === 't' ? '贴图' : !g ? '失联' : here.has(g) ? '在场' : q && q.map.deref()?.get(key) !== g ? '已出缓存' : x.shared ? '共享' : '场外') + ' ' + x.src;
      const a = groups[name] ||= { n: 0, bytes: 0, keys: [] }; a.n++; a.bytes += x.bytes; if (key && !a.keys.includes(key)) a.keys.push(key);
    }
    return groups;
  };
}

async function round(k) {
  const V = __vr, d = V.state.d, { GEAR } = await import('/src/data/gear.js'), { buy } = await import('/src/game/eco.js');
  V.ui.instant = true; V.ui.closeAll(); d.stat.runs = 40; d.stat.wins = 36; d.story.ch = 6; d.cash = 5e10;
  for (const id in d.gear) d.gear[id] = Math.min(GEAR[id].max, k * 3);
  for (const id in d.street.shops) d.street.shops[id] = k;
  d.relics.home = Object.fromEntries(['pot', 'parrot', 'cannon', 'chair', 'fish', 'wax'].slice(0, k * 2).map((r) => [r, 3]));
  d.street.plaza = Object.fromEntries(['lamp', 'chess', 'grill', 'line', 'lantern', 'candy'].slice(0, k * 2).map((r) => [r, { at: 0, on: 1 }]));
  if (!buy(d, 'gear:backpack').ok) throw Error('背包没买成');
  V.state._stats = null; V.state.touch(); await V.go('street', { mode: 'free' }); V.fast(1);
  const van = V.cur.town.van; await V.cur.cam.to('van', 0); van.seat('runner');
  // 无头快进时镜头还没跟上，副驾可能被裁掉。确认画过这一位才请他下车。
  let painted = false; van.root.traverse((m) => { if (m.isSkinnedMesh) { m.frustumCulled = false; m.onBeforeRender = () => { painted = true; }; } });
  __frame(1); van.seat(null); if (!painted) throw Error('没画到副驾');
  const place = ['corner', 'savings'][k % 2], o = { ch: 6, gear: 'save', seed: 5, tier: 1 };
  await V.debug.start({ place, ...o }); V.fast(4); const bank = __frame(1);
  await V.go('escape', { run: V.fakeRun(place, o) }); V.fast(2); const road = __frame(1);
  V.ui.closeAll(); await V.go('street', { mode: 'free' }); V.fast(1);
  const { shootNow } = await import('/src/street/press.js'), { HEADLINES } = await import('/src/data/headlines.js'), shot = ['clock', 'road', 'crew', 'relic'][k];
  const cv = shootNow(V.cur, { id: HEADLINES.find((e) => e.shot === shot).id, no: k + 1, v: {} });
  if (!cv.width) throw Error('头版没拍成');
  if (globalThis.__savePhoto) globalThis.__front = cv.toDataURL();
  return { bank, road, street: __frame(1) };
}

// 模拟器照样走 three 的上传和回收。假显卡没有真贴图和耗时，只看几何。
export const init = ';\n(' + trace + ')();';
export async function launch(o) {
  const { launch: sim } = await import('./sim/page.mjs'), g = await sim({ ...o, init: (o.init || '') + init }), evaluate = g.page.evaluate, dir = cli().dir;
  if (dir) g.page.evaluate = async (...args) => {
    const r = await evaluate(...args); if (r?.geo !== undefined) appendFileSync(dir + '/geo.jsonl', JSON.stringify(__ledger()) + '\n'); return r;
  };
  globalThis.__frame = () => { const E = __vr.engine, S = __vr.cur; E.render(S.scene, S.camera, .016); };
  globalThis.__memo = () => ({ geo: __vr.engine.renderer.info.memory.geometries });
  return g;
}

if (isMain(import.meta.url)) {
  const a = cli(), n = +a.n || 12, rows = [], hook = a.web ? readFileSync(new URL('./gl-hook.js', import.meta.url), 'utf8') + (a.frames ? '' : init) : '';
  const g = await (a.web ? web : launch)({ params: 'debug&fresh&q=low&noloop&mode=free&norender', w: 640, h: 360, init: hook });
  try {
    const cdp = await g.ctx?.newCDPSession(g.page); await cdp?.send('HeapProfiler.enable');
    for (let i = 0; i < n; i++) {
      const save = a.web && a.shots && i === n - 1;
      if (save) await g.page.evaluate(() => { globalThis.__savePhoto = true; });
      const f = await g.page.evaluate(round, i % 4);
      if (cdp) { await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage'); }
      else { await new Promise((r) => setImmediate(r)); globalThis.gc?.(); }
      const { m, groups } = await g.page.evaluate(() => ({ m: __memo(), groups: globalThis.__ledger?.() }));
      console.log(i + 1, '几何', m.geo, ...(a.web ? ['贴图', m.tex, ...Object.values(f).map((x) => x.tris + 'k/' + x.calls)] : []));
      if (groups) {
        rows.push(groups); const total = Object.entries(groups).reduce((s, [k, v]) => s + (k.startsWith('贴图') ? 0 : v.n), 0);
        if (total !== m.geo) throw Error('几何账没对上：' + total + '/' + m.geo);
      }
      if (save) {
        const dir = new URL('../../shots/', import.meta.url); mkdirSync(dir, { recursive: true });
        writeFileSync(new URL('press.png', dir), Buffer.from(await g.page.evaluate(() => __front.split(',')[1]), 'base64')); await g.shot('../shots/street.png');
      }
    }
    for (const key of [...new Set(rows.flatMap(Object.keys))].sort()) {
      const last = rows.at(-1)[key]; console.log(rows.map((r) => r[key]?.n || 0).join(' '), Math.round((last?.bytes || 0) / 1024) + 'KiB', key, last?.keys.join(',') || '');
    }
    if (g.errors.length) throw Error(g.errors.join('\n'));
  } finally { await g.close(); }
}
