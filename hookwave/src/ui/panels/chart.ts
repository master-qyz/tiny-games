// Chart：左边一张竖排巡演海报，九站是演出名单，去过的盖了章；右边是选中那一站的海图，点哪里，船就去哪里。
// 手机上两样放不下，分成 Map / Tour 两页。
import type { FishZone, RegionId } from '../../core/types';
import { REGION_ORDER } from '../../core/types';
import type { ForecastItem } from '../../world/api';
import { beaconOk, buildChart, secretOpen, type ChartData } from '../../world/chart';
import { WEATHER_NAME } from '../../world/env';
import { KIND_NAME } from '../../world/ecology';
import { buildField } from '../../world/terrain';
import { MAIN, sameHarbor } from '../../data/quests';
import { REGIONS } from '../../data/regions';
import { SPECIES_MAP, speciesIn } from '../../data/species';
import { P as plural, T, list as listOf, t } from '../../i18n';
import { clock, depthText, h, spanText } from '../dom';
import { btn, chip, iconBtn, loader } from '../dom-kit';
import { registerPanel } from '../dom-panel';
import { icon } from '../icons';
import { seaCol } from '../theme';
import { type Kid, act, hoursText, npcName, panelWorld, pic, real, regionName, refocus } from './shared';
import { type Dest, busyNow, destOf } from './quest';
import { type MapView, type Pin, type Spot, chartMap } from './chart-map';
import './chart.css';

const cache = new Map<string, ChartData>();
/** 会改变岛屿的旗标不多，拼进键里就行 */
const keyOf = (r: RegionId, f: Readonly<Record<string, number>>) => r + REGIONS[r].islands.map((i) => `${i.hiddenIf && f[i.hiddenIf] ? 'h' : ''}${i.shownIf && f[i.shownIf] ? 's' : ''}`).join('.');
const chartOf = (r: RegionId, flags: Readonly<Record<string, number>>): ChartData => { const k = keyOf(r, flags); let d = cache.get(k); if (!d) { const w = panelWorld().field, f = w && w.region === r ? w : buildField(REGIONS[r], flags as Record<string, number>); d = buildChart(f, REGIONS[r], flags as Record<string, number>); cache.set(k, d); } return d; };
/** 方位写成箭头加字母，不拼「往东北边」这种句子 */
const WAYS = [t('N|~compass'), t('NE|~compass'), t('E|~compass'), t('SE|~compass'), t('S|~compass'), t('SW|~compass'), t('W|~compass'), t('NW|~compass')], bearing = (dx: number, dz: number) => WAYS[Math.round((Math.atan2(dx, -dz) / (Math.PI * 2)) * 8 + 8) % 8]!;

registerPanel('chart', (c) => {
  const P = c.progress, s = P.s, w = panelWorld(), arg = (typeof c.arg === 'object' && c.arg ? c.arg : {}) as Partial<Dest>, small = c.ui.root.classList.contains('bp-phone'), slim = small || c.ui.root.classList.contains('bp-small'), busy = busyNow();
  let sea: RegionId = arg.region && REGIONS[arg.region] ? arg.region : s.region, at: Spot | null = null, map: MapView | null = null, tab = '';
  c.title(t('Chart'), t('Nine stops. Tap the water and the boat goes there.'));
  const ok = (r: RegionId) => s.unlocked.includes(r), been = (r: RegionId) => !!s.flags['sea:' + r] || r === s.region, known = (z: FishZone) => !!s.flags['zone:' + z.id];
  const jobs = () => P.quests().filter((q) => q.state === 'active' || q.state === 'ready').map((q) => ({ q, d: destOf(c, q)! })).filter((x) => x.d), here = () => jobs().filter((j) => j.d.region === sea);
  const boat = () => { if (sea !== s.region) return null; if (w.boat && !s.docked) return w.boat; const d = cache.get(keyOf(sea, s.flags))?.harbors.find((x) => sameHarbor(x.id, s.docked)); return d ? { x: d.x, z: d.z, yaw: 0 } : w.boat ?? s.pos; };
  const post = h('div.ch-p.scroll'), box = h('div.ch-m'), card = h('div.ch-i.scroll'), tools = h('div.ch-z', null, iconBtn('plus', t('Zoom in'), () => map?.zoom(1.5)), iconBtn('minus', t('Zoom out'), () => map?.zoom(1 / 1.5)), iconBtn('helm', t('Find my boat'), () => { if (sea !== s.region) { pick(s.region); return; } const b = boat(); if (b) map?.at(b.x, b.z, 2); }));
  c.body.append(h('div.ch', null, post, box));

  // ───── 海报 ─────
  function poster() {
    const js = jobs(), top = post.scrollTop, n = REGION_ORDER.filter(been).length;
    post.replaceChildren(h('header', null, h('b.hero', null, 'HOOKWAVE'), h('span.tt', null, t('The Tour')), h('small', null, T`${n} of ${REGION_ORDER.length} stops played`)), h('ol', null, REGION_ORDER.map((r, i) => {
      const d = REGIONS[r], on = r === sea, lord = d.lord ? SPECIES_MAP.get(d.lord) : undefined, won = !!lord && !!s.dex[lord.id]?.n, all = speciesIn(r), job = js.some((j) => j.d.region === r);
      return h('li', { class: `${on ? 'on' : ''} ${ok(r) ? '' : 'no'}`, style: { '--pc': seaCol(r), '--p1': d.pal.shallow, '--p2': d.pal.deep } }, h('button', { 'data-f': 'r-' + r, 'data-first': on, onclick: () => pick(r) }, h('i.hero', null, String(i + 1)), h('span', null, h('b.tt', null, d.name), h('small', null, !ok(r) ? T`From level ${d.level[0]}` : won ? T`Headliner: ${lord!.name}` : T`${all.filter((x) => s.dex[x.id]?.n).length} of ${all.length} fish`)), job && h('u.dot', { title: t('Something to do there') }), r === s.region ? h('em.me', { title: t('You are here') }, icon('helm')) : !ok(r) ? h('em', null, icon('lock')) : been(r) && h('em.st.tt', null, t('PLAYED|~tour stamp'))));
    }))); post.scrollTop = top;
  }
  function pick(r: RegionId) { if (sea === r && at) { at = null; side(); return; } sea = r; at = null; c.string.pluck((REGION_ORDER.indexOf(r) + 0.5) / 9, 1.2); c.ui.sea?.(r); if (small) c.root.querySelector<HTMLElement>('[data-f="tab-map"]')?.click(); else { poster(); show(); } }

  // ───── 海图 ─────
  function show() {
    map?.off(); map = null; if (!ok(sea)) { box.replaceChildren(h('div.ch-no', { style: { '--p1': REGIONS[sea].pal.shallow, '--p2': REGIONS[sea].pal.deep, '--p3': REGIONS[sea].pal.zenith } }, h('b.hero', { 'aria-hidden': 'true' }, String(REGION_ORDER.indexOf(sea) + 1))), card); side(); return; }
    const k = keyOf(sea, s.flags), go = () => { if (!box.isConnected || k !== keyOf(sea, s.flags)) return; mount(chartOf(sea, s.flags)); side(); }; if (cache.has(k)) { go(); return; } const l = loader(t('Drawing the chart')); box.replaceChildren(h('div.ch-w', null, l.el), card); side(); requestAnimationFrame(() => { l.set(0.6); setTimeout(go, 16); });
  }
  function mount(d: ChartData) {
    const pins: Pin[] = REGIONS[sea].zones.map((z): Pin => { const k = known(z); return z.secret && !k ? { o: { x: z.x, z: z.z, name: t('Just a rumor'), zone: z }, cls: 'q', ic: '?', label: '', pr: 1, id: z.id } : { o: { x: z.x, z: z.z, name: z.name, zone: z }, cls: `z ${k ? '' : 'far'} ${z.secret && w.env && !secretOpen(z, w.env) ? 'shut' : ''}`, label: z.name, pr: k ? 2 : 1, id: z.id }; });
    for (const o of d.harbors) pins.push({ o: { x: o.x, z: o.z, name: o.name, harbor: o.id }, cls: 'h', ic: icon('anchor'), label: o.name, pr: 3, id: o.id });
    for (const { q, d: x } of here()) if (x.x !== undefined) { const tr = s.track === q.def.id; pins.push({ o: { x: x.x, z: x.z!, name: q.def.name, quest: q.def.id, ...(x.harbor ? { harbor: x.harbor } : {}) }, cls: `j ${tr ? 'tr' : ''}`, ic: icon('pin'), label: tr ? q.def.name : '', pr: tr ? 5 : 0, id: q.def.id }); }
    const b = boat(); map = chartMap({ r: sea, d, pins, boat: b, pick: (o) => { at = o; map?.select(o); side(); c.string.pluck(0.6, 0.6); }, far: () => c.toast(t('Past here is fog. The boat will turn itself around.'), 'info'), pad: () => (slim ? { l: card.offsetWidth, b: 0 } : { l: 0, b: Math.min(card.offsetHeight, box.offsetHeight * 0.55) }), taken: () => [tools.getBoundingClientRect()] });
    box.replaceChildren(map.el, tools, card); if (arg.region === sea && arg.x !== undefined) { at = pins.map((p) => p.o).filter((o) => !!o.quest === false || o.x === arg.x).find((o) => Math.hypot(o.x - arg.x!, o.z - arg.z!) < 80) ?? { x: arg.x, z: arg.z!, name: arg.name ?? '' }; map.at(at.x, at.z); map.select(at); arg.x = undefined; } else if (b) map.fit(1.2, b.x * 0.5, b.z * 0.5); else map.fit();
  }

  // ───── 信息卡 ─────
  const jobRow = (j: { q: ReturnType<typeof jobs>[number]['q']; d: Dest }) => h('button.ch-j', { 'data-f': 'j-' + j.q.def.id, onclick: () => { const o = map?.pins.find((p) => p.o.quest === j.q.def.id)?.o; if (o && j.d.region === sea) { at = o; map!.at(o.x, o.z); map!.select(o); side(); } else c.ui.open('quest', j.q.def.id); } }, icon('pin'), h('span', null, h('b', null, j.q.def.name), h('small', null, j.q.text)));
  const sky = (l: ForecastItem[]) => h('div.ch-f', null, l.slice(0, 6).map((f) => h('div', { class: f.sure < 0.65 ? 'un' : '', title: f.sure < 0.65 ? t('Just a guess') : undefined }, icon(f.id), h('b', null, WEATHER_NAME[f.id]), h('small.n', null, f.at < 0.01 ? t('Now') : clock(f.hour)))));
  const kv = (k: string, v: Kid) => h('span', null, h('small', null, k), h('b.n', null, v));
  function side() {
    const top = card.dataset.k === sea + !!at ? card.scrollTop : 0; card.dataset.k = sea + !!at; card.classList.toggle('spot', !!at); card.replaceChildren(...(Array.from(h('div', null, at ? spot(at) : stop()).children).filter((x) => x.childElementCount))); card.scrollTop = top; tools.hidden = !map; foot(); refocus(c); map?.draw();
  }
  /** 一处地方：多远、多深、有什么鱼 */
  function spot(o: Spot): Kid {
    const b = boat(), z = o.zone, hid = !!z?.secret && !known(z), q = o.quest ? P.quests().find((x) => x.def.id === o.quest) : undefined, dx = b ? o.x - b.x : 0, dz = b ? o.z - b.z : 0, m = Math.hypot(dx, dz), sp = Math.max(2, P.shipNow().speed * 0.8), near = here().filter((j) => !o.quest && j.d.x !== undefined && Math.hypot(j.d.x - o.x, j.d.z! - o.z) < 90);
    const kind = q ? t('On your list') : o.harbor ? t('Harbor') : z ? (hid ? t('Nobody can say for sure') : z.secret ? t('Hidden spot') : KIND_NAME[z.kind]) : t('Open Water'), fish = z && !hid ? speciesIn(sea).filter((x) => (x.spots ? x.spots.includes(z.id) : x.zones.includes(z.kind)) && x.depth[0] <= z.depth) : [], met = fish.filter((x) => s.dex[x.id]?.n);
    return [h('div', null, h('header', null, h('div', null, h('small.lb', null, kind), h('h3.tt', null, o.name || t('This bit of water'))), iconBtn('close', t('Close'), () => { at = null; map?.select(null); side(); })), h('div.ch-k', null, b && kv(t('Distance'), T`${depthText(m)} ${bearing(dx, dz)}`), b && kv(t('Sailing'), spanText(Math.max(1, m / sp))), z && !hid && kv(t('Depth'), depthText(z.depth)))), h('div', null, q && h('p', null, q.text), z?.secret && [h('p.ch-r', null, z.secret.hint), !hid && h('div.ch-c', null, z.secret.time && chip(hoursText(...z.secret.time)), z.secret.weather && chip(listOf(z.secret.weather.map((x) => WEATHER_NAME[x]), 'or')), w.env && sea === s.region && chip(secretOpen(z, w.env) ? t('Open right now') : t('Closed right now'), { fill: secretOpen(z, w.env) }))],
      fish.length > 0 && h('div.ch-s', null, met.map((x) => h('button', { 'data-f': 'sp-' + x.id, title: x.name, 'aria-label': x.name, onclick: () => c.ui.open('dex', x.id) }, pic(c, x, 76, 38))), fish.length > met.length && h('small', null, plural(fish.length - met.length, '{0} more you have not met', '{0} more you have not met'))), near.map(jobRow))];
  }
  /** 一站：天气、鱼、主角、手上的事 */
  function stop(): Kid {
    const d = REGIONS[sea], open = ok(sea), all = speciesIn(sea), n = all.filter((x) => s.dex[x.id]?.n).length, key = MAIN.find((q) => q.reward.unlock === sea), lord = d.lord ? SPECIES_MAP.get(d.lord) : undefined, sec = d.zones.filter((z) => z.secret), js = here().sort((a, b) => Number(b.q.def.id === s.track) - Number(a.q.def.id === s.track)), low = s.lv < d.level[0], home = sea === s.region;
    const facts = open && h('div.ch-k', null, kv(t('Fish'), T`${n}/${all.length}`), lord && kv(t('Headliner'), s.dex[lord.id]?.n ? lord.name : '???'), sec.length > 0 && kv(t('Hidden spots'), T`${sec.filter(known).length}/${sec.length}`), !home && kv(t('Weather'), listOf(d.weather.slice().sort((a, b) => b.w - a.w).slice(0, 2).map((x) => WEATHER_NAME[x.id]))));
    return [h('div', null, h('header', null, h('div', null, h('small.lb', null, home ? t('You are here') : open ? T`Levels ${d.level[0]} to ${d.level[1]}` : t('Not on sale yet|~tour')), h('h3.tt', null, d.name))), !home && h('p', null, d.blurb), !open && h('p.ch-r', null, key ? (key.giver ? T`Finish “${key.name}” with ${npcName(key.giver)} first.` : T`Finish “${key.name}” first.`) : t('Nobody knows the way yet.')), open && !home && low && h('p.ch-r', null, T`The fish there are bigger than you. You are level ${s.lv}.`),
      home && facts), h('div', null, home ? !!w.forecast?.length && sky(w.forecast) : facts, js.slice(0, 1).map(jobRow))];
  }
  function foot() {
    const o = at, home = sea === s.region, L = real(home || slim ? null : btn(t('Back to my boat'), () => pick(s.region), { id: 'mine', kind: 'quiet', icon: 'helm' }), REGIONS[sea].islands.filter((i) => i.harbor && !sameHarbor(s.docked, i.id) && beaconOk(P.fx('beacon'), s, sea, i.id)).slice(0, 1).map((i) => btn(t('Follow the light'), () => act(c, `beacon:${sea}:${o?.harbor && beaconOk(P.fx('beacon'), s, sea, o.harbor) ? o.harbor : i.id}`), { id: 'beacon', icon: 'beacon', note: o?.harbor && beaconOk(P.fx('beacon'), s, sea, o.harbor) ? o.name : i.harbor!.name ?? i.name, off: busy }))[0]);
    const main = !home ? btn(t('Set course'), () => act(c, `travel:${sea}`), { kind: 'main', id: 'travel', icon: 'sail', note: regionName(sea), off: busy ?? (ok(sea) ? null : t('That stop is not open yet')) }) : !o ? null : o.harbor && sameHarbor(s.docked, o.harbor) ? h('span.ql-here', null, icon('anchor'), t('You are docked right here')) : btn(t('Sail there'), () => act(c, o.harbor ? `dock:${o.harbor}` : `goto:${Math.round(o.x)},${Math.round(o.z)}`), { kind: 'main', id: 'sail', icon: 'sail', note: o.name || depthText(Math.hypot(o.x - (boat()?.x ?? 0), o.z - (boat()?.z ?? 0))), off: busy ?? (o.zone?.secret && !known(o.zone) ? t('A rumor is not a map. Go and look for it.') : null) });
    c.foot.replaceChildren(...L, ...real(main));
  }
  if (small) c.tabs([{ id: 'map', name: t('Map|~tab') }, { id: 'tour', name: t('Tour|~tab') }], (id) => { tab = id; c.body.firstElementChild!.className = 'ch at-' + id; if (id === 'tour') { poster(); c.foot.replaceChildren(); refocus(c); } /* 面板还没挂上去时这里就会被叫一次：第二次打开海图数据已经有了，当场画会因为「不在页面上」作罢，留下一张空图 */ else if (box.isConnected) show(); else requestAnimationFrame(show); }, 'map'); else { poster(); requestAnimationFrame(show); }
  return { size: 'free', veil: 1, refresh: () => { if (tab !== 'map') poster(); side(); }, close: () => { map?.off(); c.ui.sea?.(s.region); }, key: (k) => { if (k === 'Equal' || k === 'NumpadAdd') { map?.zoom(1.4); return true; } if (k === 'Minus' || k === 'NumpadSubtract') { map?.zoom(1 / 1.4); return true; } if (at && (k === 'Escape' || k === 'Backspace')) { at = null; map?.select(null); side(); return true; } return false; } };
});
