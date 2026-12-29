// 老街对外的口子。api 是 F（开场、装真货、回家、灯会）、E（摆设）、机器人用的那一份；stage() 给整段的大演出：借街、压灯、摆成好多年前的样子，演完还回去。
import { L } from '../../i18n.js';
import { SHOPS, PLAZA, SHOP_IDS } from '../../data/street.js';
import { SHOTS } from '../../data/town.js';
import { fix, saveKit } from '../../game/kit.js';
import { offers } from '../../game/street.js';
import { canBuy } from '../../game/eco.js';
import { GEAR_IDS } from '../../data/gear.js';
import { Folk } from '../people/folk.js';
import { planOf } from '../town.js';
import { frame } from './photo.js';
import { play as combine } from './combine.js';

/** 好多年前的样子：五家店开得正旺，其余亮着灯，广场上什么都有。只是一份计划，不碰存档 */
const FULL = ['noodle', 'tea', 'barber', 'grocer', 'laundry'];
export const PAST = { shops: Object.fromEntries(SHOP_IDS.map((id) => [id, { lv: FULL.includes(id) ? 2 : 1, wreck: false, step: false }])), plaza: { lamp: { at: 1, wreck: false }, grill: { at: 0, wreck: false }, line: { at: 0, wreck: false } }, tier: 3 };

/**
 * 借街。clear 先挪开会挡路的大件。→ { scene camera cam spots folk van sound setLit setTier lock past done }
 *   past(true) 摆成老照片里的样子（pre 里先搭好的直接换上），past(false) 换回真存档的样子；done(next) 全部还原，再去干 next
 */
export function stage(S, { clear = false } = {}) {
  const { town, light, folk, cam } = S; let old = false; if (clear) town.clearWay();
  const T = {
    scene: S.street, camera: S.lens, cam, folk, light, town, van: town.van, sound: S.audio, spots: (id) => town.spot(id), setLit: (id, k) => light.setLit(id, k), setTier: (n, secs) => town.setTier(n, secs), lock: (on) => (on ? S._lock() : S._unlock()),
    past(on) {
      if (on === old) return; old = on; const real = planOf(S.live); if (!on) { town.sync(real); light.enter(real.tier); S.fx.n = 0; return; }
      town.sync({ ...real, ...PAST, tier: PAST.tier, war: false, lamps: false, home: {}, tower: 0, cat: { kind: 'gold', parts: [], fake: false } }); light.enter(PAST.tier); if (town.plinth.box) town.plinth.box.root.visible = false; // 纸箱猫是后来的事
    },
    done(next) { T.past(false); if (clear) town.clearWay(false); cam.home(0); next?.(); },
  }; return T;
}

/** 给别的包和机器人用的口子（game.scenes.street.api） */
export const api = (S) => ({
  stage: (o) => stage(S, o), spot: (id) => S.town.spot(id), path: () => S.town.path(), setLit: (id, k) => S.light.setLit(id, k), light: { along: (u) => S.light.along(u), setTier: (n, secs) => S.town.setTier(n, secs) }, photo: { frame: (o) => frame(S, o) }, festival: () => S.replay('festival'),
  plinth: { set: (n) => S.town.plinth.set(n), setCat: (k, n) => S.town.plinth.setCat(k, n), paw: (t) => S.town.plinth.paw(t), winch: (u) => S.town.plinth.winch(u) }, tower: { set: (n, now) => S.town.tower.set(n, now), flicker: (i) => S.town.tower.flicker(i) },
  folk: { find: (id) => S.folk.find(id), crowd: (act, o) => S.folk.crowd(act, o), say: (id, zh, en, secs) => S.talk.say(id, zh, en, secs), bring: (ids, to, o) => S.folk.bring(ids, to, o), make: (id, o) => Folk.make(id, o) },
  runner: { push: (...s) => S.runner.push(...s), play: (s) => S.runner.play(s), skip: () => S.runner.skip(), skipAll: () => S.runner.skipAll(), get busy() { return !!S.runner?.busy; } }, combine: { play: (kind, o) => combine(S.runner, kind, o) },
  cam: { play: (shots) => S.cam.play(shots), to: (shot, secs) => S.cam.to(shot, secs), SHOTS }, town: { swap: (id, lv, o) => S.town.swap(id, lv, o), commit: (id, o) => S.town.commit(id, o) }, board: (o) => { S.doors = { ...S.doors, ...o }; },

  // ---------- 机器人、手柄 ----------
  /** 现在在干什么 */
  get mode() { return S.mode; }, get page() { return S.page; }, get busy() { return !!S.runner?.busy; }, get show() { return S.runner?.id || null; }, snap: () => S.snap,
  nodes: () => S.nodes?.() || [],
  /** 眼下能花钱的：[{ kind, id, key, name, cost, ok, why }] */
  list() { const { d } = S.state, gear = GEAR_IDS.map((id) => ({ kind: 'gear', id })), all = [...gear, ...offers(d).map(({ kind, id }) => ({ kind, id }))]; return all.map(({ kind, id }) => { const key = `${kind}:${id}`, r = canBuy(d, key); return { kind, id, key, name: (SHOPS[id] || PLAZA[id])?.name || id, cost: r.cost, ok: r.ok, why: r.why }; }).filter((x) => x.why !== 'max' && x.why !== 'soon'); },
  buy: (kind, id, at) => (String(kind).includes(':') ? S.buy(...String(kind).split(':'), typeof id === 'number' ? id : at) : S.buy(kind, id, at)),
  cards: () => S.state.d.night.cards || [],
  pick(i = 0, { take = false } = {}) { S.pick = i; S.take = take; },
  setKit(kit) { const { d } = S.state; saveKit(d, fix(d, { ...d.kit.sets[d.kit.cur], ...kit })); S.state.touch(); return d.kit.sets[d.kit.cur]; },
  open: (name, o) => S.open(name, o), close: () => S.close(),
  go() { const c = S.state.d.night.cards; return S.state.d.stat.runs && c?.length ? S.depart(c[Math.min(S.pick, c.length - 1)], { take: !!S.take }) : S.depart(null); },
  skip() { S.runner.skipAll(); if (S.mode === 'home') S._free(); return S.mode; },
  label: L('老街', 'Old Street'),
});
