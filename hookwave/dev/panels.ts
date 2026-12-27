// 面板预览：dev/panels.html?p=school&lv=24&school=flow
// p       面板 id        tab=页签  arg=传给面板的参数（JSON 或字符串）  do=依次点哪些 data-f（分号隔开，~开头按文字找）
// lv school seed coin poor=1 穷光蛋  dock=港口 id，0 为在海上  new=1 全新存档
// flags=  另加旗标，逗号分隔，可带值：named_open,nm_sunny_1:2
// exp=    远航推到哪一屏，见 panels.expedition.ts
// gl=1    用鱼模块的真立绘（慢）  touch lefty font scale calm shapes 同 dev/ui
import type { AudioApi } from '../src/audio/api';
import type { RegionId, SchoolId, Tech, WeatherId } from '../src/core/types';
import { REGION_ORDER, TECH_INFO } from '../src/core/types';
import { Rng } from '../src/core/rng';
import { ACHIEVEMENTS } from '../src/data/achievements';
import { BAITS } from '../src/data/baits';
import { CHAINS } from '../src/data/chains';
import { GEAR } from '../src/data/gear';
import { HOME } from '../src/data/home';
import { SHIPS, SHIP_IDS } from '../src/data/ids';
import { PAINTS } from '../src/data/shop';
import { QUESTS } from '../src/data/quests';
import { REGIONS } from '../src/data/regions';
import { SPECIES, speciesIn } from '../src/data/species';
import { makeFish } from '../src/sim/fight';
import { gearAt, lordsAt, sampleBuild } from '../src/sim/build';
import { createProgress, newSave } from '../src/sim/progress';
import type { Save } from '../src/sim/progress/api';
import { createUi } from '../src/ui';
import type { PanelId } from '../src/ui/api';
import { fontsReady } from '../src/ui/theme';
import { setPanelWorld } from '../src/ui/panels/shared';
import { createEnv } from '../src/world/env';
import { buildField } from '../src/world/terrain';
import { previewRun } from './panels.expedition';

const P = new URLSearchParams(location.search), q = (k: string, d = '') => P.get(k) ?? d, n = (k: string, d: number) => (P.has(k) ? Number(P.get(k)) : d), on = (k: string) => P.get(k) === '1';
const KEY = 'northern-deep.ui'; if (['lefty', 'font', 'scale', 'calm', 'shapes'].some((k) => P.has(k))) localStorage.setItem(KEY, JSON.stringify({ lefty: on('lefty'), font: n('font', 0), scale: n('scale', 1), calm: on('calm'), shapes: on('shapes') })); else localStorage.removeItem(KEY);
const acts: string[] = [], audio: AudioApi = { unlock() {}, ready: false, setVolumes() {}, setRegion() {}, scene() {}, ambient() {}, line() {}, note() {}, motif() {}, play() {}, fight() {}, suspend() {}, resume() {} };

/** 一份走到半路的存档：章节、图鉴、塘与舱都跟等级对得上 */
function midSave(): Save {
  const s = newSave(n('seed', 7)); if (on('new')) return s;
  const lv = n('lv', 24), g = new Rng(n('seed', 7) + lv), school = q('school', 'heavy') as SchoolId, b = sampleBuild(school, lv), ch = lordsAt(lv) + 1, regs = REGION_ORDER.slice(0, Math.max(1, Math.min(9, ch)));
  Object.assign(s, { lv, xp: 120 * lv, coin: n('coin', on('poor') ? 30 : Math.round(90 * Math.pow(1.17, lv))), pearl: on('poor') ? 0 : 1 + Math.floor(lv / 5), token: 34, day: 3 + lv * 2, time: n('time', 16.4), playtime: 3600 * lv * 0.5, unlocked: regs, region: q('r', regs[regs.length - 1]) });
  s.docked = P.has('dock') ? (q('dock') === '0' ? null : q('dock')) : 'home'; if (s.docked === 'home') s.region = q('r', 'sunny') as RegionId;
  const ga = gearAt(lv); for (const x of GEAR) if (x.tier <= ga - 0.5 && g.chance(0.5)) s.gear[x.id] = { plus: g.int(0, 3) };
  for (const id of Object.values(b.preset.gear)) s.gear[id] = { plus: b.plus[id] ?? 0, ...(b.forge?.[id] ? { forge: b.forge[id] } : {}) };
  for (const x of BAITS) if (x.tier <= ga && g.chance(0.6)) s.baits[x.id] = x.reusable ? 1 : g.int(3, 40);
  s.mats = { wood: 32, iron: 21, silk: 14 }; for (const r of regs) s.mats[`core:${r}`] = g.int(1, 9); for (const c of ['silver', 'reef', 'hunter', 'bottom'] as const) s.mats[`scale:${c}`] = g.int(4, 40);
  if (on('poor')) s.mats = { wood: 2 };
  SHIP_IDS.forEach((id) => { if (SHIPS[id].gearReq <= ga - 0.6 && SHIPS[id].price) s.ships.push(id); }); s.ship = s.ships[s.ships.length - 1]!; s.shipMods = { [`${s.ship}:fan`]: 2, [`${s.ship}:cang`]: 1, [`${s.ship}:tai`]: 3 }; s.paints = ['plain', ...PAINTS.filter((p) => (p.coin ?? 1e9) < s.coin * 2).map((p) => p.id)]; s.paint = s.paints[s.paints.length - 1]!;
  regs.forEach((r, ri) => speciesIn(r).forEach((sp) => { const old = regs.length - 1 - ri; if (sp.tier >= 9 ? old < 1 : !g.chance(old ? 0.92 : 0.6)) { if (g.chance(0.4)) s.dex[sp.id] = { seen: g.int(1, 3), n: 0, best: 0, big: 0, gold: 0, perfect: 0, lost: 1 }; return; } const k = sp.tier >= 9 ? 1 : sp.tier >= 7 ? g.int(1, 3) : g.int(1, 6 + old * 10); s.dex[sp.id] = { seen: k + 2, n: k, best: sp.len[0] + (sp.len[1] - sp.len[0]) * g.range(0.4, 1.04), big: g.chance(0.2) ? 1 : 0, gold: g.chance(0.08) ? 1 : 0, perfect: g.int(0, 2), first: g.int(1, s.day) }; }));
  b.preset.souls.forEach((id) => { if (id) s.dex[id] = { ...(s.dex[id] ?? { seen: 9, best: 0.4, big: 0, gold: 0, perfect: 1, first: 3 }), n: g.int(7, 32) }; });
  const here = speciesIn(s.region as RegionId).filter((x) => x.tier <= Math.min(6, ga + 1)); for (let i = 0; i < n('hold', 9); i++) { const sp = here[Math.floor(Math.pow(g.next(), 1.4) * here.length)] ?? here[0]!; s.hold.push({ ...makeFish(sp, g, { region: s.region as RegionId, gold: i === 3 }), uid: 'h' + i, q: g.int(20, 99), ...(i % 4 === 1 ? { cm: 1.8 } : {}) }); }
  const pondable = SPECIES.filter((x) => s.dex[x.id]?.n && x.tier <= 6); for (let i = 0; i < (lv < 6 ? 0 : 5); i++) { const sp = g.pick(pondable); s.pond.push({ ...makeFish(sp, g, { region: sp.regions[0]! }), uid: 'p' + i, lv: g.int(1, 10), xp: g.int(0, 90) }); }
  s.home = {}; for (const h of HOME) for (const [i, l] of h.levels.entries()) if (l.lv <= lv - 3 && g.chance(0.8)) s.home[h.id] = i + 1; s.homeAt = s.playtime - 3600 * 5;
  s.presets[0] = { ...b.preset, name: 'Everyday', companions: s.pond.length ? ['p0', null, null] : [null, null, null] }; const b2 = sampleBuild(school === 'flow' ? 'remix' : 'flow', lv).preset; s.presets[1] = { ...b2, gear: s.presets[0].gear, name: 'Rainy day', companions: [null, null, null] };
  for (const x of QUESTS) if (x.chapter < ch) { if (x.kind === 'side' && g.chance(0.3)) continue; s.done.push(x.id); for (const f of x.reward.flags ?? []) s.flags[f] = 1; for (const [k, v] of Object.entries(x.reward.items ?? {})) if (!s.baits[k]) s.bag![k] = v; }
  for (let i = 2; i <= ch; i++) s.flags['ch' + i] = 1; for (const r of regs) { s.flags['sea:' + r] = 1; for (const [i, z] of REGIONS[r].zones.entries()) if (i < 4 || g.chance(0.4)) s.flags['zone:' + z.id] = 1; for (const is of REGIONS[r].islands) if (is.harbor) s.flags['dock:' + is.id] = 1; }
  (Object.keys(TECH_INFO) as Tech[]).slice(0, 4 + ch * 2).forEach((t) => { s.taught.push(t); s.fam[t] = g.int(3, 60); });
  s.chains = CHAINS.slice(0, 3 + ch * 2).filter(() => g.chance(0.6)).map((c) => c.id); s.ach = ACHIEVEMENTS.filter((_, i) => i < 10 + ch * 6 && g.chance(0.5)).map((a) => a.id); s.records = { chain: 5, combo: 23, bestsale: 4120 }; s.count = { ...s.count, sold: 312, freed: 24, snapped: 17, breaks: 540 };
  for (const f of q('flags').split(',').filter(Boolean)) { const [k, v] = f.split(':'); s.flags[k!] = Number(v ?? 1); }
  s.rivals = here.slice(-2).map((sp, i) => ({ ...makeFish(sp, g, { region: s.region as RegionId }), uid: 'rv' + i, scar: 1 + i, region: s.region as RegionId }));
  return s;
}
const progress = createProgress(midSave(), { quests: QUESTS }); progress.run({ c: 'flag', id: 'dev', v: 1 }); progress.drain();
if (!on('new')) { // 接几件支线、揽一份委托，任务簿与委托板才有东西
  const open = progress.quests().filter((x) => x.state === 'open').slice(0, 4); for (const x of open) progress.run({ c: 'accept', id: x.def.id }); progress.s.board.slice(0, 2).forEach((b) => { progress.run({ c: 'accept', id: b.id }); (b as { prog: number }).prog = b === progress.s.board[0] ? Math.max(b.want.n, b.want.techN ?? 0) : 0; });
}
if (P.has('exp')) previewRun(progress, { phase: q('exp'), layer: n('layer', 0), seed: n('eseed', 11), school: q('school', 'flow') as SchoolId, tier: n('tier', 1), ev: q('ev'), card: q('card') });
const ui = createUi(document.getElementById('ui')!, progress, audio); ui.onAct((a) => { acts.push(a); }); if (on('touch')) dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch' }));
const env = createEnv(progress.s.region, 5); env.setTime(progress.s.time); if (P.has('wx')) env.setWeather(q('wx') as WeatherId, 0);
let field: ReturnType<typeof buildField> | undefined; const R = REGIONS[progress.s.region], hb = R.islands.find((i) => i.harbor);
setPanelWorld(() => ({ field: q('p') === 'chart' ? (field ??= buildField(R, progress.s.flags)) : undefined, env: env.s, forecast: env.forecast(24), boat: { x: (hb?.x ?? 0) + 260, z: (hb?.z ?? 0) - 420, yaw: 0.6 }, canSail: true }));
const step = (dt: number) => { ui.tick(dt); };
async function main() {
  if (on('gl')) { const m = await import('../src/render/fish'); ui.portrait = m.portrait as NonNullable<typeof ui.portrait>; }
  await fontsReady(); if (on('kbd')) ui.root.classList.add('kbd'); let arg: unknown = P.has('arg') ? q('arg') : undefined; try { arg = JSON.parse(q('arg')); } catch { /* 就当字符串 */ }
  const t = performance.now(); ui.open(q('p', 'school') as PanelId, arg); void document.body.offsetHeight; const ms = performance.now() - t; (globalThis as { __ms?: number }).__ms = ms;
  const click = async (f: string) => { const all = Array.from(document.querySelectorAll<HTMLElement>('.panel:not(.under) [data-f], .ask [data-f], .pop [data-f]')), e = f.startsWith('~') ? all.find((x) => x.textContent?.includes(f.slice(1))) : all.find((x) => x.dataset.f === f); if (!e) console.error('没有这个可点的东西：' + f); e?.click(); await new Promise((r) => setTimeout(r, 30)); };
  if (P.has('tab')) await click('tab-' + q('tab')); for (const f of q('do').split(';').filter(Boolean)) await click(f);
  if (!P.has('shot')) { let l = performance.now(); const f = (t2: number) => { step(Math.min(0.05, (t2 - l) / 1000)); l = t2; requestAnimationFrame(f); }; requestAnimationFrame(f); }
  await new Promise((r) => setTimeout(r, n('wait', 420))); for (let i = 0; i < n('tick', 0); i++) step(1 / 60);
  Object.assign(globalThis, { __ready: true, __ui: ui, __progress: progress, __acts: acts, __frames(k: number, dt: number) { for (let i = 0; i < k; i++) step(dt); } });
}
main().catch((e) => { console.error(e); (globalThis as { __fail?: boolean }).__fail = true; });
