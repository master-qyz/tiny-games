/**
 * 灵阵 / 灵兽 / 图鉴 陈列页：假 store + 本地结算的假指令，不启动三维世界与模拟层。
 * ?p=array|beasts|codex &st=full(默认)|mid(10级、部分解锁)|new(开局一只)|empty|realm &data=JSON &touch=1 &n=灵兽数
 */
import { h, render } from 'preact';
import { effect, signal } from '@preact/signals';
import '../src/client/ui/theme.css';
import '../src/client/ui/hud/hud.css';
import type { App } from '../src/client/app';
import { Store } from '../src/client/state';
import { settings } from '../src/client/settings';
import { installBrush } from '../src/client/ui/brush';
import { ConfirmLayer, hideTip, TipLayer } from '../src/client/ui/kit';
import { saveId, toasts, toast } from '../src/client/ui/local';
import { ArrayPanel } from '../src/client/ui/panels/array';
import { BeastsPanel } from '../src/client/ui/panels/beasts';
import { CodexPanel } from '../src/client/ui/panels/codex';
import { placeIn, sheetOf } from '../src/client/ui/panels/spirit/calc';
import { SPECIES, TRAITS, REACTIONS } from '../src/shared/data';
import type { Cmd } from '../src/shared/protocol';
import type { ActiveSlot, BeastInst, Loadout, LoadoutSlot } from '../src/shared/types';
import { ACTIVE_SLOTS, LOADOUT_SLOTS } from '../src/shared/types';
import { matchResonances } from '../src/shared/morph/compile';

const q = new URLSearchParams(location.search), st = q.get('st') ?? 'full', full = st === 'full' || st === 'realm'; let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, ri = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1)), pick = <T,>(l: T[]) => l[ri(0, l.length - 1)];
const sp = SPECIES.filter(s => s.no), traits = TRAITS.filter(t => !t.id.startsWith('mut_')), muts = TRAITS.filter(t => t.id.startsWith('mut_')), count = +(q.get('n') ?? (full ? 60 : st === 'mid' ? 14 : st === 'new' ? 1 : 0)), lv = full ? 32 : st === 'mid' ? 8 : 1;
const beasts: BeastInst[] = Array.from({ length: count }, (_, i) => { const s = sp[full ? i % sp.length : (i * 5) % 20], m = pick([0, 40, 120, 180, 420, 640]); return { uid: 'b' + i, sp: s.id, nick: i % 13 === 3 ? pick(['团团', '小霜', '阿岩', '踏雪']) : undefined, lv: Math.max(1, lv - ri(0, 9)), xp: ri(0, 60), sex: (i % 2) as 0 | 1, shiny: i % 11 === 4, tal: { hp: ri(20, 100), atk: ri(20, 100), def: ri(20, 100), spi: ri(20, 100) }, traits: [...new Set([pick(traits).id, pick(traits).id])], mut: i % 17 === 5 ? pick(muts).id : undefined, rune2: i % 9 === 2 ? pick(sp.filter(x => x.id !== s.id)).id : undefined, bond: ri(5, 100), mastery: full ? m : ri(0, 170), hunger: ri(10, 100), mood: ri(20, 100), hp: i % 7 === 6 ? 0.4 : 1, wound: i % 19 === 7 ? 240 : undefined, gen: i % 8 === 1 ? 2 : 0, at: i % 15 === 9 ? 'bld:12' : 'box' } as BeastInst; });
const all = [...LOADOUT_SLOTS], slots: LoadoutSlot[] = full ? all : st === 'mid' ? ['weapon', 'f1', 'wing', 'r1', 'relic'] : ['weapon', 'f1'], ok = beasts.filter(b => !b.wound && b.at === 'box'), lo: Loadout = {};
{ const l = [...ok]; for (const s of slots) { const i = Math.max(0, l.findIndex(b => ACTIVE_SLOTS.includes(s as ActiveSlot) && sp.find(x => x.id === b.sp)!.signature === s)); const b = l.splice(i, 1)[0]; if (b && (full ? s !== 'f2' : s !== 'relic')) lo[s] = b.uid; } }
const S = new Store(); S.profile.value = { pid: 'dev', name: '云舒', look: { hue: 160, hair: 1, skin: 0, robe: 0 }, lv, xp: 40, jade: 320, insight: 5, preset: 0, safe: 3, stats: {}, tutorial: 9 } as any; S.beasts.value = beasts; S.presets.value = [lo, {}, {}]; S.progress.value = { tech: [], worlds: ['verdant'], offered: {}, bossKills: {} } as any; S.vit.value = { hp: 1, bf: [] } as any;
S.bag.value = [{ id: 'berry', n: 12 }, { id: 'salve', n: 3 }, ...['wheat', 'meat_cooked', 'honey', 'dew'].map(id => ({ id, n: 4 })), { id: 'seal:' + sp[3].id, n: 1 }, { id: 'seal:' + sp[20].id, n: 2 }, null, null] as any;
S.codex.value = { species: Object.fromEntries(sp.filter((_, i) => full ? i % 5 !== 4 : i < 4).map((s, i) => [s.id, { seen: 1, caught: beasts.some(b => b.sp === s.id) && i % 6 !== 5 ? 1 : 0, forms: ACTIVE_SLOTS.filter((_, k) => (i + k) % 3 === 0) }])) as any, reactions: REACTIONS.filter((_, i) => full ? i % 3 !== 1 : i < 2).map(r => r.id), resonances: matchResonances(Object.values(lo).map(u => sp.find(s => s.id === beasts.find(b => b.uid === u)!.sp)!)).map(r => r.def.id) };
if (st === 'realm') S.realm.value = { realm: 'x', tier: 2, bag: [], beasts: [] } as any;
effect(() => { const p = S.profile.value!, l = S.presets.value[p.preset] ?? {}, x = sheetOf(S.beasts.value, l, p.lv, S.progress.value.tech, p.stats as any); S.loadout.value = { compiled: x.c, slots, stats: { maxHp: x.hp, atk: x.atk, def: x.def, spi: x.spi, mods: x.mods } }; });
const cur = signal<{ id: string; data?: any; at: number }>({ id: q.get('p') ?? 'array', data: q.get('data') ? JSON.parse(q.get('data')!) : undefined, at: 0 }), log: Cmd[] = [];
const patch = (uid: string, f: (b: BeastInst) => Partial<BeastInst>) => { S.beasts.value = S.beasts.value.map(b => b.uid === uid ? { ...b, ...f(b) } : b); };
function send(c: Cmd) {
  log.push(c); const p = S.profile.value!, i = p.preset; if (c.c === 'loadout') S.presets.value = S.presets.value.map((l, k) => k === i ? placeIn(l, c.slot, c.uid) : l); else if (c.c === 'preset') S.profile.value = { ...p, preset: c.i }; else if (c.c === 'combo') S.profile.value = { ...p, stats: { ...p.stats, ['combo:' + c.id]: Date.now() } } as any;
  else if (c.c === 'beast') { if (c.op === 'rename') patch(c.uid, () => ({ nick: c.arg || undefined })); else if (c.op === 'release') { S.beasts.value = S.beasts.value.filter(b => b.uid !== c.uid); S.presets.value = S.presets.value.map(l => Object.fromEntries(Object.entries(l).filter(([, u]) => u !== c.uid))); } else if (c.op === 'feed') patch(c.uid, b => ({ hunger: Math.min(100, b.hunger + 30), bond: Math.min(100, b.bond + 1) })); else if (c.op === 'pet') patch(c.uid, b => ({ mood: Math.min(100, b.mood + 15), bond: Math.min(100, b.bond + 2) })); else if (c.op === 'heal') patch(c.uid, () => ({ wound: undefined, hp: 1 })); else if (c.op === 'seal') patch(c.uid, () => ({ rune2: String(c.arg).slice(5) })); }
}
const open = (id: string, data?: any) => { hideTip(); cur.value = { id, data, at: cur.value.at + 1 }; }, app = { store: S, settings, send, audio: { ui() { /* 静音 */ }, sfx() { /* 静音 */ } }, ui: { open, close() { toast('关闭面板'); }, toast, get current() { return cur.value.id; } } } as unknown as App;
if (q.get('touch') === '1' || matchMedia('(pointer:coarse)').matches) settings.touch.value = true; saveId.value = 'dev'; (window as any).__ui = app; (window as any).__app = app; (window as any).__log = log; installBrush();
const P: Record<string, any> = { array: ArrayPanel, beasts: BeastsPanel, codex: CodexPanel };
const Root = () => { const r = cur.value, X = P[r.id]; return h('div', null, X ? h('div', { class: 'layer l-' + r.id }, h(X, { key: r.at, app, data: r.data, close: app.ui.close })) : null, h('div', { style: 'position:fixed;left:50%;top:70px;transform:translateX(-50%);z-index:99' }, toasts.value.map(t => h('div', { key: (t as any).key, style: 'background:#000a;padding:4px 14px;border-radius:6px;margin:4px' }, (t as any).text))), h(TipLayer, null), h(ConfirmLayer, null)); };
render(h(Root, null), document.getElementById('ui')!); addEventListener('keydown', e => { const k = ({ KeyK: 'array', KeyO: 'beasts', KeyL: 'codex' } as any)[e.code]; if (k && !(e.target as HTMLElement).closest('input')) open(k); }); document.title = 'ready';
