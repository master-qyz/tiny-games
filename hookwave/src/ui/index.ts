// 界面总装：createUi(root, progress, audio)。
//
// 主循环怎么接：
//   const ui = createUi(div, progress, audio);          // div 为铺满窗口的空元素，盖在画布之上
//   每帧：ui.fight(state, events, pts, dt) / ui.sail(info, dt) / ui.cast(info, dt) 之一（与 mode 对应），然后 ui.tick(dt)
//   ui.modal 为真时世界应停摆（面板、对话、卡片、标题）；键盘事件已被界面吃掉，游戏的监听拿不到
//   ui.onAct((a) => …) 收全部按钮；也会写进 touch.act，读后请清空，两条路选一条
//   ui.touch 每帧读：strike / skill / act 是「置位即留」，读后清零；其余为持续量。ui.isTouch 为假时可忽略
//   ui.device 与根元素上的 in-keys / in-mouse / in-pad / in-touch 跟着最后一次输入设备走；菜单里的手柄由 game/input.ts 翻成键盘事件，dom-pad.ts 只补 X、Y 与右摇杆
//   主色（弦、标题牌、焦点）跟着 ui.sail 里的 region 自己换；不经过航行的换海（过场、菜单预览）调 ui.sea?.(id)
//   ui.settings 的 slow / latency / hold / quality / shake 等由主循环取用；vol 由界面直接 audio.setVolumes
import type { AudioApi } from '../audio/api';
import type { NpcDef } from '../data/quests/types';
import type { PEvent, Progress } from '../sim/progress/api';
import type { Device, UiApi, UiAct, UiSettings } from './api';
import type { RegionId, Tech } from '../core/types';
import { TECH_INFO } from '../core/types';
import { BAIT_MAP } from '../data/baits';
import { CHAINS } from '../data/chains';
import { GEAR_MAP } from '../data/gear';
import { HOME_MAP } from '../data/home';
import { CHAPTERS, QUEST_MAP } from '../data/quests';
import { REGIONS } from '../data/regions';
import { SOULS } from '../data/souls';
import { SPECIES_MAP } from '../data/species';
import { unlocksAt } from '../data/unlocks';
import { setDepthText } from '../sim/named/call';
import { P, T, list, t as tr } from '../i18n';
import { cls, depthText, h, lenText, num, setUnits } from './dom';
import { matLabel, setDeny } from './dom-kit';
import { Panels, registerPanel } from './dom-panel';
import { registerBuiltins } from './dom-settings';
import { DIRS } from './dom-nav';
import { Pad } from './dom-pad';
import { strings } from './string';
import { Dialog, npc, setNpcs } from './dialog';
import { namedCard } from './named-card';
import { CastHud, Corner, HarborHud, SailHud } from './hud-sail';
import { Cards } from './hud-land';
import { FightHud } from './hud-fight';
import { NamedHud } from './hud-named';
import { HANDS } from './hud-prompt';
import { StringView } from './hud-string';
import { Title } from './title';
import * as Icons from './icons';
import { Notices, chapterSub } from './toast';
import { systemCard } from './system';
import { applyPads } from './touch-edit';
import { DEMOS } from './unlock-demo';
import { Touch, layout, autoStrike, type Layout, type TouchMode } from './touch';
import { loadSettings, measure, saveSettings, setSea, fontsReady, type View } from './theme';
export { registerPanel, autoStrike, fontsReady };
const icon = Icons.icon, techIcon = (t: Tech): Element | null => (Icons as unknown as { techIcon?: (t: Tech, s: object) => Element }).techIcon?.(t, {}) ?? null;
// 他人名下的内容用 glob 取：缺了照样能跑
const NPC_MOD = import.meta.glob<{ NPCS?: Record<string, NpcDef> }>('../data/npcs.ts', { eager: true }); import.meta.glob('./panels/*.ts', { eager: true });
type Mode = Parameters<UiApi['mode']>[0];

export function createUi(root: HTMLElement, progress: Progress, audio: AudioApi): UiApi {
  const settings: UiSettings = loadSettings(), setCbs = new Set<(s: Readonly<UiSettings>) => void>(), actCbs = new Set<(a: UiAct) => void>(); let mode: Mode = 'none', view: View;
  root.classList.add('hw'); strings.source(() => audio.bands?.()); for (const m of Object.values(NPC_MOD)) if (m.NPCS) setNpcs(m.NPCS);
  const act = (a: UiAct) => { touch.state.act = a; for (const f of actCbs) f(a); if (!actCbs.size && FALLBACK[a]) ui.open(FALLBACK[a]!); }, press = (a: UiAct) => { (document.activeElement as HTMLElement | null)?.blur?.(); /* 不留焦点：否则合上面板后按回车，浏览器会替人再点一次刚才那颗钮 */ audio.play('ui.tap'); act(a); };
  const FALLBACK: Record<string, Parameters<UiApi['open']>[0]> = { pause: 'pause', map: 'chart', quest: 'quest', dex: 'dex', settings: 'settings', bag: 'loadout' };
  const touch = new Touch(settings), notes = new Notices(audio, (id) => (id === 'you' ? tr('You') : id && (npc(id)?.name ?? id))), fight = new FightHud(audio, touch, () => { try { return progress.loadout(); } catch { return undefined; } }), sail = new SailHud(touch, press), cast = new CastHud(new StringView(), touch, progress, press), corner = new Corner(press, progress);
  const sync = () => { const m = modal(); cls(root, 'is-modal', m); if (m) touch.release(); cls(root, 'is-talk', dialog.open); notes.room(dialog.open || cards.open /* 起鱼卡、断线卡占着整屏，提示压上去谁也读不成 */, panels.open_); applyMode(); }, dialog = new Dialog(audio, () => sync());
  const lock = h('div.portrait-lock', null, icon('rotate'), h('p', null, tr('Turn your phone sideways')));
  const ui: UiApi = {
    root, touch: touch.state, settings, act: press, get modal() { return modal(); }, get isTouch() { return touch.isTouch; }, mode(m) { if (m === 'harbor' && mode !== m) harbor.top(); mode = m; applyMode(); },
    sail(i, dt) { if (i.region.id !== seaNow) sea(i.region.id); sail.update(i, dt); }, cast(i, dt) { cast.update(i, dt); }, harbor(i) { harbor.update(i); }, fight(s, ev, pts, dt) { fight.update(s, ev, pts, dt); cards.watch(s, ev); rule.update(s, dt); for (const e of ev) if (e.k === 'teach') ui.teach({ tech: e.tech, title: TECH_INFO[e.tech].name, text: TECH_INFO[e.tech].tip + (touch.isTouch || !HANDS[e.tech] ? '' : ` (${HANDS[e.tech]})`) }); touch.tick(dt, s.line.reelSpeed, s.chain.hold); }, ghost: (c, p, o) => touch.ghost(c, p, o), hudParts: (p) => fight.show(p),
    fightStart(i) { fight.start(i); cards.watchStart(); rule.start(); }, open(p, arg) { panels.open(p, arg); }, close() { panels.close(); }, dialog: (l) => dialog.play(l), subtitle: (l, s) => notes.subtitle(l, s), toast: (t, k) => notes.toast(t, k), banner: (t, s, k) => { if (mode === 'harbor' && (k ?? 'region') === 'region') return; /* 港里的大招牌就是地名，别再压一层海名 */ notes.banner(t, s, k); }, fade: (v, s, c) => notes.fade(v, s, c),
    onSettings(f) { setCbs.add(f); f(settings); return () => { setCbs.delete(f); }; }, onAct(f) { actCbs.add(f); return () => { actCbs.delete(f); }; }, catchCard: (i) => cards.catchCard(i), named: (i) => namedCard({ ui, audio, progress, show: (...a) => cards.show(...a) }, i), loss: (i) => cards.loss(i), title: (i) => title.show(i), logo: (s) => notes.logo(s), countdown: (n) => notes.countdown(n), confirm: (o) => panels.confirm(o),
    teach(o) { notes.teach(o && { art: o.tech && techIcon(o.tech), title: o.title, text: o.text, sec: o.sec }); }, unlock: (i) => notes.unlock(i), sea: (r) => sea(r), loading: (p, l) => notes.loading(p, l), system: (k, go) => { systemCard(root, k, go ?? (k === 'full' ? () => ui.open('save') : undefined)); }, get device() { return device; }, tick(dt) { if (progress.s.region !== saved) { saved = progress.s.region; sea(saved); } panels.tick(dt); dialog.tick(dt); cards.tick(dt); title.tick(dt); notes.tick(dt, modal(), mode !== 'fight' && mode !== 'cine' && mode !== 'none'); sayHome(dt); pad.poll(modal() || mode === 'harbor', dt); if (mode !== 'fight') touch.tick(dt); if ((slowT -= dt) <= 0) { slowT = 0.3; corner.tick(); corner.badge('quest', progress.quests().some((q) => q.state === 'ready')); } }, progress(ev) { show(ev); },
  };
  fight.onSay = (t) => notes.say(t); notes.onBand = () => { fight.prompt.lift = notes.bandH ? notes.bandH + 26 * (view?.k ?? 1) : 0; fight.teaching = notes.teachOn; cls(root, 'has-cap', notes.capOn); };
  let seaNow: RegionId | null = null, /** 读档可能直接落在别的海的港里，等不到 sail() 来报 */ saved: RegionId | null = null; const sea = (r: RegionId) => { seaNow = r; setSea(root, r); };
  const rule = new NamedHud(); notes.band.append(rule.el); fight.el.prepend(rule.rule); /* 压在招式纸片底下 */ rule.onSize = () => { notes.bandH = notes.band.offsetHeight; notes.onBand?.(); };
  let slowT = 0; const panels = new Panels(ui, progress, audio, root, () => sync()), cards = new Cards(ui, progress, audio, () => sync()), title = new Title(ui, audio, () => sync()), harbor = new HarborHud(press, audio, ui);
  notes.onBig = () => sync(); const modal = () => panels.open_ || dialog.open || cards.open || title.open || notes.bigOn; setDeny((why) => { audio.play('ui.deny'); notes.toast(why, 'bad'); });
  root.append(fight.el, cast.el, sail.el, harbor.el, touch.el, corner.el, title.el, notes.layer, cards.el, panels.el, dialog.el, notes.toasts, notes.fader, lock);

  function applyMode() {
    const talk = dialog.open; cls(fight.el, 'on', mode === 'fight' && !talk); cls(sail.el, 'on', mode === 'sail' && !talk); cls(cast.el, 'on', mode === 'cast' && !talk); cls(harbor.el, 'on', mode === 'harbor' && !talk); corner.setMode(talk || title.open || cards.open ? 'none' : mode, touch.isTouch, !!view?.short, touch.isTouch && view?.h < 372);
    notes.hush(mode === 'fight'); placeBand(); if (mode !== 'sail' && mode !== 'cast') touch.actId = null; if (mode !== 'fight') { notes.say(null); rule.clear(); void notes.countdown(0); } const m: TouchMode = modal() || (mode !== 'fight' && mode !== 'sail' && mode !== 'cast') ? 'none' : mode; touch.setMode(m); cls(root, 'm-ui-out', mode === 'fight' || mode === 'sail' || mode === 'cast');
  }
  /** 字幕带的位置：搏鱼时在弦上方，航行、抛竿时在提示之上，两侧都让开控件 */
  function placeBand() {
    if (!view || !L) return; const { w, h: H, k, short } = view, T = touch.isTouch, l = settings.lefty; let x0 = w * 0.12, x1 = w * 0.88, b = (short ? 40 : 72) * k + view.safe.b;
    if (mode === 'fight') { x0 = L.cap.x0; x1 = L.cap.x1; b = H - L.cap.y; } else if (mode === 'sail' || mode === 'cast') { b = view.safe.b + (mode === 'cast' ? (short ? 146 : 206) : short ? 70 : 92) * k; if (T) { const s = L.stick.r + 18, a = L.act.r + 14; [x0, x1] = l ? [L.act.x + a, L.stick.x - s] : [L.stick.x + s, L.act.x - a]; } } else if (mode === 'harbor') x0 = w * 0.42;
    Object.assign(notes.band.style, { left: `${Math.round(x0)}px`, width: `${Math.round(x1 - x0)}px`, bottom: `${Math.round(b)}px` });
  }
  let L: Layout | undefined;
  let device: Device = touch.isTouch ? 'touch' : 'mouse'; root.classList.add('in-' + device);
  function setDevice(d: Device) { if (d === device) return; device = d; for (const k of ['keys', 'mouse', 'pad', 'touch'] as const) root.classList.toggle('in-' + k, k === d); }
  function place() { view = measure(root, settings); L = applyPads(layout(view, touch.isTouch, settings.lefty), view, settings); if ((device === 'touch') !== touch.isTouch) setDevice(touch.isTouch ? 'touch' : 'mouse'); touch.place(L); fight.place(L, view, settings); sail.place(L, view, settings); cast.place(L, view, settings); title.place(L, view, settings); cls(lock, 'on', touch.isTouch && view.h > view.w * 1.050 && view.w < 700); applyMode(); }
  const put = (p: Partial<UiSettings>) => { Object.assign(settings, p); saveSettings(settings); touch.settings(settings); apply(); if (p.vol) audio.setVolumes(settings.vol); if (!p.vol) place(); const tell = () => { for (const f of setCbs) f(settings); }; /* 手柄的键是在渲染一帧的半路上读的：那时换画质，渲染目标当场被拆掉，这一帧画不完就崩。等这一帧走完再告诉它 */ if (p.quality) queueMicrotask(tell); else tell(); };
  /** 单位、弦的帧率与动静都跟着设置走 */
  const apply = () => { setUnits(settings.units); setDepthText(depthText); strings.calm(settings.calm); strings.fps(settings.quality === 'low' ? 20 : settings.quality === 'mid' ? 30 : 60); };
  registerBuiltins({ get: () => settings, set: put, act, inFight: () => mode === 'fight' || mode === 'cast', hooked: () => mode === 'fight', atTitle: () => title.open });
  touch.onKind = place; touch.tap = press; addEventListener('resize', place); visualViewport?.addEventListener('resize', place); audio.setVolumes(settings.vol); apply(); place(); sea(progress.s.region); void fontsReady().then(place);
  addEventListener('pointerdown', () => audio.unlock(), { capture: true }); addEventListener('keydown', () => audio.unlock(), { capture: true });
  addEventListener('pointermove', (e: PointerEvent) => { if (e.pointerType === 'mouse' && device !== 'mouse' && Math.abs(e.movementX) + Math.abs(e.movementY) > 2) setDevice('mouse'); }, { passive: true }); addEventListener('keydown', (e) => { if (e.isTrusted) setDevice('keys'); /* 手柄翻出来的键不算键盘 */ }, true); addEventListener('pointerdown', (e: PointerEvent) => setDevice(e.pointerType === 'mouse' ? 'mouse' : 'touch'), true);
  // 键盘：有界面开着就全部吃掉，游戏层听不到。按住不放的重复事件只放行方向键，免得刚抛竿的空格把卡片点掉
  /** 键盘与手柄共用。返回 true 表示界面吃掉了 */
  const route = (code: string, repeat: boolean): boolean => {
    if (mode === 'harbor' && !modal()) { if (DIRS[code]) root.classList.add('kbd'); return harbor.route(code, repeat); }
    if (!modal()) return false; root.classList.add('kbd'); if (dialog.open) { dialog.key(code, repeat); return true; } if (repeat && !DIRS[code]) return true;
    if (notes.bigOn) notes.key(code); else if (panels.open_) panels.key(code); else if (cards.open) cards.key(code); else title.key(code); return true;
  };
  const pad = new Pad((c, r) => { route(c, r); }, () => setDevice('pad'), (dy) => panels.scroll(dy));
  addEventListener('keydown', (e: KeyboardEvent) => {
    const t = e.target as Element | null, typing = !!t && /^(INPUT|TEXTAREA)$/.test(t.tagName); if (typing) { if ((t!.tagName === 'INPUT' || t!.hasAttribute('data-one')) && !e.isComposing && e.keyCode !== 229 && (e.key === 'Enter' || e.key === 'Escape')) return; /* 单行框的回车与退出归它自己管，拼音选字时除外 */ if (e.code === 'Escape') (t as HTMLElement).blur(); e.stopImmediatePropagation(); return; } if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (route(e.code, e.repeat)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  // ───── 进度事件 → 提示与横幅。小额的钱与经验由起鱼卡片呈现，这里只报大事 ─────
  const itemName = (id: string) => GEAR_MAP.get(id)?.name ?? BAIT_MAP.get(id)?.name ?? null, spName = (id: string) => SPECIES_MAP.get(id)?.name ?? '';
  const plus = (n: number) => (n > 0 ? '+' : '') + num(n);
  /** 能动工的房子攒成一条说：连升几级时一栋一条会刷掉整个右上角 */
  const homeNew = new Set<string>(); let homeT = 0, homeSay = '';
  function sayHome(dt: number) {
    if (!homeNew.size || mode === 'fight' || mode === 'cine' || modal() || (homeT -= dt) > 0) return;
    const l = [...homeNew].map((id) => HOME_MAP.get(id)?.name ?? '').filter(Boolean); homeNew.clear(); notes.toast(l.length < 2 ? homeSay : T`Ready to build at home: ${list(l.length > 3 ? [...l.slice(0, 2), P(l.length - 2, '{0} more', '{0} more')] : l)}`, 'gold', 'unlock');
  }
  function show(ev: PEvent[]) {
    const mats = new Map<string, number>(), items = new Map<string, number>(); let coin = 0, pearl = 0;
    for (const e of ev) switch (e.k) {
      case 'coin': coin += e.v; break; case 'pearl': pearl += e.v; break; case 'mat': mats.set(e.id, (mats.get(e.id) ?? 0) + e.n); break;
      case 'item': if (e.id === 'coin') coin += e.n; else if (e.id === 'pearl') pearl += e.n; else items.set(e.id, (items.get(e.id) ?? 0) + e.n); break;
      case 'level': { const tag = T`LEVEL ${e.lv}`, l = unlocksAt(e.lv); notes.toast(tag, 'gold', 'up'); for (const u of l) { const w = u as typeof u & { title?: string }, hm = /^home:(\w+):/.exec(u.id)?.[1]; if (hm) { homeNew.add(hm); homeT = 0.8; if (homeNew.size === 1) homeSay = u.text; continue; } void notes.unlock(u.big ? { big: true, tag, title: BIG[u.id] ?? w.title ?? u.text, text: BIG[u.id] ? u.text : undefined, icon: 'star', demo: DEMOS[u.id] } : { title: w.title ?? u.text }); } break; }
      case 'token': notes.toast(T`${plus(e.v)} Encore tokens`, 'gold'); break;
      case 'soul': notes.banner(SOULS[e.sp]?.name ?? spName(e.sp), e.rank > 1 ? T`${spName(e.sp)}, rank ${e.rank}` : spName(e.sp), 'soul'); break;
      case 'quest': { const q = QUEST_MAP.get(e.id); if (q) notes.toast(e.state === 'new' ? T`New: ${q.name}` : e.state === 'done' ? T`Done: ${q.name}` : e.state === 'ready' ? T`Ready to turn in: ${q.name}` : q.name, 'quest'); break; }
      case 'contract': if (e.state !== 'step') notes.toast(e.state === 'done' ? tr('Gig paid out') : tr('Gig ready to turn in'), 'quest'); break; case 'region': notes.toast(T`${REGIONS[e.id]?.name ?? ''} is on the tour map`, 'gold', 'compass'); break;
      case 'flag': { const n = /^ch([2-9])$/.exec(e.id); if (n && e.v) { const c = CHAPTERS[+n[1]! - 1]; if (c) notes.banner(c.name.replace(/^\S*\d+\S*\s+/, ''), chapterSub(+n[1]!), 'chapter'); } break; }
      case 'chain': { const c = CHAINS.find((x) => x.id === e.name || x.name === e.name); notes.banner(c?.name ?? e.name, e.first ? c?.poem ?? tr('First time!') : undefined, 'chain'); break; }
      case 'rival': notes.toast(T`${spName(e.sp)} will remember you`, 'info'); break; case 'full': notes.toast(tr('Livewell is full'), 'bad'); break; case 'ach': notes.toast(e.name, 'gold'); break; case 'home': notes.toast(T`${HOME_MAP.get(e.id)?.name ?? ''} is now level ${e.lv}`, 'good'); break; case 'note': notes.toast(e.text, 'info'); break; case 'record': notes.toast(T`New record: ${spName(e.sp)}, ${lenText(e.len)}`, 'gold'); break; default: break;
    }
    if (coin) notes.toast(T`${plus(coin)} Clams`, coin > 0 ? 'good' : 'info', 'coin'); if (pearl) notes.toast(T`${plus(pearl)} Pearls`, 'gold', 'pearl');
    const all = [...[...mats].map(([k, n]) => T`${matLabel(k as Parameters<typeof matLabel>[0])} ×${n}`), ...[...items].map(([k, n]) => { const s = itemName(k); return s && (n === 1 ? s : T`${s} ×${n}`); }).filter((x): x is string => !!x)]; if (all.length) notes.toast(list(all.length > 4 ? [...all.slice(0, 3), P(all.length - 3, '{0} more', '{0} more')] : all), 'good', 'crate');
  }
  return ui;
}
/** 独占一屏的大事：标题。演示在 unlock-demo.ts，说明文字用 data/unlocks.ts 的 text */
const BIG: Record<string, string> = { schools: tr('Styles'), companion1: tr('Bandmates'), heart1: tr('Cores'), ult: tr('The Drop'), bond: tr('Mashups'), heart2: tr('Second Core'), cap: tr('Max Level') };
