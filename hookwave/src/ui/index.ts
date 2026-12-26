// 界面总装：createUi(root, progress, audio)。
//
// 主循环怎么接：
//   const ui = createUi(div, progress, audio);          // div 为铺满窗口的空元素，盖在画布之上
//   每帧：ui.fight(state, events, pts, dt) / ui.sail(info, dt) / ui.cast(info, dt) 之一（与 mode 对应），然后 ui.tick(dt)
//   ui.modal 为真时世界应停摆（面板、对话、卡片、标题）；键盘事件已被界面吃掉，游戏的监听拿不到
//   ui.onAct((a) => …) 收全部按钮；也会写进 touch.act，读后请清空，两条路选一条
//   ui.touch 每帧读：strike / skill / act 是「置位即留」，读后清零；其余为持续量。ui.isTouch 为假时可忽略
//   ui.settings 的 slow / latency / hold / quality / shake 等由主循环取用；vol 由界面直接 audio.setVolumes
import type { AudioApi } from '../audio/api';
import type { NpcDef } from '../data/quests/types';
import type { PEvent, Progress } from '../sim/progress/api';
import type { UiApi, UiAct, UiSettings } from './api';
import type { Tech } from '../core/types';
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
import { cn, cls, h, lenText, num } from './dom';
import { matLabel, setDeny } from './dom-kit';
import { Panels, registerPanel } from './dom-panel';
import { registerBuiltins } from './dom-settings';
import { DIRS, OK_KEYS } from './dom-nav';
import { Dialog, npc, setNpcs } from './dialog';
import { namedCard } from './named-card';
import { CastHud, Corner, HarborHud, SailHud } from './hud-sail';
import { Cards } from './hud-land';
import { FightHud } from './hud-fight';
import { NamedHud } from './hud-named';
import { HANDS } from './hud-prompt';
import { StringView } from './hud-string';
import { Title } from './title';
import { icon } from './icons';
import { Notices } from './toast';
import { Touch, layout, autoStrike, type Layout, type TouchMode } from './touch';
import { loadSettings, measure, saveSettings, fontsReady, type View } from './theme';
export { registerPanel, autoStrike, fontsReady };
// 他人名下的内容用 glob 取：缺了照样能跑
const NPC_MOD = import.meta.glob<{ NPCS?: Record<string, NpcDef> }>('../data/npcs.ts', { eager: true }); import.meta.glob('./panels/*.ts', { eager: true });
type Mode = Parameters<UiApi['mode']>[0];

export function createUi(root: HTMLElement, progress: Progress, audio: AudioApi): UiApi {
  const settings: UiSettings = loadSettings(), setCbs = new Set<(s: Readonly<UiSettings>) => void>(), actCbs = new Set<(a: UiAct) => void>(); let mode: Mode = 'none', view: View;
  root.classList.add('nd'); for (const m of Object.values(NPC_MOD)) if (m.NPCS) setNpcs(m.NPCS);
  const act = (a: UiAct) => { touch.state.act = a; for (const f of actCbs) f(a); if (!actCbs.size && FALLBACK[a]) ui.open(FALLBACK[a]!); }, press = (a: UiAct) => { (document.activeElement as HTMLElement | null)?.blur?.(); /* 不留焦点：否则合上面板后按回车，浏览器会替人再点一次刚才那颗钮 */ audio.play('ui.tap'); act(a); };
  const FALLBACK: Record<string, Parameters<UiApi['open']>[0]> = { pause: 'pause', map: 'chart', quest: 'quest', dex: 'dex', settings: 'settings', bag: 'loadout' };
  const touch = new Touch(settings), notes = new Notices(audio, (id) => (id === 'you' ? '你' : id && (npc(id)?.name ?? id))), fight = new FightHud(audio, touch, () => { try { return progress.loadout(); } catch { return undefined; } }), sail = new SailHud(touch, press), cast = new CastHud(new StringView(), touch, progress, press), corner = new Corner(press, progress);
  const sync = () => { const m = modal(); cls(root, 'is-modal', m); if (m) touch.release(); cls(root, 'is-talk', dialog.open); applyMode(); }, dialog = new Dialog(audio, () => sync());
  const lock = h('div.portrait-lock', null, icon('rotate'), h('p', null, '把手机横过来'));
  const ui: UiApi = {
    root, touch: touch.state, settings, act: press, get modal() { return modal(); }, get isTouch() { return touch.isTouch; }, mode(m) { if (m === 'harbor' && mode !== m) harbor.top(); mode = m; applyMode(); },
    sail(i, dt) { sail.update(i, dt); }, cast(i, dt) { cast.update(i, dt); }, harbor(i) { harbor.update(i); }, fight(s, ev, pts, dt) { fight.update(s, ev, pts, dt); rule.update(s, dt); for (const e of ev) if (e.k === 'teach') ui.teach({ tech: e.tech, title: TECH_INFO[e.tech].name, text: TECH_INFO[e.tech].tip + (touch.isTouch || !HANDS[e.tech] ? '' : `　（${HANDS[e.tech]}）`) }); touch.tick(0, s.line.reelSpeed, s.chain.hold); },
    fightStart(i) { fight.start(i); rule.start(); }, open(p, arg) { panels.open(p, arg); }, close() { panels.close(); }, dialog: (l) => dialog.play(l), subtitle: (l, s) => notes.subtitle(l, s), toast: (t, k) => notes.toast(t, k), banner: (t, s, k) => notes.banner(t, s, k), fade: (v, s, c) => notes.fade(v, s, c),
    onSettings(f) { setCbs.add(f); f(settings); return () => { setCbs.delete(f); }; }, onAct(f) { actCbs.add(f); return () => { actCbs.delete(f); }; }, catchCard: (i) => cards.catchCard(i), named: (i) => namedCard({ ui, audio, progress, show: (...a) => cards.show(...a) }, i), loss: (i) => cards.loss(i), title: (i) => title.show(i), logo: (s) => notes.logo(s), countdown: (n) => notes.countdown(n), confirm: (o) => panels.confirm(o),
    teach(o) { notes.teach(o && { ch: o.tech && TECH_INFO[o.tech as Tech].ch, title: o.title, text: o.text, sec: o.sec }); }, tick(dt) { panels.tick(dt); dialog.tick(dt); cards.tick(dt); title.tick(dt); notes.tick(dt, modal()); if (mode !== 'fight') touch.tick(dt); if ((slowT -= dt) <= 0) { slowT = 0.3; corner.tick(); corner.badge('quest', progress.quests().some((q) => q.state === 'ready')); } }, progress(ev) { show(ev); },
  };
  fight.onSay = (t) => notes.say(t); notes.onBand = () => { fight.prompt.lift = notes.bandH ? notes.bandH + 26 * (view?.k ?? 1) : 0; fight.teaching = notes.teachOn; cls(root, 'has-cap', notes.capOn); };
  const rule = new NamedHud(); notes.band.append(rule.el); fight.el.prepend(rule.rule); /* 压在招式纸片底下 */ rule.onSize = () => { notes.bandH = notes.band.offsetHeight; notes.onBand?.(); };
  let slowT = 0; const panels = new Panels(ui, progress, audio, root, () => sync()), cards = new Cards(ui, progress, audio, () => sync()), title = new Title(ui, audio, () => sync()), harbor = new HarborHud(press, audio, ui);
  const modal = () => panels.open_ || dialog.open || cards.open || title.open; setDeny((why) => { audio.play('ui.deny'); notes.toast(why, 'bad'); });
  const harborNav = () => Array.from(harbor.el.querySelectorAll<HTMLElement>('.h-it'));
  root.append(fight.el, cast.el, sail.el, harbor.el, touch.el, corner.el, title.el, notes.layer, cards.el, panels.el, dialog.el, notes.toasts, notes.fader, lock);

  function applyMode() {
    const talk = dialog.open; cls(fight.el, 'on', mode === 'fight' && !talk); cls(sail.el, 'on', mode === 'sail' && !talk); cls(cast.el, 'on', mode === 'cast' && !talk); cls(harbor.el, 'on', mode === 'harbor' && !talk); corner.setMode(talk || title.open || cards.open ? 'none' : mode, touch.isTouch, !!view?.short, touch.isTouch && view?.h < 372);
    placeBand(); if (mode !== 'sail' && mode !== 'cast') touch.actId = null; if (mode !== 'fight') { notes.say(null); rule.clear(); } const m: TouchMode = modal() || (mode !== 'fight' && mode !== 'sail' && mode !== 'cast') ? 'none' : mode; touch.setMode(m); cls(root, 'm-ui-out', mode === 'fight' || mode === 'sail' || mode === 'cast');
  }
  /** 字幕带的位置：搏鱼时在弦上方，航行、抛竿时在提示之上，两侧都让开控件 */
  function placeBand() {
    if (!view || !L) return; const { w, h: H, k, short } = view, T = touch.isTouch, l = settings.lefty; let x0 = w * 0.12, x1 = w * 0.88, b = (short ? 40 : 72) * k + view.safe.b;
    if (mode === 'fight') { x0 = L.cap.x0; x1 = L.cap.x1; b = H - L.cap.y; } else if (mode === 'sail' || mode === 'cast') { b = view.safe.b + (mode === 'cast' ? (short ? 146 : 206) : short ? 70 : 92) * k; if (T) { const s = L.stick.r + 18, a = L.act.r + 14; [x0, x1] = l ? [L.act.x + a, L.stick.x - s] : [L.stick.x + s, L.act.x - a]; } } else if (mode === 'harbor') x0 = w * 0.42;
    Object.assign(notes.band.style, { left: `${Math.round(x0)}px`, width: `${Math.round(x1 - x0)}px`, bottom: `${Math.round(b)}px` });
  }
  let L: Layout | undefined;
  function place() { view = measure(root, settings); L = layout(view, touch.isTouch, settings.lefty); cls(root, 'in-keys', !touch.isTouch); cls(root, 'in-touch', touch.isTouch); touch.place(L); fight.place(L, view, settings); sail.place(L, view, settings); cast.place(L, view, settings); title.place(L, view, settings); cls(lock, 'on', touch.isTouch && view.h > view.w * 1.050 && view.w < 700); applyMode(); }
  const put = (p: Partial<UiSettings>) => { Object.assign(settings, p); saveSettings(settings); touch.settings(settings); if (p.vol) audio.setVolumes(settings.vol); if (!p.vol) place(); for (const f of setCbs) f(settings); };
  registerBuiltins({ get: () => settings, set: put, act, inFight: () => mode === 'fight' || mode === 'cast', hooked: () => mode === 'fight', atTitle: () => title.open });
  touch.onKind = place; touch.tap = press; addEventListener('resize', place); visualViewport?.addEventListener('resize', place); audio.setVolumes(settings.vol); place(); void fontsReady().then(place);
  addEventListener('pointerdown', () => audio.unlock(), { capture: true }); addEventListener('keydown', () => audio.unlock(), { capture: true });
  // 键盘：有界面开着就全部吃掉，游戏层听不到。按住不放的重复事件只放行方向键，免得刚抛竿的空格把卡片点掉
  addEventListener('keydown', (e: KeyboardEvent) => {
    const t = e.target as Element | null, typing = !!t && /^(INPUT|TEXTAREA)$/.test(t.tagName); if (typing) { if (t!.tagName === 'INPUT' && !e.isComposing && e.keyCode !== 229 && (e.key === 'Enter' || e.key === 'Escape')) return; /* 单行框的回车与退出归它自己管，拼音选字时除外 */ if (e.code === 'Escape') (t as HTMLElement).blur(); e.stopImmediatePropagation(); return; } if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (mode === 'harbor' && !modal()) { const l = harborNav(), i = l.findIndex((x) => x.classList.contains('foc')), d = DIRS[e.code]; if (d?.[1]) { root.classList.add('kbd'); const n = l[(i + d[1] + l.length) % l.length]; l.forEach((x) => cls(x, 'foc', x === n)); n?.scrollIntoView({ block: 'nearest' }); audio.play('ui.move'); e.preventDefault(); return; } if (OK_KEYS.has(e.code) && i >= 0 && !e.repeat) { l[i]!.click(); e.preventDefault(); e.stopImmediatePropagation(); } return; }
    if (!modal()) return; e.preventDefault(); e.stopImmediatePropagation(); root.classList.add('kbd'); if (e.repeat && !DIRS[e.code]) return;
    if (dialog.open) dialog.key(e.code); else if (panels.open_) panels.key(e.code); else if (cards.open) cards.key(e.code); else title.key(e.code);
  }, true);

  // ───── 进度事件 → 提示与横幅。小额的钱与经验由起鱼卡片呈现，这里只报大事 ─────
  const itemName = (id: string) => GEAR_MAP.get(id)?.name ?? BAIT_MAP.get(id)?.name ?? ({ coin: '铜钱', pearl: '珍珠' } as Record<string, string>)[id] ?? null;
  function show(ev: PEvent[]) {
    const mats = new Map<string, number>(), items = new Map<string, number>(); let coin = 0;
    for (const e of ev) switch (e.k) {
      case 'coin': coin += e.v; break; case 'mat': mats.set(e.id, (mats.get(e.id) ?? 0) + e.n); break; case 'item': items.set(e.id, (items.get(e.id) ?? 0) + e.n); break;
      case 'level': notes.toast(`${e.lv} 级`, 'gold'); { const l = e.unlocks.length ? e.unlocks : unlocksAt(e.lv).map((u) => u.text); for (const u of l.slice(0, 3)) notes.toast(u, 'gold'); } break;
      case 'pearl': notes.toast(`珍珠 ${e.v > 0 ? '+' : ''}${e.v}`, 'gold'); break; case 'token': notes.toast(`天涯令 ${e.v > 0 ? '+' : ''}${e.v}`, 'gold'); break;
      case 'soul': { const s = SOULS[e.sp]; notes.banner(s?.name ?? SPECIES_MAP.get(e.sp)?.name ?? '', s ? `${SPECIES_MAP.get(e.sp)?.name ?? ''}之魄${e.rank > 1 ? `　${cn(e.rank)}阶` : ''}` : undefined, 'soul'); break; }
      case 'quest': { const q = QUEST_MAP.get(e.id); if (q) notes.toast(e.state === 'new' ? `新的事：${q.name}` : e.state === 'done' ? `了却：${q.name}` : e.state === 'ready' ? `可以交差了：${q.name}` : q.name, 'quest'); break; }
      case 'contract': if (e.state !== 'step') notes.toast(e.state === 'done' ? '委托已结' : '委托可以交了', 'quest'); break; case 'region': notes.toast(`${REGIONS[e.id]?.name ?? ''}的航道开了`, 'gold'); break;
      case 'flag': { const n = /^ch([2-9])$/.exec(e.id); if (n && e.v) { const c = CHAPTERS[+n[1]! - 1]; if (c) { const [no, nm] = c.name.split(' '); notes.banner(nm ?? c.name, no, 'chapter'); } } break; } case 'chain': { const c = CHAINS.find((x) => x.id === e.name || x.name === e.name); notes.banner(c?.name ?? e.name, e.first ? c?.poem ?? '第一次连成' : undefined, 'chain'); break; }
      case 'rival': notes.toast(`${SPECIES_MAP.get(e.sp)?.name ?? '它'}记住你了`, 'info'); break; case 'full': notes.toast('舱满了', 'bad'); break; case 'ach': notes.toast(e.name, 'gold'); break; case 'home': notes.toast(`${HOME_MAP.get(e.id)?.name ?? '归岛'}　${cn(e.lv)}级`, 'good'); break; case 'note': notes.toast(e.text, 'info'); break; case 'record': notes.toast(`${SPECIES_MAP.get(e.sp)?.name ?? ''}新纪录　${lenText(e.len)}`, 'gold'); break; default: break;
    }
    if (coin) notes.toast(`${coin > 0 ? '+' : ''}${num(coin)} 铜钱`, coin > 0 ? 'good' : 'info'); const join = [...[...mats].map(([k, n]) => `${matLabel(k as Parameters<typeof matLabel>[0])} ${n > 0 ? '+' : ''}${n}`), ...[...items].map(([k, n]) => { const s = itemName(k); return s && `${s}${n === 1 ? '' : ` ×${n}`}`; }).filter((x): x is string => !!x)]; if (join.length) notes.toast(join.slice(0, 4).join('　') + (join.length > 4 ? ' 等' : ''), 'good');
  }
  return ui;
}
