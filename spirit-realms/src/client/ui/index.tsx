/** 界面总装：路由表、热键、模拟层消息到界面的分发、标题与游戏的切换。 */
import { styleOf, ULT_STYLES } from '../../shared/data/ult-styles';
import { render, type ComponentType } from 'preact';
import { batch, effect } from '@preact/signals';
import type { App } from '../app';
import type { PanelId, UiApi } from '../contract';
import type { RiftData } from '../../shared/protocol';
import './frame.css';
import { FullGuide, installFull } from './full';
import { cancelAsk, ConfirmLayer, Dots, hideTip, Rays, TipLayer } from './kit';
import { beat, chatOpen, discoveries, lobby, loot, marks, net, nextKey, notice, resetLocal, result, route, saveId, sweep, titleView, toast, touch, veil, vh, vw, type Route } from './local';
import { flushFog, leaveMap } from './hud/mapdata';
import { installAutoHot } from './hud/autohot';
import { installUnlock } from './hud/unlock';
import { guideOpen, resetGuide } from './hud/guide';
import { emoteOpen, markAim } from './hud/signal';
import { lost, netText } from './neterr';
import { savesPersist } from '../net/saves';
import { Hud, Toasts } from './hud';
import { invite, remember } from '../net/been';
import { leftRoom, rejoinSoon, resumeAfterUpdate, retrying, stopRetry, Title } from './title';
import { ArrayPanel } from './panels/array';
import { BeastsPanel } from './panels/beasts';
import { CodexPanel } from './panels/codex';
import { BagPanel } from './panels/bag';
import { CraftPanel } from './panels/craft';
import { BuildPanel } from './panels/build';
import { TechPanel } from './panels/tech';
import { Finds } from './hud/attach';
import { QuestsPanel } from './panels/quests';
import { ChestPanel } from './panels/chest';
import { StationPanel } from './panels/station';
import { PillarPanel, RunePillarPanel } from './panels/pillar';
import { RanchPanel, TroughPanel } from './panels/ranch';
import { NestPanel } from './panels/nest';
import { GatePanel } from './panels/gate';
import { AltarPanel } from './panels/altar';
import { RiftPanel } from './panels/rift';
import { MarketPanel } from './panels/market';
import { HealerPanel } from './panels/healer';
import { SearchPanel } from './panels/search';
import { MapPanel } from './panels/map';
import { MenuPanel } from './panels/menu';
import { SettingsPanel } from './panels/settings';
import { HelpPanel } from './panels/help';
import { PartyPanel } from './panels/party';
import { DialogPanel } from './panels/dialog';
import { RealmEndPanel } from './panels/realmEnd';
import { DeathPanel } from './panels/death';
import { SignPanel } from './panels/sign';
import { RolePanel } from './panels/role';

export interface PanelProps { app: App; data?: any; id?: number; close: () => void }
const PANELS: Record<PanelId, ComponentType<any>> = {   // 各面板对 id/data 的必填约定不同，由打开方保证
  finds: Finds, array: ArrayPanel, role: RolePanel, beasts: BeastsPanel, codex: CodexPanel, bag: BagPanel, craft: CraftPanel, build: BuildPanel, tech: TechPanel, quests: QuestsPanel, chest: ChestPanel, station: StationPanel, research: StationPanel, pillar: PillarPanel, runepillar: RunePillarPanel, ranch: RanchPanel, trough: TroughPanel, nest: NestPanel, gate: GatePanel, altar: AltarPanel, rift: RiftPanel, market: MarketPanel, healer: HealerPanel, search: SearchPanel,
  map: MapPanel, menu: MenuPanel, settings: SettingsPanel, help: HelpPanel, party: PartyPanel, dialog: DialogPanel, realmEnd: RealmEndPanel, death: DeathPanel, sign: SignPanel,
};
/** 热键 → 面板；再按一次关闭，按别的键直接切换 */
const KEYS: Record<string, PanelId> = { Tab: 'bag', KeyI: 'role', KeyK: 'array', KeyC: 'craft', KeyL: 'codex', KeyN: 'tech', KeyJ: 'quests', KeyM: 'map', KeyB: 'build', KeyP: 'party', KeyO: 'beasts', F1: 'help', Slash: 'help' };

/** frame.css 负责样式的面板 */
const OWN = new Set<string>(['map', 'menu', 'settings', 'help', 'party', 'dialog', 'realmEnd', 'death', 'sign', 'role']);
function Veil() { const v = veil.value; return v && <div key={v.k} class={'sh-veil veil' + (v.busy ? ' busy' : '')}><div class="ink" /><Rays /><Dots /><h1>{v.name}</h1><p>{v.title}</p></div>; }
function Root({ app }: { app: App }) {
  const w = app.store.world.value, r = route.value, P = r && PANELS[r.id];
  return <>{w && !veil.value?.busy ? <><Hud app={app} />{P && <div class={'layer l-' + r.id + (OWN.has(r.id) ? ' fw' : '')}><P key={r.at} app={app} data={r.data} id={r.eid} close={() => app.ui.close()} /></div>}</> : !w && !veil.value && <Title app={app} />}<Veil /><Toasts app={w && !app.trial ? app : undefined} /><TipLayer /><ConfirmLayer /><FullGuide app={app} /></>;
}

export function createUi(app: App, root: HTMLElement): UiApi {
  (window as unknown as { __ui: App }).__ui = app;
  const s = app.store; let closedAt = 0, closedId: PanelId | null = null, escAt = 0, last: { e: Event | undefined; r: boolean } = { e: undefined, r: false };
  const go = (r: Omit<Route, 'at'> | null) => { hideTip(); route.value = r && { ...r, at: nextKey() }; };
  /** 离开一个面板：停下搜寻，免得下一格揭开时又把搜寻面板顶回来 */
  const left = (r: Route) => { closedAt = performance.now(); closedId = r.id; if (r.id === 'search' && r.eid !== undefined) app.send({ c: 'interact', id: r.eid, act: 'close' }); };
  const api: UiApi = {
    get current() { return route.peek()?.id ?? null; },
    open(id, data) { if (!s.info && id !== 'settings' && id !== 'help') return; const r = route.peek(); if (r?.id === 'death' && id !== 'death') return; if (r?.id !== id) app.audio.ui('open'); chatOpen.value = false; if (app.ctl.building) app.ctl.build(null); if (r && r.id !== id) left(r); go({ id, data: data ?? guideOpen(app, id) }); },
    close() { const r = route.peek(); if (!r) return; left(r); app.audio.ui('close'); go(null); },
    toast, loot,
    hotkey(code) { const e = window.event; if (e && e.type.startsWith('key') && last.e === e) return last.r; const r = key(code); last = { e: e ?? undefined, r }; return r; },
  };
  function key(code: string): boolean {
    if (!s.info) return false; const r = route.peek();
    if (code === 'Escape') {
      if (performance.now() - escAt < 250) return true; escAt = performance.now(); if (chatOpen.peek()) { chatOpen.value = false; return true; } if (r) { if (r.id !== 'death') api.close(); return true; } api.open('menu'); return true;
    }
    if (chatOpen.peek()) return false; if (r?.id === 'death') return false;
    if (code === 'Enter' || code === 'NumpadEnter') { if (r) return false; chatOpen.value = true; return true; }
    if (code === 'KeyY') { if (r) return false; markAim(app); return true; } if (code === 'KeyU') { if (r) return false; emoteOpen.value = !emoteOpen.value; return true; }
    if (s.vit.peek()?.attach && KEYS[code] && code !== 'KeyJ') return true;
    const p = code === 'KeyJ' && s.vit.peek()?.attach ? 'finds' : KEYS[code]; if (!p) return r?.id === 'dialog' || r?.id === 'realmEnd' ? false : !!r && code === 'KeyF' ? (api.close(), true) : false; if (r?.id === p) api.close(); else api.open(p); return true;
  }
  // ───── 模拟层消息 ─────
  let lobbyT: ReturnType<typeof setTimeout> | undefined;
  const openMsg = (ui: string, id: number, data: any) => {
    const r = route.peek(), same = r?.id === ui && (r.eid === id || (ui === 'rift' && r.eid === undefined));   // 从集结条点开的裂门面板没有实体号，首次刷新时补上
    if (ui === 'chest' && data?.sync && !same) return; if (ui === 'seal') return go({ id: 'beasts', data: { ...data, mode: 'seal' }, eid: id });
    if (ui === 'rift') { const l = (data as RiftData).lobby; lobby.value = l ? { ...l, eid: id, data } : null; clearTimeout(lobbyT); if (l) lobbyT = setTimeout(() => { lobby.value = null; }, 2600); if (!same && l?.joined && !riftFresh()) return; }
    if ((ui === 'search' || ui === 'rift') && !same && closedId === ui && performance.now() - closedAt < 900) return; if (!(ui in PANELS)) return console.warn('未知界面', ui);
    if (r?.id === 'death') return; if (same) { route.value = { ...r!, data, eid: id }; return; } chatOpen.value = false; app.audio.ui('open'); go({ id: ui as PanelId, data, eid: id });
  };
  let touched = 0; const riftFresh = () => performance.now() - touched < 1500;
  const send = app.send.bind(app); app.send = c => { if (c.c === 'interact') touched = performance.now(); send(c); };   // 主动交互后的裂门界面才弹出，集结期间的逐秒刷新只更新
  s.on('open', m => openMsg(m.ui, m.id ?? 0, m.data));
  s.on('dialog', m => { const r = route.peek(); if (r?.id === 'dialog' && r.eid === m.id) route.value = { ...r, data: m }; else { app.audio.ui('open'); go({ id: 'dialog', data: m, eid: m.id }); } });
  s.on('toast', m => { if (trialHint || /^灵阵解锁新位置/.test(m.text)) return; /* 有专门的横幅，见 hud/tips.tsx */ toast(m.text, m.kind); if (m.kind === 'bad') app.audio.ui('error'); }); s.on('loot', loot);
  s.on('discover', d => { if (app.trial) return; const q = discoveries.value; if (q.some(x => x.kind === d.kind && x.id === d.id)) return; discoveries.value = d.kind === 'world' && q.length > 1 ? [q[0], d, ...q.slice(1)] : [...q, d]; });   // 新世界开门排在成串的反应前面
  s.on('realmEnd', r => { result.value = r; lobby.value = null; go({ id: 'realmEnd', data: r }); });
  s.on('fx', e => { if (e.f === 'mark') marks.value = [...marks.value.filter(m => Math.hypot(m.x - e.x, m.z - e.z) > 1.5).slice(-11), { ...e, until: performance.now() + (e.dur ?? 9) * 1000, key: nextKey() }]; else if (e.f === 'level' && e.id === s.you) app.audio.ui('levelup'); });
  let warned = false, trialHint = false;
  s.on('welcome', m => { stopRetry(); invite.value = ''; trialHint = app.trial; if (app.trial) return; saveId.value = m.save.id; const n = net.peek(); if (n) { net.value = { ...n, code: m.save.id, name: m.save.name }; remember({ server: n.server, code: m.save.id, name: m.save.name }); } else if (!warned) { warned = true; void savesPersist().then(ok => { if (!ok) setTimeout(() => toast('这个浏览器不让本页存档。离开前请回标题，在「存档」里导出文字', 'bad'), 9000); }); } });
  let veilT: ReturnType<typeof setTimeout> | undefined;
  s.on('world', w => {
    batch(() => { const r = route.peek(); if (r && r.id !== 'realmEnd') go(null); lobby.value = null; marks.value = []; veil.value = { name: w.def.name, title: w.def.title, k: nextKey(), busy: false }; }); clearTimeout(veilT); veilT = setTimeout(function reveal() { if (trialHint && (app.world.loading || app.engine.veiled)) { veilT = setTimeout(reveal, 100); return; } veil.value = null; if (trialHint) { trialHint = false; if (s.vit.peek()?.attach) return; toast(touch.peek() ? '点右侧变身键，靠近怪群长按攻击' : '按 V 变身，靠近怪群按住左键攻击'); const art = ULT_STYLES[styleOf(s.loadout.peek()?.compiled.skills.armor?.species)]; toast(art.name + ' · ' + art.line); toast('绝技能反复放，左上角点按轮换，长按选打法'); } }, 600);
  });
  const goTitle = (why: string) => { trialHint = false; leftRoom(why, net.peek()); leaveMap(); batch(() => { titleView.value = why && net.peek() ? 'online' : 'home'; resetLocal(); resetGuide(); net.value = null; saveId.value = ''; veil.value = null; notice.value = why && netText(why); }); clearTimeout(veilT); app.world.showTitle?.(); if ((/连接已断开|网络过慢|没有回应|正在更新/.test(why) || retrying() && /人数已满|同一网络的连接过多/.test(why)) && lost.peek()) rejoinSoon(app); else stopRetry(); };
  app.onEnd = goTitle; resumeAfterUpdate(app);
  // 被 Esc 或系统手势退出了全屏：顺便打开菜单（单机即暂停）。同一下 Esc 已经关过界面、开过菜单时不重复
  installFull(app, () => { if (s.info && !route.peek() && !chatOpen.peek() && performance.now() - escAt > 700 && performance.now() - closedAt > 700) api.open('menu'); });
  // ───── 状态联动 ─────
  installAutoHot(app); installUnlock(app);
  effect(() => { const v = s.vit.value?.downed !== undefined, r = route.peek(); if (v && r?.id !== 'death') go({ id: 'death' }); else if (!v && r?.id === 'death') go(null); });
  effect(() => { app.ctl.setUiOpen(!s.world.value || !!route.value || chatOpen.value); });
  effect(() => { const id = route.value?.id; if (app.session?.kind === 'local') app.session.pause?.(id === 'menu' || id === 'settings' || id === 'help'); });
  setInterval(() => { sweep(); if (s.info && !document.hidden) beat.value++; }, 125); setInterval(flushFog, 5000);
  addEventListener('resize', () => batch(() => { vw.value = innerWidth; vh.value = innerHeight; })); addEventListener('pagehide', flushFog);
  // 输入框内与标题画面由界面自己处理 Esc（控制器在打字时不转发）
  window.addEventListener('keydown', (e: KeyboardEvent) => { if (e.code !== 'Escape' || !s.info || document.querySelector('.it-cover')) return; /* 页内弹层自己关 */ if (cancelAsk()) { e.preventDefault(); e.stopImmediatePropagation(); return; } const a = document.activeElement as HTMLElement | null; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) { a.blur(); e.preventDefault(); e.stopImmediatePropagation(); if (route.peek()) api.hotkey('Escape'); } }, true);
  document.addEventListener('visibilitychange', () => { const id = route.peek()?.id; if (!document.hidden && (id === 'menu' || id === 'settings' || id === 'help')) app.session?.kind === 'local' && setTimeout(() => app.session?.pause?.(true)); });
  render(<Root app={app} />, root); queueMicrotask(() => app.world.showTitle?.()); return api;
}
