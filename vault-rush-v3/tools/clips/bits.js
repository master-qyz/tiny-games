// 复访、大活、离场、被抓的小戏，四个特殊地点的进场，买东西的演出，公路起步和终局
const MAXED = `async () => { const { GEAR } = await import('/src/data/gear.js'); return Object.fromEntries(Object.keys(GEAR).map((k) => [k, GEAR[k].max])); }`;
const PL = { round: 'casino', chip: 'casino', tip: 'mansion', wipe: 'mansion', belt: 'mint', stamp: 'mint', box: 'port', ring: 'port', map: 'corner', watch: 'corner', run: 'corner', still: 'corner', sit: 'corner', pop: 'corner' };
const bit = async ({ id, place, gear, maxed }) => {
  const V = __vr, { Bit } = await import('/src/heist/breakin/gags.js'), u = new URL(location.href); u.searchParams.set('intro', 'short'); u.searchParams.delete('bk'); history.replaceState(null, '', u); V.finishHeist = V.finishEscape = () => {};
  await V.debug.start({ place, gear: gear === 'max' ? await (0, eval)(`(${maxed})`)() : gear === '0' ? { backpack: 0 } : gear, ch: 6, seed: 5, first: false, ...((id === 'map' || id === 'watch') && { plan: { big: 'coin' }, ch: 1 }) }); const S = V.cur; S.bit?.dispose();
  if (id === 'run' || id === 'still' || id === 'sit' || id === 'pop') { if (S.phase === 'intro') { S.show.finish(true); V.fast(1.8); } if (id === 'run' || id === 'still') S.busted(S.guards.list[0]); else { const D = S.grid.van.door, P = S.player; P.pos.set(D.x, 0, D.z); P.ch.root.position.copy(P.pos); if (id === 'sit') S.van.load(S.take.make('safe', { kind: 'safe' })); for (let i = 0; i < 125 && S.van.ratio < .92; i++) S.van.load(S.take.make('cash', { kind: 'cash', n: 8 })); V.fast(.6); S.leave(); } S.bit?.dispose(); }
  S.bit = new Bit(S, id);
};
const special = async ({ place, mode, gear, maxed }) => { const u = new URL(location.href); u.searchParams.set('intro', mode); u.searchParams.delete('bk'); history.replaceState(null, '', u); await __vr.debug.start({ place, gear: gear === 'max' ? await (0, eval)(`(${maxed})`)() : gear === '0' ? { backpack: 0 } : gear, ch: 7, seed: 5, first: mode === '1' }); __vr.cur.bit?.dispose(); };
/** 买下一样：进车库、买、看试穿 */
const hub = async ({ id, lv }) => {
  const V = __vr, { dress } = await import('/tools/pages/street.js'), { GEAR } = await import('/src/data/gear.js'), { won } = await import('/tools/pages/home.js'); await globalThis.__off?.(); globalThis.__off = await dress((d) => { won(true)(d); d.story.finale.act = 0; d.cash = 9e9; d.seen.bag = d.seen.smog = 99; for (const k in GEAR) d.gear[k] = Math.min(GEAR[k].max, 4); d.gear[id] = lv - 1; return d; });
  const S = V.cur; S.runner.skipAll(); S._unlock(); S._mode('free'); S.open(GEAR[id].group === 'van' ? 'van' : 'gear', { id }); for (let j = 0; j < 400 && !S.indoor; j++) { V.step(.033); await new Promise((ok) => setTimeout(ok, 20)); } S.hud.look(id); S.hud.reveal(id); V.fast(1.4); const r = S.hud.buy('gear:' + id); if (!r.ok) throw Error(JSON.stringify(r));
};
const buys = [['backpack', 1], ['backpack', 5], ['gloves', 1], ['gloves', 5], ['exo', 1], ['shoes', 1], ['jammer', 1], ['flash', 1], ['vest', 1], ['vest', 5], ['cargo', 1], ['cargo', 5], ['tires', 5], ['engine', 5], ['armor', 5], ['nitro', 3]];
/** win：终局一路喷氮气，拍冲过去的那种结局；不然就是差一点。警车围不住，免得半路就输了、后面全是停住的画面 */
const road = async ({ place, back, plan, gear, maxed, win }) => {
  const V = __vr; V.finishHeist = V.finishEscape = () => {}; const full = await (0, eval)(`(${maxed})`)(); await V.go('escape', { run: V.fakeRun(place, { ch: 7, gear: gear === '0' ? {} : full, seed: 5, tier: 1, ...(plan && { plan }) }) });
  globalThis.__drive = () => { const c = V.cur, v = c.van; if (!v) return; v.hp = v.maxHp; c.police.bust = 0; const o = c.track.at(v.s); V.input.bot = { move: { x: Math.max(-1, Math.min(1, -v.x * .3 - (o.k * v.v * v.v * .2) / 11)), y: 0 } }; if (win && c.fin.on) v.nitro = v.boostMin = 1; };
  if (back) { const T = V.cur.fin.trig - back; V.fast(160, () => { __drive(); return V.cur.van.s > T; }); }
};
export default [
  ...Object.entries(PL).map(([id, place]) => ({ id: 'bit.' + id, secs: 3, every: .15, start: bit, arg: { id, place, maxed: MAXED }, done: () => !__vr.cur.bit })),
  ...['casino', 'mansion', 'mint', 'port'].flatMap((place) => [{ id: `special.${place}.l`, secs: 10, every: .3, start: special, arg: { place, mode: '1', maxed: MAXED }, done: () => __vr.cur.phase !== 'intro' }, { id: `special.${place}.s`, secs: 4, every: .2, start: special, arg: { place, mode: 'short', maxed: MAXED }, done: () => __vr.cur.phase !== 'intro' }]),
  ...buys.map(([id, lv]) => ({ id: `hub.${id}.${lv}`, secs: 3.2, every: .2, start: hub, arg: { id, lv } })),
  { id: 'road.start', secs: 5, every: .25, start: road, arg: { place: 'corner', maxed: MAXED }, tick: () => __drive() },
  ...[['garage', 'corner'], ['train', 'savings'], ['bridge', 'central'], ['home', 'zero', { act: 3 }]].map(([n, place, plan]) => ({ id: 'road.' + n, secs: 14, every: .4, start: road, arg: { place, plan, back: 20, maxed: MAXED }, tick: () => __drive() })),
  ...[['garage', 'corner'], ['train', 'savings'], ['bridge', 'central']].map(([n, place]) => ({ id: `road.${n}.win`, secs: 14, every: .4, start: road, arg: { place, back: 20, maxed: MAXED, win: true }, tick: () => __drive() })),
];
