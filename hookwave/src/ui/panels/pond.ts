// Aquarium：隔着玻璃看的一缸鱼，每条都真的在游。点哪条，哪条游到玻璃前来；底座上是它的等级、本事和喂食盘。
import type { FishInstance } from '../../sim/fight/api';
import { CLANS } from '../../data/clans';
import { SPECIES_MAP } from '../../data/species';
import { SLOT_LV } from '../../sim/build/api';
import { pondXpNeed } from '../../sim/progress/home';
import { T, t } from '../../i18n';
import { h, lenText, massText, num, sty, svg } from '../dom';
import { blank, btn, chip, meter, rich } from '../dom-kit';
import { registerPanel } from '../dom-panel';
import { icon } from '../icons';
import { keeper, pic, popKey, presetOf, real, refocus, tierText } from './shared';
import './pond.css';

type Pet = FishInstance & { lv: number; xp: number };
interface Swim { e: HTMLElement; body: HTMLElement; uid: string; x: number; y: number; v: number; face: number; z: number; w: number; p: number }
const weed = (x: number, ht: number, c: string, d: number) => `<path class="aq-k" style="animation-delay:${-d}s;transform-origin:${x}px 900px" d="M${x - 10} 900Q${x - 34} ${900 - ht * 0.35} ${x - 2} ${900 - ht * 0.6}T${x + 6} ${900 - ht}Q${x + 26} ${900 - ht * 0.75} ${x + 16} ${900 - ht * 0.5}T${x + 14} 900Z" fill="${c}"/>`;
/** 缸里的布景：远处的礁、近处的草、那只管泡泡的螃蟹 */
const decor = () => svg(`<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path d="M0 900V640Q90 560 190 640T380 700Q470 560 610 620T860 740Q1000 640 1130 690T1350 600Q1490 560 1600 660V900Z" fill="#0B6FA8" opacity=".55"/><path d="M0 900V760Q130 700 260 780T560 800Q760 740 900 800T1240 770Q1420 700 1600 780V900Z" fill="#075A8C" opacity=".7"/>
${weed(130, 420, '#1FA876', 1)}${weed(176, 300, '#2FD980', 2.4)}${weed(1440, 460, '#1FA876', 0.6)}${weed(1494, 330, '#2FD980', 3)}${weed(1392, 240, '#7BE36A', 1.8)}${weed(700, 210, '#1FA876', 2)}
<g><path d="M240 900q-10 -90 20 -150M260 830q40 -30 34 -80M250 860q-40 -20 -44 -70" stroke="#FF7A59" stroke-width="20" stroke-linecap="round" fill="none"/><path d="M1240 900q0 -70 -26 -110M1230 850q34 -20 38 -66" stroke="#FF7FCE" stroke-width="18" stroke-linecap="round" fill="none"/><circle cx="560" cy="862" r="44" fill="#B08FFF"/><circle cx="612" cy="878" r="28" fill="#7C5CFF"/><path d="M0 880Q200 846 430 868T900 862T1330 866T1600 856V900H0Z" fill="#FFE2A6"/></g>
<g transform="translate(980 838)"><path d="M58 24h70v-46h-70Z" fill="#FFC933"/><path d="M70 -22v-16h46v16" fill="#26324F"/><circle cx="93" cy="2" r="13" fill="#26324F"/><circle cx="93" cy="2" r="6" fill="#1FE0D2"/><path d="M-34 6q-24 -2 -26 -22M34 6q22 -4 24 -20M-28 16l-20 12M-16 20l-10 14M28 16l16 12M16 20l8 14" stroke="#FF4D5E" stroke-width="6" stroke-linecap="round" fill="none"/><ellipse cx="0" cy="6" rx="36" ry="22" fill="#FF4D5E"/><path d="M-66 -34a13 13 0 1 0 12 12l-9 -1ZM64 -32a13 13 0 1 1 -12 12l9 -1Z" fill="#FF4D5E"/><path d="M-10 -14v-12M10 -14v-12" stroke="#FF4D5E" stroke-width="5"/><circle cx="-10" cy="-28" r="7" fill="#fff"/><circle cx="10" cy="-28" r="7" fill="#fff"/><circle cx="-8" cy="-28" r="3.4" fill="#071427"/><circle cx="12" cy="-28" r="3.4" fill="#071427"/></g></svg>`, 'aq-dc');

registerPanel('pond', (c) => {
  const P = c.progress, all = () => P.s.pond as Pet[], on = (u: string) => presetOf(P.s).companions.indexOf(u), /* 搭面板时根还没挂上去，只能从文档里问 */ phone = () => !!document.querySelector('.is-short'); let sel = (typeof c.arg === 'string' ? c.arg : '') || all()[0]?.uid || '', time = 0, swim: Swim[] = [], drawn = '', joy = 0;
  c.title(t('Aquarium'), t('Fish you keep. Take some along as Bandmates'));
  const water = h('div.aq-w'), bubbles = h('div.aq-bb', null, Array.from({ length: 9 }, (_, i) => h('i', { style: { '--d': `${(i * 0.83).toFixed(2)}s`, '--x': `${(i * 37) % 23}px`, '--s': `${0.7 + ((i * 5) % 7) / 6}rem` } }))), base = h('div.aq-b'), empty = h('div.aq-e'); c.body.append(h('div.aq', null, h('div.aq-t', null, h('i.aq-ray'), h('i.aq-ray.b'), decor(), bubbles, water, empty), base));
  /** Pip 给每条都起了名，都叫 Steve */
  const steve = (i: number) => (i ? T`Steve ${i + 1}` : t('Steve'));
  function stock() {
    const A = all(), key = A.map((f) => f.uid).join(); if (key === drawn) return; drawn = key; const big = Math.max(1, ...A.map((x) => x.len)), k = phone() ? 0.42 : document.querySelector('.bp-small') ? 0.62 : 1;
    swim = A.map((f, i) => { const w = Math.round((110 + 190 * Math.sqrt(f.len / big)) * k), o = swim.find((q) => q.uid === f.uid), body = h('span', null, pic(c, f.sp, w, w / 2, { gold: f.gold })), e = h('button.aq-f', { 'data-f': f.uid, 'data-first': f.uid === sel, 'aria-label': `${SPECIES_MAP.get(f.sp)!.name}, ${steve(i)}`, onclick: () => { sel = f.uid; joy = 0.8; c.string.pluck(0.5, 0.7); draw(); } }, body, h('small', null, h('b', null, steve(i)))); const r = (i * 0.618 + 0.21) % 1; return { e, body, uid: f.uid, x: o?.x ?? 0.12 + 0.76 * ((i * 0.38 + 0.18) % 1), y: o?.y ?? 0.16 + 0.62 * r, v: (0.028 + 0.018 * ((i * 0.77) % 1)) * (i % 2 ? -1 : 1), face: i % 2 ? -1 : 1, z: 0.62 + 0.38 * ((i * 0.47 + 0.3) % 1), w, p: i * 1.7 }; });
    water.replaceChildren(...swim.map((q) => q.e)); place(0);
  }
  /** 横着游、到头掉头；选中的那条慢慢靠到玻璃前 */
  function place(dt: number) {
    for (const q of swim) {
      const me = q.uid === sel, tx = 0.4, ty = 0.42; if (me) { q.x += (tx - q.x) * Math.min(1, dt * 1.6); q.y += (ty - q.y) * Math.min(1, dt * 1.6); const d = tx - q.x; if (Math.abs(d) > 0.04) q.v = Math.abs(q.v) * Math.sign(d); } else { q.x += q.v * dt; if (Math.abs(q.y - ty) < 0.17 && Math.abs(q.x - tx) < 0.26) q.y += (q.y < ty ? -1 : 1) * dt * 0.06; if (q.x > 0.93) q.v = -Math.abs(q.v); if (q.x < 0.07) q.v = Math.abs(q.v); q.y = Math.min(0.8, Math.max(phone() ? 0.26 : 0.16, q.y)); }
      q.face += (Math.sign(q.v) - q.face) * Math.min(1, dt * 3.4); const f = Math.abs(q.face) < 0.12 ? 0.12 * (Math.sign(q.face) || 1) : q.face, s = me ? 1.36 + (joy > 0 ? Math.sin(joy * 14) * 0.05 : 0) : q.z, bob = Math.sin(time * 1.1 + q.p) * 7, tilt = Math.sin(time * 1.1 + q.p + 1.2) * 3 * q.face;
      sty(q.e, 'left', `${(q.x * 100).toFixed(2)}%`); sty(q.e, 'top', `${(q.y * 100).toFixed(2)}%`); sty(q.e, 'z-index', me ? 60 : Math.round(q.z * 40)); q.e.classList.toggle('on', me); sty(q.body, 'transform', `translateY(${bob.toFixed(1)}px) scale(${(-f * s).toFixed(3)}, ${s.toFixed(3)}) rotate(${tilt.toFixed(1)}deg) skewY(${(Math.sin(time * 5.2 + q.p) * 1.6).toFixed(2)}deg)`); sty(q.body, 'opacity', me ? 1 : (0.5 + q.z * 0.5).toFixed(2));
    }
  }
  function draw() {
    const A = all(); if (!A.some((f) => f.uid === sel)) sel = A[0]?.uid ?? ''; stock(); const i = A.findIndex((f) => f.uid === sel), f = A[i]; swim.forEach((q) => q.e.toggleAttribute('data-first', q.uid === sel)); place(0);
    empty.replaceChildren(...(f ? [] : [blank(t('Nobody home yet. Catch a fish you like, then pick "Keep in Aquarium" at the market.'))]));
    redrawBase(f, i); c.foot.replaceChildren(...real(f && btn(t('Let it go|~fish'), () => void free(f), { id: 'free', kind: 'quiet' }), f && (on(f.uid) >= 0 ? btn(t('Leave it home'), () => { if (c.run({ c: 'slot', kind: 'companion', i: on(f.uid), id: null })) draw(); }, { id: 'off' }) : btn(t('Take it along'), () => take(f), { id: 'take', kind: 'main', icon: 'crew' })))); refocus(c);
  }
  function redrawBase(f: Pet | undefined, i: number) {
    const cap = P.fx('pondCap'), top = P.fx('pondLv'), room = h('p.aq-r', null, T`${all().length} of ${cap} places`, ' · ', T`Grows up to level ${top}`); if (!f) { base.replaceChildren(keeper(c, 'pip'), room); return; }
    const s = SPECIES_MAP.get(f.sp)!, max = f.lv >= top, need = pondXpNeed(f.lv), old = base.querySelector('.aq-fd')?.scrollLeft ?? 0;
    base.replaceChildren(h('div.aq-n', null, h('h3.tt', null, s.name), h('p.mute', null, `${tierText(f.tier)} · ${lenText(f.len)} · ${massText(f.mass)}`), h('p', null, T`Pip calls it ${steve(i)}.`, ' ', on(f.uid) >= 0 && chip(t('Coming with you'), { fill: true, icon: 'crew' }))),
      h('div.aq-m', null, meter(T`Level ${f.lv}`, max ? 1 : f.xp, max ? 1 : need, { right: max ? t('Fully grown for this tank') : `${Math.floor(f.xp)} / ${need}` }), h('p', null, h('b', null, T`${CLANS[s.clan].name}:`), ' ', rich(CLANS[s.clan].act), '. ', h('span.mute', null, T`Helps every 6 seconds at ${Math.round((0.66 + 0.045 * f.lv) * 100)}% power.`))), feed(f, max, room)); const e = base.querySelector('.aq-fd'); if (e) e.scrollLeft = old;
  }
  function feed(f: Pet, max: boolean, room: HTMLElement): HTMLElement {
    const food = P.s.hold.slice().sort((a, b) => P.sellValue(a) - P.sellValue(b)); if (max || !food.length) return h('div.aq-o', null, h('p.mute', null, max ? t('Make the Aquarium bigger and it can grow some more.') : t('No fish in your hold to feed it. It is being very polite about that.')), room);
    return h('div.aq-o', null, h('p.lb', null, t('Feed it from your hold'), room), h('div.aq-fd.scroll', null, food.map((x) => { const off = P.can({ c: 'feed', uid: f.uid, food: x.uid }); return h('button', { class: off ? 'no' : '', 'data-f': 'fd' + x.uid, title: SPECIES_MAP.get(x.sp)!.name, onclick: () => { if (off) { c.toast(off, 'bad'); return; } if (c.run({ c: 'feed', uid: f.uid, food: x.uid })) { joy = 1.2; c.string.pluck(0.4, 1); draw(); } } }, pic(c, x.sp, 84, 40, { gold: x.gold }), h('small', null, SPECIES_MAP.get(x.sp)!.name), h('small.n', null, icon('clam'), num(P.sellValue(x)))); })));
  }
  async function free(f: Pet) { const s = SPECIES_MAP.get(f.sp)!; if ((await c.confirm({ title: T`Let ${s.name} go?`, text: T`It grew to level ${f.lv} here. You may meet it again out there.`, ok: t('Let it go|~fish'), danger: true })) && c.run({ c: 'free', uid: f.uid })) { c.toast(t('It swam one lap around the island, then left.')); draw(); } }
  function take(f: Pet) { const p = presetOf(P.s), open = SLOT_LV.companions.filter((n) => P.s.lv >= n).length, i = p.companions.findIndex((x, k) => k < open && !x), at = i >= 0 ? i : 0, off = P.can({ c: 'slot', kind: 'companion', i: at, id: f.uid }); if (off) { c.toast(off, 'bad'); return; } if (c.run({ c: 'slot', kind: 'companion', i: at, id: f.uid })) { c.string.pluck(0.6, 1.4); joy = 1; draw(); } }
  draw(); return { size: 'free', veil: 0, refresh: draw, key: (k) => popKey(c, k), tick: (dt) => { if (c.ui.settings.calm) return; time += dt; joy = Math.max(0, joy - dt); place(dt); } };
});
