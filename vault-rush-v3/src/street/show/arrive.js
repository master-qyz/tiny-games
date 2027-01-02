import { jumpOut } from './boarding.js';
// 回街：车从马路右边甩进来停好，然后把 street.show 里攒的一条条演掉。不用玩家多点一下，1.2 秒起随时能去挑下一单。
// 默认导出 arrive(home) → 开头那一段；playlist(home, more) → 整串演出，直接 runner.push；rewind(save) → 倒回“还没揭幕”的存档，搭街、排人用它
import * as THREE from 'three';
import { clamp, easeInOut, easeOutCubic, lerp, wrapAngle } from '../../core/util.js';
import { PLAZA, RELICS, SHOPS } from '../../data/street.js';
import { BIGJOBS } from '../../data/bigjobs.js';
import { FIXED, PHASES, SHOP_AT, SHOTS } from '../../data/town.js';
import { STAND as POST } from '../../data/tune/neighbours.js';
import { STREET } from '../../data/tune/street.js';
import { sites } from '../../game/progress.js';
import { planOf } from '../town.js';
import { paperCat } from '../../art/goldcat.js';
import { relicGeo } from '../../art/relics.js';
import { toyMat } from '../../art/materials.js';
import unveil, { advance, clone, fits, lightUp, plazaShot, put, unveilAll } from './unveil.js';

import combine from './combine.js';

/** 街上该先摆成什么样：真存档减去 street.show 里还没演的那些。演一条 advance 一条，全演完就和真存档一样 */
export function rewind(save) {
  const d = clone(save), s = d.street; for (const it of [...save.street.show].reverse()) {
    if (it.k === 'opening') delete d.relics.home[SHOPS[it.id].relic]; else if (it.k === 'shop') { s.shops[it.id] = it.from; if (it.id !== 'noodle' || it.from) if (it.from < 2) s.build.push({ k: 'shop', id: it.id, to: Math.min(2, it.to), on: 0 }); } else if (it.k === 'plaza') { if (PLAZA[it.id]?.price) s.build.push({ k: 'plaza', id: it.id, at: it.at, on: 0 }); delete s.plaza[it.id]; }
    else if (it.k === 'relic') delete d.relics.home[it.id]; else if (it.k === 'box') d.stat.runs = 0; else if (it.k === 'part') { delete d.story.got[it.id]; d.story.staff = d.story.staff.filter((w) => w !== BIGJOBS[it.id].staff); } else if (it.k === 'fake') { d.story.seen = { ...d.story.seen }; delete d.story.seen.fakecat; } /* 假金猫还没搬下车：石阶角上先别摆出来 */ else if (it.k === 'lamp') { d.lamps = { ...d.lamps }; delete d.lamps[it.id]; }
  }
  s.tier = Math.min(s.tier, d.story.ended ? 5 : PHASES.filter((p) => p.id < 5 && p.from <= sites(d)).at(-1).id); return d;
}

// ---------------------------------------------------------------- 车
export const PARK = FIXED.van.at;
/** 车位的镜头：从左边斜着看，牌坊柱子和路牌都在车右边，不挡车 */
export const VAN = { yaw: .32, pitch: .2, fov: 30, look: [-4.3, 1.5, 7.3], w: 10, h: 5.6, tall: { fov: 42, w: 6, h: 5 } };
const P0 = [15, 12.9, -Math.PI / 2], MID = [-3.5, 13.4];
/** 甩尾进位：u 0..1 → 写进 van.root */
function drift(root, u) { const k = easeOutCubic(clamp(u, 0, 1)), a = (1 - k) * (1 - k), b = 2 * k * (1 - k), c = k * k; root.position.set(a * P0[0] + b * MID[0] + c * PARK[0], 0, a * P0[1] + b * MID[1] + c * PARK[1]); const t = easeInOut(clamp((k - .52) / .48, 0, 1)); root.rotation.y = P0[2] + wrapAngle(PARK[2] - P0[2]) * t; }
export function park(x) { const v = x.van; if (!v) return; v.root.position.set(PARK[0], 0, PARK[1]); v.root.rotation.set(0, PARK[2], 0); v.root.scale.setScalar(1); v.root.visible = true; v.hop = 0; v.seat?.(null); v.animate?.(.016, {}); }
const load = (snap) => clamp((snap?.pieces || 0) / 14, 0, 1);

export default function arrive(home) {
  const { snap = {} } = home || {}, busted = !!(snap?.busted || snap?.roadBust), relic = home?.relic?.id; let S = {};
  return {
    id: 'arrive', pri: 0, secs: 2.2,
    async run(x) {
      const v = x.van; x.cam?.to(VAN, .01); x.folk.duck('player'); S.aside = [];
      for (const id of ['bear','rabbit','driver']) { const p = x.folk.find(id); if (!p || Math.hypot(p.x - PARK[0],p.z - PARK[1]) > 4.6) continue; S.aside.push(id); x.folk.place(p,-7 + S.aside.length * 1.2,4,Math.PI / 6); p.act('wave',2); }
      const me = x.folk.find('player'); if (me) me.s = .01; if (!v) return void (await x.wait(.4)); v.doors.open(0); v.setLoad?.(load(snap)); v.root.visible = true;
      if (relic) { S.r = new THREE.Mesh(relicGeo(relic), toyMat); S.r.castShadow = true; v.roofLoad?.(S.r); }
      if (busted) { // 被抓过：没有引擎声，街坊顶着车头倒推回来
        const back = ['sun', 'chen', 'bean', 'wang'].map((id) => x.folk.find(id)).filter(Boolean).slice(0, 2); x.audio?.play('scrape', { vol: .6, rate: .7 }); x.folk.near(back.map((p) => p.id)); for (const p of back) { x.folk.wield(p.id, null); x.folk.place(p, PARK[0], PARK[1]); p.act('shove', 2.2); }
        await x.tween(1.5, (k) => { v.root.position.set(lerp(PARK[0] - 5.4 * Math.sin(PARK[2]) + 3, PARK[0], k), 0, lerp(PARK[1] + 5.2, PARK[1], k)); v.root.rotation.y = PARK[2] + (1 - k) * .5; const yaw = v.root.rotation.y; back.forEach((p, i) => { const s = i ? .55 : -.55, reach = 2.95 + (p.spec.frame ? POST.push : 0); p.x = v.root.position.x + Math.sin(yaw) * reach + Math.cos(yaw) * s; p.z = v.root.position.z + Math.cos(yaw) * reach - Math.sin(yaw) * s; p.yaw = yaw + Math.PI; }); S.sp = 1.4 * (1 - k); }, null); x.audio?.play('landcar', { vol: .4 });
      } else {
        x.audio?.play('engineStart', { vol: .5 }); let sq = false; await x.tween(1.25, (k) => { drift(v.root, k); S.sp = 13 * (1 - k); v.hop = 0; if (!sq && k > .4) { sq = true; x.audio?.play('screech', { vol: .6 }); } if (k > .42 && k < .8) x.fx?.emit('dust', { x: v.root.position.x - Math.sin(v.root.rotation.y) * 1.8, y: .15, z: v.root.position.z - Math.cos(v.root.rotation.y) * 1.8 }, 1, { speed: 1.2, up: .8, size: .7 }); }, null);
        x.audio?.play('landcar', { vol: .5 });
      }
      x.ui?.ready?.(); S.sp = 0; x.tween(.45, (k) => { v.hop = -Math.sin(k * Math.PI) * .09 * (1 - k * .5); }, null).catch(() => {}); x.tween(.3, (k) => v.doors.open(k * 1.05)).catch(() => {}); x.audio?.play('unlock', { vol: .3 }); await x.wait(.31); await x.tween(.42, k => jumpOut(x.folk,me,v,k), null); x.ui?.ticket?.(snap); if (snap?.rich >= STREET.richBig && x.town.chunks.get('grocer')?.lv === 3) { x.audio?.play('partycannon'); x.fx?.emit('confetti', { x: -7.6, y: 6.4, z: 0 }, 90, { speed: 4, up: 7 }); }
    },
    frame(dt, x) { x.van?.animate?.(dt, { speed: S.sp || 0, steer: (S.sp || 0) > 3 ? .5 : 0, brake: (S.sp || 0) < 6 }); },
    settle(x) { x.ui?.ready?.(); if (x.skipped) x.ui?.ticket?.(snap); park(x); x.van?.doors?.open(1.05); x.van?.setLoad?.(load(snap)); if (relic && x.live.relics.home[relic]) x.van?.roofLoad?.(null); if (S.aside) x.folk.settle(S.aside,!x.skipped); S = {}; const p = x.folk.find('player'); if (p) { p.ride = null; p.hush = 0; if (x.skipped) x.folk.settle(['player']); else p.home(); } if (busted) x.folk.settle(['sun', 'chen', 'bean', 'wang'], !x.skipped); },
  };
}

// ---------------------------------------------------------------- 老物件归位、纸箱猫、换档
/** 老物件从车顶飞到自己家：店没修好就先搁门口盖着，修好了的等下一段揭幕 */
export function bringHome(id, { pri = 50 } = {}) {
  const R = RELICS[id], where = R.home, item = { k: 'relic', id }; let S = {};
  return {
    id: 'relic:' + id, pri, secs: 2, items: [item],
    async run(x) {
      const at = where === 'plaza' ? x.town.spot(id) : { x: SHOP_AT[where].step[0], z: SHOP_AT[where].step[1] }, m = (S.m = new THREE.Mesh(relicGeo(id), toyMat)); m.castShadow = true; x.scene.add(m); const v = x.van?.root.position || { x: PARK[0], z: PARK[1] }; x.van?.roofLoad?.(null); x.cam?.to(where === 'plaza' ? plazaShot(x, id, 9, 6.6) : SHOTS[where], .7); x.audio?.play('whoosh');
      const who = where === 'plaza' ? null : x.folk.find(SHOP_AT[where].who); who?.look(at); await x.tween(1.05, (k) => { m.position.set(lerp(v.x, at.x, k), 2.4 * (1 - k) + Math.sin(k * Math.PI) * 3.4, lerp(v.z, at.z, k)); m.rotation.y = k * 6.28; }, null);
      x.audio?.play('land'); x.fx?.emit('dust', { x: at.x, y: .1, z: at.z }, 14, { speed: 2.6, up: .9, size: .6 }); x.fx?.emit('star', { x: at.x, y: 1.4, z: at.z }, 10, { speed: 2.4, up: 2.6 }); who?.act('proud', 1.4); x.folk.crowd('clap', { where: [at.x, at.z], radius: 8, secs: 1.3 }); x.audio?.play('clap', { vol: .7 }); await x.tween(.3, (k) => { const q = Math.sin(k * Math.PI) * .16; m.scale.set(1 + q, 1 - q, 1 + q); }); await x.wait(.6);
    },
    settle(x) { S.m?.removeFromParent(); S = {}; x.van?.roofLoad?.(null); advance(x.live, item, x.save()); if (where !== 'plaza' && !x.save().street.show.some((q) => q.k === 'opening' && q.id === where)) put(x, where); x.town.corner?.({ home: x.live.relics.home }); },
    calm(x) { x.audio?.play('land'); },
  };
}
/** 第一单回来：小豆抱着纸箱猫跑过来放上基座，退两步 */
export function boxCat({ pri = 21 } = {}) {
  const item = { k: 'box' }; let S = {};
  return {
    id: 'box', pri, secs: 3, items: [item],
    async run(x) {
      const b = x.folk.find('bean'), P = x.town.plinth, c = (S.c = paperCat(0)); if (!b) return; c.root.scale.setScalar(.34); x.cam?.to('plinth', .5); x.folk.near(['bean', 'player']); x.folk.place(b, 4.5, 5.6, -2.6); b.carry(c.root, { up: .02, out: .06 }); await x.on(b.walk([2.75, 3.35], { speed: 4.6, act: 'hold', yaw: Math.PI }), 1.4);
      b.carry(null); x.scene.add(c.root); x.audio?.play('whoosh', { vol: .5 }); b.act('throw', .6); const [cx, cz] = FIXED.cat.at; await x.tween(.55, (k) => { c.root.position.set(lerp(2.75, cx, k), lerp(.9, 1.62, k) + Math.sin(k * Math.PI) * 1.5, lerp(3.2, cz + .1, k)); c.root.scale.setScalar(lerp(.34, 1, k)); c.root.rotation.y = .06; }, null);
      c.root.removeFromParent(); c.dispose?.(); S.c = null; advance(x.live, item, x.save()); const p = planOf(x.live); P.setCat(p.cat.kind, p.cat.parts); x.audio?.play('popup'); x.audio?.play('catbell', { vol: .4, delay: .1 }); x.fx?.emit('dust', { x: cx, y: 1.7, z: cz + 1 }, 10, { speed: 2, up: .7, size: .5 }); const r = P.cat?.root; if (r) x.tween(.4, (k) => { const q = Math.sin(k * Math.PI * 1.5) * .12 * (1 - k); r.scale.set(1 + q, 1 - q, 1 + q); }).catch(() => {});
      b.walk([2.75, 4.5], { speed: 1.6, yaw: Math.PI }); x.talk?.line('box', null, 1.7); await x.wait(.85);
    },
    settle(x) { if (S.c) { S.c.root.removeFromParent(); S.c.dispose?.(); } S = {}; advance(x.live, item, x.save()); const p = planOf(x.live), P = x.town.plinth; if (P.kind !== p.cat.kind) P.setCat(p.cat.kind, p.cat.parts); P.cat?.root.scale.setScalar(1); if (x.town.plan) x.town.plan.cat = p.cat; x.folk.settle(['bean'], !x.skipped); },
    calm(x) { x.talk?.line('box', null, 1.2); },
  };
}
/** 整条街亮一档 */
export function tierUp(n, { pri = 80 } = {}) {
  return {
    id: 'tier', pri, secs: 3, items: [],
    async run(x) { x.cam?.to('over', .8); await x.wait(.5); x.audio?.play('starup'); const p = x.town.setTier(n, 2); x.folk.crowd('cheer', { secs: 2 }); await x.on(p, 2.6); },
    settle(x) { x.live.street.tier = n; if (x.town.plan.tier !== n) x.town.sync(planOf(x.live)); if (x.light?.fade) x.light.fade.done(); else if (x.light && x.light.tier !== n) x.light.enter(n); }, // 渐变走到一半：让它自己收尾，地面趁这时候换
  };
}
/** 收场：镜头退回总览，新来的人各就各位。到这里街上和真存档一模一样 */
export function tidy({ pri = 99, both = false } = {}) {
  let left = null;
  return {
    id: 'tidy', pri, secs: .7, items: [],
    async run(x) { x.cam?.to('over', .6); left = x.folk.cast(x.save(), { live: true, both }); for (;;) { const q = left.next(); if (q.done) break; await x.wait(0); } left = null; x.folk.salute(1.8); await x.at(.6); },
    settle(x) { Object.assign(x.live, clone(x.save())); if (left || x.skipped) { for (const _ of x.folk.cast(x.save(), { live: false, both })) void _; left = null; } const plan = planOf(x.save()); if (!fits(x.town, plan)) x.town.sync(plan); x.town.corner?.({ both }); if (x.light && x.light.tier !== plan.tier) x.light.enter(plan.tier); x.light?.focus?.(null); if (!x.cam?.over) x.cam?.to('over', 0); x.folk.focus(0, 0, true); x.ui?.done?.(); },
  };
}

/**
 * 把上一单带回来的排成一串。home 是 game/street.js 的 homecoming(d, snap)；more 是别的包那几段（SHOWS：install 装真货、news 头版、reacts 街坊反应…，各是一个造演出的函数，收 home）
 * 先后：停车 →（小票）→ 头版 → 揭幕（最多单独演两场，再多合成一个大景）→ 投一袋 → 纸箱猫 → 反应 → 老物件归位 → 装真货 → 拼装 → 换档 → 收场。第一单、拍新店的那期头版要等揭完幕，排在反应后面（show/news.js 自己定 pri）
 */
export function playlist(home, more = {}) {
  const U = home.unveils || [], out = [arrive(home)], relic = home.relic?.id, late = relic ? U.filter((u) => u.id === RELICS[relic].home || u.id === relic) : [], now = U.filter((u) => !late.includes(u)), solo = now.slice(0, STREET.unveilSolo), rest = now.slice(STREET.unveilSolo); // 靠这件老物件升三级的那家，要等它到家再揭
  solo.forEach((u, i) => out.push(home.first && u.id === 'noodle' ? lightUp(u) : unveil(u, { pri: 10 + i / 10 }))); if (rest.length === 1) out.push(unveil(rest[0], { pri: 11 })); else if (rest.length) out.push(unveilAll(rest, { pri: 12 }));
  if (more.present) out.push(at(more.present, home, 13)); if (home.box) out.push(boxCat({ pri: 21 })); if (home.reacts?.length) out.push(at(more.reacts, home, 30)); out.push(at(more.hanglamp, home, 35)); if (home.news) out.push(at(more.news, home, 40)); if (relic) out.push(bringHome(relic, { pri: 50 })); late.forEach((u, i) => out.push(unveil(u, { pri: 51 + i / 10 })));
  if (home.opening) out.push(unveil(home.opening,{ pri:52 }));
  if (home.part || home.fake) out.push(at(more.install, home, 60)); if (home.kit) out.push(combine(home.kit, { pri: 70, items: [{ k: 'set', id: home.kit }] })); if (home.tierUp) out.push(tierUp(home.tierUp)); if (more.invite) for (const item of home.invites || []) out.push(more.invite(item)); out.push(tidy({ both: !!home.tierUp })); return out.filter(Boolean);
}
const at = (make, home, pri) => { const s = typeof make === 'function' ? make(home) : make; if (s) s.pri ??= pri; return s || null; };
export { advance };
