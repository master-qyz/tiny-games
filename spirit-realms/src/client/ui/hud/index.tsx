/** 游戏内 HUD 总装：四角 + 顶部中央 + 底部中央，中心只留准星与短提示。 */
import './hud.css';
import './phone.css';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { App } from '../../app';
import type { PanelId } from '../../contract';
import { cx, Keycap } from '../kit';
import { canFull, FullBtn } from '../full';
import { Ico } from '../icons';
import { compact, portrait, route, touch, vh, vw } from '../local';
import { Allies, BuffRow, Vitals } from './vitals';
import { Formation, Hotbar, TouchPad } from './skills';
import { Minimap } from './minimap';
import { Crosshair, Pins, Prompt } from './center';
import { Chat, Discoveries, Loots, Slumber, Status, Toasts } from './feed';
import { Coach, Tracker } from './quest';
import { Debut, staging } from './debut';
import { EmoteBar } from './signal';
import { EnemyBar, BossBar, Edges, Leaving, LobbyBar, RealmSide, RealmTop } from './top';

const DOCK: [PanelId, string, string, string, string][] = [
  ['bag', 'bag', '行囊', 'sun', 'Tab'], ['array', 'array', '灵阵', 'grape', 'K'], ['build', 'build', '营造', 'coral', 'B'], ['beasts', 'paw', '灵兽', 'mint', 'O'], ['menu', 'more', '更多', 'sky', 'Esc'],
];
function Dock({ app }: { app: App }) {
  const [mode, set] = useState<'hover' | 'click' | null>(null), open = !!mode, ref = useRef<HTMLElement>(null), tch = touch.value;
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) set(null); };
    addEventListener('pointerdown', close, true); return () => removeEventListener('pointerdown', close, true);
  }, [open]);
  return <nav ref={ref} class={cx('dock', open && 'open')} aria-label="快捷菜单" onPointerLeave={e => { if (e.pointerType === 'mouse' && mode === 'hover') set(null); }}>
    <button class="on trigger" aria-label="菜单" aria-expanded={open} onClick={() => set(mode === 'click' ? null : 'click')} onPointerEnter={e => { if (e.pointerType === 'mouse' && !tch && !open) set('hover'); }}>
      <i><Ico id="menu" /></i>{app.store.quests.value.active.some(x => x.done) && <em />}
    </button>
    <div class="entries">{DOCK.map(([id, ic, name, color, key], i) => <button key={id} class="on" aria-label={name} style={{ '--c': 'var(--' + color + ')', '--i': i }} onClick={() => { set(null); app.ui.open(id); }}>
      <i><Ico id={ic} /></i><span class="outline">{!tch && <Keycap k={key} />}{name}</span>
    </button>)}</div>
  </nav>;
}

export function Hud({ app }: { app: App }) {
  const down = app.store.vit.value?.downed !== undefined, tch = touch.value, busy = !!route.value;
  const zoom = tch ? 1 : Math.max(.6, Math.min(vh.value / 1080, vw.value / 1400));
  return <div class={cx('hud', compact.value && 'compact', portrait.value && 'tall', tch && 'touch', busy && 'busy', staging.value && 'stage', !!app.ctl.hud.build.value && 'building', !!app.store.realm.value && 'inrealm')}>
    <Edges app={app} /><Pins app={app} />{!down && <Crosshair app={app} />}
    <div class="hud-layout" style={{ zoom }}>
      {!down && <Prompt app={app} />}<Leaving app={app} />
      <div class="h-tl"><Vitals app={app} />{tch && <Tracker app={app} />}<BuffRow app={app} /><Allies app={app} />{!down && <Coach app={app} />}{!tch && <Discoveries app={app} species />}</div>
      <div class="h-tr"><Minimap app={app} />{!tch && <Tracker app={app} />}<Status app={app} /><RealmSide app={app} />{tch && canFull() && <FullBtn app={app} class="fs" icon />}</div>
      {!busy && <Dock app={app} />}
      <div class="h-tc"><RealmTop app={app} /><BossBar app={app} /><EnemyBar app={app} /><LobbyBar app={app} /></div>
      <div class="h-bl"><Chat app={app} /><Loots /><Hotbar app={app} /></div>
      <EmoteBar app={app} />
      {!down && (tch ? <TouchPad app={app} /> : <Formation app={app} />)}
      <Discoveries app={app} species={tch ? undefined : false} />
    </div>
    <Debut app={app} /><Slumber app={app} />
  </div>;
}
export { Toasts };
