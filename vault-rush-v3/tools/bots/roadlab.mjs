// 不开浏览器跑撤离：画面、声音、HUD 全换成空壳，路上的逻辑（车流、警车、路障、碰撞、插件以外的一切）原样跑。调数的时候用，一趟不到半秒。
//   const lab = await roadlab(root); lab.trip({ … }) 参数和 tools/bot-wind.mjs 的 trip 一样
//   trip 里给 save（一整份存档）就照存档备车、按存档里那张卡出发，路上的插件（下雨、招牌本事）也装上；不给就照 up 里的级数造一份，指定 extra.kit 时也装路上招牌
// 和浏览器里的区别：GPT 做的模型不加载（碰撞盒差几厘米）。定稿以前要用浏览器再量一遍。
import { registerHooks } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

/** 万能空壳：怎么取、怎么调都还是它；当数字用是 0 */
const nil = () => { const f = function () {}, p = new Proxy(f, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () {} : k === 'then' ? undefined : k === 'length' ? 0 : k in own ? own[k] : p), set: () => true, apply: () => p, construct: () => p, has: () => true }); const own = {}; return p; };
const STUB = {
  'escape/hud.js': `export class Hud { constructor() { this.el = null; this.mirror = null; } ${['sign', 'hush', 'ram', 'hurt', 'lose', 'near', 'setTip', 'end', 'dispose', 'update', 'labels', 'gain'].map((k) => k + '() {}').join(' ')} }`,
  'escape/mirror.js': 'export const MIRROR_LAYER = 5; export class Mirror { static show() {} constructor() { this.rt = null; } update() {} dispose() {} }',
  'escape/reflect.js': 'import * as THREE from "three"; export const REFLECT_LAYER = 6; export const mirrored = () => {}; export class RoadReflection { constructor() { this.cam = { layers: new THREE.Layers() }; } apply() {} cullWith() {} aim() {} dispose() {} }',
  'art/sky.js': `import * as THREE from 'three'; export const AIR = ''; export const bakeSky = () => {}; export const skyMesh = () => new THREE.Group(); export const skyDome = skyMesh;`,
  'core/envs.js': `import * as THREE from 'three'; export const makeEnv = () => new THREE.Texture(); export const remakeEnvs = () => new Map();`,
  'escape/backdrop.js': 'export const makeBackdrop = () => ({ meshes: [], update() {} });',
};
/** node 里没有 import.meta.glob：把路上的插件一个个写成 import（车顶绑东西的 big/、road/relic 只有画面，不要） */
const plugs = (src) => { const out = []; let k = 0; for (const d of ['road', 'night']) for (const f of readdirSync(resolve(src, 'escape/mods', d))) if (f !== 'relic.js') out.push([`./mods/${d}/${f}`, 'p' + k++]); return out.map(([p, n]) => `import * as ${n} from '${p}';\n`).join('') + `const __F = { ${out.map(([p, n]) => `'${p}': ${n}`).join(', ')} };\n`; };
let ready = null;
export async function roadlab(root) {
  if (ready) return ready; const src = resolve(root, 'src'), noop = nil();
  registerHooks({
    resolve(spec, ctx, next) { if (spec.endsWith('.css')) return { url: 'data:text/javascript,', shortCircuit: true, format: 'module' }; return next(spec, ctx); },
    load(url, ctx, next) { if (url.startsWith('file:')) { const f = fileURLToPath(url); if (f === resolve(src, 'escape/modlist.js')) return { format: 'module', shortCircuit: true, source: plugs(src) + readFileSync(f, 'utf8').replace(/import\.meta\.glob\([^)]*\)/, '__F') }; for (const k in STUB) if (f === resolve(src, k)) return { format: 'module', shortCircuit: true, source: STUB[k] }; } return next(url, ctx); },
  });
  const G = globalThis; G.document = noop; G.Node = class {}; G.Path2D ||= class {}; G.location = { search: '', href: 'http://node/' }; G.matchMedia = () => ({ matches: false, addEventListener() {} }); G.addEventListener ||= () => {}; G.requestAnimationFrame ||= () => 0; G.localStorage ||= { getItem: () => null, setItem() {}, removeItem() {} };
  Object.defineProperty(G, 'navigator', { value: { languages: ['zh'], language: 'zh', userAgent: 'node' }, configurable: true }); G.ResizeObserver ||= class { observe() {} unobserve() {} disconnect() {} };
  const at = (f) => import(pathToFileURL(resolve(src, f)).href), [{ EscapeScene }, { createRun }, { LOOT }, { Vector3 }, { fresh }, { GEAR }] = await Promise.all([at('escape/escape.js'), at('game/run.js'), at('data/loot.js'), import(pathToFileURL(resolve(root, 'node_modules/three/build/three.module.js')).href), at('game/fresh.js'), at('data/gear.js')]);
  const btn = () => ({ down: false, pressed: false, up: false }), P = ['corner', 'savings', 'jewel', 'central', 'museum', 'reserve'];
  const make = (d) => { // 引擎、输入、声音、界面、存档的替身
    const I = { move: { x: 0, y: 0 }, touch: false, b: { down: btn() }, _b: { action: btn(), throw: btn(), tool: btn(), run: btn() }, btn: (k) => I._b[k] || (I._b[k] = btn()), setLayout() {}, setLabel() {}, setRing() {}, setMood() {} };
    const engine = { tier: 0, cfg: { shadow: false }, env: null, w: 1280, h: 800, renderer: noop, onQuality: new Set(), shakeScale: 1, shake() {}, pulse() {}, project: (p, c, o = {}) => Object.assign(o, { x: 0, y: 0 }), camera: null, scene: null, kick: {}, hold: {}, bloom: {}, look: {} }, soft = (o) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : () => {}) }), audio = { play() {}, loop() {}, music() {}, stopLoops() {} }, ui = { banner() {}, toast() {}, float() {}, floatAt() {}, hud: { append() {} } };
    const game = { timeScale: 1, pause() {}, res: null, finishEscape(r) { game.res = r; } }; return { ctx: { engine: soft(engine), input: soft(I), audio: soft(audio), ui: soft(ui), game, state: { d, touch() {} }, debug: true }, I, game };
  };
  /** 一趟。开车的人还是 bots/road.js，量表还是 bots/gauge.js */
  await import('./core.js'); await import('./road.js'); await import('./gauge.js'); void Vector3;
  async function trip({ bank, wins, up, skill, seed, items = true, extra = {}, each = null, wrap = null, big = null, set = null, save = null }) {
    if (save) return saved({ save, skill, seed, items, extra, each, wrap, big, set });
    const d = fresh(), runs = wins + bank * 6, gear = Object.fromEntries(Object.entries(up).filter(([k]) => GEAR[k])); d.seen.escape = runs ? 1 : 0; d.stat.wins = d.stat.runs = runs; d.story.ch = bank + 1; Object.assign(d.gear, gear); for (let i = 0; i <= bank; i++) d.places[P[i]] = { runs: i < bank ? 6 : wins + (runs ? seed % 5 : 0), wins: i < bank ? 6 : wins, best: 0, jack: 0 };
    const { load = 0.7, stars, kit, ...o } = extra, bag = typeof kit === 'string' ? { items:kit.split(',') } : kit, run = createRun(d, { place: P[bank], seed }, { kit:bag, force: { ch: bank + 1, gear, kit:!!bag, ...o } }), cap = run.stats.vanSlots * load; let w = 0, i = 0; if (!bag) run.mods.escape = []; // 指定行装时连同招牌一起量
    while (w < cap && i < 900) { const type = i % 9 === 0 ? ['gold', 'coin'][(i / 9) % 2] : 'cash', t = LOOT[type]; run.cargo.push({ type, name: t.name, n: 1, value: Math.round(t.value * run.mult), slots: t.slots }); run.count[type] = (run.count[type] || 0) + 1; w += t.slots; i++; }
    run.stars = stars || run.stars0; run.loadRatio = w / run.stats.vanSlots; return drive(d, run, { skill, seed, items, each, wrap, big, set });
  }
  /** 照一份真存档出发：车、技能、道具、风声、天气都是存档里的；extra = { load, stars } */
  function saved({ save, skill, seed, items, extra, each, wrap, big, set }) {
    const d = structuredClone(save), { load = 0.95, stars } = extra, run = createRun(d, d.night.cards?.find((c) => c.kind === 'bank') || null); run.seed = seed * 7919 + 131;
    const cap = run.stats.vanSlots * load; let w = 0; for (let i = 0; w < cap && i < 900; i++) { const type = i % 5 === 0 ? 'gold' : i % 17 === 1 ? 'coin' : 'cash', t = LOOT[type]; run.cargo.push({ type, name: t.name, n: 1, value: Math.round(t.value * run.mult), slots: t.slots }); run.count[type] = (run.count[type] || 0) + 1; w += t.slots; }
    run.stars = stars || run.stars0; run.loadRatio = Math.min(1, w / run.stats.vanSlots); run.mods.escape = run.mods.escape.filter((id) => /^(road|night)\//.test(id) && id !== 'road/relic'); return drive(d, run, { skill, seed, items, each, wrap, big, set });
  }
  async function drive(d, run, { skill, seed, items, each, wrap, big, set }) {
    run.clear = 0.5; run.how = 'door'; if (big) run.big5 = big; if (set) Object.assign(run, set); const { ctx, I, game } = make(d), E = new EscapeScene(ctx); await E.enter({ run });
    const V = (globalThis.__vr = { cur: E, step: (h) => E.update(h * game.timeScale, h) }); wrap?.(V); // wrap：overlap.mjs 的 install 之类要包一层 step 的
    const g = __gauge(E), way = __bots.drivers.get('road'), body = new __bots.Body(E, { skill: skill === 'good' ? 'good' : 'normal', road: skill, items, seed: seed * 13 + 7 }), mem = {}, top = E.van.maxHp, dt = 1 / 30; let hurt = 0, hp = E.van.hp, n = 0; const drv = [{ ...way, mem }];
    for (; n < 150 * 30 && !game.res; n++) {
      const b = body.step(dt, drv); I.move.x = b.move.x; I.move.y = b.move.y; for (const k of ['action', 'throw', 'tool']) { const q = I._b[k], on = !!b[k]; q.pressed = on && !q.down; q.up = !on && q.down; q.down = on; }
      const k = game.timeScale; V.step(dt); if (!(isFinite(E.van.s) && isFinite(E.van.x))) throw new Error('车飞到无穷远了'); g.step(dt * k); if (E.van.hp < hp) hurt += hp - E.van.hp; hp = E.van.hp; each?.(E, n * dt);
    }
    return { ok: !!run.escaped, done: !!game.res, errors: [], T: +E.t.toFixed(1), end: E.plan.total, heat: +E.heat.toFixed(2), wind: run.wind?.lv ?? 0, hits: E.count.hits, hp: run.escaped ? run.armorLeft : 0, hurt: hurt / top, lost: run.lost / E.gross, nm: run.nearMiss, kills: E.police.kills, throws: E.count.throws, why: E.loseKind || '', scene: E.big?.name || '', ...g.report() };
  }
  return (ready = { trip });
}
