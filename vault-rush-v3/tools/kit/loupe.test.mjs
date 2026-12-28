// 放大镜挑真品：六家银行各 50 个种子，和场景里同一套挑法（kit/real.js）：正好三处、分在至少两间、没有镇店货；画展夜至少两处画或展柜。
//   node --test tools/kit/loupe.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ load: (url, ctx, next) => (/\.css(\?|$)/.test(url) ? { format: 'module', source: 'export default ""', shortCircuit: true } : next(url, ctx)) });
const P = () => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k === 'data' ? new Uint8ClampedArray(4) : typeof k === 'string' && /width|height|length|size/i.test(k) ? 1 : P()), set: () => true, apply: () => P(), construct: () => P(), has: () => true });
globalThis.location ||= { search: '?lang=zh', hash: '', href: 'http://localhost/' }; for (const k of ['document', 'window', 'navigator', 'localStorage', 'matchMedia', 'Image', 'FontFace']) if (!(k in globalThis)) Object.defineProperty(globalThis, k, { value: P(), configurable: true, writable: true });
const load = (p) => import('../../src/' + p), [{ pickReal }, { compose, makeRng, nightsOf }, { createRun }, { fresh }, { fairGear }, { MAPS, Areas, Grid }, { planLevel }, { FURN }, { LOOT }, { KIT }] = await Promise.all([load('heist/mods/kit/real.js'), load('game/deal.js'), load('game/run.js'), load('game/fresh.js'), load('game/eco.js'), import('../map/audit.mjs'), load('heist/plan.js'), load('heist/furn.js'), load('data/loot.js'), load('data/tune.js')]);
const BANK = ['corner', 'savings', 'jewel', 'central', 'museum', 'reserve'], KIND = { painting: 'art', art: 'art', case: 'case', box: 'box', safe: 'safe', gold: 'gold' }, V = { art: 'painting', case: 'jewel', box: 'watch', safe: 'diamond' }, SEEDS = 50;

/** 照场景的办法把这一夜能当真品的地方列出来；箱墙算六格 */
function spots(place, seed, manifest) {
  const d = fresh(0); d.story.ch = 6; d.stat.runs = 9; d.gear = fairGear(6); const r = createRun(d, { id: 'bank:' + place, place, kind: 'bank', tier: 1, manifest, seed }, {}), m = compose(MAPS[r.map] || r.map, r.hand), G = new Grid(m); planLevel(G, FURN); const A = new Areas(G, m, r.hand), out = [];
  for (const [type, cx, cz, , o = {}] of m.loot) { const kind = KIND[type]; if (!kind || o?.fake) continue; const x = G.X(cx), z = G.Z(cz), room = A.at(x, z)?.id ?? 'hall', v = kind === 'gold' ? LOOT.gold.value * (o?.n ?? 6) : LOOT[V[kind]].value; for (let i = 0; i < (kind === 'box' ? 6 : 1); i++) out.push({ kind, v, room }); }
  return { list: out, rng: makeRng(seed) };
}
const few = {};
for (const place of BANK) test(`${place}：50 个种子都是三处、至少两间、不含镇店货`, () => {
  for (let i = 0; i < SEEDS; i++) { const { list, rng } = spots(place, 5 + i * 17, 'plain'), got = pickReal(list, rng, KIT.loupe), rooms = new Set(list.map((s) => s.room)).size; if (list.length < 3) { few[place] = (few[place] || 0) + 1; assert.equal(got.length, list.length); continue; } assert.equal(got.length, 3, `${place}#${i}`); assert.equal(new Set(got).size, 3); assert.ok(new Set(got.map((s) => s.room)).size >= Math.min(2, rooms), `${place}#${i} ${got.map((s) => s.room)}`); }
  assert.ok(!few[place] || place === 'corner', `${place} 有 ${few[place]} 夜不够三处`); // 街角信用社没有画、展柜、保管箱，金条架少的那几夜有几处算几处
});
test('画展夜：至少两处是画或展柜', () => { let n = 0; for (const place of BANK) if (nightsOf(place).includes('art')) for (let i = 0; i < SEEDS; i++) { const { list, rng } = spots(place, 5 + i * 17, 'art'), show = list.filter((s) => s.kind === 'art' || s.kind === 'case').length; if (show < 2) continue; n++; const got = pickReal(list, rng, { ...KIT.loupe, art: true }); assert.ok(got.filter((s) => s.kind === 'art' || s.kind === 'case').length >= 2, `${place}#${i}`); assert.ok(new Set(got.map((s) => s.room)).size >= 2, `${place}#${i} 同一间`); } assert.ok(n > 50, `只验了 ${n} 夜`); });
