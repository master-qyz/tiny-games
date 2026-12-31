/** 游戏内 HUD 总装：四角 + 顶部中央 + 底部中央，中心只留准星与短提示。 */
import './hud.css';
import './phone.css';
import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import type { App } from '../../app';
import type { PanelId } from '../../contract';
import { cx, Keycap } from '../kit';
import { canFull, FullBtn } from '../full';
import { Ico } from '../icons';
import { compact, portrait, route, touch, vh, vw } from '../local';
import { Allies, BuffRow, Vitals } from './vitals';
import { guideOf } from './guide';
import { fanOn } from './handy';
import { Quick } from './quick';
import { AttachNotes, Parts, TourKey } from './attach';
import { SwitchStyle, Formation, Hotbar, TouchPad } from './skills';
import { Minimap } from './minimap';
import { Crosshair, Pins, Prompt } from './center';
import { Chat, Discoveries, Loots, Slumber, Status, Toasts } from './feed';
import { Tracker } from './quest';
import { Debut, staging } from './debut';
import { badge } from './unlock';
import { EmoteBar } from './signal';
import { EnemyBar, BossBar, Edges, Leaving, LobbyBar, RealmSide, RealmTop } from './top';

const DOCK: [PanelId, string, string, string][] = [
  ['role', 'role', '角色', 'I'], ['bag', 'bag', '行囊', 'Tab'], ['craft', 'craft', '制作', 'C'], ['build', 'build', '营造', 'B'], ['array', 'array', '灵阵', 'K'], ['beasts', 'paw', '灵兽', 'O'], ['menu', 'more', '更多', 'Esc'],
];
const STICKER = import.meta.glob<string>('../../assets/dock/*.webp', { eager: true, query: '?url', import: 'default' });
const spread = signal(false);
/**
 * 常用功能。电脑版与触屏竖握一直摆着；触屏横握默认收成一枚「功能」，点一下在左手边排成一道大弧，选完或点别处就收起（设置里可改回一直摆着）。
 * 触屏上是一枚枚彩色贴纸，没有底托，与带托的随手键(quick.tsx)分得开；灵阵新开了几个位置就标几，收着时标在「功能」上。
 */
function Dock({ app }: { app: App }) {
  const attach = app.store.attaching.value;
  const tk = touch.value, fan = fanOn(app), open = fan && spread.value, done = app.store.quests.value.active.some(x => x.done), want = open ? Object.keys(guideOf(app)?.open ?? {}) : [], box = useRef<HTMLElement>(null);
  useEffect(() => { if (!open) return; const off = (e: Event) => { if (!(e.target instanceof Node && box.current?.contains(e.target))) spread.value = false; }; addEventListener('pointerdown', off, true); return () => removeEventListener('pointerdown', off, true); }, [open]); useEffect(() => () => { spread.value = false; }, []);
  /* 弧上八个落脚处：最靠右下的是「功能」自己，往左上依次排开。角度按度数，0 朝右、90 朝上；圆心与半径在 phone.css */
  const slab = Math.min(vw.value, vh.value) >= 600, bar8 = !app.settings.quick.value, lo = slab ? bar8 ? 2 : -14 : bar8 ? 15 : 0, hi = slab ? 96 : 95, at = (k: number): any => { const a = (lo + (hi - lo) * k / 7) * Math.PI / 180; return { '--c': Math.cos(a).toFixed(4), '--s': Math.sin(a).toFixed(4), '--i': k }; };
  return <nav class={cx('dock', fan && 'fan')} aria-label="常用功能" ref={box}>{open && <u />}{(!fan || open) && DOCK.map(([id, ic, name, key], k) => {
    if (attach && id !== 'build' && id !== 'menu') return null;
    if (attach && id === 'build') { id = 'finds'; ic = 'book'; name = '发现'; key = 'J'; }
    const n = id === 'array' ? badge.value : 0; return <button key={id} class={cx('on', n > 0 && 'new', (want.includes(id) || id === 'menu' && want.includes('tech')) && 'hint')} style={fan ? at(k + 1) : undefined} aria-label={name} aria-description={n ? `新开了 ${n} 个位置` : undefined} onClick={() => app.ui.open(id)}>
    <i>{tk && id === 'finds' ? <svg viewBox="0 0 40 40" width="100%" height="100%" aria-hidden="true">
      <g stroke-linejoin="round" stroke-linecap="round" transform="rotate(6 20 20)">
        {['white', 'var(--ink)'].map((c, j) => <path d="M3 8Q12 4 20 10Q28 4 37 8V33Q27 30 20 35Q12 30 3 33Z" stroke={c} stroke-width={j ? 3 : 6} fill="var(--sun)" />)}
        <path d="M20 10V34M8 15L15 16M8 21L15 22M29 12L31 17L35 19L31 21L29 26L27 21L23 19L27 17Z" stroke="var(--ink)" stroke-width="2" fill="white" />
      </g></svg> : tk ? <img src={STICKER[`../../assets/dock/${id}.webp`]} alt="" draggable={false} /> : <Ico id={ic} />}{id === 'menu' && done && <em />}{n > 0 && <em class="n badge" key={n}>{n}</em>}</i><span class="outline">{!tk && <Keycap k={key} />}{name}</span>
  </button>; })}
    {fan && <button class={cx('on fan-key', badge.value > 0 && !open && 'new')} style={at(0)} aria-label="功能" aria-expanded={open} aria-description={badge.value ? `灵阵新开了 ${badge.value} 个位置` : undefined} onClick={() => { spread.value = !open; app.audio.ui(open ? 'close' : 'open'); }}>
      <i><svg viewBox="0 0 40 40" aria-hidden="true">{open ? <><path d="M12.500 4.500h15a8 8 0 0 1 8 8v15a8 8 0 0 1-8 8h-20.500a2.500 2.500 0 0 1-2.500-2.500v-20.500a8 8 0 0 1 8-8Z" fill="var(--ink)" stroke="white" stroke-width="2.500" /><path d="m14.500 14.500 11 11M25.500 14.500l-11 11" stroke="var(--sun)" stroke-width="4" stroke-linecap="round" /></> : [['white', 7], ['var(--ink)', 3.4]].map(([c, w], k) => <g key={k} stroke={c as string} stroke-width={w} stroke-linejoin="round">{[[5.5, 6.5, 'coral'], [21, 5, 'sun'], [7, 21.5, 'sky'], [22, 21, 'mint']].map(([x, y, f]) => <rect key={f} x={x} y={y} width="13" height="13" rx="4" fill={k ? `var(--${f})` : 'white'} />)}</g>)}</svg>
        {!open && badge.value > 0 ? <em class="n badge" key={badge.value}>{badge.value}</em> : !open && done && <em />}</i><span class="outline">{open ? '收起' : '功能'}</span>
    </button>}</nav>;
}

export function Hud({ app }: { app: App }) {
  const attach = app.store.attaching.value, beat = app.store.tour.value, down = app.store.downed.value, tch = touch.value, busy = !!route.value;
  const w = vw.value, h = vh.value, port = h > w, slab = Math.min(w, h) >= 600 && !portrait.value;   // 触屏排法只分竖握与否、平板与否
  const zoom = tch ? 1 : Math.max(.6, Math.min(h / 1080, w / 1400));
  const free = !attach || beat === 'free', fight = !attach || beat?.startsWith('rob') || free && !!app.store.trial.value?.aim;
  return <div data-beat={beat} class={cx('hud', attach && 'attaching', app.store.primed.value && 'primed', compact.value && 'compact', portrait.value && 'tall', tch && 'touch', tch && port && 'port', tch && slab && 'slab', tch && !app.settings.swipe.value && 'solo', tch && !app.settings.quick.value && 'bar8', fanOn(app) && 'fans', fanOn(app) && spread.value && 'spread', busy && 'busy', staging.value && 'stage', !!app.ctl.hud.build.value && 'building', !!app.store.realm.value && 'inrealm')}>
    {free && <><Edges app={app} /><Pins app={app} />{fight && !down && <Crosshair app={app} />}</>}
    <div class="hud-layout" style={{ zoom }}>
      {free && !down && <Prompt app={app} />}<Leaving app={app} />
      {fight && <div class="h-tl"><Vitals app={app} />{app.trial && !attach && <SwitchStyle app={app} />}{!app.trial && tch && <Tracker app={app} />}{free && <BuffRow app={app} />}<Allies app={app} />{!tch && <Discoveries app={app} species />}</div>}
      {free && <div class="h-tr"><Minimap app={app} />{!app.trial && !tch && <Tracker app={app} />}<Status app={app} /><RealmSide app={app} />{tch && canFull() && <FullBtn app={app} class="fs" icon />}</div>}
      {free && !busy && <Dock app={app} />}
      {fight && <div class="h-tc"><RealmTop app={app} /><BossBar app={app} /><EnemyBar app={app} /><LobbyBar app={app} />{attach && free && <Parts app={app} />}</div>}
      {free && <div class="h-bl"><Chat app={app} /><Loots />{!attach && (!tch || !app.settings.quick.value) && <Hotbar app={app} />}</div>}
      {!attach && <EmoteBar app={app} />}
      {!attach && tch && app.settings.quick.value && !down && !busy && <Quick app={app} />}
      {fight && !down && (tch ? <TouchPad app={app} /> : <Formation app={app} />)}
      {free && <Discoveries app={app} species={tch ? undefined : false} />}
    </div>
    {attach && <>{!free && !fight && <TourKey app={app} />}<AttachNotes app={app} /></>}
    {!app.trial && <Debut app={app} />}<Slumber app={app} />
  </div>;
}
export { Toasts };
