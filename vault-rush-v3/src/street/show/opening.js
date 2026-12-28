// 10 秒开场（新存档点了“开始”才放，点一下就跳过）：发黄的老照片 → 咔嚓 → 同一个角度的今天，大厦六个字亮起来 → 照片塞进兜 → 上车冲出去，接信用社破门。
//   opening(S) → 一段演出；warmPast(S) 标题闲着时把照片里的人和店先备好，备不完就只留现有的店、金猫和基座
import { L } from '../../i18n.js';
import { easeOutCubic as easeOut, h } from '../../core/util.js';
import { SFX_NAMES } from '../../audio/sfx.js';
import { STREET } from '../../data/tune/street.js';
import { SHOP_IDS } from '../../data/street.js';
import { geoOf } from '../people/looks.js';
import { planOf } from '../town.js';
import { park } from './arrive.js';
import depart from './depart.js';
import { KITTEN, PAST_CAST, frame, oldShot } from './photo.js';
import { PAST, stage } from './stage.js';

const NAP = (ms = 0) => new Promise((ok) => setTimeout(ok, ms)), CREWS = ['rabbit'];
/** 街上专用的声音没接进总表时用现成的顶上 */
const snd = (S, n, alt, o) => { const id = SFX_NAMES.includes(n) ? n : alt; if (id) S.audio.play(id, o); };

/** 标题页闲着时一样一样备：先店后人，一次只干一小块，别让标题卡。S.past = { ready, stop } */
export function warmPast(S) {
  if (S.past || !S.engine.tier) return S.past; const P = (S.past = { shops: new Map(), ready: false, gone: false }); P.done = (async () => {
    await NAP(300); for (const id of SHOP_IDS) { if (P.gone || S.mode === 'gone') return; const s = PAST.shops[id]; P.shops.set(id, S.town._shop(id, s)); await NAP(30); } S.town.atlas.flush(); for (const e of [...PAST_CAST, KITTEN]) { if (P.gone || S.mode === 'gone') return; geoOf(e.look, 1); await NAP(10); } P.ready = true;
  })().catch((e) => console.warn('老照片没备好', e)); return P;
}
const drop = (S) => { const P = S.past; if (!P) return; P.gone = true; for (const c of P.shops.values()) c.dispose(); P.shops.clear(); S.past = null; };
/** 备好的店换上去，换下来的留着：待会儿一帧就能换回今天的荒街 */
function flip(S) {
  const { town } = S, P = S.past, old = []; for (const [id, ch] of P.shops) { const was = town.chunks.get(id); if (was) { town.movers.remove(was); town.chunks.delete(id); town.root.remove(was.group); old.push(was); } town._in(ch); } P.shops.clear(); return () => { for (const c of old.splice(0)) town._in(c); };
}

export default function opening(S) {
  if (!S?.town) return null; const T = stage(S); let ui = null, photo = null, back = null, real = null, now = false, moved = 0;
  /** 人换成照片里那些 / 换回今天的 */
  const people = async (list) => { const { folk } = S; for (const _ of folk.cast(S.live, list ? { list, max: list.length } : {})) { void _; await NAP(); } };
  const today = () => { if (now) return; now = true; back?.(); back = null; T.past(false); S.light.enter(S.live.street.tier); };
  const cap = (t) => S._caption(t);
  return {
    id: 'opening', pri: -5, secs: 10, items: [],
    async run(x) {
      const { cam, audio, town, folk } = x; ui = h('div.op', h('div.op-desk'), h('div.op-photo', h('i.op-old')), h('div.op-flash')); S.el.append(ui); real = planOf(S.live); audio.music(null);
      const P = S.past || warmPast(S); if (P && !P.ready) await x.on(P.done, STREET.past); const full = !!P?.ready; cam.to(oldShot(S.engine.w, S.engine.h), 0); if (full) { back = flip(S); town.plan = { ...real, shops: { ...real.shops, ...PAST.shops } }; }
      T.past(true); if (full) { await x.on(people([...PAST_CAST, KITTEN]), 2); const k = folk.find('kitten'); if (k) k.s = KITTEN.size; } folk.focus(2.6, 4, false); S.light.dim(0); S.engine.setLook({ contrast: 1.02, saturation: .35, warmth: .12, vignette: .34, vignetteColor: '#3a2410' }); moved = x.t;
      ui.classList.add('in'); snd(S, 'shutter', 'flash', { vol: .5 }); snd(S, 'coinroll', null, { vol: .3 }); audio.music('title', .55); const at = (s) => x.at(moved + s); await at(.8); cap(L('老街，和它的猫。', 'Our street, and its cat.')); await at(4.1); photo = frame(S, { look: 'old', w: 640 }); await at(4.2);
      ui.classList.add('flash'); snd(S, 'shutter', 'flash', { vol: .9 }); cap(null); audio.music(null); await x.wait(.06); today(); town.tower.set(6, true); const cast = people(null); await at(4.4); ui.classList.remove('in', 'flash'); ui.classList.add('now'); audio.play('whoosh', { vol: .4 }); cam.to('over', 1.1); await at(4.8); cap(L('吞金银行集团，全买走了。', 'Gulp Banking Group bought it all.'));
      for (let i = 1; i <= 6; i++) { await at(4.8 + i * .18); town.tower.set(6 - i, true); town.tower.flicker(i - 1, .16); snd(S, 'bulb', 'click', { vol: .35, rate: .7 + i * .05 }); } town.tower.set(real.tower, true); await at(6.5); cap(null); await x.on(cast, 1.5);
      // 一只爪子把照片塞进兜里
      const hand = h('div.op-paw', photo, h('i')); ui.append(hand); snd(S, 'paper', 'close', { vol: .5 }); await x.tween(.35, (k) => { hand.style.transform = `translate(-50%, ${((1 - k) * 90).toFixed(1)}%) rotate(-4deg)`; }, easeOut); await at(7.25); snd(S, 'clothpull', 'whoosh', { vol: .4 }); await x.tween(.35, (k) => { hand.style.transform = `translate(-50%, ${(k * 110).toFixed(1)}%) rotate(${(-4 - k * 8).toFixed(1)}deg) scale(${(1 - k * .3).toFixed(3)})`; }, (t) => t * t); hand.remove();
      cap(L('快搬公司，上门取件。', 'Quick Movers. We pick up.')); audio.play('engineStart', { vol: .7 }); const y = Object.create(x), t0 = x.t; y.at = (n) => x.at(t0 + n); await depart({ crew: CREWS, seat: 'rabbit' }).run(y); audio.play('screech', { vol: .7 }); ui.classList.add('black'); await x.wait(.35);
    },
    frame(dt, x) { x.van?.animate?.(dt, { speed: 0 }); },
    settle(x) { ui?.classList.add('black'); cap(null); today(); drop(S); x.town.tower.set(real?.tower ?? 0, true); if (!x.skipped) return; park(x); S.cam.home(0); ui?.classList.add('fast'); },
  };
}
